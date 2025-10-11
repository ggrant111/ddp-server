/**
 * Device management service
 */
import {
  readJson,
  writeJson,
  upsertItem,
  deleteItem,
} from "../storage/index.js";

export class DeviceService {
  async getAll() {
    return await readJson("devices");
  }

  async getById(id) {
    const devices = await this.getAll();
    return devices.find((d) => d.id === id);
  }

  async create(deviceData) {
    const { id, name, ip, numLeds } = deviceData;

    if (
      !id ||
      !ip ||
      !Number.isInteger(Number(numLeds)) ||
      Number(numLeds) <= 0
    ) {
      throw new Error("id, ip, and positive integer numLeds are required");
    }

    const device = {
      id,
      name: name || id,
      ip,
      numLeds: Number(numLeds),
    };

    return await upsertItem("devices", device);
  }

  async update(id, updateData) {
    const { name, ip, numLeds } = updateData;

    if (!ip || !Number.isInteger(Number(numLeds)) || Number(numLeds) <= 0) {
      throw new Error("ip and positive integer numLeds are required");
    }

    const devices = await this.getAll();
    const idx = devices.findIndex((d) => d.id === id);

    if (idx < 0) {
      throw new Error("Device not found");
    }

    devices[idx] = {
      ...devices[idx],
      name: name || id,
      ip,
      numLeds: Number(numLeds),
    };

    await writeJson("devices", devices);
    return devices[idx];
  }

  async delete(id) {
    // Also remove any virtual segments referencing this device
    const virtuals = await readJson("virtuals");
    const cleaned = virtuals.map((v) => ({
      ...v,
      segments: (v.segments || []).filter((s) => s.deviceId !== id),
    }));
    await writeJson("virtuals", cleaned);

    return await deleteItem("devices", id);
  }
}
