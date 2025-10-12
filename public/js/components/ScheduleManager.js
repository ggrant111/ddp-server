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
          // Ensure the modal is open, then populate
          if (
            window.app &&
            typeof window.app.openScheduleModal === "function"
          ) {
            window.app.openScheduleModal();
          }
          const tryFill = () => {
            const form = document.getElementById("sched-form");
            if (!form) {
              return setTimeout(tryFill, 30);
            }
            // Also wait a tick for async scene/effect options to populate
            setTimeout(() => this.populateForm(schedule), 30);
          };
          tryFill();
        } catch (error) {
          alert("Failed to load schedule: " + error.message);
        }
      };
    });
  }

  populateForm(schedule) {
    const ensureModalAndFill = () => {
      const form = document.getElementById("sched-form");
      if (!form) {
        // Open modal and try again on next frame
        if (window.app && typeof window.app.openScheduleModal === "function") {
          window.app.openScheduleModal();
        }
        requestAnimationFrame(ensureModalAndFill);
        return;
      }

      // Editing marker
      form.dataset.editing = schedule.id;

      const bySel = (sel) => form.querySelector(sel);
      const setVal = (sel, v) => {
        const el = bySel(sel);
        if (el) el.value = v;
      };

      setVal('[name="id"]', schedule.id);
      const idEl = bySel('[name="id"]');
      if (idEl) idEl.disabled = true;
      setVal('[name="name"]', schedule.name || schedule.id);
      setVal('[name="sceneId"]', schedule.sceneId || "");

      // Mode and effect/scene
      const modeSel = document.getElementById("sched-mode");
      if (modeSel) {
        modeSel.value = schedule.mode || "daily";
        modeSel.dispatchEvent(new Event("change"));
      }
      const effSel = document.getElementById("sched-effect");
      if (effSel) effSel.value = schedule.effectId || "";
      const sceneSel = document.getElementById("sched-scene");
      if (sceneSel) sceneSel.value = schedule.sceneId || "";

      // Target type/id (optional in modal depending on UI design)
      setVal('[name="targetType"]', schedule.targetType || "device");
      // Populate target pills when editing (supports new multi-target selection)
      const tgtWrap = document.getElementById("sched-targets");
      const tgtHidden = document.getElementById("sched-targets-hidden");
      if (tgtWrap && tgtHidden) {
        // Clear active states
        tgtWrap
          .querySelectorAll(".pill")
          .forEach((p) => p.classList.remove("pill--active"));
        const keys =
          Array.isArray(schedule.targetIds) && schedule.targetIds.length
            ? schedule.targetIds
            : schedule.targetType && schedule.targetId
            ? [`${schedule.targetType}:${schedule.targetId}`]
            : [];
        keys.forEach((key) => {
          const pill = tgtWrap.querySelector(`[data-target="${key}"]`);
          if (pill) pill.classList.add("pill--active");
        });
        // mirror into hidden inputs
        tgtHidden.innerHTML = "";
        keys.forEach((key) => {
          const i = document.createElement("input");
          i.type = "hidden";
          i.name = "targetIds";
          i.value = key;
          tgtHidden.appendChild(i);
        });
      }

      // Once mode date/time
      if (schedule.onceAt) {
        const d = new Date(schedule.onceAt);
        const pad = (n) => String(n).padStart(2, "0");
        const yyyy = d.getFullYear();
        const mm = pad(d.getMonth() + 1);
        const dd = pad(d.getDate());
        const hh = d.getHours();
        const m = d.getMinutes();
        const am = hh < 12;
        const hr12 = ((hh + 11) % 12) + 1;
        const dateEl = document.getElementById("sched-once-date");
        const oh = document.getElementById("sched-once-hour");
        const om = document.getElementById("sched-once-min");
        const wrap = document.getElementById("sched-once-ampm");
        if (dateEl) dateEl.value = `${yyyy}-${mm}-${dd}`;
        if (oh) oh.value = String(hr12);
        if (om) om.value = String(m);
        if (wrap) {
          wrap
            .querySelectorAll(".pill")
            .forEach((p) => p.classList.remove("pill--active"));
          const btn = wrap.querySelector(`[data-ampm="${am ? "AM" : "PM"}"]`);
          if (btn) btn.classList.add("pill--active");
          // update hidden
          const hidden = document.getElementById("sched-once-time-hidden");
          if (hidden) {
            const hour24 = am ? hr12 % 12 : (hr12 % 12) + 12;
            hidden.value = `${pad(hour24)}:${pad(m)}`;
          }
        }
      }

      // Daily time HH:MM to controls
      if (schedule.dailyTime) {
        const [HH, MM] = String(schedule.dailyTime).split(":");
        const h = parseInt(HH, 10) || 0;
        const m = parseInt(MM, 10) || 0;
        const am = h < 12;
        const hr12 = ((h + 11) % 12) + 1;
        const dh = document.getElementById("sched-daily-hour");
        const dm = document.getElementById("sched-daily-min");
        const wrap = document.getElementById("sched-daily-ampm");
        if (dh) dh.value = String(hr12);
        if (dm) dm.value = String(m);
        if (wrap) {
          wrap
            .querySelectorAll(".pill")
            .forEach((p) => p.classList.remove("pill--active"));
          const btn = wrap.querySelector(`[data-ampm="${am ? "AM" : "PM"}"]`);
          if (btn) btn.classList.add("pill--active");
          const hidden = document.getElementById("sched-daily-time-hidden");
          const pad = (n) => String(n).padStart(2, "0");
          if (hidden) {
            const hour24 = am ? hr12 % 12 : (hr12 % 12) + 12;
            hidden.value = `${pad(hour24)}:${pad(m)}`;
          }
        }
      }

      // Days (activate pills)
      if (Array.isArray(schedule.days)) {
        const wrap = document.getElementById("sched-days");
        const hidden = document.getElementById("sched-days-hidden");
        if (wrap) {
          wrap.querySelectorAll(".pill").forEach((p) => {
            const v = parseInt(p.getAttribute("data-day"), 10);
            if (schedule.days.includes(v)) p.classList.add("pill--active");
            else p.classList.remove("pill--active");
          });
        }
        if (hidden) {
          hidden.innerHTML = "";
          schedule.days.forEach((v) => {
            const i = document.createElement("input");
            i.type = "hidden";
            i.name = "days";
            i.value = String(v);
            hidden.appendChild(i);
          });
        }
      }

      setVal('[name="intervalSec"]', schedule.intervalSec || "");
      setVal('[name="durationSec"]', schedule.durationSec || "");
      const en = bySel('[name="enabled"]');
      if (en) en.checked = !!schedule.enabled;
    };

    // Ensure modal exists, then fill
    ensureModalAndFill();
  }

  async handleFormSubmit(formData) {
    // When editing, the id input is disabled and not included in FormData.
    // Read the editing id from the form's dataset instead.
    const formEl = document.getElementById("sched-form");
    const editingId =
      (formEl && formEl.dataset && formEl.dataset.editing) ||
      formData.get("editing") ||
      "";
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
    // Collect multi-target selection if provided
    if (typeof formData.getAll === "function") {
      const keys = formData.getAll("targetIds");
      if (Array.isArray(keys) && keys.length) {
        payload.targetIds = keys;
      }
    }

    if (mode === "once") {
      // Support split date + time or single datetime
      const dateOnly = formData.get("onceDate");
      const timeOnly = formData.get("onceTime");
      const dtSingle = formData.get("onceAt");
      let iso = null;
      if (dateOnly || timeOnly) {
        const d = (dateOnly || "").trim();
        const t = (timeOnly || "00:00").trim();
        if (d) iso = new Date(`${d}T${t}:00`).toISOString();
      } else if (dtSingle) {
        iso = new Date(dtSingle).toISOString();
      }
      payload.onceAt = iso;
    } else if (mode === "daily") {
      payload.dailyTime = formData.get("dailyTime") || null;
      // Accept either comma-separated "days" or multiple checkbox inputs named "days"
      const daysFromCsv = (formData.get("days") || "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => parseInt(x, 10));
      const daysFromChecks =
        typeof formData.getAll === "function"
          ? formData
              .getAll("days")
              .map((v) => parseInt(String(v), 10))
              .filter((n) => !Number.isNaN(n))
          : [];
      payload.days =
        (daysFromChecks.length ? daysFromChecks : daysFromCsv) || [];
      if (!payload.days.length) delete payload.days;
    } else if (mode === "interval") {
      payload.intervalSec = Number(formData.get("intervalSec") || 0);
    }
    payload.durationSec = Number(formData.get("durationSec") || 0) || undefined;

    try {
      if (editingId) {
        await api.updateSchedule(editingId, payload);
        const f = document.getElementById("sched-form");
        if (f) {
          const idInput = f.querySelector('[name="id"]');
          if (idInput) idInput.disabled = false;
          // clear editing marker
          delete f.dataset.editing;
        }
      } else {
        // Creating: the id input is enabled and required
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
