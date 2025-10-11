/**
 * Main application orchestrator
 */
import { api } from "./api.js";
import { Navigation } from "./components/Navigation.js";
import { PageManager } from "./components/PageManager.js";
import { Modal } from "./components/Modal.js";
import { DeviceManager } from "./components/DeviceManager.js";
import { VirtualManager } from "./components/VirtualManager.js";
import { EffectManager } from "./components/EffectManager.js";
import { SceneManager } from "./components/SceneManager.js";
import { ScheduleManager } from "./components/ScheduleManager.js";

class App {
  constructor() {
    this.navigation = new Navigation();
    this.pageManager = new PageManager();
    this.modal = new Modal();

    this.deviceManager = new DeviceManager("devices");
    this.virtualManager = new VirtualManager("virtuals");
    this.effectManager = new EffectManager();
    this.sceneManager = new SceneManager("scenes");
    this.scheduleManager = new ScheduleManager("schedules");

    this.devices = [];
    this.virtuals = [];
    this.effects = [];
  }

  async initialize() {
    try {
      // Load initial data
      await this.loadInitialData();

      // Initialize components
      await this.initializeComponents();

      // Setup form handlers
      this.setupFormHandlers();

      // Setup UI sections
      this.setupUISections();

      // Load initial page
      const initialPage = this.pageManager.getPageFromHash() || "dashboard";
      this.pageManager.loadPage(initialPage);

      // Make data available to page manager
      this.pageManager.virtuals = this.virtuals;

      // Update dashboard stats if page manager exposes it
      if (typeof this.pageManager.updateDashboardStats === "function") {
        try {
          this.pageManager.updateDashboardStats();
        } catch (err) {
          // ignore
        }
      }

      console.log("Application initialized successfully");
    } catch (error) {
      console.error("Failed to initialize application:", error);
    }
  }

  async checkHealth() {
    try {
      await api.getHealth();
      this.updateHealthStatus("healthy", "ok");
    } catch (error) {
      this.updateHealthStatus("unreachable", "bad");
    }
  }

  updateHealthStatus(text, className) {
    // Find either nav health or dashboard health
    const healthEl = document.getElementById("health") || document.getElementById("dashboard-health");
    if (!healthEl) return;

    // The visible text is usually in .status__text; fall back to the element itself
    const textEl = healthEl.querySelector(".status__text") || healthEl.querySelector(".status") || healthEl;
    textEl.textContent = text;

    // Ensure the outer .status container has the class
    const outer = healthEl.classList.contains("status") ? healthEl : healthEl.querySelector(".status") || healthEl;
    outer.className = `status ${className}`;
  }

  async loadInitialData() {
    try {
      [this.devices, this.virtuals, this.effects] = await Promise.all([
        api.getDevices(),
        api.getVirtuals(),
        api.getEffects(),
      ]);
    } catch (error) {
      console.error("Failed to load initial data:", error);
    }
  }

  async initializeComponents() {
    // Set data for components that need it
    this.virtualManager.setDevices(this.devices);
    this.effectManager.setDevices(this.devices);
    this.effectManager.setVirtuals(this.virtuals);
    this.scheduleManager.setDevices(this.devices);
    this.scheduleManager.setVirtuals(this.virtuals);
    this.scheduleManager.setEffects(this.effects);

    // Components will be initialized when their pages are loaded
    // No need to initialize them all at startup
  }

