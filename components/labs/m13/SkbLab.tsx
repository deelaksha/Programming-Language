'use client';
import { useMemo, useState } from 'react';
import { LabFrame, LabInputs, StepNote, Val, useStepper } from '../common';
import {
  SKB_SCENARIOS, LAYER_INFO, Layer, SkbOp, SkbState, skbRun, opLabel, headroom, tailroom,
} from '@/lib/viz/m13';
import { SKB_HELPERS, SRC_NOTE } from './listings';

const LAYERS = Object.keys(LAYER_INFO) as Layer[];

/** The buffer as a strip of bytes with the four sk_buff positions marked. */
function SkbStrip({ s, written }: { s: SkbState; written: number[] }) {
  const marks = (k: number) => [k === 0 ? 'head' : '', k === s.data ? 'data' : '', k === s.tail ? 'tail' : '', k === s.size ? 'end' : ''].filter(Boolean);
  return (
    <div className="m13-strip" role="list" aria-label={`Buffer of ${s.size} bytes: headroom ${headroom(s)}, data ${s.len}, tailroom ${tailroom(s)}`}>
      {[...s.cells, null].map((c, k) => {
        const isEnd = k === s.size;
        const zone = isEnd ? 'shinfo' : k < s.data ? 'head' : k < s.tail ? 'in' : 'tailr';
        const m = marks(k);
        return (
          <div key={k} role="listitem" className={`m13-cell z-${zone} ${c ? 'l-' + c : ''} ${written.includes(k) ? 'w' : ''}`}
            aria-label={isEnd ? 'end: skb_shared_info starts here' : `byte ${k}: ${zone === 'in' ? 'packet data' : zone === 'head' ? 'headroom' : 'tailroom'}${c ? ', holds ' + LAYER_INFO[c].name : ''}${m.length ? ', ' + m.join(' and ') + ' points here' : ''}`}>
            {m.length > 0 && <span className="m13-mark" aria-hidden>{m.length === 1 ? m[0] : m.map(x => x[0]).join('·')}</span>}
            <span className="m13-cv">{isEnd ? 'sh' : c ? LAYER_INFO[c].short : '·'}</span>
          </div>
        );
      })}
    </div>
  );
}

