# QELITE — Progress

_Last updated: 26 November 2026_

**Project:** QELITE (www.qelite.in, contact@qelite.in), a certification-body website with an online certificate register, modelled on mqacertification.com.
**Client:** Mishra and Associates (same owner). **Agency:** Code Hyphen.
**Repo:** github.com/chanchaltut/QELITE (branch `main`).

---

## Handover to the client's accounts (started 26 Nov 2026)
Everything moves to accounts under the client's new email. **Vercel is replaced by Cloudflare.** The site runs as a Cloudflare **Worker with static assets** (`client/wrangler.jsonc`, `client/worker/index.js`); the same handlers also work on Pages (`client/functions/`). `vercel.json` removed. Full steps: `docs/SETUP_GUIDE.md`. The older Vercel steps further down are superseded.
- [ ] Commit, add the client repo as a remote and push: `git remote add client git@github.com:qelite/qelite.git` → `git push client main`. Keep it **private**.
- [ ] MongoDB Atlas (client account): new M0 cluster in Singapore, user `qelite-api`, network `0.0.0.0/0`. Copy the data across with `SOURCE_URI=<my URI> TARGET_URI=<client URI> npm run copy-db --prefix server -- --dry-run`, then without `--dry-run` (`server/scripts/copy-database.mjs`). It also lists images still on my Cloudinary.
- [ ] Cloudinary (client account): new `CLOUDINARY_URL`. Any images already uploaded to my Cloudinary must be re-uploaded (or migrated) before I close mine, or they break.
- [ ] Render (client account): New → Blueprint from the client repo. Set `MONGODB_URI`, `CLOUDINARY_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`; copy the generated `PROXY_SECRET`. Note the service URL.
- [ ] Cloudflare (client account): add `qelite.in` (nameservers at the registrar, keep MX records), Worker `qelite` from the repo (root `client`, build `npm run build`, deploy `npx wrangler deploy`); build variables `API_ORIGIN`, `NODE_VERSION=22`; runtime variables `API_ORIGIN`, `PROXY_SECRET`; custom domains `www.qelite.in` + `qelite.in`, redirect apex → www. (Nameservers already on Cloudflare since 27 Nov.)
- [ ] Deploy hook from Cloudflare → `DEPLOY_HOOK_URL` on Render.
- [ ] Test: `/api/health` through the site (`https://www.qelite.in/api/health`), admin sign-in, publish → live, test certificate, contact form.
- [ ] Then shut down mine: old Render service, old Vercel project, old Atlas cluster, `qelite-api` key on my Cloudinary. Search Console / Bing verified on the client's Google account.

## 11 December 2026: new standards and certificate designs from the admin panel
- **Standards → Add standard** already existed; a new standard can now be used in *Add certificate* as soon as it is saved (the form reads the saved drafts, not the published site). New "Other" family; standards without an icon get a default.
- **Standards → Certificates for this standard:** design, certificate title, number prefix (fills `PREFIX/` on a new certificate) and certification cycle (3, 2 or 1 years; drives the audit dates). The 13 built-in standards carry the portfolio prefixes (QMS, EMS…); on the live database these fields start blank, so fill them in there.
- **Certificate design → Other certificate designs:** named designs (ID, accent colour, optional A4 background artwork, logo/seal on or off, wording, signatory, accreditation code and marks: same / own / none). Blank fields come from the main design. Each certificate stores its design ID (`design`, also in the public lookup and CSV export). Main design gains *Line before the standard* / *Line before the scope*.
- Resolution logic: `client/src/components/certificate/design.js`. Used by the preview, Print, Word and PDF downloads, the Verify page and the portfolio.
- Tested locally on a throwaway database: design + new standard + certificate saved through the API, form/editor screenshots, PDF and Word downloads.

## 27 November 2026: live on the client's accounts
- `www.qelite.in` runs on the client's Cloudflare Worker `qelite` (static assets + `/api` forwarding), API on the client's Render `https://qelite-api.onrender.com`, database copied to the client's Atlas (`qelite`), images on the client's Cloudinary, contact alerts via the client's Resend (domain verified), mail for `contact@qelite.in` via ImprovMX.
- Verified: all pages, 404, redirects (http→https, qelite.in→www, ?cert kept), SEO files, `/api/health` = connected + `proxy: trusted`, per-visitor rate limits.
- `PROXY_SECRET` had to be set with `npx wrangler secret put` (dashboard blocked variables on this Worker). `API_ORIGIN` lives in `client/wrangler.jsonc`.
- Left: Cloudflare deploy hook → Render `DEPLOY_HOOK_URL`; manual tests (admin sign-in, contact form email, test certificate); then shut down my old Render, Vercel, Atlas and Cloudinary key.

