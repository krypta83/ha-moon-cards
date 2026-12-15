/**
 * HA Moon Devices Card
 * Alle Geräte, die gerade Strom beziehen – sortiert nach Leistung, mit Anteil und Summe.
 *
 * type: custom:ha-moon-devices-card
 * mode: auto            # auto = alle Leistungssensoren (W/kW) automatisch, manual = eigene Liste
 * source: power         # nur auto: power = alle Leistungssensoren, energy = Geräte aus dem Energie-Dashboard
 * exclude:              # nur auto: ignorierte Entitäten
 *   - sensor.wechselrichter_leistung
 * exclude_integrations: # nur auto: alle Entitäten dieser Integrationen ignorieren
 *   - solaredge
 * entities:             # nur manual
 *   - entity: sensor.waschmaschine_leistung
 *     name: Waschmaschine
 *     icon: mdi:washing-machine
 *     color: blue
 * home_entity: sensor.hausverbrauch_leistung   # optional – für „Nicht erfasst“
 */

import {
  VERSION, ICONS, HEADER_HTML, MoonCardBase, MoonEditorBase,
  statHtml, interactionsSchema, summaryColorSchema, cssColor,
} from "./ha-moon-common.js";

const DEFAULTS = {
  icon: "",
  color: "amber",
  mode: "auto",
  source: "power",
  min_power: 5,
  max_items: 8,
  sort: "power",
  show_inactive: true,
  show_bars: true,
  show_area: true,
  show_untracked: true,
  show_badge: true,
  show_summary: true,
  animate: true,
  decimals: 2,
};

const STRINGS = {
  de: {
    default_title: "Aktive Geräte",
    active: "aktiv",
    none: "Keine Geräte beziehen gerade Strom",
    no_entities: "Keine Geräte gewählt – bitte im Editor hinzufügen",
    off: "Aus",
    more: "weitere",
    total: "Gesamt",
    count: "Aktiv",
    rest: "Nicht erfasst",
    peak: "Grösster",
    of: "von",
  },
  en: {
    default_title: "Active devices",
    active: "active",
    none: "No devices are drawing power right now",
    no_entities: "No devices selected – add them in the editor",
    off: "Off",
    more: "more",
    total: "Total",
    count: "Active",
    rest: "Untracked",
    peak: "Largest",
    of: "of",
  },
};

const PREFS_MS = 30 * 60 * 1000;
const SCAN_MS = 60 * 1000;
const POWER_UNITS = { w: 1, kw: 1000, mw: 1e6 };

/** Leistung in W, null wenn keine Leistung */
function powerOf(st) {
  if (!st) return null;
  const v = parseFloat(st.state);
  if (!Number.isFinite(v)) return null;
  const f = POWER_UNITS[String(st.attributes?.unit_of_measurement || "W").toLowerCase()];
  return f ? v * f : null;
}

const GENERIC_NAME =
  /^(leistung|aktuelle leistung|leistungsaufnahme|wirkleistung|verbrauch|power|current power|active power|consumption|load)$/i;

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

class HaMoonDevicesCard extends MoonCardBase {
  /** Ripple auf der einzelnen Zeile, nicht auf der ganzen Karte */
  get _rippleHit() {
    return ".row";
  }

  constructor() {
    super();
    this._sizeByContent = true;
    this._prefsAt = 0;
    this._scanAt = 0;
    this._candidates = [];
    this._rows = new Map();
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _fallbackIcon() {
    return ICONS.plug;
  }
  get _actionEntity() {
    return this._config?.home_entity || this._list[0]?.entity;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-devices-card-editor");
  }

  static getStubConfig() {
    return { mode: "auto" };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    this._config = { ...DEFAULTS, ...config };
    this._scanAt = 0;
    this._animDone = false;
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!old) {
      this._loadPrefs();
      this._render();
      return;
    }
    const ids = this._watched;
    if (ids.some((e) => old.states[e] !== hass.states[e]) || Date.now() - this._scanAt > SCAN_MS) this._render();
  }

  getCardSize() {
    return 2 + Math.ceil(this._shownCount * 0.9) + (this._config?.show_summary === false ? 0 : 2);
  }

