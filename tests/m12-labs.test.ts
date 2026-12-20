import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lifecycle, SCENARIOS, PHASES } from '../lib/viz/m12-lifecycle';
import { simulateCopy, parseAddr, TASK_SIZE_MAX } from '../lib/viz/m12-uaccess';
import { kmallocClass, pageOrder, parseOps, runOps, slabKind, internalWaste } from '../lib/viz/m12-slab';
import { judge, preemptCount, deadlockSteps } from '../lib/viz/m12-context';
import { readPath, readResult } from '../lib/viz/m12-callpath';
import { LISTINGS, noteLine } from '../lib/viz/m12-listings';

test('m12 lifecycle: every scenario has steps with known phases', () => {
  for (const s of SCENARIOS) {
    const st = lifecycle(s.id);
    assert.ok(st.length >= 3, s.id);
    for (const x of st) assert.ok(PHASES.includes(x.phase), `${s.id}: ${x.phase}`);
  }
});

test('m12 lifecycle: hello ends unloaded, consumer pins provider while loaded', () => {
  const h = lifecycle('hello');
  assert.ok(h.some(x => x.mods.some(m => m.name === 'hello' && m.state === 'Live')));
  assert.deepEqual(h.at(-1)!.mods, []);
  const c = lifecycle('consumer');
  const live = c.find(x => x.mods.some(m => m.name === 'consumer' && m.state === 'Live'))!;
  assert.equal(live.mods.find(m => m.name === 'provider')!.usedBy, 1);
  assert.equal(c.at(-1)!.mods.find(m => m.name === 'provider')!.usedBy, 0);
});

test('m12 lifecycle: failures never list the module as Live', () => {
  for (const s of ['init-fails', 'consumer-missing', 'vermagic'] as const) {
    const st = lifecycle(s);
    assert.equal(st.at(-1)!.tone, 'err');
    assert.ok(!st.some(x => x.mods.some(m => m.name !== 'provider' && m.state === 'Live')), s);
  }
  const miss = lifecycle('consumer-missing').at(-1)!;
  assert.ok(miss.symbols!.some(x => x.name === 'b2h_add' && !x.ok));
});

test('m12 uaccess: full copy, partial copy, range failure', () => {
  const ok = simulateCopy('to_user', 0x5f00n, 64);
  assert.equal(ok.notCopied, 0);
  assert.equal(ok.ret, '64');
  // 0x5ff0 + 32 crosses into the read-only page: copy_to_user writes 16 bytes then faults
  const part = simulateCopy('to_user', 0x5ff0n, 32);
  assert.equal(part.notCopied, 16);
  assert.equal(part.ret, '-EFAULT');
  // reading is allowed from the read-only page, then the unmapped page faults
  const rd = simulateCopy('from_user', 0x6ff8n, 16);
  assert.equal(rd.notCopied, 8);
  // kernel address: rejected before touching anything
  const k = simulateCopy('to_user', 0xffff888000001000n, 8);
  assert.equal(k.notCopied, 8);
  assert.ok(k.steps[1].title.includes('access_ok() fails'));
  // range that wraps past the end of user space
  assert.equal(simulateCopy('from_user', TASK_SIZE_MAX - 4n, 8).notCopied, 8);
  assert.equal(simulateCopy('to_user', 0x5000n, 0).notCopied, 0);
});

test('m12 uaccess: address parsing', () => {
  assert.equal(parseAddr('0x5ff0'), 0x5ff0n);
  assert.equal(parseAddr('100'), 100n);
  assert.equal(parseAddr('zz'), null);
});

test('m12 slab: kmalloc size classes', () => {
  assert.equal(kmallocClass(1), 8);
  assert.equal(kmallocClass(64), 64);
  assert.equal(kmallocClass(65), 96);
  assert.equal(kmallocClass(100), 128);
  assert.equal(kmallocClass(129), 192);
  assert.equal(kmallocClass(8192), 8192);
  assert.equal(kmallocClass(8193), null);
  assert.equal(internalWaste(65), 31);
  assert.equal(pageOrder(4096), 0);
  assert.equal(pageOrder(8193), 2);
  assert.equal(pageOrder(16384), 2);
});

test('m12 slab: alloc/free sequence and slab states', () => {
  const ops = parseOps('a a a a a f2 a f9')!;
  assert.equal(ops.length, 8);
  const ev = runOps(1024, ops);           // 4 objects per 4096-byte slab
  assert.equal(ev[3].state.slabs.length, 1);
  assert.equal(slabKind(ev[3].state.slabs[0]), 'full');
  assert.equal(ev[4].state.slabs.length, 2);  // fifth alloc needs a new slab
  // freeing #2 and allocating again reuses its slot (LIFO freelist)
  assert.equal(ev[6].slot, ev[5].slot);
  assert.equal(ev[7].tone, 'err');            // #9 was never allocated
  assert.equal(parseOps('a x'), null);
});

test('m12 context: sleeping rules and preempt_count', () => {
  assert.equal(judge('process', 'none', 'msleep').ok, true);
  assert.equal(judge('process', 'spinlock', 'msleep').ok, false);
  assert.equal(judge('process', 'rcu', 'mutex_lock').ok, false);
  assert.equal(judge('softirq', 'none', 'kmalloc_kernel').ok, false);
  assert.equal(judge('hardirq', 'none', 'kmalloc_atomic').ok, true);
  assert.equal(judge('hardirq', 'none', 'copy_to_user').ok, false);
  assert.equal(judge('process', 'mutex', 'msleep').ok, true);
  assert.equal(preemptCount('process', 'spinlock'), 1);
  assert.equal(preemptCount('softirq', 'none'), 0x100);
  assert.equal(preemptCount('hardirq', 'spinlock'), 0x10001);
  assert.equal(deadlockSteps(false).at(-1)!.tone, 'err');
  assert.equal(deadlockSteps(true).at(-1)!.tone, 'ok');
});

test('m12 callpath: read results per device', () => {
  assert.equal(readResult('null', 100), 0);
  assert.equal(readResult('zero', 100), 100);
  assert.equal(readResult('b2h', 100), 22);
  assert.equal(readResult('b2h', 5), 5);
  const p = readPath('zero', 16);
  assert.equal(p.at(-1)!.ret, '16');
  assert.ok(p.some(x => x.fn.includes('vfs_read')));
});

test('m12 listings: every note points at a line of its listing', () => {
  for (const [k, l] of Object.entries(LISTINGS)) {
    assert.ok(l.code.length > 0, k);
    for (const n of l.notes) assert.ok(noteLine(l.code, n.match) >= 0, `${k}: ${n.match}`);
  }
});
