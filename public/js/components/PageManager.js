/**
 * Page manager for handling different pages and routing
 */
export class PageManager {
  constructor() {
    this.pages = new Map();
    this.currentPage = null;
    this.init();
  }

  init() {
    this.registerPages();
    this.attachEventListeners();
  }

  registerPages() {
    // Register all available pages
    this.pages.set("dashboard", {
      title: "Dashboard",
      component: () => this.renderDashboard(),
      icon: "📊",
    });

    this.pages.set("devices", {
      title: "Devices",
      component: () => this.renderDevices(),
      icon: "🔌",
    });

    this.pages.set("virtuals", {
      title: "Virtual Devices",
      component: () => this.renderVirtuals(),
      icon: "🌐",
    });

    this.pages.set("effects", {
      title: "Effects",
      component: () => this.renderEffects(),
      icon: "✨",
    });

    this.pages.set("scenes", {
      title: "Scenes",
      component: () => this.renderScenes(),
      icon: "🎭",
    });

    this.pages.set("schedules", {
      title: "Schedules",
      component: () => this.renderSchedules(),
      icon: "⏰",
    });

    this.pages.set("streams", {
      title: "Streams",
      component: () => this.renderStreams(),
      icon: "📡",
    });
  }

  attachEventListeners() {
    // Listen for page change events
    window.addEventListener("pagechange", (e) => {
      this.loadPage(e.detail.page);
    });
  }

  loadPage(pageName) {
    const page = this.pages.get(pageName);
    if (!page) {
      console.error(`Page "${pageName}" not found`);
      return;
    }

    this.currentPage = pageName;
    this.renderPage(page);
    this.updatePageTitle(page.title);
  }

  renderPage(page) {
    const main = document.querySelector(".main");
    if (!main) return;

    main.innerHTML = `
      <div class="page">
        
        <div class="page__content">
          ${page.component()}
        </div>
      </div>
    `;

    // Re-initialize components for the new page
    this.initializePageComponents(this.currentPage);
  }

  updatePageTitle(title) {
    document.title = `${title} — DDP Virtual Bridge`;
  }

  initializePageComponents(pageName) {
    // Initialize components based on the current page
    switch (pageName) {
      case "devices":
        this.initializeDevicePage();
        break;
      case "virtuals":
        this.initializeVirtualPage();
        break;
      case "effects":
        this.initializeEffectPage();
        break;
      case "scenes":
        this.initializeScenePage();
        break;
      case "schedules":
        this.initializeSchedulePage();
        break;
      case "streams":
        this.initializeStreamsPage();
        break;
      case "dashboard":
        this.initializeDashboardPage();
        break;
    }
  }