  getGridOptions() {
    const rows = 1 + Math.ceil(this._shownCount * 0.85) + (this._config?.show_summary === false ? 0 : 2);
    return { columns: 6, rows: this._gridRows(Math.max(3, rows)), min_columns: 4, min_rows: 2 };
  }

  get _shownCount() {
    return Math.max(1, Math.min(this._lastShown || 3, Number(this._config?.max_items) || 99));
  }

  /* ---------------- Daten ---------------- */

  /** Energie-Dashboard: Quellen-Sensoren ausschliessen, Geräte mit Leistungssensor übernehmen */
  async _loadPrefs() {
    if (!this._hass || Date.now() - this._prefsAt < PREFS_MS) return;
    this._prefsAt = Date.now();
    try {
      this._prefs = await this._hass.callWS({ type: "energy/get_prefs" });
    } catch (e) {
      this._prefs = null;
    }
    const rate = (s) => s.stat_rate || s.power?.[0]?.stat_rate || s.power_config?.stat_rate;
    this._sourceRates = new Set();
    for (const s of this._prefs?.energy_sources || []) {
      if (rate(s)) this._sourceRates.add(rate(s));
      for (const f of [...(s.flow_from || []), ...(s.flow_to || [])]) if (rate(f)) this._sourceRates.add(rate(f));
    }
    this._energyDevices = (this._prefs?.device_consumption || [])
      .filter((d) => d.stat_rate)
      .map((d) => ({ entity: d.stat_rate, name: d.name }));
    this._scanAt = 0;
    this._render();
  }

  /** Automatisch: alle Leistungssensoren (ohne Quellen, ausgeblendete und Diagnose-Entitäten) */
  _scan() {
    const h = this._hass;
    const c = this._config;
    const exclude = new Set(
      (c.exclude || []).map((e) => (typeof e === "string" ? e : e?.entity)).filter(Boolean)
    );
    if (c.home_entity) exclude.add(c.home_entity);
    const skipInt = new Set(c.exclude_integrations || []);
    for (const e of this._sourceRates || []) exclude.add(e);
    let list;
    if (c.source === "energy") {
      list = (this._energyDevices || []).filter(
        (d) => !exclude.has(d.entity) && !skipInt.has(h.entities?.[d.entity]?.platform)
      );
    } else {
      list = [];
      for (const [id, st] of Object.entries(h.states)) {
        if (!id.startsWith("sensor.") || exclude.has(id)) continue;
        if (st.attributes?.device_class !== "power") continue;
        if (!POWER_UNITS[String(st.attributes.unit_of_measurement || "").toLowerCase()]) continue;
        const reg = h.entities?.[id];
        if (reg && (reg.hidden || reg.entity_category || skipInt.has(reg.platform))) continue;
        list.push({ entity: id });
      }
    }
    this._candidates = list;
    this._scanAt = Date.now();
  }

  /** Konfigurierte bzw. gefundene Geräte */
  get _list() {
    const c = this._config || {};
    if (c.mode === "manual") {
      return (c.entities || []).map((e) => (typeof e === "string" ? { entity: e } : e)).filter((e) => e?.entity);
    }
    return this._candidates;
  }

  /** Entitäten, deren Änderung neu zeichnet */
  get _watched() {
    const ids = this._list.map((d) => d.entity);
    if (this._config?.home_entity) ids.push(this._config.home_entity);
    return ids;
  }

  /** Name: eigener Name, sonst Name der Entität (wie in HA hinterlegt) */
  _nameOf(d) {
    if (d.name) return d.name;
    const h = this._hass;
    const reg = h.entities?.[d.entity];
    const fn = h.states[d.entity]?.attributes?.friendly_name || d.entity;
    const dev = reg?.device_id ? h.devices?.[reg.device_id] : null;
    const devName = dev ? dev.name_by_user || dev.name : "";
    // Name der Entität ohne vorangestellten Gerätenamen (z.B. „Smartplug 01 HomeLab“ → „HomeLab“)
    let own = reg?.name || "";
    if (!own && devName && fn.startsWith(devName + " ")) own = fn.slice(devName.length + 1);
    if (!own) return fn;
    // Allgemeine Namen wie „Leistung“ sagen nichts aus – dann den Gerätenamen verwenden
    if (GENERIC_NAME.test(own.trim())) return devName || fn;
    return own;
  }

