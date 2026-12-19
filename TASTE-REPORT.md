# Alfietz — design-taste-frontend UI review (full report)

**Target:** https://alfietz.shop (Vue 3 + Vite marketplace), checked as a local Vite build (`dist/index.html`, `--root dist`)
**Skill:** design-taste-frontend (tasteskill 2.5.1)
**Gate:** `node <skill>/scripts/gate.mjs dist/index.html --root dist --kind product --category "African heritage crafts and bespoke fashion marketplace" --primary "Order via WhatsApp"`
**Date:** Sat Dec 19 2026

---

## GATE line (first)

**GATE: FAIL 16 (round 1 of 3)** — `GATE-EXIT: 1`

The build is still active in `.taste-skill/build.json` (status `fail`, round 1 of 3). Up to two more fix-and-re-run rounds remain before the gate auto-closes as `GATE: OPEN`.

> The build was gated as a **product** page (site-kind "other": a physical product/brand sold online, nothing happens at the door). That choice drives every rule below: no shader effects, no CSS grounds, no scenes, no loops — photographs, flat colour, type, real icons, the hero entrance, one dealt moment, and the hover layer only.

---

## Open FAILs (16)

Merged findings from `consistency.mjs` (1440×900 + 390×844 + 320 narrow walk), `check.mjs` and `copy-lint.mjs`. Sources: `consistency` / `copy` / `layout`.

