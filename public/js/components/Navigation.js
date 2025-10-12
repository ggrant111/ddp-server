/**
 * Navigation component for multi-page application
 */
export class Navigation {
  constructor() {
    this.currentPage = "dashboard";
    this.isMobileMenuOpen = false;
    this.init();
  }

  init() {
    this.createNavigation();
    this.attachEventListeners();
    this.updateActivePage();
  }

  createNavigation() {
    const header = document.querySelector(".header");
    if (!header) return;

    // Create navigation structure
    const navHTML = `
      <nav class="nav" role="navigation" aria-label="Main navigation">
        <div class="nav__content">
          <div class="nav__brand">
            <h1 class="nav__title">WLED HUB</h1>
          </div>
          
          <button class="nav__toggle" aria-label="Toggle navigation menu" aria-expanded="false">
            <span class="nav__hamburger">
              <span class="nav__hamburger-line"></span>
              <span class="nav__hamburger-line"></span>
              <span class="nav__hamburger-line"></span>
            </span>
          </button>
          
          <div class="nav__menu" id="nav-menu">
            <ul class="nav__list">
              <li class="nav__item">
                <a href="#dashboard" class="nav__link" data-page="dashboard">
                  <i class="nav__icon fas fa-chart-dashboard"></i>
                  <span class="nav__text">Dashboard</span>
                </a>
              </li>
              <li class="nav__item">
                <a href="#devices" class="nav__link" data-page="devices">
                  <i class="nav__icon fas fa-microchip"></i>
                  <span class="nav__text">Devices</span>
                </a>
              </li>
              <li class="nav__item">
                <a href="#virtuals" class="nav__link" data-page="virtuals">
                  <i class="nav__icon fas fa-network-wired"></i>
                  <span class="nav__text">Virtual Devices</span>
                </a>
              </li>
              <li class="nav__item">
                <a href="#effects" class="nav__link" data-page="effects">
                  <i class="nav__icon fas fa-magic"></i>
                  <span class="nav__text">Effects</span>
                </a>
              </li>
              <li class="nav__item">
                <a href="#scenes" class="nav__link" data-page="scenes">
                  <i class="nav__icon fas fa-theater-masks"></i>
                  <span class="nav__text">Scenes</span>
                </a>
              </li>
              <li class="nav__item">
                <a href="#schedules" class="nav__link" data-page="schedules">
                  <i class="nav__icon fas fa-clock"></i>
                  <span class="nav__text">Schedules</span>
                </a>
              </li>
              <li class="nav__item">
                <a href="#streams" class="nav__link" data-page="streams">
                  <i class="nav__icon fas fa-stream"></i>
                  <span class="nav__text">Streams</span>
                </a>
              </li>
            </ul>
          </div>
          <button class="nav__theme-toggle" id="theme-toggle" aria-label="Toggle theme" title="Toggle theme">
            <i class="fas fa-moon"></i>
          </button>
        </div>
        
        <div class="nav__status">
          <div class="status" id="health" role="status" aria-live="polite">
            <span class="status__indicator"></span>
            <span class="status__text">checking…</span>
          </div>
        </div>
      </nav>
    `;

    header.innerHTML = navHTML;
    // Apply stored theme after navigation is rendered
    this.loadTheme();
  }

  attachEventListeners() {
    // Mobile menu toggle
    const toggle = document.querySelector(".nav__toggle");
    const menu = document.querySelector(".nav__menu");

    if (toggle && menu) {
      toggle.addEventListener("click", () => {
        this.toggleMobileMenu();
      });
    }

    // Navigation links
    const links = document.querySelectorAll(".nav__link");
    links.forEach((link) => {
      link.addEventListener("click", (e) => {
        e.preventDefault();
        const page = link.dataset.page;
        if (page) {
          this.navigateToPage(page);
        }
      });
    });

    // Close mobile menu when clicking outside
    document.addEventListener("click", (e) => {
      if (this.isMobileMenuOpen && !e.target.closest(".nav")) {
        this.closeMobileMenu();
      }
    });

    // Handle browser back/forward
    window.addEventListener("popstate", (e) => {
      const page = e.state?.page || this.getPageFromHash();
      this.navigateToPage(page, false);
    });

    // Handle initial hash
    const initialPage = this.getPageFromHash();
    if (initialPage) {
      this.navigateToPage(initialPage, false);
    }

    // Theme toggle button
    const themeToggle = document.getElementById("theme-toggle");
    if (themeToggle) {
      themeToggle.addEventListener("click", () => {
        const isDark =
          document.documentElement.classList.contains("theme-dark");
        this.setTheme(isDark ? "light" : "dark");
      });
    }

    // Listen for external page change events (e.g. dispatched by PageManager)
    window.addEventListener("pagechange", (e) => {
      const page = e.detail?.page;
      if (page && page !== this.currentPage) {
        // Update current page and active link state without pushing history
        this.currentPage = page;
        this.updateActivePage();
      }
    });
  }