## 26 November 2026
- **Domain `qelite.in` is bought.** Connect it in Cloudflare Pages (see the handover list above) and submit the sitemap in Google Search Console and Bing Webmaster Tools.
- **Office address removed everywhere** at the client's request (site settings, footer, contact page, certificates, portfolio, structured data). QELITE is presented by name only, serving organisations across India.
- **SEO / AEO / GEO for qelite.in:** brand-only `Organization` schema (alternate names, keywords, catalogue of all 13 programmes), "in India" titles, hreflang, new "About QELITE" FAQs (About + FAQs pages and FAQPage data), `llms.txt` + `llms-full.txt`. `robots.txt` now lets AI *search* assistants in, keeps AI *training* bots out, and closes `/admin`, `/api` and `?cert=` look-ups to everyone (agreed with the client).
- **New share banner** `client/public/og-image.jpg` (rebuild: `npm run og-image` in `client/`).
- **Admin → certificate → Download Word / Download PDF.** The Word file is editable, for sending to the client for corrections.
- Live site check after deploy: if Admin → Site settings → *Short description* or *Default share image* were edited before, they override the new defaults; update them there.

## Where I left off

The website and API code are **finished and tested locally**. The real logo, favicon, new certificate design and portfolio PDF are done and merged into `main`. Deployment is **half done and now waiting on the client**, who wants MongoDB Atlas, Cloudinary and Render under their own email:

| Part | Status |
|---|---|
| Logo, favicon, certificate redesign | Done and on `main`. Live once the next Vercel deploy succeeds. |
| Render deploy fix (`render.yaml`) | Done and on `main`. |
| Portfolio PDF | Done: `docs/QELITE-Certification-Portfolio.pdf`. _(Check whether it was sent to the client.)_ |
| Website on Vercel | Builds were failing because the API doesn't exist yet. **Fix:** set `CONTENT_API_URL=builtin` in Vercel → Settings → Environment Variables, then Redeploy. _(Check whether this was done and whether the deploy succeeded.)_ **Confirm with the client whether Vercel also moves to their account.** |
| API on Render | **Not deployed yet.** Waiting for the client's Render account. |
| Database (MongoDB Atlas) | Set up on 5 November. Must be on the client's account: recreate it there if it was created under my email. The connection gets its first real test at the Render health check. |
| Cloudinary | **Waiting for the client's account.** |
| Domain qelite.in | **Bought (26 Nov).** Connect it in Vercel. The whole codebase, the certificate template and the portfolio PDF's QR codes now use `www.qelite.in`, so they work once the domain is connected. |
| Real certificates (10–15) | Not entered. Enter them **only in the live admin panel after go-live**, never locally. |

---

## Next: step by step

### Waiting on the client
Steps 1–4 use accounts under the client's email. The client creates each account and invites me as a team member, so I don't need their password or login codes.
- [ ] Client creates the MongoDB Atlas account and invites me to the project.
- [ ] Client creates the Cloudinary account and invites me.
- [ ] Client creates the Render account and invites me to the workspace.
- [ ] Client confirms whether Vercel also moves to their account.
- [ ] Decide who owns the GitHub repo: link my GitHub from the client's Render workspace, or transfer `chanchaltut/QELITE` to the client.
- [ ] Buy `qelite.in` and set up the `contact@qelite.in` mailbox.
- [ ] Client chooses the email for the admin login (`ADMIN_EMAIL`).

### 0. Merge the branch into `main`
- [x] Merged and pushed on 5 November. This should also start a Vercel deploy, which fails unless `CONTENT_API_URL` is set to `builtin` or a working API. The current site stays up if it does.

