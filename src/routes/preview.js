// routes/preview.js
import { Router } from "express";
import { readJson } from "../storage/index.js";

const router = Router();

// Browser SSE for stream metadata (active map) to eliminate polling
router.get("/active", (req, res) => {
  try {
    const renderService = req.app.locals.renderService;
    if (!renderService)
      return res.status(500).end("renderService not initialized");
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    const remove = renderService.addSseClient(res);
    req.on("close", () => remove());
  } catch (e) {
    res.status(500).end(String(e));
  }
});

// Server-Sent Events stream for preview frames of active streams
router.get("/streams", async (req, res) => {
  try {
    const effectService = req.app.locals.effectService;
    if (!effectService) {
      return res.status(500).end("effectService not initialized");
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    let alive = true;
    req.on("close", () => {
      alive = false;
      clearInterval(timer);
    });

    const devices = await readJson("devices");
    const virtuals = await readJson("virtuals");
    const devicesById = Object.fromEntries(devices.map((d) => [d.id, d]));
    const virtualsById = Object.fromEntries(virtuals.map((v) => [v.id, v]));

    const tick = () => {
      if (!alive) return;
      try {
        const t = Date.now() / 1000;
        const active = effectService.active || {};
        const out = [];
        for (const [key, cfg] of Object.entries(active)) {
          const [targetType, targetId] = key.split(":");
          const { effectId, params } = cfg || {};
          let leds = 0;
          if (targetType === "device") {
            leds = devicesById[targetId]?.numLeds || 0;
          } else if (targetType === "virtual") {
            const v = virtualsById[targetId];
            if (v && Array.isArray(v.segments)) {
              leds = v.segments.reduce(
                (a, s) => a + Math.max(0, s.stop - s.start),
                0
              );
            }
          }
          const n = Math.min(200, Math.max(10, Math.round(leds || 60)));
          const frame = effectService.renderEffect(
            effectId,
            n,
            t,
            params || {}
          );
          out.push({ key, effectId, leds: n, rgb: Array.from(frame) });
        }
        res.write(`event: frame\n`);
        res.write(
          `data: ${JSON.stringify({ streams: out, ts: Date.now() })}\n\n`
        );
      } catch (e) {
        // ignore tick errors to keep connection alive
      }
    };

    const timer = setInterval(tick, 200); // ~5 fps
    tick();
  } catch (e) {
    res.status(500).end(String(e));
  }
});

export default router;
