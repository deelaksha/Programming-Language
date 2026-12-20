// Execution-context rules model: which kernel calls are allowed where, and why.
// preempt_count layout (bits 0-7 preempt, 8-15 softirq, 16-19 hardirq, 20-23 NMI) is from include/linux/preempt.h (Linux 6.x/7.0).

export type Ctx = 'process' | 'softirq' | 'hardirq';
export type Held = 'none' | 'spinlock' | 'rcu' | 'mutex';
export type Call = 'msleep' | 'mutex_lock' | 'kmalloc_kernel' | 'kmalloc_atomic' | 'spin_lock' | 'copy_to_user' | 'schedule_work' | 'atomic_inc';

export const PREEMPT_OFFSET = 0x1, SOFTIRQ_OFFSET = 0x100, HARDIRQ_OFFSET = 0x10000;

export const CTX_LABEL: Record<Ctx, string> = {
  process: 'Process context (system call, insmod, kthread, kworker)',
  softirq: 'Softirq context (timer callback, network receive)',
  hardirq: 'Hard interrupt handler (IRQ)',
};
export const HELD_LABEL: Record<Held, string> = { none: 'nothing held', spinlock: 'holding a spinlock', rcu: 'inside rcu_read_lock()', mutex: 'holding a mutex' };
export const CALL_LABEL: Record<Call, string> = {
  msleep: 'msleep(10)', mutex_lock: 'mutex_lock(&m)', kmalloc_kernel: 'kmalloc(n, GFP_KERNEL)', kmalloc_atomic: 'kmalloc(n, GFP_ATOMIC)',
  spin_lock: 'spin_lock(&s)', copy_to_user: 'copy_to_user(ubuf, …)', schedule_work: 'schedule_work(&w)', atomic_inc: 'atomic_inc(&cnt)',
};

/**
 * Model of preempt_count on a kernel with CONFIG_PREEMPT_COUNT (as on Ubuntu's 7.0 kernel).
 * Holding a spinlock adds 1 (non-RT kernels); a non-preemptible RCU reader also adds 1, but with CONFIG_PREEMPT_RCU
 * (also set there) rcu_read_lock() does not touch preempt_count, so it is shown as 0 extra.
 */
export function preemptCount(ctx: Ctx, held: Held): number {
  let c = ctx === 'softirq' ? SOFTIRQ_OFFSET : ctx === 'hardirq' ? HARDIRQ_OFFSET : 0;
  if (held === 'spinlock') c += PREEMPT_OFFSET;
  return c;
}

const sleeps: Record<Call, boolean> = {
  msleep: true, mutex_lock: true, kmalloc_kernel: true, copy_to_user: true,
  kmalloc_atomic: false, spin_lock: false, schedule_work: false, atomic_inc: false,
};

export interface Verdict { ok: boolean; mayBug: boolean; title: string; why: string }

