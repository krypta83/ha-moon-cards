# ha-moon-cards

Eigene Karten für Home Assistant.

Alle Karten heissen `ha-moon-*`.

## HA Moon History Card

`type: custom:ha-moon-history-card`

Tagesverbrauch der letzten N Tage (+ heute) als Balkendiagramm, mit Summe und Durchschnitt pro Tag.
Die Daten kommen aus den Langzeitstatistiken des Recorders – die Entität muss ein Energiezähler
(`state_class: total` / `total_increasing`, z.B. kWh) sein.

### Installation über HACS

1. HACS → ⋮ (oben rechts) → **Benutzerdefinierte Repositories**
2. Repository `https://github.com/krypta83/ha-moon-cards`, Typ **Dashboard** → Hinzufügen
3. In HACS nach **HA Moon Cards** suchen → Herunterladen
4. Browser neu laden (Cache leeren). Die Karte heisst im Karten-Dialog **Verbrauch Balkendiagramm**.

HACS registriert die Ressource `/hacsfiles/ha-moon-cards/ha-moon-cards.js` automatisch.

### Manuelle Installation

1. Den Inhalt von `dist/` nach `/config/www/ha-moon-cards/` kopieren.
2. Einstellungen → Dashboards → ⋮ → Ressourcen → Ressource hinzufügen:
   URL `/local/ha-moon-cards/ha-moon-cards.js`, Typ **JavaScript-Modul**.
3. Browser neu laden (Cache leeren).

### Optionen (auch im visuellen Editor)

| Option          | Standard        | Beschreibung                                         |
|-----------------|-----------------|------------------------------------------------------|
| `entity`        | –               | Energiezähler-Sensor (Pflicht)                       |
| `title`         | Name der Entität | Titel                                               |
| `days`          | `10`            | Anzahl abgeschlossener Tage (1–90)                   |
| `show_today`    | `true`          | Heutigen (laufenden) Tag zusätzlich anzeigen         |
| `icon`          | Icon der Entität | Eigenes Icon, z.B. `mdi:home-lightning-bolt`        |
| `color`         | `purple`        | Farbe für Icon und Balken (HA-Farbe oder CSS-Farbe)  |
| `bar_opacity`   | `0.5`           | Deckkraft der Balkenfüllung (0.1–1)                  |
| `value_display` | `above`         | Werte `above` (oberhalb), `tooltip` oder `both`      |
| `decimals`      | `1`             | Nachkommastellen                                     |
| `unit`          | aus Entität     | Einheit überschreiben                                |
| `show_summary`  | `true`          | Zusammenfassung (Gesamt / pro Tag) anzeigen          |
| `summary_color` | grau            | Hintergrund der Zusammenfassung (HA-Farbe)           |
| `summary_color_custom` | –        | Eigene HEX-Farbe, z.B. `"#efe6d8"` (hat Vorrang)     |
| `total_icon`    | eingebaut       | Icon für „Gesamt“                                    |
| `total_label`   | `Gesamt`        | Bezeichnung für „Gesamt“                             |
| `average_icon`  | eingebaut       | Icon für „pro Tag“                                   |
| `average_label` | `Ø pro Tag`     | Bezeichnung für „pro Tag“                            |
| `tap_action`        | `more-info` | Aktion beim Antippen der Karte                   |
| `icon_tap_action`   | `more-info` | Aktion beim Antippen des Icons                   |
| `hold_action`       | `none`      | Aktion beim Gedrückthalten                       |
| `double_tap_action` | `none`      | Aktion beim Doppeltippen                         |

Farben: Im Editor stehen die Farben von Home Assistant zur Auswahl (`red`, `teal`, `amber`, …),
sie passen sich dem Theme an. Für `summary_color` werden diese dezent eingefärbt.
Für eine eigene Farbe gibt es im Editor zusätzlich einen Farbwähler (`summary_color_custom`),
der als HEX gespeichert und exakt so verwendet wird.

Die Aktionen sind die Standard-Aktionen von Home Assistant (`more-info`, `toggle`, `navigate`,
`url`, `perform-action`, `assist`, `none`).
Im Tooltip-Modus zeigt ein Tippen auf einen Balken (Touch) den Tooltip statt die Aktion auszulösen.

Zahlen werden im Zahlenformat aus dem HA-Benutzerprofil dargestellt.
„Ø pro Tag“ berücksichtigt nur abgeschlossene Tage, „Gesamt“ inkl. heute.

## HA Moon Solar Card

`type: custom:ha-moon-solar-card`

