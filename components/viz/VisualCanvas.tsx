'use client';
// Visual Execution: the diagram for the operation the current step performed, chosen automatically from the
// scene (lib/viz/scene.ts). Pointer steps show connected objects, arithmetic shows the expression tree,
// conditions show the branch taken, calls show the new frame, and so on. The explanation sits below the
// diagram. All values come from the execution snapshots.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Diagram, { useAnchor, type Link } from './Diagram';
import { ObjectNode, hex } from './nodes';
import { columns, type Scene, type SceneObj } from '@/lib/viz/scene';
import type { Node as ExprNode } from '@/lib/expr-steps';
import Icon from '@/components/ui/Icon';
import type { Snapshot } from '@/lib/cinterp/types';
import { callTree } from '@/lib/viz/calls';
import { CallStackTower, RecursionTree, ValueHistory } from './Recursion';
import CalcView, { calcWorthy } from './Calc';
import { FormatDiagram } from './Format';

export type VizView = 'auto' | 'pointers' | 'objects' | 'calc' | 'format' | 'expression' | 'stack' | 'tree' | 'history';

const VIEW_LABEL: Record<VizView, string> = {
  auto: 'Automatic', objects: 'Objects', calc: 'Calculation', format: 'printf / scanf', expression: 'Expression', stack: 'Call stack', tree: 'Recursion tree', history: 'History', pointers: 'All pointers',
};

const OP_ICON: Record<string, string> = {
  declare: '＋', arith: '∑', assign: '=', 'ptr-declare': '→', 'ptr-assign': '↪', 'deref-read': '*', 'deref-write': '*', array: '[ ]', string: '" "',
  invalid: '⚠', call: 'ƒ', return: '↩', returned: '↩', branch: '?', loop: '⟳', malloc: '▣', free: '▢', output: '›_', start: '▶', end: '■', error: '!', other: '•',
};

/** every pointer in scope and what it points to (the Memory → Pointer diagram view) */
export function PointerMap({ scene, beginner, stepKey }: { scene: Scene; beginner: boolean; stepKey: string | number }) {
  const [sel, setSel] = useState<string | null>(null);
  if (!scene.objects.some(o => o.v.isPointer)) return <p className="empty">No pointer variable exists at this step.</p>;
  return <ObjectsDiagram scene={scene} beginner={beginner} sel={sel} setSel={setSel} stepKey={stepKey} all frameNames />;
}

