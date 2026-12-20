import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  skbAlloc, skbApply, skbRun, SKB_SCENARIOS, headroom, tailroom,
  rxPath, txPath, nfPath, gsoSegments, inetCsum, wireBytes, NF_HOOKS,
} from '../lib/viz/m13';

test('m13 skb: reserve, put, push and pull move the right pointers', () => {
  let s = skbAlloc(64);
  assert.deepEqual([s.data, s.tail, s.len, headroom(s), tailroom(s)], [0, 0, 0, 0, 64]);
  let st = skbApply(s, { op: 'reserve', n: 32 }); s = st.state;
  assert.deepEqual([s.data, s.tail, s.len], [32, 32, 0]);
  assert.deepEqual(st.moved, ['data', 'tail']);
  st = skbApply(s, { op: 'put', n: 10, layer: 'pay' }); s = st.state;
  assert.deepEqual([s.data, s.tail, s.len], [32, 42, 10]);
  assert.deepEqual(st.written, [32, 33, 34, 35, 36, 37, 38, 39, 40, 41]);
  st = skbApply(s, { op: 'push', n: 20, layer: 'ip' }); s = st.state;
  assert.deepEqual([s.data, s.tail, s.len], [12, 42, 30]);
  assert.equal(s.cells[12], 'ip'); assert.equal(s.cells[31], 'ip'); assert.equal(s.cells[32], 'pay');
  st = skbApply(s, { op: 'pull', n: 20 }); s = st.state;
  assert.deepEqual([s.data, s.tail, s.len], [32, 42, 10]);
  assert.equal(s.cells[12], 'ip', 'pull does not erase the header bytes');
  assert.equal(headroom(s) + s.len + tailroom(s), 64);
});

test('m13 skb: errors follow the kernel (under/over panic, pull NULL) and leave the state unchanged', () => {
  const s = skbApply(skbAlloc(32), { op: 'reserve', n: 4 }).state;
  const u = skbApply(s, { op: 'push', n: 8, layer: 'eth' });
  assert.equal(u.tone, 'err'); assert.match(u.note, /skb_under_panic/); assert.equal(u.state, s);
  const o = skbApply(s, { op: 'put', n: 29, layer: 'pay' });
  assert.equal(o.tone, 'err'); assert.match(o.note, /skb_over_panic/);
  const p = skbApply(s, { op: 'pull', n: 1 });
  assert.equal(p.tone, 'err'); assert.match(p.note, /NULL/);
  const filled = skbApply(s, { op: 'put', n: 4, layer: 'pay' }).state;
  assert.equal(skbApply(filled, { op: 'reserve', n: 2 }).tone, 'warn', 'reserve on a non-empty skb is allowed but wrong');
});

test('m13 skb: scenarios run as described', () => {
  const tx = skbRun(SKB_SCENARIOS.tx.size, SKB_SCENARIOS.tx.ops);
  const last = tx.steps.at(-1)!.state;
  assert.ok(tx.steps.every(s => s.tone === 'ok'));
  assert.deepEqual([last.data, last.tail, last.len], [6, 60, 54]);
  const rx = skbRun(SKB_SCENARIOS.rx.size, SKB_SCENARIOS.rx.ops).steps.at(-1)!.state;
  assert.deepEqual([rx.data, rx.len], [8 + 42, 12]);
  assert.equal(rx.cells[rx.data], 'pay');
  const panic = skbRun(SKB_SCENARIOS.panic.size, SKB_SCENARIOS.panic.ops);
  assert.equal(panic.steps.length, 4, 'stops at the IPv4 push');
  assert.match(panic.steps.at(-1)!.note, /skb_under_panic: push 20 bytes but headroom is only 6/);
});

test('m13 skb: VLAN insert moves the MACs and strip restores the frame', () => {
  const r = skbRun(SKB_SCENARIOS.vlan.size, SKB_SCENARIOS.vlan.ops);
  assert.ok(r.steps.every(s => s.tone === 'ok'));
  const tagged = r.steps[4].state, untagged = r.steps[3].state, back = r.steps[5].state;
  assert.equal(tagged.data, untagged.data - 4);
  assert.equal(tagged.len, untagged.len + 4);
  assert.deepEqual(tagged.cells.slice(tagged.data, tagged.data + 18),
    [...Array(12).fill('eth'), 'vlan', 'vlan', 'vlan', 'vlan', 'eth', 'eth']);
  assert.deepEqual([back.data, back.len], [untagged.data, untagged.len]);
  assert.deepEqual(back.cells.slice(back.data, back.data + 14), Array(14).fill('eth'));
  assert.equal(skbApply(skbAlloc(40), { op: 'vlan_insert' }).tone, 'err');
});

