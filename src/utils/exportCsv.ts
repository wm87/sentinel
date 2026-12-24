import { SOURCE_NAMES } from '../config/constants';
import { getSeverity } from '../domain/severity';
import type { DisasterEvent, Lang } from '../types/disaster';

const HEADERS = [
    'ID',
    'Type',
    'Severity',
    'OfficialAlert',
    'Magnitude',
    'MeasuredValue',
    'MeasuredUnit',
    'Location',
    'Countries',
    'Latitude',
    'Longitude',
    'DepthKm',
    'TimeUTC',
    'Ongoing',
    'Sources',
    'Region',
    'URL'
];

type Cell = string | number | boolean | null | undefined;

/**
 * Deutsch: Semikolon und Dezimalkomma, damit ein deutsches Excel die Datei direkt richtig öffnet
 * und „5.8“ nicht als Datum liest. Englisch: gewöhnliches CSV.
 */
export function eventsToCsv(events: DisasterEvent[], lang: Lang): string {
    const separator = lang === 'de' ? ';' : ',';

    const cell = (value: Cell): string => {
        if (value === null || value === undefined) return '';
        if (typeof value === 'number') return lang === 'de' ? String(value).replace('.', ',') : String(value);
        let text = String(value);
        // Texte aus fremden Feeds dürfen in Excel nicht als Formel starten.
        if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
        return /[",;\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };

    const rows = events.map((ev) =>
        [
            ev.id,
            ev.type,
            getSeverity(ev),
            ev.alert,
            ev.magnitude === null ? null : Number(ev.magnitude.toFixed(1)),
            ev.measure?.value,
            ev.measure?.unit,
            ev.place,
            ev.countries.join(' '),
            Number(ev.lat.toFixed(4)),
            Number(ev.lng.toFixed(4)),
            ev.depth === null ? null : Number(ev.depth.toFixed(1)),
            new Date(ev.time).toISOString(),
            ev.ongoing,
            ev.sources.map((s) => SOURCE_NAMES[s]).join(' + '),
            ev.region,
            ev.url
        ]
            .map(cell)
            .join(separator)
    );

    return `\uFEFF${[HEADERS.join(separator), ...rows].join('\r\n')}`;
}

export function downloadCsv(events: DisasterEvent[], lang: Lang): void {
    const blob = new Blob([eventsToCsv(events, lang)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sentinel_events_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
