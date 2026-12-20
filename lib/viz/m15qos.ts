// Module 15: egress queues and three schedulers (strict priority, WRR, DWRR) for one output port.
// A teaching model: real traffic managers schedule in hardware at line rate, often hierarchically,
// with shapers and per-queue buffer limits that vary by chip. Here the higher queue number has the
// higher strict priority, weights are small integers, and one step sends at most one packet.

export type Sched = 'sp' | 'wrr' | 'dwrr';
export interface QosInput { queues: number[][]; weights: number[]; limit: number; mode: Sched; quantum: number }
export interface QosStep {
  q: number;                    // queue being served or visited
  sent: number | null;          // size of the packet sent in this step
  queues: number[][];           // contents after the step
  deficit: number[];
  bytes: number[];              // bytes sent so far, per queue
  note: string;
}
export interface QosTrace { dropped: number[][]; admitted: number[][]; steps: QosStep[] }

/** Tail drop: a queue accepts arrivals until it holds `limit` packets. */
export function enqueue(queues: number[][], limit: number) {
  return { admitted: queues.map(q => q.slice(0, limit)), dropped: queues.map(q => q.slice(limit)) };
}

export function traceQos(inp: QosInput, maxSteps = 80): QosTrace {
  const { admitted, dropped } = enqueue(inp.queues, inp.limit);
  const qs = admitted.map(q => [...q]);
  const n = qs.length;
  const deficit = qs.map(() => 0), bytes = qs.map(() => 0);
  const steps: QosStep[] = [];
  const snap = (q: number, sent: number | null, note: string) =>
    steps.push({ q, sent, queues: qs.map(x => [...x]), deficit: [...deficit], bytes: [...bytes], note });
  const left = () => qs.some(q => q.length);
  const send = (q: number) => { const s = qs[q].shift()!; bytes[q] += s; return s; };

  if (inp.mode === 'sp') {
    while (left() && steps.length < maxSteps) {
      let q = n - 1; while (!qs[q].length) q--;
      const waiting = qs.slice(0, q).map((x, i) => (x.length ? i : -1)).filter(i => i >= 0);
      const s = send(q);
      snap(q, s, `Strict priority: q${q} is the highest non-empty queue, so it sends a ${s}-byte packet.${waiting.length ? ` q${waiting.join(', q')} must wait while any higher queue has packets.` : ''}`);
    }
  } else if (inp.mode === 'wrr') {
    let q = 0;
    while (left() && steps.length < maxSteps) {
      if (!qs[q].length) { q = (q + 1) % n; continue; }
      const w = Math.max(1, inp.weights[q] | 0);
      for (let k = 0; k < w && qs[q].length && steps.length < maxSteps; k++) {
        const s = send(q);
        snap(q, s, `WRR: q${q} may send up to ${w} packet${w > 1 ? 's' : ''} per round (weight ${w}). Packet ${k + 1} of ${w}: ${s} bytes. WRR counts packets, not bytes.`);
      }
      q = (q + 1) % n;
    }
  } else {
    let q = 0;
    while (left() && steps.length < maxSteps) {
      if (!qs[q].length) { deficit[q] = 0; q = (q + 1) % n; continue; }
      const add = inp.quantum * Math.max(1, inp.weights[q] | 0);
      deficit[q] += add;
      const head = qs[q][0];
      if (head > deficit[q]) {
        snap(q, null, `DWRR: q${q}'s turn adds its quantum (${add} bytes), so its deficit counter is ${deficit[q]}. The head packet is ${head} bytes, more than ${deficit[q]}: it cannot go yet. The credit is kept for the next round.`);
      } else {
        let first = true;
        while (qs[q].length && qs[q][0] <= deficit[q] && steps.length < maxSteps) {
          const before = deficit[q];
          const s = send(q); deficit[q] -= s;
          const emptied = !qs[q].length;
          if (emptied) deficit[q] = 0;
          snap(q, s, `DWRR: ${first ? `q${q}'s turn adds ${add} bytes of credit. ` : ''}Deficit ${before} ≥ ${s}, so it sends a ${s}-byte packet; deficit ${before} − ${s} = ${before - s}.${emptied ? ' The queue is now empty, so its deficit resets to 0 (credit cannot be saved while idle).' : qs[q][0] > deficit[q] ? ` The next packet (${qs[q][0]} bytes) does not fit: move to the next queue.` : ''}`);
          first = false;
        }
      }
      q = (q + 1) % n;
    }
  }
  return { dropped, admitted, steps };
}

export function parseSizes(s: string): number[] | null {
  if (!s.trim()) return [];
  const p = s.split(/[\s,]+/).filter(Boolean).map(Number);
  return p.every(x => Number.isInteger(x) && x >= 64 && x <= 9216) ? p : null;
}

export const QOS_EXAMPLE = { queues: ['1500 1500 1500 1500 1500 1500', '64 64 64 64 64 64 64 64 64 64', '', '512 512 512'], weights: [1, 1, 1, 2], limit: 8, quantum: 1500 };
