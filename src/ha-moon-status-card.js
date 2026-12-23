/**
 * HA Moon Status Card
 * Haus-Status auf einen Blick: offene Fenster, offene Rollos, brennende Lichter.
 * Alles in Ordnung: nur die Kopfzeile (6 × 1). Sonst klappt die Karte auf und zeigt je Bereich eine Taste
 * mit der Anzahl (6 × 2). Antippen öffnet die Liste der Entitäten als Popup.
 *
 * type: custom:ha-moon-status-card
 * windows: [binary_sensor.kueche_fenster]   # leer = alle binary_sensor mit device_class window
 * covers: [cover.wohnen]                    # leer = alle cover ausser Garage, Tür, Tor …
 * lights: [light.kueche]                    # leer = alle Lichter (ohne Gruppen)
 * exclude: [light.status_led]               # bei der automatischen Auswahl weglassen
 * categories: [windows, covers, lights]     # welche Tasten erscheinen
 * expand_on: [windows, lights]              # was die Karte aufklappt und als „nicht in Ordnung“ gilt
 * invert_shutters: false                    # true = Cover der Klasse shutter: oben ist gut, gezählt werden geschlossene
 * windows_icon / windows_icon_open: mdi:window-closed    # eigene Icons je Bereich und Stellung (leer = Icons von HA),
 *                                          # ebenso covers_icon / covers_icon_open, lights_icon / lights_icon_on
 * collapse: true                            # false = Tasten immer anzeigen
 */

import {
  VERSION, HEADER_HTML, MoonCardBase, MoonEditorBase, headerSchema, interactionsSchema, cssColor, showCardsDialog, CHIP_STYLE,
} from "./ha-moon-common.js";

const DEFAULTS = {
  color: "green",
  categories: ["windows", "covers", "lights"],
  expand_on: ["windows", "lights"],
  collapse: true,
  invert_shutters: false,
};

const STRINGS = {
  de: {
    default_title: "Zuhause",
    ok: "Alles in Ordnung",
    none: "Keine Entitäten",
    windows: ["Fenster", "Fenster"],
    covers: ["Rollo", "Rollos"],
    lights: ["Licht", "Lichter"],
    open: "offen",
    closed: "geschlossen",
    mixed: "zu prüfen",
    on: "an",
    unreachable: "offline",
  },
  en: {
    default_title: "Home",
    ok: "All good",
    none: "No entities",
    windows: ["window", "windows"],
    covers: ["blind", "blinds"],
    lights: ["light", "lights"],
    open: "open",
    closed: "closed",
    mixed: "to check",
    on: "on",
    unreachable: "offline",
  },
};

/** Bereiche in der Reihenfolge ihrer Wichtigkeit */
const CATS = {
  windows: { icon: "mdi:window-closed", active: "mdi:window-open", color: "orange", word: "open" },
  covers: { icon: "mdi:window-shutter", active: "mdi:window-shutter-open", color: "blue", word: "open" },
  lights: { icon: "mdi:lightbulb-outline", active: "mdi:lightbulb", color: "amber", word: "on" },
};
const KEYS = Object.keys(CATS);
/** Icons von HA je Geräteklasse der Cover: [geschlossen, offen] (sonst Rollladen) */
const COVER_ICONS = {
  blind: ["mdi:blinds-horizontal-closed", "mdi:blinds-horizontal"],
  curtain: ["mdi:curtains-closed", "mdi:curtains"],
  shade: ["mdi:roller-shade-closed", "mdi:roller-shade"],
};

/** Cover, die keine Rollos sind */
const NOT_BLIND = new Set(["garage", "door", "gate", "damper", "window"]);
const UNREACHABLE = new Set(["unavailable", "unknown"]);
const INACTIVE = new Set(["off", "closed", ...UNREACHABLE]);

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

class HaMoonStatusCard extends MoonCardBase {
  constructor() {
    super();
    this._sizeByContent = true;
    this._compactBelow = 340; // schmale Karte: Tasten nur mit Anzahl, ohne Wort
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-status-card-editor");
  }

  static getStubConfig() {
    return {};
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    this._config = { ...DEFAULTS, ...config };
    this._sig = null;
    if (this._hass) this.hass = this._hass;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    this._cats = this._collect();
    // Nur neu zeichnen, wenn sich ein Zustand (oder die Sprache) geändert hat
    const sig = this._lang + JSON.stringify(this._cats);
    if (sig === this._sig) return;
    this._sig = sig;
    this._render();
  }

  getCardSize() {
    return this._expanded === false ? 1 : 2;
  }

