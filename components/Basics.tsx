'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { basics, projects, drills, source, stdinFor, type Drill } from '@/content/c-basics';
import { runCase } from '@/lib/drill-run';
import { useProgress, update, recordPractice, triedPractical, usedHint } from '@/lib/progress';
import { runC } from '@/lib/cinterp/interp';
import TraceBook, { ReadCode } from './TraceBook';
import { units, worked } from '@/content/study-path';
import Icon from './ui/Icon';

const keyOf = (d:Drill) => 'scratch:'+d.id;
export default function Basics() {
  const prog = useProgress();
  const [id,setId] = useState(basics[0].id);
  useEffect(()=>{
    const sync=()=>setId(location.hash.slice(1) || basics[0].id);
    sync(); window.addEventListener('hashchange',sync);
    return ()=>window.removeEventListener('hashchange',sync);
  },[]);
  const d = drills.find(x=>x.id===id) ?? basics[0];
  const [example,answer,why] = worked[d.id];
  const done = (x:Drill)=>prog.practice[keyOf(x)]?.last;
  const count = basics.filter(done).length;
  const retry = drills.filter(x=>done(x)===false);
  function select(x:Drill) {
    if (location.hash!=='#'+x.id) history.pushState(null,'','#'+x.id);
    setId(x.id); window.scrollTo(0,0);
  }
  return <div className="basics-page">
    <aside>
      <Link href="/learn">← Learning path</Link>
      <h1>C from scratch</h1>

      <p>{count} of {basics.length} stages passed</p>
      <progress value={count} max={basics.length} />
      <select className="path-picker" aria-label="Choose exercise" value={d.id} onChange={e=>select(drills.find(x=>x.id===e.target.value)!)}>
        {units.map(u=><optgroup key={u.title} label={u.title}>{u.items.map(x=><option key={x.id} value={x.id}>{done(x)?'✓ ':''}{x.title}</option>)}</optgroup>)}
      </select>
      <nav aria-label="C from scratch">{units.map(({title,items:group})=><div key={title}>
        <h3>{title}</h3>
        {group.map(x=><button key={x.id} aria-current={x===d?'step':undefined} onClick={()=>select(x)}>
          <span>{done(x)?'✓':String((basics.includes(x)?basics:projects).indexOf(x)+1).padStart(2,'0')}</span>{x.title}</button>)}
      </div>)}</nav>
      <Link className="tcp-link" href="/learn/m11-tcpudp">Project 8 · TCP client &amp; server ↗</Link>
    </aside>
    <article>
      {retry.length>0 && <div className="retry-row">Revisit {retry.map(x=><button key={x.id} onClick={()=>select(x)}>{x.title}</button>)}</div>}
      <div className="studio-label"><Icon name="terminal"/>{basics.includes(d)?'Stage '+(basics.indexOf(d)+1):'Project '+(projects.indexOf(d)+1)} · C simulator</div>
      <h2>{d.title}</h2><p>{d.idea}</p>
      <div className="worked"><span>Example</span><div><code>{example}</code><span>→</span><strong>{answer}</strong></div><p>{why}</p></div>
      <Exercise key={d.id} d={d} />
      <div className="row path-footer">
        <Link href="/syntax">Syntax lab</Link>
        <Link href={'/learn/'+d.lesson}>Full lesson &amp; lab</Link>
        {d.id==='structs' && <Link href="/learn/m3-union">Explore unions</Link>}
        {drills.indexOf(d)<drills.length-1 ? <button className="primary" onClick={()=>select(drills[drills.indexOf(d)+1])}>Next · {drills[drills.indexOf(d)+1].title} →</button> :
          <Link className="btn primary" href="/learn/m11-tcpudp">TCP client &amp; server →</Link>}
      </div>
    </article>
  </div>;
}

