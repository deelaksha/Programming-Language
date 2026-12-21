'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { CAPSTONES, lessonById, MODULES, readyLessons } from '@/content/catalog';
import { PATHS, pathOfModule } from '@/content/paths';
import { GOALS, goalById, mastery, milestones, minutesLeft, recommend, recommendLab, todaysPlan, weakConcepts } from '@/lib/learner';
import { exportProgress, importProgress, resetAll, setGoal, useProgress, type GoalId } from '@/lib/progress';
import { toast } from '@/lib/toast';
import Icon, { type IconName } from './ui/Icon';

const GOAL_ICON: Record<GoalId, IconName> = { beginner: 'binary', c: 'braces', linux: 'os', net: 'network', kernel: 'cpu', asic: 'server' };
const PLAN_ICON = { review: 'repeat', revise: 'target', lesson: 'book', lab: 'flask' } as const;
const fmtH = (min: number) => (min < 60 ? `${min} min` : `${Math.round(min / 6) / 10} h`);

export default function MyLearningView() {
  const prog = useProgress();
  const [changing, setChanging] = useState(false);
  const ready = readyLessons();
  const isDone = (id: string) => !!prog.completed[id];
  const done = ready.filter(l => isDone(l.id)).length;
  const isNew = done === 0 && prog.recent.length === 0;

  // first visit: choose a goal (or skip) before anything else
  if ((prog.goal === undefined && isNew) || changing) return <Onboarding current={prog.goal ?? null} minutes={prog.dailyMinutes} onDone={() => setChanging(false)} />;

  const goal = goalById(prog.goal);
  const recs = recommend(MODULES, prog, 3);
  const cont = recs[0]?.lesson;
  const contMod = cont ? MODULES.find(m => m.n === cont.module)! : undefined;
  const plan = todaysPlan(MODULES, prog);
  const planMin = plan.reduce((a, i) => a + i.minutes, 0);
  const lab = recommendLab(MODULES, prog, cont);
  const weak = weakConcepts(MODULES, prog).slice(0, 4);
  const ms = milestones(MODULES, prog);
  const left = minutesLeft(MODULES, prog);
  const days = Math.ceil(left / Math.max(10, prog.dailyMinutes));
  const mastered = ready.filter(l => mastery(l, prog).state === 'mastered').length;
  const answers = Object.values(prog.quiz).flatMap(q => Object.values(q));
  const right = answers.filter(Boolean).length;
  const due = Object.values(prog.review).filter(r => r.due <= Date.now()).length;
  const recent = prog.recent.map(id => lessonById(id)).filter((l): l is NonNullable<typeof l> => !!l).slice(0, 5);
  const bookmarks = prog.bookmarks.map(id => lessonById(id)).filter((l): l is NonNullable<typeof l> => !!l);

  return (
    <div className="page dash">
      {/* 1. Where to start / continue */}
      {cont && contMod ? (
        <section className="hero-card" aria-labelledby="cont-h" style={{ '--path': `var(--path-${pathOfModule(cont.module).id})` } as React.CSSProperties}>
          <div className="hero-main">
            <div className="eyebrow">{isNew ? 'Start here' : 'Continue learning'} · {contMod.title}</div>
            <h1 id="cont-h">{cont.title}</h1>
            <p>{cont.summary}</p>
            <div className="hero-actions">
              <Link href={`/learn/${cont.id}`} className="btn primary lg">{isNew ? 'Start learning' : 'Continue'}<Icon name="arrowRight" size={16} /></Link>
              <span className="small muted"><Icon name="clock" size={13} /> about {cont.minutes} min · {recs[0].why}</span>
            </div>
          </div>
        </section>
      ) : (
        <section className="hero-card"><div className="hero-main"><div className="eyebrow">Roadmap complete</div>
          <h1>Every lesson on your roadmap is done</h1><p>Keep it fresh on the Review page, or choose another goal.</p></div></section>
      )}

      <div className="goal-line">
        <Icon name="goal" size={15} />
        {goal ? <span>Goal: <b>{goal.title}</b> · {fmtH(left)} of lessons left, about {days} day{days === 1 ? '' : 's'} at {prog.dailyMinutes} min a day</span>
          : <span>No goal chosen: following the whole curriculum in order</span>}
        <button className="ghost small" onClick={() => setChanging(true)}>{goal ? 'Change goal' : 'Choose a goal'}</button>
      </div>

      {/* 2. Today's plan + progress */}
      <div className="dash-row">
        <section className="dash-block" aria-labelledby="plan-h">
          <h2 id="plan-h" className="block-h">Today’s plan <span className="faint small">· about {planMin} min</span></h2>
          <ol className="plan">
            {plan.map((i, k) => (
              <li key={k} className={`plan-${i.kind}`}>
                <Link href={i.href}>
                  <span className="plan-icon"><Icon name={PLAN_ICON[i.kind]} size={15} /></span>
                  <span className="plan-body"><b>{i.label}</b><small>{i.why}</small></span>
                  <span className="plan-min">{i.minutes} min</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
        <section className="dash-block" aria-labelledby="prog-h">
          <h2 id="prog-h" className="block-h">What you have completed</h2>
          <div className="stat-row">
            <div className="stat"><span className="stat-label">Lessons completed</span><b>{done}<small> / {ready.length}</small></b>
              <div className="bar"><div style={{ width: `${(done / ready.length) * 100}%` }} /></div></div>
            <div className="stat" data-tip="All knowledge checks answered, 80 % right first time, practical solved without hints"><span className="stat-label">Mastered</span><b>{mastered}</b>
              <span className="stat-note">{answers.length ? `${Math.round((right / answers.length) * 100)}% right first time` : 'answer knowledge checks to measure'}</span></div>
            <div className="stat"><span className="stat-label">Review due</span><b className={due ? 'warn' : ''}>{due}</b>
              <span className="stat-note">{due ? <Link href="/review">start review</Link> : 'nothing due'}</span></div>
          </div>
        </section>
      </div>

      {/* 3. Practical lab + revision */}
      <div className="dash-row">
        <section className="dash-block" aria-labelledby="lab-h">
          <div className="section-title"><h2 id="lab-h" className="block-h">Recommended laboratory</h2>
            <Link href="/labs" className="small more-link">All {ready.filter(l => l.lab).length} labs <Icon name="chevronRight" size={12} /></Link></div>
          {lab ? (
            <Link href={`/learn/${lab.id}#visualize`} className="rec-card">
              <span className="rec-icon viz"><Icon name="flask" size={18} /></span>
              <span className="rec-body"><b>{lab.title}</b><span>{lab.lab!.objective}</span>
                <small>{lab.lab!.category} · {lab.level} · prerequisites done</small></span>
              <Icon name="chevronRight" size={18} className="rec-go" />
            </Link>
          ) : <p className="muted small">No unlocked laboratory left on your roadmap. <Link href="/labs">Browse all labs</Link></p>}
        </section>
        <section className="dash-block" aria-labelledby="weak-h">
          <h2 id="weak-h" className="block-h">Concepts to revise</h2>
          {weak.length ? <div className="list stacked">{weak.map(w => (
            <Link key={w.lesson.id} href={`/learn/${w.lesson.id}#check`}>
              <Icon name="target" size={14} className="warn-text" />
              <span className="li-t">{w.lesson.title}</span><small>{w.m.why}</small></Link>
          ))}</div> : <div className="empty-card"><Icon name="check" size={18} /><span><b>Nothing to revise</b>Lessons where knowledge checks went wrong on the first try appear here.</span></div>}
        </section>
      </div>

      {/* 4. Milestones */}
      <section className="dash-section" aria-labelledby="ms-h">
        <div className="section-title"><h2 id="ms-h">Learning milestones</h2><span className="small muted">{goal ? goal.title : 'Whole curriculum'}</span></div>
        <ol className="milestones">
          {ms.map(m => {
            const p = pathOfModule(m.module.n);
            const complete = m.done === m.total;
            return (
              <li key={m.module.n} className={complete ? 'complete' : m.done ? 'active' : ''} style={{ '--path': `var(--path-${p.id})` } as React.CSSProperties}>
                <span className="ms-dot" aria-hidden>{complete ? <Icon name="check" size={12} /> : m.module.n}</span>
                <span className="ms-body"><b>{m.module.title}</b>
                  <small>{m.done} of {m.total} lessons{m.mastered ? ` · ${m.mastered} mastered` : ''}</small>
                  <span className="bar"><span style={{ width: `${(m.done / m.total) * 100}%` }} /></span></span>
              </li>
            );
          })}
        </ol>
      </section>

      {/* 5. What you can build */}
      {goal && (
        <section className="dash-section" aria-labelledby="out-h">
          <div className="section-title"><h2 id="out-h">What you will be able to do</h2></div>
          <ul className="outcomes">{goal.outcomes.map(o => <li key={o}><Icon name="check" size={14} />{o}</li>)}</ul>
        </section>
      )}

      {/* 6. Recently studied + bookmarks */}
      <div className="dash-row">
        <section className="dash-block" aria-labelledby="recent-h">
          <h2 id="recent-h" className="block-h">Recently studied</h2>
          {recent.length ? <div className="list">{recent.map(l => (
            <Link key={l.id} href={`/learn/${l.id}`}>
              <span className={`lst ${isDone(l.id) ? 'done' : ''}`} aria-hidden>{isDone(l.id) ? <Icon name="check" size={13} /> : <span className="lst-dot half" />}</span>
              <span className="li-t">{l.title}</span><small>{isDone(l.id) ? 'completed' : 'in progress'}</small></Link>
          ))}</div> : <div className="empty-card"><Icon name="clock" size={18} /><span><b>Nothing studied yet</b>Lessons you open appear here.</span></div>}
        </section>
        <section className="dash-block" aria-labelledby="bm-h">
          <h2 id="bm-h" className="block-h">Bookmarks</h2>
          {bookmarks.length ? <div className="list">{bookmarks.map(l => (
            <Link key={l.id} href={`/learn/${l.id}`}><Icon name="star" size={14} fill className="bm" /><span className="li-t">{l.title}</span><small>{MODULES.find(m => m.n === l.module)!.title}</small></Link>
          ))}</div> : <div className="empty-card"><Icon name="star" size={18} /><span><b>No bookmarks yet</b>Use the star next to a lesson title.</span></div>}
        </section>
      </div>

      {/* 7. Everything else, collapsed so beginners are not shown 300 lessons at once */}
      <details className="dash-more">
        <summary>All learning paths, coming modules and capstones</summary>
        <div className="path-grid">
          {PATHS.map(p => {
            const r = MODULES.filter(m => p.modules.includes(m.n)).flatMap(m => m.lessons.filter(l => l.status === 'ready'));
            if (!r.length) return null;
            const d = r.filter(l => isDone(l.id)).length;
            const target = r.find(l => !isDone(l.id)) ?? r[0];
            return (
              <Link key={p.id} href={`/learn/${target.id}`} className="path-card" style={{ '--path': `var(--path-${p.id})` } as React.CSSProperties}>
                <div className="path-top"><span className="path-icon"><Icon name={p.icon} size={18} /></span><h3>{p.title}</h3></div>
                <p>{p.desc}</p>
                <div className="path-meta"><span>{r.length} lessons</span><span className="path-pct">{d ? `${Math.round((d / r.length) * 100)}%` : 'Not started'}</span></div>
                <div className="bar"><div style={{ width: `${(d / r.length) * 100}%` }} /></div>
              </Link>
            );
          })}
        </div>
        <p className="small muted">Capstone projects ({CAPSTONES.length}) are planned and not built yet: {CAPSTONES.join(' · ')}.</p>
      </details>

      <ProgressFile />
    </div>
  );
}

function Onboarding({ current, minutes, onDone }: { current: GoalId | null; minutes: number; onDone: () => void }) {
  const [goal, setG] = useState<GoalId | null>(current);
  const [min, setMin] = useState(minutes || 30);
  const save = (g: GoalId | null) => { setGoal(g, min); onDone(); };
  return (
    <div className="page dash onboarding">
      <section aria-labelledby="ob-h">
        <div className="eyebrow">Welcome</div>
        <h1 id="ob-h">What do you want to learn?</h1>
        <p className="lead">Pick a goal and you get a roadmap through the modules it needs, a plan for each day, and the next lesson whose prerequisites you have finished. You can change it any time.</p>
        <div className="goal-grid" role="radiogroup" aria-label="Learning goal">
          {GOALS.map(g => (
            <button key={g.id} role="radio" aria-checked={goal === g.id} className={`goal-card ${goal === g.id ? 'on' : ''}`} onClick={() => setG(g.id)}>
              <span className="path-icon"><Icon name={GOAL_ICON[g.id]} size={18} /></span>
              <b>{g.title}</b><span>{g.blurb}</span>
              <small>{g.roadmap.length} modules: {g.roadmap.map(n => MODULES.find(m => m.n === n)!.title.split(/[,:]| and /)[0]).join(' → ')}</small>
            </button>
          ))}
        </div>
        <div className="ob-time">
          <span id="ob-min">Time per day</span>
          <div className="seg" role="group" aria-labelledby="ob-min">
            {[15, 30, 60].map(m => <button key={m} className={min === m ? 'on' : ''} aria-pressed={min === m} onClick={() => setMin(m)}>{m} min</button>)}
          </div>
        </div>
        <div className="hero-actions">
          <button className="primary lg" disabled={!goal} onClick={() => save(goal)}>Show my roadmap<Icon name="arrowRight" size={16} /></button>
          <button className="ghost" onClick={() => save(null)}>Skip: follow the whole curriculum</button>
        </div>
      </section>
    </div>
  );
}

function ProgressFile() {
  const file = useRef<HTMLInputElement>(null);
  const download = () => {
    const url = URL.createObjectURL(new Blob([exportProgress()], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `binary-to-hardware-progress-${new Date().toISOString().slice(0, 10)}.json` });
    a.click(); URL.revokeObjectURL(url);
  };
  const load = async (f: File) => {
    try { const r = importProgress(await f.text()); toast(`Imported: ${r.lessons} new completed lesson${r.lessons === 1 ? '' : 's'}, ${r.notes} note${r.notes === 1 ? '' : 's'}. Nothing was overwritten.`); }
    catch (e) { toast((e as Error).message, 'err'); }
  };
  return (
    <p className="small faint reset-line">
      Progress, bookmarks and notes are stored in this browser.{' '}
      <button className="ghost small" onClick={download}><Icon name="download" size={13} />Export</button>
      <button className="ghost small" onClick={() => file.current?.click()}><Icon name="upload" size={13} />Import</button>
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) load(f); e.target.value = ''; }} />
      <button className="ghost small" onClick={() => { if (confirm('Erase all progress, notes and saved code in this browser? Export first if you want to keep them.')) resetAll(); }}>Reset progress</button>
    </p>
  );
}