  // Page renderers
  renderDashboard() {
    return `
      <div class="dashboard">
        <div class="dashboard__grid">
          <div class="dashboard__card">
            <h3 class="dashboard__card-title">
              <i class="fas fa-heartbeat"></i>
              System Status
            </h3>
            <div class="dashboard__status" id="dashboard-health">
              <div class="status">
                <span class="status__indicator"></span>
                <span class="status__text">checking…</span>
              </div>
            </div>

            <div class="dashboard__stats" style="margin-top:var(--space-sm);display:flex;gap:var(--space-sm);flex-wrap:wrap;">
              <div id="stat-devices" class="stat-card" style="padding:8px;border-radius:6px;border:1px solid var(--muted);min-width:110px;cursor:pointer;">
                <div class="stat-label">Devices</div>
                <div class="stat-value" id="stat-devices-count">0</div>
              </div>
              <div id="stat-virtuals" class="stat-card" style="padding:8px;border-radius:6px;border:1px solid var(--muted);min-width:110px;cursor:pointer;">
                <div class="stat-label">Virtuals</div>
                <div class="stat-value" id="stat-virtuals-count">0</div>
              </div>
              <div id="stat-effects" class="stat-card" style="padding:8px;border-radius:6px;border:1px solid var(--muted);min-width:110px;cursor:pointer;">
                <div class="stat-label">Effects</div>
                <div class="stat-value" id="stat-effects-count">0</div>
              </div>
              <div id="stat-scenes" class="stat-card" style="padding:8px;border-radius:6px;border:1px solid var(--muted);min-width:110px;cursor:pointer;">
                <div class="stat-label">Scenes</div>
                <div class="stat-value" id="stat-scenes-count">0</div>
              </div>
              <div id="stat-schedules" class="stat-card" style="padding:8px;border-radius:6px;border:1px solid var(--muted);min-width:110px;cursor:pointer;">
                <div class="stat-label">Schedules</div>
                <div class="stat-value" id="stat-schedules-count">0</div>
              </div>
            </div>
          </div>
          
          <div class="dashboard__card">
            <h3 class="dashboard__card-title">
              <i class="fas fa-bolt"></i>
              Quick Actions
            </h3>
            <div class="dashboard__actions">
              <button class="btn btn--primary" data-action="add-device">
                <i class="fas fa-microchip"></i>
                <span class="btn__text">Add Device</span>
              </button>
              <button class="btn btn--secondary" data-action="add-virtual">
                <i class="fas fa-network-wired"></i>
                <span class="btn__text">Add Virtual Device</span>
              </button>
            </div>
            <div style="margin-top:var(--space-md);">
              <div class="form__label" style="margin-bottom:var(--space-sm);">Scenes</div>
              <div id="quick-scenes" style="display:flex;flex-wrap:wrap;gap:var(--space-sm);"></div>
            </div>
          </div>
          
          <div class="dashboard__card">
            <h3 class="dashboard__card-title">
              <i class="fas fa-stream"></i>
              Active Streams
            </h3>
            <div id="dashboard-streams" class="dashboard__streams">
              <div class="streams-preview">
                <div class="streams-preview__count" id="streams-count">0</div>
                <div class="streams-preview__label">Active Streams</div>
              </div>
              <div class="streams-preview__actions">
                <button class="btn btn--secondary btn--small" id="view-streams">
                  <i class="fas fa-eye"></i>
                  View All
                </button>
                <button class="btn btn--danger btn--small" id="stop-all-streams-dashboard">
                  <i class="fas fa-stop"></i>
                  Stop All
                </button>
              </div>
            </div>
          </div>
          
          <div class="dashboard__card">
            <h3 class="dashboard__card-title">
              <i class="fas fa-palette"></i>
              Quick Test
            </h3>
            <form id="solid-form" class="form">
              <div class="form__group two-column-grid">
                <label for="solid-virtual" class="form__label">Virtual Device</label>
                <select name="virtualId" id="solid-virtual" class="form__select" required>
                  <option value="">Select a virtual device...</option>
                </select>
              </div>

              <div class="form__group">
                <label class="form__label">Color</label>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                  <div class="color-input">
                    <input id="solid-color" type="color" name="color" value="#ff0000" class="form__color hidden-picker" aria-describedby="solid-color-help" />
                    <div class="color-input__preview" aria-hidden="false" aria-label="Choose color" role="button"></div>
                  </div>
                  <input id="solid-hex" type="text" class="form__input hex-input" value="#FF0000" aria-label="Hex color" />
                  <div class="flex-grow">
                    <label for="solid-intensity" class="form__label" style="margin-bottom:4px;font-size:0.85rem;">Intensity</label>
                    <input id="solid-intensity" type="range" min="0" max="100" value="100" />
                  </div>
                </div>
                <small id="solid-color-help" class="form__help">Choose a color and intensity to send to the virtual device</small>
                <div class="strip-preview" aria-hidden="true"><div class="strip-fill" aria-hidden="true"></div></div>
              </div>

              <div style="display:flex;gap:8px;align-items:center;">
                <button type="submit" class="btn btn--primary">
                  <i class="fas fa-paper-plane"></i>
                  <span class="btn__text">Send Solid Color</span>
                </button>
                <button type="button" id="solid-fill-quick" class="btn btn--secondary">Fill Preview</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    `;
  }

