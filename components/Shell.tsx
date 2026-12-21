'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { readyLessons } from '@/content/catalog';
import { COURSES, courseOf, courseById, type Course } from '@/content/courses';
import { update, useProgress } from '@/lib/progress';
import { setUi, useUi, SB_MIN, SB_MAX } from '@/lib/ui-prefs';
import { useToasts } from '@/lib/toast';
import { revealIn } from '@/lib/scroll';
import Icon from './ui/Icon';

/** the reference entries the search box looks through: id, name, category, summary and extra words */
export interface RefLite { id: string; name: string; cat: string; summary: string; aliases?: string[] }
const RefIndex = createContext<RefLite[]>([]);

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

const NAV = [
  { href: '/learn', label: 'Learn', match: (p: string) => p.startsWith('/learn') || p === '/curriculum' || p === '/map' },
  { href: '/reference', label: 'Reference', match: (p: string) => p.startsWith('/reference') },
  { href: '/practice', label: 'Practice', match: (p: string) => p.startsWith('/practice') || p === '/labs' },
  { href: '/playground', label: 'Playground', match: (p: string) => p === '/playground' },
  { href: '/my', label: 'My Learning', match: (p: string) => p === '/my' || p === '/review' },
];

export default function Shell({ children, refIndex }: { children: React.ReactNode; refIndex: RefLite[] }) {
  const path = usePathname() ?? '/';
  const prog = useProgress();
  const ui = useUi();
  const narrow = useNarrow();
  const [drawer, setDrawer] = useState(false);
  const activeId = path.startsWith('/learn/') ? path.split('/')[2] : null;
  const lessonPage = !!activeId && !!courseOf(activeId);
  const due = Object.values(prog.review).filter(r => r.due <= Date.now()).length;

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

  // the tutorial sidebar: beside the lesson on wide screens (collapsible), a drawer on narrow ones
  const sbOpen = narrow ? drawer : lessonPage && !ui.sidebarClosed;
  const sbRef = useRef<HTMLElement>(null);
  useEffect(() => { const el = sbRef.current; if (!el) return; if (sbOpen) el.removeAttribute('inert'); else el.setAttribute('inert', ''); }, [sbOpen]);
  const sbWidth = Math.min(SB_MAX, Math.max(SB_MIN, ui.sbWidth || 288));
  const toggleSidebar = () => (narrow ? setDrawer(d => !d) : setUi({ sidebarClosed: !ui.sidebarClosed }));

  return (
    <RefIndex.Provider value={refIndex}>
      <div className={`app ${lessonPage ? 'has-sb' : 'no-sb'} ${lessonPage && ui.sidebarClosed ? 'sb-closed' : ''} ${drawer ? 'sb-open' : ''}`}
        style={{ '--sidebar-w': `${sbWidth}px` } as React.CSSProperties}>
        <a href="#main" className="skip">Skip to content</a>
        <header className="topnav">
          {(lessonPage || narrow) && (
            <button className="ghost icon-btn nav-menu" onClick={toggleSidebar} aria-expanded={sbOpen} aria-controls="tutorial-nav"
              aria-label={narrow ? (drawer ? 'Close menu' : 'Open menu') : sbOpen ? 'Hide lesson list' : 'Show lesson list'} data-tip={narrow ? 'Menu' : 'Lesson list'} data-tip-pos="right">
              <Icon name="menu" size={18} /></button>
          )}
          <Link href="/" className="brand" aria-label="Binary to Hardware, home"><span className="brand-mark" aria-hidden>01</span><span className="brand-name">Binary → Hardware</span></Link>
          <nav className="primary-nav" aria-label="Main">
            {NAV.map(n => (
              <Link key={n.href} href={n.href} className={n.match(path) ? 'on' : ''} aria-current={n.match(path) ? 'page' : undefined}>
                {n.label}{n.href === '/my' && due > 0 && <span className="count" aria-label={`${due} reviews due`}>{due}</span>}
              </Link>
            ))}
          </nav>
          <div className="tn-right">
            <SearchBox variant="nav" />
            <button className="ghost icon-btn" onClick={() => update(p => { p.settings.theme = p.settings.theme === 'dark' ? 'light' : 'dark'; })}
              aria-label={prog.settings.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} data-tip={prog.settings.theme === 'dark' ? 'Light theme' : 'Dark theme'} data-tip-pos="left">
              <Icon name={prog.settings.theme === 'dark' ? 'sun' : 'moon'} />
            </button>
            <SettingsMenu />
          </div>
        </header>

        <div className="app-frame">
          {(lessonPage || narrow) && (
            <nav className="sidebar" id="tutorial-nav" aria-label={lessonPage ? 'Course lessons' : 'Menu'} ref={sbRef}>
              {narrow && (
                <div className="drawer-nav">
                  {NAV.map(n => <Link key={n.href} href={n.href} className={n.match(path) ? 'on' : ''} aria-current={n.match(path) ? 'page' : undefined}>{n.label}</Link>)}
                </div>
              )}
              {lessonPage && <TutorialNav activeId={activeId!} onHide={toggleSidebar} narrow={narrow} />}
              {!narrow && lessonPage && <SidebarResizer width={sbWidth} />}
            </nav>
          )}
          <div className="backdrop" onClick={() => setDrawer(false)} aria-hidden />
          <main id="main" tabIndex={-1}>{children}</main>
        </div>
        <Toaster />
      </div>
    </RefIndex.Provider>
  );
}

