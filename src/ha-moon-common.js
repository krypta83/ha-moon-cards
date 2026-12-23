/**
 * HA Moon Cards – gemeinsame Basis
 * Design (Tile-Header, Zusammenfassung, Tooltip), Farben, Zahlenformat,
 * Standard-Interaktionen und Editor-Grundlage für alle ha-moon-* Karten.
 */

export const VERSION = "3.3.0";

export const HOLD_MS = 500;
export const DOUBLE_TAP_MS = 250;

/* ---------------- Farben ---------------- */

// Farbnamen der HA-Farbauswahl (ui_color) → CSS-Variablen des Themes
export const THEME_COLORS = new Set([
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
export function isThemeColor(c) {
  return THEME_COLORS.has(c);
}
export function cssColor(c) {
  if (!isThemeColor(c)) return c;
  return THEME_FALLBACK[c] ? `var(--${c}-color, ${THEME_FALLBACK[c]})` : `var(--${c}-color)`;
}

/* ---------------- Zahlen & Datum ---------------- */

// Entspricht der Logik im HA-Frontend (Profil → Zahlenformat)
export function numberLocale(hass) {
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

export function formatNumber(hass, v, decimals = 1) {
  const loc = numberLocale(hass);
  if (loc === null) return Number(v).toFixed(decimals);
  return new Intl.NumberFormat(loc, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(v);
}

export function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function toMs(t) {
  return typeof t === "number" ? t : Date.parse(t);
}

export function niceStep(max, targetTicks = 3) {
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

export const ICONS = {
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

export const BASE_STYLE = `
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
  .header[hidden] { display: none; }
  /* Ohne Kopfzeile (show_header: false): Innenabstand oben wie unten */
  ha-card.no-head { padding-top: 12px; }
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
export function statHtml(key, withIcon = true) {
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
export const TILE_MIN_WIDTH = 64;

/** Spaltenzahl: fest oder so viele, wie nebeneinander Platz haben (höchstens n bzw. max) */
export function summaryCols(width, n, columns, max = 4) {
  const fixed = Math.round(Number(columns));
  if (fixed >= 2 && fixed <= 5) return fixed;
  const count = Math.max(1, n || 0);
  const fit = width ? Math.max(1, Math.floor((width + 8) / (TILE_MIN_WIDTH + 8))) : count;
  return Math.max(1, Math.min(count, max, fit));
}

/** Eine Kachel: Icon im farbigen Kreis, Wert, darunter die Bezeichnung.
 * tag: div oder button; attrs: weitere Attribute (data-…); cls: zusätzliche Klassen (on, off, warn) */
export function tileHtml({ tag = "div", attrs = "", cls = "", icon = "", value = "", label = "", title = "" }) {
  return `<${tag} class="moon-tile${cls ? ` ${cls}` : ""}"${attrs}${title ? ` title="${title}"` : ""}><div class="mt-in">
    <div class="mt-icon">${icon}</div>
    <div class="mt-main"><div class="mt-value">${value}</div><div class="mt-label">${label}</div></div>
  </div></${tag}>`;
}

export const TILE_STYLE = `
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

/** Tasten unten in der Karte: Icon und kurzer Wert (Status-Karte, Luftentfeuchter). Farbe je Taste: --c */
export const CHIP_STYLE = `
  /* Tasten so hoch wie die der HA-Kachel (42px), immer unten */
  .chips { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 8px; margin-top: auto; padding-top: 8px; container-type: inline-size; }
  .chips[hidden] { display: none; }
  .chip {
    height: 42px; min-width: 0; border: none; margin: 0; padding: 0 6px; cursor: pointer; font: inherit;
    display: flex; align-items: center; justify-content: center; gap: 6px; --mdc-icon-size: 20px;
    border-radius: var(--ha-card-border-radius, 12px); color: var(--secondary-text-color);
    background: color-mix(in srgb, var(--primary-text-color) 5%, transparent);
    font-size: var(--ha-font-size-m, 14px); font-variant-numeric: tabular-nums;
    -webkit-tap-highlight-color: transparent; transition: background .2s, color .2s, transform .15s;
  }
  .chip.on { color: var(--primary-text-color); background: var(--moon-surface, color-mix(in srgb, var(--c) 18%, transparent)); }
  .chip ha-icon { display: flex; flex: none; }
  /* Icon etwas dunkler als die Bereichsfarbe, damit es auf der getönten Taste lesbar bleibt */
  .chip.on ha-icon { color: color-mix(in srgb, var(--c) 78%, var(--primary-text-color)); }
  .chip .n { white-space: nowrap; font-weight: var(--ha-font-weight-medium, 500); }
  .chip .w { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-left: -2px; }
  ha-card.compact .chip .w { display: none; }
  /* Sehr schmale Karte (4 Spalten): kleinere Icons, damit die Anzahl in der Taste bleibt */
  @container (max-width: 150px) { .chip { gap: 3px; padding: 0 2px; --mdc-icon-size: 16px; font-size: 12px; } }
  .chip:active { transform: scale(.98); }
  .chip:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 1px; }
  @media (hover: hover) {
    .chip:hover { background: color-mix(in srgb, var(--primary-text-color) 9%, transparent); }
    .chip.on:hover { background: color-mix(in srgb, var(--c) 28%, transparent); }
  }
`;

export const HEADER_HTML = `
  <div class="header">
    <div class="icon-wrap"></div>
    <div class="titles">
      <div class="title"></div>
      <div class="subtitle"></div>
    </div>
    <div class="header-end"></div>
  </div>`;

/* ---------------- Popup mit Karten ---------------- */

/** Element des Dialogs (definiert in ha-moon-popup-card.js) */
export const POPUP_DIALOG = "ha-moon-popup-dialog";

/** Karten im nativen HA-Popup zeigen. config: { title, subtitle, cards, column_span, width } */
export function showCardsDialog(hass, config, { id = "", addHistory = false } = {}) {
  const params = { id, config, hass };
  (document.querySelector("home-assistant") || document.body).dispatchEvent(
    new CustomEvent("show-dialog", {
      bubbles: true,
      composed: true,
      detail: { dialogTag: POPUP_DIALOG, dialogImport: () => Promise.resolve(), addHistory, dialogParams: params },
    })
  );
  // Testseiten ohne HA-Dialog-Manager
  if (!customElements.get("home-assistant") && !document.querySelector(POPUP_DIALOG)) {
    const d = document.createElement(POPUP_DIALOG);
    document.body.append(d);
    d.showDialog(params);
  }
}

/* ---------------- Basisklasse ---------------- */

export class MoonCardBase extends HTMLElement {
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

  /** Kopfzeile sichtbar? show_header (neu) bzw. show_head (alt), sonst Vorgabe der Karte */
  get _showHeader() {
    const c = this._config || {};
    if (c.show_header != null) return c.show_header !== false;
    if (c.show_head != null) return c.show_head !== false;
    return this._defaultShowHeader;
  }
  get _defaultShowHeader() {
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
    // Kopfzeile ein-/ausblenden (show_header, früher show_head) – für alle Karten gleich
    const headerEl = root.querySelector(".header");
    if (headerEl) {
      const head = this._showHeader;
      card.classList.toggle("no-head", !head);
      headerEl.hidden = !head;
    }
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

export function interactionsSchema() {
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

/** Abschnitt „Kopfzeile“ – für alle Karten gleich: anzeigen, Titel, Untertitel, Icon, Farbe.
 * subtitle: Untertitel-Feld anbieten; color: Selektor der Farbe (false = keine Farbe); extra: weitere Felder */
export function headerSchema({ subtitle = false, color = { ui_color: {} }, icon = { icon: {} }, extra = [], after = [] } = {}) {
  return {
    type: "expandable",
    name: "",
    title: "Kopfzeile",
    icon: "mdi:page-layout-header",
    schema: [
      { name: "show_header", selector: { boolean: {} } },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "title", selector: { text: {} } },
          ...(subtitle ? [{ name: "subtitle", selector: { text: {} } }] : []),
          { name: "icon", selector: icon },
          ...(color ? [{ name: "color", selector: color }] : []),
          ...extra,
        ],
      },
      ...after,
    ],
  };
}

/** Farbwahl für die Zusammenfassung: HA-Farben + eigene HEX-Farbe + Deckkraft (als Liste zum Einfügen mit ...) */
export function summaryColorSchema() {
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
export function summaryStyleSchema({ columns = true } = {}) {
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
        ...(columns
          ? [{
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
            }]
          : []),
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

export const COMMON_LABELS = {
  title: "Titel (leer = Name der Entität)",
  icon: "Icon (leer = Icon der Entität)",
  color: "Farbe",
  show_header: "Kopfzeile anzeigen",
  subtitle: "Untertitel",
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

export const COMMON_HELPERS = {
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
export class MoonEditorBase extends HTMLElement {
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
    if (config.show_header != null) delete config.show_head; // alter Name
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
    const data = { show_header: true, ...this._defaults, ...this._config };
    if (this._config.show_header == null && this._config.show_head != null) data.show_header = this._config.show_head !== false;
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
