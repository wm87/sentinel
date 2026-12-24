import { ALL_TYPES, APP_CONFIG } from '../config/constants';
import type { DisasterType, FilterState, Lang, LayerState } from '../types/disaster';

const STORAGE_KEY = 'sentinel.settings.v1';

export interface Settings extends FilterState, LayerState {
    lang: Lang;
    refreshMinutes: number;
    autoRefresh: boolean;
    fx: boolean;
    collapsed: string[];
}

export const defaultFilter = (): FilterState => ({
    activeTypes: new Set(ALL_TYPES),
    minMag: 0,
    maxDays: 7,
    query: ''
});

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
    return typeof value === 'number' && value >= min && value <= max ? value : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

export function loadSettings(): Settings {
    let raw: Record<string, unknown> = {};
    try {
        const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
        if (parsed && typeof parsed === 'object') raw = parsed as Record<string, unknown>;
    } catch {
        // Gesperrter Speicher oder beschädigter Eintrag: mit Standardwerten starten.
    }

    const types = Array.isArray(raw.activeTypes)
        ? ALL_TYPES.filter((type) => (raw.activeTypes as unknown[]).includes(type))
        : ALL_TYPES;

    return {
        lang: raw.lang === 'en' ? 'en' : 'de',
        activeTypes: new Set<DisasterType>(types),
        minMag: clampNumber(raw.minMag, 0, 8.5, 0),
        maxDays: clampNumber(raw.maxDays, 1, APP_CONFIG.MAX_DAYS, 7),
        query: '',
        refreshMinutes: clampNumber(raw.refreshMinutes, 1, 30, 5),
        autoRefresh: bool(raw.autoRefresh, true),
        fx: bool(raw.fx, true),
        globe: bool(raw.globe, true),
        clustering: bool(raw.clustering, true),
        heatmap: bool(raw.heatmap, false),
        plates: bool(raw.plates, false),
        labels: bool(raw.labels, true),
        collapsed: Array.isArray(raw.collapsed) ? raw.collapsed.filter((c) => typeof c === 'string') : []
    };
}

export function saveSettings(settings: Settings): void {
    const { query: _query, activeTypes, ...rest } = settings;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...rest, activeTypes: [...activeTypes] }));
    } catch {
        // Ohne Speicher gelten die Einstellungen nur für diese Sitzung.
    }
}
