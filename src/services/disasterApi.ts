import { APP_CONFIG, EONET_CATEGORIES } from '../config/constants';
import type { DisasterEvent } from '../types/disaster';
import {
    normalizeEonet,
    normalizeGdacs,
    normalizeUsgs,
    type EonetEvent,
    type GdacsFeature,
    type UsgsFeature
} from './normalize';

class HttpError extends Error {
    constructor(readonly status: number) {
        super(`HTTP ${status}`);
    }
}

async function fetchJson<T>(url: string): Promise<T> {
    for (let attempt = 0; ; attempt++) {
        try {
            const res = await fetch(url, { signal: AbortSignal.timeout(APP_CONFIG.REQUEST_TIMEOUT_MS) });
            if (!res.ok) throw new HttpError(res.status);
            // GDACS antwortet mit leerem Body, wenn es keine Treffer gibt.
            const body = await res.text();
            return (body ? JSON.parse(body) : {}) as T;
        } catch (err) {
            const isClientError = err instanceof HttpError && err.status < 500 && err.status !== 429;
            if (isClientError || attempt >= APP_CONFIG.RETRY_ATTEMPTS) throw err;
            await new Promise((resolve) => setTimeout(resolve, 600 * 2 ** attempt));
        }
    }
}

/** Liefert, was geklappt hat. Wirft nur, wenn keine einzige Teilabfrage erfolgreich war. */
async function collect<T>(requests: Promise<T[]>[]): Promise<T[]> {
    const results = await Promise.allSettled(requests);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    if (fulfilled.length === 0) throw (results[0] as PromiseRejectedResult).reason;
    return fulfilled.flatMap((r) => r.value);
}

async function fetchUsgsFeed(url: string): Promise<DisasterEvent[]> {
    const data = await fetchJson<{ features?: UsgsFeature[] }>(url);
    return normalizeUsgs(data.features ?? []);
}

export const fetchUsgsWeek = (): Promise<DisasterEvent[]> => fetchUsgsFeed(APP_CONFIG.USGS_WEEK_URL);
export const fetchUsgsMonth = (): Promise<DisasterEvent[]> => fetchUsgsFeed(APP_CONFIG.USGS_MONTH_URL);

export async function fetchEonet(): Promise<DisasterEvent[]> {
    const load = async (category: string, limit: number): Promise<EonetEvent[]> => {
        const params = `status=all&days=${APP_CONFIG.MAX_DAYS}&limit=${limit}&category=${category}`;
        const data = await fetchJson<{ events?: EonetEvent[] }>(`${APP_CONFIG.EONET_URL}?${params}`);
        return data.events ?? [];
    };
    // Getrennt, weil hunderte Waldbrände sonst alles andere aus dem Limit drängen.
    return normalizeEonet(await collect([load(EONET_CATEGORIES.join(','), 300), load('wildfires', 300)]));
}

export async function fetchGdacs(): Promise<DisasterEvent[]> {
    const day = (offset: number): string =>
        new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);
    const range = `&fromDate=${day(APP_CONFIG.MAX_DAYS)}&toDate=${day(0)}`;

    const load = async (types: string, levels: string): Promise<GdacsFeature[]> => {
        const url = `${APP_CONFIG.GDACS_URL}?eventlist=${types}${range}&alertlevel=${levels}`;
        const data = await fetchJson<{ features?: GdacsFeature[] }>(url);
        return data.features ?? [];
    };
    // Die API liefert höchstens 100 Treffer pro Abfrage.
    return normalizeGdacs(
        await collect([
            load('EQ;TC;FL;VO;DR;WF', 'Orange;Red'),
            load('TC;FL;VO;DR', 'Green;Orange;Red'),
            load('WF', 'Green;Orange;Red')
        ])
    );
}
