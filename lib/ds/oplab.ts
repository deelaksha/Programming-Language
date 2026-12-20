// Shared shape for the data-structure labs. An operation (push 5, insert "bob", ...) on a state S produces a list
// of steps; each step carries a full snapshot of the structure, so the lab can step backward and forward.
// The final snapshot becomes the starting state of the next operation.

export type Tone = 'ok' | 'warn' | 'err';
export interface DsStep<S> {
  s: S;
  note: string;
  tone?: Tone;
  hl?: number[];                 // indices / node ids this step touches
  ptr?: Record<string, number | null>;   // named cursors shown on the drawing (top, head, cur, ...)
}

/** Collects steps while an operation mutates a working copy of the state. */
export class Rec<S> {
  steps: DsStep<S>[] = [];
  constructor(public s: S, private clone: (s: S) => S) {}
  step(note: string, extra: Omit<DsStep<S>, 's' | 'note'> = {}) { this.steps.push({ s: this.clone(this.s), note, ...extra }); }
}

export const deep = <T>(x: T): T => JSON.parse(JSON.stringify(x));
