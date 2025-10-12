import { PreviewRenderer } from "../effectsPreview.js";
/**
 * Effect management component
 */
import { api } from "../api.js";

export class EffectManager {
  constructor() {
    this.container = null;
    this.effects = [];
    this.devices = [];
    this.virtuals = [];
  }

  async initialize() {
    try {
      // Fetch effects and infer UI schema from provided default params
      const rawEffects = await api.getEffects();
      this.effects = (rawEffects || []).map((e) => {
        const params = e.params || {};
        return {
          ...e,
          params,
          ui: this.inferUiFromParams(params),
        };
      });
      if (this.container) {
        this.render();
        this.attachEventListeners();
      }
    } catch (error) {
      console.error("Failed to initialize effects:", error);
    }
  }

  setDevices(devices) {
    this.devices = devices;
    this.updateTargetOptions();
  }

  setVirtuals(virtuals) {
    this.virtuals = virtuals;
    this.updateTargetOptions();
  }

  updateTargetOptions() {
    const targetSelect = document.getElementById("effect-target");
    const targetTypeSelect = document.querySelector(
      '#effects-form select[name="targetType"]'
    );

    if (!targetSelect || !targetTypeSelect) return;

    const isDevice = targetTypeSelect.value === "device";
    const data = isDevice ? this.devices : this.virtuals;

    if (!data || data.length === 0) {
      targetSelect.innerHTML = '<option value="">(no targets found)</option>';
      return;
    }

    targetSelect.innerHTML = data
      .map((x) => `<option value="${x.id}">${x.name} (${x.id})</option>`)
      .join("");
  }

  render() {
    if (!this.container) return;

    this.container.innerHTML = `
      <form id="effects-form" class="form card">
        <fieldset class="form__fieldset">
          <legend class="visually-hidden">Effect Configuration</legend>
          <div class="form__group">
            <label class="form__label">Target Type</label>
            <select name="targetType" class="form__select">
              <option value="device">Device</option>
              <option value="virtual">Virtual</option>
            </select>
          </div>
          <div class="form__group">
            <label class="form__label">Target</label>
            <select name="targetId" id="effect-target" class="form__select"></select>
          </div>
          <div class="form__group">
            <label class="form__label">Effect</label>
            <select name="effectId" id="effect-id" class="form__select"></select>
          </div>
          <div class="form__group">
            <label class="form__label">Preview</label>
            <canvas id="effect-preview" width="300" height="24" style="width:100%;height:24px;border:1px solid var(--border);"></canvas>
          </div>
          <div id="effect-params"></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--space-sm);">
            <button type="submit" class="btn btn--primary">
              <span class="btn__text">Apply</span>
            </button>
            <button type="button" id="stop-effect" class="btn btn--secondary">
              <span class="btn__text">Stop</span>
            </button>
          </div>
        </fieldset>
      </form>
      <div id="effects-streams" class="card" style="margin-top:var(--space-md);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--space-sm);flex-wrap:wrap;">
          <h3 style="margin:0;font-size:var(--font-size-lg);">Active Streams</h3>
          <div style="display:flex;gap:var(--space-sm);align-items:center;">
            <input type="text" id="scene-name" class="form__input" placeholder="Scene name" style="max-width:220px;">
            <button type="button" id="save-scene" class="btn btn--secondary btn--small"><span class="btn__text">Save to Scene</span></button>
          </div>
        </div>
        <div id="effects-streams-list" style="display:flex;flex-direction:column;gap:var(--space-sm);margin-top:var(--space-sm);"></div>
      </div>
    `;

    // Populate effect options
    const effectSelect = document.getElementById("effect-id");
    effectSelect.innerHTML = this.effects
      .map((e) => `<option value="${e.id}">${e.name}</option>`)
      .join("");

    // Populate target options
    this.updateTargetOptions();

    // Initial parameter setup
    this.renderParamsFor(effectSelect.value);
    effectSelect.onchange = () => this.renderParamsFor(effectSelect.value);

    // Start preview loop
    this.startPreviewLoop();

    // Load streams section
    this.refreshStreams();
    this.attachStreamsActions();
  }

