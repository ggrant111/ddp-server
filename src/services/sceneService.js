/**
 * Scene management service
 */
import { readScenes, upsertScene, deleteScene } from "../../scenes.js";

export class SceneService {
  async getAll() {
    return await readScenes();
  }

  async getById(id) {
    const scenes = await this.getAll();
    return scenes.find((s) => s.id === id);
  }

  async create(sceneData) {
    const { id, name, entries } = sceneData;

    if (!id || !Array.isArray(entries)) {
      throw new Error("id and entries[] required");
    }

    const scene = {
      id,
      name: name || id,
      entries,
    };

    return await upsertScene(scene);
  }

  async update(id, updateData) {
    const { name, entries } = updateData;

    if (!Array.isArray(entries)) {
      throw new Error("entries[] required");
    }

    const scene = {
      id,
      name: name || id,
      entries,
    };

    return await upsertScene(scene);
  }

  async delete(id) {
    return await deleteScene(id);
  }

  async activateScene(sceneId, effectService) {
    const scenes = await this.getAll();
    const scene = scenes.find((s) => s.id === sceneId);

    if (!scene) {
      throw new Error("Scene not found");
    }

    // Replace active state with scene's entries
    const nextActive = {};
    for (const entry of scene.entries) {
      const tt = entry.targetType
        ? String(entry.targetType).trim().toLowerCase()
        : "";
      const tid = entry.targetId ? String(entry.targetId).trim() : "";
      const ef = entry.effectId ? String(entry.effectId).trim() : "";
      if (!tt || !tid || !ef) {
        console.warn(
          "Skipping invalid scene entry in sceneService.activateScene",
          sceneId,
          entry
        );
        continue;
      }
      const key = effectService.targetKey(tt, tid);
      nextActive[key] = {
        effectId: ef,
        params: entry.params || {},
      };
    }

    effectService.active = nextActive;
    await effectService.saveActive();

    // Ensure render loop is running so scenes take effect even after Stop All
    try {
      const renderService = globalThis.__app?.locals?.renderService || null;
      if (renderService && typeof renderService.ensureRunning === "function") {
        await renderService.ensureRunning();
      }
    } catch {}

    return { ok: true, applied: Object.keys(nextActive).length };
  }

  async saveFromActive(effectService, id, name) {
    if (!id) {
      throw new Error("id required");
    }

    const entries = Object.entries(effectService.active).map(([key, cfg]) => {
      const [targetType, targetId] = key.split(":");
      return {
        targetType,
        targetId,
        effectId: cfg.effectId,
        params: cfg.params || {},
      };
    });

    const scene = { id, name: name || id, entries };
    return await upsertScene(scene);
  }
}
