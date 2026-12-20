'use client';
import { useMemo, useState } from 'react';
import { useStepper } from '../common';
import type { DsStep } from '@/lib/ds/oplab';

/**
 * State machine for an operation lab: `run(op)` traces one operation from the current committed state; the
 * stepper walks its steps. Starting another operation first commits the previous one's final state.
 */
export function useOpLab<S, Op>(initial: () => S, trace: (s: S, op: Op) => DsStep<S>[], intro: string) {
  const [base, setBase] = useState<S>(initial);
  const [op, setOp] = useState<{ op: Op; n: number } | null>(null);
  const steps = useMemo<DsStep<S>[]>(() => (op ? trace(base, op.op) : [{ s: base, note: intro }]), [base, op, trace, intro]);
  const total = steps.length - 1;
  const { i, controls } = useStepper(total, op ? op.n : 0, 'step');
  const st = steps[Math.min(i, total)];
  const final = steps[total].s;
  const run = (o: Op) => { setBase(final); setOp({ op: o, n: (op?.n ?? 0) + 1 }); };
  const reset = (s?: S) => { setBase(s ?? initial()); setOp(null); };
  return { st, run, reset, controls, busy: op !== null && i < total, final };
}
