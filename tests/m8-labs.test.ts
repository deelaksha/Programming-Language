import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bootStages } from '../lib/viz/m8-boot';
import { applyEvent, newProc, allowed, simulate, cpuTime, weightOf, contextSwitchSteps, LETTER } from '../lib/viz/m8-sched';
import { SCENARIOS, Scenario } from '../lib/viz/m8-trap';
import { splitVA, newPaging, tracePaging, PgState, PgOp, HEAP_VA, PAGE, ZERO_FRAME, framesInUse, CODE_VA } from '../lib/viz/m8-paging';
import { newVfs, traceVfs, VfsState, VfsOp, checkAccess, modeString } from '../lib/viz/m8-vfs';

/* ---------- boot ---------- */
test('m8 boot: BIOS and UEFI paths start at the reset vector and the kernel part ends at systemd', () => {
  for (const fw of ['bios', 'uefi'] as const) {
    const s = bootStages(fw, 'firmware');
    assert.equal(s[0].id, 'reset');
    assert.ok(s.every(x => x.what && x.why && x.cpuMode));
  }
  assert.ok(bootStages('bios', 'firmware').some(s => s.id === 'mbr'));
  assert.ok(!bootStages('uefi', 'firmware').some(s => s.id === 'mbr'), 'UEFI does not load sector 0');
  const k = bootStages('bios', 'kernel');
  assert.equal(k.at(-1)!.id, 'systemd');
  assert.ok(k.some(s => s.real?.some(l => l.includes('Run /init as init process'))));
  assert.equal(bootStages('uefi', 'all').length, bootStages('uefi', 'firmware').length + k.length);
});

/* ---------- process states ---------- */
test('m8 process states: a full life cycle, counters and illegal events', () => {
  let m = newProc();
  const seq = ['fork', 'dispatch', 'preempt', 'dispatch', 'block', 'wake', 'dispatch', 'exit', 'wait'] as const;
  for (const e of seq) { const r = applyEvent(m, e, 3); assert.ok(r.ok, e); m = r.m; }
  assert.equal(m.t.state, 'gone');
  assert.equal(m.t.nivcsw, 1);
  assert.equal(m.t.nvcsw, 1);
  assert.equal(m.t.exitCode, 3);
  const bad = applyEvent(newProc(), 'exit');
  assert.equal(bad.ok, false);
  assert.deepEqual(allowed('running').sort(), ['block', 'exit', 'preempt']);
  assert.equal(LETTER.ready, LETTER.running, 'Linux shows ready and running both as R');
});

/* ---------- scheduler ---------- */
test('m8 scheduler: weights come from the kernel table', () => {
  assert.equal(weightOf(0), 1024);
  assert.equal(weightOf(5), 335);           // matches se.load.weight 343040 = 335 << 10 measured on the course machine
  assert.equal(weightOf(-5), 3121);
  assert.equal(weightOf(19), 15);
  assert.equal(weightOf(-20), 88761);
});

test('m8 scheduler: round-robin ignores nice, fair schedulers share by weight', () => {
  const tasks = [{ name: 'A', burst: 40, nice: 0 }, { name: 'B', burst: 40, nice: 5 }];
  const rr = simulate(tasks, 'rr', 4, 1);
  const [a, b] = cpuTime(rr, 2, 24);
  assert.equal(a, b);
  for (const algo of ['cfs', 'eevdf'] as const) {
    const res = simulate(tasks, algo, 1, 1);
    const [ta, tb] = cpuTime(res, 2, 40);
    // weight ratio 1024 : 335 ≈ 3 : 1
    assert.ok(ta / tb > 2.5 && ta / tb < 3.6, `${algo}: ${ta}:${tb}`);
  }
});

test('m8 scheduler: every task finishes, no overlap on a CPU, equal tasks alternate', () => {
  const tasks = [{ name: 'A', burst: 7, nice: 0 }, { name: 'B', burst: 5, nice: 0 }, { name: 'C', burst: 3, nice: 0 }];
  for (const algo of ['rr', 'cfs', 'eevdf'] as const) {
    const res = simulate(tasks, algo, 2, 1);
    assert.equal(res.length, 15);
    const got = cpuTime(res, 3, 100);
    assert.deepEqual(got, [7, 5, 3]);
    for (let k = 1; k < res.slices.length; k++) assert.ok(res.slices[k].start >= res.slices[k - 1].end);
    assert.ok(res.finish.every(f => f > 0));
  }
  const rr = simulate(tasks, 'rr', 2, 1);
  assert.deepEqual(rr.slices.slice(0, 3).map(s => s.task), [0, 1, 2]);
});

test('m8 scheduler: affinity pins tasks and spreads the rest', () => {
  const tasks = [{ name: 'A', burst: 6, nice: 0, cpus: [0] }, { name: 'B', burst: 6, nice: 0, cpus: [0] }, { name: 'C', burst: 6, nice: 0 }];
  const res = simulate(tasks, 'cfs', 2, 2);
  assert.deepEqual(res.cpuOf, [0, 0, 1]);
  assert.equal(res.length, 12);              // A and B share CPU 0; C has CPU 1 to itself
  assert.ok(res.slices.filter(s => s.cpu === 1).every(s => s.task === 2));
  const none = simulate([{ name: 'X', burst: 3, nice: 0, cpus: [5] }], 'rr', 2, 2);
  assert.equal(none.cpuOf[0], -1);           // no allowed CPU exists
});

