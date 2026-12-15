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

import { VERSION, HEADER_HTML, MoonCardBase, MoonEditorBase, interactionsSchema, summaryColorSchema, cssColor } from "./ha-moon-common.js";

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
