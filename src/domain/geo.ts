import type { RegionKey } from '../types/disaster';

/** Grobe Zuordnung über Rechtecke. Reicht für eine Statistik nach Weltregion, nicht für Grenzfragen. */
export function detectRegion(lat: number, lng: number): RegionKey {
    if (lat < -60) return 'other';

    if (lng >= -170 && lng <= -30) {
        if (lng < -130 && lat < 50) return 'pacific';
        if (lat >= 13) return 'northAmerica';
        return lng >= -93 ? 'southAmerica' : 'pacific';
    }
    // Aleuten jenseits der Datumsgrenze
    if (lat >= 50 && (lng > 170 || lng < -170)) return 'northAmerica';

    if (lng >= -25 && lng < 45 && lat >= 36) return 'europe';
    if (lng >= -25 && lng < 34 && lat < 36) return 'africa';
    if (lng >= 34 && lng < 52 && lat < 12) return 'africa';

    if (lng >= 34 && lng < 180 && lat >= -11) {
        return lng >= 150 && lat < 40 ? 'pacific' : 'asia';
    }
    if (lng >= 110 && lat < -11) return 'oceania';
    if (lng < -170) return 'pacific';
    return 'other';
}

const EARTH_RADIUS_KM = 6371;
const toRad = (deg: number): number => (deg * Math.PI) / 180;

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
    const dLat = toRad(bLat - aLat);
    const dLng = toRad(bLng - aLng);
    const h =
        Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Mittelpunkt einer beliebig verschachtelten GeoJSON-Koordinatenliste als [lng, lat]. */
export function centerOf(coordinates: unknown): [number, number] | null {
    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;

    const walk = (node: unknown): void => {
        if (!Array.isArray(node)) return;
        const [lng, lat] = node as unknown[];
        if (typeof lng === 'number' && typeof lat === 'number') {
            minLng = Math.min(minLng, lng);
            maxLng = Math.max(maxLng, lng);
            minLat = Math.min(minLat, lat);
            maxLat = Math.max(maxLat, lat);
            return;
        }
        node.forEach(walk);
    };
    walk(coordinates);

    if (minLng === Infinity) return null;
    return [(minLng + maxLng) / 2, (minLat + maxLat) / 2];
}
