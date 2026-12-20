// Module 8 process and scheduler labs. Teaching models:
//  - the process life cycle as a state machine, with the task_struct fields that change;
//  - a scheduler timeline on 1-ms ticks comparing round-robin, a CFS-like "lowest vruntime first"
//    weighted fair scheduler, and an EEVDF-like "earliest eligible virtual deadline first" scheduler;
//  - the steps of one context switch.
// The nice-to-weight table is the kernel's real sched_prio_to_weight table. Everything else is simplified:
// no wake-ups or sleeping tasks in the timeline, a fixed request size, no load balancing between CPUs.

/* ---------------- process states ---------------- */

export type PState = 'new' | 'ready' | 'running' | 'sleeping' | 'zombie' | 'gone';
export type PEvent = 'fork' | 'dispatch' | 'preempt' | 'block' | 'wake' | 'exit' | 'wait';

/** What `ps` / /proc/<pid>/stat shows for each model state. Linux shows both ready and running as R. */
export const LETTER: Record<PState, string> = { new: '-', ready: 'R', running: 'R', sleeping: 'S', zombie: 'Z', gone: '-' };

export const TRANSITIONS: Record<PEvent, { from: PState; to: PState; label: string; why: string }> = {
  fork: { from: 'new', to: 'ready', label: 'fork() done', why: 'fork() built a task_struct for the child (a copy of the parent\'s) and put it on a run queue. It is runnable but not yet on a CPU.' },
  dispatch: { from: 'ready', to: 'running', label: 'scheduled', why: 'The scheduler picked this task: the CPU loads its saved registers and runs its code.' },
  preempt: { from: 'running', to: 'ready', label: 'preempted', why: 'A timer interrupt found that the task used its time slice (or a more urgent task woke up). The task is still runnable; it just waits for its next turn. This is an involuntary context switch.' },
  block: { from: 'running', to: 'sleeping', label: 'blocks', why: 'The task asked for something that is not ready (read() on an empty pipe, sleep(), waiting for disk). The kernel marks it TASK_INTERRUPTIBLE and takes it off the run queue: it uses no CPU while it waits. This is a voluntary context switch.' },
  wake: { from: 'sleeping', to: 'ready', label: 'woken', why: 'The event arrived (data, timer, signal). The kernel marks the task TASK_RUNNING and puts it back on a run queue. It still has to wait to be scheduled.' },
  exit: { from: 'running', to: 'zombie', label: 'exit()', why: 'The task called exit(). The kernel frees its memory and closes its files, but keeps a small task_struct holding the exit status until the parent asks for it. A zombie uses no CPU and no memory pages, only a PID and a descriptor.' },
  wait: { from: 'zombie', to: 'gone', label: 'parent wait()s', why: 'The parent called wait()/waitpid(): it receives the exit status and the kernel frees the last of the task_struct. The PID can be reused.' },
};

export interface TaskFields {
  pid: number;
  ppid: number;
  state: PState;
  kstate: string;          // the kernel's name for the state
  onRq: boolean;           // on a run queue?
  nvcsw: number;           // voluntary context switches
  nivcsw: number;          // involuntary context switches
  exitCode: number | null;
}

export interface ProcModel { t: TaskFields; history: PEvent[] }

const KSTATE: Record<PState, string> = {
  new: '(being created)', ready: 'TASK_RUNNING', running: 'TASK_RUNNING', sleeping: 'TASK_INTERRUPTIBLE', zombie: 'EXIT_ZOMBIE', gone: '(freed)',
};

/** Example PIDs: the child 4242 of parent 4200. */
export function newProc(): ProcModel {
  return { t: { pid: 4242, ppid: 4200, state: 'new', kstate: KSTATE.new, onRq: false, nvcsw: 0, nivcsw: 0, exitCode: null }, history: [] };
}

export function allowed(s: PState): PEvent[] {
  return (Object.keys(TRANSITIONS) as PEvent[]).filter(e => TRANSITIONS[e].from === s);
}

/** Apply one event. Returns the new model, or an error message when the event cannot happen in this state. */
export function applyEvent(m: ProcModel, e: PEvent, exitCode = 0): { m: ProcModel; ok: boolean; note: string } {
  const tr = TRANSITIONS[e];
  if (tr.from !== m.t.state) {
    return { m, ok: false, note: `"${e}" cannot happen now: the task is ${m.t.state}. From ${m.t.state} the possible events are: ${allowed(m.t.state).join(', ') || 'none'}.` };
  }
  const t: TaskFields = { ...m.t, state: tr.to, kstate: KSTATE[tr.to], onRq: tr.to === 'ready' || tr.to === 'running' };
  if (e === 'preempt') t.nivcsw++;
  if (e === 'block') t.nvcsw++;
  if (e === 'exit') t.exitCode = exitCode;
  return { m: { t, history: [...m.history, e] }, ok: true, note: tr.why };
}

