'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { COURSES, COURSE_ORDER, courseById, courseOf } from '@/content/courses';
import { lessonById } from '@/content/catalog';
import { useProgress } from '@/lib/progress';
import { runC } from '@/lib/cinterp/interp';
import { SearchBox } from './Shell';
import CourseCard from './CourseCard';
import Icon from './ui/Icon';

const CalcView = dynamic(() => import('./viz/Calc'), { ssr: false, loading: () => <div className="calc-loading" aria-hidden /> });

const OPS = ['|', '&', '^', '<<', '>>'] as const;

/** One line of C, run by the simulator: the learner changes the numbers and the operator, the diagram follows. */
function LiveExample() {
  const [a, setA] = useState(1);
  const [b, setB] = useState(2);
  const [op, setOp] = useState<typeof OPS[number]>('|');
  const code = `int result = ${a} ${op} ${b};`;
  const program = `#include <stdio.h>\n\nint main(void) {\n    ${code}\n    printf("%d\\n", result);\n    return 0;\n}\n`;
  const run = useMemo(() => runC(program), [program]);
  const snap = run.snapshots.find(s => s.line === 4 && s.evals?.length);
  const clamp = (v: string) => Math.max(0, Math.min(255, Number(v) || 0));
  return (
    <div className="live-ex">
      <div className="live-code">
        <div className="live-inputs" role="group" aria-label="Change the example">
          <code className="kw">int</code><code>result =</code>
          <input type="number" min={0} max={255} value={a} onChange={e => setA(clamp(e.target.value))} aria-label="Left operand" />
          <select value={op} onChange={e => setOp(e.target.value as typeof op)} aria-label="Operator">{OPS.map(o => <option key={o}>{o}</option>)}</select>
          <input type="number" min={0} max={op === '<<' || op === '>>' ? 31 : 255} value={b} onChange={e => setB(op === '<<' || op === '>>' ? Math.min(31, clamp(e.target.value)) : clamp(e.target.value))} aria-label="Right operand" />
          <code>;</code>
        </div>
        <p className="small muted">Prints <b className="mono">{run.output.trim() || '…'}</b>. Change a number or the operator: the bits below are recomputed by the same simulator the lessons and the playground use.</p>
        <Link className="btn" href={`/playground?code=${encodeURIComponent(program)}`}><Icon name="code" size={15} />Open in the playground</Link>
      </div>
      <div className="live-viz">{snap ? <CalcView snap={snap} stepKey={code} /> : <p className="muted small">{run.compileError?.message ?? 'No calculation on this line.'}</p>}</div>
    </div>
  );
}

