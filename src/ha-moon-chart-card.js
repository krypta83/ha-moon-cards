/**
 * HA Moon Chart Card
 * Verlauf mehrerer Sensoren (z.B. PV-Leistung und Hausverbrauch) als Linien,
 * mit Legende und aktuellen Werten – im Design der ha-moon-* Karten.
 *
 * type: custom:ha-moon-chart-card
 * title: Aktuell
 * span: today            # today | today+tomorrow | yesterday+today | 24h | 48h
 * collection_key: energy_weather  # optional: Zeitraum aus einer Datumsauswahl-Karte (energy-date-selection);
 *                                 # „heute“ oder keine Auswahl = span
 * chart: classic         # classic (geglättet) | line | step | bar (Balken je Stunde)
 * show_tooltip: true     # Tooltip beim Überfahren
 * legend_position: top   # top | bottom
 * hover_readouts: true   # Legende zeigt beim Überfahren die Werte des Zeitpunkts
 * stat_type: mean        # Statistik: mean (Durchschnitt) | min | max – auch pro Serie
 * series:
 *   - entity: sensor.pv_power
 *     color: solar
 *     fill: gradient     # gradient | solid | none
 *     stroke_width: 2    # Linienstärke in px
 *   - entity: sensor.house_consumption
 *     color: home
 */

import {
  VERSION, ICONS, HEADER_HTML, MoonCardBase, MoonEditorBase, interactionsSchema,
  cssColor, startOfDay, addDays, toMs,
} from "./ha-moon-common.js";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const DEFAULTS = {
  span: "today",
  chart: "classic",
  show_head: true,
  show_legend: true,
  legend_position: "top",
  readouts: true,
  show_axis: true,
  chart_height: 140,
  show_tooltip: true,
  hover_readouts: true,
  stat_type: "mean",
};
const STAT_TYPES = ["mean", "min", "max"];

// Bedeutungsfarben wie im Energie-Dashboard, sonst HA-Farben oder eigene CSS-Farben
const SEMANTIC_COLORS = {
  solar: "var(--energy-solar-color, #ff9800)",
  home: "var(--energy-home-color, var(--purple-color, #926bc7))",
  grid: "var(--energy-grid-consumption-color, #488fc2)",
  grid_return: "var(--energy-grid-return-color, #8353d1)",
  battery: "var(--energy-battery-out-color, #4db6ac)",
  battery_in: "var(--energy-battery-in-color, #f06292)",
  gas: "var(--energy-gas-color, #8e021b)",
  water: "var(--energy-water-color, #00bcd4)",
};
const PALETTE = ["purple", "amber", "blue", "teal", "red", "green", "orange", "pink"];

function seriesColor(color, i) {
  const c = color || PALETTE[i % PALETTE.length];
  return SEMANTIC_COLORS[c] || cssColor(c);
}

const SPANS = ["today", "today+tomorrow", "yesterday+today", "24h", "48h"];

const STRINGS = {
  de: {
    default_title: "Verlauf",
    span: {
      today: "Heute",
      "today+tomorrow": "Heute und morgen",
      "yesterday+today": "Gestern und heute",
      "24h": "Letzte 24 Stunden",
      "48h": "Letzte 48 Stunden",
    },
    no_series: "Bitte mindestens eine Entität unter „Serien“ hinzufügen",
    no_data: "Keine Verlaufsdaten vorhanden",
    loading: "Lade Daten …",
  },
  en: {
    default_title: "History",
    span: {
      today: "Today",
      "today+tomorrow": "Today and tomorrow",
      "yesterday+today": "Yesterday and today",
      "24h": "Last 24 hours",
      "48h": "Last 48 hours",
    },
    no_series: "Please add at least one entity under “Series”",
    no_data: "No history available",
    loading: "Loading …",
  },
};

const REFRESH_MS = 5 * 60 * 1000;
const DAY_MS = 24 * 3600e3;
const LIVE_MS = 60 * 1000;

