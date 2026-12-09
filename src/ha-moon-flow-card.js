/**
 * HA Moon Flow Card
 * Aktueller Energiefluss zwischen Solar (eine oder mehrere Anlagen), Netz, Batterie und Haus –
 * mit animiertem Fluss in Richtung Bezug/Einspeisung bzw. Laden/Entladen.
 *
 * type: custom:ha-moon-flow-card
 * solar:                      # Leistungssensoren (W/kW), eine Zeile pro Anlage
 *   - entity: sensor.pv1_power
 *     name: Dach Süd
 *   - entity: sensor.pv2_power
 *     color: amber                      # optional: Farbe und Icon pro Anlage
 *     icon: mdi:solar-panel-large
 * grid_entity: sensor.grid_power        # positiv = Bezug, negativ = Einspeisung
 * battery_entity: sensor.battery_power  # positiv = Entladen, negativ = Laden
 * battery_soc_entity: sensor.battery_soc
 * home_entity: sensor.house_power       # optional – sonst berechnet
 * grid_color / grid_export_color / grid_icon, battery_color / battery_charge_color / battery_icon,
 * home_color / home_icon                # optional: eigene Farben (HA-Farbe oder HEX) und Icons
 */

import {
  VERSION, ICONS, HEADER_HTML, MoonCardBase, MoonEditorBase,
  statHtml, interactionsSchema, summaryColorSchema, startOfDay, addDays, toMs, cssColor,
} from "./ha-moon-common.js";

const DEFAULTS = {
  icon: "",
  color: "blue",
  grid_invert: false,
  battery_invert: false,
  flow_animation: true,
  show_badge: true,
  show_status: true,
  show_summary: true,
  decimals: 1,
};

// Farben wie im Energie-Dashboard
const COLORS = {
  solar: "var(--energy-solar-color, #ff9800)",
  grid: "var(--energy-grid-consumption-color, #488fc2)",
  grid_return: "var(--energy-grid-return-color, #8353d1)",
  battery: "var(--energy-battery-out-color, #4db6ac)",
  battery_in: "var(--energy-battery-in-color, #f06292)",
  home: "var(--energy-home-color, var(--purple-color, #926bc7))",
};

const STRINGS = {
  de: {
    default_title: "Energiefluss",
    now: "Jetzt",
    solar: "Solar",
    grid: "Netz",
    battery: "Batterie",
    home: "Haus",
    import: "Bezug",
    export: "Einspeisung",
    charging: "Lädt",
    discharging: "Entlädt",
    idle: "Ruhe",
    autarky: "autark",
    production_today: "Produktion",
    import_today: "Bezug",
    export_today: "Einspeisung",
    status_solar: "Solar",
    status_battery: "Batterie",
    no_entities: "Keine Leistungssensoren – bitte im Editor Solar, Netz oder Batterie wählen",
  },
  en: {
    default_title: "Energy flow",
    now: "Now",
    solar: "Solar",
    grid: "Grid",
    battery: "Battery",
    home: "Home",
    import: "Import",
    export: "Export",
    charging: "Charging",
    discharging: "Discharging",
    idle: "Idle",
    autarky: "self-sufficient",
    production_today: "Production",
    import_today: "Import",
    export_today: "Export",
    status_solar: "Solar",
    status_battery: "Battery",
    no_entities: "No power sensors – select solar, grid or battery in the editor",
  },
};

const REFRESH_MS = 5 * 60 * 1000;
const PREFS_MS = 30 * 60 * 1000;
const W = 360;
const R = 30;
const HUB_X = W / 2;

/** Leistung in W (kW/MW werden umgerechnet) */
function powerOf(hass, entity, invert = false) {
  const st = entity && hass?.states[entity];
  if (!st) return null;
  let v = parseFloat(st.state);
  if (!Number.isFinite(v)) return null;
  const u = String(st.attributes?.unit_of_measurement || "W").toLowerCase();
  if (u === "kw") v *= 1000;
  else if (u === "mw") v *= 1e6;
  return invert ? -v : v;
}

