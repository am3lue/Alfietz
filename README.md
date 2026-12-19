# Alfietz - Coming Soon Page

A minimal, polished "Coming Soon" page for Alfietz with an early-access signup form.

## Project Structure

```
/              ← Entry point (static HTML)
package.json   ← Dependencies and scripts
vite.config.js ← Vite config
vercel.json    ← Vercel hosting config
README.md      ← This file
.env.example   ← Environment variables
api/signup.js  ← Minimal signup endpoint
public/        ← Static assets
src/           ← Source files (Vue 3 components)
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
- Redirecting all paths to `/` (except API, assets, favicon, manifest, robots.txt, sitemap)
- Prerendering the homepage
- Cache headers for static assets and HTML
- API route for `/api/signup`

## Signup Endpoint

The `/api/signup` endpoint handles early-access signups:

- **Method**: `POST`
- **Body**: `{ "email": "user@example.com", "role": "shopper" }`
- **Rate limit**: 5 submissions per hour per IP
- **Validation**: Email format validation, role validation (shopper/designer/tailor/other)
- **Duplicate handling**: Returns `409` with `{ status: "duplicate" }` if email already submitted
- **Storage**: JSON file at the path specified by `SIGNUP_STORAGE_PATH` env var (defaults to `signups.json` in project root)

### Environment Variables

See `.env.example` for variable names. The only required variable is:

- `SIGNUP_STORAGE_PATH` — path to the JSON file for storing signups

### Signup Results

- `200` `{ status: "success" }` — signup successful
- `400` — missing or invalid email/role
- `409` `{ status: "duplicate" }` — email already submitted
- `429` — too many submissions (rate limited)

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

To push the backup to origin (if needed):

```bash
git push origin backup/pre-coming-soon pre-coming-soon
```

## License

See the `LICENSE` file in the project root.