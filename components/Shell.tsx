'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MODULES, readyLessons } from '@/content/catalog';
import { PATHS, pathOfModule } from '@/content/paths';
import type { CatalogLesson as Lesson, CatalogModule as ModuleDef } from '@/content/catalog';
import { update, useProgress } from '@/lib/progress';
import { setUi, useUi, SB_MIN, SB_MAX } from '@/lib/ui-prefs';
import { useToasts } from '@/lib/toast';
import { revealIn } from '@/lib/scroll';
import Icon, { type IconName } from './ui/Icon';

export function Ring({ value, size = 18, label }: { value: number; size?: number; label?: string }) {
  const r = (size - 3) / 2, c = 2 * Math.PI * r;
  return (
    <svg className="ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <circle className="track" cx={size / 2} cy={size / 2} r={r} />
      {value > 0 && <circle className="val" cx={size / 2} cy={size / 2} r={r} strokeDasharray={`${c * value} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} strokeLinecap="round" />}
    </svg>
  );
}

const NARROW = '(max-width: 1023px)';
function useNarrow() {
  const [n, setN] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    setN(mq.matches);
    const f = () => setN(mq.matches);
    mq.addEventListener('change', f); return () => mq.removeEventListener('change', f);
  }, []);
  return n;
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? '/';
  const prog = useProgress();
  const ui = useUi();
  const [drawer, setDrawer] = useState(false);      // phone/tablet: drawer open
  const narrow = useNarrow();
  const [view, setView] = useState<'all' | 'bookmarks'>('all');
  const activeId = path.startsWith('/learn/') ? path.split('/')[2] : null;
  const ready = readyLessons();
  const resumeId = prog.recent[0] ?? ready.find(l => !prog.completed[l.id])?.id;
  const focusModule = MODULES.find(m => m.lessons.some(l => l.id === (activeId ?? resumeId)))?.n;
  // expansion state is remembered across visits; the module of the active lesson is always opened
  const open = ui.sbExpanded;
  const setOpen = (f: (o: Record<string, boolean>) => Record<string, boolean>) => setUi({ sbExpanded: f(ui.sbExpanded) });
  const due = Object.values(prog.review).filter(r => r.due <= Date.now()).length;

  // only the active module is expanded by default; others open on demand
  useEffect(() => { if (focusModule && !ui.sbExpanded[focusModule]) setUi({ sbExpanded: { ...ui.sbExpanded, [focusModule]: true } }); }, [focusModule]); // eslint-disable-line react-hooks/exhaustive-deps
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
  // keep the active lesson visible inside the sidebar (never scrolls the page)
  useEffect(() => { revealIn(document.querySelector('.sb-scroll'), document.querySelector('.sb-lessons a.active')); }, [activeId, open, drawer]);

  const toggleSidebar = () => (narrow ? setDrawer(d => !d) : setUi({ sidebarClosed: !ui.sidebarClosed }));
  const sbOpen = narrow ? drawer : !ui.sidebarClosed;
  // a closed drawer (or collapsed sidebar) must not be reachable with Tab
  const sbRef = useRef<HTMLElement>(null);
  useEffect(() => { const el = sbRef.current; if (!el) return; if (sbOpen) el.removeAttribute('inert'); else el.setAttribute('inert', ''); }, [sbOpen]);
  const activeLesson = activeId ? ready.find(l => l.id === activeId) : undefined;
  const activeMod = activeLesson ? MODULES.find(m => m.n === activeLesson.module) : undefined;
  const pageName = path === '/review' ? 'Review' : path === '/playground' ? 'C playground' : path === '/curriculum' ? 'Curriculum overview' : path === '/labs' ? 'Interactive laboratories' : path === '/map' ? 'System map' : 'Dashboard';
  const sbWidth = Math.min(SB_MAX, Math.max(SB_MIN, ui.sbWidth || 288));

  return (
    <div className={`app ${ui.sidebarClosed ? 'sb-closed' : ''} ${drawer ? 'sb-open' : ''}`} style={{ '--sidebar-w': `${sbWidth}px` } as React.CSSProperties}>
      <a href="#main" className="skip">Skip to content</a>
      <nav className="sidebar" id="curriculum" aria-label="Curriculum" ref={sbRef}>
        <div className="sb-inner">
          <div className="sb-top">
            <div className="sb-brand-row">
              <Link href="/" className="brand"><span className="brand-mark" aria-hidden>01</span><span>Binary → Hardware<small>Systems programming lab</small></span></Link>
              <button className="ghost icon-btn sm sb-close" onClick={toggleSidebar} aria-label="Close curriculum"><Icon name="close" /></button>
            </div>
            <div className="sb-nav">
              <Link href="/" className={path === '/' ? 'on' : ''} aria-current={path === '/' ? 'page' : undefined}><Icon name="dashboard" />Dashboard</Link>
              <Link href="/review" className={path === '/review' ? 'on' : ''} aria-current={path === '/review' ? 'page' : undefined}><Icon name="repeat" />Review{due > 0 && <span className="count" aria-label={`${due} due`}>{due}</span>}</Link>
              <Link href="/playground" className={path === '/playground' ? 'on' : ''} aria-current={path === '/playground' ? 'page' : undefined}><Icon name="code" />C playground</Link>
              <Link href="/labs" className={path === '/labs' ? 'on' : ''} aria-current={path === '/labs' ? 'page' : undefined}><Icon name="flask" />Laboratories</Link>
              <Link href="/curriculum" className={path === '/curriculum' ? 'on' : ''} aria-current={path === '/curriculum' ? 'page' : undefined}><Icon name="list" />Curriculum overview</Link>
              <Link href="/map" className={path === '/map' ? 'on' : ''} aria-current={path === '/map' ? 'page' : undefined}><Icon name="map" />System map</Link>
            </div>
          </div>
          <div className="sb-filter">
            <span className="sb-label" id="curr-label">Curriculum</span>
            <div className="seg sm" role="group" aria-label="Show lessons">
              <button className={view === 'all' ? 'on' : ''} aria-pressed={view === 'all'} onClick={() => setView('all')}>All</button>
              <button className={view === 'bookmarks' ? 'on' : ''} aria-pressed={view === 'bookmarks'} onClick={() => setView('bookmarks')} aria-label={`Bookmarks (${prog.bookmarks.length})`}>
                <Icon name="star" size={12} />{prog.bookmarks.length}</button>
            </div>
          </div>
          <div className="sb-scroll" aria-labelledby="curr-label">
            {view === 'bookmarks' && prog.bookmarks.length === 0 && <p className="empty sb-empty">No bookmarks yet. Use the star on a lesson page.</p>}
            {PATHS.map(p => {
              const mods = MODULES.filter(m => p.modules.includes(m.n));
              const shown = mods.map(m => ({ m, lessons: view === 'all' ? m.lessons : m.lessons.filter(l => prog.bookmarks.includes(l.id)) })).filter(x => x.lessons.length);
              if (!shown.length) return null;
              const single = mods.length === 1;
              return (
                <section className="sb-path" key={p.id} aria-label={p.title} style={{ '--path': `var(--path-${p.id})` } as React.CSSProperties}>
                  {!single && <div className="sb-path-title"><Icon name={p.icon} size={15} />{p.title}</div>}
                  {shown.map(({ m, lessons }) => (
                    <ModuleRow key={m.n} m={m} lessons={lessons} activeId={activeId} isOpen={view === 'bookmarks' || !!open[m.n]}
                      onToggle={() => setOpen(o => ({ ...o, [m.n]: !o[m.n] }))} title={single ? p.title : m.title} icon={single ? p.icon : undefined} nested={!single} />
                  ))}
                </section>
              );
            })}
          </div>
        </div>
        {!narrow && sbOpen && <SidebarResizer width={sbWidth} />}
      </nav>
      <div className="backdrop" onClick={() => setDrawer(false)} aria-hidden />

      <div className="main">
        <header className="topbar">
          <button className="ghost icon-btn" onClick={toggleSidebar} aria-label={sbOpen ? 'Hide curriculum' : 'Show curriculum'} aria-expanded={sbOpen} aria-controls="curriculum" data-tip="Curriculum" data-tip-pos="right">
            <Icon name="menu" size={18} /></button>
          <nav className="crumb" aria-label="Breadcrumb">
            {activeLesson && activeMod ? (<>
              <span className="crumb-path" title={pathOfModule(activeMod.n).title}>{pathOfModule(activeMod.n).short}</span><Icon name="chevronRight" size={13} />
              <span className="crumb-mod" title={activeMod.title}>{activeMod.title}</span><Icon name="chevronRight" size={13} />
              <b aria-current="page" title={activeLesson.title}>{activeLesson.title}</b>
            </>) : <b aria-current="page">{pageName}</b>}
          </nav>
          <div className="tb-right">
            <Search />
            <div className="seg mode-seg" role="group" aria-label="Workspace mode">
              <button className={!prog.settings.advancedPanels ? 'on' : ''} aria-pressed={!prog.settings.advancedPanels} onClick={() => update(p => { p.settings.advancedPanels = false; })}
                data-tip="Essential controls only">Beginner</button>
              <button className={prog.settings.advancedPanels ? 'on' : ''} aria-pressed={prog.settings.advancedPanels} onClick={() => update(p => { p.settings.advancedPanels = true; })}
                data-tip="Full debugger" data-tip-pos="left">Advanced</button>
            </div>
            <button className="ghost icon-btn" onClick={() => update(p => { p.settings.theme = p.settings.theme === 'dark' ? 'light' : 'dark'; })}
              aria-label={prog.settings.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} data-tip={prog.settings.theme === 'dark' ? 'Light theme' : 'Dark theme'} data-tip-pos="left">
              <Icon name={prog.settings.theme === 'dark' ? 'sun' : 'moon'} />
            </button>
            <SettingsMenu />
          </div>
        </header>
        <main id="main" tabIndex={-1}>{children}</main>
      </div>
      <Toaster />
    </div>
  );
}

function ModuleRow({ m, lessons, activeId, isOpen, onToggle, title, icon, nested }: {
  m: ModuleDef; lessons: Lesson[]; activeId: string | null; isOpen: boolean; onToggle: () => void; title: string; icon?: IconName; nested: boolean;
}) {
  const prog = useProgress();
  const r = m.lessons.filter(l => l.status === 'ready');
  const d = r.filter(l => prog.completed[l.id]).length;
  const planned = r.length === 0;
  return (
    <div className={`sb-mod ${planned ? 'planned' : ''} ${nested ? 'nested' : ''}`}>
      <button onClick={onToggle} aria-expanded={isOpen} aria-controls={`mod-${m.n}`} title={`Module ${m.n}: ${m.title}`}>
        {icon && <Icon name={icon} size={15} className="mod-icon" />}
        <span className="mtitle">{title}</span>
        {planned
          ? <span className="mstage"><Icon name="lock" size={11} />Stage {m.stage}</span>
          : <span className="mprog"><span className="mcount">{d}/{r.length}</span><Ring value={d / r.length} size={16} label={`${d} of ${r.length} lessons completed`} /></span>}
        <Icon name="chevronRight" size={14} className="chev" />
      </button>
      {isOpen && <LessonList id={`mod-${m.n}`} lessons={lessons} activeId={activeId} />}
    </div>
  );
}

function LessonList({ id, lessons, activeId }: { id: string; lessons: Lesson[]; activeId: string | null }) {
  const prog = useProgress();
  const [allPlanned, setAllPlanned] = useState(false);
  const readyL = lessons.filter(l => l.status === 'ready');
  const plannedL = lessons.filter(l => l.status !== 'ready');
  const plannedShown = allPlanned ? plannedL : plannedL.slice(0, readyL.length ? 2 : 5);
  return (
    <ul className="sb-lessons" id={id}>
      {readyL.map(l => {
        const done = !!prog.completed[l.id];
        const started = !done && !!prog.started?.[l.id];
        const active = l.id === activeId;
        return (
          <li key={l.id}>
            <Link href={`/learn/${l.id}`} className={`${active ? 'active' : ''} ${done ? 'done-l' : ''}`} aria-current={active ? 'page' : undefined} title={l.title}>
              <span className={`lst ${done ? 'done' : ''}`} aria-hidden>{done ? <Icon name="check" size={13} /> : <span className={`lst-dot ${started ? 'half' : ''}`} />}</span>
              <span className="lt">{l.title}</span>
              {done && <span className="sr-only">(completed)</span>}{started && <span className="sr-only">(in progress)</span>}
              {prog.bookmarks.includes(l.id) && <Icon name="star" size={12} fill className="bm" label="bookmarked" />}
            </Link>
          </li>
        );
      })}
      {plannedShown.length > 0 && readyL.length > 0 && <li className="sb-sub" aria-hidden>Planned</li>}
      {plannedShown.map(l => (
        <li key={l.id}>
          <span className="planned" title={`${l.title} — planned for stage ${l.plannedStage}`}>
            <span className="lst" aria-hidden><span className="lst-dot dashed" /></span><span className="lt">{l.title}</span><span className="sr-only">(planned)</span>
          </span>
        </li>
      ))}
      {plannedL.length > plannedShown.length && (
        <li className="more"><button className="ghost small" onClick={() => setAllPlanned(true)}>Show {plannedL.length - plannedShown.length} more planned</button></li>
      )}
    </ul>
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
    <div ref={ref} className="menu-anchor">
      <button className="ghost icon-btn" aria-label="Settings" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(o => !o)} data-tip="Settings" data-tip-pos="left"><Icon name="gear" /></button>
      {open && (
        <div className="popover settings-pop" role="dialog" aria-label="Settings">
          <div className="set-row"><span className="sb-label">Workspace</span>
            <div className="seg" role="group" aria-label="Workspace mode">
              <button className={!s.advancedPanels ? 'on' : ''} aria-pressed={!s.advancedPanels} onClick={() => update(p => { p.settings.advancedPanels = false; })}>Beginner</button>
              <button className={s.advancedPanels ? 'on' : ''} aria-pressed={s.advancedPanels} onClick={() => update(p => { p.settings.advancedPanels = true; })}>Advanced</button>
            </div>
            <p className="tiny muted">Beginner: run, previous/next, play. Advanced: the full debugger.</p></div>
          <div className="set-row"><span className="sb-label">Theme</span>
            <div className="seg" role="group" aria-label="Theme">
              <button className={s.theme === 'dark' ? 'on' : ''} aria-pressed={s.theme === 'dark'} onClick={() => update(p => { p.settings.theme = 'dark'; })}><Icon name="moon" size={13} />Dark</button>
              <button className={s.theme === 'light' ? 'on' : ''} aria-pressed={s.theme === 'light'} onClick={() => update(p => { p.settings.theme = 'light'; })}><Icon name="sun" size={13} />Light</button>
            </div></div>
          <div className="set-row"><span className="sb-label">Animations</span>
            <div className="seg" role="group" aria-label="Animations">
              <button className={s.motion === 'full' ? 'on' : ''} aria-pressed={s.motion === 'full'} onClick={() => update(p => { p.settings.motion = 'full'; })}>On</button>
              <button className={s.motion === 'reduced' ? 'on' : ''} aria-pressed={s.motion === 'reduced'} onClick={() => update(p => { p.settings.motion = 'reduced'; })}>Reduced</button>
            </div>
            <p className="tiny muted">Your operating system’s reduced-motion setting is always respected.</p></div>
        </div>
      )}
    </div>
  );
}

function Toaster() {
  const items = useToasts();
  return (
    <div className="toaster" role="status" aria-live="polite">
      {items.map(t => (
        <div key={t.id} className={`toast ${t.tone}`}><Icon name={t.tone === 'err' ? 'warn' : t.tone === 'info' ? 'info' : 'check'} size={15} />{t.text}</div>
      ))}
    </div>
  );
}

function Search() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [openPop, setOpenPop] = useState(false);
  const [sel, setSel] = useState(0);
  const [expanded, setExpanded] = useState(false);   // compact header: the search field opens over the header
  const ref = useRef<HTMLInputElement>(null);
  const openSearch = () => { setExpanded(true); requestAnimationFrame(() => ref.current?.focus()); };
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return readyLessons().map(l => {
      const m = MODULES.find(x => x.n === l.module)!;
      const hay = `${l.title} ${l.summary} ${m.title} ${l.terms.join(' ')}`.toLowerCase();
      const score = l.title.toLowerCase().includes(t) ? 2 : hay.includes(t) ? 1 : 0;
      return { l, m, score };
    }).filter(x => x.score).sort((a, b) => b.score - a.score).slice(0, 8);
  }, [q]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName);
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); openSearch(); }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  const go = (id: string) => { router.push(`/learn/${id}`); setQ(''); setOpenPop(false); setExpanded(false); ref.current?.blur(); };
  const showPop = openPop && !!q.trim();
  return (
    <>
    <button className="ghost icon-btn search-trigger" onClick={openSearch} aria-label="Search lessons (Ctrl K)" data-tip="Search (Ctrl K)" aria-expanded={expanded}><Icon name="search" /></button>
    <div className={`search ${expanded ? 'open' : ''}`} role="search">
      <Icon name="search" />
      <input ref={ref} value={q} placeholder="Search lessons and terms" aria-label="Search lessons" role="combobox" aria-expanded={showPop} aria-controls="search-results"
        aria-activedescendant={showPop && results[sel] ? `sr-${results[sel].l.id}` : undefined} aria-autocomplete="list"
        onChange={e => { setQ(e.target.value); setSel(0); setOpenPop(true); }} onFocus={() => setOpenPop(true)} onBlur={() => setTimeout(() => { setOpenPop(false); setExpanded(false); }, 150)}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(results.length - 1, s + 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(0, s - 1)); }
          if (e.key === 'Enter' && results[sel]) go(results[sel].l.id);
          if (e.key === 'Escape') { setQ(''); setExpanded(false); ref.current?.blur(); }
        }} />
      <kbd aria-hidden>Ctrl K</kbd>
      {showPop && (
        <div className="popover search-pop" id="search-results" role="listbox" aria-label="Search results">
          {results.length ? results.map((r, i) => (
            <a key={r.l.id} id={`sr-${r.l.id}`} href={`/learn/${r.l.id}`} role="option" aria-selected={i === sel} className={i === sel ? 'sel' : ''}
              onMouseDown={e => { e.preventDefault(); go(r.l.id); }} onMouseEnter={() => setSel(i)}>
              <span>{r.l.title}</span><small>{pathOfModule(r.m.n).title} · {r.m.title}</small>
            </a>
          )) : <div className="none">No lesson matches “{q}”.</div>}
        </div>
      )}
    </div>
    </>
  );
}

/** Drag (or use the arrow keys on) the sidebar's right edge to set its width; the width is remembered. */
function SidebarResizer({ width }: { width: number }) {
  const set = (w: number) => setUi({ sbWidth: Math.round(Math.min(SB_MAX, Math.max(SB_MIN, w))) });
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    const x0 = e.clientX, w0 = width;
    document.documentElement.classList.add('resizing');
    const move = (ev: PointerEvent) => set(w0 + ev.clientX - x0);
    const up = () => { document.documentElement.classList.remove('resizing'); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  return (
    <div className="sb-resize" role="separator" aria-orientation="vertical" aria-label="Resize curriculum sidebar" tabIndex={0}
      aria-valuemin={SB_MIN} aria-valuemax={SB_MAX} aria-valuenow={width} onPointerDown={down} onDoubleClick={() => set(288)}
      onKeyDown={e => { if (e.key === 'ArrowLeft') { e.preventDefault(); set(width - 16); } if (e.key === 'ArrowRight') { e.preventDefault(); set(width + 16); } }} />
  );
}
