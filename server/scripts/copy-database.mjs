// Copies the whole QELITE database (content, publish history, users, certificates and
// their PDFs, inbox, media library, audit log) from one MongoDB to another, e.g. from the
// developer's Atlas cluster to the client's.
//
//   SOURCE_URI="mongodb+srv://…/qelite" TARGET_URI="mongodb+srv://…/qelite" \
//     node server/scripts/copy-database.mjs --dry-run     # counts only, writes nothing
//   SOURCE_URI=… TARGET_URI=… node server/scripts/copy-database.mjs   # copies
//
// Both URIs must name the database (…mongodb.net/qelite?…). The copy stops if the target
// already holds data, unless --replace is given (which empties the target collections first).
// Run it while nobody is editing in the admin panel, and before the new API starts for the
// first time (or use --replace, since the new API seeds default content on start).
// It also lists images that still live on the old Cloudinary account.
import { MongoClient, BSON } from 'mongodb';

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const replace = args.has('--replace');
const { SOURCE_URI, TARGET_URI } = process.env;

const fail = (msg) => {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
};
const dbName = (uri) => {
  try {
    return new URL(uri.replace(/^mongodb(\+srv)?:/, 'http:')).pathname.replace(/^\//, '');
  } catch {
    return '';
  }
};
const hostOf = (uri) => uri.replace(/^mongodb(\+srv)?:\/\/([^@]*@)?/, '').split(/[/?]/)[0];

if (!SOURCE_URI || !TARGET_URI) fail('Set SOURCE_URI and TARGET_URI (see the top of this file).');
if (!dbName(SOURCE_URI) || !dbName(TARGET_URI)) fail('Both URIs must include the database name, e.g. …mongodb.net/qelite?retryWrites=true');
if (SOURCE_URI === TARGET_URI) fail('SOURCE_URI and TARGET_URI are the same.');

const MAX_BATCH_BYTES = 24 * 1024 * 1024; // certificate PDFs can be up to 10 MB each
const source = new MongoClient(SOURCE_URI);
const target = new MongoClient(TARGET_URI);

try {
  await Promise.all([source.connect(), target.connect()]);
  const from = source.db();
  const to = target.db();
  console.log(`From: ${hostOf(SOURCE_URI)}/${from.databaseName}`);
  console.log(`To:   ${hostOf(TARGET_URI)}/${to.databaseName}${dryRun ? '   (dry run — nothing is written)' : ''}\n`);

  const names = (await from.listCollections({}, { nameOnly: true }).toArray())
    .map((c) => c.name)
    .filter((n) => !n.startsWith('system.'))
    .sort();
  if (!names.length) fail('The source database is empty. Check SOURCE_URI.');

  // Refuse to mix two databases
  const occupied = [];
  for (const name of names) {
    const n = await to.collection(name).estimatedDocumentCount();
    if (n) occupied.push(`${name} (${n})`);
  }
  if (occupied.length && dryRun) console.log(`Note: the target already has data (${occupied.join(', ')}); a real run needs --replace.\n`);
  if (occupied.length && !replace && !dryRun) {
    fail(`The target already has data: ${occupied.join(', ')}.\n  If the new API has only seeded its defaults, run again with --replace to overwrite them.`);
  }

  const clouds = new Map(); // cloud name → number of image links
  const noteClouds = (doc) => {
    for (const m of JSON.stringify(doc).matchAll(/res\.cloudinary\.com\/([a-z0-9_-]+)\//gi)) {
      clouds.set(m[1], (clouds.get(m[1]) || 0) + 1);
    }
  };

  let total = 0;
  for (const name of names) {
    const src = from.collection(name);
    const count = await src.countDocuments();
    if (dryRun) {
      for await (const doc of src.find({}, { projection: name === 'certificatefiles' ? { data: 0 } : {} })) noteClouds(doc);
      console.log(`  ${name.padEnd(20)} ${count} document(s)`);
      total += count;
      continue;
    }

    const dst = to.collection(name);
    if (replace) await dst.deleteMany({});
    let batch = [];
    let bytes = 0;
    let copied = 0;
    const flush = async () => {
      if (!batch.length) return;
      await dst.insertMany(batch, { ordered: true });
      copied += batch.length;
      batch = [];
      bytes = 0;
    };
    for await (const doc of src.find({})) {
      if (name !== 'certificatefiles') noteClouds(doc);
      const size = BSON.calculateObjectSize(doc);
      if (bytes + size > MAX_BATCH_BYTES) await flush();
      batch.push(doc);
      bytes += size;
    }
    await flush();

    // Same indexes as the source (the API would also create them on start)
    const indexes = (await src.indexes()).filter((ix) => ix.name !== '_id_');
    for (const ix of indexes) {
      const { key, name: ixName, v, ns, ...options } = ix; // eslint-disable-line no-unused-vars
      await dst.createIndex(key, { name: ixName, ...options });
    }

    const check = await dst.countDocuments();
    if (check !== count) fail(`${name}: copied ${check} of ${count}. Run again with --replace.`);
    console.log(`  ✓ ${name.padEnd(18)} ${copied} document(s)`);
    total += copied;
  }

  console.log(`\n${dryRun ? 'Would copy' : 'Copied'} ${total} document(s) in ${names.length} collection(s).`);
  if (clouds.size) {
    console.log('\nImage links found per Cloudinary account (images stay on that account until re-uploaded):');
    for (const [cloud, n] of clouds) console.log(`  ${cloud}: ${n} link(s)`);
    console.log('If one of these is your own account, re-upload those images in the new admin panel (Media / the fields that use them) before closing it.');
  } else {
    console.log('\nNo Cloudinary image links in the data: nothing to move on Cloudinary.');
  }
} catch (err) {
  fail(err.message);
} finally {
  await Promise.allSettled([source.close(), target.close()]);
}
