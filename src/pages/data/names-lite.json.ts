/**
 * Compact catalogue for the client-side tools (style quiz, surname fit,
 * sibling names, couples generator, international finder). One static file,
 * loaded lazily by src/lib/tool-client.ts. Only public catalogue columns, no
 * meanings (tools link to /names/<slug> for those).
 *
 * Shape: { v, tags[], origins[], rows: [name, g, originIdx, tagIdx[], syl, pop, cc] }
 *   g   'f' | 'm' | 'u'
 *   syl syllable_count (0 = unknown)
 *   pop country_count * 1000 + (1000 - popularity_rank) when ranked; bigger = more used
 *   cc  ISO country codes from country_flags, space separated ('' = none)
 *   rk  national top-100 places from country_ranks, 'DE4 AT1' ('' = none)
 */
import { getAllNames } from '@/lib/names';

const splitTags = (s: string | null) =>
  (s ?? '').split(/[,;|]/).map((t) => t.trim().toLowerCase()).filter(Boolean);
const flagToCodes = (flags: string | null) =>
  [...(flags ?? '').matchAll(/([\u{1F1E6}-\u{1F1FF}])([\u{1F1E6}-\u{1F1FF}])/gu)]
    .map((m) => String.fromCharCode(m[1].codePointAt(0)! - 0x1f1e6 + 65, m[2].codePointAt(0)! - 0x1f1e6 + 65))
    .join(' ');

export async function GET() {
  const tags: string[] = [], tagIdx = new Map<string, number>();
  const origins: string[] = [], originIdx = new Map<string, number>();
  const idx = (list: string[], map: Map<string, number>, v: string) => {
    let i = map.get(v);
    if (i === undefined) { i = list.length; list.push(v); map.set(v, i); }
    return i;
  };
  const rows = (await getAllNames()).map((r) => [
    r.name,
    r.gender === 'F' ? 'f' : r.gender === 'M' ? 'm' : 'u',
    r.origin ? idx(origins, originIdx, r.origin) : -1,
    [...new Set([...splitTags(r.style_tags), ...splitTags(r.vibe_tags)])].map((t) => idx(tags, tagIdx, t)),
    r.syllable_count ?? 0,
    (r.country_count ?? 0) * 1000 + (r.popularity_rank ? Math.max(0, 1000 - Math.min(r.popularity_rank, 1000)) : 0),
    flagToCodes(r.country_flags),
    Object.entries(r.country_ranks ?? {})
      .filter(([c, n]) => /^[A-Z]{2}$/.test(c) && Number(n) > 0)
      .map(([c, n]) => c + Number(n)).join(' '),
  ]);
  return new Response(JSON.stringify({ v: 1, tags, origins, rows }), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
