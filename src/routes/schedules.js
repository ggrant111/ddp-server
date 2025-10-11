/**
 * Schedules API routes
 */
import express from "express";
import { ScheduleService } from "../services/scheduleService.js";

const router = express.Router();
const scheduleService = new ScheduleService();

// GET /api/schedules
router.get("/", async (req, res) => {
  try {
    const schedules = await scheduleService.getAll();
    res.json(schedules);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/schedules/:id
router.get("/:id", async (req, res) => {
  try {
    const schedule = await scheduleService.getById(req.params.id);
    if (!schedule) {
      return res.status(404).json({ error: "Schedule not found" });
    }
    res.json(schedule);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/schedules
router.post("/", async (req, res) => {
  try {
    const schedule = await scheduleService.create(req.body);
    res.json(schedule);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT /api/schedules/:id
router.put("/:id", async (req, res) => {
  try {
    const schedule = await scheduleService.update(req.params.id, req.body);
    res.json(schedule);
  } catch (error) {
    const status = error.message.includes("not found") ? 404 : 400;
    res.status(status).json({ error: error.message });
  }
});

// DELETE /api/schedules/:id
router.delete("/:id", async (req, res) => {
  try {
    const result = await scheduleService.delete(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/schedules/:id/toggle
router.post("/:id/toggle", async (req, res) => {
  try {
    const { enabled } = req.body;
    const schedule = await scheduleService.toggle(req.params.id, enabled);
    res.json(schedule);
  } catch (error) {
    const status = error.message.includes("not found") ? 404 : 500;
    res.status(status).json({ error: error.message });
  }
});

export default router;
