import { SEVERITY_RULES as R } from '../config/constants';
import type { AlertLevel, DisasterEvent, DisasterType, SeverityLevel, ThreatLevel } from '../types/disaster';

const ALERT_RANK: Record<AlertLevel, number> = { green: 0, yellow: 1, orange: 2, red: 3 };
export const SEVERITY_RANK: Record<SeverityLevel, number> = { info: 0, warning: 1, critical: 2 };

export function higherAlert(a: AlertLevel | null, b: AlertLevel | null): AlertLevel | null {
    if (!a) return b;
    if (!b) return a;
    return ALERT_RANK[a] >= ALERT_RANK[b] ? a : b;
}

export function getSeverity(ev: DisasterEvent): SeverityLevel {
    // Dürren bauen sich über Monate auf, Orange heißt dort nicht „akut“.
    if (ev.alert === 'red') return 'critical';
    if (ev.alert === 'orange') return ev.type === 'drought' ? 'warning' : 'critical';

    if (ev.magnitude !== null) {
        if (ev.magnitude >= R.QUAKE_CRITICAL_MAG) return 'critical';
        if (ev.magnitude >= R.QUAKE_WARNING_MAG) return 'warning';
    }

    const size = ev.measure?.value ?? 0;
    if (ev.type === 'hurricane' && ev.ongoing) {
        if (size >= R.WIND_CRITICAL_KMH) return 'critical';
        if (size >= R.WIND_WARNING_KMH) return 'warning';
    }
    if (ev.type === 'volcano' && ev.ongoing) return 'warning';
    if (ev.type === 'wildfire' && ev.ongoing && size >= R.FIRE_WARNING_HA) return 'warning';

    return ev.alert === 'yellow' ? 'warning' : 'info';
}

/** Ein starkes Beben mit Tsunami-Hinweis zählt in beiden Kategorien. */
export function categoriesOf(ev: DisasterEvent): DisasterType[] {
    if (ev.type === 'earthquake' && ev.tsunami && (ev.magnitude ?? 0) >= R.TSUNAMI_NOTICE_MAG) {
        return ['earthquake', 'tsunami'];
    }
    return [ev.type];
}

/** Gesamtlage der letzten 72 Stunden, unabhängig von den gesetzten Filtern. */
export function getThreatLevel(events: DisasterEvent[], now = Date.now()): ThreatLevel {
    let critical = 0;
    let warning = 0;
    for (const ev of events) {
        if (ev.type === 'drought' || now - ev.time > R.THREAT_WINDOW_MS) continue;
        const severity = getSeverity(ev);
        if (severity === 'critical') critical++;
        else if (severity === 'warning') warning++;
    }
    if (critical >= 3) return 'crit';
    if (critical >= 1) return 'high';
    return warning >= R.THREAT_MODERATE_COUNT ? 'mod' : 'low';
}
