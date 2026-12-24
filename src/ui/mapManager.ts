import type { GeoJSONSource, LngLat, Map as GlMap, MapMouseEvent, Marker, PointLike } from 'maplibre-gl';

import { APP_CONFIG, DISASTER_TYPES } from '../config/constants';
import { centerOf, groupNearby, spiralOffset, splitLevel } from '../domain/cluster';
import {
    dot,
    flatOverviewZoom,
    globeRadius,
    horizonCos,
    levelForSilhouette,
    levelFromZoom,
    shiftLat,
    silhouetteRadius,
    toContinuousLine,
    toSphere,
    zoomFromLevel,
    type Vec3
} from '../domain/globe';
import { getSeverity, SEVERITY_RANK } from '../domain/severity';
import { translate } from '../i18n/translations';
import type { DisasterEvent, Lang, LayerState, SeverityLevel } from '../types/disaster';
import { byId, create } from '../utils/dom';
import { formatNumber, formatRelative, placeLabel, sizeLabel, typeLabel } from '../utils/format';
import { createIcon } from './icons';
import { createMapStyle, DOT_LAYER, EVENT_SOURCE, HEAT_LAYER, noFeatures, TRACK_SOURCE, type EventFeatures } from './mapStyle';
import { MapTooltip } from './mapTooltip';

type Engine = typeof import('./mapEngine');
type PlateModule = typeof import('./plateLayer');

const SEVERITIES: SeverityLevel[] = ['info', 'warning', 'critical'];
const MAX_ZOOM = 17;
const FOCUS_ZOOM = 5;
/** Anteil der kleineren Kartenseite, den der Globus in der Übersicht ausfüllt. */
const GLOBE_FILL = 0.88;
/** So viele Zoomstufen lässt sich der Globus noch kleiner machen als in der Übersicht. */
const GLOBE_SHRINK = 0.7;
const CLUSTER_RADIUS = 56;
/** Ab hier werden nur noch Marker zusammengefasst, die sich verdecken würden, und dann aufgefächert. */
const SPREAD_LEVEL = 13;
const SPREAD_RADIUS = 24;
const SPREAD_SPACING = 21;
/** Platz um ein Ereignis, damit auch die Zielerfassung ganz zu sehen ist. */
const REVEAL_MARGIN = 50;
const REVEAL_STEPS = 12;
/** So weit außerhalb des Bilds bleiben Marker bestehen. */
const VIEW_MARGIN = 80;
const SYNC_INTERVAL_MS = 80;

/** Ein Marker auf der Karte: ein einzelnes Ereignis oder eine Gruppe. */
interface MapItem {
    key: string;
    events: DisasterEvent[];
    lng: number;
    lat: number;
    place: Vec3;
    offset: [number, number];
}

/** Auf schmalen Bildschirmen liegt das Detailfenster über der unteren Hälfte der Karte. */
const isCoveredByDetails = (): boolean => window.matchMedia('(max-width: 900px)').matches;

const byImportance = (a: DisasterEvent, b: DisasterEvent): number =>
    SEVERITY_RANK[getSeverity(b)] - SEVERITY_RANK[getSeverity(a)] || (b.magnitude ?? 0) - (a.magnitude ?? 0);

/** Tausende HTML-Marker bremsen die Karte, Kleinstbeben zeichnet deshalb die Grafikkarte. */
const isMinor = (ev: DisasterEvent): boolean => ev.type === 'earthquake' && getSeverity(ev) === 'info';

export class MapManager {
    private engine!: Engine;
    private map: GlMap | null = null;
    private ready: Promise<void> = Promise.resolve();
    private readonly container = byId('map-container');
    private readonly tooltip = new MapTooltip(this.container);
    /** Leuchtender Rand der Kugel: hinter der Karte und als Schimmer darüber. */
    private readonly rims = [byId('globe-halo'), create('div', 'globe-shine')];