test('m8 context switch: CR3 changes between processes, not between threads', () => {
  const p = contextSwitchSteps('A', 'B', false);
  const t = contextSwitchSteps('A', 'B', true);
  assert.notEqual(p[0].cpu.CR3, p.at(-1)!.cpu.CR3);
  assert.equal(t[0].cpu.CR3, t.at(-1)!.cpu.CR3);
  assert.equal(p[0].cpu.CPL, '3');
  assert.ok(p.slice(1, -1).every(s => s.cpu.CPL === '0'));
});

/* ---------- traps ---------- */
test('m8 traps: every scenario starts and ends in user mode and visits privileged code', () => {
  for (const k of Object.keys(SCENARIOS) as Scenario[]) {
    const sc = SCENARIOS[k];
    const ids = new Set(sc.nodes.map(n => n.id));
    assert.equal(sc.steps[0].cpl, 3, k);
    assert.equal(sc.steps.at(-1)!.cpl, 3, k);
    assert.ok(sc.steps.some(s => s.cpl === 0), k);
    for (const s of sc.steps) { assert.ok(ids.has(s.node), `${k}: ${s.node}`); if (s.from) assert.ok(ids.has(s.from)); }
  }
  const sys = SCENARIOS.syscall.steps;
  assert.equal(sys.find(s => s.title === 'syscall instruction')!.regs.RCX, 'write+0x12', 'syscall saves the return RIP in RCX');
  assert.equal(SCENARIOS.fault.steps.at(-1)!.regs.RIP, SCENARIOS.fault.steps[0].regs.RIP, 'a fault re-executes the same instruction');
});

/* ---------- paging ---------- */
const runPg = (ops: PgOp[]) => ops.reduce<PgState>((s, op) => tracePaging(s, op).at(-1)!.s, newPaging());

test('m8 paging: the address split matches the hardware layout', () => {
  // address printed by the lesson program on the course machine
  const v = splitVA(0x7f0c2fcdb000);
  assert.deepEqual([v.pml4, v.pdpt, v.pd, v.pt, v.offset], [254, 48, 382, 219, 0]);
  const w = splitVA(0x7f62dba7b000);
  assert.deepEqual([w.pml4, w.pdpt, w.pd, w.pt], [254, 395, 221, 123]);
  assert.equal(splitVA(0x1234).offset, 0x234);
});

test('m8 paging: demand paging, zero page and segfaults', () => {
  const h0 = HEAP_VA;
  let s = runPg([{ kind: 'access', proc: 0, va: h0, access: 'read' }]);
  assert.equal(s.procs[0].ptes[h0 / PAGE].frame, ZERO_FRAME);
  assert.equal(s.procs[0].minflt, 1);
  assert.equal(framesInUse(s), 1);           // only the code page: reading allocated nothing
  s = tracePaging(s, { kind: 'access', proc: 0, va: h0, access: 'write' }).at(-1)!.s;
  assert.notEqual(s.procs[0].ptes[h0 / PAGE].frame, ZERO_FRAME);
  assert.equal(s.procs[0].minflt, 2);
  s = tracePaging(s, { kind: 'access', proc: 0, va: h0, access: 'write' }).at(-1)!.s;
  assert.equal(s.procs[0].minflt, 2, 'no fault once mapped writable');
  assert.equal(runPg([{ kind: 'access', proc: 0, va: 0, access: 'read' }]).procs[0].segv, 'SEGV_MAPERR');
  assert.equal(runPg([{ kind: 'access', proc: 0, va: CODE_VA, access: 'write' }]).procs[0].segv, 'SEGV_ACCERR');
  assert.equal(runPg([{ kind: 'access', proc: 0, va: h0, access: 'exec' }]).procs[0].segv, 'SEGV_ACCERR');
});

test('m8 paging: fork shares frames read-only, the first writer copies, the last one reuses', () => {
  const h0 = HEAP_VA, vpn = h0 / PAGE;
  let s = runPg([{ kind: 'access', proc: 0, va: h0, access: 'write' }, { kind: 'fork' }]);
  const f = s.procs[0].ptes[vpn].frame;
  assert.equal(s.procs[1].ptes[vpn].frame, f);
  assert.equal(s.frames[f].refs, 2);
  assert.equal(s.procs[0].ptes[vpn].writable, false);
  assert.equal(s.procs[1].ptes[vpn].writable, false);
  const before = framesInUse(s);
  s = tracePaging(s, { kind: 'access', proc: 1, va: h0, access: 'write' }).at(-1)!.s;   // child writes: copy
  assert.notEqual(s.procs[1].ptes[vpn].frame, f);
  assert.equal(s.frames[f].refs, 1);
  assert.equal(framesInUse(s), before + 1);
  s = tracePaging(s, { kind: 'access', proc: 0, va: h0, access: 'write' }).at(-1)!.s;   // parent writes: reuse
  assert.equal(s.procs[0].ptes[vpn].frame, f);
  assert.equal(s.procs[0].ptes[vpn].writable, true);
  assert.equal(framesInUse(s), before + 1);
  // a read in the child after fork does not fault
  const r = runPg([{ kind: 'access', proc: 0, va: h0, access: 'write' }, { kind: 'fork' }, { kind: 'access', proc: 1, va: h0, access: 'read' }]);
  assert.equal(r.procs[1].minflt, 0);
});

