'use client';
import Link from 'next/link';
import { useState } from 'react';
import { MODULES } from '@/content/catalog';
import { PATHS } from '@/content/paths';
import { useProgress } from '@/lib/progress';
import { Ring } from './Shell';
import Icon from './ui/Icon';

/** Every module of every path on one page: built lessons are links, planned topics are listed as planned. */
export default function CurriculumView() {
  const prog = useProgress();
  const [filter, setFilter] = useState<'all' | 'available'>('all');
  const total = MODULES.flatMap(m => m.lessons.filter(l => l.status === 'ready'));
  const anyPlanned = MODULES.some(m => m.lessons.some(l => l.status !== 'ready'));
  return (
    <div className="page">
      <div className="page-head">
        <h1>Curriculum overview</h1>
        <p>All 16 modules, grouped by learning path. {anyPlanned ? `${total.length} lessons are available now; the rest are planned and marked as such.` : `All ${total.length} lessons are available.`}</p>
      </div>
      {anyPlanned && <div className="seg" role="group" aria-label="Show modules" style={{ marginBottom: 'var(--s5)' }}>
        <button className={filter === 'all' ? 'on' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All modules</button>
        <button className={filter === 'available' ? 'on' : ''} aria-pressed={filter === 'available'} onClick={() => setFilter('available')}>Available only</button>
      </div>}
      {PATHS.map(p => {
        const mods = MODULES.filter(m => p.modules.includes(m.n) && (filter === 'all' || m.lessons.some(l => l.status === 'ready')));
        if (!mods.length) return null;
        return (
          <section key={p.id} className="cur-path" aria-labelledby={`cp-${p.id}`}>
            <h2 id={`cp-${p.id}`}><span className="path-icon"><Icon name={p.icon} size={18} /></span>{p.title}</h2>
            <p className="cur-desc">{p.desc}</p>
            <div className="cur-mods">
              {mods.map(m => {
                const ready = m.lessons.filter(l => l.status === 'ready');
                const done = ready.filter(l => prog.completed[l.id]).length;
                const planned = m.lessons.filter(l => l.status !== 'ready');
                return (
                  <details key={m.n} className={`cur-mod ${ready.length ? '' : 'planned'}`} open={ready.length > 0 && filter === 'available'}>
                    <summary>
                      <span className="cur-n">{m.n}</span>
                      <span className="cur-t"><b>{m.title}</b><small>{m.blurb}</small></span>
                      {ready.length
                        ? <span className="cur-prog">{done}/{ready.length}<Ring value={done / ready.length} size={18} label={`${done} of ${ready.length} completed`} /></span>
                        : <span className="cur-prog muted"><Icon name="lock" size={12} />Planned · stage {m.stage}</span>}
                    </summary>
                    <ul>
                      {ready.map(l => (
                        <li key={l.id}><Link href={`/learn/${l.id}`}>
                          {prog.completed[l.id] ? <Icon name="check" size={14} className="ok-text" label="completed" /> : <span className="lst-dot" aria-hidden />}
                          <span>{l.title}</span>{l.lab && <span className="tag sm" data-tip="Has an interactive lab">lab</span>}</Link></li>
                      ))}
                      {planned.map(l => <li key={l.id} className="cur-planned"><span className="lst-dot dashed" aria-hidden /><span>{l.title}</span><small>planned</small></li>)}
                    </ul>
                  </details>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
