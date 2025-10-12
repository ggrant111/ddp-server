// routes/effects.js
import { Router } from "express";
const router = Router();
import { renderEffect as renderEffectFn } from "../effects/index.js";

router.get("/", (req, res) => {
  const es = req.app.locals.effectService;
  if (!es)
    return res.status(500).json({ error: "effectService not initialized" });
  const list = (es.getAllEffects?.() || es.effects || []).map((e) => ({
    id: e.id,
    name: e.name || e.id,
    params: e.defaults || e.params || undefined,
  }));
  res.json(list);
});

router.get("/active", (req, res) => {
  const es = req.app.locals.effectService;
  if (!es)
    return res.status(500).json({ error: "effectService not initialized" });
  res.json({ ok: true, active: es.active || {} });
});

// Preview an effect frame for a given number of LEDs and time
router.post("/preview", (req, res) => {
  try {
    const { effectId, params, n, t } = req.body || {};
    const numLeds = Math.max(1, Math.min(1024, n | 0 || 60));
    const timeSec = typeof t === "number" ? t : 0;

    const es = req.app.locals.effectService;
    if (!es)
      return res.status(500).json({ error: "effectService not initialized" });

    const fx = es.getEffect?.(effectId);
    if (!fx)
      return res.status(404).json({ error: `Unknown effectId: ${effectId}` });

    // Use effectService to ensure same implementation as runtime
    const frame = es.renderEffect(effectId, numLeds, timeSec, params || {});
    // Return raw RGB array (length = numLeds*3)
    res.json({ ok: true, n: numLeds, rgb: Array.from(frame) });
  } catch (e) {
    console.error("POST /api/effects/preview error:", e);
    res.status(500).json({ error: String(e) });
  }
});

export default router;
