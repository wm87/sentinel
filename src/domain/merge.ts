import type { DisasterEvent, SourceId } from '../types/disaster';
import { distanceKm } from './geo';
import { higherAlert } from './severity';

const QUAKE_MATCH = { timeMs: 120_000, km: 150 };
const CYCLONE_MATCH = { timeMs: 36 * 3_600_000, km: 400 };
const VOLCANO_MATCH_KM = 30;

function withSources(ev: DisasterEvent, extra: SourceId[]): SourceId[] {
    return [...new Set([...ev.sources, ...extra])];
}

function near(a: DisasterEvent, b: DisasterEvent, km: number): boolean {
    return distanceKm(a.lat, a.lng, b.lat, b.lng) <= km;
}

function findGdacsMatch(ev: DisasterEvent, gdacs: DisasterEvent[]): DisasterEvent | undefined {
    if (ev.gdacsId) return gdacs.find((g) => g.gdacsId === ev.gdacsId && g.type === ev.type);
    if (ev.type === 'hurricane') {
        return gdacs.find(
            (g) =>
                g.type === 'hurricane' &&
                Math.abs(g.time - ev.time) <= CYCLONE_MATCH.timeMs &&
                near(g, ev, CYCLONE_MATCH.km)
        );
    }
    if (ev.type === 'volcano') {
        return gdacs.find((g) => g.type === 'volcano' && near(g, ev, VOLCANO_MATCH_KM));
    }
    return undefined;
}

/**
 * Führt die drei Quellen zusammen. GDACS und EONET melden vielfach dasselbe Ereignis,
 * GDACS bewertet außerdem Beben, die schon von USGS kommen.
 */
export function mergeSources(
    usgs: DisasterEvent[],
    eonet: DisasterEvent[],
    gdacs: DisasterEvent[]
): DisasterEvent[] {
    const quakes = new Map(usgs.map((ev) => [ev.id, { ...ev }]));
    const strongQuakes = [...quakes.values()].filter((ev) => (ev.magnitude ?? 0) >= 4);
    const others: DisasterEvent[] = [];

    for (const g of gdacs) {
        const quake =
            g.type === 'earthquake'
                ? strongQuakes.find(
                      (q) => Math.abs(q.time - g.time) <= QUAKE_MATCH.timeMs && near(q, g, QUAKE_MATCH.km)
                  )
                : undefined;
        if (quake) {
            quake.alert = higherAlert(quake.alert, g.alert);
            quake.sources = withSources(quake, g.sources);
            if (g.countries.length > 0) quake.countries = g.countries;
        } else {
            others.push({ ...g });
        }
    }

    const gdacsEvents = [...others];
    for (const e of eonet) {
        const match = findGdacsMatch(e, gdacsEvents);
        if (!match) {
            others.push(e);
            continue;
        }
        match.sources = withSources(match, e.sources);
        match.measure ??= e.measure;
        if (e.type === 'hurricane') {
            // EONET kennt den aktuellen Wind und die Zugbahn, GDACS nur den Höchstwert.
            match.track = e.track;
            match.ongoing = Boolean(match.ongoing || e.ongoing);
            if (e.time > match.time) {
                match.time = e.time;
                match.lat = e.lat;
                match.lng = e.lng;
                match.region = e.region;
            }
        }
    }

    return [...quakes.values(), ...others].sort((a, b) => b.time - a.time);
}