/* ---------- VFS ---------- */
const runVfs = (ops: VfsOp[], dev = false) => ops.reduce<VfsState>((s, op) => traceVfs(s, op).at(-1)!.s, newVfs(dev));

test('m8 vfs: dup shares the offset, a second open does not', () => {
  const s = runVfs([
    { kind: 'open', proc: 0, path: '/tmp/demo.txt', flags: 'rw' },   // fd 3
    { kind: 'write', proc: 0, fd: 3, n: 11 },
    { kind: 'dup', proc: 0, fd: 3 },                                  // fd 4
    { kind: 'open', proc: 0, path: '/tmp/demo.txt', flags: 'r' },    // fd 5
  ]);
  const ofd = (fd: number) => s.ofds.find(o => o.id === s.procs[0].fds[fd])!;
  assert.equal(ofd(3), ofd(4));
  assert.equal(ofd(4).offset, 11);
  assert.equal(ofd(5).offset, 0);
  assert.equal(ofd(3).ino, ofd(5).ino);
  const t = traceVfs(s, { kind: 'lseek0', proc: 0, fd: 4 }).at(-1)!.s;
  assert.equal(t.ofds.find(o => o.id === t.procs[0].fds[3])!.offset, 0);
  const rd = traceVfs(s, { kind: 'read', proc: 0, fd: 5, n: 100 });
  assert.match(rd.at(-1)!.note, /Returns 11\./);
});

test('m8 vfs: lowest free fd, close, fork sharing, errors', () => {
  let s = runVfs([{ kind: 'open', proc: 0, path: '/tmp/demo.txt', flags: 'r' }, { kind: 'close', proc: 0, fd: 1 }, { kind: 'open', proc: 0, path: '/tmp/demo.txt', flags: 'r' }]);
  assert.notEqual(s.procs[0].fds[1], null, 'the freed slot 1 is reused');
  s = traceVfs(s, { kind: 'fork' }).at(-1)!.s;
  assert.equal(s.procs[1].fds[3], s.procs[0].fds[3]);
  assert.equal(s.ofds.find(o => o.id === s.procs[0].fds[3])!.refs, 2);
  assert.equal(traceVfs(s, { kind: 'read', proc: 0, fd: 9, n: 1 }).at(-1)!.tone, 'err');
  assert.match(traceVfs(s, { kind: 'open', proc: 0, path: '/nope', flags: 'r' }).at(-1)!.note, /ENOENT/);
  assert.match(traceVfs(s, { kind: 'write', proc: 0, fd: 3, n: 1 }).at(-1)!.note, /EBADF/);
});

test('m8 vfs: device and pseudo files', () => {
  const s = runVfs([{ kind: 'open', proc: 0, path: '/dev/null', flags: 'rw' }], true);
  assert.match(traceVfs(s, { kind: 'read', proc: 0, fd: 3, n: 10 }).at(-1)!.note, /Returns 0\./);
  assert.match(traceVfs(s, { kind: 'write', proc: 0, fd: 3, n: 10 }).at(-1)!.note, /Returns 10\./);
  const w = runVfs([], true);
  assert.match(traceVfs(w, { kind: 'open', proc: 0, path: '/sys/kernel/mm/transparent_hugepage/enabled', flags: 'w' }).at(-1)!.note, /EACCES/);
});

test('m8 permissions: one class only, capabilities, and the 644-in-decimal bug', () => {
  const me = { uid: 1000, gid: 1000, capDacOverride: false };
  assert.equal(checkAccess(me, { uid: 1000, gid: 1000, mode: 0o600 }, 'r').allowed, true);
  assert.equal(checkAccess(me, { uid: 1000, gid: 1000, mode: 0o400 }, 'w').allowed, false);
  // owner with no read bit is denied even though "other" may read
  const own = checkAccess(me, { uid: 1000, gid: 1000, mode: 0o044 }, 'r');
  assert.equal(own.allowed, false);
  assert.equal(own.cls, 'owner');
  assert.equal(checkAccess(me, { uid: 0, gid: 42, mode: 0o640 }, 'r').allowed, false);   // like /etc/shadow
  const root = { uid: 0, gid: 0, capDacOverride: true };
  assert.equal(checkAccess({ ...root, uid: 5 }, { uid: 0, gid: 42, mode: 0o640 }, 'r').byCap, true);
  assert.equal(checkAccess(root, { uid: 1, gid: 1, mode: 0o644 }, 'x').allowed, false, 'no x bit anywhere');
  assert.equal(644, 0o1204);
  assert.equal(modeString(644 & 0o777), '-w----r--');
  assert.equal(modeString(0o644), 'rw-r--r--');
});
