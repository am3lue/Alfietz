# Alfietz - Coming Soon Page

A minimal, polished "Coming Soon" page for Alfietz with an early-access signup.

## Project Structure

```
/              ← Entry point (static HTML)
package.json   ← Dependencies and scripts
vite.config.js ← Vite config
vercel.json    ← Vercel hosting config
README.md      ← This file
.env.example   ← Environment variables
api/signup.js  ← Minimal signup endpoint (Upstash Redis persistent storage)
public/        ← Static assets
src/           ← Source styles (tokens, base, animations, main)
```

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Run development server

```bash
npm run dev
```

The page will be available at `http://localhost:5173/`.

### 3. Build for production

```bash
npm run build
```

Output goes to `dist/`.

### 4. Deploy to Vercel

Push to GitHub and deploy, or use the Vercel CLI:

```bash
vercel
```

The Vercel configuration in `vercel.json` handles:
- Redirecting `/home` to `/`
- Catch-all route serving `index.html` for all other paths
- API route for `/api/signup`
- Cache headers for static assets and HTML

## Signup Endpoint

The `/api/signup` endpoint handles early-access signups using **Upstash Redis** for persistent storage:

- **Method**: `POST`
- **Body**: `{ "email": "user@example.com", "role": "Shopper" }`
- **Rate limit**: 5 submissions per hour per IP (stored in Redis with auto-expiry)
- **Validation**: Email format validation, role validation (Shopper/Designer/Tailor/Other)
- **Honeypot**: Rejects submissions with a filled `website` field; pretends success for bots
- **Duplicate handling**: Returns `409` with `{ status: "duplicate" }` if email already submitted
- **Storage**: Upstash Redis (REST API, persists across serverless invocations)

### Environment Variables

Set these in your Vercel project dashboard (Settings → Environment Variables):

| Variable | Description |
|----------|-------------|
| `UPSTASH_REDIS_REST_URL` | Your Upstash Redis REST API URL |
| `UPSTASH_REDIS_REST_TOKEN` | Your Upstash Redis REST API token |

See `.env.example` for variable names. No values are committed.

### Setting Up Upstash Redis

1. Go to https://upstash.com and create a Redis database
2. Copy the REST URL and REST token
3. Add them as environment variables in your Vercel project dashboard
4. Redeploy your project

### Signup Results

- `200` `{ status: "success" }` — signup successful
- `400` — missing or invalid email/role
- `409` `{ status: "duplicate" }` — email already submitted
- `429` — too many submissions (rate limited)
- `503` — storage not configured (set the environment variables)

## Restoring the Old App

The original Alfietz application is backed up at the `pre-coming-soon` git tag and `backup/pre-coming-soon` branch.

To restore:

```bash
# List the backup
git tag
# → pre-coming-soon

# Restore from tag
git checkout pre-coming-soon

# Or from branch
git checkout backup/pre-coming-soon
```

To push the backup to origin:

```bash
git push origin backup/pre-coming-soon pre-coming-soon
```

## License

See the `LICENSE` file in the project root.
