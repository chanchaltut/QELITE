// Site-wide <head> tags, built from Site settings at build time (see vite.config.js).
// Pages override the SEO tags per route; the organisation schema stays on every page.

import { SITE } from '../data/site.js';
import { isPlaceholder } from './format.js';
import { STANDARDS } from '../data/standards.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const abs = (path) => (/^https?:/.test(path) ? path : `${SITE.url}${path.startsWith('/') ? '' : '/'}${path}`);
const real = (v) => (v && !isPlaceholder(v) ? v : undefined);

export const SHARE_IMAGE = { width: 1200, height: 630 };

/** Default title, description, canonical and share tags (the home page's). Marked data-rh so
 *  each page's own tags replace them once the app runs. */
export function defaultSeoTags() {
  const title = `${SITE.name} — ${SITE.tagline}`;
  const image = abs(SITE.ogImage || '/og-image.jpg');
  return [
    `<title data-rh="true">${esc(title)}</title>`,
    `<meta data-rh="true" name="description" content="${esc(SITE.description)}" />`,
    `<link data-rh="true" rel="canonical" href="${esc(SITE.url)}/" />`,
    `<link data-rh="true" rel="alternate" hreflang="en-IN" href="${esc(SITE.url)}/" />`,
    `<link data-rh="true" rel="alternate" hreflang="x-default" href="${esc(SITE.url)}/" />`,
    `<meta data-rh="true" property="og:type" content="website" />`,
    `<meta data-rh="true" property="og:site_name" content="${esc(SITE.name)}" />`,
    `<meta data-rh="true" property="og:title" content="${esc(title)}" />`,
    `<meta data-rh="true" property="og:description" content="${esc(SITE.description)}" />`,
    `<meta data-rh="true" property="og:url" content="${esc(SITE.url)}/" />`,
    `<meta data-rh="true" property="og:image" content="${esc(image)}" />`,
    `<meta data-rh="true" property="og:image:width" content="${SHARE_IMAGE.width}" />`,
    `<meta data-rh="true" property="og:image:height" content="${SHARE_IMAGE.height}" />`,
    `<meta data-rh="true" property="og:image:alt" content="${esc(title)}" />`,
    `<meta data-rh="true" property="og:locale" content="en_IN" />`,
    `<meta data-rh="true" name="twitter:card" content="summary_large_image" />`,
    `<meta data-rh="true" name="twitter:title" content="${esc(title)}" />`,
    `<meta data-rh="true" name="twitter:description" content="${esc(SITE.description)}" />`,
    `<meta data-rh="true" name="twitter:image" content="${esc(image)}" />`,
  ].join('\n  ');
}

/** Other ways people write the brand, so "QELITE", "Q Elite" and "QElite" searches all
 *  resolve to the same organisation. */
export const BRAND_ALIASES = ['QELITE Certification', 'Q Elite', 'QElite', 'Q-ELITE', 'qelite.in'];

/** Search phrases the site is written for (no office address: QELITE is presented by
 *  name only, serving organisations across India). */
export const KEYWORDS = [
  'QELITE', 'QELITE certification', 'QELITE certificate verification', 'verify QELITE certificate',
  'ISO certification body India', 'ISO certification India', 'management system certification India',
  'ISO 9001 certification India', 'ISO 14001 certification India', 'ISO 45001 certification India',
  'ISO 22000 certification India', 'ISO 27001 certification India', 'ISO 13485 certification India',
  'online certificate verification', 'ISO certificate verification',
];

/** Organisation + WebSite structured data, shared by every page. No PostalAddress is
 *  given (the client publishes no office address), so the type is Organization rather
 *  than a LocalBusiness subtype, which would need one. */
export function organizationLd() {
  const org = {
    '@type': 'Organization',
    '@id': `${SITE.url}/#organization`,
    name: SITE.name,
    alternateName: [real(SITE.legalName), ...BRAND_ALIASES].filter((n) => n && n !== SITE.name),
    legalName: real(SITE.legalName),
    slogan: SITE.tagline,
    url: SITE.url,
    logo: { '@type': 'ImageObject', '@id': `${SITE.url}/#logo`, url: abs('/favicon-512.png'), width: 512, height: 512, caption: `${SITE.name} logo` },
    image: { '@type': 'ImageObject', url: abs(SITE.ogImage || '/og-image.jpg'), width: SHARE_IMAGE.width, height: SHARE_IMAGE.height },
    description: SITE.description,
    telephone: real(SITE.phone?.tel),
    email: real(SITE.email),
    foundingDate: real(SITE.founded),
    areaServed: { '@type': 'Country', name: 'India' },
    knowsAbout: [
      'Management system certification',
      'ISO certification',
      'Certificate verification',
      ...STANDARDS.map((s) => `${s.code} ${s.title} certification`),
    ],
    keywords: KEYWORDS.join(', '),
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: `${SITE.name} certification programmes`,
      itemListElement: STANDARDS.map((s) => ({
        '@type': 'Offer',
        itemOffered: {
          '@type': 'Service',
          '@id': `${SITE.url}/certifications/${s.slug}#service`,
          name: `${s.code} certification`,
          serviceType: `${s.title} certification`,
          url: `${SITE.url}/certifications/${s.slug}`,
        },
      })),
    },
    sameAs: Object.values(SITE.social || {}).filter((v) => real(v) && v !== '#'),
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: real(SITE.phone?.tel),
      email: real(SITE.email),
      contactType: 'customer service',
      areaServed: 'IN',
      availableLanguage: ['English', 'Hindi'],
    },
  };
  if (!org.sameAs.length) delete org.sameAs;
  const website = {
    '@type': 'WebSite',
    '@id': `${SITE.url}/#website`,
    url: SITE.url,
    name: SITE.name,
    alternateName: BRAND_ALIASES.filter((n) => n !== 'qelite.in').concat(SITE.domain),
    description: SITE.description,
    publisher: { '@id': `${SITE.url}/#organization` },
    inLanguage: 'en-IN',
  };
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': [org, website] }, null, 2);
  // "</" would end the script tag early
  return `<script type="application/ld+json">\n${json.replace(/<\//g, '<\\/')}\n  </script>`;
}
