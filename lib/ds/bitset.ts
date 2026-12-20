// Step generators for the bitset lab (one uint64_t word, 64 members 0..63) and the Bloom filter lab
// (m = 32 bits, k = 3 positions per key from double hashing).
import { DsStep, Rec, deep } from './oplab';
import { hash31 } from './hash';

/** "1ULL << bit" as 16 hex digits, without BigInt. */
export const maskHex = (bit: number) => {
  const d = Array(16).fill('0');
  d[15 - (bit >> 2)] = (1 << (bit & 3)).toString(16);
  return '0x' + d.join('');
};

export interface BitsetS { A: number[]; B: number[]; R?: number[]; rop?: '|' | '&' }
export type BitsetOp = { kind: 'set' | 'clear' | 'test'; x: number; which: 'A' | 'B' } | { kind: 'union' | 'intersect' };
export const newBitset = (a: number[] = [], b: number[] = []): BitsetS => {
  const A = Array(64).fill(0), B = Array(64).fill(0);
  a.forEach(x => (A[x] = 1)); b.forEach(x => (B[x] = 1));
  return { A, B };
};
export const members = (bits: number[]) => bits.flatMap((b, i) => (b ? [i] : []));

export function traceBitset(s0: BitsetS, op: BitsetOp): DsStep<BitsetS>[] {
  const R = new Rec(deep(s0), deep);
  const s = R.s;
  if (op.kind === 'union' || op.kind === 'intersect') {
    const sym = op.kind === 'union' ? '|' : '&';
    s.R = Array(64).fill(0); s.rop = sym;
    R.step(`${op.kind === 'union' ? 'Union' : 'Intersection'}: r = a ${sym} b. In C this is ONE 64-bit instruction for all 64 members; here it is shown a byte at a time.`);
    for (let byte = 0; byte < 8; byte++) {
      const hl: number[] = [];
      for (let i = byte * 8; i < byte * 8 + 8; i++) { s.R[i] = sym === '|' ? s.A[i] | s.B[i] : s.A[i] & s.B[i]; hl.push(i); }
      R.step(`Bits ${byte * 8}–${byte * 8 + 7}: each result bit is ${sym === '|' ? '1 if the bit is 1 in A OR in B' : '1 only if the bit is 1 in A AND in B'}.`, { hl });
    }
    const m = members(s.R);
    R.step(`Result {${m.join(', ')}} — popcount (number of members) = ${m.length}.`, { tone: 'ok' });
    return R.steps;
  }
  const o = op as Extract<BitsetOp, { x: number }>;
  const x = o.x, bits = s[o.which];
  s.R = undefined; s.rop = undefined;
  const set = o.which.toLowerCase();
  if (x < 0 || x > 63) { R.step(`${x} is outside 0..63: a one-word set cannot hold it (a larger set would use more words).`, { tone: 'err' }); return R.steps; }
  R.step(`${o.kind}(${set}, ${x}): word = x >> 6 = ${x >> 6} (a single word holds members 0..63).`);
  R.step(`bit = x & 63 = ${x & 63}.`, { hl: [x] });
  R.step(`mask = 1ULL << ${x} = ${maskHex(x)}. (Writing 1 << ${x} would shift a 32-bit int${x >= 31 ? ' — undefined behaviour for this x' : ''}; the ULL makes it 64-bit.)`, { hl: [x] });
  if (o.kind === 'set') { bits[x] = 1; R.step(`${set}[0] |= mask: bit ${x} becomes 1, every other bit is unchanged. ${x} is now a member.`, { tone: 'ok', hl: [x] }); }
  else if (o.kind === 'clear') { bits[x] = 0; R.step(`${set}[0] &= ~mask: bit ${x} becomes 0, every other bit is unchanged.`, { tone: 'ok', hl: [x] }); }
  else R.step(`(${set}[0] & mask) != 0 is ${bits[x] ? 'true' : 'false'}: ${x} is ${bits[x] ? '' : 'not '}a member.`, { tone: bits[x] ? 'ok' : 'warn', hl: [x] });
  return R.steps;
}

// ---------- Bloom filter ----------
export const BLOOM_M = 32, BLOOM_K = 3;
const djb2 = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) + (s.charCodeAt(i) & 0xff)) >>> 0; return h; };
/** k positions by double hashing: (h1 + i*h2) % m, with h2 forced odd. */
export const bloomPos = (key: string) => { const a = hash31(key), b = (djb2(key) | 1) >>> 0; return Array.from({ length: BLOOM_K }, (_, i) => (a + i * b) % BLOOM_M); };

export interface BloomS { bits: number[]; words: string[]; pos?: number[]; key?: string }
export type BloomOp = { kind: 'insert' | 'query'; key: string };
export const BLOOM_DEFAULT = ['cat', 'dog', 'fish', 'bird', 'lion'];
export const BLOOM_FP_HINT = 'ant';   // never inserted, but all 3 of its bits are set by the default words
export const newBloom = (words: string[] = BLOOM_DEFAULT): BloomS => {
  const bits = Array(BLOOM_M).fill(0);
  words.forEach(w => bloomPos(w).forEach(p => (bits[p] = 1)));
  return { bits, words: [...words] };
};

export function traceBloom(s0: BloomS, op: BloomOp): DsStep<BloomS>[] {
  const R = new Rec(deep(s0), deep);
  const s = R.s;
  const p = bloomPos(op.key);
  s.key = op.key; s.pos = p;
  R.step(`${op.kind}("${op.key}"): the ${BLOOM_K} hash functions give positions ${p.join(', ')}  (h1 + i·h2) % ${BLOOM_M} for i = 0, 1, 2.`, { hl: p });
  if (op.kind === 'insert') {
    p.forEach((x, i) => { const was = s.bits[x]; s.bits[x] = 1; R.step(`Hash ${i + 1}: set bit ${x}${was ? ' (it was already 1 — shared with another key)' : ''}.`, { hl: [x] }); });
    if (!s.words.includes(op.key)) s.words.push(op.key);
    R.step(`"${op.key}" inserted. The key itself is not stored — only these bits. ${s.bits.filter(Boolean).length} of ${BLOOM_M} bits are now 1.`, { tone: 'ok', hl: p });
    return R.steps;
  }
  for (let i = 0; i < p.length; i++) {
    const x = p[i];
    if (!s.bits[x]) { R.step(`Hash ${i + 1}: bit ${x} is 0. Insert would have set it, so "${op.key}" is DEFINITELY NOT present.`, { tone: 'ok', hl: [x] }); return R.steps; }
    R.step(`Hash ${i + 1}: bit ${x} is 1.`, { hl: [x] });
  }
  const real = s.words.includes(op.key);
  R.step(`All ${BLOOM_K} bits are 1: "${op.key}" is POSSIBLY present.${real ? ' (It really was inserted.)' : ` It was never inserted — this is a FALSE POSITIVE: other keys set all ${BLOOM_K} of its bits.`}`, { tone: real ? 'ok' : 'warn', hl: p });
  return R.steps;
}
