/**
 * Name packs: many name pages in one file (24 Dec 2026).
 *
 * Cloudflare Pages allows 20,000 files per deployment on the free plan, and one
 * file per name would pass that as soon as the catalogue does. So the build
 * keeps the best-known names as normal files and puts all other name pages,
 * byte for byte, into a fixed number of pack files. functions/names/[slug].js
 * reads one page out of its pack. The address, the HTML and the look are the same.
 *
 * Shared by scripts/pack-names.mjs (writes) and the function (reads), so both
 * always agree on which pack holds a slug.
 *
 * Pack layout: one line of JSON `{"<slug>":[start,length,"<etag>"]}`, a newline,
 * then the pages back to back. `start` counts from the first byte after that
 * newline. Reading a page is a slice of bytes, so it stays far below the 10 ms
 * of CPU time a free Cloudflare Function gets.
 */
export const PACK_COUNT = 1024;
export const PACK_DIR = 'name-packs';

/** FNV-1a. Never change it without a rebuild: it decides the pack of a slug. */
export function packId(slug) {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % PACK_COUNT).toString(36);
}

/** @param {Array<{slug: string, etag: string, bytes: Uint8Array}>} pages */
export function encodePack(pages) {
  const index = {};
  let at = 0;
  for (const p of pages) {
    index[p.slug] = [at, p.bytes.length, p.etag];
    at += p.bytes.length;
  }
  const head = new TextEncoder().encode(JSON.stringify(index) + '\n');
  const out = new Uint8Array(head.length + at);
  out.set(head, 0);
  let pos = head.length;
  for (const p of pages) {
    out.set(p.bytes, pos);
    pos += p.bytes.length;
  }
  return out;
}

/**
 * @param {Uint8Array} pack
 * @param {string} slug
 * @returns {{bytes: Uint8Array, etag: string} | null}
 */
export function readPage(pack, slug) {
  const nl = pack.indexOf(10);
  if (nl < 0) return null;
  const index = JSON.parse(new TextDecoder().decode(pack.subarray(0, nl)));
  if (!Object.prototype.hasOwnProperty.call(index, slug)) return null;
  const [start, length, etag] = index[slug];
  const from = nl + 1 + start;
  if (from + length > pack.length) return null;
  return { bytes: pack.subarray(from, from + length), etag };
}
