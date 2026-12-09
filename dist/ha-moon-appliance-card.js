/**
 * HA Moon Appliance Card
 * Haushaltsgerät (Waschmaschine, Geschirrspüler, Trockner): inaktiv nur die Kopfzeile,
 * aktiv mit Restzeit, Fortschritt, Fertig-Zeit und Details (Programm, Energie, eigene Zeilen).
 *
 * type: custom:ha-moon-appliance-card
 * entity: sensor.waschmaschine_status        # Betriebszustand (bestimmt aktiv/inaktiv)
 * appliance_type: washer                     # washer | dishwasher | dryer
 * remaining_entity: sensor.waschmaschine_restzeit   # Dauer (min/h/s, HH:MM) oder Zeitstempel (Fertig um)
 * total_entity: sensor.waschmaschine_dauer          # optional – Gesamtdauer
 * progress_entity: sensor.waschmaschine_fortschritt # optional – Fortschritt in %
 * program_entity: select.waschmaschine_programm
 * energy_entity: sensor.waschmaschine_energie
 * power_entity: switch.waschmaschine               # optional – Ein/Aus-Taste oben rechts
 * entities:                                        # optional – weitere Zeilen
 *   - entity: binary_sensor.waschmittel_nachfuellen
 *     name: Waschmittel nachfüllen
 */

import {
  VERSION, HEADER_HTML, MoonCardBase, MoonEditorBase, interactionsSchema,
} from "./ha-moon-common.js?v=1.12.0";

