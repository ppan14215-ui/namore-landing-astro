/**
 * Which names stand next to a name on its page ("Names like Olivia" and the
 * swipe deck). Split out of names.ts on 25 Dec 2026: comparing every name with
 * every other name, text by text, was 86 % of the website build, and it grows
 * with the square of the catalogue. Cloudflare stops a build after 20 minutes.
 *
 * Same rules and same results as before. What changed is the bookkeeping: names
 * are numbers, every feature (an origin, a tag, a sound) keeps the list of names
 * that have it, and the points are added up in one array per page. The A-Z and
 * best-known orders are worked out once instead of inside every comparison.
 *
 * No imports, so scripts/name-pages.test.mjs can run it without the site build.
 */

/** @typedef {import('./types').NameRow} NameRow */
/** @typedef {{ spellings: NameRow[], sound: NameRow[], roots: NameRow[], feel: NameRow[] }} SimilarGroups */

/** @param {string | null | undefined} s */
export function splitTags(s) {
  if (!s) return [];
  return s
    .split(/[,;|]/)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 0);
}

// Fallback when syllable_count is empty: count vowel groups, ignoring a
// silent final "e" (Grace, Rose). Good enough to bucket names by length.
/** @param {string} lower */
function estimateSyllables(lower) {
  const groups = lower.replace(/[^a-z]/g, '').replace(/([^aeiouy])e$/, '$1').match(/[aeiouy]+/g);
  return groups ? groups.length : null;
}

const NOBODY = new Uint32Array(0);

/** Lists of name numbers by feature. */
class Lists {
  constructor() {
    /** @type {Map<string, any>} */
    this.map = new Map();
  }
  /** @param {string} key @param {number} i */
  add(key, i) {
    const list = this.map.get(key);
    if (list) list.push(i);
    else this.map.set(key, [i]);
  }
  /** Call once after the last add(). */
  pack() {
    for (const [key, list] of this.map) this.map.set(key, Uint32Array.from(list));
    return this;
  }
  /** @param {string} key @returns {Uint32Array} */
  get(key) {
    return this.map.get(key) ?? NOBODY;
  }
}

/** @param {number} n @param {(a: number, b: number) => number} compare @returns place of every name in that order */
function places(n, compare) {
  const order = Array.from({ length: n }, (_, i) => i).sort(compare);
  const place = new Uint32Array(n);
  order.forEach((i, at) => { place[i] = at; });
  return place;
}

/**
 * The `count` names with the most points among the first `size` candidates.
 * Equal points: the lower place wins. No points or `skip`: not in the race.
 *
 * @param {Uint32Array} candidates @param {number} size @param {Uint16Array} points
 * @param {number} count @param {Uint32Array} place @param {Uint8Array} skip
 */
function best(candidates, size, points, count, place, skip) {
  /** @type {number[]} */
  const top = [];
  let worst = 0; // points of the last one in a full list
  for (let c = 0; c < size; c++) {
    const i = candidates[c];
    const p = points[i];
    if (p === 0 || p < worst || skip[i]) continue;
    let at = top.length;
    while (at > 0 && (p > points[top[at - 1]] || (p === points[top[at - 1]] && place[i] < place[top[at - 1]]))) at--;
    if (at === count) continue;
    top.splice(at, 0, i);
    if (top.length > count) top.pop();
    if (top.length === count) worst = points[top[count - 1]];
  }
  return top;
}

