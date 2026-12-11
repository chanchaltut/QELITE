// Content storage: drafts, publishing and the public snapshot.
import crypto from 'node:crypto';
import { CONTENT, CONTENT_KEYS, PUBLIC_KEYS, validateContent } from '../../shared/schema.js';
import { Content, Publish } from './models.js';

const KEEP_PUBLISHES = 60;

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Adds any content key missing from the database, using the site's built-in content. */
export async function ensureContent(defaults) {
  const existing = new Set((await Content.find({}, { key: 1 }).lean()).map((c) => c.key));
  const missing = CONTENT_KEYS.filter((k) => !existing.has(k) && defaults[k]);
  for (const key of missing) {
    await Content.create({ key, draft: defaults[key], published: defaults[key], updatedBy: 'initial import' });
  }
  if (missing.length) console.log(`[content] imported: ${missing.join(', ')}`);

  // Fields added to the schema after a document was first imported (e.g. faqs.about) are
  // filled from the built-in content, in both draft and published, without touching edits.
  const docs = await Content.find({ key: { $in: CONTENT_KEYS.filter((k) => existing.has(k) && defaults[k]) } });
  for (const doc of docs) {
    const fields = Object.keys(CONTENT[doc.key]?.fields || {}).filter((f) => defaults[doc.key][f] !== undefined);
    const add = (value) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
      const gaps = fields.filter((f) => value[f] === undefined);
      gaps.forEach((f) => { value[f] = defaults[doc.key][f]; });
      return gaps;
    };
    const filled = [...new Set([...add(doc.draft), ...add(doc.published)])];
    // Standards saved before "Certificates for this standard" existed get the built-in settings of the same slug
    if (doc.key === 'standards') {
      const builtIn = new Map((defaults.standards.items || []).map((s) => [s.slug, s.certificate]));
      const addCertificate = (value) => (Array.isArray(value?.items) ? value.items : [])
        .filter((item) => item && typeof item === 'object' && item.certificate === undefined && builtIn.get(item.slug))
        .map((item) => { item.certificate = { ...builtIn.get(item.slug) }; return item.slug; });
      const slugs = [...new Set([...addCertificate(doc.draft), ...addCertificate(doc.published)])];
      if (slugs.length) filled.push(`certificate settings for ${slugs.length} standard${slugs.length === 1 ? '' : 's'}`);
    }
    if (!filled.length) continue;
    doc.markModified('draft');
    doc.markModified('published');
    await doc.save();
    console.log(`[content] added new fields to ${doc.key}: ${filled.join(', ')}`);
  }
}

export function describe(doc) {
  const def = CONTENT[doc.key];
  return {
    key: doc.key,
    title: def?.title || doc.key,
    section: def?.section,
    icon: def?.icon,
    description: def?.description,
    private: Boolean(def?.private),
    hasChanges: !def?.private && !same(doc.draft, doc.published),
    version: doc.version,
    updatedAt: doc.updatedAt,
    updatedBy: doc.updatedBy,
    publishedAt: doc.publishedAt,
  };
}

/** Public content keyed by content key, from drafts (preview) or published values. */
export async function collect(field) {
  const docs = await Content.find({ key: { $in: PUBLIC_KEYS } }).lean();
  return Object.fromEntries(docs.map((d) => [d.key, d[field]]));
}

export function validateAll(content) {
  const errors = [];
  Object.entries(content).forEach(([key, data]) => {
    validateContent(key, data).forEach((e) => errors.push({ key, title: CONTENT[key]?.title, path: e.path, message: e.message }));
  });
  return errors;
}

export const newSnapshotId = () => `${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex')}`;

/** Stores a publish record and trims old history. */
export async function recordPublish({ content, user, note }) {
  const publish = await Publish.create({ snapshotId: newSnapshotId(), content, publishedBy: user?.email, note });
  const old = await Publish.find({}, { _id: 1 }).sort({ createdAt: -1 }).skip(KEEP_PUBLISHES).lean();
  if (old.length) await Publish.deleteMany({ _id: { $in: old.map((o) => o._id) } });
  return publish;
}

export const toSnapshot = (publish) => ({ id: publish.snapshotId, publishedAt: publish.createdAt.toISOString(), content: publish.content });