export default function VisualCanvas({ scene, pointers, beginner, next, onNext, stepKey, frameNames = true, trace }: {
  scene: Scene | null;
  /** the same step with every pointer in scope, for the "All pointers" view */
  pointers?: Scene | null;
  beginner: boolean;
  /** the scene of the following step (for "predict the next change") */
  next?: Scene | null;
  onNext?: () => void;
  /** identifies the step, so the view fits again when it changes */
  stepKey: string | number;
  frameNames?: boolean;
  /** the whole run and the current step: for the call stack, recursion tree and history views */
  trace?: { snaps: Snapshot[]; idx: number; lines: string[] };
}) {
  const [sel, setSel] = useState<string | null>(null);
  const [view, setView] = useState<VizView>('auto');
  const snaps = trace?.snaps; const tIdx = trace?.idx ?? 0; const tLines = trace?.lines;
  const full = useMemo(() => snaps ? callTree(snaps, undefined, tLines) : null, [snaps, tLines]);
  const now = useMemo(() => snaps ? callTree(snaps, tIdx, tLines) : null, [snaps, tIdx, tLines]);
  const [predict, setPredict] = useState(false);
  useEffect(() => { setSel(null); }, [stepKey]);
  if (!scene) return <p className="empty">Run the program to see each step as a diagram.</p>;
  const cur = trace?.snaps[trace.idx];
  // the simulator records every subexpression: when it did, its calculation view replaces the source-based one
  const hasCalc = !!cur?.evals?.length;
  const hasExpr = !!scene.expr && !hasCalc;
  const recursive = !!full && full.recursive.size > 0;
  const hasCalls = !!full && full.nodes.some(n => n.depth > 0);
  // inside a recursive function (or just back from one) the stack or the tree explains the step best
  const inRec = recursive && !!now && (now.nodes.some(n => n.end === undefined && full!.recursive.has(n.func))
    || now.nodes.some(n => n.end === tIdx && full!.recursive.has(n.func)));
  const hasFmt = !!cur?.fmt?.length;
  const available: VizView[] = ['auto', 'objects', ...(hasCalc ? ['calc' as const] : []), ...(hasFmt ? ['format' as const] : []), ...(hasExpr ? ['expression' as const] : []), ...(hasCalls ? ['stack' as const] : []),
    ...(recursive ? ['tree' as const] : []), ...(trace ? ['history' as const] : []), 'pointers'];
  const autoView: VizView = inRec ? (full!.branching ? 'tree' : 'stack')
    // an index that moved (j++, lo = mid + 1): show it moving along the array
    : scene.objects.some(o => o.markers?.some(m => m.changed)) ? 'objects'
    // a write or read through a pointer is explained best by the arrows; its arithmetic is one click away
    // a printf/scanf-family call is the step's main event: how the format turned arguments into text (or
    // text into values); arithmetic in its arguments stays one click away in Calculation
    : hasFmt ? 'format'
    : calcWorthy(cur) && !['deref-write', 'deref-read', 'ptr-assign', 'ptr-declare', 'malloc', 'free'].includes(scene.op) ? 'calc'
    : scene.op === 'loop' && trace ? 'history'
    : hasExpr && scene.op !== 'deref-write' ? 'expression' : 'objects';
  const effective: VizView = view === 'auto' || !available.includes(view) ? autoView : view;

  return (
    <div className="vz-canvas" data-op={scene.op}>
      <div className="vz-op">
        <span className={`vz-op-icon op-${scene.op}`} aria-hidden>{OP_ICON[scene.op]}</span>
        <div className="vz-op-text">
          <b>{scene.title}</b>
          {scene.src && <code className="vz-src">{scene.line ? `line ${scene.line}: ` : ''}{scene.src}</code>}
        </div>
        <div className="seg sm vz-views" role="group" aria-label="Diagram">
          {available.map(v => (
            <button key={v} className={view === v ? 'on' : ''} aria-pressed={view === v} onClick={() => setView(v)}
              data-tip={v === 'auto' ? `Chosen for this step: ${VIEW_LABEL[autoView]}` : undefined}>
              {VIEW_LABEL[v]}
            </button>
          ))}
        </div>
      </div>

      {effective === 'stack' && trace && now && full ? <CallStackTower snaps={trace.snaps} idx={trace.idx} now={now} full={full} stepKey={stepKey} beginner={beginner} />
        : effective === 'tree' && trace && now && full ? <RecursionTree now={now} full={full} idx={trace.idx} stepKey={stepKey} />
        : effective === 'history' && trace ? <ValueHistory snaps={trace.snaps} idx={trace.idx} stepKey={stepKey} />
        : effective === 'calc' && cur ? <CalcView snap={cur} stepKey={stepKey} />
        : effective === 'format' && cur?.fmt ? <div className="calc">{cur.fmt.map((f, i) => <FormatDiagram key={`${stepKey}-${i}`} view={f} />)}</div>
        : <OpDiagram scene={effective === 'pointers' && pointers ? pointers : scene} view={effective} beginner={beginner} sel={sel} setSel={setSel} stepKey={stepKey} frameNames={frameNames} manual={view === 'objects'} />}

      <p className="vz-summary" aria-live="polite">{scene.summary}</p>
      {sel && <Selected scene={scene} k={sel} />}
      <Sequence scene={scene} next={next} beginner={beginner} />
      {onNext && <Predict on={predict} setOn={setPredict} next={next} onNext={onNext} stepKey={stepKey} />}
    </div>
  );
}

/** the diagram for the scene's operation */
function OpDiagram({ scene, view, beginner, sel, setSel, stepKey, frameNames, manual = false }: {
  scene: Scene; view: VizView; beginner: boolean; sel: string | null; setSel: (k: string | null) => void; stepKey: string | number; frameNames: boolean;
  /** the learner picked Objects: show the objects even when the step has its own diagram (call, branch, output) */
  manual?: boolean;
}) {
  const s = scene;
  if (view === 'expression' && s.expr) return <ExprDiagram scene={s} stepKey={stepKey} beginner={beginner} />;
  if (view !== 'pointers' && !manual) {
    if (s.op === 'branch' && s.branch) return <BranchDiagram scene={s} stepKey={stepKey} />;
    if (s.op === 'call' && s.call) return <CallDiagram scene={s} stepKey={stepKey} beginner={beginner} />;
    if ((s.op === 'return' || s.op === 'returned') && s.ret) return <ReturnDiagram scene={s} stepKey={stepKey} />;
    if (s.op === 'output') return <OutputDiagram scene={s} stepKey={stepKey} />;
  }
  return <ObjectsDiagram scene={s} beginner={beginner} sel={sel} setSel={setSel} stepKey={stepKey} all={view === 'pointers'} frameNames={frameNames} />;
}

