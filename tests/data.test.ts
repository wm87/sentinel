import { describe, expect, it } from 'vitest';
import { ALL_TYPES } from '../src/config/constants';
import { filterEvents } from '../src/domain/filter';
import { centerOf, detectRegion } from '../src/domain/geo';
import { mergeSources } from '../src/domain/merge';
import { categoriesOf, getSeverity, getThreatLevel } from '../src/domain/severity';
import { normalizeEonet, normalizeGdacs, normalizeUsgs, parseUtc } from '../src/services/normalize';
import type { DisasterEvent, FilterState } from '../src/types/disaster';
import { eventsToCsv } from '../src/utils/exportCsv';
import { formatCount, formatRelative, placeLabel, sizeLabel } from '../src/utils/format';

const NOW = Date.parse('2026-12-24T18:00:00Z');
const HOUR = 3_600_000;

function quake(props: Record<string, unknown> = {}, coordinates = [43.7, 38.9, 10]): DisasterEvent {
    return normalizeUsgs([
        {
            id: 'q1',
            properties: { mag: 5.8, place: '10 km N of Test', time: NOW - HOUR, type: 'earthquake', ...props },
            geometry: { coordinates }
        }
    ])[0];
}

function gdacs(eventtype: string, props: Record<string, unknown> = {}, coordinates = [10, 44]): DisasterEvent {
    return normalizeGdacs(
        [
            {
                geometry: { coordinates },
                properties: {
                    eventid: 1,
                    eventtype,
                    name: 'Flood in Italy',
                    alertlevel: 'Green',
                    iscurrent: 'true',
                    fromdate: '2026-12-20T00:00:00',
                    todate: '2026-12-24T06:00:00',
                    ...props
                }
            }
        ],
        NOW
    )[0];
}

function eonet(category: string, extra: Record<string, unknown> = {}): DisasterEvent {
    return normalizeEonet(
        [
            {
                id: 'E1',
                title: 'Event',
                categories: [{ id: category }],
                geometry: [{ date: '2026-12-24T06:00:00Z', type: 'Point', coordinates: [10, 44] }],
                ...extra
            }
        ],
        NOW
    )[0];
}

const filter = (over: Partial<FilterState> = {}): FilterState => ({
    activeTypes: new Set(ALL_TYPES),
    minMag: 0,
    maxDays: 7,
    query: '',
    ...over
});

describe('USGS', () => {
    it('verwirft Sprengungen und Einträge ohne gültige Position', () => {
        const base = { mag: 1, time: NOW };
        const events = normalizeUsgs([
            { id: 'a', properties: { ...base, type: 'quarry blast' }, geometry: { coordinates: [1, 1, 0] } },
            { id: 'b', properties: { ...base, type: 'earthquake' }, geometry: null },
            { id: 'c', properties: { ...base, type: 'earthquake' }, geometry: { coordinates: [1, 1, 0] } }
        ]);
        expect(events.map((e) => e.id)).toEqual(['usgs_c']);
    });

    it('behandelt „geprüft“ nicht als „abgeschlossen“', () => {
        const ev = quake({ status: 'reviewed' });
        expect(ev.reviewed).toBe(true);
        expect(ev.ongoing).toBeNull();
    });

    it('übernimmt nur https-Links', () => {
        expect(quake({ url: 'javascript:alert(1)' }).url).toBeUndefined();
        expect(quake({ url: 'https://example.org/x' }).url).toBe('https://example.org/x');
    });
});

describe('EONET', () => {
    it('erfindet keine Magnitude', () => {
        const ev = eonet('volcanoes');
        expect(ev.magnitude).toBeNull();
        expect(ev.measure).toBeNull();
        expect(sizeLabel(ev, 'de')).toBe('');
    });

    it('rechnet Knoten und Acres um', () => {
        const at = (magnitudeValue: number, magnitudeUnit: string) => ({
            geometry: [{ date: '2026-12-24T06:00:00Z', coordinates: [1, 1], magnitudeValue, magnitudeUnit }]
        });
        expect(eonet('severeStorms', at(100, 'kts')).measure).toEqual({ value: 185, unit: 'km/h' });
        expect(eonet('wildfires', at(1000, 'acres')).measure).toEqual({ value: 405, unit: 'ha' });
    });

    it('behält Fluten mit Flächengeometrie', () => {
        const coordinates = [[[10, 40], [12, 40], [12, 44], [10, 44], [10, 40]]];
        const ev = eonet('floods', { geometry: [{ date: '2026-12-24T06:00:00Z', type: 'Polygon', coordinates }] });
        expect([ev.lat, ev.lng]).toEqual([42, 11]);
    });

    it('ordnet Wirbelstürme und Dürren richtig zu', () => {
        expect(eonet('severeStorms', { title: 'Tropical Cyclone Yani' }).type).toBe('hurricane');
        expect(eonet('severeStorms', { title: 'Hailstorm' }).type).toBe('storm');
        expect(eonet('drought').type).toBe('drought');
    });
});

