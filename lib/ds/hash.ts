// Step generators for the hash-table lab: separate chaining and linear probing (open addressing).
// The hash is the one used in the Module 7 lessons:
//   uint32_t h = 0; for each byte c: h = h * 31 + c;   index = h % m
import { DsStep, Rec, deep } from './oplab';

/** h = h*31 + c over the key's bytes, as 32-bit unsigned arithmetic (wraps like uint32_t in C). */
export function hash31(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + (key.charCodeAt(i) & 0xff)) >>> 0;
  return h;
}

export const START_M = 8;
export const MAX_LOAD = { chain: 0.75, probe: 0.5 } as const;
export type HashMode = 'chain' | 'probe';
export type Slot = { k: string } | { tomb: true } | null;
export interface HashS {
  mode: HashMode;
  m: number;
  chains: string[][];     // chain mode: bucket -> keys, head first
  slots: Slot[];          // probe mode
  n: number;              // live entries
  cmp: number;            // key comparisons so far
  calc?: { key: string; i: number; h: number };   // hash being computed: first i characters done
  at?: [number, number];  // chain mode: [bucket, position in chain] being examined
  old?: { chains: string[][]; slots: Slot[]; m: number };   // table being rehashed
}
export type HashOp = { kind: 'insert' | 'search' | 'delete'; key: string };

export const newHash = (mode: HashMode, keys: string[] = []): HashS => {
  let s: HashS = { mode, m: START_M, chains: Array.from({ length: START_M }, () => []), slots: Array(START_M).fill(null), n: 0, cmp: 0 };
  for (const k of keys) { const st = traceHash(s, { kind: 'insert', key: k }); s = st[st.length - 1].s; }
  return { ...s, cmp: 0 };
};

const isKey = (x: Slot): x is { k: string } => !!x && 'k' in x;
const clean = (s: HashS) => { s.calc = undefined; s.at = undefined; };

