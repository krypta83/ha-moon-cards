/**
 * HA Moon Vehicle Card
 * Fahrzeug (Elektro oder Verbrenner): Reichweite, Akku/Tank mit Ladeziel, Laden, Schloss und Schnellaktionen.
 * Zwei Stile: full (Vollständig, 3 Zeilen) und compact (Kompakt, 2 Zeilen).
 *
 * type: custom:ha-moon-vehicle-card
 * style: full                               # full | compact
 * vehicle_type: electric                    # electric | combustion
 * battery_entity: sensor.auto_akku          # Ladestand bzw. Tankfüllung in %
 * range_entity: sensor.auto_reichweite
 * charge_limit_entity: number.auto_ladeziel
 * charging_entity: sensor.auto_ladestatus  # Sensor (charging, complete, disconnected …) oder binär
 * charging_power_entity: sensor.auto_ladeleistung
 * charge_end_entity: sensor.auto_ladeende   # Zeitstempel oder Restdauer
 * plugged_entity: binary_sensor.auto_kabel
 * lock_entity: lock.auto
 * odometer_entity: sensor.auto_kilometerstand
 * temperature_entity: sensor.auto_innentemperatur
 * location_entity: device_tracker.auto
 * last_known: true                         # unbekannt/nicht verfügbar: letzten bekannten Wert zeigen (sonst Platzhalter)
 * summary_style: plain                     # Schnellaktionen: plain (Tasten) | tiles (Kacheln mit Zustand)
 * summary_columns: auto                    # auto | 2–5
 * summary_color: green                     # Farbe der Kacheln (leer = neutral), summary_color_custom, summary_opacity
 * buttons:                                  # Schnelltasten im Kopf (Standard: schalten bzw. drücken)
 *   - entity: switch.auto_waechter_modus
 *     icon: mdi:cctv
 *   - entity: button.auto_entfrosten
 *     icon: mdi:car-defrost-front
 */

import {
  VERSION, HEADER_HTML, MoonCardBase, MoonEditorBase, interactionsSchema, cssColor,
  summaryStyleSchema, TILE_STYLE, tileHtml, summaryCols,
} from "./ha-moon-common.js";

const DEFAULTS = {
  style: "full",
  vehicle_type: "electric",
  color: "green",
  charging_color: "green",
  show_progress: true,
  show_summary: true,
  summary_style: "plain",
  summary_columns: "auto",
  animate: true,
  last_known: true,
};

const TYPES = {
  electric: { icon: "mdi:car-electric", level: "mdi:battery", charging: "mdi:battery-charging" },
  combustion: { icon: "mdi:car", level: "mdi:gas-station", charging: "mdi:gas-station" },
};

const STRINGS = {
  de: {
    default_title: "Fahrzeug",
    range: "Reichweite",
    battery: "Akku",
    tank: "Tank",
    charging: "Lädt",
    parked: "Geparkt",
    target: "Ziel",
    done_at: "fertig um",
    plugged: "Angeschlossen",
    locked: "Verriegelt",
    unlocked: "Entriegelt",
    run: "Auslösen",
    climate: "Klima",
    odometer: "Km-Stand",
    inside: "Innen",
    inside_short: "innen",
    as_of: "Stand",
    until: "bis",
    location: "Standort",
    lock: "Schloss",
  },
  en: {
    default_title: "Vehicle",
    range: "Range",
    battery: "Battery",
    tank: "Tank",
    charging: "Charging",
    parked: "Parked",
    target: "Target",
    done_at: "done at",
    plugged: "Plugged in",
    locked: "Locked",
    unlocked: "Unlocked",
    run: "Run",
    climate: "Climate",
    odometer: "Odometer",
    inside: "Inside",
    inside_short: "inside",
    as_of: "As of",
    until: "until",
    location: "Location",
    lock: "Lock",
  },
};

const CHARGING_STATES = new Set([
  "charging", "starting", "on", "true", "laden", "lädt", "ladend", "charge", "fast_charging", "fastcharging",
]);
// Ladestatus ohne Kabel
const UNPLUGGED = new Set(["disconnected", "unplugged", "not_connected", "off", "false", "unknown", "unavailable", ""]);
// Eingebaute Texte, falls die Integration keine Übersetzung liefert
const STATUS_TEXT = {
  de: { starting: "Startet", charging: "Lädt", stopped: "Gestoppt", complete: "Geladen", disconnected: "Nicht angeschlossen", no_power: "Kein Strom" },
  en: { starting: "Starting", charging: "Charging", stopped: "Stopped", complete: "Complete", disconnected: "Disconnected", no_power: "No power" },
};
const RAW_TEXT = {
  de: { on: "An", off: "Aus", open: "Offen", opening: "Öffnet", closing: "Schliesst", closed: "Zu", unlocked: "Offen", locked: "Zu", heat: "Heizen", cool: "Kühlen", heat_cool: "Auto", auto: "Auto" },
  en: { on: "On", off: "Off", open: "Open", opening: "Opening", closing: "Closing", closed: "Closed", unlocked: "Unlocked", locked: "Locked" },
};
// Zustände, in denen eine Schnelltaste als „an“ gilt
const ON_STATES = new Set(["on", "open", "heat", "cool", "heat_cool", "auto", "dry", "fan_only", "active", "armed_away", "armed_home"]);
const TICK_MS = 60 * 1000;