/** Glatte Kurve ohne Überschwinger (monotone kubische Interpolation) */
function monotonePath(p) {
  const n = p.length;
  if (!n) return "";
  if (n === 1) return `M${p[0][0]},${p[0][1]}`;
  const dx = [], m = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = p[i + 1][0] - p[i][0];
    m[i] = dx[i] ? (p[i + 1][1] - p[i][1]) / dx[i] : 0;
  }
  const t = [m[0]];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  t[n - 1] = m[n - 2];
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
    } else {
      const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
      if (s > 9) {
        const k = 3 / Math.sqrt(s);
        t[i] = k * a * m[i];
        t[i + 1] = k * b * m[i];
      }
    }
  }
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    const [x0, y0] = p[i], [x1, y1] = p[i + 1];
    d += ` C${(x0 + h).toFixed(1)},${(y0 + t[i] * h).toFixed(1)} ${(x1 - h).toFixed(1)},${(y1 - t[i + 1] * h).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return d;
}

function linePath(p, step) {
  if (!p.length) return "";
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 1; i < p.length; i++) {
    if (step) d += ` H${p[i][0].toFixed(1)}`;
    d += ` ${step ? "V" : "L"}${step ? p[i][1].toFixed(1) : `${p[i][0].toFixed(1)},${p[i][1].toFixed(1)}`}`;
  }
  return d;
}

class HaMoonChartCard extends MoonCardBase {
  constructor() {
    super();
    this._raw = null; // { entity: [{t, v}] }
    this._error = null;
    this._lastFetch = 0;
    this._lastLive = 0;
    this._fetching = false;
    this._period = null; // Zeitraum aus der Datumsauswahl (null = span)
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _fallbackIcon() {
    return ICONS.chart;
  }
  get _series() {
    return (this._config?.series || [])
      .map((s) => (typeof s === "string" ? { entity: s } : s))
      .filter((s) => s && s.entity);
  }
  get _actionEntity() {
    return this._config?.entity || this._series[0]?.entity;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-chart-card-editor");
  }

  static getStubConfig(hass) {
    const power = Object.keys(hass.states)
      .filter((id) => id.startsWith("sensor.") && hass.states[id].attributes.device_class === "power")
      .slice(0, 2);
    return { series: power.map((entity) => ({ entity, fill: "gradient" })) };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    const prev = this._config;
    this._config = { ...DEFAULTS, ...config };
    if (!SPANS.includes(this._config.span)) this._config.span = DEFAULTS.span;
    if (!STAT_TYPES.includes(this._config.stat_type)) this._config.stat_type = DEFAULTS.stat_type;
    const key = (c) =>
      JSON.stringify([c?.span, c?.stat_type, c?.collection_key, (c?.series || []).map((s) => [s?.entity ?? s, s?.stat_type])]);
    if (prev && (prev.collection_key || "") !== (this._config.collection_key || "")) {
      this._unlinkPeriod();
      this._period = null;
      this._linkPeriod();
    }
    if (!prev || key(prev) !== key(this._config)) {
      this._raw = null;
      this._lastFetch = 0;
      this._animDone = false;
      this._fetch();
    }
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!old) this._linkPeriod();
    const changed = !old || this._series.some((s) => old.states[s.entity] !== hass.states[s.entity]);
    if (changed && Date.now() - this._lastFetch > REFRESH_MS) this._fetch();
    if (!old) return this._render();
    if (!changed) return;
    this._renderLegend();
    // Linienende mit dem aktuellen Wert höchstens einmal pro Minute nachziehen
    if (Date.now() - this._lastLive > LIVE_MS) {
      this._lastLive = Date.now();
      this._renderChart();
    }
  }

  connectedCallback() {
    super.connectedCallback();
    this._timer = setInterval(() => this._fetch(), REFRESH_MS);
    this._linkPeriod();
    this._fetch();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._timer);
    this._unlinkPeriod();
  }

  /* ---------------- Datumsauswahl (collection_key) ---------------- */

  /** Zeitraum-Sammlung der Datumsauswahl-Karte; HA legt sie unter connection["_<key>"] ab */
  get _collection() {
    const key = String(this._config?.collection_key || "").trim();
    const conn = this._hass?.connection;
    if (!key || !conn) return null;
    return conn[`_${key}`] || (key.startsWith("energy_") ? null : conn[`_energy_${key}`]) || null;
  }

  /** Mit der Datumsauswahl verbinden; existiert sie noch nicht (Karte lädt später), erneut versuchen */
  _linkPeriod() {
    if (this._collUnsub || this._collRetry || !this.isConnected || !this._config?.collection_key) return;
    const coll = this._collection;
    if (!coll?.subscribe) {
      if (this._hass) this._collRetry = setTimeout(() => {
        this._collRetry = null;
        this._linkPeriod();
      }, 1000);
      return;
    }
    this._coll = coll;
    const unsub = coll.subscribe(() => this._onPeriod());
    this._collUnsub = typeof unsub === "function" ? unsub : () => unsub?.then?.((f) => f?.());
    this._onPeriod();
  }

  _unlinkPeriod() {
    clearTimeout(this._collRetry);
    this._collRetry = null;
    try {
      this._collUnsub?.();
    } catch (e) {
      /* bereits abgemeldet */
    }
    this._collUnsub = null;
    this._coll = null;
  }

  /** Gewählten Zeitraum übernehmen; „heute“ (oder nichts gewählt) = eigener span */
  _onPeriod() {
    const coll = this._coll;
    const start = coll?.start ? new Date(coll.start) : null;
    let period = null;
    if (start && !isNaN(start)) {
      let end = coll.end ? new Date(coll.end) : null;
      // HA liefert das Ende als 23:59:59.999 – auf Mitternacht runden; ohne Ende = bis jetzt
      if (end && !isNaN(end)) end = new Date(Math.round(end.getTime() / 60e3) * 60e3);
      else end = new Date();
      const today = startOfDay(new Date());
      const isToday = start.getTime() === today.getTime() && end.getTime() <= addDays(today, 1).getTime();
      if (!isToday && end > start) period = { start, end };
    }
    const k = (p) => (p ? `${p.start.getTime()}-${p.end.getTime()}` : "");
    if (k(period) === k(this._period)) return;
    this._period = period;
    this._raw = null;
    this._lastFetch = 0;
    this._animDone = false;
    this._render();
    this._fetch();
  }

  _onResize() {
    this._renderChart();
  }

  getCardSize() {
    return 2 + (this._config?.show_legend === false ? 0 : this._series.length * 0.5) + 3;
  }

  getGridOptions() {
    return { columns: 6, rows: 5, min_columns: 4, min_rows: 3 };
  }

  /* ---------------- Zeitraum & Daten ---------------- */

  get _range() {
    if (this._period) return { start: this._period.start, end: this._period.end };
    const now = new Date();
    const today = startOfDay(now);
    // Balken über 24/48 h: auf volle Stunden ausrichten (letzter Balken = laufende Stunde)
    if (this._config.chart === "bar" && /^(24|48)h$/.test(this._config.span)) {
      const end = new Date(now);
      end.setMinutes(0, 0, 0);
      end.setHours(end.getHours() + 1);
      return { start: new Date(end - parseInt(this._config.span) * 3600e3), end };
    }
    switch (this._config.span) {
      case "today+tomorrow": return { start: today, end: addDays(today, 2) };
      case "yesterday+today": return { start: addDays(today, -1), end: addDays(today, 1) };
      case "24h": return { start: new Date(now - 24 * 3600e3), end: now };
      case "48h": return { start: new Date(now - 48 * 3600e3), end: now };
      default: return { start: today, end: addDays(today, 1) };
    }
  }

  async _fetch() {
    const ids = this._series.map((s) => s.entity);
    if (!this._hass || !this._config || this._fetching || !this.isConnected || !ids.length) return;
    this._fetching = true;
    this._lastFetch = Date.now();
    const { start, end } = this._range;
    const rangeKey = `${start.getTime()}-${end.getTime()}`;
    const until = new Date(Math.min(Date.now(), end.getTime()));
    // Statistik-Raster nach Länge: 5 Minuten (nur ~10 Tage gespeichert), sonst Stunden oder Tage
    const dur = end - start;
    const [period, half] =
      dur <= 3 * DAY_MS && Date.now() - start < 9 * DAY_MS ? ["5minute", 150e3]
      : dur <= 40 * DAY_MS ? ["hour", 1800e3]
      : ["day", DAY_MS / 2];
    let stale = false;
    const typeOf = (id) => this._statType(this._series.find((s) => s.entity === id));
    try {
      const raw = {};
      // 1. Kurzzeit-Statistik (5-Minuten-Werte: Durchschnitt, Min oder Max) – schnell und schon geglättet
      try {
        const stats = await this._hass.callWS({
          type: "recorder/statistics_during_period",
          start_time: start.toISOString(),
          end_time: until.toISOString(),
          statistic_ids: ids,
          period,
          types: [...new Set(ids.map(typeOf))],
        });
        for (const id of ids) {
          const k = typeOf(id);
          const rows = (stats?.[id] || []).filter((r) => r[k] != null);
          if (rows.length) raw[id] = rows.map((r) => ({ t: toMs(r.start) + half, v: r[k] }));
        }
      } catch (e) {
        /* Statistik nicht verfügbar – Verlauf verwenden */
      }
      // 2. Verlauf für alle Entitäten ohne Statistik
      const missing = ids.filter((id) => !raw[id]);
      if (missing.length) {
        const hist = await this._hass.callWS({
          type: "history/history_during_period",
          start_time: start.toISOString(),
          end_time: until.toISOString(),
          entity_ids: missing,
          minimal_response: true,
          no_attributes: true,
          significant_changes_only: false,
        });
        for (const id of missing) {
          raw[id] = (hist?.[id] || [])
            .map((h) => ({ t: (h.lu ?? h.lc ?? 0) * 1000 || toMs(h.last_updated), v: parseFloat(h.s ?? h.state) }))
            .filter((p) => Number.isFinite(p.v) && Number.isFinite(p.t));
        }
      }
      // Zeitraum inzwischen gewechselt (Datumsauswahl): Ergebnis verwerfen und neu laden
      stale = rangeKey !== `${this._range.start.getTime()}-${this._range.end.getTime()}`;
      if (!stale) {
        this._raw = raw;
        this._error = null;
      }
    } catch (e) {
      this._error = e?.message || String(e);
    } finally {
      this._fetching = false;
      if (stale) this._fetch();
      else this._render();
    }
  }

  /** Statistik-Art einer Serie: eigene Angabe, sonst die der Karte */
  _statType(s) {
    const v = s?.stat_type || this._config.stat_type;
    return STAT_TYPES.includes(v) ? v : "mean";
  }

  /** Werte auf ein gemeinsames Zeitraster bringen (Durchschnitt, Min oder Max pro Abschnitt) */
  _buckets(count) {
    const { start, end } = this._range;
    const t0 = start.getTime(), t1 = end.getTime();
    const bw = (t1 - t0) / count;
    const now = Date.now();
    const last = Math.min(count, Math.ceil((now - t0) / bw));
    const out = {};
    for (const s of this._series) {
      const pts = (this._raw?.[s.entity] || []).slice().sort((a, b) => a.t - b.t);
      const vals = new Array(count).fill(null);
      const type = this._statType(s);
      let j = 0, carry = null;
      while (j < pts.length && pts[j].t < t0) carry = pts[j++].v;
      for (let i = 0; i < last; i++) {
        const be = t0 + (i + 1) * bw;
        let sum = 0, n = 0, lo = Infinity, hi = -Infinity;
        while (j < pts.length && pts[j].t < be) {
          const v = pts[j].v;
          sum += v;
          n++;
          if (v < lo) lo = v;
          if (v > hi) hi = v;
          carry = pts[j++].v;
        }
        vals[i] = !n ? carry : type === "min" ? lo : type === "max" ? hi : sum / n;
      }
      // Aktueller Zustand als letzter Punkt
      const st = parseFloat(this._hass?.states[s.entity]?.state);
      if (Number.isFinite(st) && last > 0 && now < t1) vals[last - 1] = st;
      out[s.entity] = { vals, current: Number.isFinite(st) ? st : null };
    }
    return { out, t0, t1, bw, last, now };
  }

  /* ---------------- Darstellung ---------------- */

  _render() {
    if (!this._config) return;
    const c = this._config;
    const t = this._t;
    this._ensureCard(
      STYLE,
      `${HEADER_HTML}
      <div class="legend"></div>
      <div class="chart"><div class="plot"></div><div class="tooltip" hidden></div></div>`
    );
    const root = this.shadowRoot;
    // Legende oberhalb oder unterhalb des Diagramms
    const legend = root.querySelector(".legend");
    const chartEl = root.querySelector(".chart");
    const bottom = c.legend_position === "bottom";
    if (bottom) chartEl.after(legend);
    else chartEl.before(legend);
    legend.classList.toggle("bottom", bottom);
    this._applyCommon();
    // Icon-Farbe: eigene Farbe oder die der ersten Serie
    if (!c.color) {
      root.querySelector("ha-card").style.setProperty("--moon-color", seriesColor(this._series[0]?.color, 0));
    }
    root.querySelector(".header").hidden = c.show_head === false;
    root.querySelector(".subtitle").textContent = this._period ? this._periodText() : t.span?.[c.span] || "";
    this._renderLegend();
    this._renderChart();
  }

  /** Gewählter Zeitraum als Text: „Mo., 8.12.“ oder „1.12. – 7.12.“ */
  _periodText() {
    const { start, end } = this._period;
    const last = new Date(end.getTime() - 1);
    const year = start.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {};
    const d = (x, o = {}) => x.toLocaleDateString(this._locale, { day: "numeric", month: "numeric", ...year, ...o });
    if (startOfDay(last).getTime() === start.getTime()) return d(start, { weekday: "short" });
    return `${d(start)} – ${d(last)}`;
  }

  _seriesName(s) {
    if (s.name) return s.name;
    const st = this._hass?.states[s.entity];
    if (!st) return s.entity;
    try {
      const n = this._hass.formatEntityName?.(st, undefined);
      if (n) return n;
    } catch (e) {
      /* ältere HA-Versionen */
    }
    return st.attributes.friendly_name || s.entity;
  }

  _readout(s) {
    const st = this._hass?.states[s.entity];
    if (!st) return "–";
    const v = parseFloat(st.state);
    if (s.decimals == null && this._config.decimals == null && this._hass.formatEntityState) {
      try {
        return this._hass.formatEntityState(st);
      } catch (e) {
        /* Fallback unten */
      }
    }
    if (!Number.isFinite(v)) return st.state;
    const unit = s.unit || st.attributes.unit_of_measurement || "";
    return `${this._fmt(v, s.decimals ?? this._config.decimals ?? 0)}${unit ? ` ${unit}` : ""}`;
  }

  /** Nachkommastellen: Serie → Karte → Anzeigegenauigkeit der Entität → 0 */
  _dec(s) {
    return s.decimals ?? this._config.decimals ?? this._hass?.entities?.[s.entity]?.display_precision ?? 0;
  }

  _valueText(s, v) {
    if (v == null) return "–";
    const unit = this._unitOf(s);
    return `${this._fmt(v, this._dec(s))}${unit ? ` ${unit}` : ""}`;
  }

  get _tooltipEnabled() {
    return this._config?.show_tooltip !== false || this._config?.hover_readouts !== false;
  }

  /** Legende zeigt beim Überfahren die Werte des Zeitpunkts */
  get _legendReadouts() {
    const c = this._config;
    return c.hover_readouts !== false && c.show_legend !== false && this._series.length > 0;
  }

  _onHover(i) {
    // Tooltip aus, Werte in der Legende: Tooltip zeigt nur die Uhrzeit
    if (this._config.show_tooltip === false && this._legendReadouts) this._showTooltip(i, true);
    else super._onHover(i);
    if (this._legendReadouts) this._renderLegend(i);
  }

  _onHoverEnd() {
    const was = this._hoverIndex != null;
    super._onHoverEnd();
    if (was) this._renderLegend();
  }

  _renderLegend(hover = null) {
    const el = this.shadowRoot.querySelector(".legend");
    if (!el || !this._config) return;
    const c = this._config;
    const hovering = hover != null && this._bk;
    el.hidden = c.show_legend === false || !this._series.length;
    if (el.hidden) return;
    el.innerHTML = this._series
      .map(
        (s, i) => `
        <div class="legend-row">
          <span class="swatch" style="--c:${seriesColor(s.color, i)}"></span>
          <span class="legend-name">${esc(this._seriesName(s))}</span>
          ${
            hovering
              ? `<span class="legend-value hover">${esc(this._valueText(s, this._bk.out[s.entity]?.vals[hover]))}</span>`
              : c.readouts !== false
                ? `<span class="legend-value">${esc(this._readout(s))}</span>`
                : ""
          }
        </div>`
      )
      .join("");
  }

  _unitOf(s) {
    return s.unit || this._hass?.states[s.entity]?.attributes?.unit_of_measurement || "";
  }

  _showTooltip(i, timeOnly = false) {
    const b = this._bk;
    const geo = this._geo;
    if (!b || !geo) return this._hideTooltip();
    const time = new Date(b.t0 + (i + 0.5) * b.bw);
    const multiDay = b.t1 - b.t0 > 26 * 3600e3;
    const long = b.t1 - b.t0 > 8 * DAY_MS;
    const fmt = (d, day) =>
      b.bw >= DAY_MS - 3600e3 && day
        ? d.toLocaleDateString(this._locale, { weekday: "short", day: "numeric", month: "numeric" })
        : d.toLocaleString(this._locale, {
            ...(day ? { weekday: "short" } : {}),
            ...(day && long ? { day: "numeric", month: "numeric" } : {}),
            hour: "2-digit", minute: "2-digit",
          });
    // Balken: Zeitraum des Balkens („Mo 05:00 – 06:00“), sonst Zeitpunkt
    const label = this._config.chart === "bar"
      ? `${fmt(new Date(b.t0 + i * b.bw), multiDay)} – ${fmt(new Date(b.t0 + (i + 1) * b.bw), false)}`
      : fmt(time, multiDay);
    let rows = "", topV = -Infinity;
    if (!timeOnly) this._series.forEach((s, k) => {
      const v = b.out[s.entity]?.vals[i];
      if (v == null) return;
      topV = Math.max(topV, v);
      const unit = this._unitOf(s);
      rows += `<div class="tt-row"><span class="tt-dot" style="--c:${seriesColor(s.color, k)}"></span>${esc(this._seriesName(s))}: <b>${esc(this._valueText(s, v))}</b></div>`;
    });
    // Ohne Werte (Zukunft): nur Uhrzeit und gestrichelte Linie
    this._placeTooltip(`<div class="tt-date">${label}</div>${rows}`, i, geo.cx(i), rows ? geo.y(topV) : geo.top);
    // Nur Uhrzeit: auf der X-Achse statt über der Linie, Achsenbeschriftung ausblenden
    const root = this.shadowRoot;
    const tt = root.querySelector(".tooltip");
    const svgEl = root.querySelector(".plot svg");
    tt.classList.toggle("axis", timeOnly);
    svgEl?.classList.toggle("axis-hover", timeOnly);
    tt.classList.toggle("follow", !timeOnly);
    if (!timeOnly) this._followTooltip();
    if (timeOnly && svgEl) {
      const cr = root.querySelector(".chart").getBoundingClientRect();
      const sr = svgEl.getBoundingClientRect();
      tt.style.top = `${sr.top - cr.top + geo.axisY}px`;
    }
  }

  _onPointerMove() {
    this._followTooltip();
  }

  /** Tooltip neben den Zeiger setzen (rechts, sonst links, sonst darüber) – er verdeckt ihn nicht */
  _followTooltip() {
    const root = this.shadowRoot;
    const tt = root.querySelector(".tooltip");
    const chart = root.querySelector(".chart");
    if (!this._ptr || !tt || tt.hidden || !tt.classList.contains("follow") || !chart) return;
    const cr = chart.getBoundingClientRect();
    const px = this._ptr.x - cr.left;
    const py = this._ptr.y - cr.top;
    const w = tt.offsetWidth;
    const h = tt.offsetHeight;
    const gap = 16;
    let left, top;
    if (px + gap + w <= cr.width) left = px + gap;
    else if (px - gap - w >= 0) left = px - gap - w;
    if (left != null) {
      top = py - h / 2;
      top = Math.max(Math.min(0, cr.height - h), Math.min(top, cr.height - h));
    } else {
      // Zu schmal für daneben: über dem Zeiger, sonst darunter
      left = Math.max(0, Math.min(cr.width - w, px - w / 2));
      top = py - gap - h >= -8 ? py - gap - h : py + gap;
    }
    tt.style.left = `${Math.round(left)}px`;
    tt.style.top = `${Math.round(top)}px`;
  }

  _hideTooltip() {
    super._hideTooltip();
    this.shadowRoot.querySelector(".plot svg")?.classList.remove("axis-hover");
  }

  _renderChart() {
    const el = this.shadowRoot.querySelector(".plot");
    if (!el || !this._config) return;
    this._onHoverEnd();
    const t = this._t;
    const c = this._config;
    if (!this._series.length) return void (el.innerHTML = `<div class="msg">${t.no_series}</div>`);
    if (this._error) return void (el.innerHTML = `<div class="msg err">${this._error}</div>`);
    if (!this._raw) return void (el.innerHTML = `<div class="msg">${t.loading}</div>`);

    const W = Math.max(200, (this._width || 360) - 24);
    const showAxis = c.show_axis !== false;
    const padT = 8, padB = showAxis ? 26 : 6, padL = 4, padR = 6;
    // Im Raster mit fester Höhe füllt das Diagramm den freien Platz, sonst die eingestellte Höhe
    const defPlot = Math.max(60, Number(c.chart_height) || DEFAULTS.chart_height);
    const plotH = Math.max(50, this._chartHeight(defPlot + padT + padB, 50 + padT + padB) - padT - padB);
    const H = plotH + padT + padB;
    const plotW = W - padL - padR;
    const isBar = c.chart === "bar";
    let count = Math.max(48, Math.min(288, Math.round(plotW / 3)));
    if (isBar) {
      // Balken je Stunde (bei wenig Platz je 2, 3 … Stunden), mind. 6 px pro Balkengruppe
      const hours = Math.max(1, Math.round((this._range.end - this._range.start) / 3600e3) || 24);
      // Runde Abschnitte: 1, 2, 3, 4, 6, 8, 12 Stunden, 1, 2, 3 Tage, 1 Woche
      const steps = [1, 2, 3, 4, 6, 8, 12, 24, 48, 72, 168];
      const per = steps.find((p) => plotW / (hours / p) >= 6) ?? 168;
      count = Math.max(1, Math.ceil(hours / per));
    }
    const b = this._buckets(count);
    this._bk = b;
    const all = Object.values(b.out).flatMap((o) => o.vals.filter((v) => v != null));
    if (!all.length) return void (el.innerHTML = `<div class="msg">${t.no_data}</div>`);

    const minV = Math.min(0, ...all);
    const maxV = Math.max(...all);
    const span = maxV - minV || 1;
    const yMin = minV, yMax = maxV + span * 0.08;
    const yb = padT + plotH;
    const y = (v) => yb - ((v - yMin) / (yMax - yMin)) * plotH;
    const cx = (i) => padL + (i + 0.5) * (plotW / count);
    this._geo = { cx, y, top: padT, axisY: showAxis ? H - 10 : padT + plotH };
    const y0 = y(Math.max(yMin, 0));
    const anim = this._animClass();

    let svg = `<svg class="${anim}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img"><defs>`;
    this._series.forEach((s, k) => {
      const col = seriesColor(s.color, k);
      svg += `<linearGradient id="g${k}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style="stop-color:${col};stop-opacity:.35"/>
        <stop offset="1" style="stop-color:${col};stop-opacity:.02"/></linearGradient>`;
    });
    svg += `</defs>`;
    if (showAxis) svg += `<line class="baseline" x1="${padL}" x2="${W - padR}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}"/>`;

    // Flächen zuerst, dann Linien (spätere Serien liegen oben)
    const shapes = isBar ? [] : this._series.map((s, k) => {
      const vals = b.out[s.entity].vals;
      const pts = [];
      vals.forEach((v, i) => v != null && pts.push([cx(i), y(v)]));
      if (!pts.length) return null;
      const d = c.chart === "step" ? linePath(pts, true) : c.chart === "line" ? linePath(pts, false) : monotonePath(pts);
      return { s, k, pts, d, col: seriesColor(s.color, k) };
    }).filter(Boolean);

    for (const sh of shapes) {
      const fill = sh.s.fill ?? "gradient";
      if (fill === "none" || sh.pts.length < 2) continue;
      const first = sh.pts[0], last = sh.pts[sh.pts.length - 1];
      const area = `${sh.d} L${last[0].toFixed(1)},${y0.toFixed(1)} L${first[0].toFixed(1)},${y0.toFixed(1)} Z`;
      const style = fill === "solid" ? `fill:${sh.col};fill-opacity:.25` : `fill:url(#g${sh.k})`;
      svg += `<path class="area" d="${area}" style="${style}"/>`;
    }
    for (const sh of shapes) {
      const sw = Math.max(0.5, Math.min(8, Number(sh.s.stroke_width) || 2));
      svg += `<path class="line draw" pathLength="1" d="${sh.d}" style="stroke:${sh.col};stroke-width:${sw}"/>`;
      const last = sh.pts[sh.pts.length - 1];
      // Endpunkt = aktueller Wert
      svg += `<circle class="end-dot fade" cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="${(2.5 + sw / 2).toFixed(1)}" style="--i:20;stroke:${sh.col};stroke-width:${Math.max(2, sw)}"/>`;
    }

    // Balken: je Abschnitt nebeneinander pro Serie, oben abgerundet
    const cwb = plotW / count;
    const bars = [];
    if (isBar) {
      const n = this._series.length;
      const groupW = cwb * (count > 36 ? 0.8 : 0.7);
      const gap = n > 1 ? Math.min(2, groupW * 0.08) : 0;
      const bw = Math.max(1, (groupW - gap * (n - 1)) / n);
      for (let i = 0; i < count; i++) {
        let g = "";
        this._series.forEach((s, k) => {
          const v = b.out[s.entity].vals[i];
          if (v == null || v === 0) return;
          const x = cx(i) - groupW / 2 + k * (bw + gap);
          const yt = y(v);
          const top = Math.min(yt, y0), h = Math.max(1, Math.abs(y0 - yt));
          const r = Math.min(3, bw / 2, h);
          g += `<rect class="bar" x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${r.toFixed(1)}" style="fill:${seriesColor(s.color, k)}"/>`;
        });
        bars.push(g);
      }
    }

    // Aktueller Zeitpunkt als gestrichelte Linie (nur wenn „jetzt“ nicht am Rand liegt)
    const nowFrac = (b.now - b.t0) / (b.t1 - b.t0);
    if (nowFrac > 0.01 && nowFrac < 0.99) {
      const xn = (padL + nowFrac * plotW).toFixed(1);
      svg += `<line class="now-line fade" style="--i:20" x1="${xn}" x2="${xn}" y1="${padT}" y2="${yb}"/>`;
    }

    // Hover: Linie und Punkte pro Abschnitt (über den ganzen Zeitraum)
    for (let i = 0; i < count; i++) {
      if (isBar) {
        svg += `<g class="bar-g bar-col" data-i="${i}">${bars[i]}</g>`;
        continue;
      }
      svg += `<g class="bar-g" data-i="${i}"><line class="hover-line" x1="${cx(i).toFixed(1)}" x2="${cx(i).toFixed(1)}" y1="${padT}" y2="${yb}"/>`;
      for (const sh of shapes) {
        const v = b.out[sh.s.entity].vals[i];
        if (v != null) svg += `<circle class="hover-dot" cx="${cx(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="${(4.5 + Math.max(0.5, Math.min(8, Number(sh.s.stroke_width) || 2)) / 2).toFixed(1)}" style="fill:${sh.col}"/>`;
      }
      svg += `</g>`;
    }

    if (showAxis) {
      for (const tk of this._ticks(b.t0, b.t1)) {
        const x = padL + ((tk - b.t0) / (b.t1 - b.t0)) * plotW;
        const anchor = tk === b.t0 ? "start" : tk === b.t1 ? "end" : "middle";
        svg += `<text class="xtick" x="${x.toFixed(1)}" y="${H - 6}" text-anchor="${anchor}">${this._tickLabel(tk)}</text>`;
      }
    }
    const cw = plotW / count;
    for (let i = 0; i < count; i++) {
      svg += `<rect class="hit" data-i="${i}" x="${(padL + i * cw).toFixed(1)}" y="${padT}" width="${(cw + 0.5).toFixed(1)}" height="${plotH}"/>`;
    }
    svg += `</svg>`;
    el.innerHTML = svg;
  }

  _ticks(t0, t1) {
    const hours = (t1 - t0) / 3600e3;
    this._dayTicks = hours > 50;
    if (this._dayTicks) {
      // Mehrere Tage: Tagesgrenzen, höchstens ~7 Beschriftungen
      const days = Math.round(hours / 24);
      const stride = Math.max(1, Math.ceil(days / 7));
      const first = startOfDay(new Date(t0 + DAY_MS / 2));
      const out = [];
      for (let k = 0; ; k += stride) {
        const t = addDays(first, k).getTime();
        if (t > t1 - 0.04 * (t1 - t0)) break;
        if (t >= t0) out.push(t);
      }
      return out;
    }
    const stepH = hours <= 26 ? 12 : 24;
    const aligned = new Date(t0).getHours() === 0 && new Date(t0).getMinutes() === 0;
    if (aligned) {
      // Tagesbereiche: Anfang, Mitte(n), Ende – z.B. „Di 00:00 · 12:00 · Mi 00:00“
      const step = hours <= 26 ? hours / 2 : hours / 4;
      const out = [];
      for (let k = 0; k * step <= hours + 1e-6; k++) out.push(t0 + k * step * 3600e3);
      out[out.length - 1] = t1;
      return out;
    }
    // Rollende Bereiche: runde Uhrzeiten (alle 6 bzw. 12 Stunden), nicht zu nah am Rand
    const step = (stepH / 2) * 3600e3;
    const first = new Date(t0);
    first.setMinutes(0, 0, 0);
    first.setHours(Math.ceil((first.getHours() + 1e-9) / (stepH / 2)) * (stepH / 2));
    const out = [];
    for (let t = first.getTime(); t < t1; t += step) {
      if (t - t0 > 0.06 * (t1 - t0) && t1 - t > 0.06 * (t1 - t0)) out.push(t);
    }
    return out;
  }

  _tickLabel(t) {
    const d = new Date(t);
    if (this._dayTicks) {
      return (this._range.end - this._range.start) > 8 * DAY_MS
        ? d.toLocaleDateString(this._locale, { day: "numeric", month: "numeric" })
        : d.toLocaleDateString(this._locale, { weekday: "short" });
    }
    const time = d.toLocaleTimeString(this._locale, { hour: "2-digit", minute: "2-digit" });
    return d.getHours() === 0 && d.getMinutes() === 0
      ? `${d.toLocaleDateString(this._locale, { weekday: "short" })} ${time}`
      : time;
  }
}

