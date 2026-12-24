import type { AddProtocolAction } from 'maplibre-gl';

import { APP_CONFIG } from '../config/constants';
import type { TileRequest, TileResponse } from './neonWorker';

export const NEON_PROTOCOL = 'neon';
export const NEON_TILE_URL = `${NEON_PROTOCOL}://{z}/{x}/{y}`;

interface PendingTile {
    resolve: (tile: ImageBitmap) => void;
    reject: (error: Error) => void;
}

/** Beantwortet Kachelanfragen der Karte mit umgefärbten OpenStreetMap-Kacheln. */
export function createNeonLoader(): AddProtocolAction {
    const worker = new Worker(new URL('./neonWorker.ts', import.meta.url), { type: 'module' });
    const pending = new Map<number, PendingTile>();
    let lastId = 0;

    worker.onmessage = ({ data }: MessageEvent<TileResponse>) => {
        const request = pending.get(data.id);
        pending.delete(data.id);
        if ('error' in data) request?.reject(new Error(data.error));
        // Inzwischen abgebrochen: Das Bild würde sonst Speicher belegen.
        else if (!request) data.tile.close();
        else request.resolve(data.tile);
    };
    worker.onerror = () => {
        for (const { reject } of pending.values()) reject(new Error('Kachel-Worker ausgefallen'));
        pending.clear();
    };
    const send = (message: TileRequest): void => worker.postMessage(message);

    return async ({ url }, { signal }) => {
        const [z, x, y] = url.slice(NEON_PROTOCOL.length + 3).split('/');
        const id = ++lastId;
        const data = await new Promise<ImageBitmap>((resolve, reject) => {
            pending.set(id, { resolve, reject });
            signal.addEventListener('abort', () => {
                if (!pending.delete(id)) return;
                send({ id, cancel: true });
                reject(new DOMException('Kachel nicht mehr nötig', 'AbortError'));
            });
            send({ id, url: APP_CONFIG.TILE_URL.replace('{z}', z).replace('{x}', x).replace('{y}', y) });
        });
        return { data };
    };
}