  getGridOptions() {
    const o = { columns: 6, rows: this._gridRows(this.getCardSize()), min_columns: 4, min_rows: 1 };
    // Eingeklappt: auch bei fest eingestellter Zeilenzahl nur die Kopfzeile
    if (this._expanded === false) o.max_rows = 1;
    return o;
  }

  /* ---------------- Daten ---------------- */

  /** Automatische Auswahl: sichtbare Entitäten der passenden Art, ohne Gruppen (sonst doppelt gezählt) */
  _auto(key) {
    const h = this._hass;
    const skip = new Set(this._config.exclude || []);
    const domain = { windows: "binary_sensor.", covers: "cover.", lights: "light." }[key];
    return Object.keys(h.states).filter((id) => {
      if (!id.startsWith(domain) || skip.has(id)) return false;
      const reg = h.entities?.[id];
      if (reg?.hidden || reg?.entity_category) return false;
      const a = h.states[id].attributes || {};
      if (Array.isArray(a.entity_id) || a.is_hue_group) return false;
      if (key === "windows") return a.device_class === "window";
      if (key === "covers") return !NOT_BLIND.has(a.device_class);
      return true;
    });
  }

  /** Umgekehrt gezählt (invert_shutters): offen ist gut, geschlossen zählt */
  _inverted(id) {
    return this._config.invert_shutters === true && id.startsWith("cover.") && this._hass.states[id]?.attributes?.device_class === "shutter";
  }

  _isActive(id) {
    const s = this._hass.states[id]?.state;
    if (s == null) return false;
    return this._inverted(id) ? s === "closed" : !INACTIVE.has(s);
  }

  /** Je Bereich: alle, aktive (offen/an) und nicht erreichbare Entitäten */
  _collect() {
    const c = this._config;
    const states = this._hass.states;
    const out = {};
    for (const key of KEYS) {
      if (!(c.categories || KEYS).includes(key)) continue;
      const own = [].concat(c[key] || []);
      // Ausgewählte Gruppen durch ihre Mitglieder ersetzen, damit die Anzahl stimmt
      const ids = own.length
        ? [...new Set(own.flatMap((id) => {
            const members = states[id]?.attributes?.entity_id;
            return Array.isArray(members) && members.length ? members : [id];
          }))]
        : this._auto(key);
      if (!ids.length) continue;
      out[key] = {
        all: ids,
        active: ids.filter((id) => this._isActive(id)),
        word: this._word(key, ids),
        missing: ids.filter((id) => !states[id] || UNREACHABLE.has(states[id].state)).length,
      };
    }
    return out;
  }

  /** „offen“ / „an“ bzw. „geschlossen“, wenn die gezählten Rollos umgekehrt gelten; bei beidem neutral */
  _word(key, ids) {
    const active = ids.filter((id) => this._isActive(id));
    const list = active.length ? active : ids;
    const inv = list.filter((id) => this._inverted(id)).length;
    return !inv ? CATS[key].word : inv === list.length ? "closed" : "mixed";
  }

  _areaName(id) {
    const h = this._hass;
    const reg = h.entities?.[id];
    const area = reg?.area_id || h.devices?.[reg?.device_id]?.area_id;
    return h.areas?.[area]?.name || "";
  }

  /** Icon eines Bereichs nach Stellung (offen/an oder zu/aus): eigenes, sonst das von HA */
  _catIcon(key, open) {
    const c = this._config;
    const own = c[`${key}_icon`];
    const ownOpen = c[`${key}_icon_${key === "lights" ? "on" : "open"}`];
    if (open ? ownOpen || own : own) return open ? ownOpen || own : own;
    const cls = key === "covers" ? this._hass.states[this._cats.covers?.all[0]]?.attributes?.device_class : null;
    const [closed, opened] = COVER_ICONS[cls] || [CATS[key].icon, CATS[key].active];
    return open ? opened : closed;
  }

  _count(key, n) {
    return `${n} ${this._t[key][n === 1 ? 0 : 1]}`;
  }

  /** Untertitel: das Wichtigste zuerst; auf breiten Karten mit Räumen („Küche, Bad: Fenster offen“) */
  _subtitle(alert) {
    const t = this._t;
    if (!Object.keys(this._cats).length) return t.none;
    if (alert) {
      const ids = this._cats[alert].active;
      const word = t[this._cats[alert].word];
      const areas = [...new Set(ids.map((id) => this._areaName(id)))];
      if (this._width >= 340 && areas.length <= 3 && areas.every(Boolean)) {
        return `${areas.join(", ")}: ${this._count(alert, ids.length)} ${word}`;
      }
      return `${this._count(alert, ids.length)} ${word}`;
    }
    const missing = this._cats.windows?.missing;
    return missing ? `${this._count("windows", missing)} ${t.unreachable}` : t.ok;
  }

