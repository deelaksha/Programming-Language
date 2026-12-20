// Module 2 clock lab: a D latch and a rising-edge D flip-flop driven by the same clock and D input.
// Time is divided into equal "slots" (an example unit). A teaching model with ideal timing:
// real flip-flops have a clock-to-Q delay, and a setup/hold violation can leave them metastable
// for an unpredictable time before they settle to 0 or 1. The model shows such a cycle as X.

export type Q = 0 | 1 | 'X';
export interface ClockOpts { half: number; setup: number; hold: number }
export interface Slot {
  t: number; clk: number; d: number;
  edge: boolean;            // the clock rises at the start of this slot
  window: boolean;          // inside a setup/hold window around some edge
  violation: boolean;       // this slot's edge had D change inside its window
  latch: Q; ff: Q;
}

export const clk = (t: number, half: number) => Math.floor(t / half) % 2;

/** Rising edges: slots where the clock goes 0 -> 1 (the first one is at t = half). */
export function edges(n: number, half: number): number[] {
  const e: number[] = [];
  for (let t = 1; t < n; t++) if (clk(t, half) === 1 && clk(t - 1, half) === 0) e.push(t);
  return e;
}

export function simulate(d: number[], o: ClockOpts): Slot[] {
  const n = d.length;
  const es = edges(n, o.half);
  const inWindow = new Set<number>();
  const bad = new Set<number>();
  for (const e of es) {
    const from = Math.max(0, e - o.setup), to = Math.min(n - 1, e + o.hold - 1);
    for (let t = from; t <= to; t++) inWindow.add(t);
    // D must hold one value through the window (and match the value just before the edge)
    for (let t = from; t <= to; t++) if (d[t] !== d[e - 1]) bad.add(e);
  }
  let latch: Q = 0, ff: Q = 0;
  return d.map((dv, t) => {
    const c = clk(t, o.half);
    if (c === 1) latch = dv as 0 | 1;
    const edge = es.includes(t);
    if (edge) ff = bad.has(t) ? 'X' : (d[t - 1] as 0 | 1);
    return { t, clk: c, d: dv, edge, window: inWindow.has(t), violation: bad.has(t), latch, ff };
  });
}

export function slotNote(s: Slot[], i: number, o: ClockOpts): string {
  const x = s[i];
  const lead = `Slot ${x.t}: CLK = ${x.clk}, D = ${x.d}.`;
  if (x.edge && x.violation)
    return `${lead} Rising edge, but D changed inside the setup/hold window (${o.setup} slot(s) before, ${o.hold} after). The flip-flop may go metastable: its output is unknown (X) until the next edge. Real circuits avoid this by meeting timing, or by passing asynchronous signals through a synchronizer.`;
  if (x.edge)
    return `${lead} Rising edge: the flip-flop copies the D value that was stable just before the edge (${s[i - 1].d}) into Q = ${x.ff}, and will ignore D until the next rising edge. The latch is now transparent: Q follows D.`;
  if (x.clk === 1)
    return `${lead} CLK is HIGH: the latch is transparent, so its Q follows D (= ${x.latch}). The flip-flop holds ${x.ff}: it only changes on a rising edge.`;
  return `${lead} CLK is LOW: the latch holds ${x.latch} and the flip-flop holds ${x.ff}. Changes on D are ignored by both.`;
}
