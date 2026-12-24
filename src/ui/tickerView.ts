import { APP_CONFIG, DISASTER_TYPES } from '../config/constants';
import { getSeverity } from '../domain/severity';
import { translate } from '../i18n/translations';
import type { DisasterEvent, Lang } from '../types/disaster';
import { byId, create } from '../utils/dom';
import { formatCount, formatRelative, placeLabel, sizeLabel, typeLabel } from '../utils/format';
import { createIcon, setIconLabel } from './icons';

const SPEED_PX_PER_SEC = 70;

export class TickerView {
    private listMode = false;
    private events: DisasterEvent[] = [];
    private lang: Lang = 'de';
    private renderedKey = '';

    constructor(private readonly onSelect: (eventId: string) => void) {}

    public init(): void {
        byId('btn-ticker-mode').addEventListener('click', () => {
            this.listMode = !this.listMode;
            document.body.classList.toggle('list-open', this.listMode);
            this.render(this.events, this.lang);
        });
    }

    public render(events: DisasterEvent[], lang: Lang): void {
        this.events = events;
        this.lang = lang;

        const button = byId('btn-ticker-mode');
        if (this.listMode) setIconLabel(button, 'play', translate('ticker_run', lang));
        else setIconLabel(button, 'list', translate('ticker_list', lang));
        button.setAttribute('aria-expanded', String(this.listMode));
        byId('ticker-scroll-area').hidden = this.listMode;
        byId('timeline-list-wrap').hidden = !this.listMode;

        if (this.listMode) this.renderList();
        else this.renderTicker();
    }

    private renderTicker(): void {
        const track = byId('ticker-track');
        const items = this.events.slice(0, APP_CONFIG.TICKER_LIMIT);

        // Bei gleichen Ereignissen nur die Zeiten erneuern, sonst springt das Laufband an den Anfang.
        const key = `${this.lang}|${items.map((ev) => `${ev.id}:${sizeLabel(ev, this.lang)}`).join()}`;
        if (key === this.renderedKey && track.childElementCount > 0) {
            track.querySelectorAll('.ticker-event-meta').forEach((el, i) => {
                el.textContent = this.metaText(items[i % items.length]);
            });
            return;
        }
        this.renderedKey = key;

        track.replaceChildren();
        if (items.length === 0) {
            track.style.animation = 'none';
            track.append(create('div', 'ticker-empty', translate('no_events', this.lang)));
            return;
        }

        const half = (isCopy: boolean): HTMLElement => {
            const group = create('div', 'ticker-group');
            // Die zweite Hälfte dient nur der nahtlosen Schleife.
            if (isCopy) group.setAttribute('aria-hidden', 'true');
            group.append(...items.map((ev) => this.createItem(ev, isCopy)));
            return group;
        };
        const first = half(false);
        track.append(first, half(true));
        track.style.animation = '';
        track.style.animationDuration = `${Math.max(20, first.offsetWidth / SPEED_PX_PER_SEC)}s`;
    }

    private metaText(ev: DisasterEvent): string {
        return `${placeLabel(ev, this.lang)} · ${formatRelative(ev.time, this.lang)}`;
    }

    private createItem(ev: DisasterEvent, isCopy: boolean): HTMLElement {
        const meta = DISASTER_TYPES[ev.type];
        const item = create('button', 'ticker-event');
        item.type = 'button';
        if (isCopy) item.tabIndex = -1;
        item.style.setProperty('--event-color', meta.color);

        const body = create('span', 'ticker-event-body');
        const size = sizeLabel(ev, this.lang);
        body.append(
            create('span', 'ticker-event-name', `${typeLabel(ev.type, this.lang)}${size ? ` ${size}` : ''}`),
            create('span', 'ticker-event-meta', this.metaText(ev))
        );
        item.append(createIcon(meta.icon, 'ticker-event-icon'), body);
        item.addEventListener('click', () => this.onSelect(ev.id));
        return item;
    }

    private renderList(): void {
        const wrap = byId('timeline-list-wrap');
        const { lang } = this;
        const items = this.events.slice(0, APP_CONFIG.LIST_LIMIT);

        if (items.length === 0) {
            wrap.replaceChildren(create('div', 'ticker-empty', translate('no_events', lang)));
            return;
        }

        const rows: HTMLElement[] = items.map((ev) => {
            const meta = DISASTER_TYPES[ev.type];
            const row = create('button', `list-row sev-${getSeverity(ev)}`);
            row.type = 'button';
            row.style.setProperty('--event-color', meta.color);
            row.append(
                createIcon(meta.icon, 'list-icon'),
                create('span', 'list-type', typeLabel(ev.type, lang)),
                create('span', 'list-place', placeLabel(ev, lang)),
                create('span', 'list-size', sizeLabel(ev, lang)),
                create('span', 'list-age', formatRelative(ev.time, lang))
            );
            row.addEventListener('click', () => this.onSelect(ev.id));
            return row;
        });

        const hiddenCount = this.events.length - items.length;
        if (hiddenCount > 0) {
            rows.push(create('div', 'ticker-empty', formatCount(hiddenCount, 'list_more', lang)));
        }
        wrap.replaceChildren(...rows);
    }
}
