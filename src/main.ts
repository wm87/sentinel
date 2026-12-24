import '@fontsource/chakra-petch/400.css';
import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource/orbitron/700.css';
import '@fontsource/orbitron/900.css';
import '@fontsource/share-tech-mono/400.css';
import './styles/sentinel.css';

import { ALL_TYPES, APP_CONFIG, DISASTER_TYPES, SOURCE_NAMES } from './config/constants';
import { filterEvents } from './domain/filter';
import { mergeSources } from './domain/merge';
import { getSeverity, getThreatLevel } from './domain/severity';
import { applyTranslations, translate, type TextKey } from './i18n/translations';
import { fetchEonet, fetchGdacs, fetchUsgsMonth, fetchUsgsWeek } from './services/disasterApi';
import { defaultFilter, loadSettings, saveSettings } from './state/settings';
import type { DisasterEvent, DisasterType, LayerState, SourceId, SourceStatus } from './types/disaster';
import { renderAlerts } from './ui/alertsView';
import { DetailPanel } from './ui/detailPanel';
import { Drawer } from './ui/drawer';
import { createIcon, setIconLabel } from './ui/icons';
import { MapManager } from './ui/mapManager';
import { StatsModal } from './ui/statsModal';
import { TickerView } from './ui/tickerView';
import { flushToasts, showToast } from './ui/toast';
import { byId, create } from './utils/dom';
import { downloadCsv } from './utils/exportCsv';
import { formatCount, formatDecimal, formatNumber, formatTime, placeLabel, sizeLabel, typeLabel } from './utils/format';

const SOURCES: SourceId[] = ['usgs', 'eonet', 'gdacs'];
const HOUR_MS = 3_600_000;
const FILTER_DEBOUNCE_MS = 120;

const settings = loadSettings();
const feeds: Record<SourceId, DisasterEvent[]> = { usgs: [], eonet: [], gdacs: [] };
const sourceStatus: Record<SourceId, SourceStatus> = { usgs: 'idle', eonet: 'idle', gdacs: 'idle' };

let quakeMonth: DisasterEvent[] | null = null;
let allEvents: DisasterEvent[] = [];
let filtered: DisasterEvent[] = [];
let selectedId: string | null = null;
let lastUpdate = 0;
let runningRefresh: Promise<void> | null = null;
let refreshTimer = 0;
let filterTimer = 0;
/** Kritische Ereignisse, die beim Start schon da waren, lösen keine Meldung aus. */
let knownCritical: Set<string> | null = null;

let announceFirstData: () => void = () => undefined;
const firstData = new Promise<void>((resolve) => {
    announceFirstData = resolve;
});

const t = (key: TextKey): string => translate(key, settings.lang);

const drawer = new Drawer();
const mapManager = new MapManager((id) => select(id, 'reveal'));
const tickerView = new TickerView((id) => select(id, 'focus'));
const detailPanel = new DetailPanel({ onFocus: (ev) => mapManager.focus(ev), onClose: clearSelection });
const statsModal = new StatsModal(
    () => ({ events: filtered, days: settings.maxDays, lang: settings.lang }),
    flushToasts
);

/* ------------------------------------------------------------- Auswahl */

/** „keep“ lässt den Kartenausschnitt in Ruhe, etwa wenn nur Daten oder Sprache wechseln. */
function select(id: string, view: 'keep' | 'reveal' | 'focus'): void {
    const ev = allEvents.find((item) => item.id === id);
    if (!ev) return;
    selectedId = id;
    drawer.close();
    detailPanel.show(ev, settings.lang);
    mapManager.highlight(ev);
    if (view === 'focus') mapManager.focus(ev);
    else if (view === 'reveal') mapManager.reveal(ev);
}

function clearSelection(): void {
    selectedId = null;
    detailPanel.clear();
    mapManager.highlight(null);
}

/* ------------------------------------------------------------- Anzeige */

function renderTypeFilters(): void {
    byId('filter-list').replaceChildren(
        ...ALL_TYPES.map((type) => {
            const meta = DISASTER_TYPES[type];
            const row = create('label', 'filter-item');
            const checkbox = create('input');
            checkbox.type = 'checkbox';
            checkbox.checked = settings.activeTypes.has(type);
            checkbox.addEventListener('change', () => {
                if (checkbox.checked) settings.activeTypes.add(type);
                else settings.activeTypes.delete(type);
                applyFilters();
            });
            row.style.setProperty('--event-color', meta.color);
            const count = create('span', 'filter-count', '0');
            count.id = `fc-${type}`;
            const name = create('span', 'filter-name', typeLabel(type, settings.lang));
            row.append(checkbox, createIcon(meta.icon, 'filter-icon'), name, count);
            return row;
        })
    );
}

