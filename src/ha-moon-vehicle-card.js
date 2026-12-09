/**
 * HA Moon Vehicle Card
 * Fahrzeug (Elektro oder Verbrenner): Reichweite, Akku/Tank mit Ladeziel, Laden, Klima, Schloss,
 * Hinweise als Chips und eine Zusammenfassung (Kilometerstand, Innentemperatur, Standort).
 *
 * type: custom:ha-moon-vehicle-card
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
 * buttons:                                  # Schnelltasten im Kopf (Standard: schalten bzw. drücken)
 *   - entity: switch.auto_waechter_modus
 *     icon: mdi:cctv
 *   - entity: button.auto_entfrosten
 *     icon: mdi:car-defrost-front
 * entities:                                 # weitere Hinweise (binäre Sensoren nur wenn „an“)
 *   - entity: binary_sensor.auto_fenster
 *     name: Fenster offen
 */

import {
  VERSION, HEADER_HTML, MoonCardBase, MoonEditorBase, interactionsSchema,
} from "./ha-moon-common.js";

const DEFAULTS = {
  vehicle_type: "electric",
  color: "green",
  show_progress: true,
  show_summary: true,
  summary_columns: "auto",
  animate: true,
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
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!old || this._watched.some((e) => old.states[e] !== hass.states[e])) this._render();
  }

  connectedCallback() {
    super.connectedCallback();
    this._timer = setInterval(() => this._render(), TICK_MS);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._timer);
  }

  getCardSize() {
    return 5;
  }

  getGridOptions() {
    return { columns: 6, rows: this._gridRows(6), min_columns: 4, min_rows: 2 };
  }

  get _buttonList() {
    return (this._config?.buttons || []).map((e) => (typeof e === "string" ? { entity: e } : e)).filter((e) => e?.entity);
  }

  get _chipList() {
    return (this._config?.entities || []).map((e) => (typeof e === "string" ? { entity: e } : e)).filter((e) => e?.entity);
  }

  get _watched() {
    const c = this._config || {};
    return [
      c.battery_entity, c.range_entity, c.charge_limit_entity, c.charging_entity, c.charging_power_entity,
      c.charge_end_entity, c.plugged_entity, c.lock_entity, c.climate_entity, c.odometer_entity,
      c.temperature_entity, c.location_entity, ...this._chipList.map((r) => r.entity),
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
    if (v == null) return esc(this._stateText(entity) || "–");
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
      <div class="values">
        <div class="val-block range-block">
          <div class="stat-label range-label"></div>
          <div class="kpi-value range"></div>
          <div class="sub range-sub"></div>
        </div>
        <div class="val-block right level-block">
          <div class="stat-label level-label"></div>
          <div class="kpi-value level"></div>
          <div class="sub level-sub"></div>
        </div>
      </div>
      <div class="progress"><div class="fill"></div><div class="limit"></div></div>
      <div class="chips"></div>
      <div class="spacer"></div>
      <div class="footer"></div>`
    );
    const root = this.shadowRoot;
    if (created) {
      // Schloss im Kopf öffnet die Detailansicht (Entriegeln nur bewusst)
      root.querySelector(".header-end").addEventListener("click", (ev) => {
        if (!ev.composedPath().some((el) => el.dataset?.btn === "lock")) return;
        ev.stopPropagation();
        this._moreInfo(this._config.lock_entity);
      });
      root.querySelector(".chips").addEventListener("click", (ev) => {
        const el = ev.composedPath().find((n) => n.dataset?.entity);
        if (!el) return;
        ev.stopPropagation();
        this._moreInfo(el.dataset.entity);
      });
      this._attachActionGrid(root.querySelector(".footer"));
    }
    this._applyCommon();
    if (!this._hass) return;
    const h = this._hass;
    const card = root.querySelector("ha-card");
    const charging = this._isCharging();
    const plugged = this._isPlugged();
    card.classList.toggle("charging", charging);
    // Innentemperatur-Ersatz: Klimaanlage (alte Option climate_entity oder in den Schnellaktionen)
    const clId = c.climate_entity || this._buttonList.find((b) => b.entity?.startsWith("climate."))?.entity;
    const cl = clId && h.states[clId];

    // Untertitel: Standort · Innentemperatur
    const parts = [];
    if (c.location_entity && h.states[c.location_entity]) parts.push(this._stateText(c.location_entity));
    let inside = null;
    if (c.temperature_entity && h.states[c.temperature_entity]) {
      const v = num(h.states[c.temperature_entity]);
      inside = v != null ? `${this._fmt(v, 1)} ${h.states[c.temperature_entity].attributes?.unit_of_measurement || "°C"}` : null;
    } else if (cl && cl.attributes?.current_temperature != null) {
      inside = `${this._fmt(Number(cl.attributes.current_temperature), 1)} °C`;
    }
    if (inside) parts.push(`${inside} ${t.inside_short}`);
    if (!parts.length) parts.push(t.parked);
    root.querySelector(".subtitle").textContent = parts.join(" · ");

    // Kopf: nur das Schloss
    const end = root.querySelector(".header-end");
    let btnHtml = "";
    if (c.lock_entity && h.states[c.lock_entity]) {
      const locked = h.states[c.lock_entity].state === "locked";
      btnHtml = `<button class="hbtn${locked ? " on" : " warn"}" data-btn="lock" title="${esc(t.lock)}"><ha-icon icon="${
        locked ? "mdi:lock" : "mdi:lock-open-variant"
      }"></ha-icon></button>`;
    }
    if (end.dataset.sig !== btnHtml) {
      end.dataset.sig = btnHtml;
      end.innerHTML = btnHtml;
    }

    // Kennzahlen: Reichweite (mit Laden) links, Akku/Tank (Ziel · Km-Stand) rechts
    const level = num(h.states[c.battery_entity]);
    const limit = num(h.states[c.charge_limit_entity]);
    const hasRange = !!(c.range_entity && h.states[c.range_entity]);
    const hasLevel = level != null;
    root.querySelector(".values").hidden = !hasRange && !hasLevel;
    root.querySelector(".range-block").hidden = !hasRange;
    root.querySelector(".level-block").hidden = !hasLevel;
    root.querySelector(".range-label").textContent = t.range;
    if (hasRange) root.querySelector(".range").innerHTML = this._valueHtml(c.range_entity, 0);
    let rangeSub = "";
    if (charging) {
      const p = c.charging_power_entity && h.states[c.charging_power_entity] ? this._valueHtml(c.charging_power_entity) : "";
      const fin = this._chargeEnd();
      rangeSub = [p ? `${esc(t.charging)} <b>${p.replace(/<span class="unit">|<\/span>/g, "")}</b>` : esc(t.charging),
        fin ? `${esc(t.done_at)} ${this._fmtTime(fin)}` : ""].filter(Boolean).join(" · ");
    } else if (plugged && this._chargeStatusText()) {
      rangeSub = esc(this._chargeStatusText());
    }
    root.querySelector(".range-sub").innerHTML = rangeSub;
    root.querySelector(".level-label").textContent = this._type === "electric" ? t.battery : t.tank;
    if (hasLevel) root.querySelector(".level").innerHTML = `${this._fmt(level, 0)} <span class="unit">%</span>`;
    const levelSub = [];
    if (limit != null) levelSub.push(`${t.target} ${this._fmt(limit, 0)} %`);
    if (c.odometer_entity && h.states[c.odometer_entity]) {
      const o = num(h.states[c.odometer_entity]);
      if (o != null) levelSub.push(`${this._fmt(o, 0)} ${h.states[c.odometer_entity].attributes?.unit_of_measurement || "km"}`);
    }
    root.querySelector(".level-sub").textContent = levelSub.join(" · ");

    // Balken: Ladestand mit Markierung für das Ladeziel
    const prog = root.querySelector(".progress");
    prog.hidden = c.show_progress === false || !hasLevel;
    if (hasLevel) {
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

    // Chips: angeschlossen und eigene Hinweise
    const chips = [];
    if (plugged) {
      chips.push({ entity: c.plugged_entity || c.charging_entity, icon: "mdi:power-plug", text: t.plugged, cls: "on" });
    }
    for (const r of this._chipList) {
      const st = h.states[r.entity];
      if (!st) continue;
      const name = r.name || st.attributes?.friendly_name || r.entity;
      if (r.entity.startsWith("binary_sensor.")) {
        if (st.state === "on") chips.push({ entity: r.entity, icon: r.icon || "mdi:alert-circle-outline", text: name, cls: "warn" });
      } else {
        chips.push({ entity: r.entity, icon: r.icon || "mdi:information-outline", text: `${name} ${this._stateText(r.entity)}` });
      }
    }
    const chipsEl = root.querySelector(".chips");
    chipsEl.hidden = !chips.length;
    const chipHtml = chips
      .map(
        (ch) =>
          `<span class="chip${ch.cls ? ` ${ch.cls}` : ""}" data-entity="${esc(ch.entity)}"><ha-icon icon="${esc(ch.icon)}"></ha-icon>${esc(ch.text)}</span>`
      )
      .join("");
    if (chipsEl.innerHTML !== chipHtml) chipsEl.innerHTML = chipHtml;

    // Zusammenfassung: Schnellaktionen als Raster (Klima zuerst)
    this._renderActionGrid(root.querySelector(".footer"));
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

  _renderActionGrid(footer) {
    const c = this._config;
    const h = this._hass;
    const t = this._t;
    const items = [];
    this._actions.forEach((b, i) => {
      const st = h.states[b.entity];
      if (!st) return;
      const s = String(st.state).toLowerCase();
      const domain = b.entity.split(".")[0];
      // Offen/entriegelt bei Klappen und Schlössern als Warnung, sonst „an“ in der Kartenfarbe
      const warn = (domain === "cover" && s !== "closed") || (domain === "lock" && s !== "locked");
      const isClimate = domain === "climate";
      const on = !warn && (isClimate ? !["off", "unavailable", "unknown"].includes(s) : ON_STATES.has(s));
      // Wert wie in den anderen Zusammenfassungen: Zieltemperatur, Zustand oder „Auslösen“
      let small;
      if (isClimate && on && st.attributes?.temperature != null) small = `${this._fmt(Number(st.attributes.temperature), 0)} °C`;
      else if (["button", "input_button", "script", "scene"].includes(domain)) small = t.run;
      else {
        small = this._stateText(b.entity);
        // Ohne Übersetzung von HA: gängige Zustände selbst übersetzen
        if (small === st.state) small = (RAW_TEXT[this._lang] || RAW_TEXT.en)[s] || small;
      }
      items.push({ i, b, st, on, warn, small, name: this._shortName(b) });
    });
    footer.hidden = c.show_summary === false || !items.length;
    // Spalten: fest (2–5) oder automatisch alle in einer Zeile (max. 5)
    const fixed = Math.round(Number(c.summary_columns));
    const cols = fixed >= 2 && fixed <= 5 ? fixed : Math.min(5, Math.max(1, items.length));
    footer.style.setProperty("--cols", String(cols));
    const sig = JSON.stringify(items.map((it) => [it.i, it.b, it.on, it.warn, it.small, it.name, it.st.attributes?.icon]));
    if (footer.dataset.sig === sig) return;
    footer.dataset.sig = sig;
    footer.innerHTML = `<div class="qa-grid">${items
      .map(
        (it) => `
        <button class="qa${it.on ? " on" : ""}${it.warn ? " warn" : ""}" data-qa="${it.i}" title="${esc(it.name)}">
          <span class="qa-b">${
            it.b.icon || it.st.attributes?.icon
              ? `<ha-icon icon="${esc(it.b.icon || it.st.attributes.icon)}"></ha-icon>`
              : `<span class="state-ico"></span>`
          }</span>
          <span class="qa-n">${esc(it.b.entity.startsWith("climate.") ? it.small : it.name)}</span>
        </button>`
      )
      .join("")}</div>`;
    // Ohne eigenes Icon: Icon der Entität
    footer.querySelectorAll(".state-ico").forEach((el) => {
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
  .header-end { display: flex; align-items: center; gap: 8px; }
  .header-end:empty { display: none; }
  .hbtn {
    width: 36px; height: 36px; border-radius: 50%; border: none; cursor: pointer; padding: 0;
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 20px;
    color: var(--secondary-text-color);
    background: color-mix(in srgb, var(--secondary-text-color) 12%, transparent);
    transition: background .2s, color .2s;
  }
  .hbtn.on { color: var(--moon-color); background: color-mix(in srgb, var(--moon-color) 20%, transparent); }
  .hbtn.warn { color: var(--warning-color, #ffa600); background: color-mix(in srgb, var(--warning-color, #ffa600) 18%, transparent); }
  .hbtn ha-icon, .hbtn ha-state-icon { display: flex; }
  .header-end { flex: none; }
  .values[hidden], .val-block[hidden], .progress[hidden], .chips[hidden], .limit[hidden] { display: none; }
  .values { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-top: 16px; }
  .val-block { min-width: 0; }
  .val-block.right { text-align: right; margin-left: auto; }
  .kpi-value {
    font-size: var(--ha-font-size-3xl, 28px); font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.2; color: var(--primary-text-color); white-space: nowrap; font-variant-numeric: tabular-nums;
  }
  .kpi-value .unit { font-size: var(--ha-font-size-m, 14px); }
  .sub { font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); margin-top: 2px; min-height: 1.2em; }
  .progress {
    position: relative; height: 8px; margin-top: 14px; border-radius: var(--ha-border-radius-pill, 9999px);
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
  }
  .fill {
    height: 100%; width: 0; border-radius: inherit; position: relative; overflow: hidden;
    background: var(--moon-color); transition: width .9s cubic-bezier(.2, .8, .2, 1);
  }
  .progress.low .fill { background: var(--error-color, #db4437); }
  /* Beim Laden: dezenter Glanz */
  ha-card.charging .fill::after {
    content: ""; position: absolute; inset: 0;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent);
    transform: translateX(-100%); animation: moon-shine 2.2s ease-in-out infinite;
  }
  @keyframes moon-shine { to { transform: translateX(100%); } }
  @media (prefers-reduced-motion: reduce) { ha-card.charging .fill::after { animation: none; } }
  .limit {
    position: absolute; top: -3px; bottom: -3px; width: 2px; margin-left: -1px; border-radius: 1px;
    background: var(--primary-text-color); opacity: .45;
  }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
  .chip {
    display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px 4px 8px; cursor: pointer;
    border-radius: var(--ha-border-radius-pill, 9999px); --mdc-icon-size: 16px;
    font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-medium, 500);
    color: var(--primary-text-color); background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
  }
  .chip ha-icon { display: flex; color: var(--secondary-text-color); }
  .chip.on { background: color-mix(in srgb, var(--moon-color) 16%, transparent); }
  .chip.on ha-icon { color: var(--moon-color); }
  .chip.warn { background: color-mix(in srgb, var(--warning-color, #ffa600) 18%, transparent); }
  .chip.warn ha-icon { color: var(--warning-color, #ffa600); }
  /* Ist die Karte höher als der Inhalt (Raster), steht die Zusammenfassung unten */
  .spacer { flex: 1 0 0; }
  .sub b { color: var(--primary-text-color); font-weight: var(--ha-font-weight-medium, 500); }
  /* Schnellaktionen: runde Tasten ohne Hintergrund, Name darunter (Klima: Aus bzw. Zieltemperatur) */
  .footer { display: block; padding: 4px 0 0; background: none !important; }
  .qa-grid { display: grid; grid-template-columns: repeat(var(--cols, 5), minmax(0, 1fr)); gap: 12px 4px; }
  .qa {
    display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0;
    border: none; background: none; padding: 0; margin: 0; cursor: pointer; font: inherit; color: inherit;
    -webkit-tap-highlight-color: transparent; user-select: none;
  }
  .qa-b {
    width: 48px; height: 48px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
    --mdc-icon-size: 22px; color: var(--primary-text-color);
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    transition: background .2s, color .2s, transform .15s, box-shadow .2s;
  }
  /* Hover (nur mit Maus): Kreis etwas kräftiger, leicht angehoben */
  @media (hover: hover) {
    .qa:hover .qa-b {
      background: color-mix(in srgb, var(--primary-text-color) 11%, transparent);
      transform: translateY(-2px);
      box-shadow: 0 4px 10px color-mix(in srgb, var(--primary-text-color) 12%, transparent);
    }
    .qa.on:hover .qa-b { background: color-mix(in srgb, var(--moon-color) 28%, transparent); }
    .qa.warn:hover .qa-b { background: color-mix(in srgb, var(--warning-color, #ffa600) 28%, transparent); }
    .qa:hover .qa-n { color: var(--primary-text-color); }
  }
  .qa:active .qa-b { transform: scale(.94); box-shadow: none; }
  .qa:focus-visible { outline: none; }
  .qa:focus-visible .qa-b { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .qa.on .qa-b { color: var(--moon-color); background: color-mix(in srgb, var(--moon-color) 18%, transparent); }
  .qa.warn .qa-b { color: var(--warning-color, #ffa600); background: color-mix(in srgb, var(--warning-color, #ffa600) 18%, transparent); }
  .qa-b ha-icon, .qa-b ha-state-icon { display: flex; }
  .qa-n {
    max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; transition: color .2s;
    font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color);
  }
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
      entities: {
        title: "Hinweise",
        subTitle: "Hinweis bearbeiten",
        addLabel: "Hinweis hinzufügen (z.B. Fenster offen)",
        newItem: (entity) => ({ entity }),
        labels: { entity: "Entität", name: "Name (leer = Name der Entität)", icon: "Icon" },
        itemSchema: () => [
          { name: "entity", required: true, selector: { entity: {} } },
          { name: "name", selector: { text: {} } },
          { name: "icon", selector: { icon: {} } },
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
      charge_end_entity: "Ladeende (Zeit oder Restdauer)",
      plugged_entity: "Ladekabel angeschlossen",
      lock_entity: "Schloss (Taste oben rechts)",
      show_summary: "Schnellaktionen anzeigen",
      summary_columns: "Schnellaktionen nebeneinander",
      location_entity: "Standort (Untertitel)",
      temperature_entity: "Innentemperatur (Untertitel)",
      odometer_entity: "Kilometerstand (unter Akku)",
      show_progress: "Ladestand-Balken anzeigen",
    };
  }

  get _helpers() {
    return {
      charging_entity:
        "Sensor mit Ladestatus (z.B. charging, complete, disconnected) oder binärer Sensor. Leer = Ladeleistung > 0.",
      plugged_entity: "Leer = aus dem Ladestatus (alles ausser „disconnected“ gilt als angeschlossen).",
      lock_entity: "Die Taste öffnet die Detailansicht – entriegelt wird dort bewusst.",
      summary_columns: "Weitere Schnellaktionen rutschen in die nächste Zeile.",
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
      { type: "moon_list", name: "entities" },
      {
        type: "expandable",
        name: "",
        title: "Schnellaktionen",
        icon: "mdi:gesture-tap-button",
        schema: [
          { name: "show_summary", selector: { boolean: {} } },
          {
            name: "summary_columns",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "auto", label: "Automatisch (alle in einer Zeile, max. 5)" },
                  ...["2", "3", "4", "5"].map((v) => ({ value: v, label: v })),
                ],
              },
            },
          },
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
              { name: "show_progress", selector: { boolean: {} } },
              { name: "animate", selector: { boolean: {} } },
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
  description: "Fahrzeug mit Reichweite, Akku/Tank, Laden, Klima, Schloss und Hinweisen",
  preview: true,
});

console.info(`%c HA-MOON-VEHICLE-CARD %c v${VERSION} `, "background:#4caf50;color:#fff", "");
