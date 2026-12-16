/**
 * HA Moon Entities Card
 * Liste im Stil der Geräte-Karte: farbiges Icon (36px), Name und Wert, darunter Zusatzwert und feine Skala –
 * oder ein Schalter. Farbe, Icon und Skala ergeben sich aus der device_class, pro Zeile überschreibbar.
 *
 * type: custom:ha-moon-entities-card
 * title: Wohnzimmer                 # optional, ohne Titel nur die Zeilen
 * entities:
 *   - light.kueche
 *   - entity: sensor.wohnzimmer_temperatur
 *     name: Klima Wohnzimmer
 *     value2_entity: sensor.wohnzimmer_feuchtigkeit   # Zusatzwert unter dem Namen (andere Entität …)
 *     value2_name: Feuchte                            # optionaler Text davor
 *     min: 0                                          # Skala (leer = nach device_class)
 *     max: 40
 *     thresholds:                                     # Farbe nach Wert: ab 0 grün, ab 10 orange, ab 20 rot
 *       - { value: 0, color: green }
 *       - { value: 10, color: orange }
 *       - { value: 20, color: red }
 *   - entity: climate.wohnzimmer
 *     attribute: current_temperature                  # … oder Attribute derselben Entität
 *     value2_attribute: current_humidity
 *     secondary_info: none                            # last-changed | last-updated | state | none
 * show_bars: true                                     # Skalen anzeigen
 * show_updated: true                                  # „vor 2 Min.“ rechts im Kopf
 */

import { VERSION, ICONS, HEADER_HTML, MoonCardBase, MoonEditorBase, cssColor } from "./ha-moon-common.js";

const DEFAULTS = {
  color: "orange",
  show_toggle: true,
  show_bars: true,
  show_updated: true,
  secondary_info: "none",
  tap_action: { action: "none" },
};

const STRINGS = {
  de: { default_title: "Entitäten", unavailable: "Nicht verfügbar", unknown: "Unbekannt", no_entities: "Keine Entitäten gewählt" },
  en: { default_title: "Entities", unavailable: "Unavailable", unknown: "Unknown", no_entities: "No entities selected" },
};

