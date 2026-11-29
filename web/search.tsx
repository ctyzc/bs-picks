import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { find, norm, type Entry } from '../engine/search-text.ts';
import { L } from '../engine/i18n.ts';
import { nm } from './data.ts';
import { Face, Icon } from './parts.tsx';

const EN = "`qwertyuiop[]asdfghjkl;'zxcvbnm,.", RU = 'ёйцукенгшщзхъфывапролджэячсмитьбю';
const flip = (s: string) => [...s].map((c) => { const i = EN.indexOf(c), j = RU.indexOf(c); return i >= 0 ? RU[i] : j >= 0 ? EN[j] : c; }).join('');

interface Props { entries: Entry<number>[]; all: Entry<number>[]; auto: boolean; placeholder: string; onPick: (id: number) => void; onEmptyEnter: () => void; onUndo: () => void; onDigit: (n: number) => void; mark?: (id: number) => string | null; onQuery?: (q: string) => void }
export function BrawlerSearch(p: Props) {
  const [q, setQ] = useState(''), [cur, setCur] = useState(0), ref = useRef<HTMLInputElement>(null);
  const tail = useRef({ rest: '', t: 0 });
  const { hits, gone } = useMemo(() => {
    if (!q.trim()) return { hits: [], gone: null };
    const h = find(p.entries, q, 6), top = find(p.all, q, 1)[0];
    // имя точно указывает на занятого бойца: похожих не подсовываем, чтобы не взять не того
    const busy = top && top.score < 3 && !p.entries.some((e) => e.key === top.key) ? top.key : null;
    return { hits: busy === null ? h : h.filter((x) => x.score < 3), gone: busy };
  }, [q, p.entries, p.all]);
  useEffect(() => { setCur(0); p.onQuery?.(q); }, [q]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const a = document.activeElement as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || (a && a !== ref.current && /INPUT|SELECT|TEXTAREA/.test(a.tagName))) return;
      if (a === ref.current) return;
      if (e.key === 'Backspace') { e.preventDefault(); p.onUndo(); }
      else if (e.key === 'Enter' && a?.tagName !== 'BUTTON') { e.preventDefault(); p.onEmptyEnter(); }
      else if (/^[1-5]$/.test(e.key)) { e.preventDefault(); p.onDigit(+e.key); }
      else if (e.key.length === 1 && /[\p{L}\d]/u.test(e.key)) ref.current?.focus({ preventScroll: true });
    };
    addEventListener('keydown', h); return () => removeEventListener('keydown', h);
  });
  const pick = (id: number, typed = '') => {
    // человек мог ещё допечатывать имя: остаток слова после автовыбора проглатываем
    const e = p.entries.find((x) => x.key === id), v = [norm(typed), norm(flip(typed.toLowerCase()))];
    const w = typed ? e?.words.find((x) => v.some((y) => y && x.startsWith(y))) : undefined;
    tail.current = { rest: w ? w.slice(v.find((y) => y && w.startsWith(y))!.length) : '', t: Date.now() };
    setQ(''); p.onPick(id);
  };
  const input = (v: string) => {
    const t = tail.current;
    if (t.rest && Date.now() - t.t < 1500) {
      const a = norm(v), b = norm(flip(v.toLowerCase())), k = a && t.rest.startsWith(a) ? a : b && t.rest.startsWith(b) ? b : '';
      if (k) { tail.current = { rest: t.rest.slice(k.length), t: Date.now() }; if (ref.current) ref.current.value = ''; setQ(''); return; }
    }
    tail.current.rest = '';
    if (p.auto && v.trim().length >= 3) { const h = find(p.entries, v, 3), g = find(p.all, v, 1)[0]; if (h.length === 1 && h[0].score < 3 && g?.key === h[0].key) { if (ref.current) ref.current.value = ''; return pick(h[0].key, v); } }
    setQ(v);
  };
  return <div class="search">
    {hits.length > 0 && <ul class="hits" role="listbox" aria-label={L('Найденные бойцы', 'Found brawlers')}>{hits.map((h, i) =>
      <li key={h.key} role="option" aria-selected={i === cur}><button class={i === cur ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(h.key)}>
        <Face id={h.key} /><span><b>{nm(h.key)}</b></span>{p.mark?.(h.key) && <em>{p.mark(h.key)}</em>}</button></li>)}</ul>}
    {q.trim() && !hits.length && <p class="nohit">{gone !== null ? `${nm(gone)}${L(': уже взят или забанен', ': already picked or banned')}` : L('Такого бойца нет. Проверь имя.', 'No such brawler. Check the name.')}</p>}
    <label class="field"><Icon d="M10 3a7 7 0 1 0 4.3 12.5l5 5 1.4-1.4-5-5A7 7 0 0 0 10 3Zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z" />
      <input ref={ref} value={q} placeholder={p.placeholder} aria-label={p.placeholder} autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck={false} enterkeyhint="done"
        onInput={(e) => input(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setCur((c) => Math.min(hits.length - 1, c + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setCur((c) => Math.max(0, c - 1)); }
          else if (e.key === 'Enter') { e.preventDefault(); if (hits[cur]) pick(hits[cur].key); else if (!q) p.onEmptyEnter(); }
          else if (e.key === 'Escape') { setQ(''); ref.current?.blur(); }
          else if (e.key === 'Backspace' && !q) { e.preventDefault(); p.onUndo(); }
          else if (/^[1-5]$/.test(e.key) && !q) { e.preventDefault(); p.onDigit(+e.key); }
        }} /></label>
  </div>;
}
