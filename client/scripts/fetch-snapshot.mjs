// Pulls the latest published content from the website API into the build.
// Runs before every build (see "prebuild" in package.json).
//
//   CONTENT_API_URL not set  → the site uses the built-in defaults in src/data
//                              (on Cloudflare Pages, API_ORIGIN — the same setting the
//                              /api forwarding uses — is used instead)
//   CONTENT_API_URL=builtin  → built-in defaults, even on Cloudflare Pages. Use this for
//                              the first deploys, before the API exists on Render.
//   API returns a snapshot   → validated, then written to src/generated/snapshot.js
//   API unreachable/invalid  → the build FAILS on purpose, so Cloudflare keeps the
//                              previous version live instead of shipping stale content
//
// --soft (used by `npm run dev`) never fails; it falls back to the defaults.
import fs from 'node:fs';
import { validateSnapshot } from '../../shared/schema.js';

// On the host the production API is the default, so a missing CONTENT_API_URL can
// never quietly replace the published content with the built-in defaults.
// CF_PAGES: Cloudflare Pages build · WORKERS_CI: Cloudflare Workers build
const ON_HOST = Boolean(process.env.CF_PAGES || process.env.WORKERS_CI);
// The Render address: a build variable if set, otherwise "vars.API_ORIGIN" in wrangler.jsonc
function wranglerApiOrigin() {
  try {
    const text = fs.readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
    const json = JSON.parse(text.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n'));
    return json?.vars?.API_ORIGIN || '';
  } catch {
    return '';
  }
}
const PRODUCTION_API = (process.env.API_ORIGIN || wranglerApiOrigin()).trim();
const SETTING = (process.env.CONTENT_API_URL || '').trim();
const BUILTIN = /^(builtin|built-in|off|none)$/i.test(SETTING);
if (ON_HOST && !BUILTIN && !SETTING && !PRODUCTION_API) {
  throw new Error('[content] Set API_ORIGIN (the Render address) in Cloudflare → your Worker → Settings → Builds → Build variables and secrets, or CONTENT_API_URL=builtin there until the API exists.');
}
const API = BUILTIN ? '' : (SETTING || (ON_HOST ? PRODUCTION_API : '')).replace(/\/$/, '');
const soft = process.argv.includes('--soft');
const OUT = new URL('../src/generated/snapshot.js', import.meta.url);
const VERSION = new URL('../public/content-version.json', import.meta.url);
const HEADER = '// Written by scripts/fetch-snapshot.mjs before each build. null = use the defaults in src/data.\n';

fs.mkdirSync(new URL('../src/generated/', import.meta.url), { recursive: true });

function write(snapshot) {
  fs.writeFileSync(OUT, `${HEADER}export default ${JSON.stringify(snapshot)};\n`);
  const version = snapshot ? { id: snapshot.id, publishedAt: snapshot.publishedAt } : { id: null };
  fs.writeFileSync(VERSION, `${JSON.stringify(version)}\n`);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchSnapshot() {
  // Retries cover a sleeping API (free hosting tiers can take up to a minute to wake)
  let lastError;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(`${API}/api/public/snapshot`, { signal: AbortSignal.timeout(45000) });
      const text = await res.text();
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        // Not our API at all (e.g. Render's plain "Not Found" for a service that doesn't exist)
        throw new Error(`${API} did not answer like the QELITE API (HTTP ${res.status}: ${text.trim().slice(0, 60) || 'empty response'})`);
      }
      if (res.status === 404 && body?.reason === 'unpublished') return null;
      if (!res.ok || !body?.ok) throw new Error(`API responded ${res.status}`);
      return body.snapshot;
    } catch (err) {
      lastError = err;
      console.warn(`[content] attempt ${attempt} failed: ${err.message}`);
      if (attempt < 5) await wait(attempt * 5000);
    }
  }
  throw lastError;
}

async function main() {
  if (!API) {
    write(null);
    console.log(BUILTIN ? '[content] CONTENT_API_URL=builtin — using built-in content' : '[content] CONTENT_API_URL not set — using built-in content');
    return;
  }
  try {
    const snapshot = await fetchSnapshot();
    if (!snapshot) {
      write(null);
      console.log('[content] nothing published yet — using built-in content');
      return;
    }
    const errors = validateSnapshot(snapshot.content);
    if (errors.length) {
      errors.slice(0, 20).forEach((e) => console.error(`[content] ${e.path}: ${e.message}`));
      throw new Error(`published content has ${errors.length} problem(s)`);
    }
    write(snapshot);
    console.log(`[content] using published content ${snapshot.id} (${snapshot.publishedAt})`);
  } catch (err) {
    if (soft) {
      if (!fs.existsSync(OUT)) write(null);
      console.warn(`[content] ${err.message} — continuing with existing content (dev)`);
      return;
    }
    console.error(`[content] ${err.message}. Build stopped so the current live site stays as it is.`);
    console.error(
      `[content] Check that the API is deployed and ${API}/api/health shows {"ok":true}. ` +
        'If the Render service has a different address, update API_ORIGIN in Cloudflare (Settings → Builds → Build variables, and Settings → Variables and secrets). ' +
        'Until the API exists, set CONTENT_API_URL=builtin there to build with the built-in content.'
    );
    process.exit(1);
  }
}

main();
