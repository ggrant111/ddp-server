/**
 * Real-time rendering service
 */
import { sendDdpFrame } from "../../ddp.js";
import { readJson } from "../storage/index.js";
import { config } from "../config/index.js";

export class RenderService {
  constructor(effectService) {
    this.effectService = effectService;
    this.isRunning = false;
    this.intervalId = null;
    this._sseClients = new Set();
    this._lastActiveSig = null;
    this._lastSseSig = null;
  }

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.intervalId = setInterval(() => this.renderLoop(), 1000 / 30); // 30 FPS
  }

  stop() {
    if (!this.isRunning) return;
    this.isRunning = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  /** Ensure the render loop is running (used by /api/play) */
  async ensureRunning() {
    if (!this.isRunning) this.start();
  }

  /**
   * Hint that a target has started/updated an effect.
   * The loop reads effectService.active each tick, so we just ensure running.
   */
  async playTarget(_key, _effectId, _params) {
    await this.ensureRunning();
  }

  /**
   * Stop rendering a single target and black-frame any physical device
   * that is no longer touched by any other active target.
   */
  async stopTarget(key) {
    try {
      const [targetType, targetId] = key.split(":");
      const [devices, virtuals] = await Promise.all([
        readJson("devices"),
        readJson("virtuals"),
      ]);
      const devicesById = Object.fromEntries(devices.map((d) => [d.id, d]));
      const virtualsById = Object.fromEntries(virtuals.map((v) => [v.id, v]));

      const touchedDeviceIds = await this.getTouchedDevicesForKey(
        { targetType, targetId },
        { devicesById, virtualsById }
      );

      for (const devId of touchedDeviceIds) {
        const stillTouched = await this.deviceTouchedByAnyOtherActiveTarget(
          devId,
          key,
          { devicesById, virtualsById }
        );
        if (!stillTouched) {
          const dev = devicesById[devId];
          if (dev) await this.sendBlackToDevice(dev);
        }
      }

      // Notify webhook about stream removal and SSE broadcast
      this.emitStreamsWebhook("stopped", { key });
      this.broadcastActive();
    } catch (e) {
      console.error("RenderService stopTarget error:", e);
    }
  }

  /** Push an all-black frame to a single physical device */
  async sendBlackToDevice(device) {
    try {
      const black = Buffer.alloc(device.numLeds * 3, 0);
      await sendDdpFrame({ host: device.ip, rgbBuffer: black, port: 4048 });
    } catch (e) {
      console.error(`sendBlackToDevice error for ${device?.id}:`, e);
    }
  }

  /** Optional: global stop hook used by /api/streams (stop all) */
  async stopAll() {
    try {
      this.stop();
      console.log("RenderService: all streams halted");
      // Emit full reset webhook and SSE broadcast
      this.emitStreamsWebhook("stopped_all", {});
      this.broadcastActive();
    } catch (e) {
      console.error("RenderService stopAll error:", e);
    }
  }

  async renderLoop() {
    try {
      const t = Date.now() / 1000;
      const [devices, virtuals] = await Promise.all([
        readJson("devices"),
        readJson("virtuals"),
      ]);

      const devicesById = Object.fromEntries(devices.map((d) => [d.id, d]));
      const virtualsById = Object.fromEntries(virtuals.map((v) => [v.id, v]));

      // Build one working frame per physical device
      const deviceFrames = this.ensureDeviceFrames(devices);
      // Track which physical devices are actually touched this frame
      const touchedDeviceIds = new Set();

      for (const [key, cfg] of Object.entries(this.effectService.active)) {
        const [targetType, targetId] = key.split(":");
        const { effectId, params } = cfg || {};

        if (targetType === "device") {
          const dev = devicesById[targetId];
          if (!dev) continue;
          const frame = this.effectService.renderEffect(
            effectId,
            dev.numLeds,
            t,
            params || {}
          );
          this.blit(frame, deviceFrames[dev.id], 0);
          touchedDeviceIds.add(dev.id);
        } else if (targetType === "virtual") {
          const v = virtualsById[targetId];
          if (!v) continue;

          const totalLeds = (v.segments || []).reduce(
            (a, s) => a + Math.max(0, s.stop - s.start),
            0
          );

          const vFrame = this.effectService.renderEffect(
            effectId,
            totalLeds,
            t,
            params || {}
          );

          let cursor = 0;
          for (const seg of v.segments || []) {
            const dev = devicesById[seg.deviceId];
            if (!dev) continue;
            const segLen = Math.max(0, seg.stop - seg.start);
            if (segLen <= 0) continue;
            const slice = this.copySlice(vFrame, cursor, segLen);
            cursor += segLen;
            this.blit(slice, deviceFrames[dev.id], seg.start);
            touchedDeviceIds.add(dev.id);
          }
        }
      }

      // Only send packets to devices that were actually touched this frame
      for (const devId of touchedDeviceIds) {
        const d = devicesById[devId];
        if (!d) continue;
        const buf = Buffer.from(deviceFrames[devId]);
        await sendDdpFrame({ host: d.ip, rgbBuffer: buf, port: 4048 });
      }

      // Emit webhook with current active summary once per tick if changed
      this.maybeEmitActiveSnapshot();
      this.maybeBroadcastActive();
    } catch (error) {
      console.error("Render loop error:", error);
      // Keep loop alive
    }
  }

  ensureDeviceFrames(devices) {
    const frames = {};
    for (const d of devices) {
      frames[d.id] = new Uint8Array(d.numLeds * 3); // zeros
    }
    return frames;
  }

  // ---- Webhook helpers ----
  async emitStreamsWebhook(event, payload) {
    try {
      const url = config.webhooks?.streamsUrl;
      if (!url) return;
      const body = {
        event,
        ts: Date.now(),
        payload,
      };
      await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(config.webhooks?.secret
            ? { "X-Webhook-Secret": config.webhooks.secret }
            : {}),
        },
        body: JSON.stringify(body),
      }).catch(() => {});
    } catch {}
  }

  async maybeEmitActiveSnapshot() {
    try {
      const url = config.webhooks?.streamsUrl;
      if (!url) return;
      const active = this.effectService.active || {};
      const sig = JSON.stringify(active);
      if (sig === this._lastActiveSig) return;
      this._lastActiveSig = sig;
      await this.emitStreamsWebhook("active", { active });
    } catch {}
  }

  // ---- SSE (browser) helpers ----
  addSseClient(res) {
    try {
      this._sseClients.add(res);
      const active = this.effectService.active || {};
      const payload = `event: active\ndata: ${JSON.stringify({
        active,
        ts: Date.now(),
      })}\n\n`;
      res.write(payload);
    } catch {}
    return () => {
      try {
        this._sseClients.delete(res);
      } catch {}
    };
  }
  broadcastActive() {
    try {
      if (!this._sseClients.size) return;
      const active = this.effectService.active || {};
      const payload = `event: active\ndata: ${JSON.stringify({
        active,
        ts: Date.now(),
      })}\n\n`;
      for (const res of Array.from(this._sseClients)) {
        try {
          res.write(payload);
        } catch {
          this._sseClients.delete(res);
        }
      }
    } catch {}
  }
  maybeBroadcastActive() {
    try {
      const active = this.effectService.active || {};
      const sig = JSON.stringify(active);
      if (sig === this._lastSseSig) return;
      this._lastSseSig = sig;
      this.broadcastActive();
    } catch {}
  }

  blit(src, dst, dstOffset) {
    const byteOffset = dstOffset * 3;
    dst.set(src, byteOffset);
  }

  copySlice(src, startLed, lenLeds) {
    const start = startLed * 3;
    const end = start + lenLeds * 3;
    return src.subarray(start, end);
  }

  /**
   * Given a target key, determine which physical devices it affects.
   * Returns a Set of device IDs.
   */
  async getTouchedDevicesForKey(
    { targetType, targetId },
    { devicesById, virtualsById }
  ) {
    const touched = new Set();
    if (targetType === "device") {
      if (devicesById[targetId]) touched.add(targetId);
    } else if (targetType === "virtual") {
      const v = virtualsById[targetId];
      if (v && Array.isArray(v.segments)) {
        for (const seg of v.segments) {
          if (devicesById[seg.deviceId]) touched.add(seg.deviceId);
        }
      }
    }
    return touched;
  }

  /**
   * Check if a physical device is still touched by any OTHER active target (not `excludeKey`).
   */
  async deviceTouchedByAnyOtherActiveTarget(
    deviceId,
    excludeKey,
    { devicesById, virtualsById }
  ) {
    for (const [key] of Object.entries(this.effectService.active)) {
      if (key === excludeKey) continue;

      const [tType, tId] = key.split(":");
      if (tType === "device") {
        if (tId === deviceId) return true;
      } else if (tType === "virtual") {
        const v = virtualsById[tId];
        if (!v || !Array.isArray(v.segments)) continue;
        for (const seg of v.segments) {
          if (seg.deviceId === deviceId) return true;
        }
      }
    }
    return false;
  }
}
