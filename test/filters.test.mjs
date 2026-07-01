// test/filters.test.mjs
// Zero-dependency unit tests for the pure logic in js/filters.js.
// Run with:  node test/filters.test.mjs

import {
  normalize,
  searchIndex,
  applyFilters,
  sortProjects,
  collectTags,
  countByCategory,
  findById,
  summarize,
  debounce,
} from "../js/filters.js";

// --- tiny assertion helper -------------------------------------------------
let passed = 0;
let failed = 0;

function assert(name, cond) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.error(`  ✗ ${name}`);
  }
}
function eq(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// --- fixture ---------------------------------------------------------------
const projects = [
  { id: "a", title: "Zebra Shop", client: "Zoo", category: "ecommerce", tags: ["JavaScript", "Node.js"], year: 2024, summary: "Online animal store", featured: true },
  { id: "b", title: "Alpha CRM", client: "Alpha", category: "crm", tags: ["React", "Node.js"], year: 2025, summary: "Sales pipeline tool", featured: false },
  { id: "c", title: "Beta Landing", client: "Beta", category: "landing", tags: ["HTML", "CSS"], year: 2023, summary: "Marketing page", featured: false },
  { id: "d", title: "Gamma Store", client: "Gamma", category: "ecommerce", tags: ["React", "MongoDB"], year: 2025, summary: "Fashion boutique", featured: true },
];

console.log("filters.test.mjs");

// --- normalize -------------------------------------------------------------
assert("normalize lowercases and trims", normalize("  HeLLo  ") === "hello");
assert("normalize tolerates null/undefined", normalize(null) === "" && normalize(undefined) === "");

// --- searchIndex -----------------------------------------------------------
assert("searchIndex includes title, client, tags", searchIndex(projects[0]).includes("zebra") && searchIndex(projects[0]).includes("node.js"));

// --- applyFilters: category ------------------------------------------------
assert("category 'all' returns everything", applyFilters(projects, { category: "all" }).length === 4);
assert("category filter narrows to matches", eq(applyFilters(projects, { category: "ecommerce" }).map((p) => p.id), ["a", "d"]));

// --- applyFilters: tags (AND logic) ---------------------------------------
assert("single tag matches", applyFilters(projects, { tags: ["Node.js"] }).length === 2);
assert("multiple tags use AND", eq(applyFilters(projects, { tags: ["React", "MongoDB"] }).map((p) => p.id), ["d"]));
assert("impossible tag combo returns none", applyFilters(projects, { tags: ["React", "CSS"] }).length === 0);

// --- applyFilters: search --------------------------------------------------
assert("search matches title", eq(applyFilters(projects, { query: "zebra" }).map((p) => p.id), ["a"]));
assert("search matches summary", eq(applyFilters(projects, { query: "boutique" }).map((p) => p.id), ["d"]));
assert("empty query matches all", applyFilters(projects, { query: "" }).length === 4);

// --- applyFilters: featuredOnly -------------------------------------------
assert("featuredOnly keeps only featured", eq(applyFilters(projects, { featuredOnly: true }).map((p) => p.id), ["a", "d"]));

// --- applyFilters: combined ------------------------------------------------
assert("category + tag + search combine (AND)", eq(applyFilters(projects, { category: "ecommerce", tags: ["React"], query: "store" }).map((p) => p.id), ["d"]));

// --- sortProjects ----------------------------------------------------------
assert("sort recent = newest first", eq(sortProjects(projects, "recent").map((p) => p.year), [2025, 2025, 2024, 2023]));
assert("sort oldest = oldest first", eq(sortProjects(projects, "oldest").map((p) => p.year), [2023, 2024, 2025, 2025]));
assert("sort az orders titles ascending", eq(sortProjects(projects, "az").map((p) => p.title), ["Alpha CRM", "Beta Landing", "Gamma Store", "Zebra Shop"]));
assert("sort za orders titles descending", eq(sortProjects(projects, "za").map((p) => p.title), ["Zebra Shop", "Gamma Store", "Beta Landing", "Alpha CRM"]));
assert("sort does not mutate the input", (() => { const before = projects.map((p) => p.id); sortProjects(projects, "az"); return eq(projects.map((p) => p.id), before); })());

// --- collectTags -----------------------------------------------------------
assert("collectTags is unique + sorted", eq(collectTags(projects), ["CSS", "HTML", "JavaScript", "MongoDB", "Node.js", "React"]));

// --- countByCategory -------------------------------------------------------
assert("countByCategory counts each category + all", (() => { const c = countByCategory(projects); return c.all === 4 && c.ecommerce === 2 && c.crm === 1 && c.landing === 1; })());

// --- findById --------------------------------------------------------------
assert("findById returns the matching project", findById(projects, "b").title === "Alpha CRM");
assert("findById returns null when missing", findById(projects, "zzz") === null);

// --- summarize -------------------------------------------------------------
assert("summarize aggregates counts", (() => { const s = summarize(projects); return s.projects === 4 && s.clients === 4 && s.tech === 6 && s.since === 2023; })());

// --- debounce --------------------------------------------------------------
await new Promise((resolve) => {
  let calls = 0;
  const fn = debounce(() => calls++, 30);
  fn(); fn(); fn();
  setTimeout(() => {
    assert("debounce collapses rapid calls into one", calls === 1);
    resolve();
  }, 60);
});

// --- summary ---------------------------------------------------------------
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
