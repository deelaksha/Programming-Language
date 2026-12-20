import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MiniRedis, producerSet, producerDel, consumerPops, pstNames, DB, encodeOid, decodeOid, oidStr, parseOid, OidAllocator,
  SWITCH_VID, OBJ_TYPE,
} from '../lib/viz/m16-redis';
import { buildTrace, SCENARIOS, DEFAULT_INPUT, validateInput, parsePrefix, networkOf, broadcastOf, ipStr, maskOf, routeKey, neighKey, exampleOids } from '../lib/viz/m16-trace';
import { CONTAINERS, DB_EXAMPLES, PACKET_CASES } from '../lib/viz/m16-data';

test('m16 OID: bit layout matches VirtualObjectIdManager.cpp', () => {
  // static_assert values from the source: 0x012345e789abcdef
  const f = decodeOid(0x012345e789abcdefn);
  assert.deepEqual(f, { switchIndex: 0x01, objectType: 0x23, globalContext: 0x45, extensionsFlag: 1, index: 0x6789abcdef });
  assert.equal(encodeOid(f), 0x012345e789abcdefn);
  // the comment's example: VIRTUAL_ROUTER oid 0x0003000000000001
  assert.equal(encodeOid({ switchIndex: 0, objectType: 3, globalContext: 0, extensionsFlag: 0, index: 1 }), 0x0003000000000001n);
  assert.equal(oidStr(SWITCH_VID), 'oid:0x21000000000000');
  assert.equal(parseOid('oid:0x26000000000024'), 0x26000000000024n);
  assert.equal(parseOid('nonsense'), null);
});

test('m16 OID allocator: type byte per object, one shared counter', () => {
  const a = new OidAllocator(5);
  const v = a.alloc('VLAN'), m = a.alloc('VLAN_MEMBER');
  assert.equal(decodeOid(v).objectType, OBJ_TYPE.VLAN);
  assert.equal(decodeOid(v).index, 5);
  assert.equal(decodeOid(m).index, 6);
  assert.equal(oidStr(v), 'oid:0x26000000000005');
  assert.throws(() => a.alloc('NOPE'));
});

test('m16 ProducerStateTable / ConsumerStateTable follow the Lua scripts', () => {
  const r = new MiniRedis();
  producerSet(r, DB.APPL_DB, 'VLAN_TABLE', 'Vlan100', [['admin_status', 'up'], ['mtu', '9100']]);
  const n = pstNames(0, 'VLAN_TABLE');
  assert.deepEqual(r.log.map(c => c.args[0]), ['SADD', 'HSET', 'HSET', 'PUBLISH']);
  assert.equal(r.log[3].args[1], 'VLAN_TABLE_CHANNEL@0');
  assert.ok(r.get(0, n.staging('Vlan100')));
  assert.equal(r.get(0, 'VLAN_TABLE:Vlan100'), undefined, 'not visible before the consumer pops');
  // a second set before the pop does not publish again (key already in the set)
  producerSet(r, DB.APPL_DB, 'VLAN_TABLE', 'Vlan100', [['mtu', '1500']]);
  assert.equal(r.events.filter(e => e.channel === 'VLAN_TABLE_CHANNEL@0').length, 1);
  const got = consumerPops(r, 0, 'VLAN_TABLE');
  assert.deepEqual(got, [{ key: 'Vlan100', op: 'SET', fvs: [['admin_status', 'up'], ['mtu', '1500']] }]);
  assert.deepEqual(r.hgetall(0, 'VLAN_TABLE:Vlan100', true), [['admin_status', 'up'], ['mtu', '1500']]);
  assert.equal(r.get(0, n.staging('Vlan100')), undefined);
  assert.equal(r.get(0, n.keySet), undefined);
  // delete
  producerDel(r, 0, 'VLAN_TABLE', 'Vlan100');
  const d = consumerPops(r, 0, 'VLAN_TABLE');
  assert.deepEqual(d, [{ key: 'Vlan100', op: 'DEL', fvs: [] }]);
  assert.equal(r.get(0, 'VLAN_TABLE:Vlan100'), undefined);
});

