/**
 * Centralized storage module
 */
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { config } from "../config/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, "../../", config.storage.dataDir);
const FILES = {
  devices: path.join(DATA_DIR, config.storage.files.devices),
  virtuals: path.join(DATA_DIR, config.storage.files.virtuals),
  scenes: path.join(DATA_DIR, config.storage.files.scenes),
  schedules: path.join(DATA_DIR, config.storage.files.schedules),
  schedulerState: path.join(DATA_DIR, config.storage.files.schedulerState),
  active: path.join(DATA_DIR, config.storage.files.active),
};

async function ensureFiles() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  for (const [key, file] of Object.entries(FILES)) {
    try {
      await fs.access(file);
    } catch {
      const defaultContent =
        key === "schedulerState" || key === "active" ? "{}" : "[]";
      await fs.writeFile(file, defaultContent, "utf-8");
    }
  }
}

export async function readJson(key) {
  await ensureFiles();
  const file = FILES[key];
  const txt = await fs.readFile(file, "utf-8");
  return JSON.parse(txt || "[]");
}

export async function writeJson(key, data) {
  await ensureFiles();
  const file = FILES[key];
  const tmp = file + ".tmp";

  try {
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf-8");

    // Verify the temp file was created successfully
    await fs.access(tmp);

    // Try to rename with retry logic for Windows file locking issues
    let retries = 3;
    while (retries > 0) {
      try {
        await fs.rename(tmp, file);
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

export async function upsertItem(key, item, idField = "id") {
  const list = await readJson(key);
  const idx = list.findIndex((x) => x[idField] === item[idField]);
  if (idx >= 0) list[idx] = item;
  else list.push(item);
  await writeJson(key, list);
  return item;
}

export async function deleteItem(key, id, idField = "id") {
  const list = await readJson(key);
  const next = list.filter((x) => x[idField] !== id);
  await writeJson(key, next);
  return { ok: true };
}
