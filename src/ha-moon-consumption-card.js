/**
 * HA Moon Consumption Card
 * Heutiger Hausverbrauch pro Stunde, aufgeteilt nach Herkunft (Solar, Batterie, Netz),
 * berechnet aus den Quellen des Energie-Dashboards – mit Vergleich zu gestern.
 *
 * type: custom:ha-moon-consumption-card
 * entity: sensor.hausverbrauch_energie   # optional – sonst aus dem Energie-Dashboard berechnet
 */

import {
  VERSION, ICONS, HEADER_HTML, MoonCardBase, MoonEditorBase,
  statHtml, interactionsSchema, summaryColorSchema, startOfDay, addDays, toMs,
} from "./ha-moon-common.js";

const DEFAULTS = {
  icon: "",
  color: "purple",
  bar_opacity: 0.85,
  decimals: 2,
  show_sources: true,
  show_yesterday: true,
  show_badge: true,
  show_summary: true,
  show_tooltip: true,
  hover_readouts: true,
};

// Herkunft des Verbrauchs: Farben wie im Energie-Dashboard
const SOURCES = {
  solar: "var(--energy-solar-color, #ff9800)",
  battery: "var(--energy-battery-out-color, #4db6ac)",
  grid: "var(--energy-grid-consumption-color, #488fc2)",
};

const STRINGS = {
  de: {
    default_title: "Hausverbrauch",
    today: "Heute",
    vs_yesterday: "ggü. gestern",
    so_far: "Heute bisher",
    autarky: "Autarkie",
    yesterday: "Gestern",
    consumption: "Verbrauch",
    solar: "Aus Solar",
    battery: "Aus Batterie",
    grid: "Aus Netz",
    peak: "Spitze",
    peak_time: "Spitze um",
    no_entity: "Keine Verbrauchsdaten gefunden – bitte Entität wählen oder das Energie-Dashboard einrichten",
    no_data: "Keine Statistikdaten vorhanden",
    loading: "Lade Daten …",
  },
  en: {
    default_title: "Home consumption",
    today: "Today",
    vs_yesterday: "vs. yesterday",
    so_far: "Today so far",
    autarky: "Self-sufficiency",
    yesterday: "Yesterday",
    consumption: "Consumption",
    solar: "From solar",
    battery: "From battery",
    grid: "From grid",
    peak: "Peak",
    peak_time: "Peak at",
    no_entity: "No consumption data found – select an entity or set up the energy dashboard",
    no_data: "No statistics available",
    loading: "Loading …",
  },
};

const REFRESH_MS = 5 * 60 * 1000;
const PREFS_MS = 30 * 60 * 1000;
const pad = (x) => String(x).padStart(2, "0");

class HaMoonConsumptionCard extends MoonCardBase {
  constructor() {
    super();
    this._data = null;
    this._error = null;
    this._lastFetch = 0;
    this._prefsAt = 0;
    this._fetching = false;
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _fallbackIcon() {
    return ICONS.home;
  }
  /** Detailansicht: eigene Entität, sonst Netzbezug aus dem Energie-Dashboard */
  get _actionEntity() {
    return this._config?.entity || this._sources?.grid_in[0] || this._sources?.solar[0];
  }

  static getConfigElement() {
    return document.createElement("ha-moon-consumption-card-editor");
  }

  static getStubConfig() {
    return {};
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    const prev = this._config;
    this._config = { ...DEFAULTS, ...config };
    if (!prev || prev.entity !== this._config.entity || prev.show_yesterday !== this._config.show_yesterday) {
      this._data = null;
      this._lastFetch = 0;
      this._animDone = false;
      this._fetch();
    }
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    const ent = this._config?.entity;
    const changed = !old || (ent && old.states[ent] !== hass.states[ent]);
    if (changed && Date.now() - this._lastFetch > REFRESH_MS) this._fetch();
    if (!old) this._render();
    else if (changed) this._renderHeader();
  }

  connectedCallback() {
    super.connectedCallback();
    this._timer = setInterval(() => this._fetch(), REFRESH_MS);
    this._fetch();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._timer);
  }

  _onResize() {
    this._renderChart();
  }

  getCardSize() {
    return this._config?.show_summary === false ? 5 : 6;
  }

  getGridOptions() {
    const summary = this._config?.show_summary !== false;
    return { columns: 6, rows: summary ? 6 : 5, min_columns: 4, min_rows: 4 };
  }

  /* ---------------- Daten ---------------- */

