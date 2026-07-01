// app.js
// Wires the pure logic (filters.js) to the DOM.
// Responsibilities: load data, hold UI state, render the grid, open a detail
// dialog, sync state <-> URL, toggle theme + view, lazy-load images, animate
// stat counters, and animate list changes (FLIP).

import {
  applyFilters,
  sortProjects,
  collectTags,
  countByCategory,
  findById,
  summarize,
  debounce,
} from "./filters.js";

// --- Category metadata (labels shown in the toolbar) -----------------------
const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "corporate", label: "Corporate" },
  { id: "ecommerce", label: "E-commerce" },
  { id: "landing", label: "Landing" },
  { id: "webapp", label: "Web App" },
  { id: "crm", label: "CRM" },
  { id: "mobile", label: "Mobile" },
];
const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label]));

// --- Single source of truth ------------------------------------------------
const state = {
  category: "all",
  tags: [],
  query: "",
  sort: "recent",
  featuredOnly: false,
  view: "grid",
};

let ALL_PROJECTS = [];
const prefersReducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
).matches;

// --- DOM references --------------------------------------------------------
const els = {
  categories: document.getElementById("categories"),
  tags: document.getElementById("tags"),
  search: document.getElementById("search"),
  sort: document.getElementById("sort"),
  featured: document.getElementById("featured"),
  count: document.getElementById("count"),
  grid: document.getElementById("grid"),
  empty: document.getElementById("empty"),
  emptyReset: document.getElementById("empty-reset"),
  reset: document.getElementById("reset"),
  status: document.getElementById("status"),
  theme: document.getElementById("theme"),
  stats: document.getElementById("stats"),
  viewGrid: document.getElementById("view-grid"),
  viewList: document.getElementById("view-list"),
  detail: document.getElementById("detail"),
  detailBody: document.querySelector("#detail .detail__body"),
  detailClose: document.querySelector("#detail .detail__close"),
};

// --- Lazy image loading via IntersectionObserver ---------------------------
const imgObserver = new IntersectionObserver(
  (entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const img = entry.target;
      img.src = img.dataset.src;
      img.addEventListener("load", () => img.classList.add("is-loaded"), {
        once: true,
      });
      img.removeAttribute("data-src");
      observer.unobserve(img);
    });
  },
  { rootMargin: "200px" } // start loading a little before the image enters view
);

// --- Startup ---------------------------------------------------------------
init();

