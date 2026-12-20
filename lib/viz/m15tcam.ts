// Module 15: a ternary CAM (TCAM) model with an 8-bit key, so every bit fits on screen.
// Real TCAM keys are much wider (often hundreds of bits; the width depends on the chip and table profile).
// Model: the SDK writes entries into rows sorted by priority; every row compares the key in parallel;
// a priority encoder returns the lowest-numbered matching row.

export const WIDTH = 8;
export interface TEntry { pattern: string; prio: number; action: string }
export interface Ternary { v: number; m: number }

/** "10x1xxxx" (MSB first, x = don't care) -> value/mask. */
export function parsePattern(s: string, width = WIDTH): Ternary | null {
  const t = s.trim().toLowerCase().replace(/[\s_]/g, '');
  if (t.length !== width || /[^01x*]/.test(t)) return null;
  let v = 0, m = 0;
  for (const c of t) { v = (v << 1) | (c === '1' ? 1 : 0); m = (m << 1) | (c === 'x' || c === '*' ? 0 : 1); }
  return { v, m };
}
export const patternOf = (t: Ternary, width = WIDTH) =>
  Array.from({ length: width }, (_, i) => { const b = width - 1 - i; return (t.m >> b) & 1 ? String((t.v >> b) & 1) : 'x'; }).join('');
export const bin = (n: number, width = WIDTH) => n.toString(2).padStart(width, '0');
export const tmatch = (key: number, t: Ternary) => (key & t.m) === (t.v & t.m);
/** Bits (MSB-first positions) where a cared-about bit differs from the key. */
export const mismatchBits = (key: number, t: Ternary, width = WIDTH) =>
  Array.from({ length: width }, (_, i) => i).filter(i => { const b = width - 1 - i; return ((t.m >> b) & 1) === 1 && ((key >> b) & 1) !== ((t.v >> b) & 1); });
/** How many exact-match (SRAM) entries one ternary row stands for: 2^(number of don't-care bits). */
export const expansion = (t: Ternary, width = WIDTH) => 2 ** (width - popcount(t.m & ((1 << width) - 1)));
const popcount = (x: number) => { let c = 0; while (x) { c += x & 1; x >>>= 1; } return c; };

export interface TRow { entry: number; t: Ternary; prio: number; action: string }
export interface TStep { phase: 'place' | 'compare' | 'encode'; focus: number; results: (boolean | null)[]; winner: number | null; note: string }

/** Rows in TCAM order: higher priority first (stable for equal priority). */
export function placeRows(entries: TEntry[]): TRow[] {
  return entries.map((e, i) => ({ e, i, t: parsePattern(e.pattern) }))
    .filter(x => x.t !== null)
    .sort((a, b) => b.e.prio - a.e.prio || a.i - b.i)
    .map(x => ({ entry: x.i, t: x.t!, prio: x.e.prio, action: x.e.action }));
}
export function tcamLookup(rows: TRow[], key: number): number | null {
  const i = rows.findIndex(r => tmatch(key, r.t));
  return i < 0 ? null : i;
}

export function traceTcam(entries: TEntry[], key: number): { rows: TRow[]; steps: TStep[] } {
  const rows = placeRows(entries);
  const steps: TStep[] = [];
  const res: (boolean | null)[] = rows.map(() => null);
  steps.push({ phase: 'place', focus: -1, results: [...res], winner: null,
    note: `The SDK has written the ${rows.length} entries into TCAM rows sorted by priority, highest first, because the hardware's priority encoder prefers the lowest row number. In hardware the next ${rows.length} comparisons happen in the same clock cycle; here they are shown one at a time.` });
  rows.forEach((r, k) => {
    res[k] = tmatch(key, r.t);
    const mm = mismatchBits(key, r.t);
    steps.push({ phase: 'compare', focus: k, results: [...res], winner: null,
      note: res[k]
        ? `Row ${k} (${patternOf(r.t)}, prio ${r.prio}): every bit it cares about equals the key; the x bits are ignored. MATCH.`
        : `Row ${k} (${patternOf(r.t)}, prio ${r.prio}): bit${mm.length > 1 ? 's' : ''} ${mm.map(i => 'b' + (WIDTH - 1 - i)).join(', ')} ${mm.length > 1 ? 'differ' : 'differs'} from the key. No match.` });
  });
  const w = tcamLookup(rows, key);
  const nMatch = res.filter(Boolean).length;
  steps.push({ phase: 'encode', focus: w ?? -1, results: [...res], winner: w,
    note: w === null ? 'No row matched: the lookup misses and the table\'s default action applies.'
      : `${nMatch} row${nMatch > 1 ? 's' : ''} matched. The priority encoder outputs the lowest matching row, ${w}, so its action "${rows[w].action}" is the result${nMatch > 1 ? ' (the other matches are ignored)' : ''}. The row number is then used to read the action from SRAM.` });
  return { rows, steps };
}

export const TCAM_EXAMPLE: TEntry[] = [
  { pattern: '1010xxxx', prio: 10, action: 'permit' },
  { pattern: '10101100', prio: 30, action: 'deny' },
  { pattern: '1xxxxxxx', prio: 5, action: 'count' },
  { pattern: 'xxxxxxxx', prio: 0, action: 'default: permit' },
];
