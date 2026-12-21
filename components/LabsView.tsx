'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { MODULES } from '@/content/catalog';
import { LAB_CATEGORIES, type CatalogLesson, type LabCategory } from '@/content/catalog-types';
import { recommendLabs } from '@/lib/learner';
import { toggleLabBookmark, useProgress } from '@/lib/progress';
import Icon from './ui/Icon';

type Lab = CatalogLesson & { lab: NonNullable<CatalogLesson['lab']> };
const ALL: Lab[] = MODULES.flatMap(m => m.lessons.filter((l): l is Lab => l.status === 'ready' && !!l.lab));
const EXEC_LABEL = { real: 'Real gcc + gdb', sim: 'Simulated', none: 'No program' } as const;
const PAGE = 24;

/** Every interactive lab, searchable and filterable; each card opens the lab inside its lesson. */
export default function LabsView({ embedded = false }: { embedded?: boolean }) {
  const prog = useProgress();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<LabCategory | ''>('');
  const [level, setLevel] = useState('');
  const [exec, setExec] = useState('');
  const [status, setStatus] = useState<'' | 'done' | 'todo' | 'saved'>('');
  const [shown, setShown] = useState(PAGE);

  // the category can come from the URL (/labs?category=SONiC), so the homepage can link straight to one
  useEffect(() => {
    const c = new URLSearchParams(location.search).get('category');
    if (c && (LAB_CATEGORIES as readonly string[]).includes(c)) setCat(c as LabCategory);
  }, []);
  useEffect(() => { setShown(PAGE); }, [q, cat, level, exec, status]);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = useMemo(() => ALL.filter(l =>
    (!cat || l.lab.category === cat) && (!level || l.level === level) && (!exec || l.exec === exec)
    && (!status || (status === 'done' ? !!prog.completed[l.id] : status === 'todo' ? !prog.completed[l.id] : prog.labBookmarks.includes(l.id)))
    && words.every(w => `${l.title} ${l.lab.objective} ${l.summary} ${l.terms.join(' ')} ${l.lab.category}`.toLowerCase().includes(w)),
  ).map(l => {
    // rank: words in the title first, then glossary terms, then the description
    const t = l.title.toLowerCase(), terms = l.terms.join(' ').toLowerCase();
    return { l, score: words.reduce((n, w) => n + (t.includes(w) ? 4 : terms.includes(w) ? 2 : 1), 0) };
  }).sort((a, b) => b.score - a.score).map(x => x.l),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [q, cat, level, exec, status, prog.completed, prog.labBookmarks]);
  const counts = useMemo(() => Object.fromEntries(LAB_CATEGORIES.map(c => [c, ALL.filter(l => l.lab.category === c).length])), []);
  const recent = prog.recentLabs.map(id => ALL.find(l => l.id === id)).filter((l): l is Lab => !!l).slice(0, 6);
  const filtered = q || cat || level || exec || status;
  const suggested = recommendLabs(MODULES, prog, 3);
  const done = ALL.filter(l => prog.completed[l.id]).length;

  return (
    <div className={embedded ? 'labs-page' : 'page labs-page'}>
      <div className="page-head">
        {embedded ? <h2>Interactive laboratories</h2> : <h1>Interactive laboratories</h1>}
        <p>{ALL.length} labs across {LAB_CATEGORIES.length} topics. Each one opens inside its lesson, next to the explanation it belongs to. {done > 0 && `You have completed the lessons of ${done}.`}</p>
      </div>

      {recent.length > 0 && !filtered && (
        <section className="labs-recent" aria-labelledby="lr-h">
          <h2 id="lr-h" className="block-h">Recently used</h2>
          <div className="labs-strip">{recent.map(l => <Link key={l.id} href={`/learn/${l.id}#visualize`} className="chip"><Icon name="eye" size={13} />{l.title}</Link>)}</div>
        </section>
      )}

      {suggested.length > 0 && !filtered && (
        <section className="labs-recent" aria-labelledby="ls-h">
          <h2 id="ls-h" className="block-h">Recommended for you <span className="small faint">· prerequisites done{prog.goal ? ', on your roadmap' : ''}</span></h2>
          <div className="labs-strip">{suggested.map(l => <Link key={l.id} href={`/learn/${l.id}#visualize`} className="chip"><Icon name="target" size={13} />{l.title}</Link>)}</div>
        </section>
      )}

      <div className="labs-filters" role="search">
        <label className="labs-q"><Icon name="search" size={15} />
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search labs: pointer, ARP, TCAM, malloc…" aria-label="Search labs" /></label>
        <select value={cat} onChange={e => setCat(e.target.value as LabCategory | '')} aria-label="Category">
          <option value="">All topics</option>{LAB_CATEGORIES.map(c => <option key={c} value={c}>{c} ({counts[c]})</option>)}</select>
        <select value={level} onChange={e => setLevel(e.target.value)} aria-label="Difficulty">
          <option value="">Any difficulty</option><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select>
        <select value={exec} onChange={e => setExec(e.target.value)} aria-label="How the lesson program runs">
          <option value="">Any execution</option><option value="sim">Simulated in the browser</option><option value="real">Real gcc + gdb</option><option value="none">No program</option></select>
        <select value={status} onChange={e => setStatus(e.target.value as typeof status)} aria-label="Progress">
          <option value="">Any progress</option><option value="todo">Not completed</option><option value="done">Completed</option><option value="saved">Bookmarked</option></select>
        {filtered && <button className="ghost small" onClick={() => { setQ(''); setCat(''); setLevel(''); setExec(''); setStatus(''); }}>Clear</button>}
      </div>

      <p className="small muted" role="status" aria-live="polite">{list.length === ALL.length ? `${ALL.length} labs` : `${list.length} of ${ALL.length} labs`}</p>

      {list.length === 0 ? (
        <div className="empty-card"><Icon name="search" size={18} /><span><b>No lab matches{q ? ` “${q}”` : ''}</b>Try fewer or shorter words (for example “pointer” instead of “pointers to structs”), or clear the filters.{status === 'saved' && ' Bookmark a lab with its star to find it here.'}
          {filtered && <> <button className="ghost small" onClick={() => { setQ(''); setCat(''); setLevel(''); setExec(''); setStatus(''); }}>Clear search and filters</button></>}</span></div>
      ) : (
        <ul className="labs-grid">
          {list.slice(0, shown).map(l => {
            const isDone = !!prog.completed[l.id]; const saved = prog.labBookmarks.includes(l.id);
            return (
              <li key={l.id} className={`lab-card ${isDone ? 'done' : ''}`}>
                <Link href={`/learn/${l.id}#visualize`} className="lab-card-main">
                  <span className="lab-cat">{l.lab.category}</span>
                  <b>{l.title}</b>
                  <small>{l.lab.objective}</small>
                </Link>
                <div className="lab-card-foot">
                  <span className="tag sm">{l.level}</span>
                  <span className="tag sm" data-tip="Estimated time for the whole lesson; the lab alone takes a few minutes"><Icon name="clock" size={11} />{l.minutes} min</span>
                  {l.exec !== 'none' && <span className={`tag sm ${l.exec === 'real' ? 'real' : 'sim'}`} data-tip="How the lesson's C program runs">{EXEC_LABEL[l.exec]}</span>}
                  {isDone && <span className="tag sm data"><Icon name="check" size={11} />done</span>}
                  <span className="spacer" />
                  <Link href={`/learn/${l.id}#visualize`} className="btn small primary lab-open" aria-label={`Open lab: ${l.title}`}>Open lab</Link>
                  <button className={`icon-btn sm ghost ${saved ? 'on' : ''}`} aria-pressed={saved} onClick={() => toggleLabBookmark(l.id)}
                    aria-label={saved ? `Remove bookmark: ${l.title}` : `Bookmark lab: ${l.title}`} data-tip={saved ? 'Remove bookmark' : 'Bookmark'} data-tip-pos="left">
                    <Icon name="star" size={15} fill={saved} /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {shown < list.length && <div className="labs-more"><button onClick={() => setShown(s => s + PAGE)}>Show {Math.min(PAGE, list.length - shown)} more</button><span className="small muted">{shown} of {list.length} shown</span></div>}
    </div>
  );
}