/* ---------- Letzte bekannte Werte (z.B. Tesla im Schlafmodus: „unbekannt“) ---------- */
const BAD = new Set(["unknown", "unavailable"]);
// Werte, die auch später noch stimmen; Ladeleistung und Ladeende veralten zu schnell
const KEEP_KEYS = [
  "battery_entity", "range_entity", "charge_limit_entity", "charging_entity", "plugged_entity",
  "lock_entity", "odometer_entity", "temperature_entity", "location_entity",
];
const LAST = new Map(); // entity_id → gespeicherter Zustand (gleiches Objekt, solange unverändert)
const lastKey = (id) => `ha-moon-last:${id}`;
function lastGet(id) {
  if (LAST.has(id)) return LAST.get(id);
  let v = null;
  try {
    const raw = JSON.parse(localStorage.getItem(lastKey(id)) || "null");
    if (raw?.s != null) v = { entity_id: id, state: raw.s, attributes: raw.a || {}, last_updated: raw.t, last_changed: raw.t, stale: true };
  } catch (e) {
    /* kein localStorage */
  }
  LAST.set(id, v);
  return v;
}
function lastSave(id, st) {
  const cur = LAST.get(id);
  if (cur && cur.state === st.state && cur.last_updated === st.last_updated) return;
  const a = st.attributes || {};
  const attrs = {};
  for (const k of ["unit_of_measurement", "device_class", "friendly_name", "icon", "current_temperature"]) if (a[k] != null) attrs[k] = a[k];
  const t = st.last_updated || new Date().toISOString();
  LAST.set(id, { entity_id: id, state: st.state, attributes: attrs, last_updated: t, last_changed: t, stale: true });
  try {
    localStorage.setItem(lastKey(id), JSON.stringify({ s: st.state, a: attrs, t }));
  } catch (e) {
    /* voll oder gesperrt */
  }
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const num = (st) => {
  const v = parseFloat(st?.state);
  return Number.isFinite(v) ? v : null;
};

class HaMoonVehicleCard extends MoonCardBase {
  constructor() {
    super();
    this._sizeByContent = true;
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _type() {
    return TYPES[this._config?.vehicle_type] ? this._config.vehicle_type : "electric";
  }
  get _entity() {
    const c = this._config || {};
    return c.battery_entity || c.range_entity || c.location_entity;
  }
  get _actionEntity() {
    const c = this._config || {};
    return c.location_entity || c.battery_entity || c.range_entity;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-vehicle-card-editor");
  }

  static getStubConfig() {
    return { vehicle_type: "electric" };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    this._config = { ...DEFAULTS, ...config };
    this._animDone = false;
    if (this._realHass) this._hass = this._stabilize(this._realHass);
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._realHass = hass;
    hass = this._stabilize(hass);
    this._hass = hass;
    if (!old || this._watched.some((e) => old.states[e] !== hass.states[e])) this._render();
  }

  /** Unbekannte Werte durch die zuletzt bekannten ersetzen (Zustände bleiben dieselben Objekte, solange nichts ändert) */
  _stabilize(hass) {
    const c = this._config;
    this._staleAt = null;
    if (!c || !hass?.states) return hass;
    const over = {};
    let any = false;
    for (const k of KEEP_KEYS) {
      const id = c[k];
      if (!id) continue;
      const st = hass.states[id];
      if (st && !BAD.has(st.state)) {
        lastSave(id, st);
        continue;
      }
      if (c.last_known === false) continue;
      const last = lastGet(id);
      if (!last) continue;
      over[id] = last;
      any = true;
      const t = Date.parse(last.last_updated);
      if (Number.isFinite(t) && (this._staleAt == null || t > this._staleAt)) this._staleAt = t;
    }
    if (!any) return hass;
    const states = new Proxy(hass.states, { get: (o, p) => (p in over ? over[p] : o[p]) });
    return Object.create(hass, { states: { value: states } });
  }

  /** Wert unbekannt und kein früherer bekannt: Platzhalter */
  _unknown(id) {
    const st = id && this._hass?.states[id];
    return !!st && BAD.has(st.state);
  }

  connectedCallback() {
    super.connectedCallback();
    this._timer = setInterval(() => this._render(), TICK_MS);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._timer);
  }

  get _style() {
    return this._config?.style === "compact" ? "compact" : "full";
  }

  /* Standard: Kompakt 2 Reihen, Vollständig 4 Reihen (Kennzahlen, Balken, eine Reihe Schnellaktionen) */
  getCardSize() {
    return this._style === "compact" ? 2 : 4;
  }

  getGridOptions() {
    return { columns: 6, rows: this._gridRows(this.getCardSize()), min_columns: 4, min_rows: 2 };
  }

  get _buttonList() {
    return (this._config?.buttons || []).map((e) => (typeof e === "string" ? { entity: e } : e)).filter((e) => e?.entity);
  }

  get _watched() {
    const c = this._config || {};
    return [
      c.battery_entity, c.range_entity, c.charge_limit_entity, c.charging_entity, c.charging_power_entity,
      c.charge_end_entity, c.plugged_entity, c.lock_entity, c.climate_entity, c.odometer_entity,
      c.temperature_entity, c.location_entity,
      ...this._buttonList.map((b) => b.entity),
    ].filter(Boolean);
  }

  /** Name: Gerätename des Fahrzeugs, sonst „Fahrzeug“ */
  _entityName(fallback = "") {
    const h = this._hass;
    const reg = h?.entities?.[this._entity];
    const dev = reg?.device_id ? h.devices?.[reg.device_id] : null;
    if (dev) return dev.name_by_user || dev.name;
    return fallback || this._t.default_title;
  }

  _renderHeader() {
    // Fahrzeug-Icon statt Icon des Akku-Sensors
    const c = this._config;
    if (!c.icon) this._config = { ...c, icon: TYPES[this._type].icon };
    super._renderHeader();
    this._config = c;
  }

  _stateText(entity) {
    const st = this._hass?.states[entity];
    if (!st) return "";
    let text = null;
    try {
      if (this._hass.formatEntityState) text = this._hass.formatEntityState(st);
    } catch (e) {
      /* ältere HA-Versionen */
    }
    if (text == null) {
      const u = st.attributes?.unit_of_measurement;
      text = u ? `${st.state} ${u}` : st.state;
    }
    return text;
  }

  /** Zahl mit kleiner Einheit */
  _valueHtml(entity, decimals = null) {
    const st = this._hass.states[entity];
    const v = num(st);
    const u = st?.attributes?.unit_of_measurement;
    if (v == null) return BAD.has(st?.state) ? `<span class="skel"></span>` : esc(this._stateText(entity) || "–");
    const dec = decimals ?? (String(st.state).includes(".") ? Math.min(1, String(st.state).split(".")[1].length) : 0);
    return `${this._fmt(v, dec)}${u ? ` <span class="unit">${esc(u)}</span>` : ""}`;
  }

  /** Ladestatus als Text (Übersetzung von HA, sonst eingebaut) */
  _chargeStatusText() {
    const st = this._hass.states[this._config.charging_entity];
    if (!st || this._config.charging_entity.startsWith("binary_sensor.")) return "";
    const raw = String(st.state);
    const own = (STATUS_TEXT[this._lang] || STATUS_TEXT.en)[raw.toLowerCase()];
    const ha = this._stateText(this._config.charging_entity);
    return ha && ha !== raw ? ha : own || ha;
  }

  /** Kabel angeschlossen: eigener Sensor, sonst aus dem Ladestatus */
  _isPlugged() {
    const c = this._config;
    const h = this._hass;
    if (c.plugged_entity && h.states[c.plugged_entity]) return h.states[c.plugged_entity].state === "on";
    const st = c.charging_entity && h.states[c.charging_entity];
    if (!st || c.charging_entity.startsWith("binary_sensor.")) return false;
    return !UNPLUGGED.has(String(st.state).toLowerCase());
  }

  _isCharging() {
    const c = this._config;
    const h = this._hass;
    if (c.charging_entity && h.states[c.charging_entity]) {
      const s = String(h.states[c.charging_entity].state).toLowerCase();
      return CHARGING_STATES.has(s) || CHARGING_STATES.has(s.split(".").pop());
    }
    const p = num(h.states[c.charging_power_entity]);
    return p != null && p > 0.05;
  }

  /** Ladeende: Zeitstempel oder Restdauer (min/h) */
  _chargeEnd() {
    const st = this._hass.states[this._config.charge_end_entity];
    if (!st) return null;
    const s = String(st.state);
    if (st.attributes?.device_class === "timestamp" || /^\d{4}-\d\d-\d\dT/.test(s)) {
      const t = Date.parse(s);
      return Number.isFinite(t) && t > Date.now() ? new Date(t) : null;
    }
    const v = parseFloat(s);
    if (!Number.isFinite(v) || v <= 0) return null;
    const u = String(st.attributes?.unit_of_measurement || "min").toLowerCase();
    const min = u === "h" ? v * 60 : u === "s" ? v / 60 : v;
    return new Date(Date.now() + min * 60000);
  }

  _fmtTime(d) {
    try {
      return d.toLocaleTimeString(this._locale, { hour: "2-digit", minute: "2-digit" });
    } catch (e) {
      return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    }
  }

  /* ---------------- Darstellung ---------------- */

  _render() {
    if (!this._config) return;
    const c = this._config;
    const t = this._t;
    const created = this._ensureCard(
      STYLE,
      `${HEADER_HTML}
      <div class="values main">
        <div class="val-block r-block">
          <div class="stat-label r-label"></div>
          <div class="kpi-value range"></div>
          <div class="sub r-sub"></div>
        </div>
        <div class="val-block right l-block">
          <div class="stat-label l-label"></div>
          <div class="kpi-value level"></div>
          <div class="sub l-sub"></div>
        </div>
      </div>
      <div class="progress"><div class="fill"></div><div class="limit"></div></div>
      <div class="spacer"></div>
      <div class="footer"><div class="c-val"></div><div class="acts"></div></div>
      <div class="spacer end"></div>`
    );
    const root = this.shadowRoot;
    if (created) {
      // Schloss im Kopf öffnet die Detailansicht (Entriegeln nur bewusst)
      root.querySelector(".header-end").addEventListener("click", (ev) => {
        if (!ev.composedPath().some((el) => el.dataset?.btn === "lock")) return;
        ev.stopPropagation();
        this._moreInfo(this._config.lock_entity);
      });
      this._attachActionGrid(root.querySelector(".footer"));
    }
    this._applyCommon();
    const card = root.querySelector("ha-card");
    const compact = this._style === "compact";
    card.classList.toggle("st-compact", compact);
    card.classList.toggle("st-full", !compact);
    if (!this._hass) return;
    const h = this._hass;
    const charging = this._isCharging();
    const plugged = this._isPlugged();
    card.classList.toggle("charging", charging);
    // Beim Laden immer die Ladefarbe (übersteuert Kartenfarbe und „niedrig“-Rot)
    card.style.setProperty("--moon-charge", cssColor(c.charging_color || DEFAULTS.charging_color));
    card.classList.toggle("still", c.animate === false);

    // Werte
    const level = num(h.states[c.battery_entity]);
    const limit = num(h.states[c.charge_limit_entity]);
    const hasRange = !!(c.range_entity && h.states[c.range_entity]);
    const levelSkel = level == null && this._unknown(c.battery_entity);
    const hasLevel = level != null || levelSkel;
    const loc = c.location_entity && h.states[c.location_entity] && !this._unknown(c.location_entity) ? this._stateText(c.location_entity) : "";
    // Innentemperatur: eigener Sensor, sonst Klimaanlage (alte Option climate_entity oder in den Schnellaktionen)
    const clId = c.climate_entity || this._buttonList.find((b) => b.entity?.startsWith("climate."))?.entity;
    const cl = clId && h.states[clId];
    let inside = "";
    if (c.temperature_entity && h.states[c.temperature_entity]) {
      const v = num(h.states[c.temperature_entity]);
      if (v != null) inside = `${this._fmt(v, 1)} ${h.states[c.temperature_entity].attributes?.unit_of_measurement || "°C"}`;
    } else if (cl && cl.attributes?.current_temperature != null) {
      inside = `${this._fmt(Number(cl.attributes.current_temperature), 1)} °C`;
    }
    const insideTxt = inside ? `${inside} ${t.inside_short}` : "";
    const odo = num(h.states[c.odometer_entity]);
    const odoTxt = odo != null ? `${this._fmt(odo, 0)} ${h.states[c.odometer_entity].attributes?.unit_of_measurement || "km"}` : "";
    const levelHtml = levelSkel ? `<span class="skel sm"></span>` : hasLevel ? `<b>${this._fmt(level, 0)} %</b>` : "";
    // Laden: „Lädt 11 kW · bis 15:40“, angeschlossen: Ladestatus
    let chargeHtml = "";
    if (charging) {
      const p = c.charging_power_entity && h.states[c.charging_power_entity] ? this._stateText(c.charging_power_entity) : "";
      const fin = this._chargeEnd();
      chargeHtml = [p ? `${esc(t.charging)} <b>${esc(p)}</b>` : esc(t.charging),
        fin ? `${esc(t.until)} ${this._fmtTime(fin)}` : ""].filter(Boolean).join(" · ");
    } else if (plugged) {
      chargeHtml = esc(this._chargeStatusText() || t.plugged);
    }

    // Kopf: Untertitel und Schloss
    const rangeTxt = hasRange && !this._unknown(c.range_entity) ? this._stateText(c.range_entity) : "";
    const subParts = compact ? [rangeTxt, loc || insideTxt] : [loc, insideTxt];
    // Letzte bekannte Werte: „Stand 14:32“ (bzw. Datum, wenn nicht von heute)
    if (this._staleAt) {
      const d = new Date(this._staleAt);
      const today = d.toDateString() === new Date().toDateString();
      subParts.push(`${t.as_of} ${today ? this._fmtTime(d) : d.toLocaleDateString(this._locale, { day: "numeric", month: "numeric" })}`);
    }
    card.classList.toggle("stale", !!this._staleAt);
    root.querySelector(".subtitle").textContent = subParts.filter(Boolean).join(" · ") || t.parked;
    const end = root.querySelector(".header-end");
    let btnHtml = "";
    if (c.lock_entity && h.states[c.lock_entity]) {
      const locked = h.states[c.lock_entity].state === "locked";
      const unk = this._unknown(c.lock_entity);
      btnHtml = `<button class="hbtn${locked || unk ? "" : " warn"}" data-btn="lock" title="${esc(unk ? this._stateText(c.lock_entity) : locked ? t.locked : t.unlocked)}"><ha-icon icon="${
        unk ? "mdi:lock-question" : locked ? "mdi:lock" : "mdi:lock-open-variant"
      }"></ha-icon></button>`;
    }
    if (end.dataset.sig !== btnHtml) {
      end.dataset.sig = btnHtml;
      end.innerHTML = btnHtml;
    }

    // Vollständig (wie die Geräte-Karte): Reichweite gross links, Akku/Tank gross rechts,
    // darunter klein Kilometerstand bzw. Ladeziel oder Ladeinfo
    const main = root.querySelector(".main");
    main.hidden = compact || (!hasRange && !hasLevel);
    if (!compact) {
      const set = (sel, html) => {
        const el = root.querySelector(sel);
        if (el.innerHTML !== html) el.innerHTML = html;
      };
      root.querySelector(".r-block").hidden = !hasRange;
      root.querySelector(".l-block").hidden = !hasLevel;
      set(".r-label", esc(t.range));
      set(".range", hasRange ? this._valueHtml(c.range_entity, 0) : "");
      set(".r-sub", esc(odoTxt));
      set(".l-label", esc(c.vehicle_type === "combustion" ? t.tank : t.battery));
      set(".level", levelSkel ? `<span class="skel"></span>` : hasLevel ? `${this._fmt(level, 0)} <span class="unit">%</span>` : "");
      set(".l-sub", chargeHtml || (limit != null ? esc(`${t.target} ${this._fmt(limit, 0)} %`) : ""));
      main.classList.toggle("nosub", !odoTxt && !chargeHtml && limit == null);
    }
    // Kompakt: Akku und Ladeinfo bzw. Innentemperatur links neben den Tasten
    const cval = root.querySelector(".c-val");
    cval.hidden = !compact;
    if (compact) cval.innerHTML = [levelHtml, chargeHtml || esc(insideTxt) || esc(odoTxt)].filter(Boolean).join(" · ");

    // Balken: Ladestand mit Markierung für das Ladeziel
    const prog = root.querySelector(".progress");
    prog.hidden = c.show_progress === false || !hasLevel;
    prog.classList.toggle("skel-bar", levelSkel);
    if (levelSkel) root.querySelector(".fill").style.width = "0%";
    if (level != null) {
      const fill = root.querySelector(".fill");
      const w = `${Math.max(0, Math.min(100, level)).toFixed(1)}%`;
      if (!this._animDone && c.animate !== false) {
        fill.style.transition = "none";
        fill.style.width = "0%";
        fill.getBoundingClientRect();
        fill.style.transition = "";
      }
      requestAnimationFrame(() => (fill.style.width = w));
      const lim = root.querySelector(".limit");
      lim.hidden = limit == null || limit >= 100;
      if (limit != null) lim.style.left = `${Math.max(0, Math.min(100, limit))}%`;
      prog.classList.toggle("low", level <= 20);
    }
    this._animDone = true;

    this._renderActionGrid(root.querySelector(".footer"), compact);
  }

  /** Liste der Schnellaktionen */
  get _actions() {
    return this._buttonList;
  }

  /** Kurzer Name: eigener Name, sonst Entitätsname ohne Gerätenamen */
  _shortName(b) {
    if (b.name) return b.name;
    const h = this._hass;
    const st = h.states[b.entity];
    const fn = st?.attributes?.friendly_name || b.entity;
    const reg = h.entities?.[b.entity];
    if (reg?.name) return reg.name;
    const dev = reg?.device_id ? h.devices?.[reg.device_id] : null;
    const dn = dev ? dev.name_by_user || dev.name : "";
    return dn && fn.startsWith(dn + " ") ? fn.slice(dn.length + 1) : fn;
  }

  _renderActionGrid(footer, compact) {
    const c = this._config;
    const h = this._hass;
    const t = this._t;
    const items = [];
    if (c.show_summary !== false) {
      this._actions.forEach((b, i) => {
        const st = h.states[b.entity];
        if (!st) return;
        const s = String(st.state).toLowerCase();
        const domain = b.entity.split(".")[0];
        // Offen/entriegelt bei Klappen und Schlössern als Warnung, sonst „an“ in der Kartenfarbe
        const warn = (domain === "cover" && s !== "closed") || (domain === "lock" && s !== "locked");
        const isClimate = domain === "climate";
        const on = !warn && (isClimate ? !["off", "unavailable", "unknown"].includes(s) : ON_STATES.has(s));
        // Klimaanlage: Zieltemperatur statt Name, wenn eingeschaltet
        const name = this._shortName(b);
        const label = isClimate && on && st.attributes?.temperature != null
          ? `${this._fmt(Number(st.attributes.temperature), 0)} °C` : name;
        items.push({ i, b, st, on, warn, name, label });
      });
    }
    const acts = footer.querySelector(".acts");
    acts.hidden = !items.length;
    footer.hidden = compact ? !items.length && !footer.querySelector(".c-val").innerHTML : !items.length;
    // Stil „Kacheln“ (nur Vollständig): Icon, Name und Zustand wie die Details der Geräte-Karte
    const tiles = !compact && (c.summary_style || DEFAULTS.summary_style) === "tiles";
    acts.classList.toggle("moon-tiles", tiles);
    if (tiles) this._applyTiles(acts);
    else {
      acts.classList.remove("tiles");
      this.shadowRoot.querySelector("ha-card").style.removeProperty("--moon-surface");
    }
    this._tileMode = tiles;
    this.shadowRoot.querySelector("ha-card").classList.toggle("tile-mode", tiles);
    this._actCount = items.length;
    this._updateActCols();
    const sig = JSON.stringify([compact, tiles, items.map((it) => [it.i, it.b, it.on, it.warn, it.label, it.st.attributes?.icon, tiles ? it.st.state : ""])]);
    if (acts.dataset.sig === sig) return;
    acts.dataset.sig = sig;
    acts.innerHTML = items
      .map((it) => {
        const icon = it.b.icon || it.st.attributes?.icon
          ? `<ha-icon icon="${esc(it.b.icon || it.st.attributes.icon)}"></ha-icon>`
          : `<span class="state-ico"></span>`;
        const cls = `${it.on ? " on" : ""}${it.warn ? " warn" : ""}`;
        if (tiles) {
          return tileHtml({
            tag: "button",
            attrs: ` data-qa="${it.i}"`,
            cls: it.warn ? "warn" : it.on ? "on" : "off",
            title: esc(it.name),
            icon,
            value: esc(it.name),
            label: esc(it.label !== it.name ? it.label : this._stateText(it.b.entity)),
          });
        }
        return compact
          ? `<button class="qa${cls}" data-qa="${it.i}" title="${esc(it.label)}">${icon}</button>`
          : `<button class="feat${cls}" data-qa="${it.i}" title="${esc(it.name)}">${icon}<span>${esc(it.label)}</span></button>`;
      })
      .join("");
    // Ohne eigenes Icon: Icon der Entität
    acts.querySelectorAll(".state-ico").forEach((el) => {
      const b = this._actions[Number(el.closest("[data-qa]").dataset.qa)];
      if (customElements.get("ha-state-icon")) {
        const si = document.createElement("ha-state-icon");
        si.hass = h;
        si.stateObj = h.states[b.entity];
        el.replaceWith(si);
      } else {
        el.outerHTML = `<ha-icon icon="mdi:gesture-tap-button"></ha-icon>`;
      }
    });
  }

  /** Spalten der Schnellaktionen: Kacheln nach Breite, Tasten fest (2–5) oder automatisch (max. 3) */
  _updateActCols() {
    const acts = this.shadowRoot?.querySelector(".acts");
    if (!acts) return;
    const c = this._config || {};
    const n = this._actCount || 0;
    const fixed = Math.round(Number(c.summary_columns));
    const cols = this._tileMode
      ? summaryCols(acts.clientWidth || Math.max(0, (this._width || 0) - 24), n, c.summary_columns)
      : fixed >= 2 && fixed <= 5 ? fixed : Math.min(3, Math.max(1, n));
    acts.style.setProperty("--cols", String(cols));
  }

  _onResize() {
    this._updateActCols();
  }

  /** Tippen = Aktion, Gedrückthalten = Detailansicht */
  _attachActionGrid(footer) {
    let timer = null;
    let held = false;
    const target = (ev) => ev.composedPath().find((n) => n.dataset?.qa != null);
    footer.addEventListener("pointerdown", (ev) => {
      const el = target(ev);
      if (!el) return;
      ev.stopPropagation();
      held = false;
      clearTimeout(timer);
      timer = setTimeout(() => {
        held = true;
        this._moreInfo(this._actions[Number(el.dataset.qa)]?.entity);
      }, 500);
    });
    const cancel = () => clearTimeout(timer);
    footer.addEventListener("pointerup", cancel);
    footer.addEventListener("pointerleave", cancel);
    footer.addEventListener("pointercancel", cancel);
    footer.addEventListener("contextmenu", (ev) => target(ev) && ev.preventDefault());
    footer.addEventListener("click", (ev) => {
      const el = target(ev);
      if (!el) return;
      ev.stopPropagation();
      clearTimeout(timer);
      if (held) return void (held = false);
      const b = this._actions[Number(el.dataset.qa)];
      this._quickAction(b);
    });
  }

  /** Schnelltaste: eigene Aktion, sonst passend zur Domain drücken, starten oder schalten */
  _quickAction(b) {
    if (!b || !this._hass) return;
    if (b.tap_action && b.tap_action.action) {
      this.dispatchEvent(
        new CustomEvent("hass-action", {
          bubbles: true,
          composed: true,
          detail: { config: { entity: b.entity, tap_action: b.tap_action }, action: "tap" },
        })
      );
      return;
    }
    const domain = b.entity.split(".")[0];
    const id = { entity_id: b.entity };
    if (domain === "button" || domain === "input_button") this._hass.callService(domain, "press", id);
    else if (domain === "script" || domain === "scene") this._hass.callService(domain, "turn_on", id);
    else if (domain === "lock" || domain === "sensor" || domain === "binary_sensor") this._moreInfo(b.entity);
    else this._hass.callService("homeassistant", "toggle", id);
  }

  _moreInfo(entityId) {
    if (!entityId) return;
    this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId } }));
  }
}

