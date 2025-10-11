// routes/effects.js
import { Router } from "express";
const router = Router();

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

export default router;