test('m16 MiniRedis emits keyspace notifications for CONFIG_DB writes', () => {
  const r = new MiniRedis();
  r.hset(DB.CONFIG_DB, 'VLAN|Vlan100', 'vlanid', '100');
  assert.deepEqual(r.events.at(-1), { db: 4, channel: '__keyspace@4__:VLAN|Vlan100', message: 'hset' });
});

test('m16 prefix helpers', () => {
  const p = parsePrefix('10.0.0.1/24')!;
  assert.equal(ipStr(networkOf(p)), '10.0.0.0');
  assert.equal(ipStr(broadcastOf(p)), '10.0.0.255');
  assert.equal(ipStr(maskOf(24)), '255.255.255.0');
  assert.equal(ipStr(maskOf(0)), '0.0.0.0');
  assert.equal(parsePrefix('300.1.1.1/24'), null);
  assert.equal(parsePrefix('10.0.0.0/33'), null);
});

test('m16 trace: input validation', () => {
  assert.deepEqual(validateInput(DEFAULT_INPUT), []);
  assert.ok(validateInput({ ...DEFAULT_INPUT, vlan: 4095 }).length);
  assert.ok(validateInput({ ...DEFAULT_INPUT, nexthop: '10.9.9.9' }).some(e => /not inside/.test(e)));
  assert.ok(validateInput({ ...DEFAULT_INPUT, route: '192.168.10.1/24' }).some(e => /host bits/.test(e)));
  assert.ok(validateInput({ ...DEFAULT_INPUT, l3port: 'Ethernet0' }).some(e => /different ports/.test(e)));
});

test('m16 trace: every scenario is a consistent walk with real key formats', () => {
  const nodes = new Set(['cli', 'mgmt', 'cfgdb', 'mgrd', 'kernel', 'bgp', 'appdb', 'orch', 'asicdb', 'syncd', 'sai', 'asic']);
  for (const s of SCENARIOS) {
    const steps = buildTrace(s.id, DEFAULT_INPUT);
    assert.ok(steps.length >= 7, s.id);
    assert.equal(steps.at(-1)!.node, 'asic', s.id);
    assert.ok(steps.some(t => t.node === 'syncd'), s.id);
    for (const t of steps) {
      assert.ok(nodes.has(t.node), `${s.id}: ${t.node}`);
      for (const w of t.db ?? []) {
        if (w.db === 'CONFIG_DB' || w.db === 'STATE_DB') assert.ok(w.key.includes('|') && !/^[A-Z_]+:/.test(w.key), `${s.id}: ${w.key}`);
        if (w.db === 'APPL_DB') assert.ok(/^[A-Z_]+:/.test(w.key), `${s.id}: ${w.key}`);
        if (w.db === 'ASIC_DB') assert.ok(w.key.startsWith('ASIC_STATE:SAI_OBJECT_TYPE_'), `${s.id}: ${w.key}`);
      }
    }
  }
  const vlan = buildTrace('vlan', DEFAULT_INPUT);
  const keys = vlan.flatMap(t => t.db ?? []).map(w => w.key);
  assert.ok(keys.includes('VLAN|Vlan100'));
  assert.ok(keys.includes('VLAN_TABLE:Vlan100'));
  assert.ok(keys.some(k => /^ASIC_STATE:SAI_OBJECT_TYPE_VLAN:oid:0x26[0-9a-f]{12}$/.test(k)));
  const mem = buildTrace('member', { ...DEFAULT_INPUT, tagged: false });
  const orch = mem.find(t => t.node === 'orch')!;
  assert.ok(orch.sai!.some(c => c.attrs.some(([a, v]) => a === 'SAI_PORT_ATTR_PORT_VLAN_ID' && v === '100')), 'untagged sets PVID');
  assert.ok(buildTrace('member', DEFAULT_INPUT).find(t => t.node === 'orch')!.sai!.every(c => c.fn !== 'sai_port_api->set_port_attribute'));
  const acl = buildTrace('acl', DEFAULT_INPUT).flatMap(t => t.db ?? []);
  assert.ok(acl.some(w => w.key === 'ACL_RULE|BLOCK_SSH_ACL_IPV4|RULE_10' && w.fields.some(([f, v]) => f === 'PRIORITY' && v === '65526')));
});

