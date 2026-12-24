import { DISASTER_TYPES, SOURCE_NAMES } from '../config/constants';
import { categoriesOf, getSeverity } from '../domain/severity';
import { translate, type TextKey } from '../i18n/translations';
import type { DisasterEvent, Lang } from '../types/disaster';
import { byId, create } from '../utils/dom';
import { formatCount, formatDate, formatDecimal, formatNumber, formatRelative, placeLabel, typeLabel } from '../utils/format';
import { createIcon, setIconLabel } from './icons';

export interface DetailPanelCallbacks {
    onFocus: (ev: DisasterEvent) => void;
    onClose: () => void;
}

const DAY_MS = 86_400_000;

export class DetailPanel {
    constructor(private readonly callbacks: DetailPanelCallbacks) {}

    public init(): void {
        byId('btn-clear-detail').addEventListener('click', () => this.callbacks.onClose());
    }

    public show(ev: DisasterEvent, lang: Lang): void {
        const t = (key: TextKey): string => translate(key, lang);
        const meta = DISASTER_TYPES[ev.type];

        const badges = create('div', 'detail-badges');
        for (const type of categoriesOf(ev)) {
            const badge = create('span', 'event-type-badge');
            badge.append(createIcon(DISASTER_TYPES[type].icon), typeLabel(type, lang));
            badge.style.setProperty('--event-color', DISASTER_TYPES[type].color);
            badges.append(badge);
        }
        const severity = getSeverity(ev);
        if (severity === 'critical') badges.append(create('span', 'severity-badge', t('threat_crit')));

        const grid = create('dl', 'detail-grid');
        const addCell = (label: TextKey, value: string, options: { color?: string; wide?: boolean } = {}): void => {
            const cell = create('div', options.wide ? 'detail-cell full-width' : 'detail-cell');
            const valueEl = create('dd', options.wide ? 'detail-cell-text' : 'detail-cell-val', value);
            if (options.color) valueEl.style.color = options.color;
            cell.append(create('dt', 'detail-cell-label', t(label)), valueEl);
            grid.append(cell);
        };

        if (ev.magnitude !== null) addCell('mag', formatDecimal(ev.magnitude, lang), { color: meta.color });
        if (ev.depth !== null) addCell('depth', `${formatNumber(ev.depth, lang)} km`);
        if (ev.measure) {
            const label: TextKey =
                ev.measure.unit === 'km/h' ? 'wind' : ev.measure.unit === 'ha' ? 'burned' : 'affected';
            addCell(label, `${formatNumber(ev.measure.value, lang)} ${ev.measure.unit}`, { color: meta.color });
        }
        if (ev.peakWind !== null) addCell('wind_peak', `${formatNumber(ev.peakWind, lang)} km/h`);
        if (ev.alert) addCell('alert', t(`alert_${ev.alert}`), { color: `var(--alert-${ev.alert})` });
        if (ev.ongoing !== null) {
            addCell('status', t(ev.ongoing ? 'open' : 'closed'), {
                color: ev.ongoing ? 'var(--neon-orange)' : 'var(--text-mid)'
            });
        } else if (ev.reviewed !== null) {
            addCell('status', t(ev.reviewed ? 'reviewed' : 'automatic'));
        }
        if (ev.felt !== null) addCell('felt', formatCount(ev.felt, 'felt_unit', lang), { wide: true });

        const when = `${formatDate(ev.time, lang)} (${formatRelative(ev.time, lang)})`;
        addCell(ev.type === 'earthquake' ? 'time' : 'last_report', when, { wide: true });
        if (ev.startTime !== null && ev.time - ev.startTime > DAY_MS) {
            addCell('started', formatDate(ev.startTime, lang), { wide: true });
        }
        addCell('source', ev.sources.map((s) => SOURCE_NAMES[s]).join(' + '), { wide: true });

        const actions = create('div', 'detail-actions');
        const zoom = create('button', 'action-btn');
        setIconLabel(zoom, 'target', t('act_zoom'));
        zoom.type = 'button';
        zoom.addEventListener('click', () => this.callbacks.onFocus(ev));
        actions.append(zoom);
        if (ev.url) {
            const link = create('a', 'action-btn');
            setIconLabel(link, 'link', t('act_source'));
            link.href = ev.url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            actions.append(link);
        }

        const coords = `${ev.lat.toFixed(3)}°, ${ev.lng.toFixed(3)}° · ${t(`region_${ev.region}`)}`;
        const content = byId('detail-event');
        content.replaceChildren(
            badges,
            create('h2', 'event-title', placeLabel(ev, lang)),
            create('div', 'event-location', coords),
            grid
        );
        if (ev.tsunami) content.append(create('p', 'detail-note', t('tsunami_note')));
        content.append(actions);

        content.hidden = false;
        byId('detail-empty').hidden = true;
        document.body.classList.add('detail-open');
    }

    public clear(): void {
        byId('detail-event').hidden = true;
        byId('detail-empty').hidden = false;
        document.body.classList.remove('detail-open');
    }
}
