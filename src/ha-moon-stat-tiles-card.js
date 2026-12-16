/**
 * HA Moon Stat Tiles Card
 * Kennzahlen als Kacheln im Moon-Stil: Kopf mit Icon, Titel und optionalem Badge rechts,
 * darunter Kacheln (Icon, Bezeichnung, Wert) im Raster. Kachelfarbe global und pro Kachel wählbar.
 *
 * type: custom:ha-moon-stat-tiles-card
 * entity: sensor.pv_leistung          # optional – Icon und Klick im Kopf
 * title: Gesamtkapazität
 * subtitle: 18 Module · 5.4 kWp
 * badge_entity: sensor.pv_health      # optional – Badge rechts im Kopf
 * badge_name: Health
 * columns: 2
 * summary_color: amber                # Farbe aller Kacheln (leer = neutral), summary_color_custom, summary_opacity
 * tiles:
 *   - entity: sensor.pv_leistung
 *     name: Solarleistung
 *     icon: mdi:white-balance-sunny
 *     color: amber                    # eigene Farbe dieser Kachel (hervorgehoben)
 *   - entity: sensor.regen_jahr
 *     bars: 12m                       # Mini-Balken: 24h | 7d | 30d | 12m (aus der HA-Statistik)
 *     bars_stat: auto                 # auto (Summen: Änderung je Abschnitt, sonst Durchschnitt) | change | mean | max | min
 *   - entity: climate.wohnzimmer
 *     attribute: current_temperature  # Wert aus einem Attribut
 */

import {
  VERSION, HEADER_HTML, MoonCardBase, MoonEditorBase, interactionsSchema, summaryColorSchema, cssColor, startOfDay, toMs,
} from "./ha-moon-common.js";

// Mini-Balken: Zeitraum → Statistik-Periode und Anzahl Balken
const BARS = {
  "24h": { period: "hour", n: 24 },
  "7d": { period: "day", n: 7 },
  "30d": { period: "day", n: 30 },
  "12m": { period: "month", n: 12 },
};
const BAR_STATS = ["change", "mean", "max", "min"];
const REFRESH_MS = 10 * 60 * 1000;

const DEFAULTS = {
  color: "amber",
  columns: 2,
};

const STRINGS = {
  de: { default_title: "Kennzahlen", unavailable: "Nicht verfügbar", no_tiles: "Keine Kacheln gewählt" },
  en: { default_title: "Statistics", unavailable: "Unavailable", no_tiles: "No tiles selected" },
};

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const tileOf = (e) => (typeof e === "string" ? { entity: e } : e || {});

class HaMoonStatTilesCard extends MoonCardBase {
  /** Ripple auf der einzelnen Kachel, nicht auf der ganzen Karte */
  get _rippleHit() {
    return ".tile";
  }

  constructor() {
    super();
    this._sizeByContent = true;
    this._compactBelow = 300;
    this._bars = {}; // Index der Kachel → { vals, starts }
  }

  connectedCallback() {
    super.connectedCallback();
    this._timer = setInterval(() => this._fetchBars(), REFRESH_MS);
    this._fetchBars();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._timer);
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _tiles() {
    return (this._config?.tiles || []).map(tileOf).filter((r) => r.entity);
  }
  get _showHead() {
    const c = this._config || {};
    return !!(c.title || c.entity || c.badge_entity) || c.show_head === true;
  }
  get _columns() {
    return Math.max(1, Math.min(6, Number(this._config?.columns) || DEFAULTS.columns));
  }

  static getConfigElement() {
    return document.createElement("ha-moon-stat-tiles-card-editor");
  }

