/**
 * HA Moon Appliance Card
 * Haushaltsgerät (Waschmaschine, Geschirrspüler, Trockner): inaktiv nur die Kopfzeile,
 * aktiv mit Restzeit, Fortschritt, Fertig-Zeit und Details (Programm, Energie, eigene Zeilen).
 *
 * type: custom:ha-moon-appliance-card
 * entity: sensor.waschmaschine_status        # Betriebszustand (bestimmt aktiv/inaktiv)
 * appliance_type: washer                     # washer | dishwasher | dryer
 * remaining_entity: sensor.waschmaschine_restzeit   # Dauer (min/h/s, HH:MM) oder Zeitstempel (Fertig um)
 * elapsed_entity: sensor.waschmaschine_verstrichen  # optional – verstrichene Zeit oder Startzeit
 * total_entity: sensor.waschmaschine_dauer          # optional – Gesamtdauer
 * progress_entity: sensor.waschmaschine_fortschritt # optional – Fortschritt in %
 * program_entity: select.waschmaschine_programm
 * energy_entity: sensor.waschmaschine_energie
 * water_entity: sensor.waschmaschine_wasser
 * power_entity: switch.waschmaschine               # optional – Ein/Aus-Taste oben rechts
 * details_style: tiles                             # tiles (Kacheln mit Hintergrund) | plain
 * summary_color: teal                              # Farbe der Kacheln (leer = neutral), summary_color_custom, summary_opacity
 * entities:                                        # optional – weitere Zeilen
 *   - entity: binary_sensor.waschmittel_nachfuellen
 *     name: Waschmittel nachfüllen
 */

import {
  VERSION, HEADER_HTML, MoonCardBase, MoonEditorBase, interactionsSchema, summaryColorSchema,
} from "./ha-moon-common.js";

const DEFAULTS = {
  appliance_type: "washer",
  color: "deep-orange",
  show_progress: true,
  show_finish_time: true,
  show_summary: true,
  details_style: "tiles",
  animate: true,
};

const TYPES = {
  washer: { icon: "mdi:washing-machine", program: "mdi:tshirt-crew-outline" },
  dishwasher: { icon: "mdi:dishwasher", program: "mdi:silverware-fork-knife" },
  dryer: { icon: "mdi:tumble-dryer", program: "mdi:tshirt-crew-outline" },
};

const STRINGS = {
  de: {
    washer: "Waschmaschine",
    dishwasher: "Geschirrspüler",
    dryer: "Trockner",
    remaining: "Verbleibend",
    of: "von",
    finish: "Fertig um",
    program: "Programm",
    energy: "Energie",
    water: "Wasser",
    elapsed: "Verstrichen",
    running: "Läuft",
    off: "Aus",
    power: "Ein/Aus",
  },
  en: {
    washer: "Washer",
    dishwasher: "Dishwasher",
    dryer: "Dryer",
    remaining: "Remaining",
    of: "of",
    finish: "Done at",
    program: "Program",
    energy: "Energy",
    water: "Water",
    elapsed: "Elapsed",
    running: "Running",
    off: "Off",
    power: "On/Off",
  },
};

// Zustände, in denen das Gerät als inaktiv gilt (Kleinbuchstaben; bei „A.B.C“ zählt der letzte Teil)
const INACTIVE = new Set([
  "off", "idle", "standby", "ready", "unavailable", "unknown", "none", "", "finished", "end", "ended",
  "complete", "completed", "done", "inactive", "stopped", "power_off", "poweroff", "sleep", "sleeping",
  "aus", "bereit", "fertig", "beendet", "inaktiv", "ende", "0", "false", "no", "program_ended", "programended",
]);