export function Exercise({ d, complete }: {d:Drill;complete?:()=>void}) {
  const prog=useProgress();
  const key=keyOf(d);
  const [draft,setDraft]=useState<string>();
  const code=draft ?? prog.code[key] ?? d.starter;
  const [free,practice]=useState(false);
  const [custom,setCustom]=useState('');
  const [customStdin,typeInput]=useState('');
  const [which,choose]=useState(0);
  const [view,setView]=useState('Edit');
  const literal = /int\s+(?:score|age)\s*=\s*(-?\d+)\s*;/.exec(code);
  const value = literal && Number(literal[1]);
  const [guess,predict]=useState('');
  const [runId,setRunId]=useState(0);
  const [result,setResult]=useState<ReturnType<typeof runCase>>();
  const [checks,setChecks]=useState<string[]>([]);
  const [hint,showHint]=useState(false);
  const [solution,showSolution]=useState(false);
  const input=d.cases[which][0];
  const stdin=stdinFor(d,which);
  const full=free ? custom : source(d,code,input);
  function toggleFree(){
    if (!free) {setCustom(full);typeInput(stdin);}
    practice(!free); clear(); setView('Edit');
  }
  function clear() { setResult(undefined); setChecks([]); predict(''); }
  function edit(value:string) {
    clear();setDraft(value);update(p=>{p.code[key]=value;});
  }
  function run(check:boolean) {
    if (free){
      const run=runC(custom,{stdin:customStdin});
      const error=run.compileError ? 'Line '+run.compileError.line+' · '+run.compileError.message :
        run.snapshots.find(s=>s.error)?.error || run.allWarnings[0]?.message || '';
      setResult({run,code:custom,error,expected:'',failure:error,output:run.output.replace(/\r?\n$/,''),pass:false});
      setRunId(n=>n+1);return;
    }
    const selected=runCase(d,code,which);
    setResult(selected); setRunId(n=>n+1);
    if (!check) {setChecks([]);return;}
    const failures:string[]=[];
    d.cases.forEach((_,i)=>{
      const r=i===which?selected:runCase(d,code,i);
      if(!r.pass) failures.push('Case '+(i+1)+' · '+(r.failure || 'Expected '+JSON.stringify(r.expected)+' but got '+JSON.stringify(r.output.slice(0,100))));
    });
    setChecks(failures.length ? failures : [d.cases.length===1?'Passed the test case.':'Passed all '+d.cases.length+' cases.']);
    recordPractice(key,!failures.length);
    if (complete && !prog.completed[d.lesson]) triedPractical(d.lesson);
    if(!failures.length) complete?.();
  }
  return <div className="exercise">
    <div className="ex-tools">{(free?['Edit','Full program']:['Edit','Template','Full program']).map(v=><button key={v} aria-pressed={v===view} onClick={()=>setView(v)}>{v==='Full program'?'Explain code':v}</button>)}
      <button aria-pressed={free} onClick={toggleFree}>{free?'Back to exercise':'Free play'}</button></div>
    {view==='Template' ? <><small>Syntax guide · replace the placeholders before running</small><ReadCode code={d.template}/></> : view==='Full program' ? <ReadCode code={full}/> : null}
    <div className="task-panel">
      {free ? <>
        <h3>Free play</h3><p>Change any line, including the inputs. This temporary copy leaves your exercise and score unchanged.</p>
        <label>Full C program<textarea rows={12} spellCheck={false} value={custom} onChange={e=>{clear();setCustom(e.target.value);}}/></label>
        <label>Standard input<textarea rows={2} value={customStdin} onChange={e=>{clear();typeInput(e.target.value);}}/></label>
      </> : <>
      <h3>Try it yourself</h3><p>{d.id==='hello' && 'Press Run to see the current message. '}{d.goal}</p>
      {d.before && <details><summary>Provided code</summary><ReadCode code={d.before}/></details>}
      {(d.cases.length>1 || input || stdin) && <div className="row">
        {d.cases.length>1 && <select aria-label="Test case" value={which} onChange={e=>{choose(+e.target.value);clear();}}>
          {d.cases.map((_,i)=><option key={i} value={i}>Case {i+1}</option>)}
        </select>}
        {(input || stdin) && <code>{input || 'stdin = '+stdin}</code>}
      </div>}
      <label>Edit this part of main
        <textarea spellCheck={false} rows={Math.min(14,Math.max(3,code.split('\n').length+1))} value={code} onChange={e=>edit(e.target.value)} />
      </label>
      {d.id==="memory" && value!==null && value>=-2147483648 && value<=2147483647 && <div className="live-bytes">
        <span>int · {value} · 0x{(value>>>0).toString(16).toUpperCase().padStart(8,'0')}</span>
        <div>{[0,8,16,24].map(shift=>{
          const byte=(value>>>shift)&255;
          return <span key={shift}><b>+{shift/8} · {byte.toString(16).toUpperCase().padStart(2,'0')}</b>{byte.toString(2).padStart(8,'0')}</span>;
        })}</div>
        <small>Initializer · 4 bytes, low byte first</small>
      </div>}
      {d.after && <code className="fixed-code">{d.after}</code>}
      </>}
      <div className="guess-row">
        <input aria-label="Predict the output" placeholder="Predict the output (optional)" value={guess} onChange={e=>{predict(e.target.value);setResult(undefined);setChecks([]);}}/>
        <button onClick={()=>run(false)}><Icon name="play"/>Run</button>
        {!free && <button className="primary" onClick={()=>run(true)}>{d.cases.length===1?'Check answer':'Check all cases'}</button>}
      </div>
      <div className="ex-links">
        {!free && <><button onClick={()=>{ if (!hint && complete && !prog.completed[d.lesson]) usedHint(d.lesson); showHint(!hint); }}>{hint?'Hide hint':'Hint'}</button>
        <button onClick={()=>{ if (!solution && complete && !prog.completed[d.lesson]) usedHint(d.lesson); showSolution(!solution); }}>{solution?'Hide solution':'Show solution'}</button>
        <button onClick={()=>{if(code===d.starter || confirm('Replace your draft with the starter code?'))edit(d.starter);}}>Reset</button></>}
        <Link href={'/playground?code='+encodeURIComponent(full)+'&stdin='+encodeURIComponent(free?customStdin:stdin)}>Open in playground ↗</Link>
      </div>
      {hint && !free && <p className="callout">{d.hint}</p>}
      {solution && !free && <ReadCode code={d.solution}/>}
      <div aria-live="polite">
        {result && <div className="ex-output">{result.error || 'Output'}<pre>{result.output || 'No output'}</pre>
          {guess && !result.error && (guess===result.output?'Correct prediction!':'You predicted '+guess)}</div>}
        {checks.map(c=><p key={c} className={c.startsWith('Passed')?'ok-text':'err-text'}>{c}</p>)}
      </div>
    </div>
    {result && <TraceBook key={runId} run={result.run} code={result.code}/>}
  </div>;
}