describe('GDACS', () => {
    it('liest Zeiten ohne Zone als UTC', () => {
        expect(parseUtc('2026-12-24T06:00:00')).toBe(Date.parse('2026-12-24T06:00:00Z'));
        expect(parseUtc('2026-12-24T06:00:00+02:00')).toBe(Date.parse('2026-12-24T04:00:00Z'));
        expect(parseUtc(undefined)).toBeNaN();
    });

    it('übersetzt Länder und behält Sturmnamen', () => {
        const flood = gdacs('FL', { affectedcountries: [{ iso2: 'IT' }] });
        expect(placeLabel(flood, 'de')).toBe('Italien');
        const storm = gdacs('TC', { name: 'Tropical Cyclone ZITA-26', affectedcountries: [{ iso2: 'PF' }] });
        expect(placeLabel(storm, 'de')).toBe('Zita · Französisch-Polynesien');
    });
});

describe('Zusammenführen', () => {
    it('zählt dieselbe Flut aus GDACS und EONET nur einmal', () => {
        const sources = [{ id: 'GDACS', url: 'https://www.gdacs.org/report.aspx?eventtype=FL&eventid=1' }];
        const merged = mergeSources([], [eonet('floods', { sources })], [gdacs('FL')]);
        expect(merged).toHaveLength(1);
        expect(merged[0].sources).toEqual(['gdacs', 'eonet']);
    });

    it('überträgt die GDACS-Alarmstufe auf das USGS-Beben', () => {
        const alert = gdacs(
            'EQ',
            { alertlevel: 'Orange', todate: '2026-12-24T17:00:20', severitydata: { severity: 5.8 } },
            [43.73, 38.91]
        );
        const merged = mergeSources([quake()], [], [alert]);
        expect(merged).toHaveLength(1);
        expect(merged[0].alert).toBe('orange');
        expect(getSeverity(merged[0])).toBe('critical');
    });

    it('verbindet einen Sturm über Ort und Zeit und übernimmt Zugbahn und aktuellen Wind', () => {
        const storm = eonet('severeStorms', {
            title: 'Tropical Cyclone 08P',
            geometry: [
                { date: '2026-12-23T06:00:00Z', coordinates: [9, 43] },
                { date: '2026-12-24T12:00:00Z', coordinates: [11, 45], magnitudeValue: 55, magnitudeUnit: 'kts' }
            ]
        });
        const merged = mergeSources([], [storm], [gdacs('TC', { severitydata: { severity: 120.4 } })]);
        expect(merged).toHaveLength(1);
        expect(merged[0]).toMatchObject({ lat: 45, lng: 11, peakWind: 120, measure: { value: 102, unit: 'km/h' } });
        expect(merged[0].track).toHaveLength(2);
    });

    it('lässt verschiedene Ereignisse getrennt und verändert die Eingaben nicht', () => {
        const input = quake();
        const far = gdacs('EQ', { alertlevel: 'Red', todate: '2026-12-24T17:00:00' }, [-70, -20]);
        expect(mergeSources([input], [], [far])).toHaveLength(2);
        expect(input.alert).toBeNull();
    });
});

describe('Einstufung', () => {
    it('folgt den dokumentierten Schwellen', () => {
        expect(getSeverity(quake({ mag: 6 }))).toBe('critical');
        expect(getSeverity(quake({ mag: 5 }))).toBe('warning');
        expect(getSeverity(quake({ mag: 4.9 }))).toBe('info');
        expect(getSeverity(gdacs('DR', { alertlevel: 'Orange' }))).toBe('warning');
        expect(getSeverity(gdacs('FL', { alertlevel: 'Orange' }))).toBe('critical');
    });

    it('bewertet die Gesamtlage nur aus den letzten 72 Stunden', () => {
        const recent = quake({ mag: 7 });
        const old = quake({ mag: 7, time: NOW - 100 * HOUR });
        expect(getThreatLevel([], NOW)).toBe('low');
        expect(getThreatLevel([old], NOW)).toBe('low');
        expect(getThreatLevel([recent], NOW)).toBe('high');
        expect(getThreatLevel([recent, recent, recent], NOW)).toBe('crit');
        expect(getThreatLevel(Array(19).fill(quake({ mag: 5.2 })), NOW)).toBe('low');
        expect(getThreatLevel(Array(20).fill(quake({ mag: 5.2 })), NOW)).toBe('mod');
    });

    it('zählt starke Beben mit Tsunami-Hinweis in beiden Kategorien', () => {
        expect(categoriesOf(quake({ mag: 7.1, tsunami: 1 }))).toEqual(['earthquake', 'tsunami']);
        expect(categoriesOf(quake({ mag: 4.2, tsunami: 1 }))).toEqual(['earthquake']);
    });
});

