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
 * daily_count: 3
 * color: auto                    # auto = Farbe nach Wetterlage, sonst HA-Farbe
 */

import { VERSION, HEADER_HTML, MoonCardBase, MoonEditorBase, interactionsSchema, cssColor } from "./ha-moon-common.js";

const DEFAULTS = {
  color: "auto",
  header_values: ["apparent_temperature", "wind"],
  show_hourly: true,
  hourly_count: 6,
  show_daily: true,
  daily_count: 3,
  show_precipitation: true,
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

  /** Startgrösse aus typischen Höhen (Kopf 130px, Stunden 82px, Tag 50px), bis gemessen ist */
  getCardSize() {
    const c = this._config || {};
    const days = c.show_daily !== false ? Math.max(1, Math.min(10, Number(c.daily_count) || DEFAULTS.daily_count)) : 0;
    const h = 130 + (c.show_hourly !== false ? 82 : 0) + (days ? 8 + days * 50 : 0) + 12;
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

  /** Ein Wert der Kopfzeile, z.B. „Gefühlt 16°“ oder „Wind 12 km/h NW“ */
  _headerValue(key, st) {
    const a = st.attributes;
    const t = this._t;
    const first = (this._fc.hourly || this._fc.daily || a.forecast || [])[0] || {};
    let v = null;
    switch (key) {
      case "apparent_temperature": v = a.apparent_temperature != null ? this._deg(a.apparent_temperature) : null; break;
      case "dew_point": v = a.dew_point != null ? this._deg(a.dew_point) : null; break;
      case "wind": {
        const sp = this._num(a.wind_speed, a.wind_speed_unit, 0);
        const dir = this._compass(a.wind_bearing);
        v = sp ? `${sp}${dir ? ` ${dir}` : ""}` : null;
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
    return v == null ? null : `${t[key] || key} ${v}`;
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
      return new Intl.DateTimeFormat(this._locale, { weekday: "long" }).format(d);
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
      `${HEADER_HTML.replace('<div class="subtitle"></div>', '<div class="temp"></div><div class="subtitle"></div>')}
      <div class="hourly"></div>
      <div class="daily"></div>`
    );
    const root = this.shadowRoot;
    this._applyCommon();
    const card = root.querySelector("ha-card");
    const h = this._hass;
    const st = h?.states[c.entity];
    const titleEl = root.querySelector(".title");
    const tempEl = root.querySelector(".temp");
    const subEl = root.querySelector(".subtitle");
    const hourlyEl = root.querySelector(".hourly");
    const dailyEl = root.querySelector(".daily");
    if (!h) return;
    if (!st || st.state === "unavailable") {
      titleEl.textContent = c.title || (st ? this._entityName(t.default_title) : t.default_title);
      tempEl.textContent = "–";
      subEl.textContent = st ? t.unavailable : t.no_entity;
      hourlyEl.hidden = dailyEl.hidden = true;
      return;
    }
    const a = st.attributes;
    const cond = st.state;

    // Farbe nach Wetterlage, wenn keine eigene gewählt
    if (!c.color || c.color === "auto") {
      card.style.setProperty("--moon-color", cssColor(COND_COLOR[cond] || "blue-grey"));
    }

    // Kopf: Name · Wetterlage, grosse Temperatur, 2–3 gewählte Werte
    const name = c.title || this._entityName(t.default_title);
    const condText = (() => {
      try {
        return h.formatEntityState ? h.formatEntityState(st) : this._condText(cond);
      } catch (e) {
        return this._condText(cond);
      }
    })();
    titleEl.textContent = [name, condText].filter(Boolean).join(" · ");
    const tSt = c.temperature_entity ? h.states[c.temperature_entity] : null;
    const temp = tSt && Number.isFinite(parseFloat(tSt.state)) ? parseFloat(tSt.state) : Number(a.temperature);
    const unit = (tSt && tSt.attributes.unit_of_measurement) || a.temperature_unit || "°C";
    tempEl.innerHTML = Number.isFinite(temp)
      ? `${esc(this._fmt(temp, c.decimals ?? (Number.isInteger(temp) ? 0 : 1)))}<span class="unit">${esc(unit)}</span>`
      : "–";
    const keys = (Array.isArray(c.header_values) ? c.header_values : [c.header_values]).filter(Boolean).slice(0, MAX_HEADER_VALUES);
    const vals = keys.map((k) => this._headerValue(k, st)).filter(Boolean);
    subEl.textContent = vals.join(" · ");
    subEl.hidden = !vals.length;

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

    // Tage: Icon, Wochentag, Wetterlage (· Regenwahrscheinlichkeit), Höchst / Tiefst
    const dayList = this._fc.daily || (a.forecast && Number(a.supported_features) & FEAT_DAILY ? a.forecast : null) || (!this._fc.hourly ? a.forecast : null);
    const days = this._days(dayList).slice(0, Math.max(1, Math.min(10, Number(c.daily_count) || DEFAULTS.daily_count)));
    const showDaily = c.show_daily !== false && days.length;
    dailyEl.hidden = !showDaily;
    if (showDaily) {
      const html = days
        .map((d) => {
          const sec = [this._condText(d.cond)];
          if (c.show_precipitation !== false && d.pp >= 20) sec.push(`${this._fmt(Math.round(d.pp), 0)} %`);
          return `<div class="d-row" style="--row-color:${cssColor(COND_COLOR[d.cond] || "blue-grey")}">
            <div class="d-icon"><ha-icon icon="${this._icon(d.cond, false)}"></ha-icon></div>
            <div class="d-main">
              <div class="d-line1"><span class="d-name">${esc(this._dayLabel(d.date))}</span><span class="d-temp">${esc(this._deg(d.hi))}<span class="lo">&nbsp;/ ${esc(this._deg(d.lo))}</span></span></div>
              <div class="d-sec">${esc(sec.join(" · "))}</div>
            </div>
          </div>`;
        })
        .join("");
      if (dailyEl.dataset.sig !== html) {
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
    if (wrap && wrap.dataset.icon !== icon) {
      wrap.dataset.icon = icon;
      wrap.innerHTML = `<ha-icon icon="${esc(icon)}"></ha-icon>`;
    }
  }
}

const STYLE = `
  /* Kopf wie im Moon-Stil, aber mit grosser Temperatur: Icon rechts */
  .header { height: auto; align-items: flex-start; padding-top: 14px; margin: 0; }
  .header .icon-wrap { order: 2; width: 56px; height: 56px; --mdc-icon-size: 30px; }
  .header .title {
    font-size: var(--ha-font-size-xs, 11px); text-transform: uppercase; letter-spacing: 0.08em;
    color: var(--secondary-text-color); line-height: 1.4;
  }
  .temp {
    font-size: 44px; font-weight: var(--ha-font-weight-medium, 500); line-height: 1.1; letter-spacing: -0.02em;
    color: var(--primary-text-color); font-variant-numeric: tabular-nums; margin: 2px 0 4px;
  }
  .temp .unit { font-size: 16px; letter-spacing: 0; margin-left: 6px; vertical-align: 22px; }
  .header .subtitle { color: var(--secondary-text-color); white-space: normal; }
  .header .subtitle[hidden] { display: none; }

  /* Stundenleiste: gleicher Hintergrund wie die Zusammenfassung der anderen Karten */
  .hourly {
    display: flex; margin-top: 12px; padding: 10px 4px; border-radius: var(--ha-card-border-radius, 12px);
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
  }
  .hourly[hidden], .daily[hidden] { display: none; }
  .h-cell { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 4px; }
  .h-label { font-size: var(--ha-font-size-s, 12px); color: var(--secondary-text-color); white-space: nowrap; }
  .h-cell ha-icon { --mdc-icon-size: 22px; display: flex; color: var(--secondary-text-color); }
  .h-cell:first-child ha-icon { color: var(--moon-color); }
  .h-temp { font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-bold, 600); font-variant-numeric: tabular-nums; }

  /* Tage wie die Zeilen der Entitäten- und Geräte-Karte */
  /* Übriger Platz der Rasterzelle verteilt sich auf die Tage – kein Leerraum unten */
  .daily { display: flex; flex-direction: column; gap: 2px; margin-top: 8px; flex: 1 0 auto; }
  .d-row {
    flex: 1 0 auto; display: flex; align-items: center; gap: 12px; padding: 6px 4px; margin: 0 -4px; min-width: 0;
    border-radius: var(--ha-border-radius-md, 10px);
  }
  .d-icon {
    width: 36px; height: 36px; flex: none; display: flex; align-items: center; justify-content: center;
    border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    --mdc-icon-size: 20px; color: var(--row-color);
    background: color-mix(in srgb, var(--row-color) 20%, transparent);
  }
  .d-icon ha-icon {
    display: flex; align-items: center; justify-content: center; flex: none;
    width: var(--mdc-icon-size); height: var(--mdc-icon-size); line-height: 0;
  }
  .d-main { flex: 1; min-width: 0; }
  .d-line1 { display: flex; align-items: baseline; gap: 8px; }
  .d-name {
    flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500); color: var(--primary-text-color);
  }
  .d-sec {
    font-size: var(--ha-font-size-s, 12px); line-height: 1.3; color: var(--secondary-text-color);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .d-temp {
    flex: none; white-space: nowrap; font-variant-numeric: tabular-nums;
    font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-bold, 600); color: var(--primary-text-color);
  }
  .d-temp .lo { color: var(--secondary-text-color); font-weight: var(--ha-font-weight-normal, 400); }
  ha-card > .daily:last-child { margin-bottom: -6px; }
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
      header_values: "Werte im Kopf (bis zu 3)",
      temperature_entity: "Eigene Temperatur (optional)",
      icon: "Icon (leer = nach Wetterlage)",
      color: "Farbe (Automatisch = nach Wetterlage)",
      decimals: "Nachkommastellen der Temperatur",
      show_hourly: "Stundenleiste anzeigen",
      hourly_count: "Anzahl Stunden (inkl. Jetzt)",
      show_daily: "Tagesvorhersage anzeigen",
      daily_count: "Anzahl Tage",
      show_precipitation: "Regenwahrscheinlichkeit bei den Tagen",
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
            ],
          },
        ],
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
