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

import { VERSION, HOLD_MS, HEADER_HTML, MoonCardBase, MoonEditorBase, interactionsSchema, cssColor } from "./ha-moon-common.js";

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
