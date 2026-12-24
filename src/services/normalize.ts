import { DISASTER_TYPES, EONET_CATEGORY_MAP, GDACS_TYPE_MAP } from '../config/constants';
import { centerOf, detectRegion } from '../domain/geo';
import type { AlertLevel, DisasterEvent, DisasterType, Measure } from '../types/disaster';

const KNOTS_TO_KMH = 1.852;
const ACRES_TO_HA = 0.404686;
const CYCLONE_PATTERN = /cyclone|hurricane|typhoon|tropical/i;
/** GDACS aktualisiert Dürren nur alle zehn Tage und meldet sie dazwischen als „nicht aktuell“. */
const DROUGHT_ACTIVE_MS = 14 * 86_400_000;

function parseAlert(value: unknown): AlertLevel | null {
    const level = typeof value === 'string' ? value.toLowerCase() : '';
    return level === 'green' || level === 'yellow' || level === 'orange' || level === 'red' ? level : null;
}

function safeUrl(value: unknown): string | undefined {
    return typeof value === 'string' && value.startsWith('https://') ? value : undefined;
}

function isValidPoint(lat: unknown, lng: unknown): boolean {
    return (
        typeof lat === 'number' && typeof lng === 'number' && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    );
}

function baseEvent(id: string, type: DisasterType, lat: number, lng: number, time: number): DisasterEvent {
    return {
        id,
        type,
        magnitude: null,
        measure: null,
        peakWind: null,
        alert: null,
        tsunami: false,
        place: '',
        countries: [],
        lat,
        lng,
        depth: null,
        time,
        startTime: null,
        ongoing: null,
        reviewed: null,
        felt: null,
        sources: [],
        region: detectRegion(lat, lng),
        track: [],
        gdacsId: null
    };
}

/* ---------------------------------------------------------------- USGS */

export interface UsgsFeature {
    id: string;
    properties?: {
        mag?: number | null;
        place?: string | null;
        time?: number | null;
        status?: string | null;
        url?: string | null;
        tsunami?: number | null;
        alert?: string | null;
        felt?: number | null;
        type?: string | null;
    };
    geometry?: { coordinates?: number[] } | null;
}

export function normalizeUsgs(features: UsgsFeature[]): DisasterEvent[] {
    const events: DisasterEvent[] = [];
    for (const f of features) {
        const p = f.properties;
        const [lng, lat, depth] = f.geometry?.coordinates ?? [];
        // Der Feed enthält auch Sprengungen und Eisbeben.
        if (!p || (p.type && p.type !== 'earthquake')) continue;
        if (!isValidPoint(lat, lng) || typeof p.time !== 'number') continue;

        const ev = baseEvent(`usgs_${f.id}`, 'earthquake', lat, lng, p.time);
        ev.magnitude = typeof p.mag === 'number' ? p.mag : null;
        ev.alert = parseAlert(p.alert);
        ev.tsunami = p.tsunami === 1;
        ev.place = p.place ?? '';
        ev.depth = typeof depth === 'number' ? depth : null;
        ev.reviewed = p.status === 'reviewed';
        ev.felt = typeof p.felt === 'number' && p.felt > 0 ? p.felt : null;
        ev.sources = ['usgs'];
        ev.url = safeUrl(p.url);
        events.push(ev);
    }
    return events;
}

/* --------------------------------------------------------------- EONET */

interface EonetGeometry {
    date: string;
    type?: string;
    coordinates: unknown;
    magnitudeValue?: number | null;
    magnitudeUnit?: string | null;
}

export interface EonetEvent {
    id: string;
    title?: string;
    link?: string;
    closed?: string | null;
    categories?: Array<{ id?: string }>;
    sources?: Array<{ id?: string; url?: string }>;
    geometry?: EonetGeometry[];
}

function eonetMeasure(geometry: EonetGeometry): Measure | null {
    const value = geometry.magnitudeValue;
    if (typeof value !== 'number') return null;
    switch (geometry.magnitudeUnit) {
        case 'kts':
            return { value: Math.round(value * KNOTS_TO_KMH), unit: 'km/h' };
        case 'acres':
            return { value: Math.round(value * ACRES_TO_HA), unit: 'ha' };
        case 'hectare':
            return { value: Math.round(value), unit: 'ha' };
        default:
            return null;
    }
}

function cleanTitle(title: string): string {
    return title
        .replace(/^(Wildfire|Forest fires?|Flood|Drought|Earthquake|Eruption|Tropical Cyclone)\s+(in\s+)?/i, '')
        .replace(/\s+\d{6,}$/, '')
        .replace(/(,\s*)+,/g, ',')
        .replace(/\s+/g, ' ')
        .trim();
}

