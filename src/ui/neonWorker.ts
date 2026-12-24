import { paintNeon } from '../domain/neon';

/** Lädt Kartenkacheln und färbt sie um. Läuft neben der Oberfläche, damit das Drehen des Globus nicht ruckelt. */

export type TileRequest = { id: number; url: string } | { id: number; cancel: true };
export type TileResponse = { id: number; tile: ImageBitmap } | { id: number; error: string };

const TILE_SIZE = 256;

const scope = self as unknown as {
    onmessage: ((e: MessageEvent<TileRequest>) => void) | null;
    postMessage(message: TileResponse, transfer?: Transferable[]): void;
};
const running = new Map<number, AbortController>();
const context = new OffscreenCanvas(TILE_SIZE, TILE_SIZE).getContext('2d', { willReadFrequently: true });

scope.onmessage = ({ data }) => {
    if ('cancel' in data) running.get(data.id)?.abort();
    else void load(data.id, data.url);
};

async function load(id: number, url: string): Promise<void> {
    const controller = new AbortController();
    running.set(id, controller);
    try {
        if (!context) throw new Error('Canvas nicht verfügbar');
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error(`Kachel: HTTP ${response.status}`);
        const image = await createImageBitmap(await response.blob());
        context.drawImage(image, 0, 0, TILE_SIZE, TILE_SIZE);
        image.close();
        const pixels = context.getImageData(0, 0, TILE_SIZE, TILE_SIZE);
        paintNeon(pixels.data, TILE_SIZE);
        const tile = await createImageBitmap(pixels);
        scope.postMessage({ id, tile }, [tile]);
    } catch (err) {
        scope.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
    } finally {
        running.delete(id);
    }
}
