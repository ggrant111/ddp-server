/**
 * Device API routes
 */
import express from "express";
import { DeviceService } from "../services/deviceService.js";

const router = express.Router();
const deviceService = new DeviceService();

// GET /api/devices
router.get("/", async (req, res) => {
  try {
    const devices = await deviceService.getAll();
    res.json(devices);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/devices/:id
router.get("/:id", async (req, res) => {
  try {
    const device = await deviceService.getById(req.params.id);
    if (!device) {
      return res.status(404).json({ error: "Device not found" });
    }
    res.json(device);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/devices
router.post("/", async (req, res) => {
  try {
    const device = await deviceService.create(req.body);
    res.json(device);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT /api/devices/:id
router.put("/:id", async (req, res) => {
  try {
    const device = await deviceService.update(req.params.id, req.body);
    res.json(device);
  } catch (error) {
    const status = error.message.includes("not found") ? 404 : 400;
    res.status(status).json({ error: error.message });
  }
});

// DELETE /api/devices/:id
router.delete("/:id", async (req, res) => {
  try {
    const result = await deviceService.delete(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
