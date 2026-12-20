// The call history of a run, rebuilt from the snapshots' frame stacks: one node per function call (a stack
// frame's lifetime), with its arguments, its parent call, and its return value when the trace records it.
// Used by the recursion views: the call-stack tower and the recursion tree.
import type { Snapshot } from '../cinterp/types';

export interface CallNode {
  id: number;
  func: string;
  args: string;
  depth: number;
  parent: number | null;
  children: number[];
  /** the step at which the frame appeared / was removed */
  start: number;
  end?: number;
  /** the returned value, when the trace shows it (Simulated always; Real for `return name;` / literals) */
  ret?: string;
}

export interface CallTree {
  nodes: CallNode[];
  /** functions that call themselves, directly or through others */
  recursive: Set<string>;
  /** a recursive function that makes two or more recursive calls from one call (fib, tree walks) */
  branching: boolean;
}

/** the call tree up to and including step `upto` (all steps when omitted) */
export function callTree(snaps: Snapshot[], upto = snaps.length - 1, lines: string[] = []): CallTree {
  const nodes: CallNode[] = [];
  const active: number[] = [];          // node per stack depth
  const activeFid: number[] = [];       // the frame id that node was created for
  let pendingRet: { node: number; value: string } | null = null;
  for (let i = 0; i <= upto && i < snaps.length; i++) {
    const s = snaps[i];
    const frames = s.frames;
    // the first depth whose frame differs: everything at or above it has returned. Real mode identifies a frame
    // by its address, which the next call at the same depth reuses, and gdb can step from one call's closing
    // brace straight into the next call (for (…) root = insert(root, k);): a top frame that has just passed its
    // function's closing `}` and is still there is a new call.
    const prev = snaps[i - 1];
    const reentered = !!s.real && !!prev && prev.frames.length === frames.length && /^\}/.test(lines[prev.line - 1] ?? '');
    let d = 0;
    while (d < active.length && d < frames.length && activeFid[d] === frames[d].id && !(reentered && d === frames.length - 1)) d++;
    for (let k = active.length - 1; k >= d; k--) {
      const n = nodes[active[k]];
      n.end = i;
      if (pendingRet?.node === n.id) n.ret = pendingRet.value;
      else if (n.ret === undefined && s.kind === 'returned') {
        const m = s.explanation.match(/^\w+\(\) returned (\S+?) to/);
        if (m && k === active.length - 1) n.ret = m[1];
      }
      if (n.ret === undefined && s.real) n.ret = realReturn(snaps, i, k, lines);
    }
    active.length = d; activeFid.length = d;
    for (let k = d; k < frames.length; k++) {
      const f = frames[k];
      const parent = k > 0 ? active[k - 1] : null;
      const n: CallNode = { id: nodes.length, func: baseName(f.func), args: f.args, depth: k, parent, children: [], start: i };
      nodes.push(n);
      if (parent !== null) nodes[parent].children.push(n.id);
      active.push(n.id); activeFid.push(f.id);
    }
    pendingRet = null;
    if (s.kind === 'return' && active.length) {
      const m = s.explanation.match(/→ (\S+?):/);
      if (m) pendingRet = { node: active[active.length - 1], value: m[1] };
    }
  }
  const recursive = new Set<string>();
  const anc = (n: CallNode): CallNode[] => { const out: CallNode[] = []; let p = n.parent; while (p !== null) { out.push(nodes[p]); p = nodes[p].parent; } return out; };
  for (const n of nodes) if (anc(n).some(a => a.func === n.func)) recursive.add(n.func);
  const branching = nodes.some(n => recursive.has(n.func) && n.children.filter(c => nodes[c].func === n.func).length >= 2);
  return { nodes, recursive, branching };
}

function baseName(func: string) { return func.replace(/ \[.*\]$/, ''); }

/** in Real mode the returned value is the variable or literal named by the last `return` line the call ran
 *  (gdb then stops on the closing brace, so look back a few steps at the same depth) */
function realReturn(snaps: Snapshot[], i: number, depth: number, lines: string[]): string | undefined {
  for (let j = i - 1; j >= Math.max(0, i - 4); j--) {
    const last = snaps[j];
    if (last.frames.length !== depth + 1) break;
    const src = (lines[last.line - 1] ?? '').replace(/\/\/.*$/, '').trim();
    const m = src.match(/^return\s+(\w+)\s*;/);
    if (!m) continue;
    if (/^-?\d+$/.test(m[1])) return m[1];
    return last.frames[depth]?.vars.find(v => v.name === m[1])?.display;
  }
  return undefined;
}
