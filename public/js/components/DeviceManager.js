/**
 * Device management component
 */
import { api } from "../api.js";

export class DeviceManager {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.devices = [];
  }

  async refresh() {
    try {
      this.devices = await api.getDevices();
      if (this.container) {
        this.render();
        this.attachEventListeners();
      }
    } catch (error) {
      console.error("Failed to refresh devices:", error);
    }
  }

  render() {
    if (this.devices.length === 0) {
      this.container.innerHTML = `
        <div class="card-item__empty">
          <i class="fas fa-microchip"></i>
          <p>No devices found. Click the + button to add your first device.</p>
        </div>
      `;
      return;
    }

    this.container.innerHTML = this.devices
      .map(
        (device) => `
        <div class="card-item" role="listitem">
          <div class="card-item__header">
            <h3 class="card-item__title">${device.name || device.id}</h3>
            <div class="card-item__actions">
              <button class="btn btn--secondary btn--small" data-edit-device="${
                device.id
              }">
                <i class="fas fa-edit"></i>
                <span class="btn__text">Edit</span>
              </button>
              <button class="btn btn--secondary btn--small" data-del-device="${
                device.id
              }">
                <i class="fas fa-trash"></i>
                <span class="btn__text">Delete</span>
              </button>
            </div>
          </div>
          <div class="card-item__content">
            <div class="card-item__meta">
              <span class="badge">${device.id}</span>
              <span class="badge">${device.ip}</span>
              <span class="badge">${device.numLeds} LEDs</span>
            </div>
          </div>
        </div>
      `
      )
      .join("");
  }

  attachEventListeners() {
    // Delete buttons
    this.container.querySelectorAll("[data-del-device]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete device " + btn.dataset.delDevice + "?")) return;
        try {
          await api.deleteDevice(btn.dataset.delDevice);
          await this.refresh();
        } catch (error) {
          alert("Failed to delete device: " + error.message);
        }
      };
    });

    // Edit buttons
    this.container.querySelectorAll("[data-edit-device]").forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.editDevice;
        try {
          const device =
            this.devices.find((d) => d.id === id) || (await api.getDevice(id));
          if (window.app && typeof window.app.openDeviceModal === "function") {
            window.app.openDeviceModal(device);
          }
        } catch (error) {
          alert("Failed to load device: " + error.message);
        }
      };
    });
  }

  populateForm(device) {
    const form = document.getElementById("device-form");
    form.dataset.editing = device.id;
    form.querySelector('[name="id"]').value = device.id;
    form.querySelector('[name="id"]').disabled = true;
    form.querySelector('[name="name"]').value = device.name || device.id;
    form.querySelector('[name="ip"]').value = device.ip;
    form.querySelector('[name="numLeds"]').value = device.numLeds;
  }

  async handleFormSubmit(formData) {
    console.log("DeviceManager: handleFormSubmit called");
    const editingId = formData.get("editing");
    const deviceData = {
      name: formData.get("name"),
      ip: formData.get("ip"),
      numLeds: Number(formData.get("numLeds")),
    };

    console.log("Device data:", deviceData);
    try {
      if (editingId) {
        await api.updateDevice(editingId, deviceData);
        delete formData.editing;
        document
          .getElementById("device-form")
          .querySelector('[name="id"]').disabled = false;
      } else {
        deviceData.id = formData.get("id");
        await api.createDevice(deviceData);
      }

      document.getElementById("device-form").reset();
      await this.refresh();
    } catch (error) {
      alert("Failed to save device: " + error.message);
    }
  }
}
