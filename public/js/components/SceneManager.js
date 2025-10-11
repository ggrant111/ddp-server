/**
 * Scene management component
 */
import { api } from "../api.js";

export class SceneManager {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.scenes = [];
  }

  async refresh() {
    try {
      this.scenes = await api.getScenes();
      if (this.container) {
        this.render();
        this.attachEventListeners();
      }
    } catch (error) {
      console.error("Failed to refresh scenes:", error);
    }
  }

  render() {
    if (this.scenes.length === 0) {
      this.container.innerHTML = `
        <div class="card-item__empty">
          <i class="fas fa-theater-masks"></i>
          <p>No scenes found. Click the + button to create your first scene.</p>
        </div>
      `;
      return;
    }

    this.container.innerHTML = this.scenes
      .map(
        (scene) => `
        <div class="card-item" role="listitem">
          <div class="card-item__header">
            <h3 class="card-item__title">${scene.name || scene.id}</h3>
            <div class="card-item__actions">
              <button class="btn btn--primary btn--small" data-activate="${
                scene.id
              }">
                <i class="fas fa-play"></i>
                <span class="btn__text">Activate</span>
              </button>
              <button class="btn btn--secondary btn--small" data-edit-scene="${
                scene.id
              }">
                <i class="fas fa-edit"></i>
                <span class="btn__text">Edit</span>
              </button>
              <button class="btn btn--secondary btn--small" data-del="${
                scene.id
              }">
                <i class="fas fa-trash"></i>
                <span class="btn__text">Delete</span>
              </button>
            </div>
          </div>
          <div class="card-item__content">
            <div class="card-item__meta">
              <span class="badge">${scene.id}</span>
              <span class="badge">${(scene.entries || []).length} entries</span>
            </div>
          </div>
        </div>
      `
      )
      .join("");
  }

  attachEventListeners() {
    // Activate buttons
    this.container.querySelectorAll("[data-activate]").forEach((btn) => {
      btn.onclick = async () => {
        try {
          await api.activateScene(btn.dataset.activate);
        } catch (error) {
          alert("Failed to activate scene: " + error.message);
        }
      };
    });

    // Edit buttons
    this.container.querySelectorAll("[data-edit-scene]").forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.editScene;
        try {
          const scene = await api.getScene(id);
          this.populateForm(scene);
        } catch (error) {
          alert("Failed to load scene: " + error.message);
        }
      };
    });

    // Delete buttons
    this.container.querySelectorAll("[data-del]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete scene " + btn.dataset.del + "?")) return;
        try {
          await api.deleteScene(btn.dataset.del);
          await this.refresh();
        } catch (error) {
          alert("Failed to delete scene: " + error.message);
        }
      };
    });
  }

  populateForm(scene) {
    // Ensure modal is open so the form exists
    if (window.app && typeof window.app.openSceneModal === "function") {
      window.app.openSceneModal();
    }

    const form = document.getElementById("scene-form");
    if (!form) return;
    form.dataset.editing = scene.id;
    form.querySelector('[name="id"]').value = scene.id;
    form.querySelector('[name="id"]').disabled = true;
    form.querySelector('[name="name"]').value = scene.name || scene.id;

    // Populate entries list
    const entriesWrap = document.getElementById("scene-entries");
    entriesWrap.innerHTML = "";
    (scene.entries || []).forEach((entry, idx) => {
      const row = document.createElement("div");
      row.className = "scene-entry-row";
      row.dataset.index = idx;
      row.dataset.entry = JSON.stringify(entry);
      row.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--space-sm);">
          <div>${entry.targetType} / ${entry.targetId} - ${entry.effectId}</div>
          <div>
            <button type="button" class="btn btn--secondary btn--tiny" data-edit-entry="${idx}">Edit</button>
            <button type="button" class="btn btn--secondary btn--tiny" data-del-entry="${idx}">Del</button>
          </div>
        </div>
      `;
      entriesWrap.appendChild(row);

      // attach edit/delete
      const editBtn = row.querySelector("[data-edit-entry]");
      const delBtn = row.querySelector("[data-del-entry]");
      if (editBtn) {
        editBtn.onclick = () => {
          // open entry editor modal
          if (window.app && typeof window.app.openSceneEntryModal === "function") {
            window.app.openSceneEntryModal(JSON.parse(row.dataset.entry), (updated) => {
              row.dataset.entry = JSON.stringify(updated);
              row.querySelector("div").firstElementChild.textContent = `${updated.targetType} / ${updated.targetId} - ${updated.effectId}`;
              window.app.modal.close();
            });
          }
        };
      }
      if (delBtn) {
        delBtn.onclick = () => row.remove();
      }
    });
  }

  async handleFormSubmit(formData) {
    const form = document.getElementById("scene-form");
    const editingId = form?.dataset?.editing;
    const id = formData.get("id");
    const name = formData.get("name");

    // Collect entries from scene-entries DOM
    const entries = [];
    const entriesWrap = document.getElementById("scene-entries");
    if (entriesWrap) {
      entriesWrap.querySelectorAll(".scene-entry-row").forEach((r) => {
        try {
          const e = JSON.parse(r.dataset.entry);
          entries.push(e);
        } catch (err) {
          console.warn("Skipping invalid scene entry", err);
        }
      });
    }

    try {
      if (editingId) {
        // For editing, update scene including entries
        const updatedScene = { id: editingId, name, entries };
        await api.updateScene(editingId, updatedScene);
        delete form.dataset.editing;
        document.getElementById("scene-form").querySelector('[name="id"]').disabled = false;
      } else {
        // For new scenes, create with collected entries
        await api.createScene({ id, name, entries });
      }

  document.getElementById("scene-form").reset();
  const entriesWrapClear = document.getElementById("scene-entries");
  if (entriesWrapClear) entriesWrapClear.innerHTML = "";
      await this.refresh();
    } catch (error) {
      alert("Failed to save scene: " + error.message);
    }
  }

  async handleSaveFromActive(formData) {
    const id = formData.get("id");
    const name = formData.get("name");

    if (!id) {
      alert("Please enter a Scene ID first.");
      return;
    }

    try {
      const scene = await api.saveActiveScene(id, name);

      // If editing, update the scene
      const form = document.getElementById("scene-form");
      if (form.dataset.editing) {
        await api.updateScene(id, scene);
        delete form.dataset.editing;
        form.querySelector('[name="id"]').disabled = false;
      }

      form.reset();
      await this.refresh();
    } catch (error) {
      alert("Failed to save active scene: " + error.message);
    }
  }

  async handleActivateScene(formData) {
    const id = formData.get("id");

    if (!id) {
      alert("Enter the Scene ID to activate");
      return;
    }

    try {
      await api.activateScene(id);
    } catch (error) {
      alert("Failed to activate scene: " + error.message);
    }
  }
}
