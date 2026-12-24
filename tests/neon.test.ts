import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import { ALL_TYPES, DISASTER_TYPES } from '../src/config/constants';
import { paintNeon } from '../src/domain/neon';

const LAND = [242, 239, 233];
const WATER = [170, 211, 223];
const WHITE = [255, 255, 255];
const TEXT = [90, 70, 95];
const SIZE = 32;

function paint(colorAt: (x: number, y: number) => number[]): (x: number, y: number) => number[] {
    const px = new Uint8ClampedArray(SIZE * SIZE * 4);
    for (let i = 0; i < SIZE * SIZE; i++) px.set([...colorAt(i % SIZE, Math.floor(i / SIZE)), 255], i * 4);
    paintNeon(px, SIZE);
    return (x, y) => [...px.slice((y * SIZE + x) * 4, (y * SIZE + x) * 4 + 4)];
}

describe('Neon-Kacheln', () => {
    it('lässt nur die Küste leuchten', () => {
        const at = paint((x) => (x < 16 ? LAND : WATER));
        const [r, g, b, a] = at(16, 10);
        expect(g).toBeGreaterThan(200);
        expect(b).toBeGreaterThan(200);
        expect(r).toBeLessThan(40);
        expect(a).toBe(255);
        expect(Math.max(...at(31, 10).slice(0, 3))).toBeLessThan(40);
        expect(Math.max(...at(1, 10).slice(0, 3))).toBeLessThan(80);
    });

    it('leuchtet am Kachelrand gleich hell wie in der Mitte, sonst sähe man die Nähte', () => {
        const at = paint((x) => (x < 16 ? LAND : WATER));
        for (const x of [16, 18, 20]) expect(at(x, 0)).toEqual(at(x, 15));
    });

    it('hält weiße Schriftränder im Meer nicht für Küsten', () => {
        const at = paint((x, y) => (x > 10 && x < 20 && y > 10 && y < 20 ? WHITE : WATER));
        expect(Math.max(...at(10, 15).slice(0, 3))).toBeLessThan(40);
    });

    it('macht dunkle Schrift hell', () => {
        const at = paint((x) => (x === 9 ? TEXT : LAND));
        expect(Math.min(...at(9, 9).slice(0, 3))).toBeGreaterThan(110);
    });
});

describe('Symbole', () => {
    it('hat für jeden verwendeten Verweis eine Zeichnung', () => {
        const drawn = new Set([...indexHtml.matchAll(/<symbol id="i-([\w-]+)"/g)].map((m) => m[1]));
        const used = [...indexHtml.matchAll(/href="#i-([\w-]+)"/g)].map((m) => m[1]);
        for (const name of [...used, ...ALL_TYPES.map((type) => DISASTER_TYPES[type].icon)]) {
            expect(drawn, name).toContain(name);
        }
        for (const name of ['export', 'pause', 'play', 'list', 'target', 'link', 'close']) {
            expect(drawn, name).toContain(name);
        }
    });
});