  /* ---------------- Darstellung ---------------- */

  _render() {
    const c = this._config;
    if (!c || !this._hass) return;
    const cats = this._cats;
    const alert = KEYS.find((k) => (c.expand_on || []).includes(k) && cats[k]?.active.length);
    // Nicht erreichbare Fenster nicht als „in Ordnung“ (grün) ausgeben
    const unsure = !alert && (!Object.keys(cats).length || cats.windows?.missing > 0);
    this._expanded = Object.keys(cats).length > 0 && (!!alert || c.collapse === false);

    const created = this._ensureCard(STYLE, `${HEADER_HTML}<div class="chips" hidden></div>`);
    const root = this.shadowRoot;
    const chips = root.querySelector(".chips");
    if (created) {
      chips.addEventListener("click", (ev) => {
        const chip = ev.target.closest(".chip");
        if (!chip) return;
        ev.stopPropagation();
        this._openList([chip.dataset.cat]);
      });
      // Enter/Leertaste auf einer Taste nicht zusätzlich als Tipp auf die Karte werten
      chips.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    }
    this._stateIcon = alert ? "mdi:home-alert" : unsure ? "mdi:home-off-outline" : "mdi:shield-home";
    this._applyCommon();
    const card = root.querySelector("ha-card");
    if (alert || unsure) card.style.setProperty("--moon-color", cssColor(alert ? CATS[alert].color : "grey"));
    card.classList.toggle("alert", !!alert);
    card.classList.toggle("open", this._expanded);
    root.querySelector(".subtitle").textContent = this._subtitle(alert);

    chips.hidden = !this._expanded;
    if (!this._expanded) return;
    const html = Object.entries(cats)
      .map(([key, cat]) => {
        const n = cat.active.length;
        const def = CATS[key];
        const label = `${this._count(key, n)} ${this._t[cat.word]}`;
        const inv = cat.word === "closed"; // umgekehrt: das Icon zeigt weiterhin die wirkliche Stellung
        return `<button class="chip${n ? " on" : ""}" data-cat="${key}" title="${label}" aria-label="${label}" style="--c:${cssColor(def.color)}">
          <ha-icon icon="${esc(this._catIcon(key, !!n !== inv))}"></ha-icon><span class="n">${n}</span><span class="w">${this._t[key][n === 1 ? 0 : 1]}</span></button>`;
      })
      .join("");
    if (chips.dataset.sig !== html) {
      chips.dataset.sig = html;
      chips.innerHTML = html;
    }
  }

  _renderHeader() {
    const c = this._config;
    this._config = { ...c, icon: c.icon || this._stateIcon };
    super._renderHeader();
    this._config = c;
  }

  /** Untertitel mit oder ohne Räume, je nach Breite */
  _onResize() {
    if (this._cats) this._render();
  }

  /* ---------------- Liste ---------------- */

  /** Tipp auf die Karte ohne eigene Aktion: Liste statt Detailansicht (die Karte hat keine einzelne Entität) */
  _fireAction(action, fromIcon = false) {
    const own = fromIcon ? this._config?.icon_tap_action : this._config?.tap_action;
    if (action === "tap" && (!own || (own.action === "more-info" && !own.entity))) this._openList(Object.keys(this._cats || {}));
    else super._fireAction(action, fromIcon);
  }

  /** Popup mit HA-Kacheln: was offen bzw. an ist; ist nichts aktiv, alle Entitäten der Bereiche */
  _openList(keys) {
    const cats = this._cats || {};
    const active = keys.filter((k) => cats[k]?.active.length);
    const shown = active.length ? active : keys;
    if (!shown.length) return;
    const cards = [];
    for (const key of shown) {
      if (shown.length > 1) cards.push({ type: "heading", heading: this._t[key][1].replace(/^./, (x) => x.toUpperCase()), icon: this._catIcon(key, false) });
      for (const entity of active.length ? cats[key].active : cats[key].all) {
        const tile = { type: "tile", entity, grid_options: { columns: 6, rows: 1 } };
        if (key === "covers") {
          Object.assign(tile, {
            features: [{ type: "cover-open-close" }], features_position: "inline", grid_options: { columns: 12, rows: 1 },
          });
        }
        cards.push(tile);
      }
    }
    const single = shown.length === 1 ? shown[0] : null;
    const title = single
      ? active.length
        ? `${this._count(single, cats[single].active.length)} ${this._t[cats[single].word]}`
        : this._t[single][1].replace(/^./, (x) => x.toUpperCase())
      : this._config.title || this._t.default_title;
    showCardsDialog(this._hass, { title, cards }, { addHistory: true });
  }
}

