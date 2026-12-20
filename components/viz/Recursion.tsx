'use client';
// Recursion and history views, built from the run's snapshots (lib/viz/calls.ts):
//  - CallStackTower: the frames on the stack now, newest on top, each with its own copy of the parameters;
//    the frame that just returned is shown leaving with its value, and the output appears beside it.
//  - RecursionTree: every call made so far as a tree; finished calls show their return value.
//  - ValueHistory: how each variable of the current function changed over the steps so far.
import React from 'react';
import Diagram, { useAnchor, type Link } from './Diagram';
import type { Snapshot } from '@/lib/cinterp/types';
import type { CallNode, CallTree } from '@/lib/viz/calls';

// "n = 3, from = 65 'A'" → "3, 'A'": a char argument is shown as the character, not its code
const argVals = (args: string) => args.split(/,\s*(?=\w+ = )/).map(a => a.split(' = ')[1] ?? a).filter(Boolean)
  .map(v => v.match(/^-?\d+ ('.*')$/)?.[1] ?? v).join(', ');
const label = (n: CallNode) => `${n.func}(${argVals(n.args)})`;

/** a recursive call that made no recursive call of its own: where the recursion stops */
const isBase = (full: CallTree, n: CallNode | undefined) =>
  !!n && full.recursive.has(n.func) && n.end !== undefined && !n.children.some(c => full.nodes[c].func === n.func);

export function CallStackTower({ snaps, idx, now, full, stepKey, beginner }: {
  snaps: Snapshot[]; idx: number; now: CallTree; full: CallTree; stepKey: string | number; beginner: boolean;
}) {
  const cur = snaps[idx];
  const prev = idx > 0 ? snaps[idx - 1] : undefined;
  const live = now.nodes.filter(n => n.end === undefined).sort((a, b) => b.depth - a.depth);   // newest first
  const left = now.nodes.filter(n => n.end === idx);                                              // removed by this step
  const gone = left.sort((a, b) => b.depth - a.depth)[0];
  const deeper = prev ? cur.frames.length > prev.frames.length : true;
  const shallower = prev ? cur.frames.length < prev.frames.length : false;
  const links: Link[] = [];
  for (let k = 0; k < live.length - 1; k++) links.push({ from: `cs-${live[k + 1].id}`, to: `cs-${live[k].id}`, tone: 'fn', faded: k > 0, label: k === 0 ? 'called' : undefined });
  if (gone && live[0]) links.push({ from: `cs-${gone.id}`, to: `cs-${live[0].id}`, tone: 'ok', label: gone.ret !== undefined ? `returns ${gone.ret}` : 'returns' });
  const outLines = cur.output.split('\n');
  if (outLines[outLines.length - 1] === '') outLines.pop();
  const newOut = prev ? cur.output.length > prev.output.length : false;
  const depthNow = live.filter(n => full.recursive.has(n.func)).length;
  const describe = `${live.length} frames on the stack: ${live.map(label).join(', then ')}.${gone ? ` ${label(gone)} just returned${gone.ret ? ' ' + gone.ret : ''} and its frame was removed.` : ''}`;
  return (
    <>
      <p className={`vz-phase ${shallower ? 'up' : deeper ? 'down' : ''}`}>
        {shallower ? <>↑ <b>Unwinding:</b> the newest call finished first; its caller continues after the call.</>
          : deeper ? <>↓ <b>Going deeper:</b> a new call gets its own frame on top; the caller waits.</>
          : <>Running inside <b>{live[0] ? label(live[0]) : cur.func + '()'}</b>.</>}
        {depthNow > 1 && <span className="faint"> Recursion depth {depthNow}.</span>}
      </p>
      <Diagram links={links} label="Call stack" describe={describe} fitKey={`${stepKey}-stack`} minHeight={beginner ? 300 : 260}>
        <StackBody live={live} gone={gone} full={full} outLines={outLines} newOut={newOut} cur={cur} />
      </Diagram>
    </>
  );
}

