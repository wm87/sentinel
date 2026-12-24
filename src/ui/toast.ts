import { byId, create } from '../utils/dom';
import { createIcon, type IconName } from './icons';

export type ToastSeverity = 'critical' | 'warning' | 'info';

export interface Toast {
    severity: ToastSeverity;
    icon: IconName;
    title: string;
    message: string;
    closeLabel: string;
    onClick?: () => void;
}

const MAX_VISIBLE = 4;
const AUTO_CLOSE_MS = 5000;
const pending: Toast[] = [];

/** Meldungen hinter einem offenen Dialog wären unsichtbar. Sie warten, bis er geschlossen ist. */
export function flushToasts(): void {
    if (document.querySelector('dialog[open]')) return;
    for (const toast of pending.splice(0)) display(toast);
}

export function showToast(toast: Toast): void {
    pending.push(toast);
    flushToasts();
}

function display(toast: Toast): void {
    const container = byId('toast-container');
    // Der Container muss sichtbar sein, bevor Text hineinkommt, sonst liest ihn kein Screenreader vor.
    if (!container.matches(':popover-open')) container.showPopover();

    const el = create('div', `toast ${toast.severity}`);

    const body = create(toast.onClick ? 'button' : 'div', 'toast-body');
    body.append(create('span', 'toast-title', toast.title), create('span', 'toast-msg', toast.message));

    const close = create('button', 'toast-close');
    close.append(createIcon('close'));
    close.type = 'button';
    close.setAttribute('aria-label', toast.closeLabel);

    const remove = (): void => {
        const hadFocus = el.contains(document.activeElement);
        const next = (el.nextElementSibling ?? el.previousElementSibling)?.querySelector<HTMLElement>('.toast-close');
        el.remove();
        if (hadFocus) next?.focus();
        if (container.childElementCount === 0 && container.matches(':popover-open')) container.hidePopover();
    };
    close.addEventListener('click', remove);
    if (toast.onClick) {
        const { onClick } = toast;
        body.addEventListener('click', () => {
            onClick();
            remove();
        });
    }

    el.append(createIcon(toast.icon, 'toast-icon'), body, close);
    container.append(el);
    while (container.childElementCount > MAX_VISIBLE) container.firstElementChild?.remove();

    // Kritische Meldungen bleiben stehen, bis jemand sie schließt.
    if (toast.severity !== 'critical') {
        const expire = (): void => {
            if (el.contains(document.activeElement)) window.setTimeout(expire, AUTO_CLOSE_MS);
            else if (el.isConnected) remove();
        };
        window.setTimeout(expire, AUTO_CLOSE_MS);
    }
}