  renderDevices() {
    return `
      <div class="page-section">
        
        
        <div id="devices" class="card-grid" role="list" aria-label="Device list">
          <div class="card-item__empty">
            <i class="fas fa-microchip"></i>
            <p>No devices found. Click the + button to add your first device.</p>
          </div>
        </div>
        
        <button class="add-button" data-action="add-device" aria-label="Add Device">
          <i class="fas fa-plus"></i>
        </button>
      </div>
    `;
  }

  renderVirtuals() {
    return `
      <div class="page-section">
        
        
        <div id="virtuals" class="card-grid" role="list" aria-label="Virtual device list">
          <div class="card-item__empty">
            <i class="fas fa-network-wired"></i>
            <p>No virtual devices found. Click the + button to create your first virtual device.</p>
          </div>
        </div>
        
        <button class="add-button" data-action="add-virtual" aria-label="Add Virtual Device">
          <i class="fas fa-plus"></i>
        </button>
      </div>
    `;
  }

  renderEffects() {
    return `
      <div class="page-section">
        
        <div id="effects-container" class="card-grid" role="list" aria-label="Effect list">
          <div class="card-item__empty">
            <i class="fas fa-magic"></i>
            <p>No effects available. Effects will appear here when configured.</p>
          </div>
        </div>
        
        <button class="add-button" data-action="add-effect" aria-label="Add Effect">
          <i class="fas fa-plus"></i>
        </button>
      </div>
    `;
  }

  renderScenes() {
    return `
      <div class="page-section">
        
        
        <div id="scenes-container" class="card-grid" role="list" aria-label="Scene list">
          <div class="card-item__empty">
            <i class="fas fa-theater-masks"></i>
            <p>No scenes found. Click the + button to create your first scene.</p>
          </div>
        </div>
        
        <button class="add-button" data-action="add-scene" aria-label="Add Scene">
          <i class="fas fa-plus"></i>
        </button>
      </div>
    `;
  }

  renderSchedules() {
    return `
      <div class="page-section">
        
        
        <div id="schedules-container" class="card-grid" role="list" aria-label="Schedule list">
          <div class="card-item__empty">
            <i class="fas fa-clock"></i>
            <p>No schedules found. Click the + button to create your first schedule.</p>
          </div>
        </div>
        
        <button class="add-button" data-action="add-schedule" aria-label="Add Schedule">
          <i class="fas fa-plus"></i>
        </button>
      </div>
    `;
  }

  renderStreams() {
    return `
      <div class="page-section">
        <div class="page-section__header">
          
          <div class="page-section__actions">
            <button class="btn btn--danger" id="stop-all-streams">
              <i class="fas fa-stop"></i>
              Stop All Streams
            </button>
            <button class="btn btn--secondary" id="refresh-streams">
              <i class="fas fa-refresh"></i>
              Refresh
            </button>
          </div>
        </div>
        
        <div id="streams" class="streams-container" role="list" aria-label="Active streams">
          <div class="card-item__empty">
            <i class="fas fa-stream"></i>
            <p>No active streams</p>
          </div>
        </div>
      </div>
    `;
  }

