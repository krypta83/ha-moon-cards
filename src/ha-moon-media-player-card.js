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

import { VERSION, MoonCardBase, MoonEditorBase, interactionsSchema, cssColor } from "./ha-moon-common.js";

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
