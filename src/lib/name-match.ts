/**
 * Shared name-matching helpers for the sibling finder and the couples
 * generator (2026-12-13). Pure functions over the lite catalogue from
 * tool-client.ts, so both tools score names the same way.
 *
 * Everything here runs in the browser. Nothing is sent anywhere.
 */
import type { Catalog, G, LiteName } from '@/lib/tool-client';

/** Lowercase, no accents, letters only. */
export const plain = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');

/** Rough sound skeleton so Sophia/Sofia, Katharina/Catharina, Lilly/Lili count as one name. */
export const skeleton = (s: string) =>
  plain(s)
    .replace(/ph/g, 'f').replace(/th/g, 't').replace(/ck|k|q/g, 'c').replace(/y/g, 'i').replace(/w/g, 'v')
    .replace(/h/g, '').replace(/(.)\1+/g, '$1').replace(/e$/, '');

const lev = (a: string, b: string) => {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};

/** Same name, a spelling variant, or a short form of it (Ann/Anna, Alex/Alexander). */
export function isVariant(a: string, b: string): boolean {
  const pa = plain(a), pb = plain(b);
  if (!pa || !pb) return false;
  if (pa === pb) return true;
  const sa = skeleton(a), sb = skeleton(b);
  if (sa === sb) return true;
  const [s, l] = sa.length <= sb.length ? [sa, sb] : [sb, sa];
  if (s.length >= 3 && l.startsWith(s)) return true;
  return s.length >= 4 && lev(sa, sb) <= 1;
}

/** The sound a name ends on: last vowel group plus what follows (Mila → "a", Liam → "am", Jonas → "as"). */
const tail = (s: string) => {
  const m = plain(s).match(/[aeiouy]+[^aeiouy]*$/);
  return m ? m[0] : plain(s).slice(-2);
};

/** Rhymes or shares the same ending (Max/Rex, Lena/Nina, Emil/Neil). Single-vowel endings like -a alone are allowed. */
export function clashesEnding(a: string, b: string): boolean {
  const pa = plain(a), pb = plain(b);
  if (pa.length < 2 || pb.length < 2) return false;
  if (pa.slice(-2) === pb.slice(-2)) return true;
  const ta = tail(a), tb = tail(b);
  return ta.length >= 2 && ta === tb;
}

export const sameInitial = (a: string, b: string) => plain(a)[0] === plain(b)[0];

/** Origin roots: "Latin/French" → ["latin", "french"], "Old Norse" → ["norse"]. */
export function originRoots(origin: string | null): string[] {
  if (!origin) return [];
  return [...new Set(origin
    .replace(/\(.*?\)/g, ' ')
    .split(/[\/,;&]|\s+-\s+|-|\s+via\s+|\s+and\s+/i)
    .map((t) => t.toLowerCase().replace(/\b(old|ancient|native|linguistic root|modern|american|brazilian)\b/g, '').replace(/\s+/g, ' ').trim())
    .filter((t) => t && t !== 'uncertain' && t !== 'unknown'))];
}

/**
 * 0 rare … 3 very well known, from LiteName.fame (national top-100 places).
 * Emma (top 10 in several countries) 3, Paul 2, Ida 1, Rosalyn 0.
 */
export const popBand = (n: { fame: number }) => (n.fame >= 600 ? 3 : n.fame >= 250 ? 2 : n.fame >= 60 ? 1 : 0);

/** Countries whose top-100 lists count as "local" for each page language. */
export const LOCAL_CC: Record<string, string[]> = { de: ['DE', 'AT', 'CH'], en: ['US', 'GB', 'IE', 'AU', 'CA'] };
/** Small nudge for names ranked where the reader lives (0..0.08). */
export const localBoost = (n: { rk: Record<string, number> }, lang: string) => {
  const best = Math.min(101, ...(LOCAL_CC[lang] ?? []).map((c) => n.rk[c] ?? 101));
  return best > 100 ? 0 : 0.04 + 0.04 * (1 - best / 100);
};

/** Prefix search for the type-ahead: most used first, one entry per name. */
export function searchNames(cat: Catalog, q: string, limit = 5, g?: G | 'any'): LiteName[] {
  const p = plain(q);
  if (!p) return [];
  const out: LiteName[] = [];
  const seen = new Set<string>();
  for (const n of cat.byKey.values()) {
    if (g && g !== 'any' && n.g !== g && n.g !== 'u') continue;
    if (plain(n.name).startsWith(p) && !seen.has(n.key)) { out.push(n); seen.add(n.key); }
  }
  return out.sort((a, b) => b.fame - a.fame || b.pop - a.pop || a.name.length - b.name.length).slice(0, limit);
}