async function init() {
  restoreTheme();
  buildCategoryPills();
  showSkeletons();
  readStateFromURL();

  try {
    const res = await fetch("data/projects.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    ALL_PROJECTS = await res.json();
  } catch (err) {
    els.grid.innerHTML = "";
    els.grid.setAttribute("aria-busy", "false");
    els.empty.hidden = false;
    els.empty.querySelector("h2").textContent = "Couldn't load projects";
    els.empty.querySelector("p").textContent =
      "Something went wrong fetching the data. Please refresh the page.";
    els.emptyReset.hidden = true;
    announce("Failed to load projects.");
    console.error("Failed to load projects:", err);
    return;
  }

  buildCategoryCounts();
  buildTagChips();
  renderStats();
  syncControlsToState();
  bindEvents();
  render();
}

// --- Theme -----------------------------------------------------------------
function restoreTheme() {
  let theme = null;
  try {
    theme = localStorage.getItem("abc-theme");
  } catch {
    /* storage may be blocked; fall through */
  }
  if (!theme) {
    theme = window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  applyTheme(theme);
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  els.theme.setAttribute("aria-pressed", String(theme === "dark"));
  els.theme.querySelector(".icon-btn__icon").textContent =
    theme === "dark" ? "☀" : "◑";
}

function toggleTheme() {
  const next =
    document.documentElement.getAttribute("data-theme") === "dark"
      ? "light"
      : "dark";
  applyTheme(next);
  try {
    localStorage.setItem("abc-theme", next);
  } catch {
    /* ignore */
  }
}

// --- Skeleton placeholders while data loads --------------------------------
function showSkeletons(n = 6) {
  const card = `
    <div class="skeleton">
      <div class="skeleton__media"></div>
      <div class="skeleton__body">
        <div class="skeleton__line"></div>
        <div class="skeleton__line"></div>
        <div class="skeleton__line skeleton__line--short"></div>
      </div>
    </div>`;
  els.grid.innerHTML = card.repeat(n);
}

// --- Build the toolbar UI from data ---------------------------------------
function buildCategoryPills() {
  els.categories.innerHTML = CATEGORIES.map(
    (c) =>
      `<button class="pill" role="tab" data-category="${c.id}" aria-selected="false">${c.label}<span class="pill__count" data-count="${c.id}"></span></button>`
  ).join("");
}

function buildCategoryCounts() {
  const counts = countByCategory(ALL_PROJECTS);
  els.categories.querySelectorAll("[data-count]").forEach((span) => {
    const n = counts[span.dataset.count] || 0;
    span.textContent = n ? n : "";
  });
}

function buildTagChips() {
  const tags = collectTags(ALL_PROJECTS);
  els.tags.innerHTML = tags
    .map(
      (t) =>
        `<button class="chip" data-tag="${t}" aria-pressed="false">${t}</button>`
    )
    .join("");
}

// --- Animated headline stats ----------------------------------------------
function renderStats() {
  const s = summarize(ALL_PROJECTS);
  const map = {
    projects: s.projects,
    clients: s.clients,
    tech: s.tech,
    since: s.since,
  };
  els.stats.querySelectorAll("[data-stat]").forEach((el) => {
    const target = map[el.dataset.stat];
    // "since" is a literal year — don't count up from zero.
    if (el.dataset.stat === "since" || prefersReducedMotion) {
      el.textContent = target;
      return;
    }
    animateCount(el, target);
  });
}

function animateCount(el, target) {
  const duration = 900;
  const start = performance.now();
  function tick(now) {
    const p = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - p, 3); // easeOutCubic
    el.textContent = Math.round(target * eased);
    if (p < 1) requestAnimationFrame(tick);
    else el.textContent = target;
  }
  requestAnimationFrame(tick);
  // Safety net: if rAF is throttled or never fires (background/inactive tab),
  // make sure the number still lands on its final value.
  setTimeout(() => {
    el.textContent = target;
  }, duration + 80);
}

// --- Event binding (delegation keeps listeners cheap) ----------------------
function bindEvents() {
  els.categories.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-category]");
    if (!btn) return;
    state.category = btn.dataset.category;
    onStateChange();
  });

  els.tags.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tag]");
    if (!btn) return;
    const tag = btn.dataset.tag;
    state.tags = state.tags.includes(tag)
      ? state.tags.filter((t) => t !== tag)
      : [...state.tags, tag];
    onStateChange();
  });

  // Debounced so we do not re-render on every keystroke.
  els.search.addEventListener(
    "input",
    debounce((e) => {
      state.query = e.target.value;
      onStateChange();
    }, 180)
  );

  els.sort.addEventListener("change", (e) => {
    state.sort = e.target.value;
    onStateChange();
  });

  els.featured.addEventListener("click", () => {
    state.featuredOnly = !state.featuredOnly;
    onStateChange();
  });

  els.viewGrid.addEventListener("click", () => setView("grid"));
  els.viewList.addEventListener("click", () => setView("list"));

  els.reset.addEventListener("click", resetAll);
  els.emptyReset.addEventListener("click", resetAll);

  els.theme.addEventListener("click", toggleTheme);

  // Open the detail dialog when a card is activated.
  els.grid.addEventListener("click", (e) => {
    const link = e.target.closest(".card__link");
    if (!link) return;
    e.preventDefault();
    openDetail(link.closest(".card").dataset.id);
  });

  els.detailClose.addEventListener("click", () => els.detail.close());
  // Close when the backdrop (the dialog element itself) is clicked.
  els.detail.addEventListener("click", (e) => {
    if (e.target === els.detail) els.detail.close();
  });

  // Support browser back/forward buttons.
  window.addEventListener("popstate", () => {
    readStateFromURL();
    syncControlsToState();
    render();
  });
}

