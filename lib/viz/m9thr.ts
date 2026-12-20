// Thread interleaving model for the m9-threads lab. Each thread is a list of small steps (one
// machine-level action each); a schedule says which thread runs the next step. Mutexes, condition
// variables, atomics and (optionally) per-thread store buffers follow POSIX / x86-64 rules in
// simplified form: one step = one indivisible action.

export type Op =
  | { op: 'load'; reg: string; v: string }                 // reg = v   (reads memory)
  | { op: 'add'; reg: string; n: number }                  // reg += n  (inside the CPU)
  | { op: 'store'; v: string; reg: string }                // v = reg   (writes memory)
  | { op: 'set'; v: string; n: number }                    // v = n
  | { op: 'fadd'; v: string; n: number }                   // atomic_fetch_add(&v, n)
  | { op: 'lock'; m: string }
  | { op: 'unlock'; m: string }
  | { op: 'cwait'; cv: string; m: string; v: string }      // while (v == 0) pthread_cond_wait(cv, m)
  | { op: 'signal'; cv: string }
  | { op: 'fence' };
export interface ThreadDef { name: string; code: { c: string; op: Op }[] }
export interface Scenario {
  id: string; label: string; vars: Record<string, number>; threads: ThreadDef[];
  storeBuffer?: boolean; schedule: string; alt?: string; check: (mem: Record<string, number>, regs: Record<string, number>[]) => { ok: boolean; text: string };
  intro: string;
}

export type TStatus = 'ready' | 'blocked' | 'sleeping' | 'relock' | 'done';
export interface TState { pc: number; regs: Record<string, number>; status: TStatus; buf: { v: string; n: number }[]; why?: string }
export interface ThrState { mem: Record<string, number>; owner: Record<string, number | null>; cvq: Record<string, number[]>; th: TState[] }
export interface ThrStep { tok: string; tid: number; line: number; note: string; tone?: 'ok' | 'warn' | 'err'; st: ThrState; changedVars: string[] }

const S = (c: string, op: Op) => ({ c, op });
const inc = (name: string): ThreadDef => ({ name, code: [S('r = count;      // load', { op: 'load', reg: 'r', v: 'count' }), S('r = r + 1;      // add', { op: 'add', reg: 'r', n: 1 }), S('count = r;      // store', { op: 'store', v: 'count', reg: 'r' })] });
const locked = (name: string): ThreadDef => ({ name, code: [S('lock(&m);', { op: 'lock', m: 'm' }), ...inc(name).code, S('unlock(&m);', { op: 'unlock', m: 'm' })] });

