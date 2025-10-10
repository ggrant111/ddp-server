import { promises as fs } from "fs";
import path from "path";

const DATA_DIR = "./data";
const SCENES_FILE = path.join(DATA_DIR, "scenes.json");

async function ensure() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(SCENES_FILE);
  } catch {
    await fs.writeFile(SCENES_FILE, "[]", "utf-8");
  }
}

export async function readScenes() {
  await ensure();
  const txt = await fs.readFile(SCENES_FILE, "utf-8");
  return JSON.parse(txt || "[]");
}

export async function writeScenes(list) {
  await ensure();
  const tmp = SCENES_FILE + ".tmp";

  try {
    await fs.writeFile(tmp, JSON.stringify(list, null, 2), "utf-8");

    // Verify the temp file was created successfully
    await fs.access(tmp);

    // Try to rename with retry logic for Windows file locking issues
    let retries = 3;
    while (retries > 0) {
      try {
        await fs.rename(tmp, SCENES_FILE);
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

export async function upsertScene(scene) {
  const list = await readScenes();
  const idx = list.findIndex((s) => s.id === scene.id);
  if (idx >= 0) list[idx] = scene;
  else list.push(scene);
  await writeScenes(list);
  return scene;
}

export async function deleteScene(id) {
  const list = await readScenes();
  const next = list.filter((s) => s.id !== id);
  await writeScenes(next);
  return { ok: true };
}
