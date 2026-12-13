/**
 * Gender per catalogue name, for the shortlist ranker's card photos
 * (Julian 13 Dec: photos must match the gender, like For You in the app).
 * The tool loads this one file lazily when a list is started; names it
 * doesn't know, unisex names and names listed under both genders get a
 * photo without a visible child (same rule as the app, PR #60).
 * Format: { f: "anna|mila|…", m: "ben|leo|…" }, lowercased, one file.
 */
import { getAllNames } from '@/lib/names';

export async function GET() {
  const seen = new Map<string, string>();
  for (const r of await getAllNames()) {
    const k = r.name.trim().toLocaleLowerCase();
    const g = r.gender === 'F' ? 'f' : r.gender === 'M' ? 'm' : 'u';
    const prev = seen.get(k);
    seen.set(k, prev && prev !== g ? 'u' : g);
  }
  const f: string[] = [], m: string[] = [];
  for (const [k, g] of seen) { if (g === 'f') f.push(k); else if (g === 'm') m.push(k); }
  return new Response(JSON.stringify({ f: f.join('|'), m: m.join('|') }), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
