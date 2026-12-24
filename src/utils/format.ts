import { DISASTER_TYPES } from '../config/constants';
import { translate } from '../i18n/translations';
import type { DisasterEvent, DisasterType, Lang } from '../types/disaster';

const LOCALES: Record<Lang, string> = { de: 'de-DE', en: 'en-GB' };
const MAX_COUNTRIES = 3;

function perLang<T>(create: (locale: string) => T): Record<Lang, T> {
    return { de: create(LOCALES.de), en: create(LOCALES.en) };
}

const numberFormat = perLang((l) => new Intl.NumberFormat(l, { maximumFractionDigits: 0 }));
const decimalFormat = perLang(
    (l) => new Intl.NumberFormat(l, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
);
const relativeFormat = perLang((l) => new Intl.RelativeTimeFormat(l, { numeric: 'auto', style: 'short' }));
const dateFormat = perLang((l) => new Intl.DateTimeFormat(l, { dateStyle: 'medium', timeStyle: 'short' }));
const timeFormat = perLang((l) => new Intl.DateTimeFormat(l, { timeStyle: 'medium' }));
const regionNames = perLang((l) => new Intl.DisplayNames(l, { type: 'region' }));

export const formatNumber = (value: number, lang: Lang): string => numberFormat[lang].format(value);
/** Zahl mit passender Ein- oder Mehrzahl: „1 Meldung“, „16 Meldungen“. */
export function formatCount(
    value: number,
    unit: 'ch_events' | 'events_shown' | 'felt_unit' | 'list_more',
    lang: Lang
): string {
    return `${formatNumber(value, lang)} ${translate(value === 1 ? `${unit}_one` : unit, lang)}`;
}

export const formatDecimal = (value: number, lang: Lang): string => decimalFormat[lang].format(value);
export const formatDate = (ts: number, lang: Lang): string => dateFormat[lang].format(ts);
export const formatTime = (ts: number, lang: Lang): string => timeFormat[lang].format(ts);

export function formatRelative(ts: number, lang: Lang, now = Date.now()): string {
    const seconds = Math.max(0, (now - ts) / 1000);
    if (seconds < 60) return lang === 'de' ? 'gerade eben' : 'just now';
    if (seconds < 3600) return relativeFormat[lang].format(-Math.floor(seconds / 60), 'minute');
    if (seconds < 86_400) return relativeFormat[lang].format(-Math.floor(seconds / 3600), 'hour');
    return relativeFormat[lang].format(-Math.floor(seconds / 86_400), 'day');
}

export function typeLabel(type: DisasterType, lang: Lang): string {
    const meta = DISASTER_TYPES[type];
    return lang === 'de' ? meta.labelDe : meta.labelEn;
}

function countryLabel(codes: string[], lang: Lang): string {
    const names = codes.slice(0, MAX_COUNTRIES).map((code) => regionNames[lang].of(code) ?? code);
    const rest = codes.length - names.length;
    return names.join(', ') + (rest > 0 ? ` +${rest}` : '');
}

/** Ortsangabe in der gewählten Sprache, soweit die Quelle Ländercodes liefert. */
export function placeLabel(ev: DisasterEvent, lang: Lang): string {
    if (ev.type === 'earthquake' || ev.countries.length === 0) {
        return ev.place || (lang === 'de' ? 'Ort unbekannt' : 'Unknown location');
    }
    const countries = countryLabel(ev.countries, lang);
    // Wirbelstürme und Vulkane haben einen Eigennamen, der erhalten bleiben muss.
    return ev.type === 'hurricane' || ev.type === 'volcano' ? `${ev.place} · ${countries}` : countries;
}

/** Kurze Größenangabe: Magnitude, Wind oder Fläche. Leer, wenn die Quelle nichts gemessen hat. */
export function sizeLabel(ev: DisasterEvent, lang: Lang): string {
    if (ev.magnitude !== null) return `M ${formatDecimal(ev.magnitude, lang)}`;
    if (ev.measure) return `${formatNumber(ev.measure.value, lang)} ${ev.measure.unit}`;
    return '';
}
