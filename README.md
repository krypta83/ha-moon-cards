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
| `summary_color` | grau            | Hintergrund der Zusammenfassung (siehe unten)        |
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
Per YAML kann auch eine eigene CSS-Farbe angegeben werden (z.B. `summary_color: "#e8f0ff"`),
die dann exakt so verwendet wird.

Die Aktionen sind die Standard-Aktionen von Home Assistant (`more-info`, `toggle`, `navigate`,
`url`, `perform-action`, `assist`, `none`).
Im Tooltip-Modus zeigt ein Tippen auf einen Balken (Touch) den Tooltip statt die Aktion auszulösen.

Zahlen werden im Zahlenformat aus dem HA-Benutzerprofil dargestellt.
„Ø pro Tag“ berücksichtigt nur abgeschlossene Tage, „Gesamt“ inkl. heute.

## Entwicklung

- Neue Karten als `dist/ha-moon-<name>.js` ablegen (Element `ha-moon-<name>`) und in `dist/ha-moon-cards.js` importieren.
- Nach Änderungen die `?v=`-Version im Import erhöhen, damit Browser die neue Datei laden.
- `test/test.html` zeigt die Karten mit Beispieldaten ohne Home Assistant
  (`python -m http.server 8765` im Repo-Root, dann `http://localhost:8765/test/test.html`).
