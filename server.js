import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { sendDdpFrame } from "./ddp.js";
import { readJson, writeJson, upsertItem, deleteItem } from "./storage.js";
import { listEffects, renderEffect } from "./effects.js";
import { makeScheduler, readSchedules, writeSchedules } from "./scheduler.js";
import { readScenes, upsertScene, deleteScene } from "./scenes.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// CORS + PNA
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.header("Access-Control-Allow-Private-Network", "true");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: "10mb" }));

// Static UI
app.use("/", express.static(path.join(__dirname, "public")));

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// -------- Devices --------
app.get("/api/devices", async (_req, res) => {
  const devices = await readJson("devices");
  res.json(devices);
});

app.post("/api/devices", async (req, res) => {
  try {
    const { id, name, ip, numLeds } = req.body || {};
    if (
      !id ||
      !ip ||
      !Number.isInteger(Number(numLeds)) ||
      Number(numLeds) <= 0
    ) {
      return res
        .status(400)
        .json({ error: "id, ip, and positive integer numLeds are required" });
    }
    const device = { id, name: name || id, ip, numLeds: Number(numLeds) };
    await upsertItem("devices", device);
    res.json(device);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

app.delete("/api/devices/:id", async (req, res) => {
  const id = req.params.id;
  // Also remove any virtual segments referencing this device
  const virtuals = await readJson("virtuals");
  const cleaned = virtuals.map((v) => ({
    ...v,
    segments: (v.segments || []).filter((s) => s.deviceId !== id),
  }));
  await writeJson("virtuals", cleaned);
  const result = await deleteItem("devices", id);
  res.json(result);
});

// -------- Virtuals --------
function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return Math.max(aStart, bStart) < Math.min(aEnd, bEnd);
}

async function validateVirtual(newVirtual) {
  const devices = await readJson("devices");
  const byId = Object.fromEntries(devices.map((d) => [d.id, d]));

  // basic checks & device bounds
  for (const seg of newVirtual.segments || []) {
    if (!byId[seg.deviceId]) {
      return `Unknown deviceId: ${seg.deviceId}`;
    }
    const dev = byId[seg.deviceId];
    const start = Number(seg.start);
    const stop = Number(seg.stop);
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(stop) ||
      start < 0 ||
      stop <= start ||
      stop > dev.numLeds
    ) {
      return `Invalid range for ${seg.deviceId}: start ${seg.start}, stop ${seg.stop}, device has ${dev.numLeds} LEDs`;
    }
  }

  // no overlaps WITHIN this virtual per device
  const byDev = {};
  for (const seg of newVirtual.segments || []) {
    const arr = (byDev[seg.deviceId] = byDev[seg.deviceId] || []);
    arr.push([Number(seg.start), Number(seg.stop)]);
  }
  for (const [devId, arr] of Object.entries(byDev)) {
    arr.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < arr.length; i++) {
      if (rangesOverlap(arr[i - 1][0], arr[i - 1][1], arr[i][0], arr[i][1])) {
        return `Overlapping ranges in virtual ${newVirtual.id} for device ${devId}`;
      }
    }
  }

  // global overlap check across ALL virtuals
  const virtuals = await readJson("virtuals");
  for (const v of virtuals) {
    if (v.id === newVirtual.id) continue; // skip self on update
    for (const segA of v.segments || []) {
      for (const segB of newVirtual.segments || []) {
        if (segA.deviceId === segB.deviceId) {
          if (
            rangesOverlap(
              Number(segA.start),
              Number(segA.stop),
              Number(segB.start),
              Number(segB.stop)
            )
          ) {
            return `Range overlaps with existing virtual ${v.id} on device ${segA.deviceId}`;
          }
        }
      }
    }
  }

  return null;
}

app.get("/api/virtuals", async (_req, res) => {
  const virtuals = await readJson("virtuals");
  res.json(virtuals);
});