  renderParamsFor(effectId) {
    const paramsWrap = document.getElementById("effect-params");
    if (!paramsWrap) return;

    paramsWrap.innerHTML = "";
    // compact inline layout with wrapping to save vertical space
    paramsWrap.style.display = "flex";
    paramsWrap.style.flexWrap = "wrap";
    paramsWrap.style.gap = "var(--space-sm)";
    const meta = this.effects.find((e) => e.id === effectId);
    if (!meta) return;

    (meta.ui || []).forEach((field) => {
      const value = meta.params[field.key];
      paramsWrap.appendChild(this.buildParamRow(field, value));
    });

    // Re-bind preview updates on input changes
    paramsWrap.addEventListener("input", () => {
      this.schedulePreview();
    });
    const effectSelect = document.getElementById("effect-id");
    if (effectSelect)
      effectSelect.addEventListener("change", () => this.schedulePreview());
  }

  buildParamRow(field, value) {
    const wrap = document.createElement("div");
    wrap.className = "form__group";
    const id = `param-${field.key}`;
    let control = "";

    if (field.type === "color") {
      const hex = Array.isArray(value)
        ? this.rgbArrayToHex(value)
        : typeof value === "string" && value.startsWith("#")
        ? value
        : "#ffffff";
      control = `<input id="${id}" name="${field.key}" type="color" class="form__color" value="${hex}">`;
    } else if (field.type === "checkbox") {
      const checked = value ? "checked" : "";
      control = `
        <label class="switch">
          <input id="${id}" name="${field.key}" type="checkbox" class="switch__input" ${checked}>
          <span class="switch__slider" aria-hidden="true"></span>
          <span class="switch__label">${field.label}</span>
        </label>
      `;
    } else if (field.type === "select") {
      const opts = (field.options || [])
        .map((o) => `<option value="${o.value}">${o.label}</option>`)
        .join("");
      control = `<select id="${id}" name="${field.key}" class="form__select">${opts}</select>`;
    } else if (field.type === "number") {
      const min = field.min != null ? `min="${field.min}"` : "";
      const max = field.max != null ? `max="${field.max}"` : "";
      const step = field.step != null ? `step="${field.step}"` : "";
      const val = value != null ? `value="${value}"` : "";
      const init = value != null ? String(value) : "";
      control = `
        <div class="form__inline" style="display:flex;align-items:center;gap:var(--space-xs);width:100%">
          <input id="${id}" name="${field.key}" type="range" class="form__input" ${min} ${max} ${step} ${val} style="flex:1 1 auto;" />
          <span class="form__value" style="min-width:3ch;text-align:right;">${init}</span>
        </div>
      `;
    } else {
      const min = field.min != null ? `min="${field.min}"` : "";
      const max = field.max != null ? `max="${field.max}"` : "";
      const step = field.step != null ? `step="${field.step}"` : "";
      const val = value != null ? `value="${value}"` : "";
      control = `<input id="${id}" name="${field.key}" type="range" class="form__input" ${min} ${max} ${step} ${val}>`;
    }

    if (field.type === "checkbox") {
      // Inline compact switch; no extra label block
      wrap.style.display = "inline-flex";
      wrap.style.alignItems = "center";
      wrap.style.gap = "var(--space-xs)";
      wrap.style.flex = "0 1 auto";
      wrap.innerHTML = `${control}${
        field.help ? `<small class="form__help">${field.help}</small>` : ""
      }`;
    } else {
      // Default: stacked label + control, allow to wrap in grid
      wrap.style.flex = "1 1 280px";
      wrap.innerHTML = `
      <label for="${id}" class="form__label">${field.label}</label>
      ${control}
      ${field.help ? `<small class="form__help">${field.help}</small>` : ""}
    `;
    }

    if (field.type === "number") {
      const inputEl = wrap.querySelector(`#${id}`);
      const valEl =
        inputEl && inputEl.parentElement
          ? inputEl.parentElement.querySelector(".form__value")
          : null;
      if (inputEl && valEl) {
        valEl.textContent = String(inputEl.value ?? "");
        inputEl.addEventListener("input", () => {
          valEl.textContent = String(inputEl.value);
        });
      }
    }
    return wrap;
  }

