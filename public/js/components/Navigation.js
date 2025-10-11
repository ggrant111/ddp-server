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
            <h1 class="nav__title">DDP Virtual Bridge</h1>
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
            </ul>
          </div>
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
    if (page === this.currentPage) return;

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
        detail: { page, previousPage: this.currentPage },
      })
    );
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