  /** Energiezähler aus dem Energie-Dashboard (Netz, Solar, Batterie) */
  async _loadPrefs() {
    if (this._prefs !== undefined && Date.now() - this._prefsAt < PREFS_MS) return;
    this._prefsAt = Date.now();
    try {
      this._prefs = await this._hass.callWS({ type: "energy/get_prefs" });
    } catch (e) {
      this._prefs = null; // Energie-Dashboard nicht eingerichtet
    }
    const src = { grid_in: [], grid_out: [], solar: [], bat_out: [], bat_in: [] };
    const add = (key, id) => id && !src[key].includes(id) && src[key].push(id);
    for (const s of this._prefs?.energy_sources || []) {
      if (s.type === "grid") {
        for (const f of s.flow_from || []) add("grid_in", f.stat_energy_from);
        for (const f of s.flow_to || []) add("grid_out", f.stat_energy_to);
        add("grid_in", s.stat_energy_from);
        add("grid_out", s.stat_energy_to);
      } else if (s.type === "solar") {
        add("solar", s.stat_energy_from);
      } else if (s.type === "battery") {
        add("bat_out", s.stat_energy_from);
        add("bat_in", s.stat_energy_to);
      }
    }
    this._sources = src;
  }

  /** Modus: eigene Entität oder Berechnung aus dem Energie-Dashboard */
  get _mode() {
    if (this._config?.entity) return "entity";
    const s = this._sources;
    if (s && (s.grid_in.length || s.solar.length || s.bat_out.length)) return "energy";
    return null;
  }

  async _loadStats(ids, start, end, period) {
    const res = await this._hass.callWS({
      type: "recorder/statistics_during_period",
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      statistic_ids: ids,
      period,
      types: ["change"],
      units: { energy: "kWh" },
    });
    const out = {};
    for (const id of ids) {
      const m = new Map();
      for (const r of res?.[id] || []) m.set(toMs(r.start), Math.max(0, r.change || 0));
      out[id] = m;
    }
    return out;
  }

  /** Verbrauch pro Zeitabschnitt und Herkunft, summiert auf Stunden */
  _hourly(stats) {
    const home = new Array(24).fill(0);
    const parts = { solar: new Array(24).fill(0), battery: new Array(24).fill(0), grid: new Array(24).fill(0) };
    const times = new Set();
    for (const m of Object.values(stats)) for (const t of m.keys()) times.add(t);
    const sum = (ids, t) => ids.reduce((acc, id) => acc + (stats[id]?.get(t) || 0), 0);
    for (const t of times) {
      const h = new Date(t).getHours();
      if (this._mode === "entity") {
        home[h] += sum([this._config.entity], t);
        continue;
      }
      const s = this._sources;
      const gi = sum(s.grid_in, t), go = sum(s.grid_out, t), so = sum(s.solar, t);
      const bo = sum(s.bat_out, t), bi = sum(s.bat_in, t);
      // Hausverbrauch = Bezug + Solar − Einspeisung + Entladung − Ladung
      const total = Math.max(0, gi + so - go + bo - bi);
      const fromSolar = Math.min(total, Math.max(0, so - go - bi));
      const fromBattery = Math.min(total - fromSolar, bo);
      home[h] += total;
      parts.solar[h] += fromSolar;
      parts.battery[h] += fromBattery;
      parts.grid[h] += total - fromSolar - fromBattery;
    }
    return { home, parts, count: times.size };
  }

  async _fetch() {
    if (!this._hass || !this._config || this._fetching || !this.isConnected) return;
    this._fetching = true;
    this._lastFetch = Date.now();
    try {
      await this._loadPrefs();
      const mode = this._mode;
      if (!mode) {
        this._data = null;
        this._error = null;
        return;
      }
      const s = this._sources;
      const ids =
        mode === "entity"
          ? [this._config.entity]
          : [...new Set([...s.grid_in, ...s.grid_out, ...s.solar, ...s.bat_out, ...s.bat_in])];
      const start = startOfDay(new Date());
      const end = addDays(start, 1);
      let today = this._hourly(await this._loadStats(ids, start, end, "5minute"));
      if (!today.count) today = this._hourly(await this._loadStats(ids, start, end, "hour"));

      let yesterday = null;
      if (this._config.show_yesterday !== false) {
        try {
          const y = this._hourly(await this._loadStats(ids, addDays(start, -1), start, "hour"));
          if (y.count) yesterday = y.home;
        } catch (e) {
          yesterday = null;
        }
      }
      const hasSplit = mode === "energy";
      this._data = {
        actual: today.home,
        parts: hasSplit ? today.parts : null,
        yesterday,
        hasData: today.count > 0,
        hasSolar: hasSplit && s.solar.length > 0,
        hasBattery: hasSplit && s.bat_out.length > 0,
      };
      this._error = null;
    } catch (e) {
      this._error = e?.message || String(e);
    } finally {
      this._fetching = false;
      this._render();
    }
  }