  attachEventListeners() {
    // Target type change
    const targetTypeSelect = document.querySelector(
      '#effects-form select[name="targetType"]'
    );
    if (targetTypeSelect) {
      targetTypeSelect.onchange = () => this.updateTargetOptions();
    }

    // Form submission
    const effectsForm = document.getElementById("effects-form");
    if (effectsForm) {
      effectsForm.onsubmit = async (e) => {
        e.preventDefault();
        await this.handleApplyEffect(e.target);
      };
    }

    // Stop button
    const stopButton = document.getElementById("stop-effect");
    if (stopButton) {
      stopButton.onclick = async () => {
        await this.handleStopEffect();
        this.refreshStreams();
      };
    }
  }

  async handleApplyEffect(form) {
    const formData = new FormData(form);
    const targetType = (formData.get("targetType") || "").trim();
    const targetId = (formData.get("targetId") || "").trim();
    const effectId = (formData.get("effectId") || "").trim();

    if (!targetType || !targetId || !effectId) {
      alert("Please select Target Type, Target, and Effect.");
      return;
    }

    // Collect parameters using schema
    const meta = this.effects.find((x) => x.id === effectId);
    const params = {};
    (meta?.ui || []).forEach((f) => {
      if (f.type === "checkbox") {
        params[f.key] = form.querySelector(`[name="${f.key}"]`).checked;
      } else if (f.type === "number") {
        const raw = formData.get(f.key);
        const num = raw === null || raw === "" ? undefined : Number(raw);
        if (typeof num === "number" && !Number.isNaN(num)) {
          params[f.key] = num;
        }
      } else if (f.type === "color") {
        const hex = String(formData.get(f.key) || "#000000");
        params[f.key] = this.hexToRgbArray(hex);
      } else {
        params[f.key] = formData.get(f.key);
      }
    });

    try {
      await api.applyEffect(targetType, targetId, effectId, params);
      // After applying, refresh streams and dashboard immediately
      if (window.app) {
        if (
          window.app.streamManager &&
          typeof window.app.streamManager.refresh === "function"
        ) {
          window.app.streamManager.refresh().catch(() => {});
        }
        if (
          window.app.pageManager &&
          typeof window.app.pageManager.updateDashboardStats === "function"
        ) {
          try {
            window.app.pageManager.updateDashboardStats();
          } catch {}
        }
      }
      // Effects page streams refresh
      this.refreshStreams();
    } catch (error) {
      alert("Failed to apply effect: " + error.message);
    }
  }

  // ===== Preview helpers =====
  collectCurrentParams() {
    const form = document.getElementById("effects-form");
    const effectId = (
      form.querySelector('[name="effectId"]').value || ""
    ).trim();
    const meta = this.effects.find((x) => x.id === effectId);
    const formData = new FormData(form);
    const params = {};
    (meta?.ui || []).forEach((f) => {
      if (f.type === "checkbox") {
        params[f.key] = form.querySelector(`[name="${f.key}"]`).checked;
      } else if (f.type === "number") {
        const raw = formData.get(f.key);
        const num = raw === null || raw === "" ? undefined : Number(raw);
        if (typeof num === "number" && !Number.isNaN(num)) params[f.key] = num;
      } else if (f.type === "color") {
        const hex = String(formData.get(f.key) || "#000000");
        params[f.key] = this.hexToRgbArray(hex);
      } else {
        params[f.key] = formData.get(f.key);
      }
    });
    return { effectId, params };
  }

  startPreviewLoop() {
    if (this._previewRunning) return;
    this._previewRunning = true;
    this._lastPreviewAt = 0;
    // Prefer SSE for active stream previews to avoid polling
    this.openPreviewSse();
  }

  stopPreviewLoop() {
    this._previewRunning = false;
    if (this._previewRaf) cancelAnimationFrame(this._previewRaf);
    this._previewRaf = null;
    if (this._sse) {
      try {
        this._sse.close();
      } catch {}
      this._sse = null;
    }
  }

  schedulePreview() {
    this._lastPreviewAt = 0; // force next tick
  }

