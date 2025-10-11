// routes/play.js
import { Router } from "express";
import { readJson } from "../storage/index.js"; // ✅ import directly

const router = Router();

// Optional: friendly aliases
const EFFECT_ALIASES = {
  comet: "chase_comet",
  rainbow: "rainbow_cycle",
  wipe: "color_wipe",
};
const normalizeEffectId = (raw) =>
  EFFECT_ALIASES[
    String(raw || "")
      .trim()
      .toLowerCase()
  ] || String(raw || "").trim();

/**
 * POST /api/play
 * Body: { targetType: "device"|"virtual", targetId: string, effectId: string, params?: object }
 */
router.post("/", async (req, res) => {
  try {
    const { targetType, targetId, effectId, params } = req.body || {};
    if (!targetType || !targetId || !effectId) {
      return res
        .status(400)
        .json({ error: "targetType, targetId, and effectId are required" });
    }

    const effectService = req.app.locals.effectService;
    const renderService = req.app.locals.renderService;

    // Resolve/normalize effect id
    const requested = String(effectId).trim();
    const resolvedId = normalizeEffectId(requested);

    // Validate effect exists
    const fx =
      effectService.getEffect?.(resolvedId) ||
      (effectService.effects || []).find((e) => e.id === resolvedId);
    if (!fx) {
      const known = (effectService.effects || []).map((e) => e.id);
      return res
        .status(404)
        .json({
          error: `Unknown effectId: ${requested}`,
          tried: resolvedId,
          knownEffectIds: known,
        });
    }

    // (Optional) Validate target exists (NO dynamic import .then())
    if (req.query.validate !== "0") {
      const [devices, virtuals] = await Promise.all([
        readJson("devices"),
        readJson("virtuals"),
      ]);
      if (targetType === "device" && !devices.some((d) => d.id === targetId)) {
        return res
          .status(404)
          .json({ error: `Unknown device id: ${targetId}` });
      }
      if (
        targetType === "virtual" &&
        !virtuals.some((v) => v.id === targetId)
      ) {
        return res
          .status(404)
          .json({ error: `Unknown virtual id: ${targetId}` });
      }
    }

    const key = effectService.targetKey(targetType, targetId);
    effectService.active[key] = {
      effectId: resolvedId,
      params: params || {},
      startedAt: Date.now(),
    };
    await effectService.saveActive?.();

    await renderService?.playTarget?.(key, resolvedId, params || {});
    await renderService?.ensureRunning?.();

    return res.json({
      ok: true,
      target: { targetType, targetId },
      effectId: resolvedId,
      params: params || {},
    });
  } catch (e) {
    console.error("POST /api/play error:", e);
    return res.status(500).json({ error: String(e) });
  }
});

/**
 * DELETE /api/play/:targetType/:targetId
 */
router.delete("/:targetType/:targetId", async (req, res) => {
  try {
    const { targetType, targetId } = req.params;
    const effectService = req.app.locals.effectService;
    const renderService = req.app.locals.renderService;

    const key = effectService.targetKey(targetType, targetId);
    if (effectService.active[key]) {
      delete effectService.active[key];
      await effectService.saveActive?.();
    }
    await renderService?.stopTarget?.(key);

    return res.json({ ok: true, stopped: { targetType, targetId } });
  } catch (e) {
    console.error("DELETE /api/play/:targetType/:targetId error:", e);
    return res.status(500).json({ error: String(e) });
  }
});

/**
 * GET /api/play/active
 */
router.get("/active", (req, res) => {
  try {
    const effectService = req.app.locals.effectService;
    return res.json({ ok: true, active: effectService.active || {} });
  } catch (e) {
    console.error("GET /api/play/active error:", e);
    return res.status(500).json({ error: String(e) });
  }
});

export default router;
