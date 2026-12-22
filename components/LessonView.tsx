'use client';
import BitBoard from './BitBoard';
import { labTopic, syntaxFor } from '@/content/c-templates';
import { basics } from '@/content/c-basics';
import { Exercise } from './Basics';
import { ReadCode } from './TraceBook';
import BranchDemo from './BranchDemo';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import type { Lesson, QuizQ } from '@/lib/lesson-types';
import { lessonById } from '@/content/catalog';
import { courseOf, groupOf, nextInCourses, prevInCourses } from '@/content/courses';
import { VISUALS } from '@/content/visuals';
import { FLOWS } from '@/content/flows';
import { markComplete, toggleBookmark, triedPractical, update, usedHint, usedLab, useProgress, visit } from '@/lib/progress';
import { useExecHealth } from '@/lib/real/health-client';
import { hasRecording } from '@/lib/real/recorded';
import { layerOf } from '@/lib/layers';
import { parentOf, partNumber, partsOf } from '@/lib/parts';
import Icon, { type IconName } from './ui/Icon';
import { revealIn } from '@/lib/scroll';
import { toast } from '@/lib/toast';

// The heavy parts of a lesson load after the text, each into a box of its usual height (no layout shift).
const Hold = ({ h }: { h: number }) => <div className="lazy-hold" style={{ minHeight: h }} aria-hidden />;
const CStepper = dynamic(() => import('./stepper/CStepper'), { ssr: false, loading: () => <Hold h={560} /> });
const Lab = dynamic(() => import('./labs'), { ssr: false, loading: () => <Hold h={420} /> });
const Walkthrough = dynamic(() => import('./viz/Walkthrough'), { ssr: false, loading: () => <Hold h={360} /> });
const SystemFlow = dynamic(() => import('./viz/SystemFlow'), { ssr: false, loading: () => <Hold h={320} /> });
const ArchMap = dynamic(() => import('./ArchMap'), { ssr: false, loading: () => <Hold h={220} /> });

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

// Section ids are stable (deep links such as #visualize, #check keep working).
interface SectionDef { id: string; label: string; icon: IconName; tone: string; wide?: boolean }
const HINT: Record<string, string> = {
  understand: 'Read it first', visualize: 'Watch it move', code: 'Step line by line', internals: 'Under the hood',
  experiments: 'Change & predict', debug: 'Find the bug', check: 'Check yourself', summary: 'Lock it in',
};

function Section({ s, n, children, right, hidden, lead }: { s: SectionDef; n: number; children: React.ReactNode; right?: React.ReactNode; hidden?: boolean; lead?: string }) {
  return (
    <section className={`lsec ${s.wide ? 'wide' : ''} tone-${s.tone}`} id={s.id} aria-labelledby={`${s.id}-h`} hidden={hidden}>
      <div className="lsec-head">
        <span className="lsec-n" aria-hidden>{n}</span>
        <h2 id={`${s.id}-h`}>{s.label}</h2>
        {right && <div className="right">{right}</div>}
      </div>
      {lead && <p className="lsec-lead">{lead}</p>}
      {children}
    </section>
  );
}

// labs that are teaching models of hardware, or of switch software, rather than runs of C
const HW_MODEL = new Set(['Digital electronics', 'CPU architecture', 'Device drivers', 'ASIC']);

/** The run-mode badge of a Real-only lesson, from the execution service's actual health. */
function RealBadge({ id }: { id: string }) {
  const h = useExecHealth();
  const [rec, setRec] = useState(false);
  useEffect(() => { hasRecording(id).then(setRec); }, [id]);
  if (!h) return <span className="tag">Checking execution service…</span>;
  if (h.available) return <span className="tag real" data-tip="Compiled with gcc and stepped with gdb in an isolated sandbox, live">Real execution</span>;
  if (rec) return <span className="tag rec" data-tip={`Live execution is unavailable (${h.reason}). A genuine gcc + gdb run of this program, captured earlier in the sandbox, can be replayed.`}>Recorded real run</span>;
  return <span className="tag unavail" data-tip={h.reason}>Execution service unavailable</span>;
}