/** Animationsdauer: je mehr Leistung, desto schneller (in Stufen, damit die Animation ruhig bleibt) */
function flowDuration(w) {
  if (w < 300) return 3;
  if (w < 1000) return 2.2;
  if (w < 2500) return 1.6;
  if (w < 5000) return 1.1;
  return 0.8;
}

class HaMoonFlowCard extends MoonCardBase {
  constructor() {
    super();
    this._segKeys = {};
    this._totals = null;
    this._lastFetch = 0;
    this._prefsAt = 0;
  }

  static get defaults() {
    return DEFAULTS;
  }
  get _strings() {
    return STRINGS;
  }
  get _fallbackIcon() {
    return ICONS.bolt;
  }
  get _actionEntity() {
    const n = this._nodes;
    return this._config?.entity || n.home || n.grid || n.solar[0]?.entity;
  }

  static getConfigElement() {
    return document.createElement("ha-moon-flow-card-editor");
  }

  static getStubConfig() {
    return {};
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    this._config = { ...DEFAULTS, ...config };
    this._layoutKey = null;
    this._render();
    this._fetch();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!old) {
      this._render();
      this._fetch();
      return;
    }
    const changed = this._usedEntities.some((e) => old.states[e] !== hass.states[e]);
    if (changed) this._update();
    if (Date.now() - this._lastFetch > REFRESH_MS) this._fetch();
  }

  connectedCallback() {
    super.connectedCallback();
    this._timer = setInterval(() => this._fetch(), REFRESH_MS);
    this._fetch();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._timer);
  }

  _onResize() {
    this._fitFlow();
  }

  /** Im Raster mit fester Höhe: Grafik so breit, dass sie in die verfügbare Höhe passt */
  _fitFlow() {
    const root = this.shadowRoot;
    const el = root.querySelector(".flow");
    const card = root.querySelector("ha-card");
    if (!el || !card) return;
    if (!this._fit || !this._L) {
      el.style.maxWidth = "";
      return;
    }
    // Höhe der übrigen Elemente; Aussenabstand der Zusammenfassung ist „auto“ und zählt nicht
    let used = 0;
    for (const ch of card.children) {
      if (ch === el) continue;
      const cs = getComputedStyle(ch);
      if (cs.display === "none") continue;
      used += ch.offsetHeight;
      if (!ch.classList.contains("footer")) used += parseFloat(cs.marginTop) + parseFloat(cs.marginBottom);
    }
    const ccs = getComputedStyle(card);
    const fcs = getComputedStyle(el);
    const avail = card.clientHeight - parseFloat(ccs.paddingBottom) - parseFloat(ccs.paddingTop) - used
      - parseFloat(fcs.marginTop) - parseFloat(fcs.marginBottom);
    el.style.maxWidth = avail > 40 ? `${Math.floor((avail * W) / this._L.H)}px` : "";
  }

  getCardSize() {
    return this._config?.show_summary === false ? 5 : 6;
  }

  getGridOptions() {
    return { columns: 6, rows: this._config?.show_summary === false ? 5 : 6, min_columns: 4, min_rows: 4 };
  }

  /** Natürliche Höhe: Grafik in voller Breite (Einpassen kurz aufheben) */
  _measureNatural() {
    const el = this.shadowRoot.querySelector(".flow");
    if (!el) return null;
    const mw = el.style.maxWidth;
    el.style.maxWidth = "";
    return () => (el.style.maxWidth = mw);
  }

  /* ---------------- Daten ---------------- */

  /** Energie-Dashboard: Energiezähler für die Tageswerte, Leistungssensoren (stat_rate) als Vorgabe */
  async _loadPrefs() {
    if (this._prefs !== undefined && Date.now() - this._prefsAt < PREFS_MS) return;
    this._prefsAt = Date.now();
    try {
      this._prefs = await this._hass.callWS({ type: "energy/get_prefs" });
    } catch (e) {
      this._prefs = null;
    }
    const energy = { solar: [], grid_in: [], grid_out: [] };
    const auto = { solar: [], grid: null, battery: null };
    const rate = (s) => s.stat_rate || s.power?.[0]?.stat_rate || s.power_config?.stat_rate;
    for (const s of this._prefs?.energy_sources || []) {
      if (s.type === "solar") {
        if (s.stat_energy_from) energy.solar.push(s.stat_energy_from);
        if (rate(s)) auto.solar.push({ entity: rate(s) });
      } else if (s.type === "grid") {
        for (const f of s.flow_from || []) f.stat_energy_from && energy.grid_in.push(f.stat_energy_from);
        for (const f of s.flow_to || []) f.stat_energy_to && energy.grid_out.push(f.stat_energy_to);
        if (s.stat_energy_from) energy.grid_in.push(s.stat_energy_from);
        if (s.stat_energy_to) energy.grid_out.push(s.stat_energy_to);
        auto.grid = auto.grid || rate(s) || null;
      } else if (s.type === "battery") {
        auto.battery = auto.battery || rate(s) || null;
      }
    }
    this._energy = energy;
    this._auto = auto;
  }

  /** Tageswerte für die Zusammenfassung */
  async _fetch() {
    if (!this._hass || !this._config || this._fetching || !this.isConnected) return;
    this._fetching = true;
    this._lastFetch = Date.now();
    try {
      const hadAuto = JSON.stringify(this._auto || null);
      await this._loadPrefs();
      if (JSON.stringify(this._auto) !== hadAuto) this._layoutKey = null;
      const e = this._energy;
      const ids = [...new Set([...e.solar, ...e.grid_in, ...e.grid_out])];
      if (this._config.show_summary !== false && ids.length) {
        const start = startOfDay(new Date());
        const res = await this._hass.callWS({
          type: "recorder/statistics_during_period",
          start_time: start.toISOString(),
          end_time: addDays(start, 1).toISOString(),
          statistic_ids: ids,
          period: "hour",
          types: ["change"],
          units: { energy: "kWh" },
        });
        const sum = (list) =>
          list.length ? list.reduce((acc, id) => acc + (res?.[id] || []).reduce((a, r) => a + Math.max(0, r.change || 0), 0), 0) : null;
        this._totals = { solar: sum(e.solar), grid_in: sum(e.grid_in), grid_out: sum(e.grid_out) };
      } else {
        this._totals = null;
      }
    } catch (err) {
      this._totals = null;
    } finally {
      this._fetching = false;
      this._render();
    }
  }

  /** Konfigurierte Knoten (eigene Angaben vor Energie-Dashboard) */
  get _nodes() {
    const c = this._config || {};
    const a = this._auto || {};
    const list = Array.isArray(c.solar) && c.solar.length ? c.solar : a.solar || [];
    return {
      solar: list.map((s) => (typeof s === "string" ? { entity: s } : s)).filter((s) => s && s.entity),
      grid: c.grid_entity || a.grid || null,
      gridExport: c.grid_export_entity || null,
      battery: c.battery_entity || a.battery || null,
      soc: c.battery_soc_entity || null,
      home: c.home_entity || null,
    };
  }

  get _usedEntities() {
    const n = this._nodes;
    return [...n.solar.map((s) => s.entity), n.grid, n.gridExport, n.battery, n.soc, n.home].filter(Boolean);
  }

  /** Aktuelle Leistungen in W */
  get _values() {
    const h = this._hass;
    const c = this._config;
    const n = this._nodes;
    const solar = n.solar.map((s) => Math.max(0, powerOf(h, s.entity) || 0));
    const solarTotal = solar.reduce((a, v) => a + v, 0);
    let grid = null;
    if (n.grid) {
      grid = n.gridExport
        ? (powerOf(h, n.grid) || 0) - (powerOf(h, n.gridExport) || 0)
        : powerOf(h, n.grid, c.grid_invert);
    }
    const battery = n.battery ? powerOf(h, n.battery, c.battery_invert) : null;
    const home = n.home
      ? Math.max(0, powerOf(h, n.home) || 0)
      : Math.max(0, solarTotal + (grid || 0) + (battery || 0));
    const socSt = n.soc && h?.states[n.soc];
    const soc = socSt ? parseFloat(socSt.state) : null;
    return { solar, solarTotal, grid, battery, home, soc: Number.isFinite(soc) ? soc : null };
  }

  /** Farbe eines Knotens: eigene Angabe (HA-Farbe oder HEX) vor Energie-Dashboard-Farbe */
  _color(kind, i = 0) {
    const c = this._config;
    const own =
      kind === "solar" ? this._nodes.solar[i]?.color
      : kind === "grid" ? c.grid_color
      : kind === "grid_return" ? c.grid_export_color
      : kind === "battery" ? c.battery_color
      : kind === "battery_in" ? c.battery_charge_color
      : kind === "home" ? c.home_color
      : null;
    return own ? cssColor(own) : COLORS[kind];
  }

  _fmtW(w) {
    if (w == null) return "–";
    const a = Math.abs(w);
    return a >= 1000
      ? `${this._fmt(a / 1000, a >= 10000 ? 1 : 2)} <span class="unit">kW</span>`
      : `${this._fmt(a, 0)} <span class="unit">W</span>`;
  }

  /* ---------------- Darstellung ---------------- */

  /** Positionen im Koordinatensystem W × H */
  _layout() {
    const n = this._nodes;
    const ns = n.solar.length;
    const hasGrid = !!n.grid;
    const hasBat = !!n.battery;
    const solarY = ns ? R + 30 : 0;
    const hubY = ns ? solarY + 104 : R + 10;
    const batY = hubY + 104;
    const H = (hasBat ? batY : hubY) + R + 34;
    let xs;
    if (ns <= 1) xs = [HUB_X];
    else if (ns === 2) xs = [HUB_X - 55, HUB_X + 55];
    else if (ns === 3) xs = [HUB_X - 95, HUB_X, HUB_X + 95];
    else xs = Array.from({ length: ns }, (_, i) => R + 12 + (i * (W - 2 * (R + 12))) / (ns - 1));
    const gridX = R + 14;
    const homeX = W - R - 14;

    const nodes = [];
    const segs = [];
    n.solar.forEach((s, i) => {
      const x = xs[i];
      nodes.push({ key: `solar${i}`, kind: "solar", x, y: solarY, entity: s.entity, name: s.name, above: true });
      const y0 = solarY + R;
      const d = Math.abs(x - HUB_X) < 1
        ? `M${HUB_X} ${y0} V${hubY}`
        : `M${x.toFixed(1)} ${y0} C${x.toFixed(1)} ${y0 + 46} ${HUB_X} ${hubY - 58} ${HUB_X} ${hubY}`;
      segs.push({ key: `solar${i}`, d });
    });
    if (hasGrid) {
      nodes.push({ key: "grid", kind: "grid", x: gridX, y: hubY, entity: n.grid });
      segs.push({ key: "grid", d: `M${gridX + R} ${hubY} H${HUB_X}` });
    }
    nodes.push({ key: "home", kind: "home", x: homeX, y: hubY, entity: n.home });
    segs.push({ key: "home", d: `M${HUB_X} ${hubY} H${homeX - R}` });
    if (hasBat) {
      nodes.push({ key: "battery", kind: "battery", x: HUB_X, y: batY, entity: n.battery });
      segs.push({ key: "battery", d: `M${HUB_X} ${batY - R} V${hubY}` });
    }
    return { H, hubY, nodes, segs };
  }

  _render() {
    if (!this._config) return;
    const c = this._config;
    const t = this._t;
    const created = this._ensureCard(
      STYLE,
      `${HEADER_HTML}
      <div class="flow"></div>
      <div class="footer stacked">
        ${statHtml("s1", false)}<div class="divider"></div>${statHtml("s2", false)}<div class="divider"></div>${statHtml("s3", false)}
      </div>`
    );
    const root = this.shadowRoot;
    if (created) {
      // Klick auf einen Knoten öffnet dessen Detailansicht
      root.querySelector(".flow").addEventListener("click", (ev) => {
        const node = ev.composedPath().find((el) => el.dataset?.entity);
        if (!node) return;
        ev.stopPropagation();
        this.dispatchEvent(
          new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: node.dataset.entity } })
        );
      });
    }
    this._applyCommon();
    root.querySelector(".subtitle").textContent = t.now;

    // Zusammenfassung: Tageswerte aus dem Energie-Dashboard
    const tot = this._totals;
    const footer = root.querySelector(".footer");
    footer.hidden = c.show_summary === false || !tot;
    if (tot) {
      const kwh = (v) => `${v == null ? "–" : this._fmt(v, c.decimals ?? 1)} <span class="unit">kWh</span>`;
      [
        [t.production_today, tot.solar],
        [t.import_today, tot.grid_in],
        [t.export_today, tot.grid_out],
      ].forEach(([label, v], i) => {
        root.querySelector(`.s${i + 1}-label`).textContent = label;
        root.querySelector(`.s${i + 1}-value`).innerHTML = kwh(v);
      });
    }
    this._build();
    this._update();
    this._fitFlow();
  }

  /** Grundgerüst (Linien und Knoten) – nur bei geänderter Anordnung neu */
  _build() {
    const el = this.shadowRoot.querySelector(".flow");
    const n = this._nodes;
    const c = this._config;
    const key = JSON.stringify([n.solar, n.grid, n.battery, n.home, n.soc, c.grid_icon, c.battery_icon, c.home_icon]);
    if (key === this._layoutKey && el.firstChild) return;
    this._layoutKey = key;
    this._segKeys = {};
    if (!n.solar.length && !n.grid && !n.battery) {
      el.style.aspectRatio = "";
      el.innerHTML = `<div class="msg">${this._t.no_entities}</div>`;
      return;
    }
    const L = this._layout();
    this._L = L;
    el.style.aspectRatio = `${W} / ${L.H}`;
    let svg = `<svg viewBox="0 0 ${W} ${L.H}" preserveAspectRatio="xMidYMid meet">`;
    for (const s of L.segs) {
      svg += `<path class="line" data-seg="${s.key}" d="${s.d}"/>`;
      svg += `<g class="dots" data-seg="${s.key}"></g>`;
    }
    svg += `<circle class="hub" cx="${HUB_X}" cy="${L.hubY}" r="4"/></svg>`;
    const t = this._t;
    const icon = { solar: ICONS.solar, grid: ICONS.tower, home: ICONS.home, battery: ICONS.battery };
    const ownIcon = { grid: c.grid_icon, home: c.home_icon, battery: c.battery_icon };
    const iconOf = (nd) => {
      const own = nd.kind === "solar" ? n.solar[Number(nd.key.slice(5))]?.icon : ownIcon[nd.kind];
      return own ? `<ha-icon icon="${own}"></ha-icon>` : icon[nd.kind];
    };
    const names = { grid: t.grid, home: t.home, battery: t.battery };
    let html = svg;
    for (const nd of L.nodes) {
      html += `
        <div class="node ${nd.kind}${nd.entity ? " clickable" : ""}" data-node="${nd.key}"
          ${nd.entity ? `data-entity="${nd.entity}"` : ""}
          style="left:${((nd.x / W) * 100).toFixed(2)}%;top:${((nd.y / L.H) * 100).toFixed(2)}%;width:${(((2 * R) / W) * 100).toFixed(2)}%">
          <div class="circle"><span class="ico">${iconOf(nd)}</span><span class="val"></span></div>
          <div class="label ${nd.above ? "above" : "below"}"><div class="name"></div><div class="state"></div></div>
        </div>`;
    }
    el.innerHTML = html;
    for (const nd of L.nodes) {
      const name =
        nd.kind === "solar"
          ? nd.name || (n.solar.length > 1 ? `PV ${Number(nd.key.slice(5)) + 1}` : t.solar)
          : names[nd.kind];
      el.querySelector(`[data-node="${nd.key}"] .name`).textContent = name;
    }
  }

  /** Werte und Flüsse aktualisieren */
  _update() {
    const root = this.shadowRoot;
    const el = root.querySelector(".flow");
    if (!el || !this._L || !this._hass) return;
    if (!this._nodes.solar.length && !this._nodes.grid && !this._nodes.battery) return;
    const c = this._config;
    const t = this._t;
    const v = this._values;
    const setNode = (key, html, state = "", color = null) => {
      const node = el.querySelector(`[data-node="${key}"]`);
      if (!node) return;
      node.querySelector(".val").innerHTML = html;
      node.querySelector(".state").textContent = state;
      if (color) node.style.setProperty("--c", color);
    };
    // Fluss pro Abschnitt: Leistung, Richtung (true = zum Knotenpunkt), Farbe
    const flows = {};
    v.solar.forEach((p, i) => {
      const col = this._color("solar", i);
      setNode(`solar${i}`, this._fmtW(p), "", col);
      flows[`solar${i}`] = { w: p, toHub: true, color: col };
    });
    if (v.grid != null || this._nodes.grid) {
      const g = v.grid || 0;
      const imp = g > 0;
      const col = imp || Math.abs(g) < 1 ? this._color("grid") : this._color("grid_return");
      setNode("grid", this._fmtW(v.grid), "", col);
      flows.grid = { w: Math.abs(g), toHub: imp, color: col };
    }
    if (this._nodes.battery) {
      const b = v.battery || 0;
      const dis = b > 0;
      const col = dis || Math.abs(b) < 1 ? this._color("battery") : this._color("battery_in");
      const soc = v.soc != null ? `${this._fmt(v.soc, 0)} %` : "";
      const state = Math.abs(b) < 1 ? t.idle : dis ? t.discharging : t.charging;
      setNode("battery", this._fmtW(v.battery), soc ? `${state} · ${soc}` : state, col);
      flows.battery = { w: Math.abs(b), toHub: dis, color: col };
    }
    const homeCol = this._color("home");
    setNode("home", this._fmtW(v.home), "", homeCol);
    flows.home = { w: v.home, toHub: false, color: homeCol };

    const animate = c.flow_animation !== false;
    for (const s of this._L.segs) {
      const f = flows[s.key];
      const active = f && f.w >= 10;
      const line = el.querySelector(`path.line[data-seg="${s.key}"]`);
      line.style.setProperty("--c", f?.color || "var(--divider-color)");
      line.classList.toggle("active", !!active);
      const dur = active ? flowDuration(f.w) : 0;
      const segKey = active && animate ? `${f.toHub}:${dur}:${f.color}` : "off";
      if (this._segKeys[s.key] === segKey) continue;
      this._segKeys[s.key] = segKey;
      const g = el.querySelector(`g.dots[data-seg="${s.key}"]`);
      if (segKey === "off") {
        g.innerHTML = "";
        continue;
      }
      // Pfade laufen zum Knotenpunkt (bzw. vom Knotenpunkt zum Haus); Gegenrichtung über keyPoints
      const forward = s.key === "home" ? !f.toHub : f.toHub;
      const dir = forward ? "" : ` keyPoints="1;0" keyTimes="0;1" calcMode="linear"`;
      let dots = "";
      for (let k = 0; k < 3; k++) {
        dots += `<circle class="dot" r="3.5" style="fill:${f.color}"><animateMotion dur="${dur}s" repeatCount="indefinite" begin="-${((k * dur) / 3).toFixed(2)}s" path="${s.d}"${dir}/></circle>`;
      }
      g.innerHTML = dots;
    }

    // Chips: Netzstatus (Bezug / Solar / Batterie / Einspeisung) und Autarkie jetzt
    const end = root.querySelector(".header-end");
    let chips = "";
    if (c.show_status !== false && this._nodes.grid) {
      const g = v.grid || 0;
      const [label, col] =
        g >= 10 ? [t.import, this._color("grid")]
        : g <= -10 ? [t.export, this._color("grid_return")]
        : (v.battery || 0) >= 10 && v.battery > v.solarTotal ? [t.status_battery, this._color("battery")]
        : [t.status_solar, this._color("solar", 0)];
      chips += `<span class="badge status" style="--c:${col}"><span class="chip-dot"></span>${label}</span>`;
    }
    if (c.show_badge !== false && v.home > 10 && (this._nodes.solar.length || this._nodes.battery)) {
      const aut = Math.max(0, Math.min(100, (1 - Math.max(0, v.grid || 0) / v.home) * 100));
      chips += `<span class="badge">${this._fmt(aut, 0)} % ${t.autarky}</span>`;
    }
    if (end.innerHTML !== chips) end.innerHTML = chips;
  }
}

