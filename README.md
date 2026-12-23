# ha-moon-cards

Eigene Karten für Home Assistant.

Alle Karten heissen `ha-moon-*`.

## Installation

### Über HACS

1. HACS → ⋮ (oben rechts) → **Benutzerdefinierte Repositories**
2. Repository `https://github.com/krypta83/ha-moon-cards`, Typ **Dashboard** → Hinzufügen
3. In HACS nach **HA Moon Cards** suchen → Herunterladen
4. Browser neu laden (Cache leeren). Alle Karten erscheinen im Karten-Dialog als **Moon …**.

Alle Karten stecken in **einer** Datei: `ha-moon-cards.js`. HACS registriert dafür genau eine Ressource
(`/hacsfiles/ha-moon-cards/ha-moon-cards.js`). Ältere, einzeln eingetragene Ressourcen
(`ha-moon-history-card.js`, `ha-moon-common.js` …) unter Einstellungen → Dashboards → ⋮ → Ressourcen entfernen.

### Manuell

1. `dist/ha-moon-cards.js` nach `/config/www/ha-moon-cards/` kopieren.
2. Einstellungen → Dashboards → ⋮ → Ressourcen → Ressource hinzufügen:
   URL `/local/ha-moon-cards/ha-moon-cards.js`, Typ **JavaScript-Modul**.
3. Browser neu laden (Cache leeren).

## Layout in Sections

In Sections-Ansichten richten sich alle Karten am Raster aus (Zeilen à 56 px + 8 px Abstand):

- **Standard:** Die Karte bringt eine passende Zeilenzahl mit (Energiefluss 6 Zeilen; Inhaltskarten wie Fahrzeug,
  Haushaltsgerät, Aktive Geräte messen ihre Höhe selbst). Die Zusammenfassung steht immer unten – freier Platz
  kommt darüber, nie darunter. Kanten fluchten mit Kachel-Karten daneben – vier Kacheln
  untereinander sind gleich hoch wie eine 4-zeilige Moon-Karte.
- **Eigene Höhe** (z.B. 12 × 4 im Layout-Editor): Die Karte füllt die Zelle genau; Diagramme und der
  Energiefluss passen sich der Höhe an, die Zusammenfassung bleibt unten.
- **Automatische Höhe:** Die Höhe wird auf ganze Rasterzeilen aufgerundet. Home Assistant legt solche Karten
  aber in eine einzige, wachsende Rasterzeile – für saubere Kanten neben Kacheln lieber eine Zeilenzahl verwenden.

## Gemeinsame Optionen und Editor

Alle Karten mit Kopfzeile verstehen dieselben Optionen und haben im Editor denselben Abschnitt **Kopfzeile**:

| Option        | Standard            | Beschreibung                                                   |
|---------------|---------------------|----------------------------------------------------------------|
| `show_header` | `true`              | `false` blendet die ganze Kopfzeile aus (früher `show_head`)   |
| `title`       | je nach Karte       | Titel; leer = Name der Entität bzw. Standardtitel der Karte    |
| `subtitle`    | je nach Karte       | Eigener Untertitel (Entitäten, Temperatur, Kamera, Personen)         |
| `icon`        | je nach Karte       | Icon im Kopf                                                   |
| `color`       | je nach Karte       | Farbe von Icon und Akzenten                                    |

Die Editoren sind überall gleich aufgebaut: oben der Inhalt (Entität, Liste, Art), dann **Kopfzeile**, danach
die Abschnitte der Karte, **Darstellung**, **Zusammenfassung** (wo vorhanden) und zuletzt **Interaktionen**
(`tap_action`, `icon_tap_action`, `hold_action`, `double_tap_action`).


## HA Moon History Card

`type: custom:ha-moon-history-card`

Tagesverbrauch der letzten N Tage (+ heute) als Balkendiagramm, mit Summe und Durchschnitt pro Tag.
Die Daten kommen aus den Langzeitstatistiken des Recorders – die Entität muss ein Energiezähler
(`state_class: total` / `total_increasing`, z.B. kWh) sein.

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
| `summary_opacity` | je nach Farbe | Deckkraft des Hintergrunds in % (0–100, Slider im Editor) |
| `total_label`   | `Gesamt`        | Bezeichnung für „Gesamt“                             |
| `average_label` | `Ø pro Tag`     | Bezeichnung für „pro Tag“                            |
| `tap_action`        | `more-info` | Aktion beim Antippen der Karte                   |
| `icon_tap_action`   | `more-info` | Aktion beim Antippen des Icons                   |
| `hold_action`       | `none`      | Aktion beim Gedrückthalten                       |
| `double_tap_action` | `none`      | Aktion beim Doppeltippen                         |

Farben: Im Editor stehen die Farben von Home Assistant zur Auswahl (`red`, `teal`, `amber`, …),
sie passen sich dem Theme an. Für `summary_color` werden diese dezent eingefärbt.
Für eine eigene Farbe gibt es im Editor zusätzlich einen Farbwähler (`summary_color_custom`),
der als HEX gespeichert und exakt so verwendet wird. Mit `summary_opacity` (alle Karten mit Zusammenfassung)
lässt sich die Deckkraft einstellen; ohne Angabe gilt: neutral 7 %, HA-Farbe 18 %, eigene Farbe 100 %.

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

## HA Moon Flow Card

`type: custom:ha-moon-flow-card`

Aktueller Energiefluss: Solar oben (eine Zeile pro Anlage, z.B. zwei Dachflächen), Netz links, Haus rechts,
Batterie unten. Alle Flüsse laufen über einen Knotenpunkt in der Mitte; animierte Punkte zeigen Richtung und
Stärke (je mehr Leistung, desto schneller). Netz: blau bei Bezug, violett bei Einspeisung – Batterie: türkis beim
Entladen, pink beim Laden. Das Badge zeigt die aktuelle Autarkie, die Zusammenfassung die Tageswerte aus dem
Energie-Dashboard. Ein Klick auf einen Kreis öffnet die Detailansicht des Sensors.

```yaml
type: custom:ha-moon-flow-card
solar:
  - entity: sensor.pv_dach_sued_power
    name: Dach Süd
  - entity: sensor.pv_dach_west_power
    name: Dach West
grid_entity: sensor.grid_power
battery_entity: sensor.battery_power
battery_soc_entity: sensor.battery_soc
```

