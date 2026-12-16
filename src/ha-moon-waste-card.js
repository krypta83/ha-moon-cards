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

import { VERSION, HEADER_HTML, TILE_STYLE, tileHtml, MoonCardBase, MoonEditorBase, interactionsSchema, summaryStyleSchema, cssColor } from "./ha-moon-common.js";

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
