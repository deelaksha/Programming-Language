'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import Icon from '@/components/ui/Icon';

export interface RefRow { id: string; name: string; cat: string; group: string; summary: string; aliases?: string[] }
const CATS: [string, string][] = [['keyword', 'Keywords'], ['operator', 'Operators'], ['type', 'Data types'], ['format', 'Format specifiers'], ['function', 'Library functions'], ['syscall', 'System calls']];

/** Every reference entry by category and group, with a filter that matches names, aliases and summaries. */
export default function ReferenceIndex({ rows }: { rows: RefRow[] }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('all');
  const t = q.trim().toLowerCase();
  const shown = useMemo(() => rows.filter(r => (cat === 'all' || r.cat === cat)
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
        </div>
      </div>
      {CATS.filter(([c]) => shown.some(r => r.cat === c)).map(([c, label]) => {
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
      {!shown.length && <p className="muted">Nothing in the reference matches “{q}”. The lessons may cover it: try the search box at the top.</p>}
    </>
  );
}