test('m16 trace: ASIC_DB keys for structured objects', () => {
  const o = exampleOids(DEFAULT_INPUT);
  assert.equal(routeKey('0.0.0.0/0', 'oid:0x21000000000000', 'oid:0x3000000000022'),
    'ASIC_STATE:SAI_OBJECT_TYPE_ROUTE_ENTRY:{"dest":"0.0.0.0/0","switch_id":"oid:0x21000000000000","vr":"oid:0x3000000000022"}');
  assert.equal(o.vr, 'oid:0x3000000000022');
  assert.ok(neighKey('10.0.0.2', o.rif, o.sw).indexOf('"ip"') < neighKey('10.0.0.2', o.rif, o.sw).indexOf('"rif"'));
  // object type byte of each example oid
  assert.equal(decodeOid(parseOid(o.vlan)!).objectType, OBJ_TYPE.VLAN);
  assert.equal(decodeOid(parseOid(o.bport)!).objectType, OBJ_TYPE.BRIDGE_PORT);
  assert.equal(decodeOid(parseOid(o.rif)!).objectType, OBJ_TYPE.ROUTER_INTERFACE);
});

test('m16 data: containers, example DB entries and packet cases are well-formed', () => {
  assert.equal(new Set(CONTAINERS.map(c => c.id)).size, CONTAINERS.length);
  for (const c of CONTAINERS) assert.ok(c.role.length > 40 && c.processes.length > 0, c.id);
  const ids = Object.fromEntries(DB_EXAMPLES.map(d => [d.name, d.id]));
  assert.deepEqual(ids, { CONFIG_DB: 4, APPL_DB: 0, STATE_DB: 6, ASIC_DB: 1, COUNTERS_DB: 2 });
  for (const d of DB_EXAMPLES) for (const e of d.entries) {
    if (d.sep === '|' && e.key.includes(d.sep)) assert.ok(!e.key.includes(':') || /\d+\.\d+/.test(e.key) || e.key.startsWith('ACL'), e.key);
    assert.ok(e.fields.length > 0, e.key);
  }
  for (const p of PACKET_CASES) { assert.ok(p.asic.length && p.vs.length); assert.ok(p.vs.every(s => s.cpu), `${p.id}: VS path is all software`); }
});

test('m16 pub/sub session: snapshots follow each command', async () => {
  const { runPubSub } = await import('../lib/viz/m16-redis');
  const s = runPubSub('VLAN_TABLE', [
    { kind: 'set', key: 'Vlan100', fvs: [['admin_status', 'up']] },
    { kind: 'pop' },
    { kind: 'del', key: 'Vlan100' },
    { kind: 'pop' },
  ]);
  assert.equal(s[0].cmd.args.join(' '), 'SADD VLAN_TABLE_KEY_SET Vlan100');
  assert.deepEqual(s[0].state.map(k => k.key), ['VLAN_TABLE_KEY_SET']);
  assert.ok(s.some(x => x.event?.channel === 'VLAN_TABLE_CHANNEL@0'));
  const firstPopEnd = s.filter(x => x.op === 1).at(-1)!;
  assert.deepEqual(firstPopEnd.delivered, [{ key: 'Vlan100', op: 'SET', fvs: [['admin_status', 'up']] }]);
  assert.deepEqual(firstPopEnd.state.map(k => k.key), ['VLAN_TABLE:Vlan100']);
  const last = s.at(-1)!;
  assert.deepEqual(last.delivered, [{ key: 'Vlan100', op: 'DEL', fvs: [] }]);
  assert.deepEqual(last.state, []);
});
