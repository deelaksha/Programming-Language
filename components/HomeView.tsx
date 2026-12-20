'use client';
import Link from 'next/link';
import { useState } from 'react';
import { CAPSTONES, lessonById, MODULES, readyLessons } from '@/content/catalog';
import { PATHS } from '@/content/paths';
import { REVIEW_INTERVALS, resetAll, useProgress } from '@/lib/progress';
import Icon from './ui/Icon';

export default function HomeView() {
  const prog = useProgress();
  const ready = readyLessons();
  const isDone = (id: string) => !!prog.completed[id];
  const done = ready.filter(l => isDone(l.id)).length;
  const isNew = done === 0 && prog.recent.length === 0;

  // continue: the last lesson opened if unfinished, else the first unfinished lesson after it
  const last = prog.recent[0] ? lessonById(prog.recent[0]) : undefined;
  const lastIdx = last ? ready.findIndex(l => l.id === last.id) : -1;
  const cont = last && !isDone(last.id) ? last : ready.slice(lastIdx + 1).find(l => !isDone(l.id)) ?? ready.find(l => !isDone(l.id));
  const contIdx = cont ? ready.findIndex(l => l.id === cont.id) : -1;
  const recommended = cont ? ready.slice(contIdx + 1).find(l => !isDone(l.id)) : undefined;
  const contMod = cont ? MODULES.find(m => m.n === cont.module)! : undefined;
  const contModReady = contMod?.lessons.filter(l => l.status === 'ready') ?? [];
  const contModDone = contModReady.filter(l => isDone(l.id)).length;

  const now = Date.now();
  const due = Object.entries(prog.review).filter(([, r]) => r.due <= now);
  const nextReview = Object.values(prog.review).filter(r => r.due > now).sort((a, b) => a.due - b.due)[0];
  const answers = Object.values(prog.quiz).flatMap(q => Object.values(q));
  const right = answers.filter(Boolean).length;
  const recent = prog.recent.map(id => lessonById(id)).filter(Boolean).slice(0, 5);
  const bookmarks = prog.bookmarks.map(id => lessonById(id)).filter(Boolean);
  const labs = ready.filter(l => l.lab);
  // homepage: the labs you used last, then the next unfinished labs in the module you are working on
  const recentLabs = prog.recentLabs.map(id => labs.find(l => l.id === id)).filter((l): l is typeof labs[number] => !!l).slice(0, 3);
  const nextLabs = [...contModReady, ...labs].filter((l, i, a) => l.lab && !isDone(l.id) && !recentLabs.includes(l) && a.indexOf(l) === i).slice(0, 7 - recentLabs.length);
  const homeLabs = [...recentLabs.map(l => ({ l, why: 'used recently' })), ...nextLabs.map(l => ({ l, why: 'next in your path' }))];
  const availablePaths = PATHS.filter(p => MODULES.some(m => p.modules.includes(m.n) && m.lessons.some(l => l.status === 'ready')));
  const upcoming = MODULES.filter(m => !m.lessons.some(l => l.status === 'ready'));

  return (
    <div className="page dash">
      {/* 1. Continue learning */}
      {cont && contMod && (
        <section className="hero-card" aria-labelledby="cont-h">
          <div className="hero-main">
            <div className="eyebrow">{isNew ? 'Start learning' : 'Continue learning'} · {contMod.title}</div>
            <h1 id="cont-h">{cont.title}</h1>
            <p>{cont.summary}</p>
            <div className="hero-actions">
              <Link href={`/learn/${cont.id}`} className="btn primary lg">{isNew ? 'Start learning' : 'Continue'}<Icon name="arrowRight" size={16} /></Link>
              {!isNew && <span className="small muted">{contModDone} of {contModReady.length} lessons done in this module</span>}
            </div>
          </div>
          {!isNew && <div className="hero-progress" aria-hidden><div className="bar"><div style={{ width: `${(contModDone / Math.max(1, contModReady.length)) * 100}%` }} /></div></div>}
        </section>
      )}
      {!cont && <section className="hero-card"><div className="hero-main"><div className="eyebrow">All built lessons completed</div><h1>Every available lesson is done</h1><p>Keep your knowledge fresh on the Review page while new modules are being built.</p></div></section>}

      {/* 2. Progress + 3. Recommended */}
      <div className="dash-row">
        <section className="dash-block" aria-labelledby="prog-h">
          <h2 id="prog-h" className="block-h">Your progress</h2>
          <div className="stat-row">
            <div className="stat"><span className="stat-label">Lessons completed</span><b>{done}<small> / {ready.length}</small></b>
              <div className="bar"><div style={{ width: `${(done / ready.length) * 100}%` }} /></div></div>
            <div className="stat"><span className="stat-label">Quiz, right first time</span>
              {answers.length ? <b>{right}<small> / {answers.length}</small></b> : <b className="none">—</b>}
              <span className="stat-note">{answers.length ? `${Math.round((right / answers.length) * 100)}% of answered questions` : 'No questions answered yet'}</span></div>
            <div className="stat"><span className="stat-label">Review due</span><b className={due.length ? 'warn' : ''}>{due.length}</b>
              <span className="stat-note">{due.length ? 'questions waiting' : nextReview ? `next on ${new Date(nextReview.due).toLocaleDateString()}` : 'complete a lesson to start'}</span></div>
          </div>
        </section>
        {recommended && (
          <section className="dash-block" aria-labelledby="rec-h">
            <h2 id="rec-h" className="block-h">Recommended next</h2>
            <Link href={`/learn/${recommended.id}`} className="rec-card">
              <span className="rec-icon"><Icon name="target" size={18} /></span>
              <span className="rec-body"><b>{recommended.title}</b><span>{recommended.summary}</span>
                <small>{MODULES.find(m => m.n === recommended.module)!.title} · {recommended.level}</small></span>
              <Icon name="chevronRight" size={18} className="rec-go" />
            </Link>
          </section>
        )}
      </div>

      {/* 4. Learning paths (available) */}
      <section className="dash-section" aria-labelledby="paths-h">
        <div className="section-title"><h2 id="paths-h">Learning paths</h2><span className="small muted">{ready.length} lessons available</span></div>
        <div className="path-grid">
          {availablePaths.map(p => {
            const mods = MODULES.filter(m => p.modules.includes(m.n));
            const r = mods.flatMap(m => m.lessons.filter(l => l.status === 'ready'));
            const d = r.filter(l => isDone(l.id)).length;
            const planned = mods.flatMap(m => m.lessons.filter(l => l.status !== 'ready')).length;
            const target = r.find(l => !isDone(l.id)) ?? r[0];
            return (
              <Link key={p.id} href={`/learn/${target.id}`} className="path-card">
                <div className="path-top"><span className="path-icon"><Icon name={p.icon} size={18} /></span><h3>{p.title}</h3></div>
                <p>{p.desc}</p>
                <div className="path-meta">
                  <span>{r.length} lessons{planned ? ` · ${planned} planned` : ''}</span>
                  <span className="path-pct">{d ? `${Math.round((d / r.length) * 100)}%` : 'Not started'}</span>
                </div>
                <div className="bar"><div style={{ width: `${(d / r.length) * 100}%` }} /></div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 5. Interactive laboratories */}
      <section className="dash-section" aria-labelledby="labs-h">
        <div className="section-title"><h2 id="labs-h">Interactive laboratories</h2>
          <Link href="/labs" className="small">All {labs.length} labs <Icon name="chevronRight" size={12} /></Link></div>
        <div className="tool-grid">
          <Link href="/playground" className="tool feature">
            <Icon name="code" size={18} />
            <span><b>C playground</b><small>Write your own C and step it — simulated, or compiled with gcc and traced with gdb.</small></span>
          </Link>
          {homeLabs.map(({ l, why }) => (
            <Link key={l.id} href={`/learn/${l.id}#visualize`} className="tool">
              <Icon name={why === 'used recently' ? 'clock' : 'eye'} size={16} />
              <span><b>{l.title}</b><small><span className="faint">{why} · </span>{l.lab!.objective}</small></span>
            </Link>
          ))}
        </div>
      </section>

      {/* 6. Bookmarks and recently visited */}
      <div className="dash-row">
        <section className="dash-block" aria-labelledby="recent-h">
          <h2 id="recent-h" className="block-h">Recently visited</h2>
          {recent.length ? <div className="list">{recent.map(l => (
            <Link key={l!.id} href={`/learn/${l!.id}`}>
              <span className={`lst ${isDone(l!.id) ? 'done' : ''}`} aria-hidden>{isDone(l!.id) ? <Icon name="check" size={13} /> : <span className="lst-dot" />}</span>
              <span className="li-t">{l!.title}</span><small>{MODULES.find(m => m.n === l!.module)!.title}</small></Link>
          ))}</div> : <div className="empty-card"><Icon name="clock" size={18} /><span><b>Nothing visited yet</b>The lessons you open will be listed here so you can jump back in.{' '}
            <Link href="/curriculum">Browse the curriculum</Link></span></div>}
        </section>
        <section className="dash-block" aria-labelledby="bm-h">
          <h2 id="bm-h" className="block-h">Bookmarks</h2>
          {bookmarks.length ? <div className="list">{bookmarks.map(l => (
            <Link key={l!.id} href={`/learn/${l!.id}`}><Icon name="star" size={14} fill className="bm" /><span className="li-t">{l!.title}</span><small>{MODULES.find(m => m.n === l!.module)!.title}</small></Link>
          ))}</div> : <div className="empty-card"><Icon name="star" size={18} /><span><b>No bookmarks yet</b>Use the star next to a lesson title to keep the lessons you want to revisit here.</span></div>}
        </section>
      </div>

      {/* 7. Revision and knowledge checks */}
      <section className="dash-section" aria-labelledby="rev-h">
        <div className="section-title"><h2 id="rev-h">Revision</h2></div>
        <div className="revision">
          <span className="rev-icon"><Icon name="repeat" size={18} /></span>
          <div>
            <b>{due.length ? `${due.length} review question${due.length > 1 ? 's' : ''} due` : 'Nothing due right now'}</b>
            <p>Completed lessons come back as one prediction question after {REVIEW_INTERVALS.join(', ')} days. {Object.keys(prog.review).length} lesson{Object.keys(prog.review).length === 1 ? ' is' : 's are'} on your schedule.</p>
          </div>
          <Link href="/review" className={`btn ${due.length ? 'primary' : ''}`}>{due.length ? 'Start review' : 'Open review'}</Link>
        </div>
      </section>

      {/* 8. Upcoming modules */}
      <section className="dash-section upcoming" aria-labelledby="up-h">
        <div className="section-title"><h2 id="up-h">Coming later</h2><span className="small muted">Planned, not built yet</span></div>
        {upcoming.length > 0 && <ul className="up-list">
          {upcoming.map(m => <li key={m.n}><Icon name="lock" size={13} /><span>{m.title}</span><small>Stage {m.stage}</small></li>)}
        </ul>}
        <details className="capstones">
          <summary className="small">Capstone projects ({CAPSTONES.length}, planned)</summary>
          <ul className="small">{CAPSTONES.map(c => <li key={c}>{c}</li>)}</ul>
        </details>
      </section>

      <p className="small faint reset-line">Progress is stored in this browser only.{' '}
        <button className="ghost small" onClick={() => { if (confirm('Erase all progress, notes and saved code in this browser?')) resetAll(); }}>Reset progress</button></p>
    </div>
  );
}
