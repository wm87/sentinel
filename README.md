<div align="center">

<img src="docs/signet.svg" width="72" height="72" alt="">

# SENTINEL

**Wo bebt, brennt und stürmt es gerade? Naturgefahren weltweit, live auf einem drehbaren 3D-Globus.**

[![CI](https://github.com/wm87/sentinel/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/wm87/sentinel/actions/workflows/ci.yml)
[![TypeScript 7](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![MapLibre GL JS 6](https://img.shields.io/badge/MapLibre_GL_JS-6-396CB2?logo=maplibre&logoColor=white)](https://maplibre.org/)
[![Chart.js 4](https://img.shields.io/badge/Chart.js-4-FF6384?logo=chartdotjs&logoColor=white)](https://www.chartjs.org/)
[![Lizenz: privates Testen frei](https://img.shields.io/badge/Lizenz-privates_Testen_frei-64748B)](#lizenz)

### [▶ Live-Demo öffnen](https://wm87.github.io/sentinel/)

[Funktionen](#funktionen) · [Einstufung](#einstufung) · [Schnellstart](#schnellstart) · [Architektur](#architektur)

[![SENTINEL: Neon-Globus mit Blick auf Ostasien, Erdbeben entlang der Plattengrenzen, rechts die Details zu einem Beben der Stärke 7,1 vor Japan](docs/showcase/startseite.webp)](https://wm87.github.io/sentinel/)

</div>

SENTINEL führt die offenen Meldungen von USGS, NASA EONET und GDACS zu einem Lagebild zusammen: Erdbeben, Vulkane, Wirbelstürme, Überschwemmungen, Waldbrände, Stürme und Dürren. Dieselbe Katastrophe aus mehreren Quellen erscheint nur einmal. Angezeigt werden nur Werte aus den Quellen, SENTINEL schätzt nichts hinzu.

> [!IMPORTANT]
> SENTINEL ersetzt **keine amtlichen Warnungen**. Verbindlich sind allein die zuständigen Behörden und Warnzentren. Was die Anwendung nicht leistet, steht unter [Grenzen](#grenzen).

**Inhalt:** [Live-Demo](#live-demo) · [Funktionen](#funktionen) · [Einstufung](#einstufung) · [Datenquellen](#datenquellen) · [Schnellstart](#schnellstart) · [Architektur](#architektur) · [Entwicklung](#entwicklung) · [Betrieb](#betrieb) · [Sicherheit und Datenschutz](#sicherheit-und-datenschutz) · [Grenzen](#grenzen) · [Pakete](#pakete) · [Lizenz](#lizenz)

## Live-Demo

**<https://wm87.github.io/sentinel/>**

Die Demo ist die vollständige Anwendung mit echten Daten, ohne Anmeldung und ohne Installation. Zum Einstieg:

| Probieren Sie                     | So geht es                                                            |
| --------------------------------- | --------------------------------------------------------------------- |
| Erde drehen                       | ziehen, mit einem Finger wischen oder Pfeiltasten                     |
| Vom Globus bis auf Straßenebene   | Mausrad oder zwei Finger                                              |
| Plattengrenzen einblenden         | Taste `P`, Plattennamen erscheinen beim Überfahren                    |
| Zugbahn eines Wirbelsturms sehen  | Zeitraum auf 30 Tage stellen, nur „Wirbelsturm“ wählen, Sturm anklicken |
| Regionen fair vergleichen         | „Beben ab“ auf 4,5 stellen, dann Taste `S` für die Statistik          |

## Funktionen

### Drehbarer Globus

<div align="center">
<picture>
<source media="(prefers-reduced-motion: reduce)" srcset="docs/showcase/globus-standbild.webp">
<img src="docs/showcase/globus.webp" width="480" alt="Animation: Der Globus dreht sich einmal um die eigene Achse, darauf die Ereignisse und Plattengrenzen">
</picture>
</div>

- Dunkles Land, leuchtende Küsten, Gradnetz und Sternenhimmel; beim Hineinzoomen geht die Kugel nahtlos in die Karte über
- Nahe Ereignisse werden zu Gruppen zusammengefasst, gefärbt nach Schwere; sie bleiben beim Drehen gleich, weil der Abstand auf der Kugeloberfläche zählt
- Die 52 tektonischen Platten des Modells PB2002 lassen sich einblenden, Subduktionszonen in Pink

### Auswerten und unterwegs nutzen

<table>
<tr>
<td width="50%" valign="top">

**Zugbahnen von Wirbelstürmen**

Bisheriger Weg, aktueller und höchster gemeldeter Wind, Alarmstufe und Beginn.

<img src="docs/showcase/wirbelsturm.webp" alt="Zugbahn des Wirbelsturms Zita bei Französisch-Polynesien mit Messwerten im Detailpanel">

</td>
<td width="50%" valign="top">

**Heatmap**

Zeigt, wo sich Ereignisse häufen, auch auf dem Globus und zusammen mit den Plattengrenzen.

<img src="docs/showcase/heatmap.webp" alt="Heatmap auf dem Globus, Schwerpunkte entlang des Pazifischen Feuerrings">

</td>
</tr>
<tr>
<td width="50%" valign="top">

**Statistik**

Ereignisse nach Typ, Region und Tag, Erdbeben nach Magnitude. Folgt immer den gesetzten Filtern.

<img src="docs/showcase/statistik.webp" alt="Statistik mit vier Diagrammen: Typ, Region, Magnitude und Ereignisse pro Tag">

</td>
<td width="50%" valign="top">

**Smartphone und Tablet**

Filter als Schublade, Details als Blatt von unten, Schaltflächen in Fingergröße.

<img src="docs/showcase/mobil.webp" alt="SENTINEL auf einem Tablet und drei Smartphones: Globus, Filter und Ereignisdetails">

</td>
</tr>
</table>

### Außerdem

- **Filter und Suche** nach Typ, Mindestmagnitude, Zeitraum bis 30 Tage sowie Ort und Land
- **Detailpanel** mit Messwerten, Prüfstatus, offizieller Alarmstufe und Link zur Originalmeldung
- **Live-Feed** mit den 40 neuesten Ereignissen als Laufband oder bis zu 200 als Liste
- **Meldung bei neuen kritischen Ereignissen**, solange die Seite geöffnet ist
- **CSV-Export** der gefilterten Ereignisse, in der deutschen Ansicht passend für ein deutsches Excel
- **Ausfallsicher:** Fällt eine Quelle aus, bleiben ihre letzten Daten sichtbar und die übrigen laufen weiter
- **Deutsch und Englisch**, sofort umschaltbar; Filter, Layer und Sprache bleiben im Browser gespeichert

<details>
<summary><b>Tastenkürzel</b></summary>

| Taste | Wirkung                    | Taste | Wirkung                    |
| :---: | -------------------------- | :---: | -------------------------- |
|  `R`  | Daten aktualisieren        |  `F`  | Neon-Animationen ein/aus   |
|  `S`  | Statistik öffnen           |  `E`  | CSV exportieren            |
|  `G`  | Globus oder flache Karte   |  `L`  | Deutsch oder Englisch      |
|  `H`  | Heatmap                    |  `/`  | Suche                      |
|  `P`  | Tektonische Platten        | `Esc` | Auswahl oder Filter schließen |

</details>

## Einstufung

Jede Stufe folgt festen Regeln. Meldet eine Quelle keinen Messwert, bleibt die Größe leer.

| Stufe        | Bedingung                                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Kritisch** | Alarmstufe Rot, Alarmstufe Orange (außer Dürren), Erdbeben ab M 6,0 oder aktiver Wirbelsturm ab 178 km/h                                          |
| **Warnung**  | Alarmstufe Gelb, Dürre mit Orange, Erdbeben ab M 5,0, aktiver Wirbelsturm ab 63 km/h, aktiver Vulkan oder aktiver Waldbrand ab 50.000 ha          |

Die Anzeige **Bedrohung** bewertet die letzten 72 Stunden, unabhängig von den Filtern und ohne Dürren: *Hoch* ab einem kritischen Ereignis, *Kritisch* ab drei, *Moderat* ab 20 Warnungen. Die Schwellen stehen in [`constants.ts`](src/config/constants.ts), die Regeln in [`severity.ts`](src/domain/severity.ts).

## Datenquellen

| Quelle                                                                              | Liefert                                                                              | Zeitraum                                        |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------- |
| [USGS](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php)                | Erdbeben mit Magnitude, Tiefe, Prüfstatus, PAGER-Alarmstufe und Tsunami-Hinweis       | 7 Tage vollständig, 30 Tage ab M 2,5            |
| [NASA EONET](https://eonet.gsfc.nasa.gov/)                                           | Stürme mit Zugbahn, Vulkane, Waldbrände, Überschwemmungen und weitere                 | 30 Tage                                         |
| [GDACS](https://www.gdacs.org/)                                                      | Offizielle Alarmstufen für Beben, Stürme, Fluten, Vulkane, Dürren und Waldbrände      | 30 Tage                                         |

<details>
<summary><b>So werden Doppelmeldungen erkannt</b></summary>

| Ereignis                   | Gilt als dasselbe, wenn                                       | Ergebnis                                                        |
| -------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------- |
| Erdbeben (USGS + GDACS)    | höchstens 2 Minuten und 150 km auseinander, ab M 4            | Messwerte von USGS, die höhere der beiden Alarmstufen           |
| Wirbelsturm (GDACS + EONET) | gleiche GDACS-Kennung, sonst höchstens 36 Stunden und 400 km auseinander | Alarmstufe von GDACS, Zugbahn und aktueller Wind von EONET |
| Vulkan (GDACS + EONET)     | gleiche GDACS-Kennung, sonst höchstens 30 km auseinander      | ein Eintrag mit beiden Quellen                                  |
| Übrige (GDACS + EONET)     | gleiche GDACS-Kennung                                         | ein Eintrag mit beiden Quellen                                  |

Umgesetzt in [`merge.ts`](src/domain/merge.ts).

</details>

## Schnellstart

Mit [Node.js](https://nodejs.org/) ab Version 22.12:

```bash
git clone https://github.com/wm87/sentinel.git
cd sentinel
npm ci
npm run dev
```

Danach öffnet sich <http://localhost:5173> im Browser. Zugangsdaten oder API-Schlüssel sind nicht nötig.

Ohne Node.js, nur mit Docker (PowerShell, Linux oder macOS):

```bash
docker run --rm -it -p 4173:4173 -e BROWSER=none -v "${PWD}:/app" -v sentinel_node_modules:/app/node_modules -w /app node:24-alpine sh -c "npm ci && npm run build && npm run preview -- --host"
```

Danach ist SENTINEL unter <http://localhost:4173> erreichbar, `Strg` + `C` beendet es.

## Architektur

SENTINEL läuft vollständig im Browser. Es gibt keinen eigenen Server, keine Datenbank und kein Framework.

```mermaid
flowchart LR
    U[USGS] --> A
    E[NASA EONET] --> A
    G[GDACS] --> A
    O[OpenStreetMap] --> W

    subgraph Browser
        A[services<br>laden, vereinheitlichen] --> M[domain<br>zusammenführen, einstufen, filtern]
        M --> K[Globus und Karte<br>MapLibre GL]
        M --> L[Feed, Warnungen, Details]
        M --> S[Statistik<br>Chart.js]
        M --> C[CSV-Export]
        W[Web Worker<br>färbt Kacheln um] --> K
    end
```

Die Fachregeln in `domain` kennen weder Oberfläche noch Netzwerk und lassen sich deshalb ohne Browser testen. Karten-Engine, Diagramme und Plattengrenzen sind eigene Pakete: Die Karte lädt parallel zu den Daten, der Rest erst bei Bedarf.

| Bereich   | Eingesetzt                                                                           |
| --------- | ------------------------------------------------------------------------------------ |
| Sprache   | TypeScript 7, HTML und CSS ohne Framework                                            |
| Karte     | MapLibre GL JS 6 auf WebGL 2, OpenStreetMap-Kacheln, im Web Worker umgefärbt          |
| Diagramme | Chart.js 4                                                                           |
| Schriften | Orbitron, Chakra Petch und Share Tech Mono, mit ausgeliefert                         |
| Qualität  | Vitest 5, strenge Typprüfung, GitHub Actions                                         |
| Build     | Vite 8, npm mit Prüfsummen (`package-lock.json`)                                     |

<details>
<summary><b>Projektstruktur</b></summary>

```text
index.html        Grundgerüst, Symbole und Content-Security-Policy
src/
  main.ts         verbindet Daten, Zustand und Oberfläche
  config/         Adressen, Grenzwerte, Schwellen der Einstufung
  domain/         Fachregeln: Zusammenführen, Einstufung, Filter, Gruppen, Kugelgeometrie
  services/       Abruf der drei Quellen und Umwandlung in ein gemeinsames Format
  state/          gespeicherte Einstellungen
  ui/             Karte, Detailpanel, Feed, Statistik, Schublade, Meldungen
  i18n/           Texte auf Deutsch und Englisch
  utils/          CSV-Export, Zahlen- und Zeitformate
  data/           Plattengrenzen des Modells PB2002
  styles/         Gestaltung
tests/            Tests der Fachregeln, Geometrie, Kacheln und Plattendaten
docs/             Bilder dieser Seite
```

</details>

## Entwicklung

| Aufgabe                      | Befehl                |
| ---------------------------- | --------------------- |
| Entwicklungsserver           | `npm run dev`         |
| Tests                        | `npm test`            |
| Typen prüfen                 | `npm run typecheck`   |
| Typen prüfen und bauen       | `npm run build`       |
| Fertigen Build ansehen       | `npm run preview`     |
| Fertigen Build ohne Node.js ansehen (Windows) | `py .claude/serve.py` |

[Die CI](.github/workflows/ci.yml) sucht bei jeder Änderung nach bekannten Schwachstellen, führt die Tests aus und baut die Anwendung. Erst wenn alles besteht, wird die Live-Demo aus `main` aktualisiert.

## Betrieb

`npm run build` erzeugt den Ordner `dist` mit rein statischen Dateien. Er läuft auf jedem Webserver, auch in einem Unterordner, und braucht keine Konfiguration.

- **Aktualisierung:** alle 5 Minuten, in der Oberfläche von 1 bis 30 Minuten einstellbar; im Hintergrund pausiert sie
- **Netzwerk:** Der Browser muss die vier Server unter [Sicherheit und Datenschutz](#sicherheit-und-datenschutz) erreichen
- **Kartenkacheln:** Für mehr als gelegentliche Nutzung einen eigenen oder bezahlten Kachelserver eintragen, siehe [Grenzen](#grenzen)

## Sicherheit und Datenschutz

- Keine Cookies, keine Konten, kein Tracking; Einstellungen bleiben im Speicher des Browsers
- Content-Security-Policy: Skripte und Schriften nur vom eigenen Server, Verbindungen nur zu vier festen Adressen
- Der Browser ruft Daten direkt ab. Dabei erfahren diese Dienste die IP-Adresse des Nutzers: `earthquake.usgs.gov`, `eonet.gsfc.nasa.gov`, `www.gdacs.org` und `tile.openstreetmap.org`
- Aus fremden Daten werden nur `https`-Links übernommen; im CSV-Export können fremde Texte nicht als Excel-Formel starten

## Grenzen

- **Keine Warn-App:** Meldungen erscheinen erst, wenn die Quellen sie veröffentlichen, und nur bei geöffneter Seite.
- **Erdbeben:** USGS erfasst Kleinstbeben fast nur in den USA. Regionen sind erst ab etwa M 4,5 vergleichbar.
- **Tsunamis:** Es gibt nur den Hinweis von USGS bei Beben ab M 6,5, keine Wellenhöhen und keine Entwarnung.
- **Regionen:** Die Zuordnung für die Statistik ist grob und folgt keinen Staatsgrenzen.
- **Kartenkacheln:** Die Server von OpenStreetMap sind spendenfinanziert, ohne Verfügbarkeitszusage, und dürfen Zugriffe bei hoher Last sperren ([Nutzungsregeln](https://operations.osmfoundation.org/policies/tiles/)).
- **Zugriffsschutz:** Es gibt keine Anmeldung. Wer die Adresse kennt, kann alles nutzen; Einschränkungen übernimmt der Webserver.
- **Browser:** Der Globus braucht WebGL 2, ohne laufen Feed, Warnungen und Statistik weiter. Geprüft wurde in Chrome, Smartphone und Tablet nur simuliert; Firefox und Safari stehen aus.

## Pakete

Für die geschäftliche Nutzung. Privates Testen ist kostenlos, siehe [Lizenz](#lizenz).

|                                       | Basic         | Professional   | Enterprise    |
| ------------------------------------- | :-----------: | :------------: | :-----------: |
| **Preis**                             | 99 € / Monat  | 299 € / Monat  | auf Anfrage   |
| Alle Datenquellen und Ereignistypen   |       ✓       |       ✓        |       ✓       |
| Karte, Live-Feed und Filter           |       ✓       |       ✓        |       ✓       |
| Statistik, Heatmap und Platten        |               |       ✓        |       ✓       |
| CSV-Export                            |               |       ✓        |       ✓       |
| On-Premise-Installation               |               |                |       ✓       |
| Eigene Datenquellen und Branding      |               |                |       ✓       |
| Nutzerverwaltung (LDAP/SAML) und API  |               |                | auf Anfrage   |
| Support                               | E-Mail, werktags | Antwort in 24 h | Ansprechpartner und SLA |

Anfragen bitte als [Issue](https://github.com/wm87/sentinel/issues) stellen. Issues sind öffentlich, vertrauliche Angaben gehören nicht hinein.

## Lizenz

© 2026 [wm87](https://github.com/wm87). Eigene, nicht standardisierte Lizenz, alle weiteren Rechte vorbehalten:

| Nutzung                                                              | Erlaubt      |
| -------------------------------------------------------------------- | ------------ |
| Live-Demo im Browser ausprobieren                                    | ja           |
| Privat und nicht kommerziell testen, Quelltext ansehen und anpassen  | ja           |
| Geschäftlich nutzen oder produktiv betreiben                         | nur mit Vertrag ([Pakete](#pakete)) |
| Weitergeben, veröffentlichen oder für andere bereitstellen           | nur mit Vertrag |

Maßgeblich ist der Text in [LICENSE.md](LICENSE.md).

Für mitgelieferte und abgerufene Inhalte gelten eigene Bedingungen:

- **Karte:** © [OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), ODbL, für SENTINEL umgefärbt; gilt auch für die Bilder auf dieser Seite
- **Ereignisdaten:** USGS, NASA EONET und GDACS nach den Bedingungen der jeweiligen Quelle, ohne Gewähr
- **Plattengrenzen:** Peter Bird (2003), [doi:10.1029/2001GC000252](https://doi.org/10.1029/2001GC000252), aufbereitet von Hugo Ahlenius, Nordpil ([fraxen/tectonicplates](https://github.com/fraxen/tectonicplates)), [ODC-BY 1.0](https://opendatacommons.org/licenses/by/1-0/), gekürzt auf Plattenkürzel, Subduktion und drei Nachkommastellen
- **Bibliotheken und Schriften:** MIT, BSD-3-Clause und OFL-1.1; der Build legt die Texte als `third-party-licenses.md` neben die App
