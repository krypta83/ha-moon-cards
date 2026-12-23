/**
 * HA Moon Temperature Card
 * Raumklima als ruhige Liste im Stil der Entities-Karte: Icon nach Temperatur eingefärbt, Name,
 * darunter Tagesbereich (Min–Max) mit feinem Balken oder ein Status; rechts Temperatur und Luftfeuchte.
 * Ab einer Schwelle erscheint ein Badge mit Ausrufezeichen am Icon.
 *
 * type: custom:ha-moon-temperature-card
 * title: Innen
 * entities:
 *   - entity: sensor.wohnzimmer_temperatur
 *     humidity: sensor.wohnzimmer_feuchte     # optional
 *     name: Wohnzimmer                        # leer = Bereich, sonst Name der Entität
 *     icon: mdi:sofa                          # leer = Icon des Bereichs
 *     humidity_alert: 65                      # pro Raum überschreibbar
 *     exclude_average: true                   # zählt nicht zum Durchschnitt im Kopf (z.B. Aussentemperatur)
 * color_thresholds:                           # Icon-Farbe ab Temperatur
 *   - { value: 18, color: teal }
 *   - { value: 20, color: green }
 * humidity_alert: 60                          # Badge „!“ ab 60 % (leer = aus)
 * temperature_alert: 25                       # Badge „!“ ab 25 °C (optional)
 * temperature_low_alert: 16                   # Badge „!“ unter 16 °C (optional)
 * show_header: true                          # Titel/Kopfzeile ausblenden: false
 * row_style: tiles                           # Kacheln (Standard) | icon = Liste | stripe = Liste mit Farbstreifen
 * tile_opacity: 18                           # Deckkraft des Kachel-Hintergrunds in % (nur Kacheln)
 * show_range: true                            # Min–Max seit Mitternacht (aus dem Verlauf)
 */

import { VERSION, HEADER_HTML, MoonCardBase, MoonEditorBase, headerSchema, cssColor } from "./ha-moon-common.js";

// Standard-Schwellen: Farbe gilt ab dem Wert (wie die Schwellwerte der Entities-Karte)
const DEFAULT_THRESHOLDS = [
  { value: -100, color: "blue" },
  { value: 18, color: "teal" },
  { value: 20, color: "green" },
  { value: 23, color: "orange" },
  { value: 25, color: "red" },
];
const THRESHOLD_FIELDS = 5;

const DEFAULTS = {
  icon: "mdi:home-thermometer",
  color: "orange",
  humidity_alert: 60,
  comfort_min: 19,
  comfort_max: 24,
  row_style: "tiles",
  show_range: true,
  show_average: true,
  show_alerts: true,
  tap_action: { action: "none" },
};

const STRINGS = {
  de: {
    default_title: "Raumklima", no_entities: "Keine Räume gewählt", unavailable: "Nicht verfügbar",
    cold: "Kühl", warm: "Warm", ok: "Angenehm", humid: "Feuchte hoch", dry: "Trocken", hot: "Zu warm", freezing: "Zu kalt",
    today: "heute", alerts: (n) => (n === 1 ? "1 Hinweis" : `${n} Hinweise`), avg: "Ø",
  },
  en: {
    default_title: "Climate", no_entities: "No rooms selected", unavailable: "Unavailable",
    cold: "Cool", warm: "Warm", ok: "Comfortable", humid: "Humidity high", dry: "Dry", hot: "Too warm", freezing: "Too cold",
    today: "today", alerts: (n) => (n === 1 ? "1 alert" : `${n} alerts`), avg: "Ø",
  },
};

const HISTORY_MS = 10 * 60 * 1000; // Tagesbereich alle 10 Minuten neu laden
const ROW_H = 52;
const BAD = new Set(["unavailable", "unknown", "", undefined, null]);

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const rowOf = (e) => (typeof e === "string" ? { entity: e } : e || {});
const num = (v) => (v === "" || v == null ? NaN : Number(v));

