/**
 * HA Moon Waste Card
 * Die nächsten Abfuhrtermine aus einem Kalender – als Zeilen (Standard) oder als Kacheln nebeneinander.
 * Farbe und Icon je Abfallart werden aus dem Titel des Termins abgeleitet.
 *
 * type: custom:ha-moon-waste-card
 * entity: calendar.abfall        # oder entities: [calendar.a, calendar.b]
 * layout: list                   # list = Zeilen, tiles = Kacheln nebeneinander
 * count: 2
 * types:                         # optional, ergänzt bzw. übersteuert die eingebauten Arten
 *   - match: Altmetall
 *     icon: mdi:wrench
 *     color: blue-grey
 */

import { VERSION, HEADER_HTML, MoonCardBase, MoonEditorBase, interactionsSchema, cssColor } from "./ha-moon-common.js";

const DEFAULTS = {
  icon: "mdi:trash-can-outline",
  color: "green",
  layout: "list",
  count: 2,
  days: 60,
  highlight_days: 1,
  animate: true,
};

const STRINGS = {
  de: {
    default_title: "Abfall",
    today: "Heute",
    tomorrow: "Morgen",
    in_days: (n) => `in ${n} Tagen`,
    none: "Keine Termine",
    no_entity: "Kein Kalender gewählt",
  },
  en: {
    default_title: "Waste",
    today: "Today",
    tomorrow: "Tomorrow",
    in_days: (n) => `in ${n} days`,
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
    this._rows = new Map();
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
    this._config = { ...DEFAULTS, ...config };
    const c = this._config;
    if (!prev || JSON.stringify([prev.entity, prev.entities, prev.days]) !== JSON.stringify([c.entity, c.entities, c.days])) {
      this._loadedAt = 0;
    }
    if (prev && prev.layout !== c.layout) this._rows.clear();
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

  get _tiles() {
    return this._config?.layout === "tiles";
  }

  get _count() {
    return Math.max(1, Math.min(8, Number(this._config?.count) || 2));
  }

  getCardSize() {
    return this._tiles ? 2 + (this._config?.title ? 1 : 0) : Math.ceil(this._count * 0.8) + (this._config?.title ? 1 : 0);
  }

  getGridOptions() {
    const head = this._config?.title ? 1 : 0;
    const rows = this._tiles ? 2 * Math.ceil(this._count / 2) : Math.max(2, Math.ceil(this._count * 0.85));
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
        .sort((a, b) => a.at - b.at)
        .slice(0, this._count);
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

  /** Datum als HTML: Wochentag separat, damit schmale Kacheln ihn weglassen können */
  _dateHtml(ev) {
    const wd = ev.at.toLocaleDateString(this._locale, { weekday: "short" });
    const full = this._date(ev);
    const i = full.indexOf(" ");
    // „Mi. 16.12.“ → Wochentag samt Punkt separat
    return full.startsWith(wd) && i > 0 ? `<span class="wd">${esc(full.slice(0, i + 1))}</span>${esc(full.slice(i + 1))}` : esc(full);
  }

  /** Kacheln immer nebeneinander: bis 2 pro Reihe, auf breiten Karten bis 4 */
  _onResize() {
    const items = this.shadowRoot.querySelector(".items");
    if (!items) return;
    const n = Math.max(1, this._events.length || this._count);
    const wide = (this._width || 0) >= 420;
    items.style.setProperty("--cols", String(Math.min(n, wide ? 4 : 2)));
  }

  _render() {
    const c = this._config;
    if (!c) return;
    this._ensureCard(STYLE, `${HEADER_HTML}<div class="items"></div>`);
    this._applyCommon();
    const root = this.shadowRoot;
    const card = root.querySelector("ha-card");
    card.classList.toggle("tiles", this._tiles);
    card.classList.toggle("still", c.animate === false);
    card.classList.toggle("headless", !c.title);
    root.querySelector(".header").hidden = !c.title;
    root.querySelector(".subtitle").textContent = c.subtitle || "";
    this._renderItems();
  }

  _renderHeader() {
    const root = this.shadowRoot;
    const c = this._config;
    root.querySelector(".title").textContent = c.title || "";
    this._setIcon(root.querySelector(".icon-wrap"), c.icon || DEFAULTS.icon, "");
  }

  _renderItems() {
    const wrap = this.shadowRoot.querySelector(".items");
    const t = this._t;
    if (!this._calendars.length || this._error || (!this._events.length && this._loadedAt && !this._loading)) {
      this._rows.clear();
      const msg = !this._calendars.length ? t.no_entity : this._error || t.none;
      wrap.innerHTML = `<div class="empty">${esc(msg)}</div>`;
      return;
    }
    wrap.querySelector(".empty")?.remove();
    const first = !this._animDone && this._events.length;
    if (first) this._animDone = true;
    const hl = Number(this._config.highlight_days ?? 1);
    const keep = new Set();
    this._events.forEach((ev, idx) => {
      const key = `${this._tiles ? "t" : "r"}|${ev.title}|${ev.at.getTime()}`;
      keep.add(key);
      let el = this._rows.get(key);
      if (!el) {
        el = document.createElement("div");
        el.className = this._tiles ? "tile" : "row";
        el.innerHTML = this._tiles
          ? `<ha-icon class="bg"></ha-icon>
             <div class="top"><div class="ico"><ha-icon></ha-icon></div><span class="date"></span></div>
             <div class="bottom"><div class="when"></div><div class="name"></div></div>`
          : `<div class="ico"><ha-icon></ha-icon></div>
             <div class="main"><div class="name"></div><div class="date"></div></div>
             <span class="when"></span>`;
        if (first && this._config.animate !== false) {
          el.classList.add("enter");
          el.style.setProperty("--i", idx);
          el.addEventListener("animationend", () => el.classList.remove("enter"), { once: true });
        }
        this._rows.set(key, el);
      }
      const type = this._typeOf(ev.title);
      const n = this._days(ev.at);
      el.style.setProperty("--c", type.color);
      el.classList.toggle("soon", n <= hl);
      el.querySelectorAll("ha-icon").forEach((hi) => {
        if (hi.getAttribute("icon") !== type.icon) {
          hi.icon = type.icon;
          hi.setAttribute("icon", type.icon);
        }
      });
      el.querySelector(".name").textContent = type.name || ev.title;
      const dEl = el.querySelector(".date");
      if (this._tiles) dEl.innerHTML = this._dateHtml(ev);
      else dEl.textContent = this._date(ev);
      // „in “ separat: sehr schmale Karten zeigen nur „4 Tagen“
      el.querySelector(".when").innerHTML = esc(this._when(n)).replace(/^(in )/, '<span class="in">$1</span>');
      el.title = [ev.title, ev.description].filter(Boolean).join("\n");
      if (wrap.children[idx] !== el) wrap.insertBefore(el, wrap.children[idx] || null);
    });
    for (const [key, el] of this._rows) {
      if (!keep.has(key)) {
        el.remove();
        this._rows.delete(key);
      }
    }
    this._onResize();
  }
}

const STYLE = `
  ha-card.headless { padding-top: 8px; padding-bottom: 8px; }
  .items { flex: 1 0 auto; display: flex; flex-direction: column; min-height: 0; }
  ha-card.fit .items { flex: 1 1 0; overflow: hidden; }

  /* ---------- Zeilen (Standard) ---------- */
  .row { flex: 1 0 auto; display: flex; align-items: center; gap: 10px; position: relative; min-height: 44px; }
  .row + .row::before {
    content: ""; position: absolute; top: 0; left: 46px; right: 0; height: 1px; pointer-events: none;
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
  }
  .row .ico {
    width: 36px; height: 36px; border-radius: 50%; flex: none; display: flex; align-items: center; justify-content: center;
    color: var(--c); background: color-mix(in srgb, var(--c) 20%, transparent); --mdc-icon-size: 20px;
    transition: background .2s;
  }
  .ico ha-icon { display: flex; }
  .main { flex: 1; min-width: 0; }
  .row .name {
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500); line-height: 1.35;
    color: var(--primary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .row .date { font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); line-height: 1.25; white-space: nowrap; }
  .row .when {
    flex: none; font-size: var(--ha-font-size-s, 12px); font-weight: 600; padding: 4px 10px; border-radius: 999px; white-space: nowrap;
    color: var(--primary-text-color); background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
    transition: background .3s, color .3s;
  }
  .row.soon .when { background: var(--c); color: #fff; }
  /* Sehr schmale Karten (halbe Breite auf dem Handy): kleinere Pille, Name hat Vorrang */
  .items { container-type: inline-size; }
  @container (max-width: 200px) {
    .row { gap: 8px; }
    .row .ico { width: 32px; height: 32px; --mdc-icon-size: 18px; }
    .row + .row::before { left: 40px; }
    .row .when { padding: 3px 7px; font-size: 11px; }
    .row .in { display: none; }
  }
  @media (hover: hover) { .row:hover .ico { background: color-mix(in srgb, var(--c) 32%, transparent); } }

  /* ---------- Kacheln nebeneinander ---------- */
  ha-card.tiles { padding: 8px; }
  ha-card.tiles .header { margin: -8px 2px 0; }
  ha-card.tiles .items { display: grid; grid-template-columns: repeat(var(--cols, 2), minmax(0, 1fr)); gap: 8px; }
  .tile {
    position: relative; overflow: hidden; min-width: 0; min-height: 88px; box-sizing: border-box;
    border-radius: calc(var(--ha-card-border-radius, 12px) - 2px); padding: 10px 8px 8px 10px;
    display: flex; flex-direction: column; justify-content: space-between; gap: 6px;
    background: color-mix(in srgb, var(--c) 14%, transparent); color: var(--primary-text-color);
    transition: background .3s, color .3s;
  }
  .tile .top { display: flex; align-items: center; justify-content: space-between; gap: 6px; position: relative; }
  .tile .ico {
    width: 30px; height: 30px; border-radius: 50%; flex: none; display: flex; align-items: center; justify-content: center;
    background: var(--c); color: #fff; --mdc-icon-size: 18px;
  }
  .tile .date { font-size: 11px; font-weight: 700; color: var(--c); letter-spacing: .02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tile .bottom { position: relative; min-width: 0; }
  .tile .when { font-size: 16px; font-weight: 700; line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tile .name { font-size: 12px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tile .bg { position: absolute; right: -10px; bottom: -14px; --mdc-icon-size: 64px; color: var(--c); opacity: .12; pointer-events: none; display: flex; }
  .tile.soon { background: var(--c); color: #fff; }
  .tile.soon .ico { background: rgba(255,255,255,.25); }
  .tile.soon .date, .tile.soon .name { color: rgba(255,255,255,.88); }
  .tile.soon .bg { color: #fff; opacity: .16; }
  /* Schmale Kacheln (z.B. halbe Breite auf dem Handy): kleiner, Datum ohne Wochentag */
  .tile { container-type: inline-size; }
  @container (max-width: 72px) {
    .tile .date, .tile .in { display: none; }
  }
  @container (max-width: 110px) {
    .tile .ico { width: 24px; height: 24px; --mdc-icon-size: 15px; }
    .tile .wd { display: none; }
    .tile .date { font-size: 10px; }
    .tile .when { font-size: 13px; }
    .tile .name { font-size: 11px; }
    .tile .bg { --mdc-icon-size: 48px; }
  }

  .empty { flex: 1; display: flex; align-items: center; justify-content: center; text-align: center;
    color: var(--secondary-text-color); font-size: 13px; padding: 8px 0; grid-column: 1 / -1; }
  @keyframes moon-w-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  .row.enter, .tile.enter { animation: moon-w-in .45s cubic-bezier(.2,.8,.2,1) both; animation-delay: calc(var(--i, 0) * 60ms); }
  @media (prefers-reduced-motion: reduce) { .row.enter, .tile.enter { animation: none; } }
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
      title: "Titel (leer = ohne Kopf)",
      subtitle: "Untertitel",
      icon: "Icon",
    };
  }

  get _helpers() {
    return {
      highlight_days: "0 = nur heute, 1 = heute und morgen.",
      layout: "Farbe und Icon je Abfallart kommen aus dem Titel. Eigene Arten im YAML unter types (match, name, icon, color).",
    };
  }

  _schema() {
    return [
      { name: "entity", required: true, selector: { entity: { domain: "calendar" } } },
      {
        name: "layout",
        selector: {
          select: {
            mode: "box",
            options: [
              { value: "list", label: "Zeilen" },
              { value: "tiles", label: "Kacheln" },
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
  description: "Die nächsten Abfuhrtermine – als Zeilen oder Kacheln, Farbe und Icon je Abfallart",
  preview: true,
});

console.info(`%c HA-MOON-WASTE-CARD %c v${VERSION} `, "background:#43a047;color:#fff", "");
