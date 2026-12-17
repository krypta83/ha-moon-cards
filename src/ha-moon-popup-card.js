/**
 * HA Moon Popup Card
 * Karten in einem nativen Home-Assistant-Popup (ha-adaptive-dialog: Dialog auf dem Desktop,
 * Bottom-Sheet auf dem Handy) – im gleichen Raster wie eine Section des Dashboards,
 * mit den gleichen Layout-Optionen pro Karte (grid_options, Sichtbarkeit).
 *
 * type: custom:ha-moon-popup-card
 * popup_id: wohnzimmer          # öffnet bei #wohnzimmer in der Adresse
 * title: Wohnzimmer
 * subtitle: 3 Lichter an         # optional
 * column_span: 1                # Breite in Sections (1–4), wie „Breite“ einer Section
 * cards:
 *   - type: tile
 *     entity: light.wohnzimmer
 *
 * Öffnen – von jeder Karte, jedem Button oder Badge aus:
 *   tap_action:
 *     action: navigate
 *     navigation_path: "#wohnzimmer"
 * oder
 *   tap_action:
 *     action: fire-dom-event
 *     moon_popup: wohnzimmer
 *
 * Im Dashboard ist die Karte unsichtbar, nur im Bearbeiten-Modus erscheint ein Platzhalter.
 */
import { VERSION, BASE_STYLE, HEADER_HTML, MoonEditorBase, cssColor } from "./ha-moon-common.js";

const DIALOG_TAG = "ha-moon-popup-dialog";
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const hashId = () => decodeURIComponent((location.hash || "").slice(1));
const isEditMode = () => new URLSearchParams(location.search).get("edit") === "1";

/* ---------------- Steuerung: Adresse ↔ Popup ---------------- */

// Alle Popup-Karten der aktuellen Ansicht (bleiben verbunden, auch wenn unsichtbar)
const POPUPS = new Map();
let openId = null;
let openedInApp = false; // Popup per Klick in der App geöffnet → Schliessen = Zurück
// Seite ohne Hash schon gesehen? Nur dann führt „Zurück“ beim Schliessen auf das Dashboard
let hashlessPath = location.hash ? null : location.pathname;

function haRoot() {
  return document.querySelector("home-assistant") || document.body;
}

/** Adresse prüfen: passender Hash öffnet, fehlender Hash schliesst */
function syncHash() {
  const id = hashId();
  if (id && POPUPS.has(id)) {
    if (openId !== id) openPopup(id);
  } else if (openId && id !== openId) {
    openedInApp = false;
    closePopup();
  }
  if (!id) hashlessPath = location.pathname;
}

function openPopup(id) {
  const card = POPUPS.get(id);
  if (!card) return;
  openId = id;
  const c = card._config;
  haRoot().dispatchEvent(
    new CustomEvent("show-dialog", {
      bubbles: true,
      composed: true,
      detail: {
        dialogTag: DIALOG_TAG,
        dialogImport: () => Promise.resolve(),
        // Verlauf führt die Adresse (#id) selbst: Zurück entfernt den Hash und schliesst
        addHistory: false,
        dialogParams: { id, config: c, hass: card._hass },
      },
    })
  );
  // Testseiten ohne HA-Dialog-Manager
  if (!customElements.get("home-assistant") && !document.querySelector(DIALOG_TAG)) {
    const d = document.createElement(DIALOG_TAG);
    document.body.append(d);
    d.showDialog({ id, config: c, hass: card._hass });
  }
}

function closePopup() {
  openId = null;
  document.querySelector("home-assistant")?.shadowRoot?.querySelector(DIALOG_TAG)?.closeDialog();
  document.querySelector(`body > ${DIALOG_TAG}`)?.closeDialog();
}

/** Vom Dialog gemeldet: vom Benutzer geschlossen (X, Hintergrund, Esc) → Hash entfernen */
function popupClosed(id) {
  if (openId !== id) return;
  openId = null;
  const back = openedInApp;
  openedInApp = false;
  if (hashId() !== id) return;
  if (back) history.back();
  else {
    history.replaceState(history.state, "", location.pathname + location.search);
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: true } }));
  }
}

/** Popup per Aktion öffnen (fire-dom-event): Hash setzen wie beim Navigieren */
function navigateToPopup(id) {
  if (!id) return;
  openedInApp = true;
  history.pushState(history.state, "", `${location.pathname}${location.search}#${encodeURIComponent(id)}`);
  window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
}

