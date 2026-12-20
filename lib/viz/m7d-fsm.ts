// Interface state machine (with an optional transmit queue), as a table: next = table[state][event].
// A teaching model loosely based on how a network interface combines admin state and carrier (link) state.
import { DsStep, Rec, deep } from '../ds/oplab';

export const STATES = ['ADMIN_DOWN', 'DOWN', 'UP'] as const;
export type St = typeof STATES[number];
export const EVENTS = ['admin_up', 'admin_down', 'link_up', 'link_down', 'tx'] as const;
export type Ev = typeof EVENTS[number];
export const QCAP = 4;

/** Table entries: the next state ("carrier?" means UP if carrier is set, else DOWN) and the action. */
export const TABLE: Record<St, Record<Ev, { next: St | 'carrier?'; action: string }>> = {
  ADMIN_DOWN: {
    admin_up: { next: 'carrier?', action: 'enable; carrier ? UP : DOWN' },
    admin_down: { next: 'ADMIN_DOWN', action: 'ignore' },
    link_up: { next: 'ADMIN_DOWN', action: 'carrier = 1' },
    link_down: { next: 'ADMIN_DOWN', action: 'carrier = 0' },
    tx: { next: 'ADMIN_DOWN', action: 'drop packet' },
  },
  DOWN: {
    admin_up: { next: 'DOWN', action: 'ignore' },
    admin_down: { next: 'ADMIN_DOWN', action: 'flush queue' },
    link_up: { next: 'UP', action: 'carrier = 1; drain queue' },
    link_down: { next: 'DOWN', action: 'ignore' },
    tx: { next: 'DOWN', action: 'enqueue' },
  },
  UP: {
    admin_up: { next: 'UP', action: 'ignore' },
    admin_down: { next: 'ADMIN_DOWN', action: 'flush queue' },
    link_up: { next: 'UP', action: 'ignore' },
    link_down: { next: 'DOWN', action: 'carrier = 0; stop queue' },
    tx: { next: 'UP', action: 'transmit' },
  },
};

export interface FsmS {
  state: St; carrier: boolean; queue: (number | null)[]; head: number; count: number;
  nextId: number; sent: number[]; dropped: number; cell: [St, Ev] | null; history: string[];
}
export const newFsm = (): FsmS => ({ state: 'ADMIN_DOWN', carrier: false, queue: Array(QCAP).fill(null), head: 0, count: 0, nextId: 1, sent: [], dropped: 0, cell: null, history: [] });

export function traceFsm(s0: FsmS, ev: Ev, withQueue = true): DsStep<FsmS>[] {
  const R = new Rec<FsmS>({ ...deep(s0), cell: null }, deep);
  const s = R.s;
  const from = s.state;
  R.step(`Event ${ev} arrives while the interface is ${from}.`);
  const e = TABLE[from][ev];
  s.cell = [from, ev];
  const nextName = e.next === 'carrier?' ? (s.carrier ? 'UP' : 'DOWN') : e.next;
  R.step(`Look up table[${from}][${ev}]: action "${e.action}", next state ${e.next === 'carrier?' ? `depends on carrier (carrier is ${s.carrier ? 1 : 0}, so ${nextName})` : e.next}. One array lookup replaces a chain of if/else.`);
  const deq = () => { const id = s.queue[s.head]!; s.queue[s.head] = null; s.head = (s.head + 1) % QCAP; s.count--; return id; };
  switch (e.action) {
    case 'ignore':
      R.step(`"ignore": the event means nothing in state ${from} (it is already ${ev.startsWith('admin') ? 'in that admin state' : 'in that link state'}). Handling it explicitly keeps the machine total: every (state, event) pair has an entry.`, { tone: 'ok' });
      return R.steps;
    case 'carrier = 1': s.carrier = true; R.step('Action: remember carrier = 1. The interface is administratively down, so it stays ADMIN_DOWN.'); break;
    case 'carrier = 0': s.carrier = false; R.step('Action: remember carrier = 0. Still ADMIN_DOWN.'); break;
    case 'drop packet': {
      const id = s.nextId++; s.dropped++;
      R.step(`Action: the interface is disabled, so packet #${id} is dropped (drop counter ${s.dropped}).`, { tone: 'warn' });
      break;
    }
    case 'enqueue': {
      const id = s.nextId++;
      if (s.count === QCAP) { s.dropped++; R.step(`Action: no link, so the packet must wait, but the queue is full (${QCAP}/${QCAP}). Packet #${id} is tail-dropped (drop counter ${s.dropped}).`, { tone: 'warn' }); }
      else {
        const tail = (s.head + s.count) % QCAP; s.queue[tail] = id; s.count++;
        R.step(`Action: no link yet, so packet #${id} waits in the queue at slot ${tail} (${s.count}/${QCAP}).`, { hl: [tail] });
      }
      break;
    }
    case 'transmit': {
      const id = s.nextId++; s.sent.push(id);
      R.step(`Action: the link is up and the queue is empty, so packet #${id} goes straight to the wire.`, { tone: 'ok' });
      break;
    }
    case 'enable; carrier ? UP : DOWN':
      R.step(`Action: the interface is enabled. Guard: carrier is ${s.carrier ? '1, so the link is already there' : '0, so it must wait for link_up'}.`); break;
    case 'flush queue': {
      const n = s.count;
      while (s.count) deq();
      s.dropped += n;
      R.step(n ? `Action: flush the queue: ${n} waiting packet${n > 1 ? 's are' : ' is'} freed and counted as dropped. A disabled interface must not send old traffic later.` : 'Action: flush the queue (it is empty).', { tone: n ? 'warn' : undefined });
      break;
    }
    case 'carrier = 0; stop queue':
      s.carrier = false;
      R.step('Action: carrier = 0, stop the queue. Packets already queued stay; new ones will queue until the link returns.'); break;
    case 'carrier = 1; drain queue':
      s.carrier = true;
      R.step(`Action: carrier = 1, wake the queue.${s.count ? '' : ' It is empty.'}`);
      break;
  }
  s.state = nextName;
  s.history.push(`${from} --${ev}--> ${nextName}`);
  R.step(from === nextName ? `State stays ${from}.` : `State changes: ${from} → ${nextName}.`, { tone: 'ok' });
  if (withQueue && e.action === 'carrier = 1; drain queue') {
    while (s.count) {
      const slot = s.head; const id = deq(); s.sent.push(id);
      R.step(`Drain: packet #${id} leaves slot ${slot} for the wire, oldest first (FIFO). ${s.count} left.`, { tone: 'ok', hl: [slot] });
    }
  }
  return R.steps;
}
