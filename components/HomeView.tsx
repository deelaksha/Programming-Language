'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { ReadCode } from './TraceBook';
import { StartButton, RecentLesson } from './StudyPath';
import { runC } from '@/lib/cinterp/interp';
import { SearchBox } from './Shell';
import BitBoard from './BitBoard';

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
  const clamp = (v: string) => Math.max(0, Math.min(255, Math.trunc(Number(v)) || 0));
  return (
    <div className="live-ex">
      <div className="live-code">
        <div className="live-inputs" role="group" aria-label="Change the example">
          <code className="kw">int</code><code>result =</code>
          <input type="number" min={0} max={255} value={a} onChange={e => setA(clamp(e.target.value))} aria-label="Left operand" />
          <select value={op} onChange={e => { const next=e.target.value as typeof op; setOp(next); if(next==='<<'||next==='>>')setB(Math.min(31,b)); }} aria-label="Operator">{OPS.map(o => <option key={o}>{o}</option>)}</select>
          <input type="number" min={0} max={op === '<<' || op === '>>' ? 31 : 255} value={b} onChange={e => setB(op === '<<' || op === '>>' ? Math.min(31, clamp(e.target.value)) : clamp(e.target.value))} aria-label="Right operand" />
          <code>;</code>
        </div>
        <p className="small muted">{run.allWarnings[0]?.message || run.snapshots.find(s=>s.error)?.error || ('Prints '+run.output.trim()+'. Change a value to see which bits move.')} </p>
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
  return <div className="first-run">
    <div className="demo-title"><span>hello.c</span><span>● Live output</span></div>
    <ReadCode code={program}/>
    <label>Change the name<input aria-describedby="greet-out" value={name} onChange={e=>setName(e.target.value.replace(/[^A-Za-z0-9 .,'-]/g,''))} maxLength={24}/></label>
    <div className="demo-result"><span>Output</span><strong id="greet-out" aria-live="polite">{run.output || run.compileError?.message}</strong></div>
    <Link href={'/playground?code='+encodeURIComponent(program)}>Step through this program →</Link>
  </div>;
}

const steps = [
  ['01','Write your first lines','Print a message, store a value and make decisions.','C from scratch','/c-basics#hello'],
  ['02','Experiment with C','Compare expressions, follow a loop and inspect memory.','Syntax lab','/syntax'],
  ['03','Build a project','Make a calculator, validate an IP address or read a VLAN tag.','Mini projects','/learn#projects'],
];

export default function HomeView() {
  return <div className="home">
    <section className="home-hero" aria-labelledby="home-h">
      <div className="intro-copy">
        <span className="studio-label"><Icon name="terminal"/> C &amp; systems programming</span>
        <h1 id="home-h">Learn C by <em>seeing it run.</em></h1>
        <p className="lead">Start with a greeting. Change the name and watch <code>printf</code> print your words. No setup needed.</p>
        <div className="hero-actions"><StartButton/><Link className="btn lg" href="/learn">Learning path</Link></div>
        <RecentLesson/>
      </div>
      <LiveGreeting/>
    </section>
    <section className="journey">
      <h2>Where to go next</h2>
      <div>{steps.map(([n,title,goal,label,path])=><Link key={n} href={path}>
        <span>{n}</span><h3>{title}</h3><p>{goal}</p><b>{label} →</b>
      </Link>)}</div>
    </section>
    <section className="systems-intro">
      <div className="intro-copy">
        <span className="studio-label">Beyond the basics</span>
        <h2>How do numbers become bits?</h2>
        <p>Each switch represents a value. From left to right they are 8, 4, 2 and 1. Turn bits on in either row to see how OR combines them.</p>
        <Link href="/courses/binary">Learn binary and hexadecimal →</Link>
      </div>
      <BitBoard/>
    </section>
    <details className="more-ex"><summary>Trace bitwise operations in C</summary><LiveExample/></details>
    <section className="journey">
      <h2>Explore systems programming</h2>
      <p>Follow C through memory, Linux, networking and device drivers.</p>
      <SearchBox variant="hero"/>
      <nav className="hero-actions" aria-label="Study resources">
        <Link href="/learn#courses">All courses</Link><Link href="/map">System map</Link>
        <Link href="/practice?view=labs">Interactive labs</Link><Link href="/reference">C reference</Link>
      </nav>
    </section>
  </div>;
}