    private events: DisasterEvent[] = [];
    private layers: LayerState = { globe: true, clustering: true, heatmap: false, plates: false, labels: true };
    private lang: Lang = 'de';
    private selected: DisasterEvent | null = null;

    private items = new Map<string, MapItem>();
    private readonly markers = new Map<string, Marker>();
    private selectionMarker: Marker | null = null;
    private itemLevel = NaN;
    private lastSync = 0;
    /** Die Karte wird nur zum Ausmessen bewegt, zu sehen ist davon nichts. */
    private isProbing = false;
    /** Zuletzt übernommene Größe der Karte, etwa „780x682“. */
    private size = '';
    private plates: PlateModule | null = null;
    /** Solange niemand gezoomt hat, passt sich die Übersicht an die Größe der Karte an. */
    private isOverview = true;

    constructor(private readonly onSelect: (eventId: string) => void) {}

    /** Schlägt fehl, wenn der Browser kein WebGL 2 kann. Die übrige App läuft dann ohne Karte weiter. */
    public init(isGlobe: boolean): Promise<void> {
        this.layers.globe = isGlobe;
        this.ready = this.start();
        return this.ready;
    }

    private async start(): Promise<void> {
        this.engine = await import('./mapEngine');
        const { AttributionControl, Map: GlMapClass, NavigationControl } = this.engine;
        const [lat, lng] = APP_CONFIG.DEFAULT_CENTER;
        const map = new GlMapClass({
            container: 'map',
            style: createMapStyle(this.layers.globe),
            center: [lng, lat],
            zoom: 1,
            maxZoom: MAX_ZOOM,
            // Norden bleibt oben, sonst stünden die Ortsnamen in den Kartenbildern schräg.
            maxPitch: 0,
            dragRotate: false,
            touchPitch: false,
            trackResize: false,
            attributionControl: false
        });
        map.touchZoomRotate.disableRotation();
        map.keyboard.disableRotation();
        map.addControl(new NavigationControl({ showCompass: false }), 'top-left');
        map.addControl(
            new AttributionControl({
                compact: false,
                customAttribution: [
                    'USGS, NASA EONET, GDACS',
                    '<a href="https://maplibre.org/" target="_blank" rel="noopener">MapLibre</a>'
                ]
            })
        );
        map.getCanvas().after(this.rims[1]);
        map.on('error', ({ error }) => console.warn('Karte:', error.message));
        await map.once('style.load');

        this.map = map;
        this.bindMapEvents(map);
        this.resize();
        this.renderScene();
        this.highlight(this.selected);
        this.showPosition();
    }

    public focus(ev: DisasterEvent): void {
        if (!this.map) return;
        const zoom = Math.max(this.zoomAtLat(ev.lat), FOCUS_ZOOM);
        const offset = isCoveredByDetails() ? this.container.clientHeight * 0.25 : 0;
        this.fly(ev.lng, shiftLat(ev.lat, offset, zoom), zoom);
    }

    /** Dreht oder verschiebt die Karte nur so weit, dass das eben geöffnete Detailfenster nichts verdeckt. */
    public reveal(ev: DisasterEvent): void {
        const { map } = this;
        if (!map) return;
        // Das Detailfenster hat die Karte gerade schmaler gemacht, die Karte kennt aber noch die alte Breite.
        this.resize();
        const { clientWidth: width, clientHeight: height } = this.container;
        const visibleHeight = isCoveredByDetails()
            ? byId('detail-panel').getBoundingClientRect().top - this.container.getBoundingClientRect().top
            : height;
        const margin = Math.min(REVEAL_MARGIN, visibleHeight / 3);
        const missing = (): [number, number] => {
            const { x, y } = this.project(ev.lng, ev.lat);
            return [
                Math.min(0, x - margin) + Math.max(0, x - (width - margin)),
                Math.min(0, y - margin) + Math.max(0, y - (visibleHeight - margin))
            ];
        };
        if (Math.hypot(...missing()) <= 1) return;

        // Erst unsichtbar ausprobieren, wohin die Karte muss. Zum Rand der Kugel hin bewegt sich ein Ort weniger
        // weit als die Bildmitte, deshalb in mehreren Schritten.
        const camera = (): { center: LngLat; zoom: number } => ({ center: map.getCenter(), zoom: map.getZoom() });
        const start = camera();
        this.isProbing = true;
        for (let step = 0; step < REVEAL_STEPS && Math.hypot(...missing()) > 1; step++) {
            map.panBy(missing(), { animate: false });
        }
        const target = camera();
        const isVisible = Math.hypot(...missing()) <= 1;
        map.jumpTo(start);
        this.isProbing = false;

        // An den Polen und am Kartenrand reicht Drehen nicht. Näher herangezoomt ist wieder Platz.
        if (isVisible) map.easeTo({ ...target, duration: 600 });
        else this.focus(ev);
    }