  /** Autarkie: Anteil des Verbrauchs, der nicht aus dem Netz kommt */
  get _showAutarky() {
    const d = this._data;
    return !!(d?.parts && (d.hasSolar || d.hasBattery));
  }

  _autarky(total, grid) {
    return total > 0.0005 ? Math.max(0, Math.min(100, (1 - grid / total) * 100)) : null;
  }

  /** Kennzahlen des Tages */
  get _stats() {
    const d = this._data;
    if (!d) return null;
    const now = new Date();
    const curH = now.getHours();
    const sum = (arr) => arr.reduce((acc, v) => acc + v, 0);
    const total = sum(d.actual);
    let peak = 0, peakH = null;
    d.actual.forEach((v, h) => {
      if (v > peak) (peak = v), (peakH = h);
    });
    const parts = d.parts ? { solar: sum(d.parts.solar), battery: sum(d.parts.battery), grid: sum(d.parts.grid) } : null;
    let yesterdayTotal = null, deviation = null;
    if (d.yesterday) {
      yesterdayTotal = sum(d.yesterday);
      const soFar = sum(d.yesterday.slice(0, curH)) + d.yesterday[curH] * (now.getMinutes() / 60);
      if (soFar > 0.05) deviation = (total / soFar - 1) * 100;
    }
    const autarky = parts ? this._autarky(total, parts.grid) : null;
    return { total, peak, peakH, parts, yesterdayTotal, deviation, autarky, curH };
  }

  /* ---------------- Darstellung ---------------- */

  _render() {
    if (!this._config) return;
    const c = this._config;
    const t = this._t;
    this._ensureCard(
      STYLE,
      `${HEADER_HTML}
      <div class="values">
        <div class="val-block">
          <div class="stat-label today-label"></div>
          <div class="kpi-value today-value"></div>
        </div>
        <div class="val-block right side-block">
          <div class="stat-label side-label"></div>
          <div class="kpi-value side-value"></div>
        </div>
      </div>
      <div class="chart bars"><div class="plot"></div><div class="tooltip" hidden></div></div>
      <div class="footer stacked">
        ${statHtml("s1", false)}<div class="divider"></div>${statHtml("s2", false)}<div class="divider"></div>${statHtml("s3", false)}
      </div>`
    );
    const root = this.shadowRoot;
    root.querySelector("ha-card").style.setProperty("--moon-opacity", String(c.bar_opacity ?? DEFAULTS.bar_opacity));
    this._applyCommon();

    const s = this._stats;
    const showBadge = c.show_badge !== false && s?.deviation != null;
    root.querySelector(".subtitle").textContent = showBadge ? `${t.today} · ${t.vs_yesterday}` : t.today;
    this._renderValues();

    // Abweichung zu gestern (bis zur gleichen Uhrzeit)
    const end = root.querySelector(".header-end");
    if (showBadge) {
      const v = Math.round(s.deviation);
      const sign = v > 0 ? "+" : v < 0 ? "−" : "±";
      end.innerHTML = `<span class="badge">${sign}${this._fmt(Math.abs(v), 0)} %</span>`;
    } else {
      end.innerHTML = "";
    }

    // Zusammenfassung: Herkunft des Verbrauchs, ohne Aufteilung Spitze und gestern
    const kwh = (v) => `${v == null ? "–" : this._fmt(v)} <span class="unit">kWh</span>`;
    const d = this._data;
    let slots;
    if (d?.parts) {
      slots = [
        [t.solar, kwh(s.parts.solar)],
        [t.grid, kwh(s.parts.grid)],
        d.hasBattery
          ? [t.battery, kwh(s.parts.battery)]
          : [t.peak_time, s.peakH != null ? `${pad(s.peakH)}:00` : "–"],
      ];
    } else {
      slots = [
        [t.peak, kwh(s?.peakH != null ? s.peak : null)],
        [t.peak_time, s?.peakH != null ? `${pad(s.peakH)}:00` : "–"],
        [t.yesterday, kwh(s?.yesterdayTotal)],
      ];
    }
    slots.forEach(([label, value], i) => {
      root.querySelector(`.s${i + 1}-label`).textContent = label;
      root.querySelector(`.s${i + 1}-value`).innerHTML = value;
    });
    this._renderChart();
  }

