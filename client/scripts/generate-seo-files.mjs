// Generates public/sitemap.xml, public/robots.txt, public/llms.txt and public/llms-full.txt
// from the site data, using the website address from Site settings. Runs automatically
// before every build (see "prebuild" in package.json).
//
// Crawler policy (agreed with the client, Nov 2026):
//   • Search engines and AI *search / answer* assistants (ChatGPT search, Perplexity,
//     Claude search, Copilot via Bing, Google AI Overviews via Googlebot) may read the
//     public pages, so QELITE can be found and cited.
//   • AI *training* crawlers are asked to stay out.
//   • Nobody may crawl /admin, /api or certificate look-up results. Certificate records
//     are never in the build, llms.txt or the sitemap: they are looked up live, one exact
//     number at a time.
import fs from 'node:fs';
import { SITE } from '../src/data/site.js';
import { PAGES } from './routes.mjs';
import { pageOverride } from '../src/data/pages.js';
import { STANDARDS } from '../src/data/standards.js';
import { ABOUT, GENERAL_FAQS, LEADERSHIP, VERIFICATION_FAQS, WHY_US } from '../src/data/content.js';
import { ACCREDITATION } from '../src/data/certification.js';
import { brandFaqs } from '../src/lib/brand-faqs.js';
import { isPlaceholder } from '../src/lib/format.js';

const today = new Date().toISOString().slice(0, 10);
const url = (path) => `${SITE.url}${path}`;
const write = (name, text) => fs.writeFileSync(new URL(`../public/${name}`, import.meta.url), text);
const real = (v) => typeof v === 'string' && v.trim() !== '' && !isPlaceholder(v);
const oneLine = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// ─── sitemap.xml ───────────────────────────────────────────
// Pages hidden from search in admin → "Pages & SEO" stay out of the sitemap too
const pages = PAGES.filter(([p]) => !pageOverride(p)?.noindex);

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${pages
  .map(([p, freq, pri, mod]) => [
    '  <url>',
    `    <loc>${url(p)}</loc>`,
    `    <xhtml:link rel="alternate" hreflang="en-IN" href="${url(p)}" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${url(p)}" />`,
    `    <lastmod>${mod || today}</lastmod>`,
    `    <changefreq>${freq}</changefreq>`,
    `    <priority>${pri}</priority>`,
    '  </url>',
  ].join('\n'))
  .join('\n')}
</urlset>
`;
write('sitemap.xml', sitemap);

// ─── robots.txt ────────────────────────────────────────────
const PRIVATE_PATHS = ['/admin', '/api/', '/*?cert=', '/200'];

// AI assistants that fetch pages to answer a user's question or build a search index,
// with a link back to the source. These are what make QELITE appear in AI answers.
const AI_SEARCH = [
  'OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User',
  'DuckAssistBot', 'MistralAI-User',
];

// Crawlers that collect pages to train AI models.
const AI_TRAINING = [
  'GPTBot', 'ClaudeBot', 'Claude-Web', 'anthropic-ai', 'Google-Extended', 'Applebot-Extended', 'CCBot',
  'Bytespider', 'meta-externalagent', 'cohere-ai', 'cohere-training-data-crawler', 'Diffbot', 'Amazonbot',
  'omgili', 'Timpibot', 'ImagesiftBot',
];

const rules = (agents, allow) => `${agents.map((ua) => `User-agent: ${ua}`).join('\n')}
${allow ? `Allow: /\n${PRIVATE_PATHS.map((p) => `Disallow: ${p}`).join('\n')}` : 'Disallow: /'}`;

const robots = `# ${SITE.name} (${SITE.domain})
# Public pages are open to search engines and AI search assistants.
# Certificate records, the admin panel and the API are not crawlable by anyone.
# Summary for AI assistants: ${url('/llms.txt')}

${rules(['*'], true)}

# AI search and answer assistants (cite and link back to ${SITE.domain})
${rules(AI_SEARCH, true)}

# AI model training crawlers
${rules(AI_TRAINING, false)}

Sitemap: ${url('/sitemap.xml')}
`;
write('robots.txt', robots);

// ─── llms.txt and llms-full.txt ────────────────────────────
// Only public, published company information. No certificate data, ever.
const standardsList = STANDARDS.map((s) => `- [${s.code} certification — ${s.title}](${url(`/certifications/${s.slug}`)}): ${oneLine(s.shortDesc)}`);
const faqBlock = (items) => items.filter((f) => real(f.q) && real(f.a)).map((f) => `### ${oneLine(f.q)}\n\n${oneLine(f.a)}`).join('\n\n');
const contact = [`- Email: ${SITE.email}`, `- Website: ${SITE.url}`, real(SITE.phone?.display) && real(SITE.phone?.tel) ? `- Phone: ${SITE.phone.display}` : null]
  .filter(Boolean)
  .join('\n');
