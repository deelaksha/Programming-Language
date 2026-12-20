// Longest-prefix-match routing table as a binary trie (one bit per level), IPv4.
// Lookup walks the address bits from the most significant, remembering the last node that holds a route.
import { DsStep, Rec, deep } from '../ds/oplab';

export interface TNode { kids: [number | null, number | null]; route: number | null }   // route: index into routes
export interface Route { net: number; len: number; nh: string }
export interface LpmS {
  nodes: TNode[]; routes: Route[];
  addr: number | null; depth: number;      // lookup progress: bits consumed so far
  best: number | null;                     // route index of the best match so far
  seen: number[];                          // route indexes met on the path
}
export type LpmOp = { kind: 'add'; cidr: string; nh: string } | { kind: 'lookup'; ip: string };

export const ipStr = (a: number) => [24, 16, 8, 0].map(s => (a >>> s) & 255).join('.');
export function parseIp(t: string): number | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(t.trim());
  if (!m) return null;
  const o = m.slice(1).map(Number);
  if (o.some(x => x > 255)) return null;
  return ((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0;
}
export const mask = (len: number) => (len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0);
export const bit = (a: number, i: number) => (a >>> (31 - i)) & 1;      // i = 0 is the most significant bit
export const routeStr = (r: Route) => `${ipStr(r.net)}/${r.len}`;

export const newLpm = (routes: [string, string][] = []): LpmS => {
  let s: LpmS = { nodes: [{ kids: [null, null], route: null }], routes: [], addr: null, depth: 0, best: null, seen: [] };
  for (const [c, nh] of routes) { const st = traceLpm(s, { kind: 'add', cidr: c, nh }); s = st[st.length - 1].s; }
  return { ...s, addr: null, depth: 0, best: null, seen: [] };
};

/** Reference answer by linear scan: the matching route with the longest prefix. */
export function linearLpm(routes: Route[], a: number): number | null {
  let best: number | null = null;
  routes.forEach((r, k) => { if (((a & mask(r.len)) >>> 0) === r.net && (best === null || r.len > routes[best].len)) best = k; });
  return best;
}

export function traceLpm(s0: LpmS, op: LpmOp): DsStep<LpmS>[] {
  const R = new Rec<LpmS>({ ...deep(s0), addr: null, depth: 0, best: null, seen: [] }, deep);
  const s = R.s;
  if (op.kind === 'add') {
    const m = /^([\d.]+)\/(\d{1,2})$/.exec(op.cidr.trim());
    const ip = m ? parseIp(m[1]) : null;
    const len = m ? Number(m[2]) : -1;
    if (ip === null || len < 0 || len > 32) { R.step(`"${op.cidr}" is not a prefix like 10.1.0.0/16.`, { tone: 'err' }); return R.steps; }
    const net = (ip & mask(len)) >>> 0;
    if (net !== ip) R.step(`${op.cidr} has host bits set; only the first ${len} bits count, so the prefix is ${ipStr(net)}/${len}.`, { tone: 'warn' });
    let cur = 0, created = 0;
    for (let i = 0; i < len; i++) {
      const b = bit(net, i);
      let nx = s.nodes[cur].kids[b];
      if (nx === null) { nx = s.nodes.length; s.nodes.push({ kids: [null, null], route: null }); s.nodes[cur].kids[b] = nx; created++; }
      cur = nx;
    }
    s.addr = net; s.depth = len;
    R.step(`Walk the first ${len} bits of ${ipStr(net)} from the root (bit 0 → left child, 1 → right child), creating missing nodes: ${created} new node${created === 1 ? '' : 's'}, ${s.nodes.length} in total.`);
    const old = s.nodes[cur].route;
    if (old !== null) { s.routes[old].nh = op.nh; R.step(`The node at depth ${len} already holds ${routeStr(s.routes[old])}: replace its next hop with ${op.nh}.`, { tone: 'ok' }); }
    else { s.routes.push({ net, len, nh: op.nh }); s.nodes[cur].route = s.routes.length - 1; R.step(`Store the route ${ipStr(net)}/${len} → ${op.nh} in the node at depth ${len}. A route lives at the depth equal to its prefix length.`, { tone: 'ok' }); }
    return R.steps;
  }
  const a = parseIp(op.ip);
  if (a === null) { R.step(`"${op.ip}" is not an IPv4 address.`, { tone: 'err' }); return R.steps; }
  s.addr = a; s.depth = 0;
  let cur = 0;
  const atNode = () => {
    const r = s.nodes[cur].route;
    if (r !== null) { s.best = r; s.seen.push(r); }
    return r;
  };
  const r0 = atNode();
  R.step(`lookup(${ipStr(a)}): start at the root (depth 0).${r0 !== null ? ` The root holds the default route ${routeStr(s.routes[r0])} → ${s.routes[r0].nh}: remember it as the best match so far.` : ' The root holds no route (there is no default route).'}`, { tone: r0 !== null ? 'ok' : undefined });
  while (true) {
    // follow bits until a node with a route or the end of the path
    const from = s.depth;
    let stop: 'route' | 'end' = 'end';
    while (s.depth < 32) {
      const nx = s.nodes[cur].kids[bit(a, s.depth)];
      if (nx === null) break;
      cur = nx; s.depth++;
      if (s.nodes[cur].route !== null) { stop = 'route'; break; }
    }
    const bits = Array.from({ length: s.depth - from }, (_, k) => bit(a, from + k)).join('');
    if (stop === 'route') {
      const r = atNode()!;
      R.step(`${bits ? `Follow bits ${from}–${s.depth - 1} (${bits}). ` : ''}The node at depth ${s.depth} holds ${routeStr(s.routes[r])} → ${s.routes[r].nh}. It matches the first ${s.depth} bits, longer than any match so far: it becomes the best match. Keep going: a longer prefix may still match.`, { tone: 'ok' });
      continue;
    }
    const why = s.depth === 32 ? 'All 32 bits are used.' : `Bit ${s.depth} is ${bit(a, s.depth)}, and there is no child for it: no longer prefix can match.`;
    R.step(`${bits ? `Follow bits ${from}–${s.depth - 1} (${bits}). ` : ''}${why}`);
    break;
  }
  R.step(s.best !== null
    ? `Result: the longest matching prefix is ${routeStr(s.routes[s.best])}, next hop ${s.routes[s.best].nh}. ${s.depth + 1} nodes visited, independent of how many routes the table holds.`
    : `Result: no route matches ${ipStr(a)}. Without a default route (0.0.0.0/0) the packet is dropped (a router would send ICMP "destination unreachable").`, { tone: s.best !== null ? 'ok' : 'err' });
  return R.steps;
}