/* ---------------- scheduler timeline ---------------- */

/** The kernel's nice → weight table (kernel/sched/core.c, sched_prio_to_weight), for nice -20 .. 19. */
export const NICE_TO_WEIGHT = [
  88761, 71755, 56483, 46273, 36291, 29154, 23254, 18705, 14949, 11916,
  9548, 7620, 6100, 4904, 3906, 3121, 2501, 1991, 1586, 1277,
  1024, 820, 655, 526, 423, 335, 272, 215, 172, 137,
  110, 87, 70, 56, 45, 36, 29, 23, 18, 15,
];
export const weightOf = (nice: number) => NICE_TO_WEIGHT[Math.max(-20, Math.min(19, Math.round(nice))) + 20];

export type Algo = 'rr' | 'cfs' | 'eevdf';
export const ALGO_NAME: Record<Algo, string> = {
  rr: 'Round-robin',
  cfs: 'CFS-like (lowest vruntime)',
  eevdf: 'EEVDF-like (earliest eligible deadline)',
};

export interface SchedTask { name: string; burst: number; nice: number; cpus?: number[] }
export interface Slice { cpu: number; task: number; start: number; end: number; why: string; vr: number[]; switched: boolean }
export interface SchedResult { slices: Slice[]; cpuOf: number[]; finish: number[]; switches: number; length: number }

const r2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Run the tasks to completion. All tasks are runnable at t = 0 and never sleep.
 * Each task is placed once on the allowed CPU with the least total work (no migration afterwards).
 * Every decision runs the chosen task for up to `quantum` ms.
 */
export function simulate(tasks: SchedTask[], algo: Algo, quantum: number, ncpu: number): SchedResult {
  const q = Math.max(1, Math.round(quantum));
  const cpuOf: number[] = [];
  const load = new Array(ncpu).fill(0);
  tasks.forEach((t, k) => {
    const ok = (t.cpus && t.cpus.length ? t.cpus : [...Array(ncpu).keys()]).filter(c => c >= 0 && c < ncpu);
    const choice = ok.length ? ok.reduce((b, c) => (load[c] < load[b] ? c : b), ok[0]) : -1;
    cpuOf[k] = choice;
    if (choice >= 0) load[choice] += t.burst;
  });
  const left = tasks.map(t => t.burst);
  const vr = tasks.map(() => 0);
  const w = tasks.map(t => weightOf(t.nice));
  const finish = tasks.map(() => -1);
  const slices: Slice[] = [];
  let switches = 0, length = 0;

  for (let c = 0; c < ncpu; c++) {
    const mine = tasks.map((_, k) => k).filter(k => cpuOf[k] === c && left[k] > 0);
    const rr = [...mine];
    let t = 0, prev = -1;
    while (mine.some(k => left[k] > 0)) {
      const live = mine.filter(k => left[k] > 0);
      let pick: number, why: string;
      if (algo === 'rr') {
        while (left[rr[0]] <= 0) rr.shift();
        pick = rr.shift()!;
        why = `Round-robin: ${tasks[pick].name} is at the head of the queue. Nice values are ignored; everyone gets the same ${q} ms turn.`;
      } else if (algo === 'cfs') {
        pick = live.reduce((b, k) => (vr[k] < vr[b] ? k : b), live[0]);
        why = `Lowest vruntime wins: ${tasks[pick].name} has ${r2(vr[pick])} (others: ${live.filter(k => k !== pick).map(k => `${tasks[k].name} ${r2(vr[k])}`).join(', ') || 'none'}).`;
      } else {
        const W = live.reduce((s, k) => s + w[k], 0);
        const V = live.reduce((s, k) => s + w[k] * vr[k], 0) / W;           // weighted average vruntime
        const eligible = live.filter(k => vr[k] <= V + 1e-9);                 // lag >= 0: owed CPU time
        const dl = (k: number) => vr[k] + (q * 1024) / w[k];                  // virtual deadline of the next request
        pick = eligible.reduce((b, k) => (dl(k) < dl(b) ? k : b), eligible[0]);
        why = `Average vruntime V = ${r2(V)}. Eligible (vruntime ≤ V): ${eligible.map(k => tasks[k].name).join(', ')}. Earliest virtual deadline: ${tasks[pick].name} (${r2(dl(pick))}).`;
      }
      const run = Math.min(q, left[pick]);
      left[pick] -= run;
      vr[pick] += (run * 1024) / w[pick];
      const switched = prev !== -1 && prev !== pick;
      if (switched) switches++;
      slices.push({ cpu: c, task: pick, start: t, end: t + run, why, vr: vr.map(r2), switched });
      t += run;
      prev = pick;
      if (left[pick] === 0) finish[pick] = t;
      else if (algo === 'rr') rr.push(pick);
    }
    length = Math.max(length, t);
  }
  slices.sort((a, b) => a.start - b.start || a.cpu - b.cpu);
  return { slices, cpuOf, finish, switches, length };
}

