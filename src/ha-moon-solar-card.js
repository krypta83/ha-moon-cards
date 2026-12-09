/**
 * HA Moon Solar Card
 * Heutige Solarproduktion pro Stunde, verglichen mit der Vorhersage aus dem
 * Energie-Dashboard (z.B. Forecast.Solar / Solcast).
 *
 * type: custom:ha-moon-solar-card
 * entity: sensor.solar_energie   # optional – sonst Solarquelle aus dem Energie-Dashboard
 */

import {
  VERSION, ICONS, HEADER_HTML, MoonCardBase, MoonEditorBase,
  statHtml, interactionsSchema, summaryColorSchema, startOfDay, addDays, toMs,
} from "./ha-moon-common.js";

const DEFAULTS = {
  icon: "",
  color: "amber",
  bar_opacity: 0.85,
  decimals: 2,
  show_forecast: true,
  show_badge: true,
  show_summary: true,
  sun_threshold: 20,
  show_tooltip: true,
  hover_readouts: true, // % der Spitzenleistung, ab der eine Zeit als „Sonnenzeit“ zählt
};

const STRINGS = {
  de: {
    default_title: "Solarproduktion",
    today: "Heute",
    vs_forecast: "ggü. Vorhersage",
    so_far: "Heute bisher",
    forecast: "Vorhersage",
    production: "Produktion",
    peak: "Spitze",
    peak_time: "Spitze um",
    sun_hours: "Sonnenstunden",
    no_entity: "Keine Solarquelle gefunden – bitte Entität wählen oder im Energie-Dashboard einrichten",
    no_data: "Keine Statistikdaten vorhanden",
    loading: "Lade Daten …",
  },
  en: {
    default_title: "Solar production",
    today: "Today",
    vs_forecast: "vs. forecast",
    so_far: "Today so far",
    forecast: "Forecast",
    production: "Production",
    peak: "Peak",
    peak_time: "Peak at",
    sun_hours: "Sun hours",
    no_entity: "No solar source found – select an entity or set it up in the energy dashboard",
    no_data: "No statistics available",
    loading: "Loading …",
  },
};

const REFRESH_MS = 5 * 60 * 1000;
const PREFS_MS = 30 * 60 * 1000;

