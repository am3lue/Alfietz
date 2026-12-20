# Alfietz - Coming Soon Page

A polished "Coming Soon" page for Alfietz with an early-access signup.

## Project Structure

```
index.html              ← Page markup
src/main.js             ← Tabs, app preview, signup form
src/styles/tokens.css   ← Design tokens
src/styles/base.css     ← Reset, typography, utilities
src/styles/main.css     ← Sections and components
api/signup.js           ← Signup endpoint (Turso/libSQL persistent storage)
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
- **Rate limit:** 5 attempts per IP per hour (in-memory, per serverless instance)
- **Honeypot:** filled `website` field gets a fake success response
- **Duplicates:** `409 { "status": "duplicate" }` — already signed up as `new`
- **Success:** `200 { "status": "success" }`
- **Validation errors:** `400 { "error": "..." }`
- **Rate limited:** `429 { "error": "..." }`
- **Unavailable:** `503 { "error": "..." }` if the database is unreachable or not configured
- **Storage:** one Turso (libSQL) table, created automatically on first request:
  - `emails` — `email` (primary key, lowercase), `status` (`old` or `new`)
  - Imported emails start as `old`; signups from the Coming Soon page are `new`.
  - If an `old` email signs up again, it is promoted to `new` and returns success.
  - Only emails and their status are stored; roles are validated but not saved.

### Database Setup

Create a Turso database, then set these environment variables in Vercel (Production/Preview/Development as needed):

| Variable | Value |
| --- | --- |
| `TURSO_URL` | Database URL (`libsql://...` or `https://...`); `TURSO_DATABASE_URL` is also accepted |
| `TURSO_AUTH_TOKEN` | Turso database auth token |

No migrations are required — the API creates the `emails` table on first use. To view emails:

```sql
SELECT email, status
FROM emails
ORDER BY status, email;
```

## Restoring the Old App

The original Alfietz application is backed up at the `pre-coming-soon` git tag and `backup/pre-coming-soon` branch.

```bash
git checkout pre-coming-soon
# or
git checkout backup/pre-coming-soon
```

## License

See the `LICENSE` file in the project root.