### 1. MongoDB Atlas (database, free)
- [ ] Confirm the cluster is on the client's account. If it was created under my email, repeat the items below on their account with a new password. It holds no data yet, so there's nothing to move.
- [x] Create a free **M0** cluster on AWS, region **Singapore (ap-southeast-1)**, the same region as the API in `render.yaml`.
- [x] Database Access → add user `qelite-api` with an autogenerated password (save it).
- [x] Network Access → **Allow access from anywhere** (`0.0.0.0/0`).
- [x] Connect → Drivers → copy the connection string, put the password in, and add `qelite` after `.net/`:
  `mongodb+srv://qelite-api:PASSWORD@cluster0.xxxxx.mongodb.net/qelite?retryWrites=true&w=majority`

### 2. Cloudinary (image uploads, free)
- [ ] Client signs up at cloudinary.com with their email and invites me.
- [ ] Dashboard → API Keys → copy the **API environment variable**, with the real key and secret and without the `CLOUDINARY_URL=` prefix:
  `cloudinary://API_KEY:API_SECRET@CLOUD_NAME`

### 3. Render (API)
- [ ] Client signs up at render.com with their email and invites me to the workspace.
- [ ] Give the workspace access to the `QELITE` repo, using the GitHub ownership decision above.
- [ ] **New → Blueprint** → pick the repo (it reads `render.yaml`).
- [ ] Fill in `MONGODB_URI` (from step 1), `CLOUDINARY_URL` (from step 2), `ADMIN_EMAIL`, `ADMIN_PASSWORD` (10+ characters).
- [ ] Apply and wait 2–4 minutes.
- [ ] Open `<render-url>/api/health`. It must show `{"ok":true,"db":"connected"}`. If not, check Render → Logs.
- [ ] Note the exact Render URL. Expected: `https://qelite-api.onrender.com`.

### 4. Connect Vercel to the API
- [ ] If Vercel is moving to the client's account, move the project first, then do the items below there.
- [ ] Vercel → Environment Variables → change `CONTENT_API_URL` from `builtin` to the Render URL.
- [ ] **If the Render URL is different** from `qelite-api.onrender.com`, update it in `client/vercel.json` (the `/api/:path*` rewrite) and in `PRODUCTION_API` in `client/scripts/fetch-snapshot.mjs`, then commit and push.
- [ ] Vercel → Settings → Git → Deploy Hooks → create `admin-publish` (branch `main`) and copy the URL.
- [ ] Render → Environment → add `VERCEL_DEPLOY_HOOK_URL` = that URL → Save.
- [ ] Vercel → Redeploy.

### 5. Test on the live site
- [ ] Sign in at `/admin`.
- [ ] Add test certificate `TEST/0001` → open `/verify?cert=TEST/0001` → it should show **Valid**.
- [ ] Try the Contact form → it should appear in Admin → Inbox.
- [ ] Delete the test certificate.

