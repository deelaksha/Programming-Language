import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  simulate, defaultConfig, initialState, PRESETS, buildFrame, parseFrame, lpm, routeTable, aclLookup, parseIp,
  fdbLookup, refill, tokenKey, ipChecksum, STAGES, H, cidr,
} from '../lib/viz/m15sim';
import { parsePattern, patternOf, traceTcam, tmatch, expansion, TCAM_EXAMPLE, placeRows } from '../lib/viz/m15tcam';
import { traceQos, enqueue, parseSizes } from '../lib/viz/m15qos';
import { traceCopp, COPP_CLASSES } from '../lib/viz/m15copp';

const run = (k: keyof typeof PRESETS | string, cfg = defaultConfig(), st = initialState(cfg)) => simulate(cfg, st, PRESETS[k].pkt);

test('m15 sim: parser round-trips the fields it built, with a valid IPv4 checksum', () => {
  const p = { ...PRESETS['bgp'].pkt };
  const b = buildFrame(p);
  const r = parseFrame(b);
  assert.equal(r.vlan, 20); assert.equal(r.etype, 0x0800);
  assert.equal(r.ip!.dst, '10.0.20.1'); assert.equal(r.ip!.proto, 6); assert.equal(r.l4!.dport, 179);
  assert.equal(r.ip!.dscp, 48); assert.ok(r.ip!.csumOk);
  assert.deepEqual(r.states, ['parse_ethernet', 'parse_vlan', 'parse_ipv4', 'parse_tcp', 'accept']);
  // the 802.1Q tag sits at bytes 12..15 and the IPv4 header starts at 18
  assert.deepEqual(b.slice(12, 14), [0x81, 0x00]);
  assert.equal(r.headers.find(h => h.name === 'IPv4')!.start, 18);
});

test('m15 sim: IPv4 checksum of a known header', () => {
  // RFC 1071-style example header (checksum field zeroed) -> 0xb861
  const h = [0x45, 0x00, 0x00, 0x73, 0x00, 0x00, 0x40, 0x00, 0x40, 0x11, 0x00, 0x00, 0xc0, 0xa8, 0x00, 0x01, 0xc0, 0xa8, 0x00, 0xc7];
  assert.equal(ipChecksum(h), 0xb861);
});

test('m15 sim: every preset produces one step per stage', () => {
  for (const k of Object.keys(PRESETS)) {
    const r = run(k);
    assert.deepEqual(r.steps.map(s => s.stage), STAGES.map(s => s.id), k);
  }
});

test('m15 sim: L2 flood, learning, then a known-unicast hit', () => {
  const cfg = defaultConfig();
  let st = initialState(cfg);
  const a = simulate(cfg, st, PRESETS['l2-unknown'].pkt);
  assert.equal(a.result.action, 'flood');
  assert.deepEqual(a.result.ports.map(p => [p.port, p.tagged]), [[2, false], [4, true]]);
  assert.ok(fdbLookup(a.state.fdb, 10, H.h1) >= 0, 'source learned');
  st = a.state;
  // reply from h4 arrives tagged on the trunk: h1 is now known, so it is a single forward
  const b = simulate(cfg, st, { ...PRESETS['l2-unknown'].pkt, inPort: 4, vlan: 10, src: H.h4, dst: H.h1 });
  assert.equal(b.result.action, 'forward');
  assert.deepEqual(b.result.ports, [{ port: 1, tagged: false, vid: 10 }]);
});

test('m15 sim: VLAN filter, routing, default route, blackhole', () => {
  assert.equal(run('vlan-drop').result.action, 'drop');
  const l3 = run('l3').result;
  assert.equal(l3.action, 'forward'); assert.deepEqual(l3.ports, [{ port: 3, tagged: false, vid: 20 }]);
  assert.deepEqual(l3.rewrite, { src: H.rmac, dst: H.h3, ttl: 63 });
  const d = run('default').result;
  assert.deepEqual(d.ports, [{ port: 4, tagged: true, vid: 20 }]);
  assert.equal(run('blackhole').result.action, 'drop');
});

test('m15 sim: LPM picks the longest prefix, not the first', () => {
  const rows = routeTable(defaultConfig());
  assert.equal(rows[lpm(rows, '192.168.3.4')].len, 16);
  assert.equal(rows[lpm(rows, '10.0.20.1')].len, 32);
  assert.equal(rows[lpm(rows, '10.0.20.9')].len, 24);
  assert.equal(rows[lpm(rows, '1.2.3.4')].len, 0);
  assert.deepEqual(cidr('10.0.20.7/24'), { v: parseIp('10.0.20.0'), m: 0xffffff00, len: 24 });
});

test('m15 sim: ACL priority, deny, and the policer running out of tokens', () => {
  const cfg = defaultConfig();
  const k = { src: parseIp('10.0.10.11')!, dst: parseIp('10.0.20.13')!, proto: 6, dport: 23 };
  assert.equal(cfg.acl[aclLookup(cfg.acl, k)].action, 'deny');
  assert.equal(cfg.acl[aclLookup(cfg.acl, { ...k, dport: 22 })].action, 'permit');
  assert.equal(run('acl-deny').result.action, 'drop');
  let st = initialState(cfg);
  const acts: string[] = [];
  for (let i = 0; i < 4; i++) { const r = simulate(cfg, st, PRESETS['police'].pkt); acts.push(r.result.action); st = r.state; }
  assert.deepEqual(acts, ['forward', 'forward', 'forward', 'drop']);   // CBS = 3
  st = refill(cfg, st, 1);
  assert.equal(st.tokens[tokenKey.acl(1)], 2);                          // CIR = 2 per second
  assert.equal(simulate(cfg, st, PRESETS['police'].pkt).result.action, 'forward');
});

