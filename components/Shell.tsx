'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { MODULES } from '@/content/curriculum';
import { update, useProgress } from '@/lib/progress';

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const prog = useProgress();
  const [collapsed, setCollapsed] = useState(false);
  const [q, setQ] = useState('');
  const [view, setView] = useState<'all' | 'bookmarks'>('all');
  const activeId = path?.startsWith('/learn/') ? path.split('/')[2] : null;
  const activeModule = MODULES.find(m => m.lessons.some(l => l.id === activeId))?.n;
  const [open, setOpen] = useState<Record<number, boolean>>({ 1: true, 3: true });

  useEffect(() => { if (activeModule) setOpen(o => ({ ...o, [activeModule]: true })); }, [activeModule]);
  useEffect(() => {
    document.documentElement.dataset.theme = prog.settings.theme;
    document.documentElement.dataset.motion = prog.settings.motion;
  }, [prog.settings.theme, prog.settings.motion]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return MODULES.map(m => ({
      ...m,
      lessons: m.lessons.filter(l =>
        (view === 'all' || prog.bookmarks.includes(l.id)) &&
        (!term || l.title.toLowerCase().includes(term) || m.title.toLowerCase().includes(term) || l.summary.toLowerCase().includes(term))),
    })).filter(m => m.lessons.length);
  }, [q, view, prog.bookmarks]);

  return (
    <div className={`shell ${collapsed ? 'collapsed' : ''}`}>
      <nav className="sidebar" aria-label="Curriculum">
        <div className="sb-head">
          <Link href="/" className="brand" style={{ color: 'inherit' }}>Binary → Hardware<small>C & systems programming laboratory</small></Link>
          <input className="sb-search" placeholder="Search lessons…" value={q} onChange={e => setQ(e.target.value)} aria-label="Search lessons" />
          <div className="sb-tabs">
            <button className={`small ${view === 'all' ? 'on' : ''}`} onClick={() => setView('all')}>All</button>
            <button className={`small ${view === 'bookmarks' ? 'on' : ''}`} onClick={() => setView('bookmarks')}>★ Bookmarks ({prog.bookmarks.length})</button>
            <Link href="/playground" className="small" style={{ marginLeft: 'auto', fontSize: 13, alignSelf: 'center' }}>Playground</Link>
          </div>
        </div>
        {filtered.map(m => {
          const ready = m.lessons.filter(l => l.status === 'ready');
          const done = ready.filter(l => prog.completed[l.id]).length;
          const isOpen = open[m.n] || !!q || view === 'bookmarks';
          return (
            <div className="sb-mod" key={m.n}>
              <button onClick={() => setOpen(o => ({ ...o, [m.n]: !isOpen }))} aria-expanded={isOpen}>
                <span className="mnum">{String(m.n).padStart(2, '0')}</span>
                <span>{m.title}</span>
                <span className="mprog">{ready.length ? `${done}/${ready.length}` : `Stage ${m.stage}`}</span>
              </button>
              {isOpen && (
                <ul className="sb-lessons">
                  {m.lessons.map(l => (
                    <li key={l.id}>
                      {l.status === 'ready' ? (
                        <Link href={`/learn/${l.id}`} className={l.id === activeId ? 'active' : ''}>
                          <span className={`dot ${prog.completed[l.id] ? 'done' : ''}`} />
                          <span>{l.title}</span>
                          {prog.bookmarks.includes(l.id) && <span style={{ marginLeft: 'auto' }}>★</span>}
                        </Link>
                      ) : (
                        <span className="planned" title={`Planned for Stage ${l.plannedStage}: not built yet`}>
                          <span className="dot plan" /><span>{l.title}</span>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </nav>
      <div className="main">
        <div className="topbar">
          <button className="small" onClick={() => setCollapsed(c => !c)} aria-label="Toggle curriculum sidebar">☰</button>
          <Link href="/">Home</Link>
          <Link href="/review">Review</Link>
          <Link href="/playground">C Playground</Link>
          <span className="spacer" />
          <label className="small muted row" style={{ gap: 4 }}>
            <input type="checkbox" checked={prog.settings.advancedPanels} onChange={e => update(p => { p.settings.advancedPanels = e.target.checked; })} /> Advanced panels
          </label>
          <button className="small" onClick={() => update(p => { p.settings.motion = p.settings.motion === 'full' ? 'reduced' : 'full'; })}>
            {prog.settings.motion === 'full' ? 'Motion: on' : 'Motion: reduced'}
          </button>
          <button className="small" onClick={() => update(p => { p.settings.theme = p.settings.theme === 'dark' ? 'light' : 'dark'; })}>
            {prog.settings.theme === 'dark' ? '☀ Light' : '☾ Dark'}
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
