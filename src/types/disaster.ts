import type { IconName } from '../ui/icons';

export type DisasterType =
  | 'earthquake'
  | 'volcano'
  | 'tsunami'
  | 'hurricane'
  | 'flood'
  | 'wildfire'
  | 'storm'
  | 'drought'
  | 'other';

export type SeverityLevel = 'critical' | 'warning' | 'info';
export type ThreatLevel = 'low' | 'mod' | 'high' | 'crit';
export type AlertLevel = 'green' | 'yellow' | 'orange' | 'red';
export type SourceId = 'usgs' | 'eonet' | 'gdacs';
export type SourceStatus = 'idle' | 'loading' | 'ok' | 'error';
export type Lang = 'de' | 'en';

export type RegionKey =
  | 'europe'
  | 'africa'
  | 'asia'
  | 'northAmerica'
  | 'southAmerica'
  | 'oceania'
  | 'pacific'
  | 'other';

export interface DisasterTypeMeta {
  color: string;
  icon: IconName;
  labelDe: string;
  labelEn: string;
}

/** Gemessene Größe eines nicht-seismischen Ereignisses (Brandfläche, Windgeschwindigkeit, Dürrefläche). */
export interface Measure {
  value: number;
  unit: 'ha' | 'km/h' | 'km²';
}

export interface DisasterEvent {
  id: string;
  type: DisasterType;
  /** Nur bei Erdbeben gesetzt. Andere Ereignisse haben keine Magnitude. */
  magnitude: number | null;
  measure: Measure | null;
  /** Höchste Windgeschwindigkeit seit Entstehung in km/h (Wirbelstürme). */
  peakWind: number | null;
  /** Offizielle Alarmstufe aus USGS PAGER bzw. GDACS. */
  alert: AlertLevel | null;
  /** USGS-Hinweis: Für dieses Beben können Tsunami-Informationen vorliegen. */
  tsunami: boolean;
  /** Ortsangabe der Quelle, unübersetzt. */
  place: string;
  /** ISO-3166-Alpha-2-Codes betroffener Länder, falls die Quelle sie liefert. */
  countries: string[];
  lat: number;
  lng: number;
  depth: number | null;
  time: number;
  startTime: number | null;
  /** null, wenn die Kategorie keinen Verlauf kennt (Erdbeben). */
  ongoing: boolean | null;
  /** Nur bei USGS: von Seismologen geprüft statt rein automatisch. */
  reviewed: boolean | null;
  felt: number | null;
  sources: SourceId[];
  url?: string;
  region: RegionKey;
  /** Zugbahn als [lat, lng], älteste Position zuerst. */
  track: [number, number][];
  /** Ereignisnummer bei GDACS, dient zum Zusammenführen mit EONET. */
  gdacsId: string | null;
}

export interface FilterState {
  activeTypes: Set<DisasterType>;
  minMag: number;
  maxDays: number;
  query: string;
}

export interface LayerState {
  /** Drehbarer Globus statt flacher Karte. */
  globe: boolean;
  clustering: boolean;
  heatmap: boolean;
  plates: boolean;
  labels: boolean;
}
