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
  const [step, setStep] = useState(0);
  const steps = [
    {line:3, name:'main', label:'Start', text:'C starts running your instructions inside main. The opening brace marks the start of its body.'},
    {line:4, name:'printf', label:'Print', text:'printf writes the greeting to standard output. The two characters \\n tell C to start a new line.'},
    {line:5, name:'return 0', label:'Finish', text:'Returning zero tells the operating system the program finished successfully.'},
  ];
  const active=steps[step];
  return <div className="first-run">
    <div className="run-grid">
      <div>
        <div className="demo-title"><b>hello.c</b><span>C program</span></div>
        <ReadCode code={program} line={active.line}/>
      </div>
      <div className="run-preview">
        <label>Change the name<input aria-describedby="greet-out" value={name} onChange={e=>setName(e.target.value.replace(/[^A-Za-z0-9 .,'-]/g,''))} maxLength={24}/></label>
        <ol className="flow-line" aria-label="Program steps">
          {steps.map((item,i)=><li key={item.name}><button aria-current={step===i?'step':undefined} onClick={()=>setStep(i)}><span>{item.label}</span><b>{item.name}</b></button></li>)}
        </ol>
        <div className="demo-result"><span>Live output</span><strong id="greet-out" aria-live="polite">{run.output || run.compileError?.message}</strong></div>
      </div>
    </div>
    <div className="walk-buttons">
      <button disabled={!step} onClick={()=>setStep(step-1)}>Back</button>
      <button className="primary" onClick={()=>setStep((step+1)%steps.length)}>{step===2?'Restart':'Next step →'}</button>
      <span className="walk-dots" aria-hidden>{steps.map((item,i)=><i key={item.name} className={i===step?'current':''}/>)}</span>
      <Link href={'/playground?code='+encodeURIComponent(program)}>Edit in playground ↗</Link>
    </div>
    <p aria-live="polite"><b>Step {step+1} of 3.</b> {active.text}</p>
  </div>;
}

const steps = [
  ['01','Write your first lines','Print a message, store a value and make decisions.','C from scratch','/c-basics#hello'],
  ['02','Experiment with C','Compare expressions, follow a loop and inspect memory.','Syntax lab','/syntax'],
  ['03','Build a project','Make a calculator, validate an IP address or read a VLAN tag.','Mini projects','/learn#projects'],
];

export default function HomeView() {
  return <div className="guide-home">
    <header className="guide-band guide-lead">
      <div className="guide-in">
        <div className="guide-intro">
          <h1>Learn C, one line<br/> at a time</h1>
          <p>Change the name to see your first C program in action. Step through the highlighted lines to learn how a greeting reaches the screen.</p>
        </div>
        <LiveGreeting/>
      </div>
    </header>
    <nav className="guide-jumps" aria-label="Guide sections">
      <div className="guide-in">
        <a href="#start">Learning path</a><a href="#bits">Bits &amp; bytes</a><a href="#systems">Systems</a>
        <Link href="/learn#courses">All courses</Link><Link href="/syntax">Syntax lab</Link><Link href="/learn#projects">Projects</Link>
      </div>
    </nav>
    <section id="start" className="guide-band mint-band">
      <div className="guide-in">
        <div className="guide-row"><h2>Start with the basics</h2><div className="hero-actions"><StartButton/></div></div>
        <RecentLesson/>
        <div className="guide-cards">{steps.map(([n,title,goal,label,path])=><Link key={n} href={path}>
          <h3><span>{n}</span>{title}</h3><p>{goal}</p><b>{label} →</b>
        </Link>)}</div>
      </div>
    </section>
    <section id="bits" className="guide-band">
      <div className="guide-in">
        <div className="systems-intro">
          <div>
            <h2>How do bits make a number?</h2>
            <p>Each column is worth 8, 4, 2 or 1. Add the values of the columns that are on.</p>
            <p>For example, <code>0101</code> means 4 + 1, which gives 5. Flip a bit to try another number.</p>
            <Link href="/courses/binary">Learn binary and hexadecimal →</Link>
          </div>
          <BitBoard/>
        </div>
        <details className="more-ex"><summary>Trace bitwise operations in C</summary><LiveExample/></details>
      </div>
    </section>
    <section id="systems" className="guide-band mint-band">
      <div className="guide-in">
        <h2>From C to hardware</h2>
        <p>Follow a program through memory, Linux, networking and device drivers.</p>
        <SearchBox variant="hero"/>
        <nav className="hero-actions" aria-label="Study resources">
          <Link href="/learn#courses">All courses</Link><Link href="/map">System map</Link>
          <Link href="/practice?view=labs">Interactive labs</Link><Link href="/reference">C reference</Link>
        </nav>
      </div>
    </section>
  </div>;
}