/** The first program: change the name and the greeting is printed by the same simulator the lessons use. */
function LiveGreeting() {
  const [name, setName] = useState('Asha');
  const safe = name.replace(/[^A-Za-z0-9 .,'-]/g, '').slice(0, 24) || 'world';
  const program = `#include <stdio.h>\n\nint main(void) {\n    printf("Hello, ${safe}!\\n");\n    return 0;\n}\n`;
  const run = useMemo(() => runC(program), [program]);
  return (
    <div className="live-ex greet">
      <div className="live-code">
        <label className="small greet-name">Your name <input value={name} onChange={e => setName(e.target.value)} maxLength={24} aria-describedby="greet-out" /></label>
        <pre className="greet-src" aria-label="The C program">{program}</pre>
      </div>
      <div className="greet-run">
        <div className="small muted">Output</div>
        <pre className="greet-out" id="greet-out" aria-live="polite">{run.output || run.compileError?.message}</pre>
        <p className="small">Five lines of C. <code>printf</code> prints the text between the quotes; <code>\n</code> ends the line. The first lessons explain every word.</p>
        <Link className="btn" href={`/playground?code=${encodeURIComponent(program)}`}><Icon name="code" size={15} />Step through it in the playground</Link>
      </div>
    </div>
  );
}

// courses by the skill they expect on entry (a few chapters inside a course are harder; each lesson shows its level)
const BANDS: [string, string, string[]][] = [
  ['Beginner', 'No experience needed.', ['fundamentals', 'binary', 'logic', 'c']],
  ['Intermediate', 'After the C course.', ['arch', 'memory', 'stdlib', 'ds', 'compile', 'os', 'syscalls', 'debug', 'net']],
  ['Advanced', 'After memory, the operating system and system calls.', ['kernel', 'drivers', 'hw']],
];

export default function HomeView() {
  const prog = useProgress();
  const recent = prog.recent.map(id => lessonById(id)).find(l => l && !prog.completed[l.id]) ?? prog.recent.map(id => lessonById(id)).find(Boolean);
  const nextAfter = recent && prog.completed[recent.id] ? COURSE_ORDER[COURSE_ORDER.findIndex(l => l.id === recent.id) + 1] : recent;
  const cont = nextAfter ?? undefined;
  const contCourse = cont ? courseOf(cont.id) : undefined;
  const zero = courseById('fundamentals');
  const first = zero?.lessons[0] ?? COURSE_ORDER[0];
  const cProgram = COURSES.find(c => c.id === 'c')!;
  const firstSteps = (zero?.lessons ?? []).slice(0, 6);
  const n = new Map(COURSES.map((c, i) => [c.id, i + 1]));

  return (
    <div className="home">
      <section className="home-hero" aria-labelledby="home-h">
        <h1 id="home-h">Learn how computers work, one small step at a time</h1>
        <p className="lead">Start with an everyday task, then write a program and follow what happens inside your computer — down to the memory, the operating system and the hardware.</p>
        <div className="hero-actions">
          {cont && contCourse ? <>
            <Link className="btn primary lg" href={`/learn/${cont.id}`}>Continue · {cont.title.length > 38 ? cont.title.slice(0, 36) + '…' : cont.title}<Icon name="arrowRight" size={16} /></Link>
            <Link className="btn lg" href="/learn">Choose another course</Link>
          </> : <>
            <Link className="btn primary lg" href={`/learn/${first.id}`}>Start from zero<Icon name="arrowRight" size={16} /></Link>
            <Link className="btn lg" href={`/learn/${cProgram.lessons[0].id}`}>Start with C</Link>
          </>}
        </div>
        {!cont && firstSteps.length > 0 && (
          <p className="small muted first-steps">First steps: {firstSteps.map((l, i) => <span key={l.id}>{i ? ' → ' : ''}<Link href={`/learn/${l.id}`}>{l.title}</Link></span>)} · about {firstSteps.reduce((m, l) => m + l.minutes, 0)} minutes</p>
        )}
        {cont && contCourse && <p className="small muted">In {contCourse.title}. <Link href="/my">Your plan and progress</Link></p>}
        <SearchBox variant="hero" />
      </section>

      <section className="home-sec" aria-labelledby="ex-h">
        <div className="sec-head"><h2 id="ex-h">Your first program</h2>
          <p>Type your name. The program changes, runs, and prints the greeting — this is what the C course starts with.</p></div>
        <LiveGreeting />
      </section>

      <section className="home-sec" aria-labelledby="paths-h">
        <div className="sec-head"><h2 id="paths-h">Courses</h2>
          <p>Sixteen courses in order, from what a computer is to the switch ASIC. Start at the top, or jump to what you need: each lesson lists what it builds on.</p></div>
        {BANDS.map(([band, blurb, ids]) => {
          const cs = ids.map(id => courseById(id)).filter((c): c is NonNullable<typeof c> => !!c);
          return cs.length ? (
            <div key={band} className="band">
              <h3 className="band-h">{band}<small>{blurb}</small></h3>
              <div className="course-grid">{cs.map(c => <CourseCard key={c.id} course={c} n={n.get(c.id)!} />)}</div>
            </div>
          ) : null;
        })}
      </section>

      <section className="home-sec" aria-labelledby="bits-h">
        <details className="more-ex">
          <summary><h2 id="bits-h">Another example: what one line of bit arithmetic does</h2></summary>
          <p className="small muted">For when you know a little C: change the numbers or the operator and watch every bit.</p>
          <LiveExample />
        </details>
      </section>

      <section className="home-sec tools" aria-labelledby="tools-h">
        <h2 id="tools-h" className="sr-only">Tools</h2>
        <Link href="/practice" className="tool"><Icon name="target" size={20} /><b>Practice</b><span>Predict the output, find the bug, work out memory and bits — sorted by topic and difficulty.</span></Link>
        <Link href="/playground" className="tool"><Icon name="code" size={20} /><b>Playground</b><span>Write any C program and step through it with a diagram of every operation.</span></Link>
        <Link href="/reference" className="tool"><Icon name="book" size={20} /><b>Reference</b><span>Keywords, operators, types, format specifiers, library functions and system calls, each with tested examples.</span></Link>
        <Link href="/map" className="tool"><Icon name="map" size={20} /><b>System map</b><span>How the layers fit together, from electricity to SONiC.</span></Link>
      </section>
    </div>
  );
}
