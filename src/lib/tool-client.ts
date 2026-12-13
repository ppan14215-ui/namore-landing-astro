/**
 * Shared browser helpers for the /tools pages (2026-12-13).
 *
 * - loadNames(): the compact catalogue from /data/names-lite.json, once.
 * - photoFor(): For You photo for a name, gender-matched like the app
 *   (girls: girl or child-free, boys: boy or child-free, unknown/unisex:
 *   child-free only; Julian 13 Dec), stable per name, no repeats per `used`.
 * - nameUrl(): link to the name page (same slug rule as the build).
 * - track(): PostHog capture with counts/step names ONLY. Never pass typed
 *   names, surnames, picks or results that contain names (privacy rule).
 */
import photos from '@/data/fyp-photos.json';

export type G = 'f' | 'm' | 'u';
/**
 * pop  = country_count * 1000 (how many countries the name appears in).
 * rk   = national top-100 places, e.g. { DE: 4, AT: 1 }.
 * fame = how well known the name really is: sum of (101 - place) over
 *        every national top-100 it is in, plus a little for spread.
 */
export interface LiteName { name: string; g: G; origin: string | null; tags: string[]; syl: number; pop: number; cc: string[]; rk: Record<string, number>; fame: number; key: string }
export interface Catalog { names: LiteName[]; byKey: Map<string, LiteName>; tags: string[]; origins: string[] }

let catalog: Promise<Catalog> | null = null;
export function loadNames(): Promise<Catalog> {
  catalog ??= fetch('/data/names-lite.json')
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d: { tags: string[]; origins: string[]; rows: [string, G, number, number[], number, number, string, string?][] }) => {
      const names = d.rows.map(([name, g, o, t, syl, pop, cc, rks]) => {
        const rk: Record<string, number> = {};
        for (const m of (rks ?? '').matchAll(/([A-Z]{2})(\d+)/g)) rk[m[1]] = +m[2];
        const fame = Object.values(rk).reduce((a, r) => a + Math.max(0, 101 - r), 0) + Math.floor(pop / 1000);
        return {
        name, g, origin: o >= 0 ? d.origins[o] : null, tags: t.map((i) => d.tags[i]), syl, pop,
        cc: cc ? cc.split(' ') : [], rk, fame, key: name.trim().toLocaleLowerCase(),
        };
      });
      const byKey = new Map<string, LiteName>();
      for (const n of names) {
        const prev = byKey.get(n.key);
        // A name listed under both genders counts as unisex for photos.
        byKey.set(n.key, prev && prev.g !== n.g ? { ...prev, g: 'u', fame: Math.max(prev.fame, n.fame), rk: { ...n.rk, ...prev.rk } } : prev ?? n);
      }
      return { names, byKey, tags: d.tags, origins: d.origins };
    })
    .catch((e) => { catalog = null; throw e; });
  return catalog;
}

const fnv = (str: string) => {
  let h = 0x811c9dc5;
  const k = str.trim().toLocaleLowerCase();
  for (let i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h;
};
type P = { id: string; g: string; f: string };
const POOL = (photos as { images: P[] }).images.filter((p) => p.f === 'emotional' || p.f === 'parents' || p.f === 'maternity');
const BY_G = { n: POOL.filter((p) => p.g === 'n').map((p) => p.id), f: POOL.filter((p) => p.g === 'f').map((p) => p.id), m: POOL.filter((p) => p.g === 'm').map((p) => p.id) };
const BASE = (photos as { base: string }).base;

export function photoFor(name: string, g: G | null | undefined, used?: Set<string>): string {
  const ids = g === 'f' ? [...BY_G.f, ...BY_G.n] : g === 'm' ? [...BY_G.m, ...BY_G.n] : BY_G.n;
  let i = fnv(name) % ids.length;
  if (used) {
    for (let t = 0; t < ids.length && used.has(ids[i]); t++) i = (i + 1) % ids.length;
    used.add(ids[i]);
  }
  return `${BASE}/${ids[i]}`;
}

export function nameUrl(name: string, lang: 'en' | 'de' = 'en'): string {
  const slug = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  void lang; // name pages exist in English only
  return `/names/${slug}`;
}

export function track(event: string, props: Record<string, string | number | boolean>): void {
  try {
    const ph = (window as unknown as { posthog?: { capture?: (e: string, p: unknown) => void } }).posthog;
    if (ph && typeof ph.capture === 'function') ph.capture(event, props);
  } catch { /* analytics must never break a tool */ }
}

export const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* ignore */ } };
export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