class HaMoonSolarCard extends MoonCardBase {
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
    return ICONS.sun;
  }
  get _entity() {
    return this._config?.entity || this._solarSource?.stat_energy_from;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-solar-card-editor");
  }

  static getStubConfig() {
    return {};
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    const prev = this._config;
    this._config = { ...DEFAULTS, ...config };
    if (!prev || prev.entity !== this._config.entity || prev.show_forecast !== this._config.show_forecast) {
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
    const ent = this._entity;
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

  /** Solarquellen aus dem Energie-Dashboard (energy/get_prefs) */
  async _loadPrefs() {
    if (this._prefs !== undefined && Date.now() - this._prefsAt < PREFS_MS) return;
    this._prefsAt = Date.now();
    try {
      this._prefs = await this._hass.callWS({ type: "energy/get_prefs" });
    } catch (e) {
      this._prefs = null; // Energie-Dashboard nicht eingerichtet
    }
    const solar = (this._prefs?.energy_sources || []).filter((s) => s.type === "solar");
    const wanted = this._config.entity;
    // Passende Quelle zur Entität; bei nur einer Solarquelle wird deren Vorhersage verwendet
    this._solarSource =
      solar.find((s) => s.stat_energy_from === wanted) || (!wanted || solar.length === 1 ? solar[0] : undefined);
  }

  async _loadStats(entity, start, end, period) {
    const res = await this._hass.callWS({
      type: "recorder/statistics_during_period",
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      statistic_ids: [entity],
      period,
      types: ["change"],
      units: { energy: "kWh" },
    });
    return (res?.[entity] || []).map((r) => ({ t: toMs(r.start), v: Math.max(0, r.change || 0) }));
  }

  async _loadForecast(start, end) {
    const entries = this._solarSource?.config_entry_solar_forecast;
    if (!this._config.show_forecast || !entries?.length) return null;
    const res = await this._hass.callWS({ type: "energy/solar_forecast" });
    const hours = new Array(24).fill(0);
    let found = false;
    for (const id of entries) {
      const wh = res?.[id]?.wh_hours;
      if (!wh) continue;
      for (const [ts, val] of Object.entries(wh)) {
        const t = Date.parse(ts);
        if (t < start.getTime() || t >= end.getTime()) continue;
        hours[new Date(t).getHours()] += val / 1000;
        found = true;
      }
    }
    return found ? hours : null;
  }

  async _fetch() {
    if (!this._hass || !this._config || this._fetching || !this.isConnected) return;
    this._fetching = true;
    this._lastFetch = Date.now();
    try {
      await this._loadPrefs();
      const entity = this._entity;
      if (!entity) {
        this._data = null;
        this._error = null;
        return;
      }
      const start = startOfDay(new Date());
      const end = addDays(start, 1);
      // 5-Minuten-Statistik für Genauigkeit (laufende Stunde, Sonnenstunden), sonst Stundenwerte
      let buckets = await this._loadStats(entity, start, end, "5minute");
      let bucketMin = 5;
      if (!buckets.length) {
        buckets = await this._loadStats(entity, start, end, "hour");
        bucketMin = 60;
      }
      const actual = new Array(24).fill(0);
      for (const b of buckets) actual[new Date(b.t).getHours()] += b.v;

      let forecast = null;
      try {
        forecast = await this._loadForecast(start, end);
      } catch (e) {
        forecast = null;
      }
      this._data = { actual, forecast, buckets, bucketMin, hasData: buckets.length > 0 };
      this._error = null;
    } catch (e) {
      this._error = e?.message || String(e);
    } finally {
      this._fetching = false;
      this._render();
    }
  }

  /** Kennzahlen des Tages */
  get _stats() {
    const d = this._data;
    if (!d) return null;
    const now = new Date();
    const curH = now.getHours();
    const total = d.actual.reduce((s, v) => s + v, 0);
    let peak = 0, peakH = null;
    d.actual.forEach((v, h) => {
      if (v > peak) (peak = v), (peakH = h);
    });
    const maxBucket = Math.max(0, ...d.buckets.map((b) => b.v));
    const thr = maxBucket * (this._config.sun_threshold ?? DEFAULTS.sun_threshold) / 100;
    const sunHours = maxBucket > 0
      ? (d.buckets.filter((b) => b.v > 0 && b.v >= thr).length * d.bucketMin) / 60
      : 0;
    let forecastTotal = null, forecastSoFar = null, deviation = null;
    if (d.forecast) {
      forecastTotal = d.forecast.reduce((s, v) => s + v, 0);
      forecastSoFar =
        d.forecast.slice(0, curH).reduce((s, v) => s + v, 0) + d.forecast[curH] * (now.getMinutes() / 60);
      if (forecastSoFar > 0.05) deviation = (total / forecastSoFar - 1) * 100;
    }
    return { total, peak, peakH, sunHours, forecastTotal, forecastSoFar, deviation, curH };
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
        <div class="val-block right forecast-block">
          <div class="stat-label forecast-label"></div>
          <div class="kpi-value forecast-value"></div>
        </div>
      </div>
      <div class="chart bars"><div class="plot"></div><div class="tooltip" hidden></div></div>
      <div class="footer stacked">
        ${statHtml("peak", false)}<div class="divider"></div>${statHtml("peaktime", false)}<div class="divider"></div>${statHtml("sun", false)}
      </div>`
    );
    const root = this.shadowRoot;
    root.querySelector("ha-card").style.setProperty("--moon-opacity", String(c.bar_opacity ?? DEFAULTS.bar_opacity));
    this._applyCommon();
    root.querySelector(".peak-label").textContent = t.peak;
    root.querySelector(".peaktime-label").textContent = t.peak_time;
    root.querySelector(".sun-label").textContent = t.sun_hours;

    const s = this._stats;
    const hasForecast = !!(s && s.forecastTotal != null);
    root.querySelector(".subtitle").textContent = hasForecast ? `${t.today} · ${t.vs_forecast}` : t.today;
    const unit = `<span class="unit">kWh</span>`;
    root.querySelector(".forecast-block").hidden = !hasForecast;
    this._renderValues();

    // Abweichung zur Vorhersage (bis jetzt)
    const end = root.querySelector(".header-end");
    if (c.show_badge !== false && s?.deviation != null) {
      const v = Math.round(s.deviation);
      const sign = v > 0 ? "+" : v < 0 ? "−" : "±";
      end.innerHTML = `<span class="badge ${v >= 0 ? "pos" : "neg"}">${sign}${this._fmt(Math.abs(v), 0)} %</span>`;
    } else {
      end.innerHTML = "";
    }

    if (s && s.peakH != null) {
      root.querySelector(".peak-value").innerHTML = `${this._fmt(s.peak)} ${unit}`;
      root.querySelector(".peaktime-value").textContent = `${String(s.peakH).padStart(2, "0")}:00`;
    } else {
      root.querySelector(".peak-value").innerHTML = `– ${unit}`;
      root.querySelector(".peaktime-value").textContent = "–";
    }
    root.querySelector(".sun-value").innerHTML = s
      ? `${this._fmt(s.sunHours, 1)} <span class="unit">h</span>`
      : `– <span class="unit">h</span>`;
    this._renderChart();
  }

  /** „Heute bisher“ / „Vorhersage“ – beim Überfahren: Uhrzeit und Werte der Stunde */
  _renderValues(h = null) {
    const root = this.shadowRoot;
    const t = this._t;
    const s = this._stats;
    const d = this._data;
    const unit = `<span class="unit">kWh</span>`;
    const todayLabel = root.querySelector(".today-label");
    const todayValue = root.querySelector(".today-value");
    const fcLabel = root.querySelector(".forecast-label");
    const fcValue = root.querySelector(".forecast-value");
    if (!todayLabel) return;
    if (h != null && d) {
      const pad = (x) => String(x).padStart(2, "0");
      todayLabel.textContent = `${pad(h)}:00 – ${pad(h + 1)}:00`;
      todayValue.innerHTML = h <= new Date().getHours() ? `${this._fmt(d.actual[h])} ${unit}` : `– ${unit}`;
      fcLabel.textContent = t.forecast;
      fcValue.innerHTML = d.forecast ? `${this._fmt(d.forecast[h])} ${unit}` : "";
      return;
    }
    todayLabel.textContent = t.so_far;
    todayValue.innerHTML = s ? `${this._fmt(s.total)} ${unit}` : `– ${unit}`;
    fcLabel.textContent = t.forecast;
    fcValue.innerHTML = s?.forecastTotal != null ? `${this._fmt(s.forecastTotal)} ${unit}` : "";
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

  _showTooltip(h) {
    const d = this._data;
    const geo = this._geo;
    if (!d || !geo) return this._hideTooltip();
    const a = d.actual[h];
    const f = d.forecast?.[h];
    const pad = (x) => String(x).padStart(2, "0");
    const t = this._t;
    let rows = "";
    if (h <= new Date().getHours())
      rows += `<div class="tt-row"><span class="tt-dot"></span>${t.production}: <b>${this._fmt(a)} kWh</b></div>`;
    if (f != null)
      rows += `<div class="tt-row"><span class="tt-dot ghost"></span>${t.forecast}: <b>${this._fmt(f)} kWh</b></div>`;
    if (!rows) return this._hideTooltip();
    this._placeTooltip(
      `<div class="tt-date">${pad(h)}:00 – ${pad(h + 1)}:00</div>${rows}`,
      h,
      geo.cx(h),
      geo.y(Math.max(a || 0, f || 0))
    );
  }

  _renderChart() {
    const el = this.shadowRoot.querySelector(".plot");
    if (!el || !this._config) return;
    this._onHoverEnd();
    const t = this._t;
    if (this._error) return void (el.innerHTML = `<div class="msg err">${this._error}</div>`);
    if (!this._entity) {
      return void (el.innerHTML = `<div class="msg">${this._prefs === undefined ? t.loading : t.no_entity}</div>`);
    }
    if (!this._data) return void (el.innerHTML = `<div class="msg">${t.loading}</div>`);
    if (!this._data.hasData && !this._data.forecast)
      return void (el.innerHTML = `<div class="msg">${t.no_data}</div>`);

    const { actual, forecast } = this._data;
    const curH = new Date().getHours();
    const W = Math.max(200, (this._width || 360) - 24);
    const H = this._chartHeight(120, 80);
    const padL = 14, padR = 14, padT = 4, padB = 24;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const slot = plotW / 24;
    const barW = Math.max(3, Math.min(14, slot * 0.5));
    const maxVal = Math.max(0.001, ...actual, ...(forecast || []));
    const yb = padT + plotH;
    const y = (v) => yb - (v / maxVal) * plotH;
    const cx = (h) => padL + slot * (h + 0.5);
    this._geo = { cx, y };

    // Stab mit runden Enden; sehr kleine Werte werden als Punkt gezeichnet
    const anim = this._animClass();
    const pill = (h, v, cls) => {
      const x = cx(h) - barW / 2;
      const hh = Math.max(barW, yb - y(v));
      return `<rect class="${cls} grow" style="--i:${h}" x="${x.toFixed(1)}" y="${(yb - hh).toFixed(1)}" width="${barW.toFixed(1)}" height="${hh.toFixed(1)}" rx="${(barW / 2).toFixed(1)}"/>`;
    };

    let svg = `<svg class="${anim}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img">`;
    for (let h = 0; h < 24; h++) {
      const a = actual[h];
      const f = forecast?.[h] || 0;
      const past = h <= curH;
      if (!(f > 0.001) && !(past && a > 0.001)) continue;
      svg += `<g class="bar-g" data-i="${h}">`;
      svg += `<line class="hover-line" x1="${cx(h).toFixed(1)}" x2="${cx(h).toFixed(1)}" y1="${padT}" y2="${yb}"/>`;
      if (f > 0.001) svg += pill(h, f, "ghost");
      if (past && a > 0.001) svg += pill(h, a, `bar${h === curH ? " now" : ""}`);
      svg += `</g>`;
    }
    for (const h of [0, 6, 12, 18, 24]) {
      const anchor = h === 0 ? "start" : h === 24 ? "end" : "middle";
      const x = h === 0 ? padL - 2 : h === 24 ? W - padR + 2 : padL + slot * h;
      svg += `<text class="xtick" x="${x.toFixed(1)}" y="${H - 4}" text-anchor="${anchor}">${String(h).padStart(2, "0")}:00</text>`;
    }
    for (let h = 0; h < 24; h++) {
      if (!((forecast?.[h] || 0) > 0.001 || (h <= curH && actual[h] > 0.001))) continue;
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
  /* Heute bisher und Vorhersage: gleiche Grösse, gleiche Höhe */
  .kpi-value {
    font-size: var(--ha-font-size-3xl, 28px); font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.2; color: var(--primary-text-color); white-space: nowrap;
  }
  .kpi-value .unit { font-size: var(--ha-font-size-m, 14px); }
  .chart { min-height: 120px; margin-top: 16px; }
  /* Drei Kennzahlen: Icon über dem Text, zentriert */
  .footer.stacked { align-items: stretch; }
  .footer.stacked .stat { flex-direction: column; justify-content: center; gap: 0; text-align: center; }
  .footer.stacked .stat > div:last-child { width: 100%; }
  .footer.stacked .divider { margin: 0 4px; }
  .footer.stacked .stat-label { letter-spacing: 0.02em; }
  .ghost { fill: var(--moon-color); fill-opacity: .22; }
  .bar { fill: var(--moon-color); fill-opacity: var(--moon-opacity, .85); transition: fill-opacity .15s; }
  .bar.now { fill-opacity: calc(var(--moon-opacity, .85) * .7); }
  .bar-g:hover .ghost, .bar-g.active .ghost { fill-opacity: .32; }
  .tt-dot { background: var(--moon-color); }
`;

/* ---------------- Editor ---------------- */

class HaMoonSolarCardEditor extends MoonEditorBase {
  get _defaults() {
    return {
      show_forecast: DEFAULTS.show_forecast,
      show_badge: DEFAULTS.show_badge,
      show_summary: DEFAULTS.show_summary,
      bar_opacity: DEFAULTS.bar_opacity,
      sun_threshold: DEFAULTS.sun_threshold,
      decimals: DEFAULTS.decimals,
      show_tooltip: true,
      hover_readouts: true,
      animate: true,
    };
  }

  get _labels() {
    return {
      entity: "Solarproduktion (leer = aus Energie-Dashboard)",
      bar_opacity: "Deckkraft der Balken",
      show_forecast: "Vorhersage anzeigen",
      show_badge: "Abweichung zur Vorhersage anzeigen",
      hover_readouts: "Stundenwerte beim Überfahren (statt „Heute bisher“)",
      sun_threshold: "Schwelle Sonnenstunden (% der Spitze)",
    };
  }

  get _helpers() {
    return {
      entity: "Energiezähler der Solaranlage. Die Vorhersage kommt aus dem Energie-Dashboard.",
      sun_threshold: "Zeit, in der die Leistung über diesem Anteil der Tagesspitze liegt.",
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
              { name: "color", selector: { ui_color: { default_color: "amber" } } },
              { name: "bar_opacity", selector: { number: { min: 0.1, max: 1, step: 0.05, mode: "slider" } } },
              { name: "decimals", selector: { number: { min: 0, max: 3, step: 1, mode: "box" } } },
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
        title: "Vorhersage",
        icon: "mdi:weather-partly-cloudy",
        schema: [
          {
            type: "grid",
            name: "",
            schema: [
              { name: "show_forecast", selector: { boolean: {} } },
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
        schema: [
          { name: "show_summary", selector: { boolean: {} } },
          ...(summary
            ? [
                ...summaryColorSchema(),
                { name: "sun_threshold", selector: { number: { min: 5, max: 80, step: 5, mode: "slider", unit_of_measurement: "%" } } },
              ]
            : []),
        ],
      },
      interactionsSchema(),
    ];
  }
}

customElements.define("ha-moon-solar-card", HaMoonSolarCard);
customElements.define("ha-moon-solar-card-editor", HaMoonSolarCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-solar-card",
  name: "Moon Solar (Produktion)",
  description: "Heutige Solarproduktion pro Stunde mit Vorhersage aus dem Energie-Dashboard",
  preview: true,
});

console.info(`%c HA-MOON-SOLAR-CARD %c v${VERSION} `, "background:#ffc107;color:#000", "");
