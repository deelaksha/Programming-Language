'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Lesson, QuizQ } from '@/lib/lesson-types';
import { lessonById, MODULES, nextLesson, prevLesson } from '@/content/curriculum';
import { pathOfModule } from '@/content/paths';
import { markComplete, toggleBookmark, update, useProgress, visit } from '@/lib/progress';
import CStepper from './stepper/CStepper';
import Lab from './labs';
import Icon, { type IconName } from './ui/Icon';
import { revealIn } from '@/lib/scroll';

/** Renders `code` and **bold** inside lesson text. */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return <>{parts.map((p, i) => p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p)}</>;
}

/** One multiple-choice prediction question. The answer is only revealed after an attempt. */
export function QuizQuestion({ q, onAnswer, index, total }: { q: QuizQ; onAnswer?: (correct: boolean) => void; index?: number; total?: number }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [wrong, setWrong] = useState<number[]>([]);
  const [revealed, setRevealed] = useState(false);
  const solved = picked === q.answer || revealed;
  const pick = (i: number) => {
    onAnswer?.(i === q.answer);
    setPicked(i);
    if (i !== q.answer) setWrong(w => [...w, i]);
  };
  return (
    <div className="quiz-q">
      {index !== undefined && <div className="qn">Question {index + 1}{total ? ` of ${total}` : ''}</div>}
      <div className="qtext"><Rich text={q.q} /></div>
      {q.code && <pre>{q.code}</pre>}
      <div className="quiz-opts" role="group" aria-label="Answer options">
        {q.options.map((o, i) => {
          const isRight = solved && i === q.answer;
          const isWrong = wrong.includes(i);
          return (
            <button key={i} disabled={solved || isWrong} onClick={() => pick(i)}
              className={isRight ? 'right' : isWrong ? 'wrong' : solved ? 'dim' : ''}>
              <span className="letter">{String.fromCharCode(65 + i)}</span>
              <span><Rich text={o} /></span>
              {isRight && <span className="mark"><Icon name="check" size={14} />Correct</span>}
              {isWrong && <span className="mark"><Icon name="x" size={14} />Incorrect</span>}
            </button>
          );
        })}
      </div>
      <div aria-live="polite">
        {solved && (
          <div className={`callout ${picked === q.answer ? 'ok' : 'info'} fade-in`}>
            <Icon name={picked === q.answer ? 'check' : 'info'} />
            <div><b>{picked === q.answer ? (wrong.length ? 'Correct on a later attempt. ' : 'Correct. ') : 'Answer revealed. '}</b><Rich text={q.explain} /></div>
          </div>
        )}
        {!solved && picked !== null && (
          <div className="row fade-in" style={{ marginTop: 10 }}>
            <span className="small" style={{ color: 'var(--err)' }}><Icon name="x" size={14} /> Not quite — think about it again and pick another option.</span>
            <button className="ghost small" onClick={() => setRevealed(true)}>Show the answer</button>
          </div>
        )}
      </div>
    </div>
  );
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^"|"$/g, '');

interface StageDef { id: string; title: string; kicker: string; icon: IconName; tone: string }

function Stage({ s, children, right }: { s: StageDef; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="stage" id={s.id} aria-labelledby={`${s.id}-h`}>
      <div className="stage-head">
        <span className={`stage-icon ${s.tone}`}><Icon name={s.icon} size={18} /></span>
        <div><span className="stage-kicker">{s.kicker}</span><h2 id={`${s.id}-h`}>{s.title}</h2></div>
        {right && <div className="right">{right}</div>}
      </div>
      {children}
    </section>
  );
}

