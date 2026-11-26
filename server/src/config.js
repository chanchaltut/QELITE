// Environment configuration. Required values stop the server at start-up
// with a clear message, rather than failing later in a request.

const env = process.env;

const missing = ['MONGODB_URI', 'JWT_SECRET'].filter((k) => !env[k]);
if (missing.length) {
  console.error(`[config] Missing environment variables: ${missing.join(', ')}. See server/.env.example.`);
  process.exit(1);
}
if (env.JWT_SECRET.length < 32) {
  console.error('[config] JWT_SECRET must be at least 32 characters long.');
  process.exit(1);
}

// cloudinary://<api_key>:<api_secret>@<cloud_name>  (Cloudinary dashboard → "API environment variable")
function parseCloudinary(url) {
  const m = /^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/.exec((url || '').trim());
  return m ? { apiKey: m[1], apiSecret: m[2], cloudName: m[3] } : null;
}

const list = (v) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);

export const config = {
  production: env.NODE_ENV === 'production',
  port: Number(env.PORT) || 4000,
  mongoUri: env.MONGODB_URI,
  jwtSecret: env.JWT_SECRET,
  siteUrl: (env.SITE_URL || 'https://www.qelite.in').replace(/\/$/, ''),
  // Extra origins allowed to post forms directly (only needed when VITE_API_URL is used)
  allowedOrigins: list(env.ALLOWED_ORIGINS),
  admin: {
    email: (env.ADMIN_EMAIL || '').trim().toLowerCase(),
    password: env.ADMIN_PASSWORD || '',
    resetPassword: env.RESET_ADMIN_PASSWORD || '',
  },
  cloudinary: parseCloudinary(env.CLOUDINARY_URL),
  email: {
    resendKey: env.RESEND_API_KEY || '',
    from: env.EMAIL_FROM || 'QELITE Website <onboarding@resend.dev>',
  },
  // Cloudflare deploy hook (Worker → Settings → Builds → Deploy hooks). VERCEL_DEPLOY_HOOK_URL
  // is still read so an older setup keeps working.
  deployHookUrl: env.DEPLOY_HOOK_URL || env.VERCEL_DEPLOY_HOOK_URL || '',
  // Shared with the Cloudflare Pages /api forwarding: proves that the visitor IP it sends
  // is genuine, so rate limits apply per visitor.
  proxySecret: env.PROXY_SECRET || '',
  // IndexNow key; the website serves it at /<key>.txt (client/public). Set INDEXNOW_KEY=off to disable.
  indexNowKey: env.INDEXNOW_KEY ?? '3ffb6c319ed601316a4e8458050ed836',
};

const HOOK_RE = /^https:\/\/(api\.cloudflare\.com\/client\/v4\/(pages\/webhooks|workers\/builds)\/deploy_hooks\/|api\.vercel\.com\/v1\/integrations\/deploy\/)/;
if (config.deployHookUrl && !HOOK_RE.test(config.deployHookUrl)) {
  console.warn('[config] DEPLOY_HOOK_URL does not look like a Cloudflare deploy hook (https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/...).');
}
if (config.production && !config.deployHookUrl) {
  console.warn('[config] DEPLOY_HOOK_URL is not set — publishing from the admin panel will NOT update the website.');
}
if (config.production && !config.proxySecret) {
  console.warn('[config] PROXY_SECRET is not set — behind Cloudflare, every visitor shares one rate limit.');
}

if (env.CLOUDINARY_URL && !config.cloudinary) {
  console.warn('[config] CLOUDINARY_URL is not in the form cloudinary://key:secret@cloud — uploads are disabled.');
}
