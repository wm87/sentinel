import { describe, expect, it } from 'vitest';
import { centerOf, groupNearby, spiralOffset, splitLevel } from '../src/domain/cluster';
import {
    dot,
    flatOverviewZoom,
    fromSphere,
    globeRadius,
    graticule,
    horizonCos,
    levelForSilhouette,
    levelFromZoom,
    shiftLat,
    silhouetteRadius,
    toContinuousLine,
    toFlat,
    toSphere,
    zoomFromLevel
} from '../src/domain/globe';

const point = (lng: number, lat: number): { lng: number; lat: number } => ({ lng, lat });

describe('Globus', () => {
    it('rechnet Orte auf die Kugel und zurück', () => {
        for (const [lng, lat] of [[0, 0], [179.5, -60], [-120, 45], [30, 89]]) {
            const [backLng, backLat] = fromSphere(toSphere(lng, lat));
            expect(backLng).toBeCloseTo(lng, 6);
            expect(backLat).toBeCloseTo(lat, 6);
        }
    });

    it('findet die Stufe, bei der die Kugel genau in die Karte passt', () => {
        for (const height of [320, 720, 1400]) {
            const distance = height * 1.5;
            const level = levelForSilhouette(height * 0.44, distance);
            expect(silhouetteRadius(globeRadius(level), distance)).toBeCloseTo(height * 0.44, 6);
        }
    });

    it('hält die Stufe beim Drehen nach Norden gleich', () => {
        const zoom = zoomFromLevel(2, 60);
        expect(zoom).toBeCloseTo(1, 6);
        expect(levelFromZoom(zoom, 60)).toBeCloseTo(2, 6);
        expect(Number.isFinite(levelFromZoom(1, 90))).toBe(true);
    });

    it('zeigt nur die Vorderseite der Erde', () => {
        const horizon = horizonCos(globeRadius(1.8), 1000);
        const middle = toSphere(10, 0);
        expect(dot(toSphere(40, 0), middle)).toBeGreaterThan(horizon);
        // Bei 90 Grad Abstand liegt der Ort schon hinter dem Horizont, weil die Kamera nah steht.
        expect(dot(toSphere(100, 0), middle)).toBeLessThan(horizon);
        expect(dot(toSphere(-170, 0), middle)).toBeLessThan(horizon);
    });

    it('verschiebt die Bildmitte um die verlangten Punkte nach Süden', () => {
        const lat = shiftLat(48, 200, 5);
        expect(toFlat(0, 48, 5)[1] - toFlat(0, lat, 5)[1]).toBeCloseTo(200, 6);
        expect(shiftLat(48, 0, 5)).toBeCloseTo(48, 9);
    });

    it('füllt mit der flachen Karte jedes Seitenverhältnis', () => {
        expect(512 * 2 ** flatOverviewZoom(1200, 700)).toBeCloseTo(1200, 6);
        expect(512 * 2 ** flatOverviewZoom(375, 600)).toBeCloseTo(600, 6);
    });

    it('zeichnet das Gradnetz ohne doppelte Linie an der Datumsgrenze', () => {
        const lines = graticule(30);
        expect(lines).toHaveLength(12 + 5);
        expect(lines.filter((line) => line.every(([lng]) => Math.abs(lng) === 180))).toHaveLength(1);
    });

    it('führt Zugbahnen über die Datumsgrenze weiter, statt um die Welt zu springen', () => {
        expect(toContinuousLine([[10, 178], [11, -179], [12, -175]])).toEqual([[178, 10], [181, 11], [185, 12]]);
        expect(toContinuousLine([[10, -178], [11, 179]])).toEqual([[-178, 10], [-181, 11]]);
    });
});

describe('Cluster', () => {
    it('fasst nahe Orte zusammen, auch über die Datumsgrenze', () => {
        const events = [point(179.8, 10), point(-179.8, 10), point(0, 10)];
        const groups = groupNearby(events, 2, true, 56);
        expect(groups.map((group) => group.length)).toEqual([2, 1]);
        const [lng, lat] = centerOf(groups[0]);
        expect(Math.abs(lng)).toBeCloseTo(180, 3);
        expect(lat).toBeCloseTo(10, 1);
    });

    it('verliert kein Ereignis und zählt keines doppelt', () => {
        const events = Array.from({ length: 1500 }, (_, i) => point(((i * 137.5) % 360) - 180, ((i * 61.8) % 170) - 85));
        for (const isGlobe of [true, false]) {
            const groups = groupNearby(events, 2, isGlobe, 56);
            expect(new Set(groups.flat()).size).toBe(events.length);
            expect(groups.flat()).toHaveLength(events.length);
            expect(groups.length).toBeLessThan(events.length / 3);
        }
    });

    it('bildet auf dem Globus auch in hohen Breiten gleich große Gruppen', () => {
        // Fünf Längengrade sind am Äquator viel weiter auseinander als bei 80 Grad Nord.
        const size = (lat: number): number => groupNearby([point(0, lat), point(5, lat)], 4, true, 56).length;
        expect(size(0)).toBe(2);
        expect(size(80)).toBe(1);
    });

    it('findet die Stufe, auf der eine Gruppe zerfällt', () => {
        const near = [point(10, 50), point(10.5, 50)];
        const level = splitLevel(near, 2, 13, true, 56);
        expect(level).toBeGreaterThan(2);
        expect(level).toBeLessThan(13);
        expect(groupNearby(near, level, true, 56)).toHaveLength(2);
        expect(groupNearby(near, level - 0.5, true, 56)).toHaveLength(1);
        expect(splitLevel([point(10, 50), point(10, 50)], 2, 13, true, 56)).toBe(13);
    });

    it('fächert Marker am selben Ort so auf, dass keiner einen anderen verdeckt', () => {
        const spots = Array.from({ length: 40 }, (_, i) => spiralOffset(i, 21));
        for (const [i, a] of spots.entries()) {
            for (const b of spots.slice(i + 1)) expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(24);
        }
    });
});
