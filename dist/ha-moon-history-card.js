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

const CARD_VERSION = "1.3.3";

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

const HOLD_MS = 500;
const DOUBLE_TAP_MS = 250;

// Farbnamen der HA-Farbauswahl (ui_color) → CSS-Variablen des Themes
const THEME_COLORS = new Set([
  "primary", "accent", "disabled", "red", "pink", "purple", "deep-purple", "indigo",
  "blue", "light-blue", "cyan", "teal", "green", "light-green", "lime", "yellow",
  "amber", "orange", "deep-orange", "brown", "light-grey", "grey", "dark-grey",
  "blue-grey", "black", "white",
]);
// Fallbacks, falls ein Theme eine Farbvariable nicht definiert
const THEME_FALLBACK = { purple: "#926bc7", "deep-purple": "#6e41ab", teal: "#009688", amber: "#ffc107" };
function isThemeColor(c) {
  return THEME_COLORS.has(c);
}
function cssColor(c) {
  if (!isThemeColor(c)) return c;
  return THEME_FALLBACK[c] ? `var(--${c}-color, ${THEME_FALLBACK[c]})` : `var(--${c}-color)`;
}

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

// Eingebaute Icons (unabhängig von ha-icon / Icon-Laden in HA)
const SVG_CHART = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16"/><path d="M7 16v-5"/><path d="M12 16V7"/><path d="M17 16v-3"/></svg>`;
const SVG_BOLT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/></svg>`;

// Entspricht der Logik im HA-Frontend (Profil → Zahlenformat)
function numberLocale(hass) {
  const loc = hass?.locale || {};
  const lang = loc.language || hass?.language || "de-CH";
  switch (loc.number_format) {
    case "comma_decimal": return ["en-US", "en"];
    case "decimal_comma": return ["de", "es", "it"];
    case "space_comma": return ["fr", "sv", "cs"];
    case "quote_decimal": return ["de-CH"];
    case "system": return undefined;
    case "none": return null;
    default: return [lang, "en-US"];
  }
}

const REFRESH_MS = 5 * 60 * 1000;

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function niceStep(max, targetTicks = 3) {
  if (max <= 0) return 1;
  const raw = max / targetTicks;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of [1, 2, 2.5, 5, 10]) {
    if (m * mag >= raw) return m * mag;
  }
  return 10 * mag;
}

class HaMoonHistoryCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._data = null; // [{date: Date, value: number|null, today: bool}]
    this._error = null;
    this._width = 0;
    this._lastFetch = 0;
    this._fetching = false;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-history-card-editor");
  }

  static getStubConfig(hass) {
    const energy = Object.keys(hass.states).find(
      (id) =>
        id.startsWith("sensor.") &&
        hass.states[id].attributes.device_class === "energy"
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
    this._ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width);
      if (w && w !== this._width) {
        this._width = w;
        this._renderChart();
      }
    });
    this._ro.observe(this);
    this._timer = setInterval(() => this._fetch(), REFRESH_MS);
    this._fetch();
  }

  disconnectedCallback() {
    this._ro?.disconnect();
    clearInterval(this._timer);
  }

  getCardSize() {
    return this._config?.show_summary === false ? 4 : 5;
  }

  getGridOptions() {
    const summary = this._config?.show_summary !== false;
    return { columns: 6, rows: summary ? 5 : 4, min_columns: 4, min_rows: 3 };
  }

  get _lang() {
    const l = (this._hass?.locale?.language || this._hass?.language || "de").split("-")[0];
    return l;
  }

  get _t() {
    return STRINGS[this._lang] || STRINGS.en;
  }

  _fmt(v, decimals = this._config.decimals) {
    const loc = numberLocale(this._hass);
    if (loc === null) return Number(v).toFixed(decimals);
    return new Intl.NumberFormat(loc, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(v);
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
      const rows = res?.[entity] || [];
      const byDay = new Map();
      for (const r of rows) {
        const t = typeof r.start === "number" ? r.start : Date.parse(r.start);
        byDay.set(startOfDay(new Date(t)).getTime(), r.change);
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
    if (!this.shadowRoot.querySelector("ha-card")) {
      this.shadowRoot.innerHTML = `
        <style>${STYLE}</style>
        <ha-card>
          <div class="header">
            <div class="icon-wrap"></div>
            <div class="titles">
              <div class="title"></div>
              <div class="subtitle"></div>
            </div>
          </div>
          <div class="chart"><div class="plot"></div><div class="tooltip" hidden></div></div>
          <div class="footer">
            <div class="stat">
              <div class="stat-icon total-icon"></div>
              <div>
                <div class="stat-label total-label"></div>
                <div class="stat-value total-value"></div>
              </div>
            </div>
            <div class="divider"></div>
            <div class="stat">
              <div class="stat-icon avg-icon"></div>
              <div>
                <div class="stat-label avg-label"></div>
                <div class="stat-value avg-value"></div>
              </div>
            </div>
          </div>
        </ha-card>`;
      this._attachListeners();
    }
    const root = this.shadowRoot;
    const card = root.querySelector("ha-card");
    card.style.setProperty("--cbc-color", cssColor(c.color || DEFAULTS.color));
    card.style.setProperty("--cbc-opacity", String(c.bar_opacity ?? DEFAULTS.bar_opacity));
    const clickable = this._actionOf("tap_action", "more-info") !== "none";
    card.classList.toggle("clickable", clickable);
    card.setAttribute("tabindex", clickable ? "0" : "-1");
    root.querySelector(".icon-wrap").classList.toggle(
      "clickable",
      this._actionOf("icon_tap_action", "more-info") !== "none"
    );
    const footer = root.querySelector(".footer");
    footer.hidden = c.show_summary === false;
    if (c.summary_color) {
      // HA-Farben werden dezent eingefärbt, eigene CSS-Farben exakt übernommen
      footer.style.background = isThemeColor(c.summary_color)
        ? `color-mix(in srgb, ${cssColor(c.summary_color)} 18%, transparent)`
        : c.summary_color;
    } else {
      footer.style.removeProperty("background");
    }
    this._renderHeader();
    this._setIcon(root.querySelector(".total-icon"), c.total_icon, SVG_BOLT);
    this._setIcon(root.querySelector(".avg-icon"), c.average_icon, SVG_CHART);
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

  /* ---------------- Interaktionen (Standard-HA-Aktionen) ---------------- */

  _actionOf(key, def) {
    return this._config?.[key]?.action ?? def;
  }

  _fireAction(action, fromIcon = false) {
    const c = this._config;
    if (!c) return;
    const config = fromIcon
      ? { entity: c.entity, tap_action: c.icon_tap_action ?? { action: "more-info" } }
      : {
          entity: c.entity,
          tap_action: c.tap_action ?? { action: "more-info" },
          hold_action: c.hold_action,
          double_tap_action: c.double_tap_action,
        };
    this.dispatchEvent(
      new CustomEvent("hass-action", { bubbles: true, composed: true, detail: { config, action } })
    );
  }

  _attachListeners() {
    const root = this.shadowRoot;
    const card = root.querySelector("ha-card");
    const icon = root.querySelector(".icon-wrap");
    const chart = root.querySelector(".chart");
    let holdTimer = null, held = false, start = null, tapTimer = null;

    card.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      held = false;
      start = { x: ev.clientX, y: ev.clientY };
      clearTimeout(holdTimer);
      if (this._actionOf("hold_action", "none") !== "none") {
        holdTimer = setTimeout(() => {
          held = true;
          this._fireAction("hold");
        }, HOLD_MS);
      }
    });
    const cancelHold = () => clearTimeout(holdTimer);
    card.addEventListener("pointercancel", cancelHold);
    card.addEventListener("pointerleave", cancelHold);
    card.addEventListener("pointermove", (ev) => {
      if (start && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 10) cancelHold();
    });

    card.addEventListener("click", (ev) => {
      clearTimeout(holdTimer);
      if (held) return void (held = false);
      const path = ev.composedPath();
      if (path.includes(icon)) {
        if (this._actionOf("icon_tap_action", "more-info") !== "none") this._fireAction("tap", true);
        return;
      }
      // Touch auf einen Balken zeigt nur den Tooltip
      if (this._touchTooltip) return void (this._touchTooltip = false);
      if (this._actionOf("double_tap_action", "none") !== "none") {
        if (tapTimer) {
          clearTimeout(tapTimer);
          tapTimer = null;
          this._fireAction("double_tap");
        } else {
          tapTimer = setTimeout(() => {
            tapTimer = null;
            this._fireAction("tap");
          }, DOUBLE_TAP_MS);
        }
        return;
      }
      if (this._actionOf("tap_action", "more-info") !== "none") this._fireAction("tap");
    });
    card.addEventListener("keydown", (ev) => {
      if ((ev.key === "Enter" || ev.key === " ") && ev.target === card) {
        ev.preventDefault();
        this._fireAction("tap");
      }
    });

    // Tooltip
    const show = (ev) => {
      if (!this._tooltipEnabled) return;
      const hit = ev.composedPath().find((n) => n.classList?.contains("hit"));
      if (!hit) return this._hideTooltip();
      this._showTooltip(Number(hit.dataset.i));
      if (ev.pointerType === "touch") this._touchTooltip = true;
    };
    chart.addEventListener("pointermove", show);
    chart.addEventListener("pointerdown", show);
    chart.addEventListener("pointerleave", (ev) => {
      if (ev.pointerType !== "touch") this._hideTooltip();
    });
  }

  get _tooltipEnabled() {
    return ["tooltip", "both"].includes(this._config?.value_display);
  }

  _showTooltip(i) {
    const d = this._data?.[i];
    const geo = this._geo;
    if (!d || d.value == null || !geo) return this._hideTooltip();
    const root = this.shadowRoot;
    const chart = root.querySelector(".chart");
    const svg = root.querySelector(".plot svg");
    const tt = root.querySelector(".tooltip");
    const locale = this._hass?.locale?.language || "de";
    const st = this._hass?.states[this._config.entity];
    const name = this._entityName();
    tt.innerHTML = `
      <div class="tt-date">${d.date.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })}</div>
      <div class="tt-row"><span class="tt-dot"></span>${name}: <b>${this._fmt(d.value)} ${this._unit}</b></div>`;
    tt.hidden = false;
    root.querySelectorAll(".bar-g.active").forEach((g) => g.classList.remove("active"));
    root.querySelector(`.bar-g[data-i="${i}"]`)?.classList.add("active");

    const cr = chart.getBoundingClientRect();
    const sr = svg.getBoundingClientRect();
    const cx = sr.left - cr.left + geo.cx(i);
    const top = sr.top - cr.top + geo.y(d.value);
    const w = tt.offsetWidth;
    const left = Math.max(w / 2, Math.min(cr.width - w / 2, cx));
    tt.style.left = `${left}px`;
    tt.style.top = `${Math.max(tt.offsetHeight + 4, top - 8)}px`;
  }

  _hideTooltip() {
    const root = this.shadowRoot;
    const tt = root.querySelector(".tooltip");
    if (tt) tt.hidden = true;
    root.querySelectorAll(".bar-g.active").forEach((g) => g.classList.remove("active"));
  }

  /** Name wie die Tile-Karte: eigener Titel, sonst Entitätsname von HA */
  _entityName() {
    const c = this._config;
    const st = this._hass?.states[c.entity];
    if (!st) return c.entity || "";
    try {
      if (typeof this._hass.formatEntityName === "function") {
        const n = this._hass.formatEntityName(st, undefined);
        if (n) return n;
      }
    } catch (e) {
      /* ältere HA-Versionen */
    }
    return st.attributes.friendly_name || c.entity;
  }

  _renderHeader() {
    const root = this.shadowRoot;
    const c = this._config;
    const titleEl = root.querySelector(".title");
    if (!titleEl || !c) return;
    titleEl.textContent = c.title || this._entityName();
    const wrap = root.querySelector(".icon-wrap");
    const st = this._hass?.states[c.entity];
    // Icon wie die Tile-Karte: eigenes Icon, sonst Icon der Entität (ha-state-icon)
    if (st && customElements.get("ha-state-icon")) {
      let si = wrap.querySelector("ha-state-icon");
      if (!si) {
        si = document.createElement("ha-state-icon");
        wrap.replaceChildren(si);
        wrap.dataset.icon = "\u0000state";
      }
      si.hass = this._hass;
      si.stateObj = st;
      si.icon = c.icon || undefined;
    } else {
      this._setIcon(wrap, c.icon, SVG_CHART);
    }
  }

  _setIcon(el, icon, fallbackSvg) {
    const key = icon || "";
    if (el.dataset.icon === key && el.firstChild) return;
    el.dataset.icon = key;
    if (icon) {
      const hi = document.createElement("ha-icon");
      hi.icon = icon;
      hi.setAttribute("icon", icon);
      el.replaceChildren(hi);
    } else {
      el.innerHTML = fallbackSvg;
    }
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
    const W = Math.max(200, (this._width || 360) - 32);
    const H = 160;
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
    const locale = this._hass?.locale?.language || "de";
    const stepDec = step % 1 === 0 ? 0 : 1;

    let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img">`;
    // Achsentitel
    svg += `<text class="axis-title" transform="translate(10 ${padT + plotH / 2}) rotate(-90)" text-anchor="middle">${this._unit}</text>`;
    // Gitterlinien + Y-Beschriftung
    for (let v = 0; v <= yMax + 1e-9; v += step) {
      const yy = y(v).toFixed(1);
      svg += `<line class="grid" x1="${padL - 4}" x2="${W - padR}" y1="${yy}" y2="${yy}"/>`;
      svg += `<text class="ytick" x="${padL - 10}" y="${yy}" dy="0.35em" text-anchor="end">${this._fmt(v, stepDec)}</text>`;
    }
    data.forEach((d, i) => {
      const cx = padL + slot * (i + 0.5);
      const fromEnd = n - 1 - i;
      if (fromEnd % labelEvery === 0) {
        const lbl = d.date.toLocaleDateString(locale, { day: "2-digit", month: "short" });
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
      svg += `<path class="bar${d.today ? " today" : ""}" d="${path}"/>`;
      if (showValues)
        svg += `<text class="val" x="${cx.toFixed(1)}" y="${(top - 5).toFixed(1)}" text-anchor="middle" style="font-size:${fontSize + 1}px">${this._fmt(d.value)}</text>`;
      svg += `</g>`;
    });
    // Unsichtbare Trefferflächen pro Tag (für Tooltip)
    if (this._tooltipEnabled) {
      data.forEach((d, i) => {
        if (d.value == null) return;
        svg += `<rect class="hit" data-i="${i}" x="${(padL + slot * i).toFixed(1)}" y="${padT}" width="${slot.toFixed(1)}" height="${plotH}"/>`;
      });
    }
    svg += `</svg>`;
    el.innerHTML = svg;
  }
}