const STYLE = `
  .header-end { display: flex; align-items: center; gap: 8px; flex: none; }
  .header-end:empty { display: none; }
  .hbtn {
    width: 36px; height: 36px; border-radius: 50%; border: none; cursor: pointer; padding: 0;
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 20px;
    color: var(--secondary-text-color);
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    transition: background .2s, color .2s;
  }
  .hbtn.warn { color: var(--warning-color, #ffa600); background: color-mix(in srgb, var(--warning-color, #ffa600) 18%, transparent); }
  .hbtn ha-icon, .hbtn ha-state-icon { display: flex; }
  @media (hover: hover) { .hbtn:hover { background: color-mix(in srgb, var(--primary-text-color) 12%, transparent); } }
  [hidden] { display: none !important; }
  b { color: var(--primary-text-color); font-weight: var(--ha-font-weight-medium, 500); }

  /* Vollständig: Kennzahlen wie die Geräte-Karte – Label, grosser Wert, darunter klein Zusatzinfo */
  .values { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-top: 16px; }
  .val-block { min-width: 0; }
  .val-block.right { text-align: right; margin-left: auto; }
  .kpi-value {
    font-size: var(--ha-font-size-3xl, 28px); font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.2; color: var(--primary-text-color); white-space: nowrap; font-variant-numeric: tabular-nums;
  }
  .kpi-value .unit { font-size: var(--ha-font-size-m, 14px); }
  .sub {
    font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); margin-top: 2px; min-height: 1.2em;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .sub b { font-weight: var(--ha-font-weight-medium, 500); }
  .values.nosub .sub { display: none; }

  /* Balken (dünn) mit Ladeziel */
  .progress {
    position: relative; height: 8px; margin-top: 14px; border-radius: var(--ha-border-radius-pill, 9999px);
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent); flex: none;
  }
  ha-card.st-compact .progress { margin-top: 0; }
  .fill {
    height: 100%; width: 0; border-radius: inherit; position: relative; overflow: hidden;
    background: var(--moon-color); transition: width .9s cubic-bezier(.2, .8, .2, 1);
  }
  .progress.low .fill { background: var(--error-color, #db4437); }
  /* ---------- Laden: Ladefarbe (Standard grün) übersteuert alle anderen Farben ---------- */
  ha-card.charging { --moon-color: var(--moon-charge, var(--green-color, #4caf50)) !important; }
  ha-card.charging .progress.low .fill { background: var(--moon-color); }
  /* Balken: Energie fliesst als Streifen nach rechts, die Spitze leuchtet */
  ha-card.charging .fill {
    overflow: visible;
    background:
      repeating-linear-gradient(-45deg, transparent 0 6px, rgba(255, 255, 255, .28) 6px 12px) 0 0 / 17px 100%,
      var(--moon-color);
    animation: moon-flow .9s linear infinite;
    box-shadow: 0 0 8px color-mix(in srgb, var(--moon-color) 55%, transparent);
  }
  ha-card.charging .fill::after {
    content: ""; position: absolute; right: -3px; top: 50%; width: 10px; height: 10px; margin-top: -5px; border-radius: 50%;
    background: var(--moon-color); box-shadow: 0 0 0 0 color-mix(in srgb, var(--moon-color) 60%, transparent);
    animation: moon-tip 1.6s ease-out infinite;
  }
  @keyframes moon-flow { to { background-position: 17px 0, 0 0; } }
  @keyframes moon-tip { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--moon-color) 60%, transparent); } 100% { box-shadow: 0 0 0 8px transparent; } }
  /* Kopf-Icon: Puls-Ring und Blitz-Plakette */
  ha-card.charging .icon-wrap { animation: moon-ring 2s ease-out infinite; }
  @keyframes moon-ring {
    0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--moon-color) 55%, transparent); }
    100% { box-shadow: 0 0 0 10px transparent; }
  }
  ha-card.charging .icon-wrap::after {
    content: ""; position: absolute; right: -4px; bottom: -4px; width: 18px; height: 18px; border-radius: 50%; pointer-events: none;
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath fill='white' d='M11 15H6l7-14v8h5l-7 14v-8z'/%3E%3C/svg%3E") center / 12px no-repeat, var(--moon-color);
    box-shadow: 0 0 0 2px var(--card-background-color, var(--ha-card-background, #fff));
    animation: moon-bolt 1.6s ease-in-out infinite;
  }
  @keyframes moon-bolt { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.15); } }
  ha-card.charging.still *, ha-card.charging.still *::after { animation: none !important; }
  @media (prefers-reduced-motion: reduce) { ha-card.charging *, ha-card.charging *::after { animation: none !important; } }
  /* Unbekannt ohne früheren Wert: Platzhalter, der sanft schimmert */
  .skel {
    display: inline-block; width: 3.4em; height: .78em; vertical-align: middle; border-radius: 6px;
    background: linear-gradient(90deg,
      color-mix(in srgb, var(--primary-text-color) 7%, transparent) 25%,
      color-mix(in srgb, var(--primary-text-color) 15%, transparent) 50%,
      color-mix(in srgb, var(--primary-text-color) 7%, transparent) 75%) 0 0 / 200% 100%;
    animation: moon-skel 1.4s ease-in-out infinite;
  }
  .skel.sm { width: 2.6em; height: .9em; }
  .progress.skel-bar { background: linear-gradient(90deg,
      color-mix(in srgb, var(--primary-text-color) 6%, transparent) 25%,
      color-mix(in srgb, var(--primary-text-color) 13%, transparent) 50%,
      color-mix(in srgb, var(--primary-text-color) 6%, transparent) 75%) 0 0 / 200% 100%;
    animation: moon-skel 1.4s ease-in-out infinite; }
  .progress.skel-bar .limit { display: none; }
  @keyframes moon-skel { from { background-position: 100% 0; } to { background-position: -100% 0; } }
  ha-card.still .skel, ha-card.still .skel-bar { animation: none; }
  @media (prefers-reduced-motion: reduce) { .skel, .skel-bar { animation: none; } }
  /* Letzte bekannte Werte: leicht zurückgenommen */
  ha-card.stale .kpi-value, ha-card.stale .c-val, ha-card.stale .progress { opacity: .62; }
  .limit {
    position: absolute; top: -3px; bottom: -3px; width: 2px; margin-left: -1px; border-radius: 1px;
    background: var(--primary-text-color); opacity: .45;
  }

  /* Ist die Karte höher als der Inhalt, bleiben die Schnellaktionen unten */
  .spacer { flex: 1 0 0; }
  /* Kacheln: übriger Platz verteilt sich über und unter den Kacheln (wie die Geräte-Karte) */
  .spacer.end { display: none; }
  ha-card.tile-mode .spacer.end { display: block; }
  ha-card > .spacer:has(+ .footer) { margin-bottom: 12px; }
  ha-card.st-compact > .spacer:has(+ .footer) { margin-bottom: 10px; }
  .footer { display: flex; align-items: center; gap: 8px; margin-top: 12px; padding: 0; background: none !important; border-radius: 0; }

  /* Vollständig: flache Tasten wie die Kachel-Features in HA */
  ha-card.st-full .acts { flex: 1; display: grid; grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr)); gap: 8px; }
  .feat {
    height: 42px; min-width: 0; border: none; margin: 0; padding: 0 8px; cursor: pointer; font: inherit; line-height: 1;
    border-radius: var(--feature-border-radius, 12px);
    display: flex; align-items: center; justify-content: center; gap: 6px;
    font-size: var(--ha-font-size-s, 12px); color: var(--primary-text-color); --mdc-icon-size: 20px;
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    transition: background .2s, color .2s;
    -webkit-tap-highlight-color: transparent; user-select: none;
  }
  .feat span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Icon exakt mittig (ha-icon hat sonst eine Grundlinie und sitzt zu hoch) */
  .feat ha-icon, .feat ha-state-icon {
    display: flex; align-items: center; justify-content: center; flex: none;
    width: var(--mdc-icon-size); height: var(--mdc-icon-size); line-height: 0;
  }
  .qa ha-icon, .qa ha-state-icon, .hbtn ha-icon {
    display: flex; align-items: center; justify-content: center; line-height: 0;
  }

  /* Kompakt: Akku/Ladeinfo links, runde Icon-Tasten rechts */
  .c-val {
    flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: var(--ha-font-size-s, 13px); color: var(--secondary-text-color);
  }
  .c-val b:first-child { font-size: var(--ha-font-size-l, 16px); }
  /* Nur ganze Tasten: was nicht in die Zeile passt, rutscht in eine unsichtbare zweite Zeile */
  ha-card.st-compact .acts {
    display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; margin-left: auto;
    height: 36px; overflow: hidden; max-width: 65%;
  }
  .qa {
    width: 36px; height: 36px; flex: none; border: none; margin: 0; padding: 0; cursor: pointer;
    border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 22px;
    color: var(--primary-text-color); background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    transition: background .2s, color .2s, transform .15s;
    -webkit-tap-highlight-color: transparent; user-select: none;
  }
  .qa ha-icon, .qa ha-state-icon { display: flex; }

  /* Zustände und Hover wie in HA */
  .feat.on, .qa.on { color: var(--moon-color); background: color-mix(in srgb, var(--moon-color) 18%, transparent); }
  .feat.warn, .qa.warn { color: var(--warning-color, #ffa600); background: color-mix(in srgb, var(--warning-color, #ffa600) 18%, transparent); }
  @media (hover: hover) {
    .feat:hover, .qa:hover { background: color-mix(in srgb, var(--primary-text-color) 12%, transparent); }
    .feat.on:hover, .qa.on:hover { background: color-mix(in srgb, var(--moon-color) 28%, transparent); }
    .feat.warn:hover, .qa.warn:hover { background: color-mix(in srgb, var(--warning-color, #ffa600) 28%, transparent); }
  }
  .feat:active, .qa:active { transform: scale(.96); }
  .feat:focus-visible, .qa:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  /* Stil „Kacheln“: Raster und Kacheln aus TILE_STYLE (gleich wie Geräte-Karte) */
  ha-card.st-full .acts.moon-tiles { align-content: stretch; }
${TILE_STYLE}
`;