const STYLE = `
  .legend { margin-top: 16px; display: flex; flex-direction: column; gap: 6px; }
  .legend[hidden] { display: none; }
  .legend.bottom { margin-top: 12px; }
  .xtick { transition: opacity .15s; }
  svg.axis-hover .xtick { opacity: 0; }
  /* Fadenkreuz als Zeiger; Tooltip neben dem Zeiger statt darüber */
  .chart .hit { cursor: crosshair; }
  .tooltip.follow { transform: none; }
  /* Balken: beim Überfahren treten die anderen zurück */
  .bar { transition: opacity .2s ease; }
  svg.hovering .bar-col:not(.active) .bar { opacity: .35; }
  .tooltip.axis {
    transform: translate(-50%, -50%); padding: 1px 8px; border-radius: 10px;
    font-size: 11px; line-height: 1.4; box-shadow: none;
  }
  .tooltip.axis .tt-date { color: var(--primary-text-color); font-weight: var(--ha-font-weight-medium, 500); }
  .legend-row {
    display: flex; align-items: center; gap: 10px; min-width: 0;
    font-size: var(--ha-font-size-m, 14px); line-height: 1.4; color: var(--primary-text-color);
  }
  .swatch { width: 12px; height: 12px; border-radius: 3px; flex: none; background: var(--c); }
  .legend-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .legend-value { flex: none; font-weight: var(--ha-font-weight-medium, 500); white-space: nowrap; }
  .legend-value.hover { color: var(--primary-text-color); font-variant-numeric: tabular-nums; }
  .chart { margin-top: 16px; min-height: 100px; }
  .now-line { stroke: var(--secondary-text-color); stroke-width: 1; stroke-dasharray: 4 3; opacity: .55; }
  .baseline { stroke: var(--divider-color, rgba(0,0,0,.12)); stroke-width: 1; }
  .line { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  .end-dot { fill: var(--card-background-color, #fff); stroke-width: 2.5; }
  .hover-dot { opacity: 0; stroke: var(--card-background-color, #fff); stroke-width: 2; }
  .bar-g.active .hover-dot { opacity: 1; }
  .tt-dot { background: var(--c); border: none; }
`;

