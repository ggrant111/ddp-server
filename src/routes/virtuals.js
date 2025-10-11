/**
 * Virtual device API routes
 */
import express from "express";
import { VirtualService } from "../services/virtualService.js";

const router = express.Router();
const virtualService = new VirtualService();

// GET /api/virtuals
router.get("/", async (req, res) => {
  try {
    const virtuals = await virtualService.getAll();
    res.json(virtuals);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/virtuals/:id
router.get("/:id", async (req, res) => {
  try {
    const virtual = await virtualService.getById(req.params.id);
    if (!virtual) {
      return res.status(404).json({ error: "Virtual device not found" });
    }
    res.json(virtual);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/virtuals
router.post("/", async (req, res) => {
  try {
    const virtual = await virtualService.create(req.body);
    res.json(virtual);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT /api/virtuals/:id
router.put("/:id", async (req, res) => {
  try {
    const virtual = await virtualService.update(req.params.id, req.body);
    res.json(virtual);
  } catch (error) {
    const status = error.message.includes("not found") ? 404 : 400;
    res.status(status).json({ error: error.message });
  }
});

// DELETE /api/virtuals/:id
router.delete("/:id", async (req, res) => {
  try {
    const result = await virtualService.delete(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