test('m15 sim: traps go to the right CPU queue; ARP request is flooded and copied', () => {
  const arp = run('arp').result;
  assert.equal(arp.action, 'flood'); assert.equal(arp.cpu!.trap, 'arp_req'); assert.ok(arp.cpu!.copy);
  assert.equal(run('bgp').result.cpu!.trap, 'bgp');
  assert.equal(run('ttl').result.cpu!.trap, 'ttl_error');
  assert.equal(run('nbr-miss').result.cpu!.trap, 'neighbor_miss');
  assert.equal(run('lldp').result.cpu!.sai, 'SAI_HOSTIF_TRAP_TYPE_LLDP');
  // empty CoPP bucket: the trapped packet is dropped
  const cfg = defaultConfig(); const st = initialState(cfg); st.tokens[tokenKey.copp('queue4_group1')] = 0;
  assert.equal(simulate(cfg, st, PRESETS['bgp'].pkt).result.action, 'drop');
});

test('m15 tcam: ternary patterns, matching and priority encoding', () => {
  const t = parsePattern('1010xxxx')!;
  assert.deepEqual(t, { v: 0b10100000, m: 0b11110000 });
  assert.equal(patternOf(t), '1010xxxx');
  assert.ok(tmatch(0b10101100, t)); assert.ok(!tmatch(0b10111100, t));
  assert.equal(expansion(t), 16);
  assert.equal(parsePattern('10x'), null);
  const rows = placeRows(TCAM_EXAMPLE);
  assert.deepEqual(rows.map(r => r.prio), [30, 10, 5, 0]);
  const tr = traceTcam(TCAM_EXAMPLE, 0b10101100);
  assert.equal(tr.steps.length, rows.length + 2);
  assert.equal(tr.rows[tr.steps.at(-1)!.winner!].action, 'deny');
  assert.equal(tr.rows[traceTcam(TCAM_EXAMPLE, 0b10100001).steps.at(-1)!.winner!].action, 'permit');
  assert.equal(tr.rows[traceTcam(TCAM_EXAMPLE, 0b00000001).steps.at(-1)!.winner!].action, 'default: permit');
});

test('m15 qos: tail drop, strict priority, WRR and DWRR', () => {
  assert.deepEqual(enqueue([[1, 2, 3]], 2), { admitted: [[1, 2]], dropped: [[3]] });
  assert.deepEqual(parseSizes('64, 1500'), [64, 1500]); assert.equal(parseSizes('10'), null);
  const queues = [[1500, 1500, 1500], [64, 64, 64]];
  const sp = traceQos({ queues, weights: [1, 1], limit: 8, mode: 'sp', quantum: 1500 });
  assert.deepEqual(sp.steps.map(s => s.q), [1, 1, 1, 0, 0, 0]);
  const wrr = traceQos({ queues, weights: [1, 1], limit: 8, mode: 'wrr', quantum: 1500 });
  assert.deepEqual(wrr.steps.map(s => s.q), [0, 1, 0, 1, 0, 1]);
  // DWRR with equal weights shares bytes: a 1500-byte queue and a 64-byte queue get the same quantum
  const d = traceQos({ queues: [[1500, 1500], [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100]], weights: [1, 1], limit: 32, mode: 'dwrr', quantum: 1500 });
  const firstRound = d.steps.slice(0, 16);
  assert.equal(firstRound.filter(s => s.q === 1 && s.sent).length, 15);   // 15 x 100 = 1500 bytes
  assert.equal(d.steps.at(-1)!.bytes[0], 3000);
  // a packet larger than the deficit waits for the next round
  const big = traceQos({ queues: [[1500]], weights: [1], limit: 8, mode: 'dwrr', quantum: 1000 });
  assert.equal(big.steps[0].sent, null); assert.equal(big.steps[0].deficit[0], 1000);
  assert.equal(big.steps[1].sent, 1500); assert.equal(big.steps[1].deficit[0], 0);
});

test('m15 copp: policers protect BGP during an ARP flood', () => {
  const on = traceCopp(COPP_CLASSES, { copp: true, cpuPps: 1000, seconds: 8 });
  const off = traceCopp(COPP_CLASSES, { copp: false, cpuPps: 1000, seconds: 8 });
  const bgp = (t: typeof on, s: number) => t[s - 1].rows.find(r => r.name === 'BGP')!;
  const arp = (t: typeof on, s: number) => t[s - 1].rows.find(r => r.name === 'ARP')!;
  assert.equal(arp(on, 5).admitted, 600);
  assert.equal(bgp(on, 5).delivered, 200);
  assert.ok(bgp(off, 5).delivered < 20);
  assert.equal(bgp(off, 1).delivered, 200);
});

test('m15 sim: the config text editor round-trips and reports errors', async () => {
  const { cfgToText, textToCfg } = await import('../lib/viz/m15sim');
  const cfg = defaultConfig();
  const back = textToCfg(cfgToText(cfg), cfg.ports, cfg.routerMac);
  assert.deepEqual(back.errors, []);
  assert.deepEqual(JSON.parse(JSON.stringify(back.cfg)), cfg);   // JSON drops the undefined optional fields
  const bad = textToCfg({ ...cfgToText(cfg), vlans: 'vlan 10: 1u 9t\nvlan 20: 1u' }, cfg.ports, cfg.routerMac);
  assert.equal(bad.cfg, undefined);
  assert.ok(bad.errors.some(e => /no port 9/.test(e)));
});
