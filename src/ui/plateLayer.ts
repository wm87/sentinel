import type { Map as GlMap } from 'maplibre-gl';

import data from '../data/plates.json';
import { plateName, toLngLats, type RawBoundary } from '../domain/plates';
import { translate } from '../i18n/translations';
import type { Lang } from '../types/disaster';
import { create } from '../utils/dom';

export const PLATE_LAYER = 'plates';

const ATTRIBUTION =
    '<a href="https://github.com/fraxen/tectonicplates" target="_blank" rel="noopener">PB2002: P. Bird, H. Ahlenius/Nordpil</a>' +
    ' (<a href="http://opendatacommons.org/licenses/by/1.0/" target="_blank" rel="noopener">ODC-BY</a>)';

export function addPlateLayer(map: GlMap, beforeId: string): void {
    const boundaries = data.boundaries as unknown as RawBoundary[];
    map.addSource(PLATE_LAYER, {
        type: 'geojson',
        attribution: ATTRIBUTION,
        data: {
            type: 'FeatureCollection',
            features: boundaries.map(([plateA, plateB, subduction, coords]) => ({
                type: 'Feature',
                properties: { plateA, plateB, subduction },
                geometry: { type: 'LineString', coordinates: toLngLats(coords) }
            }))
        }
    });
    // Subduktionszonen unterscheiden sich auch in der Strichstärke, nicht nur in der Farbe.
    const bySubduction = <T extends string | number>(yes: T, no: T): ['case', ['==', ['get', string], number], T, T] => [
        'case',
        ['==', ['get', 'subduction'], 1],
        yes,
        no
    ];
    map.addLayer(
        {
            id: PLATE_LAYER,
            type: 'line',
            source: PLATE_LAYER,
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
                'line-color': bySubduction('#ff5cc8', '#ffe08a'),
                'line-opacity': bySubduction(0.9, 0.6),
                'line-width': bySubduction(2.75, 1.25)
            }
        },
        beforeId
    );
}

export function plateTooltip({ plateA, plateB, subduction }: Record<string, unknown>, lang: Lang): Node[] {
    return [
        create('strong', '', translate(subduction === 1 ? 'plate_subduction' : 'plate_boundary', lang)),
        ...[plateA, plateB].map((code) => create('div', '', plateName(String(code), lang)))
    ];
}