    /** Markiert das gewählte Ereignis, auch wenn sein Marker gerade in einem Cluster steckt. */
    public highlight(ev: DisasterEvent | null): void {
        this.selected = ev;
        if (!this.map) return;
        this.selectionMarker?.remove();
        this.selectionMarker = null;

        const track = ev && ev.track.length > 1 ? toContinuousLine(ev.track) : [];
        const properties = { color: ev ? DISASTER_TYPES[ev.type].color : '' };
        this.source(TRACK_SOURCE).setData(
            track.length === 0
                ? noFeatures()
                : {
                      type: 'FeatureCollection',
                      features: [
                          { type: 'Feature', properties, geometry: { type: 'LineString', coordinates: track } },
                          { type: 'Feature', properties, geometry: { type: 'MultiPoint', coordinates: track } }
                      ]
                  }
        );
        if (!ev) return;
        const element = create('div', 'evt-selection');
        element.setAttribute('aria-hidden', 'true');
        this.selectionMarker = new this.engine.Marker({ element, opacityWhenCovered: '0' })
            .setLngLat([ev.lng, ev.lat])
            .addTo(this.map);
    }

    public render(events: DisasterEvent[], layers: LayerState, lang: Lang): void {
        const isTurned = layers.globe !== this.layers.globe;
        this.events = events;
        this.layers = { ...layers };
        this.lang = lang;
        if (!this.map) return;
        if (isTurned) {
            this.map.setProjection({ type: layers.globe ? 'globe' : 'mercator' });
            this.fitOverview();
        }
        this.renderScene();
    }

    public async setPlates(visible: boolean): Promise<void> {
        this.layers.plates = visible;
        await this.ready.catch(() => undefined);
        if (!this.map) return;
        if (visible && !this.plates) {
            // Die Plattendaten werden erst beim ersten Einschalten geladen.
            const plates = await import('./plateLayer');
            if (!this.plates) plates.addPlateLayer(this.map, HEAT_LAYER);
            this.plates = plates;
        }
        // Während des Ladens kann die Ebene schon wieder ausgeschaltet worden sein.
        if (this.plates) this.setLayerVisible(this.plates.PLATE_LAYER, this.layers.plates);
    }

    /* ----------------------------------------------------------- Kamera */

    /** Abstand der Kamera zur Bildmitte. Er hängt nur von der Höhe der Karte ab. */
    private get distance(): number {
        const fov = ((this.map?.getVerticalFieldOfView() ?? 0) * Math.PI) / 180;
        return this.container.clientHeight / 2 / Math.tan(fov / 2);
    }

    /** Größe der Karte, unabhängig davon, wie weit nördlich oder südlich die Bildmitte liegt. */
    private get level(): number {
        const zoom = this.map?.getZoom() ?? 0;
        return this.layers.globe ? levelFromZoom(zoom, this.map?.getCenter().lat ?? 0) : zoom;
    }

    /** Zoom, bei dem der Ort so groß zu sehen ist wie jetzt die Bildmitte. */
    private zoomAtLat(lat: number, level = this.level): number {
        return this.layers.globe ? zoomFromLevel(level, lat) : level;
    }

