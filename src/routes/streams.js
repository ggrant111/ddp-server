// routes/streams.js
import { Router } from "express";
import { readJson } from "../storage/index.js";

const router = Router();

/**
 * GET /api/streams
 * Lists all active streams with useful metadata.
 */
router.get("/", async (req, res) => {
  try {
    const effectService = req.app.locals.effectService;
    if (!effectService) {
      return res.status(500).json({ error: "effectService not initialized" });
    }

    const [devices, virtuals] = await Promise.all([
      readJson("devices"),
      readJson("virtuals"),
    ]);
    const devicesById = Object.fromEntries(devices.map((d) => [d.id, d]));
    const virtualsById = Object.fromEntries(virtuals.map((v) => [v.id, v]));

    const active = effectService.active || {};
    const list = Object.entries(active).map(
      ([key, { effectId, params, startedAt }]) => {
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
          effectId,
          params: params || {},
          devicesTouched,
          leds,
          startedAt: startedAt || null,
        };
      }
    );

    res.json({ ok: true, streams: list });
  } catch (e) {
    console.error("GET /api/streams error:", e);
    res.status(500).json({ error: String(e) });
  }
});

/**
 * DELETE /api/streams/:targetType/:targetId
 * Stops a single stream.
 */
router.delete("/:targetType/:targetId", async (req, res) => {
  try {
    const effectService = req.app.locals.effectService;
    const renderService = req.app.locals.renderService;
    if (!effectService || !renderService) {
      return res.status(500).json({ error: "services not initialized" });
    }

    const { targetType, targetId } = req.params;
    const key = effectService.targetKey(targetType, targetId);

    if (effectService.active[key]) {
      delete effectService.active[key];
      await effectService.saveActive?.();
    }

    await renderService.stopTarget?.(key);

    res.json({ ok: true, stopped: { targetType, targetId } });
  } catch (e) {
    console.error("DELETE /api/streams/:targetType/:targetId error:", e);
    res.status(500).json({ error: String(e) });
  }
});

/**
 * DELETE /api/streams
 * Stops all streams.
 */
router.delete("/", async (req, res) => {
  try {
    const effectService = req.app.locals.effectService;
    const renderService = req.app.locals.renderService;
    if (!effectService || !renderService) {
      return res.status(500).json({ error: "services not initialized" });
    }

    // clear registry
    effectService.active = {};
    await effectService.saveActive?.();

    // push black to all physical devices, then stop loop
    const devices = await readJson("devices");
    if (renderService.sendBlackToDevice) {
      for (const d of devices) {
        await renderService.sendBlackToDevice(d);
      }
    }
    await renderService.stopAll?.();

    res.json({ ok: true, message: "All streams stopped" });
  } catch (e) {
    console.error("DELETE /api/streams error:", e);
    res.status(500).json({ error: String(e) });
  }
});

/**
 * POST /api/streams/stop-all
 * Alias for "stop all" if your UI prefers POST.
 */
router.post("/stop-all", async (req, res) => {
  try {
    const effectService = req.app.locals.effectService;
    const renderService = req.app.locals.renderService;
    if (!effectService || !renderService) {
      return res.status(500).json({ error: "services not initialized" });
    }

    effectService.active = {};
    await effectService.saveActive?.();

    const devices = await readJson("devices");
    if (renderService?.sendBlackToDevice) {
      for (const d of devices) await renderService.sendBlackToDevice(d);
    }
    await renderService?.stopAll?.();

    res.json({ ok: true, message: "All streams stopped" });
  } catch (e) {
    console.error("POST /api/streams/stop-all error:", e);
    res.status(500).json({ error: String(e) });
  }
});

export default router;
