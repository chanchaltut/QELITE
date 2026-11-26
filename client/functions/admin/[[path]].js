// Cloudflare Pages Function: every /admin URL gets the plain app shell (dist/200.html,
// written by scripts/prerender.mjs), and the browser app shows the admin panel. Other
// unknown URLs get dist/404.html with a real 404 status.
export async function onRequest({ request, env }) {
  const shell = await env.ASSETS.fetch(new URL('/200', request.url));
  const res = new Response(shell.body, { status: 200, headers: shell.headers });
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
