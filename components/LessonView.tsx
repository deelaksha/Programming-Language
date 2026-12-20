'use client';
import Walkthrough from '@/components/viz/Walkthrough';
import { VISUALS } from '@/content/visuals';
import { FLOWS } from '@/content/flows';
import SystemFlow from '@/components/viz/SystemFlow';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { Lesson, QuizQ } from '@/lib/lesson-types';
import { lessonById, MODULES, nextLesson, prevLesson } from '@/content/catalog';
import { pathOfModule } from '@/content/paths';
import { markComplete, toggleBookmark, triedPractical, update, usedHint, usedLab, useProgress, visit } from '@/lib/progress';
import CStepper from './stepper/CStepper';
import { useExecHealth } from '@/lib/real/health-client';
import { hasRecording } from '@/lib/real/recorded';
import Lab from './labs';
import ArchMap from './ArchMap';
import { layerOf } from '@/lib/layers';
import Icon, { type IconName } from './ui/Icon';
import { revealIn } from '@/lib/scroll';
import { toast } from '@/lib/toast';

type Def = { term: string; meaning: string };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A new term in the text: press it to read its definition in place. */
function TermRef({ word, meaning }: { word: string; meaning: string }) {
  const [open, setOpen] = useState(false);
  return (<>
    <button type="button" className="term-ref" aria-expanded={open} onClick={() => setOpen(o => !o)} data-tip={open ? undefined : 'Definition'}>{word}</button>
    {open && <span className="term-def" role="note"><Inline text={meaning} /></span>}
  </>);
}

/** Plain text with the first mention of each defined term made expandable. */
function withDefs(text: string, defs: Def[] | undefined, key: number): React.ReactNode {
  if (!defs?.length) return text;
  const re = new RegExp(`\\b(${defs.map(d => esc(d.term)).join('|')})\\b`, 'i');
  const out: React.ReactNode[] = []; let rest = text; let k = 0; const used = new Set<string>();
  for (let m = re.exec(rest); m; m = re.exec(rest)) {
    const d = defs.find(x => x.term.toLowerCase() === m![1].toLowerCase())!;
    if (used.has(d.term)) { out.push(rest.slice(0, m.index + m[1].length)); rest = rest.slice(m.index + m[1].length); continue; }
    used.add(d.term);
    out.push(rest.slice(0, m.index), <TermRef key={`${key}-${k++}`} word={m[1]} meaning={d.meaning} />);
    rest = rest.slice(m.index + m[1].length);
  }
  out.push(rest);
  return out;
}

/** Renders `code` and **bold** inside lesson text; `defs` are terms to make expandable on first mention. */
function Inline({ text, defs }: { text: string; defs?: Def[] }) {
  const parts = text.split(/(`[^`\n]+`|\*\*[^*]+\*\*)/g);
  return <>{parts.map((p, i) => p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : withDefs(p, defs, i))}</>;
}

/** Inline `code` and **bold**; text with line breaks may also hold listings: a ```fenced``` block, or
 *  consecutive lines that each consist of one `code` span. Listings render as a block-styled <code>
 *  (valid inside <p>). Other line breaks become <br>. */
export function Rich({ text, defs }: { text: string; defs?: Def[] }) {
  if (!text.includes('\n')) return <Inline text={text} defs={defs} />;
  const out: React.ReactNode[] = []; const lines = text.split('\n');
  const isCodeLine = (l: string) => /^`[^`]*`$/.test(l.trim()) && l.trim().length > 2;
  let k = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.trim().startsWith('```')) {
      const body: string[] = []; i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) body.push(lines[i++]);
      out.push(<code key={k++} className="code-block">{body.join('\n')}</code>);
    } else if (isCodeLine(l)) {
      const body: string[] = [];
      while (i < lines.length && isCodeLine(lines[i])) body.push(lines[i++].trim().slice(1, -1));
      i--;
      out.push(<code key={k++} className="code-block">{body.join('\n')}</code>);
    } else {
      if (out.length && i > 0 && !isCodeLine(lines[i - 1]) && !lines[i - 1].trim().startsWith('```')) out.push(<br key={k++} />);
      out.push(<Inline key={k++} text={l} defs={defs} />);
    }
  }
  return <>{out}</>;
}