if (!window.__moonPopupWired) {
  window.__moonPopupWired = true;
  // HA feuert location-changed bei „navigate“; Zurück/Vor löst popstate aus
  window.addEventListener("location-changed", () => {
    if (hashId() && !openId) openedInApp = location.pathname === hashlessPath;
    syncHash();
  });
  window.addEventListener("popstate", syncHash);
  window.addEventListener("hashchange", syncHash);
  window.addEventListener("ll-custom", (ev) => {
    const id = ev.detail?.moon_popup;
    if (id) navigateToPopup(String(id).replace(/^#/, ""));
  });
}

/* ---------------- Dialog ---------------- */

const GRID_STYLE = `
  :host { display: contents; }
  /* Raster wie hui-grid-section: 12 Spalten je Section, Zeilen 56px, Abstand 8px */
  .grid {
    --row-gap: var(--ha-section-grid-row-gap, 8px);
    --column-gap: var(--ha-section-grid-column-gap, 8px);
    --row-height: var(--ha-section-grid-row-height, 56px);
    --grid-column-count: calc(12 * var(--column-span, 1));
    display: grid; grid-template-columns: repeat(var(--grid-column-count), minmax(0, 1fr));
    grid-auto-rows: auto; row-gap: var(--row-gap); column-gap: var(--column-gap);
  }
  .cell {
    position: relative; border-radius: var(--ha-card-border-radius, 12px);
    grid-row: span var(--row-size, 1); grid-column: span min(var(--column-size, 12), var(--grid-column-count));
  }
  .cell.fit-rows { height: calc(var(--row-size, 1) * (var(--row-height) + var(--row-gap)) - var(--row-gap)); }
  .cell.full-width { grid-column: 1 / -1; }
  .cell.hidden { display: none; }
  .cell > * { display: block; height: 100%; }
  .cell:not(.fit-rows) > * { height: auto; }
  .empty { padding: 24px 0; text-align: center; color: var(--secondary-text-color); }

  /* Wie der Mehr-Info-Dialog von HA (haStyleDialogFixedTop): oben fixiert, springt nicht bei Inhaltsänderungen;
     auf dem Handy Bottom-Sheet fast in voller Höhe */
  ha-adaptive-dialog, ha-dialog {
    --vertical-align-dialog: flex-start;
    --dialog-surface-margin-top: var(--ha-space-10, 40px);
    --ha-dialog-max-height: calc(100vh - var(--dialog-surface-margin-top) - var(--ha-space-2, 8px) - var(--safe-area-inset-y, 0px));
    --mdc-dialog-max-height: var(--ha-dialog-max-height);
    --ha-bottom-sheet-height: calc(100vh - max(var(--safe-area-inset-top, 0px), 48px));
    --ha-bottom-sheet-max-height: var(--ha-bottom-sheet-height);
  }
  @supports (height: 1dvh) {
    ha-adaptive-dialog, ha-dialog {
      --ha-dialog-max-height: calc(100dvh - var(--dialog-surface-margin-top) - var(--ha-space-2, 8px) - var(--safe-area-inset-y, 0px));
      --ha-bottom-sheet-height: calc(100dvh - max(var(--safe-area-inset-top, 0px), 48px));
    }
  }

  /* Ersatz ohne HA (Testseiten) */
  dialog.fallback {
    border: none; border-radius: 24px; padding: 0; width: min(var(--w, 580px), 95vw);
    margin: 40px auto auto; max-height: calc(100dvh - 48px);
    background: var(--card-background-color, #fff); color: var(--primary-text-color); box-shadow: 0 12px 48px rgba(0,0,0,.25);
  }
  dialog.fallback::backdrop { background: rgba(0, 0, 0, .32); }
  .fb-head { display: flex; align-items: center; gap: 12px; padding: 16px 16px 8px 24px; }
  .fb-title { flex: 1; font-size: 22px; } .fb-sub { font-size: 14px; color: var(--secondary-text-color); }
  .fb-close { border: none; background: none; font-size: 22px; cursor: pointer; color: inherit; width: 40px; height: 40px; border-radius: 50%; }
  .fb-body { padding: 8px 24px 24px; overflow: auto; }
`;

const WIDTH_BY_SPAN = { 1: "medium", 2: "large", 3: "full", 4: "full" };

class HaMoonPopupDialog extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._cards = [];
  }

  set hass(hass) {
    this._hass = hass;
    for (const { el } of this._cards) el.hass = hass;
  }

  /** Vom HA-Dialog-Manager aufgerufen */
  showDialog(params) {
    this._params = params;
    if (params.hass && !this._hass) this._hass = params.hass;
    this._render();
  }

  closeDialog() {
    const d = this.shadowRoot.querySelector("ha-adaptive-dialog, ha-dialog");
    if (d) d.open = false;
    else this.shadowRoot.querySelector("dialog")?.close();
    return true;
  }

  _closed() {
    if (!this._params) return;
    const id = this._params.id;
    for (const { el } of this._cards) el.remove();
    this._cards = [];
    this.shadowRoot.innerHTML = "";
    this._params = null;
    this.dispatchEvent(new CustomEvent("dialog-closed", { bubbles: true, composed: true, detail: { dialog: DIALOG_TAG } }));
    popupClosed(id);
    if (this.parentElement === document.body) this.remove();
  }

  _render() {
    const c = this._params.config;
    const span = Math.max(1, Math.min(4, Number(c.column_span) || 1));
    const width = c.width && c.width !== "auto" ? c.width : WIDTH_BY_SPAN[span];
    const native = customElements.get("ha-adaptive-dialog") ? "ha-adaptive-dialog" : customElements.get("ha-dialog") ? "ha-dialog" : null;

    this.shadowRoot.innerHTML = `<style>${GRID_STYLE}</style>`;
    const grid = document.createElement("div");
    grid.className = "grid";
    grid.style.setProperty("--column-span", span);
    this._buildCards(grid, c.cards || []);

    let dlg;
    if (native) {
      dlg = document.createElement(native);
      dlg.setAttribute("width", width);
      if (c.title) dlg.headerTitle = c.title;
      if (c.subtitle) dlg.headerSubtitle = c.subtitle;
      if (!c.title) dlg.setAttribute("without-header", "");
      dlg.append(grid);
      dlg.addEventListener("closed", (ev) => {
        if (ev.target === dlg) this._closed();
      });
      this.shadowRoot.append(dlg);
      dlg.open = true;
    } else {
      dlg = document.createElement("dialog");
      dlg.className = "fallback";
      dlg.style.setProperty("--w", { small: "320px", medium: "580px", large: "1024px", full: "95vw" }[width] || "580px");
      dlg.innerHTML = `<div class="fb-head"><div class="fb-title">${esc(c.title)}<div class="fb-sub">${esc(c.subtitle)}</div></div>
        <button class="fb-close" aria-label="Schliessen">✕</button></div><div class="fb-body"></div>`;
      dlg.querySelector(".fb-body").append(grid);
      dlg.querySelector(".fb-close").addEventListener("click", () => dlg.close());
      dlg.addEventListener("click", (ev) => ev.target === dlg && dlg.close());
      dlg.addEventListener("close", () => this._closed());
      this.shadowRoot.append(dlg);
      dlg.showModal();
    }
  }

  /** Karten wie hui-section: hui-card übernimmt Laden, Sichtbarkeit und grid_options */
  _buildCards(grid, configs) {
    this._cards = [];
    if (!configs.length) {
      grid.innerHTML = `<div class="empty">Keine Karten</div>`;
      return;
    }
    const useHui = !!customElements.get("hui-card");
    for (const cfg of configs) {
      const cell = document.createElement("div");
      cell.className = "cell";
      let el;
      if (useHui) {
        el = document.createElement("hui-card");
        el.hass = this._hass;
        el.preview = false;
        el.config = cfg;
        el.load();
      } else {
        el = this._fallbackCard(cfg);
      }
      el.layout = "grid";
      cell.append(el);
      grid.append(cell);
      const item = { cell, el, cfg };
      this._cards.push(item);
      const update = () => this._size(item);
      el.addEventListener("card-updated", (ev) => {
        ev.stopPropagation();
        requestAnimationFrame(update);
      });
      el.addEventListener("card-visibility-changed", update);
      update();
    }
  }

  /** Ohne HA (Testseite): Karte direkt erzeugen, Raster-Optionen aus Karte + Konfiguration */
  _fallbackCard(cfg) {
    const tag = String(cfg.type || "").replace(/^custom:/, "");
    let el;
    try {
      el = document.createElement(customElements.get(tag) ? tag : "div");
      if (el.setConfig) el.setConfig(cfg);
      else el.textContent = `Karte „${cfg.type}“`;
    } catch (e) {
      el = document.createElement("div");
      el.textContent = e.message;
    }
    el.hass = this._hass;
    el.getGridOptionsMerged = () => ({ ...(el.getGridOptions?.() || {}), ...(cfg.grid_options || {}) });
    return el;
  }

  /** Grösse der Zelle wie computeCardGridSize von HA */
  _size({ cell, el }) {
    const o = (el.getGridOptionsMerged ? el.getGridOptionsMerged() : el.getGridOptions?.()) || {};
    const clamp = (v, min, max) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
    const rows = typeof (o.rows ?? "auto") === "number" ? clamp(o.rows, o.min_rows, o.max_rows) : null;
    const cols = o.columns ?? 12;
    const colN = typeof cols === "number" ? clamp(cols, o.min_columns, o.max_columns) : cols;
    cell.classList.toggle("fit-rows", rows != null);
    cell.classList.toggle("full-width", colN === "full");
    cell.classList.toggle("hidden", !!el.hidden);
    if (rows != null) cell.style.setProperty("--row-size", rows);
    else cell.style.removeProperty("--row-size");
    if (typeof colN === "number") cell.style.setProperty("--column-size", colN);
  }
}

