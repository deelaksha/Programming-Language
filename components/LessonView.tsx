'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import type { Lesson, QuizQ } from '@/lib/lesson-types';
import { lessonById } from '@/content/catalog';
import { courseOf, groupOf, nextInCourses } from '@/content/courses';
import { VISUALS } from '@/content/visuals';
import { FLOWS } from '@/content/flows';
import { markComplete, toggleBookmark, triedPractical, usedHint, usedLab, useProgress, visit } from '@/lib/progress';
import { runC } from '@/lib/cinterp/interp';
import { useExecHealth } from '@/lib/real/health-client';
import { hasRecording, loadRecording } from '@/lib/real/recorded';
import { highlightLine } from './stepper/highlight';
import Icon from './ui/Icon';
import { toast } from '@/lib/toast';
import { GUIDES } from './guides';

// Lesson-specific visuals load only when their tab is opened.
const Hold = ({ h }: { h: number }) => <div className="lazy-hold" style={{ minHeight: h }} aria-hidden />;
const Lab = dynamic(() => import('./labs'), { ssr: false, loading: () => <Hold h={420} /> });
const Walkthrough = dynamic(() => import('./viz/Walkthrough'), { ssr: false, loading: () => <Hold h={360} /> });
const SystemFlow = dynamic(() => import('./viz/SystemFlow'), { ssr: false, loading: () => <Hold h={320} /> });

type Def = { term: string; meaning: string };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// whole-word match that also works for terms starting or ending with a symbol (%d, <stdint.h>, Member (field))
const wordRe = (alt: string) => new RegExp(`(?<!\\w)(${alt})(?!\\w)`, 'i');

/** A new term in the text: press it to read its definition in place. */
function TermRef({ word, meaning }: { word: string; meaning: string }) {
  const [open, setOpen] = useState(false);
  return (<>
    <button type="button" className="term-ref" aria-expanded={open} onClick={() => setOpen(o => !o)} data-tip={open ? undefined : 'Definition'}>{word}</button>
    {open && <span className="term-def" role="note"><Inline text={meaning} /></span>}
  </>);
}

