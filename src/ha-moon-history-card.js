/**
 * HA Moon History Card
 * Tagesverbrauch der letzten N Tage (+ heute) als Balkendiagramm,
 * basierend auf den Langzeitstatistiken des Recorders.
 *
 * type: custom:ha-moon-history-card
 * entity: sensor.hausverbrauch_energie
 * name/icon: optional, Standard aus der Entität (wie Tile-Karte)
 * days: 10
 */

import {
  VERSION, ICONS, HEADER_HTML, MoonCardBase, MoonEditorBase,
  statHtml, interactionsSchema, summaryColorSchema, startOfDay, addDays, toMs, niceStep,
} from "./ha-moon-common.js";

const DEFAULTS = {
  days: 10,
  show_today: true,
  icon: "",
  color: "purple",
  bar_opacity: 0.5,
  value_display: "above", // above | tooltip | both
  decimals: 1,
  show_summary: true,
};

const STRINGS = {
  de: {
    last_days: (n) => `Letzte ${n} Tage`,
    today: "Heute",
    total: "Gesamt",
    per_day: "Ø pro Tag",
    no_entity: "Bitte eine Entität wählen",
    no_data: "Keine Statistikdaten vorhanden",
    loading: "Lade Daten …",
  },
  en: {
    last_days: (n) => `Last ${n} days`,
    today: "Today",
    total: "Total",
    per_day: "Ø per day",
    no_entity: "Please select an entity",
    no_data: "No statistics available",
    loading: "Loading …",
  },
};

const REFRESH_MS = 5 * 60 * 1000;

class HaMoonHistoryCard extends MoonCardBase {
  constructor() {
    super();
    this._data = null; // [{date: Date, value: number|null, today: bool}]
    this._error = null;
    this._lastFetch = 0;
    this._fetching = false;
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-history-card-editor");
  }