  /** „Heute bisher“ / Autarkie bzw. gestern – beim Überfahren: Uhrzeit und Werte der Stunde */
  _renderValues(h = null) {
    const root = this.shadowRoot;
    const t = this._t;
    const s = this._stats;
    const d = this._data;
    const unit = `<span class="unit">kWh</span>`;
    const todayLabel = root.querySelector(".today-label");
    if (!todayLabel) return;
    const todayValue = root.querySelector(".today-value");
    const sideBlock = root.querySelector(".side-block");
    const sideLabel = root.querySelector(".side-label");
    const sideValue = root.querySelector(".side-value");
    const autarky = this._showAutarky;
    sideBlock.hidden = !autarky && !d?.yesterday;
    sideLabel.textContent = autarky ? t.autarky : t.yesterday;
    const pct = (v) => (v == null ? `– <span class="unit">%</span>` : `${this._fmt(v, 0)} <span class="unit">%</span>`);

    if (h != null && d) {
      const past = h <= new Date().getHours();
      todayLabel.textContent = `${pad(h)}:00 – ${pad(h + 1)}:00`;
      todayValue.innerHTML = past ? `${this._fmt(d.actual[h])} ${unit}` : `– ${unit}`;
      sideValue.innerHTML = autarky
        ? pct(past ? this._autarky(d.actual[h], d.parts.grid[h]) : null)
        : d.yesterday ? `${this._fmt(d.yesterday[h])} ${unit}` : "";
      return;
    }
    todayLabel.textContent = t.so_far;
    todayValue.innerHTML = s ? `${this._fmt(s.total)} ${unit}` : `– ${unit}`;
    sideValue.innerHTML = autarky ? pct(s?.autarky) : s?.yesterdayTotal != null ? `${this._fmt(s.yesterdayTotal)} ${unit}` : "";
  }

  get _tooltipEnabled() {
    return this._config?.show_tooltip !== false || this._config?.hover_readouts !== false;
  }

  _onHover(h) {
    super._onHover(h);
    if (this._config.hover_readouts !== false) this._renderValues(h);
  }

  _onHoverEnd() {
    const was = this._hoverIndex != null;
    super._onHoverEnd();
    if (was) this._renderValues();
  }

  get _splitBars() {
    return !!this._data?.parts && this._config.show_sources !== false;
  }

  _showTooltip(h) {
    const d = this._data;
    const geo = this._geo;
    if (!d || !geo) return this._hideTooltip();
    const t = this._t;
    const row = (color, label, v, ghost = false) =>
      `<div class="tt-row"><span class="tt-dot${ghost ? " ghost" : ""}"${color ? ` style="background:${color}"` : ""}></span>${label}: <b>${this._fmt(v)} kWh</b></div>`;
    let rows = "";
    const past = h <= new Date().getHours();
    if (past) {
      if (this._splitBars) {
        if (d.hasSolar) rows += row(SOURCES.solar, t.solar, d.parts.solar[h]);
        if (d.hasBattery) rows += row(SOURCES.battery, t.battery, d.parts.battery[h]);
        rows += row(SOURCES.grid, t.grid, d.parts.grid[h]);
        rows += `<div class="tt-row tt-sum">${t.consumption}: <b>${this._fmt(d.actual[h])} kWh</b></div>`;
      } else {
        rows += row("", t.consumption, d.actual[h]);
      }
    }
    if (d.yesterday) rows += row("", t.yesterday, d.yesterday[h], true);
    if (!rows) return this._hideTooltip();
    this._placeTooltip(
      `<div class="tt-date">${pad(h)}:00 – ${pad(h + 1)}:00</div>${rows}`,
      h,
      geo.cx(h),
      geo.y(Math.max(past ? d.actual[h] : 0, d.yesterday?.[h] || 0))
    );
  }