/* ---------------- Editor ---------------- */

class HaMoonVehicleCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      buttons: {
        title: "Schnellaktionen",
        subTitle: "Schnellaktion bearbeiten",
        addLabel: "Schnellaktion hinzufügen (z.B. Wächter, Kofferraum, Entfrosten)",
        newItem: (entity) => ({ entity }),
        labels: {
          entity: "Entität",
          name: "Name (leer = Name der Entität)",
          icon: "Icon (leer = Icon der Entität)",
          tap_action: "Aktion (leer = schalten bzw. drücken)",
        },
        itemSchema: () => [
          { name: "entity", required: true, selector: { entity: {} } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "name", selector: { text: {} } },
              { name: "icon", selector: { icon: {} } },
            ],
          },
          { name: "tap_action", selector: { ui_action: { default_action: "toggle" } } },
        ],
      },
    };
  }

  get _defaults() {
    return { ...DEFAULTS };
  }

  get _labels() {
    return {
      title: "Titel (leer = Gerätename)",
      icon: "Icon (leer = Fahrzeug)",
      vehicle_type: "Antrieb",
      battery_entity: "Ladestand / Tankfüllung (%)",
      range_entity: "Reichweite",
      charge_limit_entity: "Ladeziel (%)",
      charging_entity: "Ladezustand",
      charging_power_entity: "Ladeleistung",
      charging_color: "Farbe beim Laden (übersteuert alle anderen)",
      charge_end_entity: "Ladeende (Zeit oder Restdauer)",
      plugged_entity: "Ladekabel angeschlossen",
      style: "Stil",
      lock_entity: "Schloss (Taste oben rechts)",
      show_summary: "Schnellaktionen anzeigen",
      summary_columns: "Schnellaktionen nebeneinander",
      summary_style: "Stil der Schnellaktionen",
      location_entity: "Standort (Untertitel)",
      temperature_entity: "Innentemperatur (Untertitel)",
      odometer_entity: "Kilometerstand",
      show_progress: "Ladestand-Balken anzeigen",
      last_known: "Letzte bekannte Werte statt „unbekannt“",
    };
  }

  get _helpers() {
    return {
      charging_entity:
        "Sensor mit Ladestatus (z.B. charging, complete, disconnected) oder binärer Sensor. Leer = Ladeleistung > 0.",
      plugged_entity: "Leer = aus dem Ladestatus (alles ausser „disconnected“ gilt als angeschlossen).",
      lock_entity: "Die Taste öffnet die Detailansicht – entriegelt wird dort bewusst.",
      summary_columns: "Nur Stil „Vollständig“. Weitere Schnellaktionen rutschen in die nächste Zeile.",
      summary_style: "Nur Stil „Vollständig“. Schlicht: Tasten mit Namen. Kacheln: Icon, Name und Zustand, leicht schattiert.",
      style: "Vollständig: Reichweite gross, Tasten mit Namen (3 Zeilen). Kompakt: alles in 2 Zeilen, Tasten nur mit Icon.",
      show_summary: "Tippen = schalten bzw. drücken, Gedrückthalten = Detailansicht.",
      temperature_entity: "Leer = aktuelle Temperatur einer Klimaanlage in den Schnellaktionen.",
    };
  }

  _schema() {
    const ent = (domain) => ({ entity: domain ? { domain } : {} });
    return [
      {
        type: "grid",
        name: "",
        schema: [
          { name: "title", selector: { text: {} } },
          {
            name: "vehicle_type",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "electric", label: "Elektro" },
                  { value: "combustion", label: "Verbrenner" },
                ],
              },
            },
          },
        ],
      },
      {
        name: "style",
        selector: {
          select: {
            mode: "box",
            options: [
              { value: "full", label: "Vollständig" },
              { value: "compact", label: "Kompakt" },
            ],
          },
        },
      },
      {
        type: "expandable",
        name: "",
        title: "Reichweite & Akku",
        icon: "mdi:battery-high",
        schema: [
          { name: "range_entity", selector: ent("sensor") },
          { name: "battery_entity", selector: ent("sensor") },
          { name: "charge_limit_entity", selector: ent(["number", "sensor", "input_number"]) },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Laden",
        icon: "mdi:ev-station",
        schema: [
          { name: "charging_entity", selector: ent(["sensor", "binary_sensor", "switch"]) },
          { name: "charging_power_entity", selector: ent("sensor") },
          { name: "charge_end_entity", selector: ent("sensor") },
          { name: "plugged_entity", selector: ent("binary_sensor") },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Weitere Werte",
        icon: "mdi:car-info",
        schema: [
          { name: "location_entity", selector: ent(["device_tracker", "sensor", "person"]) },
          { name: "temperature_entity", selector: ent("sensor") },
          { name: "odometer_entity", selector: ent("sensor") },
          { name: "lock_entity", selector: ent("lock") },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Schnellaktionen",
        icon: "mdi:gesture-tap-button",
        schema: [
          { name: "show_summary", selector: { boolean: {} } },
          ...summaryStyleSchema(),
        ],
      },
      { type: "moon_list", name: "buttons" },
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
              { name: "color", selector: { ui_color: { default_color: "green" } } },
              { name: "charging_color", selector: { ui_color: { default_color: "green" } } },
              { name: "show_progress", selector: { boolean: {} } },
              { name: "animate", selector: { boolean: {} } },
              { name: "last_known", selector: { boolean: {} } },
            ],
          },
        ],
      },
      interactionsSchema(),
    ];
  }
}

customElements.define("ha-moon-vehicle-card", HaMoonVehicleCard);
customElements.define("ha-moon-vehicle-card-editor", HaMoonVehicleCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-vehicle-card",
  name: "Moon Vehicle (Fahrzeug)",
  description: "Fahrzeug mit Reichweite, Akku/Tank, Laden, Schloss und Schnellaktionen",
  preview: true,
});

console.info(`%c HA-MOON-VEHICLE-CARD %c v${VERSION} `, "background:#4caf50;color:#fff", "");
