/**
 * Main application server
 */
import express from "express";
import path from "path";
import { fileURLToPath } from "url";

// Services & effects
import { RenderService } from "./services/renderService.js";
import {
  effectService,
  registerBuiltInEffects,
} from "./services/effectService.js";

// Middleware
import { corsMiddleware } from "./middleware/cors.js";
import { errorHandler } from "./middleware/errorHandler.js";

// Routes
import devicesRouter from "./routes/devices.js";
import virtualsRouter from "./routes/virtuals.js";
import effectsRouter from "./routes/effects.js"; // <- uses req.app.locals
import scenesRouter from "./routes/scenes.js";
import schedulesRouter from "./routes/schedules.js";
import ddpRouter from "./routes/ddp.js";
import playRouter from "./routes/play.js";
import streamsRouter from "./routes/streams.js";
import previewRouter from "./routes/preview.js";

// Scheduler
import { makeScheduler } from "../scheduler.js";

// Config
import { config } from "./config/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// ---------- Core middleware ----------
app.use(corsMiddleware);
app.use(express.json({ limit: "10mb" }));

// Static UI
app.use("/", express.static(path.join(__dirname, "../public")));

// Health
app.get("/api/health", (_req, res) => res.json({ ok: true }));

// ---------- Initialize effects & services BEFORE routers ----------
registerBuiltInEffects(effectService);
await effectService.loadActive?.();
const renderService = new RenderService(effectService);

// Expose singletons for all routers
app.locals.effectService = effectService;
app.locals.renderService = renderService;
// Expose app on global for modules that don't have req context but need ensureRunning
globalThis.__app = app;

console.log(
  "Effects registered:",
  (effectService.effects || []).map((e) => e.id).join(", ") || "(none)"
);

// ---------- API routes (mount BEFORE error handler) ----------
app.use("/api/devices", devicesRouter);
app.use("/api/virtuals", virtualsRouter);
app.use("/api/effects", effectsRouter);
app.use("/api/scenes", scenesRouter);
app.use("/api/schedules", schedulesRouter);
app.use("/api/send", ddpRouter);
app.use("/api/streams", streamsRouter);
app.use("/api/play", playRouter);
app.use("/api/preview", previewRouter);

// Backward compatibility DDP routes
app.use("/ddp", ddpRouter);

// ---------- Error handling (must be last) ----------
app.use(errorHandler);

// ---------- Scheduler ----------
const scheduler = makeScheduler(
  async ({ targetType, targetId, effectId, params }) => {
    const key = effectService.targetKey(targetType, targetId);
    effectService.active[key] = {
      effectId,
      params: params || {},
      startedAt: Date.now(),
    };
    return effectService.saveActive();
  },
  async ({ targetType, targetId }) => {
    const key = effectService.targetKey(targetType, targetId);
    delete effectService.active[key];
    return effectService.saveActive();
  },
  async (sceneId) => {
    const { SceneService } = await import("./services/sceneService.js");
    const sceneService = new SceneService();
    return sceneService.activateScene(sceneId, effectService);
  }
);

// ---------- Start services ----------
scheduler.start();
renderService.start();

// ---------- Graceful shutdown ----------
process.on("SIGINT", () => {
  console.log("Shutting down gracefully...");
  renderService.stop();
  scheduler.stop();
  process.exit(0);
});
process.on("SIGTERM", () => {
  console.log("Shutting down gracefully...");
  renderService.stop();
  scheduler.stop();
  process.exit(0);
});

// ---------- Listen ----------
const PORT = config.server.port;
app.listen(PORT, () => {
  console.log(`DDP Bridge+UI listening on http://localhost:${PORT}`);
});