class HaMoonTemperatureCard extends MoonCardBase {
  constructor() {
    super();
    this._sizeByContent = true;
    this._compactBelow = 330;
    this._range = {}; // entity_id → { min, max }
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
  // Kopf ohne Entität: eigenes Icon (Standard mdi:home-thermometer)
  get _entity() {
    return undefined;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-temperature-card-editor");
  }

  static getStubConfig(hass) {
    const ids = Object.keys(hass?.states || {});
    const dc = (id, c) => hass.states[id]?.attributes?.device_class === c;
    const temps = ids.filter((id) => id.startsWith("sensor.") && dc(id, "temperature")).slice(0, 3);
    const hums = ids.filter((id) => id.startsWith("sensor.") && dc(id, "humidity"));
    // Feuchte desselben Geräts bzw. mit gleichem Namensanfang zuordnen
    const dev = (id) => hass.entities?.[id]?.device_id;
    return {
      entities: temps.map((t) => {
        const base = t.replace(/_?temperat\w*$/, "");
        const h = hums.find((x) => (dev(t) && dev(x) === dev(t)) || x.startsWith(base));
        return h ? { entity: t, humidity: h } : { entity: t };
      }),
    };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    if (config.entities && !Array.isArray(config.entities)) throw new Error("entities muss eine Liste sein");
    this._config = { ...DEFAULTS, ...config };
    this._rowSig = null;
    this._histKey = null;
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!old || this._watched.some((e) => old.states[e] !== hass.states[e])) {
      this._render();
      this._loadRange();
    }
  }