app.post("/api/virtuals", async (req, res) => {
  try {
    const { id, name, segments } = req.body || {};
    if (!id || !Array.isArray(segments) || segments.length === 0) {
      return res
        .status(400)
        .json({ error: "id and non-empty segments[] are required" });
    }
    const virtual = {
      id,
      name: name || id,
      segments: segments.map((s) => ({
        deviceId: s.deviceId,
        start: Number(s.start),
        stop: Number(s.stop),
      })),
    };
    const err = await validateVirtual(virtual);
    if (err) return res.status(400).json({ error: err });
    await upsertItem("virtuals", virtual);
    res.json(virtual);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

app.delete("/api/virtuals/:id", async (req, res) => {
  const id = req.params.id;
  const result = await deleteItem("virtuals", id);
  res.json(result);
});

// -------- Sending Frames --------

// Back-compat endpoints (device)
app.post("/ddp/fullframe", async (req, res) => {
  try {
    const { ip, port = 4048, rgbBase64 } = req.body || {};
    if (!ip || !rgbBase64)
      return res.status(400).json({ error: "ip and rgbBase64 are required" });
  const rgb = Buffer.from(rgbBase64, "base64");
  await sendDdpFrame({ host: ip, rgbBuffer: rgb, port });
    res.json({ ok: true, bytes: rgb.length });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

app.post("/ddp/region", async (req, res) => {
  try {
    const { ip, port = 4048, offset = 0, rgbBase64 } = req.body || {};
    if (!ip || !rgbBase64)
      return res.status(400).json({ error: "ip and rgbBase64 are required" });
    const rgb = Buffer.from(rgbBase64, "base64");
    await sendDdpFrame({
      host: ip,
      rgbBuffer: rgb,
      port,
      baseOffset: Number(offset) || 0,
    });
    res.json({ ok: true, bytes: rgb.length, offset: Number(offset) || 0 });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

// High-level: send to device by id
app.post("/api/send/device-frame", async (req, res) => {
  try {
    const { deviceId, offset = 0, rgbBase64, port = 4048 } = req.body || {};
    if (!deviceId || !rgbBase64)
      return res
        .status(400)
        .json({ error: "deviceId and rgbBase64 are required" });
    const devices = await readJson("devices");
    const dev = devices.find((d) => d.id === deviceId);
    if (!dev)
      return res.status(404).json({ error: `Device not found: ${deviceId}` });
    const rgb = Buffer.from(rgbBase64, "base64");
    await sendDdpFrame({ host: dev.ip, rgbBuffer: rgb, port, baseOffset: Number(offset) || 0 });
    res.json({
      ok: true,
      bytes: rgb.length,
      offset: Number(offset) || 0,
      ip: dev.ip,
    });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

// High-level: send frame to virtual (buffer length must equal total LEDs of segments)
app.post("/api/send/virtual-frame", async (req, res) => {
  try {
    const { virtualId, rgbBase64, port = 4048 } = req.body || {};
    if (!virtualId || !rgbBase64)
      return res
        .status(400)
        .json({ error: "virtualId and rgbBase64 are required" });

    const [devices, virtuals] = await Promise.all([
      readJson("devices"),
      readJson("virtuals"),
    ]);
    const byId = Object.fromEntries(devices.map((d) => [d.id, d]));
    const v = virtuals.find((x) => x.id === virtualId);
    if (!v)
      return res.status(404).json({ error: `Virtual not found: ${virtualId}` });

    // Compute total length in LEDs
    const totalLeds = (v.segments || []).reduce(
      (acc, s) => acc + (s.stop - s.start),
      0
    );
    const rgb = Buffer.from(rgbBase64, "base64");
    if (rgb.length !== totalLeds * 3) {
      return res.status(400).json({
        error: `Payload bytes ${rgb.length} do not match virtual LEDs ${totalLeds}*3`,
      });
    }

    // Slice & send for each segment in order
    let cursor = 0;
    for (const seg of v.segments) {
      const dev = byId[seg.deviceId];
      if (!dev) continue;
      const segLen = seg.stop - seg.start;
  const slice = rgb.subarray(cursor, cursor + segLen * 3);
  cursor += segLen * 3;
  await sendDdpFrame({ host: dev.ip, rgbBuffer: slice, port, baseOffset: seg.start });
    }

    res.json({ ok: true, totalBytes: rgb.length, totalLeds });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

// -------- Effects Engine --------
const ACTIVE_FILE = "./data/active.json";
let active = {}; // key: 'device:ID' | 'virtual:ID' -> { effectId, params }

async function loadActive() {
  try {
    active = JSON.parse(
      await (await import("fs")).promises.readFile(ACTIVE_FILE, "utf-8")
    );
  } catch {
    active = {};
  }
}
async function saveActive() {
  try {
    await (
      await import("fs")
    ).promises.writeFile(ACTIVE_FILE, JSON.stringify(active, null, 2), "utf-8");
  } catch {}
}

function targetKey(tt, id) {
  return `${tt}:${id}`;
}

app.get("/api/effects", (_req, res) => {
  res.json(listEffects());
});
app.get("/api/effects/active", (_req, res) => {
  res.json(active);
});

app.post("/api/effects/apply", async (req, res) => {
  const body = req.body || {};
  const targetTypeRaw = body.targetType;
  const targetIdRaw = body.targetId;
  const effectIdRaw = body.effectId;
  const params = body.params || {};

  const targetType = targetTypeRaw ? String(targetTypeRaw).trim().toLowerCase() : "";
  const targetId = targetIdRaw ? String(targetIdRaw).trim() : "";
  const effectId = effectIdRaw ? String(effectIdRaw).trim() : "";

  if (!targetType || !targetId || !effectId) {
    console.warn("Invalid /api/effects/apply payload:", { targetTypeRaw, targetIdRaw, effectIdRaw });
    return res.status(400).json({ error: "targetType, targetId, effectId required" });
  }

  const key = targetKey(targetType, targetId);
  active[key] = { effectId, params };
  await saveActive();
  res.json({ ok: true, key });
});

app.post("/api/effects/stop", async (req, res) => {
  const { targetType, targetId } = req.body || {};
  if (!targetType || !targetId)
    return res.status(400).json({ error: "targetType, targetId required" });
  const key = targetKey(targetType, targetId);
  delete active[key];
  await saveActive();
  res.json({ ok: true });
});

// Replace your existing helpers with these:

async function sendToDeviceBuffer(device, buf, offset = 0, port = 4048) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf); // <-- convert here
  await sendDdpFrame({ host: device.ip, rgbBuffer: b, port, baseOffset: offset });
}

async function sendToVirtualBuffer(virtual, devicesById, buf, port = 4048) {
  let cursor = 0;
  for (const seg of virtual.segments || []) {
    const dev = devicesById[seg.deviceId];
    if (!dev) continue;
    const segLen = seg.stop - seg.start;
    const slice = buf.subarray(cursor, cursor + segLen * 3);
    cursor += segLen * 3;
    const b = Buffer.isBuffer(slice) ? slice : Buffer.from(slice); // <-- convert here
    await sendToDeviceBuffer(dev, b, seg.start, port);
  }
}


// ---- Per-device compositor helpers ----
function ensureDeviceFrames(devices) {
  const frames = {};
  for (const d of devices) {
    frames[d.id] = new Uint8Array(d.numLeds * 3); // zeros
  }
  return frames;
}
function blit(src, dst, dstOffset /* in LEDs */) {
  const byteOffset = dstOffset * 3;
  dst.set(src, byteOffset);
}
function copySlice(src, startLed, lenLeds) {
  const start = startLed * 3;
  const end = start + lenLeds * 3;
  return src.subarray(start, end);
}

// Main render loop (~30 FPS)
await loadActive();
setInterval(async () => {
  try {
    const t = Date.now() / 1000;
    const [devices, virtuals] = await Promise.all([
      readJson("devices"),
      readJson("virtuals"),
    ]);
    const devicesById = Object.fromEntries(devices.map((d) => [d.id, d]));
    const virtualsById = Object.fromEntries(virtuals.map((v) => [v.id, v]));

    // Build one working frame per physical device
    const deviceFrames = ensureDeviceFrames(devices);

    for (const [key, cfg] of Object.entries(active)) {
      const [tt, id] = key.split(":");
      const { effectId, params } = cfg || {};

      if (tt === "device") {
        const dev = devicesById[id];
        if (!dev) continue;
        const frame = renderEffect(effectId, dev.numLeds, t, params || {});
        blit(frame, deviceFrames[dev.id], 0);

      } else if (tt === "virtual") {
        const v = virtualsById[id];
        if (!v) continue;
        const totalLeds = (v.segments || []).reduce(
          (a, s) => a + (s.stop - s.start),
          0
        );
        const vFrame = renderEffect(effectId, totalLeds, t, params || {});

        let cursor = 0;
        for (const seg of v.segments) {
          const dev = devicesById[seg.deviceId];
          if (!dev) continue;
          const segLen = seg.stop - seg.start;
          const slice = copySlice(vFrame, cursor, segLen);
          cursor += segLen;
          blit(slice, deviceFrames[dev.id], seg.start);
        }
      }
    }

    // Now send exactly one packet per device per tick
    for (const d of devices) {
      const buf = Buffer.from(deviceFrames[d.id]);
      await sendDdpFrame({ host: d.ip, rgbBuffer: buf, port: 4048 });
    }
  } catch (e) {
    // keep loop alive
  }
}, 1000 / 30);
// -------- Scenes --------
// A scene is: { id, name, entries: [ { targetType, targetId, effectId, params } ] }

app.get("/api/scenes", async (_req, res) => {
  res.json(await readScenes());
});

app.post("/api/scenes", async (req, res) => {
  try {
    const scene = req.body || {};
    if (!scene.id || !Array.isArray(scene.entries))
      return res.status(400).json({ error: "id and entries[] required" });
    scene.name = scene.name || scene.id;
    await upsertScene(scene);
    res.json(scene);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

app.delete("/api/scenes/:id", async (req, res) => {
  res.json(await deleteScene(req.params.id));
});

// Activate a scene: apply all entries at once
app.post("/api/scenes/:id/activate", async (req, res) => {
  const id = req.params.id;
  const scenes = await readScenes();
  const sc = scenes.find((s) => s.id === id);
  if (!sc) return res.status(404).json({ error: "scene not found" });
  // Replace active state with scene's entries
  const nextActive = {};
  for (const ent of sc.entries) {
    const tt = ent.targetType ? String(ent.targetType).trim().toLowerCase() : "";
    const tid = ent.targetId ? String(ent.targetId).trim() : "";
    const ef = ent.effectId ? String(ent.effectId).trim() : "";
    if (!tt || !tid || !ef) {
      console.warn("Skipping invalid scene entry when activating scene", sc.id, ent);
      continue;
    }
    const key = targetKey(tt, tid);
    nextActive[key] = { effectId: ef, params: ent.params || {} };
  }
  active = nextActive;
  await saveActive();
  res.json({ ok: true, applied: Object.keys(active).length });
});

// Snapshot current active map into a new/updated scene
app.post("/api/scenes/save-active", async (req, res) => {
  try {
    const { id, name } = req.body || {};
    if (!id) return res.status(400).json({ error: "id required" });
    const entries = Object.entries(active).map(([key, cfg]) => {
      const [targetType, targetId] = key.split(":");
      return {
        targetType,
        targetId,
        effectId: cfg.effectId,
        params: cfg.params || {},
      };
    });
    const scene = { id, name: name || id, entries };
    await upsertScene(scene);
    res.json(scene);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

async function activateSceneNow(sceneId) {
  const scenes = await readScenes();
  const sc = scenes.find((s) => s.id === sceneId);
  if (!sc) throw new Error("scene not found: " + sceneId);
  const nextActive = {};
  for (const ent of sc.entries) {
    const tt = ent.targetType ? String(ent.targetType).trim().toLowerCase() : "";
    const tid = ent.targetId ? String(ent.targetId).trim() : "";
    const ef = ent.effectId ? String(ent.effectId).trim() : "";
    if (!tt || !tid || !ef) {
      console.warn("Skipping invalid scene entry when activating scene now", sc.id, ent);
      continue;
    }
    const key = targetKey(tt, tid);
    nextActive[key] = { effectId: ef, params: ent.params || {} };
  }
  active = nextActive;
  await saveActive();
  return { ok: true, applied: Object.keys(active).length };
}

// -------- Scheduler --------
function applyEffectNow({ targetType, targetId, effectId, params }) {
  const key = targetKey(targetType, targetId);
  active[key] = { effectId, params: params || {} };
  return saveActive();
}
function stopEffectNow({ targetType, targetId }) {
  const key = targetKey(targetType, targetId);
  delete active[key];
  return saveActive();
}

const scheduler = makeScheduler(
  applyEffectNow,
  stopEffectNow,
  activateSceneNow
);
scheduler.start();

app.get("/api/schedules", async (_req, res) => {
  res.json(await readSchedules());
});

app.post("/api/schedules", async (req, res) => {
  try {
    const sch = req.body || {};
    if (!sch.id) return res.status(400).json({ error: "id required" });
    sch.enabled = sch.enabled !== false;
    const list = await readSchedules();
    const idx = list.findIndex((x) => x.id === sch.id);
    if (idx >= 0) list[idx] = sch;
    else list.push(sch);
    await writeSchedules(list);
    res.json(sch);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

app.post("/api/schedules/:id/toggle", async (req, res) => {
  const id = req.params.id;
  const { enabled } = req.body || {};
  const list = await readSchedules();
  const idx = list.findIndex((x) => x.id === id);
  if (idx < 0) return res.status(404).json({ error: "not found" });
  list[idx].enabled = Boolean(enabled);
  await writeSchedules(list);
  res.json(list[idx]);
});

app.delete("/api/schedules/:id", async (req, res) => {
  const id = req.params.id;
  const list = await readSchedules();
  const next = list.filter((x) => x.id !== id);
  await writeSchedules(next);
  res.json({ ok: true });
});

// ---------------- Devices: GET one + PUT ----------------
app.get("/api/devices/:id", async (req, res) => {
  const list = await readJson("devices");
  const item = list.find((d) => d.id === req.params.id);
  if (!item) return res.status(404).json({ error: "not found" });
  res.json(item);
});

app.put("/api/devices/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const { name, ip, numLeds } = req.body || {};
    if (!ip || !Number.isInteger(Number(numLeds)) || Number(numLeds) <= 0) {
      return res
        .status(400)
        .json({ error: "ip and positive integer numLeds are required" });
    }
    const list = await readJson("devices");
    const idx = list.findIndex((x) => x.id === id);
    if (idx < 0) return res.status(404).json({ error: "not found" });
    list[idx] = {
      ...list[idx],
      name: name || id,
      ip,
      numLeds: Number(numLeds),
    };
    await writeJson("devices", list);
    res.json(list[idx]);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

// ---------------- Virtuals: GET one + PUT ----------------
app.get("/api/virtuals/:id", async (req, res) => {
  const list = await readJson("virtuals");
  const item = list.find((v) => v.id === req.params.id);
  if (!item) return res.status(404).json({ error: "not found" });
  res.json(item);
});

app.put("/api/virtuals/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const { name, segments } = req.body || {};
    if (!Array.isArray(segments) || segments.length === 0) {
      return res.status(400).json({ error: "non-empty segments[] required" });
    }
    const virtual = {
      id,
      name: name || id,
      segments: segments.map((s) => ({
        deviceId: s.deviceId,
        start: Number(s.start),
        stop: Number(s.stop),
      })),
    };
    const err = await validateVirtual(virtual);
    if (err) return res.status(400).json({ error: err });

    const list = await readJson("virtuals");
    const idx = list.findIndex((v) => v.id === id);
    if (idx < 0) return res.status(404).json({ error: "not found" });
    list[idx] = virtual;
    await writeJson("virtuals", list);
    res.json(list[idx]);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

// ---------------- Scenes: GET one + PUT ----------------
app.get("/api/scenes/:id", async (req, res) => {
  const scenes = await readScenes();
  const sc = scenes.find((s) => s.id === req.params.id);
  if (!sc) return res.status(404).json({ error: "not found" });
  res.json(sc);
});

app.put("/api/scenes/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const scene = req.body || {};
    if (!Array.isArray(scene.entries))
      return res.status(400).json({ error: "entries[] required" });
    scene.id = id;
    scene.name = scene.name || id;
    await upsertScene(scene);
    res.json(scene);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

// ---------------- Schedules: GET one + PUT ----------------
app.get("/api/schedules/:id", async (req, res) => {
  const list = await readSchedules();
  const item = list.find((v) => v.id === req.params.id);
  if (!item) return res.status(404).json({ error: "not found" });
  res.json(item);
});

app.put("/api/schedules/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const incoming = req.body || {};
    const list = await readSchedules();
    const idx = list.findIndex((x) => x.id === id);
    if (idx < 0) return res.status(404).json({ error: "not found" });
    // Merge but keep id stable
    list[idx] = { ...list[idx], ...incoming, id };
    await writeSchedules(list);
    res.json(list[idx]);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

const PORT = process.env.PORT || 8787;
app.listen(PORT, () => {
  console.log(`DDP Bridge+UI listening on http://localhost:${PORT}`);
});