export function judge(ctx: Ctx, held: Held, call: Call): Verdict {
  const atomic = ctx !== 'process' || held === 'spinlock' || held === 'rcu';
  const where = ctx !== 'process' ? (ctx === 'softirq' ? 'a softirq' : 'a hard interrupt handler') : held === 'spinlock' ? 'a spinlock-held section' : 'an RCU read-side section';
  if (held === 'mutex' && ctx !== 'process') return { ok: false, mayBug: true, title: 'Impossible state', why: 'A mutex can only be taken in process context, so interrupt code can never hold one.' };
  if (sleeps[call] && atomic) {
    const extra = call === 'copy_to_user' && ctx !== 'process'
      ? ' Worse: there is no meaningful user address space here. The interrupted task\'s memory is whatever happened to be running, so a user pointer means nothing.'
      : '';
    return { ok: false, mayBug: true, title: `Not allowed: ${CALL_LABEL[call]} may sleep`,
      why: `${CALL_LABEL[call]} can block, and blocking calls schedule(). In ${where} the CPU cannot switch to another task: ${ctx === 'process' ? 'a spinlock waiter would spin forever if the holder slept, and RCU readers must not block' : 'there is no task of its own to put to sleep and resume later'}. If it really sleeps the kernel prints "BUG: scheduling while atomic"; with CONFIG_DEBUG_ATOMIC_SLEEP=y it warns earlier with "BUG: sleeping function called from invalid context", even when it would not have slept.${extra}` };
  }
  if (call === 'spin_lock' && ctx === 'process' && held === 'none')
    return { ok: true, mayBug: false, title: 'Allowed, with a condition',
      why: 'Fine if no interrupt or softirq handler takes the same lock. If one does, use spin_lock_irqsave (or spin_lock_bh for softirqs): otherwise the handler can interrupt the holder on the same CPU and spin forever on a lock that will never be released.' };
  if (call === 'mutex_lock' && held === 'mutex')
    return { ok: true, mayBug: false, title: 'Allowed if it is a different mutex', why: 'Taking the same mutex twice deadlocks. Taking two different mutexes is fine if every path takes them in the same order (lockdep checks this when CONFIG_PROVE_LOCKING is on).' };
  if (call === 'kmalloc_atomic')
    return { ok: true, mayBug: false, title: 'Allowed', why: `GFP_ATOMIC never sleeps: it can dip into reserves and returns NULL instead of waiting. ${atomic ? 'This is the right flag here.' : 'In process context with nothing held, GFP_KERNEL would be the better choice: it is far less likely to fail.'}` };
  if (call === 'schedule_work')
    return { ok: true, mayBug: false, title: 'Allowed', why: 'Queuing work never sleeps. It is the usual way to move slow or sleeping work out of atomic context into a kworker thread.' };
  if (call === 'atomic_inc')
    return { ok: true, mayBug: false, title: 'Allowed everywhere', why: 'An atomic increment is one indivisible instruction; it never sleeps and needs no lock.' };
  if (call === 'spin_lock')
    return { ok: true, mayBug: false, title: 'Allowed', why: 'Spinlocks never sleep, so they work in any context. Keep the section short; nested spinlocks need a fixed order.' };
  return { ok: true, mayBug: false, title: 'Allowed', why: 'Process context with no spinlock held: the task can sleep and be woken later.' + (call === 'copy_to_user' ? ' copy_to_user may fault in a user page, which can sleep: that is fine here.' : '') };
}

/** The classic same-CPU deadlock: process code holds a lock, an IRQ handler on the same CPU wants it. */
export interface DlStep { title: string; note: string; tone?: 'ok' | 'err'; cpu: string; lock: 'free' | 'held by process' | 'held by IRQ'; irqs: 'on' | 'off' }
export function deadlockSteps(irqsave: boolean): DlStep[] {
  const fn = irqsave ? 'spin_lock_irqsave' : 'spin_lock';
  const s: DlStep[] = [
    { title: `Process context: ${fn}(&l)`, cpu: 'process code (driver write())', lock: 'held by process', irqs: irqsave ? 'off' : 'on',
      note: irqsave ? 'The lock is taken and local interrupts are disabled on this CPU; the old interrupt state is saved in flags.' : 'The lock is taken. Interrupts on this CPU are still enabled.' },
    { title: 'The device raises an interrupt', cpu: irqsave ? 'process code (driver write())' : 'IRQ handler', lock: 'held by process', irqs: irqsave ? 'off' : 'on',
      note: irqsave ? 'Interrupts are disabled on this CPU, so the interrupt stays pending. The process code keeps running.' : 'The CPU stops the process code in the middle of the critical section and jumps to the interrupt handler.' },
  ];
  if (!irqsave) {
    s.push({ title: 'IRQ handler: spin_lock(&l)', cpu: 'IRQ handler (spinning)', lock: 'held by process', irqs: 'on', tone: 'err',
      note: 'The handler wants the same lock and spins. The holder is the code it interrupted, on this same CPU, and that code cannot run again until the handler returns. Nothing will ever release the lock: this CPU is deadlocked (the lockup detectors eventually report it).' });
    return s;
  }
  s.push({ title: 'spin_unlock_irqrestore(&l, flags)', cpu: 'IRQ handler', lock: 'free', irqs: 'on',
    note: 'The lock is released and the saved interrupt state restored. The pending interrupt is delivered right away.' });
  s.push({ title: 'IRQ handler: spin_lock(&l) succeeds', cpu: 'IRQ handler', lock: 'held by IRQ', irqs: 'on', tone: 'ok',
    note: 'The lock is free, so the handler gets it at once, does its short work and unlocks. No deadlock. Another CPU may still spin briefly, which is what spinlocks are for.' });
  return s;
}
