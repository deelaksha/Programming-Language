// Module 2 logic lab: switch-level CMOS gates, a 2-to-4 decoder and a 4-to-1 multiplexer.
// A teaching model: each transistor is an ideal switch (pMOS conducts when its gate is 0,
// nMOS when its gate is 1). Real transistors have resistance, capacitance and delay.

export type LogicMode = 'not' | 'nand' | 'nor' | 'dec' | 'mux';
export type Net = 'up' | 'down';

export interface Transistor { id: string; type: 'p' | 'n'; input: 'A' | 'B'; on: boolean; net: Net }
export interface CmosResult {
  transistors: Transistor[];
  arrangement: { up: 'single' | 'parallel' | 'series'; down: 'single' | 'parallel' | 'series' };
  pullUp: boolean;                 // a conducting path from VDD to OUT exists
  pullDown: boolean;               // a conducting path from OUT to GND exists
  out: 0 | 1 | 'Z' | 'X';          // Z = floating (no path), X = short circuit (both paths)
}

const conducts = (type: 'p' | 'n', v: number) => (type === 'p' ? v === 0 : v === 1);

export function cmos(mode: 'not' | 'nand' | 'nor', a: number, b: number): CmosResult {
  const t = (id: string, type: 'p' | 'n', input: 'A' | 'B', net: Net): Transistor =>
    ({ id, type, input, net, on: conducts(type, input === 'A' ? a : b) });
  let transistors: Transistor[];
  let arrangement: CmosResult['arrangement'];
  if (mode === 'not') {
    transistors = [t('P1', 'p', 'A', 'up'), t('N1', 'n', 'A', 'down')];
    arrangement = { up: 'single', down: 'single' };
  } else if (mode === 'nand') {
    transistors = [t('P1', 'p', 'A', 'up'), t('P2', 'p', 'B', 'up'), t('N1', 'n', 'A', 'down'), t('N2', 'n', 'B', 'down')];
    arrangement = { up: 'parallel', down: 'series' };
  } else {
    transistors = [t('P1', 'p', 'A', 'up'), t('P2', 'p', 'B', 'up'), t('N1', 'n', 'A', 'down'), t('N2', 'n', 'B', 'down')];
    arrangement = { up: 'series', down: 'parallel' };
  }
  const path = (net: Net) => {
    const ts = transistors.filter(x => x.net === net);
    const how = arrangement[net];
    return how === 'parallel' ? ts.some(x => x.on) : ts.every(x => x.on);
  };
  const pullUp = path('up'), pullDown = path('down');
  const out = pullUp && pullDown ? 'X' : pullUp ? 1 : pullDown ? 0 : 'Z';
  return { transistors, arrangement, pullUp, pullDown, out };
}

/** 2-to-4 decoder with enable: output k is 1 when en = 1 and the input equals k. */
export function decoder(a1: number, a0: number, en = 1): number[] {
  const v = (a1 << 1) | a0;
  return [0, 1, 2, 3].map(k => (en && v === k ? 1 : 0));
}

/** 4-to-1 multiplexer as decoder + AND gates + OR gate. Returns the AND-term values and the output. */
export function mux(d: number[], s1: number, s0: number): { sel: number[]; terms: number[]; out: number } {
  const sel = decoder(s1, s0);
  const terms = sel.map((s, k) => s & d[k]);
  return { sel, terms, out: terms.reduce((x, y) => x | y, 0) };
}

/** The input combinations a step-through walks, in truth-table order. */
export function rowsFor(mode: LogicMode): number[][] {
  if (mode === 'not') return [[0], [1]];
  return [[0, 0], [0, 1], [1, 0], [1, 1]];
}

export function cmosNote(mode: 'not' | 'nand' | 'nor', a: number, b: number): string {
  const r = cmos(mode, a, b);
  const on = r.transistors.filter(x => x.on).map(x => x.id);
  const off = r.transistors.filter(x => !x.on).map(x => x.id);
  const ins = mode === 'not' ? `A = ${a}` : `A = ${a}, B = ${b}`;
  const path = r.out === 1 ? 'OUT is connected to VDD through the pull-up network, so OUT = 1.'
    : r.out === 0 ? 'OUT is connected to GND through the pull-down network, so OUT = 0.'
      : r.out === 'Z' ? 'Neither network conducts: OUT is floating (Z).' : 'Both networks conduct: VDD is shorted to GND (X).';
  const why = mode === 'nand'
    ? (r.pullDown ? ' Both series nMOS are on, so the only way down is open.' : ' At least one parallel pMOS is on, and the series nMOS chain is broken.')
    : mode === 'nor'
      ? (r.pullUp ? ' Both series pMOS are on, so the path up is complete.' : ' At least one parallel nMOS is on, and the series pMOS chain is broken.')
      : '';
  return `${ins}: on = ${on.join(', ') || 'none'}; off = ${off.join(', ') || 'none'}. ${path}${why}`;
}