  static getStubConfig(hass) {
    const energy = Object.keys(hass.states).find(
      (id) => id.startsWith("sensor.") && hass.states[id].attributes.device_class === "energy"
    );
    return { entity: energy || "", days: DEFAULTS.days };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    const prev = this._config;
    this._config = { ...DEFAULTS, ...config };
    this._config.days = Math.max(1, Math.min(90, parseInt(this._config.days, 10) || DEFAULTS.days));
    if (
      !prev ||
      prev.entity !== this._config.entity ||
      prev.days !== this._config.days ||
      prev.show_today !== this._config.show_today
    ) {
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
    // Statistiken werden höchstens alle 5 Min neu geladen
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
    return this._config?.show_summary === false ? 4 : 5;
  }

  getGridOptions() {
    const summary = this._config?.show_summary !== false;
    return { columns: 6, rows: summary ? 5 : 4, min_columns: 4, min_rows: 3 };
  }

  get _unit() {
    const st = this._hass?.states[this._config?.entity];
    return this._config?.unit || st?.attributes?.unit_of_measurement || "kWh";
  }

  async _fetch() {
    if (!this._hass || !this._config?.entity || this._fetching || !this.isConnected) return;
    this._fetching = true;
    this._lastFetch = Date.now();
    const { entity, days, show_today } = this._config;
    const today = startOfDay(new Date());
    const start = addDays(today, -days);
    const end = show_today ? addDays(today, 1) : today;
    try {
      const res = await this._hass.callWS({
        type: "recorder/statistics_during_period",
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        statistic_ids: [entity],
        period: "day",
        types: ["change"],
      });
      const byDay = new Map();
      for (const r of res?.[entity] || []) {
        byDay.set(startOfDay(new Date(toMs(r.start))).getTime(), r.change);
      }
      const data = [];
      const count = days + (show_today ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const d = addDays(start, i);
        const v = byDay.get(d.getTime());
        data.push({
          date: d,
          value: v == null ? null : Math.max(0, v),
          today: d.getTime() === today.getTime(),
        });
      }
      this._data = data;
      this._error = null;
    } catch (e) {
      this._error = e?.message || String(e);
    } finally {
      this._fetching = false;
      this._render();
    }
  }

  _render() {
    if (!this._config) return;
    const c = this._config;
    const t = this._t;
    this._ensureCard(
      STYLE,
      `${HEADER_HTML}
      <div class="chart bars"><div class="plot"></div><div class="tooltip" hidden></div></div>
      <div class="footer">${statHtml("total")}<div class="divider"></div>${statHtml("avg")}</div>`
    );
    const root = this.shadowRoot;
    root.querySelector("ha-card").style.setProperty("--moon-opacity", String(c.bar_opacity ?? DEFAULTS.bar_opacity));
    this._applyCommon();
    this._setIcon(root.querySelector(".total-icon"), c.total_icon, ICONS.bolt);
    this._setIcon(root.querySelector(".avg-icon"), c.average_icon, ICONS.chart);
    root.querySelector(".subtitle").textContent =
      t.last_days(c.days) + (c.show_today ? ` · ${t.today}` : "");
    root.querySelector(".total-label").textContent = c.total_label || t.total;
    root.querySelector(".avg-label").textContent = c.average_label || t.per_day;

    const unit = `<span class="unit">${this._unit}</span>`;
    if (this._data) {
      const all = this._data.filter((d) => d.value != null);
      const full = this._data.filter((d) => d.value != null && !d.today);
      const total = all.reduce((s, d) => s + d.value, 0);
      const avg = full.length ? full.reduce((s, d) => s + d.value, 0) / full.length : 0;
      root.querySelector(".total-value").innerHTML = `${this._fmt(total)} ${unit}`;
      root.querySelector(".avg-value").innerHTML = `${this._fmt(avg)} ${unit}`;
    } else {
      root.querySelector(".total-value").innerHTML = `– ${unit}`;
      root.querySelector(".avg-value").innerHTML = `– ${unit}`;
    }
    this._renderChart();
  }

  get _tooltipEnabled() {
    return ["tooltip", "both"].includes(this._config?.value_display);
  }
  get _hoverEnabled() {
    return true;
  }
  _onHover(i) {
    if (this._tooltipEnabled) this._showTooltip(i);
    else this._setActive(i);
  }

  _showTooltip(i) {
    const d = this._data?.[i];
    const geo = this._geo;
    if (!d || d.value == null || !geo) return this._hideTooltip();
    const date = d.date.toLocaleDateString(this._locale, { day: "numeric", month: "long", year: "numeric" });
    this._placeTooltip(
      `<div class="tt-date">${date}</div>
       <div class="tt-row"><span class="tt-dot"></span>${this._entityName()}: <b>${this._fmt(d.value)} ${this._unit}</b></div>`,
      i,
      geo.cx(i),
      geo.y(d.value)
    );
  }

  _renderChart() {
    const el = this.shadowRoot.querySelector(".plot");
    if (!el || !this._config) return;
    this._hideTooltip();
    const t = this._t;
    if (!this._config.entity) return void (el.innerHTML = `<div class="msg">${t.no_entity}</div>`);
    if (this._error) return void (el.innerHTML = `<div class="msg err">${this._error}</div>`);
    if (!this._data) return void (el.innerHTML = `<div class="msg">${t.loading}</div>`);
    if (!this._data.some((d) => d.value != null))
      return void (el.innerHTML = `<div class="msg">${t.no_data}</div>`);

    const data = this._data;
    const W = Math.max(200, (this._width || 360) - 24);
    const H = this._chartHeight(160, 90);
    const valuesAbove = this._config.value_display !== "tooltip";
    const padL = 44, padR = 6, padT = valuesAbove ? 22 : 10, padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxVal = Math.max(...data.map((d) => d.value || 0));
    const step = niceStep(maxVal);
    const yMax = Math.max(step, Math.ceil(maxVal / step) * step);
    const y = (v) => padT + plotH - (v / yMax) * plotH;

    const n = data.length;
    const slot = plotW / n;
    const barW = Math.max(4, Math.min(48, slot * 0.72));
    const fontSize = slot < 22 ? 9 : 11;
    const showValues = valuesAbove && slot >= 16;
    this._geo = { cx: (i) => padL + slot * (i + 0.5), y };
    const labelEvery = Math.max(1, Math.ceil(64 / slot));
    const stepDec = step % 1 === 0 ? 0 : 1;

    const anim = this._animClass();
    let svg = `<svg class="${anim}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img">`;
    svg += `<text class="axis-title" transform="translate(10 ${padT + plotH / 2}) rotate(-90)" text-anchor="middle">${this._unit}</text>`;
    for (let v = 0; v <= yMax + 1e-9; v += step) {
      const yy = y(v).toFixed(1);
      svg += `<line class="grid" x1="${padL - 4}" x2="${W - padR}" y1="${yy}" y2="${yy}"/>`;
      svg += `<text class="ytick" x="${padL - 10}" y="${yy}" dy="0.35em" text-anchor="end">${this._fmt(v, stepDec)}</text>`;
    }
    data.forEach((d, i) => {
      const cx = padL + slot * (i + 0.5);
      if ((n - 1 - i) % labelEvery === 0) {
        const lbl = d.date.toLocaleDateString(this._locale, { day: "2-digit", month: "short" });
        svg += `<text class="xtick" x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle">${lbl}</text>`;
      }
      if (d.value == null) return;
      const top = y(d.value);
      const h = Math.max(1, padT + plotH - top);
      const x = cx - barW / 2;
      const r = Math.min(3, barW / 2, h);
      const yb = padT + plotH;
      // Balken mit abgerundeten oberen Ecken
      const path = `M${x},${yb} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${yb} Z`;
      svg += `<g class="bar-g" data-i="${i}">`;
      svg += `<line class="hover-line" x1="${cx.toFixed(1)}" x2="${cx.toFixed(1)}" y1="${padT}" y2="${yb}"/>`;
      svg += `<path class="bar grow${d.today ? " today" : ""}" style="--i:${i}" d="${path}"/>`;
      if (showValues)
        svg += `<text class="val fade" x="${cx.toFixed(1)}" y="${(top - 5).toFixed(1)}" text-anchor="middle" style="--i:${i};font-size:${fontSize + 1}px">${this._fmt(d.value)}</text>`;
      svg += `</g>`;
    });
    data.forEach((d, i) => {
      if (d.value == null) return;
      svg += `<rect class="hit" data-i="${i}" x="${(padL + slot * i).toFixed(1)}" y="${padT}" width="${slot.toFixed(1)}" height="${plotH}"/>`;
    });
    svg += `</svg>`;
    el.innerHTML = svg;
  }
}

const STYLE = `
  .chart { min-height: 160px; }
  .grid { stroke: var(--divider-color, rgba(0,0,0,.12)); stroke-dasharray: 3 3; }
  .axis-title { font-size: 10px; }
  .val { fill: var(--primary-text-color); font-size: 12px; }
  .bar {
    fill: var(--moon-color); fill-opacity: var(--moon-opacity, .5);
    stroke: var(--moon-color); stroke-width: 1.5;
    transition: fill-opacity .15s;
  }
  .bar.today { fill-opacity: calc(var(--moon-opacity, .5) * .5); stroke-dasharray: 4 3; stroke-width: 1.2; }
  .bar-g:hover .bar, .bar-g.active .bar { fill-opacity: calc(var(--moon-opacity, .5) + .2); }
`;

/* ---------------- Editor ---------------- */

class HaMoonHistoryCardEditor extends MoonEditorBase {
  get _defaults() {
    return {
      days: DEFAULTS.days,
      show_today: DEFAULTS.show_today,
      show_summary: DEFAULTS.show_summary,
      value_display: DEFAULTS.value_display,
      bar_opacity: DEFAULTS.bar_opacity,
      animate: true,
    };
  }

