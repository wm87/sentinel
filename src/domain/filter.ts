import type { DisasterEvent, DisasterType, FilterState, Lang } from '../types/disaster';
import { typeLabel, placeLabel } from '../utils/format';
import { categoriesOf } from './severity';

const DAY_MS = 86_400_000;

export interface FilterResult {
    events: DisasterEvent[];
    /** Treffer je Typ ohne den Typfilter, damit auch abgewählte Typen ihre Anzahl zeigen. */
    counts: Record<DisasterType, number>;
}

function matchesQuery(ev: DisasterEvent, words: string[], lang: Lang): boolean {
    const haystack = [ev.place, placeLabel(ev, lang), ...categoriesOf(ev).map((t) => typeLabel(t, lang))]
        .join(' ')
        .toLowerCase();
    return words.every((word) => haystack.includes(word));
}

export function filterEvents(
    all: DisasterEvent[],
    filter: FilterState,
    lang: Lang,
    now = Date.now()
): FilterResult {
    const cutoff = now - filter.maxDays * DAY_MS;
    const words = filter.query.toLowerCase().split(/\s+/).filter(Boolean);
    const counts = {
        earthquake: 0,
        volcano: 0,
        tsunami: 0,
        hurricane: 0,
        flood: 0,
        wildfire: 0,
        storm: 0,
        drought: 0,
        other: 0
    };

    const events = all.filter((ev) => {
        // Andauernde Ereignisse bleiben sichtbar, auch wenn die letzte Meldung älter ist.
        if (ev.time < cutoff && !ev.ongoing) return false;
        // Die Mindestmagnitude gilt nur für Beben, alles andere hat keine Magnitude.
        if (filter.minMag > 0 && ev.type === 'earthquake' && (ev.magnitude ?? 0) < filter.minMag) return false;
        if (words.length > 0 && !matchesQuery(ev, words, lang)) return false;

        const categories = categoriesOf(ev);
        for (const type of categories) counts[type]++;
        return categories.some((type) => filter.activeTypes.has(type));
    });

    return { events, counts };
}