const STYLE = `
  :host { display: block; }
  ha-card {
    padding: 0 16px 10px;
    box-sizing: border-box;
    height: 100%;
    display: flex;
    flex-direction: column;
    --cbc-color: #b89cba;
  }
  /* Header analog zur Tile-Karte von Home Assistant */
  /* Header analog ha-tile-container: Zeile 56px, seitlich 10px, Abstand 10px */
  .header {
    display: flex; flex-direction: row; align-items: center; gap: 10px;
    box-sizing: border-box; flex: none;
    margin: 0 -6px; height: var(--row-height, 56px); min-width: 0;
  }
  .titles { display: flex; flex-direction: column; justify-content: center; }
  .icon-wrap {
    position: relative; flex: none;
    width: 36px; height: 36px;
    border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    display: flex; align-items: center; justify-content: center;
    color: var(--cbc-color);
    --mdc-icon-size: 24px;
  }
  .icon-wrap::before {
    content: ""; position: absolute; inset: 0; border-radius: inherit;
    background: var(--cbc-color); opacity: 0.2; transition: opacity .18s;
  }
  .icon-wrap.clickable:hover::before { opacity: 0.35; }
  .icon-wrap ha-icon, .icon-wrap ha-state-icon { display: flex; position: relative; }
  .icon-wrap svg { width: 24px; height: 24px; position: relative; }
  .titles { min-width: 0; }
  /* Schrift analog ha-tile-info */
  .title, .stat-value {
    font-size: var(--ha-tile-info-primary-font-size, var(--ha-font-size-m, 14px));
    font-weight: var(--ha-tile-info-primary-font-weight, var(--ha-font-weight-medium, 500));
    line-height: var(--ha-tile-info-primary-line-height, var(--ha-line-height-normal, 1.6));
    letter-spacing: var(--ha-tile-info-primary-letter-spacing, 0.1px);
    color: var(--ha-tile-info-primary-color, var(--primary-text-color));
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .subtitle, .stat-label {
    font-size: var(--ha-tile-info-secondary-font-size, var(--ha-font-size-s, 12px));
    font-weight: var(--ha-tile-info-secondary-font-weight, var(--ha-font-weight-normal, 400));
    line-height: var(--ha-tile-info-secondary-line-height, var(--ha-line-height-condensed, 1.2));
    letter-spacing: var(--ha-tile-info-secondary-letter-spacing, 0.4px);
    color: var(--ha-tile-info-secondary-color, var(--primary-text-color));
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  ha-card.clickable { cursor: pointer; }
  ha-card:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -2px; }
  .icon-wrap.clickable { cursor: pointer; }
  .chart { position: relative; flex: 1; display: flex; align-items: center; justify-content: center; min-height: 160px; }
  .plot { display: flex; justify-content: center; width: 100%; }
  .hit { fill: transparent; }
  .hover-line { stroke: var(--secondary-text-color); stroke-dasharray: 4 3; stroke-width: 1; opacity: 0; }
  .bar-g.active .hover-line { opacity: .6; }
  .tooltip {
    position: absolute; z-index: 2; pointer-events: none;
    transform: translate(-50%, -100%);
    background: var(--card-background-color, #fff);
    color: var(--primary-text-color);
    border: 1px solid var(--divider-color, rgba(0,0,0,.12));
    border-radius: 8px; padding: 6px 10px;
    box-shadow: 0 2px 8px rgba(0,0,0,.15);
    font-size: 12px; line-height: 1.5; white-space: nowrap;
  }
  .tooltip[hidden] { display: none; }
  .tt-date { color: var(--secondary-text-color); }
  .tt-row { display: flex; align-items: center; gap: 6px; }
  .tt-dot {
    width: 10px; height: 10px; border-radius: 50%; flex: none;
    background: color-mix(in srgb, var(--cbc-color) calc(var(--cbc-opacity) * 100%), transparent);
    border: 1px solid var(--cbc-color);
  }
  svg { display: block; overflow: visible; }
  .grid { stroke: var(--divider-color, rgba(0,0,0,.12)); stroke-dasharray: 3 3; }
  .ytick, .xtick, .axis-title { fill: var(--primary-text-color); font-size: 11px; opacity: .85; }
  .axis-title { font-size: 10px; }
  .val { fill: var(--primary-text-color); font-size: 12px; }
  .bar {
    fill: var(--cbc-color); fill-opacity: var(--cbc-opacity, .5);
    stroke: var(--cbc-color); stroke-width: 1.5;
    transition: fill-opacity .15s;
  }
  .bar.today { fill-opacity: calc(var(--cbc-opacity, .5) * .5); stroke-dasharray: 4 3; stroke-width: 1.2; }
  .bar-g:hover .bar, .bar-g.active .bar { fill-opacity: calc(var(--cbc-opacity, .5) + .2); }
  .msg { color: var(--secondary-text-color); font-size: 14px; padding: 24px 0; }
  .msg.err { color: var(--error-color, #db4437); }
  .footer[hidden] { display: none; }
  .footer {
    display: flex; align-items: center;
    margin: 12px -6px 0; padding: 10px; border-radius: var(--ha-card-border-radius, 12px);
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
  }
  .stat { flex: 1; display: flex; align-items: center; gap: 10px; min-width: 0; }
  .stat > div:last-child { min-width: 0; }
  .divider { width: 1px; align-self: stretch; margin: 0 10px; background: var(--divider-color, rgba(0,0,0,.12)); }
  .stat-icon {
    width: 36px; height: 36px; flex: none;
    border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    display: flex; align-items: center; justify-content: center;
    background: var(--card-background-color, #fff);
    color: var(--secondary-text-color);
  }
  .stat-icon svg { width: 24px; height: 24px; }
  .stat-icon ha-icon { --mdc-icon-size: 24px; display: flex; }
  .unit { font-weight: var(--ha-font-weight-normal, 400); color: var(--secondary-text-color); }
`;

