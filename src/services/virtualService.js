/**
 * Virtual device management service
 */
import {
  readJson,
  writeJson,
  upsertItem,
  deleteItem,
} from "../storage/index.js";

export class VirtualService {
  async getAll() {
    return await readJson("virtuals");
  }

  async getById(id) {
    const virtuals = await this.getAll();
    return virtuals.find((v) => v.id === id);
  }

  async create(virtualData) {
    const { id, name, segments } = virtualData;

    if (!id || !Array.isArray(segments) || segments.length === 0) {
      throw new Error("id and non-empty segments[] are required");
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

    const error = await this.validateVirtual(virtual);
    if (error) {
      throw new Error(error);
    }

    return await upsertItem("virtuals", virtual);
  }

  async update(id, updateData) {
    const { name, segments } = updateData;

    if (!Array.isArray(segments) || segments.length === 0) {
      throw new Error("non-empty segments[] required");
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

    const error = await this.validateVirtual(virtual);
    if (error) {
      throw new Error(error);
    }

    const virtuals = await this.getAll();
    const idx = virtuals.findIndex((v) => v.id === id);

    if (idx < 0) {
      throw new Error("Virtual device not found");
    }

    virtuals[idx] = virtual;
    await writeJson("virtuals", virtuals);
    return virtuals[idx];
  }

  async delete(id) {
    return await deleteItem("virtuals", id);
  }

  rangesOverlap(aStart, aEnd, bStart, bEnd) {
    return Math.max(aStart, bStart) < Math.min(aEnd, bEnd);
  }

  async validateVirtual(newVirtual) {
    const devices = await readJson("devices");
    const byId = Object.fromEntries(devices.map((d) => [d.id, d]));

    // Basic checks & device bounds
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

    // No overlaps WITHIN this virtual per device
    const byDev = {};
    for (const seg of newVirtual.segments || []) {
      const arr = (byDev[seg.deviceId] = byDev[seg.deviceId] || []);
      arr.push([Number(seg.start), Number(seg.stop)]);
    }
    for (const [devId, arr] of Object.entries(byDev)) {
      arr.sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < arr.length; i++) {
        if (
          this.rangesOverlap(arr[i - 1][0], arr[i - 1][1], arr[i][0], arr[i][1])
        ) {
          return `Overlapping ranges in virtual ${newVirtual.id} for device ${devId}`;
        }
      }
    }

    // Global overlap check across ALL virtuals
    const virtuals = await readJson("virtuals");
    for (const v of virtuals) {
      if (v.id === newVirtual.id) continue; // skip self on update
      for (const segA of v.segments || []) {
        for (const segB of newVirtual.segments || []) {
          if (segA.deviceId === segB.deviceId) {
            if (
              this.rangesOverlap(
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
}