function setActiveTypes(types: DisasterType[]): void {
    settings.activeTypes = new Set(types);
    renderTypeFilters();
    applyFilters();
}

function renderSummary(counts: Record<DisasterType, number>): void {
    const soloType = settings.activeTypes.size === 1 ? [...settings.activeTypes][0] : null;
    for (const type of ALL_TYPES) byId(`fc-${type}`).textContent = formatNumber(counts[type], settings.lang);
    document.querySelectorAll<HTMLButtonElement>('[data-focus-type]').forEach((pill) => {
        const type = pill.dataset.focusType as DisasterType;
        pill.setAttribute('aria-pressed', String(type === soloType));
        pill.title = typeLabel(type, settings.lang);
        const count = pill.querySelector('.pill-count');
        if (count) count.textContent = formatNumber(counts[type], settings.lang);
    });

    const now = Date.now();
    const critical = filtered.filter((ev) => getSeverity(ev) === 'critical').length;
    const lastDay = filtered.filter((ev) => now - ev.time <= 24 * HOUR_MS).length;
    const maxMag = filtered.reduce<number | null>(
        (max, ev) => (ev.magnitude !== null && (max === null || ev.magnitude > max) ? ev.magnitude : max),
        null
    );
    byId('stat-total').textContent = formatNumber(filtered.length, settings.lang);
    byId('stat-critical').textContent = formatNumber(critical, settings.lang);
    byId('stat-max-mag').textContent = maxMag === null ? '—' : formatDecimal(maxMag, settings.lang);
    byId('stat-today').textContent = formatNumber(lastDay, settings.lang);
    byId('map-info-bar').textContent = formatCount(filtered.length, 'events_shown', settings.lang);
}

function renderThreat(): void {
    const level = getThreatLevel(allEvents);
    const el = byId('threat-value');
    el.className = level;
    el.textContent = lastUpdate === 0 ? '—' : t(`threat_${level}`);
}

function renderStatus(): void {
    const states = SOURCES.map((id) => sourceStatus[id]);
    const failed = states.filter((s) => s === 'error').length;
    let state: 'live' | 'loading' | 'partial' | 'offline' = 'live';
    if (!navigator.onLine || failed === SOURCES.length) state = 'offline';
    else if (failed > 0) state = 'partial';
    else if (lastUpdate === 0) state = 'loading';

    byId('status-block').dataset.state = state;
    byId('status-text').textContent = t(state);
    byId('ticker-live').hidden = state === 'offline';
    for (const id of SOURCES) byId(`src-${id}-led`).dataset.state = sourceStatus[id];
    byId('last-update').textContent = lastUpdate
        ? `${t('last_update')}: ${formatTime(lastUpdate, settings.lang)}`
        : '';
    for (const id of ['btn-refresh', 'btn-refresh-drawer']) {
        byId(id).classList.toggle('is-loading', runningRefresh !== null);
    }
}

function renderControls(): void {
    byId('mag-val').textContent = formatDecimal(settings.minMag, settings.lang);
    byId('days-val').textContent = String(settings.maxDays);
    byId('refresh-val').textContent = String(settings.refreshMinutes);
    byId<HTMLInputElement>('mag-slider').value = String(settings.minMag);
    byId<HTMLInputElement>('days-slider').value = String(settings.maxDays);
    byId<HTMLInputElement>('refresh-slider').value = String(settings.refreshMinutes);
    byId('month-note').hidden = settings.maxDays <= APP_CONFIG.FULL_FEED_DAYS;

    const autoButton = byId('btn-autorefresh');
    if (settings.autoRefresh) setIconLabel(autoButton, 'pause', t('auto_pause'));
    else setIconLabel(autoButton, 'play', t('auto_start'));
    byId('btn-fx').setAttribute('aria-checked', String(settings.fx));
    document.body.classList.toggle('fx-off', !settings.fx);
    document.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach((slider) => {
        const { value, min, max, style } = slider;
        style.setProperty('--fill', `${((Number(value) - Number(min)) / (Number(max) - Number(min))) * 100}%`);
    });
    document.querySelectorAll<HTMLElement>('[data-layer]').forEach((toggle) => {
        toggle.setAttribute('aria-checked', String(settings[toggle.dataset.layer as keyof LayerState]));
    });
    byId('btn-heatmap').setAttribute('aria-pressed', String(settings.heatmap));
    byId('plates-key').hidden = !settings.plates;
}

