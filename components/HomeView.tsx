'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { COURSES, COURSE_ORDER, courseOf } from '@/content/courses';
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

export default function HomeView() {
  const prog = useProgress();
  const recent = prog.recent.map(id => lessonById(id)).find(l => l && !prog.completed[l.id]) ?? prog.recent.map(id => lessonById(id)).find(Boolean);
  const nextAfter = recent && prog.completed[recent.id] ? COURSE_ORDER[COURSE_ORDER.findIndex(l => l.id === recent.id) + 1] : recent;
  const cont = nextAfter ?? undefined;
  const contCourse = cont ? courseOf(cont.id) : undefined;
  const first = COURSE_ORDER[0];
  const cProgram = COURSES.find(c => c.id === 'c')!;

  return (
    <div className="home">
      <section className="home-hero" aria-labelledby="home-h">
        <h1 id="home-h">Learn C and systems programming, from binary to hardware</h1>
        <p className="lead">Step-by-step tutorials with code you can run. Watch every line change memory, follow pointers as arrows, and see what the CPU and the operating system do.</p>
        <SearchBox variant="hero" />
        <div className="hero-actions">
          <Link className="btn primary lg" href={`/learn/${cont?.id ?? first.id}`}>{cont ? 'Continue learning' : 'Start learning'}<Icon name="arrowRight" size={16} /></Link>
          <Link className="btn lg" href={`/learn/${cProgram.lessons[0].id}`}>Start with C</Link>
          <Link className="btn ghost lg" href="/playground">Open the playground</Link>
        </div>
        {cont && contCourse && (
          <Link className="continue-card" href={`/learn/${cont.id}`}>
            <Icon name="book" size={18} />
            <span><small>Continue · {contCourse.title}</small><b>{cont.title}</b></span>
            <Icon name="chevronRight" size={18} />
          </Link>
        )}
      </section>

      <section className="home-sec" aria-labelledby="ex-h">
        <div className="sec-head"><h2 id="ex-h">See what one line of C does</h2>
          <p>Every lesson works like this: real code, run step by step, with the calculation, memory and output shown together.</p></div>
        <LiveExample />
      </section>

      <section className="home-sec" aria-labelledby="paths-h">
        <div className="sec-head"><h2 id="paths-h">Learning paths</h2>
          <p>Fifteen courses in order, from bits to the switch ASIC. Start at the top, or jump to the course you need: each lesson lists what it builds on.</p></div>
        <div className="course-grid">{COURSES.map((c, i) => <CourseCard key={c.id} course={c} n={i + 1} />)}</div>
      </section>

      <section className="home-sec tools" aria-labelledby="tools-h">
        <h2 id="tools-h" className="sr-only">Tools</h2>
        <Link href="/reference" className="tool"><Icon name="book" size={20} /><b>Reference</b><span>Keywords, operators, types, format specifiers, library functions and system calls, each with a tested example.</span></Link>
        <Link href="/practice" className="tool"><Icon name="target" size={20} /><b>Practice</b><span>Predict the output, find the bug, work out memory and bits — sorted by topic and difficulty.</span></Link>
        <Link href="/playground" className="tool"><Icon name="code" size={20} /><b>Playground</b><span>Write any C program and step through it with a diagram of every operation.</span></Link>
        <Link href="/my" className="tool"><Icon name="goal" size={20} /><b>My Learning</b><span>Your progress, a study plan for your goal, reviews and bookmarks.</span></Link>
      </section>
    </div>
  );
}
