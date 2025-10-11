/**
 * Schedule management service
 */
import { readSchedules, writeSchedules } from "../../scheduler.js";

export class ScheduleService {
  async getAll() {
    return await readSchedules();
  }

  async getById(id) {
    const schedules = await this.getAll();
    return schedules.find((s) => s.id === id);
  }

  async create(scheduleData) {
    const { id, name, enabled = true, ...rest } = scheduleData;

    if (!id) {
      throw new Error("id required");
    }

    const schedule = {
      id,
      name: name || id,
      enabled,
      ...rest,
    };

    const schedules = await this.getAll();
    const idx = schedules.findIndex((s) => s.id === id);

    if (idx >= 0) {
      schedules[idx] = schedule;
    } else {
      schedules.push(schedule);
    }

    await writeSchedules(schedules);
    return schedule;
  }

  async update(id, updateData) {
    const schedules = await this.getAll();
    const idx = schedules.findIndex((s) => s.id === id);

    if (idx < 0) {
      throw new Error("Schedule not found");
    }

    // Merge but keep id stable
    schedules[idx] = { ...schedules[idx], ...updateData, id };
    await writeSchedules(schedules);

    return schedules[idx];
  }

  async delete(id) {
    const schedules = await this.getAll();
    const filtered = schedules.filter((s) => s.id !== id);
    await writeSchedules(filtered);

    return { ok: true };
  }

  async toggle(id, enabled) {
    const schedules = await this.getAll();
    const idx = schedules.findIndex((s) => s.id === id);

    if (idx < 0) {
      throw new Error("Schedule not found");
    }

    schedules[idx].enabled = Boolean(enabled);
    await writeSchedules(schedules);

    return schedules[idx];
  }
}