| Option               | Standard          | Beschreibung                                                   |
|----------------------|-------------------|----------------------------------------------------------------|
| `solar`              | Energie-Dashboard | Leistungssensoren (W/kW) der Solaranlagen, mit optionalem `name`, `color`, `icon` |
| `grid_entity`        | Energie-Dashboard | Netzleistung, positiv = Bezug, negativ = Einspeisung           |
| `grid_invert`        | `false`           | Vorzeichen der Netzleistung umkehren                           |
| `grid_export_entity` | –                 | Separater Einspeisesensor (dann: Netz = `grid_entity` − Einspeisung) |
| `battery_entity`     | Energie-Dashboard | Batterieleistung, positiv = Entladen, negativ = Laden          |
| `battery_invert`     | `false`           | Vorzeichen der Batterieleistung umkehren                       |
| `battery_soc_entity` | –                 | Ladezustand in %                                               |
| `home_entity`        | berechnet         | Hausverbrauch; leer = Solar + Netz + Batterie                  |
| `grid_color`, `grid_export_color`, `grid_icon` | Energie-Dashboard | Farbe bei Bezug / Einspeisung, Icon des Netzes |
| `battery_color`, `battery_charge_color`, `battery_icon` | Energie-Dashboard | Farbe beim Entladen / Laden, Icon der Batterie |
| `home_color`, `home_icon` | Energie-Dashboard | Farbe und Icon des Hauses                               |
| `flow_animation`     | `true`            | Fluss animieren                                                |
| `show_status`        | `true`            | Chip mit Netzstatus: Bezug, Solar, Batterie oder Einspeisung   |
| `show_badge`         | `true`            | Chip mit Autarkie                                              |
| `show_summary`       | `true`            | Tageswerte: Produktion, Bezug, Einspeisung                     |
| `title`, `icon`, `color`, `summary_color`, `summary_color_custom`, `summary_opacity`, Aktionen | | wie bei den anderen Karten |

Ohne Angaben verwendet die Karte die Leistungssensoren aus dem Energie-Dashboard, sofern dort welche hinterlegt sind.

## HA Moon Devices Card

`type: custom:ha-moon-devices-card`

Alle Geräte, die gerade Strom beziehen – sortiert nach Leistung, mit Balken, Bereich und Summe.

```yaml
type: custom:ha-moon-devices-card
mode: auto                 # alle Leistungssensoren automatisch
exclude:
  - sensor.wechselrichter_leistung
home_entity: sensor.hausverbrauch_leistung
```

```yaml
type: custom:ha-moon-devices-card
mode: manual
entities:
  - entity: sensor.waschmaschine_leistung
    name: Waschmaschine
    icon: mdi:washing-machine
    color: blue
  - sensor.kuehlschrank_leistung
```

| Option          | Standard   | Beschreibung                                                            |
|-----------------|------------|-------------------------------------------------------------------------|
| `mode`          | `auto`     | `auto` = automatisch erkennen, `manual` = eigene Liste (`entities`)     |
| `source`        | `power`    | nur `auto`: `power` = alle Leistungssensoren, `energy` = Geräte aus dem Energie-Dashboard (mit Leistungssensor) |
| `exclude`       | –          | nur `auto`: ignorierte Entitäten                                        |
| `exclude_integrations` | –   | nur `auto`: alle Entitäten dieser Integrationen ignorieren (z.B. `solaredge`) |
| `entities`      | –          | nur `manual`: Liste mit `entity`, optional `name`, `icon`, `color`      |
| `min_power`     | `5`        | Ab dieser Leistung (W) gilt ein Gerät als aktiv                         |
| `max_items`     | `8`        | Maximale Zeilen (0 = alle), der Rest wird als „+N weitere“ zusammengefasst |
| `sort`          | `power`    | nur `manual`: `power` oder `config` (Reihenfolge der Liste)             |
| `show_inactive` | `true`     | nur `manual`: inaktive Geräte abgedunkelt mit „Aus“ anzeigen            |
| `show_bars`, `show_area`, `show_badge` | `true` | Balken, Bereich und Chip im Kopf (Hausverbrauch, sonst Summe der Geräte) |
| `home_entity`   | –          | Hausverbrauch (W); Liste und Zusammenfassung zeigen dann „Nicht erfasst“ |
| `show_untracked` | `true`    | „Nicht erfasst“ als graue Zeile zuunterst in der Liste                  |
| `title`, `icon`, `color`, `animate`, `show_summary`, `summary_color`, `summary_color_custom`, `summary_opacity`, Aktionen | | wie bei den anderen Karten |

Im Automatikmodus werden Sensoren mit `device_class: power` (W/kW) verwendet – ohne ausgeblendete und
Diagnose-Entitäten und ohne die Netz-/Solar-/Batterie-Sensoren aus dem Energie-Dashboard. Name und Icon kommen von der Entität (ohne vorangestellten Gerätenamen; bei allgemeinen Namen wie „Leistung“ wird der Gerätename verwendet).
Ein Klick auf eine Zeile öffnet die Detailansicht des Sensors.

## HA Moon Appliance Card

`type: custom:ha-moon-appliance-card`

Waschmaschine, Geschirrspüler oder Trockner. Inaktiv nur die Kopfzeile (Standardhöhe einer Kachel),
aktiv mit Restzeit, Gesamtdauer, Fertig-Zeit, Fortschrittsbalken und Details (Programm, Energie, Wasser bzw. verstrichene Zeit) als Kacheln.
Hinweise (z.B. Salz, Klarspüler) stehen als Füllstand-Ringe im Kopf – auch wenn das Gerät aus ist.

```yaml
type: custom:ha-moon-appliance-card
entity: sensor.waschmaschine_betriebszustand
appliance_type: washer
remaining_entity: sensor.waschmaschine_verbleibende_zeit
elapsed_entity: sensor.waschmaschine_verstrichene_zeit
program_entity: select.waschmaschine_programm
energy_entity: sensor.waschmaschine_energie
power_entity: switch.waschmaschine
entities:
  - entity: binary_sensor.waschmaschine_waschmittel
    name: Waschmittel nachfüllen
  - entity: sensor.geschirrspueler_klarspueler
    icon: mdi:water-opacity
    warn_below: 15
```