export function traceHash(s0: HashS, op: HashOp): DsStep<HashS>[] {
  const R = new Rec(deep(s0), deep);
  const s = R.s;
  clean(s);
  const key = op.key;

  // 1. hash the key one character at a time
  const hashSteps = () => {
    let h = 0;
    s.calc = { key, i: 0, h: 0 };
    R.step(`${op.kind}("${key}"): start the hash at h = 0.`);
    for (let i = 0; i < key.length; i++) {
      const c = key.charCodeAt(i) & 0xff;
      const nh = (Math.imul(h, 31) + c) >>> 0;
      s.calc = { key, i: i + 1, h: nh };
      R.step(`'${key[i]}' (${c}): h = ${h} * 31 + ${c} = ${nh}${h * 31 + c !== nh ? ' (wrapped to 32 bits)' : ''}.`);
      h = nh;
    }
    const idx = h % s.m;
    R.step(`index = h % m = ${h} % ${s.m} = ${idx}.`, { hl: [idx] });
    return idx;
  };

  // resize to 2m and re-insert every live key (indices change because m changed)
  const rehash = () => {
    const m2 = s.m * 2;
    s.old = { chains: s.chains, slots: s.slots, m: s.m };
    const keys = s.mode === 'chain' ? s.chains.flatMap(c => [...c].reverse()) : s.slots.filter(isKey).map(x => x.k);
    s.m = m2;
    s.chains = Array.from({ length: m2 }, () => []);
    s.slots = Array(m2).fill(null);
    R.step(`Load factor would be ${s.n + 1}/${s.old.m} = ${((s.n + 1) / s.old.m).toFixed(2)} > ${MAX_LOAD[s.mode]}. Grow: allocate ${m2} buckets and re-insert every key — each index is recomputed with the new m.`, { tone: 'warn' });
    for (const k of keys) {
      const h = hash31(k);
      let i = h % m2;
      if (s.mode === 'chain') s.chains[i].unshift(k);
      else { while (s.slots[i]) i = (i + 1) % m2; s.slots[i] = { k }; }
      R.step(`Rehash "${k}": h = ${h}, ${h} % ${m2} = ${h % m2}${s.mode === 'probe' && i !== h % m2 ? `, probed on to slot ${i}` : ''}.`, { hl: [i] });
    }
    s.old = undefined;
    R.step(`Rehash done: ${s.n} key(s) in ${m2} buckets.${s.mode === 'probe' ? ' Tombstones are gone — only live keys were copied.' : ''}`);
  };

  if (op.kind === 'insert' && s.n + 1 > MAX_LOAD[s.mode] * s.m) {
    // only grow if the key is genuinely new
    const present = s.mode === 'chain' ? s.chains.some(c => c.includes(key)) : s.slots.some(x => isKey(x) && x.k === key);
    if (!present) rehash();
  }

  let idx = hashSteps();

  if (s.mode === 'chain') {
    const ch = s.chains[idx];
    if (!ch.length) R.step(`Bucket ${idx} is empty (NULL list).`, { hl: [idx] });
    for (let j = 0; j < ch.length; j++) {
      s.at = [idx, j]; s.cmp++;
      if (ch[j] === key) {
        if (op.kind === 'insert') { R.step(`strcmp("${ch[j]}", "${key}") == 0: the key is already present. Nothing to insert (a map would update the value).`, { tone: 'warn', hl: [idx] }); return R.steps; }
        if (op.kind === 'search') { R.step(`strcmp("${ch[j]}", "${key}") == 0: found in bucket ${idx}, position ${j}.`, { tone: 'ok', hl: [idx] }); return R.steps; }
        R.step(`strcmp("${ch[j]}", "${key}") == 0: found. Unlink this node from the chain and free it.`, { hl: [idx] });
        ch.splice(j, 1); s.n--; s.at = undefined;
        R.step(`"${key}" deleted. ${s.n} entries, load factor ${(s.n / s.m).toFixed(2)}.`, { tone: 'ok', hl: [idx] });
        return R.steps;
      }
      R.step(`Compare with "${ch[j]}": different (a collision — same bucket, different key). Follow next.`, { hl: [idx] });
    }
    s.at = undefined;
    if (op.kind === 'insert') {
      ch.unshift(key); s.n++;
      s.at = [idx, 0];
      R.step(`Not present: malloc a node for "${key}" and make it the head of bucket ${idx}'s list. ${s.n} entries, load factor ${s.n}/${s.m} = ${(s.n / s.m).toFixed(2)}.`, { tone: 'ok', hl: [idx] });
    } else R.step(`End of the chain: "${key}" is not in the table.`, { tone: op.kind === 'search' ? 'warn' : 'err', hl: [idx] });
    return R.steps;
  }

  // probe mode
  let tomb = -1;
  for (let probes = 0; probes < s.m; probes++) {
    const x = s.slots[idx];
    if (x === null) {
      if (op.kind === 'insert') {
        const at = tomb >= 0 ? tomb : idx;
        s.slots[at] = { k: key }; s.n++;
        R.step(`Slot ${idx} is empty: "${key}" is not in the table. Store it in slot ${at}${tomb >= 0 ? ' (the first tombstone we passed — reused)' : ''}. ${s.n} entries, load factor ${(s.n / s.m).toFixed(2)}.`, { tone: 'ok', hl: [at] });
      } else R.step(`Slot ${idx} is empty: the probe sequence ends, so "${key}" is not in the table.`, { tone: op.kind === 'search' ? 'warn' : 'err', hl: [idx] });
      return R.steps;
    }
    if (!isKey(x)) {
      if (tomb < 0) tomb = idx;
      R.step(`Slot ${idx} holds a tombstone (a deleted key). Keep probing — a key further on may have been placed past it. idx = (${idx} + 1) % ${s.m}.`, { hl: [idx] });
    } else {
      s.cmp++;
      if (x.k === key) {
        if (op.kind === 'insert') { R.step(`Slot ${idx} holds "${key}": already present.`, { tone: 'warn', hl: [idx] }); return R.steps; }
        if (op.kind === 'search') { R.step(`Slot ${idx} holds "${key}": found after ${probes + 1} probe(s).`, { tone: 'ok', hl: [idx] }); return R.steps; }
        s.slots[idx] = { tomb: true }; s.n--;
        R.step(`Found in slot ${idx}. Replace it with a tombstone, not an empty slot: emptying it would cut the probe chain and hide keys stored after it.`, { tone: 'ok', hl: [idx] });
        return R.steps;
      }
      R.step(`Slot ${idx} holds "${x.k}": a different key. Linear probing: try idx = (${idx} + 1) % ${s.m}.`, { hl: [idx] });
    }
    idx = (idx + 1) % s.m;
  }
  // every slot visited (only possible with many tombstones)
  if (op.kind === 'insert' && tomb >= 0) { s.slots[tomb] = { k: key }; s.n++; R.step(`Every slot was visited; reuse the tombstone at ${tomb} for "${key}".`, { tone: 'ok', hl: [tomb] }); }
  else R.step(`Every slot was visited: "${key}" is not in the table.`, { tone: 'warn' });
  return R.steps;
}

/** All live keys (for tests). */
export const hashKeys = (s: HashS) => (s.mode === 'chain' ? s.chains.flat() : s.slots.filter(isKey).map(x => x.k));
