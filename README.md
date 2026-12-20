# Alfietz - Coming Soon Page

A polished "Coming Soon" page for Alfietz with an early-access signup.

## Project Structure

```
index.html              ← Page markup
src/main.js             ← Tabs, app preview, signup form
src/styles/tokens.css   ← Design tokens
src/styles/base.css     ← Reset, typography, utilities
src/styles/main.css     ← Sections and components
api/signup.js           ← Signup endpoint (in-memory, zero external services)
public/                 ← Static assets (hero, icons, manifest, OG image)
vercel.json             ← Redirects, rewrites, cache headers
vite.config.js          ← Vite config
```

## Getting Started

```bash
npm install
npm run dev       # http://localhost:5173/
npm run build     # outputs to dist/
npm run preview   # preview the production build
```

Deploy with the Vercel CLI or by pushing to GitHub:

```bash
vercel
```

## Signup Endpoint

`POST /api/signup`

```json
{ "email": "user@example.com", "role": "Shopper", "website": "" }
```

- **Roles:** `Shopper`, `Designer`, `Tailor`, `Other`
- **Rate limit:** 5 attempts per IP per hour
- **Honeypot:** filled `website` field gets a fake success response
- **Duplicates:** `409 { "status": "duplicate" }`
- **Success:** `200 { "status": "success" }`
- **Validation errors:** `400 { "error": "..." }`
- **Rate limited:** `429 { "error": "..." }`
- **Storage:** in-memory only — data resets on serverless cold starts. No env vars or external database required.

## Restoring the Old App

The original Alfietz application is backed up at the `pre-coming-soon` git tag and `backup/pre-coming-soon` branch.

```bash
git checkout pre-coming-soon
# or
git checkout backup/pre-coming-soon
```

## License

See the `LICENSE` file in the project root.