/** Plain text with the first mention of each defined term made expandable. */
function withDefs(text: string, defs: Def[] | undefined, key: number, used = new Set<string>()): React.ReactNode {
  if (!defs?.length) return text;
  const re = wordRe(defs.map(d => esc(d.term)).join('|'));
  const out: React.ReactNode[] = []; let rest = text; let k = 0;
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
  const used = new Set<string>();
  return <>{parts.map((p, i) => p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : p.startsWith('**') ? <b key={i}>{withDefs(p.slice(2, -2), defs, i, used)}</b> : withDefs(p, defs, i, used))}</>;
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

/** The order options are shown in. The content lists the right answer first in most questions, so the
 *  display order is shuffled with a seed taken from the question text: stable across reloads, but the right
 *  answer's position varies. All-numeric option sets are shown in ascending order instead. */
export function optionOrder(q: QuizQ): number[] {
  const idx = q.options.map((_, i) => i);
  const num = (s: string) => (/^\s*-?\d+(\.\d+)?\s*$/.test(s) ? Number(s) : NaN);
  if (q.options.every(o => !Number.isNaN(num(o)))) return idx.sort((a, b) => num(q.options[a]) - num(q.options[b]));
  let h = 2166136261;
  for (const c of q.q + q.options.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  for (let i = idx.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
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
  const order = useMemo(() => optionOrder(q), [q]);
  return (
    <div className="quiz-q">
      <div className="qhead">
        {index !== undefined && <div className="qn">Question {index + 1}{total ? ` of ${total}` : ''}</div>}
        {canHint && <button className="ghost small" onClick={() => { onHint?.(); setElim(wrongLeft[(q.q.length + q.options.length) % wrongLeft.length]); }}><Icon name="bulb" size={14} />Hint: remove one option</button>}
      </div>
      <div className="qtext"><Rich text={q.q} /></div>
      {q.code && <pre>{q.code}</pre>}
      <div className="quiz-opts" role="group" aria-label="Answer options">
        {order.map((i, pos) => {
          const o = q.options[i];
          const isRight = solved && i === q.answer;
          const isWrong = wrong.includes(i);
          const isElim = elim === i && !isWrong;
          return (
            <button key={i} disabled={solved || isWrong || isElim} onClick={() => pick(i)}
              className={isRight ? 'right' : isWrong ? 'wrong' : isElim ? 'elim' : solved ? 'dim' : ''}>
              <span className="letter">{String.fromCharCode(65 + pos)}</span>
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

// ---------------------------------------------------------------------------------------------
// Playground: an editor, standard input and the program's output. No memory or call-stack panels
// here: those are taught once, in the memory lessons, and stay available in the full Playground page.

/** A plain C editor: a transparent textarea over highlighted code, with line numbers. */
function CodeEditor({ code, onChange, onRun }: { code: string; onChange: (c: string) => void; onRun: () => void }) {
  const lines = code.split('\n');
  const hl = useMemo(() => { const st = { v: false }; return lines.map(l => highlightLine(l, st)); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pk-editor">
      <ol className="pk-gutter" aria-hidden>{lines.map((_, i) => <li key={i}>{i + 1}</li>)}</ol>
      <div className="pk-code">
        <pre aria-hidden>{hl.map((l, i) => <div key={i}>{l.length ? l : ' '}</div>)}</pre>
        <textarea value={code} spellCheck={false} aria-label="C source code" wrap="off"
          onChange={e => onChange(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onRun(); }
            if (e.key === 'Tab') {
              e.preventDefault();
              const t = e.currentTarget, a = t.selectionStart, b = t.selectionEnd;
              onChange(code.slice(0, a) + '    ' + code.slice(b));
              requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = a + 4; });
            }
          }} />
      </div>
    </div>
  );
}

interface Example { label: string; code: string; stdin: string; realOnly?: boolean; recordingId?: string }
type Out = { text: string; tone: 'ok' | 'err' | 'info'; badge: string };

/** Runs in the browser simulator, or with real gcc when the program needs it (else its recorded run). */
async function runExample(ex: Example, code: string, stdin: string, real: boolean): Promise<Out> {
  if (!ex.realOnly) {
    const r = runC(code, { stdin });
    if (r.compileError) return { text: `line ${r.compileError.line}: ${r.compileError.message}`, tone: 'err', badge: 'Compile error' };
    const err = r.snapshots.find(x => x.error)?.error;
    const warn = r.allWarnings.map(w => `warning (line ${w.line}): ${w.message}`).join('\n');
    return { text: [r.output, err && `runtime error: ${err}`, warn].filter(Boolean).join('\n') || '(no output)', tone: err ? 'err' : 'ok', badge: `exit ${r.exitCode ?? '?'}` };
  }
  if (real) {
    try {
      const res = await fetch('/api/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, std: 'c17', stdin }) });
      const j = await res.json();
      if (!j.ok) return { text: j.error, tone: 'err', badge: 'Error' };
      const { compile, run } = j.result;
      if (!compile.ok) return { text: compile.output, tone: 'err', badge: 'Compile error' };
      return { text: [run?.stdout, run?.stderr].filter(Boolean).join('\n') || '(no output)', tone: run?.exitCode === 0 ? 'ok' : 'err', badge: `exit ${run?.exitCode ?? '?'} · gcc` };
    } catch (e) { return { text: (e as Error).message, tone: 'err', badge: 'Error' }; }
  }
  if (ex.recordingId && code === ex.code && await hasRecording(ex.recordingId)) {
    const run = (await loadRecording(ex.recordingId)).result.run;
    return { text: [run?.stdout, run?.stderr].filter(Boolean).join('\n') || '(no output)', tone: 'info', badge: 'Recorded gcc run' };
  }
  return { text: 'This program needs real gcc (system calls, threads or the kernel), and the execution service is not available here. Run the original example to see its recorded output.', tone: 'info', badge: 'Unavailable' };
}

function Playground({ id, examples }: { id: string; examples: Example[] }) {
  const prog = useProgress();
  const health = useExecHealth();
  const [pick, setPick] = useState(0);
  const ex = examples[pick];
  const key = `${id}:pk${pick}`;
  const [code, setCode] = useState(ex.code);
  const [stdin, setStdin] = useState(ex.stdin);
  const [out, setOut] = useState<Out | null>(null);
  const [orig, setOrig] = useState<Out | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setCode(prog.code[key] ?? ex.code); setStdin(ex.stdin); setOut(null); setOrig(null); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (c: string) => { setCode(c); };
  const run = async () => {
    setBusy(true);
    const real = !!health?.available;
    const o = await runExample(ex, code, stdin, real);
    setOut(o);
    if (code !== ex.code) setOrig(await runExample(ex, ex.code, ex.stdin, real)); else setOrig(null);
    setBusy(false);
  };
  const copy = () => { navigator.clipboard?.writeText(code).then(() => toast('Code copied', 'ok')); };
  return (
    <div className="pk-play">
      <div className="pk-row">
        {examples.length > 1 ? <label className="pk-pick">Example
          <select value={pick} onChange={e => setPick(Number(e.target.value))}>{examples.map((x, i) => <option key={i} value={i}>{x.label}</option>)}</select></label> : <span className="pk-pick">Example · {ex.label}</span>}
        <button className="pk-link" onClick={() => { setCode(ex.code); setStdin(ex.stdin); setOut(null); setOrig(null); }}><Icon name="restart" size={15} />Reset</button>
      </div>
      <div className="pk-grid">
        <div className="pk-panel dark">
          <div className="pk-head"><span className="pk-file"><b>C</b>main.c</span>
            <span className="pk-tools"><button className="pk-ghost" onClick={copy}><Icon name="copy" size={14} />Copy</button>
              <button className="pk-run" onClick={run} disabled={busy}>{busy ? 'Running…' : '▶ Run'}</button></span></div>
          <CodeEditor code={code} onChange={save} onRun={run} />
          <div className="pk-foot">Edit code directly · Ctrl / ⌘ + Enter to run{ex.realOnly ? (health?.available ? ' · runs with real gcc' : ' · needs real gcc: shows the recorded run') : ' · runs in the browser simulator'}</div>
        </div>
        <div className="pk-side">
          <div className="pk-panel">
            <div className="pk-head"><span><Icon name="pen" size={15} />Standard input</span></div>
            <textarea className="pk-stdin" value={stdin} onChange={e => setStdin(e.target.value)} placeholder="Input for scanf or getchar" aria-label="Standard input" />
          </div>
          <div className="pk-panel">
            <div className="pk-head"><span><Icon name="terminal" size={15} />Output</span>{out && <span className={`pk-badge ${out.tone}`}>{out.badge}</span>}</div>
            <pre className={`pk-out ${out?.tone ?? ''}`} aria-live="polite">{out ? out.text : 'Press ▶ Run to see the output.'}</pre>
            {orig && <details className="pk-orig"><summary>Original output</summary><pre className="pk-out">{orig.text}</pre></details>}
          </div>
        </div>
      </div>
      <p className="pk-more"><Link href={'/playground?' + new URLSearchParams({ code, stdin, mode: ex.realOnly ? 'real' : 'sim' }).toString()}>Open in the full playground</Link> to step line by line with the debugger.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

/** "**Title.** rest" → a card title and its text; otherwise no title. */
function splitTitle(t: string): [string | null, string] {
  const m = /^\*\*([^*]+?)\.?\*\*\.?\s*([\s\S]*)$/.exec(t);
  return m ? [m[1], m[2]] : [null, t];
}

type Tab = 'play' | 'explain' | 'quiz' | 'visual';

export default function LessonView({ id, lesson }: { id: string; lesson: Lesson }) {
  const prog = useProgress();
  const course = courseOf(id);
  const group = groupOf(id);
  const next = nextInCourses(id);
  const done = !!prog.completed[id];
  const bookmarked = prog.bookmarks.includes(id);
  const Guide = GUIDES[id];
  const visual = VISUALS[id], flow = FLOWS[id];
  const hasVisual = !!(lesson.lab || visual || flow || Guide);
  const [tab, setTab] = useState<Tab>('play');
  const [answer, setAnswer] = useState('');
  const [practical, setPractical] = useState<'idle' | 'right' | 'wrong'>('idle');
  const [showHint, setShowHint] = useState(false);
  useEffect(() => { visit(id); const h = location.hash.slice(1); setTab(h === 'quiz' || h === 'explain' || h === 'visual' ? h : h === 'visualize' ? 'visual' : 'play'); }, [id]);

  const examples: Example[] = [
    ...(lesson.program ? [{ label: 'Lesson example', code: lesson.program.code, stdin: lesson.program.stdin ?? '', realOnly: lesson.program.realOnly, recordingId: lesson.program.realOnly ? id : undefined }] : []),
    ...(lesson.debug.code ? [{ label: 'Find the bug', code: lesson.debug.code, stdin: '', realOnly: lesson.debug.realOnly }] : []),
  ];
  // lessons without a program open on the explanation
  const shown: Tab = tab === 'play' && !examples.length ? 'explain' : tab;
  const index = course ? course.lessons.findIndex(l => l.id === id) + 1 : 0;
  const firstDefs = useMemo(() => lesson.terms ?? [], [lesson]);

  const checkPractical = () => {
    const ok = lesson.practical.accept.some(a => norm(a) === norm(answer));
    setPractical(ok ? 'right' : 'wrong');
    if (!prog.completed[id]) triedPractical(id);
    if (ok) markComplete(id);
  };
  const go = (t: Tab) => { setTab(t); history.replaceState(null, '', t === 'play' ? location.pathname : `#${t}`); };
  const tabs: [Tab, string, 'code' | 'book' | 'quiz' | 'eye'][] = [
    ...(examples.length ? [['play', 'Playground', 'code'] as [Tab, string, 'code']] : []),
    ['explain', 'Explanation', 'book'], ['quiz', 'Quiz', 'quiz'],
    ...(hasVisual ? [['visual', 'Visualize', 'eye'] as [Tab, string, 'eye']] : []),
  ];

  return (
    <div className="pk-lesson">
      <header className="pk-banner">
        <div>
          <p className="pk-kicker">Lesson {String(index).padStart(2, '0')}{group && <> &nbsp;/&nbsp; {group.title}</>}</p>
          <h1>{lesson.title}</h1>
          <p className="pk-summary"><Rich text={lesson.summary} /></p>
        </div>
        <button className={`pk-star ${bookmarked ? 'on' : ''}`} aria-pressed={bookmarked} aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark this lesson'}
          onClick={() => { toggleBookmark(id); toast(bookmarked ? 'Bookmark removed' : 'Lesson bookmarked', bookmarked ? 'info' : 'ok'); }}><Icon name="star" size={17} fill={bookmarked} /></button>
      </header>

      <div className="pk-tabs" role="tablist" aria-label="Lesson">
        {tabs.map(([t, label, icon]) => (
          <button key={t} role="tab" aria-selected={shown === t} className={shown === t ? 'on' : ''} onClick={() => go(t)}><Icon name={icon} size={16} />{label}</button>
        ))}
      </div>

      <div role="tabpanel">
        {shown === 'play' && <Playground key={id} id={id} examples={examples} />}

        {shown === 'explain' && <div className="pk-cards">
          <section className="pk-card"><h3>Overview</h3>
            {lesson.intro.map((p, i) => <p key={i}><Rich text={p} defs={i === 0 ? firstDefs : undefined} /></p>)}
            {lesson.prerequisites.some(p => lessonById(p)) && <p className="pk-watch"><b>Builds on</b> · {lesson.prerequisites.filter(p => lessonById(p)).map((p, i) => <span key={p}>{i ? ', ' : ''}<Link href={`/learn/${p}`}>{lessonById(p)!.title}</Link></span>)}</p>}
          </section>
          {lesson.internals.map((t, i) => { const [title, body] = splitTitle(t); return (
            <section className="pk-card" key={i}><h3>{title ?? `How it works${lesson.internals.length > 1 ? ` (${i + 1})` : ''}`}</h3><p><Rich text={body} /></p></section>); })}
          <section className="pk-card"><h3>Common mistake</h3>
            <p><Rich text={lesson.debug.brief} /></p>
            <p className="pk-watch"><b>Watch for this</b> · <Rich text={lesson.debug.rootCause} /> <Rich text={lesson.debug.fix} /></p>
          </section>
          {lesson.terms && lesson.terms.length > 0 && <section className="pk-card"><h3>Key terms</h3>
            <dl className="pk-terms">{lesson.terms.map(t => <div key={t.term}><dt>{t.term}</dt><dd><Rich text={t.meaning} /></dd></div>)}</dl></section>}
          {lesson.experiments.length > 0 && <section className="pk-card"><h3>Try this</h3>
            <ol className="pk-list">{lesson.experiments.map((t, i) => <li key={i}><Rich text={t} /></li>)}</ol></section>}
        </div>}

        {shown === 'quiz' && <div className="pk-cards">
          {lesson.quiz.map((q, i) => <section className="pk-card pk-quiz" key={i}><QuizQuestion q={q} index={i} total={lesson.quiz.length} /></section>)}
          <section className="pk-card">
            <h3>Practical task</h3>
            <p><Rich text={lesson.practical.task} /></p>
            <div className="pk-answer">
              <input value={answer} onChange={e => { setAnswer(e.target.value); setPractical('idle'); }} onKeyDown={e => e.key === 'Enter' && answer.trim() && checkPractical()}
                placeholder="Your answer" aria-label="Practical answer" aria-invalid={practical === 'wrong'} />
              <button className="pk-primary" onClick={checkPractical} disabled={!answer.trim()}>Check</button>
              <button className="pk-link" onClick={() => { setShowHint(true); if (!done) usedHint(id); }} disabled={showHint}><Icon name="bulb" size={14} />Hint</button>
            </div>
            <div aria-live="polite">
              {showHint && <p className="pk-watch"><b>Hint</b> · <Rich text={lesson.practical.hint} /></p>}
              {practical === 'wrong' && <p className="pk-msg err">Not yet. Check it in the Playground, then try again.</p>}
              {practical === 'right' && <p className="pk-msg ok"><b>Correct.</b> <Rich text={lesson.practical.explain} /></p>}
            </div>
          </section>
        </div>}

        {shown === 'visual' && <div className="pk-cards" id="visualize">
          {Guide && <Guide />}
          {visual && <section className="pk-card"><Walkthrough key={id} id={id} v={visual} /></section>}
          {flow && <section className="pk-card"><SystemFlow key={`f-${id}`} flow={flow} /></section>}
          {lesson.lab && <section className="pk-card"><p><Rich text={lesson.lab.caption} /></p>
            <div onPointerDownCapture={() => usedLab(id)} onKeyDownCapture={() => usedLab(id)}><Lab key={id} id={lesson.lab.id} props={lesson.lab.props} /></div></section>}
        </div>}
      </div>

      <nav className="pk-bottom" aria-label="Lesson progress">
        <button className={`pk-secondary ${done ? 'done' : ''}`} onClick={() => { if (!done) { markComplete(id); toast('Lesson marked complete', 'ok'); } }} disabled={done}>
          {done ? <><Icon name="check" size={15} />Completed</> : 'Mark complete'}</button>
        {next ? <Link className="pk-primary" href={`/learn/${next.id}`} title={next.title}>Next lesson</Link>
          : <Link className="pk-primary" href="/">All courses</Link>}
      </nav>
    </div>
  );
}
