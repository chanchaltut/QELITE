# Go-live setup — about 30 minutes

The code is complete. These steps create the accounts and connect them. Do them in this order. Each step says exactly what to copy where.

You need: the GitHub repo (pushed), a Cloudflare account, the `qelite.in` domain, and an email address for the admin login.

---

## 1. MongoDB Atlas — database (free)

1. Sign up at **mongodb.com/atlas**. Create a **free M0** cluster. Choose provider **AWS**, region **Mumbai (ap-south-1)** or **Singapore**.
2. **Database Access** → *Add New Database User* → username `qelite-api`, click *Autogenerate Secure Password* and **copy it**.
3. **Network Access** → *Add IP Address* → **Allow access from anywhere** (`0.0.0.0/0`). This is required because Render's free servers don't have fixed IPs.
4. **Database** → *Connect* → *Drivers* → copy the connection string. It looks like:
   ```
   mongodb+srv://qelite-api:<db_password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority
   ```
   Replace `<db_password>` with the password from step 2. Then add the database name **`qelite`** right after `.net/`:
   ```
   mongodb+srv://qelite-api:PASSWORD@cluster0.abcde.mongodb.net/qelite?retryWrites=true&w=majority
   ```
   This is your **MONGODB_URI**.

### Moving from an existing database
To move everything (content, users, certificates with their PDFs, inbox) from an old cluster, run from the repo root, with both addresses including `/qelite`:

```bash
npm install --prefix server
SOURCE_URI="<old connection string>" TARGET_URI="<new connection string>" npm run copy-db --prefix server -- --dry-run
SOURCE_URI="<old connection string>" TARGET_URI="<new connection string>" npm run copy-db --prefix server
```
Do it before the new API starts, or add `--replace` (the new API fills an empty database with default content on its first start). The script also lists images that still sit on an old Cloudinary account.

## 2. Cloudinary — website image uploads (free, optional)

Only needed for uploading images for the website (logo, signature, seals, photos). Certificate PDFs are stored in MongoDB and do not need Cloudinary. Without it, you can paste image links instead.


1. Sign up at **cloudinary.com**.
2. Dashboard → **API Keys** (or *Programmable Media → Dashboard*) → copy the **API environment variable**. It looks like `cloudinary://123456789:abcDEF...@your-cloud-name`. This is your **CLOUDINARY_URL**. Copy it without the `CLOUDINARY_URL=` prefix.

## 3. Render — the API server

1. Sign up at **render.com** with GitHub.
2. **New → Web Service** → select this repository, with these settings (or use **New → Blueprint**, which reads them from `render.yaml`):
   | Setting | Value |
   |---|---|
   | Root Directory | leave blank (the API needs the `shared` folder, and Render hides anything outside the root directory) |
   | Build Command | `npm ci --prefix server` |
   | Start Command | `npm start --prefix server` |
   | Health Check Path | `/api/health` |
3. **Environment** — add:
   | Key | Value |
   |---|---|
   | `MONGODB_URI` | from step 1 |
   | `JWT_SECRET` | press *Generate*, or 40+ random letters and digits |
   | `ADMIN_EMAIL` | the email you'll sign in with |
   | `ADMIN_PASSWORD` | a strong password (10+ characters). You can change it later in the admin panel. |
   | `CLOUDINARY_URL` | from step 2 |
   | `NODE_ENV` | `production` |
   | `NODE_VERSION` | `22` |
   | `SITE_URL` | `https://www.qelite.in` |
   | `PROXY_SECRET` | press *Generate* (the Blueprint does this for you). You'll copy it into Cloudflare in step 4. |
4. Deploy. The first deploy takes 2–4 minutes.
5. Open **`https://qelite-api.onrender.com/api/health`**. It should show `{"ok":true,"db":"connected"}`.
   - If the service URL is different (shown at the top of the service page), use that URL everywhere below. No code change is needed: the address only goes into `API_ORIGIN` in step 4.
   - If health shows an error, open the service's **Logs**. They say exactly which setting is wrong.

On its first start, the API copies all current website content into the database and creates your admin account.

## 4. Cloudflare — the website (a Worker with static assets)

1. **dash.cloudflare.com → Workers & Pages → Create → Import a repository** → pick the repository. The Worker must be named **`qelite`**, the same as `name` in `client/wrangler.jsonc`.
2. **Settings → Builds → Build configuration:**
   | Setting | Value |
   |---|---|
   | Build command | `npm run build` |
   | Deploy command | `npx wrangler deploy` |
   | Root directory | `client` |
   | Production branch | `main` |
3. **The Render address** is in `client/wrangler.jsonc` (`vars.API_ORIGIN`), so every build and deploy already knows it. If the Render service ever moves, change it there and push. Optionally add `NODE_VERSION` = `22` under **Settings → Builds → Build variables and secrets**.
   - **Deploying the website before the API?** Add `CONTENT_API_URL` = `builtin` there. Remove it once step 3 is done.
4. **`PROXY_SECRET`** (the same value as on Render) must be a **runtime Secret** of the Worker. If the dashboard says *"Variables cannot be added to a Worker that only has static assets"*, set it from a terminal signed in to the client's Cloudflare account:
   ```bash
   cd client
   npx wrangler login
   npx wrangler secret put PROXY_SECRET     # paste the value from Render
   ```
   Check: `https://www.qelite.in/api/health` must show `"proxy":"trusted"`. `no-secret-sent` means the Worker doesn't have it; `secret-mismatch` means the two values differ.