const intro = `> ${oneLine(SITE.description)}`;
// People shown on the About page (only once real profiles are filled in)
const people = LEADERSHIP.filter((p) => real(p.name))
  .map((p) => `- ${p.name}${real(p.role) ? `, ${p.role}` : ''}, ${SITE.name}${real(p.bio) ? `: ${oneLine(p.bio)}` : ''}`)
  .join('\n');
const facts = `- Name: ${SITE.name}${real(SITE.legalName) ? ` (${SITE.legalName})` : ''}
- What it does: management system certification (ISO and industry standards) and an online certificate register
- Where: organisations across India; audits on site, and remotely where the standard allows
- Website: ${SITE.url}
- Verify a ${SITE.name} certificate: ${url('/verify')} (enter the exact certificate number or scan the QR code on the certificate)
- Contact: ${SITE.email}`;

const llms = `# ${SITE.name}

${intro}

${facts}

Certificate records are not listed here or anywhere on the site. To check a certificate, a person must enter its exact number at ${url('/verify')}; the register cannot be browsed or searched by company name. The online register is the authoritative record of a certificate's status.

## Main pages

- [Home](${url('/')}): ${SITE.name} — ${SITE.tagline}
- [Verify a certificate](${url('/verify')}): check whether a ${SITE.name} certificate is valid, suspended, withdrawn or expired
- [Certification programmes](${url('/certifications')}): every standard ${SITE.name} certifies to
- [About ${SITE.name}](${url('/about')}): how ${SITE.name} works and what it stands for
- [Accreditation and policies](${url('/accreditation')}): impartiality, confidentiality, complaints, appeals, suspension and withdrawal
- [FAQs](${url('/faqs')}): certification process, timelines, fees, validity and verification
- [Contact and quotes](${url('/contact')}): request a certification quote

## Certification programmes

${standardsList.join('\n')}
${people ? `\n## People\n\n${people}\n` : ''}
## Contact

${contact}

## Optional

- [Full text for AI assistants](${url('/llms-full.txt')}): about, standards, FAQs and policies in one file
`;
write('llms.txt', llms);

const standardsFull = STANDARDS.map((s) => {
  const parts = [`## ${s.code} certification — ${s.title}`, '', `URL: ${url(`/certifications/${s.slug}`)}`, '', oneLine(s.overview || s.shortDesc)];
  const whoFor = (s.whoFor || []).filter(real);
  const benefits = (s.benefits || []).filter(real);
  if (whoFor.length) parts.push('', 'Who it is for:', ...whoFor.map((w) => `- ${oneLine(w)}`));
  if (benefits.length) parts.push('', 'Benefits:', ...benefits.map((b) => `- ${oneLine(b)}`));
  const faqs = faqBlock(s.faqs || []);
  if (faqs) parts.push('', faqs.replace(/^### /gm, '#### '));
  return parts.join('\n');
}).join('\n\n');

const policies = (ACCREDITATION.policies || []).filter((p) => real(p.heading) && real(p.body)).map((p) => `### ${p.heading}\n\n${oneLine(p.body)}`).join('\n\n');
const story = (ABOUT.story || []).filter(real).map(oneLine).join('\n\n');
const values = (ABOUT.values || []).filter((v) => real(v.title)).map((v) => `- ${v.title}: ${oneLine(v.desc)}`).join('\n');
const why = (WHY_US || []).filter((w) => real(w.title)).map((w) => `- ${w.title}${real(w.desc) ? `: ${oneLine(w.desc)}` : ''}`).join('\n');

const llmsFull = `# ${SITE.name} — full reference

${intro}

${facts}

Certificate records are not published in this file or anywhere on the site. Check a certificate at ${url('/verify')} with its exact number.

# About ${SITE.name}

${story}
${real(ABOUT.mission) ? `\nMission: ${oneLine(ABOUT.mission)}\n` : ''}
${values ? `Values:\n${values}\n` : ''}
${why ? `How ${SITE.name} works:\n${why}\n` : ''}
${people ? `Leadership:\n${people}\n` : ''}
# Questions about ${SITE.name}

${faqBlock(brandFaqs())}

# Certification questions

${faqBlock(GENERAL_FAQS)}

# Certificate verification questions

${faqBlock(VERIFICATION_FAQS)}

# Certification programmes

${standardsFull}

# Policies

${policies}

# Contact

${contact}
`;
write('llms-full.txt', llmsFull.replace(/\n{3,}/g, '\n\n'));

console.log(`sitemap.xml: ${pages.length} URLs · robots.txt, llms.txt, llms-full.txt written for ${SITE.url}`);
