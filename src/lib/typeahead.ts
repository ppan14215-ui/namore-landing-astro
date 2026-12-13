/**
 * Small accessible type-ahead (ARIA 1.2 combobox + listbox) for the tools
 * that take names from the catalogue. Shows up to 5 catalogue names that
 * start with what you typed, most used first. Arrow keys move, Enter picks,
 * Escape closes. Option elements get the class `ta-opt` (style them under
 * the tool's own prefix, the script creates them).
 */
import type { Catalog, LiteName } from '@/lib/tool-client';
import { searchNames } from '@/lib/name-match';

export interface TypeaheadOpts {
  input: HTMLInputElement;
  list: HTMLElement;
  catalog: () => Catalog | null;
  /** Small grey text after the name, e.g. the origin. */
  meta?: (n: LiteName) => string;
  onPick: (n: LiteName) => void;
  exclude?: (n: LiteName) => boolean;
}

export function attachTypeahead(o: TypeaheadOpts) {
  const { input, list } = o;
  const id = list.id || `ta-${Math.random().toString(36).slice(2, 8)}`;
  list.id = id;
  list.setAttribute('role', 'listbox');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', id);
  input.setAttribute('aria-expanded', 'false');
  let items: LiteName[] = [];
  let active = -1;

  const close = () => {
    items = []; active = -1; list.innerHTML = ''; list.hidden = true;
    input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant');
  };
  const mark = () => {
    list.querySelectorAll<HTMLElement>('.ta-opt').forEach((el, i) => el.setAttribute('aria-selected', String(i === active)));
    if (active >= 0) input.setAttribute('aria-activedescendant', `${id}-${active}`);
    else input.removeAttribute('aria-activedescendant');
  };
  const render = () => {
    const cat = o.catalog();
    const v = input.value.trim();
    if (!cat || v.length < 1) { close(); return; }
    items = searchNames(cat, v, 8).filter((n) => !o.exclude?.(n)).slice(0, 5);
    if (!items.length) { close(); return; }
    list.innerHTML = '';
    items.forEach((n, i) => {
      const li = document.createElement('li');
      li.className = 'ta-opt'; li.id = `${id}-${i}`; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
      const a = document.createElement('span'); a.className = 'ta-name'; a.textContent = n.name;
      li.append(a);
      const m = o.meta?.(n);
      if (m) { const b = document.createElement('span'); b.className = 'ta-meta'; b.textContent = m; li.append(b); }
      li.addEventListener('pointerdown', (e) => { e.preventDefault(); pick(i); });
      list.append(li);
    });
    active = -1; list.hidden = false; input.setAttribute('aria-expanded', 'true'); mark();
  };
  const pick = (i: number) => { const n = items[i]; close(); if (n) o.onPick(n); };

  input.addEventListener('input', render);
  input.addEventListener('blur', () => setTimeout(close, 120));
  input.addEventListener('keydown', (e) => {
    if (list.hidden || !items.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % items.length; mark(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = active <= 0 ? items.length - 1 : active - 1; mark(); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); e.stopPropagation(); pick(active); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  close();
  return { close, refresh: render };
}