export const SCENARIOS: Scenario[] = [
  { id: 'race', label: 'Race: count++ without a lock', vars: { count: 0 }, threads: [inc('T1'), inc('T2')], schedule: '1 2 1 2 1 2', alt: '1 1 1 2 2 2',
    intro: 'Both threads run count++, which the CPU does as load, add, store. Choose who runs each step.',
    check: m => ({ ok: m.count === 2, text: `count = ${m.count} (two increments should give 2)` }) },
  { id: 'mutex', label: 'Fix 1: a mutex around count++', vars: { count: 0 }, threads: [locked('T1'), locked('T2')], schedule: '1 2 1 2 1 2 1 1 2 2 2 2 2', alt: '1 1 1 1 1 2 2 2 2 2',
    intro: 'The same increment, but each thread must hold mutex m. A thread that finds m taken is blocked.',
    check: m => ({ ok: m.count === 2, text: `count = ${m.count}` }) },
  { id: 'atomic', label: 'Fix 2: one atomic step', vars: { count: 0 }, threads: [{ name: 'T1', code: [S('atomic_fetch_add(&count, 1);', { op: 'fadd', v: 'count', n: 1 })] }, { name: 'T2', code: [S('atomic_fetch_add(&count, 1);', { op: 'fadd', v: 'count', n: 1 })] }], schedule: '1 2', alt: '2 1',
    intro: 'atomic_fetch_add does load, add and store as ONE indivisible step (on x86-64 a lock-prefixed instruction such as lock add or lock xadd). No schedule can split it.',
    check: m => ({ ok: m.count === 2, text: `count = ${m.count}` }) },
  { id: 'deadlock', label: 'Deadlock: opposite lock order', vars: { a: 100, b: 0 },
    threads: [
      { name: 'T1', code: [S('lock(&A);', { op: 'lock', m: 'A' }), S('lock(&B);', { op: 'lock', m: 'B' }), S('a = a - 10; ...', { op: 'fadd', v: 'a', n: -10 }), S('unlock(&B);', { op: 'unlock', m: 'B' }), S('unlock(&A);', { op: 'unlock', m: 'A' })] },
      { name: 'T2', code: [S('lock(&B);', { op: 'lock', m: 'B' }), S('lock(&A);', { op: 'lock', m: 'A' }), S('b = b + 10; ...', { op: 'fadd', v: 'b', n: 10 }), S('unlock(&A);', { op: 'unlock', m: 'A' }), S('unlock(&B);', { op: 'unlock', m: 'B' })] },
    ], schedule: '1 2 1 2', alt: '1 1 1 1 1 2 2 2 2 2',
    intro: 'T1 locks A then B; T2 locks B then A. Some schedules work, some freeze forever.',
    check: m => ({ ok: m.a === 90 && m.b === 10, text: `a = ${m.a}, b = ${m.b}` }) },
  { id: 'order', label: 'Fix: same lock order', vars: { a: 100, b: 0 },
    threads: [
      { name: 'T1', code: [S('lock(&A);', { op: 'lock', m: 'A' }), S('lock(&B);', { op: 'lock', m: 'B' }), S('a = a - 10; ...', { op: 'fadd', v: 'a', n: -10 }), S('unlock(&B);', { op: 'unlock', m: 'B' }), S('unlock(&A);', { op: 'unlock', m: 'A' })] },
      { name: 'T2', code: [S('lock(&A);', { op: 'lock', m: 'A' }), S('lock(&B);', { op: 'lock', m: 'B' }), S('b = b + 10; ...', { op: 'fadd', v: 'b', n: 10 }), S('unlock(&B);', { op: 'unlock', m: 'B' }), S('unlock(&A);', { op: 'unlock', m: 'A' })] },
    ], schedule: '1 2 1 2 1 2 1 1 2 2 2 2 2', alt: '2 1 2 1 2 1 2 2 1 1 1 1 1',
    intro: 'Both threads take A before B. Whoever gets A first finishes; the other waits for A, never while holding B.',
    check: m => ({ ok: m.a === 90 && m.b === 10, text: `a = ${m.a}, b = ${m.b}` }) },
  { id: 'condvar', label: 'Condition variable hand-off', vars: { ready: 0, data: 0 },
    threads: [
      { name: 'consumer', code: [S('lock(&m);', { op: 'lock', m: 'm' }), S('while (!ready) cond_wait(&cv, &m);', { op: 'cwait', cv: 'cv', m: 'm', v: 'ready' }), S('r = data;', { op: 'load', reg: 'r', v: 'data' }), S('unlock(&m);', { op: 'unlock', m: 'm' })] },
      { name: 'producer', code: [S('lock(&m);', { op: 'lock', m: 'm' }), S('data = 42;', { op: 'set', v: 'data', n: 42 }), S('ready = 1;', { op: 'set', v: 'ready', n: 1 }), S('cond_signal(&cv);', { op: 'signal', cv: 'cv' }), S('unlock(&m);', { op: 'unlock', m: 'm' })] },
    ], schedule: '1 1 2 2 2 2 1 2 1 1 1', alt: '2 2 2 2 2 1 1 1 1',
    intro: 'The consumer must not read data before the producer has written it. It sleeps on a condition variable instead of spinning.',
    check: (_m, r) => ({ ok: r[0].r === 42, text: `consumer read r = ${r[0].r ?? '(nothing yet)'}` }) },
  { id: 'sb', label: 'Store buffer: both read 0', vars: { x: 0, y: 0 }, storeBuffer: true,
    threads: [
      { name: 'T1 (CPU 0)', code: [S('x = 1;          // relaxed store', { op: 'set', v: 'x', n: 1 }), S('r1 = y;         // relaxed load', { op: 'load', reg: 'r1', v: 'y' })] },
      { name: 'T2 (CPU 1)', code: [S('y = 1;          // relaxed store', { op: 'set', v: 'y', n: 1 }), S('r2 = x;         // relaxed load', { op: 'load', reg: 'r2', v: 'x' })] },
    ], schedule: '1 2 1 2 d1 d2', alt: '1 d1 2 d2 1 2',
    intro: 'Each CPU puts its stores in a private store buffer and drains them to memory later. Loads read memory (or their own buffer). Steps d1 / d2 drain a CPU\'s buffer.',
    check: (_m, r) => ({ ok: !(r[0].r1 === 0 && r[1].r2 === 0), text: `r1 = ${r[0].r1 ?? '?'}, r2 = ${r[1].r2 ?? '?'}${r[0].r1 === 0 && r[1].r2 === 0 ? ' — both 0, impossible in any one-at-a-time order' : ''}` }) },
  { id: 'fence', label: 'Fix: a full fence', vars: { x: 0, y: 0 }, storeBuffer: true,
    threads: [
      { name: 'T1 (CPU 0)', code: [S('x = 1;', { op: 'set', v: 'x', n: 1 }), S('atomic_thread_fence(seq_cst);', { op: 'fence' }), S('r1 = y;', { op: 'load', reg: 'r1', v: 'y' })] },
      { name: 'T2 (CPU 1)', code: [S('y = 1;', { op: 'set', v: 'y', n: 1 }), S('atomic_thread_fence(seq_cst);', { op: 'fence' }), S('r2 = x;', { op: 'load', reg: 'r2', v: 'x' })] },
    ], schedule: '1 2 1 2 1 2', alt: '1 1 1 2 2 2',
    intro: 'A seq_cst fence (on x86-64: mfence or a locked instruction) waits until the CPU\'s store buffer is empty before any later load runs.',
    check: (_m, r) => ({ ok: !(r[0].r1 === 0 && r[1].r2 === 0), text: `r1 = ${r[0].r1 ?? '?'}, r2 = ${r[1].r2 ?? '?'}` }) },
];