| Option             | Standard      | Beschreibung                                                          |
|--------------------|---------------|-----------------------------------------------------------------------|
| `entity`           | –             | Betriebszustand; aus/bereit/fertig = inaktiv                          |
| `appliance_type`   | `washer`      | `washer`, `dishwasher`, `dryer` oder `dehumidifier` (Icon und Standardname) |
| `remaining_entity` | –             | Restzeit: Dauer (min/h/s oder `HH:MM`) oder Zeitstempel der Fertig-Zeit |
| `elapsed_entity`   | –             | Verstrichene Zeit (Dauer) oder Startzeitpunkt; Gesamtdauer = verbleibend + verstrichen |
| `total_entity`     | –             | Gesamtdauer; leer = verbleibend + verstrichen, sonst aus Fortschritt bzw. beim Start gemerkt |
| `progress_entity`  | –             | Fortschritt in %; leer = aus Gesamtdauer und Restzeit berechnet       |
| `program_entity`, `program_icon` | – | Programm (Details)                                              |
| `energy_entity`    | –             | Energie des Durchlaufs (Details)                              |
| `water_entity`     | –             | Wasser (Details); leer = verstrichene Zeit                    |
| `entities`         | –             | Hinweise als Ringe im Kopf (`entity`, `name`, `icon`, `warn_below`): Wert in % = Füllstand, orange ab `warn_below` (Standard 20); binärer Sensor „an“ = Warnung. Antippen öffnet die Details |
| `show_summary`     | `true`        | Details anzeigen                                                      |
| `summary_style`    | `tiles`       | `tiles` (Kacheln, leicht schattiert, nebeneinander) oder `plain` (früher `details_style`) |
| `summary_columns`  | `auto`        | Details nebeneinander: `auto` (so viele wie Platz haben) oder `2`–`5` |
| `summary_color`, `summary_color_custom`, `summary_opacity` | – | Farbe der Kacheln wie bei den anderen Karten |
| `animate`          | `true`        | Animation im Kopf, solange das Gerät läuft (Trommel, Sprüharm, Trockner bzw. Luftstrom) und Fortschritt. In schmalen Karten (unter 340 px, z. B. 6 Spalten) ersetzt die Animation das Icon in gleicher Grösse |
| `power_entity`     | –             | Schalter für die Ein/Aus-Taste oben rechts                            |
| `active_states`    | automatisch   | Liste der Zustände, in denen das Gerät aktiv ist (z.B. `run`)         |
| `show_progress`, `show_finish_time` | `true` | Fortschrittsbalken und „Fertig um“                       |
| `title`, `icon`, `color`, `animate`, Aktionen | | wie bei den anderen Karten                               |

### Luftentfeuchter

Mit `appliance_type: dehumidifier` ist die Karte im Betrieb 6 × 2 gross. Aus: nur die Kopfzeile mit grauem Icon (6 × 1) –
auch wenn im Layout-Editor eine feste Zeilenzahl eingestellt ist. An: die Karte ist leicht in der Kartenfarbe getönt und hat einen Rahmen in der Kartenfarbe (25 %), um das Icon pulsiert ein Ring mit Tropfen-Plakette, rechts im Kopf strömt feuchte Luft durch einen Kreis und tropft
als Wasser nach unten. Darunter Stromverbrauch und Luftfeuchte als Tasten wie bei der Status-Karte: nur Icon und Wert, in der Kartenfarbe
(andere Farbe mit `summary_color` …, ohne Hintergrund mit `summary_style: plain`).

```yaml
type: custom:ha-moon-appliance-card
entity: humidifier.keller
appliance_type: dehumidifier
power_usage_entity: sensor.entfeuchter_leistung
humidity_entity: sensor.keller_luftfeuchtigkeit   # optional
color: teal
```

| Option               | Beschreibung                                                                 |
|----------------------|------------------------------------------------------------------------------|
| `power_usage_entity` | Stromverbrauch (W)                                                           |
| `humidity_entity`    | Luftfeuchte in %; leer = Attribut `current_humidity` der Entität (z.B. `humidifier.*`) |
| `power_entity`       | Ein/Aus-Taste oben rechts (auch die `humidifier`-Entität selbst)             |
| `active_opacity`     | Tönung der Karte im Betrieb in % (0–50, Standard 12)                         |

## HA Moon Vehicle Card

`type: custom:ha-moon-vehicle-card`

Fahrzeug (Elektro oder Verbrenner) im Stil der anderen Karten, in zwei Stilen:

- **Vollständig** (`style: full`, Standard, 3 Zeilen): Untertitel mit Standort und Innentemperatur, Reichweite gross,
  rechts daneben Ladeinfo („Lädt 11 kW · bis 15:40“) bzw. Km-Stand · Ladeziel und der Akku, dünner Balken,
  darunter flache Tasten mit Namen wie die Kachel-Features in HA (bis 3 pro Zeile).
- **Kompakt** (`style: compact`, 2 Zeilen): Reichweite und Standort im Untertitel, Balken direkt darunter,
  eine Zeile mit Akku/Ladeinfo links und runden Icon-Tasten rechts (was keinen Platz hat, wird ausgeblendet).

**Beim Laden** wird die Karte grün (`charging_color`, übersteuert Kartenfarbe und das Rot bei niedrigem Akku) und animiert:
Energie fliesst als Streifen durch den Balken, dessen Spitze pulsiert; das Kopf-Icon bekommt einen Puls-Ring und eine
Blitz-Plakette, der Rahmen wird leicht grün (25 %). Mit `animate: false` bleiben nur die Farben.

```yaml
type: custom:ha-moon-vehicle-card
style: full
vehicle_type: electric
range_entity: sensor.auto_reichweite
battery_entity: sensor.auto_ladestand
charge_limit_entity: number.auto_ladeziel
charging_entity: sensor.auto_ladestatus     # charging, complete, disconnected …
charging_power_entity: sensor.auto_ladeleistung
charge_end_entity: sensor.auto_ladeende
lock_entity: lock.auto
odometer_entity: sensor.auto_kilometerstand
location_entity: device_tracker.auto
summary_columns: auto
buttons:
  - entity: climate.auto
    name: Klima
    icon: mdi:fan
  - entity: switch.auto_waechter_modus
    name: Wächter
    icon: mdi:cctv
  - entity: button.auto_entfrosten
    name: Entfrosten
    icon: mdi:car-defrost-front
  - entity: cover.auto_kofferraum
    name: Kofferraum
```

