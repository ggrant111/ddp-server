/**
 * Scenes API routes
 */
import express from "express";
import { SceneService } from "../services/sceneService.js";

const router = express.Router();
const sceneService = new SceneService();

// GET /api/scenes
router.get("/", async (req, res) => {
  try {
    const scenes = await sceneService.getAll();
    res.json(scenes);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/scenes/:id
router.get("/:id", async (req, res) => {
  try {
    const scene = await sceneService.getById(req.params.id);
    if (!scene) {
      return res.status(404).json({ error: "Scene not found" });
    }
    res.json(scene);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/scenes
router.post("/", async (req, res) => {
  try {
    const scene = await sceneService.create(req.body);
    res.json(scene);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT /api/scenes/:id
router.put("/:id", async (req, res) => {
  try {
    const scene = await sceneService.update(req.params.id, req.body);
    res.json(scene);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// DELETE /api/scenes/:id
router.delete("/:id", async (req, res) => {
  try {
    const result = await sceneService.delete(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/scenes/:id/activate
router.post("/:id/activate", async (req, res) => {
  try {
    const effectService = req.app.locals.effectService;
    if (!effectService)
      return res.status(500).json({ error: "effectService not initialized" });
    const result = await sceneService.activateScene(
      req.params.id,
      effectService
    );
    res.json(result);
  } catch (error) {
    const status = error.message.includes("not found") ? 404 : 500;
    res.status(status).json({ error: error.message });
  }
});

// POST /api/scenes/save-active
router.post("/save-active", async (req, res) => {
  try {
    const effectService = req.app.locals.effectService;
    if (!effectService)
      return res.status(500).json({ error: "effectService not initialized" });
    const { id, name } = req.body;
    const scene = await sceneService.saveFromActive(effectService, id, name);
    res.json(scene);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

export default router;