### 6. Before handing over
- [x] Keep the API awake: UptimeRobot monitor on `https://qelite-api.onrender.com/api/health` every 5 minutes (set up 27 Nov on the client's UptimeRobot account, email alerts on). Render Starter ($7/month) is the paid alternative.
- [ ] Optional: Resend (email alerts for new quotes). See `docs/SETUP_GUIDE.md` step 7.
- [ ] Connect the domain `qelite.in` in Vercel. If the address ever changes, update it in three places: Vercel domains, Admin → Site settings → Website address, and `SITE_URL` on Render.
- [ ] Create the client's own Owner login in Admin → Users, and give him `docs/ADMIN_GUIDE.md`.

Full details: **`docs/SETUP_GUIDE.md`**.

### 7. Portfolio PDF: before customers see it
- [ ] Client confirms QELITE offers all 13 standards in the PDF.
- [ ] `www.qelite.in` is live. Until then the QR codes in the PDF don't work.
- [ ] Scan a QR code with a phone. This hasn't been tested yet.
- [ ] Add the signatory name and signature and accreditation details once the client sends them, then rebuild with `npm run portfolio` inside `client/`.
- Keep the certificates marked SPECIMEN, and add no accreditation or ISO marks without real, licensed details.

---

## Still needed from the client
Full list in **`docs/CLIENT_INPUTS.md`**. The account and domain items are under "Waiting on the client" above. The main ones:
- Phone, WhatsApp and hours (no office address: client's decision, 26 Nov)
- Certificate signatory name, signature image, seals, accreditation code
- **Accreditation details** (body, number, scope, verification link). The site makes no accreditation claim until real details are supplied.
- Review of the policy texts (Accreditation page) and the "Why QELITE" points, which are commitments QELITE must keep
- Which of the 13 standards QELITE actually certifies, and confirmation of the certificate numbering scheme

---

## What's built (summary)

- **Public site:** Home · Verify (`/verify?cert=…`) · Certifications (13 standards, one page each) · Accreditation & policies · About · Contact & quotes · FAQs · Privacy · Terms. All prerendered for SEO.
- **Certificate verification:** exact-number lookup (spaces, slashes and case are ignored). Statuses: Valid / Suspended / Withdrawn / Expired (expired is automatic). Shows the uploaded PDF, or a digital QELITE certificate if there is no PDF. There is also a report form for suspicious certificates.
- **Certificate design:** an A4 QELITE certificate with a QR code, Q watermark, microprinted border and QELITE seal, following the layout of `ReferencePDFDesigns/`. Long text shrinks to fit the page. Admin → certificate → **Download Word** (editable) / **Download PDF** / **Print**.
- **Certification portfolio PDF:** `docs/QELITE-Certification-Portfolio.pdf` (cover, index, 13 specimen certificates, closing page). Rebuild it with `npm run portfolio` in `client/` after changing standards, the certificate design or the issuer details.
- **Brand files (`client/public`):** `qeliteLogo.svg` and `qeliteMark.svg` are white for dark backgrounds; the `Navy` versions are for light backgrounds. They are vector traces of the supplied `qeliteLogo.webp` and `qeliteFavicon.webp`.
- **Admin panel:**
  - Certificate register: add, edit, suspend, withdraw; PDF upload; audit dates auto-calculated; CSV export; "audits due" list; verification counts.
  - Website management with Publish and rollback, Inbox, Users and Audit log.
- **Data safety:**
  - Certificates live only in MongoDB and never go into the website build. Lookups are rate-limited (40 per 10 minutes per IP), and there's no listing or search by company.
  - PDFs are stored privately and only served while a certificate is valid.
  - Only the owner can delete; editors withdraw instead.
  - `robots.txt` blocks AI-training crawlers and closes certificate look-ups to all crawlers; AI search assistants may read public pages only.
- **Theme:** navy `#0B1A2E` + white, mint accent `#9DE5C8`, emerald `#0E8064`. All colours are in `client/src/index.css` (`:root`).

## Key files
| What | Where |
|---|---|
| Content model (admin forms + validation) | `shared/schema.js` |
| Certificate rules (statuses, dates, lookup) | `shared/certificates.js` |
| Default website content | `client/src/data/` |
| Certificate design | `client/src/components/certificate/CertificateDocument.jsx`, `CertificateBackground.jsx`, `CertificateSeal.jsx` |
| Portfolio PDF | `client/src/portfolio/Portfolio.jsx`, `client/scripts/build-portfolio.mjs` |
| Verify page | `client/src/pages/Verify.jsx` |
| Public certificate API | `server/src/routes/public.js` |
| Admin certificate API | `server/src/routes/certificates.js` |
| Admin certificate screens | `client/src/admin/pages/Certificates.jsx`, `CertificateForm.jsx`, `CertificatePrint.jsx` |
| Build-time content fetch (`builtin` option) | `client/scripts/fetch-snapshot.mjs` |
| Render config | `render.yaml` |
| Cloudflare Worker: `/api` forwarding and admin routing | `client/wrangler.jsonc`, `client/worker/index.js`, `client/functions/api/[[path]].js`, `client/functions/admin/[[path]].js`, `client/public/_headers` |
| Design and architecture background | `docs/REFERENCE_NOTES.md` |

## Running locally
```bash
npm run install:all
npm run dev          # website (port 5173, or the next free port; 5173 is often busy on this machine)
npm run dev:server   # API on :4000 — needs server/.env (copy server/.env.example) with a MongoDB URI
```
Tonight's local test database was **in-memory and temporary**. Its sample certificates (QMS/26Q00001 etc.) are gone once it stops. For local work, put a MongoDB Atlas URI (a separate dev database, e.g. `/qelite-dev`) in `server/.env`.