// Mit Schalter (wie in HA): ein/aus per Toggle
const TOGGLE_DOMAINS = new Set(["light", "switch", "input_boolean", "fan", "automation", "siren", "humidifier", "remote"]);
// Zustände, die als „inaktiv“ gelten (graues Icon)
const OFF_STATES = new Set([
  "off", "closed", "locked", "unavailable", "unknown", "idle", "standby", "not_home", "paused", "docked",
  "disarmed", "none", "", "false",
]);
// Domains, deren Zustand „aktiv“ sein kann (Sensoren mit Messwert bleiben grau, wie in HA)
const STATEFUL = new Set([
  "light", "switch", "input_boolean", "fan", "automation", "cover", "lock", "binary_sensor", "climate",
  "media_player", "vacuum", "siren", "humidifier", "remote", "valve", "water_heater", "alarm_control_panel",
  "device_tracker", "person", "script",
]);
const TICK_MS = 30 * 1000;
const ROW_H = 54; // typische Zeilenhöhe (Name, Zusatz, Skala) für die Startgrösse
const THRESHOLD_FIELDS = 3;
// Farbe und Skala nach device_class (Skala: [min, max])
const CLASS_STYLE = {
  temperature: ["orange", -10, 40], humidity: ["cyan", 0, 100], moisture: ["cyan", 0, 100],
  pressure: ["red", 900, 1060], atmospheric_pressure: ["red", 900, 1060], wind_speed: ["teal", 0, 60],
  illuminance: ["amber", 0, 1000], irradiance: ["amber", 0, 1000], battery: ["green", 0, 100],
  power: ["amber", 0, 5000], energy: ["amber"], precipitation: ["blue", 0, 20],
  precipitation_intensity: ["blue", 0, 20], carbon_dioxide: ["light-green", 400, 2000],
  pm25: ["light-green", 0, 100], pm10: ["light-green", 0, 150], volatile_organic_compounds: ["light-green", 0, 1000],
  aqi: ["light-green", 0, 200], sound_pressure: ["purple", 30, 100], voltage: ["indigo"], current: ["indigo"],
  signal_strength: ["blue-grey", -100, -30], distance: ["blue-grey"], speed: ["teal", 0, 60],
  gas: ["deep-orange"], water: ["blue"], uv_index: ["light-green", 0, 11],
};
// Farbe nach Domain für schaltbare/zustandsbehaftete Entitäten (aktiv)
const DOMAIN_COLOR = { light: "amber", fan: "cyan", climate: "deep-orange", lock: "green", media_player: "indigo", vacuum: "teal" };
// Ersatz-Übersetzungen, falls HA keine liefert (formatEntityState fehlt)
const RAW_TEXT = {
  de: {
    on: "An", off: "Aus", open: "Offen", closed: "Geschlossen", opening: "Öffnet", closing: "Schliesst",
    locked: "Verriegelt", unlocked: "Entriegelt", home: "Zuhause", not_home: "Abwesend", idle: "Untätig",
    playing: "Spielt", paused: "Pausiert", heat: "Heizen", cool: "Kühlen", heat_cool: "Auto", auto: "Auto",
    unknown: "Unbekannt", "motion:on": "Erkannt", "motion:off": "Frei", "occupancy:on": "Erkannt", "occupancy:off": "Frei",
    "presence:on": "Zuhause", "presence:off": "Abwesend", "door:on": "Offen", "door:off": "Geschlossen",
    "window:on": "Offen", "window:off": "Geschlossen", "opening:on": "Offen", "opening:off": "Geschlossen",
    "moisture:on": "Nass", "moisture:off": "Trocken", "smoke:on": "Erkannt", "smoke:off": "Frei",
  },
  en: {
    on: "On", off: "Off", open: "Open", closed: "Closed", locked: "Locked", unlocked: "Unlocked", home: "Home",
    not_home: "Away", unknown: "Unknown", "motion:on": "Detected", "motion:off": "Clear", "occupancy:on": "Detected",
    "occupancy:off": "Clear", "door:on": "Open", "door:off": "Closed", "window:on": "Open", "window:off": "Closed",
  },
};
// Einheiten bekannter Attribute (Ersatz, falls HA sie nicht formatiert)
const ATTR_UNIT = [[/temperature$/, "°C"], [/humidity$/, "%"], [/battery(_level)?$/, "%"], [/brightness_pct$/, "%"]];

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const rowOf = (e) => (typeof e === "string" ? { entity: e } : e || {});

class HaMoonEntitiesCard extends MoonCardBase {
  constructor() {
    super();
    this._sizeByContent = true;
    this._compactBelow = 300;
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _rows() {
    return (this._config?.entities || []).map(rowOf).filter((r) => r.entity);
  }
  get _entity() {
    return this._rows[0]?.entity;
  }
  get _fallbackIcon() {
    return ICONS.devices;
  }
  get _showHead() {
    return !!this._config?.title || this._config?.show_head === true;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-entities-card-editor");
  }

  static getStubConfig(hass) {
    const ids = Object.keys(hass?.states || {});
    const pick = (d) => ids.find((id) => id.startsWith(d + "."));
    return { entities: ["light", "switch", "sensor", "binary_sensor"].map(pick).filter(Boolean) };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    if (config.entities && !Array.isArray(config.entities)) throw new Error("entities muss eine Liste sein");
    this._config = { ...DEFAULTS, ...config };
    this._rowSig = null;
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!old || this._watched.some((e) => old.states[e] !== hass.states[e])) this._render();
  }

