/**
 * Schedule management component
 */
import { api } from "../api.js";

export class ScheduleManager {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.schedules = [];
    this.devices = [];
    this.virtuals = [];
    this.effects = [];
  }

  async refresh() {
    try {
      this.schedules = await api.getSchedules();
      if (this.container) {
        this.render();
        this.attachEventListeners();
      }
    } catch (error) {
      console.error("Failed to refresh schedules:", error);
    }
  }

  setDevices(devices) {
    this.devices = devices;
  }

  setVirtuals(virtuals) {
    this.virtuals = virtuals;
  }

  setEffects(effects) {
    this.effects = effects;
  }

  render() {
    if (this.schedules.length === 0) {
      this.container.innerHTML = `
        <div class="card-item__empty">
          <i class="fas fa-clock"></i>
          <p>No schedules found. Click the + button to create your first schedule.</p>
        </div>
      `;
      return;
    }

    this.container.innerHTML = this.schedules
      .map(
        (schedule) => `
        <div class="card-item" role="listitem">
          <div class="card-item__header">
            <h3 class="card-item__title">${schedule.name || schedule.id}</h3>
            <div class="card-item__actions">
              <button class="btn btn--secondary btn--small" data-edit-sched="${
                schedule.id
              }">
                <i class="fas fa-edit"></i>
                <span class="btn__text">Edit</span>
              </button>
              <button class="btn btn--secondary btn--small" data-toggle="${
                schedule.id
              }" data-enabled="${!schedule.enabled}">
                <i class="fas fa-${schedule.enabled ? "pause" : "play"}"></i>
                <span class="btn__text">${
                  schedule.enabled ? "Disable" : "Enable"
                }</span>
              </button>
              <button class="btn btn--secondary btn--small" data-del="${
                schedule.id
              }">
                <i class="fas fa-trash"></i>
                <span class="btn__text">Delete</span>
              </button>
            </div>
          </div>
          <div class="card-item__content">
            <div class="card-item__meta">
              <span class="badge">${schedule.id}</span>
              <span class="badge ${
                schedule.enabled ? "badge--success" : "badge--error"
              }">${schedule.enabled ? "Enabled" : "Disabled"}</span>
              <span class="badge">mode: ${schedule.mode}${
          schedule.sceneId ? ` · scene: ${schedule.sceneId}` : ""
        }</span>
            </div>
          </div>
        </div>
      `
      )
      .join("");
  }

  attachEventListeners() {
    // Toggle buttons
    this.container.querySelectorAll("[data-toggle]").forEach((btn) => {
      btn.onclick = async () => {
        try {
          await api.toggleSchedule(
            btn.dataset.toggle,
            btn.dataset.enabled === "true"
          );
          await this.refresh();
        } catch (error) {
          alert("Failed to toggle schedule: " + error.message);
        }
      };
    });

    // Delete buttons
    this.container.querySelectorAll("[data-del]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete schedule " + btn.dataset.del + "?")) return;
        try {
          await api.deleteSchedule(btn.dataset.del);
          await this.refresh();
        } catch (error) {
          alert("Failed to delete schedule: " + error.message);
        }
      };
    });

    // Edit buttons
    this.container.querySelectorAll("[data-edit-sched]").forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.editSched;
        try {
          const schedule = await api.getSchedule(id);
          this.populateForm(schedule);
        } catch (error) {
          alert("Failed to load schedule: " + error.message);
        }
      };
    });
  }

  populateForm(schedule) {
    const form = document.getElementById("sched-form");
    form.dataset.editing = schedule.id;

    form.querySelector('[name="id"]').value = schedule.id;
    form.querySelector('[name="id"]').disabled = true;
    form.querySelector('[name="name"]').value = schedule.name || schedule.id;
    form.querySelector('[name="sceneId"]').value = schedule.sceneId || "";
    form.querySelector('[name="targetType"]').value =
      schedule.targetType || "device";

    // Repopulate target list
    const targetSelect = document.getElementById("sched-target");
    targetSelect.innerHTML =
      this.devices
        .map((x) => `<option value="${x.id}">${x.name} (${x.id})</option>`)
        .join("") +
      this.virtuals
        .map((x) => `<option value="${x.id}">[V] ${x.name} (${x.id})</option>`)
        .join("");

    if (schedule.targetId) targetSelect.value = schedule.targetId;

    document.getElementById("sched-effect").value = schedule.effectId || "";
    document.getElementById("sched-mode").value = schedule.mode || "daily";
    document.getElementById("sched-mode").dispatchEvent(new Event("change"));

    if (schedule.onceAt) {
      form.querySelector('[name="onceAt"]').value = new Date(schedule.onceAt)
        .toISOString()
        .slice(0, 16);
    }
    if (schedule.dailyTime) {
      form.querySelector('[name="dailyTime"]').value = schedule.dailyTime;
    }
    form.querySelector('[name="days"]').value = Array.isArray(schedule.days)
      ? schedule.days.join(",")
      : "";
    form.querySelector('[name="intervalSec"]').value =
      schedule.intervalSec || "";
    form.querySelector('[name="durationSec"]').value =
      schedule.durationSec || "";
    form.querySelector('[name="enabled"]').checked = !!schedule.enabled;
  }

  async handleFormSubmit(formData) {
    const editingId = formData.get("editing");
    const mode = formData.get("mode");

    const payload = {
      name: formData.get("name"),
      enabled: !!formData.get("enabled"),
      sceneId: (formData.get("sceneId") || "").trim() || undefined,
      targetType: formData.get("targetType"),
      targetId: formData.get("targetId"),
      effectId: formData.get("effectId"),
      params: (() => {
        try {
          return JSON.parse(formData.get("params") || "{}");
        } catch {
          return {};
        }
      })(),
      mode,
    };

    if (mode === "once") {
      const dt = formData.get("onceAt");
      payload.onceAt = dt ? new Date(dt).toISOString() : null;
    } else if (mode === "daily") {
      payload.dailyTime = formData.get("dailyTime") || null;
      payload.days = (formData.get("days") || "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => parseInt(x, 10));
      if (!payload.days.length) delete payload.days;
    } else if (mode === "interval") {
      payload.intervalSec = Number(formData.get("intervalSec") || 0);
    }
    payload.durationSec = Number(formData.get("durationSec") || 0) || undefined;

    try {
      if (editingId) {
        await api.updateSchedule(editingId, payload);
        delete formData.editing;
        document
          .getElementById("sched-form")
          .querySelector('[name="id"]').disabled = false;
      } else {
        payload.id = formData.get("id");
        await api.createSchedule(payload);
      }

      document.getElementById("sched-form").reset();
      document.getElementById("sched-mode").dispatchEvent(new Event("change"));
      await this.refresh();
    } catch (error) {
      alert("Failed to save schedule: " + error.message);
    }
  }

  setupModeFields() {
    const modeSelect = document.getElementById("sched-mode");
    if (!modeSelect) return;

    const toggleModeFields = () => {
      const mode = modeSelect.value;
      document
        .querySelectorAll(".mode-once")
        .forEach(
          (el) => (el.style.display = mode === "once" ? "grid" : "none")
        );
      document
        .querySelectorAll(".mode-daily")
        .forEach(
          (el) => (el.style.display = mode === "daily" ? "grid" : "none")
        );
      document
        .querySelectorAll(".mode-interval")
        .forEach(
          (el) => (el.style.display = mode === "interval" ? "grid" : "none")
        );
    };

    modeSelect.onchange = toggleModeFields;
    toggleModeFields();
  }

  setupEffectFields() {
    const form = document.getElementById("sched-form");
    if (!form) return;

    const toggleEffectRows = () => {
      const hasScene = !!form.sceneId.value.trim();
      form.effectId.disabled = hasScene;
      form.params.disabled = hasScene;
      form.targetType.disabled = hasScene;
      form.targetId.disabled = hasScene;
    };

    form.sceneId.addEventListener("input", toggleEffectRows);
    toggleEffectRows();
  }
}
