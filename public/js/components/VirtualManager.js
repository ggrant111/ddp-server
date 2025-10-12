/**
 * Virtual device management component
 */
import { api } from "../api.js";

export class VirtualManager {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.virtuals = [];
    this.devices = [];
  }

  async refresh() {
    try {
      this.virtuals = await api.getVirtuals();

      // Ensure we have a valid container reference
      if (!this.container) {
        this.container = document.getElementById("virtuals");
      }

      if (this.container) {
        this.render();
        this.attachEventListeners();
      } else {
        console.warn("VirtualManager: Container not found during refresh");
      }
    } catch (error) {
      console.error("Failed to refresh virtuals:", error);
    }
  }

  setDevices(devices) {
    this.devices = devices;
  }

  render() {
    if (!this.container) {
      console.warn("VirtualManager: Cannot render - container not found");
      return;
    }

    if (this.virtuals.length === 0) {
      this.container.innerHTML = `
        <div class="card-item__empty">
          <i class="fas fa-network-wired"></i>
          <p>No virtual devices found. Click the + button to create your first virtual device.</p>
        </div>
      `;
      return;
    }

    this.container.innerHTML = this.virtuals
      .map((virtual) => {
        const total = (virtual.segments || []).reduce(
          (a, s) => a + (s.stop - s.start),
          0
        );
        const segs = (virtual.segments || [])
          .map((s) => `${s.deviceId}[${s.start}-${s.stop})`)
          .join(", ");

        return `
          <div class="card-item" role="listitem">
            <div class="card-item__header">
              <h3 class="card-item__title">${virtual.name || virtual.id}</h3>
              <div class="card-item__actions">
                <button class="btn btn--secondary btn--small" data-edit-virtual="${
                  virtual.id
                }">
                  <i class="fas fa-edit"></i>
                  <span class="btn__text">Edit</span>
                </button>
                <button class="btn btn--secondary btn--small" data-del-virtual="${
                  virtual.id
                }">
                  <i class="fas fa-trash"></i>
                  <span class="btn__text">Delete</span>
                </button>
              </div>
            </div>
            <div class="card-item__content">
              <div class="card-item__meta">
                <span class="badge">${virtual.id}</span>
                <span class="badge">${total} LEDs</span>
                <span class="badge">${segs}</span>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  attachEventListeners() {
    // Delete buttons
    this.container.querySelectorAll("[data-del-virtual]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete virtual " + btn.dataset.delVirtual + "?")) return;
        try {
          await api.deleteVirtual(btn.dataset.delVirtual);
          await this.refresh();
        } catch (error) {
          alert("Failed to delete virtual: " + error.message);
        }
      };
    });

    // Edit buttons
    this.container.querySelectorAll("[data-edit-virtual]").forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.editVirtual;
        try {
          const virtual =
            this.virtuals.find((v) => v.id === id) ||
            (await api.getVirtual(id));

          if (window.app && typeof window.app.openVirtualModal === "function") {
            window.app.openVirtualModal(virtual);
          }
        } catch (error) {
          alert("Failed to load virtual: " + error.message);
        }
      };
    });
  }

  async populateForm(virtual) {
    const form = document.getElementById("virtual-form");
    if (!form) {
      console.error("Virtual form not found. Make sure the modal is open.");
      return;
    }

    form.dataset.editing = virtual.id;
    form.querySelector('[name="id"]').value = virtual.id;
    form.querySelector('[name="id"]').disabled = true;
    form.querySelector('[name="name"]').value = virtual.name || virtual.id;

    // Ensure devices are loaded before populating segments
    if (!this.devices || this.devices.length === 0) {
      try {
        this.devices = await api.getDevices();
      } catch (error) {
        console.error("Failed to load devices for segment editing:", error);
        this.devices = [];
      }
    }

    // Rebuild segments
    const segWrap = document.getElementById("segments");
    if (segWrap) {
      segWrap.innerHTML = "";
      virtual.segments.forEach((s) =>
        this.addSegmentRow({
          deviceId: s.deviceId,
          start: s.start,
          stop: s.stop,
        })
      );
    }
  }

  addSegmentRow(data = { deviceId: "", start: "", stop: "" }) {
    const segWrap = document.getElementById("segments");
    const div = document.createElement("div");
    div.className = "form__group";
    div.innerHTML = `
      <label class="form__label">Segment</label>
      <div class="segment-row-grid">
        <select name="deviceId" class="form__select">
          <option value="">Select device...</option>
          ${this.devices
            .map(
              (d) =>
                `<option value="${d.id}" ${
                  d.id === data.deviceId ? "selected" : ""
                }>${d.name || d.id} (${d.id})</option>`
            )
            .join("")}
        </select>
        <input name="start" type="number" min="0" placeholder="Start" class="form__input" value="${
          data.start
        }">
        <input name="stop" type="number" min="1" placeholder="Stop" class="form__input" value="${
          data.stop
        }">
      </div>
    `;
    // Make the segment row keyboard-focusable and allow Enter/Space to focus first control
    div.tabIndex = 0;
    div.setAttribute("role", "group");
    div.setAttribute("aria-label", "Segment");
    div.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const first = div.querySelector("select, input");
        if (first) first.focus();
      }
    };
    segWrap.appendChild(div);
  }

  async handleFormSubmit(formData) {
    console.log("VirtualManager: handleFormSubmit called");
    const editingId = formData.get("editing");
    const id = formData.get("id");
    const name = formData.get("name");

    console.log("Virtual data:", { editingId, id, name });
    // Collect segments
    const rows = document.querySelectorAll("#segments .form__group");
    const segments = [];
    rows.forEach((row) => {
      const deviceId = row.querySelector('select[name="deviceId"]')?.value;
      const start = row.querySelector('input[name="start"]')?.value;
      const stop = row.querySelector('input[name="stop"]')?.value;

      if (deviceId && start && stop) {
        segments.push({
          deviceId,
          start: Number(start),
          stop: Number(stop),
        });
      }
    });

    const virtualData = { name, segments };

    try {
      if (editingId) {
        await api.updateVirtual(editingId, virtualData);
        delete formData.editing;
        document
          .getElementById("virtual-form")
          .querySelector('[name="id"]').disabled = false;
      } else {
        virtualData.id = id;
        await api.createVirtual(virtualData);
      }

      document.getElementById("virtual-form").reset();
      document.getElementById("segments").innerHTML = "";
      await this.refresh();
    } catch (error) {
      alert("Failed to save virtual: " + error.message);
    }
  }
}
