import Hashids from 'hashids';

const hashids = new Hashids('alfietz-product-hash', 4);
const decodeId = (hash) => { const d = hashids.decode(String(hash)); return d.length > 0 ? d[0] : null; }

// Environment checks
const isComingSoonMode = process.env.COMING_SOON_MODE === 'true';
const bypassKey = process.env.COMING_SOON_BYPASS_KEY || '';

// Parse cookies from request
function getCookie(name) {
  const cookieHeader = typeof document !== 'undefined' ? document.cookie : '';
  const cookies = cookieHeader.split(';');
  for (const cookie of cookies) {
    const [cname, cvalue] = cookie.trim().split('=');
    if (cname === name) return cvalue;
  }
  return '';
}

// Set bypass cookie (called from the Vue app)
function setBypassCookie(key) {
  if (key === bypassKey) {
    document.cookie = `coming_soon_bypass=${key}; path=/; max-age=86400; SameSite=Lax`;
  }
}

// Clear bypass cookie
function clearBypassCookie() {
  document.cookie = `coming_soon_bypass=; path=/; max-age=0; SameSite=Lax`;
}

export default async function middleware(req) {
  const url = new URL(req.url);
  const pathname = url.pathname;

  // If not in coming-soon mode, let everything through
  if (!isComingSoonMode) {
    return new Response(null, { headers: { 'x-middleware-next': '1' } });
  }

  // Check for bypass cookie (server-side we can't use document, but client-side the middleware
  // will be called on each request. For initial load, the Vue app sets the cookie.)
  // Actually, on Vercel edge, we need to parse cookies from the request header
  let reqCookie = req.headers.get('cookie') || '';
  let hasBypass = false;
  const cookies = reqCookie.split(';');
  for (const cookie of cookies) {
    const [cname, cvalue] = cookie.trim().split('=');
    if (cname === 'coming_soon_bypass' && cvalue === bypassKey) {
      hasBypass = true;
      break;
    }
  }

  // If bypass is active, allow access
  if (hasBypass) {
    return new Response(null, { headers: { 'x-middleware-next': '1' } });
  }

  // --- LOCKDOWN MODE ---

  // Paths that must remain accessible even in lockdown
  const allowedPaths = [
    '/',                                          // Home / coming-soon page
    '/api/db',                                    // API endpoint
    '/favicon.ico',                               // Favicon
    '/manifest.json',                             // Web app manifest
    '/robots.txt',                                // Robots.txt
    '/sitemap.xml',                               // Sitemap
    '/assets/',                                   // Static assets
    '/public/',                                   // Public directory
    '/sw.js',                                     // Service worker
    '/@vite/',                                    // Vite internals
    '/node_modules/',                             // Node modules
    '/coming-soon',                               // Explicit coming-soon route
  ];

  // Check if the path is in the allowed list (exact match or prefix match)
  const isAllowedPath = allowedPaths.some(allowed => {
    if (pathname === allowed) return true;
    if (allowed.endsWith('/*')) {
      const prefix = allowed.slice(0, -1);
      return pathname.startsWith(prefix);
    }
    return false;
  });

  if (isAllowedPath) {
    // For /api/db, only allow POST method; redirect others to /
    if (pathname === '/api/db' && req.method !== 'POST') {
      return new Response(null, {
        status: 301,
        headers: {
          'Location': '/',
          'x-middleware-next': '1'
        }
      });
    }
    return new Response(null, { headers: { 'x-middleware-next': '1' } });
  }

  // Redirect all other paths to the home route ("/") with 301
  return new Response(null, {
    status: 301,
    headers: {
      'Location': '/',
      'x-middleware-next': '1'
    }
  });
}