function resetAll() {
  state.category = "all";
  state.tags = [];
  state.query = "";
  state.sort = "recent";
  state.featuredOnly = false;
  syncControlsToState();
  onStateChange();
}

function setView(view) {
  state.view = view;
  els.grid.dataset.view = view;
  els.viewGrid.classList.toggle("is-active", view === "grid");
  els.viewList.classList.toggle("is-active", view === "list");
  els.viewGrid.setAttribute("aria-pressed", String(view === "grid"));
  els.viewList.setAttribute("aria-pressed", String(view === "list"));
  writeStateToURL();
}

function onStateChange() {
  writeStateToURL();
  render();
}

// --- State <-> URL (shareable / bookmarkable filters) ----------------------
function writeStateToURL() {
  const params = new URLSearchParams();
  if (state.category !== "all") params.set("cat", state.category);
  if (state.tags.length) params.set("tags", state.tags.join(","));
  if (state.query) params.set("q", state.query);
  if (state.sort !== "recent") params.set("sort", state.sort);
  if (state.featuredOnly) params.set("featured", "1");
  if (state.view !== "grid") params.set("view", state.view);
  const qs = params.toString();
  history.replaceState(null, "", qs ? `?${qs}` : location.pathname);
}

function readStateFromURL() {
  const params = new URLSearchParams(location.search);
  state.category = params.get("cat") || "all";
  state.tags = params.get("tags") ? params.get("tags").split(",") : [];
  state.query = params.get("q") || "";
  state.sort = params.get("sort") || "recent";
  state.featuredOnly = params.get("featured") === "1";
  state.view = params.get("view") === "list" ? "list" : "grid";
}

// Reflect the current state onto the input controls (used on load + reset).
function syncControlsToState() {
  els.search.value = state.query;
  els.sort.value = state.sort;
  els.featured.classList.toggle("is-active", state.featuredOnly);
  els.featured.setAttribute("aria-pressed", String(state.featuredOnly));
  setView(state.view);
}