| Option                  | Standard   | Beschreibung                                                     |
|-------------------------|------------|------------------------------------------------------------------|
| `style`                 | `full`     | `full` (Vollständig) oder `compact` (Kompakt)                    |
| `vehicle_type`          | `electric` | `electric` (Akku) oder `combustion` (Tank)                       |
| `range_entity`          | –          | Reichweite                                                       |
| `battery_entity`        | –          | Ladestand bzw. Tankfüllung in % (Balken, ab ≤ 20 % rot)          |
| `charge_limit_entity`   | –          | Ladeziel in % (Markierung im Balken)                             |
| `last_known`          | `true`     | Ist ein Wert „unbekannt“ oder „nicht verfügbar“ (z.B. Tesla im Schlafmodus), zeigt die Karte den letzten bekannten Wert mit „Stand 14:32“. Ohne bekannten Wert erscheint ein Platzhalter |
| `charging_entity`       | –          | Ladestatus-Sensor (`starting`/`charging` = lädt, `complete`, `stopped` …) oder binär; leer = Ladeleistung > 0 |
| `charging_power_entity` | –          | Ladeleistung („Lädt 11 kW“)                                      |
| `charging_color`        | `green`    | Farbe beim Laden (übersteuert alle anderen Farben)               |
| `charge_end_entity`     | –          | Ladeende als Zeitstempel oder Restdauer („bis …“)                |
| `plugged_entity`        | –          | Ladekabel angeschlossen („Angeschlossen“ bzw. Ladestatus statt Ladeinfo); leer = aus dem Ladestatus (alles ausser `disconnected`) |
| `buttons`               | –          | Schnellaktionen (`entity`, `name`, `icon`, `tap_action`), Vollständig: flache Tasten mit Namen, Kompakt: runde Icon-Tasten. Tippen: Schalter/Klappe/Klimaanlage umschalten, Taste drücken, Skript/Szene starten oder eigene Aktion; Gedrückthalten: Detailansicht. Aktiv in der Kartenfarbe, offene Klappen/Schlösser orange, Klimaanlage mit Zieltemperatur |
| `summary_style`         | `plain`    | Nur Vollständig: `plain` (Tasten mit Namen) oder `tiles` (Kacheln mit Icon, Name und Zustand, wie die Geräte-Karte) |
| `summary_columns`       | `auto`     | Nur Vollständig: nebeneinander, `auto` (Tasten bis 3, Kacheln nach Breite) oder `2`–`5` |
| `summary_color`, `summary_color_custom`, `summary_opacity` | – | Farbe der Kacheln wie bei den anderen Karten |
| `show_summary`          | `true`     | Schnellaktionen anzeigen                                         |
| `lock_entity`           | –          | Schloss: Taste im Kopf (orange wenn entriegelt) öffnet die Detailansicht |
| `location_entity`, `temperature_entity` | – | Untertitel: Standort · Innentemperatur (sonst von einer Klimaanlage in `buttons`) |
| `odometer_entity`       | –          | Km-Stand (neben dem Akku, wenn nicht geladen wird)               |
| `show_progress`         | `true`     | Ladestand-Balken                                                 |
| `title`, `icon`, `color`, `animate`, Aktionen | | wie bei den anderen Karten |

## HA Moon Entities Card

`type: custom:ha-moon-entities-card`

Liste im Stil der Geräte-Karte – ideal für viele Messwerte (z.B. eine Wetterstation): pro Zeile ein farbiges
Icon (36 px), Name und Wert, darunter der optionale Zusatzwert („gefühlt 3.0 °C“, „NW“) und eine feine **Skala**
über die ganze Breite. Licht, Schalter usw. bekommen einen Schalter, Text-Zustände wie „Offen“ erscheinen farbig, nicht verfügbare
Entitäten abgeblendet. Farbe, Icon und Skala ergeben sich aus der `device_class` (Temperatur −10–40 °C orange,
Feuchte 0–100 % cyan, Wind 0–60 km/h teal, Luftdruck 900–1060 hPa rot, UV 0–11, Helligkeit …), pro Zeile
überschreibbar. Rechts im Kopf steht die letzte Änderung aller Zeilen. Die Höhe richtet sich nach dem Inhalt am
Raster aus; übriger Platz verteilt sich auf die Zeilen.

```yaml
type: custom:ha-moon-entities-card
title: Wetterstation             # optional – ohne Titel keine Kopfzeile
subtitle: Garten
icon: mdi:weather-cloudy
entities:
  - entity: sensor.temperatur
    value2_entity: sensor.gefuehlt
    value2_name: gefühlt
  - sensor.luftfeuchtigkeit
  - entity: sensor.wind
    value2_entity: sensor.windrichtung
  - entity: sensor.luftdruck
    min: 900
    max: 1000
  - entity: sensor.uv_index
    thresholds:                  # Farbe nach Wert (frei wählbar): ab 0 grün, ab 3 orange, ab 6 rot
      - { value: 0, color: green }
      - { value: 3, color: orange }
      - { value: 6, color: "#d32f2f" }
  - light.kueche
```

| Option            | Standard   | Beschreibung                                                              |
|-------------------|------------|---------------------------------------------------------------------------|
| `entities`        | –          | Zeilen (Entität oder Objekt, siehe unten)                                 |
| `title`, `subtitle`, `icon` | – | Kopfzeile (nur mit Titel)                                               |
| `color`           | `orange`   | Farbe für Zeilen ohne Sensorart (Schalter, aktive Entitäten)              |
| `show_bars`       | `true`     | Skalen anzeigen                                                           |
| `show_updated`    | `true`     | Letzte Änderung rechts im Kopf                                            |
| `secondary_info`  | `none`     | Zusatz unter dem Namen: `last-changed`, `last-updated`, `state`, `none`   |
| `show_toggle`     | `true`     | Schalter für Licht, Schalter, Ventilator, Automation …                    |

Pro Zeile: `entity`, `name`, `icon`, `color`, `attribute` (Wert aus Attribut statt Zustand), `value2_entity`,
`value2_attribute`, `value2_name` (Zusatzwert unter dem Namen), `min`, `max`, `show_bar` (Skala),
`thresholds` (Liste aus `value` und `color`: ab diesem Wert färben sich Icon, Skala und Wert – HA-Farbe oder
HEX; im Editor bis zu 3 Schwellwerte mit Farbwähler),
`secondary_info` (zusätzlich `entity-id`), `show_toggle`, `tap_action` (Standard Detailansicht), `hold_action`.

## HA Moon Temperature Card

`type: custom:ha-moon-temperature-card`

Raumklima als ruhige Liste im Stil der Entities-Karte: Pro Raum Temperatur und optional Luftfeuchtigkeit.
Das Icon wird nach der Temperatur eingefärbt. Ab einer Schwelle erscheint am Icon ein Badge mit Ausrufezeichen, und die Feuchte wird rot.
Unter dem Namen steht der Tagesbereich (Min–Max seit Mitternacht, aus dem Verlauf) mit feinem Balken; die Balken aller Räume
teilen sich eine Skala, der Strich zeigt den aktuellen Wert. In schmalen Karten (6 Spalten auf dem Handy) steht dort ein Status
(Angenehm, Kühl, Warm, Feuchte hoch …). Name und Icon kommen ohne Angabe vom Bereich der Entität.

