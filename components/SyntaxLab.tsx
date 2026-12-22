'use client';
import Link from 'next/link';
import { useState, useEffect, useMemo } from 'react';
import { checkInputs, initial, comparisons, operations, binary, types, loops, forms, generate, type Options, type Family } from '@/lib/syntax-lab';
import { CAT_LABEL, REFERENCE } from '@/content/reference';
import nativeExamples from '@/content/gcc-examples.json';
import type { RunResult, EvalNode } from '@/lib/cinterp/types';
import { runC } from '@/lib/cinterp/interp';
import TraceBook, { ReadCode } from './TraceBook';
import Icon from './ui/Icon';

const families = ['Expressions','Conditions','Loops','Examples'] as const;
type Section = typeof families[number];
const presets: Record<Family, [string, Partial<Options>][]> = {
  Expressions: [['Integer division',{}],['Decimal division',{type:'double'}],['OR two bits',{a:'1',b:'2',op:'|'}],
    ['Precedence',{a:'2',b:'3',c:'4',op:'+',second:'*'}],['Postfix',{op:'a++'}],['VLAN type',{type:'uint16_t',a:'0x81',b:'8',c:'0',op:'<<',second:'|'}]],
  Conditions: [['Pass or fail',{a:'45',b:'40',test:'>='}],['Inside a range',{a:'5',b:'0',c:'10',test:'>=',join:'&&'}],
    ['Three outcomes',{a:'-1',b:'85',c:'0',form:'else if'}],['Switch cases',{form:'switch',a:'1'}]],
  Loops: [['Count up',{}],['Skip 2',{action:'skip 2'}],['Stop at 2',{action:'stop at 2'}],['Zero passes',{limit:'0'}],['Run once',{limit:'0',loop:'do while'}]],
};
function guide(f:Family,o:Options) {
  if(f==='Loops') return 'Watch i start at zero. Try limit 0 with while and do while. Which checks the condition first?';
  if(f==='Conditions') return 'C treats zero as false and nonzero as true. Change a to test the boundary where the answer changes.';
  if(o.second!=='none' && binary.includes(o.op)) return 'Change the parentheses to see how C groups operators. Grouping and evaluation order are different concepts.';
  if(o.op==='/')return 'Try 7 divided by 2. Switch from int to double to keep the fractional part.';
  if(o.op.includes('++')||o.op.includes('--'))return 'Compare the expression value with the value stored in a after the statement.';
  if(['|','&','^','<<','>>','~'].includes(o.op))return 'Try decimal or hex values. Step through the calculation below to see the bit pattern.';
  return 'Change a value or operator. Pin a run to compare the next result against it.';
}

/** A compact view of the exact operations recorded by the interpreter. */
function Calculation({ family, run }: {family: Family; run: RunResult}) {
  if (family==='Loops') {
    const visits=run.snapshots.filter(s=>s.evals?.some(e=>e.src==='sum += i'));
    return <div className="lab-walk">
      <small>{visits.length ? 'Running total after each addition' : 'No additions executed'}</small>
      <div>{visits.map(s=><span key={s.step}>i = {s.frames[0]?.vars.find(v=>v.name==='i')?.display}
        <b>{s.frames[0]?.vars.find(v=>v.name==='sum')?.display}</b></span>)}</div>
    </div>;
  }
  function operationsOf(node:EvalNode):EvalNode[] {
    const kids=node.kids.flatMap(operationsOf);
    return ['bin','un','assign','post','skipped','cond','sizeof','index','comma'].includes(node.kind) ? [...kids,node] : kids;
  }
  const items=run.snapshots.flatMap(s=>(s.evals || []).flatMap(operationsOf));
  if(!items.length) return null;
  return <div className="lab-walk">
    <small>{family==='Conditions'?'Conditions evaluated · 0 is false':'Calculation order in this run'}</small>
    <div>{items.map((x,i)=><span key={i}>{x.src}<b>{x.kind==='skipped'?'Skipped':x.value}</b></span>)}</div>
  </div>;
}