export const lookup = (cat: Catalog, name: string): LiteName | undefined => cat.byKey.get(name.trim().toLocaleLowerCase());

/** A taste profile from a handful of names: weights 0..1 per tag and origin root, mean syllables and popularity band. */
export interface Taste { tags: Map<string, number>; roots: Map<string, number>; syl: number; band: number; n: number; g: Record<G, number> }

export function tasteOf(names: LiteName[]): Taste {
  const tags = new Map<string, number>(), roots = new Map<string, number>();
  const g: Record<G, number> = { f: 0, m: 0, u: 0 };
  let syl = 0, sylN = 0, band = 0;
  for (const n of names) {
    for (const t of new Set(n.tags)) tags.set(t, (tags.get(t) ?? 0) + 1);
    for (const r of originRoots(n.origin)) roots.set(r, (roots.get(r) ?? 0) + 1);
    if (n.syl) { syl += n.syl; sylN++; }
    band += popBand(n);
    g[n.g]++;
  }
  const k = Math.max(names.length, 1);
  for (const [t, v] of tags) tags.set(t, v / k);
  for (const [r, v] of roots) roots.set(r, v / k);
  return { tags, roots, syl: sylN ? syl / sylN : 2, band: names.length ? band / names.length : 1.5, n: names.length, g };
}

/** How well one name fits a taste, 0..1, plus what it shares (for the one-line reason). */
export function fit(n: LiteName, t: Taste): { score: number; tags: string[]; root: string | null } {
  if (!t.n) return { score: 0, tags: [], root: null };
  const top = [...t.tags.values()].sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0) || 1;
  const shared = n.tags.filter((x) => t.tags.has(x)).sort((a, b) => (t.tags.get(b) ?? 0) - (t.tags.get(a) ?? 0));
  const tagScore = Math.min(1, shared.reduce((a, x) => a + (t.tags.get(x) ?? 0), 0) / top);
  let root: string | null = null, rootScore = 0;
  for (const r of originRoots(n.origin)) { const w = t.roots.get(r) ?? 0; if (w > rootScore) { rootScore = w; root = r; } }
  const sylScore = n.syl ? Math.max(0, 1 - Math.abs(n.syl - t.syl) / 2.5) : 0.5;
  const popScore = Math.max(0, 1 - Math.abs(popBand(n) - t.band) / 2.5);
  return { score: 0.42 * tagScore + 0.3 * Math.min(1, rootScore * 1.25) + 0.12 * sylScore + 0.16 * popScore, tags: shared, root };
}

/** Small deterministic-per-session jitter so "shuffle" gives a fresh order among near-equal names. */
export function jitter(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 10000) / 10000; };
}

/** German labels for the style tags we know; unknown tags are skipped in German reasons. */
export const TAG_DE: Record<string, string> = {
  // live tag vocabulary (13 Dec 2026): 77 added
  grounded: 'bodenständig', resonant: 'klangvoll', soulful: 'seelenvoll', powerful: 'kraftvoll', solid: 'solide', adventurous: 'abenteuerlich', rhythmic: 'rhythmisch', serene: 'gelassen', rooted: 'verwurzelt', energetic: 'energisch', deep: 'tiefgründig', fresh: 'frisch', vibrant: 'lebendig', passionate: 'leidenschaftlich', refined: 'fein', chic: 'schick', practical: 'praktisch', mythic: 'mythisch', tradition: 'traditionell', mystical: 'mystisch', musical: 'musikalisch', surname: 'Nachnamen-Stil', 'surname name': 'Nachnamen-Stil', 'surname-name': 'Nachnamen-Stil', 'surname-style': 'Nachnamen-Stil', distinctive: 'markant', nordic: 'nordisch', distinguished: 'vornehm', luminous: 'leuchtend', radiant: 'strahlend', minimalist: 'schlicht', minimal: 'schlicht', friendly: 'freundlich', cool: 'lässig', ancient: 'uralt', wholesome: 'herzlich', understated: 'zurückhaltend', dignified: 'würdevoll', 'nature-inspired': 'naturverbunden', spirited: 'temperamentvoll', rugged: 'robust', cheerful: 'fröhlich', invented: 'neu erfunden', breezy: 'luftig', confident: 'selbstbewusst', casual: 'locker', sunny: 'sonnig', retro: 'retro', delicate: 'zart', medieval: 'mittelalterlich', unisex: 'unisex', contemporary: 'zeitgemäß', feminine: 'feminin', heritage: 'traditionsreich', dreamy: 'verträumt', quiet: 'leise', natural: 'natürlich', nostalgic: 'nostalgisch', charming: 'charmant', springlike: 'frühlingshaft', devout: 'fromm', botanical: 'botanisch', graceful: 'anmutig', 'virtue name': 'Tugendname', 'word name': 'Wortname', classical: 'klassisch', historic: 'historisch', 'vintage-inspired': 'nostalgisch', 'free-spirited': 'freigeistig', lively: 'lebhaft', fierce: 'wild', wild: 'wild', uncommon: 'ungewöhnlich', mysterious: 'geheimnisvoll', ethereal: 'ätherisch', balanced: 'ausgewogen', fiery: 'feurig',
  classic: 'klassisch', modern: 'modern', vintage: 'nostalgisch', nature: 'naturverbunden', strong: 'stark', soft: 'sanft',
  elegant: 'elegant', playful: 'verspielt', international: 'international', rare: 'selten', biblical: 'biblisch',
  literary: 'literarisch', regal: 'königlich', short: 'kurz', melodic: 'melodisch', warm: 'warm', bright: 'hell',
  earthy: 'erdig', romantic: 'romantisch', timeless: 'zeitlos', gentle: 'sanft', bold: 'kräftig', cute: 'niedlich',
  sweet: 'süß', mythological: 'mythologisch', royal: 'königlich', poetic: 'poetisch', spiritual: 'spirituell',
  traditional: 'traditionell', trendy: 'im Trend', unique: 'besonders', simple: 'schlicht', sophisticated: 'edel',
  whimsical: 'verträumt', airy: 'leicht', calm: 'ruhig', joyful: 'fröhlich', noble: 'edel', artistic: 'künstlerisch',
  'old-fashioned': 'altmodisch', celestial: 'himmlisch', floral: 'blumig', heroic: 'heldenhaft', lyrical: 'lyrisch',
};