/** One course's lessons in topic groups, with a course switcher and a filter. */
function TutorialNav({ activeId, onHide, narrow }: { activeId: string; onHide: () => void; narrow: boolean }) {
  const prog = useProgress();
  const ui = useUi();
  const own = courseOf(activeId)!;
  const [courseId, setCourseId] = useState(own.id);
  const [q, setQ] = useState('');
  useEffect(() => { setCourseId(own.id); setQ(''); }, [own.id]);
  const course = courseById(courseId) ?? own;
  const collapsed = ui.sbExpanded;    // here: group key → collapsed
  const t = q.trim().toLowerCase();
  const done = course.lessons.filter(l => prog.completed[l.id]).length;
  // keep the current lesson visible inside the list (never scrolls the page)
  useEffect(() => { revealIn(document.querySelector('.tn-scroll'), document.querySelector('.tn-lessons a.active')); }, [activeId, courseId]);

  return (
    <div className="tn">
      <div className="tn-head">
        <CourseSwitcher course={course} onPick={c => { setCourseId(c.id); setQ(''); }} />
        {!narrow && <button className="ghost icon-btn sm" onClick={onHide} aria-label="Hide lesson list" data-tip="Hide" data-tip-pos="left"><Icon name="panelRightOpen" size={16} /></button>}
      </div>
      <div className="tn-meta">
        <span>{done} of {course.lessons.length} lessons done</span>
        <div className="bar" aria-hidden><div style={{ width: `${(done / course.lessons.length) * 100}%` }} /></div>
      </div>
      <div className="tn-filter">
        <Icon name="search" size={14} />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Filter lessons" aria-label={`Filter the lessons of ${course.title}`} />
        {q && <button className="ghost icon-btn sm" onClick={() => setQ('')} aria-label="Clear filter"><Icon name="close" size={13} /></button>}
      </div>
      <div className="tn-scroll">
        {course.groups.map(g => {
          const lessons = t ? g.lessons.filter(l => l.title.toLowerCase().includes(t)) : g.lessons;
          if (!lessons.length) return null;
          const key = `${course.id}:${g.title}`;
          const isOpen = !!t || !collapsed[key];
          const gd = g.lessons.filter(l => prog.completed[l.id]).length;
          return (
            <section key={key} className="tn-group">
              <button className="tn-group-h" aria-expanded={isOpen} onClick={() => setUi({ sbExpanded: { ...collapsed, [key]: isOpen } })}>
                <Icon name="chevronRight" size={13} className="chev" /><span>{g.title}</span><small>{gd}/{g.lessons.length}</small>
              </button>
              {isOpen && (
                <ul className="tn-lessons">
                  {lessons.map(l => {
                    const d = !!prog.completed[l.id], active = l.id === activeId;
                    return (
                      <li key={l.id}>
                        <Link href={`/learn/${l.id}`} className={`${active ? 'active' : ''} ${d ? 'done' : ''}`} aria-current={active ? 'page' : undefined}>
                          <span className="tn-title">{l.title}</span>
                          {d && <Icon name="check" size={13} className="tn-done" label="completed" />}
                          {prog.bookmarks.includes(l.id) && <Icon name="star" size={12} fill className="bm" label="bookmarked" />}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
        {t && !course.lessons.some(l => l.title.toLowerCase().includes(t)) && <p className="tn-empty">No lesson in this course matches “{q}”.</p>}
      </div>
      <div className="tn-foot"><Link href="/learn">All courses</Link><Link href="/curriculum">Curriculum overview</Link></div>
    </div>
  );
}

function CourseSwitcher({ course, onPick }: { course: Course; onPick: (c: Course) => void }) {
  const prog = useProgress();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const listId = useId();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('mousedown', close); window.addEventListener('keydown', close);
    return () => { window.removeEventListener('mousedown', close); window.removeEventListener('keydown', close); };
  }, [open]);
  return (
    <div className="course-sw" ref={ref}>
      <button className="course-sw-btn" aria-expanded={open} aria-controls={listId} aria-haspopup="true" onClick={() => setOpen(o => !o)}>
        <Icon name={course.icon} size={16} /><span><small>Course</small>{course.title}</span><Icon name="chevronDown" size={14} className="chev" />
      </button>
      {open && (
        <ul className="popover course-list" id={listId} aria-label="Courses">
          {COURSES.map(c => {
            const d = c.lessons.filter(l => prog.completed[l.id]).length;
            return (
              <li key={c.id}>
                <button className={c.id === course.id ? 'on' : ''} aria-current={c.id === course.id ? 'true' : undefined} onClick={() => { onPick(c); setOpen(false); }}>
                  <Icon name={c.icon} size={15} /><span>{c.title}</span><small>{d ? `${d}/${c.lessons.length}` : c.lessons.length}</small>
                </button>
              </li>
            );
          })}
        </ul>
      )}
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
  const guided = (s.lessonMode ?? 'full') === 'guided';
  return (
    <div ref={ref} className="menu-anchor">
      <button className="ghost icon-btn" aria-label="Settings" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(o => !o)} data-tip="Settings" data-tip-pos="left"><Icon name="gear" /></button>
      {open && (
        <div className="popover settings-pop" role="dialog" aria-label="Settings">
          <div className="set-row"><span className="sb-label">Theme</span>
            <div className="seg" role="group" aria-label="Theme">
              <button className={s.theme === 'light' ? 'on' : ''} aria-pressed={s.theme === 'light'} onClick={() => update(p => { p.settings.theme = 'light'; })}><Icon name="sun" size={13} />Light</button>
              <button className={s.theme === 'dark' ? 'on' : ''} aria-pressed={s.theme === 'dark'} onClick={() => update(p => { p.settings.theme = 'dark'; })}><Icon name="moon" size={13} />Dark</button>
            </div></div>
          <div className="set-row"><span className="sb-label">Code workspace</span>
            <div className="seg" role="group" aria-label="Code workspace mode">
              <button className={!s.advancedPanels ? 'on' : ''} aria-pressed={!s.advancedPanels} onClick={() => update(p => { p.settings.advancedPanels = false; })}>Learn</button>
              <button className={s.advancedPanels ? 'on' : ''} aria-pressed={s.advancedPanels} onClick={() => update(p => { p.settings.advancedPanels = true; })}>Debug</button>
            </div>
            <p className="tiny muted">Learn: run, previous/next and the visual explanation. Debug: breakpoints, step over/out, watchpoints, registers and memory.</p></div>
          <div className="set-row"><span className="sb-label">Lesson layout</span>
            <div className="seg" role="group" aria-label="Lesson layout">
              <button className={!guided ? 'on' : ''} aria-pressed={!guided} onClick={() => update(p => { p.settings.lessonMode = 'full'; })}>One page</button>
              <button className={guided ? 'on' : ''} aria-pressed={guided} onClick={() => update(p => { p.settings.lessonMode = 'guided'; })}>One section at a time</button>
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

const CAT_NAME: Record<string, string> = { keyword: 'Keyword', operator: 'Operator', type: 'Data type', format: 'Format specifier', function: 'Function', syscall: 'System call' };

/** Search over lessons and reference entries. `nav`: compact, in the top bar (Ctrl K / "/" focus it); `hero`: large, on the home page. */
export function SearchBox({ variant }: { variant: 'nav' | 'hero' }) {
  const router = useRouter();
  const refs = useContext(RefIndex);
  const [q, setQ] = useState('');
  const [openPop, setOpenPop] = useState(false);
  const [sel, setSel] = useState(0);
  const [expanded, setExpanded] = useState(false);   // narrow top bar: the field opens over the bar
  const ref = useRef<HTMLInputElement>(null);
  const uid = useId();
  const openSearch = () => { setExpanded(true); requestAnimationFrame(() => ref.current?.focus()); };
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    const lessons = readyLessons().map(l => {
      const hay = `${l.title} ${l.summary} ${l.terms.join(' ')}`.toLowerCase();
      const score = l.title.toLowerCase().startsWith(t) ? 3 : l.title.toLowerCase().includes(t) ? 2 : hay.includes(t) ? 1 : 0;
      return { href: `/learn/${l.id}`, title: l.title, sub: `Lesson · ${courseOf(l.id)?.title ?? ''}`, score };
    });
    const entries = refs.map(r => {
      const name = r.name.toLowerCase();
      const score = name === t ? 5 : name.startsWith(t) ? 4 : (r.aliases ?? []).some(a => a.toLowerCase().includes(t)) ? 2 : `${r.summary}`.toLowerCase().includes(t) ? 1 : 0;
      return { href: `/reference/${r.id}`, title: r.name, sub: `${CAT_NAME[r.cat] ?? 'Reference'} · ${r.summary}`, score };
    });
    return [...entries, ...lessons].filter(x => x.score).sort((a, b) => b.score - a.score).slice(0, variant === 'hero' ? 10 : 8);
  }, [q, refs, variant]);
  useEffect(() => {
    if (variant !== 'nav') return;
    const k = (e: KeyboardEvent) => {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName) || (e.target as HTMLElement).isContentEditable;
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); openSearch(); }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [variant]);
  const go = (href: string) => { router.push(href); setQ(''); setOpenPop(false); setExpanded(false); ref.current?.blur(); };
  const showPop = openPop && !!q.trim();
  return (
    <>
      {variant === 'nav' && <button className="ghost icon-btn search-trigger" onClick={openSearch} aria-label="Search (Ctrl K)" data-tip="Search (Ctrl K)" aria-expanded={expanded}><Icon name="search" /></button>}
      <div className={`search ${variant} ${expanded ? 'open' : ''}`} role="search">
        <Icon name="search" size={variant === 'hero' ? 20 : 16} />
        <input ref={ref} value={q} placeholder={variant === 'hero' ? 'Search tutorials and the reference: pointers, printf, malloc, fork…' : 'Search'}
          aria-label="Search lessons and the reference" role="combobox" aria-expanded={showPop} aria-controls={`${uid}-results`}
          aria-activedescendant={showPop && results[sel] ? `${uid}-r${sel}` : undefined} aria-autocomplete="list"
          onChange={e => { setQ(e.target.value); setSel(0); setOpenPop(true); }} onFocus={() => setOpenPop(true)} onBlur={() => setTimeout(() => { setOpenPop(false); setExpanded(false); }, 150)}
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(results.length - 1, s + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(0, s - 1)); }
            if (e.key === 'Enter' && results[sel]) go(results[sel].href);
            if (e.key === 'Escape') { setQ(''); setExpanded(false); ref.current?.blur(); }
          }} />
        {variant === 'nav' && <kbd aria-hidden>Ctrl K</kbd>}
        {showPop && (
          <div className="popover search-pop" id={`${uid}-results`} role="listbox" aria-label="Search results">
            {results.length ? results.map((r, i) => (
              <a key={r.href} id={`${uid}-r${i}`} href={r.href} role="option" aria-selected={i === sel} className={i === sel ? 'sel' : ''}
                onMouseDown={e => { e.preventDefault(); go(r.href); }} onMouseEnter={() => setSel(i)}>
                <span>{r.title}</span><small>{r.sub}</small>
              </a>
            )) : <div className="none">Nothing matches “{q}”.</div>}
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
    <div className="sb-resize" role="separator" aria-orientation="vertical" aria-label="Resize lesson list" tabIndex={0}
      aria-valuemin={SB_MIN} aria-valuemax={SB_MAX} aria-valuenow={width} onPointerDown={down} onDoubleClick={() => set(288)}
      onKeyDown={e => { if (e.key === 'ArrowLeft') { e.preventDefault(); set(width - 16); } if (e.key === 'ArrowRight') { e.preventDefault(); set(width + 16); } }} />
  );
}
