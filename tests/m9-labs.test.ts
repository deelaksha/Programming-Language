import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runFdScript, FD_PRESETS, refCounts, pipeEnds, PIPE_CAP } from '../lib/viz/m9fds';
import { traceProc, PROC_SCENARIOS, PROC_DEFAULTS, childrenOf } from '../lib/viz/m9proc';
import { runSigScript, SIG_PRESETS } from '../lib/viz/m9sig';
import { SCENARIOS, runSchedule, parseSchedule } from '../lib/viz/m9thr';
import { runEpScript, EP_PRESETS, readyList } from '../lib/viz/m9epoll';

const rets = (script: string) => runFdScript(script).steps.map(s => s.ret);

/* ---------- fd tables ---------- */
test('m9 fds: every preset runs without a script error', () => {
  for (const [k, p] of Object.entries(FD_PRESETS)) {
    const r = runFdScript(p.script);
    assert.equal(r.error, undefined, k);
    assert.ok(r.steps.length > 3, k);
  }
});
test('m9 fds: open takes the lowest free fd; read/lseek move the offset; EOF and EBADF', () => {
  assert.deepEqual(rets(FD_PRESETS.offsets.script), ['3', '12', '0', '0', '5 "hello"', '7 " world\\n"', '0', '-1 (EBADF)']);
  assert.deepEqual(rets('open a r\nopen b r\nclose 3\nopen c r'), ['3', '4', '0', '3']);
});
test('m9 fds: dup shares one offset, a second open has its own', () => {
  const r = runFdScript(FD_PRESETS.dup.script);
  const last = r.steps.at(-1)!;
  assert.equal(last.ret, '8 "xxAABBBB"');
  const st = r.steps[3].st;                                   // after write 4 BBBB
  const p = st.procs[0];
  assert.equal(p.fds[3]!.ofd, p.fds[4]!.ofd);
  assert.equal(st.ofds[p.fds[3]!.ofd].offset, 8);
});
test('m9 fds: dup2 redirects fd 1 into the file and back', () => {
  const r = runFdScript(FD_PRESETS.redirect.script);
  const st = r.steps.at(-1)!.st;
  const file = Object.values(st.objs).find(o => o.kind === 'file')!;
  assert.equal(file.kind === 'file' && file.data, 'into the file\n');
  const tty = st.objs.tty;
  assert.equal(tty.kind === 'tty' && tty.out, 'on the terminal\nback on the terminal\n');
  assert.equal(Object.keys(refCounts(st)).length, 1);        // only the terminal description is left
});
test('m9 fds: fork shares the offset, so writes do not overwrite each other', () => {
  const st = runFdScript(FD_PRESETS.fork.script).steps.at(-1)!.st;
  const f = Object.values(st.objs).find(o => o.kind === 'file')!;
  assert.equal(f.kind === 'file' && f.data, 'parent\nchild\nparent again\n');
});
test('m9 fds: pipe EOF only after every write end is closed', () => {
  assert.equal(runFdScript(FD_PRESETS.pipe.script).steps.at(-1)!.ret, '0');
  assert.equal(runFdScript(FD_PRESETS.pipeleak.script).steps.at(-1)!.ret, 'BLOCKS');
  const st = runFdScript(FD_PRESETS.pipeleak.script).steps.at(-1)!.st;
  assert.deepEqual(pipeEnds(st, 'p1'), { readers: 1, writers: 1 });
});
test('m9 fds: non-blocking pipe: partial write, EAGAIN, then EPIPE + SIGPIPE', () => {
  const r = runFdScript(FD_PRESETS.nonblock.script);
  assert.deepEqual(r.steps.map(s => s.ret).slice(2), ['10', String(PIPE_CAP - 10), '-1 (EAGAIN)', '8 "01234567"', '1', '0', '9 "89abcdefx"', '-1 (EAGAIN)', '0', '-1 (EPIPE) + SIGPIPE']);
  assert.equal(r.steps.at(-1)!.st.procs[0].state, 'killed');
});
test('m9 fds: FD_CLOEXEC closes only that fd at exec; lseek on a pipe is ESPIPE', () => {
  assert.deepEqual(rets(FD_PRESETS.cloexec.script).slice(-2), ['7', '-1 (EBADF)']);
  assert.equal(rets('pipe\nlseek 3 0').at(-1), '-1 (ESPIPE)');
  assert.ok(runFdScript('bogus 1').error);
  assert.ok(runFdScript('105: close 1').error);
});
test('m9 fds: shell pipeline delivers ls output to wc, then EOF', () => {
  const r = runFdScript(FD_PRESETS.pipeline.script);
  assert.deepEqual(r.steps.slice(-2).map(s => s.ret), ['8 "a.c\\nb.c\\n"', '0']);
});