  connectedCallback() {
    super.connectedCallback();
    this._timer = setInterval(() => this._loadRange(true), HISTORY_MS);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._timer);
  }

  _applyLayout() {
    this.shadowRoot?.querySelector("ha-card")?.classList.toggle("in-grid", this._rowsOnGrid);
    super._applyLayout();
  }

  get _style() {
    const s = this._config?.row_style;
    return s === "icon" || s === "stripe" ? s : "tiles";
  }
  // Listen-Zeilen auf die Rasterzeilen legen (Kacheln haben ihr eigenes Raster)
  get _rowsOnGrid() {
    return !!this._inGrid && this._style !== "tiles";
  }

  // Schmal/breit gewechselt: Status statt Tagesbereich (oder umgekehrt)
  _onResize() {
    this._render();
  }

  get _watched() {
    return this._rows.flatMap((r) => [r.entity, r.humidity]).filter(Boolean);
  }

  getCardSize() {
    return Math.max(1, Math.ceil(((this._showHead ? 56 : 4) + this._rows.length * ROW_H + 12) / 64));
  }

  getGridOptions() {
    return { columns: 6, rows: this._gridRows(this.getCardSize()), min_columns: 3, min_rows: 1 };
  }

  get _showHead() {
    return this._showHeader;
  }
  // Früher: title: "" blendete die Kopfzeile aus
  get _defaultShowHeader() {
    return this._config?.title !== "";
  }

  /* ---------------- Daten ---------------- */

  /** Min/Max seit Mitternacht aus dem Verlauf (einmal je Tag/Konfiguration, dann alle 10 Min.) */
  async _loadRange(force = false) {
    const c = this._config;
    if (!c || c.show_range === false || this._style === "tiles" || !this._hass?.callWS) return;
    const ids = this._rows.map((r) => r.entity);
    if (!ids.length) return;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const key = `${ids.join(",")}|${start.getTime()}`;
    if (!force && this._histKey === key) return;
    if (this._loading) return;
    this._histKey = key;
    this._loading = true;
    try {
      const hist = await this._hass.callWS({
        type: "history/history_during_period",
        start_time: start.toISOString(),
        entity_ids: ids,
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      });
      const range = {};
      for (const id of ids) {
        const vals = (hist?.[id] || []).map((h) => parseFloat(h.s ?? h.state)).filter(Number.isFinite);
        if (vals.length) range[id] = { min: Math.min(...vals), max: Math.max(...vals) };
      }
      this._range = range;
    } catch (e) {
      this._histKey = null; // beim nächsten Update erneut versuchen
    } finally {
      this._loading = false;
      this._render();
    }
  }

  _num(id) {
    const st = id ? this._hass?.states[id] : null;
    if (!st || BAD.has(st.state)) return NaN;
    return parseFloat(st.state);
  }

  /** Schwellen: YAML-Liste color_thresholds oder Editor-Felder threshold_1..5 */
  get _thresholds() {
    const c = this._config;
    let list = Array.isArray(c.color_thresholds) ? c.color_thresholds.map((t) => ({ value: num(t?.value), color: t?.color })) : [];
    for (let i = 1; i <= THRESHOLD_FIELDS; i++) {
      if (c[`threshold_${i}_color`] && Number.isFinite(num(c[`threshold_${i}`]))) {
        list.push({ value: num(c[`threshold_${i}`]), color: c[`threshold_${i}_color`] });
      }
    }
    list = list.filter((t) => Number.isFinite(t.value) && t.color);
    return (list.length ? list : DEFAULT_THRESHOLDS).slice().sort((a, b) => a.value - b.value);
  }

  _tempColor(t) {
    if (!Number.isFinite(t)) return null;
    const th = this._thresholds;
    let color = th[0]?.color || null;
    for (const x of th) if (t >= x.value) color = x.color;
    return color;
  }

  /** Grenzen einer Zeile (pro Raum überschreibbar) */
  _limit(r, key) {
    return num(r[key] ?? this._config[key]);
  }

  /** Hinweise einer Zeile: hum (Feuchte zu hoch), hot, cold */
  _alerts(r, t, h) {
    if (this._config.show_alerts === false) return [];
    const out = [];
    const ha = this._limit(r, "humidity_alert");
    const ta = this._limit(r, "temperature_alert");
    const tl = this._limit(r, "temperature_low_alert");
    if (Number.isFinite(ta) && t >= ta) out.push("hot");
    if (Number.isFinite(tl) && t < tl) out.push("cold");
    if (Number.isFinite(ha) && h >= ha) out.push("hum");
    return out;
  }

  _unit(id, fallback) {
    return this._hass?.states[id]?.attributes?.unit_of_measurement || fallback;
  }

  _name(r) {
    if (r.name) return r.name;
    const area = this._area(r);
    if (area?.name) return area.name;
    const st = this._hass.states[r.entity];
    return st?.attributes?.friendly_name || r.entity;
  }

  /** Bereich der Entität (direkt oder über das Gerät) */
  _area(r) {
    const h = this._hass;
    const ent = h.entities?.[r.entity];
    const areaId = ent?.area_id || h.devices?.[ent?.device_id]?.area_id;
    return areaId ? h.areas?.[areaId] : null;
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
    card.classList.toggle("in-grid", this._rowsOnGrid);
    card.classList.toggle("stripe", this._style === "stripe");
    card.classList.toggle("tiles", this._style === "tiles");
    const op = Number(this._config.tile_opacity);
    if (this._config.tile_opacity != null && this._config.tile_opacity !== "" && Number.isFinite(op)) {
      card.style.setProperty("--tile-op", `${Math.max(0, Math.min(100, op))}%`);
    } else card.style.removeProperty("--tile-op");
    if (!this._hass) return;
    const t = this._t;
    const c = this._config;
    const rows = this._rows;
    const list = root.querySelector(".rows");

    const sig = JSON.stringify(rows);
    if (this._rowSig !== sig) {
      this._rowSig = sig;
      list.innerHTML = rows.length
        ? rows
            .map(
              (r, i) => `
          <div class="row" data-i="${i}" tabindex="0">
            <div class="r-icon"><span class="ic"></span><span class="badge" hidden><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="6.75" y="3" width="2.5" height="6.5" rx="1.25"/><circle cx="8" cy="12.25" r="1.4"/></svg></span></div>
            <div class="main">
              <div class="r-title"><div class="r-name"></div><span class="badge b-inl" hidden><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="6.75" y="3" width="2.5" height="6.5" rx="1.25"/><circle cx="8" cy="12.25" r="1.4"/></svg></span></div>
              <div class="r-sec"></div>
              <div class="r-bar"><i></i></div>
            </div>
            <div class="end"><div class="val"></div><div class="hum" hidden></div></div>
          </div>`
            )
            .join("")
        : `<div class="empty">${esc(t.no_entities)}</div>`;
    }

    // Gemeinsame Skala für alle Balken, damit die Räume vergleichbar sind
    const all = rows.flatMap((r) => {
      const rg = this._range[r.entity];
      const v = this._num(r.entity);
      return [rg?.min, rg?.max, v].filter(Number.isFinite);
    });
    const lo = all.length ? Math.floor(Math.min(...all)) - 1 : 15;
    const hi = all.length ? Math.ceil(Math.max(...all)) + 1 : 27;
    const pos = (v) => ((v - lo) / (hi - lo)) * 100;

    let alertCount = 0;
    const temps = [], hums = [];
    rows.forEach((r, i) => {
      const el = list.children[i];
      if (!el) return;
      const st = this._hass.states[r.entity];
      const temp = this._num(r.entity);
      const hum = this._num(r.humidity);
      const unavailable = !Number.isFinite(temp);
      if (!r.exclude_average) {
        if (!unavailable) temps.push(temp);
        if (Number.isFinite(hum)) hums.push(hum);
      }
      el.classList.toggle("unavailable", unavailable);

      const color = r.color || this._tempColor(temp);
      el.style.setProperty("--row-color", color ? cssColor(color) : "var(--secondary-text-color)");
      el.classList.toggle("tinted", !!color && !unavailable);

      // Icon: eigenes, sonst Icon des Bereichs, sonst Icon der Entität
      const ic = el.querySelector(".ic");
      const icon = r.icon || this._area(r)?.icon || "";
      if (!icon && st && customElements.get("ha-state-icon")) {
        let si = ic.querySelector("ha-state-icon");
        if (!si) {
          si = document.createElement("ha-state-icon");
          ic.replaceChildren(si);
          ic.dataset.icon = "";
        }
        si.hass = this._hass;
        si.stateObj = st;
      } else {
        const want = icon || "mdi:thermometer";
        if (ic.dataset.icon !== want) {
          ic.dataset.icon = want;
          ic.innerHTML = `<ha-icon icon="${esc(want)}"></ha-icon>`;
        }
      }

      const alerts = unavailable ? [] : this._alerts(r, temp, hum);
      if (alerts.length) alertCount++;
      el.querySelectorAll(".badge").forEach((b) => (b.hidden = !alerts.length));

      el.querySelector(".r-name").textContent = this._name(r);

      // Unter dem Namen: Tagesbereich (breit) oder Status (schmal/ohne Verlauf)
      const rg = this._range[r.entity];
      const rmin = rg ? Math.min(rg.min, temp) : NaN;
      const rmax = rg ? Math.max(rg.max, temp) : NaN;
      const showRange = this._style !== "tiles" && c.show_range !== false && !unavailable && Number.isFinite(rmin) && !card.classList.contains("compact");
      const sec = el.querySelector(".r-sec");
      // Schmal mit Icon: Werte wie bei der HA-Kachel unter dem Namen („19.7 °C · 46 %“)
      // Kacheln immer, Liste mit Icon bei schmaler Karte
      const inline = this._style === "tiles" || (card.classList.contains("compact") && this._style === "icon");
      if (unavailable) sec.textContent = t.unavailable;
      else if (inline) {
        const tw = alerts.includes("hot") || alerts.includes("cold");
        const tv = `<span class="${tw ? "warn" : ""}">${esc(this._fmt(temp, 1))} ${esc(this._unit(r.entity, "°C"))}</span>`;
        const hv = r.humidity
          ? ` · <span class="${alerts.includes("hum") ? "warn" : ""}">${Number.isFinite(hum) ? `${esc(this._fmt(hum, 0))} %` : "–"}</span>`
          : "";
        sec.innerHTML = tv + hv;
      } else if (showRange) {
        sec.textContent = `${this._fmt(rmin, 1)} – ${this._fmt(rmax, 1)} ${this._unit(r.entity, "°C")} ${t.today}`;
      } else sec.textContent = this._status(r, temp, hum, alerts);
      const bar = el.querySelector(".r-bar");
      bar.classList.toggle("on", showRange);
      if (showRange) {
        const a = pos(rmin), b = pos(rmax);
        bar.firstElementChild.style.left = `${a}%`;
        bar.firstElementChild.style.width = `${Math.max(2.5, b - a)}%`;
        bar.style.setProperty("--now", `${pos(temp)}%`);
      }

      el.querySelector(".val").innerHTML = unavailable
        ? "–"
        : `${esc(this._fmt(temp, 1))}<span class="unit"> ${esc(this._unit(r.entity, "°C"))}</span>`;
      const humEl = el.querySelector(".hum");
      humEl.hidden = !r.humidity;
      humEl.classList.toggle("warn", alerts.includes("hum"));
      humEl.innerHTML = r.humidity
        ? `<ha-icon icon="mdi:water-percent"></ha-icon><span>${Number.isFinite(hum) ? `${esc(this._fmt(hum, 0))} %` : "–"}</span>`
        : "";
    });

    // Kopf: Durchschnitt und Anzahl Hinweise
    const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
    const parts = [];
    if (c.show_average !== false && temps.length) {
      parts.push(`${t.avg} ${this._fmt(avg(temps), 1)} ${this._unit(rows[0]?.entity, "°C")}`);
      if (hums.length) parts.push(`${this._fmt(avg(hums), 0)} %`);
    }
    root.querySelector(".subtitle").textContent = c.subtitle || parts.join(" · ");
    const endEl = root.querySelector(".header-end");
    const txt = alertCount ? t.alerts(alertCount) : "";
    endEl.innerHTML = txt ? `<span class="h-alert">${esc(txt)}</span>` : "";
  }

  _status(r, t, h, alerts) {
    const s = this._t;
    if (alerts.includes("hot")) return s.hot;
    if (alerts.includes("cold")) return s.freezing;
    if (alerts.includes("hum")) return s.humid;
    const lo = this._limit(r, "comfort_min");
    const hi = this._limit(r, "comfort_max");
    if (Number.isFinite(lo) && t < lo) return s.cold;
    if (Number.isFinite(hi) && t > hi) return s.warm;
    if (Number.isFinite(h) && h < 30) return s.dry;
    return s.ok;
  }

  /** Zeile antippen: eigene Aktion oder Detailansicht der Temperatur */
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
        new CustomEvent("hass-action", { bubbles: true, composed: true, detail: { config: { entity: r.entity, [key]: cfg }, action } })
      );
    };
    list.addEventListener("pointerdown", (ev) => {
      const el = rowEl(ev);
      if (!el) return;
      ev.stopPropagation();
      held = false;
      clearTimeout(timer);
      const r = rowCfg(el);
      if (!r.hold_action) return;
      timer = setTimeout(() => {
        held = true;
        fire(r, "hold");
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
      fire(rowCfg(el), "tap");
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
  ha-card.no-head .header { display: none; }
  ha-card.no-head { padding-top: 4px; }
  .header-end { margin-left: auto; flex: none; }
  .h-alert { font-size: var(--ha-font-size-s, 12px); color: var(--error-color, #db4437); font-weight: var(--ha-font-weight-medium, 500); white-space: nowrap; }
  .rows { display: flex; flex-direction: column; margin-top: 4px; flex: 1 0 auto; }
  ha-card.no-head .rows { margin-top: 0; }
  /* Im Sections-Raster: jeder Raum belegt genau eine Rasterzeile (56px + 8px Abstand) und steht auf
     gleicher Höhe wie Kacheln daneben. Der halbe Abstand ragt oben/unten in den Rand. */
  ha-card.in-grid { padding-bottom: 0; }
  ha-card.in-grid.no-head { padding-top: 0; }
  ha-card.in-grid .rows {
    margin: calc(var(--row-gap, 8px) / 2) 0 calc(var(--row-gap, 8px) / -2);
  }
  ha-card.in-grid.no-head .rows { margin-top: calc(var(--row-gap, 8px) / -2); }
  ha-card.in-grid .row { flex: 1 1 calc(var(--row-height, 56px) + var(--row-gap, 8px)); padding: 0; min-height: 36px; }
  .row {
    flex: 1 0 auto; display: flex; align-items: center; gap: 12px; padding: 7px 0; min-width: 0; position: relative;
    border-radius: 6px; cursor: pointer; outline: none; -webkit-tap-highlight-color: transparent; transition: opacity .3s;
  }
  .row + .row::before {
    content: ""; position: absolute; top: 0; left: 48px; right: 0; height: 1px; pointer-events: none;
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
  }
  .row:focus-visible { box-shadow: 0 0 0 2px var(--primary-color); }
  .r-icon {
    position: relative; width: 36px; height: 36px; flex: none; display: flex; align-items: center; justify-content: center;
    border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    --mdc-icon-size: 20px; color: var(--secondary-text-color);
    background: color-mix(in srgb, var(--secondary-text-color) 12%, transparent);
    transition: background .2s, color .2s;
  }
  .row.tinted .r-icon { color: var(--row-color); background: color-mix(in srgb, var(--row-color) 20%, transparent); }
  @media (hover: hover) { .row:hover .r-icon { background: color-mix(in srgb, currentColor 32%, transparent); } }
  .ic, .ic ha-icon, .ic ha-state-icon { display: flex; align-items: center; justify-content: center; line-height: 0; }
  /* Badge wie bei der HA-Kachel: kleiner Kreis oben rechts am Icon */
  .badge {
    position: absolute; top: -3px; right: -3px; width: 16px; height: 16px; border-radius: 50%; box-sizing: border-box;
    display: flex; align-items: center; justify-content: center; color: #fff; background: var(--error-color, #db4437);
    box-shadow: 0 0 0 2px var(--ha-card-background, var(--card-background-color, #fff));
  }
  .badge[hidden] { display: none; }
  .badge svg { width: 16px; height: 16px; fill: currentColor; display: block; }
  .main { flex: 1; min-width: 0; }
  .r-title { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .r-title .r-name { flex: 0 1 auto; min-width: 0; }
  .badge.b-inl { position: static; flex: none; box-shadow: none; }
  ha-card:not(.stripe) .badge.b-inl { display: none; }
  /* row_style: tiles (Standard) – Kachel pro Raum, Hintergrund in der Temperaturfarbe */
  ha-card.tiles .rows {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    grid-auto-rows: minmax(52px, 1fr); gap: 8px; margin-top: 0;
  }
  ha-card.tiles .row {
    gap: 10px; padding: 0 10px; border-radius: var(--ha-card-border-radius, 12px);
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    transition: background .2s, opacity .3s;
  }
  ha-card.tiles .row.tinted { background: color-mix(in srgb, var(--row-color) var(--tile-op, 18%), transparent); }
  @media (hover: hover) {
    ha-card.tiles .row.tinted:hover { background: color-mix(in srgb, var(--row-color) calc(var(--tile-op, 18%) + 8%), transparent); }
  }
  ha-card.tiles .row + .row::before { display: none; }
  ha-card.tiles .r-icon, ha-card.tiles .row.tinted .r-icon, ha-card.tiles .row:hover .r-icon {
    background: var(--ha-card-background, var(--card-background-color, #fff));
  }
  ha-card.tiles .badge { top: -4px; right: -4px; box-shadow: none; }
  ha-card.tiles .end, ha-card.tiles .r-bar { display: none; }

  /* row_style: stripe – Farbstreifen statt Icon, mehr Platz für den Namen */
  ha-card.stripe .row { gap: 10px; }
  ha-card.stripe .row + .row::before { left: 14px; }
  ha-card.stripe .r-icon {
    width: 4px; height: 36px; align-self: center; border-radius: 2px;
    background: color-mix(in srgb, var(--secondary-text-color) 30%, transparent);
  }
  ha-card.stripe .row.tinted .r-icon, ha-card.stripe .row:hover .r-icon { background: var(--row-color); }
  ha-card.stripe .r-icon > * { display: none; }
  .r-name {
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500); color: var(--primary-text-color);
  }
  .r-sec { font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Tagesbereich: farbiger Abschnitt Min–Max auf gemeinsamer Skala, Strich = jetzt */
  .r-bar { display: none; position: relative; height: 4px; margin-top: 5px; border-radius: 2px; background: color-mix(in srgb, var(--primary-text-color) 7%, transparent); }
  .r-bar.on { display: block; }
  .r-bar i { position: absolute; top: 0; bottom: 0; border-radius: 2px; background: var(--row-color); opacity: .85; transition: left .7s, width .7s; }
  .r-bar::after {
    content: ""; position: absolute; top: -2px; bottom: -2px; left: var(--now, 0); width: 2px; margin-left: -1px; border-radius: 1px;
    background: var(--primary-text-color); opacity: .55;
  }
  .end { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 1px; }
  .val {
    white-space: nowrap; font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-bold, 600);
    color: var(--primary-text-color); font-variant-numeric: tabular-nums;
  }
  .val .unit { font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-normal, 400); color: var(--secondary-text-color); }
  .hum {
    display: flex; align-items: center; gap: 2px; white-space: nowrap; --mdc-icon-size: 14px;
    font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); font-variant-numeric: tabular-nums;
  }
  .hum[hidden] { display: none; }
  .hum ha-icon { display: flex; line-height: 0; }
  .hum.warn { color: var(--error-color, #db4437); font-weight: var(--ha-font-weight-medium, 500); }
  .row.unavailable { opacity: .5; }
  /* Schmal mit Icon: Werte stehen in der zweiten Zeile, rechts nichts */
  ha-card.compact:not(.stripe) .end { display: none; }
  .r-sec .warn { color: var(--error-color, #db4437); font-weight: var(--ha-font-weight-medium, 500); }
  .empty { height: 48px; display: flex; align-items: center; color: var(--secondary-text-color); font-size: 14px; }
`;

/* ---------------- Editor ---------------- */

class HaMoonTemperatureCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      entities: {
        title: "Räume",
        subTitle: "Raum bearbeiten",
        addLabel: "Raum hinzufügen",
        newItem: (entity) => ({ entity }),
        labels: {
          entity: "Temperatur",
          humidity: "Luftfeuchtigkeit (optional)",
          name: "Name (leer = Bereich)",
          icon: "Icon (leer = Icon des Bereichs)",
          color: "Feste Farbe (leer = nach Temperatur)",
          exclude_average: "Nicht zum Durchschnitt im Kopf zählen",
          humidity_alert: "Hinweis ab Feuchte % (leer = Karte)",
          temperature_alert: "Hinweis ab Temperatur",
          temperature_low_alert: "Hinweis unter Temperatur",
          tap_action: "Aktion beim Antippen (leer = Detailansicht)",
          hold_action: "Aktion beim Gedrückthalten",
        },
        itemSchema: () => [
          { name: "entity", required: true, selector: { entity: { filter: { domain: "sensor", device_class: "temperature" } } } },
          { name: "humidity", selector: { entity: { filter: { domain: "sensor", device_class: "humidity" } } } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "name", selector: { text: {} } },
              { name: "icon", selector: { icon: {} } },
            ],
          },
          { name: "exclude_average", selector: { boolean: {} } },
          {
            type: "expandable",
            name: "",
            title: "Hinweise und Farbe für diesen Raum",
            icon: "mdi:alert-circle-outline",
            schema: [
              {
                type: "grid",
                name: "",
                schema: [
                  { name: "humidity_alert", selector: { number: { mode: "box", min: 0, max: 100, unit_of_measurement: "%" } } },
                  { name: "temperature_alert", selector: { number: { mode: "box", step: 0.5 } } },
                  { name: "temperature_low_alert", selector: { number: { mode: "box", step: 0.5 } } },
                  { name: "color", selector: { ui_color: {} } },
                ],
              },
            ],
          },
          { name: "tap_action", selector: { ui_action: { default_action: "more-info" } } },
          { name: "hold_action", selector: { ui_action: { default_action: "none" } } },
        ],
      },
    };
  }

  get _defaults() {
    return { show_header: true, row_style: "tiles", tile_opacity: 18, humidity_alert: DEFAULTS.humidity_alert, comfort_min: 19, comfort_max: 24, show_range: true, show_average: true, show_alerts: true };
  }

  get _labels() {
    const l = {
      title: "Titel",
      subtitle: "Untertitel (leer = Durchschnitt)",
      icon: "Icon",
      humidity_alert: "Hinweis ab Luftfeuchte (%)",
      temperature_alert: "Hinweis ab Temperatur",
      temperature_low_alert: "Hinweis unter Temperatur",
      comfort_min: "Angenehm ab",
      comfort_max: "Angenehm bis",
      show_range: "Tagesbereich Min–Max anzeigen",
      show_average: "Durchschnitt im Kopf",
      show_alerts: "Hinweise (Badge !) anzeigen",
      show_header: "Titel (Kopfzeile) anzeigen",
      row_style: "Darstellung der Räume",
      tile_opacity: "Deckkraft des Kachel-Hintergrunds",
    };
    for (let i = 1; i <= THRESHOLD_FIELDS; i++) {
      l[`threshold_${i}`] = "Ab Temperatur";
      l[`threshold_${i}_color`] = "Farbe";
    }
    return l;
  }

  get _helpers() {
    return {
      exclude_average: "Für Temperatur und Luftfeuchtigkeit, z.B. bei einem Sensor im Freien.",
      humidity_alert: "Ab diesem Wert erscheint ein Ausrufezeichen am Icon und die Feuchte wird rot.",
      tile_opacity: "Wie stark die Temperaturfarbe den Hintergrund der Kacheln färbt (Standard 18 %).",
    };
  }

  _schema(config = {}) {
    const tiles = !["icon", "stripe"].includes(config.row_style);
    return [
      { type: "moon_list", name: "entities" },
      headerSchema({ subtitle: true, color: { ui_color: { default_color: DEFAULTS.color } } }),
      {
        type: "expandable",
        name: "",
        title: "Hinweise",
        icon: "mdi:alert-circle-outline",
        schema: [
          { name: "show_alerts", selector: { boolean: {} } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "humidity_alert", selector: { number: { mode: "box", min: 0, max: 100, unit_of_measurement: "%" } } },
              { name: "temperature_alert", selector: { number: { mode: "box", step: 0.5 } } },
              { name: "temperature_low_alert", selector: { number: { mode: "box", step: 0.5 } } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Icon-Farbe nach Temperatur (leer = blau, türkis ab 18, grün ab 20, orange ab 23, rot ab 25)",
        icon: "mdi:palette-swatch-variant",
        schema: Array.from({ length: THRESHOLD_FIELDS }, (_, k) => ({
          type: "grid",
          name: "",
          schema: [
            { name: `threshold_${k + 1}`, selector: { number: { mode: "box", step: 0.5 } } },
            { name: `threshold_${k + 1}_color`, selector: { ui_color: {} } },
          ],
        })),
      },
      {
        type: "expandable",
        name: "",
        title: "Darstellung",
        icon: "mdi:palette",
        schema: [
          {
            name: "row_style",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "tiles", label: "Kacheln (Standard)" },
                  { value: "icon", label: "Liste mit Icon" },
                  { value: "stripe", label: "Liste mit Farbstreifen" },
                ],
              },
            },
          },
          ...(tiles
            ? [{ name: "tile_opacity", selector: { number: { min: 0, max: 100, step: 1, mode: "slider", unit_of_measurement: "%" } } }]
            : []),
          {
            type: "grid",
            name: "",
            schema: [
              ...(tiles ? [] : [{ name: "show_range", selector: { boolean: {} } }]),
              { name: "show_average", selector: { boolean: {} } },
              { name: "comfort_min", selector: { number: { mode: "box", step: 0.5 } } },
              { name: "comfort_max", selector: { number: { mode: "box", step: 0.5 } } },
            ],
          },
        ],
      },
    ];
  }
}

customElements.define("ha-moon-temperature-card", HaMoonTemperatureCard);
customElements.define("ha-moon-temperature-card-editor", HaMoonTemperatureCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-temperature-card",
  name: "Moon Temperature (Raumklima)",
  description: "Temperatur und Luftfeuchte pro Raum, Icon-Farbe nach Temperatur, Hinweis-Badge ab Schwelle",
  preview: true,
});

console.info(`%c HA-MOON-TEMPERATURE-CARD %c v${VERSION} `, "background:#ff9800;color:#000", "");