  setupFormHandlers() {
    // Use event delegation for dynamic forms
    document.addEventListener("submit", async (e) => {
      const form = e.target;

      if (form.id === "device-form") {
        e.preventDefault();
        const formData = new FormData(form);
        await this.deviceManager.handleFormSubmit(formData);
      } else if (form.id === "virtual-form") {
        e.preventDefault();
        const formData = new FormData(form);
        await this.virtualManager.handleFormSubmit(formData);
      } else if (form.id === "solid-form") {
        e.preventDefault();
        await this.handleSolidColorTest(form);
      } else if (form.id === "scene-form") {
        e.preventDefault();
        const formData = new FormData(form);
        await this.sceneManager.handleFormSubmit(formData);
      } else if (form.id === "sched-form") {
        e.preventDefault();
        const formData = new FormData(form);
        await this.scheduleManager.handleFormSubmit(formData);
      }
    });

    // Handle button clicks
    document.addEventListener("click", async (e) => {
      const button = e.target.closest("button");
      if (!button) return;

      if (button.id === "add-seg") {
        e.preventDefault();
        this.virtualManager.addSegmentRow();
      } else if (button.id === "save-from-active") {
        e.preventDefault();
        const form = document.getElementById("scene-form");
        const formData = new FormData(form);
        await this.sceneManager.handleSaveFromActive(formData);
      } else if (button.id === "activate-scene") {
        e.preventDefault();
        const form = document.getElementById("scene-form");
        const formData = new FormData(form);
        await this.sceneManager.handleActivateScene(formData);
      } else if (button.dataset.action === "add-device") {
        e.preventDefault();
        this.openDeviceModal();
      } else if (button.dataset.action === "add-virtual") {
        e.preventDefault();
        this.openVirtualModal();
      } else if (button.dataset.action === "add-scene") {
        e.preventDefault();
        this.openSceneModal();
      } else if (button.dataset.action === "add-schedule") {
        e.preventDefault();
        this.openScheduleModal();
      } else if (button.dataset.action === "add-effect") {
        e.preventDefault();
        this.openEffectModal();
      }
    });
  }

  setupUISections() {
    // Setup schedule mode fields
    this.scheduleManager.setupModeFields();
    this.scheduleManager.setupEffectFields();

    // Populate virtual select for solid color test
    this.updateSolidVirtualSelect();
  }

  updateSolidVirtualSelect() {
    const solidVirtualSel = document.getElementById("solid-virtual");
    if (solidVirtualSel) {
      solidVirtualSel.innerHTML = this.virtuals
        .map((v) => `<option value="${v.id}">${v.name} (${v.id})</option>`)
        .join("");
    }
  }

  async handleSolidColorTest(form) {
    const formData = new FormData(form);
    const virtualId = formData.get("virtualId");
    const color = formData.get("color");
    // intensity can be provided as a form field or separate range input
    let intensity = formData.get("intensity");
    if (!intensity) {
      const iEl = document.getElementById('solid-intensity');
      intensity = iEl ? iEl.value : 100;
    }
    intensity = Number(intensity) || 100;

    try {
      const virtual =
        this.virtuals.find((v) => v.id === virtualId) ||
        (await api.getVirtual(virtualId));

      if (!virtual) {
        alert("Virtual not found");
        return;
      }

      const total = (virtual.segments || []).reduce(
        (a, s) => a + (s.stop - s.start),
        0
      );

  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  const scale = Math.max(0, Math.min(1, intensity / 100));

      const bytes = new Uint8Array(total * 3);
      for (let i = 0; i < total; i++) {
        bytes[i * 3] = Math.round(r * scale);
        bytes[i * 3 + 1] = Math.round(g * scale);
        bytes[i * 3 + 2] = Math.round(b * scale);
      }

      const rgbBase64 = btoa(String.fromCharCode(...bytes));
      await api.sendVirtualFrame(virtualId, rgbBase64);
    } catch (error) {
      alert("Failed to send solid color: " + error.message);
    }
  }

  async refresh() {
    await this.loadInitialData();
    await this.initializeComponents();
    this.updateSolidVirtualSelect();

    // Update page manager data
    if (this.pageManager) {
      this.pageManager.virtuals = this.virtuals;
      if (typeof this.pageManager.updateDashboardStats === "function") {
        try {
          this.pageManager.updateDashboardStats();
        } catch (err) {}
      }
    }
  }