  _areaOf(d) {
    const h = this._hass;
    const reg = h.entities?.[d.entity];
    const dev = reg?.device_id ? h.devices?.[reg.device_id] : null;
    const areaId = reg?.area_id || dev?.area_id;
    return areaId ? h.areas?.[areaId]?.name || "" : "";
  }

  _fmtW(w) {
    if (w == null) return "–";
    const a = Math.abs(w);
    return a >= 1000
      ? `${this._fmt(a / 1000, Math.min(this._config.decimals ?? 2, a >= 10000 ? 1 : 2))} <span class="unit">kW</span>`
      : `${this._fmt(a, 0)} <span class="unit">W</span>`;
  }

  /* ---------------- Darstellung ---------------- */

  _render() {
    if (!this._config) return;
    const c = this._config;
    const t = this._t;
    this._ensureCard(
      STYLE,
      `${HEADER_HTML}
      <div class="list"></div>
      <div class="footer stacked">
        ${statHtml("s1", false)}<div class="divider"></div>${statHtml("s2", false)}<div class="divider"></div>${statHtml("s3", false)}
      </div>`
    );
    const root = this.shadowRoot;
    this._applyCommon();
    if (!this._hass) return;
    if (c.mode !== "manual" && Date.now() - this._scanAt > SCAN_MS) this._scan();

    const manual = c.mode === "manual";
    const min = Number(c.min_power ?? DEFAULTS.min_power);
    const all = this._list.map((d, i) => {
      const w = powerOf(this._hass.states[d.entity]);
      return { ...d, i, w: w == null ? null : Math.max(0, w) };
    });
    const active = all.filter((d) => d.w != null && d.w >= min);
    let shown = manual && c.show_inactive !== false ? all : active;
    if (!manual || c.sort !== "config") shown = [...shown].sort((a, b) => (b.w || 0) - (a.w || 0));
    const max = Number(c.max_items) > 0 ? Number(c.max_items) : shown.length;
    const hidden = shown.slice(max);
    shown = shown.slice(0, max);
    this._lastShown = shown.length;

    const total = active.reduce((a, d) => a + d.w, 0);
    const peak = active.reduce((m, d) => Math.max(m, d.w), 0);

    // Kopf: Anzahl aktiv, Badge mit Summe
    root.querySelector(".subtitle").textContent = `${active.length} ${t.active}`;
    const end = root.querySelector(".header-end");
    // Nicht erfasst: Hausverbrauch minus Summe der Geräte
    const home = c.home_entity ? powerOf(this._hass.states[c.home_entity]) : null;
    // Chip: Hausverbrauch (falls angegeben), sonst Summe der Geräte
    const head = home != null ? Math.max(0, home) : active.length ? total : null;
    const badge = c.show_badge !== false && head != null ? `<span class="badge">${this._fmtW(head)}</span>` : "";
    if (end.innerHTML !== badge) end.innerHTML = badge;
    const rest = home != null ? Math.max(0, home - total) : null;
    this._renderList(shown, hidden, peak, rest);

    // Zusammenfassung: Gesamt, Anzahl aktiv, nicht erfasst (mit Hausverbrauch) bzw. grösster Verbraucher
    const footer = root.querySelector(".footer");
    footer.hidden = c.show_summary === false;
    const slots = [
      [t.total, this._fmtW(total)],
      [t.count, `${active.length} <span class="unit">${t.of} ${all.length}</span>`],
      rest != null ? [t.rest, this._fmtW(rest)] : [t.peak, active.length ? this._fmtW(peak) : "–"],
    ];
    slots.forEach(([label, html], i) => {
      root.querySelector(`.s${i + 1}-label`).textContent = label;
      const v = root.querySelector(`.s${i + 1}-value`);
      if (v.innerHTML !== html) v.innerHTML = html;
    });
  }

