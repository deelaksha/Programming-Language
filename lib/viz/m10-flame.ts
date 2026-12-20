// Module 10 flame-graph lab: builds a flame graph from a REAL gprof call graph captured on this machine
// (lib/viz/m10-captures.ts: GPROF_GRAPH). gprof sampled the program counter every 10 ms and counted calls;
// its call graph splits each function's time between callers. Every function in the profiled program has exactly
// one caller, so each stack path below is exact up to sampling error (a flame graph from perf would be built from
// whole sampled stacks instead).

export interface Arc { name: string; self: number; children: number; called: string }
export interface Entry { index: number; name: string; pct: number; self: number; children: number; kids: Arc[]; parents: string[] }

const num = (s: string) => parseFloat(s);

/** Parse gprof's "Call graph" section into one entry per function. */
export function parseCallGraph(text: string): Entry[] {
  const entries: Entry[] = [];
  let pending: string[] = [];
  let cur: Entry | null = null;
  for (const l of text.split('\n')) {
    if (/^-{5,}/.test(l)) { cur = null; pending = []; continue; }
    const prim = /^\[(\d+)\]\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(?:\d+(?:\+\d+)?\s+)?(\S+) \[\d+\]$/.exec(l);
    if (prim) {
      cur = { index: +prim[1], pct: num(prim[2]), self: num(prim[3]), children: num(prim[4]), name: prim[5], kids: [], parents: pending };
      entries.push(cur);
      continue;
    }
    if (/<spontaneous>/.test(l)) { pending = ['<spontaneous>']; continue; }
    const arc = /^\s+([\d.]+)\s+([\d.]+)\s+(\d+\/\d+)\s+(\S+) \[\d+\]$/.exec(l);
    if (arc) {
      if (cur) cur.kids.push({ self: num(arc[1]), children: num(arc[2]), called: arc[3], name: arc[4] });
      else pending = [...pending, arc[4]];
    }
  }
  return entries;
}

export interface FNode { name: string; total: number; self: number; depth: number; x: number; w: number; path: string[]; calls: string; children: FNode[] }

/** Build the flame tree from the root (the function called "spontaneously": main). Widths are fractions of the root's time. */
export function buildFlame(entries: Entry[]): FNode {
  const by = Object.fromEntries(entries.map(e => [e.name, e]));
  const rootE = entries.find(e => e.parents.includes('<spontaneous>')) ?? entries[0];
  const rootT = rootE.self + rootE.children;
  const make = (name: string, total: number, self: number, depth: number, x: number, path: string[], calls: string): FNode => {
    const e = by[name];
    const eTotal = e ? e.self + e.children : total;
    const scale = eTotal > 0 ? total / eTotal : 0;              // share of this function's time that came through this caller
    const node: FNode = { name, total, self, depth, x, w: rootT ? total / rootT : 0, path: [...path, name], calls, children: [] };
    let cx = x;
    for (const k of e?.kids ?? []) {
      if (path.includes(k.name) || k.name === name) continue;    // ignore recursion
      const t = (k.self + k.children) * (scale || 1);
      const child = make(k.name, t, k.self * (scale || 1), depth + 1, cx, node.path, k.called);
      node.children.push(child);
      cx += child.w;
    }
    return node;
  };
  return make(rootE.name, rootT, rootE.self, 0, 0, [], '');
}

export function flatten(n: FNode): FNode[] { return [n, ...n.children.flatMap(flatten)]; }

export interface FlatRow { pct: number; cum: number; self: number; calls?: number; name: string }
export function parseFlat(text: string): FlatRow[] {
  const rows: FlatRow[] = [];
  for (const l of text.split('\n')) {
    const m = /^\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+(?:(\d+)\s+[\d.]+\s+[\d.]+\s+)?(\w+)$/.exec(l);
    if (m) rows.push({ pct: num(m[1]), cum: num(m[2]), self: num(m[3]), calls: m[4] ? +m[4] : undefined, name: m[5] });
  }
  return rows;
}

/** gprof's sampling period ("Each sample counts as 0.01 seconds"). */
export const SAMPLE_S = 0.01;
export const samples = (sec: number) => Math.round(sec / SAMPLE_S);

/** Plain-language reading of one box of the flame graph. */
export function explainNode(n: FNode, root: FNode): string {
  const pct = (x: number) => `${Math.round(x / root.total * 100)}%`;
  const t = samples(n.total), s = samples(n.self);
  const caller = n.path.length > 1 ? n.path[n.path.length - 2] : null;
  let txt = `${n.name}: ${t} of ${samples(root.total)} samples (${pct(n.total)} of the profiled time) are charged to ${n.name} and the functions it calls` + (caller ? `, on calls from ${caller}.` : '. It is the root: every sample is inside it.');
  if (n.children.length === 0) txt += t ? ` It calls nothing that was sampled, so all of its width is self time: the work is in its own loop. To speed it up, change this function.` : ` No sample landed in it: its total run time was too short for 10 ms sampling to catch (it still appears because -pg counted its call).`;
  else if (s === 0) txt += ` Its self time is 0: it only calls other functions (${n.children.map(c => c.name).join(', ')}), so look at the boxes on top of it.`;
  else txt += ` ${s} samples are self time (the bare part of the box, not covered by the boxes above it); the rest is spent in ${n.children.map(c => c.name).join(', ')}.`;
  if (n.calls && /\d+\/\d+/.test(n.calls) && +n.calls.split('/')[0] > 1) txt += ` gprof counted ${Number(n.calls.split('/')[0]).toLocaleString('en-US')} calls.`;
  return txt;
}
