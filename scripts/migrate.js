/**
 * scripts/migrate.js
 * Versioned database migration runner for Alfietz.
 *
 * Tracks applied migrations in a `schema_migrations` table so each
 * migration runs only once. Safe to run repeatedly.
 *
 * Usage:
 *   TURSO_URL=... TURSO_AUTH_TOKEN=... node scripts/migrate.js
 *   # or with .env:
 *   node scripts/migrate.js
 *
 * SAFETY: Refuses to run against production Turso URLs unless
 * ALLOW_PRODUCTION_MIGRATE=1 is explicitly set.
 */

import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

dotenv.config({ path: path.resolve(projectRoot, '.env') });
dotenv.config({ path: path.resolve(projectRoot, '.env.local') });

const TURSO_URL = (process.env.TURSO_URL || process.env.VITE_TURSO_URL || 'file:local.db').trim();
const TURSO_TOKEN = (process.env.TURSO_AUTH_TOKEN || process.env.VITE_TURSO_AUTH_TOKEN || '').trim();

const needsToken = !TURSO_URL.startsWith('file:');

const isProduction = TURSO_URL.includes('turso.io') && !TURSO_URL.includes('localhost');
if (isProduction && process.env.ALLOW_PRODUCTION_MIGRATE !== '1') {
  console.error(
    '❌ Refusing to run migrations on a production Turso database.\n' +
    '   If you really intend to run this on production, set ALLOW_PRODUCTION_MIGRATE=1'
  );
  process.exit(1);
}

if (needsToken && !TURSO_TOKEN) {
  console.error('❌ ERROR: TURSO_AUTH_TOKEN is required for remote databases');
  process.exit(1);
}

const dbUrl = TURSO_URL.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');

async function execute(sql, args = []) {
  const typedArgs = args.map(a => {
    if (a == null) return { type: "null", value: null };
    if (typeof a === "number" || typeof a === "bigint") return { type: "integer", value: String(a) };
    return { type: "text", value: String(a) };
  });

  const response = await fetch(`https://${dbUrl}/v2/pipeline`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${TURSO_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: [{ type: 'execute', stmt: { sql, args: typedArgs } }]
    })
  });

  if (!response.ok) {
    throw new Error(`DB HTTP ${response.status}: ${await response.text()}`);
  }

  const data = await response.json();
  const result = data.results?.[0]?.response?.result;
  if (!result) {
    // libSQL returns errors at results[0].error, not results[0].response.error
    const err = data.results?.[0]?.error ?? data.results?.[0]?.response?.error;
    throw new Error(err?.message || 'Unknown database error');
  }

  return result;
}

