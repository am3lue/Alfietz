# Alfietz - African Heritage Designer Platform

> **Heritage is the feeling clients come for. The designer platform is what makes it work.**
>
> **One-line pitch:** Alfietz is where African designers build a portfolio that carries their name, and where clients try a design before it is made.
>
> **Tagline:** "Where African design gets its name" · "Discover designers. Try their work on. Make it yours."

## 🚀 Overview

Alfietz is a Vue 3 + Vite designer platform connecting clients with African designers and tailors. Designers claim their Studio (portfolio), clients discover through the Thread (similar-designs scroll), try designs in the Try Room, and save to My Home (personalization space).

## 👥 Two Doors at Sign-Up

- **"I'm a designer: claim my Studio"** — designers build a portfolio, add case studies, set services
- **"I'm looking: make me at home"** — clients discover designs, save boards, track measurements

## 📖 Developer Documentation

Start with **[Developer Guide & Handover Document](docs/DEVELOPER_GUIDE.md)** for architecture, state management, and the secure database proxy system.

## ✨ Core Features

- **Designer Studio** — public portfolio pages per designer (`@name`) with case studies, services, and book-me button
- **Thread** — "designs like yours" scroll ranked by shared tags, likes, recency
- **Try Room** — client try-out: fabric, color, size preview on product image
- **My Home** — client personalization: saved designs, mood boards, style profile, measurements
- **Secure Architecture** — Vercel Serverless Functions proxy all database connections to Turso; API keys never exposed to client
- **Real-time Chat** — Socket.IO with verified session authentication
- **Reviews** — customer photo reviews with designer trust signals

## 🛠️ Setup & Run

### 1. Install dependencies
```bash
npm install
```

### 2. Environment variables
Create a `.env` file in the root directory (see `.env.example` for all keys):
```env
TURSO_URL=libsql://your-database-url.turso.io
TURSO_AUTH_TOKEN=your-auth-token
RESEND_API_KEY=your-resend-api-key
VITE_API_URL=http://localhost:5173/api/db
VITE_SOCKET_URL=http://localhost:5173/api/socket
```

### 3. Initialize database schema
Run once before deploying (safe, no data loss):
```bash
npm run db:init
```

### 4. Run versioned migrations
```bash
npm run db:migrate
```

### 5. Run the development server
```bash
npm run dev
```

*Note: To test serverless functions locally, use the Vercel CLI (`vercel dev`).*

## 🧪 Testing

```bash
npm test
```

Authorization tests verify cross-account data isolation. CI runs build + test on every push via GitHub Actions.

## 📁 File Structure

```
alfietz/
├── api/
│   ├── db.js              # ✅ Thin router — dispatches to action modules
│   ├── socket.js          # ✅ Socket.IO with verified session auth
│   ├── lib/
│   │   ├── auth.js        # Dual-layer auth (Tausi + custom fallback)
│   │   ├── rateLimit.js   # Rate limiting (Upstash Redis + Turso fallback)
│   │   ├── db.js          # Shared Turso HTTP client
│   │   └── events.js      # Optional Redis pub/sub
│   └── actions/
│       ├── auth.js        # Login, signup, password reset
│       ├── products.js    # CRUD, stock, views, similar products
│       ├── orders.js      # Create, status, list orders
│       ├── chat.js        # Messages, chats, mark read
│       ├── negotiations.js# Create, status, list negotiations
│       ├── users.js       # Profile, tailor details, role
│       ├── notifications.js
│       └── reviews.js     # Write, submit, list reviews
├── scripts/
│   ├── init-db.js         # Schema initialization (production-guarded)
│   ├── migrate.js         # Versioned migrations
│   └── archive/           # One-off migration scripts (already run)
├── src/
│   ├── App.vue
│   ├── db/client.js       # Secure proxy client for API calls
│   ├── composables/useSocket.js  # Socket client with token auth
│   └── components/
├── tests/
│   └── auth.test.js       # Authorization test suite
├── .github/
│   └── workflows/ci.yml   # Build + test on every push
├── .env.example           # All required environment keys
└── package.json
```

## 🔒 Security

- **API Protection**: Frontend never connects directly to Turso. All queries handled by `/api/db`.
- **Authentication**: Dual-layer session validation — Tausi (optional, OAuth) with custom Turso `session_tokens` fallback.
- **Authorization**: All writes use session-verified `currentUserId`, never browser-trusted IDs. Ownership enforced in SQL (`WHERE owner_id = ?`, `WHERE tailor_id = ?`).
- **Socket**: Only verified session token holders can join their user room.
- **Passwords**: Hashed using `bcryptjs`.
- **Rate limiting**: Per-IP and per-action via Upstash Redis with Turso fallback.

---

*Built with pride for African design.* 🌍