export default function LessonView({ id }: { id: string }) {
  const lesson = lessonById(id) as Lesson;
  const prog = useProgress();
  const [answer, setAnswer] = useState('');
  const [practical, setPractical] = useState<'idle' | 'right' | 'wrong'>('idle');
  const [showHint, setShowHint] = useState(false);
  const [showDebugHint, setShowDebugHint] = useState(false);
  const [active, setActive] = useState('understand');
  const mod = MODULES.find(m => m.n === lesson.module)!;
  const done = !!prog.completed[id];
  const dbg = prog.debug[id] ?? { attempts: 0, revealed: false };
  const quizState = prog.quiz[id] ?? {};
  const quizAnswered = Object.keys(quizState).length;
  const quizRight = Object.values(quizState).filter(Boolean).length;
  const next = nextLesson(id), prev = prevLesson(id);
  const bookmarked = prog.bookmarks.includes(id);
  const advanced = prog.settings.advancedPanels;

  useEffect(() => { visit(id); }, [id]);

  const stages: StageDef[] = [
    { id: 'understand', title: 'Understand the idea', kicker: 'Understand', icon: 'book', tone: '' },
    ...(lesson.lab ? [{ id: 'visualize', title: 'See it working', kicker: 'Visualize', icon: 'eye' as IconName, tone: 'data' }] : []),
    ...(lesson.program ? [{ id: 'code', title: 'Run it, step by step', kicker: 'Hands-on coding', icon: 'code' as IconName, tone: 'cpu' }] : []),
    { id: 'internals', title: 'What really happens inside', kicker: 'Internal implementation', icon: 'cpu', tone: 'cpu' },
    { id: 'experiments', title: 'Change things and predict', kicker: 'Experiments', icon: 'flask', tone: 'data' },
    { id: 'debug', title: 'Find the bug', kicker: 'Debugging', icon: 'bug', tone: 'err' },
    { id: 'check', title: 'Check your understanding', kicker: 'Knowledge check', icon: 'target', tone: 'ok' },
  ];
  const stageDone: Record<string, boolean> = {
    debug: dbg.revealed || dbg.attempts > 0,
    check: done && quizAnswered >= lesson.quiz.length,
  };

  // scroll-spy: highlight the stage being read
  useEffect(() => {
    const els = stages.map(s => document.getElementById(s.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(entries => {
      const vis = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: '-130px 0px -55% 0px' });
    els.forEach(e => io.observe(e));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  // keep the active tab of the horizontal stage bar in view
  useEffect(() => { revealIn(document.querySelector('.stage-nav'), document.querySelector(`.stage-nav a[href="#${active}"]`), 'x'); }, [active]);

  const checkPractical = () => {
    const ok = lesson.practical.accept.some(a => norm(a) === norm(answer));
    setPractical(ok ? 'right' : 'wrong');
    if (ok) markComplete(id);
  };
  const missingPrereqs = lesson.prerequisites.filter(p => !prog.completed[p]);
  const objectives = [
    lesson.lab ? 'Explore it in an interactive visual lab' : null,
    lesson.program ? (lesson.program.realOnly ? 'Compile and step a real C program with gcc and gdb' : 'Step through a C program and watch memory change') : null,
    'Diagnose and fix a bug in a debugging challenge',
    `Predict results in ${lesson.quiz.length} question${lesson.quiz.length > 1 ? 's' : ''} and complete a practical task`,
  ].filter(Boolean) as string[];

  const stageLinks = (cls: string) => (
    <ol>
      {stages.map(s => (
        <li key={s.id}>
          <a href={`#${s.id}`} className={active === s.id ? 'on' : ''} aria-current={active === s.id ? 'location' : undefined}
            onClick={() => setActive(s.id)}>
            {cls === 'rail' ? s.kicker : <><Icon name={s.icon} size={14} />{s.kicker}</>}
            {cls === 'rail' && stageDone[s.id] && <Icon name="check" size={14} className="ok" label="done" />}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="lesson">
      <article className="lesson-main">
        <header className="lesson-head">
          <div className="eyebrow">
            <span>{pathOfModule(mod.n).title}</span><span aria-hidden>·</span><span>Module {mod.n}: {mod.title}</span>
          </div>
          <h1>{lesson.title}</h1>
          <p className="summary">{lesson.summary}</p>
          <div className="lesson-meta">
            <span className={`status-pill ${done ? 'done' : ''}`}>{done ? <><Icon name="check" size={12} />Completed</> : <><Icon name="clock" size={12} />In progress</>}</span>
            <span className="tag">{lesson.level}</span>
            {lesson.program?.realOnly ? <span className="tag real">Real gcc + gdb</span> : lesson.program ? <span className="tag sim">Simulated execution</span> : null}
            <span className="spacer" />
            <button className={`small ${bookmarked ? 'on' : ''}`} aria-pressed={bookmarked} onClick={() => toggleBookmark(id)}>
              <Icon name="star" size={14} fill={bookmarked} />{bookmarked ? 'Bookmarked' : 'Bookmark'}
            </button>
          </div>
          <div className="prereq-line">
            {lesson.prerequisites.length ? (<>
              <span>Builds on</span>
              {lesson.prerequisites.map(p => { const l = lessonById(p)!; const ok = !!prog.completed[p]; return (
                <Link key={p} href={`/learn/${p}`} className="chip" title={ok ? 'Completed' : 'Not completed yet'}>
                  <span className={`st ${ok ? 'done' : ''}`} style={{ width: 14, height: 14 }}>{ok && <Icon name="check" size={9} />}</span>{l.title}
                </Link>); })}
              {missingPrereqs.length > 0 && <span className="warnnote"><Icon name="info" size={13} />{missingPrereqs.length} not completed — open one if a term is unfamiliar</span>}
            </>) : <span>No prerequisites — a starting point.</span>}
          </div>
          <div className="objectives">
            <div>
              <h3>In this lesson you will</h3>
              <ul>{objectives.map(o => <li key={o}>{o}</li>)}</ul>
            </div>
            {lesson.terms && lesson.terms.length > 0 && (
              <div style={{ maxWidth: 320 }}>
                <h3>Key terms</h3>
                <div className="row" style={{ gap: 6 }}>{lesson.terms.slice(0, 8).map(t => <span key={t.term} className="tag data">{t.term}</span>)}</div>
              </div>
            )}
          </div>
        </header>

        <nav className="stage-nav" aria-label="Lesson stages">{stageLinks('bar')}</nav>

        <Stage s={stages.find(s => s.id === 'understand')!}>
          <div className="prose">{lesson.intro.map((p, i) => <p key={i}><Rich text={p} /></p>)}</div>
          {lesson.terms && (
            <dl className="terms" aria-label="New terms">
              {lesson.terms.map(t => <div key={t.term} style={{ display: 'contents' }}><dt>{t.term}</dt><dd><Rich text={t.meaning} /></dd></div>)}
            </dl>
          )}
        </Stage>

        {lesson.lab && (
          <Stage s={stages.find(s => s.id === 'visualize')!}>
            <p className="lead-note"><Rich text={lesson.lab.caption} /></p>
            <Lab id={lesson.lab.id} props={lesson.lab.props} />
          </Stage>
        )}

        {lesson.program && (
          <Stage s={stages.find(s => s.id === 'code')!}>
            <p className="lead-note"><Rich text={lesson.program.note} /></p>
            <div className="howto" aria-label="How to use the workspace">
              {lesson.program.realOnly && <span><Icon name="info" size={14} />Runs for real: compiled with gcc, stepped with gdb in an isolated sandbox. Press Run.</span>}
              {advanced ? (<>
                <span><kbd>F11</kbd>/<kbd>→</kbd> step into</span><span><kbd>F10</kbd> step over</span><span><kbd>Shift</kbd>+<kbd>F11</kbd> step out</span>
                <span><kbd>F5</kbd> continue to a breakpoint (click a line number)</span><span>“watch” stops when a variable changes</span>
              </>) : (<>
                <span><kbd>→</kbd> next step</span><span><kbd>←</kbd> previous step</span><span>Edit the code to experiment — your version is saved</span>
                <span className="faint">Breakpoints, step over/out and watchpoints: switch to Advanced</span>
              </>)}
            </div>
            <CStepper initialCode={lesson.program.code} storageKey={`${id}:program`} realOnly={lesson.program.realOnly} stdin={lesson.program.stdin} />
          </Stage>
        )}

        <Stage s={stages.find(s => s.id === 'internals')!}>
          <ul className="internals">{lesson.internals.map((t, i) => <li key={i}><Rich text={t} /></li>)}</ul>
        </Stage>

        <Stage s={stages.find(s => s.id === 'experiments')!}>
          <p className="lead-note">Predict the result first, then try it in the {lesson.lab ? 'lab' : ''}{lesson.lab && lesson.program ? ' or the ' : ''}{lesson.program ? 'program' : ''} above.</p>
          <ol className="exp-list">{lesson.experiments.map((t, i) => <li key={i}><span><Rich text={t} /></span></li>)}</ol>
        </Stage>

        <Stage s={stages.find(s => s.id === 'debug')!} right={<span className="small muted">{dbg.attempts} attempt{dbg.attempts === 1 ? '' : 's'}</span>}>
          <div className="prose"><p><Rich text={lesson.debug.brief} /></p></div>
          {lesson.debug.code && <CStepper initialCode={lesson.debug.code} storageKey={`${id}:debug`} startInRun={false} realOnly={lesson.debug.realOnly}
            note="Investigate: run it, step through, and watch the variables and warnings. Then edit the code and fix it." />}
          <div className="debug-steps">
            <div><span className="n">1 · Stuck?</span><button className="small" onClick={() => setShowDebugHint(true)} disabled={showDebugHint}><Icon name="bulb" size={14} />Show a hint</button></div>
            <div><span className="n">2 · Try a fix</span><button className="small" onClick={() => update(p => { p.debug[id] = { attempts: (p.debug[id]?.attempts ?? 0) + 1, revealed: p.debug[id]?.revealed ?? false }; })}><Icon name="check" size={14} />I made an attempt</button></div>
            <div><span className="n">3 · Compare</span><button className="small" disabled={dbg.attempts === 0 && !dbg.revealed} title={dbg.attempts === 0 ? 'Make at least one attempt first' : ''}
              onClick={() => update(p => { p.debug[id] = { attempts: p.debug[id]?.attempts ?? 0, revealed: true }; })}><Icon name="eye" size={14} />Reveal root cause</button>
              {dbg.attempts === 0 && !dbg.revealed && <span className="tiny faint">Available after one attempt</span>}</div>
          </div>
          <div aria-live="polite">
            {showDebugHint && <div className="callout fade-in"><Icon name="bulb" /><div><b>Hint:</b> <Rich text={lesson.debug.hint} /></div></div>}
            {dbg.revealed && <div className="callout ok fade-in"><Icon name="check" /><div><b>Root cause:</b> <Rich text={lesson.debug.rootCause} /><br /><b>Fix:</b> <Rich text={lesson.debug.fix} /></div></div>}
          </div>
        </Stage>

        <Stage s={stages.find(s => s.id === 'check')!}>
          <div className="quiz-top">
            <span className="small muted">{quizAnswered}/{lesson.quiz.length} answered · {quizRight} right first time</span>
            <div className="bar accent" aria-hidden><div style={{ width: `${(quizAnswered / Math.max(1, lesson.quiz.length)) * 100}%` }} /></div>
          </div>
          {lesson.quiz.map((q, i) => (
            <QuizQuestion key={i} q={q} index={i} total={lesson.quiz.length}
              onAnswer={ok => update(p => { p.quiz[id] = p.quiz[id] ?? {}; if (p.quiz[id][i] === undefined) p.quiz[id][i] = ok; })} />
          ))}

          <div className="practical">
            <div className="qn small faint" style={{ textTransform: 'uppercase', letterSpacing: '.05em', fontWeight: 600 }}>Practical task · completes the lesson</div>
            <p style={{ fontSize: 16, margin: '4px 0 0' }}><Rich text={lesson.practical.task} /></p>
            <div className="answer">
              <input value={answer} onChange={e => { setAnswer(e.target.value); setPractical('idle'); }} onKeyDown={e => e.key === 'Enter' && answer.trim() && checkPractical()}
                placeholder="Your answer" aria-label="Practical answer" aria-invalid={practical === 'wrong'} />
              <button className="primary" onClick={checkPractical} disabled={!answer.trim()}>Check answer</button>
              <button className="ghost" onClick={() => setShowHint(true)} disabled={showHint}><Icon name="bulb" size={14} />Hint</button>
            </div>
            <div aria-live="polite">
              {showHint && <div className="callout fade-in"><Icon name="bulb" /><div><Rich text={lesson.practical.hint} /></div></div>}
              {practical === 'wrong' && <div className="callout err fade-in"><Icon name="x" /><div>Not yet. Check with the lab or the program, then try again.</div></div>}
            </div>
          </div>
          {(practical === 'right' || done) && (
            <div className="complete-banner fade-in" role="status">
              <Icon name="check" size={22} />
              <div>
                <b>{practical === 'right' ? 'Correct — lesson complete.' : `Completed on ${new Date(prog.completed[id]).toLocaleDateString()}.`}</b>
                {practical === 'right' && <> <Rich text={lesson.practical.explain} /></>}
                <div className="small muted">It will come back for a quick review question on the Review page.</div>
              </div>
              <span className="spacer" />
              {next && <Link className="btn primary" href={`/learn/${next.id}`}>Next lesson<Icon name="arrowRight" size={14} /></Link>}
            </div>
          )}
          <details className="notes" style={{ marginTop: 20, maxWidth: 900 }} open={!!prog.notes[id]}>
            <summary className="small">My revision notes {prog.notes[id] ? '' : '(optional)'}</summary>
            <textarea rows={3} value={prog.notes[id] ?? ''} onChange={e => update(p => { p.notes[id] = e.target.value; })} placeholder="Write what you learned in your own words…" aria-label="Revision notes" />
          </details>
          {lesson.revisitedIn && <p className="small muted" style={{ marginTop: 12 }}>This idea comes back in: {lesson.revisitedIn.map((r, i) => <span key={r}>{i ? ', ' : ''}<Link href={`/learn/${r}`}>{lessonById(r)?.title}</Link></span>)}.</p>}
        </Stage>

        <nav className="pn" aria-label="Lesson navigation">
          {prev ? <Link href={`/learn/${prev.id}`}><small><Icon name="chevronLeft" size={12} />Previous</small>{prev.title}</Link> : <span />}
          {next ? <Link href={`/learn/${next.id}`} className="next"><small>Next<Icon name="chevronRight" size={12} /></small>{next.title}</Link> : <span />}
        </nav>
      </article>

      <aside className="rail" aria-label="On this page">
        <h4>On this page</h4>
        {stageLinks('rail')}
        <div className="rail-box">
          <div className="row small" style={{ justifyContent: 'space-between' }}><span className="muted">Quiz</span><span>{quizAnswered}/{lesson.quiz.length}</span></div>
          <div className="row small" style={{ justifyContent: 'space-between', marginTop: 4 }}><span className="muted">Practical</span><span>{done ? 'done' : 'open'}</span></div>
          {prev && <Link href={`/learn/${prev.id}`}>← {prev.title}</Link>}
          {next && <Link href={`/learn/${next.id}`}>{next.title} →</Link>}
        </div>
      </aside>
    </div>
  );
}
