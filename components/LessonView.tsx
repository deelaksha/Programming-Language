'use client';
import Link from 'next/link';
import { useState } from 'react';
import type { Lesson, QuizQ } from '@/lib/lesson-types';
import { lessonById, MODULES, nextLesson, prevLesson } from '@/content/curriculum';
import { markComplete, toggleBookmark, update, useProgress } from '@/lib/progress';
import CStepper from './stepper/CStepper';
import Lab from './labs';

/** Renders `code` and **bold** inside lesson text. */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return <>{parts.map((p, i) => p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p)}</>;
}

function Section({ letter, title, children, right }: { letter: string; title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="section">
      <header><span className="letter">{letter}</span><h2>{title}</h2><span style={{ flex: 1 }} />{right}</header>
      <div className="body">{children}</div>
    </section>
  );
}

export function QuizQuestion({ q, onAnswer }: { q: QuizQ; onAnswer?: (correct: boolean) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <div className="quiz-q">
      <div><Rich text={q.q} /></div>
      {q.code && <pre className="mono small">{q.code}</pre>}
      <div className="quiz-opts">
        {q.options.map((o, i) => (
          <button key={i} disabled={picked !== null}
            className={picked === null ? '' : i === q.answer ? 'right' : i === picked ? 'wrong' : ''}
            onClick={() => { setPicked(i); onAnswer?.(i === q.answer); }}>{String.fromCharCode(65 + i)}. <Rich text={o} /></button>
        ))}
      </div>
      {picked !== null && <div className={`callout ${picked === q.answer ? 'ok' : 'err'} fade-in`}>{picked === q.answer ? 'Correct. ' : 'Not quite. '}<Rich text={q.explain} />
        {picked !== q.answer && <button className="small" style={{ marginLeft: 8 }} onClick={() => setPicked(null)}>Try again</button>}</div>}
    </div>
  );
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^"|"$/g, '');