/* ---------- process tree ---------- */
test('m9 proc: every scenario ends with no zombies left (except fork loop, which keeps running)', () => {
  for (const { id } of PROC_SCENARIOS) {
    const steps = traceProc(id, PROC_DEFAULTS);
    assert.ok(steps.length > 3, id);
    const last = steps.at(-1)!.procs;
    if (id !== 'forkloop') assert.ok(!last.some(p => p.state === 'zombie'), id);
  }
});
test('m9 proc: zombies appear when the parent does not wait, and init reaps them', () => {
  const steps = traceProc('nowait', { ...PROC_DEFAULTS, children: 3 });
  const busy = steps.find(s => s.call.startsWith('(busy'))!;
  assert.equal(busy.procs.filter(p => p.state === 'zombie').length, 3);
  assert.ok(steps.some(s => s.actor === 1 && s.call.startsWith('init')));
});
test('m9 proc: fork loop without exit makes 2^k processes', () => {
  for (const k of [1, 2, 3]) {
    const last = traceProc('forkloop', { ...PROC_DEFAULTS, loops: k }).at(-1)!;
    assert.equal(last.procs.filter(p => p.prog === './demo').length, 2 ** k);
  }
});
test('m9 proc: exec keeps the PID; a failed exec returns -1 and exits 127', () => {
  const ok = traceProc('exec', PROC_DEFAULTS);
  const ex = ok.find(s => s.call.startsWith('execv'))!;
  assert.equal(ex.procs.find(p => p.pid === ex.actor)!.prog, '/bin/echo');
  const bad = traceProc('exec', { ...PROC_DEFAULTS, progExists: false, prog: '/bin/nosuch' });
  assert.ok(bad.some(s => s.ret === '-1 (ENOENT)'));
  assert.ok(bad.some(s => /status 127/.test(s.note)));
});
test('m9 proc: an orphan is re-parented to PID 1', () => {
  const steps = traceProc('orphan', PROC_DEFAULTS);
  const s = steps.find(x => x.call === 'getppid()')!;
  assert.equal(s.procs.find(p => p.pid === s.actor)!.ppid, 1);
  assert.equal(childrenOf(steps[0].procs, 90).length, 1);
});

/* ---------- signals ---------- */
const sig = (s: string) => runSigScript(s);
test('m9 signals: presets run; handler vs default action', () => {
  for (const [k, p] of Object.entries(SIG_PRESETS)) assert.equal(sig(p.script).error, undefined, k);
  const r = sig(SIG_PRESETS.basics.script).steps;
  assert.equal(r[1].st.handled.USR1, 1);
  assert.equal(r[2].st.proc, 'dead');
  assert.match(r[2].st.death!, /SIGUSR2 \(12\)/);
});
test('m9 signals: blocked signals are pending, standard ones merge, real-time ones queue', () => {
  const r = sig(SIG_PRESETS.merge.script).steps;
  const usr1 = r.filter(s => s.sig === 'USR1').at(-1)!;
  assert.equal(usr1.st.handled.USR1, 1);
  assert.equal(r.filter(s => s.kind === 'merge').length, 2);
  assert.equal(r.at(-1)!.st.handled.RTMIN, 3);
});
test('m9 signals: KILL cannot be ignored; CHLD default is ignore; TERM kills', () => {
  const r = sig(SIG_PRESETS.ignore.script).steps;
  assert.equal(r[1].kind, 'discard');
  assert.equal(r[2].kind, 'error');
  assert.equal(r[3].kind, 'discard');
  assert.equal(r.at(-1)!.st.proc, 'dead');
});
test('m9 signals: a stopped process keeps signals pending until SIGCONT; SIGKILL works when stopped', () => {
  const r = sig(SIG_PRESETS.stop.script).steps;
  assert.equal(r[1].st.proc, 'stopped');
  assert.equal(r[2].st.pending.USR1, 1);
  assert.equal(r[3].st.proc, 'running');
  assert.equal(r[3].st.handled.USR1, 1);
  assert.equal(r[4].st.proc, 'dead');
  assert.ok(sig('send FOO').error);
});

