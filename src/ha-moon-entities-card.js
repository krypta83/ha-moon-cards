/**
 * HA Moon Entities Card
 * Liste von Entitäten wie die HA-Entitätenkarte im Moon-Stil: Icon, Name, Zeitpunkt der letzten Änderung,
 * rechts Schalter oder Wert. Pro Zeile ein optionaler zweiter Wert (z.B. Temperatur und Feuchtigkeit).
 *
 * type: custom:ha-moon-entities-card
 * title: Wohnzimmer                 # optional, ohne Titel nur die Zeilen
 * entities:
 *   - light.kueche
 *   - entity: sensor.wohnzimmer_temperatur
 *     name: Klima Wohnzimmer
 *     value2_entity: sensor.wohnzimmer_feuchtigkeit   # zweiter Wert (andere Entität …)
 *   - entity: climate.wohnzimmer
 *     attribute: current_temperature                  # … oder Attribute derselben Entität
 *     value2_attribute: current_humidity
 *     secondary_info: none                            # last-changed | last-updated | state | none
 */

import { VERSION, ICONS, HEADER_HTML, MoonCardBase, MoonEditorBase, cssColor } from "./ha-moon-common.js";

const DEFAULTS = {
  color: "orange",
  show_toggle: true,
  secondary_info: "last-changed",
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

  // Jede Zeile ist genau eine Rasterzeile (56px + 8px Abstand) – die Karte fluchtet mit Kacheln
  getCardSize() {
    return Math.max(1, this._rows.length + (this._showHead ? 1 : 0));
  }

  getGridOptions() {
    return { columns: 6, rows: this.getCardSize(), min_columns: 3, min_rows: 1 };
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
    const m = String(text).match(/^(-?[\d'’.,\s]+)\s*(\D{1,6})$/);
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
            <div class="r-info"><div class="r-name"></div><div class="r-sec"></div></div>
            <div class="r-end"></div>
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
      el.style.setProperty("--row-color", r.color ? cssColor(r.color) : "var(--moon-color)");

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
      const mode = r.secondary_info || this._config.secondary_info;
      let sec = "";
      if (unavailable) sec = t.unavailable;
      else if (mode === "last-changed") sec = this._relTime(st.last_changed);
      else if (mode === "last-updated") sec = this._relTime(st.last_updated);
      else if (mode === "state") sec = this._stateText(st);
      else if (mode === "entity-id") sec = r.entity;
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
        const st2 = r.value2_entity ? h.states[r.value2_entity] : r.value2_attribute ? st : null;
        const v2 = st2 ? (r.value2_attribute ? this._attrText(st2, r.value2_attribute) : this._stateText(st2)) : "";
        html = `<span class="val">${this._valueHtml(v1)}</span>`;
        if (v2) {
          html += `<span class="sep"></span><span class="val v2">${
            r.value2_icon ? `<ha-icon icon="${esc(r.value2_icon)}"></ha-icon>` : ""
          }${this._valueHtml(v2)}</span>`;
        }
      }
      if (end.dataset.sig !== html) {
        end.dataset.sig = html;
        end.innerHTML = html;
      }
      // Text-Zustände (z.B. „Offen“) in der Farbe, Messwerte nicht
      end.classList.toggle("text-active", active && !toggle && !r.attribute && !/^-?[\d]/.test(st?.state ?? ""));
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
  /* Jede Zeile = eine Rasterzeile: 56px hoch, 8px Abstand mit Trennlinie */
  ha-card { padding-bottom: 0; }
  ha-card.no-head .header { display: none; }
  .rows { display: flex; flex-direction: column; gap: 8px; }
  ha-card:not(.no-head) .rows { margin-top: 8px; }
  .row {
    position: relative; height: 56px; display: flex; align-items: center; gap: 10px; min-width: 0;
    cursor: pointer; border-radius: 10px; outline: none; -webkit-tap-highlight-color: transparent;
  }
  .row + .row::before {
    content: ""; position: absolute; top: -4.5px; left: 46px; right: 0; height: 1px;
    background: var(--divider-color, rgba(0,0,0,.12));
  }
  .row:focus-visible { box-shadow: 0 0 0 2px var(--primary-color); }
  .r-icon {
    width: 36px; height: 36px; flex: none; display: flex; align-items: center; justify-content: center;
    border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    --mdc-icon-size: 22px; color: var(--secondary-text-color);
    background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    transition: background .2s, color .2s;
  }
  .r-icon ha-icon, .r-icon ha-state-icon { display: flex; }
  .row.active .r-icon { color: var(--row-color); background: color-mix(in srgb, var(--row-color) 18%, transparent); }
  @media (hover: hover) { .row:hover .r-icon { filter: brightness(.96); } }
  .r-info { flex: 1; min-width: 0; }
  .r-name {
    font-size: var(--ha-tile-info-primary-font-size, var(--ha-font-size-m, 14px));
    font-weight: var(--ha-font-weight-medium, 500); line-height: 1.4; color: var(--primary-text-color);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .r-sec {
    font-size: var(--ha-font-size-s, 12px); line-height: 1.3; color: var(--secondary-text-color);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .r-sec[hidden] { display: none; }
  .r-end { flex: none; display: flex; align-items: center; gap: 10px; max-width: 55%; }
  .val {
    display: flex; align-items: center; gap: 4px; white-space: nowrap;
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500);
    color: var(--primary-text-color); font-variant-numeric: tabular-nums;
  }
  .val .unit { font-weight: var(--ha-font-weight-normal, 400); color: var(--secondary-text-color); }
  .val ha-icon { --mdc-icon-size: 16px; display: flex; color: var(--secondary-text-color); }
  .sep { width: 1px; height: 18px; background: var(--divider-color, rgba(0,0,0,.12)); }
  .r-end.text-active .val:first-child { color: var(--row-color); }
  .chev { --mdc-icon-size: 20px; display: flex; color: var(--secondary-text-color); }
  .row.unavailable { opacity: .5; }

  /* Schalter wie in HA */
  .tg {
    position: relative; width: 36px; height: 20px; flex: none; border: none; padding: 0; margin: 0 2px; cursor: pointer;
    border-radius: 10px; background: color-mix(in srgb, var(--primary-text-color) 22%, transparent);
    transition: background .2s;
  }
  .tg span {
    position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%;
    background: var(--card-background-color, #fff); box-shadow: 0 1px 2px rgba(0,0,0,.25);
    transition: transform .2s;
  }
  .tg.on { background: var(--row-color); }
  .tg.on span { transform: translateX(16px); }
  .tg:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .empty { height: 56px; display: flex; align-items: center; color: var(--secondary-text-color); font-size: 14px; }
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
          color: "Farbe (leer = Kartenfarbe)",
          attribute: "Wert aus Attribut (leer = Zustand)",
          value2_entity: "Zweiter Wert: Entität",
          value2_attribute: "Zweiter Wert: Attribut",
          value2_icon: "Zweiter Wert: Icon",
          secondary_info: "Zweite Zeile",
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
            title: "Zweiter Wert (z.B. Feuchtigkeit)",
            icon: "mdi:numeric-2-box-outline",
            schema: [
              { name: "value2_entity", selector: { entity: {} } },
              { name: "value2_attribute", selector: { attribute: { entity_id: item.value2_entity || item.entity } } },
              { name: "value2_icon", selector: { icon: {} } },
            ],
          },
          ...(TOGGLE_DOMAINS.has(String(item.entity).split(".")[0]) ? [{ name: "show_toggle", selector: { boolean: {} } }] : []),
          { name: "tap_action", selector: { ui_action: { default_action: "more-info" } } },
          { name: "hold_action", selector: { ui_action: { default_action: "none" } } },
        ],
      },
    };
  }

  get _defaults() {
    return { color: DEFAULTS.color, show_toggle: true, secondary_info: "last-changed" };
  }

  get _labels() {
    return {
      title: "Titel (leer = ohne Kopfzeile)",
      subtitle: "Untertitel",
      icon: "Icon",
      color: "Farbe (aktive Entitäten)",
      show_toggle: "Schalter anzeigen (Licht, Schalter …)",
      secondary_info: "Zweite Zeile (Standard)",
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
  description: "Entitäten-Liste mit Schalter oder bis zu zwei Werten pro Zeile, ausgerichtet am Raster",
  preview: true,
});

console.info(`%c HA-MOON-ENTITIES-CARD %c v${VERSION} `, "background:#ff9800;color:#000", "");