Heutige Solarproduktion pro Stunde im Vergleich zur Vorhersage, im selben Design wie die History Card.
Alle Daten kommen aus dem **Energie-Dashboard** von Home Assistant:

- Ohne `entity` wird die Solarquelle aus dem Energie-Dashboard verwendet.
- Die Vorhersage (z.B. Forecast.Solar, Solcast) kommt aus der Vorhersage, die im Energie-Dashboard
  bei der Solarquelle hinterlegt ist. Ohne Vorhersage werden Vorhersagewerte und Abweichung ausgeblendet.
- „Heute bisher“ und die Stundenbalken kommen aus den 5-Minuten-Statistiken (Fallback: Stundenwerte).

Angezeigt werden: Produktion heute, Tagesvorhersage, Abweichung zur Vorhersage bis jetzt,
Stundenbalken (Vorhersage hell im Hintergrund), Spitze (stärkste Stunde), Uhrzeit der Spitze und Sonnenstunden.

| Option              | Standard                | Beschreibung                                            |
|---------------------|-------------------------|---------------------------------------------------------|
| `entity`            | Solarquelle Energie-Dashboard | Energiezähler der Solaranlage                     |
| `title`             | Name der Entität        | Titel                                                   |
| `icon`              | Icon der Entität        | Eigenes Icon                                            |
| `color`             | `amber`                 | Farbe für Icon und Balken (HA-Farbe oder CSS-Farbe)     |
| `bar_opacity`       | `0.85`                  | Deckkraft der Balken                                    |
| `decimals`          | `2`                     | Nachkommastellen                                        |
| `show_forecast`     | `true`                  | Vorhersage anzeigen                                     |
| `show_badge`        | `true`                  | Abweichung zur Vorhersage (bis jetzt) anzeigen          |
| `show_summary`      | `true`                  | Zusammenfassung anzeigen                                |
| `summary_color`     | grau                    | Hintergrund der Zusammenfassung (HA-Farbe)              |
| `summary_color_custom` | –                    | Eigene HEX-Farbe für die Zusammenfassung (hat Vorrang)  |
| `sun_threshold`     | `20`                    | Sonnenstunden: Zeit über diesem % der Tagesspitze       |
| `show_tooltip`      | `true`                  | Tooltip beim Überfahren der Balken                      |
| `hover_readouts`    | `true`                  | Beim Überfahren zeigen „Heute bisher“/„Vorhersage“ die Stunde (z.B. `12:00 – 13:00`) mit ihren Werten |
| `tap_action`, `icon_tap_action`, `hold_action`, `double_tap_action` | wie History Card | Interaktionen |

## HA Moon Consumption Card

`type: custom:ha-moon-consumption-card`

Heutiger Hausverbrauch pro Stunde. Ohne Entität wird er aus den Quellen des Energie-Dashboards berechnet
(Netzbezug + Solar − Einspeisung + Batterie-Entladung − Batterie-Ladung) und nach Herkunft eingefärbt:
Solar, Batterie, Netz. Hellgraue Balken zeigen den Verbrauch von gestern, das Badge die Abweichung zu gestern
bis zur gleichen Uhrzeit. Rechts oben steht die Autarkie (Anteil, der nicht aus dem Netz kommt).

```yaml
type: custom:ha-moon-consumption-card
```

| Option              | Standard                | Beschreibung                                            |
|---------------------|-------------------------|---------------------------------------------------------|
| `entity`            | Energie-Dashboard       | Eigener Verbrauchszähler (dann ohne Aufteilung; rechts „Gestern“ statt Autarkie) |
| `title`             | `Hausverbrauch`         | Titel                                                   |
| `icon`              | eingebaut               | Eigenes Icon                                            |
| `color`             | `purple`                | Farbe (Icon, Balken ohne Aufteilung)                    |
| `bar_opacity`       | `0.85`                  | Deckkraft der Balken                                    |
| `decimals`          | `2`                     | Nachkommastellen                                        |
| `show_sources`      | `true`                  | Balken nach Herkunft einfärben                          |
| `show_yesterday`    | `true`                  | Verbrauch von gestern zum Vergleich                     |
| `show_badge`        | `true`                  | Abweichung zu gestern anzeigen                          |
| `show_summary`      | `true`                  | Zusammenfassung: aus Solar, aus Netz, aus Batterie (ohne Batterie: Spitze um) |
| `summary_color`, `summary_color_custom` | grau | Hintergrund der Zusammenfassung                     |
| `show_tooltip`      | `true`                  | Tooltip beim Überfahren                                 |
| `hover_readouts`    | `true`                  | Beim Überfahren zeigen die Kennzahlen die Werte der Stunde |
| `tap_action`, `icon_tap_action`, `hold_action`, `double_tap_action` | wie History Card | Interaktionen |

