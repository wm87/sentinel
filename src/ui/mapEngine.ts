/** Die Karten-Engine ist der größte Teil der App. Sie wird deshalb getrennt geladen, während die Daten schon kommen. */
import 'maplibre-gl/dist/maplibre-gl.css';
import { addProtocol, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

import { createNeonLoader, NEON_PROTOCOL } from './neonTiles';

setWorkerUrl(workerUrl);
addProtocol(NEON_PROTOCOL, createNeonLoader());

export { AttributionControl, Map, Marker, NavigationControl } from 'maplibre-gl';