/** One multiple-choice prediction question. The answer is only revealed after an attempt. */
export function QuizQuestion({ q, onAnswer, index, total, onHint, reread }: {
  q: QuizQ; onAnswer?: (correct: boolean) => void; index?: number; total?: number;
  /** called when the learner uses the option-removal hint (counts against mastery) */
  onHint?: () => void;
  /** where the idea behind the question is explained, offered after a wrong answer */
  reread?: { href: string; label: string }[];
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [wrong, setWrong] = useState<number[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [elim, setElim] = useState<number | null>(null);
  const solved = picked === q.answer || revealed;
  // hint: rule out one wrong option the learner has not already tried
  const wrongLeft = q.options.map((_, i) => i).filter(i => i !== q.answer && !wrong.includes(i));
  const canHint = !solved && elim === null && wrongLeft.length > 1;
  const pick = (i: number) => {
    onAnswer?.(i === q.answer);
    setPicked(i);
    if (i !== q.answer) setWrong(w => [...w, i]);
  };
  return (
    <div className="quiz-q">
      <div className="qhead">
        {index !== undefined && <div className="qn">Question {index + 1}{total ? ` of ${total}` : ''}</div>}
        {canHint && <button className="ghost small" onClick={() => { onHint?.(); setElim(wrongLeft[(q.q.length + q.options.length) % wrongLeft.length]); }}><Icon name="bulb" size={14} />Hint: remove one option</button>}
      </div>
      <div className="qtext"><Rich text={q.q} /></div>
      {q.code && <pre>{q.code}</pre>}
      <div className="quiz-opts" role="group" aria-label="Answer options">
        {q.options.map((o, i) => {
          const isRight = solved && i === q.answer;
          const isWrong = wrong.includes(i);
          const isElim = elim === i && !isWrong;
          return (
            <button key={i} disabled={solved || isWrong || isElim} onClick={() => pick(i)}
              className={isRight ? 'right' : isWrong ? 'wrong' : isElim ? 'elim' : solved ? 'dim' : ''}>
              <span className="letter">{String.fromCharCode(65 + i)}</span>
              <span><Rich text={o} /></span>
              {isRight && <span className="mark"><Icon name="check" size={14} />Correct</span>}
              {isWrong && <span className="mark"><Icon name="x" size={14} />Incorrect</span>}
              {isElim && !solved && <span className="mark">ruled out by hint</span>}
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
            <span className="small err-text"><Icon name="x" size={14} /> Not quite. Pick another option{reread?.length ? ', or go back to the explanation first' : ''}.</span>
            {reread?.map(x => <a key={x.href} className="small" href={x.href}>{x.label}</a>)}
            <button className="ghost small" onClick={() => setRevealed(true)}>Show the answer</button>
          </div>
        )}
      </div>
    </div>
  );
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^"|"$/g, '');

// Section ids stay stable (deep links such as #visualize); only the labels are shown.
interface StageDef { id: string; label: string; icon: IconName; tone: string; wide?: boolean }

function Stage({ s, children, right, hidden }: { s: StageDef; children: React.ReactNode; right?: React.ReactNode; hidden?: boolean }) {
  return (
    <section className={`stage ${s.wide ? 'wide' : ''}`} id={s.id} aria-labelledby={`${s.id}-h`} hidden={hidden}>
      <div className="stage-head">
        <span className={`stage-icon ${s.tone}`}><Icon name={s.icon} size={16} /></span>
        <h2 id={`${s.id}-h`}>{s.label}</h2>
        {right && <div className="right">{right}</div>}
      </div>
      {children}
    </section>
  );
}

/** `lesson` is passed from the server page, so the browser receives only this lesson's body. */
// labs that are teaching models of hardware, or of switch software, rather than runs of C
const HW_MODEL = new Set(['Digital electronics', 'CPU architecture', 'Device drivers', 'ASIC']);

/** The run-mode badge of a Real-only lesson, from the execution service's actual health. */
function RealBadge({ id }: { id: string }) {
  const h = useExecHealth();
  const [rec, setRec] = useState(false);
  useEffect(() => { hasRecording(id).then(setRec); }, [id]);
  if (!h) return <span className="tag">Checking execution service…</span>;
  if (h.available) return <span className="tag real" data-tip="Compiled with gcc and stepped with gdb in an isolated sandbox, live">Real execution available</span>;
  if (rec) return <span className="tag rec" data-tip={`Live execution is unavailable (${h.reason}). A genuine gcc + gdb run of this program, captured earlier in the sandbox, can be replayed.`}>Recorded execution example</span>;
  return <span className="tag unavail" data-tip={h.reason}>Execution service unavailable</span>;
}

export default function LessonView({ id, lesson }: { id: string; lesson: Lesson }) {
  const prog = useProgress();
  const [answer, setAnswer] = useState('');
  const [practical, setPractical] = useState<'idle' | 'right' | 'wrong'>('idle');
  const [showHint, setShowHint] = useState(false);
  const [showDebugHint, setShowDebugHint] = useState(false);
  const [observed, setObserved] = useState(false);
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
  // guided: one stage at a time (default for the complete-beginner goal); full: the whole lesson as one page
  const guided = (prog.settings.lessonMode ?? (prog.goal === 'beginner' ? 'guided' : 'full')) === 'guided';
  const cat = lessonById(id);
  // each new term becomes an expandable definition in the first intro paragraph that mentions it
  const firstDefs = useMemo(() => {
    const out: Def[][] = lesson.intro.map(() => []);
    for (const t of lesson.terms ?? []) {
      const re = new RegExp(`\\b${esc(t.term)}\\b`, 'i');
      const i = lesson.intro.findIndex(p => re.test(p.replace(/`[^`]*`/g, '')));
      if (i >= 0) out[i].push(t);
    }
    return out;
  }, [lesson]);

  useEffect(() => { visit(id); }, [id]);

  const visual = VISUALS[id];
  const flow = FLOWS[id];
  const stages: StageDef[] = [
    ...(guided ? [{ id: 'overview', label: 'Why it matters', icon: 'target' as IconName, tone: '' }] : []),
    { id: 'understand', label: 'Understand', icon: 'book', tone: '' },
    ...(lesson.lab || visual || flow ? [{ id: 'visualize', label: 'Visualize', icon: 'eye' as IconName, tone: 'data', wide: true }] : []),
    ...(lesson.program ? [{ id: 'code', label: 'Code', icon: 'code' as IconName, tone: 'cpu', wide: true }] : []),
    { id: 'internals', label: 'Internals', icon: 'cpu', tone: 'cpu' },
    { id: 'experiments', label: 'Practice', icon: 'flask', tone: 'data' },
    { id: 'debug', label: 'Debug', icon: 'bug', tone: 'err', wide: true },
    { id: 'check', label: 'Quiz', icon: 'quiz', tone: 'ok' },
    ...(guided ? [{ id: 'summary', label: 'Summary', icon: 'repeat' as IconName, tone: 'ok' }] : []),
  ];
  const stageIdx = Math.max(0, stages.findIndex(s => s.id === active));
  const hide = (sid: string) => guided && active !== sid;
  const goStage = (sid: string) => {
    setActive(sid);
    history.replaceState(null, '', `#${sid}`);
    document.querySelector('.lesson-main')?.scrollIntoView({ block: 'start', behavior: 'auto' });
  };
  // guided: the stage comes from the address (#visualize …), so links and reloads land on it
  useEffect(() => {
    if (!guided) return;
    const fromHash = () => { const h = location.hash.slice(1); setActive(stages.some(s => s.id === h) ? h : 'overview'); };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guided, id]);
  const stageDone: Record<string, boolean> = {
    debug: dbg.revealed || dbg.attempts > 0,
    check: done && quizAnswered >= lesson.quiz.length,
  };

  // scroll-spy: highlight the stage being read
  useEffect(() => {
    if (guided) return;
    const els = stages.map(s => document.getElementById(s.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(entries => {
      const vis = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: '-130px 0px -55% 0px' });
    els.forEach(e => io.observe(e));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, guided]);
  // keep the active tab of the horizontal stage bar in view
  useEffect(() => { revealIn(document.querySelector('.stage-nav'), document.querySelector(`.stage-nav a[href="#${active}"]`), 'x'); }, [active]);

  const checkPractical = () => {
    const ok = lesson.practical.accept.some(a => norm(a) === norm(answer));
    setPractical(ok ? 'right' : 'wrong');
    if (!prog.completed[id]) triedPractical(id);   // attempts before completion count toward mastery
    if (ok) markComplete(id);
  };
  const missingPrereqs = lesson.prerequisites.filter(p => !prog.completed[p]);
  // lesson progress = the three checkpoints the app actually records
  const checkpoints = [
    { label: 'Debug attempt', ok: stageDone.debug },
    { label: `Quiz ${quizAnswered}/${lesson.quiz.length}`, ok: quizAnswered >= lesson.quiz.length },
    { label: 'Practical task', ok: done },
  ];
  const cpDone = checkpoints.filter(c => c.ok).length;
  const bookmark = () => { toggleBookmark(id); toast(bookmarked ? 'Bookmark removed' : 'Lesson bookmarked', bookmarked ? 'info' : 'ok'); };

  const stageLinks = (cls: string) => (
    <ol>
      {stages.map(s => (
        <li key={s.id}>
          <a href={`#${s.id}`} className={active === s.id ? 'on' : ''} aria-current={active === s.id ? (guided ? 'step' : 'location') : undefined}
            onClick={e => { if (guided) { e.preventDefault(); goStage(s.id); } else setActive(s.id); }}>
            {cls === 'rail' ? s.label : <><Icon name={s.icon} size={14} />{s.label}</>}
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
          <nav className="eyebrow" aria-label="Lesson location">
            <span>{pathOfModule(mod.n).title}</span><Icon name="chevronRight" size={12} /><span>{mod.title}</span>
          </nav>
          <div className="title-row">
            <h1>{lesson.title}</h1>
            <button className={`icon-btn bm-btn ${bookmarked ? 'on' : ''}`} aria-pressed={bookmarked} onClick={bookmark}
              aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark this lesson'} data-tip={bookmarked ? 'Remove bookmark' : 'Bookmark'} data-tip-pos="left">
              <Icon name="star" size={17} fill={bookmarked} />
            </button>
          </div>
          <p className="summary">{lesson.summary}</p>
          <div className="lesson-meta">
            <span className="tag">{lesson.level}</span>
            {cat && <span className="tag" data-tip="Estimated: reading plus the lab, program, debugging and knowledge checks"><Icon name="clock" size={12} />about {cat.minutes} min</span>}
            {lesson.program?.realOnly ? <RealBadge id={id} />
              : lesson.program ? <span className="tag sim" data-tip="Stepped by the in-browser simulator">Simulated execution</span> : null}
            {(() => { const c = lessonById(id)?.lab?.category; return c && (HW_MODEL.has(c) || c === 'SONiC')
              ? <span className="tag" data-tip={`The lab is a teaching model of ${c === 'SONiC' ? 'SONiC switch software' : 'the hardware'}, not data captured from a real device`}>{c === 'SONiC' ? 'Educational model' : 'Educational hardware model'}</span> : null; })()}
            <span className="lesson-progress" aria-label={`Lesson progress: ${cpDone} of 3 checkpoints`}>
              {done ? <span className="status-pill done"><Icon name="check" size={12} />Completed</span> : (<>
                <span className="cp-bar" aria-hidden>{checkpoints.map(c => <i key={c.label} className={c.ok ? 'on' : ''} title={c.label} />)}</span>
                <span className="small muted">{cpDone}/3 checkpoints</span>
              </>)}
            </span>
          </div>
          <div className="seg sm lesson-mode" role="group" aria-label="Lesson layout">
            <button className={guided ? 'on' : ''} aria-pressed={guided} onClick={() => update(p => { p.settings.lessonMode = 'guided'; })} data-tip="One stage at a time">Guided</button>
            <button className={!guided ? 'on' : ''} aria-pressed={!guided} onClick={() => update(p => { p.settings.lessonMode = 'full'; })} data-tip="The whole lesson on one page">Full page</button>
          </div>
          {cat && (
            <details className="prereq where">
              <summary><Icon name="map" size={14} />Where this fits in the system<Icon name="chevronDown" size={14} className="chev" /></summary>
              <ArchMap current={layerOf(cat)} />
            </details>
          )}
          {lesson.prerequisites.length > 0 && (
            <details className="prereq">
              <summary>
                <Icon name="layers" size={14} />Builds on {lesson.prerequisites.length} lesson{lesson.prerequisites.length > 1 ? 's' : ''}
                {missingPrereqs.length > 0 && <span className="warnnote"> · {missingPrereqs.length} not completed</span>}
                <Icon name="chevronDown" size={14} className="chev" />
              </summary>
              <div className="prereq-list">
                {lesson.prerequisites.map(p => { const l = lessonById(p)!; const ok = !!prog.completed[p]; return (
                  <Link key={p} href={`/learn/${p}`} className="chip">
                    <span className={`lst ${ok ? 'done' : ''}`} aria-hidden>{ok ? <Icon name="check" size={12} /> : <span className="lst-dot" />}</span>{l.title}
                    <span className="sr-only">{ok ? '(completed)' : '(not completed)'}</span>
                  </Link>); })}
              </div>
            </details>
          )}
        </header>

        <nav className="stage-nav" aria-label="Lesson stages">{stageLinks('bar')}</nav>

        {guided && (
          <Stage s={stages.find(s => s.id === 'overview')!} hidden={hide('overview')}>
            <dl className="overview">
              <dt>You will learn</dt><dd><Rich text={lesson.summary} /></dd>
              <dt>Practical task</dt><dd><Rich text={lesson.practical.task} /> <span className="faint small">(answer it in the Quiz stage to complete the lesson)</span></dd>
              {lesson.prerequisites.length > 0 && <><dt>Builds on</dt><dd>{lesson.prerequisites.map((p, i) => <span key={p}>{i ? ', ' : ''}<Link href={`/learn/${p}`}>{lessonById(p)?.title}</Link>{prog.completed[p] ? ' ✓' : ' (not completed)'}</span>)}</dd></>}
              {lesson.revisitedIn && <><dt>Used later in</dt><dd>{lesson.revisitedIn.map((r, i) => <span key={r}>{i ? ', ' : ''}<Link href={`/learn/${r}`}>{lessonById(r)?.title}</Link></span>)}</dd></>}
              <dt>Stages</dt><dd>{stages.filter(s => s.id !== 'overview').map(s => s.label).join(' → ')}{cat ? ` · about ${cat.minutes} min` : ''}</dd>
            </dl>
          </Stage>
        )}

        <Stage s={stages.find(s => s.id === 'understand')!} hidden={hide('understand')}>
          <div className="prose">{lesson.intro.map((p, i) => <p key={i}><Rich text={p} defs={firstDefs[i]} /></p>)}</div>
          {lesson.terms && (
            <dl className="terms" aria-label="New terms">
              {lesson.terms.map(t => <div key={t.term} style={{ display: 'contents' }}><dt>{t.term}</dt><dd><Rich text={t.meaning} /></dd></div>)}
            </dl>
          )}
        </Stage>

        {(lesson.lab || visual || flow) && (
          <Stage s={stages.find(s => s.id === 'visualize')!} hidden={hide('visualize')}>
            {visual && <Walkthrough key={id} id={id} v={visual} />}
            {flow && <SystemFlow key={`f-${id}`} flow={flow} />}
            {lesson.lab && <>
              {(visual || flow) && <h3 className="walk-lab-title">Experiment</h3>}
              <p className="lead-note"><Rich text={lesson.lab.caption} /></p>
              <div onPointerDownCapture={() => usedLab(id)} onKeyDownCapture={() => usedLab(id)}><Lab key={id} id={lesson.lab.id} props={lesson.lab.props} /></div>
            </>}
          </Stage>
        )}

        {lesson.program && (
          <Stage s={stages.find(s => s.id === 'code')!} hidden={hide('code')}>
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
            <CStepper initialCode={lesson.program.code} storageKey={`${id}:program`} realOnly={lesson.program.realOnly} stdin={lesson.program.stdin} recordingId={lesson.program.realOnly ? id : undefined} />
          </Stage>
        )}

        <Stage s={stages.find(s => s.id === 'internals')!} hidden={hide('internals')}>
          <ul className="internals">{(guided ? lesson.internals.slice(0, 2) : lesson.internals).map((t, i) => <li key={i}><Rich text={t} /></li>)}</ul>
          {guided && lesson.internals.length > 2 && (
            <details className="deeper"><summary>Deeper technical detail ({lesson.internals.length - 2} more)</summary>
              <ul className="internals">{lesson.internals.slice(2).map((t, i) => <li key={i}><Rich text={t} /></li>)}</ul></details>
          )}
        </Stage>

        <Stage s={stages.find(s => s.id === 'experiments')!} hidden={hide('experiments')}>
          <p className="lead-note">Predict the result first, then try it in the {lesson.lab ? 'lab' : ''}{lesson.lab && lesson.program ? ' or the ' : ''}{lesson.program ? 'program' : ''} above.</p>
          <ol className="exp-list">{lesson.experiments.map((t, i) => <li key={i}><span><Rich text={t} /></span></li>)}</ol>
        </Stage>

        <Stage s={stages.find(s => s.id === 'debug')!} hidden={hide('debug')} right={<span className="small muted">{dbg.attempts} fix attempt{dbg.attempts === 1 ? '' : 's'}</span>}>
          <ol className="dbg-flow">
            <li className="done"><div className="dbg-n">Problem</div>
              <div className="prose"><p><Rich text={lesson.debug.brief} /></p></div></li>
            {lesson.debug.code && (
              <li className="done wide"><div className="dbg-n">Program</div>
                <CStepper initialCode={lesson.debug.code} storageKey={`${id}:debug`} startInRun={false} realOnly={lesson.debug.realOnly}
                  note="Run it as it is first. Do not fix anything yet." /></li>
            )}
            <li className={observed ? 'done' : ''}><div className="dbg-n">Observed behavior</div>
              <p className="small">{lesson.debug.code
                ? 'Run the program and look at the output, the Warnings tab and the variables. Write down what is wrong before reading further.'
                : `Reproduce the claim with the ${lesson.lab ? 'lab' : 'program'} above and write down what you actually see before reading further.`}</p>
              <button className="small" onClick={() => setObserved(true)} disabled={observed} aria-pressed={observed}><Icon name="eye" size={14} />{observed ? 'Observed' : 'I have observed the problem'}</button></li>
            <li className={observed ? 'done' : ''}><div className="dbg-n">Investigation</div>
              <ul className="small dbg-checks">
                <li>Step to the line where the first wrong value appears.</li>
                <li>Compare each variable with what you expected it to hold.</li>
                <li>Ask which assumption in the code that line breaks.</li>
              </ul></li>
            <li className={showDebugHint ? 'done' : ''}><div className="dbg-n">Hint</div>
              {showDebugHint ? <div className="callout fade-in"><Icon name="bulb" /><div><Rich text={lesson.debug.hint} /></div></div>
                : <button className="small" onClick={() => setShowDebugHint(true)} disabled={!observed} data-tip={!observed ? 'Observe the problem first' : undefined}><Icon name="bulb" size={14} />Show a hint</button>}</li>
            <li className={dbg.attempts > 0 ? 'done' : ''}><div className="dbg-n">Fix</div>
              <p className="small">Edit the program above, run it again and check the output.</p>
              <button className="small" onClick={() => { update(p => { p.debug[id] = { attempts: (p.debug[id]?.attempts ?? 0) + 1, revealed: p.debug[id]?.revealed ?? false }; }); toast('Fix attempt recorded'); }}>
                <Icon name="edit" size={14} />I tried a fix</button></li>
            <li className={dbg.revealed ? 'done' : ''}><div className="dbg-n">Validation</div>
              <div aria-live="polite">
                {dbg.revealed
                  ? <div className="callout ok fade-in"><Icon name="check" /><div><b>Root cause:</b> <Rich text={lesson.debug.rootCause} /><br /><b>Fix:</b> <Rich text={lesson.debug.fix} /></div></div>
                  : <><button className="small" disabled={dbg.attempts === 0} onClick={() => { usedHint(id); update(p => { p.debug[id] = { attempts: p.debug[id]?.attempts ?? 0, revealed: true }; }); }}>
                      <Icon name="target" size={14} />Compare with the root cause</button>
                    {dbg.attempts === 0 && <span className="tiny faint" style={{ marginLeft: 8 }}>Available after one fix attempt</span>}</>}
              </div></li>
          </ol>
        </Stage>

        <Stage s={stages.find(s => s.id === 'check')!} hidden={hide('check')}>
          <div className="quiz-top">
            <span className="small muted">{quizAnswered}/{lesson.quiz.length} answered · {quizRight} right first time</span>
            <div className="bar accent" aria-hidden><div style={{ width: `${(quizAnswered / Math.max(1, lesson.quiz.length)) * 100}%` }} /></div>
          </div>
          {lesson.quiz.map((q, i) => (
            <QuizQuestion key={i} q={q} index={i} total={lesson.quiz.length}
              onHint={() => { if (!prog.completed[id]) usedHint(id); }}
              reread={[{ href: '#understand', label: 'Re-read: Understand' }, ...(lesson.lab ? [{ href: '#visualize', label: 'Try it in the lab' }] : []), ...(lesson.program ? [{ href: '#code', label: 'Step the program' }] : [])]}
              onAnswer={ok => update(p => { p.quiz[id] = p.quiz[id] ?? {}; if (p.quiz[id][i] === undefined) p.quiz[id][i] = ok; })} />
          ))}

          <div className="practical">
            <div className="qn">Practical task · completes the lesson</div>
            <p className="ptask"><Rich text={lesson.practical.task} /></p>
            <div className="answer">
              <input value={answer} onChange={e => { setAnswer(e.target.value); setPractical('idle'); }} onKeyDown={e => e.key === 'Enter' && answer.trim() && checkPractical()}
                placeholder="Your answer" aria-label="Practical answer" aria-invalid={practical === 'wrong'} />
              <button className="primary" onClick={checkPractical} disabled={!answer.trim()}>Check answer</button>
              <button className="ghost" onClick={() => { setShowHint(true); if (!prog.completed[id]) usedHint(id); }} disabled={showHint}><Icon name="bulb" size={14} />Hint</button>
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
          <details className="notes" open={!!prog.notes[id]}>
            <summary className="small">My revision notes {prog.notes[id] ? '' : '(optional)'}</summary>
            <textarea rows={3} value={prog.notes[id] ?? ''} onChange={e => update(p => { p.notes[id] = e.target.value; })} placeholder="Write what you learned in your own words…" aria-label="Revision notes" />
          </details>
          {lesson.revisitedIn && <p className="small muted" style={{ marginTop: 12 }}>This idea comes back in: {lesson.revisitedIn.map((r, i) => <span key={r}>{i ? ', ' : ''}<Link href={`/learn/${r}`}>{lessonById(r)?.title}</Link></span>)}.</p>}
        </Stage>

        {guided && (
          <Stage s={stages.find(s => s.id === 'summary')!} hidden={hide('summary')}>
            <div className="prose"><p><Rich text={lesson.summary} /></p></div>
            {lesson.terms && <dl className="terms" aria-label="Terms to remember">{lesson.terms.map(t => <div key={t.term} style={{ display: 'contents' }}><dt>{t.term}</dt><dd><Rich text={t.meaning} /></dd></div>)}</dl>}
            <p className="small muted">{done ? `Completed. ${quizRight} of ${lesson.quiz.length} knowledge checks right on the first try.` : 'Not completed yet: solve the practical task in the Quiz stage.'}
              {' '}Completed lessons return on the Review page after 1, 3, 7, 16 and 35 days.</p>
            {prog.notes[id] && <div className="callout"><Icon name="edit" /><div><b>Your notes</b><br />{prog.notes[id]}</div></div>}
          </Stage>
        )}

        {guided && (
          <nav className="guided-pager" aria-label="Lesson stages">
            {stageIdx > 0 ? <button onClick={() => goStage(stages[stageIdx - 1].id)}><Icon name="chevronLeft" size={14} />{stages[stageIdx - 1].label}</button> : <span />}
            <span className="small muted">Stage {stageIdx + 1} of {stages.length}</span>
            {stageIdx < stages.length - 1
              ? <button className="primary" onClick={() => goStage(stages[stageIdx + 1].id)}>{stages[stageIdx + 1].label}<Icon name="chevronRight" size={14} /></button>
              : next ? <Link className="btn primary" href={`/learn/${next.id}`}>Next lesson<Icon name="arrowRight" size={14} /></Link> : <span />}
          </nav>
        )}

        <nav className="pn" aria-label="Lesson navigation">
          {prev ? <Link href={`/learn/${prev.id}`}><small><Icon name="chevronLeft" size={12} />Previous</small>{prev.title}</Link> : <span />}
          {next ? <Link href={`/learn/${next.id}`} className="next"><small>Next<Icon name="chevronRight" size={12} /></small>{next.title}</Link> : <span />}
        </nav>
      </article>

      <aside className="rail" aria-label="On this page">
        <h4>On this page</h4>
        {stageLinks('rail')}
        <div className="rail-box">
          {checkpoints.map(c => (
            <div key={c.label} className="rail-cp"><span className={`lst ${c.ok ? 'done' : ''}`} aria-hidden>{c.ok ? <Icon name="check" size={12} /> : <span className="lst-dot" />}</span>
              {c.label}<span className="sr-only">{c.ok ? '(done)' : '(open)'}</span></div>
          ))}
        </div>
      </aside>
    </div>
  );
}
