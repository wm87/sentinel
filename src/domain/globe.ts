/** Rechnungen rund um die Erdkugel. Alle Längen in Bildschirmpunkten, alle Winkel in Grad. */

export type Vec3 = readonly [number, number, number];

/** Breite der ganzen Welt bei Zoom 0. */
const WORLD_SIZE = 512;
const MAX_MERCATOR_LAT = 85.051129;
const RAD = Math.PI / 180;

/** Genau am Pol wäre der Wert 0 und der Zoom unendlich klein. */
const cosLat = (lat: number): number => Math.cos(Math.min(Math.abs(lat), 89.99) * RAD);

export function toSphere(lng: number, lat: number): Vec3 {
    const c = Math.cos(lat * RAD);
    return [c * Math.cos(lng * RAD), c * Math.sin(lng * RAD), Math.sin(lat * RAD)];
}

export function fromSphere([x, y, z]: Vec3): [lng: number, lat: number] {
    return [Math.atan2(y, x) / RAD, Math.atan2(z, Math.hypot(x, y)) / RAD];
}

export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Lage auf der flachen Karte (Mercator), in Bildschirmpunkten. */
export function toFlat(lng: number, lat: number, zoom: number): Vec3 {
    const size = WORLD_SIZE * 2 ** zoom;
    const phi = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat)) * RAD;
    return [(lng / 360) * size, (Math.log(Math.tan(Math.PI / 4 + phi / 2)) / (2 * Math.PI)) * size, 0];
}

/**
 * Der Zoom der Karte ist auf die Breite der Bildmitte bezogen und ändert sich beim Drehen nach Norden, obwohl der
 * Globus gleich groß bleibt. Die Stufe ist auf den Äquator bezogen und bleibt beim Drehen gleich.
 */
export const levelFromZoom = (zoom: number, lat: number): number => zoom - Math.log2(cosLat(lat));
export const zoomFromLevel = (level: number, lat: number): number => level + Math.log2(cosLat(lat));

export const globeRadius = (level: number): number => (WORLD_SIZE * 2 ** level) / (2 * Math.PI);

/** Sichtbarer Radius der Kugel. Die Kamera steht nah, deshalb ist weniger als eine halbe Kugel zu sehen. */
export const silhouetteRadius = (radius: number, distance: number): number =>
    (distance * radius) / Math.sqrt(distance ** 2 + 2 * distance * radius);

/** Umkehrung von silhouetteRadius: Stufe, bei der die Kugel mit dem gewünschten Radius zu sehen ist. */
export function levelForSilhouette(visibleRadius: number, distance: number): number {
    const half = visibleRadius ** 2 / distance;
    const radius = half + Math.sqrt(half ** 2 + visibleRadius ** 2);
    return Math.log2((2 * Math.PI * radius) / WORLD_SIZE);
}

/** Ein Punkt liegt vor dem Horizont, wenn der Kosinus seines Winkels zur Bildmitte größer als dieser Wert ist. */
export const horizonCos = (radius: number, distance: number): number => radius / (radius + distance);

/** Kleinster Zoom, bei dem die flache Karte das Bild füllt und kein Ort doppelt zu sehen ist. */
export const flatOverviewZoom = (width: number, height: number): number =>
    Math.log2(Math.max(width, height, 1) / WORLD_SIZE);

/** Verschiebt den Kartenmittelpunkt um so viele Punkte nach unten. */
export function shiftLat(lat: number, pixels: number, zoom: number): number {
    const y = toFlat(0, lat, 0)[1] - pixels / 2 ** zoom;
    return (2 * Math.atan(Math.exp((y / WORLD_SIZE) * 2 * Math.PI)) - Math.PI / 2) / RAD;
}

/** Längen- und Breitenkreise als Linien aus [lng, lat]. */
export function graticule(step: number): [number, number][][] {
    const lines: [number, number][][] = [];
    for (let lng = -180; lng < 180; lng += step) {
        lines.push(range(-85, 85, 5).map((lat) => [lng, lat]));
    }
    for (let lat = -90 + step; lat < 90; lat += step) {
        lines.push(range(-180, 180, 5).map((lng) => [lng, lat]));
    }
    return lines;
}

function range(from: number, to: number, step: number): number[] {
    return Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
}

/** Wandelt [lat, lng] in [lng, lat] um. Über die Datumsgrenze läuft die Länge weiter, statt zurückzuspringen. */
export function toContinuousLine(points: readonly (readonly [lat: number, lng: number])[]): [number, number][] {
    let previous: number | null = null;
    return points.map(([lat, lng]) => {
        const next: number = previous === null ? lng : lng + 360 * Math.round((previous - lng) / 360);
        previous = next;
        return [next, lat];
    });
}