5. **Deployments → Retry / New deployment** (or push a commit). The build takes 2–3 minutes.
6. **Settings → Builds → Deploy hooks** → name `admin-publish`, branch `main` → copy the URL. In **Render → Environment** add **`DEPLOY_HOOK_URL`** = that URL → *Save changes*.
7. **Settings → Domains & Routes → Add → Custom domain** → add `www.qelite.in`, then `qelite.in`.
   - The domain must be on the same Cloudflare account first: add `qelite.in` (**Add a domain**, Free plan) and change the nameservers at the registrar to the two Cloudflare gives you. Before switching, check that Cloudflare imported the **MX/TXT records** for the `contact@qelite.in` mailbox, or email stops.
   - Then **Rules → Redirect Rules** → redirect `qelite.in/*` to `https://www.qelite.in/${1}` (301), so there is one address for search engines.
   - If the address ever changes, update it in three places: Cloudflare custom domains, admin → *Site settings → Website address*, and `SITE_URL` on Render.

## 5. Test it (2 minutes)

1. Open **https://www.qelite.in/admin** and sign in.
2. **Site settings** → turn on the *Announcement bar*, type a message → **Save changes** → **Publish** (top right).
3. Wait for *"Your changes are live on the website"* (about 1–2 minutes). Check the site, then turn the bar off and publish again.
4. Submit the **Contact** form on the website. It appears in **Inbox**.
5. **Certificate register:** add a test certificate (e.g. number `TEST/0001`), open `https://www.qelite.in/verify?cert=TEST/0001`, and check that it shows as valid. Then delete it (owner account) before entering the real certificates.

## 6. Keep the API awake (free) — recommended

Render's free plan sleeps after 15 minutes without visitors, and the first request after that takes about 50 seconds. Forms still work, because the site waits, but it's slow. Pick one:
- **Free:** at **uptimerobot.com**, add an *HTTP(s)* monitor for `https://qelite-api.onrender.com/api/health` every **5 minutes**. This keeps the server awake and emails you if it goes down.
- **Paid ($7/month):** Render → your service → *Settings → Instance type → Starter*. It's always on.

## 7. Email alerts for new enquiries (optional, 5 minutes)

Everything is always saved in the admin **Inbox**. Email alerts are an extra.

1. Sign up at **resend.com** with the email address that should receive alerts.
2. **API Keys → Create** → copy the key → Render → **Environment** → add `RESEND_API_KEY`.
3. In the admin panel → **Form settings** → put that same email address → Save.

Without a verified domain, Resend only delivers to the email you signed up with. To send alerts to other addresses as well:
1. In Resend, go to **Domains → Add** `qelite.in` and add the DNS records it shows.
2. On Render, set `EMAIL_FROM` = `QELITE <website@qelite.in>`.

---

## Handover checklist

- [ ] Sign in works at `/admin`. Create the client's own account in **Users** (Owner), and give them **docs/ADMIN_GUIDE.md**.
- [ ] Publish → "live" works (step 5).
- [ ] Contact form → appears in Inbox (and email, if step 7 is done).
- [ ] Test certificate verifies on /verify, then is deleted.
- [ ] Real certificates entered in production only, each with its PDF.
- [ ] UptimeRobot monitor or Starter plan (step 6).
- [ ] Remaining client details from `docs/CLIENT_INPUTS.md` can now be filled in by the client in the admin panel.

## If something goes wrong

| Symptom | Fix |
|---|---|
| Admin shows "Can't reach the server" | Open `…onrender.com/api/health`. If it's asleep, wait a minute. Check `API_ORIGIN` in Cloudflare (Variables and secrets, and Build variables) has the right Render URL, then retry the latest deployment. |
| Certificate look-ups say "too many requests" for everyone, or `/api/health` doesn't show `"proxy":"trusted"` | `PROXY_SECRET` is missing on the Worker or differs from Render's. Set it with `npx wrangler secret put PROXY_SECRET` (step 4.4). |
| Publish says "rebuild isn't set up" | `DEPLOY_HOOK_URL` is missing on Render (step 4.6). |
| A Cloudflare build failed after publishing | The live site is unaffected — Cloudflare keeps the previous version. The build log shows the reason (usually the API was down). In the admin panel → *Publish history → Rebuild website*. |
| Owner forgot their password | Render → Environment → add `RESET_ADMIN_PASSWORD` = a new password (10+ characters), with `ADMIN_EMAIL` set to their email. Save, sign in, then **delete** `RESET_ADMIN_PASSWORD`. |
| Bad content was published | Admin → *Publish history* → **Restore** an earlier version. |
| Uploads fail | Check `CLOUDINARY_URL` on Render (format `cloudinary://key:secret@cloud`). You can always paste an image link instead. |

## Costs

| Service | Plan | Cost |
|---|---|---|
| Cloudflare Workers | Free | Free (100,000 Worker requests/day; static pages don't count) |
| Render | Free (or Starter for always-on) | Free / $7 per month |
| MongoDB Atlas | M0 | Free (512 MB, enough for well over a hundred certificate PDFs). Upgrade to a paid tier for automatic backups once the register holds real certificates. |
| Cloudinary | Free | Free (25 credits/month) |
| Resend | Free | Free (3,000 emails/month) |
