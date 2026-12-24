import { dot, fromSphere, globeRadius, toFlat, toSphere, type Vec3 } from './globe';

interface Located {
    lng: number;
    lat: number;
}

/**
 * Fasst Punkte zusammen, die auf dem Bildschirm dichter als `radius` beieinander liegen. Gemessen wird auf der
 * Kugel oder der flachen Karte selbst, nicht im Bild: So bleiben die Gruppen beim Drehen dieselben. Jede Gruppe
 * entsteht um den ersten noch freien Punkt, wichtige Punkte gehören deshalb nach vorn.
 */
export function groupNearby<T extends Located>(points: readonly T[], level: number, isGlobe: boolean, radius: number): T[][] {
    const scale = globeRadius(level);
    const places = points.map(({ lng, lat }): Vec3 => {
        if (!isGlobe) return toFlat(lng, lat, level);
        const [x, y, z] = toSphere(lng, lat);
        return [x * scale, y * scale, z * scale];
    });

    const cells = new Map<number, number[]>();
    const cellOf = (place: Vec3): Vec3 => [
        Math.floor(place[0] / radius),
        Math.floor(place[1] / radius),
        Math.floor(place[2] / radius)
    ];
    places.forEach((place, i) => {
        const key = hash(cellOf(place));
        const cell = cells.get(key);
        if (cell) cell.push(i);
        else cells.set(key, [i]);
    });

    const taken = new Uint8Array(points.length);
    const groups: T[][] = [];
    places.forEach((place, i) => {
        if (taken[i]) return;
        taken[i] = 1;
        const group = [points[i]];
        const [cx, cy, cz] = cellOf(place);
        for (let x = cx - 1; x <= cx + 1; x++) {
            for (let y = cy - 1; y <= cy + 1; y++) {
                for (let z = cz - 1; z <= cz + 1; z++) {
                    for (const j of cells.get(hash([x, y, z])) ?? []) {
                        if (taken[j]) continue;
                        const d: Vec3 = [
                            places[j][0] - place[0],
                            places[j][1] - place[1],
                            places[j][2] - place[2]
                        ];
                        if (dot(d, d) > radius * radius) continue;
                        taken[j] = 1;
                        group.push(points[j]);
                    }
                }
            }
        }
        groups.push(group);
    });
    return groups;
}

/** Zwei Zellen mit gleichem Schlüssel schaden nicht, der Abstand wird ohnehin geprüft. */
const hash = ([x, y, z]: Vec3): number => (x * 73_856_093) ^ (y * 19_349_663) ^ (z * 83_492_791);

/** Mittelpunkt auf der Kugel, damit eine Gruppe an der Datumsgrenze nicht auf der falschen Seite der Erde landet. */
export function centerOf(points: readonly Located[]): [lng: number, lat: number] {
    if (points.length === 1) return [points[0].lng, points[0].lat];
    const sum = [0, 0, 0];
    for (const { lng, lat } of points) toSphere(lng, lat).forEach((value, i) => (sum[i] += value));
    return fromSphere([sum[0], sum[1], sum[2]]);
}

/** Nächste Stufe, auf der die Gruppe in mehrere Teile zerfällt, höchstens `maxLevel`. */
export function splitLevel(points: readonly Located[], level: number, maxLevel: number, isGlobe: boolean, radius: number): number {
    for (let next = level + 0.5; next < maxLevel; next += 0.5) {
        if (groupNearby(points, next, isGlobe, radius).length > 1) return next;
    }
    return maxLevel;
}

/** Fächert Marker am selben Ort spiralförmig auf, in Bildschirmpunkten. */
export function spiralOffset(index: number, spacing: number): [number, number] {
    const angle = index * 2.399963;
    const distance = spacing * Math.sqrt(index + 0.5);
    return [Math.round(distance * Math.cos(angle)), Math.round(distance * Math.sin(angle))];
}
