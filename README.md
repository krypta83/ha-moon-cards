# ha-moon-cards

Eigene Karten für Home Assistant.

## Consumption Bar Card

Tagesverbrauch der letzten N Tage (+ heute) als Balkendiagramm, mit Summe und Durchschnitt pro Tag.
Die Daten kommen aus den Langzeitstatistiken des Recorders – die Entität muss ein Energiezähler
(`state_class: total` / `total_increasing`, z.B. kWh) sein.

### Installation

1. `www/consumption-bar-card/consumption-bar-card.js` nach `/config/www/consumption-bar-card/` kopieren.
2. Einstellungen → Dashboards → ⋮ → Ressourcen → Ressource hinzufügen:
   URL `/local/consumption-bar-card/consumption-bar-card.js`, Typ **JavaScript-Modul**.
3. Browser neu laden (Cache leeren). Die Karte heisst im Karten-Dialog **Verbrauch Balkendiagramm**.

### Optionen (auch im visuellen Editor)

| Option       | Standard        | Beschreibung                                   |
|--------------|-----------------|------------------------------------------------|
| `entity`     | –               | Energiezähler-Sensor (Pflicht)                 |
| `title`      | `Hausverbrauch` | Titel                                          |
| `days`       | `10`            | Anzahl abgeschlossener Tage (1–90)             |
| `show_today` | `true`          | Heutigen (laufenden) Tag zusätzlich anzeigen   |
| `icon`       | eingebaut       | Eigenes Icon, z.B. `mdi:home-lightning-bolt`   |
| `color`      | `#b89cba`       | Balkenfarbe                                    |
| `decimals`   | `1`             | Nachkommastellen                               |
| `unit`       | aus Entität     | Einheit überschreiben                          |

Zahlen werden im Zahlenformat aus dem HA-Benutzerprofil dargestellt.
„Ø pro Tag“ berücksichtigt nur abgeschlossene Tage, „Gesamt“ inkl. heute.