const STYLE = `
  .header-end:empty { display: none; }
  .header-end { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
  .badge.status {
    display: inline-flex; align-items: center; gap: 6px;
    background: color-mix(in srgb, var(--c) 16%, transparent);
  }
  .chip-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--c); flex: none; }
  .badge {
    flex: none; padding: 4px 12px; border-radius: var(--ha-border-radius-pill, 9999px);
    font-size: var(--ha-font-size-s, 12px); font-weight: var(--ha-font-weight-medium, 500);
    background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
    color: var(--primary-text-color); white-space: nowrap;
  }
  .flow {
    position: relative; width: 100%; margin: 12px auto 0; container-type: inline-size;
  }
  .flow > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .line {
    fill: none; stroke: var(--c, var(--divider-color)); stroke-width: 2; stroke-linecap: round;
    opacity: .18; transition: opacity .3s;
  }
  .line.active { opacity: .45; }
  .hub { fill: var(--divider-color, rgba(0,0,0,.15)); }
  .node {
    position: absolute; transform: translate(-50%, -50%);
    --c: var(--secondary-text-color);
  }
  .node.clickable { cursor: pointer; }
  .circle {
    aspect-ratio: 1; border-radius: 50%; box-sizing: border-box;
    border: 2px solid var(--c);
    background: color-mix(in srgb, var(--c) 10%, var(--card-background-color, #fff));
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
    transition: border-color .3s, background .3s;
  }
  .node.clickable:hover .circle { background: color-mix(in srgb, var(--c) 18%, var(--card-background-color, #fff)); }
  .ico { color: var(--c); display: flex; width: clamp(16px, 6cqw, 24px); height: clamp(16px, 6cqw, 24px); }
  .ico svg { width: 100%; height: 100%; }
  .ico ha-icon { --mdc-icon-size: clamp(16px, 6cqw, 24px); display: flex; }
  .val {
    font-size: clamp(10px, 3.3cqw, 13px); font-weight: var(--ha-font-weight-medium, 500);
    color: var(--primary-text-color); white-space: nowrap; line-height: 1.15;
  }
  .val .unit { font-size: .85em; }
  .label {
    position: absolute; left: 50%; transform: translateX(-50%); text-align: center; white-space: nowrap;
    line-height: 1.25;
  }
  .label.below { top: calc(100% + 4px); }
  .label.above { bottom: calc(100% + 4px); }
  .name { font-size: clamp(10px, 3.2cqw, 12px); color: var(--primary-text-color); }
  .state { font-size: clamp(9px, 2.9cqw, 11px); color: var(--secondary-text-color); }
  .state:empty { display: none; }
  .msg { padding: 24px 8px; text-align: center; color: var(--secondary-text-color); font-size: 13px; }
  .footer.stacked { align-items: stretch; }
  .footer.stacked .stat { flex-direction: column; justify-content: center; gap: 0; text-align: center; }
  .footer.stacked .stat > div:last-child { width: 100%; }
  .footer.stacked .divider { margin: 0 4px; }
  .footer.stacked .stat-label { letter-spacing: 0.02em; }
`;