export default function LessonView({ id }: { id: string }) {
  const lesson = lessonById(id) as Lesson;
  const prog = useProgress();
  const [answer, setAnswer] = useState('');
  const [practical, setPractical] = useState<'idle' | 'right' | 'wrong'>('idle');
  const [showHint, setShowHint] = useState(false);
  const [showDebugHint, setShowDebugHint] = useState(false);
  const mod = MODULES.find(m => m.n === lesson.module)!;
  const done = !!prog.completed[id];
  const dbg = prog.debug[id] ?? { attempts: 0, revealed: false };
  const quizState = prog.quiz[id] ?? {};
  const quizRight = Object.values(quizState).filter(Boolean).length;
  const next = nextLesson(id), prev = prevLesson(id);
  const bookmarked = prog.bookmarks.includes(id);

  const checkPractical = () => {
    const ok = lesson.practical.accept.some(a => norm(a) === norm(answer));
    setPractical(ok ? 'right' : 'wrong');
    if (ok) markComplete(id);
  };

  return (
    <div className="content">
      <div className="crumbs">Module {mod.n} · {mod.title}</div>
      <div className="row" style={{ alignItems: 'baseline' }}>
        <h1>{lesson.title}</h1>
        <span className="tag">{lesson.level}</span>
        {done && <span className="tag real">✓ completed</span>}
        <span style={{ flex: 1 }} />
        <button className={`small ${bookmarked ? 'on' : ''}`} onClick={() => toggleBookmark(id)}>{bookmarked ? '★ Bookmarked' : '☆ Bookmark'}</button>
      </div>
      <p className="muted">{lesson.summary}</p>

      <Section letter="A" title="Prerequisites">
        {lesson.prerequisites.length ? (
          <div className="prereqs">
            {lesson.prerequisites.map(p => { const l = lessonById(p)!; return (
              <Link key={p} href={`/learn/${p}`} className="chip"><span className={`dot ${prog.completed[p] ? 'done' : ''}`} />{l.title}</Link>); })}
          </div>
        ) : <p>None — this is a starting point. You only need curiosity.</p>}
        {lesson.prerequisites.some(p => !prog.completed[p]) && <div className="callout small">Some prerequisites are not completed yet. You can continue, but if a term is unfamiliar, open the prerequisite first.</div>}
      </Section>

      <Section letter="B" title="Basic introduction">
        {lesson.intro.map((p, i) => <p key={i}><Rich text={p} /></p>)}
        {lesson.terms && (<>
          <b className="small">New terms in this lesson</b>
          <dl className="terms">{lesson.terms.map(t => <div key={t.term} style={{ display: 'contents' }}><dt>{t.term}</dt><dd><Rich text={t.meaning} /></dd></div>)}</dl>
        </>)}
      </Section>

      {lesson.lab && (
        <Section letter="C" title="Visual explanation & interactive lab">
          <p className="small muted"><Rich text={lesson.lab.caption} /></p>
          <Lab id={lesson.lab.id} props={lesson.lab.props} />
        </Section>
      )}

      {lesson.program && (
        <Section letter={lesson.lab ? 'D/E' : 'C–E'} title="Hands-on program — step-by-step execution">
          <p className="small"><Rich text={lesson.program.note} /></p>
          <div className="callout info small">
            <b>How to use:</b> Step into (F11/→) runs one step and enters function calls · Step over (F10) runs calls without stopping inside · Step out (Shift+F11) finishes the current function · ◀ Prev goes back through recorded snapshots · click a line number to set a breakpoint, then Continue (F5) · type variable names in “watch” to stop when they change · Edit code to experiment (your version is saved; Reset restores the original).
          </div>
          {lesson.program.realOnly && <div className="callout small">This program uses C features the educational simulator does not run, so it executes for real: compiled with gcc and stepped with gdb in an isolated sandbox. Press <b>▶ Compile &amp; run</b>.</div>}
          <CStepper initialCode={lesson.program.code} storageKey={`${id}:program`} realOnly={lesson.program.realOnly} stdin={lesson.program.stdin} />
        </Section>
      )}

      <Section letter="F" title="Internal implementation — what really happens">
        <ul className="tight">{lesson.internals.map((t, i) => <li key={i}><Rich text={t} /></li>)}</ul>
      </Section>

      <Section letter="G" title="Experiments">
        <p className="small muted">Use the lab{lesson.program ? ' and the program' : ''} above. Predict first, then try.</p>
        <ol>{lesson.experiments.map((t, i) => <li key={i}><Rich text={t} /></li>)}</ol>
      </Section>

      <Section letter="H" title="Debugging challenge" right={<span className="small muted">attempts: {dbg.attempts}</span>}>
        <p><Rich text={lesson.debug.brief} /></p>
        {lesson.debug.code && <CStepper initialCode={lesson.debug.code} storageKey={`${id}:debug`} startInRun={false} realOnly={lesson.debug.realOnly} note="Investigate: press Compile & run, step, set breakpoints, and watch the variables and warnings. Then fix the code." />}
        <div className="row" style={{ marginTop: 10 }}>
          <button className="small" onClick={() => setShowDebugHint(true)}>Show hint</button>
          <button className="small" onClick={() => update(p => { p.debug[id] = { attempts: (p.debug[id]?.attempts ?? 0) + 1, revealed: p.debug[id]?.revealed ?? false }; })}>I made an attempt</button>
          <button className="small" disabled={dbg.attempts === 0 && !dbg.revealed} title={dbg.attempts === 0 ? 'Make at least one attempt first' : ''}
            onClick={() => update(p => { p.debug[id] = { attempts: p.debug[id]?.attempts ?? 0, revealed: true }; })}>Reveal root cause</button>
        </div>
        {showDebugHint && <div className="callout fade-in">Hint: <Rich text={lesson.debug.hint} /></div>}
        {dbg.revealed && <div className="callout ok fade-in"><b>Root cause:</b> <Rich text={lesson.debug.rootCause} /><br /><b>Fix:</b> <Rich text={lesson.debug.fix} /></div>}
      </Section>

      <Section letter="I" title="Knowledge check — predict the result" right={<span className="small muted">{quizRight}/{lesson.quiz.length} right first time</span>}>
        {lesson.quiz.map((q, i) => (
          <QuizQuestion key={i} q={q} onAnswer={ok => update(p => { p.quiz[id] = p.quiz[id] ?? {}; if (p.quiz[id][i] === undefined) p.quiz[id][i] = ok; })} />
        ))}
      </Section>

      <Section letter="J" title="Practical completion">
        <p><Rich text={lesson.practical.task} /></p>
        <div className="row">
          <input value={answer} onChange={e => { setAnswer(e.target.value); setPractical('idle'); }} onKeyDown={e => e.key === 'Enter' && checkPractical()} placeholder="your answer" aria-label="practical answer" />
          <button className="primary" onClick={checkPractical} disabled={!answer.trim()}>Check</button>
          <button className="small" onClick={() => setShowHint(true)}>Hint</button>
        </div>
        {showHint && <div className="callout small fade-in"><Rich text={lesson.practical.hint} /></div>}
        {practical === 'right' && <div className="callout ok fade-in">Correct — lesson marked complete. <Rich text={lesson.practical.explain} /></div>}
        {practical === 'wrong' && <div className="callout err fade-in">Not yet. Use the lab or the program to check, then try again.</div>}
        {done && practical === 'idle' && <div className="callout ok small">You completed this lesson on {new Date(prog.completed[id]).toLocaleDateString()}.</div>}
        <details style={{ marginTop: 12 }}>
          <summary className="small">My revision notes</summary>
          <textarea style={{ width: '100%', marginTop: 6 }} rows={3} value={prog.notes[id] ?? ''} onChange={e => update(p => { p.notes[id] = e.target.value; })} placeholder="Write what you learned in your own words…" />
        </details>
        {lesson.revisitedIn && <p className="small muted">This idea comes back in: {lesson.revisitedIn.map((r, i) => <span key={r}>{i ? ', ' : ''}<Link href={`/learn/${r}`}>{lessonById(r)?.title}</Link></span>)}.</p>}
      </Section>

      <div className="nav-foot">
        {prev ? <Link href={`/learn/${prev.id}`}>← {prev.title}</Link> : <span />}
        {next ? <Link href={`/learn/${next.id}`}>{next.title} →</Link> : <span />}
      </div>
    </div>
  );
}
