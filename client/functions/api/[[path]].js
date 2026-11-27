// Cloudflare Pages Function: forwards /api/* on www.qelite.in to the API on Render, so the
// admin session cookie stays first-party (same site as the admin panel).
//
// Cloudflare Pages settings → Variables and Secrets:
//   API_ORIGIN    the Render service address, e.g. https://qelite-api.onrender.com
//   PROXY_SECRET  the same value as PROXY_SECRET on Render. It lets the API trust the
//                 visitor IP sent below, so rate limits apply per visitor and not to
//                 Cloudflare as a whole.

const DROP = [
  'host', 'cf-connecting-ip', 'cf-connecting-ipv6', 'cf-ipcountry', 'cf-ray', 'cf-visitor', 'cf-worker', 'cdn-loop',
  'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-real-ip', 'x-qe-client-ip', 'x-qe-proxy-key',
];

const json = (status, error) =>
  new Response(JSON.stringify({ ok: false, error }), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export async function onRequest({ request, env }) {
  const origin = String(env.API_ORIGIN || '').trim().replace(/\/+$/, '');
  if (!origin) return json(503, 'The website is not connected to its API yet (API_ORIGIN is not set for the live site).');
  if (!/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(`${origin}/`)) {
    return json(503, `API_ORIGIN must be the full Render address starting with https:// (it is set to "${origin.slice(0, 80)}").`);
  }

  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  DROP.forEach((h) => headers.delete(h));
  const ip = request.headers.get('cf-connecting-ip');
  if (ip) headers.set('x-qe-client-ip', ip);
  if (env.PROXY_SECRET) headers.set('x-qe-proxy-key', env.PROXY_SECRET);
  headers.set('x-forwarded-host', url.host);
  headers.set('x-forwarded-proto', 'https');

  // Buffered so the request can be sent again while Render wakes up (API bodies are at most ~10 MB)
  const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
  const target = `${origin}${url.pathname}${url.search}`;
  const deadline = Date.now() + WAKE_WAIT_MS;

  for (let attempt = 0; ; attempt += 1) {
    let res;
    try {
      res = await fetch(target, { method: request.method, headers, body, redirect: 'manual' });
    } catch {
      res = null;
    }
    // Render's free plan sleeps when idle. While it starts, Render's own edge answers 502/503/504
    // with a non-JSON page, which means the API never saw the request, so sending it again is safe.
    // Errors from the API itself are always JSON and pass straight through.
    const waking = !res || (WAKE_STATUSES.has(res.status) && !String(res.headers.get('content-type')).includes('json'));
    if (!waking) return new Response(res.body, res); // status, body and headers (incl. Set-Cookie) unchanged
    if (Date.now() + RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)] > deadline) break;
    await new Promise((r) => setTimeout(r, RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)]));
  }
  return json(503, 'The server is waking up after a quiet spell. Please wait a minute and try again.');
}

const WAKE_STATUSES = new Set([502, 503, 504]);
const WAKE_WAIT_MS = 50000; // the admin panel gives up after 60 s
const RETRY_MS = [1500, 3000, 5000];