    private resize(): void {
        const { map, container } = this;
        const size = `${container.clientWidth}x${container.clientHeight}`;
        if (!map || size === this.size || container.clientWidth === 0) return;
        this.size = size;
        map.resize();
        this.fitOverview();
        this.syncMarkers();
        // Eine neue Größe leert die Zeichenfläche. Sofort neu zeichnen, sonst flackert die Karte.
        map.redraw();
    }

    /** Setzt die Zoomgrenzen und zeigt die ganze Erde, solange niemand selbst gezoomt hat. */
    private fitOverview(): void {
        const { map, container } = this;
        if (!map) return;
        const { clientWidth: width, clientHeight: height } = container;
        if (width === 0 || height === 0) return;
        const { globe } = this.layers;
        container.classList.toggle('is-globe', globe);
        const level = globe
            ? levelForSilhouette((Math.min(width, height) * GLOBE_FILL) / 2, this.distance)
            : flatOverviewZoom(width, height);
        map.setMinZoom(globe ? level - GLOBE_SHRINK : level);
        if (this.isOverview) map.jumpTo({ zoom: this.zoomAtLat(map.getCenter().lat, level) });
        this.updateRims();
    }

    private fly(lng: number, lat: number, zoom: number): void {
        this.isOverview = false;
        this.map?.flyTo({ center: [lng, lat], zoom, duration: 1400 });
    }

    private updateRims(): void {
        const radius = silhouetteRadius(globeRadius(this.level), this.distance);
        const { clientWidth: width, clientHeight: height } = this.container;
        // Ist die Kugel größer als das Bild, liegt ihr Rand außerhalb.
        const isVisible = this.layers.globe && radius < Math.hypot(width, height) / 2;
        const size = `${(radius * 2).toFixed(1)}px`;
        for (const rim of this.rims) {
            rim.hidden = !isVisible;
            if (isVisible && rim.style.width !== size) rim.style.width = size;
        }
    }

    /** Bildschirmposition eines Orts. Auf der flachen Karte zählt die Wiederholung der Welt, die am nächsten liegt. */
    private project(lng: number, lat: number): { x: number; y: number } {
        const map = this.map as GlMap;
        const centerLng = map.getCenter().lng;
        return map.project([lng + 360 * Math.round((centerLng - lng) / 360), lat]);
    }

    /* -------------------------------------------------------- Ereignisse */

    private bindMapEvents(map: GlMap): void {
        map.on('move', () => {
            if (this.isProbing) return;
            this.updateRims();
            if (performance.now() - this.lastSync < SYNC_INTERVAL_MS) this.updateDepth();
            else this.syncMarkers();
        });
        map.on('moveend', () => {
            if (this.isProbing) return;
            this.syncMarkers();
            this.showPosition();
        });
        map.on('movestart', () => this.tooltip.hide());
        map.on('zoomstart', (e) => {
            if (e.originalEvent) this.isOverview = false;
        });
        // Reagiert auf Fenster, Seitenleisten und die Höhe der Ereignisliste. Die Automatik der Engine übersieht
        // Änderungen, die kurz nach dem Start kommen.
        new ResizeObserver(() => this.resize()).observe(this.container);
        map.on('mousemove', (e) => this.onPointerMove(e));
        map.on('click', (e) => this.onMapClick(e));

        const surface = map.getCanvasContainer();
        const itemAt = (target: EventTarget | null): [MapItem, HTMLElement] | null => {
            const el = target instanceof Element ? target.closest<HTMLElement>('[data-item]') : null;
            const item = el && this.items.get(el.dataset.item ?? '');
            return el && item ? [item, el] : null;
        };
        // Das „mouseout“ der Karte kommt auch beim Wechsel von der Karte auf einen Marker.
        surface.addEventListener('pointerleave', () => this.tooltip.hide());
        surface.addEventListener('click', (e) => {
            const hit = itemAt(e.target);
            if (hit) this.openItem(hit[0]);
        });
        for (const type of ['pointerover', 'focusin'] as const) {
            surface.addEventListener(type, (e) => {
                // Beim Antippen öffnen sich gleich die Details, ein Hinweis bliebe nur im Weg stehen.
                if (e instanceof PointerEvent && e.pointerType === 'touch') return;
                const hit = itemAt(e.target);
                if (!hit || hit[0].events.length > 1 || !this.layers.labels || map.isMoving()) return;
                const box = hit[1].getBoundingClientRect();
                const origin = this.container.getBoundingClientRect();
                const x = box.left + box.width / 2 - origin.left;
                const y = box.top + box.height / 2 - origin.top;
                this.tooltip.show(this.describeEvent(hit[0].events[0]), x, y, box.height / 2 + 8);
            });
        }
        for (const type of ['pointerout', 'focusout'] as const) {
            surface.addEventListener(type, (e) => {
                if (itemAt(e.target)) this.tooltip.hide();
            });
        }
    }