  toggleMobileMenu() {
    this.isMobileMenuOpen = !this.isMobileMenuOpen;
    const menu = document.querySelector(".nav__menu");
    const toggle = document.querySelector(".nav__toggle");

    if (menu && toggle) {
      menu.classList.toggle("nav__menu--open", this.isMobileMenuOpen);
      toggle.setAttribute("aria-expanded", this.isMobileMenuOpen);
      document.body.classList.toggle("nav-open", this.isMobileMenuOpen);
    }
  }

  closeMobileMenu() {
    this.isMobileMenuOpen = false;
    const menu = document.querySelector(".nav__menu");
    const toggle = document.querySelector(".nav__toggle");

    if (menu && toggle) {
      menu.classList.remove("nav__menu--open");
      toggle.setAttribute("aria-expanded", "false");
      document.body.classList.remove("nav-open");
    }
  }

  navigateToPage(page, updateHistory = true) {
    const previous = this.currentPage;
    if (page === previous) return;

    this.currentPage = page;
    this.updateActivePage();
    this.closeMobileMenu();

    // Update URL
    if (updateHistory) {
      const url = page === "dashboard" ? "#" : `#${page}`;
      history.pushState({ page }, "", url);
    }

    // Dispatch custom event for page change
    window.dispatchEvent(
      new CustomEvent("pagechange", {
        detail: { page, previousPage: previous },
      })
    );
  }

  // Theme helpers
  loadTheme() {
    try {
      const saved = localStorage.getItem("ddp-theme");
      if (saved === "dark") this.setTheme("dark", { save: false });
      else if (saved === "light") this.setTheme("light", { save: false });
      else this.setTheme("light", { save: false });
    } catch (err) {
      // ignore
    }
  }

  setTheme(theme, opts = { save: true }) {
    const el = document.documentElement;
    const body = document.body;
    const btn = document.getElementById("theme-toggle");
    if (theme === "dark") {
      el.classList.add("theme-dark");
      el.classList.remove("theme-light");
      if (body) {
        body.classList.add("theme-dark");
        body.classList.remove("theme-light");
      }
      // also set inline CSS variables to force override where needed
      const vars = {
        "--color-bg-primary": "#0f172a",
        "--color-bg-secondary": "#1e293b",
        "--color-bg-tertiary": "#334155",
        "--color-bg-card": "#0b1220",
        "--color-bg-overlay": "rgba(0,0,0,0.7)",
        "--color-text-primary": "#f8fafc",
        "--color-text-secondary": "#cbd5e1",
        "--color-text-tertiary": "#94a3b8",
        "--color-border-primary": "#334155",
        "--color-border-secondary": "#475569",
        "--color-border-focus": "#60a5fa",
        "--color-accent-primary": "#60a5fa",
        "--color-accent-secondary": "#818cf8",
        "--color-accent-hover": "#3b82f6",
        "--color-accent-light": "#1e3a8a",
      };
      Object.keys(vars).forEach((k) => el.style.setProperty(k, vars[k]));
      if (btn) {
        btn.innerHTML = '<i class="fas fa-sun"></i>';
        btn.setAttribute("aria-pressed", "true");
        btn.title = "Switch to light theme";
      }
    } else {
      // Apply explicit light theme class and inline vars
      el.classList.remove("theme-dark");
      if (body) body.classList.remove("theme-dark");
      el.classList.add("theme-light");
      if (body) body.classList.add("theme-light");
      const vars = {
        "--color-bg-primary": "#ffffff",
        "--color-bg-secondary": "#f8fafc",
        "--color-bg-tertiary": "#f1f5f9",
        "--color-bg-card": "#ffffff",
        "--color-bg-overlay": "rgba(0,0,0,0.5)",
        "--color-text-primary": "#1e293b",
        "--color-text-secondary": "#64748b",
        "--color-text-tertiary": "#94a3b8",
        "--color-border-primary": "#e2e8f0",
        "--color-border-secondary": "#cbd5e1",
        "--color-border-focus": "#3b82f6",
        "--color-accent-primary": "#3b82f6",
        "--color-accent-secondary": "#6366f1",
        "--color-accent-hover": "#2563eb",
        "--color-accent-light": "#dbeafe",
      };
      Object.keys(vars).forEach((k) => el.style.setProperty(k, vars[k]));
      if (btn) {
        btn.innerHTML = '<i class="fas fa-moon"></i>';
        btn.setAttribute("aria-pressed", "false");
        btn.title = "Switch to dark theme";
      }
    }
    if (opts.save !== false) {
      try {
        localStorage.setItem("ddp-theme", theme);
      } catch (e) {}
    }
  }

  updateActivePage() {
    const links = document.querySelectorAll(".nav__link");
    links.forEach((link) => {
      const isActive = link.dataset.page === this.currentPage;
      link.classList.toggle("nav__link--active", isActive);
    });
  }

  getPageFromHash() {
    const hash = window.location.hash.slice(1);
    return hash || "dashboard";
  }

  getCurrentPage() {
    return this.currentPage;
  }
}