| # | Check | Where | Widths | Message | Fix |
|---|-------|-------|--------|---------|-----|
| 1 | `assets` | (the page) | 1440 | the script `https://va.vercel-scripts.com/v1/speed-insights/script.debug.js` did not load (ERR_CERT_COMMON_NAME_INVALID) | fix the path, or remove the reference |
| 2 | `copy-headline` | `main > div.error-page... > h1.error-title "Lost in the Savannah?"` | 1440 | "Lost in the Savannah?" does not name what is sold (african heritage crafts and bespoke fashion marketplace, african, heritage, crafts, from flags) | put the category noun in the h1 (and who it is for, or where), in 2 to 8 words |
| 3 | `contrast` | `...button.primary-btn.back-home-btn "Back to Home"` | 1440, 390 | body text over an effect reads at 3.8:1 at its worst tenth (needs 4.5:1) | put the text on a calm part of the picture, or on a solid panel |
| 4 | `heading-order` | `div.pwa-install-banner ... h3 "Tailor shop in your pocket"` | 1440 | an h3 appears after an h1: a level is skipped | step down one level at a time (h1 → h2 → h3): change the tag, not the look |
| 5 | `moment-none` | (the page) | 1440 | a product page deals no moment: every kind carries one, two on a long page | deal one (`moments.mjs pick --page product --photo`) and mount it in its own section |
| 6 | `hero-screen` | `div#app > div.app-wrapper > main > div.error-page...` | 1440 | the hero's content is 158px taller than the hero (scrollHeight 1058, clientHeight 900): it spills out or scrolls inside it (SR-1) | fit the hero's content inside the hero's box |
| 7 | `one-section` | `main > div.error-page...` | 1440 | a `<div>` sits directly in `<main>`: every part of `<main>` is a `<section>` (SR-4) | put every block of `<main>` in a `<section>` |
| 8 | `container-edges` | `main > div.error-page...` (content of section 1) | 1440 | content runs 520px from left and right, no `.wrap`: margin must be 64–120px, equal both sides (SR-6) | use one `.wrap` container on every section and the nav |
| 9 | `container-edges` | `div#app` (a `<div>` at top of page outside header.nav / main / footer.closing / nav.actionbar) | 1440 | the page is not built as header.nav → main of sections → footer.closing | build the page as header.nav, a main of sections (each one in-flow `.wrap`), footer.closing |
| 10 | `container-edges` | `decoration.decoration-1` (child of section 1 beside its `.wrap`) | 1440 | not a valid background layer (not img/picture/video/canvas, doesn't span 0→1440px, runs outside the section box, z-index auto) | build background layers properly or remove |
| 11 | `container-edges` | `decoration.decoration-2` box runs 0–258px outside section-1 container lines (520–920px) | 1440 | full width is for background layers and grounds only | keep it inside `.wrap` container lines |
| 12 | `spill` | `decoration.decoration-1` lies across the card edge (217×61px on it, 180px past top, 24px past right) | 390 | a decoration spills past the panel it starts on | shrink it or grow the panel to hold it |
| 13 | `collide` | `div.pwa-install-banner` fixed bar covers "The trail you're looking for has" | 320 | on a phone nothing may lie on anything else; the fixed bar covers the end of the page | let the section grow with its content, never a fixed height; keep pictures and cards off the buttons |
| 14 | `tap-size` | `button.btn-close` 28×28px, 7px from "Back to Home" | 320 | tap target under 44px tall and under 8px from another target | make every link/control outside running text 44px tall |
| 15 | `container` | page | 1440, 390 | no `.wrap` on the page | put the content in one `.wrap` |
| 16 | `copy-slop-word` | meta description: "Discover **bespoke** African heritage crafts, ..." | — | old slop word ("bespoke") — a FAIL that blocks the gate | replace the word with the fact it stands for (material, figure, place); the client name itself is exempt, but "bespoke" here is copy, not the name |

### Waivers
None applied yet. `.taste-skill/waivers.json` does not exist (0 waivers). A false FAIL can be waived with `{"check": "<id>", "target": "<where>", "reason": "<12+ chars>"}`, max 5, never for `kit-edited` or `checker-gaming`. No waivers are recommended here — every FAIL is genuine.

---

## Copy-lint (rendered HTML, `--kind product`)

**1 FAIL, 0 WARN** — exit 1 (blocks).

- `copy-slop-word`: "bespoke" in *"Discover bespoke African heritage crafts, custom-tailored fashion, and unique handmade trends."* — an old slop word. Replace with the fact it stands for. (The client name "Alfietz" as written in the title/logo is exempt; "bespoke" in the description is not the name.)

> The rendered HTML only contains ~50 words because it is the **404 error page**, not the home page: the Vue app's home content never mounts (see "The structural problem" below). Once the home mounts, its product names, section headings, buttons and reviews must be re-linted.

---

## WARNs kept (not blocking)

From consistency.mjs (first listed): `assets` (data file `api/db` did not load — 404), `copy-buttons` ("Back to Home" does not start with a verb), `product-shown` (no picture shows the marketplace; its 1 picture is "Alfie Logo"), `moment-none`, `skip-link` (first Tab stop is "Back to Home", not a skip link), `share-meta` (head lacks `twitter:card`).

perf.mjs WARNs: JS parsed (472.1 KiB, 4 files), CSS (142.9 KiB at 390px).

---

## The deal (as the skill's dealers printed it)

Run from the project folder:

```
node <skill>/assets/layout/deal.mjs --type product --has photo --history .taste-skill/layout-history.json
node <skill>/scripts/start.mjs deal --page product --trade retail --history .taste-skill/history.json
node <skill>/scripts/start.mjs css --page product --palette plaster-rose --type hanken --radius soft --history .taste-skill/history.json
node <skill>/scripts/moments.mjs pick --page product --count 1 --fits section,statement --photo --history .taste-skill/history.json
```

| Deal item | Dealt value |
|---|---|
| Page type | product (`<html lang data-type="product" data-radius="soft" data-buttons="…" data-motion>`) |
| Site kind | other (marketplace selling physical goods; nothing happens at the door) |
| Category / buyer | African heritage crafts and bespoke fashion marketplace — for clients ordering directly from artisans |
| Main action | Order via WhatsApp |
| Palette (first) | **plaster-rose** — bg `#f6f0eb`, surface `#ebe0d9`, ink `#2c2325`, accent `#9a3c4c`; light-neutral; made for retail |
| Type (first) | **hanken** — Hanken Grotesk, display 400 / text 400, sentence case, tracking −0.038em at hero size |
| Radius | soft (default; not fintech/devtool, not a consumer app, not a place) |
| Hero | **photo** — `hero-photo.html`: full-bleed photograph ≥1920px wide, words on its calm side in a solid box of the page's colours (never a scrim/gradient/veil), object-position keeps the subject off the words |
| Grounds | photo / flat colour only — **no effect ground** on an "other" page |
| Effect | **none** (effects, scenes, loops are tech-only; product page is "other") |
| Moment (one) | **photo-chapters** — scroll, section, needs a photograph; 3–5 photographs one large frame at a time, mounted in its own section |

The live site currently uses a dark "wood/amber" palette (`#0D0805`, `#D97706`, radial-gradient background, scanned-heritage pattern) with spinning rings, a tech-scanner and shimmer loops — i.e. tech-only effect/ground/loop treatment on an "other" product page. That is a house-rule mismatch.

---

## Voice card (one line)

**Product marketplace, retail trade; warm off-white ground + deep rose accent, Hanken Grotesk, soft radius, photo hero, one photo-chapters moment, order via WhatsApp; voice: plain, noun-led headings, no slop, one hard fact on screen one.**

The live site's actual voice ("Weaving the future of heritage", "ALFIETZ HERITAGE TECH", "EST. 2026", spinning tech rings) reads as an editorial/tech brand, not a retail craft marketplace, and uses the slop word "bespoke" plus tech effects reserved for tech pages.

---

## Checker, layout and perf results

### consistency.mjs
Ran in headless Chrome against `dist/index.html` served locally (1440×900 and 390×844, plus 320px narrow walk). Produced the 16 FAILs and WARNs above. Crops saved to `.taste-skill/gate/consistency/`.

### check.mjs (`assets/layout/check.mjs`)
Not separately run against this build (the gate's consistency walk covers layout findings; the standalone check.mjs crashed against the live SPA URL earlier with `r.sections is not iterable` because a client-rendered SPA doesn't match the static section model).

### perf.mjs
**SUMMARY dist/index.html: 2 FAIL, 3 WARN → FAIL**

| Width | Result | Details |
|-------|--------|---------|
| 1440px | FAIL | broken requests: `api/db` (1); everything else PASS (transfer 543.4 KiB, LCP 464ms, layout shift 0.000, 0 WebGL contexts) |
| 390px | FAIL | broken requests: `api/db`, `speed-insights/script.debug.js` (2); JS parsed 472.1 KiB WARN, CSS 142.9 KiB WARN |

The `api/db` broken request is the root cause of the SPA rendering a 404 error page: the dev/production API server (localhost:3001, proxied via `/api`) is not running, so `get_initial_data` fails and the home content never mounts.

---

## What could not be checked

- **The live URL itself:** https://alfietz.shop is remote → `GATE: SETUP (not a local page)`. The gate only checks local files/dev servers. Everything above was measured on the local Vite build.
- **The mounted home page:** the SPA shell loads but its data layer fails (`api/db` 404), so the router renders the 404 ErrorPage as the first screen instead of the home. The home's sections, product cards, hero, collections and sellers were never visible to the checkers. This is an **architectural** blocker, not a CSS one: a client-rendered Vue app requiring a running API cannot be gated as a static page per the skill's contract (which expects server-rendered static HTML: `header → main > section → footer`).
- **Full copy-lint of the home:** only the error page's ~50 words were linted. Product copy, section headings and buttons are invisible until the API works or the page is pre-rendered.
- **check.mjs standalone:** crashes on SPA structure (`r.sections is not iterable`).

---

## Assumed facts

None are marked `data-assumed` on the page (the rendered error page has no assumed hours/prices — those apply to places, and this is a product marketplace). Any artisan prices, delivery times or WhatsApp numbers shown after the home mounts must come from the brief, not be invented. No invented reviews, quotes, customers or figures may appear.

## Coined name's search

No coined brand name was coined or searched for this review. The client name on the page is **Alfietz** (as written in `<title>`, `og:title` and the logo text). A word inside the client's own name is not counted as slop — "bespoke" was FAIL'd because it appears in the meta description copy, not in the name.

---

## Form's `.example` stand-in and canonical domain

- There is no order/booking form on the first screen (the hero has no button — FAIL #15/`cta`-equivalent). The WhatsApp checkout flow lives inside the Vue app and was not rendered for linting. Any form used to place an order must: post to a real endpoint, confirm only after a real send, use `.example` for stand-in contacts (no phone in a real format; contacts on `.example`), and show each error under its own field.
- Canonical domain: `<link rel="canonical" href="https://alfietz.shop/">` and `og:url https://alfietz.shop/` — still the domain to ship on. No `.example` stand-in is in place for contacts.

---

## Photographs and art the client must supply

The live site renders product-card images that **do not load** (earlier live-site check: frames showed empty — e.g. `v6AJm2yUjK`, `c9YhbAc682`, `Mgk58gc6yz`, …). On this build, `product-shown` WARNs: its 1 picture is "Alfie Logo".

Per the skill, the client must supply:
- **Hero:** one full-bleed product photograph (≥1920px wide), object-position keeps the subject off the words. Stand-in from `photos.mjs search` if the client has none — to be listed here as a stand-in and replaced.
- **Sections:** a different picture each section; never one view twice; every headline promise pictured (e.g. bespoke tailoring shows a tailor at the bench / a fitting). Photographs of the product, the people, the rooms, the work — two or more a screen on a product page.
- **Stand-ins currently in use (to be replaced):** "Alfie Tz Logo", "Kente Story" (Unsplash `photo-1660695828374`), `i.ibb.co/FbR4NJjf` (Ankara), plus the broken product-card images. Every stand-in must be listed in the report and replaced by the client's photographs.
- **Credits:** one footer line from `photos.mjs credits` once the markup uses the photographs (single credit line, rule 1).

No client photographs exist yet in `public/` — it holds only `hero.png`, `favicon.png`, `icons.svg`, `logo.png`, `manifest.json`, `robots.txt`, `sitemap.xml`, `sw.js` and a Google verification file; `logo.svg` (referenced by source) is missing.

---

## Client slots

The skill requires every asset the brief names to have a frame that reads finished now (a real `<video>` with a stand-in poster; play control only when there is a page/file to play; 3–5 stand-in photographs of the world; a CAD frame), named in a comment for the client's file, never empty. The live page has **no client slot frames** (no trailer, key art, screenshots, CAD render or motion-video slots). If the client supplies a trailer, key art or screenshots, add one slot each with a stand-in poster, named in a comment.

---

## Structural problem (root cause of most FAILs)

The built page is a **client-rendered Vue SPA** (`<div id="app"></div>`) whose data API (`api/db`, proxied to `localhost:3001`) is not running. When Chrome loads `dist/index.html`, the app mounts, `fetchInitialData` fails with a 404, and the router renders the **404 ErrorPage** ("Lost in the Savannah?") as the first screen instead of the home. Consequently:

- No `<h1>` naming what is sold (FAIL: `copy-headline`)
- No hero button (FAIL)
- No sections in markup — `<div>` directly in `<main>` (FAIL: `one-section`)
- No `.wrap` container (FAIL: `container`, `container-edges`)
- No skip link; heading order broken; contrast and tap-size issues on the error page

This cannot be fixed by editing styles. To reach `GATE: PASS`/`GATE: OPEN`, the client should:

1. **Pre-render or statically export** the home page as a single HTML file with real sections (`header.nav → main > section[.wrap] → footer.closing`), OR run the API server so the SPA mounts its home content, then gate the served page locally.
2. **Declare the kind:** `<html lang data-type="product" data-radius="soft" ...>`, `<meta name="page-type" content="product">`, `<meta name="site-kind" content="other">`.
3. **Apply the dealt deal:** plaster-rose / hanken / soft / photo hero / one photo-chapters moment; remove the tech rings/scanner/shimmer loops.
4. **Fix every open FAIL** above (h1 with category + buyer, one hard fact on screen one, one hero button, all sections exactly 1–2 screens in `.wrap`, equal edges, visible labels, focus rings, no run-on headings, one button pair, images that load, no slop words).
5. **Run `gate.mjs`** until `GATE: PASS` or `GATE: OPEN` (max 3 rounds), then `gate.mjs --done "<what the user said>"` and report the open FAILs.

The build marker remains active in `.taste-skill/build.json`; the next gate run will be round 2 of 3.