function applyFilters(): void {
    window.clearTimeout(filterTimer);
    const result = filterEvents(allEvents, settings, settings.lang);
    filtered = result.events;

    renderSummary(result.counts);
    renderAlerts(filtered, settings.lang, (id) => select(id, 'focus'));
    mapManager.render(filtered, settings, settings.lang);
    tickerView.render(filtered, settings.lang);
    statsModal.refresh();
    saveSettings(settings);
}

/** Für Regler und Suche: erst rechnen, wenn die Eingabe kurz ruht. */
function applyFiltersSoon(): void {
    window.clearTimeout(filterTimer);
    filterTimer = window.setTimeout(applyFilters, FILTER_DEBOUNCE_MS);
}

function renderAll(): void {
    applyTranslations(settings.lang);
    renderTypeFilters();
    renderControls();
    renderStatus();
    renderThreat();
    applyFilters();
    if (selectedId) select(selectedId, 'keep');
}

/* --------------------------------------------------------------- Daten */

function rebuildEvents(): void {
    const quakes = new Map([...(quakeMonth ?? []), ...feeds.usgs].map((ev) => [ev.id, ev]));
    allEvents = mergeSources([...quakes.values()], feeds.eonet, feeds.gdacs);

    if (knownCritical) announceNewCritical(knownCritical);
    renderThreat();
    applyFilters();

    if (selectedId) {
        if (allEvents.some((ev) => ev.id === selectedId)) select(selectedId, 'keep');
        else clearSelection();
    }
}

function announceNewCritical(known: Set<string>): void {
    for (const ev of allEvents) {
        if (known.has(ev.id) || getSeverity(ev) !== 'critical') continue;
        known.add(ev.id);
        // Beim Erweitern des Zeitraums kommen alte Beben hinzu, die keine Neuigkeit sind.
        if (Date.now() - ev.time > 24 * HOUR_MS) continue;
        showToast({
            severity: 'critical',
            icon: DISASTER_TYPES[ev.type].icon,
            title: `${typeLabel(ev.type, settings.lang)} ${sizeLabel(ev, settings.lang)}`.trim(),
            message: placeLabel(ev, settings.lang),
            closeLabel: t('btn_close'),
            onClick: () => select(ev.id, 'focus')
        });
    }
}

const loaders: Record<SourceId, () => Promise<DisasterEvent[]>> = {
    usgs: async () => {
        const needsMonth = settings.maxDays > APP_CONFIG.FULL_FEED_DAYS;
        const [week, month] = await Promise.all([fetchUsgsWeek(), needsMonth ? fetchUsgsMonth() : null]);
        if (month) quakeMonth = month;
        return week;
    },
    eonet: fetchEonet,
    gdacs: fetchGdacs
};

/** Bei einem Ausfall bleiben die zuletzt geladenen Daten der Quelle stehen. */
async function loadSource(id: SourceId): Promise<void> {
    const wasFailing = sourceStatus[id] === 'error';
    sourceStatus[id] = 'loading';
    renderStatus();
    try {
        feeds[id] = await loaders[id]();
        sourceStatus[id] = 'ok';
        lastUpdate = Date.now();
        rebuildEvents();
        announceFirstData();
    } catch (err) {
        console.warn(`${SOURCE_NAMES[id]}:`, err);
        sourceStatus[id] = 'error';
        if (!wasFailing) {
            showToast({
                severity: 'warning',
                icon: 'other',
                title: `${SOURCE_NAMES[id]}: ${t('feed_error')}`,
                message: t('feed_error_msg'),
                closeLabel: t('btn_close')
            });
        }
    }
    renderStatus();
}

function refresh(): Promise<void> {
    runningRefresh ??= Promise.all(SOURCES.map(loadSource)).then(() => {
        runningRefresh = null;
        knownCritical ??= new Set(allEvents.filter((ev) => getSeverity(ev) === 'critical').map((ev) => ev.id));
        renderStatus();
    });
    renderStatus();
    return runningRefresh;
}