  async updatePreview(nowMs) {
    const canvas = document.getElementById("effect-preview");
    const effectSelect = document.getElementById("effect-id");
    if (!canvas || !effectSelect) return;
    const ctx = canvas.getContext("2d");
    const { effectId, params } = this.collectCurrentParams();
    if (!effectId) return;

    const n = 60;
    const t = (nowMs || performance.now()) / 1000;
    let resp;
    try {
      resp = await api.previewEffect(effectId, params, n, t);
    } catch {
      return;
    }
    const rgb = (resp && resp.rgb) || [];
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    // Draw as vertical bars across width mapped to n LEDs
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      const r = rgb[o] | 0;
      const g = rgb[o + 1] | 0;
      const b = rgb[o + 2] | 0;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      const x0 = Math.floor((i * w) / n);
      const x1 = Math.floor(((i + 1) * w) / n);
      ctx.fillRect(x0, 0, Math.max(1, x1 - x0), h);
    }
  }

  openPreviewSse() {
    // Switch to purely client-side preview rendering; no network calls
    try {
      if (this._sse) {
        try {
          this._sse.close();
        } catch {}
        this._sse = null;
      }
      if (!this._renderer) this._renderer = new PreviewRenderer();
      const step = () => {
        if (!this._previewRunning) return;
        const effectSelect = document.getElementById("effect-id");
        const canvas = document.getElementById("effect-preview");
        if (effectSelect && canvas) {
          const ctx = canvas.getContext("2d");
          const w = canvas.width,
            h = canvas.height;
          const effectId = effectSelect.value;
          const meta = this.effects.find((e) => e.id === effectId) || {};
          const params = meta.params || {};
          const n = 60; // fixed preview size
          const t = performance.now() / 1000;
          const rgb = this._renderer.render(effectId, n, t, params);
          ctx.clearRect(0, 0, w, h);
          for (let i = 0; i < n; i++) {
            const o = i * 3;
            const r = rgb[o] | 0,
              g = rgb[o + 1] | 0,
              b = rgb[o + 2] | 0;
            ctx.fillStyle = `rgb(${r},${g},${b})`;
            const x0 = Math.floor((i * w) / n);
            const x1 = Math.floor(((i + 1) * w) / n);
            ctx.fillRect(x0, 0, Math.max(1, x1 - x0), h);
          }
        }
        this._previewRaf = requestAnimationFrame(step);
      };
      this._previewRaf = requestAnimationFrame(step);
    } catch {}
  }
}

// ===== Streams section (preview + save to scene) =====
EffectManager.prototype.attachStreamsActions = function () {
  const saveBtn = document.getElementById("save-scene");
  if (saveBtn) {
    saveBtn.onclick = async () => {
      const input = document.getElementById("scene-name");
      const name = (input && input.value.trim()) || "Untitled";
      try {
        await api.saveActiveScene(
          name.toLowerCase().replace(/\s+/g, "-"),
          name
        );
        input.value = "";
        alert("Scene saved.");
      } catch (e) {
        alert("Failed to save scene: " + (e?.message || e));
      }
    };
  }
};

