/**
 * HA Moon Appliance Card
 * Haushaltsgerät (Waschmaschine, Geschirrspüler, Trockner): inaktiv nur die Kopfzeile,
 * aktiv mit Restzeit, Fortschritt, Fertig-Zeit und Details (Programm, Energie, eigene Zeilen).
 * Luftentfeuchter: fix 6 × 2 – Stromverbrauch und Luftfeuchte, aktiv mit Animation und getönter Karte.
 *
 * type: custom:ha-moon-appliance-card
 * entity: sensor.waschmaschine_status        # Betriebszustand (bestimmt aktiv/inaktiv)
 * appliance_type: washer                     # washer | dishwasher | dryer | dehumidifier
 * power_usage_entity: sensor.entfeuchter_leistung  # nur Luftentfeuchter – Stromverbrauch (W)
 * humidity_entity: sensor.keller_feuchte           # nur Luftentfeuchter – leer = current_humidity der Entität
 * active_opacity: 12                               # nur Luftentfeuchter – Tönung der Karte im Betrieb (%)
 * remaining_entity: sensor.waschmaschine_restzeit   # Dauer (min/h/s, HH:MM) oder Zeitstempel (Fertig um)
 * elapsed_entity: sensor.waschmaschine_verstrichen  # optional – verstrichene Zeit oder Startzeit
 * total_entity: sensor.waschmaschine_dauer          # optional – Gesamtdauer
 * progress_entity: sensor.waschmaschine_fortschritt # optional – Fortschritt in %
 * program_entity: select.waschmaschine_programm
 * energy_entity: sensor.waschmaschine_energie
 * water_entity: sensor.waschmaschine_wasser
 * power_entity: switch.waschmaschine               # optional – Ein/Aus-Taste oben rechts
 * summary_style: tiles                             # tiles (Kacheln mit Hintergrund) | plain
 * summary_columns: auto                            # auto | 2–5
 * summary_color: teal                              # Farbe der Kacheln (leer = neutral), summary_color_custom, summary_opacity
 * entities:                                        # optional – Hinweise als Füllstand-Ringe im Kopf
 *   - entity: binary_sensor.waschmittel_nachfuellen
 *     name: Waschmittel nachfüllen
 */

import {
  VERSION, HEADER_HTML, MoonCardBase, MoonEditorBase, headerSchema, interactionsSchema, summaryStyleSchema,
  TILE_STYLE, tileHtml, summaryCols,
} from "./ha-moon-common.js";

const DEFAULTS = {
  appliance_type: "washer",
  color: "deep-orange",
  show_progress: true,
  show_finish_time: true,
  show_summary: true,
  summary_style: "tiles",
  summary_columns: "auto",
  animate: true,
};

const TYPES = {
  washer: { icon: "mdi:washing-machine", program: "mdi:tshirt-crew-outline" },
  dishwasher: { icon: "mdi:dishwasher", program: "mdi:silverware-fork-knife" },
  dryer: { icon: "mdi:tumble-dryer", program: "mdi:tshirt-crew-outline" },
  dehumidifier: { icon: "mdi:air-humidifier", off: "mdi:air-humidifier-off", program: "mdi:tune-variant" },
};