// ---------------------------------------------------------------------------
// Migration definitions — add new migrations here in chronological order.
// Each migration has a unique id and an array of SQL statements.
// ---------------------------------------------------------------------------
const MIGRATIONS = [
  {
    id: '001_initial_schema',
    description: 'Create all core tables (users, products, orders, messages, etc.)',
    sql: [
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE,
        first_name TEXT,
        last_name TEXT,
        email TEXT UNIQUE,
        password TEXT,
        whatsapp TEXT,
        avatar TEXT,
        user_type TEXT DEFAULT 'buyer',
        needs TEXT,
        gives TEXT,
        theme TEXT DEFAULT 'dark',
        profile_views INTEGER DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, count INTEGER, expires_at INTEGER)`,
      `CREATE TABLE IF NOT EXISTS verification_codes (email TEXT PRIMARY KEY, code TEXT, expires_at INTEGER)`,
      `CREATE TABLE IF NOT EXISTS session_tokens (token TEXT PRIMARY KEY, user_id TEXT, expires_at INTEGER)`,
      `CREATE TABLE IF NOT EXISTS tailor_profiles (
        user_id TEXT PRIMARY KEY,
        quirk TEXT,
        case_study_title TEXT,
        case_study_quote TEXT,
        case_study_challenge TEXT,
        case_study_execution TEXT,
        case_study_result TEXT,
        case_study_image TEXT,
        services_json TEXT,
        contacts_json TEXT,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS login_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT,
        ip_address TEXT,
        user_agent TEXT,
        device_name TEXT,
        city TEXT,
        region TEXT,
        country TEXT,
        latitude TEXT,
        longitude TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, count INTEGER DEFAULT 0)`,
      `CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        price TEXT,
        description TEXT,
        material TEXT,
        image TEXT,
        category_id INTEGER,
        likes_count INTEGER DEFAULT 0,
        owner_id TEXT,
        status TEXT DEFAULT 'In Stock',
        variants_json TEXT,
        gallery_json TEXT,
        created_at DATETIME,
        FOREIGN KEY(category_id) REFERENCES categories(id),
        FOREIGN KEY(owner_id) REFERENCES users(id)
      )`,
      `CREATE TABLE IF NOT EXISTS favorites (user_id TEXT, product_id INTEGER, PRIMARY KEY (user_id, product_id))`,
      `CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, product_id INTEGER, user_id TEXT, rating INTEGER, text TEXT, image TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS app_reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, rating INTEGER, text TEXT, image TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, message TEXT, is_unread BOOLEAN DEFAULT 1, type TEXT, target_id TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, message TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, sender_id TEXT, receiver_id TEXT, content TEXT, is_read BOOLEAN DEFAULT 0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, item_name TEXT, customer_id TEXT, tailor_id TEXT, price TEXT, status TEXT DEFAULT 'Pending', size TEXT, color TEXT, notes TEXT, image TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS negotiations (id TEXT PRIMARY KEY, item_name TEXT, customer_id TEXT, tailor_id TEXT, proposed_price TEXT, status TEXT DEFAULT 'Awaiting Reply', size TEXT, color TEXT, notes TEXT, image TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
    ],
  },
  {
    id: '002_add_user_location_columns',
    description: 'Add location tracking columns to users table',
    sql: [
      `ALTER TABLE users ADD COLUMN is_verified BOOLEAN DEFAULT 0`,
      `ALTER TABLE users ADD COLUMN last_city TEXT`,
      `ALTER TABLE users ADD COLUMN last_country TEXT`,
      `ALTER TABLE users ADD COLUMN last_lat TEXT`,
      `ALTER TABLE users ADD COLUMN last_long TEXT`,
      `ALTER TABLE users ADD COLUMN profile_views INTEGER DEFAULT 0`,
    ],
  },
  {
    id: '003_add_review_and_notification_columns',
    description: 'Add image column to reviews, type/target_id to notifications',
    sql: [
      `ALTER TABLE reviews ADD COLUMN image TEXT`,
      `ALTER TABLE notifications ADD COLUMN type TEXT`,
      `ALTER TABLE notifications ADD COLUMN target_id TEXT`,
    ],
  },
  {
    id: '004_studio_projects',
    description: 'Create studio_projects table for multi-project designer portfolios',
    sql: [
      `CREATE TABLE IF NOT EXISTS studio_projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        designer_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        story TEXT,
        materials TEXT,
        price_range TEXT,
        status TEXT DEFAULT 'draft',
        featured_image TEXT,
        gallery_json TEXT,
        tags_json TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(designer_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS idx_studio_projects_designer ON studio_projects(designer_id)`,
      `CREATE INDEX IF NOT EXISTS idx_studio_projects_status ON studio_projects(status)`,
    ],
  },
  {
    id: '005_product_tags',
    description: 'Add style/material/occasion/color tags to products',
    sql: [
      `ALTER TABLE products ADD COLUMN tags_json TEXT`,
      `CREATE TABLE IF NOT EXISTS product_tags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        tag TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'style',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(product_id, tag),
        FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS idx_products_tags_json ON products(tags_json)`,
      `CREATE INDEX IF NOT EXISTS idx_product_tags_product ON product_tags(product_id)`,
      `CREATE INDEX IF NOT EXISTS idx_product_tags_tag ON product_tags(tag)`,
      `CREATE INDEX IF NOT EXISTS idx_product_tags_category ON product_tags(category)`,
    ],
  },
  {
    id: '006_product_variants',
    description: 'Add variants_json column to products for Try Room variant matrix',
    sql: [
      `ALTER TABLE products ADD COLUMN variants_json TEXT`,
    ],
  },
];

async function main() {
  console.log(`🗄 Running Alfietz database migrations...\n   Target: ${TURSO_URL.startsWith('file:') ? 'local SQLite' : TURSO_URL}\n`);

  // Ensure the schema_migrations tracking table exists
  await execute(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Get already-applied migration IDs
  const appliedRes = await execute("SELECT id FROM schema_migrations");
  const appliedIds = new Set(appliedRes.rows.map(r => r[0]));

  let applied = 0;
  let skipped = 0;
  let failed = 0;

  for (const migration of MIGRATIONS) {
    if (appliedIds.has(migration.id)) {
      console.log(`  ⏭ ${migration.id} — already applied`);
      skipped++;
      continue;
    }

    console.log(`  → ${migration.id}: ${migration.description}`);
    let migrationFailed = false;

    for (const sql of migration.sql) {
      const label = sql.trim().substring(0, 60);
      try {
        await execute(sql);
        console.log(`    ✓ ${label}...`);
      } catch (e) {
        const msg = e.message.toLowerCase();
        if (msg.includes('duplicate column') || msg.includes('already exists')) {
          console.log(`    ⚠ ${label}... (already exists, skipping)`);
        } else {
          console.error(`    ✗ ${label}...`);
          console.error(`       ${e.message}`);
          migrationFailed = true;
          failed++;
        }
      }
    }

    if (migrationFailed) {
      console.error(`  ✗ ${migration.id} had errors — not recorded as applied`);
      continue;
    }

    try {
      await execute("INSERT INTO schema_migrations (id) VALUES (?)", [migration.id]);
      console.log(`  ✓ ${migration.id} applied and recorded`);
      applied++;
    } catch (e) {
      const msg = e.message.toLowerCase();
      if (msg.includes('unique constraint') || msg.includes('already exists') || msg.includes('duplicate')) {
        console.log(`  ⏭ ${migration.id} — already recorded, skipping`);
        skipped++;
      } else {
        throw e;
      }
    }
  }

  console.log(`\n✅ Migration complete: ${applied} applied, ${skipped} skipped, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch(e => {
  console.error('❌ Migration failed:', e.message);
  process.exit(1);
});
