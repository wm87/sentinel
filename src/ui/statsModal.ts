import type { DisasterEvent, Lang } from '../types/disaster';
import { byId } from '../utils/dom';
import type { StatsCharts } from './statsCharts';

export interface StatsData {
    events: DisasterEvent[];
    days: number;
    lang: Lang;
}

export class StatsModal {
    private charts: StatsCharts | null = null;

    constructor(
        private readonly getData: () => StatsData,
        private readonly onClosed: () => void
    ) {}

    private get dialog(): HTMLDialogElement {
        return byId<HTMLDialogElement>('stats-modal');
    }

    public init(): void {
        const { dialog } = this;
        byId('stats-modal-close').addEventListener('click', () => dialog.close());
        dialog.addEventListener('close', () => this.onClosed());

        // Safari kennt closedby="any" noch nicht. Verglichen wird die Zeigerposition,
        // weil der Dialog auch bei Klicks auf seinen eigenen Rand das Ziel ist.
        if (!('closedBy' in HTMLDialogElement.prototype)) {
            dialog.addEventListener('click', (e) => {
                const r = dialog.getBoundingClientRect();
                const outside =
                    e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
                if (outside) dialog.close();
            });
        }
    }

    public isOpen(): boolean {
        return this.dialog.open;
    }

    public async open(): Promise<void> {
        if (this.isOpen()) return;
        this.dialog.showModal();
        if (!this.charts) {
            // Chart.js wird erst beim ersten Öffnen geladen. Nach einem Update der Website gibt es die Datei
            // eines noch offenen, alten Tabs nicht mehr. Ein leeres Fenster wäre dann keine Hilfe.
            try {
                const { StatsCharts } = await import('./statsCharts');
                this.charts ??= new StatsCharts();
            } catch (err) {
                this.dialog.close();
                throw err;
            }
        }
        this.refresh();
    }

    public refresh(): void {
        if (!this.isOpen() || !this.charts) return;
        const { events, days, lang } = this.getData();
        this.charts.update(events, days, lang);
    }
}
