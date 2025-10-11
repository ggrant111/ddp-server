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
      this.effects = await api.getEffects();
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
      <div class="hint" role="note">
        <p>Parameters shown adapt to the selected effect.</p>
      </div>
    `;

    // Populate effect options
    const effectSelect = document.getElementById("effect-id");
    effectSelect.innerHTML = this.effects
      .map((e) => `<option value="${e.id}">${e.name}</option>`)
      .join("");

    // Initial parameter setup
    this.renderParamsFor(effectSelect.value);
    effectSelect.onchange = () => this.renderParamsFor(effectSelect.value);
  }

  renderParamsFor(effectId) {
    const paramsWrap = document.getElementById("effect-params");
    if (!paramsWrap) return;

    paramsWrap.innerHTML = "";
    const meta = this.effects.find((e) => e.id === effectId);
    if (!meta) return;

    (meta.ui || []).forEach((field) => {
      const value = meta.params[field.key];
      paramsWrap.appendChild(this.buildParamRow(field, value));
    });
  }

  buildParamRow(field, value) {
    const wrap = document.createElement("div");
    wrap.className = "form__group";
    const id = `param-${field.key}`;
    let control = "";

    if (field.type === "color") {
      control = `<input id="${id}" name="${field.key}" type="color" class="form__color" value="${value}">`;
    } else if (field.type === "checkbox") {
      control = `<input id="${id}" name="${
        field.key
      }" type="checkbox" class="form__input" ${value ? "checked" : ""}>`;
    } else if (field.type === "select") {
      const opts = (field.options || [])
        .map((o) => `<option value="${o.value}">${o.label}</option>`)
        .join("");
      control = `<select id="${id}" name="${field.key}" class="form__select">${opts}</select>`;
    } else {
      const min = field.min != null ? `min="${field.min}"` : "";
      const max = field.max != null ? `max="${field.max}"` : "";
      const step = field.step != null ? `step="${field.step}"` : "";
      const val = value != null ? `value="${value}"` : "";
      control = `<input id="${id}" name="${field.key}" type="number" class="form__input" ${min} ${max} ${step} ${val}>`;
    }

    wrap.innerHTML = `
      <label for="${id}" class="form__label">${field.label}</label>
      ${control}
      ${field.help ? `<small class="form__help">${field.help}</small>` : ""}
    `;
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
        params[f.key] = Number(formData.get(f.key));
      } else {
        params[f.key] = formData.get(f.key);
      }
    });

    try {
      await api.applyEffect(targetType, targetId, effectId, params);
    } catch (error) {
      alert("Failed to apply effect: " + error.message);
    }
  }

  async handleStopEffect() {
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
    } catch (error) {
      alert("Failed to stop effect: " + error.message);
    }
  }
}
