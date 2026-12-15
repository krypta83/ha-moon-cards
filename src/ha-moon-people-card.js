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

import { VERSION, HOLD_MS, HEADER_HTML, MoonCardBase, MoonEditorBase, cssColor } from "./ha-moon-common.js";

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
