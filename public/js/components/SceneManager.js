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
    const form = document.getElementById("scene-form");
    form.dataset.editing = scene.id;
    form.querySelector('[name="id"]').value = scene.id;
    form.querySelector('[name="id"]').disabled = true;
    form.querySelector('[name="name"]').value = scene.name || scene.id;
  }

  async handleFormSubmit(formData) {
    const editingId = formData.get("editing");
    const id = formData.get("id");
    const name = formData.get("name");

    try {
      if (editingId) {
        // For editing, we need to get the current scene and update it
        const currentScene = await api.getScene(editingId);
        const updatedScene = { ...currentScene, name };
        await api.updateScene(editingId, updatedScene);
        delete formData.editing;
        document
          .getElementById("scene-form")
          .querySelector('[name="id"]').disabled = false;
      } else {
        // For new scenes, create with empty entries
        await api.createScene({ id, name, entries: [] });
      }

      document.getElementById("scene-form").reset();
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
