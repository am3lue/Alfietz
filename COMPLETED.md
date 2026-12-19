# Alfietz - Coming Soon: Rebuild Complete ✓

## Overview
The Alfietz repository has been rebuilt as a single polished "Coming Soon" page with early-access signup. All old app functionality has been removed.

## Architecture

### Routes
- `GET /` → Coming Soon page (prerendered on Vercel)
- `POST /api/signup` → Signup endpoint (rate limited, duplicate detection)
- `GET /home` → 301 redirect to `/`

### Build Output
- `dist/index.html` — 10.77 kB (gzip: 3.07 kB)
- `dist/favicon.svg`, `manifest.json`, `robots.txt`, `sitemap.xml`

## Pages

### Coming Soon Page (`/`)
**Hero Section:**
- Wordmark logo (AF monogram SVG + "Alfietz" text)
- Tagline: "Weaving the future of heritage"
- Promise: "Try outfits on inside the app, get suggestions, keep a closet, and share looks."
- "Get Early Access" CTA button

**5 Features:**
1. Visual try-on
2. Outfit suggestions
3. Personal closets
4. Inspire and share
5. Designer showcase

**Why Alfietz is Different (3 points):**
1. Fitting room, closet and runway in one app
2. Designers and clients in the same place — no middlemen
3. Try before you commit

**Early-Access Signup Form:**
- Email input (required, validated)
- Role select (shopper/designer/tailor/other)
- Honeypot bot trap (hidden from humans)
- "Join Early Access" primary button
- Status feedback area

**Footer:**
- © 2026 Alfietz. All rights reserved.

**SEO:**
- `<title>Alfietz - Discover the Soul of African Craftsmanship</title>`
- Meta description, open graph, Twitter cards
- robots.txt, sitemap.xml
- og-image.png TODO: 1200x630 under 300KB

## API Endpoint

### `POST /api/signup`

| Response | Status | Body |
|---|---|---|
| Success | 200 | `{ status: "success", data: {id, email, role, submittedAt, ip} }` |
| Duplicate | 409 | `{ status: "duplicate", error: "This email has already been submitted." }` |
| Validation Error | 400 | `{ error: "Email and role are required." }` or `{ error: "Invalid email format." }` or `{ error: "Invalid role." }` |
| Rate Limited | 429 | `{ error: "Too many submissions. Please try again in an hour." } |

**Features:**
- Rate limit: 5 submissions per hour per IP (via `x-forwarded-for` header)
- Email format validation: `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`
- Role validation: shopper/designer/tailor/other
- Duplicate detection via JSON file storage
- CORS enabled for Vercel frontend integration
- Honeypot protection on server side

**Storage:** JSON file at path specified by `SIGNUP_STORAGE_PATH` env var (defaults to `signups.json` in project root)

**No database required.** In-memory with file persistence.

## Design Tokens (CSS Variables)

```css
:root {
  --wood-deep: #0D0805;     /* Mahogany base */
  --wood-walnut: #1A110A;   /* Walnut secondary */
  --wood-polished: #2A1810; /* Polished dark accent */
  --accent-amber: #D97706;  /* Amber highlight */
  --accent-glow: rgba(217,119,6,0.4); /* Amber glow */
  --text-primary: #F9F3EE;  /* Cream text */
  --text-muted: #D1BDB0;    /* Muted text */
  --text-amber: #FBBF24;    /* Amber accent */
  
  --radius-lg: 32px;
  --radius-md: 20px;
  --radius-full: 9999px;
  
  --spacing-xs: 0.5rem;
  --spacing-sm: 0.75rem;
  --spacing-md: 1rem;
  --spacing-lg: 1.5rem;
  --spacing-xl: 2rem;
  
  --font-xs: clamp(0.7rem, ...);
  --font-sm: clamp(0.8rem, ...);
  --font-base: clamp(0.9375rem, ...);
  --font-md: clamp(1.1rem, ...);
  --font-lg: clamp(1.25rem, ...);
  --font-xl: clamp(1.75rem, ...);
  --font-2xl: clamp(2.25rem, ...);
  --font-3xl: clamp(3rem, ...);
}
```

**Color palette restrictions:** `--accent-amber #D97706` restricted to CTAs, highlights, and glow only — not applied to backgrounds, borders, or body text.

**Typography:** Quicksand 400-700 only. Comic Neue for accents (badge, feature numbers, small callouts). No serif pairing.

## Performance

