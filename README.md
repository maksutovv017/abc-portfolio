# ABC Design — Portfolio Filter & Gallery

A fast, framework-free (vanilla JavaScript) portfolio gallery built during a
production internship at **ABC Design ЖШС** (web development studio, Astana).

Visitors can filter the studio's 18 projects by **category** and **technology**,
run a **live text search**, **sort** and toggle **featured-only**, switch between
**grid and list** views, open a rich **project detail dialog**, and flip between
**light and dark** themes — with the current filter state saved in the URL so any
view is shareable and bookmarkable.

**Live demo:** _add your Netlify link here_
**Author:** Artykbay Omir — Computer Science, Astana IT University

---

## Features

- **Data-driven** — the whole gallery renders from `data/projects.json`; no
  markup is hardcoded. Skeleton-loading, error and empty states are handled.
- **Rich data model** — each project carries a full description, services,
  duration, team size and measurable results, surfaced in a detail dialog.
- **Multi-criteria filtering** — category + technology tags (AND logic) +
  free-text search across title, client, summary, description and tech +
  a featured-only toggle. Category pills show live counts.
- **Sorting** — newest, oldest, A–Z, Z–A.
- **Detail view** — clicking a card opens an accessible `<dialog>` with the
  full case study, key facts, results metrics, services and tech stack.
- **Two layouts** — grid and list views.
- **Dark mode** — light/dark theme with `localStorage` persistence, defaulting
  to the OS `prefers-color-scheme`.
- **Animated hero stats** — headline numbers count up on load (motion-safe).
- **URL state sync** — filters, view and toggles are stored in the query string
  via the History API, so back/forward and reload keep the view.
- **Lazy image loading** — images load via `IntersectionObserver` only when
  they approach the viewport, then fade in.
- **FLIP animation** — cards smoothly reposition when the list changes.
- **Accessible** — ARIA roles/states, a live region for the result count,
  a skip link, visible keyboard focus, and `prefers-reduced-motion` support.
- **Debounced search** — no re-render on every keystroke.

## Tech

Vanilla JavaScript (ES modules), HTML5, CSS3. No build step, no dependencies.

## Project structure

```
abc-portfolio/
├── index.html            # markup + hero + toolbar + dialog
├── css/styles.css        # design system (light + dark) + layout
├── js/
│   ├── filters.js        # pure logic: applyFilters, sortProjects, summarize…
│   └── app.js            # state, rendering, dialog, URL sync, lazy-load, FLIP
├── data/projects.json    # the dataset (18 projects — the data model)
├── assets/               # generated SVG thumbnails + favicon
└── test/filters.test.mjs # 24 unit tests for the pure logic
```

## Run locally

Because the app fetches JSON, open it through a local server (not `file://`):

```bash
# from the project folder
python3 -m http.server 8000
# then open http://localhost:8000
```

## Test

```bash
node test/filters.test.mjs
# → 24 passed, 0 failed
```

## Deploy

Static site — deploy the folder as-is to Netlify, GitHub Pages or Vercel.
No build command is needed; the publish directory is the project root.
