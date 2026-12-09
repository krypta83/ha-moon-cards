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
 * climate_entity: climate.auto              # oder switch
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
  VERSION, HEADER_HTML, MoonCardBase, MoonEditorBase, interactionsSchema, summaryColorSchema, statHtml,
} from "./ha-moon-common.js?v=1.13.1";

const DEFAULTS = {
  vehicle_type: "electric",
  color: "green",
  show_progress: true,
  show_summary: true,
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
    climate: "Klima",
    odometer: "Km-Stand",
    inside: "Innen",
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
    climate: "Climate",
    odometer: "Odometer",
    inside: "Inside",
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
// Zustände, in denen eine Schnelltaste als „an“ gilt
const ON_STATES = new Set(["on", "open", "heat", "cool", "heat_cool", "auto", "dry", "fan_only", "active", "armed_away", "armed_home"]);
const TICK_MS = 60 * 1000;

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const num = (st) => {
  const v = parseFloat(st?.state);
  return Number.isFinite(v) ? v : null;
};

class HaMoonVehicleCard extends MoonCardBase {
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
    return { columns: 6, rows: "auto", min_columns: 4, min_rows: 3 };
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
      <div class="footer"></div>`
    );
    const root = this.shadowRoot;
    if (created) {
      // Tasten im Kopf: Klima schaltet, Schloss öffnet die Detailansicht (Entriegeln nur bewusst)
      root.querySelector(".header-end").addEventListener("click", (ev) => {
        const btn = ev.composedPath().find((el) => el.dataset?.btn);
        if (!btn) return;
        ev.stopPropagation();
        const cfg = this._config;
        if (btn.dataset.btn === "climate") {
          this._hass?.callService("homeassistant", "toggle", { entity_id: cfg.climate_entity });
        } else if (btn.dataset.btn === "lock") {
          this._moreInfo(cfg.lock_entity);
        } else {
          this._quickAction(this._buttonList[Number(btn.dataset.btn.slice(1))]);
        }
      });
      for (const sel of [".footer", ".chips"]) {
        root.querySelector(sel).addEventListener("click", (ev) => {
          const el = ev.composedPath().find((n) => n.dataset?.entity);
          if (!el) return;
          ev.stopPropagation();
          this._moreInfo(el.dataset.entity);
        });
      }
    }
    this._applyCommon();
    if (!this._hass) return;
    const h = this._hass;
    const card = root.querySelector("ha-card");
    const charging = this._isCharging();
    card.classList.toggle("charging", charging);

    // Untertitel: Laden bzw. Standort
    const parts = [];
    const plugged = this._isPlugged();
    if (charging) {
      const p = c.charging_power_entity && h.states[c.charging_power_entity] ? this._stateText(c.charging_power_entity) : "";
      parts.push(p ? `${t.charging} · ${p}` : t.charging);
    } else if (plugged && this._chargeStatusText()) {
      // z.B. „Geladen“ oder „Gestoppt“, solange das Kabel steckt
      parts.push(this._chargeStatusText());
    }
    if (c.location_entity && h.states[c.location_entity]) parts.push(this._stateText(c.location_entity));
    if (!parts.length) parts.push(t.parked);
    root.querySelector(".subtitle").textContent = parts.join(" · ");

    // Tasten: Klima und Schloss
    const end = root.querySelector(".header-end");
    const btns = [];
    this._buttonList.forEach((b, i) => {
      const st = h.states[b.entity];
      if (!st) return;
      const on = ON_STATES.has(String(st.state).toLowerCase());
      const name = b.name || st.attributes?.friendly_name || b.entity;
      btns.push(
        `<button class="hbtn${on ? " on" : ""}" data-btn="q${i}" title="${esc(name)}" aria-label="${esc(name)}">${
          b.icon || st.attributes?.icon ? `<ha-icon icon="${esc(b.icon || st.attributes.icon)}"></ha-icon>` : `<span class="state-ico"></span>`
        }</button>`
      );
    });
    if (c.climate_entity && h.states[c.climate_entity]) {
      const on = !["off", "unavailable", "unknown"].includes(h.states[c.climate_entity].state);
      btns.push(`<button class="hbtn${on ? " on" : ""}" data-btn="climate" title="${esc(t.climate)}"><ha-icon icon="mdi:fan"></ha-icon></button>`);
    }
    if (c.lock_entity && h.states[c.lock_entity]) {
      const locked = h.states[c.lock_entity].state === "locked";
      btns.push(
        `<button class="hbtn${locked ? " on" : " warn"}" data-btn="lock" title="${esc(t.lock)}"><ha-icon icon="${locked ? "mdi:lock" : "mdi:lock-open-variant"}"></ha-icon></button>`
      );
    }
    const btnHtml = btns.join("");
    if (end.dataset.sig !== btnHtml) {
      end.dataset.sig = btnHtml;
      end.innerHTML = btnHtml;
      // Ohne eigenes Icon: Icon der Entität
      end.querySelectorAll(".state-ico").forEach((el) => {
        const b = this._buttonList[Number(el.parentElement.dataset.btn.slice(1))];
        const st = h.states[b.entity];
        if (customElements.get("ha-state-icon")) {
          const si = document.createElement("ha-state-icon");
          si.hass = h;
          si.stateObj = st;
          el.replaceWith(si);
        } else {
          el.outerHTML = `<ha-icon icon="mdi:gesture-tap-button"></ha-icon>`;
        }
      });
    }

    // Kennzahlen: Reichweite links, Akku/Tank rechts
    const level = num(h.states[c.battery_entity]);
    const limit = num(h.states[c.charge_limit_entity]);
    const hasRange = !!(c.range_entity && h.states[c.range_entity]);
    const hasLevel = level != null;
    root.querySelector(".values").hidden = !hasRange && !hasLevel;
    root.querySelector(".range-block").hidden = !hasRange;
    root.querySelector(".level-block").hidden = !hasLevel;
    root.querySelector(".range-label").textContent = t.range;
    if (hasRange) root.querySelector(".range").innerHTML = this._valueHtml(c.range_entity, 0);
    const end2 = charging ? this._chargeEnd() : null;
    root.querySelector(".range-sub").textContent = end2 ? `${t.charging}, ${t.done_at} ${this._fmtTime(end2)}` : "";
    root.querySelector(".level-label").textContent = this._type === "electric" ? t.battery : t.tank;
    if (hasLevel) root.querySelector(".level").innerHTML = `${this._fmt(level, 0)} <span class="unit">%</span>`;
    root.querySelector(".level-sub").textContent = limit != null ? `${t.target} ${this._fmt(limit, 0)} %` : "";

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

    // Chips: angeschlossen, Schloss offen, Klima, eigene Hinweise
    const chips = [];
    if (plugged) {
      chips.push({ entity: c.plugged_entity || c.charging_entity, icon: "mdi:power-plug", text: t.plugged, cls: "on" });
    }
    if (c.lock_entity && h.states[c.lock_entity] && h.states[c.lock_entity].state !== "locked") {
      chips.push({ entity: c.lock_entity, icon: "mdi:lock-open-variant", text: (h.formatEntityState && this._stateText(c.lock_entity)) || t.unlocked, cls: "warn" });
    }
    const cl = c.climate_entity && h.states[c.climate_entity];
    if (cl && !["off", "unavailable", "unknown"].includes(cl.state)) {
      const target = cl.attributes?.temperature;
      chips.push({
        entity: c.climate_entity,
        icon: "mdi:fan",
        text: target != null ? `${t.climate} ${this._fmt(Number(target), 0)} °` : t.climate,
        cls: "on",
      });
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

    // Zusammenfassung: Kilometerstand, Innentemperatur, Standort
    const items = [];
    if (c.odometer_entity && h.states[c.odometer_entity]) {
      items.push({ entity: c.odometer_entity, icon: "mdi:counter", label: t.odometer, value: this._valueHtml(c.odometer_entity, 0) });
    }
    if (c.temperature_entity && h.states[c.temperature_entity]) {
      items.push({ entity: c.temperature_entity, icon: "mdi:thermometer", label: t.inside, value: this._valueHtml(c.temperature_entity, 1) });
    } else if (cl && cl.attributes?.current_temperature != null) {
      items.push({
        entity: c.climate_entity,
        icon: "mdi:thermometer",
        label: t.inside,
        value: `${this._fmt(Number(cl.attributes.current_temperature), 1)} <span class="unit">°C</span>`,
      });
    }
    if (c.location_entity && h.states[c.location_entity]) {
      items.push({ entity: c.location_entity, icon: "mdi:map-marker", label: t.location, value: esc(this._stateText(c.location_entity)) });
    }
    const footer = root.querySelector(".footer");
    footer.hidden = c.show_summary === false || !items.length;
    this._compactBelow = items.length >= 3 ? 400 : 0;
    card.classList.toggle("compact", !!this._width && this._width < this._compactBelow);
    const sig = JSON.stringify(items);
    if (footer.dataset.sig !== sig) {
      footer.dataset.sig = sig;
      footer.innerHTML = items.map((it, i) => `${i ? '<div class="divider"></div>' : ""}${statHtml(`s${i}`)}`).join("");
      items.forEach((it, i) => {
        footer.querySelector(`.stat-s${i}`).dataset.entity = it.entity;
        this._setIcon(footer.querySelector(`.s${i}-icon`), it.icon, "");
        footer.querySelector(`.s${i}-label`).textContent = it.label;
        footer.querySelector(`.s${i}-value`).innerHTML = it.value;
      });
    }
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
  .footer .stat[data-entity] { cursor: pointer; }
  .footer .stat-icon { color: var(--moon-color); }
`;

/* ---------------- Editor ---------------- */

class HaMoonVehicleCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      buttons: {
        title: "Schnelltasten",
        subTitle: "Schnelltaste bearbeiten",
        addLabel: "Schnelltaste hinzufügen (z.B. Wächter-Modus, Entfrosten)",
        newItem: (entity) => ({ entity }),
        labels: {
          entity: "Entität",
          name: "Name (Tooltip)",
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
      lock_entity: "Schloss",
      climate_entity: "Klimaanlage",
      odometer_entity: "Kilometerstand",
      temperature_entity: "Innentemperatur",
      location_entity: "Standort",
      show_progress: "Ladestand-Balken anzeigen",
    };
  }

  get _helpers() {
    return {
      charging_entity:
        "Sensor mit Ladestatus (z.B. charging, complete, disconnected) oder binärer Sensor. Leer = Ladeleistung > 0.",
      plugged_entity: "Leer = aus dem Ladestatus (alles ausser „disconnected“ gilt als angeschlossen).",
      lock_entity: "Die Taste öffnet die Detailansicht – entriegelt wird dort bewusst.",
      climate_entity: "Die Taste im Kopf schaltet die Klimaanlage ein/aus.",
      temperature_entity: "Leer = aktuelle Temperatur der Klimaanlage.",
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
        title: "Steuerung",
        icon: "mdi:car-key",
        schema: [
          { name: "lock_entity", selector: ent("lock") },
          { name: "climate_entity", selector: ent(["climate", "switch", "input_boolean"]) },
        ],
      },
      { type: "moon_list", name: "buttons" },
      { type: "moon_list", name: "entities" },
      {
        type: "expandable",
        name: "",
        title: "Zusammenfassung",
        icon: "mdi:sigma",
        schema: [
          { name: "show_summary", selector: { boolean: {} } },
          { name: "odometer_entity", selector: ent("sensor") },
          { name: "temperature_entity", selector: ent("sensor") },
          { name: "location_entity", selector: ent(["device_tracker", "sensor", "person"]) },
          ...summaryColorSchema(),
        ],
      },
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