const STYLE = `
  ha-card { transition: background .2s; }
  ha-card:not(.open) { padding-bottom: 0; }
  ha-card.open { padding-bottom: 10px; }
  ha-card.alert { border: 1px solid color-mix(in srgb, var(--moon-color) 25%, transparent); }
  ha-card.alert .icon-wrap { color: color-mix(in srgb, var(--moon-color) 78%, var(--primary-text-color)); }
  ${CHIP_STYLE}`;

/* ---------------- Editor ---------------- */

const CAT_OPTIONS = [
  { value: "windows", label: "Fenster" },
  { value: "covers", label: "Rollos" },
  { value: "lights", label: "Lichter" },
];

class HaMoonStatusCardEditor extends MoonEditorBase {
  get _defaults() {
    return { ...DEFAULTS };
  }

  get _labels() {
    return {
      categories: "Bereiche",
      windows: "Fenster",
      covers: "Rollos",
      lights: "Lichter",
      exclude: "Nicht berücksichtigen",
      expand_on: "Karte aufklappen bei",
      invert_shutters: "Rollläden umkehren (Geräteklasse „shutter“)",
      collapse: "Einklappen, wenn alles in Ordnung ist",
      windows_icon: "Fenster geschlossen",
      windows_icon_open: "Fenster offen",
      covers_icon: "Rollos geschlossen",
      covers_icon_open: "Rollos offen",
      lights_icon: "Lichter aus",
      lights_icon_on: "Lichter an",
      title: "Titel (leer = Zuhause)",
      icon: "Icon (leer = je nach Status)",
      color: "Farbe, wenn alles in Ordnung ist",
    };
  }

  get _helpers() {
    return {
      windows: "Leer = alle Fenstersensoren (Geräteklasse „Fenster“).",
      covers: "Leer = alle Rollos und Storen, ohne Garage, Türen und Tore.",
      lights: "Leer = alle Lichter ohne Gruppen.",
      exclude: "Gilt nur für die automatische Auswahl.",
      expand_on: "Offene Fenster, offene Rollos oder brennende Lichter gelten dann als „nicht in Ordnung“.",
      invert_shutters: "Offen (oben) gilt als in Ordnung, gezählt werden die geschlossenen.",
      tap_action: "Ohne eigene Aktion öffnet sich die Liste.",
      icon_tap_action: "Ohne eigene Aktion öffnet sich die Liste.",
    };
  }

  _schema() {
    const pick = (name, filter) => ({ name, selector: { entity: { multiple: true, filter } } });
    const multi = (name) => ({ name, selector: { select: { multiple: true, mode: "list", options: CAT_OPTIONS } } });
    return [
      multi("categories"),
      {
        type: "expandable",
        name: "",
        title: "Entitäten",
        icon: "mdi:format-list-bulleted",
        schema: [
          pick("windows", { domain: "binary_sensor" }),
          pick("covers", { domain: "cover" }),
          pick("lights", { domain: "light" }),
          pick("exclude", [{ domain: "binary_sensor", device_class: "window" }, { domain: "cover" }, { domain: "light" }]),
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Icons (leer = Icons von Home Assistant)",
        icon: "mdi:shape-outline",
        schema: [
          {
            type: "grid",
            name: "",
            schema: ["windows_icon", "windows_icon_open", "covers_icon", "covers_icon_open", "lights_icon", "lights_icon_on"].map(
              (name) => ({ name, selector: { icon: {} } })
            ),
          },
        ],
      },
      headerSchema({ color: { ui_color: { default_color: "green" } } }),
      {
        type: "expandable",
        name: "",
        title: "Darstellung",
        icon: "mdi:palette",
        schema: [multi("expand_on"), { name: "invert_shutters", selector: { boolean: {} } }, { name: "collapse", selector: { boolean: {} } }],
      },
      interactionsSchema(),
    ];
  }
}

customElements.define("ha-moon-status-card", HaMoonStatusCard);
customElements.define("ha-moon-status-card-editor", HaMoonStatusCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-status-card",
  name: "Moon Status (Haus-Status)",
  description: "Offene Fenster, Rollos und brennende Lichter – klappt ein, wenn alles in Ordnung ist",
  preview: true,
});

console.info(`%c HA-MOON-STATUS-CARD %c v${VERSION} `, "background:#4caf50;color:#fff", "");