    private openItem(item: MapItem): void {
        if (item.events.length === 1) {
            this.onSelect(item.events[0].id);
            return;
        }
        const level = splitLevel(item.events, this.itemLevel, SPREAD_LEVEL, this.layers.globe, CLUSTER_RADIUS);
        this.fly(item.lng, item.lat, Math.min(MAX_ZOOM, this.zoomAtLat(item.lat, level + 0.1)));
    }

    private onPointerMove(e: MapMouseEvent): void {
        this.showPosition(e);
        const map = e.target;
        if (e.originalEvent.target !== map.getCanvas() || map.isMoving()) return;
        const ev = this.dotAt(e);
        map.getCanvas().style.cursor = ev ? 'pointer' : '';
        const content = ev ? (this.layers.labels ? this.describeEvent(ev) : null) : this.describePlateAt(e);
        if (content) this.tooltip.show(content, e.point.x, e.point.y, 14);
        else this.tooltip.hide();
    }

    private onMapClick(e: MapMouseEvent): void {
        if (e.originalEvent.target !== e.target.getCanvas()) return;
        const ev = this.dotAt(e);
        if (ev) {
            this.onSelect(ev.id);
            return;
        }
        // Auf dem Touchscreen gibt es kein Überfahren, dort zeigt Antippen die Plattennamen.
        const content = this.describePlateAt(e);
        if (content) this.tooltip.show(content, e.point.x, e.point.y, 14);
        else this.tooltip.hide();
    }

    private dotAt(e: MapMouseEvent): DisasterEvent | null {
        if (this.layers.clustering) return null;
        const [feature] = e.target.queryRenderedFeatures(around(e, 2), { layers: [DOT_LAYER] });
        return (feature && this.events.find((ev) => ev.id === feature.properties.id)) ?? null;
    }

    private describePlateAt(e: MapMouseEvent): Node[] | null {
        if (!this.plates || !this.layers.plates) return null;
        const [feature] = e.target.queryRenderedFeatures(around(e, 7), { layers: [this.plates.PLATE_LAYER] });
        return feature ? this.plates.plateTooltip(feature.properties, this.lang) : null;
    }

    private showPosition(e?: MapMouseEvent): void {
        const { map } = this;
        if (!map) return;
        const { lat, lng } = (e?.lngLat ?? map.getCenter()).wrap();
        const zoom = Math.max(0, this.level).toFixed(1);
        byId('map-coords').textContent = `LAT ${lat.toFixed(2)}° / LNG ${lng.toFixed(2)}° / Z ${zoom}`;
    }

    /* ------------------------------------------------------------ Inhalt */