  // Modal methods
  openDeviceModal() {
    const content = `
      <form id="device-form" class="form">
        <div class="form__group">
          <label for="device-id" class="form__label">Device ID</label>
          <input
            id="device-id"
            name="id"
            type="text"
            class="form__input"
            placeholder="strip1"
            required
            aria-describedby="device-id-help"
          />
          <small id="device-id-help" class="form__help"
            >Unique identifier for the device</small
          >
        </div>
        
        <div class="form__group">
          <label for="device-name" class="form__label">Display Name</label>
          <input
            id="device-name"
            name="name"
            type="text"
            class="form__input"
            placeholder="Living Room"
            aria-describedby="device-name-help"
          />
          <small id="device-name-help" class="form__help"
            >Human-readable name for the device</small
          >
        </div>
        
        <div class="form__group">
          <label for="device-ip" class="form__label">IP Address</label>
          <input
            id="device-ip"
            name="ip"
            type="text"
            class="form__input"
            placeholder="192.168.1.50"
            required
            pattern="^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$"
            aria-describedby="device-ip-help"
          />
          <small id="device-ip-help" class="form__help"
            >Network address of the device</small
          >
        </div>
        
        <div class="form__group">
          <label for="device-leds" class="form__label">Number of LEDs</label>
          <input
            id="device-leds"
            name="numLeds"
            type="number"
            min="1"
            max="10000"
            class="form__input"
            placeholder="300"
            required
            aria-describedby="device-leds-help"
          />
          <small id="device-leds-help" class="form__help"
            >Total number of LEDs on this device</small
          >
        </div>
        
        <div style="display:flex;gap:var(--space-sm);justify-content:flex-end;">
          <button type="button" class="btn btn--secondary" onclick="window.app.modal.close()">
            Cancel
          </button>
          <button type="submit" class="btn btn--primary">
            <i class="fas fa-save"></i>
            Add Device
          </button>
        </div>
      </form>
    `;

    this.modal.open("Add Device", content, () => {
      // Setup form handler
      const form = document.getElementById("device-form");
      if (form) {
        form.onsubmit = async (e) => {
          e.preventDefault();
          const formData = new FormData(form);
          await this.deviceManager.handleFormSubmit(formData);
          this.modal.close();
        };
      }
    });
  }

  openVirtualModal() {
    const content = `
      <form id="virtual-form" class="form">
        <div class="form__group">
          <label for="virtual-id" class="form__label">Virtual ID</label>
          <input
            id="virtual-id"
            name="id"
            type="text"
            class="form__input"
            placeholder="v-upper"
            required
            aria-describedby="virtual-id-help"
          />
          <small id="virtual-id-help" class="form__help"
            >Unique identifier for the virtual device</small
          >
        </div>
        
        <div class="form__group">
          <label for="virtual-name" class="form__label">Display Name</label>
          <input
            id="virtual-name"
            name="name"
            type="text"
            class="form__input"
            placeholder="Upper Wall"
            aria-describedby="virtual-name-help"
          />
          <small id="virtual-name-help" class="form__help"
            >Human-readable name for the virtual device</small
          >
        </div>
        
        <div class="form__group">
          <label class="form__label">Segments</label>
          <div
            id="segments"
            class="segments"
            role="group"
            aria-label="Device segments"
          ></div>
          <button
            id="add-seg"
            type="button"
            class="btn btn--secondary btn--small"
          >
            <i class="fas fa-plus"></i>
            Add Segment
          </button>
        </div>
        
        <div style="display:flex;gap:var(--space-sm);justify-content:flex-end;">
          <button type="button" class="btn btn--secondary" onclick="window.app.modal.close()">
            Cancel
          </button>
          <button type="submit" class="btn btn--primary">
            <i class="fas fa-save"></i>
            Add Virtual Device
          </button>
        </div>
      </form>
    `;

    this.modal.open("Add Virtual Device", content, () => {
      // Setup form handler
      const form = document.getElementById("virtual-form");
      if (form) {
        form.onsubmit = async (e) => {
          e.preventDefault();
          const formData = new FormData(form);
          await this.virtualManager.handleFormSubmit(formData);
          this.modal.close();
        };
      }
    });
  }

  openSceneModal() {
    const content = `
      <form id="scene-form" class="form">
        <div class="form__group">
          <label for="scene-id" class="form__label">Scene ID</label>
          <input
            id="scene-id"
            name="id"
            type="text"
            class="form__input"
            placeholder="sunset"
            required
            aria-describedby="scene-id-help"
          />
          <small id="scene-id-help" class="form__help"
            >Unique identifier for the scene</small
          >
        </div>
        
        <div class="form__group">
          <label for="scene-name" class="form__label">Display Name</label>
          <input
            id="scene-name"
            name="name"
            type="text"
            class="form__input"
            placeholder="Sunset Scene"
            aria-describedby="scene-name-help"
          />
          <small id="scene-name-help" class="form__help"
            >Human-readable name for the scene</small
          >
        </div>
        
        <div class="form__group">
          <label class="form__label">Entries</label>
          <div id="scene-entries" style="margin-bottom:var(--space-sm);"></div>
          <div style="display:flex;gap:var(--space-sm);justify-content:flex-end;">
            <button type="button" id="add-scene-entry" class="btn btn--secondary">Add Entry</button>
          </div>
        </div>
        
        <div style="display:flex;gap:var(--space-sm);justify-content:flex-end;">
          <button type="button" class="btn btn--secondary" onclick="window.app.modal.close()">
            Cancel
          </button>
          <button type="submit" class="btn btn--primary">
            <i class="fas fa-save"></i>
            Add Scene
          </button>
        </div>
      </form>
    `;

    this.modal.open("Add Scene", content, () => {
      // Setup form handler
      const form = document.getElementById("scene-form");
      if (form) {
        form.onsubmit = async (e) => {
          e.preventDefault();
          const formData = new FormData(form);
          await this.sceneManager.handleFormSubmit(formData);
          this.modal.close();
        };
      }

      // Setup add entry button to open entry editor modal
      const addEntryBtn = document.getElementById("add-scene-entry");
      if (addEntryBtn) {
        addEntryBtn.onclick = (e) => {
          e.preventDefault();
          this.openSceneEntryModal();
        };
      }
    });
  }