  static getStubConfig(hass) {
    const ids = Object.keys(hass?.states || {}).filter((id) => id.startsWith("sensor.")).slice(0, 4);
    return { title: "Kennzahlen", tiles: ids.map((entity) => ({ entity })) };
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    if (config.tiles && !Array.isArray(config.tiles)) throw new Error("tiles muss eine Liste sein");
    this._config = { ...DEFAULTS, ...config };
    this._tileSig = null;
    const barSig = JSON.stringify(this._tiles.map((r) => [r.entity, r.bars, r.bars_stat]));
    if (barSig !== this._barSig) {
      this._barSig = barSig;
      this._bars = {};
      this._barsFetched = false;
    }
    this._render();
    this._fetchBars();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!old || this._watched.some((e) => old.states[e] !== hass.states[e])) this._render();
    if (!this._barsFetched) this._fetchBars();
  }

  get _watched() {
    const c = this._config || {};
    return [c.entity, c.badge_entity, ...this._tiles.map((r) => r.entity)].filter(Boolean);
  }

  /** Startgrösse, bis gemessen ist: Kopf 56px, Kachelzeile 64px (mit Balken 122px) */
  getCardSize() {
    const rows = Math.ceil(Math.max(1, this._tiles.length) / this._columns);
    const rowH = this._tiles.some((r) => BARS[r.bars]) ? 122 : 64;
    return Math.max(2, Math.ceil(((this._showHead ? 68 : 4) + rows * rowH + (rows - 1) * 8 + 12 - 2) / 64));
  }

  /* ---------------- Mini-Balken (HA-Statistik) ---------------- */

  /** Abschnitte eines Zeitraums: Startzeiten der Balken (letzter = laufender Abschnitt) */
  _barStarts(key) {
    const { period, n } = BARS[key];
    const now = new Date();
    const out = [];
    for (let k = n - 1; k >= 0; k--) {
      let d;
      if (period === "hour") {
        d = new Date(now);
        d.setMinutes(0, 0, 0);
        d.setHours(d.getHours() - k);
      } else if (period === "day") {
        d = startOfDay(now);
        d.setDate(d.getDate() - k);
      } else {
        d = new Date(now.getFullYear(), now.getMonth() - k, 1);
      }
      out.push(d);
    }
    return out;
  }

  _barStat(r) {
    if (BAR_STATS.includes(r.bars_stat)) return r.bars_stat;
    const sc = this._hass?.states[r.entity]?.attributes?.state_class;
    return sc === "total" || sc === "total_increasing" ? "change" : "mean";
  }

  async _fetchBars() {
    const h = this._hass;
    if (!h?.callWS || !this._config || !this.isConnected || this._barsBusy) return;
    const tiles = this._tiles.map((r, i) => ({ r, i })).filter(({ r }) => BARS[r.bars]);
    this._barsFetched = true;
    if (!tiles.length) return;
    this._barsBusy = true;
    const sig = this._barSig;
    const fresh = {};
    try {
      // Je Zeitraum eine Abfrage für alle Kacheln
      for (const key of [...new Set(tiles.map(({ r }) => r.bars))]) {
        const group = tiles.filter(({ r }) => r.bars === key);
        const starts = this._barStarts(key);
        const { period } = BARS[key];
        const ids = [...new Set(group.map(({ r }) => r.entity))];
        let stats = {};
        try {
          stats = await h.callWS({
            type: "recorder/statistics_during_period",
            start_time: starts[0].toISOString(),
            statistic_ids: ids,
            period,
            types: [...new Set(group.map(({ r }) => this._barStat(r)))],
          });
        } catch (e) {
          stats = {};
        }
        const idx = (t) => {
          const d = new Date(t);
          if (period === "month") return (d.getFullYear() - starts[0].getFullYear()) * 12 + d.getMonth() - starts[0].getMonth();
          if (period === "day") return Math.round((startOfDay(d) - starts[0]) / 86400e3);
          return Math.floor((t - starts[0]) / 3600e3);
        };
        for (const { r, i } of group) {
          const k = this._barStat(r);
          const vals = new Array(starts.length).fill(null);
          for (const row of stats?.[r.entity] || []) {
            const j = idx(toMs(row.start));
            if (j >= 0 && j < vals.length && row[k] != null) vals[j] = Number(row[k]);
          }
          fresh[i] = { key, starts, vals };
        }
      }
      // Konfiguration während der Abfrage geändert: Ergebnis gehört zu anderen Kacheln
      if (sig === this._barSig) Object.assign(this._bars, fresh);
    } finally {
      this._barsBusy = false;
      if (sig !== this._barSig) this._barsFetched = false;
      this._render();
    }
    if (!this._barsFetched) this._fetchBars();
  }

  _barLabel(key, d, full = false) {
    const loc = this._locale;
    try {
      if (key === "24h") return d.toLocaleTimeString(loc, { hour: "2-digit", minute: full ? "2-digit" : undefined });
      if (key === "7d") return d.toLocaleDateString(loc, { weekday: "short" });
      if (key === "30d") return d.toLocaleDateString(loc, full ? { day: "numeric", month: "short" } : { day: "numeric", month: "numeric" });
      return d.toLocaleDateString(loc, { month: "short", ...(full ? { year: "numeric" } : {}) });
    } catch (e) {
      return "";
    }
  }

  _barsHtml(r, i, unit) {
    const b = this._bars[i];
    if (!b) return "";
    const max = Math.max(...b.vals.map((v) => Math.abs(v ?? 0)), 0);
    const last = b.vals.length - 1;
    const bars = b.vals
      .map((v, j) => {
        const h = max > 0 && v ? Math.max(6, (Math.abs(v) / max) * 100) : 6;
        const tip = `${this._barLabel(b.key, b.starts[j], true)}: ${v == null ? "–" : `${this._fmt(v, Math.abs(v) < 10 ? 1 : 0)}${unit ? ` ${unit}` : ""}`}`;
        return `<i class="${j === last ? "now" : ""}${v ? "" : " zero"}" style="height:${h.toFixed(0)}%" title="${esc(tip)}"></i>`;
      })
      .join("");
    const mid = Math.floor(last / 2);
    const axis = [this._barLabel(b.key, b.starts[0]), b.key === "7d" ? "" : this._barLabel(b.key, b.starts[mid]), this._barLabel(b.key, b.starts[last])];
    return `<div class="t-bars">${bars}</div><div class="t-axis">${axis.map((a) => `<span>${esc(a)}</span>`).join("")}</div>`;
  }

  getGridOptions() {
    return { columns: 6, rows: this._gridRows(this.getCardSize()), min_columns: 3, min_rows: 2 };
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

  /** Zustand oder Attribut als Text (mit Übersetzung und Einheit, wenn HA das anbietet) */
  _text(st, attr) {
    if (!st) return "";
    const h = this._hass;
    try {
      if (attr) {
        if (st.attributes?.[attr] == null) return "";
        if (h.formatEntityAttributeValue) return h.formatEntityAttributeValue(st, attr);
      } else if (h.formatEntityState) {
        const s = h.formatEntityState(st);
        if (s != null) return s;
      }
    } catch (e) {
      /* ältere HA-Versionen */
    }
    const raw = attr ? st.attributes[attr] : st.state;
    const v = Number(raw);
    const u = attr ? "" : st.attributes?.unit_of_measurement;
    if (raw !== "" && Number.isFinite(v)) {
      return `${this._fmt(v, String(raw).split(".")[1]?.length || 0)}${u ? ` ${u}` : ""}`;
    }
    return u ? `${raw} ${u}` : String(raw);
  }

  /** Wert als HTML mit kleiner Einheit (wie in den anderen Karten) */
  _valueHtml(text) {
    const m = String(text).match(/^(-?[\d'’.,\s]*\d)\s*([^\d].{0,11})$/);
    return m ? `${esc(m[1].trim())} <span class="unit">${esc(m[2])}</span>` : esc(text);
  }

  /** Icon wie die Tile-Karte (ha-state-icon), sonst eigenes Icon */
  _icon(el, st, icon) {
    if (st && customElements.get("ha-state-icon")) {
      let si = el.querySelector("ha-state-icon");
      if (!si) {
        si = document.createElement("ha-state-icon");
        el.replaceChildren(si);
      }
      si.hass = this._hass;
      si.stateObj = st;
      si.icon = icon || undefined;
      return;
    }
    const ic = icon || st?.attributes?.icon || "mdi:information-outline";
    if (el.dataset.icon !== ic) {
      el.dataset.icon = ic;
      el.innerHTML = `<ha-icon icon="${esc(ic)}"></ha-icon>`;
    }
  }

  /* ---------------- Darstellung ---------------- */

  _render() {
    if (!this._config) return;
    const c = this._config;
    const created = this._ensureCard(STYLE, `${HEADER_HTML}<div class="tiles"></div>`);
    const root = this.shadowRoot;
    if (created) this._attachTiles(root.querySelector(".tiles"));
    this._applyCommon();
    const card = root.querySelector("ha-card");
    card.classList.toggle("no-head", !this._showHead);
    const grid = root.querySelector(".tiles");
    grid.style.setProperty("--cols", this._columns);
    // Kachelfarbe wie die Zusammenfassung der anderen Karten (summary_color …)
    const bg = this._summaryBg();
    if (bg) card.style.setProperty("--moon-surface", bg);
    else card.style.removeProperty("--moon-surface");
    if (!this._hass) return;
    const h = this._hass;
    const t = this._t;

    // Kopf: Titel, Untertitel (leer = Zustand der Kopf-Entität), Badge rechts
    const headSt = c.entity ? h.states[c.entity] : null;
    root.querySelector(".title").textContent = c.title || (headSt ? this._name({ entity: c.entity }) : t.default_title);
    root.querySelector(".subtitle").textContent = c.subtitle ?? (headSt ? this._text(headSt) : "");
    const end = root.querySelector(".header-end");
    const bSt = c.badge_entity ? h.states[c.badge_entity] : null;
    const badge = bSt ? [c.badge_name, this._text(bSt, c.badge_attribute)].filter(Boolean).join(" ") : "";
    const badgeHtml = badge ? `<span class="badge">${esc(badge)}</span>` : "";
    if (end.dataset.sig !== badgeHtml) {
      end.dataset.sig = badgeHtml;
      end.innerHTML = badgeHtml;
    }

    // Kacheln nur bei geänderter Konfiguration neu aufbauen
    const tiles = this._tiles;
    const sig = JSON.stringify(tiles);
    if (this._tileSig !== sig) {
      this._tileSig = sig;
      grid.innerHTML = tiles.length
        ? tiles
            .map(
              (r, i) => `
          <div class="tile" data-i="${i}" tabindex="0">
            <div class="t-head">
              <div class="t-icon"></div>
              <div class="t-text"><div class="t-label"></div><div class="t-value"></div></div>
            </div>
            <div class="t-chart"></div>
          </div>`
            )
            .join("")
        : `<div class="empty">${esc(t.no_tiles)}</div>`;
    }
    tiles.forEach((r, i) => {
      const el = grid.children[i];
      if (!el) return;
      const st = h.states[r.entity];
      const unavailable = !st || st.state === "unavailable";
      el.classList.toggle("unavailable", unavailable);
      el.classList.toggle("tinted", !!r.color);
      if (r.color) el.style.setProperty("--tile-color", cssColor(r.color));
      else el.style.removeProperty("--tile-color");
      this._icon(el.querySelector(".t-icon"), st, r.icon);
      el.querySelector(".t-label").textContent = this._name(r);
      const v = unavailable ? t.unavailable : this._text(st, r.attribute);
      const html = unavailable ? esc(v) : this._valueHtml(v);
      const valEl = el.querySelector(".t-value");
      if (valEl.dataset.sig !== html) {
        valEl.dataset.sig = html;
        valEl.innerHTML = html;
      }
      // Mini-Balken unter dem Wert
      const chart = el.querySelector(".t-chart");
      const barsHtml = BARS[r.bars] ? this._barsHtml(r, i, st?.attributes?.unit_of_measurement) : "";
      chart.hidden = !BARS[r.bars];
      if (chart.dataset.sig !== barsHtml) {
        chart.dataset.sig = barsHtml;
        chart.innerHTML = barsHtml || `<div class="t-bars loading">${"<i></i>".repeat(BARS[r.bars]?.n || 0)}</div><div class="t-axis"><span>&nbsp;</span></div>`;
      }
    });
  }

  /** Kachel antippen: eigene Aktion oder Detailansicht; Gedrückthalten: hold_action */
  _attachTiles(grid) {
    let timer = null;
    let held = false;
    const tileEl = (ev) => ev.composedPath().find((n) => n.classList?.contains("tile"));
    const cfgOf = (el) => this._tiles[Number(el.dataset.i)];
    const fire = (r, action) => {
      const key = `${action}_action`;
      const cfg = r[key] || (action === "tap" ? { action: "more-info" } : null);
      if (!cfg || cfg.action === "none") return;
      this.dispatchEvent(
        new CustomEvent("hass-action", { bubbles: true, composed: true, detail: { config: { entity: r.entity, [key]: cfg }, action } })
      );
    };
    grid.addEventListener("pointerdown", (ev) => {
      const el = tileEl(ev);
      if (!el) return;
      ev.stopPropagation();
      held = false;
      clearTimeout(timer);
      const r = cfgOf(el);
      if (!r.hold_action) return;
      timer = setTimeout(() => {
        held = true;
        fire(r, "hold");
      }, 500);
    });
    const cancel = () => clearTimeout(timer);
    grid.addEventListener("pointerup", cancel);
    grid.addEventListener("pointerleave", cancel);
    grid.addEventListener("pointercancel", cancel);
    grid.addEventListener("click", (ev) => {
      const el = tileEl(ev);
      if (!el) return;
      ev.stopPropagation();
      clearTimeout(timer);
      if (held) return void (held = false);
      fire(cfgOf(el), "tap");
    });
    grid.addEventListener("keydown", (ev) => {
      const el = tileEl(ev);
      if (!el || (ev.key !== "Enter" && ev.key !== " ")) return;
      ev.preventDefault();
      fire(cfgOf(el), "tap");
    });
  }
}

const STYLE = `
  ha-card.no-head .header { display: none; }
  ha-card.no-head { padding-top: 12px; }
  .header-end { flex: none; display: flex; align-items: center; }
  .header-end:empty { display: none; }
  /* Badge rechts im Kopf, wie die Badges der anderen Karten */
  .badge {
    display: inline-flex; align-items: center; padding: 4px 12px; border-radius: var(--ha-border-radius-pill, 9999px);
    font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-medium, 500); white-space: nowrap;
    color: var(--primary-text-color); background: color-mix(in srgb, var(--moon-color) 20%, transparent);
  }

  /* Kacheln im Raster; übriger Platz der Rasterzelle verteilt sich auf die Kachelzeilen */
  .tiles {
    display: grid; grid-template-columns: repeat(var(--cols, 2), minmax(0, 1fr)); grid-auto-rows: 1fr;
    gap: 8px; margin-top: 12px; flex: 1 0 auto;
  }
  ha-card.no-head .tiles { margin-top: 0; }
  /* Kachel: Icon im farbigen Kreis, Bezeichnung und Wert; optional Mini-Balken darunter */
  .tile {
    --tc: var(--tile-color, var(--moon-color));
    min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 10px;
    padding: 12px; border-radius: var(--ha-card-border-radius, 12px); cursor: pointer; outline: none;
    background: var(--moon-surface, color-mix(in srgb, var(--primary-text-color) 5%, transparent));
    -webkit-tap-highlight-color: transparent; transition: filter .2s, background .2s;
  }
  /* Eigene Farbe der Kachel: hervorgehoben */
  .tile.tinted { background: color-mix(in srgb, var(--tile-color) 16%, transparent); }
  @media (hover: hover) { .tile:hover { filter: brightness(0.96); } }
  .tile:focus-visible { box-shadow: 0 0 0 2px var(--primary-color); }
  .tile.unavailable { opacity: .5; }
  .t-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .t-icon {
    width: 32px; height: 32px; flex: none; border-radius: var(--ha-tile-icon-border-radius, var(--ha-border-radius-pill, 9999px));
    display: flex; align-items: center; justify-content: center; --mdc-icon-size: 18px;
    color: var(--tc); background: color-mix(in srgb, var(--tc) 20%, transparent);
  }
  .t-icon ha-icon, .t-icon ha-state-icon {
    display: flex; align-items: center; justify-content: center; width: 18px; height: 18px; line-height: 0;
  }
  .t-text { min-width: 0; flex: 1; }
  .t-label {
    font-size: var(--ha-font-size-s, 12px); line-height: 1.3; color: var(--secondary-text-color);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .t-value {
    font-size: var(--ha-font-size-l, 18px); font-weight: var(--ha-font-weight-bold, 600); line-height: 1.3;
    color: var(--primary-text-color); font-variant-numeric: tabular-nums;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .t-value .unit { font-size: var(--ha-font-size-m, 14px); font-weight: var(--ha-font-weight-medium, 500); color: var(--secondary-text-color); }

  /* Mini-Balken: aktueller Abschnitt kräftig, übrige blass */
  .t-chart[hidden] { display: none; }
  /* Balken füllen den freien Platz der Kachel (mind. 30px) */
  .t-chart { flex: 1 0 auto; display: flex; flex-direction: column; min-height: 44px; }
  .t-bars { flex: 1 0 30px; display: flex; align-items: flex-end; gap: 3px; }
  .t-bars i {
    flex: 1; min-width: 0; height: 6%; border-radius: 2px 2px 1px 1px;
    background: color-mix(in srgb, var(--tc) 32%, transparent);
    transform-origin: bottom; animation: t-grow .7s cubic-bezier(.2, .8, .2, 1) both;
    transition: height .5s ease, background .2s;
  }
  .t-bars i.zero { background: color-mix(in srgb, var(--tc) 16%, transparent); }
  .t-bars i.now { background: var(--tc); }
  @media (hover: hover) { .t-bars i:hover { background: var(--tc); } }
  .t-bars.loading i { animation: none; background: color-mix(in srgb, var(--primary-text-color) 6%, transparent); }
  .t-axis {
    display: flex; justify-content: space-between; gap: 4px; margin-top: 3px;
    font-size: 10px; line-height: 1.2; color: var(--secondary-text-color); white-space: nowrap;
  }
  @keyframes t-grow { from { transform: scaleY(0); } }
  @media (prefers-reduced-motion: reduce) { .t-bars i { animation: none; } }
  .compact .t-bars { gap: 2px; }
  ha-card.compact .tile { padding: 10px; }
  ha-card.compact .t-value { font-size: var(--ha-font-size-m, 16px); }
  ha-card.compact .t-icon { width: 28px; height: 28px; }
  .empty { grid-column: 1 / -1; padding: 16px 0; text-align: center; color: var(--secondary-text-color); font-size: 14px; }
`;

/* ---------------- Editor ---------------- */

class HaMoonStatTilesCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      tiles: {
        title: "Kacheln",
        subTitle: "Kachel bearbeiten",
        addLabel: "Kachel hinzufügen",
        newItem: (entity) => ({ entity }),
        swatch: (item) => (item.color ? cssColor(item.color) : "var(--secondary-text-color)"),
        labels: {
          entity: "Entität",
          name: "Bezeichnung (leer = Name der Entität)",
          icon: "Icon (leer = Icon der Entität)",
          color: "Farbe der Kachel (leer = Kartenfarbe, neutraler Hintergrund)",
          attribute: "Wert aus Attribut (leer = Zustand)",
          bars: "Mini-Balken",
          bars_stat: "Wert je Balken",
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
              { name: "attribute", selector: { attribute: { entity_id: item.entity } } },
            ],
          },
          {
            type: "grid",
            name: "",
            schema: [
              {
                name: "bars",
                selector: {
                  select: {
                    mode: "dropdown",
                    options: [
                      { value: "none", label: "Keine" },
                      { value: "24h", label: "24 Stunden" },
                      { value: "7d", label: "7 Tage" },
                      { value: "30d", label: "30 Tage" },
                      { value: "12m", label: "12 Monate" },
                    ],
                  },
                },
              },
              {
                name: "bars_stat",
                selector: {
                  select: {
                    mode: "dropdown",
                    options: [
                      { value: "auto", label: "Automatisch" },
                      { value: "change", label: "Änderung (Summe je Abschnitt)" },
                      { value: "mean", label: "Durchschnitt" },
                      { value: "max", label: "Maximum" },
                      { value: "min", label: "Minimum" },
                    ],
                  },
                },
              },
            ],
          },
          { name: "tap_action", selector: { ui_action: { default_action: "more-info" } } },
          { name: "hold_action", selector: { ui_action: { default_action: "none" } } },
        ],
      },
    };
  }

  get _defaults() {
    return { ...DEFAULTS };
  }

  get _labels() {
    return {
      entity: "Entität im Kopf (optional – Icon und Klick)",
      title: "Titel",
      subtitle: "Untertitel (leer = Zustand der Kopf-Entität)",
      badge_entity: "Badge rechts im Kopf (optional)",
      badge_name: "Text vor dem Badge-Wert (z.B. Health)",
      columns: "Spalten",
      icon: "Icon",
      color: "Farbe (Icon und Badge)",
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
      { name: "entity", selector: { entity: {} } },
      { type: "moon_list", name: "tiles" },
      {
        type: "expandable",
        name: "",
        title: "Badge",
        icon: "mdi:label-outline",
        schema: [
          { name: "badge_entity", selector: { entity: {} } },
          { name: "badge_name", selector: { text: {} } },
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
              { name: "columns", selector: { number: { min: 1, max: 6, step: 1, mode: "box" } } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Farbe der Kacheln",
        icon: "mdi:format-color-fill",
        schema: [...summaryColorSchema()],
      },
      interactionsSchema(),
    ];
  }
}

customElements.define("ha-moon-stat-tiles-card", HaMoonStatTilesCard);
customElements.define("ha-moon-stat-tiles-card-editor", HaMoonStatTilesCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-stat-tiles-card",
  name: "Moon Stat Tiles (Kennzahlen-Kacheln)",
  description: "Kennzahlen als Kacheln mit Icon, Bezeichnung und Wert – Kachelfarbe wählbar",
  preview: true,
});

console.info(`%c HA-MOON-STAT-TILES-CARD %c v${VERSION} `, "background:#ffc107;color:#000", "");