  /** Zeilen werden wiederverwendet (sanfte Übergänge der Balken) */
  _renderList(shown, hidden, peak, rest = null) {
    const c = this._config;
    const t = this._t;
    const el = this.shadowRoot.querySelector(".list");
    const showRest = rest != null && c.show_untracked !== false && rest >= Number(c.min_power ?? DEFAULTS.min_power);
    // Balken relativ zum grössten Wert (inkl. „Nicht erfasst“)
    const scale = Math.max(peak, showRest ? rest : 0);
    if (!this._list.length || (!shown.length && !showRest)) {
      const msg = !this._list.length && c.mode === "manual" ? t.no_entities : t.none;
      if (el.dataset.msg !== msg) {
        el.innerHTML = `<div class="empty">${esc(msg)}</div>`;
        el.dataset.msg = msg;
        this._rows.clear();
      }
      return;
    }
    if (el.dataset.msg) {
      el.innerHTML = "";
      delete el.dataset.msg;
    }
    const first = !this._animDone && c.animate !== false;
    this._animDone = true;
    const keep = new Set();
    shown.forEach((d, idx) => {
      const key = `${d.entity}#${d.i}`;
      keep.add(key);
      let row = this._rows.get(key);
      if (!row) {
        row = document.createElement("div");
        row.className = "row" + (first ? " enter" : "");
        if (first) {
          row.style.setProperty("--i", idx);
          // Nach dem Einblenden entfernen – sonst startet die Animation bei jedem Umsortieren neu
          row.addEventListener("animationend", () => row.classList.remove("enter"), { once: true });
        }
        row.dataset.entity = d.entity;
        row.innerHTML = `
          <div class="ico"></div>
          <div class="main">
            <div class="line1"><span class="name"></span><span class="val"></span></div>
            <div class="line2"><span class="area"></span></div>
            <div class="track"><div class="fill"></div></div>
          </div>`;
        row.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.dispatchEvent(
            new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: d.entity } })
          );
        });
        this._rows.set(key, row);
      }
      const on = d.w != null && d.w >= Number(c.min_power ?? DEFAULTS.min_power);
      row.classList.toggle("off", !on);
      row.style.setProperty("--c", d.color ? cssColor(d.color) : "var(--moon-color)");
      this._rowIcon(row.querySelector(".ico"), d);
      row.querySelector(".name").textContent = this._nameOf(d);
      const val = on ? this._fmtW(d.w) : t.off;
      const vEl = row.querySelector(".val");
      if (vEl.innerHTML !== val) vEl.innerHTML = val;
      const area = c.show_area !== false ? this._areaOf(d) : "";
      row.querySelector(".area").textContent = area;
      row.querySelector(".line2").hidden = !area;
      row.querySelector(".track").hidden = c.show_bars === false;
      const pct = on && scale > 0 ? Math.max(2, (d.w / scale) * 100) : 0;
      const fill = row.querySelector(".fill");
      if (first && !row.isConnected) {
        fill.style.width = "0%";
        requestAnimationFrame(() => requestAnimationFrame(() => (fill.style.width = `${pct.toFixed(1)}%`)));
      } else {
        fill.style.width = `${pct.toFixed(1)}%`;
      }
      // Reihenfolge: nur verschieben, wenn nötig
      if (el.children[idx] !== row) el.insertBefore(row, el.children[idx] || null);
    });
    for (const [key, row] of this._rows) {
      if (!keep.has(key)) {
        row.remove();
        this._rows.delete(key);
      }
    }
    // Zeile „Nicht erfasst“ (grau) immer zuunterst
    let restRow = el.querySelector(".row.rest");
    if (showRest) {
      if (!restRow) {
        restRow = document.createElement("div");
        restRow.className = "row rest";
        restRow.innerHTML = `
          <div class="ico">${ICONS.home}</div>
          <div class="main">
            <div class="line1"><span class="name"></span><span class="val"></span></div>
            <div class="track"><div class="fill"></div></div>
          </div>`;
        restRow.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.dispatchEvent(
            new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: c.home_entity } })
          );
        });
      }
      restRow.querySelector(".name").textContent = t.rest;
      const rv = this._fmtW(rest);
      const rEl = restRow.querySelector(".val");
      if (rEl.innerHTML !== rv) rEl.innerHTML = rv;
      restRow.querySelector(".track").hidden = c.show_bars === false;
      restRow.querySelector(".fill").style.width = `${scale > 0 ? Math.max(2, (rest / scale) * 100).toFixed(1) : 0}%`;
    } else if (restRow) {
      restRow.remove();
      restRow = null;
    }

    let more = el.querySelector(".more");
    if (hidden.length) {
      if (!more) {
        more = document.createElement("div");
        more.className = "more";
      }
      const w = hidden.reduce((a, d) => a + (d.w || 0), 0);
      more.innerHTML = `+${hidden.length} ${t.more}${w >= 1 ? ` · ${this._fmtW(w)}` : ""}`;
      el.append(more);
    } else if (more) {
      more.remove();
    }
    if (restRow) el.append(restRow);
  }

  /** Icon: eigenes Icon, sonst Icon der Entität (ha-state-icon), sonst Stecker */
  _rowIcon(el, d) {
    const st = this._hass.states[d.entity];
    const key = `${d.icon || ""}|${st ? "s" : ""}`;
    if (el.dataset.k === key && el.firstChild) {
      const si = el.querySelector("ha-state-icon");
      if (si) {
        si.hass = this._hass;
        si.stateObj = st;
      }
      return;
    }
    el.dataset.k = key;
    if (st && customElements.get("ha-state-icon")) {
      const si = document.createElement("ha-state-icon");
      si.hass = this._hass;
      si.stateObj = st;
      if (d.icon) si.icon = d.icon;
      el.replaceChildren(si);
    } else if (d.icon) {
      const hi = document.createElement("ha-icon");
      hi.setAttribute("icon", d.icon);
      hi.icon = d.icon;
      el.replaceChildren(hi);
    } else {
      el.innerHTML = ICONS.plug;
    }
  }
}