/* ---------------- Editor ---------------- */

class HaMoonFlowCardEditor extends MoonEditorBase {
  get _lists() {
    return {
      solar: {
        title: "Solaranlagen",
        subTitle: "Solaranlage bearbeiten",
        addLabel: "Solar-Leistung hinzufügen",
        domain: "sensor",
        newItem: (entity) => ({ entity }),
        swatch: (item) => (item.color ? cssColor(item.color) : COLORS.solar),
        labels: {
          entity: "Leistung (W/kW)",
          name: "Name (leer = PV 1, PV 2 …)",
          color: "Farbe",
          icon: "Icon",
        },
        itemSchema: () => [
          { name: "entity", required: true, selector: { entity: { domain: "sensor" } } },
          { name: "name", selector: { text: {} } },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "color", selector: { ui_color: { default_color: "orange" } } },
              { name: "icon", selector: { icon: { placeholder: "mdi:solar-power-variant" } } },
            ],
          },
        ],
      },
    };
  }

  get _defaults() {
    return {
      grid_invert: false,
      battery_invert: false,
      flow_animation: true,
      show_badge: true,
      show_status: true,
      show_summary: true,
      decimals: 1,
    };
  }

  get _labels() {
    return {
      title: "Titel",
      icon: "Icon",
      grid_entity: "Netzleistung (positiv = Bezug)",
      grid_invert: "Vorzeichen umkehren (positiv = Einspeisung)",
      grid_export_entity: "Einspeiseleistung (optional, separater Sensor)",
      battery_entity: "Batterieleistung (positiv = Entladen)",
      battery_invert: "Vorzeichen umkehren (positiv = Laden)",
      battery_soc_entity: "Ladezustand (%)",
      home_entity: "Hausverbrauch (optional)",
      grid_color: "Farbe Bezug",
      grid_export_color: "Farbe Einspeisung",
      grid_icon: "Icon",
      battery_color: "Farbe Entladen",
      battery_charge_color: "Farbe Laden",
      battery_icon: "Icon",
      home_color: "Farbe",
      home_icon: "Icon",
      flow_animation: "Fluss animieren",
      show_badge: "Chip Autarkie",
      show_status: "Chip Netzstatus (Bezug / Solar / Einspeisung)",
      decimals: "Nachkommastellen (Tageswerte)",
    };
  }

  get _helpers() {
    return {
      grid_export_entity: "Nur wenn Bezug und Einspeisung getrennte Sensoren sind – dann gilt: Netz = Bezug − Einspeisung.",
      home_entity: "Leer = berechnet aus Solar + Netz + Batterie.",
    };
  }

  _schema(config) {
    const summary = config.show_summary !== false;
    const power = { entity: { domain: "sensor" } };
    return [
      { name: "title", selector: { text: {} } },
      { type: "moon_list", name: "solar" },
      {
        type: "expandable",
        name: "",
        title: "Netz",
        icon: "mdi:transmission-tower",
        schema: [
          { name: "grid_entity", selector: power },
          { name: "grid_invert", selector: { boolean: {} } },
          { name: "grid_export_entity", selector: power },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "grid_color", selector: { ui_color: { default_color: "blue" } } },
              { name: "grid_export_color", selector: { ui_color: { default_color: "deep-purple" } } },
              { name: "grid_icon", selector: { icon: { placeholder: "mdi:transmission-tower" } } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Batterie",
        icon: "mdi:home-battery",
        schema: [
          { name: "battery_entity", selector: power },
          { name: "battery_invert", selector: { boolean: {} } },
          { name: "battery_soc_entity", selector: power },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "battery_color", selector: { ui_color: { default_color: "teal" } } },
              { name: "battery_charge_color", selector: { ui_color: { default_color: "pink" } } },
              { name: "battery_icon", selector: { icon: { placeholder: "mdi:home-battery" } } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Haus",
        icon: "mdi:home-lightning-bolt",
        schema: [
          { name: "home_entity", selector: power },
          {
            type: "grid",
            name: "",
            schema: [
              { name: "home_color", selector: { ui_color: { default_color: "purple" } } },
              { name: "home_icon", selector: { icon: { placeholder: "mdi:home" } } },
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
          {
            type: "grid",
            name: "",
            schema: [
              { name: "icon", selector: { icon: {} } },
              { name: "color", selector: { ui_color: { default_color: "blue" } } },
              { name: "flow_animation", selector: { boolean: {} } },
              { name: "show_status", selector: { boolean: {} } },
              { name: "show_badge", selector: { boolean: {} } },
            ],
          },
        ],
      },
      {
        type: "expandable",
        name: "",
        title: "Zusammenfassung (heute)",
        icon: "mdi:sigma",
        schema: [
          { name: "show_summary", selector: { boolean: {} } },
          ...(summary
            ? [...summaryColorSchema(), { name: "decimals", selector: { number: { min: 0, max: 3, step: 1, mode: "box" } } }]
            : []),
        ],
      },
      interactionsSchema(),
    ];
  }
}

customElements.define("ha-moon-flow-card", HaMoonFlowCard);
customElements.define("ha-moon-flow-card-editor", HaMoonFlowCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "ha-moon-flow-card",
  name: "Moon Flow (Energiefluss)",
  description: "Aktueller Energiefluss zwischen Solar, Netz, Batterie und Haus mit Animation",
  preview: true,
});

console.info(`%c HA-MOON-FLOW-CARD %c v${VERSION} `, "background:#488fc2;color:#fff", "");
