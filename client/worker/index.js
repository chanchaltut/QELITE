// Cloudflare Worker entry (the site is deployed as a Worker with static assets; see
// wrangler.jsonc). Built pages and files in dist/ are served directly by Cloudflare.
// Only these paths run code, reusing the same handlers as a Pages deployment would:
//   /api/*   → forwarded to the API on Render  (functions/api/[[path]].js)
//   /admin*  → the admin panel's app shell      (functions/admin/[[path]].js)
import { onRequest as api } from '../functions/api/[[path]].js';
import { onRequest as admin } from '../functions/admin/[[path]].js';

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api' || pathname.startsWith('/api/')) return api({ request, env, ctx });
    if (pathname === '/admin' || pathname.startsWith('/admin/')) return admin({ request, env, ctx });
    return env.ASSETS.fetch(request);
  },
};