export function initialThr(sc: Scenario): ThrState {
  const owner: Record<string, number | null> = {};
  for (const t of sc.threads) for (const s of t.code) if ('m' in s.op) owner[s.op.m] = null;
  return { mem: { ...sc.vars }, owner, cvq: {}, th: sc.threads.map(() => ({ pc: 0, regs: {}, status: 'ready', buf: [] })) };
}

const clone = (s: ThrState): ThrState => JSON.parse(JSON.stringify(s));

/** Value a thread sees when it loads v: its own newest buffered store, else memory. */
function seen(st: ThrState, tid: number, v: string) {
  const b = st.th[tid].buf.filter(e => e.v === v);
  return b.length ? { n: b[b.length - 1].n, from: 'its own store buffer' } : { n: st.mem[v], from: 'memory' };
}

export function parseSchedule(text: string, nThreads: number): { toks: string[]; error?: string } {
  const toks = text.trim().split(/[\s,]+/).filter(Boolean);
  for (const t of toks) {
    const m = /^(d?)(\d+)$/.exec(t);
    if (!m || Number(m[2]) < 1 || Number(m[2]) > nThreads) return { toks: [], error: `"${t}" is not a thread number (1–${nThreads})${nThreads ? ', or d1/d2 to drain a store buffer' : ''}` };
  }
  return { toks };
}

/** Run a schedule. Tokens: "1", "2" = let that thread take one step; "d1", "d2" = drain that CPU's store buffer. */
export function runSchedule(sc: Scenario, schedule: string): { steps: ThrStep[]; final: ThrState; error?: string; deadlock: boolean } {
  const { toks, error } = parseSchedule(schedule, sc.threads.length);
  let st = initialThr(sc);
  const steps: ThrStep[] = [];
  if (error) return { steps, final: st, error, deadlock: false };
  let deadlock = false;
  for (const tok of toks) {
    const s2 = clone(st);
    const r = step(sc, s2, tok);
    st = s2;
    steps.push({ tok, ...r, st: clone(s2) });
    const live = st.th.filter(t => t.status !== 'done');
    if (live.length && live.every(t => t.status === 'blocked' || t.status === 'sleeping')) {
      const stuck = live.every(t => t.status === 'blocked');
      if (stuck) { deadlock = true; steps[steps.length - 1].note += ' DEADLOCK: every unfinished thread is waiting for a lock that another waiting thread holds. Nothing can ever run again.'; steps[steps.length - 1].tone = 'err'; break; }
    }
  }
  return { steps, final: st, deadlock };
}