export default function SyntaxLab(){
  const [section,change]=useState<Section>('Expressions');
  const [o,set]=useState(initial);
  const [query,search]=useState('');
  const [cat,filter]=useState('');
  const [id,select]=useState('kw-if');
  const [index,choose]=useState(0);
  const [custom,edit]=useState<string>();
  const [stdin,enter]=useState<string>();
  const [last,save]=useState<{code:string;input:string;output:string}>();
  const [manual,runManual]=useState<{code:string;input:string}>();
  const library=section==='Examples';
  const matches=useMemo(()=>REFERENCE.filter(e=>(!cat||e.cat===cat) && [e.name,e.group,e.summary,e.id,...e.aliases??[]].join(' ').toLowerCase().includes(query.trim().toLowerCase())),[cat,query]);
  const entry=matches.find(e=>e.id===id) || matches[0];
  const example=entry?.examples[index] || entry?.examples[0];
  const native=library && !!entry && nativeExamples.includes(entry.id+'-'+index);
  const base=library ? example?.code || '' : generate(section,o);
  const code=custom ?? base;
  const input=stdin ?? (library ? example?.stdin ?? '' : '');
  const changed=custom!==undefined||stdin!==undefined;
  const issue=!library && !changed ? checkInputs(section,o) : '';
  const ready=!issue && (!changed || (manual?.code===code && manual.input===input)) && !!code && !native;
  const result=useMemo(()=>ready?runC(code,{stdin:input}):null,[ready,code,input]);
  const error=issue || (result?.compileError ? 'Line '+result.compileError.line+' · '+result.compileError.message : result?.snapshots.find(s=>s.error)?.error);
  function reset(){edit(undefined);enter(undefined);runManual(undefined);}
  function navigate(to:Section){
    change(to); reset();
    history.replaceState(null,'','#'+to.toLowerCase());
  }
  useEffect(()=>{
    const sync=()=>{
      const key=location.hash.slice(1);
      const ref=REFERENCE.find(e=>e.id===key);
      if(ref){change('Examples');select(ref.id);choose(0);filter('');search('');}
      else change(families.find(f=>f.toLowerCase()===key) || 'Expressions');
      reset();
    };
    sync();window.addEventListener('hashchange',sync);
    return ()=>window.removeEventListener('hashchange',sync);
  },[]);
  function field(key:keyof Options,label:string,choices?:string[]){
    const update=(value:string)=>{set({...o,[key]:value});reset();};
    return <label>{label}{choices?<select value={o[key]} onChange={e=>update(e.target.value)}>{choices.map(v=><option key={v}>{v}</option>)}</select>:
      <input value={o[key]} spellCheck={false} autoComplete="off" onChange={e=>update(e.target.value)} maxLength={24}/>}</label>;
  }
  const pair=binary.includes(o.op);
  const twoTests=['nested if','else if'].includes(o.form);
  const combo=['if','if / else','ternary'].includes(o.form);
  const needsC=section==='Expressions' ? (pair && o.second!=='none') || o.op==='a ? b : c' : twoTests || (combo && o.join!=='none');
  const noMatches=library&&!entry;
  return <div className="page syntax-lab">
    <Link href="/c-basics">← C from scratch</Link>
    <h1>C syntax lab</h1>
    <p>Build a small program, change one thing and compare the output. Your practice scores stay the same.</p>
    <div className="lab-tabs">{families.map(f=><button aria-pressed={section===f} onClick={()=>navigate(f)} key={f}>{f}</button>)}</div>
    <div className="lab-work">
      <div>
        {library ? <>
          <div className="lab-controls">
            <label>Category<select value={cat} onChange={e=>{filter(e.target.value);choose(0);reset();}}><option value="">All topics</option>{Object.entries(CAT_LABEL).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
            <label>Find syntax<input type="search" placeholder="printf, typedef, &amp;…" value={query} onChange={e=>{search(e.target.value);choose(0);reset();}}/></label>
          </div>
          {entry ? <>
            <label>Topic · {matches.length} matches<select value={entry.id} onChange={e=>{select(e.target.value);choose(0);reset();history.replaceState(null,'','#'+e.target.value);}}>
              {matches.map(e=><option value={e.id} key={e.id}>{e.name} · {e.group}</option>)}</select></label>
            <label>Scenario<select value={index} onChange={e=>{choose(+e.target.value);reset();}}>{entry.examples.map((x,i)=><option key={i} value={i}>{i+1}. {x.title||'Example'}</option>)}</select></label>
            <p>{entry.summary}</p><pre>{entry.syntax}</pre><Link href={'/reference/'+entry.id}>Explanation &amp; common mistakes →</Link>
          </> : <p role="status">No matching examples. Clear the search or choose a different category.</p>}
        </> : <>
          <h2>Start with a scenario</h2>
          <div className="lab-presets">{presets[section].map(([name,options])=><button key={name} onClick={()=>{reset();set({...initial,...options});}}>{name}</button>)}</div>
          <p>{guide(section,o)}</p>
          <fieldset disabled={custom!==undefined} className="lab-controls">
            {section==='Expressions' && <>{field('type','Type',types)}{field('op','Operator',operations)}
              {pair && field('second','Second operator',['none',...binary])}
              {pair && o.second!=='none' && field('group','Grouping',['C precedence','Left first','Right first'])}</>}
            {section==='Conditions' && <>{field('form','Form',forms)}
              {o.form!=='switch' && field('test','Compare a with b',comparisons)}
              {combo && field('join','Combine',['none','&&','||'])}
              {needsC && field('test2','Compare a with c',comparisons)}</>}
            {section==='Loops' ? <>{field('loop','Form',loops)}{field('action','Action',['sum','skip 2','stop at 2'])}
              {field('limit','Limit',Array.from({length:21},(_,i)=>String(i)))}{field('step','Increment',['1','2','3','4','5'])}</> :
              <>{field('a','Value of a')}{(section==='Expressions'?pair || o.op.includes('=') || ['a ? b : c','(a, b)'].includes(o.op) : o.form!=='switch') && field('b','Value of b')}{needsC && field('c','Value of c')}</>}
          </fieldset>
          {!changed && <div className="lab-instant" role="status">{error || result?.allWarnings[0]?.message || ('Output · '+(result?.output || 'No output'))}</div>}
          {custom!==undefined && <p>Use Reset to return to the controls. Changing scenarios replaces this temporary edit.</p>}
        </>}
        {last && <div className="pinned"><b>Pinned output</b><pre>{last.output}</pre><details><summary>View pinned program</summary><pre>{last.code}</pre>{last.input && <pre>{last.input}</pre>}</details><button onClick={()=>save(undefined)}>Unpin</button></div>}
      </div>
      {!noMatches && <div>
        <div className="row lab-actions"><strong>{native?'Real GCC':'C simulator'}</strong>
          {custom===undefined && <button onClick={()=>edit(base)}>Edit code</button>}
          {changed && <button onClick={reset}>Reset</button>}
          {changed && !native && <button className="primary" onClick={()=>runManual({code,input})}>Run</button>}
        </div>
        {custom===undefined ? <ReadCode key={code} code={code}/> : <textarea aria-label="Edit C program" spellCheck={false} rows={12} value={custom} onChange={e=>edit(e.target.value)}/>}
        {(custom!==undefined || example?.stdin!==undefined && library) && <label>Standard input<textarea rows={2} value={input} onChange={e=>enter(e.target.value)}/></label>}
        <div className="lab-out" aria-live="polite">
          {native ? <>{!changed && <><b>Reference output</b><pre>{example.output || 'No output'}</pre></>}Use Real GCC in the playground to test this program when the service is available.</> :
          error ? <span className="err-text">{error}</span> : !result ? 'Press Run to check your edits.' :
          <><b>Output</b><pre>{result.output || 'No output'}</pre>
            {!library && !changed && <Calculation family={section} run={result}/>}
            {result.allWarnings[0] && <p className="err-text">{result.allWarnings[0].message}</p>}
            <button onClick={()=>save({code,input,output:result.output||'No output'})}>Pin for comparison</button></>}
        </div>
        <Link href={'/playground?'+new URLSearchParams({code,stdin:input,mode:native?'real':'sim'}).toString()}>Open in playground <Icon name="arrowRight"/></Link>
        {result && !!result.snapshots.length && <details key={code+input} className="lab-trace"><summary>Step through · memory &amp; dry run</summary><TraceBook run={result} code={code}/></details>}
      </div>}
    </div>
  </div>;
}
