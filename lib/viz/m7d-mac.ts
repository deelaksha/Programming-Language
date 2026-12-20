// MAC learning table (FDB) model of a 4-port transparent bridge: learn source, look up destination,
// forward / filter / flood, and age out idle entries. The MACs are example locally administered addresses.
import { DsStep, Rec, deep } from '../ds/oplab';

export const PORTS = [1, 2, 3, 4];
export const AGEING = 300;          // seconds; the Linux bridge default ageing_time (switches commonly use 300 s too)
export const CAPACITY = 8;
export const BCAST = 'ff:ff:ff:ff:ff:ff';
export const HOSTS: Record<string, string> = {
  A: '02:00:00:00:00:0a', B: '02:00:00:00:00:0b', C: '02:00:00:00:00:0c', D: '02:00:00:00:00:0d',
};
export interface Entry { mac: string; port: number; seen: number }
export interface MacS { table: Entry[]; now: number; out: number[]; inPort: number | null; verdict: string; lookups: number }
export type MacOp = { kind: 'frame'; src: string; dst: string; port: number } | { kind: 'tick'; secs: number };

export const newMac = (): MacS => ({ table: [], now: 0, out: [], inPort: null, verdict: '', lookups: 0 });
export const isGroup = (mac: string) => (parseInt(mac.slice(0, 2), 16) & 1) === 1;   // I/G bit: broadcast or multicast
const name = (mac: string) => Object.keys(HOSTS).find(k => HOSTS[k] === mac) ?? (mac === BCAST ? 'broadcast' : mac);

export function traceMac(s0: MacS, op: MacOp): DsStep<MacS>[] {
  const R = new Rec<MacS>({ ...deep(s0), out: [], inPort: null, verdict: '' }, deep);
  const s = R.s;
  if (op.kind === 'tick') {
    s.now += op.secs;
    R.step(`Time advances ${op.secs} s to t = ${s.now}. The ageing pass removes entries not refreshed in the last ${AGEING} s.`);
    for (const e of [...s.table]) {
      const idle = s.now - e.seen;
      const k = s.table.indexOf(e);
      if (idle > AGEING) {
        R.step(`${name(e.mac)} (${e.mac}) on port ${e.port}: idle ${idle} s > ${AGEING} s, so it ages out. Frames to it will be flooded again until it sends something.`, { tone: 'warn', hl: [k] });
        s.table.splice(k, 1);
      } else R.step(`${name(e.mac)} on port ${e.port}: idle ${idle} s, kept.`, { hl: [k] });
    }
    R.step(`Ageing done: ${s.table.length} entr${s.table.length === 1 ? 'y' : 'ies'} left.`, { tone: 'ok' });
    return R.steps;
  }
  const { src, dst, port } = op;
  s.inPort = port;
  R.step(`A frame arrives on port ${port}: source ${name(src)} (${src}), destination ${name(dst)} (${dst}).`);
  // 1. learn
  if (isGroup(src)) R.step('The source address is a group address; no station sends from one, so it is not learned.', { tone: 'warn' });
  else {
    s.lookups++;
    const k = s.table.findIndex(e => e.mac === src);
    if (k < 0) {
      if (s.table.length >= CAPACITY) R.step(`Learn: ${name(src)} is new, but the table is full (${CAPACITY} entries). It is not learned; frames to it will be flooded.`, { tone: 'warn' });
      else { s.table.push({ mac: src, port, seen: s.now }); R.step(`Learn: ${name(src)} is not in the table. Insert ${src} → port ${port}, last seen t = ${s.now}. The switch now knows where ${name(src)} lives.`, { tone: 'ok', hl: [s.table.length - 1] }); }
    } else if (s.table[k].port !== port) {
      const old = s.table[k].port;
      s.table[k].port = port; s.table[k].seen = s.now;
      R.step(`Learn: ${name(src)} was on port ${old} but now sends from port ${port}: the station moved. Update the entry to port ${port}.`, { tone: 'warn', hl: [k] });
    } else { s.table[k].seen = s.now; R.step(`Learn: ${name(src)} is already known on port ${port}. Refresh its timestamp to t = ${s.now} so it does not age out.`, { hl: [k] }); }
  }
  // 2. forward
  const others = PORTS.filter(p => p !== port);
  if (isGroup(dst)) {
    s.out = others; s.verdict = 'flood';
    R.step(`Forward: ${dst === BCAST ? 'broadcast' : 'multicast'} destination, so flood: send a copy out of every port except the one it came in on (${others.join(', ')}).`, { tone: 'ok' });
    return R.steps;
  }
  s.lookups++;
  const d = s.table.findIndex(e => e.mac === dst);
  if (d < 0) {
    s.out = others; s.verdict = 'flood';
    R.step(`Forward: ${name(dst)} is not in the table (unknown unicast). The switch cannot know where it is, so it floods to ports ${others.join(', ')}. When ${name(dst)} replies, it will be learned.`, { tone: 'warn' });
  } else if (s.table[d].port === port) {
    s.out = []; s.verdict = 'filter';
    R.step(`Forward: ${name(dst)} is on port ${port}, the same port the frame came from. The destination has already seen it on that segment: filter (drop).`, { tone: 'ok', hl: [d] });
  } else {
    s.out = [s.table[d].port]; s.verdict = 'forward';
    R.step(`Forward: hit, ${name(dst)} → port ${s.table[d].port}. Send the frame out of that one port only.`, { tone: 'ok', hl: [d] });
  }
  return R.steps;
}
