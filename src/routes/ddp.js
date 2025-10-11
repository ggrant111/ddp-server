/**
 * DDP (Dynamic Data Protocol) API routes
 */
import express from "express";
import { createDdpPacket, sendUdp } from "../../ddp.js";
import { readJson } from "../storage/index.js";

const router = express.Router();

// Back-compat endpoints (device)
router.post("/fullframe", async (req, res) => {
  try {
    const { ip, port = 4048, rgbBase64 } = req.body;
    if (!ip || !rgbBase64) {
      return res.status(400).json({ error: "ip and rgbBase64 are required" });
    }

    const rgb = Buffer.from(rgbBase64, "base64");
    const packet = createDdpPacket({ rgbBuffer: rgb, offset: 0 });
    await sendUdp({ host: ip, port, packet });

    res.json({ ok: true, bytes: rgb.length });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/region", async (req, res) => {
  try {
    const { ip, port = 4048, offset = 0, rgbBase64 } = req.body;
    if (!ip || !rgbBase64) {
      return res.status(400).json({ error: "ip and rgbBase64 are required" });
    }

    const rgb = Buffer.from(rgbBase64, "base64");
    const packet = createDdpPacket({
      rgbBuffer: rgb,
      offset: Number(offset) || 0,
    });
    await sendUdp({ host: ip, port, packet });

    res.json({ ok: true, bytes: rgb.length, offset: Number(offset) || 0 });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// High-level: send to device by id
router.post("/device-frame", async (req, res) => {
  try {
    const { deviceId, offset = 0, rgbBase64, port = 4048 } = req.body;
    if (!deviceId || !rgbBase64) {
      return res
        .status(400)
        .json({ error: "deviceId and rgbBase64 are required" });
    }

    const devices = await readJson("devices");
    const device = devices.find((d) => d.id === deviceId);
    if (!device) {
      return res.status(404).json({ error: `Device not found: ${deviceId}` });
    }

    const rgb = Buffer.from(rgbBase64, "base64");
    const packet = createDdpPacket({
      rgbBuffer: rgb,
      offset: Number(offset) || 0,
    });
    await sendUdp({ host: device.ip, port, packet });

    res.json({
      ok: true,
      bytes: rgb.length,
      offset: Number(offset) || 0,
      ip: device.ip,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// High-level: send frame to virtual (buffer length must equal total LEDs of segments)
router.post("/virtual-frame", async (req, res) => {
  try {
    const { virtualId, rgbBase64, port = 4048 } = req.body;
    if (!virtualId || !rgbBase64) {
      return res
        .status(400)
        .json({ error: "virtualId and rgbBase64 are required" });
    }

    const [devices, virtuals] = await Promise.all([
      readJson("devices"),
      readJson("virtuals"),
    ]);

    const devicesById = Object.fromEntries(devices.map((d) => [d.id, d]));
    const virtual = virtuals.find((v) => v.id === virtualId);

    if (!virtual) {
      return res.status(404).json({ error: `Virtual not found: ${virtualId}` });
    }

    // Compute total length in LEDs
    const totalLeds = (virtual.segments || []).reduce(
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
    for (const seg of virtual.segments) {
      const device = devicesById[seg.deviceId];
      if (!device) continue;

      const segLen = seg.stop - seg.start;
      const slice = rgb.subarray(cursor, cursor + segLen * 3);
      cursor += segLen * 3;

      const packet = createDdpPacket({ rgbBuffer: slice, offset: seg.start });
      await sendUdp({ host: device.ip, port, packet });
    }

    res.json({ ok: true, totalBytes: rgb.length, totalLeds });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