## HA Moon Chart Card

`type: custom:ha-moon-chart-card`

Verlauf mehrerer Sensoren (z.B. PV-Leistung und Hausverbrauch) als Linien mit Legende und aktuellen Werten.
Daten kommen aus der 5-Minuten-Statistik (Fallback: Verlauf), der aktuelle Zustand bildet den Endpunkt.

```yaml
type: custom:ha-moon-chart-card
title: Aktuell
span: today
chart: classic
show_head: true
show_legend: true
readouts: true
show_axis: true
grid_options:
  rows: auto
series:
  - entity: sensor.pv_power
    fill: gradient
    color: solar
  - entity: sensor.house_consumption
    fill: gradient
    color: home
```

| Option          | Standard   | Beschreibung                                                             |
|-----------------|------------|--------------------------------------------------------------------------|
| `series`        | –          | Liste der Serien (siehe unten)                                           |
| `title`         | `Verlauf`  | Titel                                                                    |
| `icon`          | eingebaut  | Eigenes Icon                                                             |
| `color`         | 1. Serie   | Farbe des Icons im Header                                                |
| `span`          | `today`    | `today`, `today+tomorrow`, `yesterday+today`, `24h`, `48h`               |
| `chart`         | `classic`  | `classic` (geglättet), `line`, `step`                                    |
| `chart_height`  | `140`      | Höhe des Diagramms in px                                                 |
| `show_head`     | `true`     | Kopfzeile anzeigen                                                       |
| `show_legend`   | `true`     | Legende anzeigen                                                         |
| `legend_position` | `top`    | Legende oberhalb (`top`) oder unterhalb (`bottom`) des Diagramms         |
| `readouts`      | `true`     | Aktuelle Werte in der Legende                                            |
| `show_axis`     | `true`     | Zeitachse anzeigen                                                       |
| `show_tooltip`  | `true`     | Tooltip beim Überfahren                                                  |
| `hover_readouts`| `true`     | Beim Überfahren die Werte des Zeitpunkts in der Legende anzeigen (bei `show_tooltip: false` erscheint die Uhrzeit auf der X-Achse, deren Beschriftung beim Hovern ausgeblendet wird) |
| `decimals`      | HA-Format  | Nachkommastellen (leer = Anzeigeformat der Entität)                      |
| `entity`        | 1. Serie   | Entität für Detailansicht/Aktionen                                       |

Serien: `entity` (Pflicht), `name`, `color`, `fill` (`gradient`, `solid`, `none`), `stroke_width`
(Linienstärke in px, Standard `2`), `unit`, `decimals`.

Im Editor werden Serien wie bei den HA-Karten bearbeitet: jede Zeile zeigt Icon, Name und
„Bereich ▸ Gerät“, lässt sich per Drag & Drop verschieben, der Stift (oder ein Klick auf die Zeile) öffnet
„Serie bearbeiten“ mit Zurück-Pfeil, das X entfernt die Serie. Der aktuelle Zeitpunkt ist mit einer gestrichelten Linie markiert,
der Tooltip zeigt beim Überfahren auch Zeiten ohne Werte an.
Farben: Bedeutungsfarben wie im Energie-Dashboard (`solar`, `home`, `grid`, `grid_return`, `battery`,
`battery_in`, `gas`, `water`), HA-Farben (`purple`, `amber`, …) oder eigene HEX-Farben.

## Animation

Alle Karten animieren beim Laden: Balken wachsen von unten, Linien zeichnen sich von links nach rechts.
Abschaltbar pro Karte mit `animate: false` (im Editor unter „Darstellung“). Bei aktivierter
Systemeinstellung „Bewegung reduzieren“ wird nicht animiert.

## Entwicklung

- Neue Karten als `dist/ha-moon-<name>-card.js` ablegen (Element `ha-moon-<name>-card`)
  und in `dist/ha-moon-cards.js` importieren.
- Gemeinsames Design, Farben, Interaktionen und Editor-Basis liegen in `dist/ha-moon-common.js`.
- Nach Änderungen die `?v=`-Version in allen Imports erhöhen, damit Browser die neuen Dateien laden.
- `test/test.html` (History), `test/solar.html` (Solar), `test/chart.html` (Chart) und
  `test/editor.html` (Editor mit vereinfachter ha-form-Attrappe) zeigen die Karten mit Beispieldaten ohne Home Assistant
  (`python -m http.server 8765` im Repo-Root, dann `http://localhost:8765/test/test.html`).