const STYLE = `
  .header-end:empty { display: none; }
  .badge {
    flex: none; padding: 4px 12px; border-radius: var(--ha-border-radius-pill, 9999px);
    font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-medium, 500);
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
    color: var(--primary-text-color); white-space: nowrap;
  }
  .badge .unit { color: inherit; }
  /* Übriger Platz der Rasterzelle verteilt sich auf die Zeilen – keine Lücke vor der Zusammenfassung */
  .list { display: flex; flex-direction: column; margin-top: 12px; flex: 1 0 auto; }
  /* Schlichte Trennlinie, beim Überfahren nur das Icon (wie in HA) */
  .row {
    flex: 1 0 auto; display: flex; align-items: center; gap: 12px; padding: 7px 0;
    cursor: pointer; transition: opacity .3s; -webkit-tap-highlight-color: transparent;
  }
  /* Haarlinie, eingerückt ab dem Text (Icon 36px + Abstand 12px), sehr hell */
  .row { position: relative; }
  .row + .row::before {
    content: ""; position: absolute; top: 0; left: 48px; right: 0; height: 1px; pointer-events: none;
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
  }
  .ico { transition: background .2s, color .2s; }
  .row.off { opacity: .45; }
  .ico {
    width: 36px; height: 36px; flex: none; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    color: var(--c); background: color-mix(in srgb, var(--c) 20%, transparent);
    --mdc-icon-size: 20px;
  }
  .row.off .ico { color: var(--secondary-text-color); background: color-mix(in srgb, var(--secondary-text-color) 12%, transparent); }
  .ico svg { width: 20px; height: 20px; }
  .ico ha-state-icon, .ico ha-icon { display: flex; }
  .main { flex: 1; min-width: 0; }
  .line1 { display: flex; align-items: baseline; gap: 8px; }
  .name {
    flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500);
    color: var(--primary-text-color);
  }
  .val {
    flex: none; font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-bold, 600);
    color: var(--primary-text-color); font-variant-numeric: tabular-nums;
  }
  .val .unit { font-size: var(--ha-font-size-s, 12px); }
  .row.off .val { font-weight: var(--ha-font-weight-normal, 400); color: var(--secondary-text-color); }
  .line2 { font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); line-height: 1.3;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .line2[hidden], .track[hidden] { display: none; }
  .track {
    height: 4px; margin-top: 5px; border-radius: 2px;
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent); overflow: hidden;
  }
  .fill {
    height: 100%; border-radius: 2px; background: var(--c);
    transition: width .7s cubic-bezier(.2, .8, .2, 1);
  }
  .row.rest { --c: var(--secondary-text-color); }
  .row.rest .ico { background: color-mix(in srgb, var(--secondary-text-color) 12%, transparent); }
  .row.rest .name, .row.rest .val { color: var(--secondary-text-color); font-weight: var(--ha-font-weight-normal, 400); }
  .row.rest .fill { opacity: .45; }
  .more { padding: 6px 0 0 48px; font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); }
  .more .unit { color: inherit; }
  .empty { padding: 20px 0; text-align: center; color: var(--secondary-text-color); font-size: 14px; }
  @keyframes moon-row-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  .row.enter { animation: moon-row-in .45s cubic-bezier(.2, .8, .2, 1) both; animation-delay: calc(var(--i, 0) * 45ms); }
  .row.enter.off { animation-name: moon-row-in-off; }
  @keyframes moon-row-in-off { from { opacity: 0; transform: translateY(6px); } to { opacity: .45; transform: none; } }
  @media (hover: hover) { .row:hover .ico, .row.off:hover .ico, .row.rest:hover .ico { background: color-mix(in srgb, currentColor 32%, transparent); } }
  @media (prefers-reduced-motion: reduce) { .row.enter { animation: none; } .fill { transition: none; } }
`;

