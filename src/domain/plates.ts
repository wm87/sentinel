import type { Lang } from '../types/disaster';

/** So stehen die Grenzen in data/plates.json: Platte A, Platte B, Subduktion (0/1), [lng, lat, lng, lat, …]. */
export type RawBoundary = [plateA: string, plateB: string, subduction: number, coords: number[]];

/** Plattenkürzel nach dem Modell PB2002 von Peter Bird. */
const PLATE_NAMES: Record<string, Record<Lang, string>> = {
    AF: { de: 'Afrikanische Platte', en: 'African plate' },
    AM: { de: 'Amur-Platte', en: 'Amur plate' },
    AN: { de: 'Antarktische Platte', en: 'Antarctic plate' },
    AP: { de: 'Altiplano-Platte', en: 'Altiplano plate' },
    AR: { de: 'Arabische Platte', en: 'Arabian plate' },
    AS: { de: 'Ägäische Platte', en: 'Aegean Sea plate' },
    AT: { de: 'Anatolische Platte', en: 'Anatolian plate' },
    AU: { de: 'Australische Platte', en: 'Australian plate' },
    BH: { de: 'Vogelkop-Platte', en: "Bird's Head plate" },
    BR: { de: 'Balmoral-Riff-Platte', en: 'Balmoral Reef plate' },
    BS: { de: 'Bandasee-Platte', en: 'Banda Sea plate' },
    BU: { de: 'Burma-Platte', en: 'Burma plate' },
    CA: { de: 'Karibische Platte', en: 'Caribbean plate' },
    CL: { de: 'Karolinen-Platte', en: 'Caroline plate' },
    CO: { de: 'Cocos-Platte', en: 'Cocos plate' },
    CR: { de: 'Conway-Riff-Platte', en: 'Conway Reef plate' },
    EA: { de: 'Osterinsel-Platte', en: 'Easter plate' },
    EU: { de: 'Eurasische Platte', en: 'Eurasian plate' },
    FT: { de: 'Futuna-Platte', en: 'Futuna plate' },
    GP: { de: 'Galápagos-Platte', en: 'Galápagos plate' },
    IN: { de: 'Indische Platte', en: 'Indian plate' },
    JF: { de: 'Juan-de-Fuca-Platte', en: 'Juan de Fuca plate' },
    JZ: { de: 'Juan-Fernández-Platte', en: 'Juan Fernández plate' },
    KE: { de: 'Kermadec-Platte', en: 'Kermadec plate' },
    MA: { de: 'Marianen-Platte', en: 'Mariana plate' },
    MN: { de: 'Manus-Platte', en: 'Manus plate' },
    MO: { de: 'Maoke-Platte', en: 'Maoke plate' },
    MS: { de: 'Molukkensee-Platte', en: 'Molucca Sea plate' },
    NA: { de: 'Nordamerikanische Platte', en: 'North American plate' },
    NB: { de: 'Nordbismarck-Platte', en: 'North Bismarck plate' },
    ND: { de: 'Nordanden-Platte', en: 'North Andes plate' },
    NH: { de: 'Neue-Hebriden-Platte', en: 'New Hebrides plate' },
    NI: { de: 'Niuafoʻou-Platte', en: 'Niuafoʻou plate' },
    NZ: { de: 'Nazca-Platte', en: 'Nazca plate' },
    OK: { de: 'Ochotskische Platte', en: 'Okhotsk plate' },
    ON: { de: 'Okinawa-Platte', en: 'Okinawa plate' },
    PA: { de: 'Pazifische Platte', en: 'Pacific plate' },
    PM: { de: 'Panama-Platte', en: 'Panama plate' },
    PS: { de: 'Philippinische Platte', en: 'Philippine Sea plate' },
    RI: { de: 'Rivera-Platte', en: 'Rivera plate' },
    SA: { de: 'Südamerikanische Platte', en: 'South American plate' },
    SB: { de: 'Südbismarck-Platte', en: 'South Bismarck plate' },
    SC: { de: 'Scotia-Platte', en: 'Scotia plate' },
    SL: { de: 'Shetland-Platte', en: 'Shetland plate' },
    SO: { de: 'Somalia-Platte', en: 'Somali plate' },
    SS: { de: 'Salomonensee-Platte', en: 'Solomon Sea plate' },
    SU: { de: 'Sunda-Platte', en: 'Sunda plate' },
    SW: { de: 'Süd-Sandwich-Platte', en: 'South Sandwich plate' },
    TI: { de: 'Timor-Platte', en: 'Timor plate' },
    TO: { de: 'Tonga-Platte', en: 'Tonga plate' },
    WL: { de: 'Woodlark-Platte', en: 'Woodlark plate' },
    YA: { de: 'Yangtze-Platte', en: 'Yangtze plate' }
};

export const plateName = (code: string, lang: Lang): string => PLATE_NAMES[code]?.[lang] ?? code;

/** Wandelt die flache Koordinatenliste in Punkte aus [lng, lat] um. */
export function toLngLats(coords: number[]): [number, number][] {
    const points: [number, number][] = [];
    for (let i = 0; i + 1 < coords.length; i += 2) points.push([coords[i], coords[i + 1]]);
    return points;
}