describe('Filter', () => {
    it('wendet die Mindestmagnitude nur auf Beben an', () => {
        const all = [quake({ mag: 3 }), gdacs('FL')];
        expect(filterEvents(all, filter({ minMag: 4 }), 'de', NOW).events.map((e) => e.type)).toEqual(['flood']);
    });

    it('zeigt bei Mindestmagnitude 0 auch Beben mit negativer Magnitude', () => {
        expect(filterEvents([quake({ mag: -0.4 })], filter(), 'de', NOW).events).toHaveLength(1);
    });

    it('behält andauernde Ereignisse außerhalb des Zeitraums', () => {
        const props = { todate: '2026-12-10T00:00:00' };
        const ongoing = gdacs('VO', { ...props, iscurrent: 'true' });
        const ended = gdacs('VO', { ...props, iscurrent: 'false' });
        expect(filterEvents([ongoing, ended], filter(), 'de', NOW).events).toEqual([ongoing]);
    });

    it('zählt abgewählte Typen weiter mit', () => {
        const result = filterEvents([quake()], filter({ activeTypes: new Set(['flood']) }), 'de', NOW);
        expect(result.events).toHaveLength(0);
        expect(result.counts.earthquake).toBe(1);
    });

    it('findet übersetzte Ortsnamen und mehrere Suchwörter', () => {
        const flood = gdacs('FL', { affectedcountries: [{ iso2: 'IT' }] });
        expect(filterEvents([flood], filter({ query: 'überschwemmung italien' }), 'de', NOW).events).toHaveLength(1);
        expect(filterEvents([flood], filter({ query: 'spanien' }), 'de', NOW).events).toHaveLength(0);
    });
});

describe('Geografie', () => {
    it.each([
        [52.5, 13.4, 'europe'],
        [35.7, 139.7, 'asia'],
        [-1.3, 36.8, 'africa'],
        [36.8, -121.5, 'northAmerica'],
        [-33.4, -70.6, 'southAmerica'],
        [19.4, -155.3, 'pacific'],
        [-41.3, 174.8, 'oceania'],
        [61.2, -149.9, 'northAmerica']
    ])('ordnet %d/%d der Region %s zu', (lat, lng, region) => {
        expect(detectRegion(lat, lng)).toBe(region);
    });

    it('liefert null bei unbrauchbarer Geometrie', () => {
        expect(centerOf(null)).toBeNull();
        expect(centerOf([])).toBeNull();
    });
});

describe('Ausgabe', () => {
    it('schreibt deutsches CSV mit Semikolon und Dezimalkomma', () => {
        const row = eventsToCsv([quake()], 'de').split('\r\n')[1];
        expect(row).toContain(';5,8;');
        expect(eventsToCsv([quake()], 'en').split('\r\n')[1]).toContain(',5.8,');
    });

    it('entschärft Formeln in fremden Texten, aber nicht negative Zahlen', () => {
        const csv = eventsToCsv([quake({ place: '=HYPERLINK("x")' }, [-70.5, -20.25, 5])], 'en');
        expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
        expect(csv).toContain(',-20.25,-70.5,');
    });

    it('unterscheidet Ein- und Mehrzahl', () => {
        expect(formatCount(1, 'felt_unit', 'de')).toBe('1 Meldung');
        expect(formatCount(16, 'felt_unit', 'de')).toBe('16 Meldungen');
        expect(formatCount(0, 'events_shown', 'de')).toBe('0 Ereignisse angezeigt');
        expect(formatCount(1, 'events_shown', 'en')).toBe('1 event shown');
    });

    it('formatiert relative Zeiten', () => {
        expect(formatRelative(NOW - 30_000, 'de', NOW)).toBe('gerade eben');
        expect(formatRelative(NOW - 5 * HOUR, 'en', NOW)).toMatch(/5 hr/);
    });
});
