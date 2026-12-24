import { byId } from '../utils/dom';

/**
 * Die Seitenleiste ist auf breiten Bildschirmen fest sichtbar und auf schmalen eine Schublade.
 * Deshalb kein <dialog>, sondern Steuerung von Modalität und Fokus von Hand.
 */
export class Drawer {
    private readonly narrow = window.matchMedia('(max-width: 900px)');
    private opened = false;

    public init(): void {
        byId('btn-menu').addEventListener('click', () => this.setOpen(!this.opened));
        byId('btn-close-sidebar').addEventListener('click', () => this.setOpen(false));
        byId('drawer-backdrop').addEventListener('click', () => this.setOpen(false));
        this.narrow.addEventListener('change', () => this.setOpen(false));
        this.sync();
    }

    public isOpen(): boolean {
        return this.opened;
    }

    public close(): void {
        if (this.opened) this.setOpen(false);
    }

    private setOpen(open: boolean): void {
        const wasOpen = this.opened;
        this.opened = open && this.narrow.matches;
        this.sync();
        if (this.opened) byId('btn-close-sidebar').focus();
        else if (wasOpen && this.narrow.matches) byId('btn-menu').focus();
    }

    private sync(): void {
        const sidebar = byId('sidebar');
        document.body.classList.toggle('sidebar-open', this.opened);
        byId('btn-menu').setAttribute('aria-expanded', String(this.opened));
        sidebar.inert = this.narrow.matches && !this.opened;
        for (const id of ['topbar', 'map-container', 'detail-panel', 'ticker-bar']) byId(id).inert = this.opened;
        if (this.opened) {
            sidebar.setAttribute('role', 'dialog');
            sidebar.setAttribute('aria-modal', 'true');
        } else {
            sidebar.removeAttribute('role');
            sidebar.removeAttribute('aria-modal');
        }
    }
}