/** @param {NameRow[]} all the catalogue; every name asked for later must be one of these rows */
export function createNeighbours(all) {
  const n = all.length;
  /** @type {Map<NameRow, number>} */
  const numberOf = new Map(all.map((r, i) => [r, i]));
  const everyone = Uint32Array.from({ length: n }, (_, i) => i);

  const collator = new Intl.Collator(); // same order as localeCompare()
  const az = places(n, (a, b) => collator.compare(all[a].name, all[b].name) || a - b);
  const pop = all.map(
    (r) => (r.country_count ?? 0) * 1000 + (r.popularity_rank ? Math.max(0, 1000 - Math.min(r.popularity_rank, 1000)) : 0),
  );
  const known = places(n, (a, b) => pop[b] - pop[a] || az[a] - az[b]);

  const feats = all.map((r) => {
    const lower = r.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const vibe = splitTags(r.vibe_tags);
    const style = splitTags(r.style_tags);
    return {
      vibe,
      style,
      region: splitTags(r.region_tags),
      tags: new Set([...style, ...vibe]),
      gender: r.gender ?? '',
      length: lower.length,
      first: lower[0] ?? '',
      last: lower.slice(-1),
      end2: lower.slice(-2),
      syl: r.syllable_count ?? estimateSyllables(lower),
    };
  });

  const lists = new Lists();
  feats.forEach((f, i) => {
    const r = all[i];
    if (r.origin) {
      lists.add(`origin|${r.origin}`, i);
      lists.add(`roots|${r.origin}|${f.gender}`, i);
    }
    if (r.gender) lists.add(`gender|${r.gender}`, i);
    if (r.trend_label) lists.add(`trend|${r.trend_label}`, i);
    for (const t of f.vibe) lists.add(`vibe|${t}`, i);
    for (const t of f.style) lists.add(`style|${t}`, i);
    for (const t of f.region) lists.add(`region|${t}`, i);
    for (const t of f.tags) lists.add(`feel|${t}|${f.gender}`, i);
    if (r.phonetic_key) lists.add(`phonetic|${r.phonetic_key}`, i);
    if (f.syl) {
      lists.add(`ending|${f.gender}|${f.syl}|${f.end2}`, i);
      lists.add(`frame|${f.gender}|${f.syl}|${f.last}|${f.first}`, i);
    }
  });
  lists.pack();

  // Scratch arrays, all zero between two calls.
  const points = new Uint16Array(n);
  const skip = new Uint8Array(n);
  const picked = new Uint32Array(n);

  /** @param {string} key @param {number} weight */
  const give = (key, weight) => {
    const list = lists.get(key);
    for (let c = 0; c < list.length; c++) points[list[c]] += weight;
  };
  /** @param {NameRow} row */
  const find = (row) => {
    const i = numberOf.get(row);
    if (i === undefined) throw new Error(`[neighbours] ${row.name} is not in the catalogue`);
    return i;
  };

  return {
    /**
     * Names that share the most with `row`: origin 3 points, a vibe or style
     * tag 1.5, a region tag, the gender or the trend 1 (all doubled here, to
     * stay with whole numbers). Equal points: A-Z.
     *
     * @param {NameRow} row
     */
    related(row, count = 5) {
      const t = find(row);
      const f = feats[t];
      if (row.origin) give(`origin|${row.origin}`, 6);
      if (row.gender) give(`gender|${row.gender}`, 2);
      if (row.trend_label) give(`trend|${row.trend_label}`, 2);
      for (const tag of new Set(f.vibe)) give(`vibe|${tag}`, 3);
      for (const tag of new Set(f.style)) give(`style|${tag}`, 3);
      for (const tag of new Set(f.region)) give(`region|${tag}`, 2);
      skip[t] = 1;
      const top = best(everyone, n, points, count, az, skip);
      skip[t] = 0;
      points.fill(0);
      return top.map((i) => all[i]);
    },

    /**
     * Small groups with ONE stated reason each (13 Dec 2026, backlog B2):
     *   - spellings: same phonetic_key (Theodor / Theodore), shown separately
     *   - sound:     same gender, same syllable count, shared ending / first
     *                letter, similar length; spelling variants excluded
     *   - roots:     same origin, same gender, ranked by style/vibe overlap
     *   - feel:      at least two shared style/vibe tags, a DIFFERENT origin
     * A name is only in the first group it fits. Equal points: better known
     * first (country_count, then popularity_rank), then A-Z.
     *
     * @param {NameRow} row @returns {SimilarGroups}
     */
    similar(row, per = 4) {
      const t = find(row);
      const f = feats[t];
      skip[t] = 1;
      /** @type {number[]} */
      const taken = [];
      /** @param {Uint32Array} candidates @param {number} size */
      const take = (candidates, size) => {
        const top = best(candidates, size, points, per, known, skip);
        for (const i of top) { skip[i] = 1; taken.push(i); }
        return top.map((i) => all[i]);
      };

      // Other spellings first, so they never count as "sounds like". Every
      // same-key name stays out of the other groups, even beyond `per`.
      const sameKey = row.phonetic_key ? lists.get(`phonetic|${row.phonetic_key}`) : NOBODY;
      for (const i of sameKey) {
        const g = all[i].gender;
        points[i] = g === row.gender || g === 'U' || row.gender === 'U' ? 1 : 0;
      }
      const spellings = take(sameKey, sameKey.length);
      for (const i of sameKey) { points[i] = 0; skip[i] = 1; }

      // A real echo in sound needs 3 points: the same last two letters are 3,
      // only the same last letter 1, the same first letter 1, about the same
      // length 1. So only names with that ending, or with the same first and
      // last letter and length, can get there.
      let size = 0;
      if (f.syl) {
        if (f.end2) {
          for (const i of lists.get(`ending|${f.gender}|${f.syl}|${f.end2}`)) {
            const g = feats[i];
            points[i] = 3 + (g.first === f.first ? 1 : 0) + (Math.abs(g.length - f.length) <= 1 ? 1 : 0);
            picked[size++] = i;
          }
        }
        for (const i of lists.get(`frame|${f.gender}|${f.syl}|${f.last}|${f.first}`)) {
          if (points[i] || Math.abs(feats[i].length - f.length) > 1) continue;
          points[i] = 3;
          picked[size++] = i;
        }
      }
      const sound = take(picked, size);
      for (let c = 0; c < size; c++) points[picked[c]] = 0;

      // Count shared style/vibe tags among all names of the same gender. Whoever
      // reaches two and has another origin is a candidate for "same feel".
      size = 0;
      for (const tag of f.tags) {
        for (const i of lists.get(`feel|${tag}|${f.gender}`)) {
          if (++points[i] === 2 && !(all[i].origin && all[i].origin === row.origin)) picked[size++] = i;
        }
      }
      // Same roots: everyone counts, shared tags decide who comes first.
      const family = row.origin ? lists.get(`roots|${row.origin}|${f.gender}`) : NOBODY;
      for (const i of family) points[i] += 1;
      const roots = take(family, family.length);
      const feel = take(picked, size); // nobody from the family is in here
      points.fill(0);

      skip[t] = 0;
      for (const i of sameKey) skip[i] = 0;
      for (const i of taken) skip[i] = 0;
      return { spellings, sound, roots, feel };
    },
  };
}