// Kleine Animation rechts im Kopf, solange das Gerät läuft (Farbe = Kartenfarbe)
const ANIM = {
  washer: `<svg viewBox="0 0 44 44" aria-hidden="true">
    <defs><clipPath id="moon-drum"><circle cx="22" cy="22" r="17"/></clipPath></defs>
    <circle class="glass" cx="22" cy="22" r="17"/>
    <g clip-path="url(#moon-drum)">
      <path class="water wave" d="M0 26 q5 -3 10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 V44 H0 Z"/>
      <g class="spin"><rect class="item" x="13" y="12" width="7" height="5" rx="2"/><rect class="item soft" x="25" y="27" width="6" height="5" rx="2"/></g>
      <circle class="bubble" cx="15" cy="32" r="1.6"/><circle class="bubble b2" cx="24" cy="34" r="1.2"/><circle class="bubble b3" cx="30" cy="31" r="1.4"/>
    </g>
    <circle class="ring" cx="22" cy="22" r="19.5"/>
  </svg>`,
  dishwasher: `<svg viewBox="0 0 44 44" aria-hidden="true">
    <defs><clipPath id="moon-drum"><circle cx="22" cy="22" r="17"/></clipPath></defs>
    <circle class="glass" cx="22" cy="22" r="17"/>
    <g clip-path="url(#moon-drum)">
      <g class="arm"><rect class="item" x="9" y="30" width="26" height="3" rx="1.5"/></g>
      <circle class="item" cx="22" cy="31.5" r="2.6"/>
      <circle class="bubble drop" cx="15" cy="27" r="1.5"/><circle class="bubble drop b2" cx="22" cy="25" r="1.5"/><circle class="bubble drop b3" cx="29" cy="27" r="1.5"/>
    </g>
    <circle class="ring" cx="22" cy="22" r="19.5"/>
  </svg>`,
  dryer: `<svg viewBox="0 0 44 44" aria-hidden="true">
    <circle class="glass" cx="22" cy="24" r="15"/>
    <g class="spin dry"><rect class="item" x="14" y="18" width="7" height="5" rx="2"/><rect class="item soft" x="23" y="25" width="7" height="5" rx="2"/></g>
    <circle class="ring" cx="22" cy="24" r="17"/>
    <g class="heat"><path d="M14 4 q2 2 0 4"/><path class="h2" d="M22 3 q2 2 0 4"/><path class="h3" d="M30 4 q2 2 0 4"/></g>
  </svg>`,
};

const TICK_MS = 30 * 1000;
const STORE = "ha-moon-appliance-total:";

/** Dauer in Minuten aus einem Zustand: Zahl mit Einheit, „HH:MM(:SS)“ oder Zeitstempel (→ bis dann) */
function minutesOf(st) {
  if (!st) return null;
  const s = String(st.state).trim();
  if (!s || s === "unknown" || s === "unavailable") return null;
  if (st.attributes?.device_class === "timestamp" || /^\d{4}-\d\d-\d\dT/.test(s)) {
    const t = Date.parse(s);
    return Number.isFinite(t) ? Math.max(0, (t - Date.now()) / 60000) : null;
  }
  const hms = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(s);
  if (hms) {
    // H:MM:SS bzw. H:MM
    return Number(hms[1]) * 60 + Number(hms[2]) + (hms[3] ? Number(hms[3]) / 60 : 0);
  }
  const v = parseFloat(s);
  if (!Number.isFinite(v)) return null;
  const u = String(st.attributes?.unit_of_measurement || "min").toLowerCase();
  if (u === "s" || u === "sec") return v / 60;
  if (u === "h") return v * 60;
  if (u === "d") return v * 1440;
  if (u === "ms") return v / 60000;
  return v;
}

/** Verstrichene Zeit in Minuten: Dauer oder Startzeitpunkt (→ seit dann) */
function elapsedOf(st) {
  if (!st) return null;
  const s = String(st.state);
  if (st.attributes?.device_class === "timestamp" || /^\d{4}-\d\d-\d\dT/.test(s)) {
    const t = Date.parse(s);
    return Number.isFinite(t) ? Math.max(0, (Date.now() - t) / 60000) : null;
  }
  return minutesOf(st);
}