```yaml
type: custom:ha-moon-temperature-card
title: Innen
humidity_alert: 60
temperature_alert: 25
entities:
  - entity: sensor.wohnzimmer_temperatur
    humidity: sensor.wohnzimmer_feuchte
  - entity: sensor.bad_temperatur
    humidity: sensor.bad_feuchte
    humidity_alert: 70          # Bad darf feuchter sein
  - entity: sensor.kinder_temperatur
    name: Kinder
    icon: mdi:teddy-bear
color_thresholds:               # Farbe gilt ab dem Wert
  - { value: -100, color: blue }
  - { value: 18, color: teal }
  - { value: 20, color: green }
  - { value: 23, color: orange }
  - { value: 25, color: red }
```

| Option                   | Standard               | Beschreibung |
|--------------------------|------------------------|--------------|
| `entities`               | –                      | Räume: `entity` (Temperatur), `humidity`, `name`, `icon`, `color`, `exclude_average` (`true` = zählt nicht zum Durchschnitt im Kopf, z. B. Aussentemperatur), Schwellen, `tap_action`, `hold_action` |
| `title` / `subtitle`     | Raumklima / Ø          | Titel; Untertitel leer = Durchschnitt Temperatur · Feuchte |
| `show_header`            | `true`                 | `false` blendet Titel und Kopfzeile aus |
| `row_style`              | `tiles`                | `tiles`: Kachel pro Raum, Hintergrund in der Temperaturfarbe, Hinweis-Badge am Icon. `icon`: Liste mit Icon (breit mit Tagesbereich, schmal mit Werten unter dem Namen). `stripe`: Liste mit Farbstreifen |
| `tile_opacity`           | `18`                   | Deckkraft des Kachel-Hintergrunds in % (0–100), z. B. `7` für einen dezenten Farbton – nur bei Kacheln |
| `icon`                   | `mdi:home-thermometer` | Icon im Kopf |
| `color_thresholds`       | blau → rot             | Icon-Farbe ab Temperatur (im Editor 5 Felder) |
| `humidity_alert`         | `60`                   | Rotes Badge „!“ ab dieser Feuchte (leer = aus), pro Raum überschreibbar |
| `temperature_alert`      | –                      | Badge ab dieser Temperatur, pro Raum überschreibbar |
| `temperature_low_alert`  | –                      | Badge unter dieser Temperatur, pro Raum überschreibbar |
| `comfort_min` / `comfort_max` | `19` / `24`       | Status „Kühl“ bzw. „Warm“ ausserhalb dieses Bereichs |
| `show_range`             | `true`                 | Tagesbereich Min–Max mit Balken |
| `show_average`           | `true`                 | Durchschnitt im Kopf |
| `show_alerts`            | `true`                 | Badges und Anzahl Hinweise im Kopf |

## HA Moon Weather Card

`type: custom:ha-moon-weather-card`

Wetter im Moon-Stil: oben das Icon der Wetterlage, die Wetterlage, darunter Ort · Höchst / Tiefst und rechts die Temperatur;
darunter 2–3 frei wählbare Werte als Mini-Kacheln (Farbe automatisch nach Wetterlage). Dann eine Stundenleiste („Jetzt“ und die nächsten Stunden)
und die Tagesvorhersage als Kacheln nebeneinander: Wochentag, animiertes Icon (Sonne dreht, Wolken ziehen, Regen fällt,
Schnee rieselt, Blitz zuckt), Höchst- und Tiefstwert, getönt nach Wetterlage, heute kräftiger; ein blauer Strich unten zeigt
die Regenwahrscheinlichkeit. Auf schmalen Karten werden nur so viele Tage gezeigt, wie Platz haben. Die Vorhersage kommt live von
Home Assistant (`weather/subscribe_forecast`, täglich, zweimal täglich oder stündlich). Die Karte richtet ihre
Höhe nach dem Inhalt am Raster aus; übriger Platz geht in die Höhe der Tageskacheln.

```yaml
type: custom:ha-moon-weather-card
entity: weather.home
title: Aussen
header_values: [apparent_temperature, wind]
temperature_entity: sensor.aussen_temperatur   # optional
hourly_count: 6
daily_count: 5
```

| Option               | Standard                        | Beschreibung                                               |
|----------------------|---------------------------------|------------------------------------------------------------|
| `entity`             | –                               | Wetter-Entität (`weather.*`)                               |
| `title`              | Name der Entität                | Name vor der Wetterlage                                    |
| `header_values`      | `[apparent_temperature, wind]`  | Bis zu 3 Werte als Kacheln unter dem Kopf (siehe unten) |
| `temperature_entity` | –                               | Eigener Temperatursensor statt der Temperatur des Dienstes |
| `show_hourly`        | `true`                          | Stundenleiste anzeigen                                     |
| `hourly_count`       | `6`                             | Anzahl Stunden inkl. „Jetzt“ (2–12)                        |
| `show_daily`         | `true`                          | Tagesvorhersage anzeigen                                   |
| `daily_count`        | `5`                             | Anzahl Tage (1–10), nebeneinander                          |
| `show_precipitation` | `true`                          | Regenwahrscheinlichkeit als Strich unter den Tagen         |
| `animate`            | `true`                          | Animierte Icons und Einblenden (`false` = ruhig; „Bewegung reduzieren“ des Systems wird beachtet) |
| `summary_color`, `summary_color_custom`, `summary_opacity` | – | Hintergrund der Kacheln und der Stundenleiste (wie die Zusammenfassung der anderen Karten) |
| `color`              | `auto`                          | Farbe des Icons, `auto` = nach Wetterlage                  |
| `icon`, `decimals`   | –                               | Eigenes Icon, Nachkommastellen der Temperatur              |

Werte für `header_values`: `apparent_temperature` (Gefühlt), `wind` (Stärke und Richtung), `wind_speed`,
`wind_bearing`, `wind_gust_speed`, `humidity`, `pressure`, `dew_point`, `uv_index`, `cloud_coverage`,
`visibility`, `precipitation_probability`, `precipitation`.

## HA Moon Camera Card

`type: custom:ha-moon-camera-card`

