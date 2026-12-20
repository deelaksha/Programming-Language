import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layout, byteOwners, sortByAlign, containerOf, PRESETS, STRUCTS } from '../lib/viz/m7d-layout';
import { newDisp, traceDispatch } from '../lib/viz/m7d-dispatch';
import { newFsm, traceFsm, FsmS, Ev } from '../lib/viz/m7d-fsm';
import { newRc, traceRc, RcS, RcOp } from '../lib/viz/m7d-refcount';
import { newMac, traceMac, MacS, MacOp, HOSTS, BCAST, AGEING } from '../lib/viz/m7d-mac';
import { newLpm, traceLpm, linearLpm, parseIp, LpmS } from '../lib/viz/m7d-lpm';

const last = <S>(st: { s: S }[]) => st[st.length - 1].s;

// sizes and offsets checked with gcc 13.3 on x86-64 Linux (sizeof / offsetof)
test('m7d layout: matches gcc sizes and offsets', () => {
  const off = (l: ReturnType<typeof layout>, n: string) => l.fields.find(f => f.name === n)!.offset;
  const st = layout(PRESETS.stats, STRUCTS);
  assert.equal(st.size, 24); assert.equal(off(st, 'vlan'), 16); assert.equal(off(st, 'mtu'), 20);
  assert.equal(layout(PRESETS.stats, STRUCTS, true).size, 15);
  assert.equal(layout(sortByAlign(PRESETS.stats, STRUCTS), STRUCTS).size, 16);
  const nm = layout(PRESETS.nested, STRUCTS);
  assert.equal(nm.size, 12); assert.equal(off(nm, 'tag'), 2); assert.equal(off(nm, 'hash'), 8);
  const np = layout(PRESETS.nested, STRUCTS, true);
  assert.equal(np.size, 9); assert.equal(off(np, 'hash'), 5);
  assert.equal(layout(PRESETS.eth, STRUCTS).size, 14);
  const pk = layout(PRESETS.pkt, STRUCTS);
  assert.equal(pk.size, 32); assert.equal(off(pk, 'node'), 8); assert.equal(off(pk, 'data'), 24);
  const pp = layout(PRESETS.pkt, STRUCTS, true);
  assert.equal(pp.size, 26); assert.equal(off(pp, 'node'), 6);
  const own = byteOwners(st);
  assert.equal(own.length, 24);
  assert.equal(own.filter(x => x === -1).length, 9);       // 7 after id + 2 after vlan
  assert.equal(st.steps.length, st.fields.length + 1);
  assert.equal(containerOf(0x5000n + 8n, 8), 0x5000n);
});

test('m7d dispatch: valid, out-of-range, NULL and divide-by-zero', () => {
  let s = newDisp();
  const add = traceDispatch(s, { opcode: 0, a: 7, b: 5 });
  assert.equal(add.at(-1)!.tone, 'ok');
  s = last(add);
  assert.deepEqual(s.log, ['7 + 5 = 12']);
  assert.deepEqual(s.stack, ['main']);
  assert.ok(last(traceDispatch(s, { opcode: 3, a: -7, b: 2 })).log.includes('-7 / 2 = -3'));
  assert.ok(traceDispatch(s, { opcode: 9, a: 1, b: 1 }).some(x => x.tone === 'err'));
  assert.ok(traceDispatch(s, { opcode: 4, a: 1, b: 1 }).some(x => x.tone === 'err' && /NULL/.test(x.note)));
  assert.ok(last(traceDispatch(s, { opcode: 3, a: 1, b: 0 })).log.includes('1 / 0: error -1'));
});

test('m7d fsm: transitions and the packet queue', () => {
  let s: FsmS = newFsm();
  const ev = (e: Ev) => { s = last(traceFsm(s, e)); return s; };
  assert.equal(ev('admin_up').state, 'DOWN');           // no carrier yet
  ev('tx'); ev('tx');
  assert.equal(s.count, 2);
  assert.equal(ev('link_up').state, 'UP');
  assert.deepEqual(s.sent, [1, 2]);                      // drained in FIFO order
  assert.equal(s.count, 0);
  ev('tx'); assert.deepEqual(s.sent, [1, 2, 3]);
  ev('link_down'); assert.equal(s.state, 'DOWN');
  for (let k = 0; k < 6; k++) ev('tx');
  assert.equal(s.count, 4); assert.equal(s.dropped, 2);   // capacity 4: two tail drops
  ev('admin_down'); assert.equal(s.state, 'ADMIN_DOWN'); assert.equal(s.count, 0); assert.equal(s.dropped, 6);
  ev('link_up'); assert.equal(s.state, 'ADMIN_DOWN'); assert.equal(s.carrier, true);
  ev('admin_up'); assert.equal(s.state, 'UP');            // carrier already present
  assert.equal(ev('admin_up').state, 'UP');               // ignored
  assert.equal(s.history.length, 15);                  // the ignored event is not recorded
});