    private renderScene(): void {
        const { map, layers } = this;
        if (!map) return;
        this.labelControls(map);
        this.source(EVENT_SOURCE).setData(toFeatures(this.events));
        this.setLayerVisible(HEAT_LAYER, layers.heatmap);
        this.setLayerVisible(DOT_LAYER, !layers.clustering);
        this.container.classList.toggle('heat-on', layers.heatmap);

        // Größe, Beschriftung oder Sprache können sich geändert haben: alle Marker neu aufbauen.
        const focusedKey = (document.activeElement as HTMLElement | null)?.dataset.item;
        this.tooltip.hide();
        for (const marker of this.markers.values()) marker.remove();
        this.markers.clear();
        this.itemLevel = NaN;
        this.syncMarkers();
        if (focusedKey) this.markers.get(focusedKey)?.getElement().focus({ preventScroll: true });
    }

    private source(id: string): GeoJSONSource {
        return (this.map as GlMap).getSource(id) as GeoJSONSource;
    }

    private setLayerVisible(id: string, visible: boolean): void {
        this.map?.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    }

    private labelControls(map: GlMap): void {
        map.getCanvas().setAttribute('aria-label', translate('map_label', this.lang));
        for (const [selector, key] of [
            ['.maplibregl-ctrl-zoom-in', 'zoom_in'],
            ['.maplibregl-ctrl-zoom-out', 'zoom_out']
        ] as const) {
            const button = map.getContainer().querySelector<HTMLElement>(selector);
            if (!button) continue;
            button.title = translate(key, this.lang);
            button.setAttribute('aria-label', button.title);
        }
    }

    /** Legt Marker für alles an, was gerade zu sehen ist, und entfernt den Rest. */
    private syncMarkers(): void {
        const { map } = this;
        if (!map) return;
        this.lastSync = performance.now();
        const level = Math.round(this.level * 2) / 2;
        if (level !== this.itemLevel) {
            this.itemLevel = level;
            this.items = new Map(this.buildItems(level).map((item) => [item.key, item]));
        }

        const isInView = this.createViewTest();
        for (const [key, marker] of this.markers) {
            const item = this.items.get(key);
            if (item && isInView(item)) continue;
            // Verschwindet der Marker mit dem Tastaturfokus, geht es auf der Karte weiter statt am Seitenanfang.
            if (marker.getElement() === document.activeElement) map.getCanvas().focus({ preventScroll: true });
            marker.remove();
            this.markers.delete(key);
        }
        for (const item of this.items.values()) {
            if (this.markers.has(item.key) || !isInView(item)) continue;
            const marker = new this.engine.Marker({
                element: this.createElement(item),
                offset: item.offset,
                opacityWhenCovered: '0'
            });
            this.markers.set(item.key, marker.setLngLat([item.lng, item.lat]).addTo(map));
        }
        this.updateDepth();
    }

    /** Zum Rand der Kugel hin werden Marker kleiner, so wie die Orte dort perspektivisch zusammenrücken. */
    private updateDepth(): void {
        const depthOf = this.createDepthTest();
        for (const [key, marker] of this.markers) {
            const item = this.items.get(key);
            if (!item) continue;
            const depth = Math.sqrt(Math.max(0, Math.min(1, depthOf(item))));
            marker.getElement().style.setProperty('--depth', (0.5 + 0.5 * depth).toFixed(2));
        }
    }

    /** 1 in der Bildmitte, 0 am Horizont, darunter auf der Rückseite der Erde. */
    private createDepthTest(): (item: MapItem) => number {
        if (!this.map || !this.layers.globe) return () => 1;
        const { lng, lat } = this.map.getCenter();
        const middle = toSphere(lng, lat);
        const horizon = horizonCos(globeRadius(this.level), this.distance);
        return (item) => (dot(item.place, middle) - horizon) / (1 - horizon);
    }

    private createViewTest(): (item: MapItem) => boolean {
        const depthOf = this.createDepthTest();
        const { clientWidth: width, clientHeight: height } = this.container;
        return (item) => {
            if (depthOf(item) < 0) return false;
            const { x, y } = this.project(item.lng, item.lat);
            return x > -VIEW_MARGIN && y > -VIEW_MARGIN && x < width + VIEW_MARGIN && y < height + VIEW_MARGIN;
        };
    }