/** CPU time each task received in [0, until). */
export function cpuTime(res: SchedResult, ntasks: number, until: number): number[] {
  const got = new Array(ntasks).fill(0);
  for (const s of res.slices) got[s.task] += Math.max(0, Math.min(s.end, until) - s.start);
  return got;
}

/* ---------------- one context switch ---------------- */

export interface CtxStep { title: string; note: string; cpu: Record<string, string>; savedA: Record<string, string>; changed: string[]; kernel: boolean }

/**
 * The steps of switching the CPU from task A to task B on x86-64 Linux (simplified).
 * Register values are EXAMPLES. `sameProcess`: A and B are threads of one process (no CR3 change).
 */
export function contextSwitchSteps(a: string, b: string, sameProcess: boolean): CtxStep[] {
  const userA = { RIP: '0x5555555551a9', RSP: '0x7ffc8e2a1f40', RAX: '0x2a', CR3: '0x1a2b3000', CPL: '3' };
  const kA = { RIP: 'kernel', RSP: '0xffffc90000a3fe58', RAX: '0x2a', CR3: '0x1a2b3000', CPL: '0' };
  const userB = { RIP: '0x55555555527e', RSP: sameProcess ? '0x7fffe7ffeea0' : '0x7ffd17c09b30', RAX: '0x7', CR3: sameProcess ? '0x1a2b3000' : '0x2c4d5000', CPL: '3' };
  const none = { RIP: '—', RSP: '—', RAX: '—' };
  return [
    { title: `${a} is running`, kernel: false, cpu: userA, savedA: none, changed: [],
      note: `${a} runs in user mode (CPL 3). Its state is just the contents of the CPU registers; the values shown are examples.` },
    { title: 'Timer interrupt', kernel: true, cpu: kA, savedA: { RIP: userA.RIP, RSP: userA.RSP, RAX: userA.RAX }, changed: ['RIP', 'RSP', 'CPL'],
      note: `The local timer fires. The CPU switches to ring 0 and to ${a}'s kernel stack, and the entry code pushes ${a}'s user registers there (struct pt_regs). Nothing is lost: ${a} can be resumed later exactly where it stopped.` },
    { title: 'Scheduler decides', kernel: true, cpu: kA, savedA: { RIP: userA.RIP, RSP: userA.RSP, RAX: userA.RAX }, changed: [],
      note: `The tick handler charges ${a} for the time it ran and sees it should give up the CPU, so it sets the need-resched flag. On the way back to user mode the kernel calls schedule(), which picks ${b} from the run queue.` },
    { title: sameProcess ? 'Same address space' : 'Switch address space', kernel: true, cpu: { ...kA, CR3: userB.CR3 }, savedA: { RIP: userA.RIP, RSP: userA.RSP, RAX: userA.RAX }, changed: sameProcess ? [] : ['CR3'],
      note: sameProcess
        ? `${a} and ${b} are threads of the same process: they share one set of page tables, so CR3 stays the same. This makes thread switches cheaper.`
        : `switch_mm() loads ${b}'s page-table root into CR3. From now on every virtual address means ${b}'s memory. PCID tags let the CPU keep both processes' TLB entries instead of flushing them all.` },
    { title: 'Swap kernel stacks', kernel: true, cpu: { ...kA, RSP: '0xffffc90000b17e58', CR3: userB.CR3 }, savedA: { RIP: userA.RIP, RSP: userA.RSP, RAX: userA.RAX }, changed: ['RSP'],
      note: `switch_to() saves ${a}'s callee-saved registers and kernel stack pointer in its task_struct (thread.sp), and loads ${b}'s. The CPU is now executing on ${b}'s kernel stack: the "return" from here continues where ${b} stopped last time it was switched out.` },
    { title: `Return to ${b}`, kernel: false, cpu: userB, savedA: { RIP: userA.RIP, RSP: userA.RSP, RAX: userA.RAX }, changed: ['RIP', 'RSP', 'RAX', 'CPL', ...(sameProcess ? [] : ['CR3'])],
      note: `The exit path pops ${b}'s saved user registers from its kernel stack and returns to user mode (iretq or sysretq). ${b} continues as if nothing happened; ${a}'s registers wait in its kernel stack and task_struct until it is chosen again.` },
  ];
}
