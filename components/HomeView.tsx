'use client';
import Link from 'next/link';
import { useState } from 'react';
import { CAPSTONES, lessonById, MODULES, readyLessons } from '@/content/curriculum';
import { PATHS } from '@/content/paths';
import { resetAll, useProgress } from '@/lib/progress';
import Icon from './ui/Icon';

export default function HomeView() {
  const prog = useProgress();
  const [allLabs, setAllLabs] = useState(false);
  const ready = readyLessons();
  const done = ready.filter(l => prog.completed[l.id]).length;
  const resume = (prog.recent[0] && !prog.completed[prog.recent[0]] ? lessonById(prog.recent[0]) : undefined) ?? ready.find(l => !prog.completed[l.id]);
  const resumeMod = resume ? MODULES.find(m => m.n === resume.module)! : undefined;
  const resumeModReady = resumeMod?.lessons.filter(l => l.status === 'ready') ?? [];
  const now = Date.now();
  const due = Object.values(prog.review).filter(r => r.due <= now).length;
  const answers = Object.values(prog.quiz).flatMap(q => Object.values(q));
  const accuracy = answers.length ? Math.round((answers.filter(Boolean).length / answers.length) * 100) : null;
  const recent = prog.recent.map(id => lessonById(id)).filter(Boolean).slice(0, 5);
  const bookmarks = prog.bookmarks.map(id => lessonById(id)).filter(Boolean);
  const labs = ready.filter(l => l.lab);

  return (
    <div className="page wide">
      <div className="page-head">
        <h1>{done ? 'Welcome back' : 'Start learning'}</h1>
        <p>Learn how a computer really works by tracing every operation from binary through C, memory and Linux down to the network switch hardware — running, stepping and breaking real code.</p>
      </div>

      <div className="dash">
        <div className="dash-col">
          {resume && resumeMod && (
            <section className="card resume" aria-label="Continue learning">
              <div>
                <div className="eyebrow"><Icon name="clock" size={13} />{prog.recent.length ? 'Continue where you left off' : 'Your first lesson'} · Module {resumeMod.n}</div>
                <h2>{resume.title}</h2>
                <p>{resume.summary}</p>
                <div className="row small" style={{ marginTop: 12 }}>
                  <div className="bar" style={{ width: 180 }}><div style={{ width: `${(resumeModReady.filter(l => prog.completed[l.id]).length / Math.max(1, resumeModReady.length)) * 100}%` }} /></div>
                  <span className="muted">{resumeModReady.filter(l => prog.completed[l.id]).length} of {resumeModReady.length} lessons in {resumeMod.title}</span>
                </div>
              </div>
              <Link href={`/learn/${resume.id}`} className="btn primary">{prog.recent.length ? 'Continue' : 'Start'}<Icon name="arrowRight" size={14} /></Link>
            </section>
          )}

          <div className="stat-row">
            <div className="stat"><b>{done}<span style={{ fontSize: 14, color: 'var(--text-3)' }}> / {ready.length}</span></b><span>lessons completed</span>
              <div className="bar" style={{ marginTop: 8 }}><div style={{ width: `${(done / ready.length) * 100}%` }} /></div></div>
            <div className="stat"><b>{accuracy === null ? '—' : `${accuracy}%`}</b><span>{answers.length ? `first-try accuracy over ${answers.length} questions` : 'quiz accuracy (no answers yet)'}</span></div>
            <Link href="/review" className="stat" style={{ color: 'inherit', textDecoration: 'none' }}><b style={{ color: due ? 'var(--warn)' : undefined }}>{due}</b><span>review question{due === 1 ? '' : 's'} due {due ? '→ review now' : ''}</span></Link>
          </div>

          <section aria-labelledby="paths-h">
            <div className="section-title"><h2 id="paths-h">Learning paths</h2><span className="small muted">{MODULES.length} modules · {ready.length} lessons built</span></div>
            <div className="paths">
              {PATHS.map((p, i) => {
                const mods = MODULES.filter(m => p.modules.includes(m.n));
                const r = mods.flatMap(m => m.lessons.filter(l => l.status === 'ready'));
                const d = r.filter(l => prog.completed[l.id]).length;
                return (
                  <div className="path" key={p.id}>
                    <div className="path-head">
                      <span className="pnum">{i + 1}</span>
                      <div style={{ flex: 1, minWidth: 0 }}><h3>{p.title}</h3>
                        <span className="meta">{r.length ? `${d} of ${r.length} lessons completed` : `Planned · stage ${Math.min(...mods.map(m => m.stage))}+`}</span></div>
                    </div>
                    <div className="path-mods">
                      {mods.map(m => {
                        const mr = m.lessons.filter(l => l.status === 'ready');
                        const md = mr.filter(l => prog.completed[l.id]).length;
                        const target = mr.find(l => !prog.completed[l.id]) ?? mr[0];
                        return (
                          <div className="path-mod" key={m.n}>
                            <span className="mn">{String(m.n).padStart(2, '0')}</span>
                            <div className="mt">{m.title}<small title={m.blurb}>{m.blurb}</small></div>
                            <div className="bar-cell">{mr.length ? <><div className="bar"><div style={{ width: `${(md / mr.length) * 100}%` }} /></div><span className="tiny muted">{md}/{mr.length}</span></> : <span className="tiny faint">{m.lessons.length} topics planned</span>}</div>
                            <div className="go">{target ? <Link href={`/learn/${target.id}`}>{md ? 'Continue' : 'Open'} →</Link> : <span className="tag">Stage {m.stage}</span>}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="labs-h">
            <div className="section-title"><h2 id="labs-h">Interactive labs</h2><span className="small muted">{labs.length} visual labs</span></div>
            <div className="tool-grid">
              {(allLabs ? labs : labs.slice(0, 8)).map(l => (
                <Link key={l.id} href={`/learn/${l.id}#visualize`} className="tool">
                  <Icon name={l.module === 1 ? 'layers' : 'memory'} />
                  <span>{l.title}<small>Module {l.module}{prog.completed[l.id] ? ' · completed' : ''}</small></span>
                </Link>
              ))}
            </div>
            {labs.length > 8 && <button className="ghost small" style={{ marginTop: 8 }} onClick={() => setAllLabs(a => !a)}>{allLabs ? 'Show fewer' : `Show all ${labs.length} labs`}</button>}
          </section>
        </div>

        <div className="dash-col">
          <section className="card" aria-labelledby="tools-h">
            <h2 id="tools-h" style={{ fontSize: 16, marginBottom: 12 }}>Practice</h2>
            <div className="stack">
              <Link href="/playground" className="tool"><Icon name="code" /><span>C playground<small>Write and step through your own programs — simulated or real gcc + gdb</small></span></Link>
              <Link href="/review" className="tool"><Icon name="repeat" /><span>Revision {due > 0 && <span className="badge">{due}</span>}<small>Spaced-repetition questions from lessons you completed</small></span></Link>
            </div>
          </section>

          <section className="card" aria-labelledby="recent-h">
            <h2 id="recent-h" style={{ fontSize: 16, marginBottom: 8 }}>Recently visited</h2>
            {recent.length ? <div className="list">{recent.map(l => (
              <Link key={l!.id} href={`/learn/${l!.id}`}><span className={`st ${prog.completed[l!.id] ? 'done' : ''}`}>{prog.completed[l!.id] && <Icon name="check" size={10} />}</span>{l!.title}<small>M{l!.module}</small></Link>
            ))}</div> : <p className="empty">Lessons you open appear here.</p>}
          </section>

          <section className="card" aria-labelledby="bm-h">
            <h2 id="bm-h" style={{ fontSize: 16, marginBottom: 8 }}>Bookmarks</h2>
            {bookmarks.length ? <div className="list">{bookmarks.map(l => (
              <Link key={l!.id} href={`/learn/${l!.id}`}><Icon name="star" size={14} fill className="bm" />{l!.title}<small>M{l!.module}</small></Link>
            ))}</div> : <p className="empty">Star a lesson to keep it here.</p>}
          </section>

          <section className="card" aria-labelledby="modes-h">
            <h2 id="modes-h" style={{ fontSize: 16, marginBottom: 12 }}>Execution modes</h2>
            <div className="modes">
              <div className="mode"><span className="stage-icon warn"><Icon name="eye" size={16} /></span><div><b>Simulation <span className="tag sim">available</span></b><p>Bit labs and a step-through C interpreter. Addresses are illustrative and always labeled.</p></div></div>
              <div className="mode"><span className="stage-icon ok"><Icon name="cpu" size={16} /></span><div><b>Real C execution <span className="tag real">available</span></b><p>gcc + gdb + strace in an isolated, resource-limited container: real addresses, registers and system calls.</p></div></div>
              <div className="mode"><span className="stage-icon"><Icon name="lock" size={16} /></span><div><b>Kernel &amp; hardware lab <span className="tag">planned</span></b><p>Disposable QEMU/KVM machines for kernel modules and virtual devices.</p></div></div>
            </div>
          </section>

          <details className="card">
            <summary><b style={{ fontSize: 15 }}>Capstone projects</b> <span className="tag">planned</span></summary>
            <ol className="small" style={{ margin: '10px 0 0', paddingLeft: 20 }}>{CAPSTONES.map(c => <li key={c}>{c}</li>)}</ol>
          </details>

          <p className="small faint">Progress is stored in this browser only.{' '}
            <button className="ghost small" onClick={() => { if (confirm('Erase all progress, notes and saved code in this browser?')) resetAll(); }}>Reset progress</button></p>
        </div>
      </div>
    </div>
  );
}
