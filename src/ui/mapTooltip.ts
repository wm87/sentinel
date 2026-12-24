import { create } from '../utils/dom';

const EDGE = 8;

/** Ein einziges Hinweisfeld für Marker, Punkte und Plattengrenzen. */
export class MapTooltip {
    private readonly el = create('div', 'cyber-tooltip');

    constructor(private readonly host: HTMLElement) {
        this.el.hidden = true;
        // Der Inhalt steht für Screenreader schon in der Beschriftung des Markers.
        this.el.setAttribute('aria-hidden', 'true');
        host.append(this.el);
    }

    /** Zeigt den Inhalt über dem Punkt, oder darunter, wenn oben kein Platz ist. */
    public show(content: Node[], x: number, y: number, gap: number): void {
        this.el.replaceChildren(...content);
        this.el.hidden = false;
        const { offsetWidth: width, offsetHeight: height } = this.el;
        const left = Math.max(EDGE, Math.min(this.host.clientWidth - width - EDGE, x - width / 2));
        const above = y - gap - height;
        this.el.style.translate = `${Math.round(left)}px ${Math.round(above < EDGE ? y + gap : above)}px`;
    }

    public hide(): void {
        this.el.hidden = true;
    }
}