export function normalizeEonet(rawEvents: EonetEvent[], now = Date.now()): DisasterEvent[] {
    const events: DisasterEvent[] = [];
    for (const raw of rawEvents) {
        const geometry = raw.geometry ?? [];
        const latest = geometry.at(-1);
        const center = latest && centerOf(latest.coordinates);
        const time = latest ? Date.parse(latest.date) : NaN;
        if (!latest || !center || Number.isNaN(time) || !isValidPoint(center[1], center[0])) continue;

        const title = raw.title ?? '';
        let type = EONET_CATEGORY_MAP[raw.categories?.[0]?.id ?? ''] ?? 'other';
        if (type === 'storm' && CYCLONE_PATTERN.test(title)) type = 'hurricane';

        const ev = baseEvent(`eonet_${raw.id}`, type, center[1], center[0], Math.min(time, now));
        ev.measure = eonetMeasure(latest);
        ev.place = cleanTitle(title);
        ev.ongoing = !raw.closed;
        ev.sources = ['eonet'];

        const first = Date.parse(geometry[0].date);
        ev.startTime = Number.isNaN(first) ? null : first;

        if (type === 'hurricane') {
            const points = geometry.map((g) => centerOf(g.coordinates)).filter((c) => c !== null);
            ev.track = points.map(([lng, lat]) => [lat, lng]);
        }

        const gdacsUrl = raw.sources?.find((s) => s.id === 'GDACS')?.url;
        ev.gdacsId = gdacsUrl?.match(/eventid=(\d+)/)?.[1] ?? null;
        // raw.link zeigt auf rohes JSON, die Seite der Ursprungsquelle ist für Menschen lesbar.
        ev.url = safeUrl(raw.sources?.[0]?.url) ?? safeUrl(raw.link);
        events.push(ev);
    }
    return events;
}

/* --------------------------------------------------------------- GDACS */

export interface GdacsFeature {
    geometry?: { coordinates?: number[] } | null;
    properties?: {
        eventid?: number;
        eventtype?: string;
        name?: string;
        alertlevel?: string;
        iscurrent?: string;
        fromdate?: string;
        todate?: string;
        affectedcountries?: Array<{ iso2?: string }>;
        severitydata?: { severity?: number; severityunit?: string };
        url?: { report?: string };
    };
}

/** GDACS liefert UTC-Zeiten ohne Zeitzone. Ohne das Z würde der Browser sie als Ortszeit lesen. */
export function parseUtc(value: string | undefined): number {
    if (!value) return NaN;
    return Date.parse(/(z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`);
}

function cycloneName(name: string): string {
    const match = name.match(/^([A-Z]+)-\d{2}$/);
    return match ? match[1].charAt(0) + match[1].slice(1).toLowerCase() : name;
}

export function normalizeGdacs(features: GdacsFeature[], now = Date.now()): DisasterEvent[] {
    const events = new Map<string, DisasterEvent>();
    for (const f of features) {
        const p = f.properties;
        const type = GDACS_TYPE_MAP[p?.eventtype ?? ''];
        const [lng, lat] = f.geometry?.coordinates ?? [];
        const time = parseUtc(p?.todate);
        if (!p?.eventid || !type || !isValidPoint(lat, lng) || Number.isNaN(time)) continue;

        const id = `gdacs_${p.eventtype}_${p.eventid}`;
        if (events.has(id)) continue;

        const ev = baseEvent(id, type, lat, lng, Math.min(time, now));
        const size = p.severitydata?.severity ?? 0;
        if (type === 'earthquake') {
            ev.magnitude = size || null;
        } else {
            ev.ongoing = p.iscurrent === 'true' || (type === 'drought' && now - time < DROUGHT_ACTIVE_MS);
            if (type === 'hurricane' && size > 0) ev.peakWind = Math.round(size);
            if (type === 'wildfire' && size > 0) ev.measure = { value: Math.round(size), unit: 'ha' };
            if (type === 'drought' && size > 0) ev.measure = { value: Math.round(size), unit: 'km²' };
        }

        const start = parseUtc(p.fromdate);
        ev.startTime = Number.isNaN(start) ? null : start;
        ev.alert = parseAlert(p.alertlevel);
        const place = cleanTitle(p.name ?? '');
        ev.place = (type === 'hurricane' ? cycloneName(place) : place) || DISASTER_TYPES[type].labelEn;
        ev.countries = (p.affectedcountries ?? [])
            .map((c) => c.iso2 ?? '')
            .filter((code) => /^[A-Z]{2}$/.test(code));
        ev.sources = ['gdacs'];
        ev.url = safeUrl(p.url?.report);
        ev.gdacsId = String(p.eventid);
        events.set(id, ev);
    }
    return [...events.values()];
}
