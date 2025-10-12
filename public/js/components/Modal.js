/**
 * Modal component for forms and dialogs
 */
export class Modal {
  constructor() {
    this.modal = null;
    this.overlay = null;
    this.isOpen = false;
    this.init();
  }

  init() {
    this.createModal();
    this.attachEventListeners();
  }

  createModal() {
    // Create modal overlay
    this.overlay = document.createElement("div");
    this.overlay.className = "modal-overlay";
    this.overlay.setAttribute("aria-hidden", "true");

    // Create modal container
    this.modal = document.createElement("div");
    this.modal.className = "modal";
    this.modal.setAttribute("role", "dialog");
    this.modal.setAttribute("aria-modal", "true");
    this.modal.setAttribute("aria-hidden", "true");

    this.overlay.appendChild(this.modal);
    document.body.appendChild(this.overlay);
  }

  attachEventListeners() {
    // Close on overlay click
    this.overlay.addEventListener("click", (e) => {
      if (e.target === this.overlay) {
        this.close();
      }
    });

    // Close on escape key
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.isOpen) {
        this.close();
      }
    });
  }

  open(title, content, onClose = null) {
    this.modal.innerHTML = `
      <div class="modal__header">
        <h2 class="modal__title">${title}</h2>
        <button class="modal__close" aria-label="Close modal">
          <i class="fas fa-times"></i>
        </button>
      </div>
      <div class="modal__content">
        ${content}
      </div>
    `;

    // Add close button event listener
    const closeBtn = this.modal.querySelector(".modal__close");
    closeBtn.addEventListener("click", () => this.close());

    // Show modal
    this.overlay.setAttribute("aria-hidden", "false");
    this.modal.setAttribute("aria-hidden", "false");
    this.overlay.classList.add("modal-overlay--open");
    this.modal.classList.add("modal--open");
    this.isOpen = true;

    // Focus first input
    const firstInput = this.modal.querySelector("input, select, textarea");
    if (firstInput) {
      firstInput.focus();
    }

    // Invoke the provided callback after the modal is rendered (treat as onOpen)
    if (typeof onClose === "function") {
      // Ensure DOM is painted before running hook
      setTimeout(() => {
        try {
          onClose();
        } catch (_) {}
      }, 0);
    }
  }

  close() {
    this.overlay.setAttribute("aria-hidden", "true");
    this.modal.setAttribute("aria-hidden", "true");
    this.overlay.classList.remove("modal-overlay--open");
    this.modal.classList.remove("modal--open");
    this.isOpen = false;
  }

  isModalOpen() {
    return this.isOpen;
  }
}