/* ---------------- Editor ---------------- */

const POWER_FILTER = [{ domain: "sensor", device_class: "power" }];

class HaMoonDevicesCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      entities: {
        title: "Geräte",
        subTitle: "Gerät bearbeiten",
        addLabel: "Gerät hinzufügen (Leistungssensor)",
        filter: POWER_FILTER,
        newItem: (entity) => ({ entity }),
        swatch: (item) => (item.color ? cssColor(item.color) : cssColor(this._config.color || DEFAULTS.color)),
        labels: {
          entity: "Leistung (W/kW)",
          name: "Name (leer = Gerätename)",
          icon: "Icon (leer = Icon der Entität)",
          color: "Farbe (leer = Kartenfarbe)",
        },
        itemSchema: () => [
          { name: "entity", required: true, selector: { entity: { filter: POWER_FILTER } } },
          { name: "name", selector: { text: {} } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "icon", selector: { icon: {} } },
              { name: "color", selector: { ui_color: {} } },
            ],
          },
        ],
      },
      exclude: {
        title: "Ignorierte Entitäten",
        subTitle: "Ignorierte Entität",
        addLabel: "Entität ignorieren",
        filter: POWER_FILTER,
        newItem: (entity) => ({ entity }),
        swatch: () => "var(--secondary-text-color)",
        labels: { entity: "Leistung (W/kW)" },
        itemSchema: () => [{ name: "entity", required: true, selector: { entity: { filter: POWER_FILTER } } }],
      },
    };
  }

  /** Ignorierliste als einfache Liste von Entitäten speichern */
  _commit(config) {
    if (Array.isArray(config.exclude)) {
      config.exclude = config.exclude.map((e) => (typeof e === "string" ? e : e?.entity)).filter(Boolean);
      if (!config.exclude.length) delete config.exclude;
    }
    if (Array.isArray(config.entities) && !config.entities.length) delete config.entities;
    super._commit(config);
  }

  get _defaults() {
    const { icon, color, ...rest } = DEFAULTS;
    return rest;
  }

  get _labels() {
    return {
      title: "Titel (leer = Aktive Geräte)",
      icon: "Icon",
      mode: "Geräte",
      source: "Quelle",
      min_power: "Ab Leistung (W) als aktiv",
      max_items: "Maximale Anzahl Zeilen",
      sort: "Sortierung",
      show_inactive: "Inaktive Geräte anzeigen",
      show_bars: "Balken anzeigen",
      show_area: "Bereich anzeigen",
      show_badge: "Leistung im Kopf anzeigen (Hausverbrauch bzw. Summe)",
      show_untracked: "„Nicht erfasst“ als Zeile anzeigen",
      exclude_integrations: "Integrationen ignorieren",
      home_entity: "Hausverbrauch (optional, für „Nicht erfasst“)",
    };
  }

  get _helpers() {
    return {
      source: "Energie-Dashboard: nur Geräte unter „Einzelne Geräte“, die einen Leistungssensor haben.",
      min_power: "Geräte darunter gelten als aus (z.B. Standby).",
      max_items: "0 = alle. Weitere Geräte werden zusammengefasst.",
      home_entity: "Ohne Angabe zeigt die Zusammenfassung den grössten Verbraucher.",
      exclude_integrations: "Alle Leistungssensoren dieser Integrationen werden ausgeblendet.",
    };
  }

  /** Integrationen, die Leistungssensoren liefern (Name übersetzt, sonst Domain) */
  _integrationOptions(config) {
    const h = this._hass;
    const found = new Set(config.exclude_integrations || []);
    for (const [id, st] of Object.entries(h?.states || {})) {
      if (!id.startsWith("sensor.") || st.attributes?.device_class !== "power") continue;
      const p = h.entities?.[id]?.platform;
      if (p) found.add(p);
    }
    const label = (d) => {
      const n = h?.localize?.(`component.${d}.title`);
      return n || d.replace(/_/g, " ").replace(/^./, (x) => x.toUpperCase());
    };
    return [...found].map((d) => ({ value: d, label: label(d) })).sort((a, b) => a.label.localeCompare(b.label));
  }

  _schema(config) {
    const manual = config.mode === "manual";
    const summary = config.show_summary !== false;
    return [
      { name: "title", selector: { text: {} } },
      {
        name: "mode",
        selector: {
          select: {
            mode: "box",
            options: [
              { value: "auto", label: "Automatisch" },
              { value: "manual", label: "Manuell" },
            ],
          },
        },
      },
      ...(manual
        ? []
        : [
            {
              name: "source",
              selector: {
                select: {
                  mode: "dropdown",
                  options: [
                    { value: "power", label: "Alle Leistungssensoren" },
                    { value: "energy", label: "Geräte aus dem Energie-Dashboard" },
                  ],
                },
              },
            },
          ]),
      ...(manual
        ? []
        : [
            {
              name: "exclude_integrations",
              selector: { select: { multiple: true, mode: "dropdown", options: this._integrationOptions(config) } },
            },
          ]),
      { type: "moon_list", name: manual ? "entities" : "exclude" },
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
              { name: "color", selector: { ui_color: { default_color: "amber" } } },
              { name: "min_power", selector: { number: { min: 0, max: 500, step: 1, mode: "box", unit_of_measurement: "W" } } },
              { name: "max_items", selector: { number: { min: 0, max: 50, step: 1, mode: "box" } } },
              ...(manual
                ? [
                    {
                      name: "sort",
                      selector: {
                        select: {
                          mode: "dropdown",
                          options: [
                            { value: "power", label: "Nach Leistung" },
                            { value: "config", label: "Wie in der Liste" },
                          ],
                        },
                      },
                    },
                    { name: "show_inactive", selector: { boolean: {} } },
                  ]
                : []),
              { name: "show_bars", selector: { boolean: {} } },
              { name: "show_area", selector: { boolean: {} } },
              { name: "show_badge", selector: { boolean: {} } },
              { name: "animate", selector: { boolean: {} } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Zusammenfassung",
        icon: "mdi:sigma",
        schema: [
          { name: "show_summary", selector: { boolean: {} } },
          ...(summary
            ? [
                { name: "home_entity", selector: { entity: { filter: POWER_FILTER } } },
                ...(config.home_entity ? [{ name: "show_untracked", selector: { boolean: {} } }] : []),
                ...summaryColorSchema(),
              ]
            : []),
        ],
      },
      interactionsSchema(),
    ];
  }
}

customElements.define("ha-moon-devices-card", HaMoonDevicesCard);
customElements.define("ha-moon-devices-card-editor", HaMoonDevicesCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-devices-card",
  name: "Moon Devices (Aktive Geräte)",
  description: "Alle Geräte, die gerade Strom beziehen – automatisch erkannt oder manuell gewählt",
  preview: true,
});

console.info(`%c HA-MOON-DEVICES-CARD %c v${VERSION} `, "background:#ffc107;color:#000", "");