EffectManager.prototype.refreshStreams = async function () {
  const list = document.getElementById("effects-streams-list");
  if (!list) return;
  try {
    const data = await api.getStreams();
    const streams = (data && data.streams) || [];
    this._lastStreams = streams;
    if (!streams.length) {
      list.innerHTML = `<div class="hint"><p>No active streams.</p></div>`;
      return;
    }
    list.innerHTML = streams
      .map((s) => {
        const key = `${s.targetType}:${s.targetId}`;
        const title = `${s.targetType} • ${s.targetId} • ${s.effectId}`;
        return `
          <div class="stream-item" data-key="${key}" style="display:flex;align-items:center;gap:var(--space-sm);flex-wrap:wrap;">
            <div style="flex:1 1 220px;min-width:220px;display:flex;flex-direction:column;gap:4px;">
              <strong style="font-size:var(--font-size-sm);">${title}</strong>
              <small style="color:var(--color-text-tertiary);">LEDs: ${
                s.leds ?? "?"
              }</small>
            </div>
            <canvas class="stream-preview" width="300" height="16" style="flex:2 1 260px;min-width:200px;height:16px;border:1px solid var(--color-border-primary);"></canvas>
            <button type="button" class="btn btn--primary btn--small stream-edit" data-key="${key}">Edit</button>
            <button type="button" class="btn btn--secondary btn--small stream-stop" data-tt="${
              s.targetType
            }" data-tid="${s.targetId}">Stop</button>
          </div>
        `;
      })
      .join("");

    // wire stop buttons
    list.querySelectorAll(".stream-stop").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const tt = btn.getAttribute("data-tt");
        const tid = btn.getAttribute("data-tid");
        try {
          await api.stopStream(tt, tid);
          await this.refreshStreams();
        } catch (e) {
          alert("Failed to stop: " + (e?.message || e));
        }
      });
    });

    // wire edit buttons
    list.querySelectorAll(".stream-edit").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-key");
        const s = (this._lastStreams || []).find(
          (x) => `${x.targetType}:${x.targetId}` === key
        );
        if (s) this.loadStreamIntoForm(s);
      });
    });

    // kick off preview animation for each canvas
    this.animateStreamPreviews();
  } catch (e) {
    list.innerHTML = `<div class="hint"><p>Failed to load streams.</p></div>`;
  }
};

EffectManager.prototype.animateStreamPreviews = function () {
  const canvases = Array.from(
    document.querySelectorAll("#effects-streams-list .stream-preview")
  );
  if (!this._renderer && typeof PreviewRenderer === "function") {
    try {
      this._renderer = new PreviewRenderer();
    } catch {}
  }
  // Subscribe to SSE for active streams if not already
  if (!this._activeSse) {
    try {
      const src = new EventSource("/api/preview/active");
      this._activeSse = src;
      src.addEventListener("active", (ev) => {
        try {
          const data = JSON.parse(ev.data || "{}");
          const active = data.active || {};
          this._sseActiveStreams = Object.entries(active).map(([key, cfg]) => ({
            key,
            targetType: key.split(":")[0],
            targetId: key.split(":")[1],
            effectId: cfg.effectId,
            params: cfg.params || {},
            startedAt: cfg.startedAt || null,
          }));
        } catch {}
      });
      src.onerror = () => {
        try {
          src.close();
        } catch {}
        this._activeSse = null;
      };
    } catch {}
  }
  const step = (now) => {
    const t = (now || performance.now()) / 1000;
    const streams = this._sseActiveStreams || [];
    const byKey = new Map(
      streams.map((s) => [`${s.targetType}:${s.targetId}`, s])
    );
    canvases.forEach((cv) => {
      const row = cv.closest(".stream-item");
      if (!row) return;
      const key = row.getAttribute("data-key") || "";
      const s = byKey.get(key);
      if (!s || !this._renderer) return;
      const ctx = cv.getContext("2d");
      const w = cv.width,
        h = cv.height;
      const n = Math.max(1, Math.min(300, s.leds || 60));
      const rgb = this._renderer.render(s.effectId, n, t, s.params || {});
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < n; i++) {
        const o = i * 3;
        const r = rgb[o] | 0,
          g = rgb[o + 1] | 0,
          b = rgb[o + 2] | 0;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        const x0 = Math.floor((i * w) / n);
        const x1 = Math.floor(((i + 1) * w) / n);
        ctx.fillRect(x0, 0, Math.max(1, x1 - x0), h);
      }
    });
    this._streamsRaf = requestAnimationFrame(step);
  };
  if (this._streamsRaf) cancelAnimationFrame(this._streamsRaf);
  this._streamsRaf = requestAnimationFrame(step);
};

EffectManager.prototype.handleStopEffect = async function () {
  const form = document.getElementById("effects-form");
  const formData = new FormData(form);
  const targetType = (formData.get("targetType") || "").trim();
  const targetId = (formData.get("targetId") || "").trim();

  if (!targetType || !targetId) {
    alert("Select a target to stop.");
    return;
  }

  try {
    await api.stopEffect(targetType, targetId);
    if (window.app) {
      if (
        window.app.streamManager &&
        typeof window.app.streamManager.refresh === "function"
      ) {
        window.app.streamManager.refresh().catch(() => {});
      }
      if (
        window.app.pageManager &&
        typeof window.app.pageManager.updateDashboardStats === "function"
      ) {
        try {
          window.app.pageManager.updateDashboardStats();
        } catch {}
      }
    }
    this.refreshStreams();
  } catch (error) {
    alert("Failed to stop effect: " + error.message);
  }
};