  // Page initializers
  initializeDashboardPage() {
    // Initialize dashboard-specific components
    // Delegate health check to app if available
    if (window.app && typeof window.app.checkHealth === "function") {
      window.app.checkHealth().catch(() => {});
    } else {
      this.checkHealth();
    }

    // Ensure health status is updated after a short delay to allow for async operations
    setTimeout(() => {
      if (window.app && typeof window.app.checkHealth === "function") {
        window.app.checkHealth().catch(() => {});
      }
    }, 100);

    // Also update dashboard health status directly
    setTimeout(() => {
      this.checkHealth();
    }, 150);

    // Update dashboard stats after a short delay to ensure data is loaded
    setTimeout(() => {
      if (typeof this.updateDashboardStats === "function") {
        this.updateDashboardStats();
      }
    }, 200);

    this.updateSolidVirtualSelect();

    // Wire up the quick-test controls: color picker, hex input, intensity, preview
    try {
      const colorInput = document.getElementById("solid-color");
      const hexInput = document.getElementById("solid-hex");
      const intensity = document.getElementById("solid-intensity");
      const colorPreview = document.querySelector(".color-input__preview");
      const stripPreview = document.querySelector(".strip-preview");

      const setPreview = (hex, intenPct = 100) => {
        // apply intensity by scaling RGB
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        const scale = Math.max(0, Math.min(1, intenPct / 100));
        const rr = Math.round(r * scale);
        const gg = Math.round(g * scale);
        const bb = Math.round(b * scale);
        const css = `rgb(${rr}, ${gg}, ${bb})`;
        if (colorPreview) {
          colorPreview.style.backgroundColor = css;
          colorPreview.textContent = hex.toUpperCase();
          colorPreview.style.color = (rr + gg + bb) / 3 > 160 ? "#000" : "#fff";
        }
        if (stripPreview) {
          stripPreview.style.background = `linear-gradient(90deg, ${css}, ${css})`;
        }
      };

      if (colorInput && hexInput) {
        // initialize values
        hexInput.value = colorInput.value.toUpperCase();
        setPreview(colorInput.value, Number(intensity?.value || 100));

        colorInput.addEventListener("input", (e) => {
          const v = e.target.value.toUpperCase();
          if (hexInput) hexInput.value = v;
          setPreview(v, Number(intensity?.value || 100));
        });

        hexInput.addEventListener("change", (e) => {
          const v = (e.target.value || "").trim();
          // normalize hex to #rrggbb
          const normalized = v.startsWith("#") ? v : `#${v}`;
          if (/^#?[0-9A-Fa-f]{6}$/.test(normalized)) {
            const hx = normalized.startsWith("#")
              ? normalized
              : `#${normalized}`;
            colorInput.value = hx;
            hexInput.value = hx.toUpperCase();
            setPreview(hx, Number(intensity?.value || 100));
          } else {
            // revert invalid
            hexInput.value = colorInput.value.toUpperCase();
          }
        });
      }

      // Make the preview clickable to open the native color picker (and keyboard accessible)
      if (colorPreview && colorInput) {
        colorPreview.tabIndex = 0;
        const openNativePicker = () => {
          try {
            // Create a temporary color input that we can click — some browsers
            // block programmatic clicks on off-screen inputs, so this reliably
            // opens the native color picker. Forward changes to the real input.
            const tmp = document.createElement("input");
            tmp.type = "color";
            tmp.value = colorInput.value || "#ffffff";
            // Make it tiny and transparent but not display:none
            tmp.style.position = "fixed";
            tmp.style.left = "0";
            tmp.style.top = "0";
            tmp.style.width = "1px";
            tmp.style.height = "1px";
            tmp.style.opacity = "0";
            tmp.style.zIndex = "99999";
            document.body.appendChild(tmp);
            tmp.addEventListener("input", (e) => {
              const v = (e.target.value || "").toUpperCase();
              try {
                colorInput.value = v;
                if (hexInput) hexInput.value = v;
                setPreview(v, Number(intensity?.value || 100));
                // also trigger the original input listeners by dispatching an input event
                colorInput.dispatchEvent(new Event("input", { bubbles: true }));
              } catch (err) {}
            });
            tmp.addEventListener("blur", () => {
              try {
                tmp.remove();
              } catch (e) {}
            });
            tmp.addEventListener("change", () => {
              try {
                tmp.remove();
              } catch (e) {}
            });
            tmp.focus();
            tmp.click();
          } catch (err) {
            // fallback to trying to click the hidden input directly
            try {
              colorInput.click();
            } catch (e) {}
          }
        };

        colorPreview.addEventListener("click", (ev) => {
          ev.preventDefault();
          openNativePicker();
        });

        colorPreview.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            openNativePicker();
          }
        });
      }

      if (intensity) {
        intensity.addEventListener("input", () => {
          const hx = colorInput ? colorInput.value : "#000000";
          setPreview(hx, Number(intensity.value));
        });
      }

      const fillBtn = document.getElementById("solid-fill-quick");
      const stripFill = document.querySelector(".strip-preview .strip-fill");
      if (fillBtn) {
        fillBtn.addEventListener("click", (e) => {
          e.preventDefault();
          // Fill preview visually: color + intensity and animate a fill bar
          const hx = colorInput ? colorInput.value : "#000000";
          const inten = Number(intensity?.value || 100);
          // update base preview as well
          setPreview(hx, inten);
          if (stripFill) {
            // apply color scaled by intensity
            const r = parseInt(hx.slice(1, 3), 16);
            const g = parseInt(hx.slice(3, 5), 16);
            const b = parseInt(hx.slice(5, 7), 16);
            const scale = Math.max(0, Math.min(1, inten / 100));
            const rr = Math.round(r * scale);
            const gg = Math.round(g * scale);
            const bb = Math.round(b * scale);
            stripFill.style.background = `rgb(${rr}, ${gg}, ${bb})`;
            // animate width from 0 to 100% then hold for a moment
            stripFill.style.transition = "width 420ms ease";
            stripFill.style.width = "0%";
            // force reflow then animate
            void stripFill.offsetWidth;
            stripFill.style.width = "100%";
            // after 900ms, shrink back to 0 to indicate temporary preview
            setTimeout(() => {
              try {
                stripFill.style.transition = "width 320ms ease";
                stripFill.style.width = "0%";
              } catch (err) {}
            }, 900);
          }
        });
      }
    } catch (err) {
      // ignore UI wiring errors
    }

    // Populate stats from app state if available
    const setCount = (id, n) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(n || 0);
    };

    if (window.app) {
      setCount("stat-devices-count", (window.app.devices || []).length);
      setCount("stat-virtuals-count", (window.app.virtuals || []).length);
      setCount("stat-effects-count", (window.app.effects || []).length);
      // scenes and schedules are fetched via API so request them
    }

    // Fetch scenes, schedules, and streams counts
    (async () => {
      try {
        if (window.app && window.app.api) {
          const [scenes, schedules, streams] = await Promise.all([
            window.app.api.getScenes(),
            window.app.api.getSchedules(),
            window.app.api.getStreams(),
          ]);
          setCount("stat-scenes-count", (scenes || []).length);
          setCount("stat-schedules-count", (schedules || []).length);
          setCount("streams-count", (streams?.streams || []).length);

          // Render quick scenes cards
          const wrap = document.getElementById("quick-scenes");
          if (wrap) {
            if (!scenes || scenes.length === 0) {
              wrap.innerHTML = `<div class="form__help">No scenes yet.</div>`;
            } else {
              wrap.innerHTML = scenes
                .map(
                  (s) => `
                <button class="btn btn--secondary btn--small" data-action="activate-scene" data-scene-id="${
                  s.id
                }" title="Activate scene ${s.name || s.id}">
                  <i class="fas fa-theater-masks"></i>
                  <span class="btn__text">${(s.name || s.id)
                    .toString()
                    .slice(0, 24)}</span>
                </button>
              `
                )
                .join("");
              // Bind handlers
              wrap
                .querySelectorAll('[data-action="activate-scene"]')
                .forEach((el) => {
                  el.addEventListener("click", async (ev) => {
                    ev.preventDefault();
                    const id = el.getAttribute("data-scene-id");
                    try {
                      await window.app.api.activateScene(id);
                      // bump streams count after activation
                      const streams2 = await window.app.api.getStreams();
                      setCount(
                        "streams-count",
                        (streams2?.streams || []).length
                      );
                      // light success toast
                      const messageEl = document.createElement("div");
                      messageEl.className = "message message--success";
                      messageEl.style.cssText = `position: fixed; top: 20px; right: 20px; padding: 12px 16px; border-radius: 6px; background: #10b981; color: white; font-size: 14px; z-index: 1000; box-shadow: 0 4px 6px rgba(0,0,0,0.1);`;
                      messageEl.textContent = `Activated scene: ${id}`;
                      document.body.appendChild(messageEl);
                      setTimeout(() => messageEl.remove(), 2400);
                    } catch (e) {
                      alert("Failed to activate scene: " + (e?.message || e));
                    }
                  });
                });
            }
          }
        }
      } catch (err) {
        // ignore
      }
    })();

    // Wire click handlers to navigate to pages
    // Prefer using the app navigation API when available so internal state and history stay in sync
    const navTo = (p) => {
      if (
        window.app &&
        window.app.navigation &&
        typeof window.app.navigation.navigateToPage === "function"
      ) {
        window.app.navigation.navigateToPage(p);
      } else {
        window.dispatchEvent(
          new CustomEvent("pagechange", { detail: { page: p } })
        );
      }
    };
    const byId = (i) => document.getElementById(i);
    const devicesCard = byId("stat-devices");
    const virtualsCard = byId("stat-virtuals");
    const effectsCard = byId("stat-effects");
    const scenesCard = byId("stat-scenes");
    const schedulesCard = byId("stat-schedules");

    const makeClickable = (el, page) => {
      if (!el) return;
      el.tabIndex = 0;
      el.setAttribute("role", "button");
      el.onclick = () => navTo(page);
      el.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          navTo(page);
        }
      };
    };

    makeClickable(devicesCard, "devices");
    makeClickable(virtualsCard, "virtuals");
    makeClickable(effectsCard, "effects");
    makeClickable(scenesCard, "scenes");
    makeClickable(schedulesCard, "schedules");

    // Setup dashboard streams buttons
    const viewStreamsBtn = document.getElementById("view-streams");
    const stopAllStreamsDashboardBtn = document.getElementById(
      "stop-all-streams-dashboard"
    );

    if (viewStreamsBtn) {
      viewStreamsBtn.addEventListener("click", (e) => {
        e.preventDefault();
        navTo("streams");
      });
    }

    if (stopAllStreamsDashboardBtn) {
      stopAllStreamsDashboardBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        if (
          confirm(
            "Stop all active streams? This will turn off all LED effects."
          )
        ) {
          try {
            if (window.app && window.app.api) {
              await window.app.api.stopAllStreams();
              // Refresh the streams count
              const streams = await window.app.api.getStreams();
              setCount("streams-count", (streams?.streams || []).length);
              // Show success message
              const messageEl = document.createElement("div");
              messageEl.className = "message message--success";
              messageEl.style.cssText = `
                position: fixed;
                top: 20px;
                right: 20px;
                padding: 12px 16px;
                border-radius: 6px;
                background: #10b981;
                color: white;
                font-size: 14px;
                z-index: 1000;
                box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
              `;
              messageEl.textContent = "All streams stopped";
              document.body.appendChild(messageEl);
              setTimeout(() => {
                if (messageEl.parentNode) {
                  messageEl.parentNode.removeChild(messageEl);
                }
              }, 3000);
            }
          } catch (error) {
            console.error("Failed to stop all streams:", error);
            alert("Failed to stop all streams: " + error.message);
          }
        }
      });
    }

    // expose a refresh function to update counts later
    this.updateDashboardStats = () => {
      try {
        const setCount = (id, n) => {
          const el = document.getElementById(id);
          if (el) el.textContent = String(n || 0);
        };
        if (window.app) {
          setCount("stat-devices-count", (window.app.devices || []).length);
          setCount("stat-virtuals-count", (window.app.virtuals || []).length);
          setCount("stat-effects-count", (window.app.effects || []).length);
        }
        (async () => {
          if (window.app && window.app.api) {
            const [scenes, schedules, streams] = await Promise.all([
              window.app.api.getScenes(),
              window.app.api.getSchedules(),
              window.app.api.getStreams(),
            ]);
            setCount("stat-scenes-count", (scenes || []).length);
            setCount("stat-schedules-count", (schedules || []).length);
            setCount("streams-count", (streams?.streams || []).length);
          }
        })();
      } catch (err) {
        // ignore
      }
    };
  }

  updateSolidVirtualSelect() {
    const solidVirtualSel = document.getElementById("solid-virtual");
    if (solidVirtualSel && window.app && window.app.virtuals) {
      solidVirtualSel.innerHTML = window.app.virtuals
        .map(
          (v) => `<option value="${v.id}">${v.name || v.id} (${v.id})</option>`
        )
        .join("");
    }
  }

  initializeDevicePage() {
    // Initialize device management
    if (window.app && window.app.deviceManager) {
      // Update container reference to the new DOM element
      window.app.deviceManager.container = document.getElementById("devices");
      if (window.app.deviceManager.container) {
        window.app.deviceManager.refresh();
      }
    }
  }

  initializeVirtualPage() {
    // Initialize virtual device management
    if (window.app && window.app.virtualManager) {
      // Update container reference to the new DOM element
      window.app.virtualManager.container = document.getElementById("virtuals");
      if (window.app.virtualManager.container) {
        window.app.virtualManager.refresh();
      }
    }
  }

  initializeEffectPage() {
    // Initialize effect management
    if (window.app && window.app.effectManager) {
      // Update container reference to the new DOM element
      window.app.effectManager.container =
        document.getElementById("effects-container");
      if (window.app.effectManager.container) {
        window.app.effectManager.initialize();
      }
    }
  }

  initializeScenePage() {
    // Initialize scene management
    if (window.app && window.app.sceneManager) {
      // Update container reference to the new DOM element
      window.app.sceneManager.container =
        document.getElementById("scenes-container");
      if (window.app.sceneManager.container) {
        window.app.sceneManager.refresh();
      }
    }
  }

  initializeSchedulePage() {
    // Initialize schedule management
    if (window.app && window.app.scheduleManager) {
      // Update container reference to the new DOM element
      window.app.scheduleManager.container = document.getElementById(
        "schedules-container"
      );
      if (window.app.scheduleManager.container) {
        window.app.scheduleManager.refresh();
        // Setup mode fields and effect fields
        window.app.scheduleManager.setupModeFields();
        window.app.scheduleManager.setupEffectFields();
      }
    }
  }

  initializeStreamsPage() {
    // Initialize stream management
    if (window.app && window.app.streamManager) {
      // Update container reference to the new DOM element
      window.app.streamManager.container = document.getElementById("streams");
      if (window.app.streamManager.container) {
        window.app.streamManager.initialize();
      }
    }

    // Setup stop all streams button
    const stopAllBtn = document.getElementById("stop-all-streams");
    if (stopAllBtn && window.app && window.app.streamManager) {
      stopAllBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        if (
          confirm(
            "Stop all active streams? This will turn off all LED effects."
          )
        ) {
          await window.app.streamManager.stopAllStreams();
        }
      });
    }

    // Setup refresh button
    const refreshBtn = document.getElementById("refresh-streams");
    if (refreshBtn && window.app && window.app.streamManager) {
      refreshBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        await window.app.streamManager.refresh();
      });
    }
  }

  async checkHealth() {
    try {
      if (window.app && window.app.api) {
        await window.app.api.getHealth();
        this.updateHealthStatus("healthy", "ok");
      }
    } catch (error) {
      this.updateHealthStatus("unreachable", "bad");
    }
  }

  updateHealthStatus(text, className) {
    // Specifically target the dashboard health element
    const healthEl = document.getElementById("dashboard-health");
    if (!healthEl) return;

    const textEl = healthEl.querySelector(".status__text");
    if (textEl) {
      textEl.textContent = text;
    }

    const outer = healthEl.querySelector(".status");
    if (outer) {
      outer.className = `status ${className}`;
    }
  }

  getPageFromHash() {
    const hash = window.location.hash.slice(1);
    return hash || "dashboard";
  }
}