// --- Render ----------------------------------------------------------------
function render() {
  // Toggle active styles on toolbar controls.
  els.categories.querySelectorAll("[data-category]").forEach((btn) => {
    const active = btn.dataset.category === state.category;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  els.tags.querySelectorAll("[data-tag]").forEach((btn) => {
    const active = state.tags.includes(btn.dataset.tag);
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });

  const filtered = sortProjects(applyFilters(ALL_PROJECTS, state), state.sort);

  // Live result count (announced to screen readers via aria-live).
  const label = `${filtered.length} ${
    filtered.length === 1 ? "project" : "projects"
  }`;
  els.count.textContent = label;
  announce(`Showing ${label}.`);

  // FLIP step 1: record current positions BEFORE the DOM changes.
  const firstRects = new Map();
  if (!prefersReducedMotion) {
    els.grid.querySelectorAll(".card").forEach((card) => {
      firstRects.set(card.dataset.id, card.getBoundingClientRect());
    });
  }

  // Rebuild the grid using a fragment (one reflow instead of many).
  const fragment = document.createDocumentFragment();
  filtered.forEach((project) => fragment.appendChild(createCard(project)));
  els.grid.innerHTML = "";
  els.grid.appendChild(fragment);
  els.grid.setAttribute("aria-busy", "false");

  // Empty state.
  els.empty.hidden = filtered.length !== 0;
  els.emptyReset.hidden = false;

  // Observe the new images for lazy loading.
  els.grid
    .querySelectorAll("img[data-src]")
    .forEach((img) => imgObserver.observe(img));

  // FLIP step 2: invert + play.
  if (!prefersReducedMotion) playFlip(firstRects);
}

function createCard(project) {
  const card = document.createElement("article");
  card.className = "card";
  card.dataset.id = project.id;

  const tags = (project.tags || [])
    .map((t) => `<li class="card__tag">${t}</li>`)
    .join("");

  card.innerHTML = `
    <a class="card__link" href="${project.url}">
      <div class="card__media">
        <img data-src="${project.thumb}" alt="${project.title} preview" width="600" height="400" loading="lazy" />
        ${project.featured ? '<span class="card__badge">★ Featured</span>' : ""}
        <span class="card__cat">${CATEGORY_LABEL[project.category] || project.category}</span>
      </div>
      <div class="card__body">
        <div class="card__head">
          <h3 class="card__title">${project.title}</h3>
          <span class="card__year">${project.year}</span>
        </div>
        <p class="card__client">${project.client}</p>
        <p class="card__summary">${project.summary}</p>
        <ul class="card__tags">${tags}</ul>
      </div>
    </a>`;
  return card;
}

// --- Detail dialog ---------------------------------------------------------
function openDetail(id) {
  const p = findById(ALL_PROJECTS, id);
  if (!p) return;

  const facts = [
    { dt: "Year", dd: p.year },
    { dt: "Duration", dd: p.duration || "—" },
    { dt: "Team", dd: p.team ? `${p.team} people` : "—" },
  ];
  const results = (p.results || [])
    .map(
      (r) =>
        `<div class="detail__fact"><dt>${r.label}</dt><dd>${r.value}</dd></div>`
    )
    .join("");
  const services = (p.services || [])
    .map((s) => `<li>${s}</li>`)
    .join("");
  const tags = (p.tags || []).map((t) => `<li>${t}</li>`).join("");

  els.detailBody.innerHTML = `
    <button class="detail__close" type="button" aria-label="Close">✕</button>
    <img class="detail__hero" src="${p.thumb}" alt="${p.title} preview" />
    <div class="detail__content">
      <div class="detail__eyebrow">
        <span>${CATEGORY_LABEL[p.category] || p.category}</span>
        <span class="dot">•</span>
        <span>${p.client}</span>
        ${p.featured ? '<span class="dot">•</span><span>★ Featured</span>' : ""}
      </div>
      <h2 class="detail__title">${p.title}</h2>
      <p class="detail__desc">${p.description || p.summary}</p>

      <dl class="detail__facts">
        ${facts
          .map(
            (f) =>
              `<div class="detail__fact"><dt>${f.dt}</dt><dd>${f.dd}</dd></div>`
          )
          .join("")}
      </dl>

      ${
        results
          ? `<p class="detail__section-title">Results</p>
             <dl class="detail__facts">${results}</dl>`
          : ""
      }

      ${
        services
          ? `<p class="detail__section-title">What we did</p>
             <ul class="detail__services">${services}</ul>`
          : ""
      }

      <p class="detail__section-title">Built with</p>
      <ul class="detail__tags">${tags}</ul>

      <div class="detail__foot">
        <a class="btn btn--accent" href="${p.url}" target="_blank" rel="noopener">Visit live site →</a>
        <button class="btn" type="button" data-close>Close</button>
      </div>
    </div>`;

  // Re-bind close controls inside the freshly rendered body.
  els.detailBody
    .querySelector(".detail__close")
    .addEventListener("click", () => els.detail.close());
  els.detailBody
    .querySelector("[data-close]")
    .addEventListener("click", () => els.detail.close());

  els.detail.showModal();
}

// FLIP: for each card that existed before, animate from its old box to the new one.
function playFlip(firstRects) {
  els.grid.querySelectorAll(".card").forEach((card) => {
    const first = firstRects.get(card.dataset.id);
    const last = card.getBoundingClientRect();

    if (!first) {
      // New card entering — fade/scale in.
      card.animate(
        [
          { opacity: 0, transform: "translateY(10px) scale(0.98)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 260, easing: "cubic-bezier(0.2,0.7,0.2,1)" }
      );
      return;
    }

    const dx = first.left - last.left;
    const dy = first.top - last.top;
    if (dx || dy) {
      card.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
        { duration: 320, easing: "cubic-bezier(0.2,0.7,0.2,1)" }
      );
    }
  });
}

// --- Helpers ---------------------------------------------------------------
function announce(message) {
  els.status.textContent = message;
}
