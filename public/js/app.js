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
import { StreamManager } from "./components/StreamManager.js";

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
    this.streamManager = new StreamManager("streams");

    // Expose API client on the App instance for components and console access
    this.api = api;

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

      // Make data available to page manager
      this.pageManager.virtuals = this.virtuals;

      // Load initial page
      const initialPage = this.pageManager.getPageFromHash() || "dashboard";
      this.pageManager.loadPage(initialPage);

      // Update dashboard stats after data is loaded and page is rendered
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
      // Also update dashboard health status if available
      if (
        this.pageManager &&
        typeof this.pageManager.updateHealthStatus === "function"
      ) {
        this.pageManager.updateHealthStatus("healthy", "ok");
      }
    } catch (error) {
      this.updateHealthStatus("unreachable", "bad");
      // Also update dashboard health status if available
      if (
        this.pageManager &&
        typeof this.pageManager.updateHealthStatus === "function"
      ) {
        this.pageManager.updateHealthStatus("unreachable", "bad");
      }
    }
  }

  updateHealthStatus(text, className) {
    // Find either nav health or dashboard health
    const healthEl =
      document.getElementById("health") ||
      document.getElementById("dashboard-health");
    if (!healthEl) return;

    // The visible text is usually in .status__text; fall back to the element itself
    const textEl =
      healthEl.querySelector(".status__text") ||
      healthEl.querySelector(".status") ||
      healthEl;
    textEl.textContent = text;

    // Ensure the outer .status container has the class
    const outer = healthEl.classList.contains("status")
      ? healthEl
      : healthEl.querySelector(".status") || healthEl;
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
      console.log(
        "Form submitted:",
        form.id,
        "Has onsubmit handler:",
        !!form.onsubmit
      );

      // Note: device and virtual modals now use buttons instead of forms
      if (form.id === "solid-form") {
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

      console.log("Button clicked:", button.id, button.dataset.action, button);

      if (button.id === "add-seg") {
        // Handled by modal's local onclick; avoid duplicating here
        e.preventDefault();
        return;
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
        console.log("Opening device modal");
        this.openDeviceModal();
      } else if (button.dataset.action === "add-virtual") {
        e.preventDefault();
        console.log("Opening virtual modal");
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
      const iEl = document.getElementById("solid-intensity");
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
  openDeviceModal(editingDevice = null) {
    const isEditing = !!editingDevice;
    const title = isEditing ? "Edit Device" : "Add Device";
    const buttonText = isEditing ? "Update Device" : "Add Device";

    const content = `
      <div class="form" id="device-form" data-editing="${
        isEditing ? editingDevice.id : ""
      }">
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
            value="${isEditing ? editingDevice.id : ""}"
            ${isEditing ? "disabled" : ""}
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
            value="${isEditing ? editingDevice.name || editingDevice.id : ""}"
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
            value="${isEditing ? editingDevice.ip : ""}"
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
            value="${isEditing ? editingDevice.numLeds : ""}"
          />
          <small id="device-leds-help" class="form__help"
            >Total number of LEDs on this device</small
          >
        </div>
        
        <div style="display:flex;gap:var(--space-sm);justify-content:flex-end;">
          <button type="button" class="btn btn--secondary" onclick="window.app.modal.close()">
            Cancel
          </button>
          <button type="button" id="add-device-btn" class="btn btn--primary">
            <i class="fas fa-save"></i>
            ${buttonText}
          </button>
        </div>
      </div>
    `;

    this.modal.open(title, content, () => {
      // Setup button click handler
      const addBtn = document.getElementById("add-device-btn");
      if (addBtn) {
        addBtn.onclick = async () => {
          await this.handleAddDevice();
        };
      }
    });
  }

  async handleAddDevice() {
    const form = document.getElementById("device-form");
    const isEditing = !!form.dataset.editing;
    const editingId = form.dataset.editing;

    const id = document.getElementById("device-id").value.trim();
    const name = document.getElementById("device-name").value.trim();
    const ip = document.getElementById("device-ip").value.trim();
    const numLeds = parseInt(document.getElementById("device-leds").value);

    // Validation
    if (!id) {
      alert("Device ID is required");
      return;
    }
    if (!ip) {
      alert("IP address is required");
      return;
    }
    if (!numLeds || numLeds < 1) {
      alert("Number of LEDs must be at least 1");
      return;
    }

    try {
      const deviceData = { id, name: name || id, ip, numLeds };

      if (isEditing) {
        await api.updateDevice(editingId, deviceData);
      } else {
        await api.createDevice(deviceData);
      }

      // Refresh the device list
      await this.deviceManager.refresh();
      this.modal.close();
    } catch (error) {
      alert(
        `Failed to ${isEditing ? "update" : "add"} device: ` + error.message
      );
    }
  }

  openVirtualModal(editingVirtual = null) {
    console.log("openVirtualModal called with:", editingVirtual);
    const isEditing = !!editingVirtual;
    const title = isEditing ? "Edit Virtual Device" : "Add Virtual Device";
    const buttonText = isEditing
      ? "Update Virtual Device"
      : "Add Virtual Device";

    const content = `
      <div class="form" id="virtual-form" data-editing="${
        isEditing ? editingVirtual.id : ""
      }">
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
            value="${isEditing ? editingVirtual.id : ""}"
            ${isEditing ? "disabled" : ""}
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
            value="${isEditing ? editingVirtual.name || editingVirtual.id : ""}"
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
          <button type="button" id="add-virtual-btn" class="btn btn--primary">
            <i class="fas fa-save"></i>
            ${buttonText}
          </button>
        </div>
      </div>
    `;

    this.modal.open(title, content, () => {
      // Setup button click handlers
      const addBtn = document.getElementById("add-virtual-btn");
      const addSegBtn = document.getElementById("add-seg");

      if (addBtn) {
        addBtn.onclick = async () => {
          console.log("Add virtual button clicked");
          await this.handleAddVirtual();
        };
      } else {
        console.error("Add virtual button not found!");
      }

      if (addSegBtn) {
        addSegBtn.onclick = () => {
          this.addVirtualSegment();
        };
      }

      // If editing, populate segments
      if (isEditing && editingVirtual.segments) {
        const segmentsDiv = document.getElementById("segments");
        segmentsDiv.innerHTML = "";
        editingVirtual.segments.forEach((segment) => {
          this.addVirtualSegment(segment);
        });
      }
    });
  }

  async handleAddVirtual() {
    console.log("handleAddVirtual called");
    const form = document.getElementById("virtual-form");
    const isEditing = !!form.dataset.editing;
    const editingId = form.dataset.editing;

    const id = document.getElementById("virtual-id").value.trim();
    const name = document.getElementById("virtual-name").value.trim();

    console.log("Virtual data:", { id, name, isEditing, editingId });

    // Validation
    if (!id) {
      alert("Virtual ID is required");
      return;
    }

    // Collect segments
    const rows = document.querySelectorAll("#segments .form__group");
    const segments = [];
    console.log("Found segment rows:", rows.length);

    rows.forEach((row) => {
      const deviceId = row.querySelector('select[name="deviceId"]')?.value;
      const start = row.querySelector('input[name="start"]')?.value;
      const stop = row.querySelector('input[name="stop"]')?.value;

      console.log("Segment data:", { deviceId, start, stop });

      if (deviceId && start && stop) {
        segments.push({
          deviceId,
          start: Number(start),
          stop: Number(stop),
        });
      }
    });

    console.log("Collected segments:", segments);

    if (segments.length === 0) {
      alert("At least one segment is required");
      return;
    }

    // Client-side validation: prevent overlapping segments on same device
    try {
      // Proceed to save (cross-virtual overlaps are allowed; server validates within-virtual only)
      const virtualData = { id, name: name || id, segments };
      console.log("Sending virtual data:", virtualData);

      if (isEditing) {
        console.log("Updating virtual device");
        await api.updateVirtual(editingId, virtualData);
      } else {
        console.log("Creating virtual device");
        await api.createVirtual(virtualData);
      }

      console.log("Virtual device saved successfully");
      // Refresh the virtual list
      await this.virtualManager.refresh();
      this.modal.close();
    } catch (error) {
      console.error("Error saving virtual device:", error);
      alert(
        `Failed to ${isEditing ? "update" : "add"} virtual device: ` +
          error.message
      );
    }
  }

  addVirtualSegment(segmentData = { deviceId: "", start: "", stop: "" }) {
    const segmentsDiv = document.getElementById("segments");
    if (!segmentsDiv) return;

    const segmentDiv = document.createElement("div");
    segmentDiv.className = "form__group";
    segmentDiv.innerHTML = `
      <div style="display:flex;gap:var(--space-sm);align-items:end;">
        <div style="flex:1;">
          <label class="form__label">Device</label>
          <select name="deviceId" class="form__select" required>
            <option value="">Select device...</option>
            ${this.devices
              .map(
                (d) =>
                  `<option value="${d.id}" ${
                    d.id === segmentData.deviceId ? "selected" : ""
                  }>${d.name} (${d.id})</option>`
              )
              .join("")}
          </select>
        </div>
        <div style="flex:1;">
          <label class="form__label">Start LED</label>
          <input name="start" type="number" class="form__input" placeholder="0" min="0" required value="${
            segmentData.start || ""
          }" />
        </div>
        <div style="flex:1;">
          <label class="form__label">End LED</label>
          <input name="stop" type="number" class="form__input" placeholder="100" min="1" required value="${
            segmentData.stop || ""
          }" />
        </div>
        <div>
          <button type="button" class="btn btn--secondary btn--small" onclick="this.parentElement.parentElement.remove()">
            <i class="fas fa-trash"></i>
          </button>
        </div>
      </div>
    `;

    segmentsDiv.appendChild(segmentDiv);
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

    const effectOptions = effects
      .map((e) => `<option value="${e.id}">${e.name}</option>`)
      .join("");
    const deviceOptions = devices
      .map((d) => `<option value="${d.id}">${d.name} (${d.id})</option>`)
      .join("");
    const virtualOptions = virtuals
      .map((v) => `<option value="${v.id}">${v.name} (${v.id})</option>`)
      .join("");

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
          const val =
            (values && values[field.key]) != null
              ? values[field.key]
              : meta.params[field.key];
          // Use same HTML as EffectManager.buildParamRow
          let control = "";
          const id = `entry-param-${field.key}`;
          if (field.type === "color") {
            control = `<input id="${id}" name="${field.key}" type="color" class="form__color" value="${val}">`;
          } else if (field.type === "checkbox") {
            control = `<input id="${id}" name="${
              field.key
            }" type="checkbox" class="form__input" ${val ? "checked" : ""}>`;
          } else if (field.type === "select") {
            const opts = (field.options || [])
              .map((o) => `<option value="${o.value}">${o.label}</option>`)
              .join("");
            control = `<select id="${id}" name="${field.key}" class="form__select">${opts}</select>`;
          } else {
            const min = field.min != null ? `min="${field.min}"` : "";
            const max = field.max != null ? `max="${field.max}"` : "";
            const step = field.step != null ? `step="${field.step}"` : "";
            const valAttr = val != null ? `value="${val}"` : "";
            control = `<input id="${id}" name="${field.key}" type="number" class="form__input" ${min} ${max} ${step} ${valAttr}>`;
          }

          const div = document.createElement("div");
          div.className = "form__group";
          div.innerHTML = `
            <label for="${id}" class="form__label">${field.label}</label>
            ${control}
            ${
              field.help
                ? `<small class="form__help">${field.help}</small>`
                : ""
            }
          `;
          wrap.appendChild(div);
        });
      };

      // Initial render
      const effSel = document.getElementById("entry-effect-id");
      renderParamsFor(effSel.value, existingEntry ? existingEntry.params : {});
      effSel.onchange = () => renderParamsFor(effSel.value, {});

      const targetTypeSel = document.getElementById("entry-target-type");
      const targetIdSel = document.getElementById("entry-target-id");
      targetTypeSel.onchange = () => {
        const isDevice = targetTypeSel.value === "device";
        targetIdSel.innerHTML = isDevice ? deviceOptions : virtualOptions;
      };

      if (existingEntry) {
        form.querySelector('[name="targetType"]').value =
          existingEntry.targetType || "device";
        // trigger target list
        targetTypeSel.onchange();
        form.querySelector('[name="targetId"]').value =
          existingEntry.targetId || "";
        form.querySelector('[name="effectId"]').value =
          existingEntry.effectId || "";
      }

      form.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const entry = {
          targetType: (fd.get("targetType") || "").trim(),
          targetId: (fd.get("targetId") || "").trim(),
          effectId: (fd.get("effectId") || "").trim(),
          params: {},
        };

        const meta = effects.find((e) => e.id === entry.effectId);
        (meta?.ui || []).forEach((f) => {
          if (f.type === "checkbox") {
            entry.params[f.key] = form.querySelector(
              `[name="${f.key}"]`
            ).checked;
          } else if (f.type === "number") {
            entry.params[f.key] = Number(fd.get(f.key));
          } else {
            entry.params[f.key] = fd.get(f.key);
          }
        });

        // Call onSave if provided, else append to current scene form entries
        if (typeof onSave === "function") {
          onSave(entry);
        } else {
          // Append to #scene-entries list in scene form
          const entriesWrap = document.getElementById("scene-entries");
          const idx = entriesWrap.children.length;
          const row = document.createElement("div");
          row.className = "scene-entry-row";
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
          row.querySelector("[data-edit-entry]").onclick = () => {
            // open modal to edit
            this.openSceneEntryModal(
              JSON.parse(row.dataset.entry),
              (updated) => {
                row.dataset.entry = JSON.stringify(updated);
                row.querySelector(
                  "div"
                ).firstElementChild.textContent = `${updated.targetType} / ${updated.targetId} - ${updated.effectId}`;
                this.modal.close();
              }
            );
          };
          row.querySelector("[data-del-entry]").onclick = () => {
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
          <label for="sched-once-date" class="form__label">Date</label>
          <input
            id="sched-once-date"
            name="onceDate"
            type="date"
            class="form__input"
          />
        </div>
        <div class="form__group mode-once" style="display: none;">
          <label class="form__label">Time</label>
          <div style="display:flex;gap:var(--space-sm);align-items:center;flex-wrap:wrap;">
            <input id="sched-once-hour" type="number" min="1" max="12" step="1" placeholder="8" class="form__input" style="width:84px;" />
            <span>:</span>
            <input id="sched-once-min" type="number" min="0" max="59" step="1" placeholder="00" class="form__input" style="width:84px;" />
            <div id="sched-once-ampm" class="pill-group" role="group" aria-label="AM or PM">
              <button type="button" class="pill pill--active" data-ampm="AM">AM</button>
              <button type="button" class="pill" data-ampm="PM">PM</button>
            </div>
          </div>
          <input id="sched-once-time-hidden" name="onceTime" type="hidden" />
        </div>
        
        <div class="form__group mode-daily" style="display: none;">
          <label class="form__label">Time</label>
          <div style="display:flex;gap:var(--space-sm);align-items:center;flex-wrap:wrap;">
            <input id="sched-daily-hour" type="number" min="1" max="12" step="1" placeholder="8" class="form__input" style="width:84px;" />
            <span>:</span>
            <input id="sched-daily-min" type="number" min="0" max="59" step="1" placeholder="30" class="form__input" style="width:84px;" />
            <div id="sched-daily-ampm" class="pill-group" role="group" aria-label="AM or PM">
              <button type="button" class="pill pill--active" data-ampm="AM">AM</button>
              <button type="button" class="pill" data-ampm="PM">PM</button>
            </div>
          </div>
          <input id="sched-daily-time-hidden" name="dailyTime" type="hidden" />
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
          <div id="sched-days" class="pill-group" role="group" aria-label="Select days">
            <button type="button" class="pill" data-day="0">Sun</button>
            <button type="button" class="pill" data-day="1">Mon</button>
            <button type="button" class="pill" data-day="2">Tue</button>
            <button type="button" class="pill" data-day="3">Wed</button>
            <button type="button" class="pill" data-day="4">Thu</button>
            <button type="button" class="pill" data-day="5">Fri</button>
            <button type="button" class="pill" data-day="6">Sat</button>
          </div>
          <!-- Hidden container where we mirror selected days as <input name="days" value="n"> so form submission works -->
          <div id="sched-days-hidden" aria-hidden="true" style="display:none;"></div>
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
          <label for="sched-scene" class="form__label">Scene (optional)</label>
          <select name="sceneId" id="sched-scene" class="form__select">
            <option value="">Select scene...</option>
          </select>
        </div>
        
        <div class="form__group">
          <label for="sched-effect" class="form__label">Effect (when no scene)</label>
          <select name="effectId" id="sched-effect" class="form__select">
            <option value="">Select effect...</option>
          </select>
        </div>

        <div class="form__group">
          <label class="form__label">Targets</label>
          <div id="sched-targets" class="pill-group" role="group" aria-label="Select devices or virtuals"></div>
          <div id="sched-targets-hidden" aria-hidden="true" style="display:none;"></div>
          <small class="form__help">Choose one or more devices/virtuals. If a scene is selected, targets are ignored.</small>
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
          // Mirror selected pills into hidden inputs named "days" so ScheduleManager can read them
          try {
            const hidden = document.getElementById("sched-days-hidden");
            if (hidden) {
              // Remove previous
              hidden.innerHTML = "";
              // Add inputs for active pills
              document
                .querySelectorAll("#sched-days .pill.pill--active")
                .forEach((p) => {
                  const v = p.getAttribute("data-day");
                  const i = document.createElement("input");
                  i.type = "hidden";
                  i.name = "days";
                  i.value = v;
                  hidden.appendChild(i);
                });
            }
          } catch {}
          await this.scheduleManager.handleFormSubmit(formData);
          this.modal.close();
        };
      }

      // Populate scenes, effects, and targets in modal controls
      (async () => {
        try {
          const [scenes, effects, devices, virtuals] = await Promise.all([
            this.api.getScenes(),
            this.api.getEffects(),
            this.api.getDevices(),
            this.api.getVirtuals(),
          ]);
          const sceneSel = document.getElementById("sched-scene");
          const effectSel = document.getElementById("sched-effect");
          const tgtWrap = document.getElementById("sched-targets");
          const tgtHidden = document.getElementById("sched-targets-hidden");
          if (sceneSel) {
            sceneSel.innerHTML =
              '<option value="">Select scene...</option>' +
              (scenes || [])
                .map(
                  (s) => `<option value="${s.id}">${s.name || s.id}</option>`
                )
                .join("");
          }
          if (effectSel) {
            effectSel.innerHTML =
              '<option value="">Select effect...</option>' +
              (effects || [])
                .map(
                  (e) => `<option value="${e.id}">${e.name || e.id}</option>`
                )
                .join("");
          }
          if (tgtWrap && tgtHidden) {
            const makePill = (value, label) =>
              `<button type="button" class="pill" data-target="${value}">${label}</button>`;
            const devicePills = (devices || [])
              .map((d) => makePill(`device:${d.id}`, `${d.name || d.id}`))
              .join("");
            const virtualPills = (virtuals || [])
              .map((v) => makePill(`virtual:${v.id}`, `[V] ${v.name || v.id}`))
              .join("");
            tgtWrap.innerHTML = devicePills + virtualPills;
            tgtWrap.addEventListener("click", (ev) => {
              const btn = ev.target.closest(".pill");
              if (!btn) return;
              btn.classList.toggle("pill--active");
              tgtHidden.innerHTML = "";
              tgtWrap.querySelectorAll(".pill.pill--active").forEach((p) => {
                const v = p.getAttribute("data-target");
                const i = document.createElement("input");
                i.type = "hidden";
                i.name = "targetIds";
                i.value = v;
                tgtHidden.appendChild(i);
              });
            });
          }
        } catch {}
      })();

      // Mode-specific field toggling
      try {
        if (this.scheduleManager) {
          this.scheduleManager.setupModeFields();
        }
      } catch {}

      // Wire up pill selection behavior
      try {
        const wrap = document.getElementById("sched-days");
        const hidden = document.getElementById("sched-days-hidden");
        if (wrap && hidden) {
          wrap.addEventListener("click", (ev) => {
            const btn = ev.target.closest(".pill");
            if (!btn) return;
            btn.classList.toggle("pill--active");
            // Keep hidden inputs in sync so form submits reflect selection
            hidden.innerHTML = "";
            wrap.querySelectorAll(".pill.pill--active").forEach((p) => {
              const v = p.getAttribute("data-day");
              const i = document.createElement("input");
              i.type = "hidden";
              i.name = "days";
              i.value = v;
              hidden.appendChild(i);
            });
          });
        }
      } catch {}

      // Time builders for Daily and Once modes
      const buildTime = (hhInput, mmInput, ampmWrap) => {
        const hh = Math.max(
          1,
          Math.min(12, parseInt(hhInput.value || 0, 10) || 0)
        );
        const mm = Math.max(
          0,
          Math.min(59, parseInt(mmInput.value || 0, 10) || 0)
        );
        const am =
          (ampmWrap.querySelector(".pill--active")?.getAttribute("data-ampm") ||
            "AM") === "AM";
        if (!hh) return null;
        let hour24 = hh % 12;
        if (!am) hour24 += 12;
        const pad = (n) => String(n).padStart(2, "0");
        return `${pad(hour24)}:${pad(mm)}`; // HH:MM in 24h
      };

      const dailyHidden = document.getElementById("sched-daily-time-hidden");
      const dailyHour = document.getElementById("sched-daily-hour");
      const dailyMin = document.getElementById("sched-daily-min");
      const dailyAmpm = document.getElementById("sched-daily-ampm");
      const updateDaily = () => {
        const v = buildTime(dailyHour, dailyMin, dailyAmpm);
        if (dailyHidden) dailyHidden.value = v || "";
      };
      [dailyHour, dailyMin].forEach(
        (el) => el && el.addEventListener("input", updateDaily)
      );
      if (dailyAmpm)
        dailyAmpm.addEventListener("click", (e) => {
          const btn = e.target.closest(".pill");
          if (!btn) return;
          dailyAmpm
            .querySelectorAll(".pill")
            .forEach((p) => p.classList.remove("pill--active"));
          btn.classList.add("pill--active");
          updateDaily();
        });
      updateDaily();

      const onceHidden = document.getElementById("sched-once-time-hidden");
      const onceHour = document.getElementById("sched-once-hour");
      const onceMin = document.getElementById("sched-once-min");
      const onceAmpm = document.getElementById("sched-once-ampm");
      const updateOnce = () => {
        const v = buildTime(onceHour, onceMin, onceAmpm);
        if (onceHidden) onceHidden.value = v || "";
      };
      [onceHour, onceMin].forEach(
        (el) => el && el.addEventListener("input", updateOnce)
      );
      if (onceAmpm)
        onceAmpm.addEventListener("click", (e) => {
          const btn = e.target.closest(".pill");
          if (!btn) return;
          onceAmpm
            .querySelectorAll(".pill")
            .forEach((p) => p.classList.remove("pill--active"));
          btn.classList.add("pill--active");
          updateOnce();
        });
      updateOnce();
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
