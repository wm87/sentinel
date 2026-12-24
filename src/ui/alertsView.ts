import { APP_CONFIG, DISASTER_TYPES } from '../config/constants';
import { getSeverity, SEVERITY_RANK } from '../domain/severity';
import { translate } from '../i18n/translations';
import type { DisasterEvent, Lang } from '../types/disaster';
import { byId, create } from '../utils/dom';
import { formatRelative, placeLabel, sizeLabel, typeLabel } from '../utils/format';
import { createIcon } from './icons';

export function renderAlerts(events: DisasterEvent[], lang: Lang, onSelect: (eventId: string) => void): void {
    const alerts = events
        .map((ev) => ({ ev, severity: getSeverity(ev) }))
        .filter(({ severity }) => severity !== 'info')
        .sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || b.ev.time - a.ev.time)
        .slice(0, APP_CONFIG.ALERT_LIMIT);

    const list = byId('alerts-list');
    if (alerts.length === 0) {
        list.replaceChildren(create('div', 'alerts-empty', translate('no_alerts', lang)));
        return;
    }

    list.replaceChildren(
        ...alerts.map(({ ev, severity }) => {
            const item = create('button', `alert-item ${severity}`);
            item.type = 'button';
            const meta = DISASTER_TYPES[ev.type];
            item.style.setProperty('--event-color', meta.color);
            const body = create('span', 'alert-body');
            const size = sizeLabel(ev, lang);
            const facts = [typeLabel(ev.type, lang), size, formatRelative(ev.time, lang)].filter(Boolean);
            body.append(
                create('span', 'alert-title', placeLabel(ev, lang)),
                create('span', 'alert-meta', facts.join(' · '))
            );
            item.append(createIcon(meta.icon, 'alert-icon'), body);
            item.addEventListener('click', () => onSelect(ev.id));
            return item;
        })
    );
}