async function ensureMonthLoaded(): Promise<void> {
    if (settings.maxDays <= APP_CONFIG.FULL_FEED_DAYS || quakeMonth) return;
    quakeMonth = [];
    try {
        quakeMonth = await fetchUsgsMonth();
        rebuildEvents();
    } catch (err) {
        quakeMonth = null;
        console.warn('USGS (30 Tage):', err);
    }
}

function restartTimer(): void {
    window.clearInterval(refreshTimer);
    if (!settings.autoRefresh) return;
    refreshTimer = window.setInterval(() => {
        if (!document.hidden) void refresh();
    }, settings.refreshMinutes * 60_000);
}

/* ------------------------------------------------------------ Eingaben */

function toggleLayer(layer: keyof LayerState): void {
    settings[layer] = !settings[layer];
    renderControls();
    if (layer === 'plates') {
        saveSettings(settings);
        void syncPlates();
        return;
    }
    applyFilters();
}

async function syncPlates(): Promise<void> {
    try {
        await mapManager.setPlates(settings.plates);
    } catch (err) {
        console.warn('Plattengrenzen:', err);
        settings.plates = false;
        renderControls();
        saveSettings(settings);
        showToast({
            severity: 'warning',
            icon: 'other',
            title: t('ly_plates'),
            message: t('layer_error'),
            closeLabel: t('btn_close')
        });
    }
}

async function openStats(): Promise<void> {
    try {
        await statsModal.open();
    } catch (err) {
        console.warn('Statistik:', err);
        showToast({
            severity: 'warning',
            icon: 'other',
            title: t('btn_stats'),
            message: t('load_error'),
            closeLabel: t('btn_close')
        });
    }
}

function toggleFx(): void {
    settings.fx = !settings.fx;
    renderControls();
    saveSettings(settings);
}

function toggleLang(): void {
    settings.lang = settings.lang === 'de' ? 'en' : 'de';
    renderAll();
}

function exportCsv(): void {
    downloadCsv(filtered, settings.lang);
    showToast({
        severity: 'info',
        icon: 'export',
        title: t('csv_done'),
        message: formatCount(filtered.length, 'ch_events', settings.lang),
        closeLabel: t('btn_close')
    });
}

function resetFilters(): void {
    Object.assign(settings, defaultFilter());
    byId<HTMLInputElement>('search-box').value = '';
    renderTypeFilters();
    renderControls();
    applyFilters();
}

function bindSlider(id: string, onInput: (value: number) => void): void {
    const slider = byId<HTMLInputElement>(id);
    slider.addEventListener('input', () => {
        onInput(slider.valueAsNumber);
        renderControls();
    });
}

function bindEvents(): void {
    const onClick = (id: string, handler: () => void): void => byId(id).addEventListener('click', handler);

    onClick('btn-refresh', () => void refresh());
    onClick('btn-refresh-drawer', () => void refresh());
    onClick('btn-stats', () => void openStats());
    onClick('btn-heatmap', () => toggleLayer('heatmap'));
    onClick('btn-export', exportCsv);
    onClick('btn-export-drawer', exportCsv);
    onClick('lang-toggle', toggleLang);
    onClick('btn-reset', resetFilters);
    onClick('btn-types-all', () => setActiveTypes(ALL_TYPES));
    onClick('btn-types-none', () => setActiveTypes([]));
    onClick('btn-fx', toggleFx);
    onClick('btn-autorefresh', () => {
        settings.autoRefresh = !settings.autoRefresh;
        renderControls();
        restartTimer();
        saveSettings(settings);
    });

    document.querySelectorAll<HTMLElement>('[data-layer]').forEach((toggle) => {
        toggle.addEventListener('click', () => toggleLayer(toggle.dataset.layer as keyof LayerState));
    });

    document.querySelectorAll<HTMLElement>('[data-focus-type]').forEach((pill) => {
        pill.addEventListener('click', () => {
            const isSolo = pill.getAttribute('aria-pressed') === 'true';
            setActiveTypes(isSolo ? ALL_TYPES : [pill.dataset.focusType as DisasterType]);
        });
    });

    document.querySelectorAll<HTMLElement>('.panel-section').forEach((section) => {
        const name = section.dataset.panel ?? '';
        const header = section.querySelector('.panel-header');
        const sync = (): void => {
            const collapsed = settings.collapsed.includes(name);
            section.classList.toggle('collapsed', collapsed);
            header?.setAttribute('aria-expanded', String(!collapsed));
        };
        header?.addEventListener('click', () => {
            settings.collapsed = settings.collapsed.includes(name)
                ? settings.collapsed.filter((item) => item !== name)
                : [...settings.collapsed, name];
            sync();
            saveSettings(settings);
        });
        sync();
    });

    const search = byId<HTMLInputElement>('search-box');
    search.addEventListener('input', () => {
        settings.query = search.value;
        applyFiltersSoon();
    });
    bindSlider('mag-slider', (value) => {
        settings.minMag = value;
        applyFiltersSoon();
    });
    bindSlider('days-slider', (value) => {
        settings.maxDays = value;
        applyFiltersSoon();
        void ensureMonthLoaded();
    });
    bindSlider('refresh-slider', (value) => {
        settings.refreshMinutes = value;
        restartTimer();
        saveSettings(settings);
    });

    document.addEventListener('keydown', onKeydown);
    window.addEventListener('online', () => void refresh());
    window.addEventListener('offline', renderStatus);
    document.addEventListener('visibilitychange', () => {
        const isStale = Date.now() - lastUpdate > settings.refreshMinutes * 60_000;
        if (!document.hidden && settings.autoRefresh && isStale) void refresh();
    });
}