const STRINGS = {
  de: {
    washer: "Waschmaschine",
    dishwasher: "Geschirrspüler",
    dryer: "Trockner",
    dehumidifier: "Luftentfeuchter",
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
    power_usage: "Leistung",
    humidity: "Feuchte",
  },
  en: {
    washer: "Washer",
    dishwasher: "Dishwasher",
    dryer: "Dryer",
    dehumidifier: "Dehumidifier",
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
    power_usage: "Power",
    humidity: "Humidity",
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
  dehumidifier: `<svg viewBox="0 0 44 44" aria-hidden="true">
    <defs><clipPath id="moon-air"><circle cx="22" cy="22" r="17"/></clipPath></defs>
    <circle class="glass" cx="22" cy="22" r="17"/>
    <g clip-path="url(#moon-air)">
      <g class="flow">
        <path class="air" d="M0 13 q4 -3 8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0"/>
        <path class="air soft" d="M0 19 q4 -3 8 0 t8 0 t8 0 t8 0 t8 0 t8 0 t8 0"/>
      </g>
      <circle class="bubble drop fall" cx="16" cy="25" r="1.6"/><circle class="bubble drop fall b2" cx="23" cy="25" r="1.6"/><circle class="bubble drop fall b3" cx="29" cy="25" r="1.6"/>
      <rect class="water swell" x="0" y="33" width="44" height="12"/>
    </g>
    <circle class="ring" cx="22" cy="22" r="19.5"/>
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
    this._compactBelow = 340; // schmale Karte: kleinere Hinweis-Ringe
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
    // details_style (1.39.0) heisst jetzt wie bei den anderen Karten summary_style
    const { details_style, ...rest } = config;
    this._config = { ...DEFAULTS, ...(details_style && !rest.summary_style ? { summary_style: details_style } : {}), ...rest };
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

  /** Startgrösse, bis gemessen ist: 4 Reihen (Hinweise stehen im Kopf) */
  getCardSize() {
    if (this._type === "dehumidifier") return 2;
    if (this._active === false) return 1;
    return 4;
  }

  getGridOptions() {
    if (this._type === "dehumidifier") return { columns: 6, rows: 2, min_columns: 4, min_rows: 2 };
    return { columns: 6, rows: this._gridRows(this.getCardSize()), min_columns: 4, min_rows: 1 };
  }

  get _rowsList() {
    return (this._config?.entities || []).map((e) => (typeof e === "string" ? { entity: e } : e)).filter((e) => e?.entity);
  }

  get _watched() {
    const c = this._config || {};
    return [
      c.entity, c.remaining_entity, c.elapsed_entity, c.total_entity, c.progress_entity, c.program_entity,
      c.energy_entity, c.water_entity, c.power_entity, c.power_usage_entity, c.humidity_entity,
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
    const ty = TYPES[this._type];
    if (!icon) this._config = { ...c, icon: this._active === false && ty.off ? ty.off : ty.icon };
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
        <div class="details moon-tiles"></div>
      </div>
      <div class="dh moon-tiles" hidden></div>`
    );
    const root = this.shadowRoot;
    if (created) {
      root.querySelector(".header-end").addEventListener("click", (ev) => {
        // Hinweis-Ring: Detailansicht
        const hint = ev.composedPath().find((n) => n.classList?.contains("hint"));
        if (hint) {
          ev.stopPropagation();
          this.dispatchEvent(
            new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: hint.dataset.entity } })
          );
          return;
        }
        if (!ev.composedPath().some((el) => el.classList?.contains("power"))) return;
        ev.stopPropagation();
        this._hass?.callService("homeassistant", "toggle", { entity_id: this._config.power_entity });
      });
      // Klick auf eine Kennzahl öffnet deren Detailansicht
      for (const sel of [".details", ".dh"]) {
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
    // Kacheln der Details: Stil und Farbe wie die Zusammenfassung der anderen Karten (summary_style, summary_color …)
    this._applyTiles(root.querySelector(".details"));
    if (!this._hass) return;
    const h = this._hass;

    const active = this._isActive();
    const wasActive = this._active;
    this._active = active;
    card.classList.toggle("inactive", !active);
    root.querySelector(".body").hidden = !active;
    root.querySelector(".subtitle").textContent = c.entity && h.states[c.entity] ? this._stateText(c.entity) : t.off;

    // Icon je nach Zustand (Luftentfeuchter: eigenes Aus-Icon) vor der Animation setzen
    if (this._type === "dehumidifier" && wasActive !== active) this._renderHeader();

    // Kopf rechts: Animation (läuft) und Ein/Aus-Taste.
    // Schmale Karte: die Animation ersetzt das Icon in gleicher Grösse, statt rechts Platz zu brauchen
    const end = root.querySelector(".header-end");
    const run = active && c.animate !== false ? this._type : "";
    const small = card.classList.contains("compact");
    this._animSmall = small;
    const anim = small ? "" : run;
    const iconWrap = root.querySelector(".icon-wrap");
    let iconAnim = iconWrap.querySelector(".icon-anim");
    if (run && small) {
      if (!iconAnim) {
        iconAnim = document.createElement("div");
        iconAnim.className = "anim icon-anim";
        iconWrap.append(iconAnim);
      }
      if (iconAnim.dataset.type !== run) {
        iconAnim.dataset.type = run;
        iconAnim.innerHTML = ANIM[run];
      }
    } else if (iconAnim) {
      iconAnim.remove();
    }
    iconWrap.classList.toggle("animated", !!(run && small));
    let animEl = end.querySelector(".anim");
    if (anim) {
      if (!animEl) {
        animEl = document.createElement("div");
        animEl.className = "anim";
        // Reihenfolge: Hinweis-Ringe, Animation, Ein/Aus
        const hints = end.querySelector(".hints");
        if (hints) hints.after(animEl);
        else end.prepend(animEl);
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
    this._renderHints(end);

    // Luftentfeuchter: fix 6 × 2 – Stromverbrauch links, Luftfeuchte rechts, aktiv getönt
    const dh = this._type === "dehumidifier";
    const dhEl = root.querySelector(".dh");
    dhEl.hidden = !dh;
    card.classList.toggle("dehumidifier", dh);
    card.classList.toggle("tint", dh && active);
    card.classList.toggle("still", c.animate === false);
    if (dh) {
      root.querySelector(".body").hidden = true;
      const st = h.states[c.entity];
      const action = st?.attributes?.action;
      if (active && action && h.formatEntityAttributeValue) {
        try {
          root.querySelector(".subtitle").textContent = h.formatEntityAttributeValue(st, "action");
        } catch (e) {
          /* ältere HA-Versionen */
        }
      }
      const op = Number(c.active_opacity);
      if (c.active_opacity != null && c.active_opacity !== "" && Number.isFinite(op)) {
        card.style.setProperty("--dh-op", `${Math.max(0, Math.min(100, op))}%`);
      } else card.style.removeProperty("--dh-op");
      // Kacheln wie bei den anderen Geräten: Stromverbrauch und Luftfeuchte
      const items = [];
      const pw = c.power_usage_entity && h.states[c.power_usage_entity];
      if (c.power_usage_entity) {
        items.push({ entity: c.power_usage_entity, icon: "mdi:lightning-bolt", label: t.power_usage,
          value: !active ? esc(t.off) : pw ? this._valueHtml(c.power_usage_entity) : "–", off: !active });
      }
      if (c.humidity_entity && h.states[c.humidity_entity]) {
        items.push({ entity: c.humidity_entity, icon: "mdi:water-percent", label: t.humidity, value: this._valueHtml(c.humidity_entity) });
      } else if (Number.isFinite(parseFloat(st?.attributes?.current_humidity))) {
        items.push({ entity: c.entity, icon: "mdi:water-percent", label: t.humidity,
          value: `${this._fmt(parseFloat(st.attributes.current_humidity), 0)} <span class="unit">%</span>` });
      }
      this._applyTiles(dhEl);
      dhEl.style.setProperty("--cols", String(summaryCols(0, items.length, c.summary_columns)));
      dhEl.hidden = !items.length;
      const html = items
        .map((it) => tileHtml({
          attrs: ` data-entity="${esc(it.entity)}"`,
          cls: it.off ? "off" : "",
          icon: `<ha-icon icon="${esc(it.icon)}"></ha-icon>`,
          value: it.value,
          label: esc(it.label),
        }))
        .join("");
      if (dhEl.dataset.sig !== html) {
        dhEl.dataset.sig = html;
        dhEl.innerHTML = html;
      }
      this._rowCount = 0;
      this._onResize();
      return;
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
            (it) => tileHtml({
              attrs: it.entity ? ` data-entity="${esc(it.entity)}"` : "",
              icon: `<ha-icon icon="${esc(it.icon)}"></ha-icon>`,
              value: it.value,
              label: esc(it.label),
            })
          )
          .join("")
      : "";
    if (details.dataset.sig !== html) {
      details.dataset.sig = html;
      details.innerHTML = html;
    }
    this._onResize();
  }

  /** Details immer nebeneinander: Spalten fest oder so viele, wie Platz haben */
  _onResize() {
    // Breite über/unter der Schwelle: Animation zwischen Icon und rechtem Kopf umsetzen
    const hc = this.shadowRoot?.querySelector("ha-card");
    if (hc && this._animSmall !== undefined && hc.classList.contains("compact") !== this._animSmall) {
      this._render();
      return;
    }
    // Luftentfeuchter: in der kleinen Karte (6 × 2) Kacheln ohne Icon, erst bei mehr Platz mit Icon
    const card = this.shadowRoot?.querySelector("ha-card.dehumidifier");
    if (card) {
      const r = card.getBoundingClientRect();
      card.classList.toggle("dh-small", r.width > 0 && r.width < 360 && r.height < 170);
    }
    const details = this.shadowRoot?.querySelector(".details");
    if (!details) return;
    const w = details.clientWidth || Math.max(0, (this._width || 0) - 24);
    this._cols = summaryCols(w, this._rowCount, this._config?.summary_columns);
    details.style.setProperty("--cols", String(this._cols));
  }

  /** Hinweise als Füllstand-Ringe im Kopf (links neben Animation und Ein/Aus-Taste).
   * Zahl in %: Ring zeigt den Füllstand, ab warn_below (Standard 20 %) orange.
   * Binärer Sensor: „an“ = Warnung (z.B. Salz nachfüllen). Sonst voller Ring, Wert im Tooltip. */
  _renderHints(end) {
    const h = this._hass;
    const items = [];
    for (const r of this._rowsList) {
      const st = h.states[r.entity];
      if (!st) continue;
      const name = r.name || st.attributes?.friendly_name || r.entity;
      const isBin = r.entity.startsWith("binary_sensor.");
      const v = parseFloat(st.state);
      const pctUnit = st.attributes?.unit_of_measurement === "%";
      let pct = 100;
      let warn = false;
      if (isBin) warn = st.state === "on";
      else if (Number.isFinite(v) && pctUnit) {
        pct = Math.max(0, Math.min(100, v));
        const lim = r.warn_below === "" || r.warn_below == null ? 20 : Number(r.warn_below);
        warn = Number.isFinite(lim) && v <= lim;
      }
      const icon = r.icon || st.attributes?.icon || (isBin ? "mdi:alert-circle-outline" : "mdi:information-outline");
      const text = isBin ? (warn ? name : `${name}: OK`) : `${name} ${this._stateText(r.entity)}`;
      items.push({ entity: r.entity, icon, pct, warn, text });
    }
    const C = 2 * Math.PI * 15;
    const html = items
      .map(
        (it) => `<button class="hint${it.warn ? " warn" : ""}" data-entity="${esc(it.entity)}" title="${esc(it.text)}" aria-label="${esc(it.text)}">
          <svg viewBox="0 0 36 36"><circle class="bg" cx="18" cy="18" r="15"/><circle class="fg" cx="18" cy="18" r="15" stroke-dasharray="${((C * it.pct) / 100).toFixed(1)} ${C.toFixed(1)}"/></svg>
          <ha-icon icon="${esc(it.icon)}"></ha-icon></button>`
      )
      .join("");
    let wrap = end.querySelector(".hints");
    if (!html) {
      wrap?.remove();
      return;
    }
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "hints";
      end.prepend(wrap);
    }
    if (wrap.dataset.sig !== html) {
      wrap.dataset.sig = html;
      wrap.innerHTML = html;
    }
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
  /* Luftentfeuchter: immer zwei Zeilen, aktiv leicht in der Kartenfarbe getönt */
  ha-card.tint {
    background: color-mix(in srgb, var(--moon-color) var(--dh-op, 12%), var(--ha-card-background, var(--card-background-color, #fff)));
  }
  /* Im Betrieb: Rahmen in der Kartenfarbe, Puls-Ring und Tropfen-Plakette am Icon (wie das Fahrzeug beim Laden) */
  ha-card.tint { border: 1px solid color-mix(in srgb, var(--moon-color) 25%, transparent); }
  ha-card.tint .icon-wrap { animation: moon-ring 2s ease-out infinite; }
  @keyframes moon-ring {
    0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--moon-color) 55%, transparent); }
    100% { box-shadow: 0 0 0 10px transparent; }
  }
  ha-card.tint .icon-wrap::after {
    content: ""; position: absolute; right: -4px; bottom: -4px; width: 18px; height: 18px; border-radius: 50%; pointer-events: none;
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath fill='white' d='M12 3.8s-6 6.6-6 10.7a6 6 0 0 0 12 0c0-4.1-6-10.7-6-10.7z'/%3E%3C/svg%3E") center / 11px no-repeat, var(--moon-color);
    box-shadow: 0 0 0 2px var(--card-background-color, var(--ha-card-background, #fff));
    animation: moon-badge 1.6s ease-in-out infinite;
  }
  @keyframes moon-badge { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.15); } }
  ha-card.tint.still .icon-wrap, ha-card.tint.still .icon-wrap::after { animation: none; }
  @media (prefers-reduced-motion: reduce) { ha-card.tint .icon-wrap, ha-card.tint .icon-wrap::after { animation: none; } }
  /* Kacheln so hoch wie die Tasten der HA-Kachel (42px), unten der normale Innenabstand */
  ha-card.dehumidifier, ha-card.dehumidifier.inactive { padding-bottom: 10px; }
  .dh { margin-top: auto; padding-top: 8px; }
  ha-card .dh .moon-tile { min-height: 42px; box-sizing: border-box; }
  ha-card .dh.tiles .moon-tile { padding: 3px 8px; }
  .dh .mt-value, .dh .mt-label { line-height: 1.25; }
  ha-card.dh-small .dh .mt-icon { display: none; }
  ha-card.dh-small .dh.tiles .moon-tile { padding: 3px 12px; }
  ha-card.inactive .dh .mt-icon { --tc: var(--secondary-text-color); }
  ha-card.inactive .dh .mt-value { color: var(--secondary-text-color); }
  ha-card.inactive .icon-wrap { color: var(--secondary-text-color); }
  ha-card.inactive .icon-wrap::before { background: var(--secondary-text-color); opacity: .15; }
  .header-end { display: flex; align-items: center; gap: 10px; }

  /* Animation je Gerätetyp, solange es läuft */
  .anim { width: 44px; height: 44px; flex: none; color: var(--moon-color); animation: moon-body-in .35s ease-out both; }
  /* Schmale Karte: Animation statt Icon, gleiche Grösse wie das Icon */
  .icon-wrap.animated > :not(.icon-anim) { display: none; }
  .icon-wrap .icon-anim {
    position: absolute; inset: 0; width: 100%; height: 100%; border-radius: inherit; overflow: hidden;
  }
  .icon-wrap .icon-anim svg { position: absolute; inset: -4px; width: calc(100% + 8px); height: calc(100% + 8px); }
  .icon-anim .glass, .icon-anim .ring { display: none; }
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
  .anim .air { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; opacity: .55; }
  .anim .air.soft { opacity: .35; }
  .anim .flow { animation: moon-flow 2.6s linear infinite; }
  .anim .bubble.fall { animation-name: moon-fall; animation-duration: 2.4s; }
  .anim .swell { animation: moon-swell 6s ease-in-out infinite; }
  @keyframes moon-flow { to { transform: translateX(-16px); } }
  @keyframes moon-fall { 0% { transform: translateY(-4px); opacity: 0; } 30% { opacity: 1; } 100% { transform: translateY(10px); opacity: 0; } }
  @keyframes moon-swell { 0%, 100% { transform: translateY(2px); } 50% { transform: translateY(-1px); } }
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
  .body[hidden], .values[hidden], .progress[hidden], .fin[hidden] { display: none; }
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
  /* Hinweise: Füllstand-Ringe im Kopf, Warnung orange mit Punkt */
  .hints { display: flex; align-items: center; gap: 4px; }
  .hint {
    position: relative; width: 36px; height: 36px; flex: none; border: none; margin: 0; padding: 0; cursor: pointer;
    display: flex; align-items: center; justify-content: center; border-radius: 50%; background: none;
    color: var(--secondary-text-color); --mdc-icon-size: 16px; -webkit-tap-highlight-color: transparent;
    transition: background .2s;
  }
  .hint svg { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); }
  .hint circle { fill: none; stroke-width: 3; }
  .hint .bg { stroke: color-mix(in srgb, var(--primary-text-color) 8%, transparent); }
  .hint .fg { stroke: var(--moon-color); stroke-linecap: round; transition: stroke-dasharray .6s ease; }
  .hint ha-icon { display: flex; align-items: center; justify-content: center; width: 16px; height: 16px; line-height: 0; }
  .hint.warn { color: var(--warning-color, #ffa600); }
  .hint.warn .fg { stroke: var(--warning-color, #ffa600); }
  .hint.warn::after {
    content: ""; position: absolute; top: 1px; right: 1px; width: 9px; height: 9px; border-radius: 50%;
    background: var(--warning-color, #ffa600); box-shadow: 0 0 0 2px var(--card-background-color, var(--ha-card-background, #fff));
  }
  ha-card.inactive .hint:not(.warn) .fg { stroke: var(--secondary-text-color); opacity: .6; }
  @media (hover: hover) { .hint:hover { background: color-mix(in srgb, var(--primary-text-color) 6%, transparent); } }
  .hint:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 1px; }
  /* Schmale Karte: kleinere Ringe, damit der Titel Platz behält */
  ha-card.compact .hint { width: 30px; height: 30px; --mdc-icon-size: 14px; }
  ha-card.compact .hint ha-icon { width: 14px; height: 14px; }
  ha-card.compact .hints { gap: 2px; }
  /* Details (Programm, Energie, Wasser) als Kacheln nebeneinander – Stil und Raster aus TILE_STYLE.
     Ist die Karte höher als der Inhalt, verteilt sich der Platz über und unter den Kacheln */
  .details { margin-top: 14px; flex: 1 0 auto; }
  ha-card > .body:last-child .details:not(.tiles):last-child { margin-bottom: -6px; }
${TILE_STYLE}`;

/* ---------------- Editor ---------------- */

const TYPE_SCHEMA = {
  name: "appliance_type",
  selector: {
    select: {
      mode: "dropdown",
      options: [
        { value: "washer", label: "Waschmaschine" },
        { value: "dishwasher", label: "Geschirrspüler" },
        { value: "dryer", label: "Trockner" },
        { value: "dehumidifier", label: "Luftentfeuchter" },
      ],
    },
  },
};

class HaMoonApplianceCardEditor extends MoonEditorBase {
  /** Luftentfeuchter: nur Zustand, Stromverbrauch, Luftfeuchte (keine Zeiten und Details) */
  _dhSchema() {
    return [
      { name: "entity", required: true, selector: { entity: {} } },
      TYPE_SCHEMA,
      { name: "power_usage_entity", selector: { entity: { domain: "sensor" } } },
      { name: "humidity_entity", selector: { entity: { domain: "sensor" } } },
      headerSchema({ color: { ui_color: { default_color: "deep-orange" } } }),
      {
        type: "expandable",
        name: "",
        title: "Details",
        icon: "mdi:format-list-bulleted",
        schema: summaryStyleSchema(),
      },
      {
        type: "expandable",
        name: "",
        title: "Steuerung & Status",
        icon: "mdi:power",
        schema: [
          { name: "power_entity", selector: { entity: { domain: ["switch", "input_boolean", "light", "humidifier"] } } },
          { name: "active_states", selector: { select: { multiple: true, custom_value: true, options: [] } } },
        ],
      },
      { type: "moon_list", name: "entities" },
      {
        type: "expandable",
        name: "",
        title: "Darstellung",
        icon: "mdi:palette",
        schema: [
          { name: "active_opacity", selector: { number: { min: 0, max: 50, step: 1, mode: "slider", unit_of_measurement: "%" } } },
          { name: "animate", selector: { boolean: {} } },
        ],
      },
      interactionsSchema(),
    ];
  }

  get _lists() {
    return {
      entities: {
        title: "Hinweise",
        subTitle: "Hinweis bearbeiten",
        addLabel: "Hinweis hinzufügen (z.B. Salz, Klarspüler)",
        newItem: (entity) => ({ entity }),
        labels: {
          entity: "Entität",
          name: "Name (leer = Name der Entität)",
          icon: "Icon (leer = Icon der Entität)",
          warn_below: "Warnung ab (%, Standard 20)",
        },
        itemSchema: () => [
          { name: "entity", required: true, selector: { entity: {} } },
          { name: "name", selector: { text: {} } },
          { name: "icon", selector: { icon: {} } },
          { name: "warn_below", selector: { number: { min: 0, max: 100, step: 1, mode: "box", unit_of_measurement: "%" } } },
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
      program_icon: "Icon des Programms (leer = passend zum Gerätetyp)",
      energy_entity: "Energie",
      power_usage_entity: "Stromverbrauch (W)",
      humidity_entity: "Luftfeuchte (optional)",
      active_opacity: "Tönung der Karte im Betrieb",
      power_entity: "Ein/Aus-Schalter (optional)",
      active_states: "Aktive Zustände (optional)",
      show_progress: "Fortschrittsbalken anzeigen",
      show_finish_time: "Fertig-Zeit anzeigen",
      animate: "Animationen (Gerät im Kopf, Fortschritt)",
      show_summary: "Details anzeigen",
      summary_style: "Stil der Details",
      summary_columns: "Details nebeneinander",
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
      active_opacity: "Wie stark die Kartenfarbe den Hintergrund färbt, solange das Gerät läuft (Standard 12 %).",
      humidity_entity: "Leer = aktuelle Luftfeuchte der Gerät-Entität (Attribut current_humidity).",
      active_states: "Leer = automatisch. Sonst gilt das Gerät nur in diesen Zuständen als aktiv (z.B. run).",
    };
  }

  _schema(config = {}) {
    if (config.appliance_type === "dehumidifier") return this._dhSchema();
    return [
      { name: "entity", required: true, selector: { entity: {} } },
      TYPE_SCHEMA,
      headerSchema({ color: { ui_color: { default_color: "deep-orange" } } }),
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
          { name: "program_entity", selector: { entity: {} } },
          { name: "program_icon", selector: { icon: {} } },
          { name: "energy_entity", selector: { entity: { domain: "sensor" } } },
          { name: "water_entity", selector: { entity: { domain: "sensor" } } },
          ...summaryStyleSchema(),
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
