// "About QELITE" questions for brand and answer-engine searches: the editable list from
// admin → FAQs, plus two answers built from live data (standards offered, contact email)
// so they always match the rest of the site.
import { SITE } from '../data/site.js';
import { STANDARDS } from '../data/standards.js';
import { ABOUT_FAQS } from '../data/content.js';

export function brandFaqs() {
  const codes = STANDARDS.map((s) => `${s.code} (${s.title})`);
  const generated = [
    codes.length && {
      q: `Which ISO standards does ${SITE.name} certify?`,
      a: `${SITE.name} certifies to ${codes.join(', ')}. Each standard has its own page at ${SITE.domain}/certifications.`,
    },
    {
      q: `How do I contact ${SITE.name}?`,
      a: `Email ${SITE.email} or use the contact form at ${SITE.domain}/contact. A certification coordinator replies within one working day.`,
    },
  ].filter(Boolean);
  const own = ABOUT_FAQS.filter((f) => f.q && f.a);
  const seen = new Set(own.map((f) => f.q.toLowerCase()));
  return [...own, ...generated.filter((f) => !seen.has(f.q.toLowerCase()))];
}
