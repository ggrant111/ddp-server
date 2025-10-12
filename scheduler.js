import { promises as fs } from "fs";
import path from "path";

const DATA_DIR = "./data";
const SCHEDULE_FILE = path.join(DATA_DIR, "schedules.json");
const STATE_FILE = path.join(DATA_DIR, "scheduler_state.json");

async function ensureFiles() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(SCHEDULE_FILE);
  } catch {
    await fs.writeFile(SCHEDULE_FILE, "[]", "utf-8");
  }
  try {
    await fs.access(STATE_FILE);
  } catch {
    await fs.writeFile(STATE_FILE, "{}", "utf-8");
  }
}

export async function readSchedules() {
  await ensureFiles();
  const txt = await fs.readFile(SCHEDULE_FILE, "utf-8");
  return JSON.parse(txt || "[]");
}

export async function writeSchedules(list) {
  await ensureFiles();
  const tmp = SCHEDULE_FILE + ".tmp";

  try {
    await fs.writeFile(tmp, JSON.stringify(list, null, 2), "utf-8");

    // Verify the temp file was created successfully
    await fs.access(tmp);

    // Try to rename with retry logic for Windows file locking issues
    let retries = 3;
    while (retries > 0) {
      try {
        await fs.rename(tmp, SCHEDULE_FILE);
        break;
      } catch (error) {
        if (
          (error.code === "EPERM" || error.code === "ENOENT") &&
          retries > 1
        ) {
          // Wait a bit and try again
          await new Promise((resolve) => setTimeout(resolve, 100));
          retries--;
        } else {
          // If it's not a retryable error or we're out of retries, throw the error
          throw error;
        }
      }
    }
  } catch (error) {
    // Clean up temp file if it exists
    try {
      await fs.unlink(tmp);
    } catch {
      // Ignore cleanup errors
    }
    throw error;
  }
}

async function readState() {
  await ensureFiles();
  try {
    return JSON.parse((await fs.readFile(STATE_FILE, "utf-8")) || "{}");
  } catch {
    return {};
  }
}
async function writeState(state) {
  await ensureFiles();
  const tmp = STATE_FILE + ".tmp";

  try {
    await fs.writeFile(tmp, JSON.stringify(state, null, 2), "utf-8");

    // Verify the temp file was created successfully
    await fs.access(tmp);

    // Try to rename with retry logic for Windows file locking issues
    let retries = 3;
    while (retries > 0) {
      try {
        await fs.rename(tmp, STATE_FILE);
        break;
      } catch (error) {
        if (
          (error.code === "EPERM" || error.code === "ENOENT") &&
          retries > 1
        ) {
          // Wait a bit and try again
          await new Promise((resolve) => setTimeout(resolve, 100));
          retries--;
        } else {
          // If it's not a retryable error or we're out of retries, throw the error
          throw error;
        }
      }
    }
  } catch (error) {
    // Clean up temp file if it exists
    try {
      await fs.unlink(tmp);
    } catch {
      // Ignore cleanup errors
    }
    throw error;
  }
}

/**
 * Schedule object:
 * {
 *  id, name, enabled: true,
 *  targetType: 'device'|'virtual', targetId,
 *  effectId, params: {},
 *  mode: 'once'|'daily'|'interval',
 *  onceAt?: ISO string,
 *  dailyTime?: 'HH:MM', days?: [0-6], // 0=Sun
 *  intervalSec?: number,
 *  durationSec?: number
 * }
 */

export function makeScheduler(
  applyEffect,
  stopEffect,
  activateScene,
  getNow = () => new Date()
) {
  let timer = null;
  let pendingStops = new Map(); // scheduleId -> timeoutId

  async function tick() {
    try {
      const now = getNow();
      const schedules = await readSchedules();
      const state = await readState(); // { lastRun: {id: ts or 'YYYY-MM-DD'} }
      state.lastRun = state.lastRun || {};

      let stateChanged = false;

      for (const s of schedules) {
        if (!s.enabled) continue;

        // decide if fire
        let shouldFire = false;
        if (s.mode === "once") {
          if (!s.onceAt) continue;
          const t = new Date(s.onceAt);
          if (isNaN(t.getTime())) continue;
          const fired = state.lastRun[s.id] ? true : false;
          if (!fired && now >= t) shouldFire = true;
        } else if (s.mode === "daily") {
          if (!s.dailyTime) continue;
          const [hh, mm] = s.dailyTime.split(":").map((x) => parseInt(x, 10));
          const matchesTime =
            now.getHours() === hh &&
            now.getMinutes() === mm &&
            now.getSeconds() === 0;
          const allowsDay = Array.isArray(s.days)
            ? s.days.includes(now.getDay())
            : true;
          if (matchesTime && allowsDay) {
            const key = now.toISOString().slice(0, 10); // YYYY-MM-DD
            const last = state.lastRun[s.id];
            if (last !== key) shouldFire = true;
          }
        } else if (s.mode === "interval") {
          const n = parseInt(s.intervalSec || 0, 10);
          if (n > 0) {
            const lastTs = state.lastRun[s.id] || 0;
            const last = typeof lastTs === "number" ? lastTs : 0;
            const nowSec = Math.floor(now.getTime() / 1000);
            if (nowSec - last >= n) {
              shouldFire = true;
            }
          }
        }

        if (shouldFire) {
          // apply effect or scene
          if (s.sceneId) {
            await activateScene(s.sceneId);
          } else if (Array.isArray(s.targetIds) && s.targetIds.length > 0) {
            for (const key of s.targetIds) {
              const [tt, tid] = String(key).split(":");
              if (!tt || !tid) continue;
              await applyEffect({
                targetType: tt,
                targetId: tid,
                effectId: s.effectId,
                params: s.params || {},
              });
            }
          } else {
            await applyEffect({
              targetType: s.targetType,
              targetId: s.targetId,
              effectId: s.effectId,
              params: s.params || {},
            });
          }

          // update state
          if (s.mode === "daily") {
            state.lastRun[s.id] = now.toISOString().slice(0, 10);
          } else if (s.mode === "interval") {
            state.lastRun[s.id] = Math.floor(now.getTime() / 1000);
          } else {
            // once
            state.lastRun[s.id] = Math.floor(now.getTime() / 1000);
          }
          stateChanged = true;

          // schedule stop if duration is set
          const dur = parseInt(s.durationSec || 0, 10);
          if (dur > 0) {
            if (pendingStops.has(s.id)) {
              clearTimeout(pendingStops.get(s.id));
            }
            const to = setTimeout(async () => {
              if (Array.isArray(s.targetIds) && s.targetIds.length > 0) {
                for (const key of s.targetIds) {
                  const [tt, tid] = String(key).split(":");
                  if (!tt || !tid) continue;
                  await stopEffect({ targetType: tt, targetId: tid });
                }
              } else {
                await stopEffect({
                  targetType: s.targetType,
                  targetId: s.targetId,
                });
              }
              pendingStops.delete(s.id);
            }, dur * 1000);
            pendingStops.set(s.id, to);
          }
        }
      }

      // Only write state if it actually changed
      if (stateChanged) {
        await writeState(state);
      }
    } catch (error) {
      console.error("Scheduler tick error:", error);
      // Don't rethrow - keep the scheduler running
    }
  }

  function start() {
    if (timer) return;
    timer = setInterval(tick, 1000); // check each second
  }
  function stop() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
  }

  return { start, stop, tick };
}