/** objects in arrow order: pointers on the left, what they point to on the right */
function ObjectsDiagram({ scene, beginner, sel, setSel, stepKey, all, frameNames }: {
  scene: Scene; beginner: boolean; sel: string | null; setSel: (k: string | null) => void; stepKey: string | number; all: boolean; frameNames: boolean;
}) {
  const byKey = new Map(scene.objects.map(o => [o.key, o]));
  const shownScene = all ? { ...scene, objects: scene.objects.filter(o => o.v.isPointer || scene.arrows.some(a => a.to === o.key)) } : scene;
  const cols = columns(shownScene);
  const links: Link[] = [];
  for (const a of scene.arrows) {
    if (!byKey.has(a.from) || !a.to || !byKey.has(a.to)) continue;
    const to = a.toIndex !== undefined && byKey.get(a.to)?.v.elements ? `${a.to}#e${a.toIndex}` : a.to;
    links.push({ from: a.field ? `${a.from}#f${a.field}` : `${a.from}#out`, to, tone: a.dangling === 'freed' ? 'err' : 'ptr', dashed: a.dangling === 'freed', label: a.changed ? 'new target' : undefined });
    if (a.prevTo && byKey.has(a.prevTo) && a.prevTo !== a.to) links.push({ from: `${a.from}#out`, to: a.prevTo, tone: 'ptr', dashed: true, faded: true, label: 'before' });
  }
  const dangling = scene.arrows.filter(a => (!a.to || a.dangling) && !(a.field && a.dangling === 'null'));
  const describe = scene.arrows.map(a => `${byKey.get(a.from)?.v.name} points to ${a.to ? (byKey.get(a.to)?.v.name ?? 'a heap block') + (a.toIndex !== undefined ? `[${a.toIndex}]` : '') : a.dangling === 'null' ? 'nothing (NULL)' : 'memory that is not a known object'}`).join('. ');
  // with index markers the array is the point of the picture: put it first and keep the scalars compact
  const marked = scene.objects.some(o => o.markers?.length);
  const showBits = !all && !marked && (scene.op === 'declare' || scene.op === 'arith');
  const node = (k: string) => {
    const o = byKey.get(k)!;
    return <ObjectNode key={k} o={o} selected={sel === k} onSelect={x => setSel(sel === x ? null : x)} beginner={beginner}
      showBits={showBits && (o.changed || o.isNew) && !o.v.isPointer} highlightIndex={scene.index?.key === k && !scene.index.oob ? scene.index.i : scene.arrows.find(a => a.to === k)?.toIndex}
      outOfBounds={scene.index?.key === k && scene.index.oob ? scene.index.i : undefined}
      frameLabel={frameNames && o.frame ? `${o.frame}()` : o.frame === null && !o.heap && o.v.region !== 'heap' ? 'global' : null} />;
  };
  // a binary tree (or any node type with two or more pointer members): draw it as a tree, root on top
  const shownKeys = new Set(cols.flat());
  const fieldKids = (k: string) => scene.arrows.filter(a => a.from === k && a.field && a.to && shownKeys.has(a.to)).map(a => a.to);
  const treeNodes = [...shownKeys].filter(k => (byKey.get(k)?.v.fields?.filter(f => f.pointsTo !== undefined).length ?? 0) >= 2);
  const isTree = treeNodes.length >= 2 && treeNodes.some(k => fieldKids(k).length > 0);
  if (isTree) {
    const targeted = new Set(treeNodes.flatMap(fieldKids));
    const roots = treeNodes.filter(k => !targeted.has(k));
    const others = [...shownKeys].filter(k => !treeNodes.includes(k));
    const placed = new Set<string>();
    const sub = (k: string): React.ReactNode => {
      if (placed.has(k)) return null;
      placed.add(k);
      const kids = fieldKids(k).filter(c => treeNodes.includes(c));
      return (
        <div className="rt-sub" key={k}>
          {node(k)}
          {kids.length > 0 && <div className="rt-kids">{kids.map(sub)}</div>}
        </div>
      );
    };
    return (
      <Diagram links={links} label={`Tree: ${scene.title}`} describe={describe} fitKey={`${stepKey}-${all}-tree`} minHeight={320}>
        <div className="vz-cols">
          {others.length > 0 && <div className="vz-col">{others.map(node)}</div>}
          <div className="rt-forest">{(roots.length ? roots : treeNodes.slice(0, 1)).map(sub)}</div>
        </div>
      </Diagram>
    );
  }
  if (!cols.length) return <p className="empty">{scene.op === 'start' ? 'Nothing is in memory yet: the program has not entered main().' : scene.op === 'end' ? 'The program has finished; its stack frames are gone.' : 'This step did not create, change or name any object.'}</p>;
  return (
    <>
      <Diagram links={links} label={`Diagram: ${scene.title}`} describe={describe} fitKey={`${stepKey}-${all}`} minHeight={beginner ? 260 : 220}>
        {links.length === 0 && cols.flat().length > 1 ? (
          // nothing points anywhere: lay the objects out in rows (arrays last, on their own line), not one tall column
          <div className="vz-flow">
            {cols.flat().sort((a, b) => (Number(!!byKey.get(a)?.v.elements) - Number(!!byKey.get(b)?.v.elements)) * (marked ? -1 : 1)).map(node)}
          </div>
        ) : <div className="vz-cols">
          {cols.map((c, i) => (
            <div className="vz-col" key={i}>
              {c.map(k => {
                const o = byKey.get(k)!;
                return <ObjectNode key={k} o={o} selected={sel === k} onSelect={x => setSel(sel === x ? null : x)} beginner={beginner}
                  showBits={showBits && (o.changed || o.isNew) && !o.v.isPointer} highlightIndex={scene.index?.key === k && !scene.index.oob ? scene.index.i : scene.arrows.find(a => a.to === k)?.toIndex}
                  outOfBounds={scene.index?.key === k && scene.index.oob ? scene.index.i : undefined}
                  frameLabel={frameNames && o.frame ? `${o.frame}()` : o.frame === null && !o.heap && o.v.region !== 'heap' ? 'global' : null} />;
              })}
            </div>
          ))}
        </div>}
      </Diagram>
      {dangling.length > 0 && (
        <ul className="vz-notes">
          {dangling.map(a => (
            <li key={a.from + (a.field ?? '')} className={a.dangling === 'null' || (scene.real && a.dangling === 'unknown') ? '' : 'err'}>
              <b>{byKey.get(a.from)?.v.name}{a.field ? `.${a.field}` : ''}</b> {a.dangling === 'null' ? 'is NULL: it points to no object, so *' + byKey.get(a.from)?.v.name + ' would be invalid.'
                : a.dangling === 'freed' ? 'still holds the address of a block that was released by free(): it is a dangling pointer; using it is undefined behaviour.'
                : scene.real ? `holds ${byKey.get(a.from)?.v.display}: ${byKey.get(a.from)?.v.pointsToDesc ?? 'memory'} that is not one of the variables traced here (for example a string literal or memory inside the C library).`
                : `holds ${a.field ? byKey.get(a.from)?.v.fields?.find(f => f.name === a.field)?.display : byKey.get(a.from)?.v.display}, which is not the address of any object shown in this step${a.field && byKey.get(a.from)?.v.region === 'heap' ? ' (if this member has not been given a value yet, it holds leftover bytes: malloc does not clear memory)' : ''}.`}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** expression tree with educational micro-steps: Previous, Next, Play, Pause, Reset and speed */
function ExprDiagram({ scene, stepKey, beginner }: { scene: Scene; stepKey: string | number; beginner: boolean }) {
  const e = scene.expr!;
  const n = e.steps.length;
  const [m, setM] = useState(n);
  const [playing, setPlaying] = useState(false);
  const [ms, setMs] = useState(900);
  useEffect(() => { setM(beginner ? 0 : n); setPlaying(beginner); }, [stepKey, n, beginner]);
  useEffect(() => {
    if (!playing) return;
    if (m >= n) { setPlaying(false); return; }
    const t = setTimeout(() => setM(x => x + 1), ms);
    return () => clearTimeout(t);
  }, [playing, m, n, ms]);
  // step numbers in the same order the explainer evaluates (left operand, right operand, operator)
  const order = useMemo(() => {
    primeValues(e.tree, e.steps);
    const map = new Map<ExprNode, number>(); let i = 0;
    const walk = (x: ExprNode) => {
      if (x.k === 'var') map.set(x, i++);
      else if (x.k === 'neg') { walk(x.e); map.set(x, i++); }
      else if (x.k === 'bin') { walk(x.l); walk(x.r); map.set(x, i++); }
    };
    walk(e.tree); return map;
  }, [e]);
  const target = scene.objects.find(o => o.v.name === e.target && o.changed);
  const links: Link[] = m >= n ? [{ from: 'expr-root', to: target ? target.key : 'expr-target', tone: 'ok', label: 'store' }] : [];
  return (
    <>
      <Diagram links={links} label={`Expression tree for ${scene.src}`} fitKey={`${stepKey}-expr`} minHeight={240}
        describe={e.steps.map(s => s.text + (s.value !== undefined ? ` gives ${s.value}` : '')).join('. ')}>
        <div className="vz-expr">
          <ExprBox x={e.tree} order={order} m={m} root />
          <div className="vz-col">
            {target ? <ObjectNode o={target} beginner frameLabel={null} /> : <TargetStub name={e.target} />}
          </div>
        </div>
      </Diagram>
      <div className="vz-micro" role="group" aria-label="Micro-steps of this expression">
        <button className="icon-btn" onClick={() => { setPlaying(false); setM(0); }} aria-label="Reset micro-steps" data-tip="Reset"><Icon name="restart" size={14} /></button>
        <button className="icon-btn" onClick={() => { setPlaying(false); setM(x => Math.max(0, x - 1)); }} disabled={m === 0} aria-label="Previous micro-step"><Icon name="stepBack" size={14} /></button>
        <button className="icon-btn" onClick={() => setPlaying(p => !p)} aria-label={playing ? 'Pause' : 'Play micro-steps'}><Icon name={playing ? 'pause' : 'play'} size={14} /></button>
        <button className="icon-btn" onClick={() => { setPlaying(false); setM(x => Math.min(n, x + 1)); }} disabled={m >= n} aria-label="Next micro-step"><Icon name="stepFwd" size={14} /></button>
        <label className="vz-speed">speed <input type="range" min={250} max={1800} step={50} value={2050 - ms} onChange={ev => setMs(2050 - Number(ev.target.value))} aria-label="Micro-step speed" /></label>
        <span className="vz-micro-text" aria-live="polite">{m === 0 ? 'Press Next or Play to evaluate the expression one operation at a time.' : `${m}/${n}: ${e.steps[m - 1].text}${e.steps[m - 1].value !== undefined && !e.steps[m - 1].text.startsWith('Store') ? ` → ${e.steps[m - 1].value}` : ''}`}</span>
      </div>
      {e.notes.map(t => <p key={t} className="tiny warn-text">{t}</p>)}
      <p className="tiny faint">Educational micro-steps: how the value is formed, not the machine instructions{scene.real ? ' (Registers / Asm shows those)' : ''}.</p>
    </>
  );
}

function TargetStub({ name }: { name: string }) {
  const anchor = useAnchor();
  return <div className="vz-node mem" ref={anchor('expr-target')}><b>{name}</b></div>;
}

function ExprBox({ x, order, m, root }: { x: ExprNode; order: Map<ExprNode, number>; m: number; root?: boolean }) {
  const anchor = useAnchor();
  const i = order.get(x);
  const done = i !== undefined && i < m;
  const active = i !== undefined && i === m - 1;
  const ref = root ? anchor('expr-root') : undefined;
  if (x.k === 'num') return <div className="vz-xn num" ref={ref}><b>{x.text}</b><span className="vz-k">constant</span></div>;
  if (x.k === 'var') return <div className={`vz-xn var ${done ? 'done' : ''} ${active ? 'active' : ''}`} ref={ref}><span className="vz-k">read {x.name}</span><b>{done ? valueOf(x) : '?'}</b></div>;
  const children = x.k === 'neg' ? [x.e] : [x.l, x.r];
  return (
    <div className={`vz-xt ${done ? 'done' : ''} ${active ? 'active' : ''}`}>
      <div className="vz-xop" ref={ref}><span className="vz-opsym">{x.k === 'neg' ? '−' : x.op}</span><b>{done ? valueOf(x) : '?'}</b></div>
      <div className="vz-xkids">{children.map((c, j) => <ExprBox key={j} x={c} order={order} m={m} />)}</div>
    </div>
  );
}
/** the value a node had when it was evaluated (from the explainer's own arithmetic) */
const VALS = new WeakMap<ExprNode, number>();
function valueOf(x: ExprNode): string {
  return VALS.has(x) ? String(VALS.get(x)) : '';
}
/** record each node's value: the explainer's steps are in the same post-order */
export function primeValues(tree: ExprNode, steps: { value?: number }[]) {
  let i = 0;
  const walk = (x: ExprNode) => {
    if (x.k === 'var') VALS.set(x, steps[i++].value!);
    else if (x.k === 'neg') { walk(x.e); VALS.set(x, steps[i++].value!); }
    else if (x.k === 'bin') { walk(x.l); walk(x.r); VALS.set(x, steps[i++].value!); }
  };
  walk(tree);
}

function BranchDiagram({ scene, stepKey }: { scene: Scene; stepKey: string | number }) {
  const b = scene.branch!;
  const loop = /^(for|while|do)/.test(b.construct);
  const yes = loop ? 'run the loop body' : 'run the if-body';
  const no = loop ? 'leave the loop' : /else/.test(scene.src) ? 'run the else-branch' : 'skip the if-body';
  const reads = scene.summary.match(/Values read: (.*?)\.?$/)?.[1];
  const known = b.value !== null;
  const links: Link[] = known ? [
    { from: 'br-cond', to: 'br-yes', tone: b.value ? 'flow' : 'err', dashed: !b.value, faded: !b.value, label: 'true' },
    { from: 'br-cond', to: 'br-no', tone: b.value ? 'err' : 'flow', dashed: !!b.value, faded: !!b.value, label: 'false' },
  ] : [];
  return (
    <Diagram links={links} label={`Condition ${b.cond}`} fitKey={`${stepKey}-br`} minHeight={230}
      describe={`${b.construct}: ${b.cond} is ${b.value === null ? 'not captured' : b.value ? 'true' : 'false'}; ${b.taken}.`}>
      <BranchBody b={b} yes={yes} no={no} reads={reads} loop={loop} known={known} />
    </Diagram>
  );
}
function BranchBody({ b, yes, no, reads, loop, known }: { b: NonNullable<Scene['branch']>; yes: string; no: string; reads?: string; loop: boolean; known: boolean }) {
  const anchor = useAnchor();
  return (
    <div className="vz-branch">
      <div className="vz-node op" ref={anchor('br-cond')}>
        <div className="vz-head static"><span className="vz-name">{b.construct}</span>{loop && b.iteration && <span className="vz-badge">check #{b.iteration}</span>}</div>
        <code className="vz-cond">{b.cond}</code>
        {reads && <div className="vz-row"><span className="vz-k">values read</span><code>{reads}</code></div>}
        <div className={`vz-result ${b.value === null ? '' : b.value ? 'yes' : 'no'}`}>
          {b.value === null ? 'value not captured' : b.value ? '✓ true (non-zero)' : '✗ false (0)'}
        </div>
      </div>
      {known ? (
        <div className="vz-col">
          <div className={`vz-path ${b.value ? 'taken' : 'not'}`} ref={anchor('br-yes')}>{b.value ? '➜ ' : ''}{yes}{!b.value && <span className="faint"> (not taken)</span>}</div>
          <div className={`vz-path ${!b.value ? 'taken' : 'not'}`} ref={anchor('br-no')}>{!b.value ? '➜ ' : ''}{no}{b.value && <span className="faint"> (not taken)</span>}</div>
        </div>
      ) : <div className="vz-path taken">{b.taken} <span className="faint">(observed by gdb)</span></div>}
    </div>
  );
}

function CallDiagram({ scene, stepKey, beginner }: { scene: Scene; stepKey: string | number; beginner: boolean }) {
  const c = scene.call!;
  const params = scene.objects.filter(o => o.isNew && o.key.startsWith(`${c.calleeKey}:`));
  return (
    <Diagram links={[{ from: 'call-caller', to: 'call-callee', tone: 'fn', label: c.args.length ? 'arguments are copied' : 'call' }]}
      label={`Call of ${c.callee}`} fitKey={`${stepKey}-call`} minHeight={250}
      describe={`${c.caller} calls ${c.callee}${c.args.length ? ' with ' + c.args.map(a => `${a.name} = ${a.value}`).join(', ') : ''}. A new stack frame is created.`}>
      <CallBody c={c} params={params} beginner={beginner} />
    </Diagram>
  );
}
function CallBody({ c, params, beginner }: { c: NonNullable<Scene['call']>; params: SceneObj[]; beginner: boolean }) {
  const anchor = useAnchor();
  return (
    <div className="vz-cols">
      <div className="vz-frame" ref={anchor('call-caller')}>
        <div className="vz-frame-head">{c.caller}{c.caller !== 'the C runtime' ? '()' : ''} <span className="faint">caller, waiting</span></div>
        {c.args.length > 0 && <div className="vz-row"><span className="vz-k">passes</span><code>{c.args.map(a => a.value).join(', ')}</code></div>}
      </div>
      <div className="vz-frame new" ref={anchor('call-callee')}>
        <div className="vz-frame-head">{c.callee}() <span className="vz-badge new">new stack frame</span></div>
        <div className="vz-col">
          {params.length ? params.map(o => <ObjectNode key={o.key} o={o} beginner={beginner} frameLabel={null} />) : <p className="faint tiny">no parameters</p>}
        </div>
      </div>
    </div>
  );
}

function ReturnDiagram({ scene, stepKey }: { scene: Scene; stepKey: string | number }) {
  const r = scene.ret!;
  return (
    <Diagram links={[{ from: 'ret-from', to: 'ret-to', tone: 'fn', label: r.value ? `returns ${r.value}` : 'returns' }]}
      label={`Return from ${r.from}`} fitKey={`${stepKey}-ret`} minHeight={200}
      describe={`${r.from} returns ${r.value} to ${r.to ?? 'its caller'}.`}>
      <ReturnBody r={r} gone={scene.op === 'returned'} />
    </Diagram>
  );
}
function ReturnBody({ r, gone }: { r: NonNullable<Scene['ret']>; gone: boolean }) {
  const anchor = useAnchor();
  return (
    <div className="vz-cols">
      <div className={`vz-frame ${gone ? 'gone' : ''}`} ref={anchor('ret-from')}>
        <div className="vz-frame-head">{r.from}() {gone ? <span className="vz-badge err">frame removed</span> : <span className="faint">finishing</span>}</div>
        <div className="vz-val-row"><span className="vz-k">return value</span><b className="vz-val">{r.value || '—'}</b></div>
        <div className="tiny faint">travels in the RAX register (x86-64)</div>
      </div>
      <div className="vz-frame" ref={anchor('ret-to')}>
        <div className="vz-frame-head">{r.to ? `${r.to}()` : 'the C runtime'} <span className="faint">{gone ? 'continues' : 'receives the value'}</span></div>
        <div className="vz-val-row"><b className="vz-val">{r.value || '—'}</b></div>
      </div>
    </div>
  );
}

function OutputDiagram({ scene, stepKey }: { scene: Scene; stepKey: string | number }) {
  const out = scene.output ?? '';
  const links: Link[] = [{ from: 'o-prog', to: 'o-buf', tone: 'flow', label: 'formats' }, { from: 'o-buf', to: 'o-term', tone: 'flow', label: 'write()' }];
  return (
    <Diagram links={links} label="Output path" fitKey={`${stepKey}-out`} minHeight={170}
      describe={`The program writes ${JSON.stringify(out)} to standard output through the C library buffer and the write system call.`}>
      <OutputBody out={out} real={scene.real} />
    </Diagram>
  );
}
function OutputBody({ out, real }: { out: string; real: boolean }) {
  const anchor = useAnchor();
  return (
    <div className="vz-cols wide">
      <div className="vz-frame" ref={anchor('o-prog')}><div className="vz-frame-head">your program</div><code>printf / puts</code></div>
      <div className="vz-node mem" ref={anchor('o-buf')}><div className="vz-head static"><span className="vz-name">stdout buffer</span><span className="vz-type">C library</span></div>
        <code className="vz-out">{out ? JSON.stringify(out) : '(nothing new)'}</code></div>
      <div className="vz-node op" ref={anchor('o-term')}><div className="vz-head static"><span className="vz-name">terminal</span><span className="vz-type">kernel → tty</span></div>
        <span className="tiny faint">{real ? 'written when the buffer is flushed' : 'line-buffered: written at the newline'}</span></div>
    </div>
  );
}

const OP_LABEL: Record<string, string> = {
  start: 'program start', declare: 'create a variable', arith: 'arithmetic', assign: 'assignment', 'ptr-declare': 'create a pointer (&: take an address)',
  'ptr-assign': 'store a new address in a pointer', 'deref-read': 'read through a pointer (*)', 'deref-write': 'write through a pointer (*)',
  array: 'access an array element', string: 'string (char array)', call: 'function call', return: 'return', returned: 'back in the caller',
  branch: 'evaluate a condition', loop: 'loop update', malloc: 'allocate heap memory', free: 'release heap memory', output: 'output',
  end: 'program end', error: 'run-time error', invalid: 'invalid memory access', other: 'statement',
};

const WHY: Partial<Record<string, string>> = {
  declare: 'A definition reserves bytes for the object in its storage area (the stack for a local) and stores its initial value there.',
  arith: 'The right side is evaluated first; only then is the result converted to the type of the left side and stored.',
  'ptr-declare': 'A pointer is an object of its own: its bytes hold an address. &x is the address of x, so the pointer now refers to x.',
  'ptr-assign': 'Assigning to a pointer changes only the address stored in it. The object it pointed to before is not touched.',
  'deref-write': '*ptr names the object whose address ptr holds, so the store goes to that object; ptr keeps the same address.',
  'deref-read': '*ptr reads the object whose address ptr holds; nothing changes in memory.',
  array: 'a[i] is *(a + i): the address of the first element plus i elements, so exactly one element is accessed.',
  string: 'A string is a char array that ends with a 0 byte (\\0); functions like printf stop at that byte.',
  call: 'Calling a function creates a new stack frame; its parameters are new objects that receive copies of the arguments.',
  return: 'return hands one value back and ends the function; its local objects stop existing.',
  returned: 'The callee’s frame has been removed; execution continues in the caller where the call was made.',
  branch: 'C treats any non-zero value as true and 0 as false; only one path is executed.',
  malloc: 'malloc reserves a block on the heap and returns its address; the block lives until free is called.',
  free: 'free gives the block back to the allocator. The pointer still holds the old address, which must not be used again.',
  invalid: 'C does not check bounds. The access went to memory that belongs to no object (or to a different one): undefined behaviour, which can corrupt other data or crash.',
  error: 'The operation is not allowed on a real machine; the process is stopped by a signal from the kernel.',
  output: 'printf converts the values to text and puts it in the stdout buffer; the C library hands it to the kernel with write().',
};

/** the seven questions of the visual learning sequence, answered from the scene */
function Sequence({ scene, next, beginner }: { scene: Scene; next?: Scene | null; beginner: boolean }) {
  const changed = scene.objects.filter(o => o.changed && o.before && o.before.display !== o.v.display);
  const created = scene.objects.filter(o => o.isNew);
  const reads = scene.summary.match(/Values read: (.*?)(\.|$)/)?.[1];
  const where = scene.objects.filter(o => o.role === 'focus' && !o.heap).slice(0, 3)
    .map(o => `${o.v.name} at ${hex(o.v.addr)} (${o.v.region === 'stack' ? 'stack' : o.v.region})`).join(', ');
  const rows: [string, React.ReactNode][] = [
    ['What the code means', scene.title],
    ['Values involved', reads ?? (scene.objects.filter(o => o.role === 'focus').slice(0, 4).map(o => `${o.v.name} = ${o.v.display}`).join(', ') || '—')],
    ['Where they are stored', where || '—'],
    ['Operation', scene.expr ? scene.expr.steps.filter(s => s.text.startsWith('Compute')).map(s => s.text.replace('Compute ', '')).join(', then ') || OP_LABEL[scene.op] : OP_LABEL[scene.op]],
    ['What changes', changed.length ? changed.map(o => `${o.v.name}: ${o.before!.display} → ${o.v.display}`).join('; ')
      : created.length ? created.map(o => `${o.heap ? 'a heap block' : o.v.name} is created`).join('; ') : 'nothing in memory'],
    ['Why', <span key="w" className="vz-why">{WHY[scene.op] ?? scene.summary}</span>],
    ['What happens next', next ? `${next.title}${next.line ? ` (line ${next.line})` : ''}` : 'the program has finished'],
  ];
  return (
    <details className="vz-seq" open={beginner}>
      <summary>Explanation of this step</summary>
      <dl>{rows.map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>
    </details>
  );
}

/** ask for the next value before revealing it */
function Predict({ on, setOn, next, onNext, stepKey }: { on: boolean; setOn: (b: boolean) => void; next?: Scene | null; onNext: () => void; stepKey: string | number }) {
  const [guess, setGuess] = useState('');
  const [verdict, setVerdict] = useState<null | { ok: boolean; actual: string; name: string }>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { setGuess(''); setVerdict(null); }, [stepKey]);
  const q = next?.objects.find(o => o.changed && o.before && !o.v.isPointer && !o.v.elements && o.before.display !== o.v.display);
  return (
    <div className="vz-predict">
      <label className="check"><input type="checkbox" checked={on} onChange={e => setOn(e.target.checked)} /> Predict the next change before it happens</label>
      {on && next && (q ? (
        <form onSubmit={e => { e.preventDefault(); setVerdict({ ok: guess.trim() === q.v.display, actual: q.v.display, name: q.v.name }); }}>
          <span>After <code>{next.src}</code>, what will <b>{q.v.name}</b> be? <span className="faint">(now {q.before!.display})</span></span>
          {!verdict ? <>
            <input ref={input} value={guess} onChange={e => setGuess(e.target.value)} aria-label={`Predicted value of ${q.v.name}`} size={8} />
            <button className="small primary" type="submit" disabled={!guess.trim()}>Check</button>
          </> : <>
            <span className={verdict.ok ? 'ok-text' : 'err-text'} role="status">{verdict.ok ? `✓ Right: ${verdict.name} becomes ${verdict.actual}.` : `✗ Not quite: ${verdict.name} becomes ${verdict.actual}.`}</span>
            <button className="small" type="button" onClick={onNext}>Show it</button>
          </>}
        </form>
      ) : <span className="faint tiny"> The next step ({next.title.toLowerCase()}) changes no single value to predict. <button className="ghost small" onClick={onNext}>Next step</button></span>)}
    </div>
  );
}

/** a short text summary of the selected node */
function Selected({ scene, k }: { scene: Scene; k: string }) {
  const o = scene.objects.find(x => x.key === k);
  if (!o) return null;
  const v = o.v;
  return (
    <div className="vz-selected" role="status">
      <b>{o.heap ? 'heap block' : v.name}</b> <span className="faint">{v.type}</span> · occupies {hex(v.addr)}–{hex(v.addr + Math.max(1, v.size) - 1)} ({v.size} bytes, both ends inclusive) in the {v.region}
      {v.isPointer && <> · stores {v.display}{v.pointsToDesc ? ` (${v.pointsToDesc})` : ''}</>}
      {v.bytes.length > 0 && <> · bytes, lowest address first: <code>{v.bytes.slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join(' ')}</code></>}
      {o.v.note && <div className="tiny faint">{o.v.note}</div>}
    </div>
  );
}
