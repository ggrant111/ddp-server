/**
 * API client utilities
 */
export class ApiClient {
  constructor(baseUrl = "") {
    this.baseUrl = baseUrl;
  }

  async request(path, options = {}) {
    const res = await fetch(this.baseUrl + path, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(text);
    }

    const ct = res.headers.get("content-type") || "";
    return ct.includes("application/json") ? res.json() : res.text();
  }

  // Device API
  async getDevices() {
    return this.request("/api/devices");
  }

  async getDevice(id) {
    return this.request(`/api/devices/${id}`);
  }

  async createDevice(device) {
    return this.request("/api/devices", {
      method: "POST",
      body: JSON.stringify(device),
    });
  }

  async updateDevice(id, device) {
    return this.request(`/api/devices/${id}`, {
      method: "PUT",
      body: JSON.stringify(device),
    });
  }

  async deleteDevice(id) {
    return this.request(`/api/devices/${id}`, { method: "DELETE" });
  }

  // Virtual API
  async getVirtuals() {
    return this.request("/api/virtuals");
  }

  async getVirtual(id) {
    return this.request(`/api/virtuals/${id}`);
  }

  async createVirtual(virtual) {
    return this.request("/api/virtuals", {
      method: "POST",
      body: JSON.stringify(virtual),
    });
  }

  async updateVirtual(id, virtual) {
    return this.request(`/api/virtuals/${id}`, {
      method: "PUT",
      body: JSON.stringify(virtual),
    });
  }

  async deleteVirtual(id) {
    return this.request(`/api/virtuals/${id}`, { method: "DELETE" });
  }

  // Effects API
  async getEffects() {
    return this.request("/api/effects");
  }

  async getActiveEffects() {
    return this.request("/api/effects/active");
  }

  async applyEffect(targetType, targetId, effectId, params) {
    return this.request("/api/effects/apply", {
      method: "POST",
      body: JSON.stringify({ targetType, targetId, effectId, params }),
    });
  }

  async stopEffect(targetType, targetId) {
    return this.request("/api/effects/stop", {
      method: "POST",
      body: JSON.stringify({ targetType, targetId }),
    });
  }

  // Scenes API
  async getScenes() {
    return this.request("/api/scenes");
  }

  async getScene(id) {
    return this.request(`/api/scenes/${id}`);
  }

  async createScene(scene) {
    return this.request("/api/scenes", {
      method: "POST",
      body: JSON.stringify(scene),
    });
  }

  async updateScene(id, scene) {
    return this.request(`/api/scenes/${id}`, {
      method: "PUT",
      body: JSON.stringify(scene),
    });
  }

  async deleteScene(id) {
    return this.request(`/api/scenes/${id}`, { method: "DELETE" });
  }

  async activateScene(id) {
    return this.request(`/api/scenes/${id}/activate`, {
      method: "POST",
      body: JSON.stringify({}),
    });
  }

  async saveActiveScene(id, name) {
    return this.request("/api/scenes/save-active", {
      method: "POST",
      body: JSON.stringify({ id, name }),
    });
  }

  // Schedules API
  async getSchedules() {
    return this.request("/api/schedules");
  }

  async getSchedule(id) {
    return this.request(`/api/schedules/${id}`);
  }

  async createSchedule(schedule) {
    return this.request("/api/schedules", {
      method: "POST",
      body: JSON.stringify(schedule),
    });
  }

  async updateSchedule(id, schedule) {
    return this.request(`/api/schedules/${id}`, {
      method: "PUT",
      body: JSON.stringify(schedule),
    });
  }

  async deleteSchedule(id) {
    return this.request(`/api/schedules/${id}`, { method: "DELETE" });
  }

  async toggleSchedule(id, enabled) {
    return this.request(`/api/schedules/${id}/toggle`, {
      method: "POST",
      body: JSON.stringify({ enabled }),
    });
  }

  // DDP API
  async sendDeviceFrame(deviceId, offset, rgbBase64, port = 4048) {
    return this.request("/api/send/device-frame", {
      method: "POST",
      body: JSON.stringify({ deviceId, offset, rgbBase64, port }),
    });
  }

  async sendVirtualFrame(virtualId, rgbBase64, port = 4048) {
    return this.request("/api/send/virtual-frame", {
      method: "POST",
      body: JSON.stringify({ virtualId, rgbBase64, port }),
    });
  }

  // Health check
  async getHealth() {
    return this.request("/api/health");
  }
}

// Global API client instance
export const api = new ApiClient();