/* ------------------------------------------------------------------ */
/* Editor                                                               */
/* ------------------------------------------------------------------ */

function editorSchema(config) {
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
              { name: "summary_color", selector: { ui_color: {} } },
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
    {
      type: "expandable",
      name: "",
      title: "Interaktionen",
      icon: "mdi:gesture-tap",
      schema: [
        { name: "tap_action", selector: { ui_action: { default_action: "more-info" } } },
        { name: "icon_tap_action", selector: { ui_action: { default_action: "more-info" } } },
        { name: "hold_action", selector: { ui_action: { default_action: "none" } } },
        { name: "double_tap_action", selector: { ui_action: { default_action: "none" } } },
      ],
    },
  ];
}

const EDITOR_LABELS = {
  title: "Titel (leer = Name der Entität)",
  entity: "Entität (Energiezähler)",
  days: "Anzahl Tage",
  show_today: "Heute anzeigen",
  icon: "Icon (leer = Icon der Entität)",
  color: "Farbe",
  bar_opacity: "Deckkraft der Balken",
  value_display: "Werte anzeigen",
  tap_action: "Verhalten bei Antippen",
  icon_tap_action: "Verhalten bei Antippen des Symbols",
  hold_action: "Verhalten bei Gedrückthalten",
  double_tap_action: "Verhalten bei Doppeltippen",
  decimals: "Nachkommastellen",
  unit: "Einheit (optional)",
  show_summary: "Zusammenfassung anzeigen",
  summary_color: "Hintergrundfarbe (leer = Standard)",
  total_icon: "Icon Gesamt",
  total_label: "Bezeichnung Gesamt",
  average_icon: "Icon pro Tag",
  average_label: "Bezeichnung pro Tag",
};

class HaMoonHistoryCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = { ...config };
    this._update();
  }

  set hass(hass) {
    this._hass = hass;
    this._update();
  }

  async connectedCallback() {
    // ha-form ist nicht immer geladen – über ein eingebautes Karten-Editor-Element nachladen
    if (!customElements.get("ha-form") && window.loadCardHelpers) {
      const helpers = await window.loadCardHelpers();
      const c = await helpers.createCardElement({ type: "entities", entities: [] });
      await c.constructor.getConfigElement?.();
    }
    this._update();
  }

  _update() {
    if (!this._config || !this._hass) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => EDITOR_LABELS[s.name] ?? s.name;
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const config = { ...ev.detail.value };
        for (const k of Object.keys(config)) if (config[k] === "" || config[k] == null) delete config[k];
        this._config = config;
        this.dispatchEvent(
          new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true })
        );
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.schema = editorSchema(this._config);
    this._form.data = {
      days: DEFAULTS.days,
      show_today: DEFAULTS.show_today,
      show_summary: DEFAULTS.show_summary,
      value_display: DEFAULTS.value_display,
      bar_opacity: DEFAULTS.bar_opacity,
      ...this._config,
    };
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
  name: "Verbrauch Balkendiagramm",
  description: "Tagesverbrauch der letzten N Tage als Balkendiagramm mit Summe und Durchschnitt",
  preview: true,
});

console.info(`%c HA-MOON-HISTORY-CARD %c v${CARD_VERSION} `, "background:#b89cba;color:#fff", "");
