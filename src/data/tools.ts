/**
 * Free web tools + guides (SEO/GEO mandate, 13 Dec 2026). One list feeds the
 * /tools hubs, the cluster footers and the sitewide footer, so a new tool is
 * linked everywhere by adding one line here.
 */
export interface ToolLink { href: string; label: string; blurb: string }

export const TOOLS_EN: ToolLink[] = [
  { href: '/tools/baby-name-ranker', label: 'Baby name ranker for two', blurb: 'Rank your shortlist separately, see your shared favourite.' },
  { href: '/tools/baby-name-style-quiz', label: 'Baby name style quiz', blurb: 'Find the name style you both like, with real names.' },
  { href: '/tools/first-and-last-name-checker', label: 'First and last name checker', blurb: 'Hear how a first name runs into your surname.' },
  { href: '/tools/sibling-name-finder', label: 'Sibling name finder', blurb: 'Names that sit well next to the ones you already chose.' },
  { href: '/tools/baby-name-generator-for-couples', label: 'Baby name generator for couples', blurb: 'Each partner adds names, see the overlap of both tastes.' },
  { href: '/tools/international-baby-names', label: 'International baby names', blurb: 'Names used in all the countries you pick.' },
];

export const TOOLS_DE: ToolLink[] = [
  { href: '/de/tools/babynamen-ranking', label: 'Babynamen zu zweit ranken', blurb: 'Getrennt sortieren, gemeinsamen Favoriten sehen.' },
  { href: '/de/tools/babynamen-stil-test', label: 'Namensstil-Test', blurb: 'Findet den Stil, der euch beiden gefällt, mit echten Namen.' },
  { href: '/de/tools/vorname-nachname-check', label: 'Vorname und Nachname prüfen', blurb: 'Hört, wie der Vorname in euren Nachnamen übergeht.' },
  { href: '/de/tools/geschwisternamen-finder', label: 'Geschwisternamen finden', blurb: 'Namen, die zu den Geschwistern passen.' },
  { href: '/de/tools/namensgenerator-fuer-paare', label: 'Namensgenerator für Paare', blurb: 'Jeder gibt Namen ein, ihr seht die Schnittmenge.' },
  { href: '/de/tools/internationale-vornamen', label: 'Internationale Vornamen', blurb: 'Namen, die in allen gewählten Ländern vorkommen.' },
];

export const GUIDES_EN: ToolLink[] = [
  { href: '/blog/how-to-choose-a-baby-name', label: 'How to choose a baby name', blurb: 'A step-by-step method for couples.' },
  { href: '/blog/how-to-agree-on-a-baby-name', label: 'How to agree on a baby name', blurb: 'Six steps for couples who are stuck.' },
  { href: '/blog/how-to-narrow-down-baby-names', label: 'How to narrow down baby names', blurb: 'From a long list to one name, in rounds.' },
  { href: '/blog/first-and-last-name-combinations', label: 'First and last name combinations', blurb: 'Six checks to do out loud.' },
  { href: '/blog/baby-name-styles', label: 'Baby name styles', blurb: 'Seven styles with real example names.' },
  { href: '/blog/international-baby-names-guide', label: 'International baby names', blurb: 'One name that works in two languages.' },
  { href: '/blog/unique-but-easy-to-pronounce-names', label: 'Unique but easy to pronounce', blurb: 'Rare names people still say right.' },
];

export const GUIDES_DE: ToolLink[] = [
  { href: '/de/blog/wie-finden-wir-den-richtigen-namen', label: 'Den richtigen Namen finden', blurb: 'Schritt für Schritt, für Paare.' },
  { href: '/de/blog/babynamen-einigen', label: 'Wenn ihr euch nicht einigen könnt', blurb: 'Eine Methode in sechs Schritten.' },
  { href: '/de/blog/namensliste-eingrenzen', label: 'Namensliste eingrenzen', blurb: 'Von vielen Namen zu einem, in Runden.' },
  { href: '/de/blog/babyname-passend-zum-nachnamen', label: 'Vorname passend zum Nachnamen', blurb: 'Klang, Länge und Initialen.' },
  { href: '/de/blog/namensstile', label: 'Namensstile', blurb: 'Acht Stile mit echten Beispielnamen.' },
  { href: '/de/blog/internationale-namen-finden', label: 'Internationale Namen finden', blurb: 'Ein Vorname für zwei Sprachen.' },
  { href: '/de/blog/seltene-namen-leicht-auszusprechen', label: 'Seltene Namen, leicht auszusprechen', blurb: 'Besonders, aber unkompliziert.' },
];