/* ---------- threads ---------- */
test('m9 threads: default and alternative schedules give the documented results', () => {
  const res = (id: string, which: 'schedule' | 'alt') => {
    const sc = SCENARIOS.find(s => s.id === id)!;
    const r = runSchedule(sc, sc[which]!);
    return { ok: sc.check(r.final.mem, r.final.th.map(t => t.regs)).ok, deadlock: r.deadlock, r };
  };
  assert.equal(res('race', 'schedule').ok, false);
  assert.equal(res('race', 'alt').ok, true);
  for (const id of ['mutex', 'atomic', 'order', 'condvar', 'fence']) {
    assert.equal(res(id, 'schedule').ok, true, id);
    assert.equal(res(id, 'alt').ok, true, id);
  }
  assert.equal(res('deadlock', 'schedule').deadlock, true);
  assert.equal(res('deadlock', 'alt').ok, true);
  assert.equal(res('sb', 'schedule').ok, false);
  assert.equal(res('sb', 'alt').ok, true);
});
test('m9 threads: a mutex makes every schedule correct (exhaustive over short schedules)', () => {
  const sc = SCENARIOS.find(s => s.id === 'mutex')!;
  // every interleaving of 1s and 2s of length 14 (enough for both threads to finish, with retries)
  let tried = 0;
  for (let mask = 0; mask < 1 << 14; mask++) {
    const toks = Array.from({ length: 14 }, (_, k) => ((mask >> k) & 1 ? '2' : '1'));
    const r = runSchedule(sc, toks.join(' '));
    if (r.final.th.every(t => t.status === 'done')) { tried++; assert.equal(r.final.mem.count, 2); }
  }
  assert.ok(tried > 100);
});
test('m9 threads: the race loses an update in some schedules, never gives more than 2', () => {
  const sc = SCENARIOS.find(s => s.id === 'race')!;
  const seen = new Set<number>();
  for (let mask = 0; mask < 1 << 6; mask++) {
    const toks = Array.from({ length: 6 }, (_, k) => ((mask >> k) & 1 ? '2' : '1'));
    const r = runSchedule(sc, toks.join(' '));
    if (r.final.th.every(t => t.status === 'done')) seen.add(r.final.mem.count);
  }
  assert.deepEqual([...seen].sort(), [1, 2]);
});
test('m9 threads: schedule parsing rejects bad tokens', () => {
  assert.ok(parseSchedule('1 3', 2).error);
  assert.ok(parseSchedule('x', 2).error);
  assert.deepEqual(parseSchedule('1, 2 d1', 2).toks, ['1', '2', 'd1']);
});

/* ---------- epoll ---------- */
test('m9 epoll: presets run', () => {
  for (const [k, p] of Object.entries(EP_PRESETS)) assert.equal(runEpScript(p.script).error, undefined, k);
});
test('m9 epoll: level-triggered keeps reporting until drained', () => {
  const w = runEpScript(EP_PRESETS.level.script).steps.filter(s => s.text === 'wait').map(s => s.ret);
  assert.deepEqual(w, ['1', '1', '1', 'BLOCKS']);
});
test('m9 epoll: edge-triggered stays silent after a partial read until new data arrives', () => {
  const w = runEpScript(EP_PRESETS.edge.script).steps.filter(s => s.text === 'wait');
  assert.deepEqual(w.map(s => s.ret), ['1', 'BLOCKS', '1']);
  assert.equal(w[1].tone, 'err');
  const last = runEpScript(EP_PRESETS.edge.script).steps.at(-1)!;
  assert.equal(last.ret, '-1 (EAGAIN)');
});
test('m9 epoll: EOF keeps a level-triggered fd ready until it is closed', () => {
  const s = runEpScript(EP_PRESETS.forgot.script).steps;
  assert.deepEqual(s.filter(x => x.text === 'wait').map(x => x.ret), ['1', '1', '1', 'BLOCKS']);
  assert.deepEqual(readyList(s.at(-1)!.st), []);
});
test('m9 epoll: server preset accepts two clients, then EAGAIN; scanned count includes idle fds', () => {
  const s = runEpScript(EP_PRESETS.server.script, 1000).steps;
  assert.deepEqual(s.filter(x => x.text === 'accept').map(x => x.ret), ['4', '5', '-1 (EAGAIN)']);
  const w = s.filter(x => x.text === 'wait');
  assert.equal(w[1].ret, '2');
  assert.equal(w[1].scanned, 1003);
  assert.ok(runEpScript('read 9 1').error);
});