  connectedCallback() {
    super.connectedCallback();
    // Relative Zeitangaben („vor 2 Std.“) aktuell halten
    this._timer = setInterval(() => this._render(), TICK_MS);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._timer);
  }

  get _watched() {
    return this._rows.flatMap((r) => [r.entity, r.value2_entity]).filter(Boolean);
  }

  // Höhe nach Inhalt (Zeilen à 46px), am Raster ausgerichtet
  getCardSize() {
    return Math.max(1, Math.ceil(((this._showHead ? 56 : 4) + this._rows.length * ROW_H + 12) / 64));
  }

  getGridOptions() {
    return { columns: 6, rows: this._gridRows(this.getCardSize()), min_columns: 3, min_rows: 1 };
  }

  /* ---------------- Formatierung ---------------- */

  _name(r) {
    if (r.name) return r.name;
    const st = this._hass.states[r.entity];
    if (!st) return r.entity;
    try {
      if (typeof this._hass.formatEntityName === "function") {
        const n = this._hass.formatEntityName(st, undefined);
        if (n) return n;
      }
    } catch (e) {
      /* ältere HA-Versionen */
    }
    return st.attributes?.friendly_name || r.entity;
  }

  _stateText(st) {
    if (!st) return "";
    try {
      if (this._hass.formatEntityState) {
        const s = this._hass.formatEntityState(st);
        if (s != null) return s;
      }
    } catch (e) {
      /* ältere HA-Versionen */
    }
    const v = parseFloat(st.state);
    const u = st.attributes?.unit_of_measurement;
    if (Number.isFinite(v) && String(v) === String(Number(st.state))) return `${this._fmt(v, String(st.state).split(".")[1]?.length || 0)}${u ? ` ${u}` : ""}`;
    if (u) return `${st.state} ${u}`;
    const raw = RAW_TEXT[this._lang] || RAW_TEXT.en;
    const s = String(st.state).toLowerCase();
    return raw[`${st.attributes?.device_class}:${s}`] || raw[s] || st.state;
  }

  _attrText(st, attr) {
    if (!st || st.attributes?.[attr] == null) return "";
    try {
      if (this._hass.formatEntityAttributeValue) return this._hass.formatEntityAttributeValue(st, attr);
    } catch (e) {
      /* ältere HA-Versionen */
    }
    const v = st.attributes[attr];
    if (typeof v !== "number") return String(v);
    const unit = ATTR_UNIT.find(([re]) => re.test(attr))?.[1];
    return `${this._fmt(v, Number.isInteger(v) ? 0 : 1)}${unit ? ` ${unit}` : ""}`;
  }

  /** Wert als HTML mit kleiner Einheit (wie in den anderen Karten) */
  _valueHtml(text) {
    const m = String(text).match(/^(-?[\d'’.,\s]*\d)\s*([^\d].{0,11})$/);
    return m ? `${esc(m[1].trim())} <span class="unit">${esc(m[2])}</span>` : esc(text);
  }

  _relTime(iso) {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return "";
    const sec = Math.round((t - Date.now()) / 1000);
    const abs = Math.abs(sec);
    const [v, unit] =
      abs < 45 ? [sec, "second"] : abs < 2700 ? [Math.round(sec / 60), "minute"] : abs < 79200 ? [Math.round(sec / 3600), "hour"]
        : abs < 2592000 ? [Math.round(sec / 86400), "day"] : [Math.round(sec / 2592000), "month"];
    try {
      return new Intl.RelativeTimeFormat(this._locale, { numeric: "auto", style: "short" }).format(v, unit);
    } catch (e) {
      return "";
    }
  }

  /** Farbe, Skala-Min, Skala-Max einer Zeile */
  _classStyle(r, st) {
    const dc = st?.attributes?.device_class;
    const unit = st?.attributes?.unit_of_measurement;
    let cs = CLASS_STYLE[dc];
    if (!cs && /uv/i.test(`${r.entity} ${unit || ""}`)) cs = CLASS_STYLE.uv_index;
    if (!cs && /dew|taupunkt/i.test(r.entity)) cs = ["blue", -10, 30];
    if (!cs && unit === "%") cs = [null, 0, 100];
    const domain = r.entity.split(".")[0];
    const color = r.color || cs?.[0] || DOMAIN_COLOR[domain] || null;
    const min = r.min ?? (r.attribute ? (/humidity|battery/.test(r.attribute) ? 0 : /temperature/.test(r.attribute) ? -10 : null) : cs?.[1]);
    const max = r.max ?? (r.attribute ? (/humidity|battery/.test(r.attribute) ? 100 : /temperature/.test(r.attribute) ? 40 : null) : cs?.[2]);
    return { color, min: min ?? null, max: max ?? null };
  }

  /** Schwellwerte: YAML-Liste `thresholds` oder Editor-Felder threshold_1..3 / threshold_1_color..3 */
  _thresholds(r) {
    const list = Array.isArray(r.thresholds) ? r.thresholds.map((t) => ({ value: Number(t?.value), color: t?.color })) : [];
    for (let i = 1; i <= THRESHOLD_FIELDS; i++) {
      if (r[`threshold_${i}`] != null && r[`threshold_${i}`] !== "" && r[`threshold_${i}_color`]) {
        list.push({ value: Number(r[`threshold_${i}`]), color: r[`threshold_${i}_color`] });
      }
    }
    return list.filter((t) => Number.isFinite(t.value) && t.color).sort((a, b) => a.value - b.value);
  }

  /** Farbe des höchsten erreichten Schwellwerts (Wert ≥ Schwelle), sonst null */
  _thresholdColor(r, num) {
    if (!Number.isFinite(num)) return null;
    let color = null;
    for (const t of this._thresholds(r)) if (num >= t.value) color = t.color;
    return color;
  }

  _isActive(r, st) {
    if (!st) return false;
    const domain = r.entity.split(".")[0];
    if (!STATEFUL.has(domain)) return false;
    return !OFF_STATES.has(String(st.state).toLowerCase());
  }

  /* ---------------- Darstellung ---------------- */

  _render() {
    if (!this._config) return;
    const created = this._ensureCard(STYLE, `${HEADER_HTML}<div class="rows"></div>`);
    const root = this.shadowRoot;
    if (created) this._attachRows(root.querySelector(".rows"));
    this._applyCommon();
    const card = root.querySelector("ha-card");
    card.classList.toggle("no-head", !this._showHead);
    if (!this._hass) return;
    const t = this._t;
    root.querySelector(".subtitle").textContent = this._config.subtitle || "";
    const list = root.querySelector(".rows");
    const rows = this._rows;
    // Rechts im Kopf: letzte Änderung aller Zeilen
    const endEl = root.querySelector(".header-end");
    const latest = Math.max(...rows.map((r) => Date.parse(this._hass.states[r.entity]?.last_changed) || 0), 0);
    const upd = this._config.show_updated !== false && latest ? this._relTime(new Date(latest).toISOString()) : "";
    endEl.innerHTML = upd ? `<ha-icon icon="mdi:clock-outline"></ha-icon><span>${esc(upd)}</span>` : "";
    endEl.classList.toggle("upd", !!upd);

    // Zeilen nur bei geänderter Konfiguration neu aufbauen
    const sig = JSON.stringify(rows);
    if (this._rowSig !== sig) {
      this._rowSig = sig;
      list.innerHTML = rows.length
        ? rows
            .map(
              (r, i) => `
          <div class="row" data-i="${i}" tabindex="0">
            <div class="r-icon"></div>
            <div class="main">
              <div class="line1"><span class="r-name"></span><span class="r-end"></span></div>
              <div class="r-sec"></div>
              <div class="r-bar"><i></i></div>
            </div>
            <div class="r-side"></div>
          </div>`
            )
            .join("")
        : `<div class="empty">${esc(t.no_entities)}</div>`;
    }

    rows.forEach((r, i) => {
      const el = list.children[i];
      if (!el) return;
      const h = this._hass;
      const st = h.states[r.entity];
      const domain = r.entity.split(".")[0];
      const unavailable = !st || st.state === "unavailable";
      const active = this._isActive(r, st);
      el.classList.toggle("unavailable", unavailable);
      el.classList.toggle("active", active);
      const cs = this._classStyle(r, st);
      const stateful = STATEFUL.has(domain);
      const numVal = parseFloat(r.attribute ? st?.attributes?.[r.attribute] : st?.state);
      const thColor = unavailable ? null : this._thresholdColor(r, numVal);
      const rowColor = thColor || cs.color;
      el.style.setProperty("--row-color", rowColor ? cssColor(rowColor) : "var(--moon-color)");
      el.classList.toggle("th", !!thColor);
      // Messwerte immer farbig, Schaltbares nur wenn aktiv (wie in HA)
      el.classList.toggle("tinted", !unavailable && (stateful ? active : true));

      // Icon wie in HA (ha-state-icon), sonst eigenes Icon
      const ic = el.querySelector(".r-icon");
      if (st && customElements.get("ha-state-icon")) {
        let si = ic.querySelector("ha-state-icon");
        if (!si) {
          si = document.createElement("ha-state-icon");
          ic.replaceChildren(si);
        }
        si.hass = h;
        si.stateObj = st;
        si.icon = r.icon || undefined;
      } else {
        const icon = r.icon || st?.attributes?.icon || "mdi:help-circle-outline";
        if (ic.dataset.icon !== icon) {
          ic.dataset.icon = icon;
          ic.innerHTML = `<ha-icon icon="${esc(icon)}"></ha-icon>`;
        }
      }

      el.querySelector(".r-name").textContent = this._name(r);
      // Zusatz unter dem Namen: zweiter Wert und/oder zweite Zeile, z.B. „gefühlt 3.0 °C“
      const mode = r.secondary_info || this._config.secondary_info;
      const parts = [];
      if (unavailable) parts.push(t.unavailable);
      else {
        const st2 = r.value2_entity ? h.states[r.value2_entity] : r.value2_attribute ? st : null;
        const v2 = st2 ? (r.value2_attribute ? this._attrText(st2, r.value2_attribute) : this._stateText(st2)) : "";
        if (v2) parts.push([r.value2_name, v2].filter(Boolean).join(" "));
        if (mode === "last-changed") parts.push(this._relTime(st.last_changed));
        else if (mode === "last-updated") parts.push(this._relTime(st.last_updated));
        else if (mode === "state") parts.push(this._stateText(st));
        else if (mode === "entity-id") parts.push(r.entity);
      }
      const sec = parts.filter(Boolean).join(" · ");
      const secEl = el.querySelector(".r-sec");
      secEl.textContent = sec;
      secEl.hidden = !sec;

      // Rechts: Schalter, sonst ein oder zwei Werte; nicht verfügbar: Pfeil zur Detailansicht
      const end = el.querySelector(".r-end");
      const toggle = !unavailable && TOGGLE_DOMAINS.has(domain) && (r.show_toggle ?? this._config.show_toggle) !== false && !r.attribute;
      let html;
      if (unavailable) {
        html = `<ha-icon class="chev" icon="mdi:chevron-right"></ha-icon>`;
      } else if (toggle) {
        const on = st.state === "on";
        html = `<button class="tg${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${esc(this._name(r))}"><span></span></button>`;
      } else {
        const v1 = r.attribute ? this._attrText(st, r.attribute) : this._stateText(st);
        html = `<span class="val">${this._valueHtml(v1)}</span>`;
      }

      // Skala: nur bei Zahlen mit bekanntem Bereich; sonst bleibt der Platz frei (Werte bleiben bündig)
      const bar = el.querySelector(".r-bar");
      const num = parseFloat(r.attribute ? st?.attributes?.[r.attribute] : st?.state);
      const showBar =
        this._config.show_bars !== false && r.show_bar !== false && !unavailable && !toggle &&
        Number.isFinite(num) && cs.min != null && cs.max != null && Number(cs.max) > Number(cs.min);
      bar.classList.toggle("on", showBar);
      bar.classList.toggle("none", this._config.show_bars === false);
      if (showBar) {
        const pct = Math.max(0, Math.min(1, (num - cs.min) / (cs.max - cs.min)));
        bar.firstElementChild.style.width = `${Math.max(pct * 100, pct > 0 ? 4 : 0)}%`;
      }
      // Wert neben dem Namen; Schalter und Pfeil rechts mittig in der Zeile
      const side = el.querySelector(".r-side");
      const inSide = unavailable || toggle;
      const endHtml = inSide ? "" : html;
      const sideHtml = inSide ? html : "";
      if (end.dataset.sig !== endHtml) {
        end.dataset.sig = endHtml;
        end.innerHTML = endHtml;
      }
      if (side.dataset.sig !== sideHtml) {
        side.dataset.sig = sideHtml;
        side.innerHTML = sideHtml;
      }
      side.hidden = !inSide;
      // Text-Zustände (z.B. „Offen“) in der Farbe, Messwerte nicht
      end.classList.toggle("text-active", !!thColor || (active && !toggle && !r.attribute && !/^-?[\d]/.test(st?.state ?? "")));
    });
  }

  /** Zeile antippen: eigene Aktion oder Detailansicht; Schalter: ein/aus */
  _attachRows(list) {
    let timer = null;
    let held = false;
    const rowEl = (ev) => ev.composedPath().find((n) => n.classList?.contains("row"));
    const rowCfg = (el) => this._rows[Number(el.dataset.i)];
    const fire = (r, action) => {
      const key = `${action}_action`;
      const cfg = r[key] || (action === "tap" ? { action: "more-info" } : null);
      if (!cfg || cfg.action === "none") return;
      this.dispatchEvent(
        new CustomEvent("hass-action", {
          bubbles: true,
          composed: true,
          detail: { config: { entity: r.entity, [key]: cfg }, action },
        })
      );
    };
    list.addEventListener("pointerdown", (ev) => {
      const el = rowEl(ev);
      if (!el || ev.composedPath().some((n) => n.classList?.contains("tg"))) return;
      ev.stopPropagation();
      held = false;
      clearTimeout(timer);
      const r = rowCfg(el);
      timer = setTimeout(() => {
        held = true;
        fire(r, r.hold_action ? "hold" : "tap");
      }, 500);
    });
    const cancel = () => clearTimeout(timer);
    list.addEventListener("pointerup", cancel);
    list.addEventListener("pointerleave", cancel);
    list.addEventListener("pointercancel", cancel);
    list.addEventListener("click", (ev) => {
      const el = rowEl(ev);
      if (!el) return;
      ev.stopPropagation();
      clearTimeout(timer);
      if (held) return void (held = false);
      const r = rowCfg(el);
      if (ev.composedPath().some((n) => n.classList?.contains("tg"))) {
        this._hass?.callService("homeassistant", "toggle", { entity_id: r.entity });
        return;
      }
      fire(r, "tap");
    });
    list.addEventListener("keydown", (ev) => {
      const el = rowEl(ev);
      if (!el || (ev.key !== "Enter" && ev.key !== " ")) return;
      ev.preventDefault();
      fire(rowCfg(el), "tap");
    });
  }
}

const STYLE = `
  /* Ruhige Liste: Zeilen à 46px mit Trennlinie, Icon 28px, Skala und Wert rechts bündig */
  ha-card.no-head .header { display: none; }
  ha-card.no-head { padding-top: 4px; }
  .header-end.upd {
    margin-left: auto; display: flex; align-items: center; gap: 4px; flex: none;
    font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); --mdc-icon-size: 14px;
  }
  .header-end ha-icon { display: flex; align-items: center; justify-content: center; line-height: 0; }
  /* Übriger Platz der Rasterzelle verteilt sich auf die Zeilen – kein Leerraum unten */
  .rows { display: flex; flex-direction: column; margin-top: 4px; flex: 1 0 auto; }
  ha-card.no-head .rows { margin-top: 0; }
  /* Zeile wie in der Geräte-Karte: schlichte Trennlinie, beim Überfahren nur das Icon (wie in HA) */
  .row {
    flex: 1 0 auto; display: flex; align-items: center; gap: 12px; padding: 7px 0; min-width: 0;
    border-radius: 6px; cursor: pointer; outline: none;
    -webkit-tap-highlight-color: transparent; transition: opacity .3s;
  }
  /* Haarlinie, eingerückt ab dem Text (Icon 36px + Abstand 12px), sehr hell */
  .row { position: relative; }
  .row + .row::before {
    content: ""; position: absolute; top: 0; left: 48px; right: 0; height: 1px; pointer-events: none;
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
  }
  @media (hover: hover) { .rows .row:hover .r-icon { background: color-mix(in srgb, currentColor 32%, transparent); } }
  .row:focus-visible { box-shadow: 0 0 0 2px var(--primary-color); }
  .r-icon {
    width: 36px; height: 36px; flex: none; display: flex; align-items: center; justify-content: center;
    border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    --mdc-icon-size: 20px; color: var(--secondary-text-color);
    background: color-mix(in srgb, var(--secondary-text-color) 12%, transparent);
    transition: background .2s, color .2s;
  }
  /* Icon exakt mittig (ha-icon sitzt sonst auf einer Grundlinie und rutscht nach oben) */
  .r-icon ha-icon, .r-icon ha-state-icon {
    display: flex; align-items: center; justify-content: center; flex: none;
    width: var(--mdc-icon-size); height: var(--mdc-icon-size); line-height: 0;
  }
  .row.tinted .r-icon { color: var(--row-color); background: color-mix(in srgb, var(--row-color) 20%, transparent); }
  .main { flex: 1; min-width: 0; }
  .line1 { display: flex; align-items: baseline; gap: 8px; }
  .r-name {
    flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500); color: var(--primary-text-color);
  }
  .r-end { flex: none; max-width: 55%; display: flex; }
  .r-end:empty { display: none; }
  .r-sec {
    font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); line-height: 1.3;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .r-sec[hidden] { display: none; }
  /* Feine Skala über die ganze Breite (wie der Leistungsbalken der Geräte) */
  .r-bar {
    display: none; height: 4px; margin-top: 5px; border-radius: 2px; overflow: hidden;
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
  }
  .r-bar.on { display: block; }
  .r-bar i { display: block; height: 100%; width: 0; border-radius: 2px; background: var(--row-color); transition: width .7s cubic-bezier(.2, .8, .2, 1); }
  .r-side { flex: none; display: flex; align-items: center; }
  .r-side[hidden] { display: none; }
  .val {
    display: flex; align-items: baseline; gap: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-bold, 600);
    color: var(--primary-text-color); font-variant-numeric: tabular-nums;
  }
  .val .unit { font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-normal, 400); color: var(--secondary-text-color); }
  .r-end.text-active .val { color: var(--row-color); }
  .chev { --mdc-icon-size: 20px; display: flex; align-items: center; line-height: 0; color: var(--secondary-text-color); }
  .row.unavailable { opacity: .5; }

  /* Schalter wie in HA */
  .tg {
    position: relative; width: 36px; height: 20px; flex: none; border: none; padding: 0; margin: 0 2px; cursor: pointer;
    border-radius: 10px; background: color-mix(in srgb, var(--primary-text-color) 22%, transparent);
    transition: background .2s;
  }
  /* Nur der Knopf – nicht der eingefügte Ripple (span[aria-hidden]) */
  .tg > span:not([aria-hidden]) {
    position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%;
    background: var(--card-background-color, #fff); box-shadow: 0 1px 2px rgba(0,0,0,.25);
    transition: transform .2s;
  }
  .tg.on { background: var(--row-color); }
  .tg.on > span:not([aria-hidden]) { transform: translateX(16px); }
  .tg:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .empty { height: 48px; display: flex; align-items: center; color: var(--secondary-text-color); font-size: 14px; }
`;

/* ---------------- Editor ---------------- */

class HaMoonEntitiesCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      entities: {
        title: "Entitäten",
        subTitle: "Zeile bearbeiten",
        addLabel: "Entität hinzufügen",
        newItem: (entity) => ({ entity }),
        swatch: (item) => (item.color ? cssColor(item.color) : cssColor(this._config.color || DEFAULTS.color)),
        labels: {
          entity: "Entität",
          name: "Name (leer = Name der Entität)",
          icon: "Icon (leer = Icon der Entität)",
          color: "Farbe (leer = nach Sensorart)",
          attribute: "Wert aus Attribut (leer = Zustand)",
          value2_entity: "Zusatzwert: Entität",
          value2_attribute: "Zusatzwert: Attribut",
          value2_name: "Zusatzwert: Text davor (z.B. gefühlt)",
          secondary_info: "Zusatz unter dem Namen",
          show_bar: "Skala anzeigen",
          threshold_1: "Ab Wert", threshold_1_color: "Farbe",
          threshold_2: "Ab Wert", threshold_2_color: "Farbe",
          threshold_3: "Ab Wert", threshold_3_color: "Farbe",
          min: "Skala von (leer = nach Sensorart)",
          max: "Skala bis",
          show_toggle: "Schalter anzeigen",
          tap_action: "Aktion beim Antippen (leer = Detailansicht)",
          hold_action: "Aktion beim Gedrückthalten",
        },
        itemSchema: (item) => [
          { name: "entity", required: true, selector: { entity: {} } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "name", selector: { text: {} } },
              { name: "icon", selector: { icon: {} } },
              { name: "color", selector: { ui_color: {} } },
              {
                name: "secondary_info",
                selector: {
                  select: {
                    mode: "dropdown",
                    options: [
                      { value: "last-changed", label: "Letzte Änderung" },
                      { value: "last-updated", label: "Letzte Aktualisierung" },
                      { value: "state", label: "Zustand" },
                      { value: "entity-id", label: "Entitäts-ID" },
                      { value: "none", label: "Keine" },
                    ],
                  },
                },
              },
            ],
          },
          { name: "attribute", selector: { attribute: { entity_id: item.entity } } },
          {
            type: "expandable",
            name: "",
            title: "Zusatzwert unter dem Namen (z.B. gefühlt, Windrichtung)",
            icon: "mdi:numeric-2-box-outline",
            schema: [
              { name: "value2_entity", selector: { entity: {} } },
              { name: "value2_attribute", selector: { attribute: { entity_id: item.value2_entity || item.entity } } },
              { name: "value2_name", selector: { text: {} } },
            ],
          },
          {
            type: "expandable",
            name: "",
            title: "Skala",
            icon: "mdi:ruler",
            schema: [
              { name: "show_bar", selector: { boolean: {} } },
              {
                type: "grid",
                name: "",
                schema: [
                  { name: "min", selector: { number: { mode: "box", step: "any" } } },
                  { name: "max", selector: { number: { mode: "box", step: "any" } } },
                ],
              },
            ],
          },
          {
            type: "expandable",
            name: "",
            title: "Schwellwerte (Farbe nach Wert)",
            icon: "mdi:palette-swatch-variant",
            schema: [1, 2, 3].map((i) => ({
              type: "grid",
              name: "",
              schema: [
                { name: `threshold_${i}`, selector: { number: { mode: "box", step: "any" } } },
                { name: `threshold_${i}_color`, selector: { ui_color: {} } },
              ],
            })),
          },
          ...(TOGGLE_DOMAINS.has(String(item.entity).split(".")[0]) ? [{ name: "show_toggle", selector: { boolean: {} } }] : []),
          { name: "tap_action", selector: { ui_action: { default_action: "more-info" } } },
          { name: "hold_action", selector: { ui_action: { default_action: "none" } } },
        ],
      },
    };
  }

  get _defaults() {
    return { color: DEFAULTS.color, show_toggle: true, show_bars: true, show_updated: true, secondary_info: "none" };
  }

  get _labels() {
    return {
      title: "Titel (leer = ohne Kopfzeile)",
      subtitle: "Untertitel",
      icon: "Icon",
      color: "Farbe (aktive Entitäten)",
      show_toggle: "Schalter anzeigen (Licht, Schalter …)",
      secondary_info: "Zusatz unter dem Namen (Standard)",
      show_bars: "Skalen anzeigen",
      show_updated: "Letzte Änderung im Kopf",
    };
  }

  _schema() {
    return [
      {
        type: "grid",
        name: "",
        schema: [
          { name: "title", selector: { text: {} } },
          { name: "subtitle", selector: { text: {} } },
        ],
      },
      { type: "moon_list", name: "entities" },
      {
        type: "expandable",
        name: "",
        title: "Darstellung",
        icon: "mdi:palette",
        schema: [
          {
            type: "grid",
            name: "",
            schema: [
              { name: "icon", selector: { icon: {} } },
              { name: "color", selector: { ui_color: { default_color: DEFAULTS.color } } },
              {
                name: "secondary_info",
                selector: {
                  select: {
                    mode: "dropdown",
                    options: [
                      { value: "last-changed", label: "Letzte Änderung" },
                      { value: "last-updated", label: "Letzte Aktualisierung" },
                      { value: "state", label: "Zustand" },
                      { value: "none", label: "Keine" },
                    ],
                  },
                },
              },
              { name: "show_toggle", selector: { boolean: {} } },
              { name: "show_bars", selector: { boolean: {} } },
              { name: "show_updated", selector: { boolean: {} } },
            ],
          },
        ],
      },
    ];
  }
}

customElements.define("ha-moon-entities-card", HaMoonEntitiesCard);
customElements.define("ha-moon-entities-card-editor", HaMoonEntitiesCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-entities-card",
  name: "Moon Entities (Entitäten)",
  description: "Ruhige Liste mit farbigen Icons, Skala und Wert oder Schalter – ideal für viele Messwerte",
  preview: true,
});

console.info(`%c HA-MOON-ENTITIES-CARD %c v${VERSION} `, "background:#ff9800;color:#000", "");
