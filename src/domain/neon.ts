type Rgb = readonly [number, number, number];

const LAND: Rgb = [29, 17, 62];
const WATER: Rgb = [4, 7, 21];
/** Weiße Schriftränder und Graues, das weder klar Land noch Wasser ist. */
const NEUTRAL: Rgb = [15, 11, 38];
const LAND_DOT: Rgb = [92, 58, 176];
const COAST: Rgb = [0, 232, 255];
const INK: Rgb = [205, 190, 255];
const VEGETATION: Rgb = [0, 58, 52];
const ROAD_MAJOR: Rgb = [255, 42, 138];
const ROAD_MINOR: Rgb = [255, 176, 40];

const DOT_SPACING = 4;
const GLOW_RADIUS = 3;

/**
 * Färbt eine helle OpenStreetMap-Kachel in ein Hologramm um: dunkles Land mit Punktraster, leuchtende
 * Küsten, Straßen als Neonlinien. Arbeitet direkt auf den RGBA-Werten einer quadratischen Kachel.
 */
export function paintNeon(px: Uint8ClampedArray, size: number): void {
    const count = size * size;
    const isLand = new Uint8Array(count);
    const isWater = new Uint8Array(count);
    for (let i = 0, p = 0; i < count; i++, p += 4) {
        const blueness = px[p + 2] - px[p];
        if (blueness >= 28 && px[p + 2] > 150) isWater[i] = 1;
        else if (blueness <= -4 && px[p] > 150) isLand[i] = 1;
    }

    const coast = findCoast(isLand, isWater, size);
    const glow = blur(blur(coast, size), size);

    for (let i = 0, p = 0; i < count; i++, p += 4) {
        const r = px[p];
        const g = px[p + 1];
        const b = px[p + 2];
        const base = isWater[i] ? WATER : isLand[i] ? LAND : NEUTRAL;

        // Alles, was deutlich dunkler ist als die Flächen: Schrift, Grenzen, Bahnlinien.
        const dark = clamp01((205 - Math.max(r, g, b)) / 205);
        const ink = 1 - (1 - dark) ** 2;
        const green = clamp01((g - Math.max(r, b) - 8) / 40);
        // OSM zeichnet große Straßen rötlich, kleinere gelblich.
        const road = clamp01((r - b - 34) / 60) * clamp01((r - 200) / 30);
        const major = clamp01((r - g - 30) / 45);
        const x = i % size;
        const y = (i / size) | 0;
        const dot = isLand[i] && x % DOT_SPACING === 0 && y % DOT_SPACING === 0 ? 1 - ink : 0;
        const line = coast[i] * 0.75 + Math.min(1, glow[i] * 1.6) * 0.55;

        for (let c = 0; c < 3; c++) {
            const roadColor = ROAD_MINOR[c] + (ROAD_MAJOR[c] - ROAD_MINOR[c]) * major;
            px[p + c] =
                base[c] +
                dot * (LAND_DOT[c] - base[c]) +
                green * VEGETATION[c] +
                road * roadColor * 0.6 +
                ink * INK[c] * 0.85 +
                line * COAST[c];
        }
    }
}

/** Wasserpunkte mit Land in höchstens zwei Punkten Abstand. Dazwischen liegt die Kantenglättung. */
function findCoast(isLand: Uint8Array, isWater: Uint8Array, size: number): Float32Array {
    const coast = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const i = y * size + x;
            if (!isWater[i]) continue;
            for (let d = 1; d <= 2; d++) {
                if (
                    (x >= d && isLand[i - d]) ||
                    (x < size - d && isLand[i + d]) ||
                    (y >= d && isLand[i - d * size]) ||
                    (y < size - d && isLand[i + d * size])
                ) {
                    coast[i] = d === 1 ? 1 : 0.7;
                    break;
                }
            }
        }
    }
    return coast;
}

/** Mittelwert über ein Quadrat. Am Rand zählt nur, was in der Kachel liegt, damit keine Naht entsteht. */
function blur(source: Float32Array, size: number): Float32Array {
    return blurPass(blurPass(source, size, 1, size), size, size, 1);
}

function blurPass(source: Float32Array, size: number, step: number, lineStep: number): Float32Array {
    const result = new Float32Array(source.length);
    for (let line = 0; line < size; line++) {
        const start = line * lineStep;
        let sum = 0;
        let n = 0;
        for (let k = 0; k < GLOW_RADIUS; k++, n++) sum += source[start + k * step];
        for (let k = 0; k < size; k++) {
            if (k + GLOW_RADIUS < size) {
                sum += source[start + (k + GLOW_RADIUS) * step];
                n++;
            }
            if (k - GLOW_RADIUS - 1 >= 0) {
                sum -= source[start + (k - GLOW_RADIUS - 1) * step];
                n--;
            }
            result[start + k * step] = sum / n;
        }
    }
    return result;
}

const clamp01 = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value);
