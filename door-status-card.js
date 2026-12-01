// Door Status Card
// Doors with their security screens and locks as one tile each, plus motion
// sensors with when they last fired and a 24-hour activity strip.
const DSC_VERSION = "1.0.0";
console.info(`%c DOOR-STATUS-CARD %c v${DSC_VERSION} `, "color:#fff;background:#2e9d5b;font-weight:bold", "color:#2e9d5b;background:#fff;font-weight:bold");

const DSC_COL = { closed: "#2e9d5b", open: "#e5533d", scr: "#3d7fd9", warn: "#c98500", motion: "#f0a400" };

class DoorStatusCard extends HTMLElement {
  static getConfigElement() { return document.createElement("door-status-card-editor"); }
  static getStubConfig(hass) {
    const ids = Object.keys((hass && hass.states) || {});
    const doors = ids.filter(id => id.startsWith("binary_sensor.") && ["door", "garage_door", "opening"].includes(hass.states[id].attributes.device_class)).slice(0, 4).map(entity => ({ entity }));
    const motion = ids.filter(id => id.startsWith("binary_sensor.") && ["motion", "occupancy"].includes(hass.states[id].attributes.device_class)).slice(0, 3).map(entity => ({ entity }));
    return { type: "custom:door-status-card", title: "Doors", doors, motion };
  }