const DEFAULTS = {
  appliance_type: "washer",
  color: "deep-orange",
  show_progress: true,
  show_finish_time: true,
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

  getCardSize() {
    return this._active ? 4 + this._rowCount : 1;
  }

  getGridOptions() {
    return { columns: 6, rows: "auto", min_columns: 4, min_rows: 1 };
  }

  get _rowsList() {
    return (this._config?.entities || []).map((e) => (typeof e === "string" ? { entity: e } : e)).filter((e) => e?.entity);
  }

  get _watched() {
    const c = this._config || {};
    return [
      c.entity, c.remaining_entity, c.total_entity, c.progress_entity, c.program_entity, c.energy_entity, c.power_entity,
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
    let remaining = minutesOf(remSt);
    let total = c.total_entity ? minutesOf(h.states[c.total_entity]) : null;
    let progress = null;
    if (c.progress_entity) {
      const p = parseFloat(h.states[c.progress_entity]?.state);
      if (Number.isFinite(p)) progress = Math.max(0, Math.min(100, p));
    }
    // Ohne Gesamtdauer: aus Fortschritt ableiten, sonst grösste beobachtete Restzeit dieses Durchlaufs
    const key = STORE + (c.remaining_entity || c.entity);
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
    }
    const finish = finishOf(remSt) || (remaining != null ? new Date(Date.now() + remaining * 60000) : null);
    return { remaining, total, progress, finish, key };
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
        <div class="time">
          <div class="time-main">
            <div class="stat-label rem-label"></div>
            <div class="rem"></div>
            <div class="of"></div>
          </div>
          <div class="finish"><ha-icon icon="mdi:flag-checkered"></ha-icon><span></span></div>
        </div>
        <div class="progress"><div class="track"><div class="fill"></div></div><div class="pct"></div></div>
        <div class="rows"></div>
      </div>`
    );
    const root = this.shadowRoot;
    if (created) {
      root.querySelector(".header-end").addEventListener("click", (ev) => {
        if (!ev.composedPath().some((el) => el.classList?.contains("power"))) return;
        ev.stopPropagation();
        this._hass?.callService("homeassistant", "toggle", { entity_id: this._config.power_entity });
      });
      root.querySelector(".rows").addEventListener("click", (ev) => {
        const row = ev.composedPath().find((el) => el.dataset?.entity);
        if (!row) return;
        ev.stopPropagation();
        this.dispatchEvent(
          new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: row.dataset.entity } })
        );
      });
    }
    this._applyCommon();
    if (!this._hass) return;

    const card = root.querySelector("ha-card");
    const active = this._isActive();
    const wasActive = this._active;
    this._active = active;
    card.classList.toggle("inactive", !active);
    root.querySelector(".body").hidden = !active;
    root.querySelector(".subtitle").textContent = c.entity && this._hass.states[c.entity] ? this._stateText(c.entity) : t.off;

    // Ein/Aus-Taste
    const end = root.querySelector(".header-end");
    if (c.power_entity) {
      const on = this._hass.states[c.power_entity]?.state === "on";
      let btn = end.querySelector(".power");
      if (!btn) {
        end.innerHTML = `<button class="power" title="${esc(t.power)}" aria-label="${esc(t.power)}"><ha-icon icon="mdi:power"></ha-icon></button>`;
        btn = end.querySelector(".power");
      }
      btn.classList.toggle("on", on);
    } else if (end.firstChild) {
      end.innerHTML = "";
    }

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

    // Restzeit und Fortschritt
    const tm = this._timing();
    const hasTime = tm.remaining != null;
    root.querySelector(".time").hidden = !hasTime;
    root.querySelector(".rem-label").textContent = t.remaining;
    root.querySelector(".rem").innerHTML = `${this._fmtDur(tm.remaining)} <span class="unit">h</span>`;
    const of = root.querySelector(".of");
    of.textContent = tm.total ? `${t.of} ${this._fmtDur(tm.total)} h` : "";
    const fin = root.querySelector(".finish");
    fin.hidden = c.show_finish_time === false || !tm.finish || !(tm.remaining > 0);
    if (tm.finish) fin.querySelector("span").textContent = `${t.finish} ${this._fmtTime(tm.finish)}`;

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
      root.querySelector(".pct").textContent = `${this._fmt(tm.progress, 0)} %`;
    }
    this._animDone = true;

    // Detailzeilen: Programm, Energie, eigene Zeilen (binäre Sensoren nur wenn „an“)
    const rows = [];
    const h = this._hass;
    if (c.program_entity && h.states[c.program_entity]) {
      rows.push({ entity: c.program_entity, icon: c.program_icon || TYPES[this._type].program, text: this._stateText(c.program_entity) });
    }
    if (c.energy_entity && h.states[c.energy_entity]) {
      rows.push({ entity: c.energy_entity, icon: "mdi:lightning-bolt-outline", label: t.energy, value: this._stateText(c.energy_entity) });
    }
    for (const r of this._rowsList) {
      const st = h.states[r.entity];
      if (!st) continue;
      const name = r.name || st.attributes?.friendly_name || r.entity;
      if (r.entity.startsWith("binary_sensor.")) {
        if (st.state !== "on") continue;
        rows.push({ entity: r.entity, icon: r.icon || st.attributes?.icon, text: name, st });
      } else {
        rows.push({ entity: r.entity, icon: r.icon, label: name, value: this._stateText(r.entity), st });
      }
    }
    this._rowCount = rows.length;
    const rowsEl = root.querySelector(".rows");
    rowsEl.hidden = !rows.length;
    const html = rows
      .map(
        (r, i) => `
        <div class="row" data-entity="${esc(r.entity)}" data-i="${i}">
          <div class="row-ico"></div>
          <div class="row-text">${
            r.text != null ? esc(r.text) : `${esc(r.label)} <span class="row-val">${esc(r.value)}</span>`
          }</div>
        </div>`
      )
      .join("");
    const sig = JSON.stringify(rows.map((r) => [r.entity, r.icon, r.text, r.label, r.value]));
    if (rowsEl.dataset.sig !== sig) {
      rowsEl.dataset.sig = sig;
      rowsEl.innerHTML = html;
      rows.forEach((r, i) => {
        const el = rowsEl.querySelector(`[data-i="${i}"] .row-ico`);
        const st = h.states[r.entity];
        if (!r.icon && st && customElements.get("ha-state-icon")) {
          const si = document.createElement("ha-state-icon");
          si.hass = h;
          si.stateObj = st;
          el.append(si);
        } else {
          const hi = document.createElement("ha-icon");
          hi.icon = r.icon || "mdi:information-outline";
          hi.setAttribute("icon", r.icon || "mdi:information-outline");
          el.append(hi);
        }
      });
    }
  }
}

const STYLE = `
  ha-card.inactive { padding-bottom: 0; }
  ha-card.inactive .icon-wrap { color: var(--secondary-text-color); }
  ha-card.inactive .icon-wrap::before { background: var(--secondary-text-color); opacity: .15; }
  .header-end { display: flex; align-items: center; }
  .header-end:empty { display: none; }
  .power {
    width: 40px; height: 40px; border-radius: 50%; border: none; cursor: pointer; padding: 0;
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 22px;
    color: var(--secondary-text-color);
    background: color-mix(in srgb, var(--secondary-text-color) 12%, transparent);
    transition: background .2s, color .2s;
  }
  .power.on { color: var(--moon-color); background: color-mix(in srgb, var(--moon-color) 18%, transparent); }
  .power:hover { filter: brightness(.95); }
  .power ha-icon { display: flex; }
  .body[hidden], .time[hidden], .progress[hidden], .rows[hidden], .finish[hidden] { display: none; }
  .body { display: flex; flex-direction: column; animation: moon-body-in .35s ease-out both; }
  @keyframes moon-body-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
  .time { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-top: 8px; }
  .time-main { min-width: 0; }
  .time .stat-label { font-size: var(--ha-font-size-xs, 11px); text-transform: uppercase; letter-spacing: .06em; margin-bottom: 4px; }
  .rem {
    font-size: var(--ha-font-size-3xl, 28px); font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.15; color: var(--primary-text-color); font-variant-numeric: tabular-nums; white-space: nowrap;
  }
  .rem .unit { font-size: var(--ha-font-size-l, 16px); }
  .of { font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); margin-top: 2px; }
  .of:empty { display: none; }
  .finish {
    display: flex; align-items: center; gap: 6px; flex: none; padding: 4px 10px;
    border-radius: var(--ha-border-radius-pill, 9999px);
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
    font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-medium, 500);
    color: var(--primary-text-color); white-space: nowrap; --mdc-icon-size: 16px;
  }
  .finish ha-icon { display: flex; color: var(--secondary-text-color); }
  .progress { display: flex; align-items: center; gap: 12px; margin-top: 12px; }
  .track {
    flex: 1; height: 10px; border-radius: 5px; overflow: hidden;
    background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
  }
  .fill {
    height: 100%; width: 0; border-radius: 5px; position: relative; overflow: hidden;
    background: var(--moon-color); opacity: .85;
    transition: width .9s cubic-bezier(.2, .8, .2, 1);
  }
  /* Läuft: dezenter Glanz über dem Balken */
  .fill::after {
    content: ""; position: absolute; inset: 0;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent);
    transform: translateX(-100%); animation: moon-shine 2.4s ease-in-out infinite;
  }
  @keyframes moon-shine { to { transform: translateX(100%); } }
  @media (prefers-reduced-motion: reduce) { .fill::after, .body { animation: none; } }
  .pct {
    flex: none; min-width: 42px; text-align: right; font-size: var(--ha-font-size-m, 14px);
    font-weight: var(--ha-font-weight-medium, 500); color: var(--primary-text-color); font-variant-numeric: tabular-nums;
  }
  .rows {
    display: flex; flex-direction: column; gap: 2px; margin-top: 14px; padding-top: 10px;
    border-top: 1px solid var(--divider-color, rgba(0,0,0,.12));
  }
  .row {
    display: flex; align-items: center; gap: 12px; padding: 4px; margin: 0 -4px;
    border-radius: var(--ha-border-radius-md, 10px); cursor: pointer; transition: background .2s;
  }
  .row:hover { background: color-mix(in srgb, var(--primary-text-color) 5%, transparent); }
  .row-ico {
    width: 36px; height: 36px; flex: none; border-radius: 50%;
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 20px;
    color: var(--secondary-text-color);
    background: color-mix(in srgb, var(--secondary-text-color) 12%, transparent);
  }
  .row:first-child .row-ico { color: var(--moon-color); background: color-mix(in srgb, var(--moon-color) 18%, transparent); }
  .row-ico ha-icon, .row-ico ha-state-icon { display: flex; }
  .row-text {
    flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: var(--ha-font-size-m, 14px); color: var(--primary-text-color);
  }
  .row-val { font-weight: var(--ha-font-weight-bold, 600); margin-left: 4px; }
