'use client';
import { useState, useEffect, useMemo } from 'react';
import { tokenize, explainToken } from '@/lib/c-tokens';
import type { RunResult, EvalNode } from '@/lib/cinterp/types';
import Icon from './ui/Icon';

export function ReadCode({ code, line }: { code: string; line?: number }) {
  const [meaning, explain] = useState<{title:string; text:string}>();
  useEffect(()=>explain(undefined),[code]);
  return <div className="read-code">
    <pre>{code.trimEnd().split('\n').map((row,n) => {
      const tokens = tokenize(row);
      return <span className={line === n+1 ? 'is-line' : ''} key={n}>{tokens.map((t,i) =>
        <span key={i}>{row.slice(i ? tokens[i-1].start + tokens[i-1].text.length : 0,t.start)}
          <button className={'tok-'+t.kind} onClick={()=>explain(explainToken(tokens,i))}>{t.text}</button></span>)}{'\n'}</span>;
    })}</pre>
    <div aria-live="polite">{meaning ? <><b>{meaning.title}</b> · {meaning.text}</> : 'Select a word, number or symbol to see what it means.'}</div>
  </div>;
}

function flatten(e: EvalNode): EvalNode[] {
  return [...e.kids.flatMap(flatten),e];
}
const hex = (n:number) => n.toString(16).toUpperCase().padStart(2,'0');
export default function TraceBook({ run, code }: {run: RunResult; code: string}) {
  const [index, go] = useState(0);
  const [playing, play] = useState(false);
  const steps = useMemo(()=>run.snapshots.flatMap<{snap: RunResult["snapshots"][number]; i:number; op:EvalNode|undefined; last:boolean}>((snap,i)=>{
    const ops = (snap.evals || []).flatMap(flatten).filter(e => !['var','lit','str'].includes(e.kind)).sort((a,b)=>a.seq-b.seq);
    return ops.length ? ops.map((op,j)=>({snap,i,op,last:j===ops.length-1})) : [{snap,i,op:undefined,last:true}];
  }),[run]);
  const end = steps.length-1;
  useEffect(()=>{
    if (!playing) return;
    if (index >= end) { play(false); return; }
    const timer = setTimeout(()=>go(index+1),1000);
    return ()=>clearTimeout(timer);
  },[playing,index,end]);
  if (!steps.length) return null;
  const {snap,i,op,last} = steps[index];
  const state = last ? snap : run.snapshots[Math.max(0,i-1)];
  const vars = state.frames.flatMap(f=>f.vars);
  function seek(n:number) { play(false); go(n); }
  return <div className="trace-book">
    <h3>Execution trace</h3>
    <small>Step through one evaluation order. Memory updates when a statement finishes. Open the dry run below to jump to a line.</small>
    <div className="row trace-controls">
      <button disabled={!index} onClick={()=>seek(index-1)}>Previous</button>
      <button className="primary" onClick={()=>{if(index===end) go(0); play(!playing);}}><Icon name={playing?'pause':'play'} />{playing?'Pause':index===end?'Replay':'Play'}</button>
      <button disabled={index===end} onClick={()=>seek(index+1)}>Next</button>
      <small>{index+1} / {steps.length}</small>
    </div>
    <input aria-label="Execution step" type="range" min="0" max={end} value={index} onChange={e=>seek(+e.target.value)} />
    <div className="trace-now" aria-live="polite"><b>{snap.line ? 'Line '+snap.line : 'Start'}</b>
      {op ? <code>{op.src} → {op.value || op.note || 'skipped'} {op.pattern && '(0x'+op.pattern.toUpperCase()+')'}</code> : snap.explanation}
      {op?.pattern && op.bits && op.bits<=64 && /^(0x)?[a-f\d]+$/i.test(op.pattern) && <div className="trace-bits">
        {BigInt('0x'+op.pattern.replace(/^0x/i,'')).toString(2).padStart(op.bits,'0').split('').map((v,k)=><span className={v==='1'?'lit':''} key={k}>{v}</span>)}
      </div>}
    </div>
    <details><summary>View source · line {snap.line || 'start'}</summary>
      <ReadCode code={code} line={snap.line} />
    </details>
    <div className="frame-strip"><b>Call stack</b>{state.frames.map(f=><code key={f.id}>{f.func}()</code>)}</div>
    <strong>Memory</strong> <small>Simulated addresses · low byte first</small>
    {vars.length===0 && <p className="muted small">No local variables at this step.</p>}
    {vars.map((v,k)=><div className="byte-line" key={k}>
      <b>{v.type} {v.name} = {v.initialized?v.display:'unset'}</b>
      {v.isPointer && v.pointsTo !== undefined && <strong> → {vars.find(x=>x.addr===v.pointsTo)?.name ?? v.pointsToDesc ?? '0x'+hex(v.pointsTo)}</strong>}
      <div>{v.bytes.slice(0,32).map((byte,b)=><span key={b}><small>0x{hex(v.addr+b)}</small><b>{v.initialized?hex(byte):'??'}</b>{v.initialized?byte.toString(2).padStart(8,'0'):'????????'}</span>)}</div>
      {v.bytes.length>32 && <small>First 32 bytes shown</small>}
    </div>)}
    <details open={run.snapshots.length<=40}><summary>Dry run · {run.snapshots.length} steps</summary>
      <div className="trace-scroll"><table><thead><tr><th>Line</th><th>Variables after step</th><th>Output so far</th></tr></thead>
      <tbody>{run.snapshots.slice(0,250).map((s,j)=><tr key={j} className={i===j?'selected':''}>
        <td><button onClick={()=>seek(steps.findIndex(step=>step.i===j && step.last))}>{s.line || 'Start'}</button></td>
        <td>{s.frames.flatMap(f=>f.vars.map(v=>v.name+' = '+v.display)).join(', ')}</td><td>{s.output.slice(0,100)}</td>
      </tr>)}</tbody></table></div>
      {run.snapshots.length>250 && <small>First 250 rows shown</small>}
    </details>
  </div>;
}
