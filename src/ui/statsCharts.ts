import {
    BarController,
    BarElement,
    CategoryScale,
    Chart,
    LinearScale,
    Tooltip,
    type ChartConfiguration,
    type Plugin
} from 'chart.js';
import { ALL_TYPES, APP_CONFIG } from '../config/constants';
import { translate } from '../i18n/translations';
import type { DisasterEvent, Lang, RegionKey } from '../types/disaster';
import { byId, prefersReducedMotion } from '../utils/dom';
import { formatCount, formatNumber, typeLabel } from '../utils/format';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

const DAY_MS = 86_400_000;
const BAR_COLOR = '#ff2a8a';
const TEXT_COLOR = '#c3bce6';
const GRID_COLOR = 'rgba(157, 107, 255, 0.18)';
const FONT = { family: "'Share Tech Mono', monospace", size: 12 };

type BarChart = Chart<'bar', number[], string>;
type Row = [label: string, value: number];

let currentLang: Lang = 'de';

/** Schreibt den Wert ans Balkenende, damit kleine Werte neben tausenden Beben lesbar bleiben. */
const valueLabels: Plugin<'bar'> = {
    id: 'valueLabels',
    afterDatasetsDraw(chart) {
        if (chart.canvas.dataset.labels === 'off') return;
        const { ctx } = chart;
        const horizontal = chart.options.indexAxis === 'y';
        ctx.save();
        ctx.font = `${FONT.size}px ${FONT.family}`;
        ctx.fillStyle = TEXT_COLOR;
        ctx.textAlign = horizontal ? 'left' : 'center';
        ctx.textBaseline = horizontal ? 'middle' : 'bottom';
        chart.getDatasetMeta(0).data.forEach((bar, i) => {
            const value = Number(chart.data.datasets[0].data[i] ?? 0);
            const { x, y } = bar.getProps(['x', 'y'], true);
            ctx.fillText(formatNumber(value, currentLang), horizontal ? x + 6 : x, horizontal ? y : y - 4);
        });
        ctx.restore();
    }
};

function createBarChart(canvasId: string, horizontal: boolean): BarChart {
    const valueAxis = {
        beginAtZero: true,
        grace: horizontal ? 0 : '12%',
        border: { display: false },
        grid: { color: GRID_COLOR },
        ticks: { color: TEXT_COLOR, font: FONT, precision: 0, maxTicksLimit: 5 }
    };
    const categoryAxis = {
        border: { color: GRID_COLOR },
        grid: { display: false },
        ticks: { color: TEXT_COLOR, font: FONT, autoSkip: !horizontal, maxRotation: 0 }
    };
    const config: ChartConfiguration<'bar', number[], string> = {
        type: 'bar',
        data: {
            labels: [],
            datasets: [
                {
                    data: [],
                    backgroundColor: BAR_COLOR,
                    hoverBackgroundColor: '#5fc0ea',
                    borderRadius: 0,
                    maxBarThickness: 22,
                    minBarLength: 2
                }
            ]
        },
        options: {
            indexAxis: horizontal ? 'y' : 'x',
            responsive: true,
            maintainAspectRatio: false,
            // Platz für die Werte rechts neben den Balken
            layout: { padding: { right: horizontal ? 48 : 0 } },
            animation: prefersReducedMotion() ? false : { duration: 350 },
            interaction: { mode: 'index', axis: horizontal ? 'y' : 'x', intersect: false },
            plugins: {
                tooltip: {
                    displayColors: false,
                    callbacks: {
                        label: (item) => formatCount(Number(item.raw), 'ch_events', currentLang)
                    }
                }
            },
            scales: horizontal ? { x: valueAxis, y: categoryAxis } : { x: categoryAxis, y: valueAxis }
        },
        plugins: [valueLabels]
    };
    return new Chart(byId<HTMLCanvasElement>(canvasId), config);
}

function setRows(chart: BarChart, rows: Row[], description: string): void {
    chart.data.labels = rows.map(([label]) => label);
    chart.data.datasets[0].data = rows.map(([, value]) => value);
    chart.canvas.setAttribute('role', 'img');
    chart.canvas.setAttribute('aria-label', `${description}: ${rows.map(([l, v]) => `${l} ${v}`).join(', ')}`);
    chart.update();
}

const descending = (a: Row, b: Row): number => b[1] - a[1];

function countBy<K>(items: DisasterEvent[], key: (ev: DisasterEvent) => K): Map<K, number> {
    const counts = new Map<K, number>();
    for (const ev of items) counts.set(key(ev), (counts.get(key(ev)) ?? 0) + 1);
    return counts;
}

function magnitudeRows(events: DisasterEvent[]): Row[] {
    const labels = ['< 1', '1–2', '2–3', '3–4', '4–5', '5–6', '6–7', '≥ 7'];
    const rows = labels.map((label): Row => [label, 0]);
    for (const ev of events) {
        if (ev.magnitude === null) continue;
        rows[Math.min(labels.length - 1, Math.max(0, Math.floor(ev.magnitude)))][1]++;
    }
    return rows;
}

function dailyRows(events: DisasterEvent[], days: number, lang: Lang): Row[] {
    const format = new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', {
        day: '2-digit',
        month: '2-digit',
        timeZone: 'UTC'
    });
    const today = Math.floor(Date.now() / DAY_MS);
    const counts = countBy(events, (ev) => Math.floor(ev.time / DAY_MS));
    return Array.from({ length: days }, (_, i): Row => {
        const day = today - days + 1 + i;
        return [format.format(day * DAY_MS), counts.get(day) ?? 0];
    });
}

export class StatsCharts {
    private readonly byType = createBarChart('chart-type', true);
    private readonly byMagnitude = createBarChart('chart-mag', false);
    private readonly byRegion = createBarChart('chart-region', true);
    private readonly byDay = createBarChart('chart-time', false);

    public update(events: DisasterEvent[], days: number, lang: Lang): void {
        currentLang = lang;

        const types = countBy(events, (ev) => ev.type);
        const typeRows = ALL_TYPES.map((type): Row => [typeLabel(type, lang), types.get(type) ?? 0]);
        setRows(this.byType, typeRows.filter(([, n]) => n > 0).sort(descending), translate('ch_type', lang));

        setRows(this.byMagnitude, magnitudeRows(events), translate('ch_mag', lang));

        const regions = countBy<RegionKey>(events, (ev) => ev.region);
        const regionRows = [...regions].map(([key, n]): Row => [translate(`region_${key}`, lang), n]);
        setRows(this.byRegion, regionRows.sort(descending), translate('ch_reg', lang));

        // Ab dem achten Tag kennt USGS nur Beben ab M 2,5. Ohne diese Grenze sähe es nach einem Einbruch aus.
        const extended = days > APP_CONFIG.FULL_FEED_DAYS;
        const comparable = extended
            ? events.filter((ev) => ev.magnitude === null || ev.magnitude >= APP_CONFIG.MONTH_MIN_MAG)
            : events;
        byId('chart-time-note').hidden = !extended;
        this.byDay.canvas.dataset.labels = days > 14 ? 'off' : 'on';
        setRows(this.byDay, dailyRows(comparable, days, lang), translate('ch_time', lang));
    }
}
