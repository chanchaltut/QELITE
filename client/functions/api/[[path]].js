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

  const hasBody = !['GET', 'HEAD'].includes(request.method);
  try {
    const res = await fetch(`${origin}${url.pathname}${url.search}`, {
      method: request.method,
      headers,
      body: hasBody ? request.body : undefined,
      redirect: 'manual',
    });
    // Status, body and headers (including Set-Cookie) pass through unchanged
    return new Response(res.body, res);
  } catch {
    // Render's free plan sleeps when idle; the first request after a pause can fail or be slow
    return json(502, 'The server is waking up. Please try again in a minute.');
  }
}
