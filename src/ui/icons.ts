/** Die Zeichnungen liegen als <symbol id="i-…"> in index.html. */
export type IconName =
    | 'earthquake'
    | 'volcano'
    | 'tsunami'
    | 'hurricane'
    | 'flood'
    | 'wildfire'
    | 'storm'
    | 'drought'
    | 'other'
    | 'export'
    | 'pause'
    | 'play'
    | 'list'
    | 'target'
    | 'link'
    | 'close';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function createIcon(name: IconName, className = ''): SVGSVGElement {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', className ? `icon ${className}` : 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', `#i-${name}`);
    svg.append(use);
    return svg;
}

/** Ersetzt den Inhalt eines Knopfs durch Symbol und Text. */
export function setIconLabel(el: HTMLElement, icon: IconName, text: string): void {
    el.replaceChildren(createIcon(icon), text);
}
