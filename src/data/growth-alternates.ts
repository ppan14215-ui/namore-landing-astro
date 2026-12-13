/**
 * hreflang pairs for the growth pages (tools + decision guides), added
 * 2026-12-13. Reciprocal: every page in a set carries the whole set.
 */
import type { Alternate } from './hub-alternates';

const B = 'https://www.namore.app';
const pair = (en: string, de: string): Alternate[] => [
  { hreflang: 'en', href: B + en },
  { hreflang: 'de', href: B + de },
  { hreflang: 'x-default', href: B + en },
];

export const RANKER_PATHS = { en: '/tools/baby-name-ranker', de: '/de/tools/babynamen-ranking' };
export const AGREE_PATHS = { en: '/blog/how-to-agree-on-a-baby-name', de: '/de/blog/babynamen-einigen' };

export const RANKER_ALTERNATES = pair(RANKER_PATHS.en, RANKER_PATHS.de);
export const AGREE_ALTERNATES = pair(AGREE_PATHS.en, AGREE_PATHS.de);