Kamerabild oben, Ereignis-**Timeline von [LLM Vision](https://github.com/valentinfrlch/ha-llmvision)** unten.
Im Bild: Uhrzeit links, „LIVE“ mit pulsierendem Punkt rechts, Knöpfe für Live und Vollbild, **Zoom + / −**
(gezoomt lässt sich das Bild mit Maus oder Finger verschieben; auch Trackpad-Pinch) und **eigene Knöpfe**
unten links – z.B. für den Scheinwerfer, eingeschaltet in ihrer Farbe. Ein Tipp auf ein Ereignis zeigt
dessen Schlüsselbild mit Titel und Beschreibung im Bildbereich; „Live“ oder ein Tipp ins Bild führt zurück.
Neue Ereignisse erscheinen automatisch (die Karte lädt neu, sobald sich `calendar.llm_vision_timeline` ändert).

Die Ereignisse kommen aus der Schnittstelle von LLM Vision (`/api/llmvision/timeline/events`, mit Schlüsselbild,
Kamera und Kategorie). Ältere Versionen ohne diese Schnittstelle liest die Karte aus dem Kalender – dort hat
nur das jüngste Ereignis ein Schlüsselbild. Die Icons ergeben sich aus der Kategorie bzw. aus Stichworten im
Titel (Person, Fahrzeug, Paket, Hund, Katze, Tier …).

```yaml
type: custom:ha-moon-camera-card
entity: camera.aussenkamera
subtitle: Vor dem Haus · 1080p
camera_view: auto            # live = Videostream (z.B. über go2rtc)
cameras:                     # optional: nur Ereignisse dieser Kameras
  - camera.aussenkamera_standardauflosung
max_events: 5
buttons:                     # eigene Knöpfe unten links
  - entity: light.scheinwerfer
    icon: mdi:car-light-high
  - entity: switch.sirene
    icon: mdi:alarm-light
    color: red
```

| Option               | Standard | Beschreibung                                                          |
| -------------------- | -------- | --------------------------------------------------------------------- |
| `entity`             | –        | Kamera-Entität (Bild, Detailansicht über ⋯ bzw. Tipp ins Bild)        |
| `title`, `subtitle`  | –        | Kopf (leer = Name der Kamera bzw. Zeit des letzten Ereignisses)       |
| `camera_view`        | `auto`   | `auto` = Standbild, `live` = Videostream                              |
| `aspect_ratio`       | `16:9`   | Bildformat: `16:9`, `4:3`, `3:2`, `1:1`, `21:9`, `9:16`, eigene Werte wie `16:10` oder `56%` (Höhe in % der Breite), `auto` = wie die Kamera |
| `fit_mode`           | `cover`  | `cover` = Bild füllt den Rahmen (wird beschnitten), `contain` = ganzes Bild sichtbar |
| `refresh_interval`   | `10`     | Standbild alle n Sekunden neu laden                                   |
| `show_clock`, `show_controls`, `show_zoom` | `true` | Uhrzeit, Knöpfe (Live, Vollbild) bzw. Zoom im Bild |
| `buttons`            | –        | Eigene Knöpfe: `entity`, `name`, `icon`, `color` (wenn eingeschaltet), `tap_action` (Standard: umschalten, Taster drücken, Skript starten), `hold_action` (Standard: Details) |
| `show_timeline`      | `true`   | Timeline anzeigen                                                     |
| `timeline_entity`    | `calendar.llm_vision_timeline` | Kalender von LLM Vision                         |
| `cameras`            | –        | Nur Ereignisse dieser Kameras (wie LLM Vision sie speichert)          |
| `max_events`, `days` | `5`, `7` | Anzahl Ereignisse und Zeitraum in Tagen                               |
| `show_thumbnails`    | `false`  | Vorschaubilder statt Icons in der Liste                               |
| `hide_no_activity`   | `true`   | Ereignisse „Keine Aktivität“ ausblenden                               |
| `icon`, `color`      | –, `deep-orange` | Icon und Farbe (Kopf, gewähltes Ereignis)                     |
| `animate`            | `true`   | Animationen (Einblenden, Live-Punkt)                                  |

Mit fester Zeilenzahl im Raster scrollt die Timeline innerhalb der Karte.

## HA Moon People Card

`type: custom:ha-moon-people-card`

Wer ist zu Hause: Personen nebeneinander mit Bild (oder Icon), **Status-Punkt** (grün = zu Hause,
rot = unterwegs bzw. in einer anderen Zone, grau = unbekannt) und **Akkustand des Handys** als kleine Batterie
oben rechts (orange ab 35 %, rot ab 15 %, grün mit Blitz beim Laden). Zwei Varianten:

- **normal**: Kopf mit „2 von 3 zu Hause · aktualisiert vor 3 Min.“ und Karten-Knopf, unter dem Namen
  „Zu Hause · 19:47“ bzw. „Unterwegs · Schule“, Akku mit Prozent
- **compact**: ohne Kopf, nur Name und Ort, Akku als Symbol

Der Akku wird automatisch über das Handy der Person gefunden (Geräte-Tracker der Companion App → Akku-Sensor
und Ladezustand desselben Geräts); pro Person lassen sich die Sensoren auch selbst wählen. Ohne Bild erscheint
die Initiale. Ein Tipp auf eine Person öffnet ihre Detailansicht.

```yaml
type: custom:ha-moon-people-card
layout: normal               # compact = ohne Kopf
avatar: picture              # icon = Icon statt Bild
people:                      # leer = alle Personen
  - person.marta
  - entity: person.pau
    battery: sensor.iphone_pau_battery_level
    battery_state: sensor.iphone_pau_battery_state
  - entity: person.ona
    avatar: icon
    icon: mdi:face-woman
    color: purple
```

| Option               | Standard | Beschreibung                                                          |
| -------------------- | -------- | --------------------------------------------------------------------- |
| `layout`             | `normal` | `normal` oder `compact`                                               |
| `avatar`             | `picture`| `picture` = Bild der Person (sonst Initiale), `icon` = Icon           |
| `people`             | alle     | Liste: `entity`, `name`, `avatar`, `icon`, `color`, `image` (eigene Bild-URL), `battery`, `battery_state`, `tap_action`, `hold_action` |
| `show_battery`       | `true`   | Akku des Handys anzeigen                                              |
| `show_header`        | normal: `true`, kompakt: `false` | Kopf anzeigen                                 |
| `title`, `subtitle`, `icon`, `color` | – | Kopf (leer = „Wer ist zu Hause“ bzw. Anzahl zu Hause)          |
| `show_map_button`, `map_tap_action` | `true`, Karte öffnen | Knopf rechts im Kopf                     |
| `animate`            | `true`   | Einblenden und Lade-Animation                                         |

Farben der Status-Punkte lassen sich im Theme mit `--moon-home` und `--moon-away` ändern.

## HA Moon Status Card

`type: custom:ha-moon-status-card`

Haus-Status auf einen Blick: **offene Fenster, offene Rollos und brennende Lichter**.

- **Alles in Ordnung:** nur die Kopfzeile (6 × 1) mit grünem Icon.
- **Etwas offen oder an:** die Karte klappt auf (6 × 2), Icon und Rahmen zeigen die Farbe des wichtigsten Bereichs
  (Fenster vor Rollos vor Lichtern), darunter je Bereich eine Taste mit der Anzahl.
- **Antippen** einer Taste öffnet die offenen bzw. eingeschalteten Entitäten als Popup mit HA-Kacheln – Lichter lassen sich
  dort ausschalten, Rollos fahren. Ein Tipp auf die Karte zeigt alles zusammen; ist nichts offen, alle Entitäten.

Rollos klappen die Karte standardmässig nicht auf, weil sie tagsüber meist offen sind (`expand_on`). Sind Fenstersensoren
nicht erreichbar, meldet die Karte das grau statt „Alles in Ordnung“.

```yaml
type: custom:ha-moon-status-card      # ohne weitere Angaben: alles automatisch
exclude:
  - light.status_led
expand_on: [windows, lights]
```

| Option       | Standard                    | Beschreibung                                                          |
| ------------ | --------------------------- | --------------------------------------------------------------------- |
| `windows`    | automatisch                 | Fenstersensoren; leer = alle `binary_sensor` mit Geräteklasse `window` |
| `covers`     | automatisch                 | Rollos; leer = alle `cover` ausser Garage, Tür, Tor, Fenster, Klappe  |
| `lights`     | automatisch                 | Lichter; leer = alle ohne Gruppen. Gewählte Gruppen zählen als ihre Mitglieder |
| `exclude`    | –                           | Entitäten, die die automatische Auswahl weglässt                      |
| `categories` | `[windows, covers, lights]` | Angezeigte Bereiche                                                   |
| `expand_on`  | `[windows, lights]`         | Diese Bereiche klappen die Karte auf                                  |
| `invert_shutters` | `false`                | `true` = Rollos der Geräteklasse `shutter` umgekehrt zählen: offen (oben) ist in Ordnung, gezählt werden die geschlossenen |
| `collapse`   | `true`                      | `false` = Tasten immer anzeigen                                       |
| `windows_icon`, `windows_icon_open` | Icons von HA    | Icon der Fenster geschlossen / offen (nur das erste gesetzt = gilt für beide) |
| `covers_icon`, `covers_icon_open` | Icons von HA nach Geräteklasse | Icon der Rollos geschlossen / offen |
| `lights_icon`, `lights_icon_on` | Icons von HA        | Icon der Lichter aus / an |
| `title`, `icon`, `color` | „Zuhause“, je nach Status, `green` | Kopfzeile; `color` gilt, wenn alles in Ordnung ist |

Versteckte Entitäten und solche der Kategorien Konfiguration/Diagnose zählen automatisch nicht mit.

## HA Moon Media Player Card

`type: custom:ha-moon-media-player-card`

Mediaplayer mit Cover, Titel, Fortschritt, Steuerung und Lautstärke. Drei Darstellungen, die sich der Rastergrösse anpassen:
1 Zeile wie eine Kachel, 2 Zeilen kompakt, ab 3 Zeilen grosse Steuerung, ab 4 Zeilen Lautstärke; 12 Spalten nutzen die Breite.

- **album** (Standard): Cover quadratisch am Rand, volle Höhe
- **tile**: Cover statt Icon, wie die anderen Moon-Karten
- **background**: Cover füllt die Karte, weisse Schrift; bei 12 Spalten läuft das Cover rechts weich aus

Die Farbe kommt aus dem Cover (Fortschritt, Play-Taste), ausser `color` ist gesetzt.

**Zusatzinfos automatisch:** Bei Serien steht oben der Serientitel, darunter `Status · S03E07 · Folgentitel · Benutzer`
(Status nur, wenn nicht abgespielt wird). Bei Musik `Interpret`, bei Sendern der Sender, sonst die App. Ab 3 Zeilen bricht die
zweite Zeile um, grosse Karten zeigen zusätzlich Album bzw. App. Eigene Reihenfolge mit `secondary_info`.

```yaml
type: custom:ha-moon-media-player-card
entity: media_player.plex_tv_stube
layout: album
secondary_info:
  - state
  - episode
  - episode_title
  - user
grid_options:
  columns: 6
  rows: 2
```

| Option                | Standard  | Beschreibung |
|-----------------------|-----------|--------------|
| `entity`              | –         | Mediaplayer |
| `layout`              | `album`   | `album`, `tile`, `background` |
| `name`                | Entität   | Name des Players (Chip und ausgeschaltet) |
| `primary_info`        | `auto`    | `auto` (Serie, sonst Titel), `title`, `series`, `player` |
| `secondary_info`      | `auto`    | Liste: `state`, `artist`, `album`, `series`, `episode` (S01E02), `episode_title`, `title`, `channel`, `app`, `source`, `user`, `player` |
| `show_chip`           | `true`    | Player · App mit Equalizer (ab 3 Zeilen, Hintergrund ab 2) |
| `show_progress`       | `true`    | Fortschritt; antippen springt im Titel (wenn der Player es kann) |
| `show_controls`       | `true`    | Zurück, Play/Pause, Weiter |
| `show_shuffle_repeat` | `true`    | Zufall und Wiederholen (ab 3 Zeilen) |
| `show_volume`         | `true`    | Lautstärke (ab 4 Zeilen) |
| `cover_shape`         | `rounded` | Darstellung `tile`: `rounded` oder `round` |
| `color`               | –         | Feste Akzentfarbe statt Farbe aus dem Cover |
| `size`                | `medium`  | Nur ohne Sections-Raster: `small`, `medium`, `large` |
| `tap_action` …        | Details   | Standard-Aktionen wie bei allen Moon-Karten |

Tasten erscheinen nur, wenn der Player sie unterstützt. Ausgeschaltet zeigt die Karte eine Einschalt-Taste.

## HA Moon Popup Card

`type: custom:ha-moon-popup-card`

Karten in einem **nativen Home-Assistant-Popup** (Dialog auf dem Desktop, Bottom-Sheet auf dem Handy) – im gleichen
Raster wie eine Section des Dashboards: 12 Spalten je Section, Zeilen à 56 px, und pro Karte die gleichen Optionen
(`grid_options` mit Spalten/Zeilen, Sichtbarkeit), weil jede Karte wie im Dashboard über HAs `hui-card` geladen wird.

Die Karte selbst ist im Dashboard **unsichtbar** und nimmt keinen Platz ein; im Bearbeiten-Modus erscheint ein
Platzhalter mit „Öffnen“. Geöffnet wird das Popup über die Adresse `#popup_id` – also von jeder Karte, jedem Button
oder Badge aus:

```yaml
# Popup (irgendwo in derselben Ansicht)
type: custom:ha-moon-popup-card
popup_id: wohnzimmer
title: Wohnzimmer
subtitle: Licht, Klima und Geräte
column_span: 1
cards:
  - type: tile
    entity: light.wohnzimmer
    grid_options: { columns: 6 }
  - type: custom:ha-moon-entities-card
    entities: [sensor.temperatur, sensor.feuchte]

# Auslöser, z.B. eine Kachel
type: tile
entity: light.wohnzimmer
tap_action:
  action: navigate
  navigation_path: "#wohnzimmer"
```

Alternativ: `tap_action: { action: fire-dom-event, moon_popup: wohnzimmer }`. Die Zurück-Taste (auch auf dem Handy)
schliesst das Popup; ein Link mit `#wohnzimmer` öffnet es direkt.

| Option        | Standard | Beschreibung                                                                  |
|---------------|----------|-------------------------------------------------------------------------------|
| `popup_id`    | –        | Name des Popups, geöffnet mit `#popup_id` (Pflicht)                           |
| `title`, `subtitle` | –  | Titel und Untertitel im Kopf des Popups (ohne Titel: ohne Kopf)              |
| `column_span` | `1`      | Breite in Sections (1–4), wie die Breite einer Section: 1 = 12, 2 = 24 Spalten |
| `width`       | `auto`   | Breite des Popups: `auto` (nach `column_span`), `small`, `medium`, `large`, `full` |
| `cards`       | –        | Karten wie in einer Section; im Editor mit HAs Karten-Editor (wie beim Stapel) |
| `icon`, `color` | –      | Icon und Farbe des Platzhalters im Bearbeiten-Modus                           |

Das Popup muss in derselben Ansicht liegen wie der Auslöser.

## HA Moon Chart Card

`type: custom:ha-moon-chart-card`

Verlauf mehrerer Sensoren (z.B. PV-Leistung und Hausverbrauch) als Linien mit Legende und aktuellen Werten.
Daten kommen aus der 5-Minuten-Statistik (Fallback: Verlauf), der aktuelle Zustand bildet den Endpunkt.

```yaml
type: custom:ha-moon-chart-card
title: Aktuell
span: today
chart: classic
show_header: true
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

**Mit Datumsauswahl:** Die eingebaute Karte „Datumsauswahl“ (`energy-date-selection`) und die Chart-Karte mit demselben `collection_key` verknüpfen. Ist heute gewählt, zeigt die Karte den eingestellten `span`; bei einem anderen Tag, einer Woche oder einem Monat die Werte des gewählten Zeitraums.

```yaml
- type: energy-date-selection
  collection_key: energy_weather
- type: custom:ha-moon-chart-card
  collection_key: energy_weather
  span: yesterday+today
  series:
    - entity: sensor.aussentemperatur
```

| Option          | Standard   | Beschreibung                                                             |
|-----------------|------------|--------------------------------------------------------------------------|
| `series`        | –          | Liste der Serien (siehe unten)                                           |
| `title`         | `Verlauf`  | Titel                                                                    |
| `icon`          | eingebaut  | Eigenes Icon                                                             |
| `color`         | 1. Serie   | Farbe des Icons im Header                                                |
| `span`          | `today`    | `today`, `today+tomorrow`, `yesterday+today`, `24h`, `48h`               |
| `collection_key` | –         | Optional: mit einer Datumsauswahl-Karte (`energy-date-selection`) verknüpfen, z.B. `energy_weather`. Heute oder keine Auswahl = `span`, sonst der gewählte Tag/Zeitraum |
| `chart`         | `classic`  | `classic` (geglättet), `line`, `step` oder `bar` (Balken je Stunde, bei 24/48 h auf volle Stunden ausgerichtet) |
| `stat_type`     | `mean`     | Statistik pro Zeitabschnitt: `mean` (Durchschnitt), `min`, `max`         |
| `chart_height`  | `140`      | Höhe des Diagramms in px                                                 |
| `show_header`   | `true`     | Kopfzeile anzeigen (früher `show_head`)                                  |
| `show_legend`   | `true`     | Legende anzeigen                                                         |
| `legend_position` | `top`    | Legende oberhalb (`top`) oder unterhalb (`bottom`) des Diagramms         |
| `readouts`      | `true`     | Aktuelle Werte in der Legende                                            |
| `show_axis`     | `true`     | Zeitachse anzeigen                                                       |
| `show_tooltip`  | `true`     | Tooltip beim Überfahren                                                  |
| `hover_readouts`| `true`     | Beim Überfahren die Werte des Zeitpunkts in der Legende anzeigen (bei `show_tooltip: false` erscheint die Uhrzeit auf der X-Achse, deren Beschriftung beim Hovern ausgeblendet wird) |
| `decimals`      | HA-Format  | Nachkommastellen (leer = Anzeigeformat der Entität)                      |
| `entity`        | 1. Serie   | Entität für Detailansicht/Aktionen                                       |

Serien: `entity` (Pflicht), `name`, `color`, `fill` (`gradient`, `solid`, `none`), `stroke_width`
(Linienstärke in px, Standard `2`), `unit`, `decimals`, `stat_type` (leer = wie Karte, z.B. eine Serie mit
Maximum und eine mit Minimum).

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

- Quellen liegen in `src/`: `ha-moon-common.js` (Design, Farben, Interaktionen, Raster, Editor-Basis) und
  pro Karte `ha-moon-<name>-card.js` (Element `ha-moon-<name>-card`).
- `python build.py` baut daraus die einzige ausgelieferte Datei `dist/ha-moon-cards.js`
  (neue Karten in `CARDS` in `build.py` eintragen). `dist/` nicht von Hand bearbeiten.
- Die Version steht in `src/ha-moon-common.js` (`VERSION`).
- `test/grid.html` bildet das Sections-Raster nach (Ausrichtung neben Kacheln, feste und automatische Höhe).
- `test/test.html` (History), `test/solar.html` (Solar), `test/chart.html` (Chart) und
  `test/editor.html` (Editor mit vereinfachter ha-form-Attrappe) zeigen die Karten mit Beispieldaten ohne Home Assistant
  (`python -m http.server 8765` im Repo-Root, dann `http://localhost:8765/test/test.html`).