    private buildItems(level: number): MapItem[] {
        const { clustering, globe } = this.layers;
        const single = (ev: DisasterEvent, offset: [number, number] = [0, 0]): MapItem => ({
            key: ev.id,
            events: [ev],
            lng: ev.lng,
            lat: ev.lat,
            place: toSphere(ev.lng, ev.lat),
            offset
        });
        if (!clustering) return this.events.filter((ev) => !isMinor(ev)).map((ev) => single(ev));

        const isSpread = level >= SPREAD_LEVEL;
        const sorted = [...this.events].sort(byImportance);
        const groups = groupNearby(sorted, level, globe, isSpread ? SPREAD_RADIUS : CLUSTER_RADIUS);
        return groups.flatMap((events) => {
            if (events.length === 1) return single(events[0]);
            if (isSpread) return events.map((ev, i) => single(ev, spiralOffset(i, SPREAD_SPACING)));
            const [lng, lat] = centerOf(events);
            return {
                key: `${events[0].id}+${events.length}`,
                events,
                lng,
                lat,
                place: toSphere(lng, lat),
                offset: [0, 0]
            };
        });
    }

    private createElement(item: MapItem): HTMLElement {
        const [first] = item.events;
        const count = item.events.length;
        const rank = Math.max(...item.events.map((ev) => SEVERITY_RANK[getSeverity(ev)]));
        const el = create('button');
        el.type = 'button';
        el.dataset.item = item.key;
        el.style.zIndex = String(rank + 1);

        const body = create('span');
        let size: number;
        if (count > 1) {
            size = count < 10 ? 34 : count < 100 ? 40 : 48;
            el.className = `evt-cluster sev-${SEVERITIES[rank]}`;
            body.textContent = formatNumber(count, this.lang);
            el.setAttribute('aria-label', `${count} ${translate('cluster_label', this.lang)}`);
        } else {
            const meta = DISASTER_TYPES[first.type];
            const isQuake = first.type === 'earthquake';
            const magnitude = first.magnitude ?? 0;
            size = isQuake ? Math.round(12 + Math.max(0, magnitude) * 4) : 28;
            el.className = `evt-marker ${isQuake ? 'is-quake' : 'is-icon'} sev-${SEVERITIES[rank]}`;
            el.style.setProperty('--marker-color', meta.color);
            if (!isQuake) body.append(createIcon(meta.icon));
            else if (magnitude >= 2.5) body.textContent = magnitude.toFixed(1);
            el.setAttribute(
                'aria-label',
                [typeLabel(first.type, this.lang), sizeLabel(first, this.lang), placeLabel(first, this.lang)]
                    .filter(Boolean)
                    .join(', ')
            );
        }
        el.style.width = el.style.height = `${size}px`;
        el.append(body);
        return el;
    }

    private describeEvent(ev: DisasterEvent): Node[] {
        const size = sizeLabel(ev, this.lang);
        return [
            create('strong', '', `${typeLabel(ev.type, this.lang)}${size ? ` · ${size}` : ''}`),
            create('div', '', placeLabel(ev, this.lang)),
            create('div', 'cyber-tooltip-time', formatRelative(ev.time, this.lang))
        ];
    }
}

const around = ({ point: { x, y } }: MapMouseEvent, distance: number): [PointLike, PointLike] => [
    [x - distance, y - distance],
    [x + distance, y + distance]
];

const toFeatures = (events: DisasterEvent[]): EventFeatures => ({
    type: 'FeatureCollection',
    features: events.map((ev) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [ev.lng, ev.lat] },
        properties: {
            id: ev.id,
            weight: ev.magnitude === null ? 0.6 : Math.min(1, Math.max(0.15, ev.magnitude / 7)),
            minor: isMinor(ev),
            radius: 2.5 + Math.max(0, ev.magnitude ?? 0) * 1.4,
            color: DISASTER_TYPES[ev.type].color
        }
    }))
});