function step(sc: Scenario, st: ThrState, tok: string): Omit<ThrStep, 'tok' | 'st'> {
  const drain = tok.startsWith('d');
  const tid = Number(tok.replace('d', '')) - 1;
  const T = st.th[tid]; const name = sc.threads[tid].name;
  if (drain) {
    if (!sc.storeBuffer) return { tid, line: T.pc, note: `This scenario has no store buffers; d${tid + 1} does nothing.`, changedVars: [] };
    if (!T.buf.length) return { tid, line: T.pc, note: `${name}'s store buffer is empty: nothing to drain.`, changedVars: [] };
    const e = T.buf.shift()!; st.mem[e.v] = e.n;
    return { tid, line: T.pc, note: `${name}'s store buffer drains: ${e.v} = ${e.n} reaches memory. Only now can the other CPU see it.`, changedVars: [e.v] };
  }
  if (T.status === 'done') return { tid, line: T.pc, note: `${name} has finished; this step is skipped.`, changedVars: [] };
  const ins = sc.threads[tid].code[T.pc]; const op = ins.op;
  const advance = () => { T.pc++; if (T.pc >= sc.threads[tid].code.length) { T.status = 'done'; } };
  const line = T.pc;

  if (T.status === 'sleeping') return { tid, line, note: `${name} is asleep on the condition variable; it cannot run until another thread signals.`, tone: 'warn', changedVars: [] };

  switch (op.op) {
    case 'load': {
      const v = seen(st, tid, op.v); T.regs[op.reg] = v.n; advance();
      return { tid, line, note: `${name}: ${op.reg} = ${op.v} reads ${v.n} from ${v.from}.${sc.storeBuffer && v.from === 'memory' ? ' Stores still sitting in the OTHER CPU\'s buffer are invisible here.' : ''}`, changedVars: [] };
    }
    case 'add': T.regs[op.reg] = (T.regs[op.reg] ?? 0) + op.n; advance();
      return { tid, line, note: `${name}: ${op.reg} = ${T.regs[op.reg]}. This happens in the thread's own register: memory still says count = ${st.mem.count}.`, changedVars: [] };
    case 'store': { const old = st.mem[op.v]; st.mem[op.v] = T.regs[op.reg]; advance();
      return { tid, line, note: `${name}: writes ${T.regs[op.reg]} to ${op.v} (was ${old}).${old === T.regs[op.reg] ? ' The value did not change: another thread\'s increment has been overwritten — a LOST UPDATE.' : ''}`, tone: old === T.regs[op.reg] ? 'err' : undefined, changedVars: [op.v] }; }
    case 'set':
      if (sc.storeBuffer) { T.buf.push({ v: op.v, n: op.n }); advance(); return { tid, line, note: `${name}: the store ${op.v} = ${op.n} goes into ${name}'s store buffer, not yet into memory. The CPU continues without waiting.`, changedVars: [] }; }
      st.mem[op.v] = op.n; advance(); return { tid, line, note: `${name}: ${op.v} = ${op.n}.`, changedVars: [op.v] };
    case 'fadd': { const old = st.mem[op.v]; st.mem[op.v] = old + op.n; advance();
      return { tid, line, note: `${name}: ${op.v} goes from ${old} to ${st.mem[op.v]} in one indivisible step: no other thread can run in the middle of it.`, tone: 'ok', changedVars: [op.v] }; }
    case 'fence': {
      const n = T.buf.length; for (const e of T.buf) st.mem[e.v] = e.n; T.buf = []; advance();
      return { tid, line, note: `${name}: the fence waits until the store buffer is empty${n ? ` (${n} store(s) written to memory now)` : ' (it already was)'}. Later loads cannot run ahead of earlier stores.`, tone: 'ok', changedVars: [] };
    }
    case 'lock': {
      const o = st.owner[op.m];
      if (o === null) { st.owner[op.m] = tid; T.status = 'ready'; T.why = undefined; advance(); return { tid, line, note: `${name} locks ${op.m}: it was free, now ${name} owns it.`, changedVars: [] }; }
      if (o === tid) { T.status = 'blocked'; T.why = `waits for ${op.m}, which it holds itself`; return { tid, line, note: `${name} already holds ${op.m}. A default mutex is not recursive: locking it again never succeeds (glibc's default mutex blocks forever).`, tone: 'err', changedVars: [] }; }
      T.status = 'blocked'; T.why = `waits for ${op.m} (held by ${sc.threads[o].name})`;
      return { tid, line, note: `${name} tries to lock ${op.m}, but ${sc.threads[o].name} holds it. ${name} is BLOCKED: the kernel puts it to sleep (futex wait) and it retries when the owner unlocks.`, tone: 'warn', changedVars: [] };
    }
    case 'unlock': {
      st.owner[op.m] = null; advance();
      const waiters = st.th.map((t, k) => ({ t, k, o: sc.threads[k].code[t.pc]?.op })).filter(({ t, k, o }) =>
        k !== tid && t.status === 'blocked' && o && (o.op === 'lock' || o.op === 'cwait') && o.m === op.m);
      waiters.forEach(({ t, o }) => { t.status = o!.op === 'cwait' ? 'relock' : 'ready'; t.why = undefined; });
      return { tid, line, note: `${name} unlocks ${op.m}.${waiters.length ? ` ${waiters.map(w => sc.threads[w.k].name).join(', ')} wakes up and will try again.` : ''}`, changedVars: [] };
    }
    case 'signal': {
      const q = st.cvq[op.cv] ?? []; const w = q.shift(); st.cvq[op.cv] = q; advance();
      if (w === undefined) return { tid, line, note: `${name} signals ${op.cv}, but nobody is waiting. The signal is not remembered — that is why the waiter must check a condition variable (ready), not rely on the signal itself.`, changedVars: [] };
      st.th[w].status = 'relock'; st.th[w].why = 'woken; must re-lock the mutex';
      return { tid, line, note: `${name} signals ${op.cv}: ${sc.threads[w].name} wakes up. Before cond_wait returns it must lock the mutex again, which ${name} still holds.`, tone: 'ok', changedVars: [] };
    }
    case 'cwait': {
      if (T.status === 'relock' || T.status === 'blocked') {
        const o = st.owner[op.m];
        if (o !== null && o !== tid) { T.status = 'blocked'; T.why = `woken, waits for ${op.m}`; return { tid, line, note: `${name} was woken but ${op.m} is still held by ${sc.threads[o].name}; it waits for the mutex.`, tone: 'warn', changedVars: [] }; }
        st.owner[op.m] = tid; T.status = 'ready'; T.why = undefined;
        if (st.mem[op.v] === 0) { st.owner[op.m] = null; T.status = 'sleeping'; (st.cvq[op.cv] ??= []).push(tid); return { tid, line, note: `${name} re-locked ${op.m} but ${op.v} is still 0 (a spurious or stolen wake-up), so the while loop waits again.`, tone: 'warn', changedVars: [] }; }
        advance(); return { tid, line, note: `${name} re-locked ${op.m}, cond_wait returned, and the while loop re-checks: ${op.v} = ${st.mem[op.v]}, so it continues.`, tone: 'ok', changedVars: [] };
      }
      if (st.mem[op.v] !== 0) { advance(); return { tid, line, note: `${name}: ${op.v} is already ${st.mem[op.v]}, so it does not wait at all.`, changedVars: [] }; }
      st.owner[op.m] = null; T.status = 'sleeping'; T.why = `asleep on ${op.cv}`; (st.cvq[op.cv] ??= []).push(tid);
      return { tid, line, note: `${name}: ${op.v} is 0, so it calls cond_wait. In ONE atomic step it unlocks ${op.m} and goes to sleep on ${op.cv} — no signal can slip in between.`, tone: 'warn', changedVars: [] };
    }
  }
}
