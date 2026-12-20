# Alfietz - Coming Soon Page

A minimal, polished "Coming Soon" page for Alfietz with an early-access signup.

## Project Structure

```
/              ← Entry point (static HTML)
package.json   ← Dependencies and scripts
vite.config.js ← Vite config
vercel.json    ← Vercel hosting config
README.md      ← This file
.env.example   ← Environment variables (none required)
api/signup.js  ← Minimal signup endpoint (in-memory, zero external services)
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

## Signup Endpoint

The `/api/signup` endpoint handles early-access signups with **zero external services**:

- **Method**: `POST`
- **Body**: `{ "email": "user@example.com", "role": "Shopper" }`
- **Rate limit**: 5 submissions per hour per IP (in-memory)
- **Validation**: Email format validation, role validation (Shopper/Designer/Tailor/Other)
- **Honeypot**: Rejects submissions with a filled `website` field; pretends success for bots
- **Duplicate handling**: Returns `409` with `{ status: "duplicate" }` if email already submitted
- **Storage**: In-memory (data resets on serverless cold starts — no databases, no env vars)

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

To push the backup to origin:

```bash
git push origin backup/pre-coming-soon pre-coming-soon
```

## License

See the `LICENSE` file in the project root.
