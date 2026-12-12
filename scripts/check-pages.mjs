// Checks whether the live GitHub Pages site is serving exactly the preview that
// this checkout's `dist/` describes.
//
// The release channel reports a release "deploying" while the host works, but that
// word is not evidence the bytes arrived: a Pages deployment can silently stay at an
// older commit (it did for several rounds in December 2026), and the live site then
// serves a build whose `src/` predates the merges. This script answers the question
// that actually matters -- does the URL serve the same files, byte for byte, that
// `dist/` says it should? -- so a release is only called deployed when the served
// `preview.json` digest and every listed file hash match the local preview.
//
// Usage:
//   node scripts/check-pages.mjs                 # compare against ./dist
//   node scripts/check-pages.mjs --url BASE      # override the site base URL
//   node scripts/check-pages.mjs --preview DIR   # compare a different preview dir
//
// Prints one JSON object. Exit code 0 means every file matched; 1 means drift or a
// fetch failure (the reason is in the object). Network is read-only GETs.
//
// `verifyPreview` is exported so tests/preview.test.mjs can hold it to both a match
// and a drift against a local server, with no network.
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const DEFAULT_URL = 'https://bananaman614305.github.io/amazing-adventure/';

/** SHA-256 of a Buffer, the same recipe `build-preview.mjs` uses per file. */
const hash = (buf) => createHash('sha256').update(buf).digest('hex');

/** Fetches a URL as a Buffer with Node's global fetch; throws on a non-2xx. */
async function defaultFetch(url) {
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return Buffer.from(await response.arrayBuffer());
}

/**
 * Compares a preview directory against whatever a site serves at `baseUrl`.
 *
 * `preview` is the parsed local preview.json. `fetchFile(path)` must resolve to a
 * Buffer or throw; the test doubles it with a local server, the CLI with fetch.
 * Returns a plain object (never throws for drift): `matches` is the verdict and
 * `reason` says why not. The per-file result names exactly which file drifted, so a
 * stale deployment is diagnosable rather than just "different digest".
 */
export async function verifyPreview({ preview, previewDir, baseUrl, fetchFile, concurrency = 6 }) {
  const out = { url: baseUrl, matches: false };
  const files = Array.isArray(preview.files) ? preview.files : [];
  out.local = { fileCount: preview.fileCount ?? files.length, sourceDigest: preview.sourceDigest ?? null };
  if (!files.length || !preview.sourceDigest) {
    out.reason = 'local preview.json has no files/sourceDigest; rebuild it';
    return out;
  }

  // First the served preview.json: if it is missing or names a different digest,
  // the deployment is stale before we hash 200 files. Pages serves the preview at
  // the site root; older builds put it under dist/ as well, so try both.
  let remoteMeta = null;
  let metaPath = null;
  for (const candidate of ['preview.json', 'dist/preview.json']) {
    try {
      remoteMeta = JSON.parse((await fetchFile(candidate)).toString('utf8'));
      metaPath = candidate;
      break;
    } catch { /* try the next layout */ }
  }
  out.remote = remoteMeta
    ? { path: metaPath, fileCount: remoteMeta.fileCount ?? null, sourceDigest: remoteMeta.sourceDigest ?? null }
    : null;
  if (!remoteMeta) {
    out.reason = 'the site serves no preview.json at preview.json or dist/preview.json (pre-metadata build)';
    return out;
  }
  if (remoteMeta.sourceDigest !== preview.sourceDigest) {
    out.reason = 'the served sourceDigest differs from the local preview: the deployment is stale';
    return out;
  }

  // The digest is an aggregate; hash the files themselves too. A digest collision is
  // unthinkable, but the per-file result names exactly which file drifted, and it
  // proves the site really serves the bytes -- a CDN can return an old module while
  // the metadata is fresh.
  const fetched = new Map();
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const file = files[next++];
      try {
        fetched.set(file, { ok: true, buf: await fetchFile(file) });
      } catch (error) {
        fetched.set(file, { ok: false, error: String(error && error.message || error) });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, files.length)) }, worker));

  const mismatched = [];
  const missing = [];
  for (const file of files) {
    const result = fetched.get(file);
    if (!result) { missing.push({ file, error: 'not fetched' }); continue; }
    if (!result.ok) { missing.push({ file, error: result.error }); continue; }
    const localPath = join(previewDir, file);
    if (!existsSync(localPath)) { missing.push({ file, error: 'missing locally' }); continue; }
    const localBuf = readFileSync(localPath);
    if (localBuf.length !== result.buf.length || hash(localBuf) !== hash(result.buf)) {
      mismatched.push({ file, localBytes: localBuf.length, remoteBytes: result.buf.length });
    }
  }
  out.checked = files.length;
  out.mismatched = mismatched;
  out.missing = missing;
  out.matches = mismatched.length === 0 && missing.length === 0;
  if (!out.matches) out.reason = `${mismatched.length} files differ, ${missing.length} missing`;
  return out;
}

function arg(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

async function main() {
  const baseUrl = arg('--url', process.env.PAGES_URL || DEFAULT_URL).replace(/\/?$/, '/');
  const previewDir = resolve(arg('--preview', join(import.meta.dirname, '..', 'dist')));
  const previewPath = join(previewDir, 'preview.json');
  if (!existsSync(previewPath)) {
    return { url: baseUrl, previewDir, matches: false, reason: `no local preview.json at ${previewPath}; run node scripts/build-preview.mjs` };
  }
  const preview = JSON.parse(readFileSync(previewPath, 'utf8'));
  const result = await verifyPreview({
    preview,
    previewDir,
    baseUrl,
    fetchFile: (path) => defaultFetch(`${baseUrl}${path}`)
  });
  return { ...result, previewDir };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main()
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exitCode = result.matches ? 0 : 1;
    })
    .catch((error) => {
      console.log(JSON.stringify({ matches: false, reason: String(error && error.message || error) }, null, 2));
      process.exitCode = 1;
    });
}
