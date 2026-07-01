// filters.js
// Pure, framework-free logic for the portfolio gallery.
// Kept separate from the DOM so it can be unit-tested in isolation (see test/filters.test.mjs).

/** Lowercase + trim, tolerant of null/undefined. */
export function normalize(value) {
  return String(value ?? "").toLowerCase().trim();
}

/**
 * Build one searchable string per project so free-text search can match
 * across several fields at once (title, client, summary, description, tech tags).
 */
export function searchIndex(project) {
  return normalize(
    [
      project.title,
      project.client,
      project.summary,
      project.description,
      (project.tags || []).join(" "),
      project.category,
    ].join(" ")
  );
}

/**
 * Filter the dataset against the current UI state.
 * This is a PURE function: same input -> same output, no side effects.
 *
 * @param {Array}  projects           - full dataset
 * @param {Object} state
 * @param {string} state.category     - "all" or a category id
 * @param {string[]} state.tags       - selected tech tags (AND logic: all must match)
 * @param {string} state.query        - free-text search
 * @param {boolean} state.featuredOnly - when true, keep only featured projects
 * @returns {Array} matching projects
 */
export function applyFilters(projects, state) {
  const category = state.category || "all";
  const tags = state.tags || [];
  const query = normalize(state.query);
  const featuredOnly = Boolean(state.featuredOnly);

  return projects.filter((project) => {
    // 1. Category
    if (category !== "all" && project.category !== category) return false;

    // 2. Featured toggle
    if (featuredOnly && !project.featured) return false;

    // 3. Tech tags — every selected tag must be present (set intersection)
    if (tags.length > 0) {
      const projectTags = project.tags || [];
      const hasAll = tags.every((tag) => projectTags.includes(tag));
      if (!hasAll) return false;
    }

    // 4. Free-text search across the pre-built index
    if (query && !searchIndex(project).includes(query)) return false;

    return true;
  });
}

/** Sort a list without mutating the original array. */
export function sortProjects(list, sort) {
  const copy = [...list];
  switch (sort) {
    case "oldest":
      return copy.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
    case "az":
      return copy.sort((a, b) => a.title.localeCompare(b.title));
    case "za":
      return copy.sort((a, b) => b.title.localeCompare(a.title));
    case "recent":
    default:
      return copy.sort((a, b) => b.year - a.year || a.title.localeCompare(b.title));
  }
}

/** Derive the unique, sorted list of tech tags present in the dataset. */
export function collectTags(projects) {
  const set = new Set();
  projects.forEach((p) => (p.tags || []).forEach((t) => set.add(t)));
  return [...set].sort();
}

/**
 * Count how many projects fall into each category.
 * Returns a plain object: { all: N, ecommerce: N, ... }.
 * Used to show live counts next to each category pill.
 */
export function countByCategory(projects) {
  const counts = { all: projects.length };
  projects.forEach((p) => {
    counts[p.category] = (counts[p.category] || 0) + 1;
  });
  return counts;
}

/** Find a single project by its id (used by the detail view). */
export function findById(projects, id) {
  return projects.find((p) => p.id === id) || null;
}

/**
 * Aggregate headline stats for the hero band.
 * @returns {{projects:number, clients:number, tech:number, since:number}}
 */
export function summarize(projects) {
  const clients = new Set(projects.map((p) => p.client));
  const years = projects.map((p) => p.year);
  return {
    projects: projects.length,
    clients: clients.size,
    tech: collectTags(projects).length,
    since: years.length ? Math.min(...years) : new Date().getFullYear(),
  };
}

/**
 * Classic debounce: delay calling `fn` until `wait` ms have passed
 * since the last call. Used to avoid re-rendering on every keystroke.
 */
export function debounce(fn, wait = 200) {
  let timer = null;
  return function debounced(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}