export function SkbLab({ scenario = 'tx', scenarios }: { scenario?: keyof typeof SKB_SCENARIOS; scenarios?: (keyof typeof SKB_SCENARIOS)[] }) {
  const names = scenarios ?? (Object.keys(SKB_SCENARIOS) as (keyof typeof SKB_SCENARIOS)[]);
  const [sc, setSc] = useState<string>(scenario);
  const [mine, setMine] = useState<SkbOp[] | null>(null);   // the scenario's ops, edited by the learner
  const base = SKB_SCENARIOS[sc];
  const ops = mine ?? base.ops;
  const run = useMemo(() => skbRun(base.size, ops), [base.size, ops]);
  const { i, setI, controls } = useStepper(run.steps.length, `${sc}`, 'operation');
  const cur = i === 0 ? null : run.steps[i - 1];
  const s = cur ? cur.state : run.start;
  const halted = run.steps.length < ops.length || run.steps.at(-1)?.tone === 'err';

  const [op, setOp] = useState<'put' | 'push' | 'pull' | 'reserve' | 'vlan_insert' | 'vlan_strip'>('push');
  const [n, setN] = useState('14');
  const [layer, setLayer] = useState<Layer>('eth');
  const apply = () => {
    const k = Math.max(0, Math.min(200, Math.trunc(Number(n)) || 0));
    const o: SkbOp = op === 'put' || op === 'push' ? { op, n: k, layer } : op === 'pull' || op === 'reserve' ? { op, n: k } : { op };
    // the new op is applied to the state you are looking at: later steps are replaced by it
    setMine([...ops.slice(0, i), o]);
    setI(i + 1);
  };

  return (
    <LabFrame kind="sim" title="sk_buff headroom and tailroom"
      objective="Watch skb_reserve, skb_put, skb_push and skb_pull move data and tail over a real-shaped buffer, and see that adding or removing a header never copies the payload.">
      <p className="small muted">Educational model of the buffer part of struct sk_buff (Linux 7.0 rules). Sizes are small examples; real buffers are hundreds or thousands of bytes. One cell = one byte; offsets count from head.</p>
      <LabInputs>
        <div className="seg sm" role="group" aria-label="Scenario">
          {names.map(k => <button key={k} className={sc === k ? 'on' : ''} aria-pressed={sc === k} onClick={() => { setSc(k); setMine(null); }}>{SKB_SCENARIOS[k].label}</button>)}
        </div>
      </LabInputs>
      <p className="small">{base.intro}</p>
      {controls}
      <ol className="m13-ops" aria-label="Operations">
        <li className={i === 0 ? 'on' : 'done'}><span className="mono">skb = alloc_skb({base.size})</span></li>
        {ops.map((o, k) => {
          const st = run.steps[k];
          const state = !st ? 'skip' : k + 1 === i ? 'on' : k + 1 < i ? 'done' : '';
          return <li key={k} className={`${state} ${st?.tone === 'err' ? 'bad' : ''}`}><span className="mono">{opLabel(o)}</span>
            {st?.tone === 'err' && k + 1 <= i && <b className="m13-flag"> ✕ stopped</b>}{!st && <span className="tiny muted"> (not reached)</span>}</li>;
        })}
      </ol>
      <StepNote tone={cur ? (cur.tone === 'ok' ? undefined : cur.tone) : undefined}>
        {cur ? cur.note : 'Start: alloc_skb() returned an empty buffer. head = data = tail = offset 0, end = the size. All of it is tailroom.'}
        {i === run.steps.length && i > 0 && !halted && <> <b>Done.</b> Try your own operation below.</>}
      </StepNote>
      <SkbStrip s={s} written={cur?.written ?? []} />
      <div className="m13-legend small" aria-label="Legend">
        {LAYERS.map(l => <span key={l} className={`m13-key l-${l}`}><i>{LAYER_INFO[l].short}</i>{LAYER_INFO[l].name}</span>)}
        <span className="m13-key z-head"><i>·</i>headroom (outside data)</span>
        <span className="m13-key z-tailr"><i>·</i>tailroom</span>
        <span className="m13-key z-shinfo"><i>sh</i>end: skb_shared_info</span>
        <span className="m13-key">markers above a byte: head, data, tail, end (h·d·t when several point to the same byte)</span>
      </div>
      <div className="vals">
        <Val label="data (offset)">{s.data}</Val><Val label="tail (offset)">{s.tail}</Val><Val label="end (offset)">{s.size}</Val>
        <Val label="len = tail − data">{s.len}</Val><Val label="headroom = data − head">{headroom(s)}</Val><Val label="tailroom = end − tail">{tailroom(s)}</Val>
      </div>
      <fieldset className="m13-try">
        <legend className="small">Your operation (applied to the state shown)</legend>
        <LabInputs>
          <label className="small">operation <select className="small" value={op} onChange={e => setOp(e.target.value as typeof op)}>
            <option value="push">skb_push</option><option value="pull">skb_pull</option><option value="put">skb_put</option>
            <option value="reserve">skb_reserve</option><option value="vlan_insert">insert VLAN tag</option><option value="vlan_strip">strip VLAN tag</option>
          </select></label>
          {(op === 'put' || op === 'push' || op === 'pull' || op === 'reserve') &&
            <label className="small">bytes <input className="small mono" style={{ width: 64 }} inputMode="numeric" value={n} onChange={e => setN(e.target.value)} /></label>}
          {(op === 'put' || op === 'push') && <label className="small">contents <select className="small" value={layer} onChange={e => setLayer(e.target.value as Layer)}>
            {LAYERS.map(l => <option key={l} value={l}>{LAYER_INFO[l].name}</option>)}</select></label>}
          <button className="small primary" onClick={apply} disabled={!!cur && cur.tone === 'err'}>Apply</button>
          <button className="small" onClick={() => { setMine(null); setI(0); }} disabled={!mine}>Restore scenario</button>
        </LabInputs>
        {cur?.tone === 'err' && <p className="tiny muted">The last operation failed: step back (Previous) to continue from an earlier state.</p>}
      </fieldset>
      <details className="m13-src">
        <summary className="small">Kernel source of these helpers (Linux 7.0, not runnable here)</summary>
        <p className="tiny muted">{SRC_NOTE}</p>
        <pre className="code m13-pre">{SKB_HELPERS}</pre>
      </details>
    </LabFrame>
  );
}
