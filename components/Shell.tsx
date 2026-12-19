'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MODULES, readyLessons } from '@/content/curriculum';
import { PATHS, pathOfModule } from '@/content/paths';
import { update, useProgress } from '@/lib/progress';
import Icon from './ui/Icon';
import { revealIn } from '@/lib/scroll';

export function Ring({ value, size = 18 }: { value: number; size?: number }) {
  const r = (size - 3) / 2, c = 2 * Math.PI * r;
  return (
    <svg className="ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <circle className="track" cx={size / 2} cy={size / 2} r={r} />
      {value > 0 && <circle className="val" cx={size / 2} cy={size / 2} r={r} strokeDasharray={`${c * value} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} strokeLinecap="round" />}
    </svg>
  );
}

const isNarrow = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches;

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? '/';
  const prog = useProgress();
  const [closed, setClosed] = useState(false);      // desktop: sidebar hidden
  const [drawer, setDrawer] = useState(false);      // mobile: drawer open
  const [view, setView] = useState<'all' | 'bookmarks'>('all');
  const activeId = path.startsWith('/learn/') ? path.split('/')[2] : null;
  const ready = readyLessons();
  const resumeId = prog.recent[0] ?? ready.find(l => !prog.completed[l.id])?.id;
  const focusModule = MODULES.find(m => m.lessons.some(l => l.id === (activeId ?? resumeId)))?.n;
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const due = Object.values(prog.review).filter(r => r.due <= Date.now()).length;

  // only the active module is expanded by default; others open on demand
  useEffect(() => { if (focusModule) setOpen(o => ({ ...o, [focusModule]: true })); }, [focusModule]);
  useEffect(() => { setDrawer(false); }, [path]);
  useEffect(() => {
    document.documentElement.dataset.theme = prog.settings.theme;
    document.documentElement.dataset.motion = prog.settings.motion;
  }, [prog.settings.theme, prog.settings.motion]);
  useEffect(() => {
    if (!drawer) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrawer(false); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [drawer]);
  // keep the active lesson visible in the sidebar
  useEffect(() => { revealIn(document.querySelector('.sb-scroll'), document.querySelector('.sb-lessons a.active')); }, [activeId, open]);

  const toggleSidebar = () => (isNarrow() ? setDrawer(d => !d) : setClosed(c => !c));
  const activeLesson = activeId ? ready.find(l => l.id === activeId) : undefined;
  const activeMod = activeLesson ? MODULES.find(m => m.n === activeLesson.module) : undefined;

  return (
    <div className={`app ${closed ? 'sb-closed' : ''} ${drawer ? 'sb-open' : ''}`}>
      <a href="#main" className="skip">Skip to content</a>
      <nav className="sidebar" aria-label="Curriculum">
        <div className="sb-top">
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <Link href="/" className="brand"><span className="brand-mark">01</span><span>Binary → Hardware<small>C &amp; systems programming lab</small></span></Link>
            <span className="spacer" />
            <button className="ghost icon-btn sm" onClick={toggleSidebar} aria-label="Close curriculum"><Icon name="close" /></button>
          </div>
          <div className="sb-nav">
            <Link href="/" className={path === '/' ? 'on' : ''}><Icon name="dashboard" />Dashboard</Link>
            <Link href="/review" className={path === '/review' ? 'on' : ''}><Icon name="repeat" />Review{due > 0 && <span className="count" aria-label={`${due} due`}>{due}</span>}</Link>
            <Link href="/playground" className={path === '/playground' ? 'on' : ''}><Icon name="code" />C playground</Link>
          </div>
        </div>
        <div className="sb-filter">
          <span className="sb-label">Curriculum</span>
          <div className="seg" role="group" aria-label="Show lessons">
            <button className={view === 'all' ? 'on' : ''} aria-pressed={view === 'all'} onClick={() => setView('all')}>All</button>
            <button className={view === 'bookmarks' ? 'on' : ''} aria-pressed={view === 'bookmarks'} onClick={() => setView('bookmarks')}><Icon name="star" size={12} />{prog.bookmarks.length}</button>
          </div>
        </div>
        <div className="sb-scroll">
          {view === 'bookmarks' && prog.bookmarks.length === 0 && <p className="empty" style={{ padding: '8px' }}>No bookmarks yet. Use the star on a lesson page.</p>}
          {PATHS.map((p, pi) => {
            const mods = MODULES.filter(m => p.modules.includes(m.n));
            const shown = mods.map(m => ({ m, lessons: view === 'all' ? m.lessons : m.lessons.filter(l => prog.bookmarks.includes(l.id)) })).filter(x => x.lessons.length);
            if (!shown.length) return null;
            return (
              <div className="sb-path" key={p.id}>
                <div className="sb-path-title">{pi + 1} · {p.title}</div>
                {shown.map(({ m, lessons }) => {
                  const r = m.lessons.filter(l => l.status === 'ready');
                  const d = r.filter(l => prog.completed[l.id]).length;
                  const isOpen = view === 'bookmarks' || !!open[m.n];
                  return (
                    <div className="sb-mod" key={m.n}>
                      <button onClick={() => setOpen(o => ({ ...o, [m.n]: !isOpen }))} aria-expanded={isOpen} aria-controls={`mod-${m.n}`}>
                        <Icon name="chevronRight" size={14} className="chev" />
                        <span className="mnum">{String(m.n).padStart(2, '0')}</span>
                        <span className="mtitle">{m.title}</span>
                        {r.length ? <span title={`${d} of ${r.length} lessons completed`} className="row" style={{ gap: 4, flexWrap: 'nowrap' }}><Ring value={d / r.length} /><span className="sr-only">{d} of {r.length} completed</span></span>
                          : <span className="mstage" title="Not built yet">Stage {m.stage}</span>}
                      </button>
                      {isOpen && <LessonList id={`mod-${m.n}`} lessons={lessons} activeId={activeId} />}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </nav>
      <div className="backdrop" onClick={() => setDrawer(false)} aria-hidden />

      <div className="main">
        <header className="topbar">
          <button className="ghost icon-btn" onClick={toggleSidebar} aria-label="Toggle curriculum" aria-expanded={!closed}><Icon name="menu" size={18} /></button>
          {closed && <Link href="/" className="brand" style={{ fontSize: 14 }}><span className="brand-mark" style={{ width: 26, height: 26, fontSize: 11 }}>01</span></Link>}
          <div className="crumb" aria-label="Location">
            {activeLesson && activeMod ? (<>
              <span>{pathOfModule(activeMod.n).short}</span><Icon name="chevronRight" size={12} />
              <span>Module {activeMod.n}</span><Icon name="chevronRight" size={12} />
              <b>{activeLesson.title}</b>
            </>) : <b>{path === '/review' ? 'Review' : path === '/playground' ? 'C playground' : 'Dashboard'}</b>}
          </div>
          <Search />
          <div className="tb-right">
            <div className="seg" role="group" aria-label="Workspace mode" title="Beginner shows only the essential execution controls; Advanced shows the full debugger">
              <button className={!prog.settings.advancedPanels ? 'on' : ''} aria-pressed={!prog.settings.advancedPanels} onClick={() => update(p => { p.settings.advancedPanels = false; })}>Beginner</button>
              <button className={prog.settings.advancedPanels ? 'on' : ''} aria-pressed={prog.settings.advancedPanels} onClick={() => update(p => { p.settings.advancedPanels = true; })}>Advanced</button>
            </div>
            <SettingsMenu />
            <button className="ghost icon-btn" onClick={() => update(p => { p.settings.theme = p.settings.theme === 'dark' ? 'light' : 'dark'; })}
              aria-label={prog.settings.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} title="Theme">
              <Icon name={prog.settings.theme === 'dark' ? 'sun' : 'moon'} />
            </button>
          </div>
        </header>
        <main id="main" tabIndex={-1} style={{ outline: 'none' }}>{children}</main>
      </div>
    </div>
  );
}

function SettingsMenu() {
  const prog = useProgress();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close); window.addEventListener('keydown', close);
    return () => { window.removeEventListener('mousedown', close); window.removeEventListener('keydown', close); };
  }, [open]);
  const s = prog.settings;
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="ghost icon-btn" aria-label="Settings" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(o => !o)} title="Settings"><Icon name="gear" /></button>
      {open && (
        <div className="search-pop" style={{ left: 'auto', right: 0, width: 260, padding: 14, top: 40 }} role="dialog" aria-label="Settings">
          <div className="stack" style={{ gap: 14 }}>
            <div><div className="sb-label" style={{ marginBottom: 6 }}>Workspace</div>
              <div className="seg" role="group" aria-label="Workspace mode">
                <button className={!s.advancedPanels ? 'on' : ''} aria-pressed={!s.advancedPanels} onClick={() => update(p => { p.settings.advancedPanels = false; })}>Beginner</button>
                <button className={s.advancedPanels ? 'on' : ''} aria-pressed={s.advancedPanels} onClick={() => update(p => { p.settings.advancedPanels = true; })}>Advanced</button>
              </div>
              <p className="tiny muted" style={{ margin: '6px 0 0' }}>Beginner: run, next/previous, play. Advanced: the full debugger.</p></div>
            <div><div className="sb-label" style={{ marginBottom: 6 }}>Theme</div>
              <div className="seg" role="group" aria-label="Theme">
                <button className={s.theme === 'dark' ? 'on' : ''} aria-pressed={s.theme === 'dark'} onClick={() => update(p => { p.settings.theme = 'dark'; })}><Icon name="moon" size={13} />Dark</button>
                <button className={s.theme === 'light' ? 'on' : ''} aria-pressed={s.theme === 'light'} onClick={() => update(p => { p.settings.theme = 'light'; })}><Icon name="sun" size={13} />Light</button>
              </div></div>
            <div><div className="sb-label" style={{ marginBottom: 6 }}>Animations</div>
              <div className="seg" role="group" aria-label="Animations">
                <button className={s.motion === 'full' ? 'on' : ''} aria-pressed={s.motion === 'full'} onClick={() => update(p => { p.settings.motion = 'full'; })}>On</button>
                <button className={s.motion === 'reduced' ? 'on' : ''} aria-pressed={s.motion === 'reduced'} onClick={() => update(p => { p.settings.motion = 'reduced'; })}>Reduced</button>
              </div></div>
          </div>
        </div>
      )}
    </div>
  );
}

function LessonList({ id, lessons, activeId }: { id: string; lessons: ReturnType<typeof readyLessons>; activeId: string | null }) {
  const prog = useProgress();
  const [allPlanned, setAllPlanned] = useState(false);
  const readyL = lessons.filter(l => l.status === 'ready');
  const plannedL = lessons.filter(l => l.status !== 'ready');
  const plannedShown = allPlanned || !readyL.length ? plannedL : plannedL.slice(0, 3);
  return (
    <ul className="sb-lessons" id={id}>
      {readyL.map(l => {
        const done = !!prog.completed[l.id];
        const active = l.id === activeId;
        return (
          <li key={l.id}>
            <Link href={`/learn/${l.id}`} className={`${active ? 'active' : ''} ${done ? 'done-l' : ''}`} aria-current={active ? 'page' : undefined}>
              <span className={`st ${done ? 'done' : active ? 'active' : ''}`}>{done && <Icon name="check" size={10} />}</span>
              <span>{l.title}<span className="sr-only">{done ? ' (completed)' : ''}</span></span>
              {prog.bookmarks.includes(l.id) && <Icon name="star" size={12} fill className="bm" label="bookmarked" />}
            </Link>
          </li>
        );
      })}
      {plannedShown.map(l => (
        <li key={l.id}>
          <span className="planned" title={`Planned for Stage ${l.plannedStage}: not built yet`}>
            <span className="st planned" /><span>{l.title}<span className="sr-only"> (planned)</span></span>
          </span>
        </li>
      ))}
      {plannedL.length > plannedShown.length && (
        <li className="more"><button className="ghost" onClick={() => setAllPlanned(true)}>+{plannedL.length - plannedShown.length} more planned topics</button></li>
      )}
    </ul>
  );
}

function Search() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [openPop, setOpenPop] = useState(false);
  const [sel, setSel] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return readyLessons().map(l => {
      const m = MODULES.find(x => x.n === l.module)!;
      const hay = `${l.title} ${l.summary} ${m.title} ${(l.terms ?? []).map(x => x.term).join(' ')}`.toLowerCase();
      const score = l.title.toLowerCase().includes(t) ? 2 : hay.includes(t) ? 1 : 0;
      return { l, m, score };
    }).filter(x => x.score).sort((a, b) => b.score - a.score).slice(0, 8);
  }, [q]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName);
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); ref.current?.focus(); }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  const go = (id: string) => { router.push(`/learn/${id}`); setQ(''); setOpenPop(false); ref.current?.blur(); };
  return (
    <div className="search" role="search">
      <Icon name="search" />
      <input ref={ref} value={q} placeholder="Search lessons and terms…" aria-label="Search lessons" aria-expanded={openPop && !!q} aria-controls="search-results"
        onChange={e => { setQ(e.target.value); setSel(0); setOpenPop(true); }} onFocus={() => setOpenPop(true)} onBlur={() => setTimeout(() => setOpenPop(false), 150)}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(results.length - 1, s + 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(0, s - 1)); }
          if (e.key === 'Enter' && results[sel]) go(results[sel].l.id);
          if (e.key === 'Escape') { setQ(''); ref.current?.blur(); }
        }} />
      <kbd>Ctrl K</kbd>
      {openPop && q.trim() && (
        <div className="search-pop" id="search-results" role="listbox">
          {results.length ? results.map((r, i) => (
            <a key={r.l.id} href={`/learn/${r.l.id}`} role="option" aria-selected={i === sel} className={i === sel ? 'sel' : ''}
              onMouseDown={e => { e.preventDefault(); go(r.l.id); }}>
              {r.l.title}<small>Module {r.m.n} · {r.m.title}</small>
            </a>
          )) : <div className="none">No lesson matches “{q}”.</div>}
        </div>
      )}
    </div>
  );
}