function StackBody({ live, gone, full, outLines, newOut, cur }: {
  live: CallNode[]; gone?: CallNode; full: CallTree; outLines: string[]; newOut: boolean; cur: Snapshot;
}) {
  const anchor = useAnchor();
  const frameOf = (n: CallNode) => cur.frames[n.depth];
  return (
    <div className="cs-wrap">
      <div className="cs-stack" role="list" aria-label="Stack frames, newest first">
        <div className="cs-top-label faint">top of the stack (newest)</div>
        {gone && (
          <div className="cs-frame gone" ref={anchor(`cs-${gone.id}`)} role="listitem">
            <div className="cs-head"><b>{label(gone)}</b><span className="vz-badge err">frame removed</span></div>
            <div className="cs-row">{gone.ret !== undefined ? <>returned <b className="vz-val">{gone.ret}</b></> : 'finished'}{isBase(full, full.nodes[gone.id]) && <span className="vz-badge ok">base case</span>}</div>
          </div>
        )}
        {live.map((n, k) => {
          const f = frameOf(n);
          const base = isBase(full, full.nodes[n.id]);
          const waitLine = k > 0 ? live[k - 1] && cur.frames[live[k - 1].depth]?.callLine : null;
          return (
            <div key={n.id} className={`cs-frame ${k === 0 ? 'active' : ''} ${full.recursive.has(n.func) ? 'rec' : ''}`} ref={anchor(`cs-${n.id}`)} role="listitem"
              aria-current={k === 0 ? 'step' : undefined}>
              <div className="cs-head">
                <b>{label(n)}</b>
                {k === 0 ? <span className="vz-badge new">running</span> : <span className="faint tiny">waiting{waitLine ? ` at line ${waitLine}` : ''}</span>}
                {base && <span className="vz-badge ok">base case</span>}
              </div>
              {f && f.vars.length > 0 && (
                <div className="cs-vars">
                  {f.vars.map(v => <span key={v.name} className={`cs-var ${cur.changed.includes(v.addr) ? 'chg' : ''}`}><span className="vz-k">{v.name}</span><b>{v.initialized ? v.display : '?'}</b></span>)}
                </div>
              )}
              {full.recursive.has(n.func) && <div className="tiny faint">own copy of {f?.vars.filter(v => v.kind === 'param').map(v => v.name).join(', ') || 'its variables'} · depth {n.depth}</div>}
            </div>
          );
        })}
        <div className="cs-top-label faint">bottom (oldest)</div>
      </div>
      <div className="cs-out" aria-label="Output so far">
        <div className="vz-frame-head">output so far</div>
        {outLines.length ? outLines.map((l, i) => <code key={i} className={newOut && i === outLines.length - 1 ? 'new' : ''}>{l || ' '}</code>) : <span className="faint tiny">nothing printed yet</span>}
      </div>
    </div>
  );
}

const MAX_TREE = 150;

export function RecursionTree({ now, full, idx, stepKey }: { now: CallTree; full: CallTree; idx: number; stepKey: string | number }) {
  const rec = (n: CallNode) => full.recursive.has(n.func);
  const roots = now.nodes.filter(n => rec(n) && (n.parent === null || !rec(now.nodes[n.parent]) || now.nodes[n.parent].func !== n.func));
  const shown = now.nodes.filter(n => rec(n));
  if (!roots.length) return <p className="empty">No recursive call has been made yet. Step on: the tree grows with each call.</p>;
  if (shown.length > MAX_TREE) return <p className="empty">{shown.length} calls so far: too many to draw. Use the Call stack view, or try a smaller input.</p>;
  const activeId = now.nodes.filter(n => n.end === undefined).sort((a, b) => b.depth - a.depth)[0]?.id;
  const links: Link[] = [];
  for (const n of shown) {
    if (n.parent === null || !rec(now.nodes[n.parent]) || roots.includes(n)) continue;
    if (n.end !== undefined) links.push({ from: `rt-${n.id}`, to: `rt-${n.parent}`, tone: 'ok', faded: n.end < idx, label: n.ret !== undefined ? `↑ ${n.ret}` : undefined });
    else links.push({ from: `rt-${n.parent}`, to: `rt-${n.id}`, tone: 'fn', label: n.id === activeId ? 'calls' : undefined });
  }
  const done = shown.filter(n => n.end !== undefined).length;
  const describe = `${shown.length} calls so far, ${done} finished. ${roots.map(r => label(r)).join(', ')} at the top.`;
  return (
    <>
      <p className="vz-phase">Each box is one call. <span className="faint">Blue: running now · amber: waiting for its calls · green: finished, with the value it returned.</span></p>
      <Diagram links={links} label="Recursion tree" describe={describe} fitKey={`${stepKey}-tree`} minHeight={280}>
        <TreeBody roots={roots} now={now} full={full} activeId={activeId} idx={idx} />
      </Diagram>
    </>
  );
}

