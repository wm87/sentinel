import { describe, expect, it } from 'vitest';
import data from '../src/data/plates.json';
import { plateName, toLngLats, type RawBoundary } from '../src/domain/plates';

const boundaries = data.boundaries as unknown as RawBoundary[];

describe('Tektonische Platten', () => {
    it('enthält alle Grenzen des Modells PB2002 samt Quelle und Lizenz', () => {
        expect(boundaries).toHaveLength(241);
        expect(boundaries.filter((row) => row[2] === 1)).toHaveLength(65);
        expect(data.source).toContain('Peter Bird');
        expect(data.license).toContain('Open Data Commons Attribution');
    });

    it('kennt jede Platte in beiden Sprachen', () => {
        const codes = new Set(boundaries.flatMap(([a, b]) => [a, b]));
        expect(codes.size).toBe(52);
        for (const code of codes) {
            expect(plateName(code, 'de'), code).not.toBe(code);
            expect(plateName(code, 'en'), code).not.toBe(code);
        }
        expect(plateName('XX', 'de')).toBe('XX');
    });

    it('hat nur gültige Koordinaten und keine Linie quer über die Karte', () => {
        for (const [a, b, , coords] of boundaries) {
            expect(coords.length % 2).toBe(0);
            const points = toLngLats(coords);
            expect(points.length).toBeGreaterThan(1);
            points.forEach(([lng, lat], i) => {
                expect(Math.abs(lat)).toBeLessThanOrEqual(90);
                expect(Math.abs(lng)).toBeLessThanOrEqual(180);
                if (i > 0) expect(Math.abs(lng - points[i - 1][0]), `${a}-${b}`).toBeLessThan(90);
            });
        }
    });

    it('macht aus der Koordinatenliste Punkte', () => {
        expect(toLngLats([10, 50, -20, -30])).toEqual([
            [10, 50],
            [-20, -30]
        ]);
    });
});