`;

/* ---------------- Editor ---------------- */

class HaMoonApplianceCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      entities: {
        title: "Weitere Zeilen",
        subTitle: "Zeile bearbeiten",
        addLabel: "Zeile hinzufügen",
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
      total_entity: "Gesamtdauer (optional)",
      progress_entity: "Fortschritt in % (optional)",
      program_entity: "Programm",
      program_icon: "Icon für das Programm",
      energy_entity: "Energie",
      power_entity: "Ein/Aus-Schalter (optional)",
      active_states: "Aktive Zustände (optional)",
      show_progress: "Fortschrittsbalken anzeigen",
      show_finish_time: "Fertig-Zeit anzeigen",
    };
  }

  get _helpers() {
    return {
      entity: "Ist das Gerät aus, bereit oder fertig, zeigt die Karte nur die Kopfzeile.",
      remaining_entity: "Dauer (min, h, s oder HH:MM) oder Zeitstempel der Fertig-Zeit.",
      total_entity: "Leer = aus dem Fortschritt berechnet bzw. aus der Restzeit beim Start gemerkt.",
      progress_entity: "Leer = berechnet aus Gesamtdauer und Restzeit.",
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
          {
            type: "grid",
            name: "",
            schema: [
              { name: "program_entity", selector: { entity: {} } },
              { name: "program_icon", selector: { icon: {} } },
            ],
          },
          { name: "energy_entity", selector: { entity: { domain: "sensor" } } },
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