function TreeBody({ roots, now, full, activeId, idx }: { roots: CallNode[]; now: CallTree; full: CallTree; activeId?: number; idx: number }) {
  const anchor = useAnchor();
  const sub = (n: CallNode): React.ReactNode => {
    const kids = n.children.map(c => now.nodes[c]).filter(c => c.func === n.func);
    const state = n.id === activeId ? 'active' : n.end === undefined ? 'waiting' : 'done';
    return (
      <div className="rt-sub" key={n.id}>
        <div className={`rt-node ${state} ${n.end === idx ? 'just' : ''}`} ref={anchor(`rt-${n.id}`)} aria-current={state === 'active' ? 'step' : undefined}>
          <b>{label(n)}</b>
          {state === 'done' ? <span className="rt-ret">{n.ret !== undefined ? `= ${n.ret}` : 'done'}</span> : <span className="tiny faint">{state === 'active' ? 'running' : 'waiting'}</span>}
          {isBase(full, full.nodes[n.id]) && <span className="tiny rt-base">base case</span>}
        </div>
        {kids.length > 0 && <div className="rt-kids">{kids.map(sub)}</div>}
      </div>
    );
  };
  return <div className="rt-forest">{roots.map(sub)}</div>;
}

/** each variable of the current function (and the globals), as the sequence of values it has held */
export function ValueHistory({ snaps, idx, stepKey }: { snaps: Snapshot[]; idx: number; stepKey: string | number }) {
  const cur = snaps[idx];
  const top = cur.frames[cur.frames.length - 1];
  const scalars = [...(top?.vars ?? []).map(v => ({ v, frameId: top.id })), ...cur.globals.filter(g => g.kind !== 'literal').map(v => ({ v, frameId: -1 }))]
    .filter(({ v }) => !v.elements && !v.fields && v.type !== 'heap bytes');
  const rows = scalars.map(({ v, frameId }) => {
    const seq: { val: string; step: number }[] = [];
    for (let i = 0; i <= idx; i++) {
      const s = snaps[i];
      const fv = frameId === -1 ? s.globals.find(g => g.name === v.name) : s.frames.find(f => f.id === frameId)?.vars.find(x => x.name === v.name);
      if (!fv || !fv.initialized) continue;
      if (seq[seq.length - 1]?.val !== fv.display) seq.push({ val: fv.display, step: i });
    }
    return { v, seq };
  }).filter(r => r.seq.length);
  if (!rows.length) return <p className="empty">No variable has a value yet in {cur.func}().</p>;
  return (
    <Diagram links={[]} label="Value history" fitKey={`${stepKey}-hist`} minHeight={160}
      describe={rows.map(r => `${r.v.name}: ${r.seq.map(x => x.val).join(', ')}`).join('. ')}>
      <div className="vh-rows">
        <div className="vz-frame-head">{cur.func}(){cur.globals.some(g => g.kind !== 'literal') ? ' and globals' : ''}: every value each variable has held, oldest first</div>
        {rows.map(({ v, seq }) => (
          <div className="vh-row" key={v.name}>
            <span className={`vh-name ${v.isPointer ? 'ptr' : ''}`}>{v.name}</span>
            <div className="vh-seq">
              {seq.slice(-24).map((x, i, arr) => (
                <React.Fragment key={x.step}>
                  {i > 0 && <span className="vh-arrow" aria-hidden>→</span>}
                  <span className={`vh-val ${i === arr.length - 1 ? 'now' : ''} ${x.step === idx ? 'just' : ''}`} title={`from step ${x.step}`}>{v.isPointer ? x.val.split(' ')[0] : x.val}</span>
                </React.Fragment>
              ))}
              {seq.length > 24 && <span className="faint tiny">(last 24 of {seq.length})</span>}
            </div>
          </div>
        ))}
      </div>
    </Diagram>
  );
}