/** German labels for common origin roots (from the catalogue's origin_de column). */
export const ROOT_DE: Record<string, string> = {
  latin: 'Lateinisch', greek: 'Griechisch', hebrew: 'Hebräisch', germanic: 'Germanisch', english: 'Englisch',
  arabic: 'Arabisch', irish: 'Irisch', french: 'Französisch', italian: 'Italienisch', norse: 'Nordisch', slavic: 'Slawisch',
  spanish: 'Spanisch', welsh: 'Walisisch', scottish: 'Schottisch', 'scottish gaelic': 'Schottisch-Gälisch', gaelic: 'Gälisch',
  'irish gaelic': 'Irisch-Gälisch', celtic: 'Keltisch', dutch: 'Niederländisch', german: 'Deutsch', sanskrit: 'Sanskrit',
  turkish: 'Türkisch', persian: 'Persisch', japanese: 'Japanisch', finnish: 'Finnisch', estonian: 'Estnisch',
  swedish: 'Schwedisch', norwegian: 'Norwegisch', danish: 'Dänisch', polish: 'Polnisch', russian: 'Russisch',
  hungarian: 'Ungarisch', portuguese: 'Portugiesisch', aramaic: 'Aramäisch', egyptian: 'Ägyptisch', korean: 'Koreanisch',
  chinese: 'Chinesisch', 'mandarin chinese': 'Chinesisch', hindi: 'Hindi', urdu: 'Urdu', albanian: 'Albanisch',
  latvian: 'Lettisch', lithuanian: 'Litauisch', basque: 'Baskisch', hawaiian: 'Hawaiianisch', slovenian: 'Slowenisch',
  romanian: 'Rumänisch', czech: 'Tschechisch', croatian: 'Kroatisch', serbian: 'Serbisch', bengali: 'Bengalisch',
  amharic: 'Amharisch', swahili: 'Swahili', yoruba: 'Yoruba', igbo: 'Igbo', akan: 'Akan', zulu: 'Zulu', berber: 'Berberisch',
  frisian: 'Friesisch', armenian: 'Armenisch', georgian: 'Georgisch', ukrainian: 'Ukrainisch', icelandic: 'Isländisch',
};

const cap = (s: string) => s.replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase());
/** Display label for an origin root. German: adjective lowercased when it ends in -isch ("lateinisch"). */
export function rootLabel(root: string, lang: 'en' | 'de'): string | null {
  if (lang === 'en') return cap(root);
  const de = ROOT_DE[root];
  return de ?? null;
}

/** "Emma", "Emma and Paul", "Emma, Paul and Ida" */
export function joinNames(list: string[], and: string): string {
  if (list.length <= 1) return list[0] ?? '';
  return `${list.slice(0, -1).join(', ')} ${and} ${list[list.length - 1]}`;
}