test('m7d refcount: balanced use frees once; unbalanced put leaves dangling pointers', () => {
  let s: RcS = newRc();
  const run = (op: RcOp) => { const st = traceRc(s, op); s = last(st); return st; };
  run({ kind: 'alloc' }); run({ kind: 'get', who: 'queue' });
  assert.equal(s.rc, 2);
  run({ kind: 'put', who: 'creator' }); assert.equal(s.rc, 1); assert.ok(s.alive);
  assert.equal(run({ kind: 'use', who: 'queue' }).at(-1)!.tone, 'ok');
  run({ kind: 'put', who: 'queue' }); assert.equal(s.alive, false); assert.equal(s.frees, 1);
  // bug: logger puts without a get while queue still holds a reference
  s = newRc(); run({ kind: 'alloc' }); run({ kind: 'get', who: 'queue' });
  run({ kind: 'put', who: 'logger' }); run({ kind: 'put', who: 'creator' });
  assert.equal(s.alive, false);
  assert.equal(s.holds.queue, 'dangling');
  assert.equal(run({ kind: 'use', who: 'queue' }).at(-1)!.tone, 'err');
  assert.equal(run({ kind: 'put', who: 'queue' }).at(-1)!.tone, 'err');
});

test('m7d mac: learn, flood, forward, filter, move and age', () => {
  let s: MacS = newMac();
  const run = (op: MacOp) => { s = last(traceMac(s, op)); return s; };
  run({ kind: 'frame', src: HOSTS.A, dst: HOSTS.B, port: 1 });
  assert.equal(s.verdict, 'flood'); assert.deepEqual(s.out, [2, 3, 4]); assert.equal(s.table.length, 1);
  run({ kind: 'frame', src: HOSTS.B, dst: HOSTS.A, port: 2 });
  assert.equal(s.verdict, 'forward'); assert.deepEqual(s.out, [1]);
  run({ kind: 'frame', src: HOSTS.C, dst: HOSTS.A, port: 1 });
  assert.equal(s.verdict, 'filter'); assert.deepEqual(s.out, []);
  run({ kind: 'frame', src: HOSTS.A, dst: BCAST, port: 3 });                    // A moved to port 3
  assert.equal(s.table.find(e => e.mac === HOSTS.A)!.port, 3); assert.equal(s.verdict, 'flood'); assert.deepEqual(s.out, [1, 2, 4]);
  run({ kind: 'tick', secs: 200 });
  run({ kind: 'frame', src: HOSTS.B, dst: HOSTS.C, port: 2 });                  // refresh B at t=200
  run({ kind: 'tick', secs: AGEING - 100 + 1 });                                // t = 401: A and C idle 401 s
  assert.deepEqual(s.table.map(e => e.mac), [HOSTS.B]);
});

test('m7d lpm: trie lookup agrees with a linear scan', () => {
  const routes: [string, string][] = [['0.0.0.0/0', 'eth0'], ['10.0.0.0/8', 'eth1'], ['10.1.0.0/16', 'eth2'], ['10.1.2.0/24', 'eth3'], ['192.168.0.0/16', 'eth4']];
  let s: LpmS = newLpm(routes);
  const look = (ip: string) => last(traceLpm(s, { kind: 'lookup', ip }));
  assert.equal(s.routes[look('10.1.2.3').best!].nh, 'eth3');
  assert.equal(s.routes[look('10.1.9.9').best!].nh, 'eth2');
  assert.equal(s.routes[look('10.200.0.1').best!].nh, 'eth1');
  assert.equal(s.routes[look('8.8.8.8').best!].nh, 'eth0');
  for (const ip of ['10.1.2.255', '10.1.3.0', '192.168.255.1', '192.169.0.1', '0.0.0.0', '255.255.255.255', '10.0.0.0']) {
    const a = parseIp(ip)!;
    assert.equal(look(ip).best, linearLpm(s.routes, a), ip);
  }
  // no default route: no match
  const s2 = newLpm([['10.0.0.0/8', 'eth1']]);
  assert.equal(last(traceLpm(s2, { kind: 'lookup', ip: '11.0.0.1' })).best, null);
  // host bits are cleared; re-adding a prefix replaces the next hop
  s = last(traceLpm(s, { kind: 'add', cidr: '10.1.2.77/24', nh: 'eth9' }));
  assert.equal(s.routes.length, 5);
  assert.equal(s.routes[look('10.1.2.3').best!].nh, 'eth9');
  assert.ok(traceLpm(s, { kind: 'add', cidr: 'bad', nh: 'x' })[0].tone === 'err');
});