/** Fertig-Zeitpunkt, falls die Restzeit ein Zeitstempel ist */
function finishOf(st) {
  if (!st) return null;
  const s = String(st.state);
  if (st.attributes?.device_class === "timestamp" || /^\d{4}-\d\d-\d\dT/.test(s)) {
    const t = Date.parse(s);
    return Number.isFinite(t) ? new Date(t) : null;
  }
  return null;
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

class HaMoonApplianceCard extends MoonCardBase {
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
    return TYPES[this._config?.appliance_type] ? this._config.appliance_type : "washer";
  }

  static getConfigElement() {
    return document.createElement("ha-moon-appliance-card-editor");
  }

  static getStubConfig(hass) {
    const id = Object.keys(hass?.states || {}).find((e) => /wasch|washer|dishwasher|geschirr/i.test(e));
    return { entity: id || "", appliance_type: "washer" };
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

  /** Startgrösse, bis gemessen ist: Kopf 56px, Zeiten 96px, Details als Reihe nebeneinander ~70px */
  getCardSize() {
    if (!this._active) return 1;
    const c = this._config || {};
    const n = this._rowCount ?? [c.program_entity, c.energy_entity, c.water_entity || c.elapsed_entity].filter(Boolean).length;
    const rows = n ? Math.ceil(n / Math.max(1, this._cols || n)) : 0;
    return Math.max(3, Math.ceil((56 + 96 + (rows ? 6 + rows * 70 : 0) + 12 - 2) / 64));
  }

  getGridOptions() {
    return { columns: 6, rows: this._gridRows(this.getCardSize()), min_columns: 4, min_rows: 1 };
  }

  get _rowsList() {
    return (this._config?.entities || []).map((e) => (typeof e === "string" ? { entity: e } : e)).filter((e) => e?.entity);
  }

  get _watched() {
    const c = this._config || {};
    return [
      c.entity, c.remaining_entity, c.elapsed_entity, c.total_entity, c.progress_entity, c.program_entity,
      c.energy_entity, c.water_entity, c.power_entity,
      ...this._rowsList.map((r) => r.entity),
    ].filter(Boolean);
  }

  /** Name wie die anderen Karten – bevorzugt der Gerätename, sonst Gerätetyp */
  _entityName(fallback = "") {
    const h = this._hass;
    const reg = h?.entities?.[this._config.entity];
    const dev = reg?.device_id ? h.devices?.[reg.device_id] : null;
    if (dev) return dev.name_by_user || dev.name;
    return this._t[this._type] || fallback;
  }

  _renderHeader() {
    // Standard-Icon je Gerätetyp, damit nicht das Icon des Status-Sensors erscheint
    const c = this._config;
    const icon = c.icon;
    if (!icon) this._config = { ...c, icon: TYPES[this._type].icon };
    super._renderHeader();
    this._config = c;
  }

  /** Formatierter Zustand (mit Übersetzung und Einheit, wenn HA das anbietet) */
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
    // Rohwerte wie „BSH.Common.EnumType.OperationState.Run“ → „Run“
    if (/^[\w]+(\.[\w]+){2,}$/.test(text)) {
      text = text.split(".").pop().replace(/([a-z])([A-Z])/g, "$1 $2");
    }
    return text;
  }

  _isActive() {
    const c = this._config;
    const st = this._hass?.states[c.entity];
    if (!st) return false;
    const raw = String(st.state).toLowerCase();
    if (Array.isArray(c.active_states) && c.active_states.length) {
      return c.active_states.map((s) => String(s).toLowerCase()).includes(raw);
    }
    const last = raw.split(".").pop();
    return !(INACTIVE.has(raw) || INACTIVE.has(last));
  }

  /** Restzeit, Gesamtzeit, Fortschritt (0–100) und Fertig-Zeit */
  _timing() {
    const c = this._config;
    const h = this._hass;
    const remSt = c.remaining_entity ? h.states[c.remaining_entity] : null;
    const remaining = minutesOf(remSt);
    const elapsed = c.elapsed_entity ? elapsedOf(h.states[c.elapsed_entity]) : null;
    let total = c.total_entity ? minutesOf(h.states[c.total_entity]) : null;
    let progress = null;
    if (c.progress_entity) {
      const p = parseFloat(h.states[c.progress_entity]?.state);
      if (Number.isFinite(p)) progress = Math.max(0, Math.min(100, p));
    }
    // Gesamtdauer: eigene Entität → verbleibend + verstrichen → aus Fortschritt → beim Start gemerkt
    const key = STORE + (c.remaining_entity || c.entity);
    if (total == null && remaining != null && elapsed != null) total = remaining + elapsed;
    if (total == null && remaining != null) {
      if (progress != null && progress > 0 && progress < 100) {
        total = remaining / (1 - progress / 100);
      } else {
        let stored = 0;
        try {
          stored = Number(localStorage.getItem(key)) || 0;
        } catch (e) {
          /* kein Speicher */
        }
        if (remaining > stored) {
          stored = remaining;
          try {
            localStorage.setItem(key, String(Math.round(remaining * 10) / 10));
          } catch (e) {
            /* kein Speicher */
          }
        }
        total = stored || null;
      }
    }
    if (progress == null && total && remaining != null) {
      progress = Math.max(0, Math.min(100, ((total - remaining) / total) * 100));
    } else if (progress == null && total && elapsed != null) {
      progress = Math.max(0, Math.min(100, (elapsed / total) * 100));
    }
    const finish = finishOf(remSt) || (remaining != null ? new Date(Date.now() + remaining * 60000) : null);
    return { remaining, elapsed, total, progress, finish, key };
  }

  _fmtDur(min) {
    if (min == null) return "–";
    const m = Math.max(0, Math.round(min));
    return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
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
      <div class="body">
        <div class="values">
          <div class="val-block">
            <div class="stat-label rem-label"></div>
            <div class="kpi-value rem"></div>
            <div class="sub of"></div>
          </div>
          <div class="val-block right fin-block">
            <div class="stat-label fin-label"></div>
            <div class="kpi-value fin"></div>
            <div class="sub pct"></div>
          </div>
        </div>
        <div class="progress"><div class="fill"></div></div>
        <div class="details"></div>
        <div class="chips"></div>
      </div>`
    );
    const root = this.shadowRoot;
    if (created) {
      root.querySelector(".header-end").addEventListener("click", (ev) => {
        if (!ev.composedPath().some((el) => el.classList?.contains("power"))) return;
        ev.stopPropagation();
        this._hass?.callService("homeassistant", "toggle", { entity_id: this._config.power_entity });
      });
      // Klick auf eine Kennzahl oder einen Hinweis öffnet deren Detailansicht
      for (const sel of [".details", ".chips"]) {
        root.querySelector(sel).addEventListener("click", (ev) => {
          const el = ev.composedPath().find((n) => n.dataset?.entity);
          if (!el) return;
          ev.stopPropagation();
          this.dispatchEvent(
            new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: el.dataset.entity } })
          );
        });
      }
    }
    this._applyCommon();
    const card = root.querySelector("ha-card");
    // Kacheln der Details: Stil und Farbe wie die Zusammenfassung der anderen Karten (summary_color …)
    const tiles = this._config.details_style !== "plain";
    root.querySelector(".details").classList.toggle("tiles", tiles);
    const bg = tiles ? this._summaryBg() : null;
    if (bg) card.style.setProperty("--moon-surface", bg);
    else card.style.removeProperty("--moon-surface");
    if (!this._hass) return;
    const h = this._hass;

    const active = this._isActive();
    const wasActive = this._active;
    this._active = active;
    card.classList.toggle("inactive", !active);
    root.querySelector(".body").hidden = !active;
    root.querySelector(".subtitle").textContent = c.entity && h.states[c.entity] ? this._stateText(c.entity) : t.off;

    // Kopf rechts: Animation (läuft) und Ein/Aus-Taste
    const end = root.querySelector(".header-end");
    const anim = active && c.animate !== false ? this._type : "";
    let animEl = end.querySelector(".anim");
    if (anim) {
      if (!animEl) {
        animEl = document.createElement("div");
        animEl.className = "anim";
        end.prepend(animEl);
      }
      if (animEl.dataset.type !== anim) {
        animEl.dataset.type = anim;
        animEl.innerHTML = ANIM[anim];
      }
    } else if (animEl) {
      animEl.remove();
    }
    let btn = end.querySelector(".power");
    if (c.power_entity) {
      const on = h.states[c.power_entity]?.state === "on";
      if (!btn) {
        end.insertAdjacentHTML("beforeend", `<button class="power" title="${esc(t.power)}" aria-label="${esc(t.power)}"><ha-icon icon="mdi:power"></ha-icon></button>`);
        btn = end.querySelector(".power");
      }
      btn.classList.toggle("on", on);
    } else if (btn) {
      btn.remove();
    }

    const details = root.querySelector(".details");
    if (!active) {
      // Neuer Durchlauf: gemerkte Gesamtdauer verwerfen
      if (wasActive) {
        try {
          localStorage.removeItem(STORE + (c.remaining_entity || c.entity));
        } catch (e) {
          /* kein Speicher */
        }
      }
      this._animDone = false;
      this._rowCount = 0;
      return;
    }

    // Kennzahlen: verbleibend (von Gesamt) und fertig um (Fortschritt)
    const tm = this._timing();
    root.querySelector(".values").hidden = tm.remaining == null && tm.progress == null;
    root.querySelector(".rem-label").textContent = t.remaining;
    root.querySelector(".rem").innerHTML = `${this._fmtDur(tm.remaining)} <span class="unit">h</span>`;
    root.querySelector(".of").textContent = tm.total ? `${t.of} ${this._fmtDur(tm.total)} h` : "";
    const showFin = c.show_finish_time !== false && tm.finish && tm.remaining > 0;
    root.querySelector(".fin-label").textContent = showFin ? t.finish : "";
    root.querySelector(".fin").textContent = showFin ? this._fmtTime(tm.finish) : "";
    root.querySelector(".fin").hidden = !showFin;
    root.querySelector(".pct").textContent = tm.progress != null ? `${this._fmt(tm.progress, 0)} %` : "";

    const prog = root.querySelector(".progress");
    prog.hidden = c.show_progress === false || tm.progress == null;
    if (tm.progress != null) {
      const fill = root.querySelector(".fill");
      const w = `${tm.progress.toFixed(1)}%`;
      if (!this._animDone && c.animate !== false) {
        fill.style.transition = "none";
        fill.style.width = "0%";
        fill.getBoundingClientRect();
        fill.style.transition = "";
      }
      requestAnimationFrame(() => (fill.style.width = w));
    }
    this._animDone = true;

    // Hinweise (eigene Zeilen): binäre Sensoren nur wenn „an“, sonst mit Wert
    const chips = [];
    for (const r of this._rowsList) {
      const st = h.states[r.entity];
      if (!st) continue;
      const name = r.name || st.attributes?.friendly_name || r.entity;
      if (r.entity.startsWith("binary_sensor.")) {
        if (st.state === "on") chips.push({ entity: r.entity, icon: r.icon || "mdi:alert-circle-outline", text: name, warn: true });
      } else {
        chips.push({ entity: r.entity, icon: r.icon || "mdi:information-outline", text: `${name} ${this._stateText(r.entity)}` });
      }
    }
    const chipsEl = root.querySelector(".chips");
    chipsEl.hidden = !chips.length;
    const chipHtml = chips
      .map(
        (ch) =>
          `<span class="chip${ch.warn ? " warn" : ""}" data-entity="${esc(ch.entity)}"><ha-icon icon="${esc(ch.icon)}"></ha-icon>${esc(ch.text)}</span>`
      )
      .join("");
    if (chipsEl.innerHTML !== chipHtml) chipsEl.innerHTML = chipHtml;

    // Zusammenfassung wie bei den anderen Karten: Programm, Energie, Wasser bzw. verstrichene Zeit
    const items = [];
    if (c.program_entity && h.states[c.program_entity]) {
      items.push({ entity: c.program_entity, icon: c.program_icon || TYPES[this._type].program, label: t.program, value: esc(this._stateText(c.program_entity)) });
    }
    if (c.energy_entity && h.states[c.energy_entity]) {
      items.push({ entity: c.energy_entity, icon: "mdi:lightning-bolt", label: t.energy, value: this._valueHtml(c.energy_entity) });
    }
    if (c.water_entity && h.states[c.water_entity]) {
      items.push({ entity: c.water_entity, icon: "mdi:water", label: t.water, value: this._valueHtml(c.water_entity) });
    } else if (tm.elapsed != null) {
      items.push({ entity: c.elapsed_entity, icon: "mdi:timer-outline", label: t.elapsed, value: `${this._fmtDur(tm.elapsed)} <span class="unit">h</span>` });
    }
    // Details untereinander wie die Zeilen der Entitäten-Karte: Icon, Wert, darunter die Bezeichnung
    const show = c.show_summary !== false && items.length;
    this._rowCount = show ? items.length : 0;
    details.hidden = !show;
    const html = show
      ? items
          .map(
            (it) => `<div class="d-row"${it.entity ? ` data-entity="${esc(it.entity)}"` : ""}><div class="d-in">
              <div class="d-icon"><ha-icon icon="${esc(it.icon)}"></ha-icon></div>
              <div class="d-main"><div class="d-value">${it.value}</div><div class="d-label">${esc(it.label)}</div></div>
            </div></div>`
          )
          .join("")
      : "";
    if (details.dataset.sig !== html) {
      details.dataset.sig = html;
      details.innerHTML = html;
    }
    this._onResize();
  }

  /** Details immer nebeneinander: so viele Spalten, wie mit mind. 64px pro Kachel Platz haben */
  _onResize() {
    const details = this.shadowRoot?.querySelector(".details");
    if (!details) return;
    const n = Math.max(1, this._rowCount || 0);
    const w = details.clientWidth || Math.max(0, (this._width || 0) - 24);
    const fit = w ? Math.max(1, Math.floor((w + 8) / (64 + 8))) : n;
    this._cols = Math.min(n, fit);
    details.style.setProperty("--cols", String(this._cols));
  }

  /** Wert mit kleiner Einheit (wie in den anderen Zusammenfassungen) */
  _valueHtml(entity) {
    const st = this._hass.states[entity];
    const v = parseFloat(st?.state);
    const u = st?.attributes?.unit_of_measurement;
    if (!Number.isFinite(v)) return esc(this._stateText(entity));
    const dec = String(st.state).includes(".") ? Math.min(2, String(st.state).split(".")[1].length) : 0;
    return `${this._fmt(v, dec)}${u ? ` <span class="unit">${esc(u)}</span>` : ""}`;
  }
}

const STYLE = `
  ha-card.inactive { padding-bottom: 0; }
  ha-card.inactive .icon-wrap { color: var(--secondary-text-color); }
  ha-card.inactive .icon-wrap::before { background: var(--secondary-text-color); opacity: .15; }
  .header-end { display: flex; align-items: center; gap: 10px; }

  /* Animation je Gerätetyp, solange es läuft */
  .anim { width: 44px; height: 44px; flex: none; color: var(--moon-color); animation: moon-body-in .35s ease-out both; }
  .anim svg { width: 100%; height: 100%; overflow: visible; display: block; }
  .anim .glass { fill: color-mix(in srgb, currentColor 10%, transparent); }
  .anim .ring { fill: none; stroke: color-mix(in srgb, currentColor 35%, transparent); stroke-width: 2.5; }
  .anim .water { fill: color-mix(in srgb, currentColor 45%, transparent); }
  .anim .item { fill: currentColor; }
  .anim .item.soft { opacity: .6; }
  .anim .wave { animation: moon-wave 2.4s linear infinite; }
  .anim .spin { transform-origin: 22px 22px; animation: moon-spin 1.6s linear infinite; }
  .anim .spin.dry { transform-origin: 22px 24px; animation-duration: 2.2s; }
  .anim .arm { transform-origin: 22px 31px; animation: moon-sweep 1.8s ease-in-out infinite alternate; }
  .anim .bubble { fill: #fff; opacity: 0; animation: moon-rise 2.2s ease-in infinite; }
  .anim .bubble.drop { fill: currentColor; }
  .anim .b2 { animation-delay: .7s; }
  .anim .b3 { animation-delay: 1.4s; }
  .anim .heat path { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; animation: moon-heat 1.6s ease-in-out infinite; }
  .anim .heat .h2 { animation-delay: .25s; }
  .anim .heat .h3 { animation-delay: .5s; }
  @keyframes moon-wave { to { transform: translateX(-40px); } }
  @keyframes moon-spin { to { transform: rotate(360deg); } }
  @keyframes moon-sweep { from { transform: rotate(-35deg); } to { transform: rotate(35deg); } }
  @keyframes moon-rise { 0% { transform: translateY(6px); opacity: 0; } 30% { opacity: .9; } 100% { transform: translateY(-14px); opacity: 0; } }
  @keyframes moon-heat { 0%, 100% { transform: translateY(2px); opacity: .3; } 50% { transform: translateY(-2px); opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .anim * { animation: none !important; } }
  .header-end:empty { display: none; }
  .power {
    width: 36px; height: 36px; border-radius: 50%; border: none; cursor: pointer; padding: 0;
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 20px;
    color: var(--secondary-text-color);
    background: color-mix(in srgb, var(--secondary-text-color) 12%, transparent);
    transition: background .2s, color .2s;
  }
  .power.on { color: var(--moon-color); background: color-mix(in srgb, var(--moon-color) 20%, transparent); }
  .power ha-icon { display: flex; }
  .body[hidden], .values[hidden], .progress[hidden], .chips[hidden], .fin[hidden] { display: none; }
  .body { display: flex; flex-direction: column; animation: moon-body-in .35s ease-out both; }
  /* Ist die Karte höher als der Inhalt (Raster), steht die Zusammenfassung unten */
  .body { flex: 1 0 auto; }
  @keyframes moon-body-in { from { opacity: 0; } to { opacity: 1; } }
  .values { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-top: 16px; }
  .val-block { min-width: 0; }
  .val-block.right { text-align: right; }
  .kpi-value {
    font-size: var(--ha-font-size-3xl, 28px); font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.2; color: var(--primary-text-color); white-space: nowrap; font-variant-numeric: tabular-nums;
  }
  .kpi-value .unit { font-size: var(--ha-font-size-m, 14px); }
  .sub { font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); margin-top: 2px; min-height: 1.2em; }
  .progress {
    height: 8px; margin-top: 14px; border-radius: var(--ha-border-radius-pill, 9999px); overflow: hidden;
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
  }
  .fill {
    height: 100%; width: 0; border-radius: inherit; position: relative; overflow: hidden;
    background: var(--moon-color); transition: width .9s cubic-bezier(.2, .8, .2, 1);
  }
  .fill::after {
    content: ""; position: absolute; inset: 0;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,.3), transparent);
    transform: translateX(-100%); animation: moon-shine 2.6s ease-in-out infinite;
  }
  @keyframes moon-shine { to { transform: translateX(100%); } }
  @media (prefers-reduced-motion: reduce) { .fill::after, .body { animation: none; } }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
  .chip {
    display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px 4px 8px; cursor: pointer;
    border-radius: var(--ha-border-radius-pill, 9999px); --mdc-icon-size: 16px;
    font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-medium, 500);
    color: var(--primary-text-color); background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
  }
  .chip ha-icon { display: flex; color: var(--secondary-text-color); }
  .chip.warn { background: color-mix(in srgb, var(--warning-color, #ffa600) 18%, transparent); }
  .chip.warn ha-icon { color: var(--warning-color, #ffa600); }
  /* Details (Programm, Energie, Wasser) nebeneinander – Spaltenzahl je nach Breite (--cols).
     Stil „Kacheln“: leicht schattierter Hintergrund wie die Kennzahlen-Karte; „Schlicht“: ohne Hintergrund */
  .details[hidden] { display: none; }
  .details {
    display: grid; grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr)); gap: 8px;
    margin-top: 14px; flex: 1 0 auto; align-content: space-evenly;
  }
  .d-row { min-width: 0; cursor: pointer; container-type: inline-size; -webkit-tap-highlight-color: transparent; }
  .d-in { display: flex; align-items: center; gap: 10px; padding: 6px 0; min-width: 0; }
  .details.tiles { align-content: stretch; }
  .details.tiles .d-row {
    display: flex; align-items: center; padding: 10px; border-radius: var(--ha-card-border-radius, 12px);
    background: var(--moon-surface, color-mix(in srgb, var(--primary-text-color) 5%, transparent));
    transition: filter .2s, background .2s;
  }
  .details.tiles .d-in { padding: 0; width: 100%; }
  @media (hover: hover) {
    .d-row:hover .d-icon { background: color-mix(in srgb, var(--moon-color) 32%, transparent); }
    .details.tiles .d-row:hover { filter: brightness(0.96); }
  }
  .d-icon {
    width: 36px; height: 36px; flex: none; display: flex; align-items: center; justify-content: center;
    border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    --mdc-icon-size: 20px; color: var(--moon-color);
    background: color-mix(in srgb, var(--moon-color) 20%, transparent); transition: background .2s;
  }
  .d-icon ha-icon {
    display: flex; align-items: center; justify-content: center; flex: none;
    width: var(--mdc-icon-size); height: var(--mdc-icon-size); line-height: 0;
  }
  .d-main { flex: 1; min-width: 0; }
  .d-value {
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500); line-height: 1.4;
    color: var(--primary-text-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .d-value .unit { font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); font-weight: var(--ha-font-weight-normal, 400); }
  .d-label {
    font-size: var(--ha-font-size-s, 12px); line-height: 1.3; color: var(--secondary-text-color);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  /* Schmale Karte: weniger Innenabstand in den Kacheln, damit mehr Text Platz hat */
  .details { container-type: inline-size; }
  @container (max-width: 250px) { .details.tiles .d-row { padding: 8px; } }
  /* Schmale Kachel (z.B. Handy): Icon über dem Text, etwas kleiner */
  @container (max-width: 132px) {
    .d-in { flex-direction: column; align-items: flex-start; gap: 6px; }
    .d-main { width: 100%; }
    .d-icon { width: 30px; height: 30px; --mdc-icon-size: 17px; }
  }
  ha-card > .body:last-child .details:not(.tiles):last-child { margin-bottom: -6px; }
`;

/* ---------------- Editor ---------------- */

class HaMoonApplianceCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      entities: {
        title: "Hinweise",
        subTitle: "Hinweis bearbeiten",
        addLabel: "Hinweis hinzufügen (z.B. Salz nachfüllen)",
        newItem: (entity) => ({ entity }),
        labels: { entity: "Entität", name: "Name (leer = Name der Entität)", icon: "Icon (leer = Icon der Entität)" },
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
      entity: "Betriebszustand",
      appliance_type: "Gerätetyp",
      title: "Titel (leer = Gerätename)",
      icon: "Icon (leer = Icon des Gerätetyps)",
      remaining_entity: "Restzeit",
      elapsed_entity: "Verstrichene Zeit oder Start (optional)",
      total_entity: "Gesamtdauer (optional)",
      water_entity: "Wasser",
      progress_entity: "Fortschritt in % (optional)",
      program_entity: "Programm",
      program_icon: "Icon für das Programm",
      energy_entity: "Energie",
      power_entity: "Ein/Aus-Schalter (optional)",
      active_states: "Aktive Zustände (optional)",
      show_progress: "Fortschrittsbalken anzeigen",
      show_finish_time: "Fertig-Zeit anzeigen",
      animate: "Animationen (Gerät im Kopf, Fortschritt)",
      show_summary: "Details anzeigen",
      details_style: "Stil der Details",
    };
  }

  get _helpers() {
    return {
      entity: "Ist das Gerät aus, bereit oder fertig, zeigt die Karte nur die Kopfzeile.",
      remaining_entity: "Dauer (min, h, s oder HH:MM) oder Zeitstempel der Fertig-Zeit.",
      elapsed_entity: "Gesamtdauer = verbleibende + verstrichene Zeit. Auch ein Zeitstempel „Start“ ist möglich.",
      total_entity: "Leer = verbleibend + verstrichen, sonst aus dem Fortschritt bzw. beim Start gemerkt.",
      water_entity: "Leer = in den Details erscheint die verstrichene Zeit.",
      progress_entity: "Leer = berechnet aus Gesamtdauer und Restzeit.",
      details_style: "Kacheln: leicht schattiert, Farbe darunter wählbar. Schlicht: ohne Hintergrund.",
      active_states: "Leer = automatisch. Sonst gilt das Gerät nur in diesen Zuständen als aktiv (z.B. run).",
    };
  }

  _schema() {
    return [
      { name: "entity", required: true, selector: { entity: {} } },
      {
        type: "grid",
        name: "",
        schema: [
          {
            name: "appliance_type",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "washer", label: "Waschmaschine" },
                  { value: "dishwasher", label: "Geschirrspüler" },
                  { value: "dryer", label: "Trockner" },
                ],
              },
            },
          },
          { name: "title", selector: { text: {} } },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Zeit & Fortschritt",
        icon: "mdi:timer-outline",
        schema: [
          { name: "remaining_entity", selector: { entity: { domain: ["sensor", "input_datetime", "timer"] } } },
          { name: "elapsed_entity", selector: { entity: { domain: ["sensor", "input_datetime"] } } },
          { name: "total_entity", selector: { entity: { domain: ["sensor", "input_number", "number"] } } },
          { name: "progress_entity", selector: { entity: { domain: ["sensor", "input_number", "number"] } } },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Details",
        icon: "mdi:format-list-bulleted",
        schema: [
          { name: "show_summary", selector: { boolean: {} } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "program_entity", selector: { entity: {} } },
              { name: "program_icon", selector: { icon: {} } },
            ],
          },
          { name: "energy_entity", selector: { entity: { domain: "sensor" } } },
          { name: "water_entity", selector: { entity: { domain: "sensor" } } },
          {
            name: "details_style",
            selector: {
              select: {
                mode: "box",
                options: [
                  { value: "tiles", label: "Kacheln" },
                  { value: "plain", label: "Schlicht" },
                ],
              },
            },
          },
          ...summaryColorSchema(),
        ],
      },
      { type: "moon_list", name: "entities" },
      {
        type: "expandable",
        name: "",
        title: "Steuerung & Status",
        icon: "mdi:power",
        schema: [
          { name: "power_entity", selector: { entity: { domain: ["switch", "input_boolean", "light"] } } },
          { name: "active_states", selector: { select: { multiple: true, custom_value: true, options: [] } } },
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
              { name: "color", selector: { ui_color: { default_color: "deep-orange" } } },
              { name: "show_progress", selector: { boolean: {} } },
              { name: "show_finish_time", selector: { boolean: {} } },
              { name: "animate", selector: { boolean: {} } },
            ],
          },
        ],
      },
      interactionsSchema(),
    ];
  }
}

customElements.define("ha-moon-appliance-card", HaMoonApplianceCard);
customElements.define("ha-moon-appliance-card-editor", HaMoonApplianceCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-appliance-card",
  name: "Moon Appliance (Haushaltsgerät)",
  description: "Waschmaschine, Geschirrspüler oder Trockner mit Restzeit, Fortschritt und Details",
  preview: true,
});

console.info(`%c HA-MOON-APPLIANCE-CARD %c v${VERSION} `, "background:#ff6f22;color:#fff", "");
