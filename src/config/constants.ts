import type { DisasterType, DisasterTypeMeta, SourceId } from '../types/disaster';

export const APP_CONFIG = {
    USGS_WEEK_URL: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_week.geojson',
    USGS_MONTH_URL: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson',
    EONET_URL: 'https://eonet.gsfc.nasa.gov/api/v3/events',
    GDACS_URL: 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH',
    TILE_URL: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    DEFAULT_CENTER: [20, 0] as [number, number],
    DEFAULT_ZOOM: 2,
    /** So weit reicht der vollständige USGS-Feed zurück. Ältere Beben gibt es nur ab MONTH_MIN_MAG. */
    FULL_FEED_DAYS: 7,
    MONTH_MIN_MAG: 2.5,
    MAX_DAYS: 30,
    REQUEST_TIMEOUT_MS: 15_000,
    RETRY_ATTEMPTS: 2,
    /** Spätestens dann verschwindet der Startbildschirm, auch wenn eine Quelle noch lädt. */
    BOOT_MAX_WAIT_MS: 6_000,
    TICKER_LIMIT: 40,
    LIST_LIMIT: 200,
    ALERT_LIMIT: 25
} as const;

/** Schwellenwerte der Einstufung. Beschrieben im README unter „Einstufung“. */
export const SEVERITY_RULES = {
    QUAKE_CRITICAL_MAG: 6.0,
    QUAKE_WARNING_MAG: 5.0,
    /** Hurrikan der Kategorie 3. */
    WIND_CRITICAL_KMH: 178,
    /** Tropischer Sturm. */
    WIND_WARNING_KMH: 63,
    /** Darunter fallen vor allem jahreszeitliche Savannenbrände, die GDACS mit Grün bewertet. */
    FIRE_WARNING_HA: 50_000,
    TSUNAMI_NOTICE_MAG: 6.5,
    /** Üblich sind weltweit rund 15 Warnungen in 72 Stunden, meist Beben ab M 5. */
    THREAT_MODERATE_COUNT: 20,
    THREAT_WINDOW_MS: 72 * 3_600_000
} as const;

export const DISASTER_TYPES: Record<DisasterType, DisasterTypeMeta> = {
    earthquake: { color: '#ff4d5e', icon: 'earthquake', labelDe: 'Erdbeben', labelEn: 'Earthquake' },
    volcano: { color: '#ff6600', icon: 'volcano', labelDe: 'Vulkan', labelEn: 'Volcano' },
    tsunami: { color: '#00ccff', icon: 'tsunami', labelDe: 'Tsunami-Hinweis', labelEn: 'Tsunami notice' },
    hurricane: { color: '#cc66ff', icon: 'hurricane', labelDe: 'Wirbelsturm', labelEn: 'Cyclone' },
    flood: { color: '#5c98ff', icon: 'flood', labelDe: 'Überschwemmung', labelEn: 'Flood' },
    wildfire: { color: '#ff9226', icon: 'wildfire', labelDe: 'Waldbrand', labelEn: 'Wildfire' },
    storm: { color: '#99b5ff', icon: 'storm', labelDe: 'Sturm', labelEn: 'Storm' },
    drought: { color: '#ffcc00', icon: 'drought', labelDe: 'Dürre', labelEn: 'Drought' },
    other: { color: '#b4b4b4', icon: 'other', labelDe: 'Sonstige', labelEn: 'Other' }
};

export const ALL_TYPES = Object.keys(DISASTER_TYPES) as DisasterType[];

export const SOURCE_NAMES: Record<SourceId, string> = {
    usgs: 'USGS',
    eonet: 'NASA EONET',
    gdacs: 'GDACS'
};

export const EONET_CATEGORY_MAP: Record<string, DisasterType> = {
    wildfires: 'wildfire',
    volcanoes: 'volcano',
    severeStorms: 'storm',
    floods: 'flood',
    drought: 'drought'
};

/** Alles außer Waldbränden. Eis, Wasserfärbung und menschengemachte Ereignisse sind keine Katastrophenlage. */
export const EONET_CATEGORIES = [
    'severeStorms',
    'volcanoes',
    'floods',
    'drought',
    'landslides',
    'dustHaze',
    'tempExtremes',
    'snow'
] as const;

export const GDACS_TYPE_MAP: Record<string, DisasterType> = {
    EQ: 'earthquake',
    TC: 'hurricane',
    FL: 'flood',
    VO: 'volcano',
    DR: 'drought',
    WF: 'wildfire'
};