EffectManager.prototype.loadStreamIntoForm = function (s) {
  try {
    const ttSel = document.querySelector(
      '#effects-form select[name="targetType"]'
    );
    const targetSel = document.getElementById("effect-target");
    const effectSel = document.getElementById("effect-id");
    if (!ttSel || !targetSel || !effectSel) return;

    // Target type and target id
    ttSel.value = s.targetType;
    this.updateTargetOptions();
    targetSel.value = s.targetId;

    // Effect
    effectSel.value = s.effectId;
    this.renderParamsFor(s.effectId);

    // Params
    const meta = this.effects.find((e) => e.id === s.effectId);
    (meta?.ui || []).forEach((f) => {
      const el = document.querySelector(`#effects-form [name="${f.key}"]`);
      if (!el) return;
      const v = s.params ? s.params[f.key] : undefined;
      if (f.type === "checkbox") {
        el.checked = Boolean(v);
      } else if (f.type === "number") {
        if (typeof v === "number") {
          el.value = String(v);
          const valEl = el.parentElement?.querySelector?.(".form__value");
          if (valEl) valEl.textContent = String(v);
        }
      } else if (f.type === "color") {
        const hex = Array.isArray(v)
          ? this.rgbArrayToHex(v)
          : typeof v === "string"
          ? v
          : "#ffffff";
        el.value = hex;
      } else {
        if (v != null) el.value = String(v);
      }
    });

    this.schedulePreview();
    document.getElementById("effects-form")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  } catch {}
};

// ===== Prototype helpers on EffectManager =====
EffectManager.prototype.toLabel = function (key) {
  return String(key)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .replace(/^./, (s) => s.toUpperCase());
};

EffectManager.prototype.inferUiFromParams = function (params) {
  const fields = [];
  const entries = Object.entries(params || {});
  for (const [key, value] of entries) {
    fields.push(this.guessFieldDefinition(key, value));
  }
  return fields;
};

EffectManager.prototype.guessFieldDefinition = function (key, value) {
  const label = this.toLabel(key);
  // Color: array of 3 ints 0..255
  if (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((v) => typeof v === "number")
  ) {
    return { key, label, type: "color" };
  }
  // Boolean
  if (typeof value === "boolean") {
    return { key, label, type: "checkbox" };
  }
  // Numbers with common ranges
  if (typeof value === "number") {
    const name = String(key).toLowerCase();
    const def = { key, label, type: "number", step: 1 };
    if (name.includes("brightness")) return { ...def, min: 0, max: 255 };
    if (name.includes("speed")) return { ...def, min: 0, max: 100 };
    if (
      [
        "density",
        "sparklebias",
        "traildecay",
        "spacing",
        "flameheight",
        "cooling",
        "floor",
      ].some((k) => name.includes(k))
    ) {
      return { ...def, min: 0, max: 1, step: 0.01 };
    }
    if (
      ["tail", "gap", "meteorsize", "wavelength"].some((k) => name.includes(k))
    ) {
      return { ...def, min: 1, step: 1 };
    }
    return def;
  }
  // Fallback to text
  return { key, label, type: "text" };
};

EffectManager.prototype.rgbArrayToHex = function (arr) {
  const clamp = (n) => Math.max(0, Math.min(255, n | 0));
  const toHex = (n) => clamp(n).toString(16).padStart(2, "0");
  const [r, g, b] = Array.isArray(arr) ? arr : [255, 255, 255];
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
};

EffectManager.prototype.hexToRgbArray = function (hex) {
  const s = String(hex || "").trim();
  const m = s.match(/^#?([\da-fA-F]{2})([\da-fA-F]{2})([\da-fA-F]{2})$/);
  if (!m) return [255, 255, 255];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
};