test('m13 rx path: stages per packet kind', () => {
  const ids = (k: Parameters<typeof rxPath>[0]) => rxPath(k).map(s => s.id);
  assert.deepEqual(ids('tcp'), ['nic', 'irq', 'softirq', 'poll', 'gro', 'core', 'ip', 'local', 'l4', 'sock']);
  assert.deepEqual(ids('arp').slice(-2), ['core', 'arp']);
  assert.deepEqual(ids('fwd').slice(-3), ['ip', 'fwd', 'out']);
  assert.equal(rxPath('udp').find(s => s.id === 'l4')!.fn, 'udp_rcv()');
  assert.equal(rxPath('tcp').at(-1)!.ctx, 'process');
  assert.ok(rxPath('tcp').filter(s => s.id !== 'nic' && s.id !== 'irq' && s.id !== 'sock').every(s => s.ctx === 'softirq'));
});

test('m13 tx path: qdisc, full ring and TSO change the stages', () => {
  const base = txPath({ qdisc: 'fq_codel', ringFull: false, tso: true }).map(s => s.id);
  assert.deepEqual(base, ['app', 'tcp', 'ip', 'neigh', 'devq', 'qdisc', 'gso', 'drv', 'wire']);
  const full = txPath({ qdisc: 'fq_codel', ringFull: true, tso: true });
  assert.deepEqual(full.map(s => s.id).slice(-3), ['compl', 'drv', 'wire']);
  assert.equal(full.find(s => s.id === 'drv')!.ctx, 'softirq');
  assert.match(txPath({ qdisc: 'fq_codel', ringFull: false, tso: false }).find(s => s.id === 'gso')!.note, /skb_gso_segment/);
  assert.equal(txPath({ qdisc: 'noqueue', ringFull: false, tso: true }).find(s => s.id === 'qdisc')!.label, 'noqueue');
});

test('m13 netfilter: hook order per destination and DROP placement', () => {
  const hooks = (r: ReturnType<typeof nfPath>) => r.steps.filter(s => (NF_HOOKS as string[]).includes(s.at)).map(s => s.at);
  assert.deepEqual(hooks(nfPath('local', null)), ['PREROUTING', 'INPUT']);
  assert.deepEqual(hooks(nfPath('forward', null)), ['PREROUTING', 'FORWARD', 'POSTROUTING']);
  assert.deepEqual(hooks(nfPath('output', null)), ['OUTPUT', 'POSTROUTING']);
  const d = nfPath('forward', 'FORWARD');
  assert.equal(d.delivered, false); assert.equal(d.ruleSeen, true);
  assert.equal(d.steps.at(-1)!.verdict, 'DROP');
  const miss = nfPath('local', 'FORWARD');
  assert.equal(miss.delivered, true); assert.equal(miss.ruleSeen, false);
});

test('m13 gso: segments and checksum', () => {
  const s = gsoSegments(4000, 1448, 1000, 0x1c46);
  assert.deepEqual(s.map(x => [x.seq, x.len, x.ipId, x.totLen, x.last]), [
    [1000, 1448, 0x1c46, 1500, false], [2448, 1448, 0x1c47, 1500, false], [3896, 1104, 0x1c48, 1156, true]]);
  assert.equal(wireBytes(s), 1514 * 2 + 1170);
  assert.equal(gsoSegments(1448, 1448, 0, 0).length, 1);
  assert.equal(gsoSegments(65000, 1448, 0, 0xfffe)[2].ipId, 0, 'IP id wraps at 16 bits');
  // the classic example header 45 00 00 73 ... c0 a8 00 c7 has checksum 0xb861
  const hdr = [0x45, 0x00, 0x00, 0x73, 0x00, 0x00, 0x40, 0x00, 0x40, 0x11, 0x00, 0x00, 0xc0, 0xa8, 0x00, 0x01, 0xc0, 0xa8, 0x00, 0xc7];
  assert.equal(inetCsum(hdr), 0xb861);
  hdr[10] = 0xb8; hdr[11] = 0x61;
  assert.equal(inetCsum(hdr), 0);
  // same header as the lesson's C program
  assert.equal(inetCsum([0x45, 0, 0x05, 0xdc, 0x1c, 0x46, 0x40, 0, 0x40, 0x06, 0, 0, 0xac, 0x10, 0x0a, 0x63, 0xac, 0x10, 0x0a, 0x0c]), 0xac46);
});
