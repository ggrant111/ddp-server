import { PreviewRenderer } from "../effectsPreview.js";
/**
 * Stream management component
 */
export class StreamManager {
  constructor(containerId) {
    this.containerId = containerId;
    this.container = document.getElementById(containerId);
    this.streams = [];
    this.refreshInterval = null;
  }

  async initialize() {
    if (!this.container) {
      console.error(
        `StreamManager: Container with id "${this.containerId}" not found`
      );
      return;
    }

    // Reset state when (re)mounting the page
    this.stopAutoRefresh();
    this.stopPreviewLoop();
    this._mounted = false;
    this._streamsKeySig = null;

    await this.refresh();
    this.startAutoRefresh();
    this.startPreviewLoop();
  }

  startAutoRefresh() {
    // Switch to SSE for zero-polling stream metadata
    try {
      if (this._activeSse) return;
      const src = new EventSource("/api/preview/active");
      this._activeSse = src;
      src.addEventListener("active", (ev) => {
        try {
          const data = JSON.parse(ev.data || "{}");
          const active = data.active || {};
          // Map active to UI streams structure minimal fields
          const streams = Object.entries(active).map(([key, cfg]) => ({
            key,
            targetType: key.split(":")[0],
            targetId: key.split(":")[1],
            effectId: cfg.effectId,
            params: cfg.params || {},
            startedAt: cfg.startedAt || null,
            devicesTouched: [],
            leds: 60,
          }));
          this.streams = streams;
          this.render();
          this.attachEventListeners();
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

  stopAutoRefresh() {
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
      this.refreshInterval = null;
    }
    if (this._activeSse) {
      try {
        this._activeSse.close();
      } catch {}
      this._activeSse = null;
    }
  }

  startPreviewLoop() {
    if (this._previewRunning) return;
    this._previewRunning = true;
    this._lastPreviewAt = 0;
    // Prefer SSE stream for previews to avoid polling
    this.openPreviewSse();
  }

  stopPreviewLoop() {
    this._previewRunning = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    if (this._sse) {
      try {
        this._sse.close();
      } catch {}
      this._sse = null;
    }
  }

  async refresh() {
    try {
      if (window.app && window.app.api) {
        const response = await window.app.api.getStreams();
        const next = response.streams || [];
        const nextSig = next.map((s) => s.key).join("|");
        // Update data for previews regardless
        this.streams = next;
        // Only re-render DOM if the stream set changed (add/remove/order)
        if (this._streamsKeySig !== nextSig || !this._mounted) {
          this._streamsKeySig = nextSig;
          this.render();
        }
      }
    } catch (error) {
      console.error("Failed to refresh streams:", error);
      this.renderError("Failed to load streams");
    }
  }

  render() {
    if (!this.container) return;

    if (this.streams.length === 0) {
      this.container.innerHTML = `
        <div class="card-item__empty">
          <i class="fas fa-stream"></i>
          <p>No active streams</p>
        </div>
      `;
      return;
    }

    const streamsHtml = this.streams
      .map((stream) => this.renderStreamItem(stream))
      .join("");

    this.container.innerHTML = `
      <div class="streams-list">
        ${streamsHtml}
      </div>
    `;

    // Attach event listeners
    this.attachEventListeners();
    // Ensure previews begin rendering against current DOM
    this._lastPreviewAt = 0;
    this._mounted = true;
  }

  renderStreamItem(stream) {
    const duration = stream.startedAt
      ? this.formatDuration(Date.now() - stream.startedAt)
      : "Unknown";
    const devicesText =
      stream.devicesTouched.length > 0
        ? `${stream.devicesTouched.length} device${
            stream.devicesTouched.length > 1 ? "s" : ""
          }`
        : "No devices";

    return `
      <div class="stream-item" data-key="${stream.key}">
        <div class="stream-item__header">
          <div class="stream-item__info">
            <h4 class="stream-item__title">
              <i class="fas fa-${
                stream.targetType === "device" ? "microchip" : "network-wired"
              }"></i>
              ${stream.targetId}
            </h4>
            <div class="stream-item__meta">
              <span class="stream-item__effect">${stream.effectId}</span>
              <span class="stream-item__devices">${devicesText}</span>
              <span class="stream-item__leds">${stream.leds} LEDs</span>
            </div>
          </div>
          <div class="stream-item__actions">
            <button class="btn btn--danger btn--small" data-action="stop-stream" data-target-type="${
              stream.targetType
            }" data-target-id="${stream.targetId}">
              <i class="fas fa-stop"></i>
              Stop
            </button>
          </div>
        </div>
        <canvas class="stream-preview" width="360" height="18" style="width:100%;height:18px;border:1px solid var(--color-border-primary);"></canvas>
        <div class="stream-item__details">
          <div class="stream-item__duration">
            <i class="fas fa-clock"></i>
            Running for ${duration}
          </div>
          ${
            stream.devicesTouched.length > 0
              ? `
            <div class="stream-item__devices-list">
              <strong>Devices:</strong> ${stream.devicesTouched.join(", ")}
            </div>
          `
              : ""
          }
        </div>
      </div>
    `;
  }

  renderError(message) {
    if (!this.container) return;

    this.container.innerHTML = `
      <div class="card-item__empty">
        <i class="fas fa-exclamation-triangle"></i>
        <p>${message}</p>
        <button class="btn btn--secondary btn--small" onclick="window.app.streamManager.refresh()">
          <i class="fas fa-refresh"></i>
          Retry
        </button>
      </div>
    `;
  }

  attachEventListeners() {
    if (!this.container) return;

    // Stop individual stream
    this.container.addEventListener("click", async (e) => {
      const button = e.target.closest('[data-action="stop-stream"]');
      if (!button) return;

      e.preventDefault();
      const targetType = button.dataset.targetType;
      const targetId = button.dataset.targetId;

      if (confirm(`Stop stream for ${targetType} "${targetId}"?`)) {
        await this.stopStream(targetType, targetId);
      }
    });
  }

  async stopStream(targetType, targetId) {
    try {
      if (window.app && window.app.api) {
        await window.app.api.stopStream(targetType, targetId);
        await this.refresh();

        // Show success message
        this.showMessage(
          `Stream stopped for ${targetType} "${targetId}"`,
          "success"
        );
      }
    } catch (error) {
      console.error("Failed to stop stream:", error);
      this.showMessage(`Failed to stop stream: ${error.message}`, "error");
    }
  }

  async stopAllStreams() {
    try {
      if (window.app && window.app.api) {
        await window.app.api.stopAllStreams();
        await this.refresh();

        // Show success message
        this.showMessage("All streams stopped", "success");
      }
    } catch (error) {
      console.error("Failed to stop all streams:", error);
      this.showMessage(`Failed to stop all streams: ${error.message}`, "error");
    }
  }

  showMessage(message, type = "info") {
    // Create a temporary message element
    const messageEl = document.createElement("div");
    messageEl.className = `message message--${type}`;
    messageEl.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      padding: 12px 16px;
      border-radius: 6px;
      background: ${
        type === "success"
          ? "#10b981"
          : type === "error"
          ? "#ef4444"
          : "#3b82f6"
      };
      color: white;
      font-size: 14px;
      z-index: 1000;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
    `;
    messageEl.textContent = message;

    document.body.appendChild(messageEl);

    // Remove after 3 seconds
    setTimeout(() => {
      if (messageEl.parentNode) {
        messageEl.parentNode.removeChild(messageEl);
      }
    }, 3000);
  }

  formatDuration(milliseconds) {
    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      return `${hours}h ${minutes % 60}m`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds % 60}s`;
    } else {
      return `${seconds}s`;
    }
  }

  destroy() {
    this.stopAutoRefresh();
    this.stopPreviewLoop();
  }

  async drawPreviews(nowMs) {
    if (!this.container || !Array.isArray(this.streams)) return;
    const t = (nowMs || performance.now()) / 1000;
    const canvases = Array.from(
      this.container.querySelectorAll(".stream-item .stream-preview")
    );
    // Reuse one streams snapshot for this frame to avoid flicker and redundant fetches
    let snapshot = this.streams;
    await Promise.all(
      canvases.map(async (cv) => {
        const row = cv.closest(".stream-item");
        if (!row) return;
        const key = row.getAttribute("data-key") || "";
        const s = snapshot.find((x) => x.key === key);
        if (!s) return;
        try {
          const ctx = cv.getContext("2d");
          const w = cv.width;
          const h = cv.height;
          const n = Math.max(1, Math.min(300, s.leds || 60));
          const resp = await window.app.api.previewEffect(
            s.effectId,
            s.params || {},
            n,
            t
          );
          const rgb = (resp && resp.rgb) || [];
          ctx.clearRect(0, 0, w, h);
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
        } catch {}
      })
    );
  }

  openPreviewSse() {
    // Switch to pure client-side rendering using PreviewRenderer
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
        const t = performance.now() / 1000;
        const canvases = Array.from(
          this.container.querySelectorAll(".stream-item .stream-preview")
        );
        // Use current streams data already fetched via getStreams polling (low freq)
        const streams = this.streams || [];
        const byKey = new Map(streams.map((s) => [s.key, s]));
        canvases.forEach((cv) => {
          const row = cv.closest(".stream-item");
          if (!row) return;
          const key = row.getAttribute("data-key") || "";
          const s = byKey.get(key);
          if (!s) return;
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
        this._raf = requestAnimationFrame(step);
      };
      this._raf = requestAnimationFrame(step);
    } catch {}
  }
}