/* ---------------- Editor ---------------- */

const COLOR_OPTIONS = [
  { value: "solar", label: "Solar (Energie-Dashboard)" },
  { value: "home", label: "Haus" },
  { value: "grid", label: "Netzbezug" },
  { value: "grid_return", label: "Netzeinspeisung" },
  { value: "battery", label: "Batterie (Entladen)" },
  { value: "battery_in", label: "Batterie (Laden)" },
  { value: "gas", label: "Gas" },
  { value: "water", label: "Wasser" },
  ...["primary", "accent", "red", "pink", "purple", "deep-purple", "indigo", "blue", "light-blue",
    "cyan", "teal", "green", "light-green", "lime", "yellow", "amber", "orange", "deep-orange",
    "brown", "grey", "blue-grey"].map((c) => ({ value: c, label: c })),
];

const FILL_OPTIONS = [
  { value: "gradient", label: "Verlauf" },
  { value: "solid", label: "Flächig" },
  { value: "none", label: "Keine" },
];

class HaMoonChartCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      series: {
        title: "Serien",
        subTitle: "Serie bearbeiten",
        addLabel: "Entität hinzufügen",
        domain: "sensor",
        newItem: (entity) => ({ entity, fill: "gradient" }),
        swatch: (item, i) => seriesColor(item.color, i),
        itemDefaults: { fill: "gradient", stroke_width: 2 },
        labels: {
          entity: "Entität",
          name: "Name (leer = Name der Entität)",
          color: "Farbe",
          fill: "Füllung",
          stroke_width: "Linienstärke (px)",
          unit: "Einheit (optional)",
          decimals: "Nachkommastellen (leer = HA-Format)",
          stat_type: "Statistik (leer = wie Karte)",
        },
        itemSchema: () => [
          { name: "entity", required: true, selector: { entity: { domain: "sensor" } } },
          { name: "name", selector: { text: {} } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "color", selector: { select: { mode: "dropdown", custom_value: true, options: COLOR_OPTIONS } } },
              { name: "fill", selector: { select: { mode: "dropdown", options: FILL_OPTIONS } } },
            ],
          },
          { name: "stroke_width", selector: { number: { min: 0.5, max: 8, step: 0.5, mode: "slider", unit_of_measurement: "px" } } },
          {
            name: "stat_type",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "mean", label: "Durchschnitt" },
                  { value: "min", label: "Minimum" },
                  { value: "max", label: "Maximum" },
                ],
              },
            },
          },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "unit", selector: { text: {} } },
              { name: "decimals", selector: { number: { min: 0, max: 3, step: 1, mode: "box" } } },
            ],
          },
        ],
      },
    };
  }

  get _defaults() {
    return { ...DEFAULTS, animate: true };
  }

  get _labels() {
    return {
      series: "Serien",
      span: "Zeitraum",
      chart: "Diagrammart",
      chart_height: "Diagrammhöhe (px)",
      show_head: "Kopfzeile anzeigen",
      show_legend: "Legende anzeigen",
      legend_position: "Position der Legende",
      readouts: "Aktuelle Werte in der Legende",
      show_axis: "Zeitachse anzeigen",
      hover_readouts: "Werte beim Überfahren in der Legende",
      stat_type: "Statistik",
      collection_key: "Datumsauswahl verknüpfen (collection_key)",
      entity: "Entität für Detailansicht (optional)",
    };
  }

  get _helpers() {
    return {
      decimals: "Leer = Format der Entität aus Home Assistant",
      stat_type: "Welcher Wert pro Zeitabschnitt gezeichnet wird",
      collection_key: "Optional: derselbe collection_key wie bei der Datumsauswahl-Karte, z.B. energy_weather. Heute oder keine Auswahl = Zeitraum oben.",
    };
  }

  _schema() {
    return [
      { name: "title", selector: { text: {} } },
      { type: "moon_list", name: "series" },
      {
        type: "grid",
        name: "",
        schema: [
          {
            name: "span",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "today", label: "Heute" },
                  { value: "today+tomorrow", label: "Heute und morgen" },
                  { value: "yesterday+today", label: "Gestern und heute" },
                  { value: "24h", label: "Letzte 24 Stunden" },
                  { value: "48h", label: "Letzte 48 Stunden" },
                ],
              },
            },
          },
          {
            name: "chart",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "classic", label: "Geglättet" },
                  { value: "line", label: "Linie" },
                  { value: "step", label: "Stufen" },
                  { value: "bar", label: "Balken" },
                ],
              },
            },
          },
          {
            name: "stat_type",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "mean", label: "Durchschnitt" },
                  { value: "min", label: "Minimum" },
                  { value: "max", label: "Maximum" },
                ],
              },
            },
          },
        ],
      },
      { name: "collection_key", selector: { text: {} } },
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
              { name: "color", selector: { ui_color: {} } },
              { name: "show_head", selector: { boolean: {} } },
              { name: "show_legend", selector: { boolean: {} } },
              { name: "readouts", selector: { boolean: {} } },
              {
                name: "legend_position",
                selector: {
                  select: {
                    mode: "dropdown",
                    options: [
                      { value: "top", label: "Oberhalb des Diagramms" },
                      { value: "bottom", label: "Unterhalb des Diagramms" },
                    ],
                  },
                },
              },
              { name: "show_axis", selector: { boolean: {} } },
              { name: "animate", selector: { boolean: {} } },
              { name: "show_tooltip", selector: { boolean: {} } },
              { name: "hover_readouts", selector: { boolean: {} } },
              { name: "chart_height", selector: { number: { min: 60, max: 400, step: 10, mode: "box" } } },
              { name: "decimals", selector: { number: { min: 0, max: 3, step: 1, mode: "box" } } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Interaktionen",
        icon: "mdi:gesture-tap",
        schema: [
          { name: "entity", selector: { entity: {} } },
          ...interactionsSchema().schema,
        ],
      },
    ];
  }
}

customElements.define("ha-moon-chart-card", HaMoonChartCard);
customElements.define("ha-moon-chart-card-editor", HaMoonChartCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-chart-card",
  name: "Moon Chart (Verlauf)",
  description: "Verlauf mehrerer Sensoren als Linien mit Legende und aktuellen Werten",
  preview: true,
});

console.info(`%c HA-MOON-CHART-CARD %c v${VERSION} `, "background:#7e6a9e;color:#fff", "");
