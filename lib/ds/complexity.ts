// Growth of common cost functions, and a step-by-step race between linear and binary search.
export const GROWTH: { name: string; f: (n: number) => number }[] = [
  { name: 'O(1)', f: () => 1 },
  { name: 'O(log n)', f: n => Math.max(1, Math.ceil(Math.log2(n))) },
  { name: 'O(n)', f: n => n },
  { name: 'O(n log n)', f: n => n * Math.max(1, Math.ceil(Math.log2(n))) },
  { name: 'O(n²)', f: n => n * n },
];

export const SORTED = [3, 7, 11, 15, 19, 24, 28, 33, 39, 42, 47, 51, 58, 63, 70, 77];
export interface RaceStep { lin: { i: number; found: boolean; done: boolean; cmp: number }; bin: { lo: number; hi: number; mid: number; found: boolean; done: boolean; cmp: number }; note: string }

export function traceRace(key: number, a = SORTED): RaceStep[] {
  const out: RaceStep[] = [];
  const lin = { i: -1, found: false, done: false, cmp: 0 };
  const bin = { lo: 0, hi: a.length - 1, mid: -1, found: false, done: false, cmp: 0 };
  out.push({ lin: { ...lin }, bin: { ...bin }, note: `Both searches look for ${key} in the same 16 sorted numbers. Each step, each search makes one comparison.` });
  while (!lin.done || !bin.done) {
    const parts: string[] = [];
    if (!lin.done) {
      lin.i++; lin.cmp++;
      if (a[lin.i] === key) { lin.found = lin.done = true; parts.push(`Linear: a[${lin.i}] = ${a[lin.i]} — found.`); }
      else if (lin.i === a.length - 1) { lin.done = true; parts.push(`Linear: a[${lin.i}] = ${a[lin.i]} ≠ ${key}; end of the array, not found.`); }
      else parts.push(`Linear: a[${lin.i}] = ${a[lin.i]} ≠ ${key}, next.`);
    }
    if (!bin.done) {
      if (bin.lo > bin.hi) { bin.done = true; parts.push(`Binary: range empty — not found after ${bin.cmp} comparisons.`); }
      else {
        bin.mid = (bin.lo + bin.hi) >> 1; bin.cmp++;
        const m = a[bin.mid];
        if (m === key) { bin.found = bin.done = true; parts.push(`Binary: a[${bin.mid}] = ${m} — found.`); }
        else if (key < m) { parts.push(`Binary: a[${bin.mid}] = ${m} > ${key}, keep the left half.`); bin.hi = bin.mid - 1; }
        else { parts.push(`Binary: a[${bin.mid}] = ${m} < ${key}, keep the right half.`); bin.lo = bin.mid + 1; }
        if (!bin.done && bin.lo > bin.hi) { bin.done = true; parts.push('Binary: nothing left — not found.'); }
      }
    }
    out.push({ lin: { ...lin }, bin: { ...bin }, note: parts.join(' ') });
  }
  out.push({ lin: { ...lin }, bin: { ...bin }, note: `Finished. Linear: ${lin.cmp} comparisons; binary: ${bin.cmp}. For n = 16, binary never needs more than 5 (⌊log₂ 16⌋ + 1); linear may need all 16.` });
  return out;
}
