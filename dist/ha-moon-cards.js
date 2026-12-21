/* HA Moon Cards v1.53.1 – gebaut aus src/ mit build.py, nicht direkt bearbeiten */
/**
 * HA Moon Cards – gemeinsame Basis
 * Design (Tile-Header, Zusammenfassung, Tooltip), Farben, Zahlenformat,
 * Standard-Interaktionen und Editor-Grundlage für alle ha-moon-* Karten.
 */

const VERSION = "1.53.1";

const HOLD_MS = 500;
const DOUBLE_TAP_MS = 250;

/* ---------------- Farben ---------------- */

// Farbnamen der HA-Farbauswahl (ui_color) → CSS-Variablen des Themes
const THEME_COLORS = new Set([
  "primary", "accent", "disabled", "red", "pink", "purple", "deep-purple", "indigo",
  "blue", "light-blue", "cyan", "teal", "green", "light-green", "lime", "yellow",
  "amber", "orange", "deep-orange", "brown", "light-grey", "grey", "dark-grey",
  "blue-grey", "black", "white",
]);
// Fallbacks, falls ein Theme eine Farbvariable nicht definiert
const THEME_FALLBACK = {
  primary: "#03a9f4", accent: "#ff9800", disabled: "#bdbdbd",
  red: "#f44336", pink: "#e91e63", purple: "#926bc7", "deep-purple": "#6e41ab", indigo: "#3f51b5",
  blue: "#2196f3", "light-blue": "#03a9f4", cyan: "#00bcd4", teal: "#009688", green: "#4caf50",
  "light-green": "#8bc34a", lime: "#cddc39", yellow: "#ffeb3b", amber: "#ffc107", orange: "#ff9800",
  "deep-orange": "#ff6f22", brown: "#795548", "light-grey": "#bdbdbd", grey: "#9e9e9e",
  "dark-grey": "#606060", "blue-grey": "#607d8b", black: "#000000", white: "#ffffff",
};
function isThemeColor(c) {
  return THEME_COLORS.has(c);
}
function cssColor(c) {
  if (!isThemeColor(c)) return c;
  return THEME_FALLBACK[c] ? `var(--${c}-color, ${THEME_FALLBACK[c]})` : `var(--${c}-color)`;
}

/* ---------------- Zahlen & Datum ---------------- */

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

function formatNumber(hass, v, decimals = 1) {
  const loc = numberLocale(hass);
  if (loc === null) return Number(v).toFixed(decimals);
  return new Intl.NumberFormat(loc, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(v);
}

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

function toMs(t) {
  return typeof t === "number" ? t : Date.parse(t);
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

/* ---------------- Icons ---------------- */

const svg = (paths) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

const ICONS = {
  chart: svg(`<path d="M4 20h16"/><path d="M7 16v-5"/><path d="M12 16V7"/><path d="M17 16v-3"/>`),
  bolt: svg(`<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>`),
  sun: svg(`<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`),
  clock: svg(`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`),
  peak: svg(`<path d="M3 20h18"/><path d="M5 16l4-6 3 3 5-8 2 3"/>`),
  solar: svg(`<path d="M4.5 13h15l2 7h-19l2-7z"/><path d="M12 13v7M3.5 16.5h17"/><path d="M12 3v2.5M5.6 5.6l1.6 1.6M18.4 5.6l-1.6 1.6M8.5 10a3.5 3.5 0 0 1 7 0"/>`),
  tower: svg(`<path d="M8 21 12 3l4 18"/><path d="M5 8h14M6.5 13h11M9.5 13 12 8l2.5 5M7.5 21l4.5-8 4.5 8"/>`),
  battery: svg(`<rect x="6" y="5" width="12" height="16" rx="2"/><path d="M10 3h4M10 11l-1.5 3h7L14 17"/>`),
  home: svg(`<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>`),
  plug: svg(`<path d="M9 3v5M15 3v5"/><path d="M6 8h12v3a6 6 0 0 1-12 0V8z"/><path d="M12 17v4"/>`),
  devices: svg(`<rect x="3" y="5" width="12" height="9" rx="1.5"/><path d="M6 18h6M9 14v4"/><rect x="17" y="8" width="4" height="11" rx="1"/>`),
};

/* ---------------- Gemeinsames Design ---------------- */

const BASE_STYLE = `
  :host { display: block; }
  /* Sections-Raster mit fester Höhe (Zeilen): Karte füllt die Zelle, Diagramme passen sich an */
  :host([fit]) { height: 100%; }
  ha-card.fit { overflow: hidden; }
  ha-card.fit .chart { flex: 1 1 0; min-height: 0; }
  /* Zusammenfassung immer unten: freier Platz kommt darüber, nicht darunter */
  ha-card > .footer { margin-top: auto; }
  ha-card > :has(+ .footer) { margin-bottom: 16px; }
  /* Innenabstand wie HA-Karten: 12px links, rechts, unten */
  ha-card {
    padding: 0 12px 12px;
    box-sizing: border-box;
    height: 100%;
    display: flex;
    flex-direction: column;
    --moon-color: #b89cba;
  }
  ha-card.clickable { cursor: pointer; }
  ha-card:focus-visible { outline: 2px solid var(--primary-color); outline-offset: -2px; }

  /* Header analog ha-tile-container: Zeile 56px, seitlich 10px, Abstand 10px */
  .header {
    display: flex; flex-direction: row; align-items: center; gap: 10px;
    box-sizing: border-box; flex: none;
    margin: 0 -2px; height: var(--row-height, 56px); min-width: 0;
  }
  .titles { display: flex; flex-direction: column; justify-content: center; min-width: 0; flex: 1; }
  .icon-wrap {
    position: relative; flex: none;
    width: 36px; height: 36px;
    border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    display: flex; align-items: center; justify-content: center;
    color: var(--moon-color);
    --mdc-icon-size: 24px;
  }
  .icon-wrap::before {
    content: ""; position: absolute; inset: 0; border-radius: inherit;
    background: var(--moon-color); opacity: 0.2; transition: opacity .18s;
  }
  .icon-wrap.clickable { cursor: pointer; }
  .icon-wrap.clickable:hover::before { opacity: 0.35; }
  .icon-wrap ha-icon, .icon-wrap ha-state-icon { display: flex; position: relative; }
  .icon-wrap svg { width: 24px; height: 24px; position: relative; }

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
  /* Kennzahlen (Zusammenfassung und Solar-Werte): gleiche Labels und Abstände */
  .footer .stat-label, .values .stat-label {
    font-size: var(--ha-font-size-xs, 11px);
    text-transform: uppercase; letter-spacing: 0.06em;
    margin-bottom: 6px;
  }
  .footer .stat-value {
    font-size: var(--ha-font-size-l, 16px);
    font-weight: var(--ha-font-weight-bold, 600);
    line-height: 1.25;
  }
  .footer .stat-value .unit { font-size: var(--ha-font-size-m, 14px); }
  .unit { font-weight: var(--ha-font-weight-normal, 400); color: var(--secondary-text-color); }

  /* Zusammenfassung */
  .footer[hidden] { display: none; }
  .footer {
    display: flex; align-items: center;
    margin-top: 16px; padding: 15px 10px; border-radius: var(--ha-card-border-radius, 12px);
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
  ha-card.compact .footer .stat-icon { display: none; }
  /* Zusammenfassung ohne Icons: Label und Wert zentriert untereinander */
  .footer.stacked { align-items: stretch; }
  .footer.stacked .stat { flex-direction: column; justify-content: center; gap: 0; text-align: center; }
  .footer.stacked .stat > div:last-child { width: 100%; }
  .footer.stacked .divider { margin: 0 4px; }
  .footer.stacked .stat-label { letter-spacing: 0.02em; }

  /* Diagramm & Tooltip */
  .chart { position: relative; flex: 1; margin-top: 8px; display: flex; align-items: center; justify-content: center; }
  .plot { display: flex; justify-content: center; width: 100%; }
  svg { display: block; overflow: visible; }
  .hit { fill: transparent; }
  .hover-line { stroke: var(--secondary-text-color); stroke-dasharray: 4 3; stroke-width: 1; opacity: 0; }
  .bar-g.active .hover-line { opacity: .6; }
  /* Balkenkarten: beim Hovern andere Balken abschwächen */
  .bars .bar-g { transition: opacity .2s ease; }
  .bars svg.hovering .bar-g:not(.active) { opacity: .3; }
  .bars .hit { cursor: crosshair; }
  .xtick, .ytick, .axis-title { fill: var(--primary-text-color); font-size: 11px; opacity: .85; }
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
  /* Touch: seitlich wischen zeigt die Werte, senkrecht scrollt die Seite */
  .chart { touch-action: pan-y; }
  .tt-date { color: var(--secondary-text-color); }
  .tt-row { display: flex; align-items: center; gap: 6px; }
  .tt-dot {
    width: 10px; height: 10px; border-radius: 50%; flex: none;
    background: color-mix(in srgb, var(--moon-color) calc(var(--moon-opacity, .5) * 100%), transparent);
    border: 1px solid var(--moon-color);
  }
  .tt-dot.ghost { background: color-mix(in srgb, var(--moon-color) 25%, transparent); border-color: transparent; }
  .header[hidden] { display: none; }

  /* Lade-Animationen (einmal pro Datenladen) */
  @keyframes moon-grow { from { transform: scaleY(0); } to { transform: scaleY(1); } }
  @keyframes moon-fade { from { opacity: 0; } to { opacity: 1; } }
  @keyframes moon-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
  svg.anim .grow {
    transform-box: fill-box; transform-origin: 50% 100%;
    animation: moon-grow .7s cubic-bezier(.2, .8, .2, 1) both;
    animation-delay: calc(var(--i, 0) * 35ms + var(--anim-offset, 0ms));
  }
  svg.anim .fade {
    animation: moon-fade .5s ease-out both;
    animation-delay: calc(var(--i, 0) * 35ms + .35s + var(--anim-offset, 0ms));
  }
  svg.anim .draw {
    stroke-dasharray: 1; animation: moon-draw 1.2s cubic-bezier(.4, 0, .2, 1) both;
    animation-delay: var(--anim-offset, 0ms);
  }
  svg.anim .area { animation: moon-fade .9s ease-out both; animation-delay: calc(.4s + var(--anim-offset, 0ms)); }
  @media (prefers-reduced-motion: reduce) { svg.anim * { animation: none !important; } }

  .msg { color: var(--secondary-text-color); font-size: 14px; padding: 24px 0; }
  .msg.err { color: var(--error-color, #db4437); }
`;

/** HTML für einen Eintrag der Zusammenfassung */
function statHtml(key, withIcon = true) {
  return `
    <div class="stat stat-${key}">
      ${withIcon ? `<div class="stat-icon ${key}-icon"></div>` : ""}
      <div>
        <div class="stat-label ${key}-label"></div>
        <div class="stat-value ${key}-value"></div>
      </div>
    </div>`;
}

/* ---------- Kacheln der Zusammenfassung (Geräte-, Fahrzeugkarte …) ----------
 * summary_style: tiles = leicht schattierte Kacheln (Farbe über summary_color …), plain = ohne Hintergrund.
 * Spalten: summary_columns fest (2–5) oder automatisch nach Breite (mind. 64px pro Kachel), immer nebeneinander.
 */
const TILE_MIN_WIDTH = 64;

/** Spaltenzahl: fest oder so viele, wie nebeneinander Platz haben (höchstens n bzw. max) */
function summaryCols(width, n, columns, max = 4) {
  const fixed = Math.round(Number(columns));
  if (fixed >= 2 && fixed <= 5) return fixed;
  const count = Math.max(1, n || 0);
  const fit = width ? Math.max(1, Math.floor((width + 8) / (TILE_MIN_WIDTH + 8))) : count;
  return Math.max(1, Math.min(count, max, fit));
}

/** Eine Kachel: Icon im farbigen Kreis, Wert, darunter die Bezeichnung.
 * tag: div oder button; attrs: weitere Attribute (data-…); cls: zusätzliche Klassen (on, off, warn) */
function tileHtml({ tag = "div", attrs = "", cls = "", icon = "", value = "", label = "", title = "" }) {
  return `<${tag} class="moon-tile${cls ? ` ${cls}` : ""}"${attrs}${title ? ` title="${title}"` : ""}><div class="mt-in">
    <div class="mt-icon">${icon}</div>
    <div class="mt-main"><div class="mt-value">${value}</div><div class="mt-label">${label}</div></div>
  </div></${tag}>`;
}

const TILE_STYLE = `
  .moon-tiles[hidden] { display: none; }
  .moon-tiles {
    display: grid; grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr)); gap: 8px;
    container-type: inline-size; align-content: center;
  }
  .moon-tile {
    min-width: 0; cursor: pointer; container-type: inline-size; outline: none;
    border: none; margin: 0; padding: 0; font: inherit; color: inherit; text-align: left; background: none;
    -webkit-tap-highlight-color: transparent; user-select: none;
    border-radius: var(--ha-card-border-radius, 12px); transition: filter .2s, background .2s, transform .15s;
  }
  .moon-tile:focus-visible { box-shadow: 0 0 0 2px var(--primary-color); }
  .mt-in { display: flex; align-items: center; gap: 10px; padding: 6px 0; min-width: 0; }
  .moon-tiles.tiles .moon-tile {
    display: flex; align-items: center; padding: 8px;
    background: var(--moon-surface, color-mix(in srgb, var(--primary-text-color) 5%, transparent));
  }
  .moon-tiles.tiles .mt-in { padding: 0; width: 100%; }
  .moon-tile:active { transform: scale(.98); }
  @media (hover: hover) {
    .moon-tile:hover .mt-icon { background: color-mix(in srgb, var(--tc) 32%, transparent); }
    .moon-tiles.tiles .moon-tile:hover { filter: brightness(0.96); }
  }
  .mt-icon {
    --tc: var(--moon-color);
    width: 36px; height: 36px; flex: none; display: flex; align-items: center; justify-content: center;
    border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    --mdc-icon-size: 20px; color: var(--tc);
    background: color-mix(in srgb, var(--tc) 20%, transparent); transition: background .2s, color .2s;
  }
  .moon-tile.off .mt-icon { --tc: var(--secondary-text-color); background: color-mix(in srgb, var(--primary-text-color) 7%, transparent); }
  .moon-tile.warn .mt-icon { --tc: var(--warning-color, #ffa600); }
  .moon-tile.off:hover .mt-icon { background: color-mix(in srgb, var(--primary-text-color) 12%, transparent); }
  .mt-icon ha-icon, .mt-icon ha-state-icon {
    display: flex; align-items: center; justify-content: center; flex: none;
    width: var(--mdc-icon-size); height: var(--mdc-icon-size); line-height: 0;
  }
  .mt-main { flex: 1; min-width: 0; }
  .mt-value {
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500); line-height: 1.4;
    color: var(--primary-text-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .mt-value .unit { font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); font-weight: var(--ha-font-weight-normal, 400); }
  .mt-label {
    font-size: var(--ha-font-size-s, 12px); line-height: 1.3; color: var(--secondary-text-color);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  /* Schmale Karte (Handy): weniger Innenabstand, damit die Karte nicht unnötig eine Rasterzeile höher wird */
  @container (max-width: 250px) { .moon-tiles.tiles .moon-tile { padding: 8px; } }
  /* Schmale Kachel (z.B. Handy): kleineres Icon, noch links – die Kachel bleibt eine Icon-Höhe hoch */
  @container (max-width: 119px) {
    .mt-in { gap: 8px; }
    .mt-icon { width: 28px; height: 28px; --mdc-icon-size: 16px; }
    .mt-value { font-size: 13px; }
  }
  /* Sehr schmale Kachel (halbe Breite): Icon über dem Text */
  @container (max-width: 83px) {
    .mt-in { flex-direction: column; align-items: flex-start; gap: 4px; }
    .mt-main { width: 100%; }
    .mt-icon { width: 30px; height: 30px; --mdc-icon-size: 17px; }
  }
`;

const HEADER_HTML = `
  <div class="header">
    <div class="icon-wrap"></div>
    <div class="titles">
      <div class="title"></div>
      <div class="subtitle"></div>
    </div>
    <div class="header-end"></div>
  </div>`;


/* ---------------- Basisklasse ---------------- */

class MoonCardBase extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._width = 0;
    this._height = 0;
  }

  /* ---------- Sections-Raster ----------
   * HA setzt layout = "grid" in Sections. Mit Zeilenzahl (Standard) hat die Zelle eine feste Höhe:
   * die Karte füllt sie, Diagramme nehmen den Platz ein. Mit „automatischer Höhe“ wird die
   * natürliche Höhe auf ganze Rasterzeilen aufgerundet, damit Kanten mit Kacheln fluchten.
   */
  set layout(v) {
    if (this._layoutMode === v) return;
    this._layoutMode = v;
    this._applyLayout();
  }
  get layout() {
    return this._layoutMode;
  }
  get _inGrid() {
    return this._layoutMode === "grid";
  }
  /** Feste Höhe aus dem Raster */
  get _fit() {
    return this._inGrid && this._config?.grid_options?.rows !== "auto";
  }
  /** Rasterzeile und Abstand (Variablen der Sections, sonst HA-Standard) */
  _gridMetrics() {
    const cs = getComputedStyle(this);
    const rh = parseFloat(cs.getPropertyValue("--row-height")) || 56;
    const gap = parseFloat(cs.getPropertyValue("--row-gap")) || 8;
    return { rh, gap };
  }
  _applyLayout() {
    const card = this.shadowRoot.querySelector("ha-card");
    this.toggleAttribute("fit", this._fit);
    if (!card) return;
    const was = card.classList.contains("fit");
    card.classList.toggle("fit", this._fit);
    if (was !== this._fit) this._onResize();
    this._scheduleMeasure();
  }
  /** Natürliche Höhe messen (nach dem Zeichnen, einmal pro Frame) */
  _scheduleMeasure() {
    if (this._measurePending) return;
    this._measurePending = true;
    requestAnimationFrame(() => {
      this._measurePending = false;
      this._measure();
    });
  }
  _measure() {
    const card = this.shadowRoot.querySelector("ha-card");
    if (!card || !this.isConnected) return;
    const { rh, gap } = this._gridMetrics();
    const fit = card.classList.contains("fit");
    const minH = card.style.minHeight;
    const trans = card.style.transition;
    // Ohne feste Höhe und Rasterung messen. HAs ha-card animiert alle Änderungen (transition: all .3s):
    // ohne Abschalten misst man die alte Mindesthöhe – die Karte könnte nie schrumpfen
    card.style.transition = "none";
    card.classList.remove("fit");
    card.style.height = "auto";
    card.style.minHeight = "0";
    const restore = this._measureNatural?.();
    const h = card.getBoundingClientRect().height;
    restore?.();
    card.style.height = "";
    card.style.minHeight = minH;
    if (fit) card.classList.add("fit");
    void card.offsetHeight;
    card.style.transition = trans;
    if (!h) return;
    // Wenige Pixel Überhang (Rahmen, grössere Theme-Schrift) nicht als eigene Zeile zählen:
    // sie gehen höchstens vom unteren Innenabstand (12px) ab
    // Karten mit schrumpfbarer Grafik runden kaufmännisch (die Grafik passt sich an)
    const exact = (h + gap) / (rh + gap);
    const rows = Math.max(1, this._canShrink ? Math.round(exact) : Math.ceil((h - 10 + gap) / (rh + gap)));
    this._naturalRows = rows;
    if (this._sizeByContent) {
      try {
        localStorage.setItem(this._rowsKey, String(rows));
      } catch (e) {}
      // HA liest die Zeilenzahl nur beim Erstellen der Karte (vor der Messung): neu anfordern,
      // sonst bleibt die Schätzung stehen und der Inhalt wird auf deren Höhe gestreckt
      if (this._inGrid && rows !== this._reportedRows && rows !== this._announcedRows) {
        this._announcedRows = rows;
        this.dispatchEvent(new Event("card-updated", { bubbles: true, composed: true }));
      }
    }
    // Automatische Höhe im Raster: auf ganze Zeilen aufrunden
    const snap = this._inGrid && !this._fit;
    const target = snap ? `${rows * (rh + gap) - gap}px` : "";
    if (card.style.minHeight !== target) card.style.minHeight = target;
  }
  /** Standard-Zeilenzahl: gemessene Höhe (Inhaltskarten) bzw. Vorgabe der Karte */
  _gridRows(fallback) {
    if (!this._sizeByContent) return fallback;
    // Vor der ersten Messung: zuletzt gemessene Höhe dieser Konfiguration (kein Springen beim Laden)
    let rows = this._naturalRows;
    if (!rows) {
      try {
        rows = Number(localStorage.getItem(this._rowsKey)) || 0;
      } catch (e) {}
    }
    this._reportedRows = rows || fallback;
    return this._reportedRows;
  }
  /** Speicherschlüssel der gemessenen Zeilenzahl: Kartentyp + Konfiguration + Breite */
  get _rowsKey() {
    const { grid_options, ...cfg } = this._config || {};
    const str = `${this.localName}|${grid_options?.columns ?? ""}|${JSON.stringify(cfg)}`;
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = (Math.imul(hash, 31) + str.charCodeAt(i)) | 0;
    return `ha-moon-rows:${(hash >>> 0).toString(36)}`;
  }
  /** Diagrammhöhe: im Raster mit fester Höhe der verfügbare Platz, sonst die Vorgabe */
  _chartHeight(def, min = 60) {
    if (!this._fit) return def;
    const h = this.shadowRoot.querySelector(".chart")?.clientHeight || 0;
    return h > 0 ? Math.max(min, Math.floor(h)) : def;
  }

  /** Von Unterklassen überschrieben */
  static get defaults() {
    return {};
  }
  get _strings() {
    return {};
  }
  /** Entität der Karte (Unterklassen können sie z.B. aus dem Energie-Dashboard ermitteln) */
  get _entity() {
    return this._config?.entity;
  }
  /** Entität für Aktionen (z.B. Detailansicht) */
  get _actionEntity() {
    return this._entity;
  }
  get _fallbackIcon() {
    return ICONS.chart;
  }
  _onResize() {}

  connectedCallback() {
    this._ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width);
      const h = Math.round(entries[0].contentRect.height);
      const wChanged = w && w !== this._width;
      // Höhe zählt nur bei fester Rasterhöhe (sonst bestimmt der Inhalt die Höhe)
      const hChanged = this._fit && h && Math.abs(h - this._height) > 1;
      this._height = h;
      if (wChanged || hChanged) {
        if (wChanged) this._width = w;
        this.shadowRoot.querySelector("ha-card")?.classList.toggle("compact", w < (this._compactBelow || 0));
        this._onResize();
      }
      if (wChanged) this._scheduleMeasure();
    });
    this._ro.observe(this);
  }

  disconnectedCallback() {
    this._ro?.disconnect();
  }

  get _lang() {
    return (this._hass?.locale?.language || this._hass?.language || "de").split("-")[0];
  }

  get _t() {
    const s = this._strings;
    return s[this._lang] || s.en || {};
  }

  get _locale() {
    return this._hass?.locale?.language || "de";
  }

  _fmt(v, decimals = this._config?.decimals ?? 1) {
    return formatNumber(this._hass, v, decimals);
  }

  /** Erstellt die Karte beim ersten Aufruf; gibt true zurück, wenn neu erstellt */
  _ensureCard(style, body) {
    if (this.shadowRoot.querySelector("ha-card")) return false;
    this.shadowRoot.innerHTML = `<style>${BASE_STYLE}${style}</style><ha-card>${body}</ha-card>`;
    this._attachActions();
    // Inhaltskarten: neu messen, wenn ein Teil später seine Höhe ändert (Icons, Schriften, Daten geladen)
    if (this._sizeByContent && typeof ResizeObserver !== "undefined") {
      this._contentRO?.disconnect();
      this._contentRO = new ResizeObserver(() => this._scheduleMeasure());
      for (const el of this.shadowRoot.querySelector("ha-card").children) this._contentRO.observe(el);
    }
    return true;
  }

  /** Gemeinsame Darstellung: Farbe, Klickbarkeit, Zusammenfassung, Header */
  _applyCommon() {
    const c = this._config;
    const root = this.shadowRoot;
    const card = root.querySelector("ha-card");
    card.style.setProperty("--moon-color", cssColor(c.color || this.constructor.defaults.color));
    this.toggleAttribute("fit", this._fit);
    card.classList.toggle("fit", this._fit);
    this._scheduleMeasure();
    if (c.bar_opacity != null) card.style.setProperty("--moon-opacity", String(c.bar_opacity));
    const clickable = this._actionOf("tap_action", "more-info") !== "none";
    card.classList.toggle("clickable", clickable);
    card.setAttribute("tabindex", clickable ? "0" : "-1");
    card.classList.toggle("compact", !!this._width && this._width < (this._compactBelow || 0));
    root.querySelector(".icon-wrap").classList.toggle(
      "clickable",
      this._actionOf("icon_tap_action", "more-info") !== "none"
    );
    const footer = root.querySelector(".footer");
    if (footer) {
      footer.hidden = c.show_summary === false;
      const bg = this._summaryBg();
      if (bg) footer.style.background = bg;
      else footer.style.removeProperty("background");
    }
    this._renderHeader();
  }

  /** Kacheln der Zusammenfassung: Stil (tiles | plain) setzen, Kachelfarbe aus summary_color …
   * Gibt true zurück, wenn Kacheln mit Hintergrund gezeichnet werden */
  _applyTiles(el, def = "tiles") {
    const c = this._config || {};
    const style = c.summary_style || def;
    const tiles = style !== "plain";
    el?.classList.toggle("tiles", tiles);
    const card = this.shadowRoot.querySelector("ha-card");
    const bg = tiles ? this._summaryBg() : null;
    if (bg) card.style.setProperty("--moon-surface", bg);
    else card.style.removeProperty("--moon-surface");
    return tiles;
  }

  /** Hintergrund der Zusammenfassung (summary_color …) oder null = Standard.
   * Deckkraft (0–100 %): Vorgabe je nach Farbquelle – neutral 7 %, HA-Farbe 18 %, eigene/HEX-Farbe 100 % */
  _summaryBg() {
    const c = this._config || {};
    const custom = c.summary_color_custom;
    const ha = c.summary_color;
    const op = Number(c.summary_opacity);
    const hasOp = c.summary_opacity != null && c.summary_opacity !== "" && Number.isFinite(op);
    if (!custom && !ha && !hasOp) return null;
    const base = custom || (ha ? cssColor(ha) : "var(--primary-text-color)");
    const pct = hasOp ? Math.max(0, Math.min(100, op)) : custom ? 100 : ha ? (isThemeColor(ha) ? 18 : 100) : 7;
    return `color-mix(in srgb, ${base} ${pct}%, transparent)`;
  }

  /** Name wie die Tile-Karte: eigener Titel, sonst Entitätsname von HA */
  _entityName(fallback = "") {
    const c = this._config;
    const st = this._hass?.states[this._entity];
    if (!st) return fallback || this._entity || "";
    try {
      if (typeof this._hass.formatEntityName === "function") {
        const n = this._hass.formatEntityName(st, undefined);
        if (n) return n;
      }
    } catch (e) {
      /* ältere HA-Versionen */
    }
    return st.attributes.friendly_name || this._entity;
  }

  _renderHeader() {
    const root = this.shadowRoot;
    const c = this._config;
    const titleEl = root.querySelector(".title");
    if (!titleEl || !c) return;
    titleEl.textContent = c.title || this._entityName(this._t.default_title);
    const wrap = root.querySelector(".icon-wrap");
    const st = this._hass?.states[this._entity];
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
      this._setIcon(wrap, c.icon, this._fallbackIcon);
    }
  }

  _setIcon(el, icon, fallbackSvg) {
    if (!el) return;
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

  /**
   * Animation nach neuem Datenladen (Option animate, Standard an).
   * Wird innerhalb der Animationszeit neu gezeichnet (z.B. Grössenänderung),
   * läuft sie über eine negative Verzögerung nahtlos weiter.
   * Rückgabe: Attribute für das <svg>-Element.
   */
  _animClass() {
    if (this._config?.animate === false) return "";
    const now = performance.now();
    if (!this._animDone) {
      this._animDone = true;
      this._animStart = now;
    }
    const elapsed = now - (this._animStart || 0);
    if (elapsed > 2000) return "";
    return `anim" style="--anim-offset:${-Math.round(elapsed)}ms`;
  }

  /* ---------- Interaktionen (Standard-HA-Aktionen) ---------- */

  _actionOf(key, def) {
    return this._config?.[key]?.action ?? def;
  }

  _fireAction(action, fromIcon = false) {
    const c = this._config;
    if (!c) return;
    const config = fromIcon
      ? { entity: this._actionEntity, tap_action: c.icon_tap_action ?? { action: "more-info" } }
      : {
          entity: this._actionEntity,
          tap_action: c.tap_action ?? { action: "more-info" },
          hold_action: c.hold_action,
          double_tap_action: c.double_tap_action,
        };
    this.dispatchEvent(
      new CustomEvent("hass-action", { bubbles: true, composed: true, detail: { config, action } })
    );
  }

  _attachActions() {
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
      if (ev.composedPath().includes(icon)) {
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

    // Tooltip über unsichtbare Trefferflächen (.hit[data-i])
    if (!chart) return;
    const show = (ev) => {
      if (!this._hoverEnabled) return;
      this._ptr = { x: ev.clientX, y: ev.clientY };
      const hit = ev.composedPath().find((n) => n.classList?.contains("hit"));
      if (!hit) return this._onHoverEnd();
      const i = Number(hit.dataset.i);
      if (i !== this._hoverIndex) {
        this._hoverIndex = i;
        this._onHover(i);
      }
      else this._onPointerMove();
      if (ev.pointerType === "touch") this._touchTooltip = true;
    };
    // Touch: Finger hält das Element fest (implizites Pointer-Capture) – freigeben, damit beim
    // Wischen der Abschnitt unter dem Finger gilt; seitlich wischen = scrubben, senkrecht = scrollen
    let hideTimer = null;
    chart.addEventListener("pointerdown", (ev) => {
      clearTimeout(hideTimer);
      if (ev.pointerType === "touch" && ev.target?.hasPointerCapture?.(ev.pointerId)) {
        ev.target.releasePointerCapture(ev.pointerId);
      }
      show(ev);
    });
    chart.addEventListener("pointermove", (ev) => {
      if (ev.pointerType === "touch" && !ev.buttons && !ev.pressure) return;
      show(ev);
    });
    chart.addEventListener("pointerleave", (ev) => {
      if (ev.pointerType !== "touch") this._onHoverEnd();
    });
    // Touch: Tooltip nach dem Loslassen noch kurz zeigen, beim Scrollen sofort ausblenden
    chart.addEventListener("pointerup", (ev) => {
      if (ev.pointerType !== "touch") return;
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => this._onHoverEnd(), 2500);
    });
    chart.addEventListener("pointercancel", (ev) => {
      if (ev.pointerType === "touch") this._onHoverEnd();
    });
  }

  /** Hover aktiv (Tooltip und/oder Hover-Werte) */
  get _tooltipEnabled() {
    return true;
  }
  /** Trefferflächen reagieren auf Hover (Standard: wenn Tooltip/Hover-Werte aktiv) */
  get _hoverEnabled() {
    return this._tooltipEnabled;
  }
  _showTooltip() {}
  /** Zeiger bewegt sich innerhalb desselben Abschnitts (z.B. Tooltip mitführen) */
  _onPointerMove() {}

  /** Hover über Abschnitt i – Standard: Tooltip; Unterklassen ergänzen Hover-Werte */
  _onHover(i) {
    if (this._config?.show_tooltip === false) this._setActive(i);
    else this._showTooltip(i);
  }

  _onHoverEnd() {
    if (this._hoverIndex == null) return;
    this._hoverIndex = null;
    this._hideTooltip();
  }

  /** Nur Markierung (Hover-Linie) ohne Tooltip */
  _setActive(i) {
    const root = this.shadowRoot;
    root.querySelectorAll(".bar-g.active").forEach((g) => g.classList.remove("active"));
    const g = i == null ? null : root.querySelector(`.bar-g[data-i="${i}"]`);
    g?.classList.add("active");
    root.querySelector(".plot svg")?.classList.toggle("hovering", !!g);
  }

  /** Positioniert den Tooltip über Punkt (x, y) in SVG-Koordinaten */
  _placeTooltip(html, i, x, y) {
    const root = this.shadowRoot;
    const chart = root.querySelector(".chart");
    const svgEl = root.querySelector(".plot svg");
    const tt = root.querySelector(".tooltip");
    if (!chart || !svgEl || !tt) return;
    tt.innerHTML = html;
    tt.hidden = false;
    this._setActive(i);
    const cr = chart.getBoundingClientRect();
    const sr = svgEl.getBoundingClientRect();
    const cx = sr.left - cr.left + x;
    const top = sr.top - cr.top + y;
    const w = tt.offsetWidth;
    const left = Math.max(w / 2, Math.min(cr.width - w / 2, cx));
    tt.style.left = `${left}px`;
    tt.style.top = `${Math.max(tt.offsetHeight + 4, top - 8)}px`;
  }

  _hideTooltip() {
    const root = this.shadowRoot;
    const tt = root.querySelector(".tooltip");
    if (tt) tt.hidden = true;
    this._hoverIndex = null;
    this._setActive(null);
  }
}

/* ---------------- Editor ---------------- */

function interactionsSchema() {
  return {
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
  };
}

/** Farbwahl für die Zusammenfassung: HA-Farben + eigene HEX-Farbe + Deckkraft (als Liste zum Einfügen mit ...) */
function summaryColorSchema() {
  return [
    {
      type: "grid",
      name: "",
      schema: [
        { name: "summary_color", selector: { ui_color: {} } },
        { name: "summary_color_custom", selector: { color_rgb: {} } },
      ],
    },
    {
      name: "summary_opacity",
      selector: { number: { min: 0, max: 100, step: 1, mode: "slider", unit_of_measurement: "%" } },
    },
  ];
}

/** Gestaltung der Kacheln: Stil, Spalten, Farbe (für alle Karten mit Kachel-Zusammenfassung gleich) */
function summaryStyleSchema() {
  return [
    {
      type: "grid",
      name: "",
      schema: [
        {
          name: "summary_style",
          selector: {
            select: {
              mode: "dropdown",
              options: [
                { value: "tiles", label: "Kacheln" },
                { value: "plain", label: "Schlicht" },
              ],
            },
          },
        },
        {
          name: "summary_columns",
          selector: {
            select: {
              mode: "dropdown",
              options: [
                { value: "auto", label: "Automatisch" },
                ...["2", "3", "4", "5"].map((v) => ({ value: v, label: v })),
              ],
            },
          },
        },
      ],
    },
    ...summaryColorSchema(),
  ];
}

// Felder, die im Editor als RGB-Farbwähler erscheinen, aber als HEX gespeichert werden
const HEX_KEYS = ["summary_color_custom"];
const hexToRgb = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return undefined;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = (rgb) =>
  "#" + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

const COMMON_LABELS = {
  title: "Titel (leer = Name der Entität)",
  icon: "Icon (leer = Icon der Entität)",
  color: "Farbe",
  decimals: "Nachkommastellen",
  show_summary: "Zusammenfassung anzeigen",
  animate: "Animation beim Laden",
  show_tooltip: "Tooltip beim Überfahren",
  hover_readouts: "Werte beim Überfahren anzeigen",
  summary_color: "Hintergrundfarbe",
  summary_color_custom: "Eigene Farbe (HEX)",
  summary_opacity: "Deckkraft des Hintergrunds",
  summary_style: "Stil",
  summary_columns: "Spalten",
  tap_action: "Verhalten bei Antippen",
  icon_tap_action: "Verhalten bei Antippen des Symbols",
  hold_action: "Verhalten bei Gedrückthalten",
  double_tap_action: "Verhalten bei Doppeltippen",
};

const COMMON_HELPERS = {
  summary_color_custom: "Hat Vorrang vor der Hintergrundfarbe.",
  summary_opacity: "Leer = Vorgabe (neutral 7 %, HA-Farbe 18 %, eigene Farbe 100 %).",
  summary_style: "Kacheln: leicht schattiert (Farbe unten wählbar). Schlicht: ohne Hintergrund.",
  summary_columns: "Automatisch: so viele nebeneinander, wie Platz haben.",
};

// MDI-Pfade für die Editor-Schaltflächen
const MDI = {
  pencil: "M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z",
  close: "M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z",
  back: "M20,11V13H8L13.5,18.5L12.08,19.92L4.16,12L12.08,4.08L13.5,5.5L8,11H20Z",
  up: "M7.41,15.41L12,10.83L16.59,15.41L18,14L12,8L6,14L7.41,15.41Z",
};

function iconButton(path, label, onClick) {
  let b;
  if (customElements.get("ha-icon-button")) {
    b = document.createElement("ha-icon-button");
    b.path = path;
    b.label = label;
  } else {
    b = document.createElement("button");
    b.className = "moon-ed-btn";
    b.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24"><path fill="currentColor" d="${path}"/></svg>`;
  }
  b.title = label;
  b.setAttribute("aria-label", label);
  b.addEventListener("click", (ev) => {
    ev.stopPropagation();
    onClick();
  });
  return b;
}

const EDITOR_STYLE = `
  .moon-ed-section { margin: 8px 0 16px; }
  .moon-ed-section-title { font-weight: 500; font-size: 14px; margin: 0 0 8px; color: var(--primary-text-color); }
  /* Zeile wie die HA-Entitätsauswahl (gefülltes Feld mit Unterlinie) */
  .moon-ed-row {
    display: flex; align-items: center; gap: 4px; margin-bottom: 8px;
    min-height: 56px; padding: 0 4px 0 12px; box-sizing: border-box;
    background: var(--input-fill-color, var(--mdc-text-field-fill-color, #f5f5f5));
    border-radius: var(--mdc-shape-small, 4px) var(--mdc-shape-small, 4px) 0 0;
    border-bottom: 1px solid var(--input-idle-line-color, rgba(0, 0, 0, .42));
    cursor: grab;
  }
  .moon-ed-row.dragging { opacity: .5; }
  .moon-ed-row.drop-target { border-bottom: 2px solid var(--primary-color); }
  .moon-ed-icon {
    width: 40px; flex: none; display: flex; align-items: center; justify-content: center;
    color: var(--secondary-text-color); --mdc-icon-size: 24px; cursor: pointer;
  }
  .moon-ed-dot { width: 12px; height: 12px; border-radius: 3px; background: currentColor; }
  .moon-ed-text { flex: 1; min-width: 0; padding: 8px 4px; cursor: pointer; }
  .moon-ed-name {
    font-size: 16px; line-height: 24px; color: var(--primary-text-color);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .moon-ed-ctx {
    font-size: 14px; line-height: 20px; color: var(--secondary-text-color);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .moon-ed-btn {
    border: none; background: none; cursor: pointer; padding: 8px; border-radius: 50%;
    color: var(--secondary-text-color); display: inline-flex;
  }
  .moon-ed-btn:hover { background: color-mix(in srgb, var(--primary-text-color) 8%, transparent); }
  .moon-ed-row ha-icon-button { color: var(--secondary-text-color); flex: none; }
  .moon-ed-subhead { display: flex; align-items: center; gap: 4px; margin: 0 0 12px -8px; }
  .moon-ed-subhead-title { font-size: 18px; font-weight: 400; color: var(--primary-text-color); }
`;

/**
 * Editor-Basis. Listen (z.B. Serien) werden wie bei den HA-Karten bearbeitet:
 * Zeilen mit Entitätsauswahl, Stift öffnet einen Unter-Editor mit Zurück-Pfeil.
 * Im Schema markiert { type: "moon_list", name: "<key>" } die Position der Liste,
 * die Beschreibung liefert _lists[key].
 */
class MoonEditorBase extends HTMLElement {
  /** Von Unterklassen überschrieben */
  _schema() {
    return [];
  }
  get _labels() {
    return COMMON_LABELS;
  }
  get _defaults() {
    return {};
  }
  /** { key: { title, subTitle, addLabel, domain, itemSchema(item), newItem(entity), labels, swatch(item, i) } } */
  get _lists() {
    return {};
  }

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

  _label(name, extra) {
    return extra?.[name] ?? this._labels[name] ?? COMMON_LABELS[name] ?? name;
  }

  _commit(config) {
    for (const k of HEX_KEYS) if (Array.isArray(config[k])) config[k] = rgbToHex(config[k]);
    for (const k of Object.keys(config)) if (config[k] === "" || config[k] == null) delete config[k];
    this._config = config;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
  }

  _makeForm(onChange, labels) {
    const f = document.createElement("ha-form");
    f.computeLabel = (s) => this._label(s.name, labels);
    f.computeHelper = (s) => this._helpers?.[s.name] ?? COMMON_HELPERS[s.name];
    f.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      onChange({ ...ev.detail.value });
    });
    return f;
  }

  _items(key) {
    return (this._config[key] || []).map((it) => (typeof it === "string" ? { entity: it } : { ...it }));
  }

  _update() {
    if (!this._config || !this._hass) return;
    if (this._sub && this._lists[this._sub.key] && this._sub.index < this._items(this._sub.key).length) {
      this._renderSub();
    } else {
      this._sub = null;
      this._renderMain();
    }
  }

  /* ---------- Hauptansicht ---------- */

  _renderMain() {
    // Schema in Abschnitte teilen: Formulare und Listen (moon_list) im Wechsel
    const schema = this._schema(this._config);
    const parts = [[]];
    const keys = [];
    for (const s of schema) {
      if (s.type === "moon_list") {
        keys.push(s.name);
        parts.push([]);
      } else {
        parts[parts.length - 1].push(s);
      }
    }
    const layout = keys.join("|");
    if (this._mode !== "main" || this._layout !== layout) {
      this._mode = "main";
      this._layout = layout;
      this.innerHTML = `<style>${EDITOR_STYLE}</style>`;
      const onMain = (config) => this._commit(config);
      this._forms = parts.map(() => this._makeForm(onMain));
      this._listEls = keys.map(() => {
        const el = document.createElement("div");
        el.className = "moon-ed-section";
        return el;
      });
      this._forms.forEach((f, i) => {
        this.append(f);
        if (this._listEls[i]) this.append(this._listEls[i]);
      });
    }
    const data = { ...this._defaults, ...this._config };
    for (const k of HEX_KEYS) if (typeof data[k] === "string") data[k] = hexToRgb(data[k]);
    this._forms.forEach((form, i) => {
      form.hidden = !parts[i].length;
      form.hass = this._hass;
      form.schema = parts[i];
      form.data = data;
    });
    keys.forEach((k, i) => this._renderList(k, this._listEls[i]));
  }

  _renderList(key, el) {
    const def = this._lists[key];
    const items = this._items(key);
    // Zeilen nur neu aufbauen, wenn sich die Liste geändert hat (Fokus bleibt erhalten)
    const sig = key + JSON.stringify(items);
    if (el._sig === sig) {
      el.querySelectorAll("ha-form").forEach((f) => (f.hass = this._hass));
      return;
    }
    el._sig = sig;
    el.innerHTML = "";
    const title = document.createElement("div");
    title.className = "moon-ed-section-title";
    title.textContent = def.title || this._label(key);
    el.append(title);

    const setItems = (next) => this._commit({ ...this._config, [key]: next });
    const entitySchema = [
      { name: "entity", selector: { entity: def.filter ? { filter: def.filter } : def.domain ? { domain: def.domain } : {} } },
    ];

    items.forEach((item, i) => {
      // Zeile im Stil der HA-Entitätsauswahl: Icon, Name, Bereich ▸ Gerät, Stift, Kreuz
      const row = document.createElement("div");
      row.className = "moon-ed-row";
      row.draggable = true;
      const icon = document.createElement("div");
      icon.className = "moon-ed-icon";
      if (def.swatch) icon.style.color = def.swatch(item, i);
      const st = this._hass.states?.[item.entity];
      if (st && customElements.get("ha-state-icon")) {
        const si = document.createElement("ha-state-icon");
        si.hass = this._hass;
        si.stateObj = st;
        icon.append(si);
      } else {
        icon.innerHTML = `<span class="moon-ed-dot"></span>`;
      }
      const text = document.createElement("div");
      text.className = "moon-ed-text";
      const ctx = this._entityContext(item.entity);
      text.innerHTML = `<div class="moon-ed-name"></div>${ctx ? `<div class="moon-ed-ctx"></div>` : ""}`;
      text.querySelector(".moon-ed-name").textContent =
        item.name || st?.attributes?.friendly_name || item.entity;
      if (ctx) text.querySelector(".moon-ed-ctx").textContent = ctx;
      const edit = () => {
        this._sub = { key, index: i };
        this._update();
      };
      text.addEventListener("click", edit);
      icon.addEventListener("click", edit);
      row.append(
        icon,
        text,
        iconButton(MDI.pencil, "Bearbeiten", edit),
        iconButton(MDI.close, "Entfernen", () => {
          const next = this._items(key);
          next.splice(i, 1);
          setItems(next);
        })
      );
      // Reihenfolge per Ziehen ändern
      row.addEventListener("dragstart", (ev) => {
        this._dragFrom = i;
        ev.dataTransfer.effectAllowed = "move";
        row.classList.add("dragging");
      });
      row.addEventListener("dragend", () => row.classList.remove("dragging"));
      row.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        row.classList.add("drop-target");
      });
      row.addEventListener("dragleave", () => row.classList.remove("drop-target"));
      row.addEventListener("drop", (ev) => {
        ev.preventDefault();
        row.classList.remove("drop-target");
        const from = this._dragFrom;
        if (from == null || from === i) return;
        const next = this._items(key);
        const [moved] = next.splice(from, 1);
        next.splice(i, 0, moved);
        this._dragFrom = null;
        setItems(next);
      });
      el.append(row);
    });

    // Neue Zeile hinzufügen
    const add = this._makeForm((v) => {
      if (!v.entity) return;
      setItems([...this._items(key), def.newItem ? def.newItem(v.entity) : { entity: v.entity }]);
    }, { entity: def.addLabel || "Entität hinzufügen" });
    add.hass = this._hass;
    add.schema = entitySchema;
    add.data = {};
    el.append(add);
  }

  /** „Bereich ▸ Gerät“ wie in der HA-Entitätsauswahl */
  _entityContext(entityId) {
    const h = this._hass;
    const ent = h?.entities?.[entityId];
    if (!ent) return "";
    const dev = ent.device_id ? h.devices?.[ent.device_id] : undefined;
    const areaId = ent.area_id || dev?.area_id;
    const area = areaId ? h.areas?.[areaId]?.name : undefined;
    const device = dev ? dev.name_by_user || dev.name : undefined;
    return [area, device].filter(Boolean).join(" ▸ ");
  }

  /* ---------- Unter-Editor (wie „Editor für Entitätszeilen“) ---------- */

  _renderSub() {
    const { key, index } = this._sub;
    const def = this._lists[key];
    const item = this._items(key)[index];
    if (this._mode !== "sub") {
      this._mode = "sub";
      this.innerHTML = `<style>${EDITOR_STYLE}</style>`;
      const head = document.createElement("div");
      head.className = "moon-ed-subhead";
      head.append(
        iconButton(MDI.back, "Zurück", () => {
          this._sub = null;
          this._update();
        })
      );
      const t = document.createElement("span");
      t.className = "moon-ed-subhead-title";
      head.append(t);
      this._subTitle = t;
      this._subForm = this._makeForm((v) => {
        const { key: k, index: i } = this._sub;
        const next = this._items(k);
        const clean = { ...v };
        for (const f of Object.keys(clean)) if (clean[f] === "" || clean[f] == null) delete clean[f];
        if (!clean.entity) clean.entity = next[i].entity;
        next[i] = clean;
        this._commit({ ...this._config, [k]: next });
      }, def.labels);
      this.append(head, this._subForm);
    }
    this._subTitle.textContent = def.subTitle || "Bearbeiten";
    this._subForm.hass = this._hass;
    this._subForm.schema = def.itemSchema(item);
    this._subForm.data = { ...(def.itemDefaults || {}), ...item };
  }
}

/* ======== ha-moon-history-card ======== */
{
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


const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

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
      <div class="footer stacked">${statHtml("total", false)}<div class="divider"></div>${statHtml("avg", false)}</div>`
    );
    const root = this.shadowRoot;
    root.querySelector("ha-card").style.setProperty("--moon-opacity", String(c.bar_opacity ?? DEFAULTS.bar_opacity));
    this._applyCommon();
    root.querySelector(".subtitle").textContent =
      t.last_days(c.days) + (c.show_today ? ` · ${t.today}` : "");
    root.querySelector(".total-label").textContent = c.total_label || t.total;
    root.querySelector(".avg-label").textContent = c.average_label || t.per_day;

    const unit = `<span class="unit">${esc(this._unit)}</span>`;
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
       <div class="tt-row"><span class="tt-dot"></span>${esc(this._entityName())}: <b>${this._fmt(d.value)} ${esc(this._unit)}</b></div>`,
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
    svg += `<text class="axis-title" transform="translate(10 ${padT + plotH / 2}) rotate(-90)" text-anchor="middle">${esc(this._unit)}</text>`;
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
      total_label: "Bezeichnung Gesamt",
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
                    { name: "total_label", selector: { text: {} } },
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
}

/* ======== ha-moon-solar-card ======== */
{
/**
 * HA Moon Solar Card
 * Heutige Solarproduktion pro Stunde, verglichen mit der Vorhersage aus dem
 * Energie-Dashboard (z.B. Forecast.Solar / Solcast).
 *
 * type: custom:ha-moon-solar-card
 * entity: sensor.solar_energie   # optional – sonst Solarquelle aus dem Energie-Dashboard
 */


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
}

/* ======== ha-moon-chart-card ======== */
{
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
}

/* ======== ha-moon-consumption-card ======== */
{
/**
 * HA Moon Consumption Card
 * Heutiger Hausverbrauch pro Stunde, aufgeteilt nach Herkunft (Solar, Batterie, Netz),
 * berechnet aus den Quellen des Energie-Dashboards – mit Vergleich zu gestern.
 *
 * type: custom:ha-moon-consumption-card
 * entity: sensor.hausverbrauch_energie   # optional – sonst aus dem Energie-Dashboard berechnet
 */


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
}

/* ======== ha-moon-flow-card ======== */
{
/**
 * HA Moon Flow Card
 * Aktueller Energiefluss zwischen Solar (eine oder mehrere Anlagen), Netz, Batterie und Haus –
 * mit animiertem Fluss in Richtung Bezug/Einspeisung bzw. Laden/Entladen.
 *
 * type: custom:ha-moon-flow-card
 * solar:                      # Leistungssensoren (W/kW), eine Zeile pro Anlage
 *   - entity: sensor.pv1_power
 *     name: Dach Süd
 *   - entity: sensor.pv2_power
 *     color: amber                      # optional: Farbe und Icon pro Anlage
 *     icon: mdi:solar-panel-large
 * grid_entity: sensor.grid_power        # positiv = Bezug, negativ = Einspeisung
 * battery_entity: sensor.battery_power  # positiv = Entladen, negativ = Laden
 * battery_soc_entity: sensor.battery_soc
 * home_entity: sensor.house_power       # optional – sonst berechnet
 * grid_color / grid_export_color / grid_icon, battery_color / battery_charge_color / battery_icon,
 * home_color / home_icon                # optional: eigene Farben (HA-Farbe oder HEX) und Icons
 */


const DEFAULTS = {
  icon: "",
  color: "blue",
  grid_invert: false,
  battery_invert: false,
  flow_animation: true,
  show_badge: true,
  show_status: true,
  show_summary: true,
  decimals: 1,
};

// Farben wie im Energie-Dashboard
const COLORS = {
  solar: "var(--energy-solar-color, #ff9800)",
  grid: "var(--energy-grid-consumption-color, #488fc2)",
  grid_return: "var(--energy-grid-return-color, #8353d1)",
  battery: "var(--energy-battery-out-color, #4db6ac)",
  battery_in: "var(--energy-battery-in-color, #f06292)",
  home: "var(--energy-home-color, var(--purple-color, #926bc7))",
};

const STRINGS = {
  de: {
    default_title: "Energiefluss",
    now: "Jetzt",
    solar: "Solar",
    grid: "Netz",
    battery: "Batterie",
    home: "Haus",
    import: "Bezug",
    export: "Einspeisung",
    charging: "Lädt",
    discharging: "Entlädt",
    idle: "Ruhe",
    autarky: "autark",
    production_today: "Produktion",
    import_today: "Bezug",
    export_today: "Einspeisung",
    status_solar: "Solar",
    status_battery: "Batterie",
    no_entities: "Keine Leistungssensoren – bitte im Editor Solar, Netz oder Batterie wählen",
  },
  en: {
    default_title: "Energy flow",
    now: "Now",
    solar: "Solar",
    grid: "Grid",
    battery: "Battery",
    home: "Home",
    import: "Import",
    export: "Export",
    charging: "Charging",
    discharging: "Discharging",
    idle: "Idle",
    autarky: "self-sufficient",
    production_today: "Production",
    import_today: "Import",
    export_today: "Export",
    status_solar: "Solar",
    status_battery: "Battery",
    no_entities: "No power sensors – select solar, grid or battery in the editor",
  },
};

const REFRESH_MS = 5 * 60 * 1000;
const PREFS_MS = 30 * 60 * 1000;
const W = 360;
const R = 30;
const HUB_X = W / 2;

/** Leistung in W (kW/MW werden umgerechnet) */
function powerOf(hass, entity, invert = false) {
  const st = entity && hass?.states[entity];
  if (!st) return null;
  let v = parseFloat(st.state);
  if (!Number.isFinite(v)) return null;
  const u = String(st.attributes?.unit_of_measurement || "W").toLowerCase();
  if (u === "kw") v *= 1000;
  else if (u === "mw") v *= 1e6;
  return invert ? -v : v;
}

/** Animationsdauer: je mehr Leistung, desto schneller (in Stufen, damit die Animation ruhig bleibt) */
function flowDuration(w) {
  if (w < 300) return 3;
  if (w < 1000) return 2.2;
  if (w < 2500) return 1.6;
  if (w < 5000) return 1.1;
  return 0.8;
}

class HaMoonFlowCard extends MoonCardBase {
  constructor() {
    super();
    this._segKeys = {};
    this._totals = null;
    this._lastFetch = 0;
    this._prefsAt = 0;
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _fallbackIcon() {
    return ICONS.bolt;
  }
  get _actionEntity() {
    const n = this._nodes;
    return this._config?.entity || n.home || n.grid || n.solar[0]?.entity;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-flow-card-editor");
  }

  static getStubConfig() {
    return {};
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    this._config = { ...DEFAULTS, ...config };
    this._layoutKey = null;
    this._render();
    this._fetch();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!old) {
      this._render();
      this._fetch();
      return;
    }
    const changed = this._usedEntities.some((e) => old.states[e] !== hass.states[e]);
    if (changed) this._update();
    if (Date.now() - this._lastFetch > REFRESH_MS) this._fetch();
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
    this._fitFlow();
  }

  /** Im Raster mit fester Höhe: Grafik so breit, dass sie in die verfügbare Höhe passt */
  _fitFlow() {
    const root = this.shadowRoot;
    const el = root.querySelector(".flow");
    const card = root.querySelector("ha-card");
    if (!el || !card) return;
    if (!this._fit || !this._L) {
      el.style.maxWidth = "";
      return;
    }
    // Höhe der übrigen Elemente; Aussenabstand der Zusammenfassung ist „auto“ und zählt nicht
    let used = 0;
    for (const ch of card.children) {
      if (ch === el) continue;
      const cs = getComputedStyle(ch);
      if (cs.display === "none") continue;
      used += ch.offsetHeight;
      if (!ch.classList.contains("footer")) used += parseFloat(cs.marginTop) + parseFloat(cs.marginBottom);
    }
    const ccs = getComputedStyle(card);
    const fcs = getComputedStyle(el);
    const avail = card.clientHeight - parseFloat(ccs.paddingBottom) - parseFloat(ccs.paddingTop) - used
      - parseFloat(fcs.marginTop) - parseFloat(fcs.marginBottom);
    el.style.maxWidth = avail > 40 ? `${Math.floor((avail * W) / this._L.H)}px` : "";
  }

  getCardSize() {
    return this._config?.show_summary === false ? 5 : 6;
  }

  getGridOptions() {
    return { columns: 6, rows: this._config?.show_summary === false ? 5 : 6, min_columns: 4, min_rows: 4 };
  }

  /** Natürliche Höhe: Grafik in voller Breite (Einpassen kurz aufheben) */
  _measureNatural() {
    const el = this.shadowRoot.querySelector(".flow");
    if (!el) return null;
    const mw = el.style.maxWidth;
    el.style.maxWidth = "";
    return () => (el.style.maxWidth = mw);
  }

  /* ---------------- Daten ---------------- */

  /** Energie-Dashboard: Energiezähler für die Tageswerte, Leistungssensoren (stat_rate) als Vorgabe */
  async _loadPrefs() {
    if (this._prefs !== undefined && Date.now() - this._prefsAt < PREFS_MS) return;
    this._prefsAt = Date.now();
    try {
      this._prefs = await this._hass.callWS({ type: "energy/get_prefs" });
    } catch (e) {
      this._prefs = null;
    }
    const energy = { solar: [], grid_in: [], grid_out: [] };
    const auto = { solar: [], grid: null, battery: null };
    const rate = (s) => s.stat_rate || s.power?.[0]?.stat_rate || s.power_config?.stat_rate;
    for (const s of this._prefs?.energy_sources || []) {
      if (s.type === "solar") {
        if (s.stat_energy_from) energy.solar.push(s.stat_energy_from);
        if (rate(s)) auto.solar.push({ entity: rate(s) });
      } else if (s.type === "grid") {
        for (const f of s.flow_from || []) f.stat_energy_from && energy.grid_in.push(f.stat_energy_from);
        for (const f of s.flow_to || []) f.stat_energy_to && energy.grid_out.push(f.stat_energy_to);
        if (s.stat_energy_from) energy.grid_in.push(s.stat_energy_from);
        if (s.stat_energy_to) energy.grid_out.push(s.stat_energy_to);
        auto.grid = auto.grid || rate(s) || null;
      } else if (s.type === "battery") {
        auto.battery = auto.battery || rate(s) || null;
      }
    }
    this._energy = energy;
    this._auto = auto;
  }

  /** Tageswerte für die Zusammenfassung */
  async _fetch() {
    if (!this._hass || !this._config || this._fetching || !this.isConnected) return;
    this._fetching = true;
    this._lastFetch = Date.now();
    try {
      const hadAuto = JSON.stringify(this._auto || null);
      await this._loadPrefs();
      if (JSON.stringify(this._auto) !== hadAuto) this._layoutKey = null;
      const e = this._energy;
      const ids = [...new Set([...e.solar, ...e.grid_in, ...e.grid_out])];
      if (this._config.show_summary !== false && ids.length) {
        const start = startOfDay(new Date());
        const res = await this._hass.callWS({
          type: "recorder/statistics_during_period",
          start_time: start.toISOString(),
          end_time: addDays(start, 1).toISOString(),
          statistic_ids: ids,
          period: "hour",
          types: ["change"],
          units: { energy: "kWh" },
        });
        const sum = (list) =>
          list.length ? list.reduce((acc, id) => acc + (res?.[id] || []).reduce((a, r) => a + Math.max(0, r.change || 0), 0), 0) : null;
        this._totals = { solar: sum(e.solar), grid_in: sum(e.grid_in), grid_out: sum(e.grid_out) };
      } else {
        this._totals = null;
      }
    } catch (err) {
      this._totals = null;
    } finally {
      this._fetching = false;
      this._render();
    }
  }

  /** Konfigurierte Knoten (eigene Angaben vor Energie-Dashboard) */
  get _nodes() {
    const c = this._config || {};
    const a = this._auto || {};
    const list = Array.isArray(c.solar) && c.solar.length ? c.solar : a.solar || [];
    return {
      solar: list.map((s) => (typeof s === "string" ? { entity: s } : s)).filter((s) => s && s.entity),
      grid: c.grid_entity || a.grid || null,
      gridExport: c.grid_export_entity || null,
      battery: c.battery_entity || a.battery || null,
      soc: c.battery_soc_entity || null,
      home: c.home_entity || null,
    };
  }

  get _usedEntities() {
    const n = this._nodes;
    return [...n.solar.map((s) => s.entity), n.grid, n.gridExport, n.battery, n.soc, n.home].filter(Boolean);
  }

  /** Aktuelle Leistungen in W */
  get _values() {
    const h = this._hass;
    const c = this._config;
    const n = this._nodes;
    const solar = n.solar.map((s) => Math.max(0, powerOf(h, s.entity) || 0));
    const solarTotal = solar.reduce((a, v) => a + v, 0);
    let grid = null;
    if (n.grid) {
      grid = n.gridExport
        ? (powerOf(h, n.grid) || 0) - (powerOf(h, n.gridExport) || 0)
        : powerOf(h, n.grid, c.grid_invert);
    }
    const battery = n.battery ? powerOf(h, n.battery, c.battery_invert) : null;
    const home = n.home
      ? Math.max(0, powerOf(h, n.home) || 0)
      : Math.max(0, solarTotal + (grid || 0) + (battery || 0));
    const socSt = n.soc && h?.states[n.soc];
    const soc = socSt ? parseFloat(socSt.state) : null;
    return { solar, solarTotal, grid, battery, home, soc: Number.isFinite(soc) ? soc : null };
  }

  /** Farbe eines Knotens: eigene Angabe (HA-Farbe oder HEX) vor Energie-Dashboard-Farbe */
  _color(kind, i = 0) {
    const c = this._config;
    const own =
      kind === "solar" ? this._nodes.solar[i]?.color
      : kind === "grid" ? c.grid_color
      : kind === "grid_return" ? c.grid_export_color
      : kind === "battery" ? c.battery_color
      : kind === "battery_in" ? c.battery_charge_color
      : kind === "home" ? c.home_color
      : null;
    return own ? cssColor(own) : COLORS[kind];
  }

  _fmtW(w) {
    if (w == null) return "–";
    const a = Math.abs(w);
    return a >= 1000
      ? `${this._fmt(a / 1000, a >= 10000 ? 1 : 2)} <span class="unit">kW</span>`
      : `${this._fmt(a, 0)} <span class="unit">W</span>`;
  }

  /* ---------------- Darstellung ---------------- */

  /** Positionen im Koordinatensystem W × H */
  _layout() {
    const n = this._nodes;
    const ns = n.solar.length;
    const hasGrid = !!n.grid;
    const hasBat = !!n.battery;
    const solarY = ns ? R + 30 : 0;
    const hubY = ns ? solarY + 104 : R + 10;
    const batY = hubY + 104;
    const H = (hasBat ? batY : hubY) + R + 34;
    let xs;
    if (ns <= 1) xs = [HUB_X];
    else if (ns === 2) xs = [HUB_X - 55, HUB_X + 55];
    else if (ns === 3) xs = [HUB_X - 95, HUB_X, HUB_X + 95];
    else xs = Array.from({ length: ns }, (_, i) => R + 12 + (i * (W - 2 * (R + 12))) / (ns - 1));
    const gridX = R + 14;
    const homeX = W - R - 14;

    const nodes = [];
    const segs = [];
    n.solar.forEach((s, i) => {
      const x = xs[i];
      nodes.push({ key: `solar${i}`, kind: "solar", x, y: solarY, entity: s.entity, name: s.name, above: true });
      const y0 = solarY + R;
      const d = Math.abs(x - HUB_X) < 1
        ? `M${HUB_X} ${y0} V${hubY}`
        : `M${x.toFixed(1)} ${y0} C${x.toFixed(1)} ${y0 + 46} ${HUB_X} ${hubY - 58} ${HUB_X} ${hubY}`;
      segs.push({ key: `solar${i}`, d });
    });
    if (hasGrid) {
      nodes.push({ key: "grid", kind: "grid", x: gridX, y: hubY, entity: n.grid });
      segs.push({ key: "grid", d: `M${gridX + R} ${hubY} H${HUB_X}` });
    }
    nodes.push({ key: "home", kind: "home", x: homeX, y: hubY, entity: n.home });
    segs.push({ key: "home", d: `M${HUB_X} ${hubY} H${homeX - R}` });
    if (hasBat) {
      nodes.push({ key: "battery", kind: "battery", x: HUB_X, y: batY, entity: n.battery });
      segs.push({ key: "battery", d: `M${HUB_X} ${batY - R} V${hubY}` });
    }
    return { H, hubY, nodes, segs };
  }

  _render() {
    if (!this._config) return;
    const c = this._config;
    const t = this._t;
    const created = this._ensureCard(
      STYLE,
      `${HEADER_HTML}
      <div class="flow"></div>
      <div class="footer stacked">
        ${statHtml("s1", false)}<div class="divider"></div>${statHtml("s2", false)}<div class="divider"></div>${statHtml("s3", false)}
      </div>`
    );
    const root = this.shadowRoot;
    if (created) {
      // Klick auf einen Knoten öffnet dessen Detailansicht
      root.querySelector(".flow").addEventListener("click", (ev) => {
        const node = ev.composedPath().find((el) => el.dataset?.entity);
        if (!node) return;
        ev.stopPropagation();
        this.dispatchEvent(
          new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: node.dataset.entity } })
        );
      });
    }
    this._applyCommon();
    root.querySelector(".subtitle").textContent = t.now;

    // Zusammenfassung: Tageswerte aus dem Energie-Dashboard
    const tot = this._totals;
    const footer = root.querySelector(".footer");
    footer.hidden = c.show_summary === false || !tot;
    if (tot) {
      const kwh = (v) => `${v == null ? "–" : this._fmt(v, c.decimals ?? 1)} <span class="unit">kWh</span>`;
      [
        [t.production_today, tot.solar],
        [t.import_today, tot.grid_in],
        [t.export_today, tot.grid_out],
      ].forEach(([label, v], i) => {
        root.querySelector(`.s${i + 1}-label`).textContent = label;
        root.querySelector(`.s${i + 1}-value`).innerHTML = kwh(v);
      });
    }
    this._build();
    this._update();
    this._fitFlow();
  }

  /** Grundgerüst (Linien und Knoten) – nur bei geänderter Anordnung neu */
  _build() {
    const el = this.shadowRoot.querySelector(".flow");
    const n = this._nodes;
    const c = this._config;
    const key = JSON.stringify([n.solar, n.grid, n.battery, n.home, n.soc, c.grid_icon, c.battery_icon, c.home_icon]);
    if (key === this._layoutKey && el.firstChild) return;
    this._layoutKey = key;
    this._segKeys = {};
    if (!n.solar.length && !n.grid && !n.battery) {
      el.style.aspectRatio = "";
      el.innerHTML = `<div class="msg">${this._t.no_entities}</div>`;
      return;
    }
    const L = this._layout();
    this._L = L;
    el.style.aspectRatio = `${W} / ${L.H}`;
    let svg = `<svg viewBox="0 0 ${W} ${L.H}" preserveAspectRatio="xMidYMid meet">`;
    for (const s of L.segs) {
      svg += `<path class="line" data-seg="${s.key}" d="${s.d}"/>`;
      svg += `<g class="dots" data-seg="${s.key}"></g>`;
    }
    svg += `<circle class="hub" cx="${HUB_X}" cy="${L.hubY}" r="4"/></svg>`;
    const t = this._t;
    const icon = { solar: ICONS.solar, grid: ICONS.tower, home: ICONS.home, battery: ICONS.battery };
    const ownIcon = { grid: c.grid_icon, home: c.home_icon, battery: c.battery_icon };
    const iconOf = (nd) => {
      const own = nd.kind === "solar" ? n.solar[Number(nd.key.slice(5))]?.icon : ownIcon[nd.kind];
      return own ? `<ha-icon icon="${own}"></ha-icon>` : icon[nd.kind];
    };
    const names = { grid: t.grid, home: t.home, battery: t.battery };
    let html = svg;
    for (const nd of L.nodes) {
      html += `
        <div class="node ${nd.kind}${nd.entity ? " clickable" : ""}" data-node="${nd.key}"
          ${nd.entity ? `data-entity="${nd.entity}"` : ""}
          style="left:${((nd.x / W) * 100).toFixed(2)}%;top:${((nd.y / L.H) * 100).toFixed(2)}%;width:${(((2 * R) / W) * 100).toFixed(2)}%">
          <div class="circle"><span class="ico">${iconOf(nd)}</span><span class="val"></span></div>
          <div class="label ${nd.above ? "above" : "below"}"><div class="name"></div><div class="state"></div></div>
        </div>`;
    }
    el.innerHTML = html;
    for (const nd of L.nodes) {
      const name =
        nd.kind === "solar"
          ? nd.name || (n.solar.length > 1 ? `PV ${Number(nd.key.slice(5)) + 1}` : t.solar)
          : names[nd.kind];
      el.querySelector(`[data-node="${nd.key}"] .name`).textContent = name;
    }
  }

  /** Werte und Flüsse aktualisieren */
  _update() {
    const root = this.shadowRoot;
    const el = root.querySelector(".flow");
    if (!el || !this._L || !this._hass) return;
    if (!this._nodes.solar.length && !this._nodes.grid && !this._nodes.battery) return;
    const c = this._config;
    const t = this._t;
    const v = this._values;
    const setNode = (key, html, state = "", color = null) => {
      const node = el.querySelector(`[data-node="${key}"]`);
      if (!node) return;
      node.querySelector(".val").innerHTML = html;
      node.querySelector(".state").textContent = state;
      if (color) node.style.setProperty("--c", color);
    };
    // Fluss pro Abschnitt: Leistung, Richtung (true = zum Knotenpunkt), Farbe
    const flows = {};
    v.solar.forEach((p, i) => {
      const col = this._color("solar", i);
      setNode(`solar${i}`, this._fmtW(p), "", col);
      flows[`solar${i}`] = { w: p, toHub: true, color: col };
    });
    if (v.grid != null || this._nodes.grid) {
      const g = v.grid || 0;
      const imp = g > 0;
      const col = imp || Math.abs(g) < 1 ? this._color("grid") : this._color("grid_return");
      setNode("grid", this._fmtW(v.grid), "", col);
      flows.grid = { w: Math.abs(g), toHub: imp, color: col };
    }
    if (this._nodes.battery) {
      const b = v.battery || 0;
      const dis = b > 0;
      const col = dis || Math.abs(b) < 1 ? this._color("battery") : this._color("battery_in");
      const soc = v.soc != null ? `${this._fmt(v.soc, 0)} %` : "";
      const state = Math.abs(b) < 1 ? t.idle : dis ? t.discharging : t.charging;
      setNode("battery", this._fmtW(v.battery), soc ? `${state} · ${soc}` : state, col);
      flows.battery = { w: Math.abs(b), toHub: dis, color: col };
    }
    const homeCol = this._color("home");
    setNode("home", this._fmtW(v.home), "", homeCol);
    flows.home = { w: v.home, toHub: false, color: homeCol };

    const animate = c.flow_animation !== false;
    for (const s of this._L.segs) {
      const f = flows[s.key];
      const active = f && f.w >= 10;
      const line = el.querySelector(`path.line[data-seg="${s.key}"]`);
      line.style.setProperty("--c", f?.color || "var(--divider-color)");
      line.classList.toggle("active", !!active);
      const dur = active ? flowDuration(f.w) : 0;
      const segKey = active && animate ? `${f.toHub}:${dur}:${f.color}` : "off";
      if (this._segKeys[s.key] === segKey) continue;
      this._segKeys[s.key] = segKey;
      const g = el.querySelector(`g.dots[data-seg="${s.key}"]`);
      if (segKey === "off") {
        g.innerHTML = "";
        continue;
      }
      // Pfade laufen zum Knotenpunkt (bzw. vom Knotenpunkt zum Haus); Gegenrichtung über keyPoints
      const forward = s.key === "home" ? !f.toHub : f.toHub;
      const dir = forward ? "" : ` keyPoints="1;0" keyTimes="0;1" calcMode="linear"`;
      let dots = "";
      for (let k = 0; k < 3; k++) {
        dots += `<circle class="dot" r="3.5" style="fill:${f.color}"><animateMotion dur="${dur}s" repeatCount="indefinite" begin="-${((k * dur) / 3).toFixed(2)}s" path="${s.d}"${dir}/></circle>`;
      }
      g.innerHTML = dots;
    }

    // Chips: Netzstatus (Bezug / Solar / Batterie / Einspeisung) und Autarkie jetzt
    const end = root.querySelector(".header-end");
    let chips = "";
    if (c.show_status !== false && this._nodes.grid) {
      const g = v.grid || 0;
      const [label, col] =
        g >= 10 ? [t.import, this._color("grid")]
        : g <= -10 ? [t.export, this._color("grid_return")]
        : (v.battery || 0) >= 10 && v.battery > v.solarTotal ? [t.status_battery, this._color("battery")]
        : [t.status_solar, this._color("solar", 0)];
      chips += `<span class="badge status" style="--c:${col}"><span class="chip-dot"></span>${label}</span>`;
    }
    if (c.show_badge !== false && v.home > 10 && (this._nodes.solar.length || this._nodes.battery)) {
      const aut = Math.max(0, Math.min(100, (1 - Math.max(0, v.grid || 0) / v.home) * 100));
      chips += `<span class="badge">${this._fmt(aut, 0)} % ${t.autarky}</span>`;
    }
    if (end.innerHTML !== chips) end.innerHTML = chips;
  }
}

const STYLE = `
  .header-end:empty { display: none; }
  .header-end { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
  .badge.status {
    display: inline-flex; align-items: center; gap: 6px;
    background: color-mix(in srgb, var(--c) 16%, transparent);
  }
  .chip-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--c); flex: none; }
  .badge {
    flex: none; padding: 4px 12px; border-radius: var(--ha-border-radius-pill, 9999px);
    font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-medium, 500);
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
    color: var(--primary-text-color); white-space: nowrap;
  }
  .flow {
    position: relative; width: 100%; margin: 12px auto 0; container-type: inline-size;
  }
  .flow > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .line {
    fill: none; stroke: var(--c, var(--divider-color)); stroke-width: 2; stroke-linecap: round;
    opacity: .18; transition: opacity .3s;
  }
  .line.active { opacity: .45; }
  .hub { fill: var(--divider-color, rgba(0,0,0,.15)); }
  .node {
    position: absolute; transform: translate(-50%, -50%);
    --c: var(--secondary-text-color);
  }
  .node.clickable { cursor: pointer; }
  .circle {
    aspect-ratio: 1; border-radius: 50%; box-sizing: border-box;
    border: 2px solid var(--c);
    background: color-mix(in srgb, var(--c) 10%, var(--card-background-color, #fff));
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
    transition: border-color .3s, background .3s;
  }
  .node.clickable:hover .circle { background: color-mix(in srgb, var(--c) 18%, var(--card-background-color, #fff)); }
  .ico { color: var(--c); display: flex; width: clamp(16px, 6cqw, 24px); height: clamp(16px, 6cqw, 24px); }
  .ico svg { width: 100%; height: 100%; }
  .ico ha-icon { --mdc-icon-size: clamp(16px, 6cqw, 24px); display: flex; }
  .val {
    font-size: clamp(10px, 3.3cqw, 13px); font-weight: var(--ha-font-weight-medium, 500);
    color: var(--primary-text-color); white-space: nowrap; line-height: 1.15;
  }
  .val .unit { font-size: .85em; }
  .label {
    position: absolute; left: 50%; transform: translateX(-50%); text-align: center; white-space: nowrap;
    line-height: 1.25;
  }
  .label.below { top: calc(100% + 4px); }
  .label.above { bottom: calc(100% + 4px); }
  .name { font-size: clamp(10px, 3.2cqw, 12px); color: var(--primary-text-color); }
  .state { font-size: clamp(9px, 2.9cqw, 11px); color: var(--secondary-text-color); }
  .state:empty { display: none; }
  .msg { padding: 24px 8px; text-align: center; color: var(--secondary-text-color); font-size: 13px; }
`;

/* ---------------- Editor ---------------- */

class HaMoonFlowCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      solar: {
        title: "Solaranlagen",
        subTitle: "Solaranlage bearbeiten",
        addLabel: "Solar-Leistung hinzufügen",
        domain: "sensor",
        newItem: (entity) => ({ entity }),
        swatch: (item) => (item.color ? cssColor(item.color) : COLORS.solar),
        labels: {
          entity: "Leistung (W/kW)",
          name: "Name (leer = PV 1, PV 2 …)",
          color: "Farbe",
          icon: "Icon",
        },
        itemSchema: () => [
          { name: "entity", required: true, selector: { entity: { domain: "sensor" } } },
          { name: "name", selector: { text: {} } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "color", selector: { ui_color: { default_color: "orange" } } },
              { name: "icon", selector: { icon: { placeholder: "mdi:solar-power-variant" } } },
            ],
          },
        ],
      },
    };
  }

  get _defaults() {
    return {
      grid_invert: false,
      battery_invert: false,
      flow_animation: true,
      show_badge: true,
      show_status: true,
      show_summary: true,
      decimals: 1,
    };
  }

  get _labels() {
    return {
      title: "Titel",
      icon: "Icon",
      grid_entity: "Netzleistung (positiv = Bezug)",
      grid_invert: "Vorzeichen umkehren (positiv = Einspeisung)",
      grid_export_entity: "Einspeiseleistung (optional, separater Sensor)",
      battery_entity: "Batterieleistung (positiv = Entladen)",
      battery_invert: "Vorzeichen umkehren (positiv = Laden)",
      battery_soc_entity: "Ladezustand (%)",
      home_entity: "Hausverbrauch (optional)",
      grid_color: "Farbe Bezug",
      grid_export_color: "Farbe Einspeisung",
      grid_icon: "Icon",
      battery_color: "Farbe Entladen",
      battery_charge_color: "Farbe Laden",
      battery_icon: "Icon",
      home_color: "Farbe",
      home_icon: "Icon",
      flow_animation: "Fluss animieren",
      show_badge: "Chip Autarkie",
      show_status: "Chip Netzstatus (Bezug / Solar / Einspeisung)",
      decimals: "Nachkommastellen (Tageswerte)",
    };
  }

  get _helpers() {
    return {
      grid_export_entity: "Nur wenn Bezug und Einspeisung getrennte Sensoren sind – dann gilt: Netz = Bezug − Einspeisung.",
      home_entity: "Leer = berechnet aus Solar + Netz + Batterie.",
    };
  }

  _schema(config) {
    const summary = config.show_summary !== false;
    const power = { entity: { domain: "sensor" } };
    return [
      { name: "title", selector: { text: {} } },
      { type: "moon_list", name: "solar" },
      {
        type: "expandable",
        name: "",
        title: "Netz",
        icon: "mdi:transmission-tower",
        schema: [
          { name: "grid_entity", selector: power },
          { name: "grid_invert", selector: { boolean: {} } },
          { name: "grid_export_entity", selector: power },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "grid_color", selector: { ui_color: { default_color: "blue" } } },
              { name: "grid_export_color", selector: { ui_color: { default_color: "deep-purple" } } },
              { name: "grid_icon", selector: { icon: { placeholder: "mdi:transmission-tower" } } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Batterie",
        icon: "mdi:home-battery",
        schema: [
          { name: "battery_entity", selector: power },
          { name: "battery_invert", selector: { boolean: {} } },
          { name: "battery_soc_entity", selector: power },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "battery_color", selector: { ui_color: { default_color: "teal" } } },
              { name: "battery_charge_color", selector: { ui_color: { default_color: "pink" } } },
              { name: "battery_icon", selector: { icon: { placeholder: "mdi:home-battery" } } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Haus",
        icon: "mdi:home-lightning-bolt",
        schema: [
          { name: "home_entity", selector: power },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "home_color", selector: { ui_color: { default_color: "purple" } } },
              { name: "home_icon", selector: { icon: { placeholder: "mdi:home" } } },
            ],
          },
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
              { name: "color", selector: { ui_color: { default_color: "blue" } } },
              { name: "flow_animation", selector: { boolean: {} } },
              { name: "show_status", selector: { boolean: {} } },
              { name: "show_badge", selector: { boolean: {} } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Zusammenfassung (heute)",
        icon: "mdi:sigma",
        schema: [
          { name: "show_summary", selector: { boolean: {} } },
          ...(summary
            ? [...summaryColorSchema(), { name: "decimals", selector: { number: { min: 0, max: 3, step: 1, mode: "box" } } }]
            : []),
        ],
      },
      interactionsSchema(),
    ];
  }
}

customElements.define("ha-moon-flow-card", HaMoonFlowCard);
customElements.define("ha-moon-flow-card-editor", HaMoonFlowCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-flow-card",
  name: "Moon Flow (Energiefluss)",
  description: "Aktueller Energiefluss zwischen Solar, Netz, Batterie und Haus mit Animation",
  preview: true,
});

console.info(`%c HA-MOON-FLOW-CARD %c v${VERSION} `, "background:#488fc2;color:#fff", "");
}

/* ======== ha-moon-devices-card ======== */
{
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
}

/* ======== ha-moon-appliance-card ======== */
{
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
 * summary_style: tiles                             # tiles (Kacheln mit Hintergrund) | plain
 * summary_columns: auto                            # auto | 2–5
 * summary_color: teal                              # Farbe der Kacheln (leer = neutral), summary_color_custom, summary_opacity
 * entities:                                        # optional – Hinweise als Füllstand-Ringe im Kopf
 *   - entity: binary_sensor.waschmittel_nachfuellen
 *     name: Waschmittel nachfüllen
 */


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
    if (this._active === false) return 1;
    return 4;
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
        <div class="details moon-tiles"></div>
      </div>`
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
      for (const sel of [".details"]) {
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

    // Kopf rechts: Animation (läuft) und Ein/Aus-Taste
    const end = root.querySelector(".header-end");
    const anim = active && c.animate !== false ? this._type : "";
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

class HaMoonApplianceCardEditor extends MoonEditorBase {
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
}

/* ======== ha-moon-vehicle-card ======== */
{
/**
 * HA Moon Vehicle Card
 * Fahrzeug (Elektro oder Verbrenner): Reichweite, Akku/Tank mit Ladeziel, Laden, Schloss und Schnellaktionen.
 * Zwei Stile: full (Vollständig, 3 Zeilen) und compact (Kompakt, 2 Zeilen).
 *
 * type: custom:ha-moon-vehicle-card
 * style: full                               # full | compact
 * vehicle_type: electric                    # electric | combustion
 * battery_entity: sensor.auto_akku          # Ladestand bzw. Tankfüllung in %
 * range_entity: sensor.auto_reichweite
 * charge_limit_entity: number.auto_ladeziel
 * charging_entity: sensor.auto_ladestatus  # Sensor (charging, complete, disconnected …) oder binär
 * charging_power_entity: sensor.auto_ladeleistung
 * charge_end_entity: sensor.auto_ladeende   # Zeitstempel oder Restdauer
 * plugged_entity: binary_sensor.auto_kabel
 * lock_entity: lock.auto
 * odometer_entity: sensor.auto_kilometerstand
 * temperature_entity: sensor.auto_innentemperatur
 * location_entity: device_tracker.auto
 * last_known: true                         # unbekannt/nicht verfügbar: letzten bekannten Wert zeigen (sonst Platzhalter)
 * summary_style: plain                     # Schnellaktionen: plain (Tasten) | tiles (Kacheln mit Zustand)
 * summary_columns: auto                    # auto | 2–5
 * summary_color: green                     # Farbe der Kacheln (leer = neutral), summary_color_custom, summary_opacity
 * buttons:                                  # Schnelltasten im Kopf (Standard: schalten bzw. drücken)
 *   - entity: switch.auto_waechter_modus
 *     icon: mdi:cctv
 *   - entity: button.auto_entfrosten
 *     icon: mdi:car-defrost-front
 */


const DEFAULTS = {
  style: "full",
  vehicle_type: "electric",
  color: "green",
  charging_color: "green",
  show_progress: true,
  show_summary: true,
  summary_style: "plain",
  summary_columns: "auto",
  animate: true,
  last_known: true,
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
    run: "Auslösen",
    climate: "Klima",
    odometer: "Km-Stand",
    inside: "Innen",
    inside_short: "innen",
    as_of: "Stand",
    until: "bis",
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
    run: "Run",
    climate: "Climate",
    odometer: "Odometer",
    inside: "Inside",
    inside_short: "inside",
    as_of: "As of",
    until: "until",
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
const RAW_TEXT = {
  de: { on: "An", off: "Aus", open: "Offen", opening: "Öffnet", closing: "Schliesst", closed: "Zu", unlocked: "Offen", locked: "Zu", heat: "Heizen", cool: "Kühlen", heat_cool: "Auto", auto: "Auto" },
  en: { on: "On", off: "Off", open: "Open", opening: "Opening", closing: "Closing", closed: "Closed", unlocked: "Unlocked", locked: "Locked" },
};
// Zustände, in denen eine Schnelltaste als „an“ gilt
const ON_STATES = new Set(["on", "open", "heat", "cool", "heat_cool", "auto", "dry", "fan_only", "active", "armed_away", "armed_home"]);
const TICK_MS = 60 * 1000;

/* ---------- Letzte bekannte Werte (z.B. Tesla im Schlafmodus: „unbekannt“) ---------- */
const BAD = new Set(["unknown", "unavailable"]);
// Werte, die auch später noch stimmen; Ladeleistung und Ladeende veralten zu schnell
const KEEP_KEYS = [
  "battery_entity", "range_entity", "charge_limit_entity", "charging_entity", "plugged_entity",
  "lock_entity", "odometer_entity", "temperature_entity", "location_entity",
];
const LAST = new Map(); // entity_id → gespeicherter Zustand (gleiches Objekt, solange unverändert)
const lastKey = (id) => `ha-moon-last:${id}`;
function lastGet(id) {
  if (LAST.has(id)) return LAST.get(id);
  let v = null;
  try {
    const raw = JSON.parse(localStorage.getItem(lastKey(id)) || "null");
    if (raw?.s != null) v = { entity_id: id, state: raw.s, attributes: raw.a || {}, last_updated: raw.t, last_changed: raw.t, stale: true };
  } catch (e) {
    /* kein localStorage */
  }
  LAST.set(id, v);
  return v;
}
function lastSave(id, st) {
  const cur = LAST.get(id);
  if (cur && cur.state === st.state && cur.last_updated === st.last_updated) return;
  const a = st.attributes || {};
  const attrs = {};
  for (const k of ["unit_of_measurement", "device_class", "friendly_name", "icon", "current_temperature"]) if (a[k] != null) attrs[k] = a[k];
  const t = st.last_updated || new Date().toISOString();
  LAST.set(id, { entity_id: id, state: st.state, attributes: attrs, last_updated: t, last_changed: t, stale: true });
  try {
    localStorage.setItem(lastKey(id), JSON.stringify({ s: st.state, a: attrs, t }));
  } catch (e) {
    /* voll oder gesperrt */
  }
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const num = (st) => {
  const v = parseFloat(st?.state);
  return Number.isFinite(v) ? v : null;
};

class HaMoonVehicleCard extends MoonCardBase {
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
    if (this._realHass) this._hass = this._stabilize(this._realHass);
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._realHass = hass;
    hass = this._stabilize(hass);
    this._hass = hass;
    if (!old || this._watched.some((e) => old.states[e] !== hass.states[e])) this._render();
  }

  /** Unbekannte Werte durch die zuletzt bekannten ersetzen (Zustände bleiben dieselben Objekte, solange nichts ändert) */
  _stabilize(hass) {
    const c = this._config;
    this._staleAt = null;
    if (!c || !hass?.states) return hass;
    const over = {};
    let any = false;
    for (const k of KEEP_KEYS) {
      const id = c[k];
      if (!id) continue;
      const st = hass.states[id];
      if (st && !BAD.has(st.state)) {
        lastSave(id, st);
        continue;
      }
      if (c.last_known === false) continue;
      const last = lastGet(id);
      if (!last) continue;
      over[id] = last;
      any = true;
      const t = Date.parse(last.last_updated);
      if (Number.isFinite(t) && (this._staleAt == null || t > this._staleAt)) this._staleAt = t;
    }
    if (!any) return hass;
    const states = new Proxy(hass.states, { get: (o, p) => (p in over ? over[p] : o[p]) });
    return Object.create(hass, { states: { value: states } });
  }

  /** Wert unbekannt und kein früherer bekannt: Platzhalter */
  _unknown(id) {
    const st = id && this._hass?.states[id];
    return !!st && BAD.has(st.state);
  }

  connectedCallback() {
    super.connectedCallback();
    this._timer = setInterval(() => this._render(), TICK_MS);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._timer);
  }

  get _style() {
    return this._config?.style === "compact" ? "compact" : "full";
  }

  /* Standard: Kompakt 2 Reihen, Vollständig 4 Reihen (Kennzahlen, Balken, eine Reihe Schnellaktionen) */
  getCardSize() {
    return this._style === "compact" ? 2 : 4;
  }

  getGridOptions() {
    return { columns: 6, rows: this._gridRows(this.getCardSize()), min_columns: 4, min_rows: 2 };
  }

  get _buttonList() {
    return (this._config?.buttons || []).map((e) => (typeof e === "string" ? { entity: e } : e)).filter((e) => e?.entity);
  }

  get _watched() {
    const c = this._config || {};
    return [
      c.battery_entity, c.range_entity, c.charge_limit_entity, c.charging_entity, c.charging_power_entity,
      c.charge_end_entity, c.plugged_entity, c.lock_entity, c.climate_entity, c.odometer_entity,
      c.temperature_entity, c.location_entity,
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
    if (v == null) return BAD.has(st?.state) ? `<span class="skel"></span>` : esc(this._stateText(entity) || "–");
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
      <div class="values main">
        <div class="val-block r-block">
          <div class="stat-label r-label"></div>
          <div class="kpi-value range"></div>
          <div class="sub r-sub"></div>
        </div>
        <div class="val-block right l-block">
          <div class="stat-label l-label"></div>
          <div class="kpi-value level"></div>
          <div class="sub l-sub"></div>
        </div>
      </div>
      <div class="progress"><div class="fill"></div><div class="limit"></div></div>
      <div class="spacer"></div>
      <div class="footer"><div class="c-val"></div><div class="acts"></div></div>
      <div class="spacer end"></div>`
    );
    const root = this.shadowRoot;
    if (created) {
      // Schloss im Kopf öffnet die Detailansicht (Entriegeln nur bewusst)
      root.querySelector(".header-end").addEventListener("click", (ev) => {
        if (!ev.composedPath().some((el) => el.dataset?.btn === "lock")) return;
        ev.stopPropagation();
        this._moreInfo(this._config.lock_entity);
      });
      this._attachActionGrid(root.querySelector(".footer"));
    }
    this._applyCommon();
    const card = root.querySelector("ha-card");
    const compact = this._style === "compact";
    card.classList.toggle("st-compact", compact);
    card.classList.toggle("st-full", !compact);
    if (!this._hass) return;
    const h = this._hass;
    const charging = this._isCharging();
    const plugged = this._isPlugged();
    card.classList.toggle("charging", charging);
    // Beim Laden immer die Ladefarbe (übersteuert Kartenfarbe und „niedrig“-Rot)
    card.style.setProperty("--moon-charge", cssColor(c.charging_color || DEFAULTS.charging_color));
    card.classList.toggle("still", c.animate === false);

    // Werte
    const level = num(h.states[c.battery_entity]);
    const limit = num(h.states[c.charge_limit_entity]);
    const hasRange = !!(c.range_entity && h.states[c.range_entity]);
    const levelSkel = level == null && this._unknown(c.battery_entity);
    const hasLevel = level != null || levelSkel;
    const loc = c.location_entity && h.states[c.location_entity] && !this._unknown(c.location_entity) ? this._stateText(c.location_entity) : "";
    // Innentemperatur: eigener Sensor, sonst Klimaanlage (alte Option climate_entity oder in den Schnellaktionen)
    const clId = c.climate_entity || this._buttonList.find((b) => b.entity?.startsWith("climate."))?.entity;
    const cl = clId && h.states[clId];
    let inside = "";
    if (c.temperature_entity && h.states[c.temperature_entity]) {
      const v = num(h.states[c.temperature_entity]);
      if (v != null) inside = `${this._fmt(v, 1)} ${h.states[c.temperature_entity].attributes?.unit_of_measurement || "°C"}`;
    } else if (cl && cl.attributes?.current_temperature != null) {
      inside = `${this._fmt(Number(cl.attributes.current_temperature), 1)} °C`;
    }
    const insideTxt = inside ? `${inside} ${t.inside_short}` : "";
    const odo = num(h.states[c.odometer_entity]);
    const odoTxt = odo != null ? `${this._fmt(odo, 0)} ${h.states[c.odometer_entity].attributes?.unit_of_measurement || "km"}` : "";
    const levelHtml = levelSkel ? `<span class="skel sm"></span>` : hasLevel ? `<b>${this._fmt(level, 0)} %</b>` : "";
    // Laden: „Lädt 11 kW · bis 15:40“, angeschlossen: Ladestatus
    let chargeHtml = "";
    if (charging) {
      const p = c.charging_power_entity && h.states[c.charging_power_entity] ? this._stateText(c.charging_power_entity) : "";
      const fin = this._chargeEnd();
      chargeHtml = [p ? `${esc(t.charging)} <b>${esc(p)}</b>` : esc(t.charging),
        fin ? `${esc(t.until)} ${this._fmtTime(fin)}` : ""].filter(Boolean).join(" · ");
    } else if (plugged) {
      chargeHtml = esc(this._chargeStatusText() || t.plugged);
    }

    // Kopf: Untertitel und Schloss
    const rangeTxt = hasRange && !this._unknown(c.range_entity) ? this._stateText(c.range_entity) : "";
    const subParts = compact ? [rangeTxt, loc || insideTxt] : [loc, insideTxt];
    // Letzte bekannte Werte: „Stand 14:32“ (bzw. Datum, wenn nicht von heute)
    if (this._staleAt) {
      const d = new Date(this._staleAt);
      const today = d.toDateString() === new Date().toDateString();
      subParts.push(`${t.as_of} ${today ? this._fmtTime(d) : d.toLocaleDateString(this._locale, { day: "numeric", month: "numeric" })}`);
    }
    card.classList.toggle("stale", !!this._staleAt);
    root.querySelector(".subtitle").textContent = subParts.filter(Boolean).join(" · ") || t.parked;
    const end = root.querySelector(".header-end");
    let btnHtml = "";
    if (c.lock_entity && h.states[c.lock_entity]) {
      const locked = h.states[c.lock_entity].state === "locked";
      const unk = this._unknown(c.lock_entity);
      btnHtml = `<button class="hbtn${locked || unk ? "" : " warn"}" data-btn="lock" title="${esc(unk ? this._stateText(c.lock_entity) : locked ? t.locked : t.unlocked)}"><ha-icon icon="${
        unk ? "mdi:lock-question" : locked ? "mdi:lock" : "mdi:lock-open-variant"
      }"></ha-icon></button>`;
    }
    if (end.dataset.sig !== btnHtml) {
      end.dataset.sig = btnHtml;
      end.innerHTML = btnHtml;
    }

    // Vollständig (wie die Geräte-Karte): Reichweite gross links, Akku/Tank gross rechts,
    // darunter klein Kilometerstand bzw. Ladeziel oder Ladeinfo
    const main = root.querySelector(".main");
    main.hidden = compact || (!hasRange && !hasLevel);
    if (!compact) {
      const set = (sel, html) => {
        const el = root.querySelector(sel);
        if (el.innerHTML !== html) el.innerHTML = html;
      };
      root.querySelector(".r-block").hidden = !hasRange;
      root.querySelector(".l-block").hidden = !hasLevel;
      set(".r-label", esc(t.range));
      set(".range", hasRange ? this._valueHtml(c.range_entity, 0) : "");
      set(".r-sub", esc(odoTxt));
      set(".l-label", esc(c.vehicle_type === "combustion" ? t.tank : t.battery));
      set(".level", levelSkel ? `<span class="skel"></span>` : hasLevel ? `${this._fmt(level, 0)} <span class="unit">%</span>` : "");
      set(".l-sub", chargeHtml || (limit != null ? esc(`${t.target} ${this._fmt(limit, 0)} %`) : ""));
      main.classList.toggle("nosub", !odoTxt && !chargeHtml && limit == null);
    }
    // Kompakt: Akku und Ladeinfo bzw. Innentemperatur links neben den Tasten
    const cval = root.querySelector(".c-val");
    cval.hidden = !compact;
    if (compact) cval.innerHTML = [levelHtml, chargeHtml || esc(insideTxt) || esc(odoTxt)].filter(Boolean).join(" · ");

    // Balken: Ladestand mit Markierung für das Ladeziel
    const prog = root.querySelector(".progress");
    prog.hidden = c.show_progress === false || !hasLevel;
    prog.classList.toggle("skel-bar", levelSkel);
    if (levelSkel) root.querySelector(".fill").style.width = "0%";
    if (level != null) {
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

    this._renderActionGrid(root.querySelector(".footer"), compact);
  }

  /** Liste der Schnellaktionen */
  get _actions() {
    return this._buttonList;
  }

  /** Kurzer Name: eigener Name, sonst Entitätsname ohne Gerätenamen */
  _shortName(b) {
    if (b.name) return b.name;
    const h = this._hass;
    const st = h.states[b.entity];
    const fn = st?.attributes?.friendly_name || b.entity;
    const reg = h.entities?.[b.entity];
    if (reg?.name) return reg.name;
    const dev = reg?.device_id ? h.devices?.[reg.device_id] : null;
    const dn = dev ? dev.name_by_user || dev.name : "";
    return dn && fn.startsWith(dn + " ") ? fn.slice(dn.length + 1) : fn;
  }

  _renderActionGrid(footer, compact) {
    const c = this._config;
    const h = this._hass;
    const t = this._t;
    const items = [];
    if (c.show_summary !== false) {
      this._actions.forEach((b, i) => {
        const st = h.states[b.entity];
        if (!st) return;
        const s = String(st.state).toLowerCase();
        const domain = b.entity.split(".")[0];
        // Offen/entriegelt bei Klappen und Schlössern als Warnung, sonst „an“ in der Kartenfarbe
        const warn = (domain === "cover" && s !== "closed") || (domain === "lock" && s !== "locked");
        const isClimate = domain === "climate";
        const on = !warn && (isClimate ? !["off", "unavailable", "unknown"].includes(s) : ON_STATES.has(s));
        // Klimaanlage: Zieltemperatur statt Name, wenn eingeschaltet
        const name = this._shortName(b);
        const label = isClimate && on && st.attributes?.temperature != null
          ? `${this._fmt(Number(st.attributes.temperature), 0)} °C` : name;
        items.push({ i, b, st, on, warn, name, label });
      });
    }
    const acts = footer.querySelector(".acts");
    acts.hidden = !items.length;
    footer.hidden = compact ? !items.length && !footer.querySelector(".c-val").innerHTML : !items.length;
    // Stil „Kacheln“ (nur Vollständig): Icon, Name und Zustand wie die Details der Geräte-Karte
    const tiles = !compact && (c.summary_style || DEFAULTS.summary_style) === "tiles";
    acts.classList.toggle("moon-tiles", tiles);
    if (tiles) this._applyTiles(acts);
    else {
      acts.classList.remove("tiles");
      this.shadowRoot.querySelector("ha-card").style.removeProperty("--moon-surface");
    }
    this._tileMode = tiles;
    this.shadowRoot.querySelector("ha-card").classList.toggle("tile-mode", tiles);
    this._actCount = items.length;
    this._updateActCols();
    const sig = JSON.stringify([compact, tiles, items.map((it) => [it.i, it.b, it.on, it.warn, it.label, it.st.attributes?.icon, tiles ? it.st.state : ""])]);
    if (acts.dataset.sig === sig) return;
    acts.dataset.sig = sig;
    acts.innerHTML = items
      .map((it) => {
        const icon = it.b.icon || it.st.attributes?.icon
          ? `<ha-icon icon="${esc(it.b.icon || it.st.attributes.icon)}"></ha-icon>`
          : `<span class="state-ico"></span>`;
        const cls = `${it.on ? " on" : ""}${it.warn ? " warn" : ""}`;
        if (tiles) {
          return tileHtml({
            tag: "button",
            attrs: ` data-qa="${it.i}"`,
            cls: it.warn ? "warn" : it.on ? "on" : "off",
            title: esc(it.name),
            icon,
            value: esc(it.name),
            label: esc(it.label !== it.name ? it.label : this._stateText(it.b.entity)),
          });
        }
        return compact
          ? `<button class="qa${cls}" data-qa="${it.i}" title="${esc(it.label)}">${icon}</button>`
          : `<button class="feat${cls}" data-qa="${it.i}" title="${esc(it.name)}">${icon}<span>${esc(it.label)}</span></button>`;
      })
      .join("");
    // Ohne eigenes Icon: Icon der Entität
    acts.querySelectorAll(".state-ico").forEach((el) => {
      const b = this._actions[Number(el.closest("[data-qa]").dataset.qa)];
      if (customElements.get("ha-state-icon")) {
        const si = document.createElement("ha-state-icon");
        si.hass = h;
        si.stateObj = h.states[b.entity];
        el.replaceWith(si);
      } else {
        el.outerHTML = `<ha-icon icon="mdi:gesture-tap-button"></ha-icon>`;
      }
    });
  }

  /** Spalten der Schnellaktionen: Kacheln nach Breite, Tasten fest (2–5) oder automatisch (max. 3) */
  _updateActCols() {
    const acts = this.shadowRoot?.querySelector(".acts");
    if (!acts) return;
    const c = this._config || {};
    const n = this._actCount || 0;
    const fixed = Math.round(Number(c.summary_columns));
    const cols = this._tileMode
      ? summaryCols(acts.clientWidth || Math.max(0, (this._width || 0) - 24), n, c.summary_columns)
      : fixed >= 2 && fixed <= 5 ? fixed : Math.min(3, Math.max(1, n));
    acts.style.setProperty("--cols", String(cols));
  }

  _onResize() {
    this._updateActCols();
  }

  /** Tippen = Aktion, Gedrückthalten = Detailansicht */
  _attachActionGrid(footer) {
    let timer = null;
    let held = false;
    const target = (ev) => ev.composedPath().find((n) => n.dataset?.qa != null);
    footer.addEventListener("pointerdown", (ev) => {
      const el = target(ev);
      if (!el) return;
      ev.stopPropagation();
      held = false;
      clearTimeout(timer);
      timer = setTimeout(() => {
        held = true;
        this._moreInfo(this._actions[Number(el.dataset.qa)]?.entity);
      }, 500);
    });
    const cancel = () => clearTimeout(timer);
    footer.addEventListener("pointerup", cancel);
    footer.addEventListener("pointerleave", cancel);
    footer.addEventListener("pointercancel", cancel);
    footer.addEventListener("contextmenu", (ev) => target(ev) && ev.preventDefault());
    footer.addEventListener("click", (ev) => {
      const el = target(ev);
      if (!el) return;
      ev.stopPropagation();
      clearTimeout(timer);
      if (held) return void (held = false);
      const b = this._actions[Number(el.dataset.qa)];
      this._quickAction(b);
    });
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
  .header-end { display: flex; align-items: center; gap: 8px; flex: none; }
  .header-end:empty { display: none; }
  .hbtn {
    width: 36px; height: 36px; border-radius: 50%; border: none; cursor: pointer; padding: 0;
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 20px;
    color: var(--secondary-text-color);
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    transition: background .2s, color .2s;
  }
  .hbtn.warn { color: var(--warning-color, #ffa600); background: color-mix(in srgb, var(--warning-color, #ffa600) 18%, transparent); }
  .hbtn ha-icon, .hbtn ha-state-icon { display: flex; }
  @media (hover: hover) { .hbtn:hover { background: color-mix(in srgb, var(--primary-text-color) 12%, transparent); } }
  [hidden] { display: none !important; }
  b { color: var(--primary-text-color); font-weight: var(--ha-font-weight-medium, 500); }

  /* Vollständig: Kennzahlen wie die Geräte-Karte – Label, grosser Wert, darunter klein Zusatzinfo */
  .values { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-top: 16px; }
  .val-block { min-width: 0; }
  .val-block.right { text-align: right; margin-left: auto; }
  .kpi-value {
    font-size: var(--ha-font-size-3xl, 28px); font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.2; color: var(--primary-text-color); white-space: nowrap; font-variant-numeric: tabular-nums;
  }
  .kpi-value .unit { font-size: var(--ha-font-size-m, 14px); }
  .sub {
    font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); margin-top: 2px; min-height: 1.2em;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .sub b { font-weight: var(--ha-font-weight-medium, 500); }
  .values.nosub .sub { display: none; }

  /* Balken (dünn) mit Ladeziel */
  .progress {
    position: relative; height: 8px; margin-top: 14px; border-radius: var(--ha-border-radius-pill, 9999px);
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent); flex: none;
  }
  ha-card.st-compact .progress { margin-top: 0; }
  .fill {
    height: 100%; width: 0; border-radius: inherit; position: relative; overflow: hidden;
    background: var(--moon-color); transition: width .9s cubic-bezier(.2, .8, .2, 1);
  }
  .progress.low .fill { background: var(--error-color, #db4437); }
  /* ---------- Laden: Ladefarbe (Standard grün) übersteuert alle anderen Farben ---------- */
  ha-card.charging { --moon-color: var(--moon-charge, var(--green-color, #4caf50)) !important; }
  ha-card.charging .progress.low .fill { background: var(--moon-color); }
  /* Balken: Energie fliesst als Streifen nach rechts, die Spitze leuchtet */
  ha-card.charging .fill {
    overflow: visible;
    background:
      repeating-linear-gradient(-45deg, transparent 0 6px, rgba(255, 255, 255, .28) 6px 12px) 0 0 / 17px 100%,
      var(--moon-color);
    animation: moon-flow .9s linear infinite;
    box-shadow: 0 0 8px color-mix(in srgb, var(--moon-color) 55%, transparent);
  }
  ha-card.charging .fill::after {
    content: ""; position: absolute; right: -3px; top: 50%; width: 10px; height: 10px; margin-top: -5px; border-radius: 50%;
    background: var(--moon-color); box-shadow: 0 0 0 0 color-mix(in srgb, var(--moon-color) 60%, transparent);
    animation: moon-tip 1.6s ease-out infinite;
  }
  @keyframes moon-flow { to { background-position: 17px 0, 0 0; } }
  @keyframes moon-tip { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--moon-color) 60%, transparent); } 100% { box-shadow: 0 0 0 8px transparent; } }
  /* Kopf-Icon: Puls-Ring und Blitz-Plakette */
  ha-card.charging .icon-wrap { animation: moon-ring 2s ease-out infinite; }
  @keyframes moon-ring {
    0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--moon-color) 55%, transparent); }
    100% { box-shadow: 0 0 0 10px transparent; }
  }
  ha-card.charging .icon-wrap::after {
    content: ""; position: absolute; right: -4px; bottom: -4px; width: 18px; height: 18px; border-radius: 50%; pointer-events: none;
    background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath fill='white' d='M11 15H6l7-14v8h5l-7 14v-8z'/%3E%3C/svg%3E") center / 12px no-repeat, var(--moon-color);
    box-shadow: 0 0 0 2px var(--card-background-color, var(--ha-card-background, #fff));
    animation: moon-bolt 1.6s ease-in-out infinite;
  }
  @keyframes moon-bolt { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.15); } }
  ha-card.charging.still *, ha-card.charging.still *::after { animation: none !important; }
  @media (prefers-reduced-motion: reduce) { ha-card.charging *, ha-card.charging *::after { animation: none !important; } }
  /* Unbekannt ohne früheren Wert: Platzhalter, der sanft schimmert */
  .skel {
    display: inline-block; width: 3.4em; height: .78em; vertical-align: middle; border-radius: 6px;
    background: linear-gradient(90deg,
      color-mix(in srgb, var(--primary-text-color) 7%, transparent) 25%,
      color-mix(in srgb, var(--primary-text-color) 15%, transparent) 50%,
      color-mix(in srgb, var(--primary-text-color) 7%, transparent) 75%) 0 0 / 200% 100%;
    animation: moon-skel 1.4s ease-in-out infinite;
  }
  .skel.sm { width: 2.6em; height: .9em; }
  .progress.skel-bar { background: linear-gradient(90deg,
      color-mix(in srgb, var(--primary-text-color) 6%, transparent) 25%,
      color-mix(in srgb, var(--primary-text-color) 13%, transparent) 50%,
      color-mix(in srgb, var(--primary-text-color) 6%, transparent) 75%) 0 0 / 200% 100%;
    animation: moon-skel 1.4s ease-in-out infinite; }
  .progress.skel-bar .limit { display: none; }
  @keyframes moon-skel { from { background-position: 100% 0; } to { background-position: -100% 0; } }
  ha-card.still .skel, ha-card.still .skel-bar { animation: none; }
  @media (prefers-reduced-motion: reduce) { .skel, .skel-bar { animation: none; } }
  /* Letzte bekannte Werte: leicht zurückgenommen */
  ha-card.stale .kpi-value, ha-card.stale .c-val, ha-card.stale .progress { opacity: .62; }
  .limit {
    position: absolute; top: -3px; bottom: -3px; width: 2px; margin-left: -1px; border-radius: 1px;
    background: var(--primary-text-color); opacity: .45;
  }

  /* Ist die Karte höher als der Inhalt, bleiben die Schnellaktionen unten */
  .spacer { flex: 1 0 0; }
  /* Kacheln: übriger Platz verteilt sich über und unter den Kacheln (wie die Geräte-Karte) */
  .spacer.end { display: none; }
  ha-card.tile-mode .spacer.end { display: block; }
  ha-card > .spacer:has(+ .footer) { margin-bottom: 12px; }
  ha-card.st-compact > .spacer:has(+ .footer) { margin-bottom: 10px; }
  .footer { display: flex; align-items: center; gap: 8px; margin-top: 12px; padding: 0; background: none !important; border-radius: 0; }

  /* Vollständig: flache Tasten wie die Kachel-Features in HA */
  ha-card.st-full .acts { flex: 1; display: grid; grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr)); gap: 8px; }
  .feat {
    height: 42px; min-width: 0; border: none; margin: 0; padding: 0 8px; cursor: pointer; font: inherit; line-height: 1;
    border-radius: var(--feature-border-radius, 12px);
    display: flex; align-items: center; justify-content: center; gap: 6px;
    font-size: var(--ha-font-size-s, 12px); color: var(--primary-text-color); --mdc-icon-size: 20px;
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    transition: background .2s, color .2s;
    -webkit-tap-highlight-color: transparent; user-select: none;
  }
  .feat span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Icon exakt mittig (ha-icon hat sonst eine Grundlinie und sitzt zu hoch) */
  .feat ha-icon, .feat ha-state-icon {
    display: flex; align-items: center; justify-content: center; flex: none;
    width: var(--mdc-icon-size); height: var(--mdc-icon-size); line-height: 0;
  }
  .qa ha-icon, .qa ha-state-icon, .hbtn ha-icon {
    display: flex; align-items: center; justify-content: center; line-height: 0;
  }

  /* Kompakt: Akku/Ladeinfo links, runde Icon-Tasten rechts */
  .c-val {
    flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: var(--ha-font-size-s, 13px); color: var(--secondary-text-color);
  }
  .c-val b:first-child { font-size: var(--ha-font-size-l, 16px); }
  /* Nur ganze Tasten: was nicht in die Zeile passt, rutscht in eine unsichtbare zweite Zeile */
  ha-card.st-compact .acts {
    display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; margin-left: auto;
    height: 36px; overflow: hidden; max-width: 65%;
  }
  .qa {
    width: 36px; height: 36px; flex: none; border: none; margin: 0; padding: 0; cursor: pointer;
    border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 22px;
    color: var(--primary-text-color); background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    transition: background .2s, color .2s, transform .15s;
    -webkit-tap-highlight-color: transparent; user-select: none;
  }
  .qa ha-icon, .qa ha-state-icon { display: flex; }

  /* Zustände und Hover wie in HA */
  .feat.on, .qa.on { color: var(--moon-color); background: color-mix(in srgb, var(--moon-color) 18%, transparent); }
  .feat.warn, .qa.warn { color: var(--warning-color, #ffa600); background: color-mix(in srgb, var(--warning-color, #ffa600) 18%, transparent); }
  @media (hover: hover) {
    .feat:hover, .qa:hover { background: color-mix(in srgb, var(--primary-text-color) 12%, transparent); }
    .feat.on:hover, .qa.on:hover { background: color-mix(in srgb, var(--moon-color) 28%, transparent); }
    .feat.warn:hover, .qa.warn:hover { background: color-mix(in srgb, var(--warning-color, #ffa600) 28%, transparent); }
  }
  .feat:active, .qa:active { transform: scale(.96); }
  .feat:focus-visible, .qa:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  /* Stil „Kacheln“: Raster und Kacheln aus TILE_STYLE (gleich wie Geräte-Karte) */
  ha-card.st-full .acts.moon-tiles { align-content: stretch; }
${TILE_STYLE}
`;

/* ---------------- Editor ---------------- */

class HaMoonVehicleCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      buttons: {
        title: "Schnellaktionen",
        subTitle: "Schnellaktion bearbeiten",
        addLabel: "Schnellaktion hinzufügen (z.B. Wächter, Kofferraum, Entfrosten)",
        newItem: (entity) => ({ entity }),
        labels: {
          entity: "Entität",
          name: "Name (leer = Name der Entität)",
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
      charging_color: "Farbe beim Laden (übersteuert alle anderen)",
      charge_end_entity: "Ladeende (Zeit oder Restdauer)",
      plugged_entity: "Ladekabel angeschlossen",
      style: "Stil",
      lock_entity: "Schloss (Taste oben rechts)",
      show_summary: "Schnellaktionen anzeigen",
      summary_columns: "Schnellaktionen nebeneinander",
      summary_style: "Stil der Schnellaktionen",
      location_entity: "Standort (Untertitel)",
      temperature_entity: "Innentemperatur (Untertitel)",
      odometer_entity: "Kilometerstand",
      show_progress: "Ladestand-Balken anzeigen",
      last_known: "Letzte bekannte Werte statt „unbekannt“",
    };
  }

  get _helpers() {
    return {
      charging_entity:
        "Sensor mit Ladestatus (z.B. charging, complete, disconnected) oder binärer Sensor. Leer = Ladeleistung > 0.",
      plugged_entity: "Leer = aus dem Ladestatus (alles ausser „disconnected“ gilt als angeschlossen).",
      lock_entity: "Die Taste öffnet die Detailansicht – entriegelt wird dort bewusst.",
      summary_columns: "Nur Stil „Vollständig“. Weitere Schnellaktionen rutschen in die nächste Zeile.",
      summary_style: "Nur Stil „Vollständig“. Schlicht: Tasten mit Namen. Kacheln: Icon, Name und Zustand, leicht schattiert.",
      style: "Vollständig: Reichweite gross, Tasten mit Namen (3 Zeilen). Kompakt: alles in 2 Zeilen, Tasten nur mit Icon.",
      show_summary: "Tippen = schalten bzw. drücken, Gedrückthalten = Detailansicht.",
      temperature_entity: "Leer = aktuelle Temperatur einer Klimaanlage in den Schnellaktionen.",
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
        name: "style",
        selector: {
          select: {
            mode: "box",
            options: [
              { value: "full", label: "Vollständig" },
              { value: "compact", label: "Kompakt" },
            ],
          },
        },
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
        title: "Weitere Werte",
        icon: "mdi:car-info",
        schema: [
          { name: "location_entity", selector: ent(["device_tracker", "sensor", "person"]) },
          { name: "temperature_entity", selector: ent("sensor") },
          { name: "odometer_entity", selector: ent("sensor") },
          { name: "lock_entity", selector: ent("lock") },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Schnellaktionen",
        icon: "mdi:gesture-tap-button",
        schema: [
          { name: "show_summary", selector: { boolean: {} } },
          ...summaryStyleSchema(),
        ],
      },
      { type: "moon_list", name: "buttons" },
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
              { name: "charging_color", selector: { ui_color: { default_color: "green" } } },
              { name: "show_progress", selector: { boolean: {} } },
              { name: "animate", selector: { boolean: {} } },
              { name: "last_known", selector: { boolean: {} } },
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
  description: "Fahrzeug mit Reichweite, Akku/Tank, Laden, Schloss und Schnellaktionen",
  preview: true,
});

console.info(`%c HA-MOON-VEHICLE-CARD %c v${VERSION} `, "background:#4caf50;color:#fff", "");
}

/* ======== ha-moon-entities-card ======== */
{
/**
 * HA Moon Entities Card
 * Liste im Stil der Geräte-Karte: farbiges Icon (36px), Name und Wert, darunter Zusatzwert und feine Skala –
 * oder ein Schalter. Farbe, Icon und Skala ergeben sich aus der device_class, pro Zeile überschreibbar.
 *
 * type: custom:ha-moon-entities-card
 * title: Wohnzimmer                 # optional, ohne Titel nur die Zeilen
 * entities:
 *   - light.kueche
 *   - entity: sensor.wohnzimmer_temperatur
 *     name: Klima Wohnzimmer
 *     value2_entity: sensor.wohnzimmer_feuchtigkeit   # Zusatzwert unter dem Namen (andere Entität …)
 *     value2_name: Feuchte                            # optionaler Text davor
 *     min: 0                                          # Skala (leer = nach device_class)
 *     max: 40
 *     thresholds:                                     # Farbe nach Wert: ab 0 grün, ab 10 orange, ab 20 rot
 *       - { value: 0, color: green }
 *       - { value: 10, color: orange }
 *       - { value: 20, color: red }
 *   - entity: climate.wohnzimmer
 *     attribute: current_temperature                  # … oder Attribute derselben Entität
 *     value2_attribute: current_humidity
 *     secondary_info: none                            # last-changed | last-updated | state | none
 * show_bars: true                                     # Skalen anzeigen
 * show_updated: true                                  # „vor 2 Min.“ rechts im Kopf
 */


const DEFAULTS = {
  color: "orange",
  show_toggle: true,
  show_bars: true,
  show_updated: true,
  secondary_info: "none",
  tap_action: { action: "none" },
};

const STRINGS = {
  de: { default_title: "Entitäten", unavailable: "Nicht verfügbar", unknown: "Unbekannt", no_entities: "Keine Entitäten gewählt" },
  en: { default_title: "Entities", unavailable: "Unavailable", unknown: "Unknown", no_entities: "No entities selected" },
};

// Mit Schalter (wie in HA): ein/aus per Toggle
const TOGGLE_DOMAINS = new Set(["light", "switch", "input_boolean", "fan", "automation", "siren", "humidifier", "remote"]);
// Zustände, die als „inaktiv“ gelten (graues Icon)
const OFF_STATES = new Set([
  "off", "closed", "locked", "unavailable", "unknown", "idle", "standby", "not_home", "paused", "docked",
  "disarmed", "none", "", "false",
]);
// Domains, deren Zustand „aktiv“ sein kann (Sensoren mit Messwert bleiben grau, wie in HA)
const STATEFUL = new Set([
  "light", "switch", "input_boolean", "fan", "automation", "cover", "lock", "binary_sensor", "climate",
  "media_player", "vacuum", "siren", "humidifier", "remote", "valve", "water_heater", "alarm_control_panel",
  "device_tracker", "person", "script",
]);
const TICK_MS = 30 * 1000;
const ROW_H = 54; // typische Zeilenhöhe (Name, Zusatz, Skala) für die Startgrösse
const THRESHOLD_FIELDS = 3;
// Farbe und Skala nach device_class (Skala: [min, max])
const CLASS_STYLE = {
  temperature: ["orange", -10, 40], humidity: ["cyan", 0, 100], moisture: ["cyan", 0, 100],
  pressure: ["red", 900, 1060], atmospheric_pressure: ["red", 900, 1060], wind_speed: ["teal", 0, 60],
  illuminance: ["amber", 0, 1000], irradiance: ["amber", 0, 1000], battery: ["green", 0, 100],
  power: ["amber", 0, 5000], energy: ["amber"], precipitation: ["blue", 0, 20],
  precipitation_intensity: ["blue", 0, 20], carbon_dioxide: ["light-green", 400, 2000],
  pm25: ["light-green", 0, 100], pm10: ["light-green", 0, 150], volatile_organic_compounds: ["light-green", 0, 1000],
  aqi: ["light-green", 0, 200], sound_pressure: ["purple", 30, 100], voltage: ["indigo"], current: ["indigo"],
  signal_strength: ["blue-grey", -100, -30], distance: ["blue-grey"], speed: ["teal", 0, 60],
  gas: ["deep-orange"], water: ["blue"], uv_index: ["light-green", 0, 11],
};
// Farbe nach Domain für schaltbare/zustandsbehaftete Entitäten (aktiv)
const DOMAIN_COLOR = { light: "amber", fan: "cyan", climate: "deep-orange", lock: "green", media_player: "indigo", vacuum: "teal" };
// Ersatz-Übersetzungen, falls HA keine liefert (formatEntityState fehlt)
const RAW_TEXT = {
  de: {
    on: "An", off: "Aus", open: "Offen", closed: "Geschlossen", opening: "Öffnet", closing: "Schliesst",
    locked: "Verriegelt", unlocked: "Entriegelt", home: "Zuhause", not_home: "Abwesend", idle: "Untätig",
    playing: "Spielt", paused: "Pausiert", heat: "Heizen", cool: "Kühlen", heat_cool: "Auto", auto: "Auto",
    unknown: "Unbekannt", "motion:on": "Erkannt", "motion:off": "Frei", "occupancy:on": "Erkannt", "occupancy:off": "Frei",
    "presence:on": "Zuhause", "presence:off": "Abwesend", "door:on": "Offen", "door:off": "Geschlossen",
    "window:on": "Offen", "window:off": "Geschlossen", "opening:on": "Offen", "opening:off": "Geschlossen",
    "moisture:on": "Nass", "moisture:off": "Trocken", "smoke:on": "Erkannt", "smoke:off": "Frei",
  },
  en: {
    on: "On", off: "Off", open: "Open", closed: "Closed", locked: "Locked", unlocked: "Unlocked", home: "Home",
    not_home: "Away", unknown: "Unknown", "motion:on": "Detected", "motion:off": "Clear", "occupancy:on": "Detected",
    "occupancy:off": "Clear", "door:on": "Open", "door:off": "Closed", "window:on": "Open", "window:off": "Closed",
  },
};
// Einheiten bekannter Attribute (Ersatz, falls HA sie nicht formatiert)
const ATTR_UNIT = [[/temperature$/, "°C"], [/humidity$/, "%"], [/battery(_level)?$/, "%"], [/brightness_pct$/, "%"]];

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const rowOf = (e) => (typeof e === "string" ? { entity: e } : e || {});

class HaMoonEntitiesCard extends MoonCardBase {
  constructor() {
    super();
    this._sizeByContent = true;
    this._compactBelow = 300;
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _rows() {
    return (this._config?.entities || []).map(rowOf).filter((r) => r.entity);
  }
  get _entity() {
    return this._rows[0]?.entity;
  }
  get _fallbackIcon() {
    return ICONS.devices;
  }
  get _showHead() {
    return !!this._config?.title || this._config?.show_head === true;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-entities-card-editor");
  }

  static getStubConfig(hass) {
    const ids = Object.keys(hass?.states || {});
    const pick = (d) => ids.find((id) => id.startsWith(d + "."));
    return { entities: ["light", "switch", "sensor", "binary_sensor"].map(pick).filter(Boolean) };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    if (config.entities && !Array.isArray(config.entities)) throw new Error("entities muss eine Liste sein");
    this._config = { ...DEFAULTS, ...config };
    this._rowSig = null;
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!old || this._watched.some((e) => old.states[e] !== hass.states[e])) this._render();
  }

  connectedCallback() {
    super.connectedCallback();
    // Relative Zeitangaben („vor 2 Std.“) aktuell halten
    this._timer = setInterval(() => this._render(), TICK_MS);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._timer);
  }

  get _watched() {
    return this._rows.flatMap((r) => [r.entity, r.value2_entity]).filter(Boolean);
  }

  // Höhe nach Inhalt (Zeilen à 46px), am Raster ausgerichtet
  getCardSize() {
    return Math.max(1, Math.ceil(((this._showHead ? 56 : 4) + this._rows.length * ROW_H + 12) / 64));
  }

  getGridOptions() {
    return { columns: 6, rows: this._gridRows(this.getCardSize()), min_columns: 3, min_rows: 1 };
  }

  /* ---------------- Formatierung ---------------- */

  _name(r) {
    if (r.name) return r.name;
    const st = this._hass.states[r.entity];
    if (!st) return r.entity;
    try {
      if (typeof this._hass.formatEntityName === "function") {
        const n = this._hass.formatEntityName(st, undefined);
        if (n) return n;
      }
    } catch (e) {
      /* ältere HA-Versionen */
    }
    return st.attributes?.friendly_name || r.entity;
  }

  _stateText(st) {
    if (!st) return "";
    try {
      if (this._hass.formatEntityState) {
        const s = this._hass.formatEntityState(st);
        if (s != null) return s;
      }
    } catch (e) {
      /* ältere HA-Versionen */
    }
    const v = parseFloat(st.state);
    const u = st.attributes?.unit_of_measurement;
    if (Number.isFinite(v) && String(v) === String(Number(st.state))) return `${this._fmt(v, String(st.state).split(".")[1]?.length || 0)}${u ? ` ${u}` : ""}`;
    if (u) return `${st.state} ${u}`;
    const raw = RAW_TEXT[this._lang] || RAW_TEXT.en;
    const s = String(st.state).toLowerCase();
    return raw[`${st.attributes?.device_class}:${s}`] || raw[s] || st.state;
  }

  _attrText(st, attr) {
    if (!st || st.attributes?.[attr] == null) return "";
    try {
      if (this._hass.formatEntityAttributeValue) return this._hass.formatEntityAttributeValue(st, attr);
    } catch (e) {
      /* ältere HA-Versionen */
    }
    const v = st.attributes[attr];
    if (typeof v !== "number") return String(v);
    const unit = ATTR_UNIT.find(([re]) => re.test(attr))?.[1];
    return `${this._fmt(v, Number.isInteger(v) ? 0 : 1)}${unit ? ` ${unit}` : ""}`;
  }

  /** Wert als HTML mit kleiner Einheit (wie in den anderen Karten) */
  _valueHtml(text) {
    const m = String(text).match(/^(-?[\d'’.,\s]*\d)\s*([^\d].{0,11})$/);
    return m ? `${esc(m[1].trim())} <span class="unit">${esc(m[2])}</span>` : esc(text);
  }

  _relTime(iso) {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return "";
    const sec = Math.round((t - Date.now()) / 1000);
    const abs = Math.abs(sec);
    const [v, unit] =
      abs < 45 ? [sec, "second"] : abs < 2700 ? [Math.round(sec / 60), "minute"] : abs < 79200 ? [Math.round(sec / 3600), "hour"]
        : abs < 2592000 ? [Math.round(sec / 86400), "day"] : [Math.round(sec / 2592000), "month"];
    try {
      return new Intl.RelativeTimeFormat(this._locale, { numeric: "auto", style: "short" }).format(v, unit);
    } catch (e) {
      return "";
    }
  }

  /** Farbe, Skala-Min, Skala-Max einer Zeile */
  _classStyle(r, st) {
    const dc = st?.attributes?.device_class;
    const unit = st?.attributes?.unit_of_measurement;
    let cs = CLASS_STYLE[dc];
    if (!cs && /uv/i.test(`${r.entity} ${unit || ""}`)) cs = CLASS_STYLE.uv_index;
    if (!cs && /dew|taupunkt/i.test(r.entity)) cs = ["blue", -10, 30];
    if (!cs && unit === "%") cs = [null, 0, 100];
    const domain = r.entity.split(".")[0];
    const color = r.color || cs?.[0] || DOMAIN_COLOR[domain] || null;
    const min = r.min ?? (r.attribute ? (/humidity|battery/.test(r.attribute) ? 0 : /temperature/.test(r.attribute) ? -10 : null) : cs?.[1]);
    const max = r.max ?? (r.attribute ? (/humidity|battery/.test(r.attribute) ? 100 : /temperature/.test(r.attribute) ? 40 : null) : cs?.[2]);
    return { color, min: min ?? null, max: max ?? null };
  }

  /** Schwellwerte: YAML-Liste `thresholds` oder Editor-Felder threshold_1..3 / threshold_1_color..3 */
  _thresholds(r) {
    const list = Array.isArray(r.thresholds) ? r.thresholds.map((t) => ({ value: Number(t?.value), color: t?.color })) : [];
    for (let i = 1; i <= THRESHOLD_FIELDS; i++) {
      if (r[`threshold_${i}`] != null && r[`threshold_${i}`] !== "" && r[`threshold_${i}_color`]) {
        list.push({ value: Number(r[`threshold_${i}`]), color: r[`threshold_${i}_color`] });
      }
    }
    return list.filter((t) => Number.isFinite(t.value) && t.color).sort((a, b) => a.value - b.value);
  }

  /** Farbe des höchsten erreichten Schwellwerts (Wert ≥ Schwelle), sonst null */
  _thresholdColor(r, num) {
    if (!Number.isFinite(num)) return null;
    let color = null;
    for (const t of this._thresholds(r)) if (num >= t.value) color = t.color;
    return color;
  }

  _isActive(r, st) {
    if (!st) return false;
    const domain = r.entity.split(".")[0];
    if (!STATEFUL.has(domain)) return false;
    return !OFF_STATES.has(String(st.state).toLowerCase());
  }

  /* ---------------- Darstellung ---------------- */

  _render() {
    if (!this._config) return;
    const created = this._ensureCard(STYLE, `${HEADER_HTML}<div class="rows"></div>`);
    const root = this.shadowRoot;
    if (created) this._attachRows(root.querySelector(".rows"));
    this._applyCommon();
    const card = root.querySelector("ha-card");
    card.classList.toggle("no-head", !this._showHead);
    if (!this._hass) return;
    const t = this._t;
    root.querySelector(".subtitle").textContent = this._config.subtitle || "";
    const list = root.querySelector(".rows");
    const rows = this._rows;
    // Rechts im Kopf: letzte Änderung aller Zeilen
    const endEl = root.querySelector(".header-end");
    const latest = Math.max(...rows.map((r) => Date.parse(this._hass.states[r.entity]?.last_changed) || 0), 0);
    const upd = this._config.show_updated !== false && latest ? this._relTime(new Date(latest).toISOString()) : "";
    endEl.innerHTML = upd ? `<ha-icon icon="mdi:clock-outline"></ha-icon><span>${esc(upd)}</span>` : "";
    endEl.classList.toggle("upd", !!upd);

    // Zeilen nur bei geänderter Konfiguration neu aufbauen
    const sig = JSON.stringify(rows);
    if (this._rowSig !== sig) {
      this._rowSig = sig;
      list.innerHTML = rows.length
        ? rows
            .map(
              (r, i) => `
          <div class="row" data-i="${i}" tabindex="0">
            <div class="r-icon"></div>
            <div class="main">
              <div class="line1"><span class="r-name"></span><span class="r-end"></span></div>
              <div class="r-sec"></div>
              <div class="r-bar"><i></i></div>
            </div>
            <div class="r-side"></div>
          </div>`
            )
            .join("")
        : `<div class="empty">${esc(t.no_entities)}</div>`;
    }

    rows.forEach((r, i) => {
      const el = list.children[i];
      if (!el) return;
      const h = this._hass;
      const st = h.states[r.entity];
      const domain = r.entity.split(".")[0];
      const unavailable = !st || st.state === "unavailable";
      const active = this._isActive(r, st);
      el.classList.toggle("unavailable", unavailable);
      el.classList.toggle("active", active);
      const cs = this._classStyle(r, st);
      const stateful = STATEFUL.has(domain);
      const numVal = parseFloat(r.attribute ? st?.attributes?.[r.attribute] : st?.state);
      const thColor = unavailable ? null : this._thresholdColor(r, numVal);
      const rowColor = thColor || cs.color;
      el.style.setProperty("--row-color", rowColor ? cssColor(rowColor) : "var(--moon-color)");
      el.classList.toggle("th", !!thColor);
      // Messwerte immer farbig, Schaltbares nur wenn aktiv (wie in HA)
      el.classList.toggle("tinted", !unavailable && (stateful ? active : true));

      // Icon wie in HA (ha-state-icon), sonst eigenes Icon
      const ic = el.querySelector(".r-icon");
      if (st && customElements.get("ha-state-icon")) {
        let si = ic.querySelector("ha-state-icon");
        if (!si) {
          si = document.createElement("ha-state-icon");
          ic.replaceChildren(si);
        }
        si.hass = h;
        si.stateObj = st;
        si.icon = r.icon || undefined;
      } else {
        const icon = r.icon || st?.attributes?.icon || "mdi:help-circle-outline";
        if (ic.dataset.icon !== icon) {
          ic.dataset.icon = icon;
          ic.innerHTML = `<ha-icon icon="${esc(icon)}"></ha-icon>`;
        }
      }

      el.querySelector(".r-name").textContent = this._name(r);
      // Zusatz unter dem Namen: zweiter Wert und/oder zweite Zeile, z.B. „gefühlt 3.0 °C“
      const mode = r.secondary_info || this._config.secondary_info;
      const parts = [];
      if (unavailable) parts.push(t.unavailable);
      else {
        const st2 = r.value2_entity ? h.states[r.value2_entity] : r.value2_attribute ? st : null;
        const v2 = st2 ? (r.value2_attribute ? this._attrText(st2, r.value2_attribute) : this._stateText(st2)) : "";
        if (v2) parts.push([r.value2_name, v2].filter(Boolean).join(" "));
        if (mode === "last-changed") parts.push(this._relTime(st.last_changed));
        else if (mode === "last-updated") parts.push(this._relTime(st.last_updated));
        else if (mode === "state") parts.push(this._stateText(st));
        else if (mode === "entity-id") parts.push(r.entity);
      }
      const sec = parts.filter(Boolean).join(" · ");
      const secEl = el.querySelector(".r-sec");
      secEl.textContent = sec;
      secEl.hidden = !sec;

      // Rechts: Schalter, sonst ein oder zwei Werte; nicht verfügbar: Pfeil zur Detailansicht
      const end = el.querySelector(".r-end");
      const toggle = !unavailable && TOGGLE_DOMAINS.has(domain) && (r.show_toggle ?? this._config.show_toggle) !== false && !r.attribute;
      let html;
      if (unavailable) {
        html = `<ha-icon class="chev" icon="mdi:chevron-right"></ha-icon>`;
      } else if (toggle) {
        const on = st.state === "on";
        html = `<button class="tg${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="${esc(this._name(r))}"><span></span></button>`;
      } else {
        const v1 = r.attribute ? this._attrText(st, r.attribute) : this._stateText(st);
        html = `<span class="val">${this._valueHtml(v1)}</span>`;
      }

      // Skala: nur bei Zahlen mit bekanntem Bereich; sonst bleibt der Platz frei (Werte bleiben bündig)
      const bar = el.querySelector(".r-bar");
      const num = parseFloat(r.attribute ? st?.attributes?.[r.attribute] : st?.state);
      const showBar =
        this._config.show_bars !== false && r.show_bar !== false && !unavailable && !toggle &&
        Number.isFinite(num) && cs.min != null && cs.max != null && Number(cs.max) > Number(cs.min);
      bar.classList.toggle("on", showBar);
      bar.classList.toggle("none", this._config.show_bars === false);
      if (showBar) {
        const pct = Math.max(0, Math.min(1, (num - cs.min) / (cs.max - cs.min)));
        bar.firstElementChild.style.width = `${Math.max(pct * 100, pct > 0 ? 4 : 0)}%`;
      }
      // Wert neben dem Namen; Schalter und Pfeil rechts mittig in der Zeile
      const side = el.querySelector(".r-side");
      const inSide = unavailable || toggle;
      const endHtml = inSide ? "" : html;
      const sideHtml = inSide ? html : "";
      if (end.dataset.sig !== endHtml) {
        end.dataset.sig = endHtml;
        end.innerHTML = endHtml;
      }
      if (side.dataset.sig !== sideHtml) {
        side.dataset.sig = sideHtml;
        side.innerHTML = sideHtml;
      }
      side.hidden = !inSide;
      // Text-Zustände (z.B. „Offen“) in der Farbe, Messwerte nicht
      end.classList.toggle("text-active", !!thColor || (active && !toggle && !r.attribute && !/^-?[\d]/.test(st?.state ?? "")));
    });
  }

  /** Zeile antippen: eigene Aktion oder Detailansicht; Schalter: ein/aus */
  _attachRows(list) {
    let timer = null;
    let held = false;
    const rowEl = (ev) => ev.composedPath().find((n) => n.classList?.contains("row"));
    const rowCfg = (el) => this._rows[Number(el.dataset.i)];
    const fire = (r, action) => {
      const key = `${action}_action`;
      const cfg = r[key] || (action === "tap" ? { action: "more-info" } : null);
      if (!cfg || cfg.action === "none") return;
      this.dispatchEvent(
        new CustomEvent("hass-action", {
          bubbles: true,
          composed: true,
          detail: { config: { entity: r.entity, [key]: cfg }, action },
        })
      );
    };
    list.addEventListener("pointerdown", (ev) => {
      const el = rowEl(ev);
      if (!el || ev.composedPath().some((n) => n.classList?.contains("tg"))) return;
      ev.stopPropagation();
      held = false;
      clearTimeout(timer);
      const r = rowCfg(el);
      timer = setTimeout(() => {
        held = true;
        fire(r, r.hold_action ? "hold" : "tap");
      }, 500);
    });
    const cancel = () => clearTimeout(timer);
    list.addEventListener("pointerup", cancel);
    list.addEventListener("pointerleave", cancel);
    list.addEventListener("pointercancel", cancel);
    list.addEventListener("click", (ev) => {
      const el = rowEl(ev);
      if (!el) return;
      ev.stopPropagation();
      clearTimeout(timer);
      if (held) return void (held = false);
      const r = rowCfg(el);
      if (ev.composedPath().some((n) => n.classList?.contains("tg"))) {
        this._hass?.callService("homeassistant", "toggle", { entity_id: r.entity });
        return;
      }
      fire(r, "tap");
    });
    list.addEventListener("keydown", (ev) => {
      const el = rowEl(ev);
      if (!el || (ev.key !== "Enter" && ev.key !== " ")) return;
      ev.preventDefault();
      fire(rowCfg(el), "tap");
    });
  }
}

const STYLE = `
  /* Ruhige Liste: Zeilen à 46px mit Trennlinie, Icon 28px, Skala und Wert rechts bündig */
  ha-card.no-head .header { display: none; }
  ha-card.no-head { padding-top: 4px; }
  .header-end.upd {
    margin-left: auto; display: flex; align-items: center; gap: 4px; flex: none;
    font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); --mdc-icon-size: 14px;
  }
  .header-end ha-icon { display: flex; align-items: center; justify-content: center; line-height: 0; }
  /* Übriger Platz der Rasterzelle verteilt sich auf die Zeilen – kein Leerraum unten */
  .rows { display: flex; flex-direction: column; margin-top: 4px; flex: 1 0 auto; }
  ha-card.no-head .rows { margin-top: 0; }
  /* Zeile wie in der Geräte-Karte: schlichte Trennlinie, beim Überfahren nur das Icon (wie in HA) */
  .row {
    flex: 1 0 auto; display: flex; align-items: center; gap: 12px; padding: 7px 0; min-width: 0;
    border-radius: 6px; cursor: pointer; outline: none;
    -webkit-tap-highlight-color: transparent; transition: opacity .3s;
  }
  /* Haarlinie, eingerückt ab dem Text (Icon 36px + Abstand 12px), sehr hell */
  .row { position: relative; }
  .row + .row::before {
    content: ""; position: absolute; top: 0; left: 48px; right: 0; height: 1px; pointer-events: none;
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
  }
  @media (hover: hover) { .rows .row:hover .r-icon { background: color-mix(in srgb, currentColor 32%, transparent); } }
  .row:focus-visible { box-shadow: 0 0 0 2px var(--primary-color); }
  .r-icon {
    width: 36px; height: 36px; flex: none; display: flex; align-items: center; justify-content: center;
    border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    --mdc-icon-size: 20px; color: var(--secondary-text-color);
    background: color-mix(in srgb, var(--secondary-text-color) 12%, transparent);
    transition: background .2s, color .2s;
  }
  /* Icon exakt mittig (ha-icon sitzt sonst auf einer Grundlinie und rutscht nach oben) */
  .r-icon ha-icon, .r-icon ha-state-icon {
    display: flex; align-items: center; justify-content: center; flex: none;
    width: var(--mdc-icon-size); height: var(--mdc-icon-size); line-height: 0;
  }
  .row.tinted .r-icon { color: var(--row-color); background: color-mix(in srgb, var(--row-color) 20%, transparent); }
  .main { flex: 1; min-width: 0; }
  .line1 { display: flex; align-items: baseline; gap: 8px; }
  .r-name {
    flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500); color: var(--primary-text-color);
  }
  .r-end { flex: none; max-width: 55%; display: flex; }
  .r-end:empty { display: none; }
  .r-sec {
    font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); line-height: 1.3;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .r-sec[hidden] { display: none; }
  /* Feine Skala über die ganze Breite (wie der Leistungsbalken der Geräte) */
  .r-bar {
    display: none; height: 4px; margin-top: 5px; border-radius: 2px; overflow: hidden;
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
  }
  .r-bar.on { display: block; }
  .r-bar i { display: block; height: 100%; width: 0; border-radius: 2px; background: var(--row-color); transition: width .7s cubic-bezier(.2, .8, .2, 1); }
  .r-side { flex: none; display: flex; align-items: center; }
  .r-side[hidden] { display: none; }
  .val {
    display: flex; align-items: baseline; gap: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-bold, 600);
    color: var(--primary-text-color); font-variant-numeric: tabular-nums;
  }
  .val .unit { font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-normal, 400); color: var(--secondary-text-color); }
  .r-end.text-active .val { color: var(--row-color); }
  .chev { --mdc-icon-size: 20px; display: flex; align-items: center; line-height: 0; color: var(--secondary-text-color); }
  .row.unavailable { opacity: .5; }

  /* Schalter wie in HA */
  .tg {
    position: relative; width: 36px; height: 20px; flex: none; border: none; padding: 0; margin: 0 2px; cursor: pointer;
    border-radius: 10px; background: color-mix(in srgb, var(--primary-text-color) 22%, transparent);
    transition: background .2s;
  }
  .tg > span {
    position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%;
    background: var(--card-background-color, #fff); box-shadow: 0 1px 2px rgba(0,0,0,.25);
    transition: transform .2s;
  }
  .tg.on { background: var(--row-color); }
  .tg.on > span { transform: translateX(16px); }
  .tg:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .empty { height: 48px; display: flex; align-items: center; color: var(--secondary-text-color); font-size: 14px; }
`;

/* ---------------- Editor ---------------- */

class HaMoonEntitiesCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      entities: {
        title: "Entitäten",
        subTitle: "Zeile bearbeiten",
        addLabel: "Entität hinzufügen",
        newItem: (entity) => ({ entity }),
        swatch: (item) => (item.color ? cssColor(item.color) : cssColor(this._config.color || DEFAULTS.color)),
        labels: {
          entity: "Entität",
          name: "Name (leer = Name der Entität)",
          icon: "Icon (leer = Icon der Entität)",
          color: "Farbe (leer = nach Sensorart)",
          attribute: "Wert aus Attribut (leer = Zustand)",
          value2_entity: "Zusatzwert: Entität",
          value2_attribute: "Zusatzwert: Attribut",
          value2_name: "Zusatzwert: Text davor (z.B. gefühlt)",
          secondary_info: "Zusatz unter dem Namen",
          show_bar: "Skala anzeigen",
          threshold_1: "Ab Wert", threshold_1_color: "Farbe",
          threshold_2: "Ab Wert", threshold_2_color: "Farbe",
          threshold_3: "Ab Wert", threshold_3_color: "Farbe",
          min: "Skala von (leer = nach Sensorart)",
          max: "Skala bis",
          show_toggle: "Schalter anzeigen",
          tap_action: "Aktion beim Antippen (leer = Detailansicht)",
          hold_action: "Aktion beim Gedrückthalten",
        },
        itemSchema: (item) => [
          { name: "entity", required: true, selector: { entity: {} } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "name", selector: { text: {} } },
              { name: "icon", selector: { icon: {} } },
              { name: "color", selector: { ui_color: {} } },
              {
                name: "secondary_info",
                selector: {
                  select: {
                    mode: "dropdown",
                    options: [
                      { value: "last-changed", label: "Letzte Änderung" },
                      { value: "last-updated", label: "Letzte Aktualisierung" },
                      { value: "state", label: "Zustand" },
                      { value: "entity-id", label: "Entitäts-ID" },
                      { value: "none", label: "Keine" },
                    ],
                  },
                },
              },
            ],
          },
          { name: "attribute", selector: { attribute: { entity_id: item.entity } } },
          {
            type: "expandable",
            name: "",
            title: "Zusatzwert unter dem Namen (z.B. gefühlt, Windrichtung)",
            icon: "mdi:numeric-2-box-outline",
            schema: [
              { name: "value2_entity", selector: { entity: {} } },
              { name: "value2_attribute", selector: { attribute: { entity_id: item.value2_entity || item.entity } } },
              { name: "value2_name", selector: { text: {} } },
            ],
          },
          {
            type: "expandable",
            name: "",
            title: "Skala",
            icon: "mdi:ruler",
            schema: [
              { name: "show_bar", selector: { boolean: {} } },
              {
                type: "grid",
                name: "",
                schema: [
                  { name: "min", selector: { number: { mode: "box", step: "any" } } },
                  { name: "max", selector: { number: { mode: "box", step: "any" } } },
                ],
              },
            ],
          },
          {
            type: "expandable",
            name: "",
            title: "Schwellwerte (Farbe nach Wert)",
            icon: "mdi:palette-swatch-variant",
            schema: [1, 2, 3].map((i) => ({
              type: "grid",
              name: "",
              schema: [
                { name: `threshold_${i}`, selector: { number: { mode: "box", step: "any" } } },
                { name: `threshold_${i}_color`, selector: { ui_color: {} } },
              ],
            })),
          },
          ...(TOGGLE_DOMAINS.has(String(item.entity).split(".")[0]) ? [{ name: "show_toggle", selector: { boolean: {} } }] : []),
          { name: "tap_action", selector: { ui_action: { default_action: "more-info" } } },
          { name: "hold_action", selector: { ui_action: { default_action: "none" } } },
        ],
      },
    };
  }

  get _defaults() {
    return { color: DEFAULTS.color, show_toggle: true, show_bars: true, show_updated: true, secondary_info: "none" };
  }

  get _labels() {
    return {
      title: "Titel (leer = ohne Kopfzeile)",
      subtitle: "Untertitel",
      icon: "Icon",
      color: "Farbe (aktive Entitäten)",
      show_toggle: "Schalter anzeigen (Licht, Schalter …)",
      secondary_info: "Zusatz unter dem Namen (Standard)",
      show_bars: "Skalen anzeigen",
      show_updated: "Letzte Änderung im Kopf",
    };
  }

  _schema() {
    return [
      {
        type: "grid",
        name: "",
        schema: [
          { name: "title", selector: { text: {} } },
          { name: "subtitle", selector: { text: {} } },
        ],
      },
      { type: "moon_list", name: "entities" },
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
              { name: "color", selector: { ui_color: { default_color: DEFAULTS.color } } },
              {
                name: "secondary_info",
                selector: {
                  select: {
                    mode: "dropdown",
                    options: [
                      { value: "last-changed", label: "Letzte Änderung" },
                      { value: "last-updated", label: "Letzte Aktualisierung" },
                      { value: "state", label: "Zustand" },
                      { value: "none", label: "Keine" },
                    ],
                  },
                },
              },
              { name: "show_toggle", selector: { boolean: {} } },
              { name: "show_bars", selector: { boolean: {} } },
              { name: "show_updated", selector: { boolean: {} } },
            ],
          },
        ],
      },
    ];
  }
}

customElements.define("ha-moon-entities-card", HaMoonEntitiesCard);
customElements.define("ha-moon-entities-card-editor", HaMoonEntitiesCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-entities-card",
  name: "Moon Entities (Entitäten)",
  description: "Ruhige Liste mit farbigen Icons, Skala und Wert oder Schalter – ideal für viele Messwerte",
  preview: true,
});

console.info(`%c HA-MOON-ENTITIES-CARD %c v${VERSION} `, "background:#ff9800;color:#000", "");
}

/* ======== ha-moon-temperature-card ======== */
{
/**
 * HA Moon Temperature Card
 * Raumklima als ruhige Liste im Stil der Entities-Karte: Icon nach Temperatur eingefärbt, Name,
 * darunter Tagesbereich (Min–Max) mit feinem Balken oder ein Status; rechts Temperatur und Luftfeuchte.
 * Ab einer Schwelle erscheint ein Badge mit Ausrufezeichen am Icon.
 *
 * type: custom:ha-moon-temperature-card
 * title: Innen
 * entities:
 *   - entity: sensor.wohnzimmer_temperatur
 *     humidity: sensor.wohnzimmer_feuchte     # optional
 *     name: Wohnzimmer                        # leer = Bereich, sonst Name der Entität
 *     icon: mdi:sofa                          # leer = Icon des Bereichs
 *     humidity_alert: 65                      # pro Raum überschreibbar
 * color_thresholds:                           # Icon-Farbe ab Temperatur
 *   - { value: 18, color: teal }
 *   - { value: 20, color: green }
 * humidity_alert: 60                          # Badge „!“ ab 60 % (leer = aus)
 * temperature_alert: 25                       # Badge „!“ ab 25 °C (optional)
 * temperature_low_alert: 16                   # Badge „!“ unter 16 °C (optional)
 * show_header: true                          # Titel/Kopfzeile ausblenden: false
 * row_style: icon                            # stripe = Farbstreifen statt Icon (schmale Karten)
 * show_range: true                            # Min–Max seit Mitternacht (aus dem Verlauf)
 */


// Standard-Schwellen: Farbe gilt ab dem Wert (wie die Schwellwerte der Entities-Karte)
const DEFAULT_THRESHOLDS = [
  { value: -100, color: "blue" },
  { value: 18, color: "teal" },
  { value: 20, color: "green" },
  { value: 23, color: "orange" },
  { value: 25, color: "red" },
];
const THRESHOLD_FIELDS = 5;

const DEFAULTS = {
  icon: "mdi:home-thermometer",
  color: "orange",
  humidity_alert: 60,
  comfort_min: 19,
  comfort_max: 24,
  show_range: true,
  show_average: true,
  show_alerts: true,
  tap_action: { action: "none" },
};

const STRINGS = {
  de: {
    default_title: "Raumklima", no_entities: "Keine Räume gewählt", unavailable: "Nicht verfügbar",
    cold: "Kühl", warm: "Warm", ok: "Angenehm", humid: "Feuchte hoch", dry: "Trocken", hot: "Zu warm", freezing: "Zu kalt",
    today: "heute", alerts: (n) => (n === 1 ? "1 Hinweis" : `${n} Hinweise`), avg: "Ø",
  },
  en: {
    default_title: "Climate", no_entities: "No rooms selected", unavailable: "Unavailable",
    cold: "Cool", warm: "Warm", ok: "Comfortable", humid: "Humidity high", dry: "Dry", hot: "Too warm", freezing: "Too cold",
    today: "today", alerts: (n) => (n === 1 ? "1 alert" : `${n} alerts`), avg: "Ø",
  },
};

const HISTORY_MS = 10 * 60 * 1000; // Tagesbereich alle 10 Minuten neu laden
const ROW_H = 52;
const BAD = new Set(["unavailable", "unknown", "", undefined, null]);

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const rowOf = (e) => (typeof e === "string" ? { entity: e } : e || {});
const num = (v) => (v === "" || v == null ? NaN : Number(v));

class HaMoonTemperatureCard extends MoonCardBase {
  constructor() {
    super();
    this._sizeByContent = true;
    this._compactBelow = 330;
    this._range = {}; // entity_id → { min, max }
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _rows() {
    return (this._config?.entities || []).map(rowOf).filter((r) => r.entity);
  }
  // Kopf ohne Entität: eigenes Icon (Standard mdi:home-thermometer)
  get _entity() {
    return undefined;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-temperature-card-editor");
  }

  static getStubConfig(hass) {
    const ids = Object.keys(hass?.states || {});
    const dc = (id, c) => hass.states[id]?.attributes?.device_class === c;
    const temps = ids.filter((id) => id.startsWith("sensor.") && dc(id, "temperature")).slice(0, 3);
    const hums = ids.filter((id) => id.startsWith("sensor.") && dc(id, "humidity"));
    // Feuchte desselben Geräts bzw. mit gleichem Namensanfang zuordnen
    const dev = (id) => hass.entities?.[id]?.device_id;
    return {
      entities: temps.map((t) => {
        const base = t.replace(/_?temperat\w*$/, "");
        const h = hums.find((x) => (dev(t) && dev(x) === dev(t)) || x.startsWith(base));
        return h ? { entity: t, humidity: h } : { entity: t };
      }),
    };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    if (config.entities && !Array.isArray(config.entities)) throw new Error("entities muss eine Liste sein");
    this._config = { ...DEFAULTS, ...config };
    this._rowSig = null;
    this._histKey = null;
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!old || this._watched.some((e) => old.states[e] !== hass.states[e])) {
      this._render();
      this._loadRange();
    }
  }

  connectedCallback() {
    super.connectedCallback();
    this._timer = setInterval(() => this._loadRange(true), HISTORY_MS);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._timer);
  }

  _applyLayout() {
    this.shadowRoot?.querySelector("ha-card")?.classList.toggle("in-grid", !!this._inGrid);
    super._applyLayout();
  }

  // Schmal/breit gewechselt: Status statt Tagesbereich (oder umgekehrt)
  _onResize() {
    this._render();
  }

  get _watched() {
    return this._rows.flatMap((r) => [r.entity, r.humidity]).filter(Boolean);
  }

  getCardSize() {
    return Math.max(1, Math.ceil(((this._showHead ? 56 : 4) + this._rows.length * ROW_H + 12) / 64));
  }

  getGridOptions() {
    return { columns: 6, rows: this._gridRows(this.getCardSize()), min_columns: 3, min_rows: 1 };
  }

  get _showHead() {
    const c = this._config || {};
    return c.title !== "" && c.show_header !== false && c.show_head !== false;
  }

  /* ---------------- Daten ---------------- */

  /** Min/Max seit Mitternacht aus dem Verlauf (einmal je Tag/Konfiguration, dann alle 10 Min.) */
  async _loadRange(force = false) {
    const c = this._config;
    if (!c || c.show_range === false || !this._hass?.callWS) return;
    const ids = this._rows.map((r) => r.entity);
    if (!ids.length) return;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const key = `${ids.join(",")}|${start.getTime()}`;
    if (!force && this._histKey === key) return;
    if (this._loading) return;
    this._histKey = key;
    this._loading = true;
    try {
      const hist = await this._hass.callWS({
        type: "history/history_during_period",
        start_time: start.toISOString(),
        entity_ids: ids,
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      });
      const range = {};
      for (const id of ids) {
        const vals = (hist?.[id] || []).map((h) => parseFloat(h.s ?? h.state)).filter(Number.isFinite);
        if (vals.length) range[id] = { min: Math.min(...vals), max: Math.max(...vals) };
      }
      this._range = range;
    } catch (e) {
      this._histKey = null; // beim nächsten Update erneut versuchen
    } finally {
      this._loading = false;
      this._render();
    }
  }

  _num(id) {
    const st = id ? this._hass?.states[id] : null;
    if (!st || BAD.has(st.state)) return NaN;
    return parseFloat(st.state);
  }

  /** Schwellen: YAML-Liste color_thresholds oder Editor-Felder threshold_1..5 */
  get _thresholds() {
    const c = this._config;
    let list = Array.isArray(c.color_thresholds) ? c.color_thresholds.map((t) => ({ value: num(t?.value), color: t?.color })) : [];
    for (let i = 1; i <= THRESHOLD_FIELDS; i++) {
      if (c[`threshold_${i}_color`] && Number.isFinite(num(c[`threshold_${i}`]))) {
        list.push({ value: num(c[`threshold_${i}`]), color: c[`threshold_${i}_color`] });
      }
    }
    list = list.filter((t) => Number.isFinite(t.value) && t.color);
    return (list.length ? list : DEFAULT_THRESHOLDS).slice().sort((a, b) => a.value - b.value);
  }

  _tempColor(t) {
    if (!Number.isFinite(t)) return null;
    const th = this._thresholds;
    let color = th[0]?.color || null;
    for (const x of th) if (t >= x.value) color = x.color;
    return color;
  }

  /** Grenzen einer Zeile (pro Raum überschreibbar) */
  _limit(r, key) {
    return num(r[key] ?? this._config[key]);
  }

  /** Hinweise einer Zeile: hum (Feuchte zu hoch), hot, cold */
  _alerts(r, t, h) {
    if (this._config.show_alerts === false) return [];
    const out = [];
    const ha = this._limit(r, "humidity_alert");
    const ta = this._limit(r, "temperature_alert");
    const tl = this._limit(r, "temperature_low_alert");
    if (Number.isFinite(ta) && t >= ta) out.push("hot");
    if (Number.isFinite(tl) && t < tl) out.push("cold");
    if (Number.isFinite(ha) && h >= ha) out.push("hum");
    return out;
  }

  _unit(id, fallback) {
    return this._hass?.states[id]?.attributes?.unit_of_measurement || fallback;
  }

  _name(r) {
    if (r.name) return r.name;
    const area = this._area(r);
    if (area?.name) return area.name;
    const st = this._hass.states[r.entity];
    return st?.attributes?.friendly_name || r.entity;
  }

  /** Bereich der Entität (direkt oder über das Gerät) */
  _area(r) {
    const h = this._hass;
    const ent = h.entities?.[r.entity];
    const areaId = ent?.area_id || h.devices?.[ent?.device_id]?.area_id;
    return areaId ? h.areas?.[areaId] : null;
  }

  /* ---------------- Darstellung ---------------- */

  _render() {
    if (!this._config) return;
    const created = this._ensureCard(STYLE, `${HEADER_HTML}<div class="rows"></div>`);
    const root = this.shadowRoot;
    if (created) this._attachRows(root.querySelector(".rows"));
    this._applyCommon();
    const card = root.querySelector("ha-card");
    const c0 = this._config;
    card.classList.toggle("no-head", !this._showHead);
    card.classList.toggle("in-grid", !!this._inGrid);
    card.classList.toggle("stripe", c0.row_style === "stripe");
    if (!this._hass) return;
    const t = this._t;
    const c = this._config;
    const rows = this._rows;
    const list = root.querySelector(".rows");

    const sig = JSON.stringify(rows);
    if (this._rowSig !== sig) {
      this._rowSig = sig;
      list.innerHTML = rows.length
        ? rows
            .map(
              (r, i) => `
          <div class="row" data-i="${i}" tabindex="0">
            <div class="r-icon"><span class="ic"></span><span class="badge" hidden><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="6.75" y="3" width="2.5" height="6.5" rx="1.25"/><circle cx="8" cy="12.25" r="1.4"/></svg></span></div>
            <div class="main">
              <div class="r-title"><div class="r-name"></div><span class="badge b-inl" hidden><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="6.75" y="3" width="2.5" height="6.5" rx="1.25"/><circle cx="8" cy="12.25" r="1.4"/></svg></span></div>
              <div class="r-sec"></div>
              <div class="r-bar"><i></i></div>
            </div>
            <div class="end"><div class="val"></div><div class="hum" hidden></div></div>
          </div>`
            )
            .join("")
        : `<div class="empty">${esc(t.no_entities)}</div>`;
    }

    // Gemeinsame Skala für alle Balken, damit die Räume vergleichbar sind
    const all = rows.flatMap((r) => {
      const rg = this._range[r.entity];
      const v = this._num(r.entity);
      return [rg?.min, rg?.max, v].filter(Number.isFinite);
    });
    const lo = all.length ? Math.floor(Math.min(...all)) - 1 : 15;
    const hi = all.length ? Math.ceil(Math.max(...all)) + 1 : 27;
    const pos = (v) => ((v - lo) / (hi - lo)) * 100;

    let alertCount = 0;
    const temps = [], hums = [];
    rows.forEach((r, i) => {
      const el = list.children[i];
      if (!el) return;
      const st = this._hass.states[r.entity];
      const temp = this._num(r.entity);
      const hum = this._num(r.humidity);
      const unavailable = !Number.isFinite(temp);
      if (!unavailable) temps.push(temp);
      if (Number.isFinite(hum)) hums.push(hum);
      el.classList.toggle("unavailable", unavailable);

      const color = r.color || this._tempColor(temp);
      el.style.setProperty("--row-color", color ? cssColor(color) : "var(--secondary-text-color)");
      el.classList.toggle("tinted", !!color && !unavailable);

      // Icon: eigenes, sonst Icon des Bereichs, sonst Icon der Entität
      const ic = el.querySelector(".ic");
      const icon = r.icon || this._area(r)?.icon || "";
      if (!icon && st && customElements.get("ha-state-icon")) {
        let si = ic.querySelector("ha-state-icon");
        if (!si) {
          si = document.createElement("ha-state-icon");
          ic.replaceChildren(si);
          ic.dataset.icon = "";
        }
        si.hass = this._hass;
        si.stateObj = st;
      } else {
        const want = icon || "mdi:thermometer";
        if (ic.dataset.icon !== want) {
          ic.dataset.icon = want;
          ic.innerHTML = `<ha-icon icon="${esc(want)}"></ha-icon>`;
        }
      }

      const alerts = unavailable ? [] : this._alerts(r, temp, hum);
      if (alerts.length) alertCount++;
      el.querySelectorAll(".badge").forEach((b) => (b.hidden = !alerts.length));

      el.querySelector(".r-name").textContent = this._name(r);

      // Unter dem Namen: Tagesbereich (breit) oder Status (schmal/ohne Verlauf)
      const rg = this._range[r.entity];
      const rmin = rg ? Math.min(rg.min, temp) : NaN;
      const rmax = rg ? Math.max(rg.max, temp) : NaN;
      const showRange = c.show_range !== false && !unavailable && Number.isFinite(rmin) && !card.classList.contains("compact");
      const sec = el.querySelector(".r-sec");
      // Schmal mit Icon: Werte wie bei der HA-Kachel unter dem Namen („19.7 °C · 46 %“)
      const inline = card.classList.contains("compact") && c.row_style !== "stripe";
      if (unavailable) sec.textContent = t.unavailable;
      else if (inline) {
        const tw = alerts.includes("hot") || alerts.includes("cold");
        const tv = `<span class="${tw ? "warn" : ""}">${esc(this._fmt(temp, 1))} ${esc(this._unit(r.entity, "°C"))}</span>`;
        const hv = r.humidity
          ? ` · <span class="${alerts.includes("hum") ? "warn" : ""}">${Number.isFinite(hum) ? `${esc(this._fmt(hum, 0))} %` : "–"}</span>`
          : "";
        sec.innerHTML = tv + hv;
      } else if (showRange) {
        sec.textContent = `${this._fmt(rmin, 1)} – ${this._fmt(rmax, 1)} ${this._unit(r.entity, "°C")} ${t.today}`;
      } else sec.textContent = this._status(r, temp, hum, alerts);
      const bar = el.querySelector(".r-bar");
      bar.classList.toggle("on", showRange);
      if (showRange) {
        const a = pos(rmin), b = pos(rmax);
        bar.firstElementChild.style.left = `${a}%`;
        bar.firstElementChild.style.width = `${Math.max(2.5, b - a)}%`;
        bar.style.setProperty("--now", `${pos(temp)}%`);
      }

      el.querySelector(".val").innerHTML = unavailable
        ? "–"
        : `${esc(this._fmt(temp, 1))}<span class="unit"> ${esc(this._unit(r.entity, "°C"))}</span>`;
      const humEl = el.querySelector(".hum");
      humEl.hidden = !r.humidity;
      humEl.classList.toggle("warn", alerts.includes("hum"));
      humEl.innerHTML = r.humidity
        ? `<ha-icon icon="mdi:water-percent"></ha-icon><span>${Number.isFinite(hum) ? `${esc(this._fmt(hum, 0))} %` : "–"}</span>`
        : "";
    });

    // Kopf: Durchschnitt und Anzahl Hinweise
    const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
    const parts = [];
    if (c.show_average !== false && temps.length) {
      parts.push(`${t.avg} ${this._fmt(avg(temps), 1)} ${this._unit(rows[0]?.entity, "°C")}`);
      if (hums.length) parts.push(`${this._fmt(avg(hums), 0)} %`);
    }
    root.querySelector(".subtitle").textContent = c.subtitle || parts.join(" · ");
    const endEl = root.querySelector(".header-end");
    const txt = alertCount ? t.alerts(alertCount) : "";
    endEl.innerHTML = txt ? `<span class="h-alert">${esc(txt)}</span>` : "";
  }

  _status(r, t, h, alerts) {
    const s = this._t;
    if (alerts.includes("hot")) return s.hot;
    if (alerts.includes("cold")) return s.freezing;
    if (alerts.includes("hum")) return s.humid;
    const lo = this._limit(r, "comfort_min");
    const hi = this._limit(r, "comfort_max");
    if (Number.isFinite(lo) && t < lo) return s.cold;
    if (Number.isFinite(hi) && t > hi) return s.warm;
    if (Number.isFinite(h) && h < 30) return s.dry;
    return s.ok;
  }

  /** Zeile antippen: eigene Aktion oder Detailansicht der Temperatur */
  _attachRows(list) {
    let timer = null;
    let held = false;
    const rowEl = (ev) => ev.composedPath().find((n) => n.classList?.contains("row"));
    const rowCfg = (el) => this._rows[Number(el.dataset.i)];
    const fire = (r, action) => {
      const key = `${action}_action`;
      const cfg = r[key] || (action === "tap" ? { action: "more-info" } : null);
      if (!cfg || cfg.action === "none") return;
      this.dispatchEvent(
        new CustomEvent("hass-action", { bubbles: true, composed: true, detail: { config: { entity: r.entity, [key]: cfg }, action } })
      );
    };
    list.addEventListener("pointerdown", (ev) => {
      const el = rowEl(ev);
      if (!el) return;
      ev.stopPropagation();
      held = false;
      clearTimeout(timer);
      const r = rowCfg(el);
      if (!r.hold_action) return;
      timer = setTimeout(() => {
        held = true;
        fire(r, "hold");
      }, 500);
    });
    const cancel = () => clearTimeout(timer);
    list.addEventListener("pointerup", cancel);
    list.addEventListener("pointerleave", cancel);
    list.addEventListener("pointercancel", cancel);
    list.addEventListener("click", (ev) => {
      const el = rowEl(ev);
      if (!el) return;
      ev.stopPropagation();
      clearTimeout(timer);
      if (held) return void (held = false);
      fire(rowCfg(el), "tap");
    });
    list.addEventListener("keydown", (ev) => {
      const el = rowEl(ev);
      if (!el || (ev.key !== "Enter" && ev.key !== " ")) return;
      ev.preventDefault();
      fire(rowCfg(el), "tap");
    });
  }
}

const STYLE = `
  ha-card.no-head .header { display: none; }
  ha-card.no-head { padding-top: 4px; }
  .header-end { margin-left: auto; flex: none; }
  .h-alert { font-size: var(--ha-font-size-s, 12px); color: var(--error-color, #db4437); font-weight: var(--ha-font-weight-medium, 500); white-space: nowrap; }
  .rows { display: flex; flex-direction: column; margin-top: 4px; flex: 1 0 auto; }
  ha-card.no-head .rows { margin-top: 0; }
  /* Im Sections-Raster: jeder Raum belegt genau eine Rasterzeile (56px + 8px Abstand) und steht auf
     gleicher Höhe wie Kacheln daneben. Der halbe Abstand ragt oben/unten in den Rand. */
  ha-card.in-grid { padding-bottom: 0; }
  ha-card.in-grid.no-head { padding-top: 0; }
  ha-card.in-grid .rows {
    margin: calc(var(--row-gap, 8px) / 2) 0 calc(var(--row-gap, 8px) / -2);
  }
  ha-card.in-grid.no-head .rows { margin-top: calc(var(--row-gap, 8px) / -2); }
  ha-card.in-grid .row { flex: 1 1 calc(var(--row-height, 56px) + var(--row-gap, 8px)); padding: 0; min-height: 36px; }
  .row {
    flex: 1 0 auto; display: flex; align-items: center; gap: 12px; padding: 7px 0; min-width: 0; position: relative;
    border-radius: 6px; cursor: pointer; outline: none; -webkit-tap-highlight-color: transparent; transition: opacity .3s;
  }
  .row + .row::before {
    content: ""; position: absolute; top: 0; left: 48px; right: 0; height: 1px; pointer-events: none;
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
  }
  .row:focus-visible { box-shadow: 0 0 0 2px var(--primary-color); }
  .r-icon {
    position: relative; width: 36px; height: 36px; flex: none; display: flex; align-items: center; justify-content: center;
    border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    --mdc-icon-size: 20px; color: var(--secondary-text-color);
    background: color-mix(in srgb, var(--secondary-text-color) 12%, transparent);
    transition: background .2s, color .2s;
  }
  .row.tinted .r-icon { color: var(--row-color); background: color-mix(in srgb, var(--row-color) 20%, transparent); }
  @media (hover: hover) { .row:hover .r-icon { background: color-mix(in srgb, currentColor 32%, transparent); } }
  .ic, .ic ha-icon, .ic ha-state-icon { display: flex; align-items: center; justify-content: center; line-height: 0; }
  /* Badge wie bei der HA-Kachel: kleiner Kreis oben rechts am Icon */
  .badge {
    position: absolute; top: -3px; right: -3px; width: 16px; height: 16px; border-radius: 50%; box-sizing: border-box;
    display: flex; align-items: center; justify-content: center; color: #fff; background: var(--error-color, #db4437);
    box-shadow: 0 0 0 2px var(--ha-card-background, var(--card-background-color, #fff));
  }
  .badge[hidden] { display: none; }
  .badge svg { width: 16px; height: 16px; fill: currentColor; display: block; }
  .main { flex: 1; min-width: 0; }
  .r-title { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .r-title .r-name { flex: 0 1 auto; min-width: 0; }
  .badge.b-inl { position: static; flex: none; box-shadow: none; }
  ha-card:not(.stripe) .badge.b-inl { display: none; }
  /* row_style: stripe – Farbstreifen statt Icon, mehr Platz für den Namen */
  ha-card.stripe .row { gap: 10px; }
  ha-card.stripe .row + .row::before { left: 14px; }
  ha-card.stripe .r-icon {
    width: 4px; height: 36px; align-self: center; border-radius: 2px;
    background: color-mix(in srgb, var(--secondary-text-color) 30%, transparent);
  }
  ha-card.stripe .row.tinted .r-icon, ha-card.stripe .row:hover .r-icon { background: var(--row-color); }
  ha-card.stripe .r-icon > * { display: none; }
  .r-name {
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500); color: var(--primary-text-color);
  }
  .r-sec { font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Tagesbereich: farbiger Abschnitt Min–Max auf gemeinsamer Skala, Strich = jetzt */
  .r-bar { display: none; position: relative; height: 4px; margin-top: 5px; border-radius: 2px; background: color-mix(in srgb, var(--primary-text-color) 7%, transparent); }
  .r-bar.on { display: block; }
  .r-bar i { position: absolute; top: 0; bottom: 0; border-radius: 2px; background: var(--row-color); opacity: .85; transition: left .7s, width .7s; }
  .r-bar::after {
    content: ""; position: absolute; top: -2px; bottom: -2px; left: var(--now, 0); width: 2px; margin-left: -1px; border-radius: 1px;
    background: var(--primary-text-color); opacity: .55;
  }
  .end { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 1px; }
  .val {
    white-space: nowrap; font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-bold, 600);
    color: var(--primary-text-color); font-variant-numeric: tabular-nums;
  }
  .val .unit { font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-normal, 400); color: var(--secondary-text-color); }
  .hum {
    display: flex; align-items: center; gap: 2px; white-space: nowrap; --mdc-icon-size: 14px;
    font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); font-variant-numeric: tabular-nums;
  }
  .hum[hidden] { display: none; }
  .hum ha-icon { display: flex; line-height: 0; }
  .hum.warn { color: var(--error-color, #db4437); font-weight: var(--ha-font-weight-medium, 500); }
  .row.unavailable { opacity: .5; }
  /* Schmal mit Icon: Werte stehen in der zweiten Zeile, rechts nichts */
  ha-card.compact:not(.stripe) .end { display: none; }
  .r-sec .warn { color: var(--error-color, #db4437); font-weight: var(--ha-font-weight-medium, 500); }
  .empty { height: 48px; display: flex; align-items: center; color: var(--secondary-text-color); font-size: 14px; }
`;

/* ---------------- Editor ---------------- */

class HaMoonTemperatureCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      entities: {
        title: "Räume",
        subTitle: "Raum bearbeiten",
        addLabel: "Raum hinzufügen",
        newItem: (entity) => ({ entity }),
        labels: {
          entity: "Temperatur",
          humidity: "Luftfeuchtigkeit (optional)",
          name: "Name (leer = Bereich)",
          icon: "Icon (leer = Icon des Bereichs)",
          color: "Feste Farbe (leer = nach Temperatur)",
          humidity_alert: "Hinweis ab Feuchte % (leer = Karte)",
          temperature_alert: "Hinweis ab Temperatur",
          temperature_low_alert: "Hinweis unter Temperatur",
          tap_action: "Aktion beim Antippen (leer = Detailansicht)",
          hold_action: "Aktion beim Gedrückthalten",
        },
        itemSchema: () => [
          { name: "entity", required: true, selector: { entity: { filter: { domain: "sensor", device_class: "temperature" } } } },
          { name: "humidity", selector: { entity: { filter: { domain: "sensor", device_class: "humidity" } } } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "name", selector: { text: {} } },
              { name: "icon", selector: { icon: {} } },
            ],
          },
          {
            type: "expandable",
            name: "",
            title: "Hinweise und Farbe für diesen Raum",
            icon: "mdi:alert-circle-outline",
            schema: [
              {
                type: "grid",
                name: "",
                schema: [
                  { name: "humidity_alert", selector: { number: { mode: "box", min: 0, max: 100, unit_of_measurement: "%" } } },
                  { name: "temperature_alert", selector: { number: { mode: "box", step: 0.5 } } },
                  { name: "temperature_low_alert", selector: { number: { mode: "box", step: 0.5 } } },
                  { name: "color", selector: { ui_color: {} } },
                ],
              },
            ],
          },
          { name: "tap_action", selector: { ui_action: { default_action: "more-info" } } },
          { name: "hold_action", selector: { ui_action: { default_action: "none" } } },
        ],
      },
    };
  }

  get _defaults() {
    return { show_header: true, row_style: "icon", icon: DEFAULTS.icon, humidity_alert: DEFAULTS.humidity_alert, comfort_min: 19, comfort_max: 24, show_range: true, show_average: true, show_alerts: true };
  }

  get _labels() {
    const l = {
      title: "Titel",
      subtitle: "Untertitel (leer = Durchschnitt)",
      icon: "Icon",
      humidity_alert: "Hinweis ab Luftfeuchte (%)",
      temperature_alert: "Hinweis ab Temperatur",
      temperature_low_alert: "Hinweis unter Temperatur",
      comfort_min: "Angenehm ab",
      comfort_max: "Angenehm bis",
      show_range: "Tagesbereich Min–Max anzeigen",
      show_average: "Durchschnitt im Kopf",
      show_alerts: "Hinweise (Badge !) anzeigen",
      show_header: "Titel (Kopfzeile) anzeigen",
      row_style: "Darstellung der Räume",
    };
    for (let i = 1; i <= THRESHOLD_FIELDS; i++) {
      l[`threshold_${i}`] = "Ab Temperatur";
      l[`threshold_${i}_color`] = "Farbe";
    }
    return l;
  }

  get _helpers() {
    return {
      humidity_alert: "Ab diesem Wert erscheint ein Ausrufezeichen am Icon und die Feuchte wird rot.",
    };
  }

  _schema() {
    return [
      {
        type: "grid",
        name: "",
        schema: [
          { name: "title", selector: { text: {} } },
          { name: "subtitle", selector: { text: {} } },
        ],
      },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "show_header", selector: { boolean: {} } },
          {
            name: "row_style",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "icon", label: "Icon (Standard)" },
                  { value: "stripe", label: "Farbstreifen (schmal)" },
                ],
              },
            },
          },
        ],
      },
      { type: "moon_list", name: "entities" },
      {
        type: "expandable",
        name: "",
        title: "Hinweise",
        icon: "mdi:alert-circle-outline",
        schema: [
          { name: "show_alerts", selector: { boolean: {} } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "humidity_alert", selector: { number: { mode: "box", min: 0, max: 100, unit_of_measurement: "%" } } },
              { name: "temperature_alert", selector: { number: { mode: "box", step: 0.5 } } },
              { name: "temperature_low_alert", selector: { number: { mode: "box", step: 0.5 } } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Icon-Farbe nach Temperatur (leer = blau, türkis ab 18, grün ab 20, orange ab 23, rot ab 25)",
        icon: "mdi:palette-swatch-variant",
        schema: Array.from({ length: THRESHOLD_FIELDS }, (_, k) => ({
          type: "grid",
          name: "",
          schema: [
            { name: `threshold_${k + 1}`, selector: { number: { mode: "box", step: 0.5 } } },
            { name: `threshold_${k + 1}_color`, selector: { ui_color: {} } },
          ],
        })),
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
              { name: "show_range", selector: { boolean: {} } },
              { name: "show_average", selector: { boolean: {} } },
              { name: "comfort_min", selector: { number: { mode: "box", step: 0.5 } } },
              { name: "comfort_max", selector: { number: { mode: "box", step: 0.5 } } },
            ],
          },
        ],
      },
    ];
  }
}

customElements.define("ha-moon-temperature-card", HaMoonTemperatureCard);
customElements.define("ha-moon-temperature-card-editor", HaMoonTemperatureCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-temperature-card",
  name: "Moon Temperature (Raumklima)",
  description: "Temperatur und Luftfeuchte pro Raum, Icon-Farbe nach Temperatur, Hinweis-Badge ab Schwelle",
  preview: true,
});

console.info(`%c HA-MOON-TEMPERATURE-CARD %c v${VERSION} `, "background:#ff9800;color:#000", "");
}

/* ======== ha-moon-weather-card ======== */
{
/**
 * HA Moon Weather Card
 * Wetter im Moon-Stil: grosse Temperatur mit 2–3 frei wählbaren Werten, Stundenleiste und Tagesvorhersage.
 *
 * type: custom:ha-moon-weather-card
 * entity: weather.home
 * title: Aussen                  # leer = Name der Entität
 * header_values: [apparent_temperature, wind]   # bis zu 3, siehe HEADER_VALUES
 * temperature_entity: sensor.aussen_temperatur  # optional: eigene Temperatur statt der des Wetterdienstes
 * show_hourly: true
 * hourly_count: 6                # inkl. „Jetzt“
 * show_daily: true
 * daily_count: 5                 # Tage nebeneinander als Kacheln
 * animate: true                  # animierte Icons (false = ruhig)
 * color: auto                    # auto = Farbe nach Wetterlage, sonst HA-Farbe
 */


const DEFAULTS = {
  color: "auto",
  header_values: ["apparent_temperature", "wind"],
  show_hourly: true,
  hourly_count: 6,
  show_daily: true,
  daily_count: 5,
  show_precipitation: true,
  animate: true,
};

const STRINGS = {
  de: {
    default_title: "Wetter", now: "Jetzt", today: "Heute", no_entity: "Keine Wetter-Entität gewählt",
    unavailable: "Nicht verfügbar",
    apparent_temperature: "Gefühlt", wind: "Wind", wind_speed: "Wind", wind_bearing: "Richtung",
    wind_gust_speed: "Böen", humidity: "Feuchte", pressure: "Druck", dew_point: "Taupunkt", uv_index: "UV",
    cloud_coverage: "Wolken", visibility: "Sicht", precipitation_probability: "Regen", precipitation: "Niederschlag",
  },
  en: {
    default_title: "Weather", now: "Now", today: "Today", no_entity: "No weather entity selected",
    unavailable: "Unavailable",
    apparent_temperature: "Feels", wind: "Wind", wind_speed: "Wind", wind_bearing: "Direction",
    wind_gust_speed: "Gusts", humidity: "Humidity", pressure: "Pressure", dew_point: "Dew point", uv_index: "UV",
    cloud_coverage: "Clouds", visibility: "Visibility", precipitation_probability: "Rain", precipitation: "Precip.",
  },
};

// Wählbare Werte für die Kopfzeile
const HEADER_VALUES = [
  ["apparent_temperature", "Gefühlte Temperatur"],
  ["wind", "Wind (Stärke und Richtung)"],
  ["wind_speed", "Windgeschwindigkeit"],
  ["wind_bearing", "Windrichtung"],
  ["wind_gust_speed", "Windböen"],
  ["humidity", "Luftfeuchtigkeit"],
  ["pressure", "Luftdruck"],
  ["dew_point", "Taupunkt"],
  ["uv_index", "UV-Index"],
  ["cloud_coverage", "Bewölkung"],
  ["visibility", "Sichtweite"],
  ["precipitation_probability", "Regenwahrscheinlichkeit"],
  ["precipitation", "Niederschlagsmenge"],
];
const MAX_HEADER_VALUES = 3;
const VALUE_ICON = {
  apparent_temperature: "mdi:thermometer", wind: "mdi:weather-windy", wind_speed: "mdi:weather-windy",
  wind_bearing: "mdi:compass-outline", wind_gust_speed: "mdi:weather-windy-variant", humidity: "mdi:water-percent",
  pressure: "mdi:gauge", dew_point: "mdi:thermometer-water", uv_index: "mdi:white-balance-sunny",
  cloud_coverage: "mdi:weather-cloudy", visibility: "mdi:eye-outline", precipitation_probability: "mdi:umbrella-outline",
  precipitation: "mdi:weather-pouring",
};

const ICON = {
  "clear-night": "mdi:weather-night", cloudy: "mdi:weather-cloudy", exceptional: "mdi:alert-circle-outline",
  fog: "mdi:weather-fog", hail: "mdi:weather-hail", lightning: "mdi:weather-lightning",
  "lightning-rainy": "mdi:weather-lightning-rainy", partlycloudy: "mdi:weather-partly-cloudy",
  pouring: "mdi:weather-pouring", rainy: "mdi:weather-rainy", snowy: "mdi:weather-snowy",
  "snowy-rainy": "mdi:weather-snowy-rainy", sunny: "mdi:weather-sunny", windy: "mdi:weather-windy",
  "windy-variant": "mdi:weather-windy-variant",
};
const NIGHT_ICON = { sunny: "mdi:weather-night", "clear-night": "mdi:weather-night", partlycloudy: "mdi:weather-night-partly-cloudy" };
// Farbe nach Wetterlage (color: auto)
const COND_COLOR = {
  sunny: "amber", "clear-night": "deep-orange", partlycloudy: "amber", cloudy: "blue-grey", fog: "grey",
  rainy: "blue", pouring: "blue", "snowy-rainy": "light-blue", snowy: "light-blue", hail: "light-blue",
  lightning: "purple", "lightning-rainy": "purple", windy: "teal", "windy-variant": "teal", exceptional: "red",
};
// Ersatz, falls HA keine Übersetzung liefert
const COND_TEXT = {
  de: {
    "clear-night": "Klar", cloudy: "Bewölkt", exceptional: "Aussergewöhnlich", fog: "Nebel", hail: "Hagel",
    lightning: "Gewitter", "lightning-rainy": "Gewitter, Regen", partlycloudy: "Teilweise bewölkt",
    pouring: "Starkregen", rainy: "Regen", snowy: "Schnee", "snowy-rainy": "Schneeregen", sunny: "Sonnig",
    windy: "Windig", "windy-variant": "Windig, bewölkt",
  },
  en: {
    "clear-night": "Clear", cloudy: "Cloudy", exceptional: "Exceptional", fog: "Fog", hail: "Hail",
    lightning: "Lightning", "lightning-rainy": "Lightning, rainy", partlycloudy: "Partly cloudy",
    pouring: "Pouring", rainy: "Rainy", snowy: "Snowy", "snowy-rainy": "Snowy, rainy", sunny: "Sunny",
    windy: "Windy", "windy-variant": "Windy, cloudy",
  },
};
const COMPASS = {
  de: ["N", "NO", "O", "SO", "S", "SW", "W", "NW"],
  en: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"],
};
// Bits in supported_features der Wetter-Entität
const FEAT_DAILY = 1, FEAT_HOURLY = 2, FEAT_TWICE = 4;

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

class HaMoonWeatherCard extends MoonCardBase {
  constructor() {
    super();
    this._sizeByContent = true;
    this._compactBelow = 300; // schmal (6 Spalten): Icons in den Kacheln ausblenden
    this._fc = { hourly: null, daily: null };
    this._subs = {};
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _entity() {
    return this._config?.entity;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-weather-card-editor");
  }

  static getStubConfig(hass) {
    const id = Object.keys(hass?.states || {}).find((e) => e.startsWith("weather."));
    return { entity: id || "" };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    const prev = this._config;
    this._config = { ...DEFAULTS, ...config };
    if (prev?.entity !== this._config.entity) {
      this._unsubscribe();
      this._fc = { hourly: null, daily: null };
    }
    this._render();
    this._subscribe();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    const watched = [this._config?.entity, this._config?.temperature_entity, "sun.sun"].filter(Boolean);
    if (!old || watched.some((e) => old.states[e] !== hass.states[e])) this._render();
    this._subscribe();
  }

  connectedCallback() {
    super.connectedCallback();
    this._subscribe();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._unsubscribe();
  }

  /** Startgrösse aus typischen Höhen (Kopf 76px, Kacheln 62px, Stunden 82px, Tageskacheln 104px), bis gemessen ist */
  getCardSize() {
    const c = this._config || {};
    const days = c.show_daily !== false ? Math.max(1, Math.min(10, Number(c.daily_count) || DEFAULTS.daily_count)) : 0;
    const h = 76 + 62 + (c.show_hourly !== false ? 82 : 0) + (days ? 10 + 104 : 0) + 12;
    return Math.max(2, Math.ceil((h - 2) / 64));
  }

  getGridOptions() {
    return { columns: 6, rows: this._gridRows(this.getCardSize()), min_columns: 4, min_rows: 2 };
  }

  /* ---------------- Vorhersage abonnieren ---------------- */

  _subscribe() {
    const h = this._hass;
    const id = this._config?.entity;
    const st = h?.states[id];
    if (!st || !this.isConnected || !h.connection?.subscribeMessage) return;
    const feat = Number(st.attributes.supported_features) || 0;
    const want = {
      hourly: this._config.show_hourly !== false && feat & FEAT_HOURLY ? "hourly" : null,
      daily: this._config.show_daily !== false ? (feat & FEAT_DAILY ? "daily" : feat & FEAT_TWICE ? "twice_daily" : null) : null,
    };
    for (const kind of ["hourly", "daily"]) {
      const type = want[kind];
      const key = type ? `${id}|${type}` : null;
      if (this._subs[kind]?.key === key) continue;
      this._subs[kind]?.unsub?.then((u) => u?.()).catch(() => {});
      this._subs[kind] = null;
      if (!key) continue;
      const sub = { key };
      sub.unsub = h.connection
        .subscribeMessage(
          (msg) => {
            if (this._subs[kind] !== sub) return;
            this._fc[kind] = msg?.forecast || [];
            this._render();
          },
          { type: "weather/subscribe_forecast", forecast_type: type, entity_id: id }
        )
        .catch(() => {
          if (this._subs[kind] === sub) this._fc[kind] = [];
        });
      this._subs[kind] = sub;
    }
  }

  _unsubscribe() {
    for (const kind of Object.keys(this._subs)) {
      this._subs[kind]?.unsub?.then((u) => u?.()).catch(() => {});
    }
    this._subs = {};
  }

  /* ---------------- Formatierung ---------------- */

  _condText(cond) {
    if (!cond) return "";
    const key = `component.weather.entity_component._.state.${cond}`;
    const l = this._hass?.localize?.(key);
    if (l && l !== key) return l;
    return (COND_TEXT[this._lang] || COND_TEXT.en)[cond] || cond;
  }

  /** Nacht? Aus sun.sun (Auf- und Untergangszeit des Tages), sonst 21–6 Uhr */
  _isNight(t, isDaytime) {
    if (isDaytime != null) return !isDaytime;
    const sun = this._hass?.states["sun.sun"];
    const d = new Date(t);
    const mins = d.getHours() * 60 + d.getMinutes();
    const tod = (iso) => {
      const x = new Date(iso);
      return Number.isFinite(x.getTime()) ? x.getHours() * 60 + x.getMinutes() : null;
    };
    const rise = tod(sun?.attributes?.next_rising) ?? 6 * 60;
    const set = tod(sun?.attributes?.next_setting) ?? 21 * 60;
    return mins < rise || mins >= set;
  }

  _icon(cond, night) {
    return (night && NIGHT_ICON[cond]) || ICON[cond] || "mdi:weather-cloudy";
  }

  _deg(v) {
    return Number.isFinite(Number(v)) ? `${this._fmt(Math.round(Number(v)), 0)}°` : "–";
  }

  _num(v, unit, dec) {
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    const d = dec ?? (Number.isInteger(n) ? 0 : 1);
    return `${this._fmt(n, d)}${unit ? ` ${unit}` : ""}`;
  }

  _compass(bearing) {
    const n = Number(bearing);
    if (!Number.isFinite(n)) return typeof bearing === "string" ? bearing : null;
    const dirs = COMPASS[this._lang] || COMPASS.en;
    return dirs[Math.round((((n % 360) + 360) % 360) / 45) % 8];
  }

  /** Kachel unter dem Kopf: Wert, Bezeichnung und Icon, z.B. „12 km/h“ / „Wind · NW“ */
  _headerValue(key, st) {
    const a = st.attributes;
    const t = this._t;
    const first = (this._fc.hourly || this._fc.daily || a.forecast || [])[0] || {};
    let v = null;
    switch (key) {
      case "apparent_temperature": v = a.apparent_temperature != null ? this._deg(a.apparent_temperature) : null; break;
      case "dew_point": v = a.dew_point != null ? this._deg(a.dew_point) : null; break;
      case "wind": {
        v = this._num(a.wind_speed, a.wind_speed_unit, 0);
        const dir = this._compass(a.wind_bearing);
        if (v && dir) return { icon: VALUE_ICON.wind, label: `${t.wind} · ${dir}`, value: v };
        break;
      }
      case "wind_speed": v = this._num(a.wind_speed, a.wind_speed_unit, 0); break;
      case "wind_gust_speed": v = this._num(a.wind_gust_speed, a.wind_speed_unit, 0); break;
      case "wind_bearing": v = this._compass(a.wind_bearing); break;
      case "humidity": v = this._num(a.humidity, "%", 0); break;
      case "pressure": v = this._num(a.pressure, a.pressure_unit, 0); break;
      case "uv_index": v = this._num(a.uv_index ?? first.uv_index, "", 0); break;
      case "cloud_coverage": v = this._num(a.cloud_coverage ?? first.cloud_coverage, "%", 0); break;
      case "visibility": v = this._num(a.visibility, a.visibility_unit); break;
      case "precipitation_probability": v = this._num(first.precipitation_probability, "%", 0); break;
      case "precipitation": v = this._num(first.precipitation, a.precipitation_unit); break;
    }
    return v == null ? null : { icon: VALUE_ICON[key] || "mdi:information-outline", label: t[key] || key, value: v };
  }

  /** Tagesvorhersage: auch bei twice_daily ein Eintrag pro Tag (Höchst-/Tiefstwert) */
  _days(list) {
    const days = new Map();
    for (const f of list || []) {
      const d = new Date(f.datetime);
      if (!Number.isFinite(d.getTime())) continue;
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const e = days.get(key) || { date: d, hi: -Infinity, lo: Infinity, cond: null, pp: null };
      const hi = Number(f.temperature), lo = Number(f.templow ?? f.temperature);
      if (Number.isFinite(hi)) e.hi = Math.max(e.hi, hi);
      if (Number.isFinite(lo)) e.lo = Math.min(e.lo, lo);
      if (!e.cond || f.is_daytime === true) e.cond = f.condition;
      if (f.precipitation_probability != null) e.pp = Math.max(e.pp ?? 0, Number(f.precipitation_probability));
      days.set(key, e);
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return [...days.values()].filter((e) => e.date >= today || e.date.toDateString() === today.toDateString());
  }

  _hourLabel(d) {
    try {
      const parts = new Intl.DateTimeFormat(this._locale, { hour: "2-digit" }).formatToParts(d);
      return parts.filter((p) => p.type === "hour" || p.type === "dayPeriod").map((p) => p.value).join(" ");
    } catch (e) {
      return String(d.getHours()).padStart(2, "0");
    }
  }

  _dayLabel(d) {
    if (d.toDateString() === new Date().toDateString()) return this._t.today;
    try {
      return new Intl.DateTimeFormat(this._locale, { weekday: "short" }).format(d).replace(/\.$/, "");
    } catch (e) {
      return d.toDateString().slice(0, 3);
    }
  }

  /* ---------------- Darstellung ---------------- */

  _render() {
    if (!this._config) return;
    const c = this._config;
    const t = this._t;
    this._ensureCard(
      STYLE,
      `${HEADER_HTML}
      <div class="tiles"></div>
      <div class="hourly"></div>
      <div class="daily"></div>`
    );
    const root = this.shadowRoot;
    this._applyCommon();
    const card = root.querySelector("ha-card");
    const h = this._hass;
    const st = h?.states[c.entity];
    const titleEl = root.querySelector(".title");
    const tempEl = root.querySelector(".header-end");
    const subEl = root.querySelector(".subtitle");
    const tilesEl = root.querySelector(".tiles");
    const hourlyEl = root.querySelector(".hourly");
    const dailyEl = root.querySelector(".daily");
    if (!h) return;
    if (!st || st.state === "unavailable") {
      titleEl.textContent = c.title || (st ? this._entityName(t.default_title) : t.default_title);
      tempEl.textContent = "–";
      subEl.textContent = st ? t.unavailable : t.no_entity;
      hourlyEl.hidden = dailyEl.hidden = tilesEl.hidden = true;
      return;
    }
    const a = st.attributes;
    const cond = st.state;

    // Hintergrund der Kacheln und der Stundenleiste (summary_color …), sonst neutral
    const bg = this._summaryBg();
    if (bg) card.style.setProperty("--moon-surface", bg);
    else card.style.removeProperty("--moon-surface");

    // Farbe nach Wetterlage, wenn keine eigene gewählt
    if (!c.color || c.color === "auto") {
      card.style.setProperty("--moon-color", cssColor(COND_COLOR[cond] || "blue-grey"));
    }

    // Tage (auch für Höchst/Tiefst von heute im Kopf)
    const dayList = this._fc.daily || (a.forecast && Number(a.supported_features) & FEAT_DAILY ? a.forecast : null) || (!this._fc.hourly ? a.forecast : null);
    const allDays = this._days(dayList);

    // Kopf: Wetterlage, darunter Ort · Höchst / Tiefst, Temperatur rechts
    const name = c.title || this._entityName(t.default_title);
    const condText = (() => {
      try {
        return h.formatEntityState ? h.formatEntityState(st) : this._condText(cond);
      } catch (e) {
        return this._condText(cond);
      }
    })();
    titleEl.textContent = condText || name;
    const today = allDays[0] && allDays[0].date.toDateString() === new Date().toDateString() ? allDays[0] : null;
    const hilo = today && Number.isFinite(today.hi) ? `${this._deg(today.hi)} / ${this._deg(today.lo)}` : "";
    subEl.textContent = [condText ? name : "", hilo].filter(Boolean).join(" · ");
    subEl.hidden = !subEl.textContent;
    const tSt = c.temperature_entity ? h.states[c.temperature_entity] : null;
    const temp = tSt && Number.isFinite(parseFloat(tSt.state)) ? parseFloat(tSt.state) : Number(a.temperature);
    const unit = (tSt && tSt.attributes.unit_of_measurement) || a.temperature_unit || "°C";
    tempEl.innerHTML = Number.isFinite(temp)
      ? `<span class="temp">${esc(this._fmt(temp, c.decimals ?? (Number.isInteger(temp) ? 0 : 1)))}<span class="unit">${esc(unit)}</span></span>`
      : "";

    // 2–3 gewählte Werte als Mini-Kacheln
    const keys = (Array.isArray(c.header_values) ? c.header_values : [c.header_values]).filter(Boolean).slice(0, MAX_HEADER_VALUES);
    const vals = keys.map((k) => this._headerValue(k, st)).filter(Boolean);
    tilesEl.hidden = !vals.length;
    tilesEl.style.setProperty("--n", vals.length || 1);
    const tilesHtml = vals
      .map((v) => `<div class="tile"><div class="t-value"><ha-icon icon="${v.icon}"></ha-icon><span>${esc(v.value)}</span></div><div class="t-label">${esc(v.label)}</div></div>`)
      .join("");
    if (tilesEl.dataset.sig !== tilesHtml) {
      tilesEl.dataset.sig = tilesHtml;
      tilesEl.innerHTML = tilesHtml;
    }

    // Stundenleiste: „Jetzt“ + nächste Stunden
    const hourly = this._fc.hourly || (a.forecast && !(Number(a.supported_features) & FEAT_DAILY) ? a.forecast : null);
    const showHourly = c.show_hourly !== false && hourly?.length;
    hourlyEl.hidden = !showHourly;
    if (showHourly) {
      const now = Date.now();
      const n = Math.max(2, Math.min(12, Number(c.hourly_count) || DEFAULTS.hourly_count));
      const next = hourly.filter((f) => Date.parse(f.datetime) > now).slice(0, n - 1);
      const cells = [
        { label: t.now, icon: this._icon(cond, cond === "clear-night" || this._isNight(now)), temp: temp },
        ...next.map((f) => {
          const d = new Date(f.datetime);
          return { label: this._hourLabel(d), icon: this._icon(f.condition, this._isNight(d, f.is_daytime)), temp: f.temperature };
        }),
      ];
      const html = cells
        .map(
          (x) => `<div class="h-cell"><div class="h-label">${esc(x.label)}</div><ha-icon icon="${x.icon}"></ha-icon><div class="h-temp">${esc(this._deg(x.temp))}</div></div>`
        )
        .join("");
      if (hourlyEl.dataset.sig !== html) {
        hourlyEl.dataset.sig = html;
        hourlyEl.innerHTML = html;
      }
    }

    // Tage nebeneinander als Kacheln: Wochentag, animiertes Icon, Höchst / Tiefst, Regenstrich unten
    const days = allDays.slice(0, Math.max(1, Math.min(10, Number(c.daily_count) || DEFAULTS.daily_count)));
    const showDaily = c.show_daily !== false && days.length;
    dailyEl.hidden = !showDaily;
    card.classList.toggle("still", c.animate === false);
    if (showDaily) {
      const html = days
        .map((d, i) => {
          const tip = [this._condText(d.cond)];
          const rain = c.show_precipitation !== false && d.pp > 0;
          if (rain) tip.push(`${this._fmt(Math.round(d.pp), 0)} %`);
          const today = d.date.toDateString() === new Date().toDateString();
          return `<div class="day${today ? " today" : ""}" style="--row-color:${cssColor(COND_COLOR[d.cond] || "blue-grey")};--i:${i}" title="${esc(tip.join(" · "))}">
            <div class="d-name">${esc(this._dayLabel(d.date))}</div>
            <div class="d-icon">${animIcon(d.cond) || `<ha-icon icon="${this._icon(d.cond, false)}"></ha-icon>`}</div>
            <div class="d-hi">${esc(this._deg(d.hi))}</div>
            <div class="d-lo">${esc(this._deg(d.lo))}</div>
            ${rain ? `<div class="d-rain" style="width:${Math.min(100, Math.round(d.pp))}%"></div>` : ""}
          </div>`;
        })
        .join("");
      if (dailyEl.dataset.sig !== html) {
        // Einblenden nur beim ersten Zeichnen, nicht bei jeder Aktualisierung
        dailyEl.classList.toggle("enter", !dailyEl.dataset.sig);
        dailyEl.dataset.sig = html;
        dailyEl.innerHTML = html;
      }
    }
  }

  /** Header: Icon der Wetterlage statt des Entitäts-Icons, wenn ein eigenes Icon fehlt */
  _renderHeader() {
    const c = this._config;
    const wrap = this.shadowRoot.querySelector(".icon-wrap");
    const st = this._hass?.states[c?.entity];
    const icon = c?.icon || (st ? this._icon(st.state, st.state === "clear-night") : "mdi:weather-partly-cloudy");
    // Ohne eigenes Icon: animiertes Wetter-Icon wie in der Tagesvorschau
    const anim = !c?.icon && st ? animIcon(st.state) : null;
    const key = anim ? `anim:${st.state}` : icon;
    if (wrap && wrap.dataset.icon !== key) {
      wrap.dataset.icon = key;
      wrap.innerHTML = anim || `<ha-icon icon="${esc(icon)}"></ha-icon>`;
    }
  }
}

/* ---------------- Animierte Wetter-Icons (SVG, 24×24) ---------------- */

const SUN_RAYS = [0, 45, 90, 135, 180, 225, 270, 315]
  .map((a) => `<line x1="12" y1="2.2" x2="12" y2="4.4" transform="rotate(${a} 12 12)"/>`)
  .join("");
const svgSun = (cx, cy, r, s) =>
  `<g transform="translate(${cx - 12 * s} ${cy - 12 * s}) scale(${s})"><g class="wx-rays">${SUN_RAYS}</g><circle class="wx-sun" cx="12" cy="12" r="${r}"/></g>`;
const svgCloud = (dx, dy, s, cls = "") =>
  `<g transform="translate(${dx} ${dy}) scale(${s})"><path class="wx-cloud ${cls}" d="M6.5 19h11a4.5 4.5 0 0 0 .6-8.96A6.5 6.5 0 0 0 5.6 11.2 3.9 3.9 0 0 0 6.5 19z"/></g>`;
const svgMoon = (dx, dy, s) =>
  `<g transform="translate(${dx} ${dy}) scale(${s})"><path class="wx-moon" d="M14.5 3.5a8.5 8.5 0 1 0 6 14.5A9 9 0 0 1 14.5 3.5z"/></g>`;
const svgFall = (cls, shape) => [7.5, 12, 16.5].map((x) => shape(x, cls)).join("");
const drop = (x, cls) => `<line class="${cls}" x1="${x}" y1="17" x2="${x - 1}" y2="20"/>`;
const flake = (x, cls) => `<circle class="${cls}" cx="${x}" cy="18.5" r="1.3"/>`;
const BOLT = `<path class="wx-bolt" d="M12.5 13 9.5 18h2.5l-1.5 4.5 5-6h-2.6l1.6-3.5z"/>`;

/** Animiertes Icon zur Wetterlage, null = HA-Icon verwenden */
function animIcon(cond) {
  const rainCloud = svgCloud(0, -3.5, 1);
  const body = {
    sunny: svgSun(12, 12, 5, 1),
    "clear-night": svgMoon(0, 0, 1),
    partlycloudy: svgSun(9, 8.5, 4.6, 0.82) + svgCloud(3, 4.5, 0.82),
    cloudy: svgCloud(-2, -3, 0.75, "back") + svgCloud(2, 1, 0.9),
    fog: svgCloud(0, -4, 1) + `<line class="wx-fog" x1="4" y1="18" x2="18" y2="18"/><line class="wx-fog b" x1="7" y1="21" x2="20" y2="21"/>`,
    rainy: rainCloud + svgFall("wx-drop", drop),
    pouring: rainCloud + svgFall("wx-drop fast", drop),
    snowy: rainCloud + svgFall("wx-flake", flake),
    "snowy-rainy": rainCloud + drop(8, "wx-drop") + flake(12.5, "wx-flake") + drop(17, "wx-drop"),
    hail: rainCloud + svgFall("wx-hail", flake),
    lightning: rainCloud + BOLT,
    "lightning-rainy": rainCloud + BOLT + drop(7.5, "wx-drop") + drop(17.5, "wx-drop"),
  }[cond];
  return body ? `<svg class="wx" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>` : null;
}

const STYLE = `
  /* Kopf: Icon der Wetterlage, Wetterlage gross, Ort · Höchst / Tiefst, Temperatur rechts */
  /* Kopf wie bei allen Moon-Karten: Zeile 56px, Icon 36px / 24px */
  .header .icon-wrap svg.wx { width: 24px; height: 24px; }
  .header .subtitle { color: var(--secondary-text-color); }
  .header .subtitle[hidden] { display: none; }
  .header-end { flex: none; }
  .temp {
    font-size: 34px; font-weight: var(--ha-font-weight-medium, 500); line-height: 1; letter-spacing: -0.02em;
    color: var(--primary-text-color); font-variant-numeric: tabular-nums; white-space: nowrap;
  }
  .temp .unit {
    font-size: 15px; letter-spacing: 0; margin-left: 2px; vertical-align: 14px;
    color: var(--secondary-text-color); font-weight: var(--ha-font-weight-normal, 400);
  }

  /* Gewählte Werte als Mini-Kacheln */
  .tiles { display: grid; grid-template-columns: repeat(var(--n, 3), minmax(0, 1fr)); gap: 8px; margin-top: 10px; }
  .tiles[hidden] { display: none; }
  .tile {
    min-width: 0; padding: 8px; border-radius: var(--ha-border-radius-lg, 12px);
    background: var(--moon-surface, color-mix(in srgb, var(--primary-text-color) 5%, transparent));
  }
  .t-value {
    display: flex; align-items: center; gap: 5px; min-width: 0;
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-bold, 600);
    color: var(--primary-text-color); font-variant-numeric: tabular-nums;
  }
  .t-value span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .t-value ha-icon {
    --mdc-icon-size: 16px; color: var(--moon-color); flex: none;
    display: flex; align-items: center; justify-content: center; width: 16px; height: 16px; line-height: 0;
  }
  .t-label {
    margin-top: 2px; font-size: var(--ha-font-size-xs, 11px); color: var(--secondary-text-color);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  /* Schmal (6 Spalten): ohne Icons, zentriert – damit nichts abgeschnitten wird */
  ha-card.compact .tile { padding: 8px 6px; text-align: center; }
  ha-card.compact .t-value { justify-content: center; font-size: 13px; }
  ha-card.compact .t-value ha-icon { display: none; }

  /* Stundenleiste: gleicher Hintergrund wie die Zusammenfassung der anderen Karten */
  .hourly {
    display: flex; margin-top: 10px; padding: 10px 4px; border-radius: var(--ha-card-border-radius, 12px);
    background: var(--moon-surface, color-mix(in srgb, var(--primary-text-color) 7%, transparent));
  }
  .hourly[hidden], .daily[hidden] { display: none; }
  .h-cell { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .h-label { font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); white-space: nowrap; }
  .h-cell ha-icon { --mdc-icon-size: 22px; display: flex; color: var(--secondary-text-color); }
  .h-cell:first-child ha-icon { color: var(--moon-color); }
  .h-temp { font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-bold, 600); font-variant-numeric: tabular-nums; }

  /* Kopf-Icon schwebt leicht */
  .header .icon-wrap ha-icon { animation: wx-float 4s ease-in-out infinite; }

  /* Tage nebeneinander als Kacheln, getönt nach Wetterlage; heute kräftiger.
     Übriger Platz der Rasterzelle geht in die Kachelhöhe – kein Leerraum unten */
  .daily {
    display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px;
    margin-top: 10px; flex: 1 0 auto; container-type: inline-size;
  }
  .day {
    position: relative; overflow: hidden; min-width: 0; padding: 8px 2px 10px;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
    border-radius: var(--ha-border-radius-lg, 12px);
    background: color-mix(in srgb, var(--row-color) 12%, transparent);
  }
  .day.today { background: color-mix(in srgb, var(--row-color) 26%, transparent); }
  .daily.enter .day { animation: wx-rise .5s cubic-bezier(.2, .8, .2, 1) both; animation-delay: calc(var(--i) * 70ms); }
  .d-name {
    max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-bold, 600); color: var(--primary-text-color);
  }
  .d-icon { width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; color: var(--row-color); --mdc-icon-size: 24px; }
  .d-icon ha-icon { display: flex; }
  .d-hi {
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-bold, 600); line-height: 1.2;
    color: var(--primary-text-color); font-variant-numeric: tabular-nums; white-space: nowrap;
  }
  .d-lo { font-size: var(--ha-font-size-s, 12px); line-height: 1.2; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; white-space: nowrap; }
  /* Regenwahrscheinlichkeit als Strich am unteren Rand */
  .d-rain { position: absolute; left: 0; bottom: 0; height: 3px; border-radius: 0 2px 2px 0; background: var(--blue-color, #2196f3); }
  /* Schmale Karten: nur so viele Tage, wie Platz haben */
  @container (max-width: 330px) { .day:nth-child(n + 6) { display: none; } }
  @container (max-width: 270px) { .day:nth-child(n + 5) { display: none; } }
  @container (max-width: 210px) { .day:nth-child(n + 4) { display: none; } }

  /* Animierte Icons */
  svg.wx { width: 28px; height: 28px; overflow: visible; }
  .wx-rays { stroke: #ffb300; stroke-width: 1.8; stroke-linecap: round; transform-origin: 12px 12px; animation: wx-spin 18s linear infinite; }
  .wx-sun { fill: #ffc107; transform-origin: 12px 12px; animation: wx-pulse 4s ease-in-out infinite; }
  .wx-moon { fill: #ffb74d; transform-origin: 12px 12px; animation: wx-sway 6s ease-in-out infinite; }
  .wx-cloud { fill: #90a4ae; animation: wx-drift 6s ease-in-out infinite; }
  .wx-cloud.back { opacity: .55; animation-duration: 8s; animation-delay: -3s; }
  .wx-drop { stroke: #1e88e5; stroke-width: 1.8; stroke-linecap: round; animation: wx-fall 1.2s linear infinite; }
  .wx-drop.fast { animation-duration: .8s; }
  .wx-flake { fill: #4fc3f7; animation: wx-snow 2.6s linear infinite; }
  .wx-hail { fill: #b3e5fc; stroke: #4fc3f7; stroke-width: .6; animation: wx-fall 1s linear infinite; }
  .wx-drop:nth-of-type(2), .wx-flake:nth-of-type(2), .wx-hail:nth-of-type(2) { animation-delay: -.4s; }
  .wx-drop:nth-of-type(3), .wx-flake:nth-of-type(3), .wx-hail:nth-of-type(3) { animation-delay: -.8s; }
  .wx-bolt { fill: #ffc107; animation: wx-flash 2.4s ease-in-out infinite; }
  .wx-fog { stroke: #90a4ae; stroke-width: 1.6; stroke-linecap: round; animation: wx-drift 4s ease-in-out infinite; }
  .wx-fog.b { animation-delay: -2s; }
  @keyframes wx-spin { to { transform: rotate(360deg); } }
  @keyframes wx-pulse { 50% { transform: scale(1.08); } }
  @keyframes wx-sway { 50% { transform: rotate(-8deg); } }
  @keyframes wx-drift { 50% { transform: translateX(1.6px); } }
  @keyframes wx-fall { from { transform: translateY(-2px); opacity: 0; } 30% { opacity: 1; } to { transform: translateY(5px); opacity: 0; } }
  @keyframes wx-snow { from { transform: translate(0, -2px); opacity: 0; } 30% { opacity: 1; } to { transform: translate(1px, 5px); opacity: 0; } }
  @keyframes wx-flash { 0%, 60%, 100% { opacity: 1; } 70% { opacity: .2; } 80% { opacity: 1; } 88% { opacity: .3; } }
  @keyframes wx-float { 50% { transform: translateY(-2px); } }
  @keyframes wx-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  ha-card.still *, ha-card.still *::before { animation: none !important; }
  @media (prefers-reduced-motion: reduce) { ha-card * { animation: none !important; } }

`;

/* ---------------- Editor ---------------- */

class HaMoonWeatherCardEditor extends MoonEditorBase {
  get _defaults() {
    return { ...DEFAULTS };
  }

  get _labels() {
    return {
      entity: "Wetter-Entität",
      title: "Titel (leer = Name der Entität)",
      header_values: "Werte als Kacheln unter dem Kopf (bis zu 3)",
      temperature_entity: "Eigene Temperatur (optional)",
      icon: "Icon (leer = nach Wetterlage)",
      color: "Farbe (Automatisch = nach Wetterlage)",
      decimals: "Nachkommastellen der Temperatur",
      show_hourly: "Stundenleiste anzeigen",
      hourly_count: "Anzahl Stunden (inkl. Jetzt)",
      show_daily: "Tagesvorhersage anzeigen",
      daily_count: "Anzahl Tage",
      show_precipitation: "Regenwahrscheinlichkeit bei den Tagen",
      animate: "Animationen (Icons, Einblenden)",
    };
  }

  get _helpers() {
    return {
      header_values: "Die ersten drei gewählten Werte werden angezeigt",
      temperature_entity: "Z.B. ein eigener Aussensensor statt der Temperatur des Wetterdienstes",
    };
  }

  _schema() {
    return [
      { name: "entity", required: true, selector: { entity: { domain: "weather" } } },
      { name: "title", selector: { text: {} } },
      {
        name: "header_values",
        selector: {
          select: { multiple: true, mode: "list", options: HEADER_VALUES.map(([value, label]) => ({ value, label })) },
        },
      },
      {
        type: "expandable",
        name: "",
        title: "Vorhersage",
        icon: "mdi:calendar-clock",
        schema: [
          {
            type: "grid",
            name: "",
            schema: [
              { name: "show_hourly", selector: { boolean: {} } },
              { name: "hourly_count", selector: { number: { min: 2, max: 12, step: 1, mode: "box" } } },
              { name: "show_daily", selector: { boolean: {} } },
              { name: "daily_count", selector: { number: { min: 1, max: 10, step: 1, mode: "box" } } },
              { name: "show_precipitation", selector: { boolean: {} } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Darstellung",
        icon: "mdi:palette",
        schema: [
          { name: "temperature_entity", selector: { entity: { domain: "sensor", device_class: "temperature" } } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "icon", selector: { icon: {} } },
              {
                name: "color",
                selector: {
                  select: {
                    mode: "dropdown",
                    custom_value: true,
                    options: [
                      { value: "auto", label: "Automatisch" },
                      ...["amber", "orange", "deep-orange", "blue", "light-blue", "teal", "green", "purple", "blue-grey", "grey"].map(
                        (v) => ({ value: v, label: v })
                      ),
                    ],
                  },
                },
              },
              { name: "decimals", selector: { number: { min: 0, max: 2, step: 1, mode: "box" } } },
              { name: "animate", selector: { boolean: {} } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Farbe der Kacheln & Stundenleiste",
        icon: "mdi:format-color-fill",
        schema: [...summaryColorSchema()],
      },
      {
        type: "expandable",
        name: "",
        title: "Interaktionen",
        icon: "mdi:gesture-tap",
        schema: [...interactionsSchema().schema],
      },
    ];
  }
}

customElements.define("ha-moon-weather-card", HaMoonWeatherCard);
customElements.define("ha-moon-weather-card-editor", HaMoonWeatherCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-weather-card",
  name: "Moon Weather (Wetter)",
  description: "Wetter mit grosser Temperatur, frei wählbaren Werten, Stundenleiste und Tagesvorhersage",
  preview: true,
});

console.info(`%c HA-MOON-WEATHER-CARD %c v${VERSION} `, "background:#ffc107;color:#000", "");
}

/* ======== ha-moon-stat-tiles-card ======== */
{
/**
 * HA Moon Stat Tiles Card
 * Kennzahlen als Kacheln im Moon-Stil: Kopf mit Icon, Titel und optionalem Badge rechts,
 * darunter Kacheln (Icon, Bezeichnung, Wert) im Raster. Kachelfarbe global und pro Kachel wählbar.
 *
 * type: custom:ha-moon-stat-tiles-card
 * entity: sensor.pv_leistung          # optional – Icon und Klick im Kopf
 * title: Gesamtkapazität
 * subtitle: 18 Module · 5.4 kWp
 * badge_entity: sensor.pv_health      # optional – Badge rechts im Kopf
 * badge_name: Health
 * columns: 2
 * summary_color: amber                # Farbe aller Kacheln (leer = neutral), summary_color_custom, summary_opacity
 * tiles:
 *   - entity: sensor.pv_leistung
 *     name: Solarleistung
 *     icon: mdi:white-balance-sunny
 *     color: amber                    # eigene Farbe dieser Kachel (hervorgehoben)
 *   - entity: sensor.regen_jahr
 *     bars: 12m                       # Mini-Balken: 24h | 7d | 30d | 12m (aus der HA-Statistik)
 *     bars_stat: auto                 # auto (Summen: Änderung je Abschnitt, sonst Durchschnitt) | change | mean | max | min
 *   - entity: climate.wohnzimmer
 *     attribute: current_temperature  # Wert aus einem Attribut
 */


// Mini-Balken: Zeitraum → Statistik-Periode und Anzahl Balken
const BARS = {
  "24h": { period: "hour", n: 24 },
  "7d": { period: "day", n: 7 },
  "30d": { period: "day", n: 30 },
  "12m": { period: "month", n: 12 },
};
const BAR_STATS = ["change", "mean", "max", "min"];
const REFRESH_MS = 10 * 60 * 1000;

const DEFAULTS = {
  color: "amber",
  columns: 2,
};

const STRINGS = {
  de: { default_title: "Kennzahlen", unavailable: "Nicht verfügbar", no_tiles: "Keine Kacheln gewählt" },
  en: { default_title: "Statistics", unavailable: "Unavailable", no_tiles: "No tiles selected" },
};

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const tileOf = (e) => (typeof e === "string" ? { entity: e } : e || {});

class HaMoonStatTilesCard extends MoonCardBase {
  constructor() {
    super();
    this._sizeByContent = true;
    this._compactBelow = 300;
    this._bars = {}; // Index der Kachel → { vals, starts }
  }

  connectedCallback() {
    super.connectedCallback();
    this._timer = setInterval(() => this._fetchBars(), REFRESH_MS);
    this._fetchBars();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._timer);
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _tiles() {
    return (this._config?.tiles || []).map(tileOf).filter((r) => r.entity);
  }
  get _showHead() {
    const c = this._config || {};
    return !!(c.title || c.entity || c.badge_entity) || c.show_head === true;
  }
  get _columns() {
    return Math.max(1, Math.min(6, Number(this._config?.columns) || DEFAULTS.columns));
  }

  static getConfigElement() {
    return document.createElement("ha-moon-stat-tiles-card-editor");
  }

  static getStubConfig(hass) {
    const ids = Object.keys(hass?.states || {}).filter((id) => id.startsWith("sensor.")).slice(0, 4);
    return { title: "Kennzahlen", tiles: ids.map((entity) => ({ entity })) };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    if (config.tiles && !Array.isArray(config.tiles)) throw new Error("tiles muss eine Liste sein");
    this._config = { ...DEFAULTS, ...config };
    this._tileSig = null;
    const barSig = JSON.stringify(this._tiles.map((r) => [r.entity, r.bars, r.bars_stat]));
    if (barSig !== this._barSig) {
      this._barSig = barSig;
      this._bars = {};
      this._barsFetched = false;
    }
    this._render();
    this._fetchBars();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!old || this._watched.some((e) => old.states[e] !== hass.states[e])) this._render();
    if (!this._barsFetched) this._fetchBars();
  }

  get _watched() {
    const c = this._config || {};
    return [c.entity, c.badge_entity, ...this._tiles.map((r) => r.entity)].filter(Boolean);
  }

  /** Startgrösse, bis gemessen ist: Kopf 56px, Kachelzeile 64px (mit Balken 122px) */
  getCardSize() {
    const rows = Math.ceil(Math.max(1, this._tiles.length) / this._columns);
    const rowH = this._tiles.some((r) => BARS[r.bars]) ? 122 : 64;
    return Math.max(2, Math.ceil(((this._showHead ? 68 : 4) + rows * rowH + (rows - 1) * 8 + 12 - 2) / 64));
  }

  /* ---------------- Mini-Balken (HA-Statistik) ---------------- */

  /** Abschnitte eines Zeitraums: Startzeiten der Balken (letzter = laufender Abschnitt) */
  _barStarts(key) {
    const { period, n } = BARS[key];
    const now = new Date();
    const out = [];
    for (let k = n - 1; k >= 0; k--) {
      let d;
      if (period === "hour") {
        d = new Date(now);
        d.setMinutes(0, 0, 0);
        d.setHours(d.getHours() - k);
      } else if (period === "day") {
        d = startOfDay(now);
        d.setDate(d.getDate() - k);
      } else {
        d = new Date(now.getFullYear(), now.getMonth() - k, 1);
      }
      out.push(d);
    }
    return out;
  }

  _barStat(r) {
    if (BAR_STATS.includes(r.bars_stat)) return r.bars_stat;
    const sc = this._hass?.states[r.entity]?.attributes?.state_class;
    return sc === "total" || sc === "total_increasing" ? "change" : "mean";
  }

  async _fetchBars() {
    const h = this._hass;
    if (!h?.callWS || !this._config || !this.isConnected || this._barsBusy) return;
    const tiles = this._tiles.map((r, i) => ({ r, i })).filter(({ r }) => BARS[r.bars]);
    this._barsFetched = true;
    if (!tiles.length) return;
    this._barsBusy = true;
    const sig = this._barSig;
    const fresh = {};
    try {
      // Je Zeitraum eine Abfrage für alle Kacheln
      for (const key of [...new Set(tiles.map(({ r }) => r.bars))]) {
        const group = tiles.filter(({ r }) => r.bars === key);
        const starts = this._barStarts(key);
        const { period } = BARS[key];
        const ids = [...new Set(group.map(({ r }) => r.entity))];
        let stats = {};
        try {
          stats = await h.callWS({
            type: "recorder/statistics_during_period",
            start_time: starts[0].toISOString(),
            statistic_ids: ids,
            period,
            types: [...new Set(group.map(({ r }) => this._barStat(r)))],
          });
        } catch (e) {
          stats = {};
        }
        const idx = (t) => {
          const d = new Date(t);
          if (period === "month") return (d.getFullYear() - starts[0].getFullYear()) * 12 + d.getMonth() - starts[0].getMonth();
          if (period === "day") return Math.round((startOfDay(d) - starts[0]) / 86400e3);
          return Math.floor((t - starts[0]) / 3600e3);
        };
        for (const { r, i } of group) {
          const k = this._barStat(r);
          const vals = new Array(starts.length).fill(null);
          for (const row of stats?.[r.entity] || []) {
            const j = idx(toMs(row.start));
            if (j >= 0 && j < vals.length && row[k] != null) vals[j] = Number(row[k]);
          }
          fresh[i] = { key, starts, vals };
        }
      }
      // Konfiguration während der Abfrage geändert: Ergebnis gehört zu anderen Kacheln
      if (sig === this._barSig) Object.assign(this._bars, fresh);
    } finally {
      this._barsBusy = false;
      if (sig !== this._barSig) this._barsFetched = false;
      this._render();
    }
    if (!this._barsFetched) this._fetchBars();
  }

  _barLabel(key, d, full = false) {
    const loc = this._locale;
    try {
      if (key === "24h") return d.toLocaleTimeString(loc, { hour: "2-digit", minute: full ? "2-digit" : undefined });
      if (key === "7d") return d.toLocaleDateString(loc, { weekday: "short" });
      if (key === "30d") return d.toLocaleDateString(loc, full ? { day: "numeric", month: "short" } : { day: "numeric", month: "numeric" });
      return d.toLocaleDateString(loc, { month: "short", ...(full ? { year: "numeric" } : {}) });
    } catch (e) {
      return "";
    }
  }

  _barsHtml(r, i, unit) {
    const b = this._bars[i];
    if (!b) return "";
    const max = Math.max(...b.vals.map((v) => Math.abs(v ?? 0)), 0);
    const last = b.vals.length - 1;
    const bars = b.vals
      .map((v, j) => {
        const h = max > 0 && v ? Math.max(6, (Math.abs(v) / max) * 100) : 6;
        const tip = `${this._barLabel(b.key, b.starts[j], true)}: ${v == null ? "–" : `${this._fmt(v, Math.abs(v) < 10 ? 1 : 0)}${unit ? ` ${unit}` : ""}`}`;
        return `<i class="${j === last ? "now" : ""}${v ? "" : " zero"}" style="height:${h.toFixed(0)}%" title="${esc(tip)}"></i>`;
      })
      .join("");
    const mid = Math.floor(last / 2);
    const axis = [this._barLabel(b.key, b.starts[0]), b.key === "7d" ? "" : this._barLabel(b.key, b.starts[mid]), this._barLabel(b.key, b.starts[last])];
    return `<div class="t-bars">${bars}</div><div class="t-axis">${axis.map((a) => `<span>${esc(a)}</span>`).join("")}</div>`;
  }

  getGridOptions() {
    return { columns: 6, rows: this._gridRows(this.getCardSize()), min_columns: 3, min_rows: 2 };
  }

  /* ---------------- Formatierung ---------------- */

  _name(r) {
    if (r.name) return r.name;
    const st = this._hass.states[r.entity];
    if (!st) return r.entity;
    try {
      if (typeof this._hass.formatEntityName === "function") {
        const n = this._hass.formatEntityName(st, undefined);
        if (n) return n;
      }
    } catch (e) {
      /* ältere HA-Versionen */
    }
    return st.attributes?.friendly_name || r.entity;
  }

  /** Zustand oder Attribut als Text (mit Übersetzung und Einheit, wenn HA das anbietet) */
  _text(st, attr) {
    if (!st) return "";
    const h = this._hass;
    try {
      if (attr) {
        if (st.attributes?.[attr] == null) return "";
        if (h.formatEntityAttributeValue) return h.formatEntityAttributeValue(st, attr);
      } else if (h.formatEntityState) {
        const s = h.formatEntityState(st);
        if (s != null) return s;
      }
    } catch (e) {
      /* ältere HA-Versionen */
    }
    const raw = attr ? st.attributes[attr] : st.state;
    const v = Number(raw);
    const u = attr ? "" : st.attributes?.unit_of_measurement;
    if (raw !== "" && Number.isFinite(v)) {
      return `${this._fmt(v, String(raw).split(".")[1]?.length || 0)}${u ? ` ${u}` : ""}`;
    }
    return u ? `${raw} ${u}` : String(raw);
  }

  /** Wert als HTML mit kleiner Einheit (wie in den anderen Karten) */
  _valueHtml(text) {
    const m = String(text).match(/^(-?[\d'’.,\s]*\d)\s*([^\d].{0,11})$/);
    return m ? `${esc(m[1].trim())} <span class="unit">${esc(m[2])}</span>` : esc(text);
  }

  /** Icon wie die Tile-Karte (ha-state-icon), sonst eigenes Icon */
  _icon(el, st, icon) {
    if (st && customElements.get("ha-state-icon")) {
      let si = el.querySelector("ha-state-icon");
      if (!si) {
        si = document.createElement("ha-state-icon");
        el.replaceChildren(si);
      }
      si.hass = this._hass;
      si.stateObj = st;
      si.icon = icon || undefined;
      return;
    }
    const ic = icon || st?.attributes?.icon || "mdi:information-outline";
    if (el.dataset.icon !== ic) {
      el.dataset.icon = ic;
      el.innerHTML = `<ha-icon icon="${esc(ic)}"></ha-icon>`;
    }
  }

  /* ---------------- Darstellung ---------------- */

  _render() {
    if (!this._config) return;
    const c = this._config;
    const created = this._ensureCard(STYLE, `${HEADER_HTML}<div class="tiles"></div>`);
    const root = this.shadowRoot;
    if (created) this._attachTiles(root.querySelector(".tiles"));
    this._applyCommon();
    const card = root.querySelector("ha-card");
    card.classList.toggle("no-head", !this._showHead);
    const grid = root.querySelector(".tiles");
    grid.style.setProperty("--cols", this._columns);
    // Kachelfarbe wie die Zusammenfassung der anderen Karten (summary_color …)
    const bg = this._summaryBg();
    if (bg) card.style.setProperty("--moon-surface", bg);
    else card.style.removeProperty("--moon-surface");
    if (!this._hass) return;
    const h = this._hass;
    const t = this._t;

    // Kopf: Titel, Untertitel (leer = Zustand der Kopf-Entität), Badge rechts
    const headSt = c.entity ? h.states[c.entity] : null;
    root.querySelector(".title").textContent = c.title || (headSt ? this._name({ entity: c.entity }) : t.default_title);
    root.querySelector(".subtitle").textContent = c.subtitle ?? (headSt ? this._text(headSt) : "");
    const end = root.querySelector(".header-end");
    const bSt = c.badge_entity ? h.states[c.badge_entity] : null;
    const badge = bSt ? [c.badge_name, this._text(bSt, c.badge_attribute)].filter(Boolean).join(" ") : "";
    const badgeHtml = badge ? `<span class="badge">${esc(badge)}</span>` : "";
    if (end.dataset.sig !== badgeHtml) {
      end.dataset.sig = badgeHtml;
      end.innerHTML = badgeHtml;
    }

    // Kacheln nur bei geänderter Konfiguration neu aufbauen
    const tiles = this._tiles;
    const sig = JSON.stringify(tiles);
    if (this._tileSig !== sig) {
      this._tileSig = sig;
      grid.innerHTML = tiles.length
        ? tiles
            .map(
              (r, i) => `
          <div class="tile" data-i="${i}" tabindex="0">
            <div class="t-head">
              <div class="t-icon"></div>
              <div class="t-text"><div class="t-label"></div><div class="t-value"></div></div>
            </div>
            <div class="t-chart"></div>
          </div>`
            )
            .join("")
        : `<div class="empty">${esc(t.no_tiles)}</div>`;
    }
    tiles.forEach((r, i) => {
      const el = grid.children[i];
      if (!el) return;
      const st = h.states[r.entity];
      const unavailable = !st || st.state === "unavailable";
      el.classList.toggle("unavailable", unavailable);
      el.classList.toggle("tinted", !!r.color);
      if (r.color) el.style.setProperty("--tile-color", cssColor(r.color));
      else el.style.removeProperty("--tile-color");
      this._icon(el.querySelector(".t-icon"), st, r.icon);
      el.querySelector(".t-label").textContent = this._name(r);
      const v = unavailable ? t.unavailable : this._text(st, r.attribute);
      const html = unavailable ? esc(v) : this._valueHtml(v);
      const valEl = el.querySelector(".t-value");
      if (valEl.dataset.sig !== html) {
        valEl.dataset.sig = html;
        valEl.innerHTML = html;
      }
      // Mini-Balken unter dem Wert
      const chart = el.querySelector(".t-chart");
      const barsHtml = BARS[r.bars] ? this._barsHtml(r, i, st?.attributes?.unit_of_measurement) : "";
      chart.hidden = !BARS[r.bars];
      if (chart.dataset.sig !== barsHtml) {
        chart.dataset.sig = barsHtml;
        chart.innerHTML = barsHtml || `<div class="t-bars loading">${"<i></i>".repeat(BARS[r.bars]?.n || 0)}</div><div class="t-axis"><span>&nbsp;</span></div>`;
      }
    });
  }

  /** Kachel antippen: eigene Aktion oder Detailansicht; Gedrückthalten: hold_action */
  _attachTiles(grid) {
    let timer = null;
    let held = false;
    const tileEl = (ev) => ev.composedPath().find((n) => n.classList?.contains("tile"));
    const cfgOf = (el) => this._tiles[Number(el.dataset.i)];
    const fire = (r, action) => {
      const key = `${action}_action`;
      const cfg = r[key] || (action === "tap" ? { action: "more-info" } : null);
      if (!cfg || cfg.action === "none") return;
      this.dispatchEvent(
        new CustomEvent("hass-action", { bubbles: true, composed: true, detail: { config: { entity: r.entity, [key]: cfg }, action } })
      );
    };
    grid.addEventListener("pointerdown", (ev) => {
      const el = tileEl(ev);
      if (!el) return;
      ev.stopPropagation();
      held = false;
      clearTimeout(timer);
      const r = cfgOf(el);
      if (!r.hold_action) return;
      timer = setTimeout(() => {
        held = true;
        fire(r, "hold");
      }, 500);
    });
    const cancel = () => clearTimeout(timer);
    grid.addEventListener("pointerup", cancel);
    grid.addEventListener("pointerleave", cancel);
    grid.addEventListener("pointercancel", cancel);
    grid.addEventListener("click", (ev) => {
      const el = tileEl(ev);
      if (!el) return;
      ev.stopPropagation();
      clearTimeout(timer);
      if (held) return void (held = false);
      fire(cfgOf(el), "tap");
    });
    grid.addEventListener("keydown", (ev) => {
      const el = tileEl(ev);
      if (!el || (ev.key !== "Enter" && ev.key !== " ")) return;
      ev.preventDefault();
      fire(cfgOf(el), "tap");
    });
  }
}

const STYLE = `
  ha-card.no-head .header { display: none; }
  ha-card.no-head { padding-top: 12px; }
  .header-end { flex: none; display: flex; align-items: center; }
  .header-end:empty { display: none; }
  /* Badge rechts im Kopf, wie die Badges der anderen Karten */
  .badge {
    display: inline-flex; align-items: center; padding: 4px 12px; border-radius: var(--ha-border-radius-pill, 9999px);
    font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-medium, 500); white-space: nowrap;
    color: var(--primary-text-color); background: color-mix(in srgb, var(--moon-color) 20%, transparent);
  }

  /* Kacheln im Raster; übriger Platz der Rasterzelle verteilt sich auf die Kachelzeilen */
  .tiles {
    display: grid; grid-template-columns: repeat(var(--cols, 2), minmax(0, 1fr)); grid-auto-rows: 1fr;
    gap: 8px; margin-top: 12px; flex: 1 0 auto;
  }
  ha-card.no-head .tiles { margin-top: 0; }
  /* Kachel: Icon im farbigen Kreis, Bezeichnung und Wert; optional Mini-Balken darunter */
  .tile {
    --tc: var(--tile-color, var(--moon-color));
    min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 10px;
    padding: 12px; border-radius: var(--ha-card-border-radius, 12px); cursor: pointer; outline: none;
    background: var(--moon-surface, color-mix(in srgb, var(--primary-text-color) 5%, transparent));
    -webkit-tap-highlight-color: transparent; transition: filter .2s, background .2s;
  }
  /* Eigene Farbe der Kachel: hervorgehoben */
  .tile.tinted { background: color-mix(in srgb, var(--tile-color) 16%, transparent); }
  @media (hover: hover) { .tile:hover { filter: brightness(0.96); } }
  .tile:focus-visible { box-shadow: 0 0 0 2px var(--primary-color); }
  .tile.unavailable { opacity: .5; }
  .t-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .t-icon {
    width: 32px; height: 32px; flex: none; border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 18px;
    color: var(--tc); background: color-mix(in srgb, var(--tc) 20%, transparent);
  }
  .t-icon ha-icon, .t-icon ha-state-icon {
    display: flex; align-items: center; justify-content: center; width: 18px; height: 18px; line-height: 0;
  }
  .t-text { min-width: 0; flex: 1; }
  .t-label {
    font-size: var(--ha-font-size-s, 12px); line-height: 1.3; color: var(--secondary-text-color);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .t-value {
    font-size: var(--ha-font-size-l, 18px); font-weight: var(--ha-font-weight-bold, 600); line-height: 1.3;
    color: var(--primary-text-color); font-variant-numeric: tabular-nums;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .t-value .unit { font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500); color: var(--secondary-text-color); }

  /* Mini-Balken: aktueller Abschnitt kräftig, übrige blass */
  .t-chart[hidden] { display: none; }
  /* Balken füllen den freien Platz der Kachel (mind. 30px) */
  .t-chart { flex: 1 0 auto; display: flex; flex-direction: column; min-height: 44px; }
  .t-bars { flex: 1 0 30px; display: flex; align-items: flex-end; gap: 3px; }
  .t-bars i {
    flex: 1; min-width: 0; height: 6%; border-radius: 2px 2px 1px 1px;
    background: color-mix(in srgb, var(--tc) 32%, transparent);
    transform-origin: bottom; animation: t-grow .7s cubic-bezier(.2, .8, .2, 1) both;
    transition: height .5s ease, background .2s;
  }
  .t-bars i.zero { background: color-mix(in srgb, var(--tc) 16%, transparent); }
  .t-bars i.now { background: var(--tc); }
  @media (hover: hover) { .t-bars i:hover { background: var(--tc); } }
  .t-bars.loading i { animation: none; background: color-mix(in srgb, var(--primary-text-color) 6%, transparent); }
  .t-axis {
    display: flex; justify-content: space-between; gap: 4px; margin-top: 3px;
    font-size: 10px; line-height: 1.2; color: var(--secondary-text-color); white-space: nowrap;
  }
  @keyframes t-grow { from { transform: scaleY(0); } }
  @media (prefers-reduced-motion: reduce) { .t-bars i { animation: none; } }
  .compact .t-bars { gap: 2px; }
  ha-card.compact .tile { padding: 10px; }
  ha-card.compact .t-value { font-size: var(--ha-font-size-m, 16px); }
  ha-card.compact .t-icon { width: 28px; height: 28px; }
  .empty { grid-column: 1 / -1; padding: 16px 0; text-align: center; color: var(--secondary-text-color); font-size: 14px; }
`;

/* ---------------- Editor ---------------- */

class HaMoonStatTilesCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      tiles: {
        title: "Kacheln",
        subTitle: "Kachel bearbeiten",
        addLabel: "Kachel hinzufügen",
        newItem: (entity) => ({ entity }),
        swatch: (item) => (item.color ? cssColor(item.color) : "var(--secondary-text-color)"),
        labels: {
          entity: "Entität",
          name: "Bezeichnung (leer = Name der Entität)",
          icon: "Icon (leer = Icon der Entität)",
          color: "Farbe der Kachel (leer = Kartenfarbe, neutraler Hintergrund)",
          attribute: "Wert aus Attribut (leer = Zustand)",
          bars: "Mini-Balken",
          bars_stat: "Wert je Balken",
          tap_action: "Aktion beim Antippen (leer = Detailansicht)",
          hold_action: "Aktion beim Gedrückthalten",
        },
        itemSchema: (item) => [
          { name: "entity", required: true, selector: { entity: {} } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "name", selector: { text: {} } },
              { name: "icon", selector: { icon: {} } },
              { name: "color", selector: { ui_color: {} } },
              { name: "attribute", selector: { attribute: { entity_id: item.entity } } },
            ],
          },
          {
            type: "grid",
            name: "",
            schema: [
              {
                name: "bars",
                selector: {
                  select: {
                    mode: "dropdown",
                    options: [
                      { value: "none", label: "Keine" },
                      { value: "24h", label: "24 Stunden" },
                      { value: "7d", label: "7 Tage" },
                      { value: "30d", label: "30 Tage" },
                      { value: "12m", label: "12 Monate" },
                    ],
                  },
                },
              },
              {
                name: "bars_stat",
                selector: {
                  select: {
                    mode: "dropdown",
                    options: [
                      { value: "auto", label: "Automatisch" },
                      { value: "change", label: "Änderung (Summe je Abschnitt)" },
                      { value: "mean", label: "Durchschnitt" },
                      { value: "max", label: "Maximum" },
                      { value: "min", label: "Minimum" },
                    ],
                  },
                },
              },
            ],
          },
          { name: "tap_action", selector: { ui_action: { default_action: "more-info" } } },
          { name: "hold_action", selector: { ui_action: { default_action: "none" } } },
        ],
      },
    };
  }

  get _defaults() {
    return { ...DEFAULTS };
  }

  get _labels() {
    return {
      entity: "Entität im Kopf (optional – Icon und Klick)",
      title: "Titel",
      subtitle: "Untertitel (leer = Zustand der Kopf-Entität)",
      badge_entity: "Badge rechts im Kopf (optional)",
      badge_name: "Text vor dem Badge-Wert (z.B. Health)",
      columns: "Spalten",
      icon: "Icon",
      color: "Farbe (Icon und Badge)",
    };
  }

  _schema() {
    return [
      {
        type: "grid",
        name: "",
        schema: [
          { name: "title", selector: { text: {} } },
          { name: "subtitle", selector: { text: {} } },
        ],
      },
      { name: "entity", selector: { entity: {} } },
      { type: "moon_list", name: "tiles" },
      {
        type: "expandable",
        name: "",
        title: "Badge",
        icon: "mdi:label-outline",
        schema: [
          { name: "badge_entity", selector: { entity: {} } },
          { name: "badge_name", selector: { text: {} } },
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
              { name: "color", selector: { ui_color: { default_color: DEFAULTS.color } } },
              { name: "columns", selector: { number: { min: 1, max: 6, step: 1, mode: "box" } } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Farbe der Kacheln",
        icon: "mdi:format-color-fill",
        schema: [...summaryColorSchema()],
      },
      interactionsSchema(),
    ];
  }
}

customElements.define("ha-moon-stat-tiles-card", HaMoonStatTilesCard);
customElements.define("ha-moon-stat-tiles-card-editor", HaMoonStatTilesCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-stat-tiles-card",
  name: "Moon Stat Tiles (Kennzahlen-Kacheln)",
  description: "Kennzahlen als Kacheln mit Icon, Bezeichnung und Wert – Kachelfarbe wählbar",
  preview: true,
});

console.info(`%c HA-MOON-STAT-TILES-CARD %c v${VERSION} `, "background:#ffc107;color:#000", "");
}

/* ======== ha-moon-camera-card ======== */
{
/**
 * HA Moon Camera Card
 * Kamerabild oben, Ereignis-Timeline von LLM Vision unten. Antippen eines Ereignisses zeigt
 * dessen Schlüsselbild mit Beschreibung im Bildbereich, „Live“ führt zurück.
 *
 * type: custom:ha-moon-camera-card
 * entity: camera.aussenkamera
 * camera_view: auto              # auto = Standbild alle 10 s, live = Videostream
 * aspect_ratio: "16:9"           # Bildformat: 16:9, 4:3, 1:1 … oder auto (wie die Kamera)
 * fit_mode: cover                # cover = ausfüllen (beschneiden), contain = ganzes Bild
 * timeline_entity: calendar.llm_vision_timeline
 * cameras: [camera.aussenkamera_standardauflosung]   # optional: nur Ereignisse dieser Kameras
 * max_events: 5
 * days: 7
 */


const DEFAULTS = {
  icon: "",
  color: "deep-orange",
  camera_view: "auto",
  aspect_ratio: "16:9",
  fit_mode: "cover",
  refresh_interval: 10,
  timeline_entity: "calendar.llm_vision_timeline",
  max_events: 5,
  days: 7,
  show_timeline: true,
  show_thumbnails: false,
  show_clock: true,
  show_controls: true,
  show_zoom: true,
  hide_no_activity: true,
  animate: true,
};

/** Bildformat aus „16:9“, „16/9“, „1.78“ oder „56.25%“ (Höhe in % der Breite, wie die HA-Bildkarten).
 * Gibt eine CSS-aspect-ratio zurück, null bei ungültiger Angabe oder „auto“ */
function parseRatio(v) {
  // YAML 1.1 liest unquotiertes 16:9 als Sexagesimalzahl (16·60+9 = 969): zurückrechnen
  if (typeof v === "number" && v >= 60 && Number.isInteger(v)) return `${Math.floor(v / 60)} / ${v % 60 || 1}`;
  const s = String(v ?? "").trim().toLowerCase();
  if (!s || s === "auto") return null;
  let m = /^(\d+(?:[.,]\d+)?)\s*[:/x]\s*(\d+(?:[.,]\d+)?)$/.exec(s);
  if (m) {
    const w = parseFloat(m[1].replace(",", ".")), h = parseFloat(m[2].replace(",", "."));
    return w > 0 && h > 0 ? `${w} / ${h}` : null;
  }
  m = /^(\d+(?:[.,]\d+)?)\s*%$/.exec(s);
  if (m) {
    const pct = parseFloat(m[1].replace(",", "."));
    return pct > 0 ? `100 / ${pct}` : null;
  }
  const n = parseFloat(s.replace(",", "."));
  return n > 0 ? `${n} / 1` : null;
}

const STRINGS = {
  de: {
    default_title: "Kamera",
    live: "Live",
    today: "Heute",
    yesterday: "Gestern",
    none: "Keine Ereignisse",
    no_timeline: "LLM Vision Timeline nicht gefunden",
    no_camera: "Keine Kamera gewählt – bitte im Editor auswählen",
    unavailable: "Kamera nicht verfügbar",
    last: "Letztes Ereignis",
    back_live: "Zurück zum Livebild",
    fullscreen: "Vollbild",
    zoom_in: "Vergrössern",
    zoom_out: "Verkleinern",
    more_info: "Details",
    events: "Ereignisse",
  },
  en: {
    default_title: "Camera",
    live: "Live",
    today: "Today",
    yesterday: "Yesterday",
    none: "No events",
    no_timeline: "LLM Vision timeline not found",
    no_camera: "No camera selected – choose one in the editor",
    unavailable: "Camera unavailable",
    last: "Last event",
    back_live: "Back to live view",
    fullscreen: "Fullscreen",
    zoom_in: "Zoom in",
    zoom_out: "Zoom out",
    more_info: "Details",
    events: "Events",
  },
};

const RELOAD_MS = 5 * 60 * 1000;
const FRAME_TTL = 2.5 * 3600 * 1000;
const NO_ACTIVITY = /no activity|keine aktivit|nichts erkannt|no motion/i;

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const camIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/></svg>`;

/** Icon je Ereignis: Kategorie von LLM Vision, sonst Stichworte im Titel */
const ICON_RULES = [
  [/deliver|paket|lieferung|post\b|package|parcel|kurier|courier/i, "mdi:package-variant-closed"],
  [/vehicle|fahrzeug|auto\b|car\b|truck|lkw|lieferwagen|van\b|motorrad|motorcycle|velo|fahrrad|bike|bicycle/i, "mdi:car"],
  [/person|people|mensch|mann\b|frau\b|kind|child|man\b|woman|besucher|visitor|jemand|someone/i, "mdi:account"],
  [/hund|dog/i, "mdi:dog"],
  [/katze|cat\b/i, "mdi:cat"],
  [/vogel|bird/i, "mdi:bird"],
  [/animal|tier|fuchs|fox|igel|reh|deer/i, "mdi:paw"],
  [/nature|wetter|weather|regen|rain|schnee|snow|wind|baum|tree/i, "mdi:weather-partly-cloudy"],
];
const CATEGORY_ICONS = {
  delivery: "mdi:package-variant-closed",
  vehicle: "mdi:car",
  person: "mdi:account",
  animal: "mdi:paw",
  nature: "mdi:weather-partly-cloudy",
};
function eventIcon(ev) {
  const cat = String(ev.category || "").toLowerCase();
  const text = `${ev.label || ""} ${ev.title || ""}`;
  for (const [re, icon] of ICON_RULES) if (re.test(text)) return icon;
  return CATEGORY_ICONS[cat] || "mdi:motion-sensor";
}

const MDI_MORE = "mdi:dots-horizontal";
const ZOOM_MAX = 4;
const ACTIVE_STATES = new Set(["on", "open", "opening", "unlocked", "playing", "active", "home", "heat", "cool", "heat_cool"]);

/** Eigene Knöpfe im Bild: Liste aus der Konfiguration (Text = nur Entität) */
const buttonsOf = (c) => (Array.isArray(c?.buttons) ? c.buttons : []).map((b) => (typeof b === "string" ? { entity: b } : b || {}));

/** Standardaktion je Domäne: Taster drücken, Skript/Szene starten, sonst umschalten */
function defaultTap(entity) {
  const d = String(entity || "").split(".")[0];
  if (!entity) return { action: "none" };
  if (d === "button" || d === "input_button") return { action: "perform-action", perform_action: `${d}.press`, target: { entity_id: entity } };
  if (d === "script" || d === "scene") return { action: "perform-action", perform_action: `${d}.turn_on`, target: { entity_id: entity } };
  return { action: "toggle" };
}

/** Startzeit eines Kalender-Ereignisses (Zeichenkette oder { dateTime | date }) */
const evTime = (t) => (typeof t === "string" ? t : t?.dateTime || t?.date || "");

class HaMoonCameraCard extends MoonCardBase {
  constructor() {
    super();
    this._sizeByContent = true;
    this._events = [];
    this._loadedAt = 0;
    this._frames = new Map();
    this._rows = new Map();
    this._selected = null;
    this._tick = 0;
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _fallbackIcon() {
    return camIcon;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-camera-card-editor");
  }

  static getStubConfig(hass) {
    const cam = Object.keys(hass?.states || {}).find((e) => e.startsWith("camera."));
    return { entity: cam || "camera.example" };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    const prev = this._config;
    this._config = { ...DEFAULTS, ...config };
    const c = this._config;
    if (
      !prev ||
      prev.timeline_entity !== c.timeline_entity ||
      prev.days !== c.days ||
      prev.max_events !== c.max_events ||
      JSON.stringify(prev.cameras) !== JSON.stringify(c.cameras)
    ) {
      this._loadedAt = 0;
      this._rows.clear();
      this._animDone = false;
    }
    if (prev && (prev.camera_view !== c.camera_view || prev.entity !== c.entity)) this._resetView();
    if (prev && prev.refresh_interval !== c.refresh_interval && this.isConnected) this._startRefresh();
    this._render();
    if (this._hass) this._load();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    const c = this._config;
    if (!c) return;
    if (!old) {
      this._render();
      this._load();
      return;
    }
    const tl = c.timeline_entity;
    // Neues Ereignis: Kalender-Entität ändert sich → Liste neu laden (kurz entprellt)
    if (tl && old.states[tl] !== hass.states[tl]) {
      clearTimeout(this._reloadTimer);
      this._reloadTimer = setTimeout(() => this._load(true), 1500);
    }
    if (Date.now() - this._loadedAt > RELOAD_MS) this._load();
    if (old.states[c.entity] !== hass.states[c.entity]) this._render();
    else if (buttonsOf(c).some((b) => b.entity && old.states[b.entity] !== hass.states[b.entity])) this._renderButtons();
    else if (this._stream) this._stream.hass = hass;
  }

  connectedCallback() {
    super.connectedCallback();
    this._clock = setInterval(() => this._updateClock(), 1000);
    this._startRefresh();
    if (this._config && this._hass) this._render();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._clock);
    clearInterval(this._refresh);
    clearTimeout(this._reloadTimer);
  }

  getCardSize() {
    return 6 + (this._config?.show_timeline === false ? 0 : this._shownCount);
  }

  getGridOptions() {
    const rows = 5 + (this._config?.show_timeline === false ? 0 : Math.ceil(this._shownCount * 1.05));
    return { columns: 6, rows: this._gridRows(rows), min_columns: 4, min_rows: 4 };
  }

  get _shownCount() {
    return Math.max(1, Math.min(this._events.length || 3, Number(this._config?.max_events) || 5));
  }

  /* ---------------- Daten ---------------- */

  get _cameraFilter() {
    const c = this._config.cameras;
    return (Array.isArray(c) ? c : c ? [c] : []).filter(Boolean).map((x) => String(x).toLowerCase());
  }

  async _load(force = false) {
    const c = this._config;
    if (!this._hass || !c || c.show_timeline === false || this._loading) return;
    if (!force && Date.now() - this._loadedAt < RELOAD_MS && this._loadedAt) return;
    this._loading = true;
    this._loadedAt = Date.now();
    const max = Math.max(1, Number(c.max_events) || 5);
    const days = Math.max(1, Number(c.days) || 7);
    const cams = this._cameraFilter;
    let events = null;
    try {
      // LLM Vision ≥ 1.4: eigene Schnittstelle mit Schlüsselbild, Kamera und Kategorie
      if (this._restOk !== false) {
        try {
          const p = new URLSearchParams({ limit: String(Math.max(max * 3, 20)), days: String(days) });
          if (cams.length) p.set("cameras", cams.join(","));
          const data = await this._hass.callApi("GET", `llmvision/timeline/events?${p}`);
          events = (Array.isArray(data?.events) ? data.events : []).map((e) => ({
            id: e.uid || `${e.start}|${e.title}`,
            title: e.title,
            description: e.description,
            start: e.start,
            end: e.end,
            key_frame: e.key_frame,
            camera: e.camera_name,
            category: e.category,
            label: e.label,
          }));
          this._restOk = true;
        } catch (err) {
          if (this._restOk) throw err;
          this._restOk = false;
        }
      }
      // Ältere Versionen: Kalender (ohne Schlüsselbild – nur das letzte Ereignis hat eines)
      if (!events) events = await this._loadCalendar(days);
      events = events
        .filter((e) => e.start)
        .filter((e) => !cams.length || !e.camera || cams.includes(String(e.camera).toLowerCase()))
        .filter((e) => c.hide_no_activity === false || !NO_ACTIVITY.test(e.title || ""))
        .sort((a, b) => new Date(b.start) - new Date(a.start))
        .slice(0, max);
      this._events = events;
      this._error = null;
      if (this._selected && !events.some((e) => e.id === this._selected)) this._selected = null;
    } catch (err) {
      this._error = this._t.no_timeline;
      console.warn("ha-moon-camera-card: Timeline", err);
    } finally {
      this._loading = false;
      this._render();
    }
  }

  async _loadCalendar(days) {
    const tl = this._config.timeline_entity;
    if (!tl || !this._hass.states[tl]) throw new Error("timeline entity missing");
    const end = new Date(Date.now() + 3600 * 1000);
    const start = new Date(end.getTime() - days * 86400 * 1000 - 3600 * 1000);
    const list = await this._hass.callApi(
      "GET",
      `calendars/${tl}?start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`
    );
    const a = this._hass.states[tl].attributes || {};
    return (list || []).map((e) => {
      const s = evTime(e.start);
      const ev = {
        id: e.uid || `${s}|${e.summary}`,
        title: e.summary,
        description: e.description,
        start: s,
        end: evTime(e.end),
      };
      // Das jüngste Ereignis steht auch in den Attributen – mit Schlüsselbild und Kamera
      if (a.starts && Math.abs(new Date(a.starts) - new Date(s)) < 2000) {
        ev.key_frame = a.key_frame;
        ev.camera = a.camera_name;
      }
      return ev;
    });
  }

  /** Schlüsselbild → URL: Medienpfad über media_source auflösen (signiert), sonst direkt */
  _frameUrl(path) {
    if (!path) return Promise.resolve(null);
    if (/^(https?:|data:|blob:)/i.test(path)) return Promise.resolve(path);
    const hit = this._frames.get(path);
    if (hit && Date.now() - hit.at < FRAME_TTL) return hit.p;
    const rel = String(path).replace(/^\/?media\/(local\/)?/, "");
    const id = path.startsWith("media-source://") ? path : `media-source://media_source/local/${rel}`;
    const p = this._hass
      .callWS({ type: "media_source/resolve_media", media_content_id: id, expires: 3 * 3600 })
      .then((r) => (r?.url ? this._hass.hassUrl?.(r.url) || r.url : path))
      .catch(() => path);
    this._frames.set(path, { at: Date.now(), p });
    return p;
  }

  /* ---------------- Kamera ---------------- */

  get _cam() {
    return this._hass?.states[this._config?.entity];
  }

  _resetView() {
    this._stream?.remove();
    this._stream = null;
    this._img = null;
    const v = this.shadowRoot.querySelector(".view");
    if (v) v.innerHTML = "";
  }

  _startRefresh() {
    clearInterval(this._refresh);
    const s = Math.max(2, Number(this._config?.refresh_interval) || 10);
    this._refresh = setInterval(() => {
      if (this._config?.camera_view !== "live" && !document.hidden) this._updateSnapshot(true);
    }, s * 1000);
  }

  _snapshotUrl(bust) {
    const st = this._cam;
    if (!st) return "";
    let url = st.attributes.entity_picture;
    if (!url && st.attributes.access_token) {
      url = `/api/camera_proxy/${st.entity_id}?token=${st.attributes.access_token}`;
    }
    if (!url) return "";
    if (bust) url += `${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
    return this._hass.hassUrl?.(url) || url;
  }

  _updateSnapshot(bust = false) {
    const view = this.shadowRoot.querySelector(".view");
    if (!view) return;
    if (!this._img) {
      this._img = document.createElement("img");
      this._img.alt = "";
      this._img.addEventListener("load", () => view.classList.add("ready"));
      view.replaceChildren(this._img);
    }
    // Neues Bild erst vorladen, dann tauschen – kein Flackern
    const url = this._snapshotUrl(bust);
    if (!url) return;
    if (!bust) {
      if (this._img.dataset.base !== this._cam?.attributes.entity_picture) {
        this._img.dataset.base = this._cam?.attributes.entity_picture || "";
        this._img.src = url;
      }
      return;
    }
    const pre = new Image();
    pre.onload = () => {
      if (this._img) this._img.src = url;
    };
    pre.src = url;
  }

  async _updateLive() {
    const view = this.shadowRoot.querySelector(".view");
    if (!view) return;
    if (!customElements.get("ha-camera-stream")) {
      if (!this._streamLoading) {
        this._streamLoading = true;
        this._loadStreamElement().then(() => this._render());
      }
      this._updateSnapshot();
      return;
    }
    if (!this._stream) {
      this._img = null;
      this._stream = document.createElement("ha-camera-stream");
      this._stream.muted = true;
      this._stream.controls = false;
      this._stream.allowExoPlayer = true;
      view.replaceChildren(this._stream);
      view.classList.add("ready");
    }
    this._stream.hass = this._hass;
    if (this._stream.stateObj !== this._cam) this._stream.stateObj = this._cam;
  }

  /** ha-camera-stream ist nicht immer geladen: über eine eingebaute Bildkarte nachladen */
  async _loadStreamElement() {
    try {
      if (!window.loadCardHelpers) return;
      const helpers = await window.loadCardHelpers();
      const el = await helpers.createCardElement({ type: "picture-entity", entity: this._config.entity, camera_view: "live" });
      el.hass = this._hass;
      el.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden";
      this.shadowRoot.append(el);
      await Promise.race([customElements.whenDefined("ha-camera-stream"), new Promise((r) => setTimeout(r, 6000))]);
      el.remove();
    } catch (e) {
      /* Standbild bleibt */
    }
  }

  /* ---------------- Darstellung ---------------- */

  _render() {
    const c = this._config;
    if (!c) return;
    const t = this._t;
    if (
      this._ensureCard(
        STYLE,
        `${HEADER_HTML}
        <div class="media">
          <div class="stage">
            <div class="view"></div>
            <img class="frame" alt="" hidden>
          </div>
          <div class="placeholder" hidden></div>
          <div class="shade"></div>
          <div class="chip state"><span class="dot"></span><span class="state-txt"></span><span class="zl" hidden></span></div>
          <div class="chip clock"></div>
          <div class="caption" hidden><div class="c-title"></div><div class="c-desc"></div></div>
          <div class="cbtns" hidden></div>
          <div class="zoom">
            <button class="zbtn z-in" type="button"><ha-icon icon="mdi:plus"></ha-icon></button>
            <button class="zbtn z-out" type="button"><ha-icon icon="mdi:minus"></ha-icon></button>
          </div>
          <div class="ctrls">
            <button class="btn live-btn" type="button"><ha-icon icon="mdi:record-circle-outline"></ha-icon></button>
            <button class="btn fs-btn" type="button"><ha-icon icon="mdi:arrow-expand"></ha-icon></button>
          </div>
        </div>
        <div class="list"></div>`
      )
    ) {
      this._wire();
    }
    this._applyCommon();
    const root = this.shadowRoot;
    const card = root.querySelector("ha-card");
    card.classList.toggle("still", c.animate === false);
    root.querySelector(".live-btn").title = t.back_live;
    root.querySelector(".fs-btn").title = t.fullscreen;
    root.querySelector(".z-in").title = t.zoom_in;
    root.querySelector(".z-out").title = t.zoom_out;
    this._renderHeaderEnd();

    // Kamerabild: Format und Füllung
    this._applyRatio();
    root.querySelector(".media").classList.toggle("contain", c.fit_mode === "contain");
    const st = this._cam;
    const ok = st && st.state !== "unavailable";
    const ph = root.querySelector(".placeholder");
    ph.hidden = !!ok;
    ph.textContent = !c.entity ? t.no_camera : t.unavailable;
    if (ok) {
      if (c.camera_view === "live") this._updateLive();
      else {
        if (this._stream) this._resetView();
        this._updateSnapshot();
      }
    }
    root.querySelector(".ctrls").hidden = c.show_controls === false;
    root.querySelector(".clock").hidden = c.show_clock === false;
    root.querySelector(".zoom").hidden = c.show_zoom === false;
    if (c.show_zoom === false && this._zoom > 1) this._setZoom(1);
    this._renderButtons();
    this._applyZoom();
    this._renderSelection();
    this._renderList();
    this._updateClock();
  }

  /** Bildformat setzen; „auto“ misst das Standbild der Kamera einmal (Seitenverhältnis wie die Kamera) */
  _applyRatio() {
    const media = this.shadowRoot.querySelector(".media");
    const c = this._config;
    const auto = String(c.aspect_ratio ?? "").trim().toLowerCase() === "auto";
    let ratio = auto ? null : parseRatio(c.aspect_ratio);
    if (auto) {
      const key = c.entity;
      if (this._nativeRatio?.key === key) ratio = this._nativeRatio.ratio;
      else if (this._measuringRatio !== key && this._hass) {
        const url = this._snapshotUrl(false);
        if (url) {
          this._measuringRatio = key;
          const img = new Image();
          img.onload = () => {
            this._measuringRatio = null;
            if (img.naturalWidth && img.naturalHeight) {
              this._nativeRatio = { key, ratio: `${img.naturalWidth} / ${img.naturalHeight}` };
              if (this._config?.entity === key) this._applyRatio();
            }
          };
          img.onerror = () => (this._measuringRatio = null);
          img.src = url;
        }
      }
    }
    const val = ratio || "16 / 9";
    if (media.style.aspectRatio !== val) media.style.aspectRatio = val;
  }

  _renderHeaderEnd() {
    const root = this.shadowRoot;
    const c = this._config;
    const sub = root.querySelector(".subtitle");
    const last = this._events[0];
    let text = c.subtitle;
    if (!text) {
      if (last) text = `${this._t.last} · ${this._fmtWhen(last.start, true)}`;
      else if (this._cam) {
        try {
          text = this._hass.formatEntityState?.(this._cam) || this._cam.state;
        } catch (e) {
          text = this._cam.state;
        }
      } else text = "";
    }
    sub.textContent = text;
    const end = root.querySelector(".header-end");
    if (!end.firstChild) {
      end.innerHTML = `<button class="round more" type="button"><ha-icon icon="${MDI_MORE}"></ha-icon></button>`;
      end.firstChild.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this._moreInfo();
      });
    }
    end.firstChild.title = this._t.more_info;
  }

  _moreInfo() {
    if (!this._config.entity) return;
    this.dispatchEvent(
      new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: this._config.entity } })
    );
  }

  _wire() {
    const root = this.shadowRoot;
    root.querySelector(".live-btn").addEventListener("click", (ev) => {
      ev.stopPropagation();
      this._select(null);
    });
    root.querySelector(".fs-btn").addEventListener("click", (ev) => {
      ev.stopPropagation();
      const m = root.querySelector(".media");
      if (document.fullscreenElement) document.exitFullscreen?.();
      else (m.requestFullscreen || m.webkitRequestFullscreen)?.call(m);
    });
    const media = root.querySelector(".media");
    const zoomBtn = (sel, d) =>
      root.querySelector(sel).addEventListener("click", (ev) => {
        ev.stopPropagation();
        this._setZoom((this._zoom || 1) + d);
      });
    zoomBtn(".z-in", 0.5);
    zoomBtn(".z-out", -0.5);
    // Trackpad-Pinch (Strg + Mausrad) zoomt, normales Scrollen bleibt der Seite
    media.addEventListener(
      "wheel",
      (ev) => {
        if (!ev.ctrlKey || this._config.show_zoom === false) return;
        ev.preventDefault();
        this._setZoom((this._zoom || 1) - Math.sign(ev.deltaY) * 0.5);
      },
      { passive: false }
    );
    // Gezoomt: Bild mit Maus/Finger verschieben
    let drag = null;
    media.addEventListener("pointerdown", (ev) => {
      if ((this._zoom || 1) <= 1 || ev.button !== 0) return;
      if (ev.composedPath().some((n) => n.tagName === "BUTTON")) return;
      drag = { x: ev.clientX, y: ev.clientY, px: this._pan.x, py: this._pan.y, id: ev.pointerId };
      this._panMoved = false;
    });
    media.addEventListener("pointermove", (ev) => {
      if (!drag || ev.pointerId !== drag.id) return;
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!this._panMoved && Math.hypot(dx, dy) < 4) return;
      if (!this._panMoved) {
        this._panMoved = true;
        media.setPointerCapture?.(ev.pointerId);
        media.classList.add("panning");
      }
      const z = this._zoom;
      this._pan = { x: drag.px + dx / z, y: drag.py + dy / z };
      this._applyZoom();
    });
    const endDrag = () => {
      drag = null;
      media.classList.remove("panning");
    };
    media.addEventListener("pointerup", endDrag);
    media.addEventListener("pointercancel", endDrag);
    // Bild antippen: im Ereignis zurück zu Live, sonst Details der Kamera
    media.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (this._panMoved) return void (this._panMoved = false);
      if (this._selected) this._select(null);
      else this._moreInfo();
    });
    root.querySelector(".frame").addEventListener("load", (ev) => ev.target.classList.add("ready"));
  }

  /* ---------- Digitaler Zoom ---------- */

  _setZoom(z) {
    this._zoom = Math.max(1, Math.min(ZOOM_MAX, Math.round(z * 2) / 2));
    if (this._zoom === 1) this._pan = { x: 0, y: 0 };
    this._applyZoom();
  }

  _applyZoom() {
    const root = this.shadowRoot;
    const stage = root.querySelector(".stage");
    const media = root.querySelector(".media");
    if (!stage) return;
    const z = this._zoom || 1;
    const p = this._pan || (this._pan = { x: 0, y: 0 });
    // Verschieben nur so weit, dass kein Rand sichtbar wird
    const mx = (media.clientWidth * (z - 1)) / (2 * z);
    const my = (media.clientHeight * (z - 1)) / (2 * z);
    p.x = Math.max(-mx, Math.min(mx, p.x));
    p.y = Math.max(-my, Math.min(my, p.y));
    stage.style.transform = z > 1 ? `scale(${z}) translate(${p.x}px, ${p.y}px)` : "";
    media.classList.toggle("zoomed", z > 1);
    const zl = root.querySelector(".zl");
    zl.hidden = z <= 1;
    zl.textContent = `${z.toLocaleString(this._locale)}×`;
    root.querySelector(".z-in").disabled = z >= ZOOM_MAX;
    root.querySelector(".z-out").disabled = z <= 1;
  }

  /* ---------- Eigene Knöpfe (z.B. Scheinwerfer) ---------- */

  _renderButtons() {
    const wrap = this.shadowRoot.querySelector(".cbtns");
    if (!wrap) return;
    const list = buttonsOf(this._config);
    const sig = JSON.stringify(list);
    if (wrap._sig !== sig) {
      wrap._sig = sig;
      wrap.replaceChildren(...list.map((_, i) => this._makeButton(i)));
    }
    wrap.hidden = !list.length;
    list.forEach((b, i) => {
      const el = wrap.children[i];
      const st = b.entity ? this._hass?.states[b.entity] : undefined;
      el.classList.toggle("on", !!st && ACTIVE_STATES.has(st.state));
      el.classList.toggle("off", !!st && st.state === "unavailable");
      el.style.setProperty("--b", cssColor(b.color || "amber"));
      const label = b.name || st?.attributes?.friendly_name || b.entity || "";
      el.title = label;
      el.setAttribute("aria-label", label);
      const key = `${b.icon || ""}|${st ? "s" : ""}`;
      if (el.dataset.icon !== key) {
        el.dataset.icon = key;
        if (!b.icon && st && customElements.get("ha-state-icon")) el.replaceChildren(document.createElement("ha-state-icon"));
        else {
          const hi = document.createElement("ha-icon");
          const icon = b.icon || st?.attributes?.icon || "mdi:gesture-tap-button";
          hi.icon = icon;
          hi.setAttribute("icon", icon);
          el.replaceChildren(hi);
        }
      }
      const si = el.querySelector("ha-state-icon");
      if (si) {
        si.hass = this._hass;
        si.stateObj = st;
      }
    });
  }

  _makeButton(i) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "btn cbtn";
    let timer = null, held = false;
    const fire = (action) => {
      const b = buttonsOf(this._config)[i];
      if (!b) return;
      const config = {
        entity: b.entity,
        tap_action: b.tap_action ?? defaultTap(b.entity),
        hold_action: b.hold_action ?? { action: b.entity ? "more-info" : "none" },
      };
      this.dispatchEvent(new CustomEvent("hass-action", { bubbles: true, composed: true, detail: { config, action } }));
    };
    el.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      held = false;
      clearTimeout(timer);
      timer = setTimeout(() => {
        held = true;
        fire("hold");
      }, HOLD_MS);
    });
    const cancel = () => clearTimeout(timer);
    el.addEventListener("pointerup", cancel);
    el.addEventListener("pointerleave", cancel);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      clearTimeout(timer);
      if (held) return void (held = false);
      fire("tap");
    });
    return el;
  }

  _select(id) {
    this._selected = this._selected === id ? null : id;
    this._renderSelection();
    this._renderList();
  }

  _renderSelection() {
    const root = this.shadowRoot;
    const ev = this._events.find((e) => e.id === this._selected);
    const media = root.querySelector(".media");
    media.classList.toggle("event", !!ev);
    root.querySelector(".state-txt").textContent = ev ? this._fmtWhen(ev.start, true) : this._t.live.toUpperCase();
    const cap = root.querySelector(".caption");
    cap.hidden = !ev;
    const frame = root.querySelector(".frame");
    if (!ev) {
      frame.hidden = true;
      return;
    }
    cap.querySelector(".c-title").textContent = ev.title || "";
    cap.querySelector(".c-desc").textContent = ev.description || "";
    frame.hidden = !ev.key_frame;
    if (!ev.key_frame) return;
    if (frame.dataset.src !== ev.key_frame) {
      frame.dataset.src = ev.key_frame;
      frame.classList.remove("ready");
      frame.removeAttribute("src");
      this._frameUrl(ev.key_frame).then((url) => {
        if (url && frame.dataset.src === ev.key_frame) frame.src = url;
      });
    }
  }

  _renderList() {
    const root = this.shadowRoot;
    const c = this._config;
    const list = root.querySelector(".list");
    list.hidden = c.show_timeline === false;
    if (c.show_timeline === false) return;
    if (this._error || !this._events.length) {
      this._rows.clear();
      const msg = this._error || (this._loadedAt && !this._loading ? this._t.none : "");
      const html = msg ? `<div class="empty${this._error ? " err" : ""}">${esc(msg)}</div>` : "";
      if (list.innerHTML !== html) list.innerHTML = html;
      return;
    }
    list.querySelector(".empty")?.remove();
    const first = !this._animDone;
    this._animDone = true;
    const keep = new Set();
    this._events.forEach((ev, idx) => {
      keep.add(ev.id);
      let row = this._rows.get(ev.id);
      if (!row) {
        row = document.createElement("div");
        row.className = "row";
        row.setAttribute("role", "button");
        row.tabIndex = 0;
        row.innerHTML = `
          <div class="ico"></div>
          <div class="main"><div class="name"></div><div class="line2"></div></div>
          <ha-icon class="chev" icon="mdi:chevron-right"></ha-icon>`;
        row.addEventListener("click", (e) => {
          e.stopPropagation();
          this._select(ev.id);
        });
        row.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            this._select(ev.id);
          }
        });
        if (c.animate !== false) {
          row.classList.add("enter");
          row.style.setProperty("--i", first ? idx : 0);
          row.addEventListener("animationend", () => row.classList.remove("enter"), { once: true });
        }
        this._rows.set(ev.id, row);
      }
      row.classList.toggle("active", this._selected === ev.id);
      row.querySelector(".name").textContent = ev.title || "–";
      row.querySelector(".line2").textContent = this._fmtWhen(ev.start);
      row.title = ev.description || "";
      this._rowIcon(row.querySelector(".ico"), ev);
      if (list.children[idx] !== row) list.insertBefore(row, list.children[idx] || null);
    });
    for (const [id, row] of this._rows) {
      if (!keep.has(id)) {
        row.remove();
        this._rows.delete(id);
      }
    }
  }

  _rowIcon(el, ev) {
    const thumb = this._config.show_thumbnails && ev.key_frame;
    const key = thumb ? `img:${ev.key_frame}` : eventIcon(ev);
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.classList.toggle("thumb", !!thumb);
    if (thumb) {
      const img = document.createElement("img");
      img.alt = "";
      el.replaceChildren(img);
      this._frameUrl(ev.key_frame).then((url) => {
        if (url) img.src = url;
      });
    } else {
      const hi = document.createElement("ha-icon");
      hi.icon = key;
      hi.setAttribute("icon", key);
      el.replaceChildren(hi);
    }
  }

  /** „Heute, 08:47“ · „Gestern, 19:47“ · „Mo. 14.12., 08:47“ (kurz: nur Uhrzeit bzw. Tag) */
  _fmtWhen(iso, short = false) {
    const d = new Date(iso);
    if (isNaN(d)) return "";
    const loc = this._locale;
    const time = d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" });
    const day = new Date(d);
    day.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = Math.round((today - day) / 86400000);
    if (diff === 0) return short ? time : `${this._t.today}, ${time}`;
    if (diff === 1) return `${this._t.yesterday}, ${time}`;
    const date = d
      .toLocaleDateString(loc, { weekday: "short", day: "numeric", month: "numeric" })
      .replace(/\.,/, ".");
    return `${date}, ${time}`;
  }

  _updateClock() {
    const el = this.shadowRoot.querySelector(".clock");
    if (!el || el.hidden) return;
    const ev = this._events.find((e) => e.id === this._selected);
    let txt;
    if (ev) {
      const d = new Date(ev.start);
      txt = d.toLocaleDateString(this._locale, { day: "2-digit", month: "2-digit", year: "numeric" });
    } else {
      txt = new Date().toLocaleTimeString(this._locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    }
    if (el.textContent !== txt) el.textContent = txt;
  }
}

const STYLE = `
  ha-card { --moon-radius: var(--ha-card-border-radius, 12px); }
  .header-end { flex: none; display: flex; }
  .round {
    width: 40px; height: 40px; border-radius: 50%; border: none; padding: 0; cursor: pointer;
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 20px;
    color: var(--primary-text-color);
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
    transition: background .2s;
  }
  .round:hover { background: color-mix(in srgb, var(--primary-text-color) 12%, transparent); }
  .round ha-icon, .btn ha-icon { display: flex; }

  /* Kamerabild (Standard 16:9, Option aspect_ratio), abgerundet wie die Zusammenfassung */
  .media {
    position: relative; flex: none; aspect-ratio: 16 / 9; overflow: hidden; cursor: pointer;
    border-radius: calc(var(--moon-radius) - 2px);
    background: #1d1b19; color: #fff; isolation: isolate;
  }
  .view, .frame, .placeholder { position: absolute; inset: 0; width: 100%; height: 100%; }
  .stage { position: absolute; inset: 0; transform-origin: 50% 50%; transition: transform .25s cubic-bezier(.2,.8,.2,1); will-change: transform; }
  .media.zoomed { cursor: grab; touch-action: none; }
  .media.panning { cursor: grabbing; }
  .media.panning .stage { transition: none; }
  .view img, .frame { object-fit: cover; display: block; width: 100%; height: 100%; }
  /* fit_mode: contain – ganzes Bild, Rand bleibt dunkel */
  .media.contain .view img, .media.contain .frame { object-fit: contain; }
  .view ha-camera-stream { display: block; width: 100%; height: 100%; --video-max-height: 100%; }
  .view { opacity: 0; transition: opacity .5s ease; }
  .view.ready { opacity: 1; }
  .frame { opacity: 0; transition: opacity .35s ease; z-index: 1; }
  .frame.ready { opacity: 1; }
  .frame[hidden] { display: block; opacity: 0; pointer-events: none; }
  .placeholder {
    display: flex; align-items: center; justify-content: center; text-align: center; padding: 16px;
    box-sizing: border-box; font-size: 13px; color: rgba(255,255,255,.7); z-index: 1;
  }
  .placeholder[hidden] { display: none; }
  /* Verlauf oben/unten, damit Chips und Text lesbar bleiben */
  .shade {
    position: absolute; inset: 0; z-index: 2; pointer-events: none;
    background: linear-gradient(to bottom, rgba(0,0,0,.28), transparent 28%, transparent 62%, rgba(0,0,0,.18));
    transition: background .3s;
  }
  .media.event .shade {
    background: linear-gradient(to bottom, rgba(0,0,0,.3), transparent 30%, transparent 40%, rgba(0,0,0,.72));
  }
  .chip {
    position: absolute; top: 10px; z-index: 3; display: flex; align-items: center; gap: 6px;
    padding: 4px 10px; border-radius: 8px; pointer-events: none;
    background: rgba(0,0,0,.55); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
    font-size: 12px; font-weight: 700; letter-spacing: .04em; line-height: 16px;
    font-variant-numeric: tabular-nums; color: #fff;
  }
  .chip[hidden] { display: none; }
  .state { right: 10px; }
  .clock { left: 10px; }
  .zl { opacity: .85; }
  .zl::before { content: "·"; margin-right: 6px; }
  .zl[hidden] { display: none; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: #f44336; flex: none; }
  ha-card:not(.still) .media:not(.event) .dot { animation: moon-live 1.6s ease-in-out infinite; }
  .media.event .dot { background: var(--moon-color); }
  @keyframes moon-live { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }

  .caption {
    position: absolute; left: 12px; right: 112px; bottom: 12px; z-index: 3; pointer-events: none;
    animation: moon-cap .35s cubic-bezier(.2,.8,.2,1) both;
  }
  .caption[hidden] { display: none; }
  .c-title { font-size: 14px; font-weight: 600; line-height: 1.3; text-shadow: 0 1px 2px rgba(0,0,0,.4); }
  .c-desc {
    font-size: 12px; line-height: 1.35; opacity: .9; margin-top: 2px;
    display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  }
  @keyframes moon-cap { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }

  .ctrls { position: absolute; right: 10px; bottom: 10px; z-index: 3; display: flex; gap: 8px; }
  .ctrls[hidden] { display: none; }
  .btn {
    width: 40px; height: 40px; border-radius: 50%; border: none; padding: 0; cursor: pointer;
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 20px;
    background: rgba(255,255,255,.88); color: #1d1b19;
    box-shadow: 0 1px 4px rgba(0,0,0,.25); transition: transform .15s, background .2s, color .2s;
  }
  .btn:hover { background: #fff; transform: scale(1.06); }
  .btn:active { transform: scale(.96); }
  /* Live-Knopf: im Livebild ruhig, bei einem Ereignis farbig als „Zurück zu Live“ */
  .media:not(.event) .live-btn { color: #f44336; }
  .media.event .live-btn { background: var(--moon-color); color: #fff; }
  /* Eigene Knöpfe unten links (z.B. Scheinwerfer): eingeschaltet in ihrer Farbe */
  .cbtns { position: absolute; left: 10px; bottom: 10px; z-index: 3; display: flex; gap: 8px; }
  .cbtns[hidden], .media.event .cbtns { display: none; }
  .cbtn ha-state-icon { display: flex; }
  .cbtn.on { background: var(--b); color: #fff; box-shadow: 0 0 0 3px color-mix(in srgb, var(--b) 35%, transparent), 0 1px 4px rgba(0,0,0,.25); }
  .cbtn.off { opacity: .5; }
  /* Zoom rechts, senkrecht über den Knöpfen */
  .zoom {
    position: absolute; right: 12px; bottom: 58px; z-index: 3; display: flex; flex-direction: column;
    border-radius: 18px; overflow: hidden; background: rgba(255,255,255,.88); box-shadow: 0 1px 4px rgba(0,0,0,.25);
  }
  .zoom[hidden] { display: none; }
  .zbtn {
    width: 36px; height: 34px; border: none; padding: 0; background: none; cursor: pointer; color: #1d1b19;
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 18px; transition: background .2s, opacity .2s;
  }
  .zbtn + .zbtn { border-top: 1px solid rgba(0,0,0,.1); }
  .zbtn:hover:not(:disabled) { background: rgba(0,0,0,.06); }
  .zbtn:disabled { opacity: .35; cursor: default; }
  .zbtn ha-icon { display: flex; }
  /* Schmale Karten: kleinerer Zoom, damit er nicht an das Live-Label stösst */
  .media { container-type: inline-size; }
  @container (max-width: 340px) {
    .zoom { bottom: 54px; right: 14px; border-radius: 16px; }
    .zbtn { width: 32px; height: 28px; --mdc-icon-size: 16px; }
  }
  .media:fullscreen { border-radius: 0; aspect-ratio: auto; }
  .media:fullscreen .view img, .media:fullscreen .frame { object-fit: contain; }

  /* Timeline: gleiche Zeilen wie die Listen-Karten */
  .list { display: flex; flex-direction: column; margin-top: 8px; }
  .list[hidden] { display: none; }
  ha-card.fit .list { flex: 1 1 0; min-height: 0; overflow-y: auto; overflow-x: hidden; scrollbar-width: thin; }
  ha-card { overflow-x: clip; }
  .row {
    position: relative; display: flex; align-items: center; gap: 12px; padding: 8px 0;
    cursor: pointer; -webkit-tap-highlight-color: transparent; outline: none;
  }
  .row + .row::before {
    content: ""; position: absolute; top: 0; left: 52px; right: 0; height: 1px; pointer-events: none;
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
  }
  .ico {
    width: 40px; height: 40px; flex: none; border-radius: 50%; overflow: hidden;
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 20px;
    color: var(--secondary-text-color);
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
    transition: background .2s, color .2s, box-shadow .2s;
  }
  .ico ha-icon { display: flex; }
  .ico.thumb { border-radius: 10px; width: 56px; }
  .ico.thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .row.active .ico { color: var(--moon-color); background: color-mix(in srgb, var(--moon-color) 20%, transparent); }
  .row.active .ico.thumb { box-shadow: 0 0 0 2px var(--moon-color); }
  .row:focus-visible .ico { box-shadow: 0 0 0 2px var(--primary-color); }
  .main { flex: 1; min-width: 0; }
  .name {
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500);
    color: var(--primary-text-color); line-height: 1.4;
  }
  .line2 {
    font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); line-height: 1.3;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-variant-numeric: tabular-nums;
  }
  .chev { flex: none; color: var(--secondary-text-color); --mdc-icon-size: 20px; display: flex; transition: transform .2s, color .2s; }
  .row.active .chev { color: var(--moon-color); transform: rotate(90deg); }
  @media (hover: hover) {
    .row:hover .ico:not(.thumb) { color: var(--primary-text-color); background: color-mix(in srgb, var(--primary-text-color) 14%, transparent); }
    .row.active:hover .ico:not(.thumb) { color: var(--moon-color); background: color-mix(in srgb, var(--moon-color) 32%, transparent); }
    .row:hover .chev { color: var(--primary-text-color); }
    .row.active:hover .chev { color: var(--moon-color); }
  }
  .empty { padding: 16px 0 6px; text-align: center; color: var(--secondary-text-color); font-size: 14px; }
  .empty.err { color: var(--error-color, #db4437); }
  @keyframes moon-row-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  .row.enter { animation: moon-row-in .45s cubic-bezier(.2,.8,.2,1) both; animation-delay: calc(var(--i, 0) * 45ms); }
  ha-card.still .row.enter, ha-card.still .caption { animation: none; }
  @media (prefers-reduced-motion: reduce) {
    .row.enter, .caption, .dot { animation: none !important; }
  }
`;

/* ---------------- Editor ---------------- */

class HaMoonCameraCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      buttons: {
        title: "Eigene Knöpfe im Bild",
        subTitle: "Knopf bearbeiten",
        addLabel: "Knopf hinzufügen (z.B. Scheinwerfer)",
        newItem: (entity) => ({ entity }),
        swatch: (item) => cssColor(item.color || "amber"),
        labels: {
          entity: "Entität",
          name: "Name (leer = Name der Entität)",
          icon: "Icon (leer = Icon der Entität)",
          color: "Farbe, wenn eingeschaltet",
          tap_action: "Verhalten bei Antippen (leer = umschalten bzw. drücken)",
          hold_action: "Verhalten bei Gedrückthalten (leer = Details)",
        },
        itemSchema: () => [
          { name: "entity", required: true, selector: { entity: {} } },
          { name: "name", selector: { text: {} } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "icon", selector: { icon: {} } },
              { name: "color", selector: { ui_color: { default_color: "amber" } } },
            ],
          },
          { name: "tap_action", selector: { ui_action: { default_action: "toggle" } } },
          { name: "hold_action", selector: { ui_action: { default_action: "more-info" } } },
        ],
      },
    };
  }

  get _defaults() {
    const { icon, color, ...rest } = DEFAULTS;
    return rest;
  }

  get _labels() {
    return {
      entity: "Kamera",
      title: "Titel (leer = Name der Kamera)",
      subtitle: "Untertitel (leer = letztes Ereignis)",
      icon: "Icon",
      camera_view: "Kamerabild",
      aspect_ratio: "Bildformat",
      fit_mode: "Bild einpassen",
      refresh_interval: "Standbild aktualisieren alle",
      show_clock: "Uhrzeit im Bild",
      show_controls: "Knöpfe im Bild (Live, Vollbild)",
      show_zoom: "Zoom-Knöpfe (+ / −)",
      show_timeline: "Timeline anzeigen",
      timeline_entity: "LLM Vision Timeline",
      cameras: "Nur Ereignisse dieser Kameras",
      max_events: "Anzahl Ereignisse",
      days: "Zeitraum (Tage)",
      show_thumbnails: "Vorschaubilder statt Icons",
      hide_no_activity: "„Keine Aktivität“ ausblenden",
    };
  }

  get _helpers() {
    return {
      camera_view: "Live braucht einen Stream (z.B. go2rtc); sonst wird das Standbild gezeigt.",
      aspect_ratio: "Auch eigene Werte wie 16:10 oder 56% (Höhe in % der Breite). Automatisch = wie die Kamera.",
      cameras: "Leer = alle Kameras. Kamera-Entitäten, wie sie LLM Vision speichert.",
    };
  }

  _schema(config) {
    const tl = config.show_timeline !== false;
    return [
      { name: "entity", required: true, selector: { entity: { domain: "camera" } } },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "title", selector: { text: {} } },
          { name: "subtitle", selector: { text: {} } },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Kamerabild",
        icon: "mdi:cctv",
        schema: [
          {
            name: "camera_view",
            selector: {
              select: {
                mode: "box",
                options: [
                  { value: "auto", label: "Standbild" },
                  { value: "live", label: "Live-Stream" },
                ],
              },
            },
          },
          {
            type: "grid",
            name: "",
            schema: [
              {
                name: "aspect_ratio",
                selector: {
                  select: {
                    mode: "dropdown",
                    custom_value: true,
                    options: [
                      { value: "16:9", label: "16:9 (Breitbild)" },
                      { value: "4:3", label: "4:3" },
                      { value: "3:2", label: "3:2" },
                      { value: "1:1", label: "1:1 (Quadrat)" },
                      { value: "21:9", label: "21:9 (Kino)" },
                      { value: "9:16", label: "9:16 (Hochformat)" },
                      { value: "auto", label: "Automatisch (wie die Kamera)" },
                    ],
                  },
                },
              },
              {
                name: "fit_mode",
                selector: {
                  select: {
                    mode: "dropdown",
                    options: [
                      { value: "cover", label: "Ausfüllen (beschneiden)" },
                      { value: "contain", label: "Ganzes Bild" },
                    ],
                  },
                },
              },
            ],
          },
          ...(config.camera_view === "live"
            ? []
            : [{ name: "refresh_interval", selector: { number: { min: 2, max: 120, step: 1, mode: "box", unit_of_measurement: "s" } } }]),
          {
            type: "grid",
            name: "",
            schema: [
              { name: "show_clock", selector: { boolean: {} } },
              { name: "show_controls", selector: { boolean: {} } },
              { name: "show_zoom", selector: { boolean: {} } },
            ],
          },
        ],
      },
      { type: "moon_list", name: "buttons" },
      {
        type: "expandable",
        name: "",
        title: "Timeline",
        icon: "mdi:timeline-clock-outline",
        schema: [
          { name: "show_timeline", selector: { boolean: {} } },
          ...(tl
            ? [
                { name: "timeline_entity", selector: { entity: { domain: "calendar" } } },
                { name: "cameras", selector: { entity: { domain: "camera", multiple: true } } },
                {
                  type: "grid",
                  name: "",
                  schema: [
                    { name: "max_events", selector: { number: { min: 1, max: 30, step: 1, mode: "box" } } },
                    { name: "days", selector: { number: { min: 1, max: 60, step: 1, mode: "box", unit_of_measurement: "d" } } },
                    { name: "show_thumbnails", selector: { boolean: {} } },
                    { name: "hide_no_activity", selector: { boolean: {} } },
                  ],
                },
              ]
            : []),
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
              { name: "color", selector: { ui_color: { default_color: DEFAULTS.color } } },
              { name: "animate", selector: { boolean: {} } },
            ],
          },
        ],
      },
      interactionsSchema(),
    ];
  }

  _commit(config) {
    if (Array.isArray(config.cameras) && !config.cameras.length) delete config.cameras;
    if (Array.isArray(config.buttons) && !config.buttons.length) delete config.buttons;
    super._commit(config);
  }
}

customElements.define("ha-moon-camera-card", HaMoonCameraCard);
customElements.define("ha-moon-camera-card-editor", HaMoonCameraCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-camera-card",
  name: "Moon Camera (Kamera + Timeline)",
  description: "Kamerabild mit Ereignis-Timeline von LLM Vision",
  preview: true,
});

console.info(`%c HA-MOON-CAMERA-CARD %c v${VERSION} `, "background:#ff7043;color:#000", "");
}

/* ======== ha-moon-people-card ======== */
{
/**
 * HA Moon People Card
 * Wer ist zu Hause: Personen mit Bild oder Icon, Status-Punkt (grün = zu Hause, rot = unterwegs,
 * grau = unbekannt) und Akkustand des Handys.
 *
 * type: custom:ha-moon-people-card
 * layout: normal          # normal = mit Kopf, Ort und Uhrzeit; compact = nur Personen
 * avatar: picture         # picture = Bild der Person, icon = Icon
 * people:                 # leer = alle Personen
 *   - entity: person.marta
 *     battery: sensor.pixel_battery_level        # leer = automatisch über das Handy der Person
 *     battery_state: sensor.pixel_battery_state
 */


const DEFAULTS = {
  icon: "mdi:account-outline",
  color: "deep-orange",
  layout: "normal",
  avatar: "picture",
  show_battery: true,
  show_map_button: true,
  animate: true,
};

const STRINGS = {
  de: {
    default_title: "Wer ist zu Hause",
    home: "Zu Hause",
    away: "Unterwegs",
    unknown: "Unbekannt",
    of: "von",
    at_home: "zu Hause",
    updated: "aktualisiert",
    yesterday: "Gestern",
    map: "Karte",
    none: "Keine Personen gefunden",
    charging: "lädt",
  },
  en: {
    default_title: "Who is home",
    home: "Home",
    away: "Away",
    unknown: "Unknown",
    of: "of",
    at_home: "home",
    updated: "updated",
    yesterday: "Yesterday",
    map: "Map",
    none: "No people found",
    charging: "charging",
  },
};

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const peopleOf = (c) => (Array.isArray(c?.people) ? c.people : []).map((p) => (typeof p === "string" ? { entity: p } : p || {}));

/** home = zu Hause, away = unterwegs (auch andere Zonen), unknown = unbekannt/nicht verfügbar */
function statusOf(st) {
  if (!st || st.state === "unknown" || st.state === "unavailable") return "unknown";
  return st.state === "home" ? "home" : "away";
}

/** Ladezustand: Android charging/full, iOS Charging/Full, binary_sensor on */
const isCharging = (st) => !!st && /^(charging|on|true)$/i.test(String(st.state).trim());

/** Liegende Batterie wie am Handy: Füllung nach Stand, beim Laden mit Blitz */
function batterySvg(v, charging) {
  const w = Math.max(1.5, Math.round(14 * Math.max(0, Math.min(100, v))) / 100);
  const bolt = charging
    ? `<path d="M11.2 1.6 7.4 6.6h2.9l-1 3.8 3.9-5h-2.9z" fill="currentColor" stroke="var(--card-background-color, #fff)" stroke-width="1" stroke-linejoin="round"/>`
    : "";
  return `<svg viewBox="0 0 22 12" width="20" height="11" aria-hidden="true"><rect x=".75" y=".75" width="18" height="10.5" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="19.6" y="4" width="1.9" height="4" rx=".9" fill="currentColor"/><rect class="lvl" x="2.75" y="2.75" width="${w}" height="6.5" rx="1.2" fill="currentColor"/>${bolt}</svg>`;
}

class HaMoonPeopleCard extends MoonCardBase {
  constructor() {
    super();
    this._sizeByContent = true;
    this._items = new Map();
    this._batCache = new Map();
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _actionEntity() {
    return this._list[0]?.entity;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-people-card-editor");
  }

  static getStubConfig() {
    return {};
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    this._config = { ...DEFAULTS, ...config };
    this._animDone = false;
    this._batCache.clear();
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!this._config) return;
    if (!old || old.entities !== hass.entities) this._batCache.clear();
    if (!old || this._watched.some((e) => old.states[e] !== hass.states[e])) this._render();
  }

  connectedCallback() {
    super.connectedCallback();
    // „aktualisiert vor x Min.“ jede Minute nachführen
    this._tick = setInterval(() => this._renderSubtitle(), 60000);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._tick);
  }

  get _compact() {
    return this._config?.layout === "compact";
  }

  get _showHeader() {
    const c = this._config;
    return c.show_header ?? !this._compact;
  }

  getCardSize() {
    return (this._showHeader ? 1 : 0) + (this._compact ? 2 : 3);
  }

  getGridOptions() {
    const rows = (this._showHeader ? 1 : 0) + (this._compact ? 2 : 2);
    return { columns: 6, rows: this._gridRows(rows), min_columns: 3, min_rows: 1 };
  }

  /* ---------------- Daten ---------------- */

  /** Personen aus der Konfiguration, sonst alle person.* */
  get _list() {
    const c = this._config;
    const list = peopleOf(c).filter((p) => p.entity);
    if (list.length || !this._hass) return list;
    return Object.keys(this._hass.states)
      .filter((e) => e.startsWith("person."))
      .sort((a, b) => this._nameOf({ entity: a }).localeCompare(this._nameOf({ entity: b })))
      .map((entity) => ({ entity }));
  }

  get _watched() {
    const ids = [];
    for (const p of this._list) {
      ids.push(p.entity);
      const b = this._battery(p);
      if (b.level) ids.push(b.level);
      if (b.state) ids.push(b.state);
    }
    return ids;
  }

  _nameOf(p) {
    if (p.name) return p.name;
    const st = this._hass?.states[p.entity];
    return st?.attributes?.friendly_name || p.entity?.split(".")[1] || "";
  }

  /** Akku: eigene Sensoren, sonst automatisch über die Geräte-Tracker der Person (Companion App) */
  _battery(p) {
    if (this._config.show_battery === false) return {};
    if (p.battery) return { level: p.battery, state: p.battery_state };
    if (this._batCache.has(p.entity)) return this._batCache.get(p.entity);
    const h = this._hass;
    const res = {};
    const trackers = h?.states[p.entity]?.attributes?.device_trackers || [];
    for (const t of trackers) {
      const dev = h.entities?.[t]?.device_id;
      if (!dev) {
        if (h.states[t]?.attributes?.battery_level != null) res.tracker = t;
        continue;
      }
      for (const [id, e] of Object.entries(h.entities)) {
        if (e.device_id !== dev) continue;
        const s = h.states[id];
        if (!s) continue;
        if (id.startsWith("sensor.") && s.attributes.device_class === "battery" && !res.level) res.level = id;
        else if (id.startsWith("sensor.") && /battery_state$/.test(id)) res.state = id;
        else if (id.startsWith("binary_sensor.") && s.attributes.device_class === "battery_charging") res.state = res.state || id;
      }
      if (res.level) break;
      if (h.states[t]?.attributes?.battery_level != null) res.tracker = t;
    }
    if (p.battery_state) res.state = p.battery_state;
    this._batCache.set(p.entity, res);
    return res;
  }

  _batteryValue(p) {
    const b = this._battery(p);
    const h = this._hass;
    let v = NaN;
    if (b.level) v = parseFloat(h.states[b.level]?.state);
    else if (b.tracker) v = parseFloat(h.states[b.tracker]?.attributes?.battery_level);
    if (!Number.isFinite(v)) return null;
    const charging = isCharging(h.states[b.state]) || h.states[b.level]?.attributes?.is_charging === true;
    return { v, charging };
  }

  /* ---------------- Darstellung ---------------- */

  _render() {
    const c = this._config;
    if (!c) return;
    this._ensureCard(STYLE, `${HEADER_HTML}<div class="people"></div>`);
    this._applyCommon();
    const root = this.shadowRoot;
    const card = root.querySelector("ha-card");
    card.classList.toggle("compact-layout", this._compact);
    card.classList.toggle("still", c.animate === false);
    root.querySelector(".header").hidden = !this._showHeader;
    // Titel: eigener Titel, sonst „Wer ist zu Hause“ (nicht der Name der ersten Person)
    root.querySelector(".title").textContent = c.title || this._t.default_title;
    this._setIcon(root.querySelector(".icon-wrap"), c.icon || DEFAULTS.icon, "");
    this._renderMapButton();
    this._renderSubtitle();
    this._renderPeople();
  }

  /** Karte und Kopf-Icon: ohne eigene Aktion nichts (jede Person hat ihre eigene) */
  _actionOf(key, def) {
    if ((key === "tap_action" || key === "icon_tap_action") && !this._config?.[key]) return "none";
    return super._actionOf(key, def);
  }

  /** Kopf-Icon immer das Karten-Icon (nicht das Icon einer Person) */
  _renderHeader() {}

  _renderMapButton() {
    const end = this.shadowRoot.querySelector(".header-end");
    const show = this._config.show_map_button !== false;
    if (!show) return void end.replaceChildren();
    if (!end.firstChild) {
      end.innerHTML = `<button class="round" type="button"><ha-icon icon="mdi:map-outline"></ha-icon></button>`;
      end.firstChild.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const action = this._config.map_tap_action ?? { action: "navigate", navigation_path: "/map" };
        this.dispatchEvent(
          new CustomEvent("hass-action", { bubbles: true, composed: true, detail: { config: { tap_action: action }, action: "tap" } })
        );
      });
    }
    end.firstChild.title = this._t.map;
  }

  _renderSubtitle() {
    const sub = this.shadowRoot.querySelector(".subtitle");
    if (!sub || !this._hass || !this._config) return;
    if (this._config.subtitle) return void (sub.textContent = this._config.subtitle);
    const t = this._t;
    const list = this._list;
    const states = list.map((p) => this._hass.states[p.entity]).filter(Boolean);
    const home = states.filter((s) => statusOf(s) === "home").length;
    const last = Math.max(0, ...states.map((s) => new Date(s.last_changed || s.last_updated || 0).getTime()));
    const parts = [`${home} ${t.of} ${list.length} ${t.at_home}`];
    if (last) parts.push(`${t.updated} ${this._relTime(last)}`);
    sub.textContent = parts.join(" · ");
  }

  _relTime(ms) {
    const diff = Math.round((ms - Date.now()) / 60000);
    let rtf;
    try {
      rtf = new Intl.RelativeTimeFormat(this._locale, { numeric: "auto", style: "short" });
    } catch (e) {
      return "";
    }
    if (diff > -60) return rtf.format(Math.min(0, diff), "minute");
    if (diff > -60 * 24) return rtf.format(Math.round(diff / 60), "hour");
    return rtf.format(Math.round(diff / 1440), "day");
  }

  /** „19:47“ heute, sonst „Gestern“ bzw. Datum */
  _since(st) {
    const d = new Date(st?.last_changed || 0);
    if (!d.getTime()) return "";
    const day = new Date(d);
    day.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const n = Math.round((today - day) / 86400000);
    if (n === 0) return d.toLocaleTimeString(this._locale, { hour: "2-digit", minute: "2-digit" });
    if (n === 1) return this._t.yesterday;
    return d.toLocaleDateString(this._locale, { day: "numeric", month: "numeric" });
  }

  /** Zeile unter dem Namen: normal „Zu Hause · 19:47“ / „Unterwegs · Schule“, kompakt „Zu Hause“ / „Schule“ */
  _stateLine(st) {
    const t = this._t;
    const s = statusOf(st);
    if (s === "unknown") return t.unknown;
    const zone = st.state !== "home" && st.state !== "not_home" ? st.state : "";
    if (this._compact) return zone || (s === "home" ? t.home : t.away);
    return s === "home" ? `${t.home} · ${this._since(st)}` : zone ? `${t.away} · ${zone}` : `${t.away} · ${this._since(st)}`;
  }

  _renderPeople() {
    const root = this.shadowRoot;
    const wrap = root.querySelector(".people");
    const list = this._list;
    if (!this._hass) return;
    if (!list.length) {
      this._items.clear();
      wrap.innerHTML = `<div class="empty">${esc(this._t.none)}</div>`;
      return;
    }
    wrap.querySelector(".empty")?.remove();
    const first = !this._animDone;
    this._animDone = true;
    const keep = new Set();
    list.forEach((p, idx) => {
      keep.add(p.entity);
      let el = this._items.get(p.entity);
      if (!el) {
        el = this._makePerson(p.entity);
        if (first && this._config.animate !== false) {
          el.classList.add("enter");
          el.style.setProperty("--i", idx);
          el.addEventListener("animationend", () => el.classList.remove("enter"), { once: true });
        }
        this._items.set(p.entity, el);
      }
      this._updatePerson(el, p);
      if (wrap.children[idx] !== el) wrap.insertBefore(el, wrap.children[idx] || null);
    });
    for (const [id, el] of this._items) {
      if (!keep.has(id)) {
        el.remove();
        this._items.delete(id);
      }
    }
    wrap.style.setProperty("--n", String(list.length));
  }

  _makePerson(entity) {
    const el = document.createElement("div");
    el.className = "p";
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    el.innerHTML = `
      <div class="av">
        <div class="pic"></div>
        <span class="bat" hidden><span class="bi"></span><span class="pct"></span></span>
        <span class="st"></span>
      </div>
      <div class="name"></div>
      <div class="line"></div>`;
    let timer = null, held = false;
    const fire = (action) => {
      const p = this._list.find((x) => x.entity === entity) || { entity };
      const config = {
        entity,
        tap_action: p.tap_action ?? { action: "more-info" },
        hold_action: p.hold_action ?? { action: "none" },
      };
      this.dispatchEvent(new CustomEvent("hass-action", { bubbles: true, composed: true, detail: { config, action } }));
    };
    el.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
      held = false;
      clearTimeout(timer);
      const p = this._list.find((x) => x.entity === entity);
      if ((p?.hold_action?.action ?? "none") === "none") return;
      timer = setTimeout(() => {
        held = true;
        fire("hold");
      }, HOLD_MS);
    });
    const cancel = () => clearTimeout(timer);
    el.addEventListener("pointerup", cancel);
    el.addEventListener("pointerleave", cancel);
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      clearTimeout(timer);
      if (held) return void (held = false);
      fire("tap");
    });
    el.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        ev.stopPropagation();
        fire("tap");
      }
    });
    return el;
  }

  _updatePerson(el, p) {
    const h = this._hass;
    const c = this._config;
    const st = h.states[p.entity];
    const status = statusOf(st);
    const name = this._nameOf(p);
    el.dataset.status = status;
    el.querySelector(".name").textContent = name;
    const line = this._stateLine(st);
    el.querySelector(".line").textContent = line;

    // Bild oder Icon
    const pic = el.querySelector(".pic");
    const usePic = (c.avatar !== "icon" && p.avatar !== "icon") || p.avatar === "picture";
    const url = p.image || st?.attributes?.entity_picture;
    let key;
    if (usePic && url) key = `img:${url}`;
    else if (usePic && !p.icon) key = `txt:${name}`;
    else key = `icon:${p.icon || ""}`;
    if (pic.dataset.key !== key) {
      pic.dataset.key = key;
      pic.className = "pic " + key.split(":")[0];
      if (key.startsWith("img:")) {
        const img = document.createElement("img");
        img.alt = "";
        img.src = h.hassUrl?.(url) || url;
        // Bild nicht erreichbar: Initiale
        img.addEventListener("error", () => {
          pic.dataset.key = `txt:${name}`;
          pic.className = "pic txt";
          pic.textContent = (name.trim()[0] || "?").toUpperCase();
        });
        pic.replaceChildren(img);
      } else if (key.startsWith("txt:")) {
        pic.textContent = (name.trim()[0] || "?").toUpperCase();
      } else if (!p.icon && st && customElements.get("ha-state-icon")) {
        pic.replaceChildren(document.createElement("ha-state-icon"));
      } else {
        const hi = document.createElement("ha-icon");
        const icon = p.icon || st?.attributes?.icon || "mdi:account";
        hi.icon = icon;
        hi.setAttribute("icon", icon);
        pic.replaceChildren(hi);
      }
    }
    const si = pic.querySelector("ha-state-icon");
    if (si) {
      si.hass = h;
      si.stateObj = st;
    }
    pic.style.setProperty("--pc", p.color ? cssColor(p.color) : "var(--moon-color)");

    // Akku
    const bat = el.querySelector(".bat");
    const b = this._batteryValue(p);
    bat.hidden = !b;
    let tip = `${name} – ${line}`;
    if (b) {
      const bi = bat.querySelector(".bi");
      const key = `${Math.round(b.v)}|${b.charging}`;
      if (bi.dataset.key !== key) {
        bi.dataset.key = key;
        bi.innerHTML = batterySvg(b.v, b.charging);
      }
      bat.dataset.level = b.charging ? "charging" : b.v <= 15 ? "low" : b.v <= 35 ? "mid" : "ok";
      bat.querySelector(".pct").textContent = this._compact ? "" : `${Math.round(b.v)} %`;
      tip += ` · ${Math.round(b.v)} %${b.charging ? ` (${this._t.charging})` : ""}`;
    }
    el.title = tip;
  }
}

const STYLE = `
  .header-end { flex: none; display: flex; }
  .header-end:empty { display: none; }
  .round {
    width: 40px; height: 40px; border-radius: 50%; border: none; padding: 0; cursor: pointer;
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 20px;
    color: var(--primary-text-color);
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
    transition: background .2s;
  }
  .round:hover { background: color-mix(in srgb, var(--primary-text-color) 12%, transparent); }
  .round ha-icon { display: flex; }

  /* Personen nebeneinander, gleich breit; bei Platzmangel umbrechen */
  .people {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(84px, 1fr));
    gap: 8px 4px; padding: 4px 0 2px; flex: 1 0 auto; align-content: center;
  }
  ha-card.compact-layout { padding-top: 14px; }
  ha-card.compact-layout .people { grid-template-columns: repeat(auto-fit, minmax(62px, 1fr)); padding: 0; }
  .p {
    display: flex; flex-direction: column; align-items: center; min-width: 0; cursor: pointer;
    padding: 4px 2px; border-radius: 12px; outline: none; -webkit-tap-highlight-color: transparent;
  }
  .p:focus-visible { box-shadow: 0 0 0 2px var(--primary-color); }
  .av { position: relative; width: 56px; height: 56px; flex: none; margin-bottom: 8px; }
  ha-card.compact-layout .av { width: 50px; height: 50px; margin-bottom: 6px; }
  .pic {
    width: 100%; height: 100%; border-radius: 50%; overflow: hidden; box-sizing: border-box;
    display: flex; align-items: center; justify-content: center;
    background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
    color: var(--secondary-text-color); transition: box-shadow .2s, filter .3s, background .2s;
  }
  .pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .pic.txt { font-size: 18px; font-weight: 600; color: var(--primary-text-color); }
  .pic.icon { color: var(--pc); background: color-mix(in srgb, var(--pc) 20%, transparent); --mdc-icon-size: 28px; }
  .pic.icon ha-icon, .pic.icon ha-state-icon { display: flex; }
  .p[data-status="unknown"] .pic { filter: grayscale(1); opacity: .7; }
  @media (hover: hover) {
    .p:hover .pic { box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary-text-color) 10%, transparent); }
    .p:hover .pic.icon { background: color-mix(in srgb, var(--pc) 32%, transparent); }
  }

  /* Status-Punkt unten rechts: grün zu Hause, rot unterwegs, grau unbekannt */
  .st {
    position: absolute; right: -1px; bottom: -1px; width: 15px; height: 15px; border-radius: 50%;
    box-sizing: border-box; border: 2.5px solid var(--card-background-color, #fff);
    background: var(--disabled-color, #9e9e9e); transition: background .3s;
  }
  ha-card.compact-layout .st { width: 14px; height: 14px; }
  .p[data-status="home"] .st { background: var(--moon-home, var(--success-color, #2e7d32)); }
  .p[data-status="away"] .st { background: var(--moon-away, var(--error-color, #db4437)); }
  ha-card:not(.still) .p[data-status="home"] .st { animation: moon-st 2.4s ease-out 1; }
  @keyframes moon-st {
    0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--success-color, #2e7d32) 55%, transparent); }
    100% { box-shadow: 0 0 0 8px transparent; }
  }

  /* Akku oben rechts als kleine Pille */
  .bat {
    position: absolute; top: -6px; left: calc(100% - 16px); z-index: 1;
    display: flex; align-items: center; gap: 3px; height: 20px; padding: 0 5px; box-sizing: border-box;
    border-radius: 10px; white-space: nowrap;
    background: var(--card-background-color, #fff);
    border: 1px solid color-mix(in srgb, var(--primary-text-color) 14%, transparent);
    color: var(--secondary-text-color); --mdc-icon-size: 14px;
    font-size: 10px; font-weight: 600; font-variant-numeric: tabular-nums; line-height: 1;
  }
  .bat[hidden] { display: none; }
  .bi { display: flex; }
  .bat[data-level="charging"] .lvl { opacity: .45; }
  .bat .pct:empty { display: none; }
  .bat[data-level="mid"] { color: var(--warning-color, #ff9800); }
  .bat[data-level="low"] { color: var(--error-color, #db4437); }
  .bat[data-level="charging"] { color: var(--success-color, #2e7d32); }
  ha-card:not(.still) .bat[data-level="charging"] .lvl { animation: moon-charge 1.6s ease-in-out infinite; }
  @keyframes moon-charge { 50% { opacity: .15; } }

  .name {
    max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: center;
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-bold, 600);
    color: var(--primary-text-color); line-height: 1.3;
  }
  .line {
    max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: center;
    font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); line-height: 1.35;
    font-variant-numeric: tabular-nums;
  }
  .empty { grid-column: 1 / -1; padding: 16px 0; text-align: center; color: var(--secondary-text-color); font-size: 14px; }
  @keyframes moon-p-in { from { opacity: 0; transform: translateY(6px) scale(.96); } to { opacity: 1; transform: none; } }
  .p.enter { animation: moon-p-in .45s cubic-bezier(.2,.8,.2,1) both; animation-delay: calc(var(--i, 0) * 60ms); }
  @media (prefers-reduced-motion: reduce) { .p.enter, .st, .bat .lvl { animation: none !important; } }
`;

/* ---------------- Editor ---------------- */

const BATTERY_FILTER = [{ domain: "sensor", device_class: "battery" }];

class HaMoonPeopleCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      people: {
        title: "Personen (leer = alle)",
        subTitle: "Person bearbeiten",
        addLabel: "Person hinzufügen",
        domain: "person",
        newItem: (entity) => ({ entity }),
        swatch: (item) => (item.color ? cssColor(item.color) : "var(--secondary-text-color)"),
        labels: {
          entity: "Person",
          name: "Name (leer = Name der Person)",
          avatar: "Darstellung",
          icon: "Icon",
          color: "Farbe des Icons",
          image: "Eigenes Bild (URL)",
          battery: "Akku des Handys (leer = automatisch)",
          battery_state: "Ladezustand (leer = automatisch)",
          tap_action: "Verhalten bei Antippen",
          hold_action: "Verhalten bei Gedrückthalten",
        },
        itemSchema: () => [
          { name: "entity", required: true, selector: { entity: { domain: "person" } } },
          { name: "name", selector: { text: {} } },
          {
            name: "avatar",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "", label: "Wie die Karte" },
                  { value: "picture", label: "Bild" },
                  { value: "icon", label: "Icon" },
                ],
              },
            },
          },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "icon", selector: { icon: {} } },
              { name: "color", selector: { ui_color: {} } },
            ],
          },
          { name: "image", selector: { text: {} } },
          { name: "battery", selector: { entity: { filter: BATTERY_FILTER } } },
          { name: "battery_state", selector: { entity: { domain: ["sensor", "binary_sensor"] } } },
          { name: "tap_action", selector: { ui_action: { default_action: "more-info" } } },
          { name: "hold_action", selector: { ui_action: { default_action: "none" } } },
        ],
      },
    };
  }

  get _defaults() {
    const { icon, color, ...rest } = DEFAULTS;
    return { ...rest, show_header: this._config?.layout !== "compact" };
  }

  get _labels() {
    return {
      title: "Titel (leer = Wer ist zu Hause)",
      subtitle: "Untertitel (leer = Anzahl zu Hause)",
      layout: "Darstellung",
      avatar: "Personen zeigen als",
      show_header: "Kopf anzeigen",
      show_battery: "Akku des Handys anzeigen",
      show_map_button: "Karten-Knopf im Kopf",
      map_tap_action: "Verhalten des Karten-Knopfs",
      icon: "Icon",
    };
  }

  get _helpers() {
    return {
      show_battery: "Automatisch über das Handy der Person (Companion App), sonst pro Person wählbar.",
    };
  }

  _schema(config) {
    const compact = config.layout === "compact";
    const header = config.show_header ?? !compact;
    return [
      {
        name: "layout",
        selector: {
          select: {
            mode: "box",
            options: [
              { value: "normal", label: "Normal" },
              { value: "compact", label: "Kompakt" },
            ],
          },
        },
      },
      {
        name: "avatar",
        selector: {
          select: {
            mode: "box",
            options: [
              { value: "picture", label: "Bild" },
              { value: "icon", label: "Icon" },
            ],
          },
        },
      },
      { type: "moon_list", name: "people" },
      {
        type: "expandable",
        name: "",
        title: "Darstellung",
        icon: "mdi:palette",
        schema: [
          { name: "show_header", selector: { boolean: {} } },
          ...(header
            ? [
                {
                  type: "grid",
                  name: "",
                  schema: [
                    { name: "title", selector: { text: {} } },
                    { name: "subtitle", selector: { text: {} } },
                    { name: "icon", selector: { icon: {} } },
                    { name: "color", selector: { ui_color: { default_color: DEFAULTS.color } } },
                  ],
                },
                { name: "show_map_button", selector: { boolean: {} } },
                ...(config.show_map_button !== false
                  ? [{ name: "map_tap_action", selector: { ui_action: { default_action: "navigate" } } }]
                  : []),
              ]
            : []),
          {
            type: "grid",
            name: "",
            schema: [
              { name: "show_battery", selector: { boolean: {} } },
              { name: "animate", selector: { boolean: {} } },
            ],
          },
        ],
      },
    ];
  }

  _commit(config) {
    // Kopf folgt der Darstellung (normal mit, kompakt ohne), solange nicht bewusst anders gewählt
    const prevLayout = this._config?.layout || "normal";
    if ((config.layout || "normal") !== prevLayout || config.show_header === ((config.layout || "normal") !== "compact")) {
      delete config.show_header;
    }
    if (Array.isArray(config.people)) {
      config.people = config.people.map((p) => {
        const q = { ...p };
        if (!q.avatar) delete q.avatar;
        return Object.keys(q).length === 1 && q.entity ? q.entity : q;
      });
      if (!config.people.length) delete config.people;
    }
    super._commit(config);
  }
}

customElements.define("ha-moon-people-card", HaMoonPeopleCard);
customElements.define("ha-moon-people-card-editor", HaMoonPeopleCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-people-card",
  name: "Moon People (Wer ist zu Hause)",
  description: "Personen mit Status-Punkt, Ort und Akkustand des Handys – normal oder kompakt",
  preview: true,
});

console.info(`%c HA-MOON-PEOPLE-CARD %c v${VERSION} `, "background:#ff7043;color:#000", "");
}

/* ======== ha-moon-waste-card ======== */
{
/**
 * HA Moon Waste Card
 * Die nächsten Abfuhrtermine aus einem Kalender – als Moon-Kacheln (Standard) oder als Countdown-Ringe.
 * Farbe und Icon je Abfallart werden aus dem Titel des Termins abgeleitet.
 *
 * type: custom:ha-moon-waste-card
 * entity: calendar.abfall        # oder entities: [calendar.a, calendar.b]
 * layout: tiles                  # tiles = Kacheln, rings = Countdown-Ringe
 * count: 2                       # Kacheln: 2, Ringe: 3
 * types:                         # optional, ergänzt bzw. übersteuert die eingebauten Arten
 *   - match: Altmetall
 *     icon: mdi:wrench
 *     color: blue-grey
 */


const DEFAULTS = {
  icon: "mdi:trash-can-outline",
  color: "green",
  layout: "tiles",
  days: 60,
  highlight_days: 1,
  ring_days: 14,
  summary_style: "tiles",
  summary_columns: "auto",
  animate: true,
};

/** Kacheln: mindestens so breit, damit „in 10 Tagen“ und „Papier · Do. 17.12.“ Platz haben */
const TILE_MIN = 170;
/** Ringe: Mindestbreite einer Spalte (darunter werden überzählige Ringe ausgeblendet, nie umgebrochen) */
const RING_MIN = 48;

const STRINGS = {
  de: {
    default_title: "Abfall",
    today: "Heute",
    tomorrow: "Morgen",
    in_days: (n) => `in ${n} Tagen`,
    short_days: (n) => `${n} T.`,
    day: "Tag",
    days: "Tage",
    none: "Keine Termine",
    no_entity: "Kein Kalender gewählt",
  },
  en: {
    default_title: "Waste",
    today: "Today",
    tomorrow: "Tomorrow",
    in_days: (n) => `in ${n} days`,
    short_days: (n) => `${n} d`,
    day: "day",
    days: "days",
    none: "No upcoming dates",
    no_entity: "No calendar selected",
  },
};

/** Eingebaute Abfallarten: Stichwort im Titel → Icon und Farbe (Reihenfolge = Vorrang) */
const TYPES = [
  { re: /karton|cardboard|carton/i, icon: "mdi:package-variant-closed", color: "#a1734a" },
  { re: /papier|paper|zeitung/i, icon: "mdi:newspaper-variant-outline", color: "#1e88e5" },
  { re: /grün|gruen|bio|kompost|garten|green|garden|organic/i, icon: "mdi:leaf", color: "#43a047" },
  { re: /plastik|kunststoff|gelb|wertstoff|verpackung|plastic|recycl/i, icon: "mdi:recycle", color: "#f9a825" },
  { re: /glas|glass/i, icon: "mdi:bottle-wine-outline", color: "#00897b" },
  { re: /metall|alu|dosen|blech|metal|tin|can\b/i, icon: "mdi:silverware-variant", color: "#78909c" },
  { re: /sperr|bulky/i, icon: "mdi:sofa-outline", color: "#8e24aa" },
  { re: /sonder|gift|batter|hazard|elektro|e-waste/i, icon: "mdi:biohazard", color: "#e53935" },
  { re: /christbaum|tannenbaum|weihnachtsbaum|christmas tree/i, icon: "mdi:pine-tree", color: "#2e7d32" },
  { re: /kehricht|rest|haus|müll|muell|abfall|trash|waste|garbage|refuse/i, icon: "mdi:trash-can-outline", color: "#6d6a66" },
];

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const RELOAD_MS = 30 * 60 * 1000;
const RING_R = 15;
const RING_L = 2 * Math.PI * RING_R;

/** Start eines Kalender-Termins: ganztägig { date } (lokaler Tag) oder { dateTime } */
function parseStart(s) {
  if (typeof s === "string") s = /T/.test(s) ? { dateTime: s } : { date: s };
  if (s?.date) {
    const [y, m, d] = s.date.split("-").map(Number);
    return { at: new Date(y, m - 1, d), allDay: true };
  }
  return { at: new Date(s?.dateTime || 0), allDay: false };
}

class HaMoonWasteCard extends MoonCardBase {
  constructor() {
    super();
    this._sizeByContent = true;
    this._events = [];
    this._loadedAt = 0;
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-waste-card-editor");
  }

  static getStubConfig(hass) {
    const ids = Object.keys(hass?.states || {}).filter((e) => e.startsWith("calendar."));
    const cal = ids.find((e) => /abfall|müll|muell|waste|trash|garbage|entsorgung|kehricht/i.test(e)) || ids[0];
    return { entity: cal || "calendar.abfall" };
  }

  get _calendars() {
    const c = this._config || {};
    const list = Array.isArray(c.entities) ? c.entities : c.entities ? [c.entities] : [];
    return [...new Set([c.entity, ...list].filter(Boolean))];
  }

  get _entity() {
    return this._calendars[0];
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    const prev = this._config;
    const cfg = { ...config };
    // Frühere Darstellungen (Zeilen, getönte Kacheln) gehen in den neuen Kacheln auf
    if (cfg.layout !== "rings") cfg.layout = "tiles";
    this._config = { ...DEFAULTS, ...cfg };
    const c = this._config;
    if (!prev || JSON.stringify([prev.entity, prev.entities, prev.days]) !== JSON.stringify([c.entity, c.entities, c.days])) {
      this._loadedAt = 0;
    }
    if (prev && prev.layout !== c.layout) this._sig = null;
    this._animDone = false;
    this._render();
    if (this._hass) this._load();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!this._config) return;
    if (!old) {
      this._render();
      this._load();
      return;
    }
    // Kalender ändert sich (neuer Tag, neuer Termin): neu laden
    if (this._calendars.some((e) => old.states[e] !== hass.states[e]) || Date.now() - this._loadedAt > RELOAD_MS) {
      this._load(true);
    }
  }

  connectedCallback() {
    super.connectedCallback();
    // „Morgen“ wird um Mitternacht zu „Heute“: regelmässig neu zeichnen
    this._tick = setInterval(() => {
      const day = new Date().toDateString();
      if (day !== this._day) this._load(true);
    }, 5 * 60 * 1000);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._tick);
  }

  get _rings() {
    return this._config?.layout === "rings";
  }

  get _count() {
    const n = Number(this._config?.count);
    return Math.max(1, Math.min(8, n || (this._rings ? 3 : 2)));
  }

  getCardSize() {
    const head = this._config?.title ? 1 : 0;
    return (this._rings ? 2 : this._count) + head;
  }

  getGridOptions() {
    const head = this._config?.title ? 1 : 0;
    // Kacheln in 6 Spalten untereinander: je Kachel knapp eine Zeile; Ringe: zwei Zeilen
    const rows = this._rings ? 2 : Math.max(2, Math.ceil((this._count * 60 + 8) / 64));
    return { columns: 6, rows: this._gridRows(rows + head), min_columns: 3, min_rows: 1 };
  }

  /* ---------------- Daten ---------------- */

  async _load(force = false) {
    const cals = this._calendars;
    if (!this._hass || !cals.length || this._loading) return;
    if (!force && this._loadedAt && Date.now() - this._loadedAt < RELOAD_MS) return;
    this._loading = true;
    this._loadedAt = Date.now();
    this._day = new Date().toDateString();
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start.getTime() + (Math.max(1, Number(this._config.days) || 60) + 1) * 86400000);
    try {
      const lists = await Promise.all(
        cals.map((e) =>
          this._hass
            .callApi(
              "GET",
              `calendars/${e}?start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`
            )
            .catch(() => [])
        )
      );
      const seen = new Set();
      this._events = lists
        .flat()
        .map((e) => ({ title: e.summary || "", description: e.description, ...parseStart(e.start), uid: e.uid }))
        .filter((e) => {
          // gleiche Abfuhr aus zwei Kalendern nur einmal
          const k = `${e.title}|${e.at.toDateString()}`;
          if (seen.has(k)) return false;
          seen.add(k);
          return e.at >= start;
        })
        .sort((a, b) => a.at - b.at);
      this._error = null;
    } catch (err) {
      this._error = String(err?.message || err);
    } finally {
      this._loading = false;
      this._render();
    }
  }

  /** Abfallart: eigene Typen zuerst (Text oder /Regex/), dann die eingebauten */
  _typeOf(title) {
    for (const t of Array.isArray(this._config.types) ? this._config.types : []) {
      if (!t?.match) continue;
      let hit = false;
      const m = /^\/(.+)\/([a-z]*)$/.exec(t.match);
      try {
        hit = m ? new RegExp(m[1], m[2] || "i").test(title) : title.toLowerCase().includes(String(t.match).toLowerCase());
      } catch (e) {}
      if (hit) {
        const base = TYPES.find((x) => x.re.test(title)) || TYPES[TYPES.length - 1];
        return { name: t.name, icon: t.icon || base.icon, color: t.color ? cssColor(t.color) : base.color };
      }
    }
    const b = TYPES.find((x) => x.re.test(title));
    return b ? { icon: b.icon, color: b.color } : { icon: this._config.icon || DEFAULTS.icon, color: "var(--moon-color)" };
  }

  /* ---------------- Darstellung ---------------- */

  _days(at) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const d = new Date(at);
    d.setHours(0, 0, 0, 0);
    return Math.round((d - today) / 86400000);
  }

  _when(n) {
    const t = this._t;
    return n <= 0 ? t.today : n === 1 ? t.tomorrow : t.in_days(n);
  }

  _date(ev) {
    let s = ev.at.toLocaleDateString(this._locale, { weekday: "short", day: "numeric", month: "numeric" }).replace(/\.,/, ".");
    if (!ev.allDay) s += `, ${ev.at.toLocaleTimeString(this._locale, { hour: "2-digit", minute: "2-digit" })}`;
    return s;
  }

  /** Nur Wochentag und Datum, ohne Uhrzeit (für die schmale Zeile unter dem Ring) */
  _dayDate(ev) {
    return ev.at.toLocaleDateString(this._locale, { weekday: "short", day: "numeric", month: "numeric" }).replace(/\.,/, ".");
  }

  /** Spalten: Kacheln fest (summary_columns) oder nach Breite; Ringe nach Breite */
  _onResize() {
    const items = this.shadowRoot.querySelector(".items");
    if (!items) return;
    const n = Math.max(1, Math.min(this._count, this._events.length || this._count));
    const w = items.clientWidth || this._width || 0;
    // Breite noch unbekannt (Karte nicht im DOM): alle zeigen, der ResizeObserver korrigiert
    let cols;
    if (this._rings) cols = w ? Math.min(n, Math.max(1, Math.floor((w + 4) / (RING_MIN + 4)))) : n;
    else {
      const fixed = Math.round(Number(this._config.summary_columns));
      cols = fixed >= 1 && fixed <= 5 ? fixed : w ? Math.min(n, 4, Math.max(1, Math.floor((w + 8) / (TILE_MIN + 8)))) : 1;
    }
    items.style.setProperty("--cols", String(cols));
    // Ringe immer in einer Reihe: was nicht Platz hat, fällt weg (wie die Tage der Wetterkarte)
    if (this._rings) [...items.children].forEach((el, i) => el.classList.toggle("over", i >= cols));
  }

  _render() {
    const c = this._config;
    if (!c) return;
    this._ensureCard(STYLE, `${HEADER_HTML}<div class="items moon-tiles"></div>`);
    this._applyCommon();
    const root = this.shadowRoot;
    const card = root.querySelector("ha-card");
    const items = root.querySelector(".items");
    card.classList.toggle("rings", this._rings);
    card.classList.toggle("still", c.animate === false);
    card.classList.toggle("headless", !c.title);
    root.querySelector(".header").hidden = !c.title;
    root.querySelector(".subtitle").textContent = c.subtitle || "";
    items.classList.toggle("moon-tiles", !this._rings);
    if (this._rings) items.classList.remove("tiles");
    else this._applyTiles(items);
    this._renderItems();
  }

  _renderHeader() {
    const root = this.shadowRoot;
    const c = this._config;
    root.querySelector(".title").textContent = c.title || "";
    this._setIcon(root.querySelector(".icon-wrap"), c.icon || DEFAULTS.icon, "");
  }

  /** Eine Kachel: Icon der Abfallart, „Morgen“ / „in 4 Tagen“, darunter Art · Datum */
  _tile(ev, type, n, soon) {
    const t = this._t;
    const when = this._when(n);
    const short = n <= 1 ? when : t.short_days(n);
    return tileHtml({
      cls: `wt${soon ? " soon" : ""}`,
      attrs: ` style="--c:${esc(type.color)}"`,
      title: esc([ev.title, ev.description].filter(Boolean).join("\n")),
      icon: `<ha-icon icon="${esc(type.icon)}"></ha-icon>`,
      value: `<span class="lg">${esc(when)}</span><span class="sh">${esc(short)}</span>`,
      label: `<span class="nm">${esc(type.name || ev.title)}</span><span class="dt"> · ${esc(this._date(ev))}</span>`,
    });
  }

  /** Ein Ring: füllt sich, je näher der Termin (ring_days = leer); bald fällig zeigt das Icon */
  _ring(ev, type, n, soon) {
    const t = this._t;
    const span = Math.max(2, Number(this._config.ring_days) || 14);
    const p = Math.max(0.06, Math.min(1, 1 - n / span));
    const name = type.name || ev.title;
    const center = soon
      ? `<ha-icon icon="${esc(type.icon)}"></ha-icon>`
      : `<b>${n}</b><small>${esc(n === 1 ? t.day : t.days)}</small>`;
    return `<div class="wr${soon ? " soon" : ""}" style="--c:${esc(type.color)}" title="${esc([ev.title, ev.description].filter(Boolean).join("\n"))}">
      <div class="ring"><svg viewBox="0 0 36 36" aria-hidden="true">
        <circle class="bg" cx="18" cy="18" r="${RING_R}"/>
        <circle class="fg" cx="18" cy="18" r="${RING_R}" stroke-dasharray="${(p * RING_L).toFixed(2)} ${RING_L.toFixed(2)}"/>
      </svg><div class="num">${center}</div></div>
      <div class="r-name">${esc(soon ? this._when(n) : name)}</div>
      <div class="r-date">${esc(soon ? name : this._dayDate(ev))}</div>
    </div>`;
  }

  _renderItems() {
    const wrap = this.shadowRoot.querySelector(".items");
    const t = this._t;
    if (!this._calendars.length || this._error || (!this._events.length && this._loadedAt && !this._loading)) {
      this._sig = null;
      const msg = !this._calendars.length ? t.no_entity : this._error || t.none;
      wrap.innerHTML = `<div class="empty">${esc(msg)}</div>`;
      return;
    }
    if (!this._events.length) return;
    const hlRaw = this._config.highlight_days;
    const hl = hlRaw === "" || hlRaw == null || !Number.isFinite(Number(hlRaw)) ? 1 : Number(hlRaw);
    const html = this._events
      .slice(0, this._count)
      .map((ev) => {
        const type = this._typeOf(ev.title);
        const n = this._days(ev.at);
        return this._rings ? this._ring(ev, type, n, n <= hl) : this._tile(ev, type, n, n <= hl);
      })
      .join("");
    if (html !== this._sig) {
      const enter = !this._animDone && this._config.animate !== false;
      this._animDone = true;
      this._sig = html;
      wrap.innerHTML = html;
      if (enter) {
        [...wrap.children].forEach((el, i) => {
          el.classList.add("enter");
          el.style.setProperty("--i", i);
          el.addEventListener("animationend", () => el.classList.remove("enter"), { once: true });
        });
      }
    }
    this._onResize();
  }
}

const STYLE = `
  ${TILE_STYLE}
  ha-card.headless { padding-top: 8px; padding-bottom: 8px; }
  ha-card:not(.rings) { padding-left: 8px; padding-right: 8px; }
  ha-card:not(.rings) .header { margin: 0 2px; }
  .items { flex: 1 0 auto; min-height: 0; }
  ha-card.fit .items { flex: 1 1 0; overflow: hidden; }

  /* ---------- Kacheln (Moon-Kacheln wie Geräte-/Fahrzeugkarte) ---------- */
  .moon-tile.wt { cursor: inherit; }
  /* Etwas flacher als in den anderen Karten: zwei Kacheln übereinander passen genau in 2 Rasterzeilen */
  ha-card.headless:not(.rings) { padding: 6px; }
  .moon-tiles.tiles .moon-tile.wt { padding: 6px 8px; }
  .wt .mt-icon { --tc: var(--c); }
  .moon-tiles.tiles .moon-tile.wt.soon { background: color-mix(in srgb, var(--c) 16%, transparent); }
  .wt.soon .mt-icon { background: var(--c); color: #fff; }
  .wt.soon .mt-value { color: var(--c); font-weight: var(--ha-font-weight-bold, 600); }
  @media (hover: hover) { .moon-tile.wt.soon:hover .mt-icon { background: var(--c); } }
  .wt .sh { display: none; }
  /* Schmale Kachel: ohne Datum; sehr schmal: „4 T.“ statt „in 4 Tagen“ */
  @container (max-width: 159px) { .wt .dt { display: none; } }
  @container (max-width: 109px) { .wt .lg { display: none; } .wt .sh { display: inline; } }

  /* ---------- Countdown-Ringe ---------- */
  ha-card.rings .items {
    display: grid; grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr)); gap: 4px;
    align-content: center; align-items: start;
  }
  .wr { display: flex; flex-direction: column; align-items: center; min-width: 0; container-type: inline-size; }
  .wr.over { display: none; }
  .ring { position: relative; width: 56px; height: 56px; flex: none; }
  .ring svg { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); overflow: visible; }
  .ring circle { fill: none; stroke-width: 3; }
  .ring .bg { stroke: color-mix(in srgb, var(--c) 18%, transparent); }
  .ring .fg { stroke: var(--c); stroke-linecap: round; transition: stroke-dasharray .6s cubic-bezier(.2,.8,.2,1); }
  .ring .num {
    position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
    line-height: 1; color: var(--primary-text-color);
  }
  .ring .num b { font-size: 19px; font-weight: var(--ha-font-weight-medium, 500); font-variant-numeric: tabular-nums; }
  .ring .num small { font-size: 10px; color: var(--secondary-text-color); margin-top: 1px; }
  .ring .num ha-icon { --mdc-icon-size: 24px; color: var(--c); display: flex; }
  .wr.soon .ring .bg { stroke: color-mix(in srgb, var(--c) 30%, transparent); }
  .r-name, .r-date { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: center; }
  .r-name { margin-top: 4px; font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-medium, 500); line-height: 1.3; color: var(--primary-text-color); }
  .wr.soon .r-name { color: var(--c); font-weight: var(--ha-font-weight-bold, 600); }
  .r-date { font-size: 11px; line-height: 1.25; color: var(--secondary-text-color); }
  /* Schmale Spalte (Handy, halbe Breite): kleinerer Ring */
  @container (max-width: 59px) {
    .ring { width: 46px; height: 46px; }
    .ring .num b { font-size: 16px; }
    .ring .num small { font-size: 9px; }
    .ring .num ha-icon { --mdc-icon-size: 20px; }
    .r-name { font-size: 11px; }
    .r-date { font-size: 10px; }
  }

  .empty { flex: 1; display: flex; align-items: center; justify-content: center; text-align: center;
    color: var(--secondary-text-color); font-size: 13px; padding: 8px 0; grid-column: 1 / -1; }
  @keyframes moon-w-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  .enter { animation: moon-w-in .45s cubic-bezier(.2,.8,.2,1) both; animation-delay: calc(var(--i, 0) * 60ms); }
  ha-card.still .enter { animation: none; }
  @media (prefers-reduced-motion: reduce) { .enter { animation: none; } }
`;

/* ---------------- Editor ---------------- */

class HaMoonWasteCardEditor extends MoonEditorBase {
  get _defaults() {
    const { icon, color, ...rest } = DEFAULTS;
    return rest;
  }

  get _labels() {
    return {
      entity: "Abfallkalender",
      entities: "Weitere Kalender (optional)",
      layout: "Darstellung",
      count: "Anzahl Termine",
      days: "Vorschau (Tage)",
      highlight_days: "Hervorheben ab (Tage vorher)",
      ring_days: "Ring voll in (Tage)",
      title: "Titel (leer = ohne Kopf)",
      subtitle: "Untertitel",
      icon: "Icon",
    };
  }

  get _helpers() {
    return {
      highlight_days: "0 = nur heute, 1 = heute und morgen.",
      count: "Leer = 2 Kacheln bzw. 3 Ringe.",
      ring_days: "Der Ring füllt sich über so viele Tage bis zur Abfuhr.",
      layout: "Farbe und Icon je Abfallart kommen aus dem Titel. Eigene Arten im YAML unter types (match, name, icon, color).",
    };
  }

  _schema(config) {
    const rings = config?.layout === "rings";
    return [
      { name: "entity", required: true, selector: { entity: { domain: "calendar" } } },
      {
        name: "layout",
        selector: {
          select: {
            mode: "box",
            options: [
              { value: "tiles", label: "Kacheln" },
              { value: "rings", label: "Countdown-Ringe" },
            ],
          },
        },
      },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "count", selector: { number: { min: 1, max: 8, step: 1, mode: "box" } } },
          { name: "highlight_days", selector: { number: { min: 0, max: 7, step: 1, mode: "box" } } },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: rings ? "Ringe" : "Kacheln",
        icon: "mdi:palette",
        schema: rings
          ? [{ name: "ring_days", selector: { number: { min: 2, max: 60, step: 1, mode: "box", unit_of_measurement: "d" } } }]
          : summaryStyleSchema(),
      },
      {
        type: "expandable",
        name: "",
        title: "Weitere Optionen",
        icon: "mdi:tune",
        schema: [
          { name: "entities", selector: { entity: { domain: "calendar", multiple: true } } },
          { name: "days", selector: { number: { min: 7, max: 365, step: 1, mode: "box", unit_of_measurement: "d" } } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "title", selector: { text: {} } },
              { name: "subtitle", selector: { text: {} } },
              { name: "icon", selector: { icon: {} } },
              { name: "animate", selector: { boolean: {} } },
            ],
          },
        ],
      },
      interactionsSchema(),
    ];
  }

  setConfig(config) {
    // Frühere Darstellungen (list) zeigt die Karte als Kacheln – im Editor ebenso
    super.setConfig(config?.layout && config.layout !== "rings" && config.layout !== "tiles" ? { ...config, layout: "tiles" } : config);
  }

  _commit(config) {
    if (Array.isArray(config.entities) && !config.entities.length) delete config.entities;
    super._commit(config);
  }
}

customElements.define("ha-moon-waste-card", HaMoonWasteCard);
customElements.define("ha-moon-waste-card-editor", HaMoonWasteCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-waste-card",
  name: "Moon Waste (Abfallkalender)",
  description: "Die nächsten Abfuhrtermine – als Kacheln oder Countdown-Ringe, Farbe und Icon je Abfallart",
  preview: true,
});

console.info(`%c HA-MOON-WASTE-CARD %c v${VERSION} `, "background:#43a047;color:#fff", "");
}

/* ======== ha-moon-media-player-card ======== */
{
/**
 * HA Moon Media Player Card
 * Mediaplayer im Design der ha-moon-* Karten – drei Darstellungen, die sich der Rastergrösse anpassen
 * (6×1 wie eine Kachel, 6×2, 6×3, 6×4, 12×…).
 *
 * type: custom:ha-moon-media-player-card
 * entity: media_player.wohnzimmer
 * layout: album                 # album (Cover gross, Standard) | tile (Cover als Icon) | background (Cover als Hintergrund)
 * primary_info: auto            # auto | title | series | player
 * secondary_info: auto          # auto oder Liste: state, artist, album, series, episode, episode_title, title,
 *                               #   channel, app, source, user, player
 * show_chip: true               # Player · App oben (ab 3 Zeilen bzw. Hintergrund)
 * show_progress: true
 * show_controls: true
 * show_shuffle_repeat: true
 * show_volume: true             # ab 4 Zeilen
 * cover_shape: rounded          # Darstellung „tile“: rounded | round
 * color: ""                     # leer = Farbe aus dem Cover
 * size: medium                  # nur ausserhalb des Rasters: small | medium | large
 */


const DEFAULTS = {
  layout: "album",
  primary_info: "auto",
  secondary_info: "auto",
  show_chip: true,
  show_progress: true,
  show_controls: true,
  show_shuffle_repeat: true,
  show_volume: true,
  cover_shape: "rounded",
  color: "",
  size: "medium",
  animate: true,
};
const LAYOUTS = ["album", "tile", "background"];
const INFO_TOKENS = ["state", "artist", "album", "series", "episode", "episode_title", "title", "channel", "app", "source", "user", "player"];

// MediaPlayerEntityFeature
const F = { PAUSE: 1, SEEK: 2, VOLUME_SET: 4, VOLUME_MUTE: 8, PREV: 16, NEXT: 32, TURN_ON: 128, TURN_OFF: 256, STOP: 4096, PLAY: 16384, SHUFFLE: 32768, REPEAT: 262144 };

const STRINGS = {
  de: {
    default_title: "Mediaplayer",
    state: { playing: "Läuft", paused: "Pausiert", buffering: "Puffert", idle: "Bereit", on: "An", off: "Aus", standby: "Standby", unavailable: "Nicht verfügbar", unknown: "Unbekannt" },
    play: "Abspielen", pause: "Pause", prev: "Zurück", next: "Weiter", shuffle: "Zufall", repeat: "Wiederholen",
    mute: "Stumm", power: "Ein/Aus", more: "Details", no_entity: "Bitte einen Mediaplayer wählen",
  },
  en: {
    default_title: "Media player",
    state: { playing: "Playing", paused: "Paused", buffering: "Buffering", idle: "Idle", on: "On", off: "Off", standby: "Standby", unavailable: "Unavailable", unknown: "Unknown" },
    play: "Play", pause: "Pause", prev: "Previous", next: "Next", shuffle: "Shuffle", repeat: "Repeat",
    mute: "Mute", power: "Power", more: "Details", no_entity: "Please choose a media player",
  },
};

const P = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
const SVG = {
  play: P("M8 5.1v13.8c0 .8.9 1.3 1.6.8l10.4-6.9a1 1 0 0 0 0-1.6L9.6 4.3C8.9 3.8 8 4.3 8 5.1z"),
  pause: P("M7 5h3.2v14H7zM13.8 5H17v14h-3.2z"),
  prev: P("M6 6h2v12H6zm3.5 6 8.5 6V6z"),
  next: P("M16 6h2v12h-2zM6 18l8.5-6L6 6z"),
  shuffle: P("M14.83 13.41L13.42 14.82L16.55 17.95L14.5 20H20V14.5L17.96 16.54L14.83 13.41M14.5 4L16.54 6.04L4 18.59L5.41 20L17.96 7.46L20 9.5V4M10.59 9.17L5.41 4L4 5.41L9.17 10.58L10.59 9.17Z"),
  repeat: P("M17 17H7V14L3 18L7 22V19H19V13H17M7 7H17V10L21 6L17 2V5H5V11H7V7Z"),
  repeat_one: P("M13 15V9H12L10 10V11H11.5V15M17 17H7V14L3 18L7 22V19H19V13H17M7 7H17V10L21 6L17 2V5H5V11H7V7Z"),
  vol: P("M14 3.23V5.29C16.89 6.15 19 8.83 19 12S16.89 17.84 14 18.7V20.77C18 19.86 21 16.28 21 12S18 4.14 14 3.23M16.5 12C16.5 10.23 15.5 8.71 14 7.97V16C15.5 15.29 16.5 13.76 16.5 12M3 9V15H7L12 20V4L7 9H3Z"),
  muted: P("M12 4L9.91 6.09L12 8.18M4.27 3L3 4.27L7.73 9H3V15H7L12 20V13.27L16.25 17.53C15.58 18.04 14.83 18.46 14 18.7V20.77C15.38 20.45 16.63 19.82 17.68 18.96L19.73 21L21 19.73L12 10.73M19 12C19 12.94 18.8 13.82 18.46 14.64L19.97 16.15C20.62 14.91 21 13.5 21 12C21 7.72 18 4.14 14 3.23V5.29C16.89 6.15 19 8.83 19 12M16.5 12C16.5 10.23 15.5 8.71 14 7.97V10.18L16.45 12.63C16.5 12.43 16.5 12.21 16.5 12Z"),
  power: P("M16.56 5.44L15.11 6.89C16.84 7.94 18 9.83 18 12A6 6 0 0 1 12 18A6 6 0 0 1 6 12C6 9.83 7.16 7.94 8.88 6.88L7.44 5.44C5.36 6.88 4 9.28 4 12A8 8 0 0 0 12 20A8 8 0 0 0 20 12C20 9.28 18.64 6.88 16.56 5.44M13 3H11V13H13"),
  more: P("M12 16A2 2 0 0 1 14 18A2 2 0 0 1 12 20A2 2 0 0 1 10 18A2 2 0 0 1 12 16M12 10A2 2 0 0 1 14 12A2 2 0 0 1 12 14A2 2 0 0 1 10 12A2 2 0 0 1 12 10M12 4A2 2 0 0 1 14 6A2 2 0 0 1 12 8A2 2 0 0 1 10 6A2 2 0 0 1 12 4Z"),
  speaker: P("M17 2H7C5.9 2 5 2.9 5 4V20C5 21.1 5.9 22 7 22H17C18.1 22 19 21.1 19 20V4C19 2.9 18.1 2 17 2M12 4C13.1 4 14 4.9 14 6S13.1 8 12 8 10 7.1 10 6 10.9 4 12 4M12 20C9.24 20 7 17.76 7 15S9.24 10 12 10 17 12.24 17 15 14.76 20 12 20M12 12C10.34 12 9 13.34 9 15S10.34 18 12 18 14 16.66 14 15 12.66 12 12 12Z"),
  music: P("M12 3V13.55C11.41 13.21 10.73 13 10 13C7.79 13 6 14.79 6 17S7.79 21 10 21 14 19.21 14 17V7H18V3H12Z"),
  movie: P("M18 4L20 8H17L15 4H13L15 8H12L10 4H8L10 8H7L5 4H4C2.9 4 2 4.9 2 6V18C2 19.1 2.9 20 4 20H20C21.1 20 22 19.1 22 18V4H18Z"),
  tv: P("M21 17H3V5H21M21 3H3C1.89 3 1 3.89 1 5V17C1 18.1 1.9 19 3 19H8V21H16V19H21C22.1 19 23 18.1 23 17V5C23 3.89 22.1 3 21 3Z"),
};

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ACTIVE = new Set(["playing", "paused", "buffering"]);
const COLOR_CACHE = new Map(); // Bild-URL → Akzentfarbe

/** Kräftigste mittlere Farbe des Covers (für Fortschritt, Play-Taste, Hintergrund) */
function coverColor(url) {
  if (COLOR_CACHE.has(url)) return Promise.resolve(COLOR_CACHE.get(url));
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      let col = null;
      try {
        const cv = document.createElement("canvas");
        cv.width = cv.height = 24;
        const cx = cv.getContext("2d", { willReadFrequently: true });
        cx.drawImage(img, 0, 0, 24, 24);
        const d = cx.getImageData(0, 0, 24, 24).data;
        let best = null, bestScore = -1, r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) {
          const R = d[i], G = d[i + 1], B = d[i + 2];
          const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
          const sat = mx ? (mx - mn) / mx : 0, lum = (mx + mn) / 510;
          r += R; g += G; b += B; n++;
          // gesättigt, weder fast schwarz noch fast weiss
          const score = sat * (1 - Math.abs(lum - 0.5) * 1.6);
          if (score > bestScore) { bestScore = score; best = [R, G, B]; }
        }
        const pick = bestScore > 0.25 ? best : [r / n, g / n, b / n];
        col = `rgb(${pick.map((v) => Math.round(v)).join(",")})`;
      } catch (e) {
        col = null; // fremde Herkunft ohne CORS
      }
      COLOR_CACHE.set(url, col);
      resolve(col);
    };
    img.onerror = () => {
      COLOR_CACHE.set(url, null);
      resolve(null);
    };
    img.src = url;
  });
}

const fmtTime = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};

class HaMoonMediaPlayerCard extends MoonCardBase {
  constructor() {
    super();
    this._key = "";
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _fallbackIcon() {
    return SVG.music;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-media-player-card-editor");
  }

  static getStubConfig(hass) {
    const ids = Object.keys(hass?.states || {}).filter((e) => e.startsWith("media_player."));
    const playing = ids.find((e) => hass.states[e].state === "playing");
    return { entity: playing || ids[0] || "" };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    this._config = { ...DEFAULTS, ...config };
    if (!LAYOUTS.includes(this._config.layout)) this._config.layout = DEFAULTS.layout;
    this._key = "";
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    const id = this._config?.entity;
    if (!old || !id || old.states[id] !== hass.states[id]) this._render();
  }

  connectedCallback() {
    super.connectedCallback();
    this._tick = setInterval(() => this._updatePosition(), 1000);
    this._render();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._tick);
  }

  getCardSize() {
    return { small: 1, large: 4 }[this._config?.size] || 2;
  }

  getGridOptions() {
    return { columns: 6, rows: 2, min_columns: 3, min_rows: 1 };
  }

  _onResize() {
    this._render();
  }

  get _st() {
    return this._hass?.states[this._config?.entity];
  }

  _supports(f) {
    return ((this._st?.attributes?.supported_features || 0) & f) !== 0;
  }

  /** Grösse aus dem Raster: 1 = Kachel, 2, 3, 4 = gross; ausserhalb des Rasters aus „size“ */
  get _sz() {
    if (this._fit && this._height) {
      const { rh, gap } = this._gridMetrics();
      const rows = Math.round((this._height + gap) / (rh + gap));
      return rows <= 1 ? 1 : rows === 2 ? 2 : rows === 3 ? 3 : 4;
    }
    return { small: 1, large: 4 }[this._config.size] || 2;
  }

  /* ---------------- Infos ---------------- */

  _stateText(s) {
    const st = this._st;
    if (st && this._hass?.formatEntityState) {
      try {
        const t = this._hass.formatEntityState(st);
        if (t && t !== st.state) return t;
      } catch (e) {
        /* ältere HA-Versionen */
      }
    }
    return this._t.state?.[s] || s;
  }

  get _player() {
    const st = this._st;
    return this._config.name || st?.attributes?.friendly_name || this._config.entity || this._t.default_title;
  }

  /** Art des Inhalts: tv | movie | music | channel | other */
  get _kind() {
    const a = this._st?.attributes || {};
    const t = String(a.media_content_type || "").toLowerCase();
    if (a.media_series_title || t === "tvshow" || t === "episode" || a.media_episode != null) return "tv";
    if (t === "movie" || t === "video") return "movie";
    if (a.media_channel || t === "channel") return "channel";
    if (a.media_artist || t === "music" || t === "track" || t === "album" || t === "playlist") return "music";
    return "other";
  }

  _token(k) {
    const st = this._st;
    const a = st?.attributes || {};
    switch (k) {
      case "state":
        return this._stateText(st?.state);
      case "artist":
        return a.media_artist || a.media_album_artist || "";
      case "album":
        return a.media_album_name || "";
      case "series":
        return a.media_series_title || "";
      case "episode": {
        const s = Number(a.media_season), e = Number(a.media_episode);
        if (Number.isFinite(s) && Number.isFinite(e) && a.media_season != null && a.media_episode != null) {
          return `S${String(s).padStart(2, "0")}E${String(e).padStart(2, "0")}`;
        }
        return a.media_episode != null && a.media_episode !== "" ? `E${a.media_episode}` : "";
      }
      case "episode_title":
      case "title":
        return a.media_title || "";
      case "channel":
        return a.media_channel || "";
      case "app":
        return a.app_name || "";
      case "source":
        return a.source || "";
      case "user":
        return a.username || a.user_name || a.media_user || a.user || "";
      case "player":
        return this._player;
      default:
        return "";
    }
  }

  /** Erste Zeile: Serie statt Folgentitel, sonst Titel; ohne Medien der Player */
  _primary() {
    const c = this._config;
    const st = this._st;
    if (!st || !ACTIVE.has(st.state) && !st.attributes.media_title) return this._player;
    if (c.primary_info === "player") return this._player;
    if (c.primary_info === "title") return this._token("title") || this._player;
    if (c.primary_info === "series") return this._token("series") || this._token("title") || this._player;
    return this._token("series") || this._token("title") || this._token("channel") || this._token("app") || this._player;
  }

  /** Zweite Zeile: je nach Inhalt (Serie: Status · S01E02 · Folgentitel · Benutzer; Musik: Interpret …) */
  _secondary() {
    const c = this._config;
    const st = this._st;
    if (!st) return "";
    const active = ACTIVE.has(st.state);
    let tokens = Array.isArray(c.secondary_info) && c.secondary_info.length ? c.secondary_info : null;
    if (!active && !st.attributes.media_title) return this._stateText(st.state);
    if (!tokens) {
      const kind = this._kind;
      const status = st.state !== "playing" ? ["state"] : [];
      tokens =
        kind === "tv" ? [...status, "episode", "episode_title", "user"]
        : kind === "music" ? [...status, "artist", "user"]
        : kind === "channel" ? [...status, "channel", "user"]
        : [...status, "app", "user"];
      // Serie ohne Serientitel: Folgentitel steht schon oben
      if (kind === "tv" && !this._token("series")) tokens = tokens.filter((t) => t !== "episode_title");
    }
    const primary = this._primary();
    const seen = new Set([primary]);
    const parts = [];
    for (const t of tokens) {
      const v = String(this._token(t) || "").trim();
      if (v && !seen.has(v)) {
        seen.add(v);
        parts.push(v);
      }
    }
    return parts.join(" · ");
  }

  /** Dritte Zeile (gross): was in der zweiten fehlt – Album, App, Quelle */
  _extra(sec, withChip) {
    const parts = [];
    for (const t of withChip ? ["album"] : ["album", "app", "source"]) {
      const v = this._token(t);
      if (v && !sec.includes(v) && !parts.includes(v) && v !== this._primary()) parts.push(v);
    }
    return parts.join(" · ");
  }

  /** Chip oben: Player · App */
  _chipText() {
    const app = this._token("app") || this._token("source");
    return [this._player, app].filter(Boolean).join(" · ");
  }

  get _cover() {
    const a = this._st?.attributes || {};
    const pic = a.entity_picture_local || a.entity_picture;
    if (!pic) return "";
    return this._hass?.hassUrl && pic.startsWith("/") ? this._hass.hassUrl(pic) : pic;
  }

  get _kindIcon() {
    return { tv: SVG.tv, movie: SVG.movie, channel: SVG.tv }[this._kind] || SVG.music;
  }

  /* ---------------- Aufbau ---------------- */

  _btn(act, cls = "") {
    return `<button class="btn ${cls}" data-act="${act}" type="button"></button>`;
  }

  _structure(layout, sz, wide) {
    const c = this._config;
    const ctrl = c.show_controls !== false;
    const sr = ctrl && c.show_shuffle_repeat !== false;
    const prog = c.show_progress !== false;
    const chip = c.show_chip !== false ? `<span class="chip"><span class="eq"><i></i><i></i><i></i></span><span class="chip-t"></span></span>` : "";
    const tt = (extra = false) => `<div class="tt"><div class="title"></div><div class="subtitle"></div>${extra ? `<div class="extra"></div>` : ""}</div>`;
    const pos = (times = true) => (prog ? `<div class="pos"><div class="prog"><i></i></div>${times ? `<div class="times"><span class="cur"></span><span class="rem"></span></div>` : ""}</div>` : "");
    // Gross: Steuerung; ausgeschaltet stattdessen eine Einschalt-Taste an derselben Stelle
    const big = ctrl
      ? `<div class="ctrls">${sr ? this._btn("shuffle", "sm tg") : ""}${this._btn("prev")}${this._btn("play", "big")}${this._btn("next")}${sr ? this._btn("repeat", "sm tg") : ""}</div><div class="offrow">${this._btn("play", "big")}</div>`
      : "";
    const vol = c.show_volume !== false ? `<div class="vol">${this._btn("mute", "sm")}<input class="vslider" type="range" min="0" max="100" step="1"><small class="vpct"></small></div>` : "";
    const art = (cls) => `<div class="art ${cls}"><span class="fb"></span></div>`;
    const play = ctrl ? this._btn("play", "play") : "";
    const more = this._btn("more", "sm");

    if (layout === "tile") {
      const shape = c.cover_shape === "round" || sz === 1 ? "ico" : "sq";
      if (sz === 1) return `<div class="row head">${art(shape)}${tt()}${play}</div>`;
      if (sz === 2)
        return `<div class="row head">${art(shape)}${tt()}${ctrl && wide ? this._btn("prev", "sm") : ""}${play}${ctrl ? this._btn("next", "sm") : ""}</div>${pos()}`;
      return `<div class="row head">${art(shape)}${tt(wide)}${wide ? chip : ""}${more}</div>${pos()}${big}${sz >= 4 ? vol : ""}`;
    }
    if (layout === "background") {
      const bg = `<div class="bgimg"></div>`;
      if (sz === 1) return `${bg}<div class="row head">${tt()}${play}</div>`;
      if (sz === 2)
        return `${bg}<div class="row top">${chip}<span class="sp"></span></div><div class="row head">${tt()}${ctrl && wide ? this._btn("prev", "sm") : ""}${play}${ctrl ? this._btn("next", "sm") : ""}</div>${prog ? `<div class="prog edge"><i></i></div>` : ""}`;
      return `${bg}<div class="row top">${chip}<span class="sp"></span>${more}</div><div class="stack">${tt(wide)}${pos()}${big}${wide && sz >= 4 ? vol : ""}</div>`;
    }
    // Album
    const cov = `<div class="cov"><span class="fb"></span></div>`;
    if (sz === 1) return `${cov}<div class="body"><div class="row head">${tt()}${play}</div></div>`;
    if (sz === 2) {
      if (wide)
        return `${cov}<div class="body"><div class="row head">${tt()}${chip}</div><div class="row">${prog ? `<div class="grow">${pos()}</div>` : `<span class="sp"></span>`}${ctrl ? this._btn("prev", "sm") : ""}${play}${ctrl ? this._btn("next", "sm") : ""}</div></div>`;
      return `${cov}<div class="body">${tt()}${ctrl ? `<div class="ctrls small">${this._btn("prev", "sm")}${play}${this._btn("next", "sm")}</div>` : ""}${pos(false)}</div>`;
    }
    if (!wide) return `<div class="body"><div class="row head">${art("float")}<div class="tt-wrap">${tt()}${chip}</div></div>${pos()}${big}</div>`;
    return `${cov}<div class="body"><div class="row top">${chip}<span class="sp"></span>${more}</div>${tt(true)}${pos()}${big}${sz >= 4 ? vol : ""}</div>`;
  }

  _render() {
    const c = this._config;
    if (!c) return;
    const t = this._t;
    if (this._ensureCard(STYLE, `<div class="icon-wrap" hidden></div><div class="mp"></div>`)) this._wire();
    this._applyCommon();
    const card = this.shadowRoot.querySelector("ha-card");
    const mp = this.shadowRoot.querySelector(".mp");
    const st = this._st;
    if (!c.entity || !st) {
      mp.className = "mp msg";
      mp.textContent = c.entity ? `${c.entity}: ${t.state.unavailable}` : t.no_entity;
      this._key = "";
      return;
    }
    const layout = c.layout;
    const sz = this._sz;
    const wide = (this._width || 0) >= 400;
    const key = `${layout}|${sz}|${wide}|${c.show_chip}|${c.show_progress}|${c.show_controls}|${c.show_shuffle_repeat}|${c.show_volume}|${c.cover_shape}`;
    if (key !== this._key) {
      this._key = key;
      mp.className = "mp";
      mp.innerHTML = this._structure(layout, sz, wide);
    }
    card.className = card.className.replace(/\b(L-\S+|sz\d|wide|s-\S+)\b/g, "").trim();
    card.classList.add(`L-${layout}`, `sz${sz}`, `s-${st.state}`);
    card.classList.toggle("wide", wide);
    card.classList.toggle("fit", this._fit);
    card.classList.toggle("still", c.animate === false);
    const active = ACTIVE.has(st.state);
    card.classList.toggle("idle", !active);
    card.classList.toggle("off", !active && ["off", "standby", "unavailable", "unknown"].includes(st.state));

    // Farbe: eigene, sonst aus dem Cover, sonst Moon-Standard
    const cover = active || st.attributes.entity_picture ? this._cover : "";
    if (c.color) card.style.setProperty("--mc", cssColor(c.color));
    else if (cover) {
      const known = COLOR_CACHE.get(cover);
      if (known !== undefined) {
        if (known) card.style.setProperty("--mc", known);
        else card.style.removeProperty("--mc");
      } else
        coverColor(cover).then((col) => {
          if (this._cover === cover && !this._config.color) {
            if (col) card.style.setProperty("--mc", col);
            this._render();
          }
        });
    } else card.style.removeProperty("--mc");

    // Cover und Ersatz-Icon
    for (const el of mp.querySelectorAll(".art, .cov, .bgimg")) {
      el.style.backgroundImage = cover ? `url("${cover.replace(/"/g, "%22")}")` : "";
      el.classList.toggle("empty", !cover);
      const fb = el.querySelector(".fb");
      if (fb && fb.dataset.k !== this._kind) {
        fb.dataset.k = this._kind;
        fb.innerHTML = this._kindIcon;
      }
    }

    // Texte
    const sec = this._secondary();
    const set = (sel, txt) => {
      for (const el of mp.querySelectorAll(sel)) if (el.textContent !== txt) el.textContent = txt;
    };
    set(".title", this._primary());
    set(".subtitle", sec);
    const extra = active ? this._extra(sec, !!mp.querySelector(".chip")) : "";
    set(".extra", extra);
    for (const el of mp.querySelectorAll(".extra")) el.hidden = !extra;
    set(".chip-t", this._chipText());
    for (const el of mp.querySelectorAll(".eq")) el.classList.toggle("on", st.state === "playing");
    for (const el of mp.querySelectorAll(".chip")) el.hidden = !active;

    // Tasten
    const a = st.attributes;
    const btn = (act, svg, title, show = true) => {
      for (const el of mp.querySelectorAll(`[data-act="${act}"]`)) {
        el.hidden = !show;
        if (el.dataset.svg !== svg) {
          el.dataset.svg = svg;
          el.innerHTML = SVG[svg];
        }
        el.title = title;
      }
    };
    const off = !active && ["off", "standby", "unavailable", "unknown"].includes(st.state);
    const canPower = this._supports(off ? F.TURN_ON : F.TURN_OFF);
    if (off) btn("play", "power", t.power, canPower);
    else
      btn("play", st.state === "playing" ? "pause" : "play", st.state === "playing" ? t.pause : t.play,
        this._supports(F.PAUSE) || this._supports(F.PLAY) || this._supports(F.STOP));
    btn("prev", "prev", t.prev, active && this._supports(F.PREV));
    btn("next", "next", t.next, active && this._supports(F.NEXT));
    btn("shuffle", "shuffle", t.shuffle, active && this._supports(F.SHUFFLE));
    btn("repeat", a.repeat === "one" ? "repeat_one" : "repeat", t.repeat, active && this._supports(F.REPEAT));
    for (const el of mp.querySelectorAll('[data-act="shuffle"]')) el.classList.toggle("on", !!a.shuffle);
    for (const el of mp.querySelectorAll('[data-act="repeat"]')) el.classList.toggle("on", !!a.repeat && a.repeat !== "off");
    btn("more", "more", t.more);
    btn("mute", a.is_volume_muted ? "muted" : "vol", t.mute, this._supports(F.VOLUME_MUTE) || this._supports(F.VOLUME_SET));
    for (const el of mp.querySelectorAll(".ctrls")) el.hidden = !active;
    const vol = mp.querySelector(".vol");
    if (vol) {
      vol.hidden = !active || !this._supports(F.VOLUME_SET);
      const v = Math.round((Number(a.volume_level) || 0) * 100);
      const sl = vol.querySelector(".vslider");
      if (!this._dragVol && Number(sl.value) !== v) sl.value = String(v);
      sl.style.setProperty("--v", `${this._dragVol ? sl.value : v}%`);
      vol.querySelector(".vpct").textContent = `${this._dragVol ? sl.value : v} %`;
    }
    this._updatePosition();
  }

  /** Fortschritt und Zeiten (laufend, solange abgespielt wird) */
  _updatePosition() {
    const mp = this.shadowRoot.querySelector(".mp");
    const st = this._st;
    if (!mp || !st) return;
    const a = st.attributes;
    const dur = Number(a.media_duration) || 0;
    let pos = Number(a.media_position) || 0;
    if (st.state === "playing" && a.media_position_updated_at) {
      pos += (Date.now() - Date.parse(a.media_position_updated_at)) / 1000;
    }
    pos = dur ? Math.min(pos, dur) : pos;
    const has = ACTIVE.has(st.state) && dur > 0;
    for (const el of mp.querySelectorAll(".pos, .prog.edge")) el.hidden = !has;
    for (const el of mp.querySelectorAll(".prog")) {
      el.classList.toggle("seek", this._supports(F.SEEK));
      el.querySelector("i").style.width = has ? `${((pos / dur) * 100).toFixed(2)}%` : "0%";
    }
    for (const el of mp.querySelectorAll(".cur")) el.textContent = has ? fmtTime(pos) : "";
    for (const el of mp.querySelectorAll(".rem")) el.textContent = has ? `−${fmtTime(dur - pos)}` : "";
  }

  /* ---------------- Bedienung ---------------- */

  _call(service, data = {}) {
    this._hass?.callService("media_player", service, { entity_id: this._config.entity, ...data });
  }

  _wire() {
    const mp = this.shadowRoot.querySelector(".mp");
    // Tasten, Lautstärke und Fortschritt lösen keine Kartenaktion aus
    const stop = (ev) => {
      if (ev.composedPath().some((n) => n.dataset?.act || n.classList?.contains("vol") || n.classList?.contains("seek"))) ev.stopPropagation();
    };
    mp.addEventListener("click", stop);
    mp.addEventListener("pointerdown", stop);
    mp.addEventListener("click", (ev) => {
      const b = ev.composedPath().find((n) => n.dataset?.act);
      const st = this._st;
      if (b && st) {
        const a = st.attributes;
        switch (b.dataset.act) {
          case "play": {
            const off = !ACTIVE.has(st.state) && ["off", "standby", "unavailable", "unknown"].includes(st.state);
            if (off) return this._call("turn_on");
            if (st.state === "playing") return this._call(this._supports(F.PAUSE) ? "media_pause" : "media_stop");
            return this._call("media_play");
          }
          case "prev": return this._call("media_previous_track");
          case "next": return this._call("media_next_track");
          case "shuffle": return this._call("shuffle_set", { shuffle: !a.shuffle });
          case "repeat": {
            const order = ["off", "all", "one"];
            return this._call("repeat_set", { repeat: order[(order.indexOf(a.repeat || "off") + 1) % 3] });
          }
          case "mute": return this._call("volume_mute", { is_volume_muted: !a.is_volume_muted });
          case "more":
            return this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: this._config.entity } }));
        }
        return;
      }
      // Springen im Titel
      const prog = ev.composedPath().find((n) => n.classList?.contains("prog") && n.classList.contains("seek"));
      if (prog && st) {
        const dur = Number(st.attributes.media_duration) || 0;
        const r = prog.getBoundingClientRect();
        if (dur && r.width) this._call("media_seek", { seek_position: Math.round(((ev.clientX - r.left) / r.width) * dur) });
      }
    });
    mp.addEventListener("input", (ev) => {
      if (!ev.target.classList?.contains("vslider")) return;
      this._dragVol = true;
      ev.target.style.setProperty("--v", `${ev.target.value}%`);
      const pct = ev.target.parentElement.querySelector(".vpct");
      if (pct) pct.textContent = `${ev.target.value} %`;
    });
    mp.addEventListener("change", (ev) => {
      if (!ev.target.classList?.contains("vslider")) return;
      this._dragVol = false;
      this._call("volume_set", { volume_level: Number(ev.target.value) / 100 });
    });
  }

  /** Eigene Kopfzeile – die gemeinsame Kopfzeile der Moon-Karten wird nicht genutzt */
  _renderHeader() {}
}

const STYLE = `
  ha-card { padding: 0; overflow: hidden; position: relative; --mc: var(--moon-color, #7e57c2); }
  ha-card:not(.fit).sz1 { min-height: 56px; }
  ha-card:not(.fit).sz2 { min-height: 120px; }
  ha-card:not(.fit).sz3 { min-height: 184px; }
  ha-card:not(.fit).sz4 { min-height: 248px; }
  [hidden] { display: none !important; }
  .mp { flex: 1; min-height: 0; display: flex; flex-direction: column; position: relative; }
  .mp.msg { align-items: center; justify-content: center; padding: 16px; color: var(--secondary-text-color); font-size: 14px; }
  .row { display: flex; align-items: center; gap: 8px; min-width: 0; }
  .sp, .grow { flex: 1; min-width: 0; }
  .tt { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .title {
    font-size: var(--ha-tile-info-primary-font-size, var(--ha-font-size-m, 14px)); font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.4; color: var(--primary-text-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .subtitle, .extra {
    font-size: var(--ha-tile-info-secondary-font-size, var(--ha-font-size-s, 12px)); line-height: 1.35;
    color: var(--secondary-text-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .extra { opacity: .85; }
  /* Ab 3 Zeilen darf die zweite Zeile umbrechen (Serie: S01E02 · Folgentitel · Benutzer) */
  ha-card:is(.sz3, .sz4) .subtitle { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }

  /* Tasten */
  .btn {
    flex: none; width: 36px; height: 36px; padding: 0; border: 0; border-radius: 50%; cursor: pointer;
    display: grid; place-items: center; background: transparent; color: var(--primary-text-color); transition: background .15s, transform .1s;
  }
  .btn svg { width: 24px; height: 24px; }
  .btn.sm { width: 32px; height: 32px; color: var(--secondary-text-color); }
  .btn.sm svg { width: 20px; height: 20px; }
  .btn.tg.on { color: var(--mc); }
  .btn.play { color: var(--mc); background: color-mix(in srgb, var(--mc) 18%, transparent); }
  .btn.big { width: 52px; height: 52px; background: var(--mc); color: #fff; box-shadow: 0 6px 14px -8px var(--mc); }
  .btn.big svg { width: 28px; height: 28px; }
  .btn:active { transform: scale(.94); }
  @media (hover: hover) {
    .btn:hover { background: color-mix(in srgb, var(--primary-text-color) 8%, transparent); }
    .btn.play:hover { background: color-mix(in srgb, var(--mc) 28%, transparent); }
    .btn.big:hover { background: color-mix(in srgb, var(--mc) 88%, #000); }
  }
  .ctrls { display: flex; align-items: center; justify-content: center; gap: 12px; flex: none; }
  .ctrls.small { justify-content: space-between; gap: 2px; }
  .offrow { display: none; justify-content: center; flex: none; }
  ha-card.off .offrow { display: flex; }
  ha-card.off .offrow .btn.big { background: color-mix(in srgb, var(--mc) 18%, transparent); color: var(--mc); box-shadow: none; }
  .L-background.off .offrow .btn.big { background: rgba(255,255,255,.2); color: #fff; }

  /* Fortschritt */
  .pos { flex: none; }
  .prog { position: relative; height: 4px; border-radius: 99px; background: color-mix(in srgb, var(--primary-text-color) 10%, transparent); }
  .prog i { position: absolute; inset: 0 auto 0 0; width: 0; border-radius: inherit; background: var(--mc); transition: width .9s linear; }
  .prog.seek { cursor: pointer; }
  .prog.seek::before { content: ""; position: absolute; inset: -8px 0; }
  .times { display: flex; justify-content: space-between; margin-top: 4px; font-size: 11px; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }

  /* Lautstärke */
  .vol { display: flex; align-items: center; gap: 6px; flex: none; }
  .vpct { width: 36px; text-align: right; font-size: 12px; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
  .vslider {
    flex: 1; min-width: 0; height: 6px; margin: 0; -webkit-appearance: none; appearance: none; border-radius: 99px; cursor: pointer;
    background: linear-gradient(90deg, var(--mc) var(--v, 0%), color-mix(in srgb, var(--primary-text-color) 12%, transparent) var(--v, 0%));
  }
  .vslider::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.35); }
  .vslider::-moz-range-thumb { width: 14px; height: 14px; border: 0; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.35); }

  /* Chip: Player · App, mit Equalizer beim Abspielen */
  .chip {
    display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 100%; flex: none;
    padding: 3px 10px 3px 8px; border-radius: 99px; font-size: 11.5px; line-height: 1.4;
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent); color: var(--secondary-text-color);
  }
  .chip-t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .eq { display: none; gap: 2px; align-items: flex-end; height: 10px; flex: none; }
  .eq.on { display: inline-flex; }
  .eq i { width: 2px; height: 40%; border-radius: 1px; background: var(--mc); animation: mp-eq 1s ease-in-out infinite; }
  .eq i:nth-child(2) { animation-delay: -.33s; }
  .eq i:nth-child(3) { animation-delay: -.66s; }
  @keyframes mp-eq { 0%, 100% { height: 30%; } 50% { height: 100%; } }
  ha-card.still .eq i { animation: none; height: 70%; }
  @media (prefers-reduced-motion: reduce) { .eq i { animation: none; height: 70%; } }

  /* Cover und Ersatz (Icon auf Farbfläche) */
  .art, .cov, .bgimg { background-size: cover; background-position: center; position: relative; }
  .fb { display: none; }
  .empty { background: color-mix(in srgb, var(--mc) 20%, var(--card-background-color, #fff)); }
  .empty .fb { display: grid; place-items: center; position: absolute; inset: 0; color: var(--mc); }
  .fb svg { width: 45%; height: 45%; max-width: 64px; max-height: 64px; }
  ha-card.idle .art, ha-card.idle .cov { filter: grayscale(.9); opacity: .55; }

  /* ---------- Kachel: Cover als Icon ---------- */
  .L-tile .mp { padding: 0 10px 12px; gap: 10px; }
  .L-tile .head { height: var(--row-height, 56px); flex: none; gap: 10px; }
  .L-tile.sz1 .mp { padding-bottom: 0; justify-content: center; }
  .L-tile.sz2 .mp, .L-tile.sz3 .mp, .L-tile.sz4 .mp { justify-content: space-between; }
  .L-tile .art { flex: none; }
  .art.ico { width: 36px; height: 36px; border-radius: 50%; }
  .art.sq { width: 40px; height: 40px; border-radius: 10px; }
  .art.empty.ico, .art.empty.sq { background: color-mix(in srgb, var(--mc) 20%, transparent); }
  .L-tile.sz2 .head { height: auto; margin-top: 10px; }

  /* ---------- Album: Cover gross ---------- */
  .L-album .mp { flex-direction: row; }
  .L-album .cov { flex: none; align-self: stretch; aspect-ratio: 1; height: auto; }
  /* Ohne Raster (z.B. in grid/vertical-stack) ist die Höhe nicht fest: Breite aus der Grösse */
  ha-card:not(.fit).L-album .cov { aspect-ratio: auto; width: 54px; }
  ha-card:not(.fit).L-album.sz2 .cov { width: 118px; }
  ha-card:not(.fit).L-album.sz3 .cov { width: 182px; }
  ha-card:not(.fit).L-album.sz4 .cov { width: 246px; }
  .L-album .body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; position: relative; }
  .L-album .body::before {
    content: ""; position: absolute; inset: 0; pointer-events: none;
    background: linear-gradient(90deg, transparent 20%, color-mix(in srgb, var(--mc) 8%, transparent));
  }
  .L-album .body > * { position: relative; }
  .L-album.sz1 .body { justify-content: center; padding: 0 8px 0 12px; }
  .L-album.sz2 .body { justify-content: space-between; }
  .L-album.sz2:not(.wide) .title { font-size: 15px; }
  .L-album:not(.wide):is(.sz3, .sz4) .mp { flex-direction: column; }
  .L-album:not(.wide):is(.sz3, .sz4) .body { padding: 12px; justify-content: space-between; }
  .L-album .head { gap: 12px; }
  .L-album .art.float { width: 72px; height: 72px; border-radius: 12px; flex: none; box-shadow: 0 6px 16px -8px rgba(0,0,0,.5); }
  .L-album.sz4 .art.float { width: 96px; height: 96px; }
  .L-album .tt-wrap { flex: 1; min-width: 0; overflow: hidden; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
  .L-album .tt-wrap .chip { max-width: 100%; box-sizing: border-box; }
  .L-album .tt-wrap .tt { width: 100%; }
  .L-album.wide:is(.sz3, .sz4) .body { padding: 12px 14px; justify-content: space-between; }
  .L-album.wide:is(.sz3, .sz4) .title { font-size: 20px; line-height: 1.3; }
  .L-album.wide.sz3 .title { font-size: 17px; }

  /* ---------- Hintergrund: Cover füllt die Karte ---------- */
  .L-background {
    color: #fff; --primary-text-color: #fff; --secondary-text-color: rgba(255,255,255,.8);
    --ha-card-background: #1d1b19; background: var(--ha-card-background); border-color: transparent;
  }
  .L-background .mp { padding: 10px 12px; gap: 8px; justify-content: space-between; }
  .L-background .bgimg { position: absolute; inset: 0; }
  .L-background .bgimg::after {
    content: ""; position: absolute; inset: 0;
    background: linear-gradient(to top, rgba(0,0,0,.78), rgba(0,0,0,.2) 70%, rgba(0,0,0,.1));
  }
  .L-background .bgimg.empty { background: linear-gradient(135deg, color-mix(in srgb, var(--mc) 70%, #000), color-mix(in srgb, var(--mc) 30%, #000)); }
  .L-background .bgimg .fb { color: rgba(255,255,255,.35); }
  .L-background.sz1 .bgimg { filter: blur(14px) saturate(1.3); transform: scale(1.3); }
  .L-background.sz1 .bgimg::after { background: rgba(0,0,0,.42); }
  .L-background.sz1 .mp { padding: 0 8px 0 12px; justify-content: center; }
  .L-background.wide { --ha-card-background: color-mix(in srgb, var(--mc) 35%, #000); }
  .L-background.wide:not(.sz1) .bgimg {
    left: 30%;
    -webkit-mask-image: linear-gradient(90deg, transparent, #000 45%); mask-image: linear-gradient(90deg, transparent, #000 45%);
  }
  .L-background.wide:not(.sz1) .bgimg::after { background: linear-gradient(to top, rgba(0,0,0,.45), transparent 65%); }
  .L-background .mp > :not(.bgimg) { position: relative; }
  .L-background .stack { display: flex; flex-direction: column; gap: 8px; }
  .L-background:is(.sz3, .sz4) .title { font-size: 18px; }
  .L-background .btn, .L-background .btn.sm { color: #fff; }
  .L-background .btn.play, .L-background .btn.big { background: #fff; color: #111; box-shadow: none; }
  .L-background .btn.tg.on { color: #fff; background: rgba(255,255,255,.2); }
  .L-background .chip { background: rgba(0,0,0,.35); color: #fff; backdrop-filter: blur(6px); }
  .L-background .eq i { background: #fff; }
  .L-background .prog { background: rgba(255,255,255,.28); }
  .L-background .prog i { background: #fff; }
  .L-background .prog.edge { position: absolute; left: 0; right: 0; bottom: 0; border-radius: 0; height: 3px; }
  .L-background .vslider { background: linear-gradient(90deg, #fff var(--v, 0%), rgba(255,255,255,.28) var(--v, 0%)); }
  .L-background.idle .bgimg { filter: grayscale(1) brightness(.6); }
`;

/* ---------------- Editor ---------------- */

class HaMoonMediaPlayerCardEditor extends MoonEditorBase {
  get _defaults() {
    return DEFAULTS;
  }

  get _labels() {
    return {
      entity: "Mediaplayer",
      name: "Name des Players (leer = Name der Entität)",
      layout: "Darstellung",
      primary_info: "Erste Zeile",
      secondary_info: "Zweite Zeile",
      show_chip: "Player · App anzeigen",
      show_progress: "Fortschritt anzeigen",
      show_controls: "Steuerung anzeigen",
      show_shuffle_repeat: "Zufall und Wiederholen",
      show_volume: "Lautstärke (ab 4 Zeilen)",
      cover_shape: "Form des Covers",
      color: "Farbe (leer = aus dem Cover)",
      size: "Grösse ausserhalb des Rasters",
    };
  }

  get _helpers() {
    return {
      layout: "Die Karte passt sich der Rastergrösse an: 1 Zeile wie eine Kachel, ab 3 Zeilen grosse Steuerung.",
      secondary_info: "Leer = automatisch: Serie → Status · S01E02 · Folgentitel · Benutzer, Musik → Interpret, sonst App.",
      size: "Nur ohne Sections-Raster (z.B. Masonry-Ansicht).",
    };
  }

  _schema(config) {
    const sel = (options, extra = {}) => ({ select: { mode: "dropdown", options, ...extra } });
    return [
      { name: "entity", required: true, selector: { entity: { domain: "media_player" } } },
      {
        name: "layout",
        selector: {
          select: {
            mode: "box",
            options: [
              { value: "album", label: "Album (Cover gross)" },
              { value: "tile", label: "Kachel (Cover als Icon)" },
              { value: "background", label: "Cover als Hintergrund" },
            ],
          },
        },
      },
      {
        type: "expandable",
        name: "",
        title: "Informationen",
        icon: "mdi:text-box-outline",
        schema: [
          { name: "name", selector: { text: {} } },
          {
            name: "primary_info",
            selector: sel([
              { value: "auto", label: "Automatisch (Serie, sonst Titel)" },
              { value: "title", label: "Titel" },
              { value: "series", label: "Serie" },
              { value: "player", label: "Name des Players" },
            ]),
          },
          {
            name: "secondary_info",
            selector: sel(
              [
                { value: "state", label: "Status" },
                { value: "artist", label: "Interpret" },
                { value: "album", label: "Album" },
                { value: "series", label: "Serie" },
                { value: "episode", label: "Staffel/Folge (S01E02)" },
                { value: "episode_title", label: "Folgentitel" },
                { value: "title", label: "Titel" },
                { value: "channel", label: "Sender" },
                { value: "app", label: "App" },
                { value: "source", label: "Quelle" },
                { value: "user", label: "Benutzer" },
                { value: "player", label: "Player" },
              ],
              { multiple: true, reorder: true }
            ),
          },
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
              { name: "color", selector: { ui_color: {} } },
              ...(config.layout === "tile"
                ? [{ name: "cover_shape", selector: sel([{ value: "rounded", label: "Abgerundet" }, { value: "round", label: "Rund" }]) }]
                : []),
              { name: "show_chip", selector: { boolean: {} } },
              { name: "show_progress", selector: { boolean: {} } },
              { name: "show_controls", selector: { boolean: {} } },
              { name: "show_shuffle_repeat", selector: { boolean: {} } },
              { name: "show_volume", selector: { boolean: {} } },
              { name: "animate", selector: { boolean: {} } },
            ],
          },
          { name: "size", selector: sel([{ value: "small", label: "Klein (1 Zeile)" }, { value: "medium", label: "Mittel (2 Zeilen)" }, { value: "large", label: "Gross (4 Zeilen)" }]) },
        ],
      },
      interactionsSchema(),
    ];
  }

  setConfig(config) {
    // „auto“ zeigt der Editor als leere Auswahl
    const c = { ...config };
    if (c.secondary_info === "auto") delete c.secondary_info;
    super.setConfig(c);
  }

  _commit(config) {
    if (Array.isArray(config.secondary_info) && !config.secondary_info.length) delete config.secondary_info;
    super._commit(config);
  }
}

customElements.define("ha-moon-media-player-card", HaMoonMediaPlayerCard);
customElements.define("ha-moon-media-player-card-editor", HaMoonMediaPlayerCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-media-player-card",
  name: "Moon Media Player",
  description: "Mediaplayer mit Cover (Album, Kachel oder Hintergrund), Serien-/Folgeninfos, Steuerung und Lautstärke",
  preview: true,
});

console.info(`%c HA-MOON-MEDIA-PLAYER-CARD %c v${VERSION} `, "background:#7e57c2;color:#fff", "");
}

/* ======== ha-moon-popup-card ======== */
{
/**
 * HA Moon Popup Card
 * Karten in einem nativen Home-Assistant-Popup (ha-adaptive-dialog: Dialog auf dem Desktop,
 * Bottom-Sheet auf dem Handy) – im gleichen Raster wie eine Section des Dashboards,
 * mit den gleichen Layout-Optionen pro Karte (grid_options, Sichtbarkeit).
 *
 * type: custom:ha-moon-popup-card
 * popup_id: wohnzimmer          # öffnet bei #wohnzimmer in der Adresse
 * title: Wohnzimmer
 * subtitle: 3 Lichter an         # optional
 * column_span: 1                # Breite in Sections (1–4), wie „Breite“ einer Section
 * cards:
 *   - type: tile
 *     entity: light.wohnzimmer
 *
 * Öffnen – von jeder Karte, jedem Button oder Badge aus:
 *   tap_action:
 *     action: navigate
 *     navigation_path: "#wohnzimmer"
 * oder
 *   tap_action:
 *     action: fire-dom-event
 *     moon_popup: wohnzimmer
 *
 * Im Dashboard ist die Karte unsichtbar, nur im Bearbeiten-Modus erscheint ein Platzhalter.
 */

const DIALOG_TAG = "ha-moon-popup-dialog";
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const hashId = () => decodeURIComponent((location.hash || "").slice(1));
const isEditMode = () => new URLSearchParams(location.search).get("edit") === "1";

/* ---------------- Steuerung: Adresse ↔ Popup ---------------- */

// Alle Popup-Karten der aktuellen Ansicht (bleiben verbunden, auch wenn unsichtbar)
const POPUPS = new Map();
let openId = null;
let openedInApp = false; // Popup per Klick in der App geöffnet → Schliessen = Zurück
// Seite ohne Hash schon gesehen? Nur dann führt „Zurück“ beim Schliessen auf das Dashboard
let hashlessPath = location.hash ? null : location.pathname;

function haRoot() {
  return document.querySelector("home-assistant") || document.body;
}

/** Adresse prüfen: passender Hash öffnet, fehlender Hash schliesst */
function syncHash() {
  const id = hashId();
  if (id && POPUPS.has(id)) {
    if (openId !== id) openPopup(id);
  } else if (openId && id !== openId) {
    openedInApp = false;
    closePopup();
  }
  if (!id) hashlessPath = location.pathname;
}

function openPopup(id) {
  const card = POPUPS.get(id);
  if (!card) return;
  openId = id;
  const c = card._config;
  haRoot().dispatchEvent(
    new CustomEvent("show-dialog", {
      bubbles: true,
      composed: true,
      detail: {
        dialogTag: DIALOG_TAG,
        dialogImport: () => Promise.resolve(),
        // Verlauf führt die Adresse (#id) selbst: Zurück entfernt den Hash und schliesst
        addHistory: false,
        dialogParams: { id, config: c, hass: card._hass },
      },
    })
  );
  // Testseiten ohne HA-Dialog-Manager
  if (!customElements.get("home-assistant") && !document.querySelector(DIALOG_TAG)) {
    const d = document.createElement(DIALOG_TAG);
    document.body.append(d);
    d.showDialog({ id, config: c, hass: card._hass });
  }
}

function closePopup() {
  openId = null;
  document.querySelector("home-assistant")?.shadowRoot?.querySelector(DIALOG_TAG)?.closeDialog();
  document.querySelector(`body > ${DIALOG_TAG}`)?.closeDialog();
}

/** Vom Dialog gemeldet: vom Benutzer geschlossen (X, Hintergrund, Esc) → Hash entfernen */
function popupClosed(id) {
  if (openId !== id) return;
  openId = null;
  const back = openedInApp;
  openedInApp = false;
  if (hashId() !== id) return;
  if (back) history.back();
  else {
    history.replaceState(history.state, "", location.pathname + location.search);
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: true } }));
  }
}

/** Popup per Aktion öffnen (fire-dom-event): Hash setzen wie beim Navigieren */
function navigateToPopup(id) {
  if (!id) return;
  openedInApp = true;
  history.pushState(history.state, "", `${location.pathname}${location.search}#${encodeURIComponent(id)}`);
  window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
}

if (!window.__moonPopupWired) {
  window.__moonPopupWired = true;
  // HA feuert location-changed bei „navigate“; Zurück/Vor löst popstate aus
  window.addEventListener("location-changed", () => {
    if (hashId() && !openId) openedInApp = location.pathname === hashlessPath;
    syncHash();
  });
  window.addEventListener("popstate", syncHash);
  window.addEventListener("hashchange", syncHash);
  window.addEventListener("ll-custom", (ev) => {
    const id = ev.detail?.moon_popup;
    if (id) navigateToPopup(String(id).replace(/^#/, ""));
  });
}

/* ---------------- Dialog ---------------- */

const GRID_STYLE = `
  :host { display: contents; }
  /* Raster wie hui-grid-section: 12 Spalten je Section, Zeilen 56px, Abstand 8px */
  .grid {
    --row-gap: var(--ha-section-grid-row-gap, 8px);
    --column-gap: var(--ha-section-grid-column-gap, 8px);
    --row-height: var(--ha-section-grid-row-height, 56px);
    --grid-column-count: calc(12 * var(--column-span, 1));
    display: grid; grid-template-columns: repeat(var(--grid-column-count), minmax(0, 1fr));
    grid-auto-rows: auto; row-gap: var(--row-gap); column-gap: var(--column-gap);
  }
  .cell {
    position: relative; border-radius: var(--ha-card-border-radius, 12px);
    grid-row: span var(--row-size, 1); grid-column: span min(var(--column-size, 12), var(--grid-column-count));
  }
  .cell.fit-rows { height: calc(var(--row-size, 1) * (var(--row-height) + var(--row-gap)) - var(--row-gap)); }
  .cell.full-width { grid-column: 1 / -1; }
  .cell.hidden { display: none; }
  .cell > * { display: block; height: 100%; }
  .cell:not(.fit-rows) > * { height: auto; }
  .empty { padding: 24px 0; text-align: center; color: var(--secondary-text-color); }

  /* Wie der Mehr-Info-Dialog von HA (haStyleDialogFixedTop): oben fixiert, springt nicht bei Inhaltsänderungen;
     auf dem Handy Bottom-Sheet fast in voller Höhe */
  ha-adaptive-dialog, ha-dialog {
    --vertical-align-dialog: flex-start;
    --dialog-surface-margin-top: var(--ha-space-10, 40px);
    --ha-dialog-max-height: calc(100vh - var(--dialog-surface-margin-top) - var(--ha-space-2, 8px) - var(--safe-area-inset-y, 0px));
    --mdc-dialog-max-height: var(--ha-dialog-max-height);
    --ha-bottom-sheet-height: calc(100vh - max(var(--safe-area-inset-top, 0px), 48px));
    --ha-bottom-sheet-max-height: var(--ha-bottom-sheet-height);
  }
  @supports (height: 1dvh) {
    ha-adaptive-dialog, ha-dialog {
      --ha-dialog-max-height: calc(100dvh - var(--dialog-surface-margin-top) - var(--ha-space-2, 8px) - var(--safe-area-inset-y, 0px));
      --ha-bottom-sheet-height: calc(100dvh - max(var(--safe-area-inset-top, 0px), 48px));
    }
  }

  /* Ersatz ohne HA (Testseiten) */
  dialog.fallback {
    border: none; border-radius: 24px; padding: 0; width: min(var(--w, 580px), 95vw);
    margin: 40px auto auto; max-height: calc(100dvh - 48px);
    background: var(--card-background-color, #fff); color: var(--primary-text-color); box-shadow: 0 12px 48px rgba(0,0,0,.25);
  }
  dialog.fallback::backdrop { background: rgba(0, 0, 0, .32); }
  .fb-head { display: flex; align-items: center; gap: 12px; padding: 16px 16px 8px 24px; }
  .fb-title { flex: 1; font-size: 22px; } .fb-sub { font-size: 14px; color: var(--secondary-text-color); }
  .fb-close { border: none; background: none; font-size: 22px; cursor: pointer; color: inherit; width: 40px; height: 40px; border-radius: 50%; }
  .fb-body { padding: 8px 24px 24px; overflow: auto; }
`;

const WIDTH_BY_SPAN = { 1: "medium", 2: "large", 3: "full", 4: "full" };

class HaMoonPopupDialog extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._cards = [];
  }

  set hass(hass) {
    this._hass = hass;
    for (const { el } of this._cards) el.hass = hass;
  }

  /** Vom HA-Dialog-Manager aufgerufen */
  showDialog(params) {
    this._params = params;
    if (params.hass && !this._hass) this._hass = params.hass;
    this._render();
  }

  closeDialog() {
    const d = this.shadowRoot.querySelector("ha-adaptive-dialog, ha-dialog");
    if (d) d.open = false;
    else this.shadowRoot.querySelector("dialog")?.close();
    return true;
  }

  _closed() {
    if (!this._params) return;
    const id = this._params.id;
    for (const { el } of this._cards) el.remove();
    this._cards = [];
    this.shadowRoot.innerHTML = "";
    this._params = null;
    this.dispatchEvent(new CustomEvent("dialog-closed", { bubbles: true, composed: true, detail: { dialog: DIALOG_TAG } }));
    popupClosed(id);
    if (this.parentElement === document.body) this.remove();
  }

  _render() {
    const c = this._params.config;
    const span = Math.max(1, Math.min(4, Number(c.column_span) || 1));
    const width = c.width && c.width !== "auto" ? c.width : WIDTH_BY_SPAN[span];
    const native = customElements.get("ha-adaptive-dialog") ? "ha-adaptive-dialog" : customElements.get("ha-dialog") ? "ha-dialog" : null;

    this.shadowRoot.innerHTML = `<style>${GRID_STYLE}</style>`;
    const grid = document.createElement("div");
    grid.className = "grid";
    grid.style.setProperty("--column-span", span);
    this._buildCards(grid, c.cards || []);

    let dlg;
    if (native) {
      dlg = document.createElement(native);
      dlg.setAttribute("width", width);
      if (c.title) dlg.headerTitle = c.title;
      if (c.subtitle) dlg.headerSubtitle = c.subtitle;
      if (!c.title) dlg.setAttribute("without-header", "");
      dlg.append(grid);
      dlg.addEventListener("closed", (ev) => {
        if (ev.target === dlg) this._closed();
      });
      this.shadowRoot.append(dlg);
      dlg.open = true;
    } else {
      dlg = document.createElement("dialog");
      dlg.className = "fallback";
      dlg.style.setProperty("--w", { small: "320px", medium: "580px", large: "1024px", full: "95vw" }[width] || "580px");
      dlg.innerHTML = `<div class="fb-head"><div class="fb-title">${esc(c.title)}<div class="fb-sub">${esc(c.subtitle)}</div></div>
        <button class="fb-close" aria-label="Schliessen">✕</button></div><div class="fb-body"></div>`;
      dlg.querySelector(".fb-body").append(grid);
      dlg.querySelector(".fb-close").addEventListener("click", () => dlg.close());
      dlg.addEventListener("click", (ev) => ev.target === dlg && dlg.close());
      dlg.addEventListener("close", () => this._closed());
      this.shadowRoot.append(dlg);
      dlg.showModal();
    }
  }

  /** Karten wie hui-section: hui-card übernimmt Laden, Sichtbarkeit und grid_options */
  _buildCards(grid, configs) {
    this._cards = [];
    if (!configs.length) {
      grid.innerHTML = `<div class="empty">Keine Karten</div>`;
      return;
    }
    const useHui = !!customElements.get("hui-card");
    for (const cfg of configs) {
      const cell = document.createElement("div");
      cell.className = "cell";
      let el;
      if (useHui) {
        el = document.createElement("hui-card");
        el.hass = this._hass;
        el.preview = false;
        el.config = cfg;
        el.load();
      } else {
        el = this._fallbackCard(cfg);
      }
      el.layout = "grid";
      cell.append(el);
      grid.append(cell);
      const item = { cell, el, cfg };
      this._cards.push(item);
      const update = () => this._size(item);
      el.addEventListener("card-updated", (ev) => {
        ev.stopPropagation();
        requestAnimationFrame(update);
      });
      el.addEventListener("card-visibility-changed", update);
      update();
    }
  }

  /** Ohne HA (Testseite): Karte direkt erzeugen, Raster-Optionen aus Karte + Konfiguration */
  _fallbackCard(cfg) {
    const tag = String(cfg.type || "").replace(/^custom:/, "");
    let el;
    try {
      el = document.createElement(customElements.get(tag) ? tag : "div");
      if (el.setConfig) el.setConfig(cfg);
      else el.textContent = `Karte „${cfg.type}“`;
    } catch (e) {
      el = document.createElement("div");
      el.textContent = e.message;
    }
    el.hass = this._hass;
    el.getGridOptionsMerged = () => ({ ...(el.getGridOptions?.() || {}), ...(cfg.grid_options || {}) });
    return el;
  }

  /** Grösse der Zelle wie computeCardGridSize von HA */
  _size({ cell, el }) {
    const o = (el.getGridOptionsMerged ? el.getGridOptionsMerged() : el.getGridOptions?.()) || {};
    const clamp = (v, min, max) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
    const rows = typeof (o.rows ?? "auto") === "number" ? clamp(o.rows, o.min_rows, o.max_rows) : null;
    const cols = o.columns ?? 12;
    const colN = typeof cols === "number" ? clamp(cols, o.min_columns, o.max_columns) : cols;
    cell.classList.toggle("fit-rows", rows != null);
    cell.classList.toggle("full-width", colN === "full");
    cell.classList.toggle("hidden", !!el.hidden);
    if (rows != null) cell.style.setProperty("--row-size", rows);
    else cell.style.removeProperty("--row-size");
    if (typeof colN === "number") cell.style.setProperty("--column-size", colN);
  }
}

/* ---------------- Karte (unsichtbar, im Bearbeiten-Modus Platzhalter) ---------------- */

const CARD_STYLE = `
  ha-card { cursor: pointer; }
  .header-end { flex: none; }
  .open-btn {
    border: none; cursor: pointer; padding: 6px 12px; border-radius: var(--ha-border-radius-pill, 9999px);
    font: inherit; font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-medium, 500);
    color: var(--moon-color); background: color-mix(in srgb, var(--moon-color) 18%, transparent);
  }
  .icon-wrap ha-icon { display: flex; }
`;

class HaMoonPopupCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    // Bleibt verbunden, auch wenn HA die Karte ausblendet – sonst hört sie den Hash nicht
    this.connectedWhileHidden = true;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-popup-card-editor");
  }

  static getStubConfig() {
    return { popup_id: "popup", title: "Popup", cards: [] };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    if (!config.popup_id) throw new Error("popup_id fehlt (z.B. wohnzimmer – geöffnet mit #wohnzimmer)");
    const old = this._config?.popup_id;
    this._config = { ...config, popup_id: String(config.popup_id).replace(/^#/, "") };
    if (old && old !== this._config.popup_id && POPUPS.get(old) === this) POPUPS.delete(old);
    if (this.isConnected) this._register();
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (openId === this._config?.popup_id) {
      const d = document.querySelector("home-assistant")?.shadowRoot?.querySelector(DIALOG_TAG) || document.querySelector(DIALOG_TAG);
      if (d && !customElements.get("home-assistant")) d.hass = hass;
    }
  }

  set preview(v) {
    this._preview = v;
    this._visibility();
  }
  get preview() {
    return this._preview;
  }

  /** Unsichtbar ausser im Bearbeiten-Modus und in der Vorschau des Editors */
  get hidden() {
    return !this._preview && !isEditMode();
  }
  set hidden(v) {}

  connectedCallback() {
    this._register();
    this._onLoc = () => this._visibility();
    window.addEventListener("location-changed", this._onLoc);
    window.addEventListener("popstate", this._onLoc);
    this._render();
    // Direkt mit #id geladen: öffnen, sobald HA bereit ist
    if (hashId() === this._config?.popup_id && !openId) setTimeout(syncHash, 300);
  }

  disconnectedCallback() {
    if (POPUPS.get(this._config?.popup_id) === this) POPUPS.delete(this._config.popup_id);
    window.removeEventListener("location-changed", this._onLoc);
    window.removeEventListener("popstate", this._onLoc);
  }

  _register() {
    if (this._config?.popup_id) POPUPS.set(this._config.popup_id, this);
  }

  _visibility() {
    const hidden = this.hidden;
    if (this._wasHidden === hidden) return;
    this._wasHidden = hidden;
    this.dispatchEvent(new CustomEvent("card-visibility-changed", { bubbles: true, composed: true, detail: { value: !hidden } }));
  }

  getCardSize() {
    return 1;
  }

  getGridOptions() {
    return { columns: 6, rows: 1, min_columns: 3, min_rows: 1 };
  }

  _render() {
    if (!this._config) return;
    const c = this._config;
    if (!this.shadowRoot.querySelector("ha-card")) {
      this.shadowRoot.innerHTML = `<style>${BASE_STYLE}${CARD_STYLE}</style><ha-card>${HEADER_HTML}</ha-card>`;
      this.shadowRoot.querySelector("ha-card").addEventListener("click", () => navigateToPopup(this._config.popup_id));
    }
    const card = this.shadowRoot.querySelector("ha-card");
    card.style.setProperty("--moon-color", cssColor(c.color || "blue-grey"));
    this.shadowRoot.querySelector(".icon-wrap").innerHTML = `<ha-icon icon="${esc(c.icon || "mdi:dock-window")}"></ha-icon>`;
    this.shadowRoot.querySelector(".title").textContent = c.title || "Popup";
    const n = (c.cards || []).length;
    this.shadowRoot.querySelector(".subtitle").textContent = `#${c.popup_id} · ${n} ${n === 1 ? "Karte" : "Karten"}`;
    this.shadowRoot.querySelector(".header-end").innerHTML = `<button class="open-btn">Öffnen</button>`;
    this._visibility();
  }
}

/* ---------------- Editor ---------------- */

class HaMoonPopupCardEditor extends MoonEditorBase {
  get _labels() {
    return {
      popup_id: "Popup-ID (öffnen mit #ID)",
      title: "Titel",
      subtitle: "Untertitel",
      icon: "Icon (Platzhalter im Bearbeiten-Modus)",
      color: "Farbe (Platzhalter)",
      column_span: "Breite in Sections",
      width: "Breite des Popups",
    };
  }

  get _helpers() {
    const id = this._config?.popup_id || "id";
    return {
      popup_id: `Öffnen von jeder Karte aus: Aktion „Navigieren“ zu #${id}`,
      column_span: "Wie die Breite einer Section: 1 = 12 Spalten, 2 = 24 Spalten …",
    };
  }

  _schema() {
    return [
      { name: "popup_id", required: true, selector: { text: {} } },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "title", selector: { text: {} } },
          { name: "subtitle", selector: { text: {} } },
          { name: "column_span", selector: { number: { min: 1, max: 4, step: 1, mode: "slider" } } },
          {
            name: "width",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "auto", label: "Automatisch (nach Breite in Sections)" },
                  { value: "small", label: "Schmal" },
                  { value: "medium", label: "Mittel" },
                  { value: "large", label: "Breit" },
                  { value: "full", label: "Ganze Breite" },
                ],
              },
            },
          },
          { name: "icon", selector: { icon: {} } },
          { name: "color", selector: { ui_color: { default_color: "blue-grey" } } },
        ],
      },
    ];
  }

  set lovelace(v) {
    this._lovelace = v;
    if (this._stack) this._stack.lovelace = v;
  }

  _update() {
    if (!this._config || !this._hass) return;
    if (!this._form) {
      this.innerHTML = "";
      this._form = this._makeForm((v) => this._commit({ ...this._config, ...v, cards: this._config.cards || [] }));
      const note = document.createElement("div");
      note.style.cssText = "margin:20px 0 8px;font-weight:500";
      note.textContent = "Karten im Popup";
      this._stackHost = document.createElement("div");
      this.append(this._form, note, this._stackHost);
      this._loadStackEditor();
    }
    const { cards, type, ...rest } = this._config;
    this._form.hass = this._hass;
    this._form.schema = this._schema();
    this._form.data = { width: "auto", column_span: 1, ...rest };
    if (this._stack) {
      this._stack.hass = this._hass;
      this._stack.lovelace = this._lovelace;
      this._stack.setConfig({ type: "vertical-stack", cards: this._config.cards || [] });
    }
  }

  /** Karten-Editor von HA (wie beim Stapel): Karten hinzufügen, bearbeiten, verschieben */
  async _loadStackEditor() {
    try {
      let cls = customElements.get("hui-vertical-stack-card");
      if (!cls && window.loadCardHelpers) {
        const helpers = await window.loadCardHelpers();
        await helpers.createCardElement({ type: "vertical-stack", cards: [] });
        cls = customElements.get("hui-vertical-stack-card");
      }
      if (!cls?.getConfigElement) throw new Error("Stapel-Editor nicht verfügbar");
      const ed = await cls.getConfigElement();
      ed.hass = this._hass;
      ed.lovelace = this._lovelace;
      ed.setConfig({ type: "vertical-stack", cards: this._config.cards || [] });
      ed.addEventListener("config-changed", (ev) => {
        ev.stopPropagation();
        const cards = ev.detail?.config?.cards || [];
        this._commit({ ...this._config, cards });
      });
      this._stack = ed;
      this._stackHost.append(ed);
    } catch (e) {
      this._stackHost.innerHTML = `<div style="color:var(--secondary-text-color)">Karten bitte im YAML-Modus unter <code>cards:</code> eintragen.</div>`;
    }
  }
}

customElements.define(DIALOG_TAG, HaMoonPopupDialog);
customElements.define("ha-moon-popup-card", HaMoonPopupCard);
customElements.define("ha-moon-popup-card-editor", HaMoonPopupCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-popup-card",
  name: "Moon Popup",
  description: "Karten in einem nativen Popup, im gleichen Raster wie das Dashboard – geöffnet mit #ID",
  preview: false,
});

console.info(`%c HA-MOON-POPUP-CARD %c v${VERSION} `, "background:#607d8b;color:#fff", "");
}