  _renderChart() {
    const el = this.shadowRoot.querySelector(".plot");
    if (!el || !this._config) return;
    this._onHoverEnd();
    const t = this._t;
    if (this._error) return void (el.innerHTML = `<div class="msg err">${this._error}</div>`);
    if (!this._mode) {
      return void (el.innerHTML = `<div class="msg">${this._prefs === undefined ? t.loading : t.no_entity}</div>`);
    }
    if (!this._data) return void (el.innerHTML = `<div class="msg">${t.loading}</div>`);
    if (!this._data.hasData && !this._data.yesterday)
      return void (el.innerHTML = `<div class="msg">${t.no_data}</div>`);

    const { actual, parts, yesterday } = this._data;
    const split = this._splitBars;
    const curH = new Date().getHours();
    const W = Math.max(200, (this._width || 360) - 24);
    const H = this._chartHeight(120, 80);
    const padL = 14, padR = 14, padT = 4, padB = 24;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const slot = plotW / 24;
    const barW = Math.max(3, Math.min(14, slot * 0.5));
    const maxVal = Math.max(0.001, ...actual, ...(yesterday || []));
    const yb = padT + plotH;
    const y = (v) => yb - (v / maxVal) * plotH;
    const cx = (h) => padL + slot * (h + 0.5);
    this._geo = { cx, y };
    const visible = (h) => (yesterday?.[h] || 0) > 0.001 || (h <= curH && actual[h] > 0.001);

    // Stab mit runden Enden; aufgeteilt nach Herkunft (Solar unten, dann Batterie, dann Netz)
    const geom = (h, v) => {
      const hh = Math.max(barW, yb - y(v));
      return { x: cx(h) - barW / 2, top: yb - hh, hh };
    };
    const pill = (h, v, cls) => {
      const g = geom(h, v);
      return `<rect class="${cls} grow" style="--i:${h}" x="${g.x.toFixed(1)}" y="${g.top.toFixed(1)}" width="${barW.toFixed(1)}" height="${g.hh.toFixed(1)}" rx="${(barW / 2).toFixed(1)}"/>`;
    };
    const stacked = (h) => {
      const v = actual[h];
      const g = geom(h, v);
      let out = `<clipPath id="cp${h}"><rect x="${g.x.toFixed(1)}" y="${g.top.toFixed(1)}" width="${barW.toFixed(1)}" height="${g.hh.toFixed(1)}" rx="${(barW / 2).toFixed(1)}"/></clipPath>`;
      out += `<g class="stack grow${h === curH ? " now" : ""}" style="--i:${h}" clip-path="url(#cp${h})">`;
      let base = yb;
      for (const key of ["solar", "battery", "grid"]) {
        const segH = (parts[key][h] / v) * g.hh;
        if (segH <= 0.05) continue;
        out += `<rect class="seg" x="${g.x.toFixed(1)}" y="${(base - segH).toFixed(1)}" width="${barW.toFixed(1)}" height="${(segH + 0.3).toFixed(1)}" style="fill:${SOURCES[key]}"/>`;
        base -= segH;
      }
      return out + `</g>`;
    };

    let svg = `<svg class="${this._animClass()}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img">`;
    for (let h = 0; h < 24; h++) {
      if (!visible(h)) continue;
      svg += `<g class="bar-g" data-i="${h}">`;
      svg += `<line class="hover-line" x1="${cx(h).toFixed(1)}" x2="${cx(h).toFixed(1)}" y1="${padT}" y2="${yb}"/>`;
      if ((yesterday?.[h] || 0) > 0.001) svg += pill(h, yesterday[h], "ghost");
      if (h <= curH && actual[h] > 0.001) svg += split ? stacked(h) : pill(h, actual[h], `bar${h === curH ? " now" : ""}`);
      svg += `</g>`;
    }
    for (const h of [0, 6, 12, 18, 24]) {
      const anchor = h === 0 ? "start" : h === 24 ? "end" : "middle";
      const x = h === 0 ? padL - 2 : h === 24 ? W - padR + 2 : padL + slot * h;
      svg += `<text class="xtick" x="${x.toFixed(1)}" y="${H - 4}" text-anchor="${anchor}">${pad(h)}:00</text>`;
    }
    for (let h = 0; h < 24; h++) {
      if (!visible(h)) continue;
      svg += `<rect class="hit" data-i="${h}" x="${(padL + slot * h).toFixed(1)}" y="${padT}" width="${slot.toFixed(1)}" height="${plotH}"/>`;
    }
    svg += `</svg>`;
    el.innerHTML = svg;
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
  .values {
    display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
    margin-top: 16px;
  }
  .val-block { min-width: 0; }
  .val-block.right { text-align: right; }
  .val-block[hidden] { display: none; }
  .kpi-value {
    font-size: var(--ha-font-size-3xl, 28px); font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.2; color: var(--primary-text-color); white-space: nowrap;
  }
  .kpi-value .unit { font-size: var(--ha-font-size-m, 14px); }
  .chart { min-height: 120px; margin-top: 16px; }
  .footer.stacked { align-items: stretch; }
  .footer.stacked .stat { flex-direction: column; justify-content: center; gap: 0; text-align: center; }
  .footer.stacked .stat > div:last-child { width: 100%; }
  .footer.stacked .divider { margin: 0 4px; }
  .footer.stacked .stat-label { letter-spacing: 0.02em; }
  .ghost { fill: var(--secondary-text-color); fill-opacity: .16; }
  .bar { fill: var(--moon-color); fill-opacity: var(--moon-opacity, .85); }
  .bar.now { fill-opacity: calc(var(--moon-opacity, .85) * .7); }
  .stack { opacity: var(--moon-opacity, .85); }
  .stack.now { opacity: calc(var(--moon-opacity, .85) * .7); }
  .bar-g:hover .ghost, .bar-g.active .ghost { fill-opacity: .26; }
  .tt-dot { background: var(--moon-color); }
  .tt-dot.ghost { background: color-mix(in srgb, var(--secondary-text-color) 30%, transparent); }
  .tt-sum { padding-left: 14px; }
`;

/* ---------------- Editor ---------------- */

class HaMoonConsumptionCardEditor extends MoonEditorBase {
  get _defaults() {
    return {
      show_sources: DEFAULTS.show_sources,
      show_yesterday: DEFAULTS.show_yesterday,
      show_badge: DEFAULTS.show_badge,
      show_summary: DEFAULTS.show_summary,
      bar_opacity: DEFAULTS.bar_opacity,
      decimals: DEFAULTS.decimals,
      show_tooltip: true,
      hover_readouts: true,
      animate: true,
    };
  }

  get _labels() {
    return {
      entity: "Verbrauchszähler (leer = aus Energie-Dashboard berechnet)",
      bar_opacity: "Deckkraft der Balken",
      show_sources: "Balken nach Herkunft einfärben (Solar, Batterie, Netz)",
      show_yesterday: "Gestern zum Vergleich anzeigen",
      show_badge: "Abweichung zu gestern anzeigen",
      hover_readouts: "Stundenwerte beim Überfahren (statt „Heute bisher“)",
    };
  }

  get _helpers() {
    return {
      entity:
        "Ohne Entität wird der Verbrauch aus Netzbezug, Einspeisung, Solar und Batterie des Energie-Dashboards berechnet.",
    };
  }

  _schema(config) {
    const summary = config.show_summary !== false;
    return [
      { name: "title", selector: { text: {} } },
      {
        name: "entity",
        selector: { entity: { filter: [{ domain: "sensor", device_class: "energy" }, { domain: "sensor" }] } },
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
              { name: "color", selector: { ui_color: { default_color: "purple" } } },
              { name: "bar_opacity", selector: { number: { min: 0.1, max: 1, step: 0.05, mode: "slider" } } },
              { name: "decimals", selector: { number: { min: 0, max: 3, step: 1, mode: "box" } } },
              { name: "show_sources", selector: { boolean: {} } },
              { name: "animate", selector: { boolean: {} } },
              { name: "show_tooltip", selector: { boolean: {} } },
              { name: "hover_readouts", selector: { boolean: {} } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Vergleich",
        icon: "mdi:calendar-arrow-left",
        schema: [
          {
            type: "grid",
            name: "",
            schema: [
              { name: "show_yesterday", selector: { boolean: {} } },
              { name: "show_badge", selector: { boolean: {} } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Zusammenfassung",
        icon: "mdi:sigma",
        schema: [{ name: "show_summary", selector: { boolean: {} } }, ...(summary ? summaryColorSchema() : [])],
      },
      interactionsSchema(),
    ];
  }
}

customElements.define("ha-moon-consumption-card", HaMoonConsumptionCard);
customElements.define("ha-moon-consumption-card-editor", HaMoonConsumptionCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-consumption-card",
  name: "Moon Consumption (Hausverbrauch)",
  description: "Heutiger Hausverbrauch pro Stunde nach Herkunft (Solar, Batterie, Netz) mit Vergleich zu gestern",
  preview: true,
});

console.info(`%c HA-MOON-CONSUMPTION-CARD %c v${VERSION} `, "background:#926bc7;color:#fff", "");