  get _labels() {
    return {
      entity: "Entität (Energiezähler)",
      days: "Anzahl Tage",
      show_today: "Heute anzeigen",
      bar_opacity: "Deckkraft der Balken",
      value_display: "Werte anzeigen",
      unit: "Einheit (optional)",
      total_icon: "Icon Gesamt",
      total_label: "Bezeichnung Gesamt",
      average_icon: "Icon pro Tag",
      average_label: "Bezeichnung pro Tag",
    };
  }

  _schema(config) {
    const summary = config.show_summary !== false;
    return [
      { name: "title", selector: { text: {} } },
      {
        name: "entity",
        required: true,
        selector: { entity: { filter: [{ domain: "sensor", device_class: "energy" }, { domain: "sensor" }] } },
      },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "days", selector: { number: { min: 1, max: 90, step: 1, mode: "box" } } },
          { name: "show_today", selector: { boolean: {} } },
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
              { name: "color", selector: { ui_color: { default_color: "purple" } } },
              { name: "bar_opacity", selector: { number: { min: 0.1, max: 1, step: 0.05, mode: "slider" } } },
              {
                name: "value_display",
                selector: {
                  select: {
                    mode: "dropdown",
                    options: [
                      { value: "above", label: "Oberhalb der Balken" },
                      { value: "tooltip", label: "Als Tooltip" },
                      { value: "both", label: "Oberhalb und Tooltip" },
                    ],
                  },
                },
              },
              { name: "decimals", selector: { number: { min: 0, max: 3, step: 1, mode: "box" } } },
              { name: "animate", selector: { boolean: {} } },
              { name: "unit", selector: { text: {} } },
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
                {
                  type: "grid",
                  name: "",
                  schema: [
                    { name: "total_icon", selector: { icon: {} } },
                    { name: "total_label", selector: { text: {} } },
                    { name: "average_icon", selector: { icon: {} } },
                    { name: "average_label", selector: { text: {} } },
                  ],
                },
              ]
            : []),
        ],
      },
      interactionsSchema(),
    ];
  }
}

customElements.define("ha-moon-history-card", HaMoonHistoryCard);
customElements.define("ha-moon-history-card-editor", HaMoonHistoryCardEditor);

// Alter Name bleibt als Alias, damit bestehende Dashboards weiter funktionieren (veraltet)
if (!customElements.get("consumption-bar-card")) {
  customElements.define("consumption-bar-card", class extends HaMoonHistoryCard {});
}

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-history-card",
  name: "Moon History (Verbrauch)",
  description: "Tagesverbrauch der letzten N Tage als Balkendiagramm mit Summe und Durchschnitt",
  preview: true,
});

console.info(`%c HA-MOON-HISTORY-CARD %c v${VERSION} `, "background:#926bc7;color:#fff", "");