/* ---------------- Karte (unsichtbar, im Bearbeiten-Modus Platzhalter) ---------------- */

const CARD_STYLE = `
  ha-card { cursor: pointer; }
  .header-end { flex: none; }
  .open-btn {
    border: none; cursor: pointer; padding: 6px 12px; border-radius: var(--ha-border-radius-pill, 9999px);
    font: inherit; font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-medium, 500);
    color: var(--moon-color); background: color-mix(in srgb, var(--moon-color) 18%, transparent);
  }
  .icon-wrap ha-icon { display: flex; }
`;

class HaMoonPopupCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    // Bleibt verbunden, auch wenn HA die Karte ausblendet – sonst hört sie den Hash nicht
    this.connectedWhileHidden = true;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-popup-card-editor");
  }

  static getStubConfig() {
    return { popup_id: "popup", title: "Popup", cards: [] };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    if (!config.popup_id) throw new Error("popup_id fehlt (z.B. wohnzimmer – geöffnet mit #wohnzimmer)");
    const old = this._config?.popup_id;
    this._config = { ...config, popup_id: String(config.popup_id).replace(/^#/, "") };
    if (old && old !== this._config.popup_id && POPUPS.get(old) === this) POPUPS.delete(old);
    if (this.isConnected) this._register();
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (openId === this._config?.popup_id) {
      const d = document.querySelector("home-assistant")?.shadowRoot?.querySelector(DIALOG_TAG) || document.querySelector(DIALOG_TAG);
      if (d && !customElements.get("home-assistant")) d.hass = hass;
    }
  }

  set preview(v) {
    this._preview = v;
    this._visibility();
  }
  get preview() {
    return this._preview;
  }

  /** Unsichtbar ausser im Bearbeiten-Modus und in der Vorschau des Editors */
  get hidden() {
    return !this._preview && !isEditMode();
  }
  set hidden(v) {}

  connectedCallback() {
    this._register();
    this._onLoc = () => this._visibility();
    window.addEventListener("location-changed", this._onLoc);
    window.addEventListener("popstate", this._onLoc);
    this._render();
    // Direkt mit #id geladen: öffnen, sobald HA bereit ist
    if (hashId() === this._config?.popup_id && !openId) setTimeout(syncHash, 300);
  }

  disconnectedCallback() {
    if (POPUPS.get(this._config?.popup_id) === this) POPUPS.delete(this._config.popup_id);
    window.removeEventListener("location-changed", this._onLoc);
    window.removeEventListener("popstate", this._onLoc);
  }

  _register() {
    if (this._config?.popup_id) POPUPS.set(this._config.popup_id, this);
  }

  _visibility() {
    const hidden = this.hidden;
    if (this._wasHidden === hidden) return;
    this._wasHidden = hidden;
    this.dispatchEvent(new CustomEvent("card-visibility-changed", { bubbles: true, composed: true, detail: { value: !hidden } }));
  }

  getCardSize() {
    return 1;
  }

  getGridOptions() {
    return { columns: 6, rows: 1, min_columns: 3, min_rows: 1 };
  }

  _render() {
    if (!this._config) return;
    const c = this._config;
    if (!this.shadowRoot.querySelector("ha-card")) {
      this.shadowRoot.innerHTML = `<style>${BASE_STYLE}${CARD_STYLE}</style><ha-card>${HEADER_HTML}</ha-card>`;
      this.shadowRoot.querySelector("ha-card").addEventListener("click", () => navigateToPopup(this._config.popup_id));
    }
    const card = this.shadowRoot.querySelector("ha-card");
    card.style.setProperty("--moon-color", cssColor(c.color || "blue-grey"));
    this.shadowRoot.querySelector(".icon-wrap").innerHTML = `<ha-icon icon="${esc(c.icon || "mdi:dock-window")}"></ha-icon>`;
    this.shadowRoot.querySelector(".title").textContent = c.title || "Popup";
    const n = (c.cards || []).length;
    this.shadowRoot.querySelector(".subtitle").textContent = `#${c.popup_id} · ${n} ${n === 1 ? "Karte" : "Karten"}`;
    this.shadowRoot.querySelector(".header-end").innerHTML = `<button class="open-btn">Öffnen</button>`;
    this._visibility();
  }
}

/* ---------------- Editor ---------------- */

class HaMoonPopupCardEditor extends MoonEditorBase {
  get _labels() {
    return {
      popup_id: "Popup-ID (öffnen mit #ID)",
      title: "Titel",
      subtitle: "Untertitel",
      icon: "Icon (Platzhalter im Bearbeiten-Modus)",
      color: "Farbe (Platzhalter)",
      column_span: "Breite in Sections",
      width: "Breite des Popups",
    };
  }

  get _helpers() {
    const id = this._config?.popup_id || "id";
    return {
      popup_id: `Öffnen von jeder Karte aus: Aktion „Navigieren“ zu #${id}`,
      column_span: "Wie die Breite einer Section: 1 = 12 Spalten, 2 = 24 Spalten …",
    };
  }

  _schema() {
    return [
      { name: "popup_id", required: true, selector: { text: {} } },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "title", selector: { text: {} } },
          { name: "subtitle", selector: { text: {} } },
          { name: "column_span", selector: { number: { min: 1, max: 4, step: 1, mode: "slider" } } },
          {
            name: "width",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "auto", label: "Automatisch (nach Breite in Sections)" },
                  { value: "small", label: "Schmal" },
                  { value: "medium", label: "Mittel" },
                  { value: "large", label: "Breit" },
                  { value: "full", label: "Ganze Breite" },
                ],
              },
            },
          },
          { name: "icon", selector: { icon: {} } },
          { name: "color", selector: { ui_color: { default_color: "blue-grey" } } },
        ],
      },
    ];
  }

  set lovelace(v) {
    this._lovelace = v;
    if (this._stack) this._stack.lovelace = v;
  }

  _update() {
    if (!this._config || !this._hass) return;
    if (!this._form) {
      this.innerHTML = "";
      this._form = this._makeForm((v) => this._commit({ ...this._config, ...v, cards: this._config.cards || [] }));
      const note = document.createElement("div");
      note.style.cssText = "margin:20px 0 8px;font-weight:500";
      note.textContent = "Karten im Popup";
      this._stackHost = document.createElement("div");
      this.append(this._form, note, this._stackHost);
      this._loadStackEditor();
    }
    const { cards, type, ...rest } = this._config;
    this._form.hass = this._hass;
    this._form.schema = this._schema();
    this._form.data = { width: "auto", column_span: 1, ...rest };
    if (this._stack) {
      this._stack.hass = this._hass;
      this._stack.lovelace = this._lovelace;
      this._stack.setConfig({ type: "vertical-stack", cards: this._config.cards || [] });
    }
  }

  /** Karten-Editor von HA (wie beim Stapel): Karten hinzufügen, bearbeiten, verschieben */
  async _loadStackEditor() {
    try {
      let cls = customElements.get("hui-vertical-stack-card");
      if (!cls && window.loadCardHelpers) {
        const helpers = await window.loadCardHelpers();
        await helpers.createCardElement({ type: "vertical-stack", cards: [] });
        cls = customElements.get("hui-vertical-stack-card");
      }
      if (!cls?.getConfigElement) throw new Error("Stapel-Editor nicht verfügbar");
      const ed = await cls.getConfigElement();
      ed.hass = this._hass;
      ed.lovelace = this._lovelace;
      ed.setConfig({ type: "vertical-stack", cards: this._config.cards || [] });
      ed.addEventListener("config-changed", (ev) => {
        ev.stopPropagation();
        const cards = ev.detail?.config?.cards || [];
        this._commit({ ...this._config, cards });
      });
      this._stack = ed;
      this._stackHost.append(ed);
    } catch (e) {
      this._stackHost.innerHTML = `<div style="color:var(--secondary-text-color)">Karten bitte im YAML-Modus unter <code>cards:</code> eintragen.</div>`;
    }
  }
}

customElements.define(DIALOG_TAG, HaMoonPopupDialog);
customElements.define("ha-moon-popup-card", HaMoonPopupCard);
customElements.define("ha-moon-popup-card-editor", HaMoonPopupCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-popup-card",
  name: "Moon Popup",
  description: "Karten in einem nativen Popup, im gleichen Raster wie das Dashboard – geöffnet mit #ID",
  preview: false,
});

console.info(`%c HA-MOON-POPUP-CARD %c v${VERSION} `, "background:#607d8b;color:#fff", "");
