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

  async previewEffect(effectId, params, n = 60, t = 0) {
    return this.request("/api/effects/preview", {
      method: "POST",
      body: JSON.stringify({ effectId, params, n, t }),
    });
  }

  async applyEffect(targetType, targetId, effectId, params) {
    // Use unified play endpoint
    return this.request("/api/play", {
      method: "POST",
      body: JSON.stringify({ targetType, targetId, effectId, params }),
    });
  }

  async stopEffect(targetType, targetId) {
    // Stop via streams endpoint so Streams UI stays in sync
    return this.request(
      `/api/streams/${encodeURIComponent(targetType)}/${encodeURIComponent(
        targetId
      )}`,
      {
        method: "DELETE",
      }
    );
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

  // Streams API
  async getStreams() {
    try {
      return await this.request("/api/streams");
    } catch (e) {
      // Fallback for servers without /api/streams: synthesize from /api/effects/active
      try {
        const [activeResp, devices, virtuals] = await Promise.all([
          this.getActiveEffects(),
          this.getDevices(),
          this.getVirtuals(),
        ]);
        const active = (activeResp && activeResp.active) || activeResp || {};
        const devicesById = Object.fromEntries(devices.map((d) => [d.id, d]));
        const virtualsById = Object.fromEntries(virtuals.map((v) => [v.id, v]));
        const streams = Object.entries(active || {}).map(([key, cfg]) => {
          const [targetType, targetId] = key.split(":");
          let devicesTouched = [];
          let leds = 0;
          if (targetType === "device" && devicesById[targetId]) {
            devicesTouched = [targetId];
            leds = devicesById[targetId].numLeds || 0;
          } else if (targetType === "virtual" && virtualsById[targetId]) {
            const v = virtualsById[targetId];
            const segs = Array.isArray(v.segments) ? v.segments : [];
            devicesTouched = [...new Set(segs.map((s) => s.deviceId))];
            leds = segs.reduce((a, s) => a + Math.max(0, s.stop - s.start), 0);
          }
          return {
            key,
            targetType,
            targetId,
            effectId: cfg.effectId,
            params: cfg.params || {},
            devicesTouched,
            leds,
            startedAt: cfg.startedAt || null,
          };
        });
        return { ok: true, streams };
      } catch {
        throw e;
      }
    }
  }

  async stopStream(targetType, targetId) {
    return this.request(`/api/streams/${targetType}/${targetId}`, {
      method: "DELETE",
    });
  }

  async stopAllStreams() {
    return this.request("/api/streams", {
      method: "DELETE",
    });
  }

  async stopAllStreamsPost() {
    return this.request("/api/streams/stop-all", {
      method: "POST",
    });
  }

  // Health check
  async getHealth() {
    return this.request("/api/health");
  }
}

// Global API client instance
export const api = new ApiClient();