/** "Open in the playground": the learner's edited version of the program if there is one, else the original. */
function OpenInPlayground({ code, stdin='', real }: { code: string; stdin?:string; real?:boolean }) {
  return <Link className="btn small" href={'/playground?'+new URLSearchParams({code,stdin,mode:real?'real':'sim'}).toString()}><Icon name="code" size={14} />Open in the playground</Link>;
}

/** `lesson` is passed from the server page, so the browser receives only this lesson's body. */
/** A topic split into short parts: on the overview, the list of parts; on a part, where it sits among them. */
function PartsNav({ id }: { id: string }) {
  const prog = useProgress();
  const parent = parentOf(id);
  const parts = partsOf(parent ?? id);
  if (!parts.length) return null;
  const n = partNumber(id);
  const top = parent ? lessonById(parent) : undefined;
  return (
    <nav className="parts-nav" aria-label={parent ? 'Parts of this topic' : 'This topic in short parts'}>
      {parent
        ? <p className="small"><b>Part {n} of {parts.length}</b>{top && <> · <Link href={`/learn/${top.id}`}>{top.title}</Link> (overview)</>}</p>
        : <p className="small"><b>New to this? Learn it in {parts.length} short parts</b>, one idea each. This page is the overview of all of them.</p>}
      <ol className="parts-list">
        {parts.map(p => (
          <li key={p.id} className={p.id === id ? 'here' : ''}>
            <Link href={`/learn/${p.id}`} aria-current={p.id === id ? 'page' : undefined}>
              {prog.completed[p.id] ? <Icon name="check" size={12} className="ok-text" label="completed" /> : null}{p.title}</Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

const smallPrograms: Record<string, [string,string][]> = {
  'm3-first.1': [
    ['printf("Hi\\n");','Hi'],
    ['printf("Hi");\nprintf("there\\n");','Hithere'],
    ['printf("one\\ntwo\\n");','one\ntwo'],
  ],
  'm3-vars.1': [
    ['int score = 10;\nprintf("%d\\n", score);','10'],
    ['int lives = 3;\nprintf("lives: %d\\n", lives);','lives: 3'],
    ['int a = 4, b = 9;\nprintf("%d %d\\n", a, b);','4 9'],
  ],
};

function QuickExample({ lesson, onProgram }: { lesson: Lesson; onProgram:(code:string)=>void }) {
  const { id, program, experiments } = lesson;
  const [index, setIndex] = useState(0);
  const [full, setFull] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [syntax, setSyntax] = useState(false);
  const samples = smallPrograms[id];
  const sample = samples?.[index];
  const template = syntaxFor(id);
  useEffect(()=>{
    if (sample) onProgram(`#include <stdio.h>\n\nint main(void) {\n    ${sample[0].replaceAll('\n','\n    ')}\n    return 0;\n}`);
  },[sample,onProgram]);
  if (/^m3-if\.[1-4]$/.test(id)) return <BranchDemo onProgram={onProgram} part={Number(id.slice(-1))} />;
  if (/^m3-bitwise\.[123]$/.test(id)) return <BitBoard onProgram={onProgram} initial={(['&','|','^'] as const)[Number(id.slice(-1))-1]} />;
  if (id === 'f01') return <div className="quick-flow">
    {['Input','Instruction','Output'].map((step,i) => <div key={step}>{step}<strong>{['2 and 3','Add (+)','5'][i]}</strong></div>)}
  </div>;
  if (samples) return <div className="quick-card">
    <div className="quick-top"><span>Example {index+1} / {samples.length}</span>
      <div>{samples.map((_,i)=><button key={i} aria-label={`Show example ${i+1}`} aria-pressed={i===index && !syntax} onClick={()=>{setIndex(i);setReveal(false);setSyntax(false);}}>{i+1}</button>)}</div>
    </div>
    <ReadCode key={syntax?'template':index} code={syntax && template ? template : sample[0]}/>
    <div className="row">{template && <button onClick={()=>setSyntax(!syntax)}>{syntax?'Example':'Template'}</button>}
      {!syntax && <button onClick={()=>setReveal(!reveal)}>{reveal?'Hide output':'Predict, then reveal output'}</button>}</div>
    {reveal && !syntax && <div className="sample-pair"><div>Output<strong>{sample[1]}</strong></div></div>}
  </div>;
  const lines = program?.code.trimEnd().split('\n') ?? [];
  if (program && (lesson.module===3 || !/^Example\s*\d*:/i.test(experiments[0]))) return <>
    <div className="ex-links"><b>Example · C</b>
      {template && <button onClick={()=>setSyntax(!syntax)}>{syntax?'Example':'Template'}</button>}
      {!syntax && lines.length>10 && <button aria-expanded={full} onClick={()=>setFull(!full)}>{full?'Collapse':`All ${lines.length} lines`}</button>}
    </div>
    <ReadCode key={String(syntax)} code={syntax && template ? template : full ? program.code : lines.slice(0,10).join('\n')+(lines.length>10?'\n// …':'')}/>
  </>;
  const examples=experiments.filter(e=>/^Example\s*\d*:/i.test(e));
  const choices=examples.length?examples:experiments;
  return <div className="quick-card">
    <div className="quick-top"><span>{examples.length?'Example':'Try it'} {index+1} / {choices.length}</span>
      <div>{choices.map((_,i)=><button key={i} aria-pressed={i===index} onClick={()=>setIndex(i)}>{i+1}</button>)}</div></div>
    <Rich text={choices[index]?.replace(/^Example\s*\d*:\s*/i,'') ?? lesson.summary}/>
  </div>;
}

export default function LessonView({ id, lesson }: { id: string; lesson: Lesson }) {
  const prog = useProgress();
  const [example, setExample] = useState('');
  const [stepping, setStepping] = useState('');
  const drill = basics.find(d => d.lesson===id);
  const graded = drill && ['hello','variables','loops','conditions','arrays','operators','pointers','functions','structs','heap','debug'].includes(drill.id);
  const [answer, setAnswer] = useState('');
  const [practical, setPractical] = useState<'idle' | 'right' | 'wrong'>('idle');
  const [showHint, setShowHint] = useState(false);
  const [showDebugHint, setShowDebugHint] = useState(false);
  const [observed, setObserved] = useState(false);
  const [active, setActive] = useState('understand');
  const course = courseOf(id);
  const group = groupOf(id);
  const done = !!prog.completed[id];
  const dbg = prog.debug[id] ?? { attempts: 0, revealed: false };
  const quizState = prog.quiz[id] ?? {};
  const quizAnswered = Object.keys(quizState).length;
  const quizRight = Object.values(quizState).filter(Boolean).length;
  const next = nextInCourses(id), prev = prevInCourses(id);
  const bookmarked = prog.bookmarks.includes(id);
  const advanced = prog.settings.advancedPanels;
  // one page by default; "one section at a time" is a setting
  const guided = (prog.settings.lessonMode ?? 'guided') === 'guided';
  const cat = lessonById(id);
  // each new term becomes an expandable definition in the first intro paragraph that mentions it
  const firstDefs = useMemo(() => {
    const out: Def[][] = lesson.intro.map(() => []);
    for (const t of lesson.terms ?? []) {
      const re = wordRe(esc(t.term));
      const i = lesson.intro.findIndex(p => re.test(p.replace(/`[^`]*`/g, '')));
      if (i >= 0) out[i].push(t);
    }
    return out;
  }, [lesson]);

  useEffect(() => { visit(id); }, [id]);

  const visual = VISUALS[id];
  const flow = FLOWS[id];
  const sections: SectionDef[] = [
    { id: 'understand', label: 'Example', icon: 'book', tone: 'idea' },
    ...(lesson.lab || visual || flow ? [{ id: 'visualize', label: 'See it', icon: 'eye' as IconName, tone: 'data', wide: true }] : []),
    ...(lesson.program ? [{ id: 'code', label: 'Run code', icon: 'code' as IconName, tone: 'cpu', wide: true }] : []),
    { id: 'internals', label: 'How it works', icon: 'cpu', tone: 'cpu' },
    { id: 'experiments', label: 'Practice', icon: 'flask', tone: 'practice' },
    { id: 'debug', label: 'Debug', icon: 'bug', tone: 'err', wide: true },
    { id: 'check', label: 'Quiz', icon: 'quiz', tone: 'ok' },
    { id: 'summary', label: 'Summary', icon: 'repeat', tone: 'ok' },
  ];
  const sec = (sid: string) => sections.find(s => s.id === sid)!;
  const num = (sid: string) => sections.findIndex(s => s.id === sid) + 1;
  const stageIdx = Math.max(0, sections.findIndex(s => s.id === active));
  const hide = (sid: string) => guided && active !== sid;
  const goStage = (sid: string) => {
    if (sid === 'code' && example) setStepping(example);
    setActive(sid);
    history.replaceState(null, '', `#${sid}`);
    document.querySelector('.lesson-band')?.scrollIntoView({ block: 'start', behavior: 'auto' });
  };
  // one section at a time: the section comes from the address (#visualize …), so links and reloads land on it
  useEffect(() => {
    if (!guided) return;
    const fromHash = () => { const h = location.hash.slice(1); setActive(sections.some(s => s.id === h) ? h : 'understand'); };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guided, id]);
  const stageDone: Record<string, boolean> = {
    debug: dbg.revealed || dbg.attempts > 0,
    check: done && quizAnswered >= lesson.quiz.length,
  };

  // scroll-spy: highlight the section being read in "On this page"
  useEffect(() => {
    if (guided) return;
    const els = sections.map(s => document.getElementById(s.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(entries => {
      const vis = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: '-120px 0px -55% 0px' });
    els.forEach(e => io.observe(e));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, guided]);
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
  const bookmark = () => { toggleBookmark(id); toast(bookmarked ? 'Bookmark removed' : 'Lesson bookmarked', bookmarked ? 'info' : 'ok'); };
  // up to four points read as one sequence of stages; longer lists keep the rest under Deep dive
  const shownN = lesson.internals.length <= 4 ? lesson.internals.length : 2;
  const internalsShown = lesson.internals.slice(0, shownN), deep = lesson.internals.slice(shownN);
  const labCat = cat?.lab?.category;

  const sectionLinks = (cls: 'bar' | 'rail') => (
    <ol>
      {sections.map((s, i) => (
        <li key={s.id}>
          <a href={`#${s.id}`} className={[active === s.id && 'on', stageDone[s.id] && 'done'].filter(Boolean).join(' ')} aria-current={active === s.id ? (guided ? 'step' : 'location') : undefined}
            onClick={e => { if (guided) { e.preventDefault(); goStage(s.id); } else setActive(s.id); }}>
            {cls === 'rail' ? <><span className="rail-n">{i + 1}</span>{s.label}</>
              : <><span className="pnum">{stageDone[s.id] ? '✓' : i + 1}</span><span className="ptext"><strong>{s.label}</strong><small>{HINT[s.id]}</small></span></>}
            {cls === 'rail' && stageDone[s.id] && <Icon name="check" size={14} className="ok" label="done" />}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="lesson-wrap">
      <header className="lesson-hero lesson-head">
        <div className="in">
          {course && <nav className="eyebrow" aria-label="Lesson location">
            <Link href="/learn#courses">Courses</Link><Icon name="chevronRight" size={12} /><Link href={`/courses/${course.id}`}>{course.title}</Link>{group && <><Icon name="chevronRight" size={12} /><span>{group.title}</span></>}
          </nav>}
          <div className="title-row">
            <h1>{lesson.title}</h1>
            <button className={`icon-btn bm-btn ${bookmarked ? 'on' : ''}`} aria-pressed={bookmarked} onClick={bookmark}
              aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark this lesson'} data-tip={bookmarked ? 'Remove bookmark' : 'Bookmark'} data-tip-pos="left">
              <Icon name="star" size={17} fill={bookmarked} />
            </button>
          </div>
          <p className="summary"><Rich text={lesson.summary} /></p>

          <div className="lesson-meta">
            <span className="tag">{lesson.level}</span>
            {cat && <span className="tag" data-tip="Reading plus the example, the exercises and the checks"><Icon name="clock" size={12} />about {cat.minutes} min</span>}
            {lesson.program?.realOnly ? <RealBadge id={id} />
              : lesson.program ? <span className="tag sim" data-tip="Stepped by the in-browser simulator: real C semantics, illustrative addresses">Simulated execution</span> : null}
            {labCat && (HW_MODEL.has(labCat) || labCat === 'SONiC')
              ? <span className="tag" data-tip={`The lab is a teaching model of ${labCat === 'SONiC' ? 'SONiC switch software' : 'the hardware'}, not data captured from a real device`}>{labCat === 'SONiC' ? 'Educational model' : 'Educational hardware model'}</span> : null}
            {done && <span className="status-pill done"><Icon name="check" size={12} />Completed</span>}
            <button className="small mode-choice" aria-pressed={guided} onClick={() => update(p => { p.settings.lessonMode = guided ? 'full' : 'guided'; })}>
              <Icon name="layers" size={14} />{guided ? 'Show whole lesson' : 'One section at a time'}
            </button>
          </div>
        </div>
      </header>

      {guided && <nav className="stage-nav pipeline" aria-label="Lesson sections">{sectionLinks('bar')}</nav>}

      <div className="lesson-band">
    <div className="lesson">
      <article className="lesson-main">

        <Section s={sec('understand')} n={num('understand')} hidden={hide('understand')}>
          <QuickExample key={id} lesson={lesson} onProgram={setExample} />
          {(lesson.program || lesson.lab || flow || visual) && <div className="quick-actions">
            {sections.filter(x => ['code','visualize'].includes(x.id)).map(x =>
              <a className="btn primary" key={x.id} href={'#'+x.id} onClick={e => { if (x.id==='code') setStepping(example || (prog.code[`${id}:program`] ? lesson.program!.code : '')); if (guided) { e.preventDefault(); goStage(x.id); } }}>
                <Icon name={x.icon} />{x.id === 'code' ? 'Step through code' : 'Explore visually'}
              </a>)}
          </div>}
          {lesson.module===3 && <Link className="drill-link" href={'/syntax#'+labTopic(id)}>Try combinations →</Link>}
          {drill && <Link className="drill-link" href={'/c-basics#'+drill.id}>Practice · {drill.title} →</Link>}
          <details className="terms-box reading">
            <summary>Full explanation</summary>
            <div className="prose">{lesson.intro.map((p, i) => <p key={i}><Rich text={p} defs={firstDefs[i]} /></p>)}</div>
          </details>
          <PartsNav id={id} />
          {lesson.prerequisites.length > 0 && (
            <p className="builds-on">
              <Icon name="layers" size={14} />Builds on{' '}
              {lesson.prerequisites.map((p, i) => { const l = lessonById(p); return l ? (
                <span key={p}>{i ? ', ' : ''}<Link href={`/learn/${p}`}>{l.title}</Link>{prog.completed[p] ? <Icon name="check" size={12} className="ok-text" label="completed" /> : null}</span>) : null; })}
              {missingPrereqs.length > 0 && <span className="faint"> · {missingPrereqs.length} not completed yet</span>}
            </p>
          )}
          {lesson.terms && (
            <details className="terms-box">
              <summary>Key terms ({lesson.terms.length})</summary>
              <dl className="terms">
                {lesson.terms.map(t => <div key={t.term} style={{ display: 'contents' }}><dt>{t.term}</dt><dd><Rich text={t.meaning} /></dd></div>)}
              </dl>
            </details>
          )}
        </Section>

        {(lesson.lab || visual || flow) && (
          <Section s={sec('visualize')} n={num('visualize')} hidden={hide('visualize')}
            lead={lesson.lab ? undefined : 'Step through it: each step shows the state before, the operation, and the state after.'}>
            {visual && <Walkthrough key={id} id={id} v={visual} />}
            {flow && <SystemFlow key={`f-${id}`} flow={flow} />}
            {lesson.lab && <>
              {(visual || flow) && <h3 className="walk-lab-title">Experiment</h3>}
              <p className="lsec-lead"><Rich text={lesson.lab.caption} /></p>
              <div onPointerDownCapture={() => usedLab(id)} onKeyDownCapture={() => usedLab(id)}><Lab key={id} id={lesson.lab.id} props={lesson.lab.props} /></div>
            </>}
          </Section>
        )}

        {lesson.program && (
          <Section s={sec('code')} n={num('code')} hidden={hide('code')}
            right={<OpenInPlayground stdin={lesson.program.stdin} real={lesson.program.realOnly} code={stepping || prog.code[`${id}:program`] || lesson.program.code} />}>
            {stepping && (stepping!==lesson.program.code || prog.code[`${id}:program`]) ?
              <div className="row lsec-lead">Quick example · temporary workspace
                <button onClick={()=>setStepping('')}>Return to lesson program</button></div> :
              <p className="lsec-lead"><Rich text={lesson.program.note} /></p>}
            <div className="howto" aria-label="How to use the workspace">
              {lesson.program.realOnly && <span><Icon name="info" size={14} />Runs for real: compiled with gcc and stepped with gdb in an isolated sandbox. Press Step through (or Run to end).</span>}
              {advanced ? (<>
                <span><kbd>F11</kbd>/<kbd>→</kbd> step into</span><span><kbd>F10</kbd> step over</span><span><kbd>Shift</kbd>+<kbd>F11</kbd> step out</span>
                <span><kbd>F5</kbd> continue to a breakpoint (click a line number)</span>
              </>) : (<>
                <span><kbd>→</kbd> next step</span><span><kbd>←</kbd> previous step</span><span>{stepping ? 'Changes here are temporary' : 'Your run is saved on this device'}</span>
                <span className="faint">Breakpoints and watchpoints: switch the workspace to Debug</span>
              </>)}
            </div>
            <CStepper key={stepping || id} initialCode={stepping || lesson.program.code} storageKey={stepping ? undefined : `${id}:program`} realOnly={lesson.program.realOnly} stdin={lesson.program.stdin} recordingId={lesson.program.realOnly ? id : undefined} />
          </Section>
        )}

        <Section s={sec('internals')} n={num('internals')} hidden={hide('internals')}>
          <ul className="internals">{internalsShown.map((t, i) => <li key={i}><Rich text={t} /></li>)}</ul>
          {deep.length > 0 && (
            <details className="deep-dive">
              <summary><Icon name="microscope" size={16} /><span><b>Deep dive</b><small>{deep.length} more technical detail{deep.length > 1 ? 's' : ''}: the implementation, the hardware and the corner cases</small></span><Icon name="chevronDown" size={16} className="chev" /></summary>
              <ul className="internals">{deep.map((t, i) => <li key={i}><Rich text={t} /></li>)}</ul>
            </details>
          )}
          {cat && (
            <details className="deep-dive">
              <summary><Icon name="map" size={16} /><span><b>Where this fits in the system</b><small>The layer this lesson belongs to, from bits up to the switch</small></span><Icon name="chevronDown" size={16} className="chev" /></summary>
              <ArchMap current={layerOf(cat)} />
            </details>
          )}
        </Section>

        <Section s={sec('experiments')} n={num('experiments')} hidden={hide('experiments')}
          lead={`Predict the result first, then check it in the ${[lesson.lab && 'experiment', lesson.program && 'program'].filter(Boolean).join(' or the ') || 'lesson'} above.`}>
          <ol className="exp-list">{lesson.experiments.map((t, i) => <li key={i}><span><Rich text={t} /></span></li>)}</ol>
        </Section>

        <Section s={sec('debug')} n={num('debug')} hidden={hide('debug')} right={<span className="small muted">{dbg.attempts} fix attempt{dbg.attempts === 1 ? '' : 's'}</span>}>
          <ol className="dbg-flow">
            <li className="done"><div className="dbg-n">The problem</div>
              <div className="prose"><p><Rich text={lesson.debug.brief} /></p></div></li>
            {lesson.debug.code && (
              <li className="done wide"><div className="dbg-n">The program</div>
                <CStepper initialCode={lesson.debug.code} storageKey={`${id}:debug`} startInRun={false} realOnly={lesson.debug.realOnly}
                  note="Run it as it is first. Do not fix anything yet." /></li>
            )}
            <li className={observed ? 'done' : ''}><div className="dbg-n">Observe</div>
              <p className="small">{lesson.debug.code
                ? 'Run the program and look at the output, the warnings and the variables. Write down what is wrong before reading further.'
                : `Reproduce the claim with the ${lesson.lab ? 'experiment' : 'program'} above and write down what you actually see before reading further.`}</p>
              <ul className="small dbg-checks">
                <li>Step to the line where the first wrong value appears.</li>
                <li>Compare each variable with what you expected it to hold.</li>
                <li>Ask which assumption in the code that line breaks.</li>
              </ul>
              <button className="small" onClick={() => setObserved(true)} disabled={observed} aria-pressed={observed}><Icon name="eye" size={14} />{observed ? 'Observed' : 'I have observed the problem'}</button></li>
            <li className={showDebugHint ? 'done' : ''}><div className="dbg-n">Hint</div>
              {showDebugHint ? <div className="callout fade-in"><Icon name="bulb" /><div><Rich text={lesson.debug.hint} /></div></div>
                : <button className="small" onClick={() => setShowDebugHint(true)} disabled={!observed} data-tip={!observed ? 'Observe the problem first' : undefined}><Icon name="bulb" size={14} />Show a hint</button>}</li>
            <li className={dbg.attempts > 0 ? 'done' : ''}><div className="dbg-n">Fix it</div>
              <p className="small">Edit the program, run it again and check the output.</p>
              <button className="small" onClick={() => { update(p => { p.debug[id] = { attempts: (p.debug[id]?.attempts ?? 0) + 1, revealed: p.debug[id]?.revealed ?? false }; }); toast('Fix attempt recorded'); }}>
                <Icon name="edit" size={14} />I tried a fix</button></li>
            <li className={dbg.revealed ? 'done' : ''}><div className="dbg-n">Compare with the cause</div>
              <div aria-live="polite">
                {dbg.revealed
                  ? <div className="callout ok fade-in"><Icon name="check" /><div><b>Root cause:</b> <Rich text={lesson.debug.rootCause} /><br /><b>Fix:</b> <Rich text={lesson.debug.fix} /></div></div>
                  : <><button className="small" disabled={dbg.attempts === 0} onClick={() => { usedHint(id); update(p => { p.debug[id] = { attempts: p.debug[id]?.attempts ?? 0, revealed: true }; }); }}>
                      <Icon name="target" size={14} />Show the root cause</button>
                    {dbg.attempts === 0 && <span className="tiny faint" style={{ marginLeft: 8 }}>Available after one fix attempt</span>}</>}
              </div></li>
          </ol>
        </Section>

        <Section s={sec('check')} n={num('check')} hidden={hide('check')}>
          <div className="quiz-top">
            <span className="small muted">{quizAnswered}/{lesson.quiz.length} answered · {quizRight} right first time</span>
            <div className="bar accent" aria-hidden><div style={{ width: `${(quizAnswered / Math.max(1, lesson.quiz.length)) * 100}%` }} /></div>
          </div>
          {lesson.quiz.map((q, i) => (
            <QuizQuestion key={i} q={q} index={i} total={lesson.quiz.length}
              onHint={() => { if (!prog.completed[id]) usedHint(id); }}
              reread={[{ href: '#understand', label: 'Review example' }, ...(lesson.lab ? [{ href: '#visualize', label: 'Try it in the experiment' }] : []), ...(lesson.program ? [{ href: '#code', label: 'Step the program' }] : [])]}
              onAnswer={ok => update(p => { p.quiz[id] = p.quiz[id] ?? {}; if (p.quiz[id][i] === undefined) p.quiz[id][i] = ok; })} />
          ))}

          {graded && drill ? <Exercise d={drill} complete={()=>{setPractical('right'); if (!done) markComplete(id);}}/> : <div className="practical">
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
              {practical === 'wrong' && <div className="callout err fade-in"><Icon name="x" /><div>Not yet. Check with the experiment or the program, then try again.</div></div>}
            </div>
          </div>}
          {(practical === 'right' || done) && (
            <div className="complete-banner fade-in" role="status">
              <Icon name="check" size={22} />
              <div>
                <b>{practical === 'right' ? 'Correct — lesson complete.' : `Completed on ${new Date(prog.completed[id]).toLocaleDateString()}.`}</b>
                {practical === 'right' && !graded && <> <Rich text={lesson.practical.explain} /></>}
                <div className="small muted">It will come back for a quick review question in My Learning.</div>
              </div>
            </div>
          )}
        </Section>

        <Section s={sec('summary')} n={num('summary')} hidden={hide('summary')}>
          <div className="summary-box">
            <p><Rich text={lesson.summary} /></p>
            {lesson.terms && <div className="table-wrap cheat-sheet">
              <table>
                <thead><tr><th>#</th><th>Term</th><th>Rule</th></tr></thead>
                <tbody>{lesson.terms.map((t, i) => <tr key={t.term}><td>{i + 1}</td><td><b>{t.term}</b></td><td><Rich text={t.meaning} /></td></tr>)}</tbody>
              </table>
            </div>}
            <div className="cp-list">
              {checkpoints.map(c => <span key={c.label} className={c.ok ? 'on' : ''}><Icon name={c.ok ? 'check' : 'circle'} size={13} />{c.label}</span>)}
            </div>
            {lesson.revisitedIn?.some(r => lessonById(r)) && <p className="small muted">This idea comes back in: {lesson.revisitedIn.filter(r => lessonById(r)).map((r, i) => <span key={r}>{i ? ', ' : ''}<Link href={`/learn/${r}`}>{lessonById(r)!.title}</Link></span>)}.</p>}
          </div>
          <details className="notes" open={!!prog.notes[id]}>
            <summary className="small">My notes {prog.notes[id] ? '' : '(optional)'}</summary>
            <textarea rows={3} value={prog.notes[id] ?? ''} onChange={e => update(p => { p.notes[id] = e.target.value; })} placeholder="Write what you learned in your own words…" aria-label="Notes" />
          </details>
        </Section>

        {guided && (
          <nav className="guided-pager" aria-label="Lesson sections">
            {stageIdx > 0 ? <button onClick={() => goStage(sections[stageIdx - 1].id)}><Icon name="chevronLeft" size={14} />{sections[stageIdx - 1].label}</button> : <span />}
            <span className="small muted">Section {stageIdx + 1} of {sections.length}</span>
            {stageIdx < sections.length - 1
              ? <button className="primary" onClick={() => goStage(sections[stageIdx + 1].id)}>{sections[stageIdx + 1].label}<Icon name="chevronRight" size={14} /></button>
              : next ? <Link className="btn primary" href={`/learn/${next.id}`}>Next lesson<Icon name="arrowRight" size={14} /></Link> : <span />}
          </nav>
        )}

        <nav className="pn" aria-label="Previous and next lesson">
          {/* the first lesson of a course goes back to the course, not into the end of a different course */}
          {prev && courseOf(prev.id) === course ? <Link href={`/learn/${prev.id}`}><small><Icon name="chevronLeft" size={12} />Previous</small>{prev.title}</Link>
            : course ? <Link href={`/courses/${course.id}`}><small><Icon name="chevronLeft" size={12} />Back to the course</small>{course.title}</Link> : <span />}
          {next ? <Link href={`/learn/${next.id}`} className="next"><small>Next{courseOf(next.id) !== course ? ` · ${courseOf(next.id)?.title}` : ''}<Icon name="chevronRight" size={12} /></small>{next.title}</Link> : <span />}
        </nav>
      </article>

      {!guided && (
        <aside className="rail" aria-label="On this page">
          <h4>On this page</h4>
          {sectionLinks('rail')}
        </aside>
      )}
    </div>
      </div>
    </div>
  );
}