  setConfig(config) {
    if (!Array.isArray(config.doors) && !Array.isArray(config.motion)) throw new Error("door-status-card: add doors or motion sensors");
    const norm = JSON.stringify({ ...config, type: undefined });
    if (norm === this._norm) return;
    this._norm = norm;
    this._config = { hours: 24, battery_low: 20, ...config };
    this._built = false;
    this._lastKey = null;
    this._hist = null;
    this._fetchedAt = 0;
    if (this._hass) this.hass = this._hass;
  }
  getCardSize() { return 2 + Math.ceil(this._doors().length / 2) * 2 + (this._motion().length ? 2 : 0); }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }
  connectedCallback() { this._tick = setInterval(() => { this._lastKey = null; if (this._hass) this.hass = this._hass; }, 30000); }
  disconnectedCallback() { clearInterval(this._tick); }

  _doors() { return (this._config.doors || []).map(d => (typeof d === "string" ? { entity: d } : d)).filter(d => d && d.entity); }
  _motion() { return (this._config.motion || []).map(m => (typeof m === "string" ? { entity: m } : m)).filter(m => m && m.entity); }
  _st(id) { return id ? this._hass.states[id] : undefined; }
  _on(id) { const s = this._st(id); return !!s && ["on", "open", "opening"].includes(s.state); }
  _name(x) {
    if (x.name) return x.name;
    const s = this._st(x.entity);
    return ((s && s.attributes.friendly_name) || x.entity.split(".")[1]).replace(/\s*(sensor|open|detected|occupancy)$/i, "");
  }
  _since(id) {
    const s = this._st(id);
    if (!s) return "";
    const mins = Math.max(0, Math.floor((Date.now() - new Date(s.last_changed).getTime()) / 60000));
    if (mins < 1) return "now";
    if (mins < 60) return `${mins} min`;
    const h = Math.floor(mins / 60);
    return h < 24 ? `${h} h${mins % 60 ? " " + (mins % 60) + " min" : ""}` : `${Math.floor(h / 24)} d`;
  }
  _batLow(id) {
    const s = this._st(id);
    if (!s) return false;
    if (id.startsWith("binary_sensor.")) return s.state === "on";
    const v = parseFloat(s.state);
    return !isNaN(v) && v <= (this._config.battery_low ?? 20);
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    if (!this._built) { this._build(); this._built = true; }
    const ids = [];
    this._doors().forEach(d => ids.push(d.entity, d.screen, d.lock, d.battery, d.screen_battery));
    this._motion().forEach(m => ids.push(m.entity, m.battery));
    const key = JSON.stringify(ids.map(id => { const s = this._st(id); return s ? [s.state, s.last_changed] : null; }));
    if (key !== this._lastKey) { this._lastKey = key; this._render(); }
    if (this._motion().length && Date.now() - this._fetchedAt > 5 * 60 * 1000) this._fetch();
  }

  async _fetch() {
    this._fetchedAt = Date.now();
    const ids = this._motion().map(m => m.entity);
    const start = new Date(Date.now() - Math.max(1, this._config.hours || 24) * 3600000);
    try {
      const r = await this._hass.callWS({
        type: "history/history_during_period", start_time: start.toISOString(), entity_ids: ids,
        minimal_response: true, no_attributes: true, significant_changes_only: false,
      });
      this._hist = {};
      ids.forEach(id => {
        this._hist[id] = (r[id] || []).map(p => ({ s: p.s, t: (p.lu || p.lc || 0) * 1000 })).filter(p => p.t);
      });
    } catch (e) { this._hist = {}; }
    this._render();
  }

  _more(id) {
    if (!id) return;
    const ev = new Event("hass-more-info", { bubbles: true, composed: true });
    ev.detail = { entityId: id };
    this.dispatchEvent(ev);
  }

  _build() {
    const root = this.shadowRoot || this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>
      :host{display:block}
      ha-card{display:block;container-type:inline-size;padding:14px 16px 16px;color:var(--primary-text-color,#212121)}
      .head{display:flex;justify-content:space-between;align-items:center;gap:8px}
      .t{font-size:16px}
      .pill{font-size:11px;padding:3px 9px;border-radius:999px;white-space:nowrap}
      .pill.ok{background:rgba(46,157,91,.12);color:#1f7a45}.pill.scr{background:rgba(61,127,217,.12);color:#2a63b0}.pill.open{background:rgba(229,83,61,.12);color:#b8392a}
      .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px;margin-top:12px}
      button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent}
      .tile{position:relative;background:rgba(127,127,127,.06);border-radius:14px;padding:10px 11px;min-width:0;display:grid;grid-template-columns:34px minmax(0,1fr);gap:10px;align-items:center}
      .tile.open{background:rgba(229,83,61,.08)}.tile.scr{background:rgba(61,127,217,.08)}
      .d{width:34px;height:40px;display:block}
      .nm{font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .st{font-size:12px;color:var(--secondary-text-color,#727272);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .st.main{font-weight:500}
      .st.ok{color:#1f7a45}.st.open{color:#c2410c}.st.scr{color:#2a63b0}.st.warn{color:#a26a00}
      .sec{font-size:12px;color:var(--secondary-text-color,#727272);margin:14px 0 8px;display:flex;justify-content:space-between;gap:8px}
      .sec .warn{color:#a26a00}
      .mgrid{display:grid;grid-template-columns:repeat(var(--dsc-mcols,3),minmax(0,1fr));gap:8px}
      .m{background:rgba(127,127,127,.06);border-radius:14px;padding:9px 11px;min-width:0}
      .m.on{background:rgba(240,164,0,.12)}
      .m .k{display:flex;justify-content:space-between;gap:6px;font-size:13.5px;white-space:nowrap}
      .m .k b{font-weight:400;overflow:hidden;text-overflow:ellipsis}
      .m .k span{font-size:11.5px;color:var(--secondary-text-color,#727272)}
      .m .k span.now{color:#c2410c}
      .m svg{width:100%;height:16px;display:block;margin-top:6px}
      [hidden]{display:none!important}
      @container (max-width:440px){.grid{grid-template-columns:1fr 1fr}.tile{grid-template-columns:28px minmax(0,1fr);gap:8px;padding:9px}.d{width:28px;height:34px}.nm{font-size:13px}.mgrid{gap:6px}}
    </style>
    <ha-card>
      <div class="head"><span class="t" id="title"></span><span class="pill" id="pill"></span></div>
      <div class="grid" id="doors"></div>
      <div id="mwrap"><div class="sec"><span id="mhead"></span><span id="bat"></span></div><div class="mgrid" id="motion"></div></div>
    </ha-card>`;
    this._root = root;
    const $ = (id) => root.getElementById(id);
    this._$ = $;
    $("title").textContent = this._config.title || "Doors";
    $("mhead").textContent = `Motion · last ${Math.max(1, this._config.hours || 24)} h`;
    this._uid = Math.random().toString(36).slice(2, 7);
    this._dEls = this._doors().map(d => {
      const b = document.createElement("button");
      b.className = "tile";
      b.innerHTML = `<span class="art"></span><div style="min-width:0"><div class="nm"></div><div class="st main"></div><div class="st sub"></div></div>`;
      b.addEventListener("click", () => this._more(d.entity));
      $("doors").appendChild(b);
      return b;
    });
    $("doors").hidden = !this._dEls.length;
    this._mEls = this._motion().map(m => {
      const b = document.createElement("button");
      b.className = "m";
      b.innerHTML = `<div class="k"><b></b><span></span></div><svg viewBox="0 0 100 16" preserveAspectRatio="none"></svg>`;
      b.addEventListener("click", () => this._more(m.entity));
      $("motion").appendChild(b);
      return b;
    });
    $("mwrap").hidden = !this._mEls.length;
    $("motion").style.setProperty("--dsc-mcols", String(Math.min(4, Math.max(1, this._mEls.length))));
    if (!this._mEls.length) $("doors").style.marginBottom = "0";
  }

  _doorSvg(kind, open, screenShut, state) {
    const col = DSC_COL[state] || DSC_COL.closed, u = this._uid;
    if (kind === "garage") {
      const lines = open ? [18, 23] : [18, 23, 28, 33];
      return `<svg class="d" viewBox="0 0 34 40"><path d="M3 14 17 5l14 9v23H3z" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>${lines.map(y => `<line x1="7" y1="${y}" x2="27" y2="${y}" stroke="${col}" stroke-width="2.2"/>`).join("")}</svg>`;
    }
    let s = `<rect x="5" y="3" width="24" height="34" rx="1.5" fill="none" stroke="#b9c0c8" stroke-width="1.6"/><line x1="2" y1="37" x2="32" y2="37" stroke="#b9c0c8" stroke-width="1.6"/>`;
    if (!open) s += `<rect x="7" y="5" width="20" height="32" rx="1" fill="${col}" opacity=".9"/><circle cx="23" cy="21" r="1.4" fill="#fff"/>`;
    else s += `<rect x="7" y="5" width="20" height="32" fill="${col}" opacity=".08"/><path d="M7 5 L16 9 L16 39 L7 37 Z" fill="${col}" opacity=".9"/><circle cx="14" cy="23" r="1.2" fill="#fff"/>`;
    if (screenShut) s += `<rect x="9" y="7" width="16" height="28" fill="url(#m${u})" stroke="${DSC_COL.closed}" stroke-width="1.4"/>`;
    return `<svg class="d" viewBox="0 0 34 40"><defs><pattern id="m${u}" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M0 0h3M0 0v3" stroke="${DSC_COL.closed}" stroke-width=".5" opacity=".6"/></pattern></defs>${s}</svg>`;
  }

  _render() {
    if (!this._root) return;
    const $ = this._$;
    let nOpen = 0, nScr = 0;
    const lowBats = [];
    this._doors().forEach((d, i) => {
      const el = this._dEls[i];
      const s = this._st(d.entity);
      const unavailable = !s || ["unavailable", "unknown"].includes(s.state);
      const open = !unavailable && this._on(d.entity);
      const hasScreen = !!d.screen;
      const screenOpen = hasScreen && this._on(d.screen);
      const kind = d.kind || (d.entity.startsWith("cover.") || (s && s.attributes.device_class === "garage_door") ? "garage" : "door");
      let state, main, sub = [];
      if (unavailable) { state = "warn"; main = "Unavailable"; }
      else if (open && hasScreen && !screenOpen) { state = "scr"; main = `Open ${this._since(d.entity)}`.replace(/ now$/, ""); sub.push("screen shut"); nScr++; }
      else if (open) { state = "open"; main = `Open ${this._since(d.entity)}`.replace(/ now$/, ""); if (hasScreen) sub.push("screen open"); nOpen++; }
      else {
        state = "ok"; main = "Closed";
        if (hasScreen) sub.push(screenOpen ? "screen open" : "screen shut");
      }
      let lockWarn = false;
      if (d.lock) {
        const l = this._st(d.lock);
        const ls = l ? l.state : "unavailable";
        if (ls === "locked") sub.unshift("locked");
        else { sub.unshift(ls === "unlocked" ? "unlocked" : ls); lockWarn = true; }
      }
      if (d.battery && this._batLow(d.battery)) lowBats.push(this._name(d));
      if (d.screen_battery && this._batLow(d.screen_battery)) lowBats.push(`${this._name(d)} screen`);
      el.className = `tile${state === "scr" ? " scr" : state === "open" ? " open" : ""}`;
      el.querySelector(".art").innerHTML = this._doorSvg(kind, open, hasScreen && !screenOpen, state === "ok" ? "closed" : state);
      el.querySelector(".nm").textContent = this._name(d);
      const m = el.querySelector(".st.main");
      m.textContent = main;
      m.className = `st main ${state}`;
      const sb = el.querySelector(".st.sub");
      sb.textContent = sub.join(" · ") || " ";
      sb.className = `st sub${lockWarn || (state === "ok" && screenOpen) ? " warn" : ""}`;
    });

    const pill = $("pill");
    if (nOpen) { pill.className = "pill open"; pill.textContent = `${nOpen} open${nScr ? ` · ${nScr} behind screens` : ""}`; }
    else if (nScr) { pill.className = "pill scr"; pill.textContent = `${nScr} open behind screen${nScr > 1 ? "s" : ""}`; }
    else { pill.className = "pill ok"; pill.textContent = "All closed"; }
    pill.hidden = !this._dEls.length;

    // motion
    const hours = Math.max(1, this._config.hours || 24), t0 = Date.now() - hours * 3600000, span = Date.now() - t0;
    this._motion().forEach((mo, i) => {
      const el = this._mEls[i], on = this._on(mo.entity);
      if (mo.battery && this._batLow(mo.battery)) lowBats.push(this._name(mo));
      el.className = `m${on ? " on" : ""}`;
      el.querySelector("b").textContent = this._name(mo);
      const h = (this._hist && this._hist[mo.entity]) || [];
      let last = null;
      for (let k = h.length - 1; k >= 0; k--) if (h[k].s === "on") { last = h[k].t; break; }
      const tEl = el.querySelector(".k span");
      if (on) { tEl.textContent = "now"; tEl.className = "now"; }
      else if (last) {
        const mins = Math.floor((Date.now() - last) / 60000);
        tEl.textContent = mins < 1 ? "1 min" : mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h`;
        tEl.className = "";
      } else { tEl.textContent = this._hist ? `> ${hours} h` : ""; tEl.className = ""; }
      // activity strip: bars wherever the sensor was on
      let bars = `<rect width="100" height="16" rx="3" fill="rgba(127,127,127,.07)"/>`;
      h.forEach((p, k) => {
        if (p.s !== "on") return;
        const end = k + 1 < h.length ? h[k + 1].t : Date.now();
        const x = Math.max(0, (p.t - t0) / span * 100), w = Math.max(0.6, (end - Math.max(p.t, t0)) / span * 100);
        bars += `<rect x="${x.toFixed(2)}" y="3" width="${w.toFixed(2)}" height="10" fill="${DSC_COL.motion}"/>`;
      });
      el.querySelector("svg").innerHTML = bars;
    });

    const bat = $("bat");
    bat.textContent = lowBats.length ? `Battery low: ${lowBats.join(", ")}` : (this._doors().some(d => d.battery || d.screen_battery) || this._motion().some(m => m.battery) ? "Batteries OK" : "");
    bat.className = lowBats.length ? "warn" : "";
  }
}

const DSC_DOOR_SCHEMA = [
  { name: "name", selector: { text: {} } },
  { name: "entity", required: true, selector: { entity: { domain: ["binary_sensor", "cover"] } } },
  { name: "screen", selector: { entity: { domain: "binary_sensor" } } },
  { name: "lock", selector: { entity: { domain: "lock" } } },
  { name: "battery", selector: { entity: { domain: ["sensor", "binary_sensor"] } } },
  { name: "screen_battery", selector: { entity: { domain: ["sensor", "binary_sensor"] } } },
  { name: "kind", selector: { select: { mode: "dropdown", options: [{ value: "door", label: "Door" }, { value: "garage", label: "Garage door" }] } } },
];
const DSC_MOTION_SCHEMA = [
  { name: "name", selector: { text: {} } },
  { name: "entity", required: true, selector: { entity: { domain: "binary_sensor" } } },
  { name: "battery", selector: { entity: { domain: ["sensor", "binary_sensor"] } } },
];
const DSC_LABELS = {
  title: "Title", hours: "Motion history (hours)", battery_low: "Battery low at (%)", name: "Name", entity: "Sensor",
  screen: "Security screen sensor", lock: "Lock", battery: "Battery (sensor % or low flag)", screen_battery: "Screen sensor battery", kind: "Drawing",
};

class DoorStatusCardEditor extends HTMLElement {
  setConfig(config) {
    const norm = JSON.stringify({ ...config, type: undefined });
    if (norm === this._norm) return;
    this._norm = norm;
    this._config = { ...config };
    this._render();
  }
  set hass(hass) { this._hass = hass; (this._forms || []).forEach(f => (f.hass = hass)); }
  _emit() {
    const out = { ...this._config, type: this._config.type || "custom:door-status-card" };
    this._norm = JSON.stringify({ ...out, type: undefined });
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: out }, bubbles: true, composed: true }));
  }
  _list(key, schema, label) {
    const h = document.createElement("div");
    h.style.cssText = "font-weight:500;margin:16px 0 4px";
    h.textContent = label;
    this.appendChild(h);
    (this._config[key] || []).forEach((it0, i) => {
      const it = typeof it0 === "string" ? { entity: it0 } : it0;
      const box = document.createElement("details");
      box.style.cssText = "border:1px solid var(--divider-color);border-radius:12px;padding:8px 12px;margin-top:8px";
      const s = document.createElement("summary");
      s.style.cssText = "cursor:pointer;display:flex;justify-content:space-between;align-items:center";
      s.innerHTML = `<span>${it.name || it.entity || "New"}</span>`;
      const ctl = document.createElement("span");
      const mk = (lbl, fn) => { const b = document.createElement("mwc-button"); b.textContent = lbl; b.addEventListener("click", (e) => { e.preventDefault(); fn(); }); ctl.appendChild(b); };
      if (i > 0) mk("↑", () => { const a = [...this._config[key]]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; this._config[key] = a; this._emit(); this._render(); });
      mk("Remove", () => { this._config[key] = this._config[key].filter((_, k) => k !== i); this._emit(); this._render(); });
      s.appendChild(ctl);
      box.appendChild(s);
      const f = document.createElement("ha-form");
      f.computeLabel = (sc) => DSC_LABELS[sc.name] || sc.name;
      f.schema = schema;
      f.data = it;
      f.hass = this._hass;
      f.addEventListener("value-changed", (e) => {
        const n = { ...e.detail.value };
        Object.keys(n).forEach(k => { if (n[k] === "" || n[k] == null) delete n[k]; });
        this._config[key] = this._config[key].map((x, k) => (k === i ? n : x));
        this._emit();
      });
      box.appendChild(f);
      this._forms.push(f);
      this.appendChild(box);
    });
    const add = document.createElement("mwc-button");
    add.textContent = key === "doors" ? "Add door" : "Add motion sensor";
    add.addEventListener("click", () => { this._config[key] = [...(this._config[key] || []), {}]; this._emit(); this._render(); });
    this.appendChild(add);
  }
  _render() {
    this.innerHTML = "";
    this._forms = [];
    const top = document.createElement("ha-form");
    top.computeLabel = (s) => DSC_LABELS[s.name] || s.name;
    top.schema = [{ name: "title", selector: { text: {} } }, { name: "", type: "grid", schema: [
      { name: "hours", selector: { number: { mode: "box", min: 1, max: 168 } } },
      { name: "battery_low", selector: { number: { mode: "box", min: 1, max: 100 } } }] }];
    top.data = { hours: 24, battery_low: 20, ...this._config };
    top.hass = this._hass;
    top.addEventListener("value-changed", (e) => { this._config = { ...this._config, ...e.detail.value }; this._emit(); });
    this.appendChild(top);
    this._forms.push(top);
    this._list("doors", DSC_DOOR_SCHEMA, "Doors");
    this._list("motion", DSC_MOTION_SCHEMA, "Motion sensors");
  }
}

if (!customElements.get("door-status-card")) customElements.define("door-status-card", DoorStatusCard);
if (!customElements.get("door-status-card-editor")) customElements.define("door-status-card-editor", DoorStatusCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.find(c => c.type === "door-status-card")) {
  window.customCards.push({
    type: "door-status-card",
    name: "Door Status Card",
    description: "Doors with their security screens and locks as one tile each, plus motion sensors with last seen and a 24-hour activity strip.",
    preview: true,
    documentationURL: "https://github.com/mycrouch/door-status-card",
  });
}
