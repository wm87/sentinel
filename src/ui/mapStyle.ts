import type { FeatureCollection, Geometry, Point } from 'geojson';
import type { StyleSpecification } from 'maplibre-gl';

import { graticule } from '../domain/globe';
import { NEON_TILE_URL } from './neonTiles';

export const HEAT_LAYER = 'heat';
export const DOT_LAYER = 'dots';
export const EVENT_SOURCE = 'events';
export const TRACK_SOURCE = 'track';

export type EventFeatures = FeatureCollection<
    Point,
    { id: string; weight: number; minor: boolean; radius: number; color: string }
>;

export const noFeatures = <G extends Geometry, P>(): FeatureCollection<G, P> => ({
    type: 'FeatureCollection',
    features: []
});

export function createMapStyle(isGlobe: boolean): StyleSpecification {
    return {
        version: 8,
        projection: { type: isGlobe ? 'globe' : 'mercator' },
        sources: {
            osm: {
                type: 'raster',
                tiles: [NEON_TILE_URL],
                tileSize: 256,
                maxzoom: 19,
                attribution:
                    '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
            },
            graticule: {
                type: 'geojson',
                data: {
                    type: 'Feature',
                    properties: {},
                    geometry: { type: 'MultiLineString', coordinates: graticule(30) }
                }
            },
            [EVENT_SOURCE]: { type: 'geojson', data: noFeatures() },
            [TRACK_SOURCE]: { type: 'geojson', data: noFeatures() }
        },
        layers: [
            { id: 'sea', type: 'background', paint: { 'background-color': '#040715' } },
            { id: 'osm', type: 'raster', source: 'osm', paint: { 'raster-fade-duration': 200 } },
            {
                id: 'graticule',
                type: 'line',
                source: 'graticule',
                maxzoom: 5,
                paint: { 'line-color': '#00f0ff', 'line-opacity': 0.16, 'line-width': 1 }
            },
            {
                id: HEAT_LAYER,
                type: 'heatmap',
                source: EVENT_SOURCE,
                layout: { visibility: 'none' },
                paint: {
                    'heatmap-weight': ['get', 'weight'],
                    'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 0, 16, 5, 34, 10, 60],
                    'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 0, 0.7, 5, 1.4],
                    'heatmap-opacity': 0.85,
                    'heatmap-color': [
                        'interpolate',
                        ['linear'],
                        ['heatmap-density'],
                        0,
                        'rgba(58, 28, 255, 0)',
                        0.2,
                        '#3a1cff',
                        0.45,
                        '#b026ff',
                        0.65,
                        '#ff2a8a',
                        0.85,
                        '#ff9d00',
                        1,
                        '#fcee0a'
                    ]
                }
            },
            {
                id: DOT_LAYER,
                type: 'circle',
                source: EVENT_SOURCE,
                filter: ['get', 'minor'],
                layout: { visibility: 'none' },
                paint: {
                    'circle-radius': ['get', 'radius'],
                    'circle-color': ['get', 'color'],
                    'circle-opacity': 0.75,
                    'circle-stroke-color': '#05030c',
                    'circle-stroke-width': 1
                }
            },
            {
                id: 'track-line',
                type: 'line',
                source: TRACK_SOURCE,
                layout: { 'line-join': 'round', 'line-cap': 'round' },
                paint: { 'line-color': ['get', 'color'], 'line-opacity': 0.8, 'line-width': 2 }
            },
            {
                id: 'track-points',
                type: 'circle',
                source: TRACK_SOURCE,
                paint: { 'circle-color': ['get', 'color'], 'circle-radius': 2.5 }
            }
        ]
    };
}