  openSceneEntryModal(existingEntry = null, onSave = null) {
    // Build a small entry editor that reuses Effect metadata for params
    const effects = this.effects || [];
    const devices = this.devices || [];
    const virtuals = this.virtuals || [];

    const effectOptions = effects.map((e) => `<option value="${e.id}">${e.name}</option>`).join("");
    const deviceOptions = devices.map((d) => `<option value="${d.id}">${d.name} (${d.id})</option>`).join("");
    const virtualOptions = virtuals.map((v) => `<option value="${v.id}">${v.name} (${v.id})</option>`).join("");

    const content = `
      <form id="scene-entry-form" class="form">
        <div class="form__group">
          <label class="form__label">Target Type</label>
          <select name="targetType" id="entry-target-type" class="form__select">
            <option value="device">Device</option>
            <option value="virtual">Virtual</option>
          </select>
        </div>
        <div class="form__group">
          <label class="form__label">Target</label>
          <select name="targetId" id="entry-target-id" class="form__select">
            ${deviceOptions}
          </select>
        </div>
        <div class="form__group">
          <label class="form__label">Effect</label>
          <select name="effectId" id="entry-effect-id" class="form__select">
            ${effectOptions}
          </select>
        </div>
        <div id="entry-effect-params"></div>
        <div style="display:flex;gap:var(--space-sm);justify-content:flex-end;">
          <button type="button" class="btn btn--secondary" onclick="window.app.modal.close()">Cancel</button>
          <button type="submit" class="btn btn--primary">Save Entry</button>
        </div>
      </form>
    `;

    this.modal.open("Scene Entry", content, () => {
      const form = document.getElementById("scene-entry-form");

      // Helper to render params for effect
      const renderParamsFor = (effectId, values = {}) => {
        const wrap = document.getElementById("entry-effect-params");
        wrap.innerHTML = "";
        const meta = effects.find((e) => e.id === effectId);
        if (!meta) return;
        (meta.ui || []).forEach((field) => {
          const val = (values && values[field.key]) != null ? values[field.key] : meta.params[field.key];
          // Use same HTML as EffectManager.buildParamRow
          let control = '';
          const id = `entry-param-${field.key}`;
          if (field.type === 'color') {
            control = `<input id="${id}" name="${field.key}" type="color" class="form__color" value="${val}">`;
          } else if (field.type === 'checkbox') {
            control = `<input id="${id}" name="${field.key}" type="checkbox" class="form__input" ${val ? 'checked' : ''}>`;
          } else if (field.type === 'select') {
            const opts = (field.options || []).map(o => `<option value="${o.value}">${o.label}</option>`).join('');
            control = `<select id="${id}" name="${field.key}" class="form__select">${opts}</select>`;
          } else {
            const min = field.min != null ? `min="${field.min}"` : '';
            const max = field.max != null ? `max="${field.max}"` : '';
            const step = field.step != null ? `step="${field.step}"` : '';
            const valAttr = val != null ? `value="${val}"` : '';
            control = `<input id="${id}" name="${field.key}" type="number" class="form__input" ${min} ${max} ${step} ${valAttr}>`;
          }

          const div = document.createElement('div');
          div.className = 'form__group';
          div.innerHTML = `
            <label for="${id}" class="form__label">${field.label}</label>
            ${control}
            ${field.help ? `<small class="form__help">${field.help}</small>` : ''}
          `;
          wrap.appendChild(div);
        });
      };

      // Initial render
      const effSel = document.getElementById('entry-effect-id');
      renderParamsFor(effSel.value, existingEntry ? existingEntry.params : {});
      effSel.onchange = () => renderParamsFor(effSel.value, {});

      const targetTypeSel = document.getElementById('entry-target-type');
      const targetIdSel = document.getElementById('entry-target-id');
      targetTypeSel.onchange = () => {
        const isDevice = targetTypeSel.value === 'device';
        targetIdSel.innerHTML = isDevice ? deviceOptions : virtualOptions;
      };

      if (existingEntry) {
        form.querySelector('[name="targetType"]').value = existingEntry.targetType || 'device';
        // trigger target list
        targetTypeSel.onchange();
        form.querySelector('[name="targetId"]').value = existingEntry.targetId || '';
        form.querySelector('[name="effectId"]').value = existingEntry.effectId || '';
      }

      form.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const entry = {
          targetType: (fd.get('targetType') || '').trim(),
          targetId: (fd.get('targetId') || '').trim(),
          effectId: (fd.get('effectId') || '').trim(),
          params: {}
        };

        const meta = effects.find(e => e.id === entry.effectId);
        (meta?.ui || []).forEach(f => {
          if (f.type === 'checkbox') {
            entry.params[f.key] = form.querySelector(`[name="${f.key}"]`).checked;
          } else if (f.type === 'number') {
            entry.params[f.key] = Number(fd.get(f.key));
          } else {
            entry.params[f.key] = fd.get(f.key);
          }
        });

        // Call onSave if provided, else append to current scene form entries
        if (typeof onSave === 'function') {
          onSave(entry);
        } else {
          // Append to #scene-entries list in scene form
          const entriesWrap = document.getElementById('scene-entries');
          const idx = entriesWrap.children.length;
          const row = document.createElement('div');
          row.className = 'scene-entry-row';
          row.dataset.index = idx;
          row.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--space-sm);">
              <div>${entry.targetType} / ${entry.targetId} - ${entry.effectId}</div>
              <div>
                <button type="button" class="btn btn--secondary btn--tiny" data-edit-entry="${idx}">Edit</button>
                <button type="button" class="btn btn--secondary btn--tiny" data-del-entry="${idx}">Del</button>
              </div>
            </div>
          `;
          // store serialized entry on the dom node
          row.dataset.entry = JSON.stringify(entry);
          entriesWrap.appendChild(row);

          // attach edit/delete
          row.querySelector('[data-edit-entry]').onclick = () => {
            // open modal to edit
            this.openSceneEntryModal(JSON.parse(row.dataset.entry), (updated) => {
              row.dataset.entry = JSON.stringify(updated);
              row.querySelector('div').firstElementChild.textContent = `${updated.targetType} / ${updated.targetId} - ${updated.effectId}`;
              this.modal.close();
            });
          };
          row.querySelector('[data-del-entry]').onclick = () => {
            row.remove();
          };

          this.modal.close();
        }
      };
    });
  }

  openScheduleModal() {
    const content = `
      <form id="sched-form" class="form">
        <div class="form__group">
          <label for="sched-id" class="form__label">Schedule ID</label>
          <input
            id="sched-id"
            name="id"
            type="text"
            class="form__input"
            placeholder="morning-lights"
            required
            aria-describedby="sched-id-help"
          />
          <small id="sched-id-help" class="form__help"
            >Unique identifier for the schedule</small
          >
        </div>
        
        <div class="form__group">
          <label for="sched-name" class="form__label">Display Name</label>
          <input
            id="sched-name"
            name="name"
            type="text"
            class="form__input"
            placeholder="Morning Lights"
            aria-describedby="sched-name-help"
          />
          <small id="sched-name-help" class="form__help"
            >Human-readable name for the schedule</small
          >
        </div>
        
        <div class="form__group">
          <label for="sched-mode" class="form__label">Schedule Mode</label>
          <select name="mode" id="sched-mode" class="form__select" required>
            <option value="">Select mode...</option>
            <option value="once">Once</option>
            <option value="daily">Daily</option>
            <option value="interval">Interval</option>
            <option value="sunrise">Sunrise</option>
            <option value="sunset">Sunset</option>
          </select>
        </div>
        
        <div class="form__group mode-once" style="display: none;">
          <label for="sched-once-time" class="form__label">Date & Time</label>
          <input
            id="sched-once-time"
            name="onceTime"
            type="datetime-local"
            class="form__input"
          />
        </div>
        
        <div class="form__group mode-daily" style="display: none;">
          <label for="sched-daily-time" class="form__label">Time</label>
          <input
            id="sched-daily-time"
            name="dailyTime"
            type="time"
            class="form__input"
          />
        </div>
        
        <div class="form__group mode-sunrise mode-sunset" style="display: none;">
          <label for="sched-offset" class="form__label">Offset (minutes)</label>
          <input
            id="sched-offset"
            name="offsetMinutes"
            type="number"
            class="form__input"
            placeholder="0"
            value="0"
          />
          <small class="form__help">Positive for after, negative for before</small>
        </div>
        
        <div class="form__group mode-daily mode-sunrise mode-sunset" style="display: none;">
          <label class="form__label">Days</label>
          <div class="checkbox-group">
            <label class="checkbox-item">
              <input type="checkbox" name="days" value="0" />
              <span>Sunday</span>
            </label>
            <label class="checkbox-item">
              <input type="checkbox" name="days" value="1" />
              <span>Monday</span>
            </label>
            <label class="checkbox-item">
              <input type="checkbox" name="days" value="2" />
              <span>Tuesday</span>
            </label>
            <label class="checkbox-item">
              <input type="checkbox" name="days" value="3" />
              <span>Wednesday</span>
            </label>
            <label class="checkbox-item">
              <input type="checkbox" name="days" value="4" />
              <span>Thursday</span>
            </label>
            <label class="checkbox-item">
              <input type="checkbox" name="days" value="5" />
              <span>Friday</span>
            </label>
            <label class="checkbox-item">
              <input type="checkbox" name="days" value="6" />
              <span>Saturday</span>
            </label>
          </div>
        </div>
        
        <div class="form__group mode-interval" style="display: none;">
          <label for="sched-interval" class="form__label">Interval (seconds)</label>
          <input
            id="sched-interval"
            name="intervalSec"
            type="number"
            min="1"
            class="form__input"
            placeholder="3600"
          />
        </div>
        
        <div class="form__group">
          <label for="sched-duration" class="form__label">Duration (seconds)</label>
          <input
            id="sched-duration"
            name="durationSec"
            type="number"
            min="1"
            class="form__input"
            placeholder="300"
          />
          <small class="form__help">How long the schedule should run (optional)</small>
        </div>
        
        <div class="form__group">
          <label for="sched-scene" class="form__label">Scene</label>
          <select name="sceneId" id="sched-scene" class="form__select">
            <option value="">Select scene...</option>
          </select>
        </div>
        
        <div class="form__group">
          <label for="sched-effect" class="form__label">Effect</label>
          <select name="effectId" id="sched-effect" class="form__select">
            <option value="">Select effect...</option>
          </select>
        </div>
        
        <div style="display:flex;gap:var(--space-sm);justify-content:flex-end;">
          <button type="button" class="btn btn--secondary" onclick="window.app.modal.close()">
            Cancel
          </button>
          <button type="submit" class="btn btn--primary">
            <i class="fas fa-save"></i>
            Add Schedule
          </button>
        </div>
      </form>
    `;

    this.modal.open("Add Schedule", content, () => {
      // Setup form handler
      const form = document.getElementById("sched-form");
      if (form) {
        form.onsubmit = async (e) => {
          e.preventDefault();
          const formData = new FormData(form);
          await this.scheduleManager.handleFormSubmit(formData);
          this.modal.close();
        };
      }
    });
  }

  openEffectModal() {
    const content = `
      <form id="effects-form" class="form">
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
        <div style="display:flex;gap:var(--space-sm);justify-content:flex-end;">
          <button type="button" class="btn btn--secondary" onclick="window.app.modal.close()">
            Cancel
          </button>
          <button type="submit" class="btn btn--primary">
            <i class="fas fa-magic"></i>
            Apply Effect
          </button>
        </div>
      </form>
    `;

    this.modal.open("Apply Effect", content, () => {
      // Setup form handler
      const form = document.getElementById("effects-form");
      if (form) {
        form.onsubmit = async (e) => {
          e.preventDefault();
          const formData = new FormData(form);
          await this.effectManager.handleFormSubmit(formData);
          this.modal.close();
        };
      }
    });
  }
}

// Initialize the application when DOM is loaded
document.addEventListener("DOMContentLoaded", async () => {
  const app = new App();
  await app.initialize();

  // Ensure health indicator is updated after initialization
  try {
    await app.checkHealth();
  } catch {}

  // Make app globally available for debugging
  window.app = app;
});