function onKeydown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || statsModal.isOpen()) return;
    const target = e.target as HTMLElement;
    if (e.key === 'Escape') {
        if (drawer.isOpen()) drawer.close();
        else clearSelection();
        return;
    }
    if (target.matches('input[type="search"]')) return;

    const actions: Record<string, () => void> = {
        r: () => void refresh(),
        s: () => void openStats(),
        h: () => toggleLayer('heatmap'),
        g: () => toggleLayer('globe'),
        p: () => toggleLayer('plates'),
        f: toggleFx,
        l: toggleLang,
        e: exportCsv,
        '/': () => byId('search-box').focus()
    };
    const action = actions[e.key.toLowerCase()];
    if (!action) return;
    e.preventDefault();
    action();
}

function startClock(): void {
    const clock = byId<HTMLTimeElement>('clock');
    const tick = (): void => {
        const iso = new Date().toISOString();
        clock.textContent = `${iso.slice(11, 19)} UTC`;
        clock.dateTime = iso;
    };
    tick();
    window.setInterval(tick, 1000);
    // Hält „vor 5 Min.“ aktuell, ohne neu zu laden.
    window.setInterval(() => {
        if (document.hidden) return;
        tickerView.render(filtered, settings.lang);
        renderAlerts(filtered, settings.lang, (id) => select(id, 'focus'));
    }, 60_000);
}

/* --------------------------------------------------------------- Start */

function setBootProgress(percent: number, status: string): void {
    byId('loader-bar').style.width = `${percent}%`;
    byId('loader-track').setAttribute('aria-valuenow', String(percent));
    byId('loader-percent').textContent = `${percent}%`;
    byId('intro-status').textContent = status;
}

function showMapError(err: unknown): void {
    console.warn('Karte:', err);
    const note = create('p', 'map-error');
    note.dataset.i18n = 'map_error';
    note.textContent = t('map_error');
    byId('map').replaceChildren(note);
}

async function boot(): Promise<void> {
    setBootProgress(25, 'KARTEN-ENGINE STARTEN...');
    const mapReady = mapManager.init(settings.globe).catch(showMapError);
    tickerView.init();
    detailPanel.init();
    statsModal.init();
    drawer.init();
    bindEvents();
    startClock();
    renderAll();
    void syncPlates();

    setBootProgress(70, 'TELEMETRIE-FEEDS LADEN...');
    const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, APP_CONFIG.BOOT_MAX_WAIT_MS));
    // Eine Quelle genügt zum Start, die übrigen kommen nach. Sonst hielte ein langsamer Server alles auf.
    await Promise.race([Promise.all([Promise.race([firstData, refresh()]), mapReady]), timeout]);
    restartTimer();

    setBootProgress(100, 'SYSTEM BEREIT');
    document.body.classList.add('boot-ready');
    const overlay = byId('loading-overlay');
    overlay.classList.add('fade-out');
    window.setTimeout(() => overlay.remove(), 500);
}

void boot();
