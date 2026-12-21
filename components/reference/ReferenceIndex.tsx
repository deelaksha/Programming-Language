'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import Icon from '@/components/ui/Icon';

export interface RefRow { id: string; name: string; cat: string; group: string; summary: string; aliases?: string[] }
export interface ErrRow { lesson: string; title: string; brief: string; cause: string; fix: string }
export interface TermRow { term: string; meaning: string; lesson: string; title: string }
// Networking view: the socket calls plus what network servers wait with
const NET = (r: RefRow) => r.group === 'Sockets' || ['sys-poll', 'sys-epoll', 'sys-socketpair'].includes(r.id);
const strip = (s: string) => s.replace(/`/g, '');
const CATS: [string, string][] = [['keyword', 'Keywords'], ['operator', 'Operators'], ['type', 'Data types'], ['format', 'Format specifiers'], ['function', 'Library functions'], ['syscall', 'System calls']];

/** Every reference entry by category and group, with a filter that matches names, aliases and summaries. */
export default function ReferenceIndex({ rows, errors = [], terms = [] }: { rows: RefRow[]; errors?: ErrRow[]; terms?: TermRow[] }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('all');
  // /reference?view=errors&q=… (from the site search) opens a view already filtered
  useEffect(() => {
    const u = new URLSearchParams(location.search);
    const v = u.get('view'); if (v && (['net', 'errors', 'terms'].includes(v) || CATS.some(([c]) => c === v))) setCat(v);
    const qq = u.get('q'); if (qq) setQ(qq);
  }, []);
  const t = q.trim().toLowerCase();
  const has = (...xs: string[]) => !t || xs.some(x => x.toLowerCase().includes(t));
  const errShown = useMemo(() => errors.filter(e => has(e.brief, e.cause, e.fix, e.title)), [errors, t]);  // eslint-disable-line react-hooks/exhaustive-deps
  const termShown = useMemo(() => terms.filter(x => has(x.term, x.meaning)), [terms, t]);  // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => rows.filter(r => (cat === 'all' || r.cat === cat || (cat === 'net' && NET(r)))
    && (!t || r.name.toLowerCase().includes(t) || r.summary.toLowerCase().includes(t) || (r.aliases ?? []).some(a => a.toLowerCase().includes(t)))), [rows, cat, t]);
  return (
    <>
      <div className="ref-tools">
        <div className="ref-filter">
          <Icon name="search" size={16} />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Filter: malloc, %d, <<, static, fork…" aria-label="Filter the reference" />
        </div>
        <div className="chips" role="group" aria-label="Category">
          <button className={cat === 'all' ? 'on' : ''} aria-pressed={cat === 'all'} onClick={() => setCat('all')}>All <small>{rows.length}</small></button>
          {CATS.map(([c, label]) => <button key={c} className={cat === c ? 'on' : ''} aria-pressed={cat === c} onClick={() => setCat(c)}>{label} <small>{rows.filter(r => r.cat === c).length}</small></button>)}
          <button className={cat === 'net' ? 'on' : ''} aria-pressed={cat === 'net'} onClick={() => setCat('net')}>Networking <small>{rows.filter(NET).length}</small></button>
          {errors.length > 0 && <button className={cat === 'errors' ? 'on' : ''} aria-pressed={cat === 'errors'} onClick={() => setCat('errors')}>Errors <small>{errors.length}</small></button>}
          {terms.length > 0 && <button className={cat === 'terms' ? 'on' : ''} aria-pressed={cat === 'terms'} onClick={() => setCat('terms')}>Glossary <small>{terms.length}</small></button>}
        </div>
      </div>
      {cat === 'errors' && <section className="ref-cat" aria-labelledby="rc-err">
        <h2 id="rc-err">Errors and bugs</h2>
        <p className="small muted">Paste part of an error message or describe the symptom in the filter. Each case opens the lesson&rsquo;s Find the bug exercise, with the broken program and the corrected one.</p>
        <ul className="ref-errs">{errShown.map(e => (
          <li key={e.lesson}><Link href={`/learn/${e.lesson}#debug`}><b>{strip(e.brief)}</b>
            <span><em>Cause:</em> {strip(e.cause)}</span><span><em>Fix:</em> {strip(e.fix)}</span><small>{e.title}</small></Link></li>))}
        </ul>
      </section>}
      {cat === 'terms' && <section className="ref-cat" aria-labelledby="rc-terms">
        <h2 id="rc-terms">Glossary</h2>
        <dl className="ref-terms">{termShown.map(x => (
          <div key={x.term}><dt>{x.term}</dt><dd>{strip(x.meaning)} <Link href={`/learn/${x.lesson}`} className="small">{x.title}</Link></dd></div>))}
        </dl>
      </section>}
      {(cat === 'errors' ? !errShown.length : cat === 'terms' ? !termShown.length : false) && <p className="muted">Nothing here matches “{q}”.</p>}
      {cat !== 'errors' && cat !== 'terms' && CATS.filter(([c]) => shown.some(r => r.cat === c)).map(([c, label]) => {
        const inCat = shown.filter(r => r.cat === c);
        const groups = [...new Set(inCat.map(r => r.group))];
        return (
          <section key={c} className="ref-cat" aria-labelledby={`rc-${c}`}>
            <h2 id={`rc-${c}`}>{label}</h2>
            {groups.map(g => (
              <div key={g} className="ref-group">
                <h3>{g}</h3>
                <ul className="ref-rows">
                  {inCat.filter(r => r.group === g).map(r => (
                    <li key={r.id}><Link href={`/reference/${r.id}`}><code>{r.name}</code><span>{r.summary}</span></Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        );
      })}
      {cat !== 'errors' && cat !== 'terms' && !shown.length && <p className="muted">Nothing in the reference matches “{q}”. The lessons may cover it: try the search box at the top.</p>}
    </>
  );
}