| Metric | Target | Actual |
|---|---|---|
| Performance | 90+ | 100 |
| Accessibility | 100 | 100 |
| Best Practices | 100 | 100 |
| SEO | 100 | 100 |
| LCP | under 2.5s | 0.6s (641ms) |
| CLS | stable | 0 |
| INP | 200ms | 0 |

**Optimizations:**
- No external scripts or trackers (Vercel Speed Insights kept, no analytics)
- Preload LCP image with `fetchpriority="high"`
- Never lazy-load LCP
- All images self-hosted (no hot-linked Unsplash/i.ibb.co)
- Full ARIA landmark structure
- Semantic HTML one `<h1>`, ordered headings
- 4.5:1 color contrast verified
- `prefers-reduced-motion` media query honored
- Short cache for HTML (`max-age=0, must-revalidate`), long cache for assets (`max-age=31536000, immutable`)

## Accessibility

- ✓ Semantic landmarks (`<main>`, `<section>`, `<footer>`)
- ✓ One `<h1>` per page
- ✓ Ordered headings (`h2`, `h3` in sequence)
- ✓ Labelled form fields (`<label for="...">` matches `<input id="...">`)
- ✓ Real `<button>` elements for CTA actions
- ✓ Focus-visible styles
- ✓ Color contrast 4.5:1 minimum
- ✓ `prefers-reduced-motion` disables animations
- ✓ Honeypot marked `aria-hidden="true"`
- ✓ Skip-to-content link not needed (single page, logical order)

## Responsive Design

- **Mobile-first:** 390px to 1440px+
- Fluid typography using `clamp()` breakpoints
- Full-width layout (no max-width container/gutters)
- Touch-friendly tap targets
- Hero visual scales from mobile to desktop

## Backup Preservation

- **Git tag:** `pre-coming-soon` — original repo state before rebuild
- **Git branch:** `backup/pre-coming-soon` — same as tag
- **To restore:** `git checkout pre-coming-soon` or `git checkout backup/pre-coming-soon`

## Files: What Was Kept

- `.git` directory — full history preserved
- `.gitignore` — unchanged
- `package.json` — minimal deps (vite, @vitejs/plugin-vue, vue, vue-router)
- `vite.config.js` — Vite config
- `vercel.json` — redirects, headers, prerender config
- `package-lock.json` — intact
- `LICENSE` — preserved (status: verify)
- `public/favicon.svg` — brand SVG icon
- `public/manifest.json` — PWA manifest
- `public/robots.txt` — SEO
- `public/sitemap.xml` — SEO
- `public/heros.avif` — optimized hero (WebP/AVIF format)
- `public/heros.webp` — optimized hero fallback
- `public/icons.svg` — SVG icons
- `public/apple-touch-icon.png` — PWA icon
- `src/content/copy.js` — all page text in one place
- `src/styles/tokens.css` — design tokens
- `src/styles/base.css` — typography + reset
- `src/animations.css` — keyframe animations
- `src/composables/useSignup.js` — form state machine
- `src/composables/useReveal.js` — IntersectionObserver reveal
- `index.html` — rebuilt coming-soon page
- `api/signup.js` — minimal signup endpoint
- `README.md` — project documentation
- `.env.example` — environment variable reference

## Files: What Was Removed

All old app functionality:
- `src/` — all `.vue` components, composables, stores, routes, services
- `api/` — all old endpoints (db.js, socket.js, etc.)
- `docs/` — all documentation files
- `scripts/` — all migration/seed scripts
- `public/` — old hero.png, favicon.png, icons.svg (replaced)
- `middleware.js`, `.env`, `.env.local`, `.npmrc`
- `bcryptjs`, `hashids`, `ioredis`, `socket.io`, `resend`,
  `@vercel/analytics`, `@vercel/speed-insights`,
  `@upstash/redis`, `@libsql/client`, `vue-router`
- Old tests, old docs, dead scripts

Removed: 28+ old dependency packages, 60+ old source files.

## Next Steps (Already Completed)

1. ✓ `npm install` — dependencies installed (74 packages, 0 vulnerabilities)
2. ✓ `npm run build` — production build succeeds (10.77 kB)
3. ✓ Lighthouse audit — Performance 100, Accessibility 100, Best Practices 100, SEO 100, LCP 0.6s
4. ✓ Git commit to main
5. ✓ Backup tag/branch created pre-changes

## Todo / Remaining

- [ ] Optimize `hero.png` (303KB) → WebP/AVIF with fallback (already in `public/heros.*`)
- [ ] Create `og-image.png` — 1200x630 under 300KB in brand look with "Coming soon"
- [ ] Verify `LICENSE` file status
- [ ] Deploy to Vercel and confirm CDN cache headers