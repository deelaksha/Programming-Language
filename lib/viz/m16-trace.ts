/**
 * End-to-end configuration traces for Module 16: what each SONiC component does, and what it writes,
 * when one piece of configuration travels from the CLI to the ASIC.
 *
 * Grounded in the sources of this tree (paths relative to src/):
 *   sonic-mgmt-framework/CLI/clitree/cli-xml/{vlan,interface,ipv4,route_static,acl}.xml and CLI/actioner/*.py
 *   sonic-mgmt-common/translib (acl_app.go, translib.go), sonic-swss/cfgmgr (vlanmgr.cpp, intfmgr.cpp, sflowmgr.cpp),
 *   sonic-swss/orchagent (portsorch.cpp, intfsorch.cpp, neighorch.cpp, routeorch.cpp, aclorch.cpp, sfloworch.cpp),
 *   sonic-swss/neighsyncd, sonic-swss/fpmsyncd, sonic-sairedis (lib/, syncd/), sonic-swss-common/common/schema.h.
 * Key and field NAMES follow that code. Object ids, MAC addresses and the system MAC are EXAMPLES; on a real switch
 * they differ, and the hardware step is conceptual because ASIC table layouts are vendor-specific.
 */
import { OidAllocator, SWITCH_VID, oidStr, OBJ_TYPE, encodeOid } from './m16-redis';

export type NodeId = 'cli' | 'mgmt' | 'cfgdb' | 'mgrd' | 'kernel' | 'bgp' | 'appdb' | 'orch' | 'asicdb' | 'syncd' | 'sai' | 'asic';
export type DbName = 'CONFIG_DB' | 'APPL_DB' | 'STATE_DB' | 'ASIC_DB';
export interface DbWrite { db: DbName; key: string; fields: [string, string][] }
export interface SaiCall { fn: string; oid?: string; attrs: [string, string][] }
export interface TraceStep {
  node: NodeId;
  edge?: string;            // edge id the data travels on to reach this step
  packet?: string;          // short label drawn on the edge
  actor: string;            // process and container
  title: string;
  what: string;
  next: string;
  lines?: string[];         // commands, shell lines, HTTP request or Redis commands
  db?: DbWrite[];
  sai?: SaiCall[];
  hw?: string[];
  src?: string[];
}
export interface TraceInput {
  vlan: number; port: string; tagged: boolean;
  l3port: string; ip: string; route: string; nexthop: string; mac: string;
  aclName: string; aclSeq: number; aclSrc: string; aclDport: number;
}
export const DEFAULT_INPUT: TraceInput = {
  vlan: 100, port: 'Ethernet0', tagged: true, l3port: 'Ethernet4', ip: '10.0.0.1/24', route: '192.168.10.0/24',
  nexthop: '10.0.0.2', mac: '00:11:22:33:44:55', aclName: 'BLOCK_SSH', aclSeq: 10, aclSrc: '10.0.0.0/24', aclDport: 22,
};
export type ScenarioId = 'vlan' | 'member' | 'ip' | 'neigh' | 'route' | 'acl' | 'sflow';
export const SCENARIOS: { id: ScenarioId; label: string; mgr: string }[] = [
  { id: 'vlan', label: 'Create VLAN', mgr: 'vlanmgrd' },
  { id: 'member', label: 'Add VLAN member', mgr: 'vlanmgrd' },
  { id: 'ip', label: 'Interface IP', mgr: 'intfmgrd' },
  { id: 'neigh', label: 'Neighbor (ARP)', mgr: 'neighsyncd' },
  { id: 'route', label: 'Static route', mgr: 'intfmgrd' },
  { id: 'acl', label: 'ACL rule', mgr: '(none)' },
  { id: 'sflow', label: 'sFlow sampling', mgr: 'sflowmgrd' },
];

/* ---------------- small helpers (exported for tests) ---------------- */
export function parseIpv4(s: string): number | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s.trim());
  if (!m) return null;
  const p = m.slice(1).map(Number);
  if (p.some(x => x > 255)) return null;
  return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3];
}
export const ipStr = (n: number) => [24, 16, 8, 0].map(s => (n >>> s) & 255).join('.');
export function parsePrefix(s: string): { addr: number; len: number } | null {
  const m = /^([\d.]+)\/(\d{1,2})$/.exec(s.trim());
  if (!m) return null;
  const addr = parseIpv4(m[1]); const len = +m[2];
  return addr === null || len > 32 ? null : { addr, len };
}
export const maskOf = (len: number) => (len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0);
export const networkOf = (p: { addr: number; len: number }) => (p.addr & maskOf(p.len)) >>> 0;
export const broadcastOf = (p: { addr: number; len: number }) => (networkOf(p) | (~maskOf(p.len) >>> 0)) >>> 0;
export const sameSubnet = (a: number, p: { addr: number; len: number }) => ((a & maskOf(p.len)) >>> 0) === networkOf(p);
const portNum = (p: string) => Number(/^Ethernet(\d+)$/.exec(p)?.[1] ?? NaN);

/** Problems with the input, in words a learner can act on. Empty list = valid. */
export function validateInput(i: TraceInput): string[] {
  const e: string[] = [];
  if (!Number.isInteger(i.vlan) || i.vlan < 1 || i.vlan > 4094) e.push('VLAN id must be 1–4094 (create_vlan.py rejects anything else, and sonic-vlan.yang limits vlanid to 1..4094).');
  if (!/^Ethernet\d{1,3}$/.test(i.port)) e.push('Port must look like Ethernet0, Ethernet4, …');
  if (!/^Ethernet\d{1,3}$/.test(i.l3port)) e.push('Routed port must look like Ethernet4.');
  if (i.port === i.l3port) e.push('Use different ports for the VLAN member and the routed interface: this CLI refuses an IP address on a port that is a VLAN member.');
  const ip = parsePrefix(i.ip);
  if (!ip || ip.len < 1 || ip.len > 31) e.push('Interface address must be like 10.0.0.1/24 (prefix length 1–31).');
  else if (i.ip.trim() && ip.addr === networkOf(ip)) e.push('Interface address is the network address of its subnet; pick a host address.');
  const rt = parsePrefix(i.route);
  if (!rt) e.push('Route must be a prefix like 192.168.10.0/24.');
  else if (networkOf(rt) !== rt.addr) e.push(`Route prefix has host bits set; did you mean ${ipStr(networkOf(rt))}/${rt.len}?`);
  const nh = parseIpv4(i.nexthop);
  if (nh === null) e.push('Next hop must be an IPv4 address.');
  else if (ip && !sameSubnet(nh, ip)) e.push(`Next hop ${i.nexthop} is not inside ${i.ip}: zebra could not resolve it to an interface, so the route would stay inactive.`);
  else if (ip && nh === ip.addr) e.push('Next hop equals the interface address.');
  if (!/^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/i.test(i.mac)) e.push('Neighbor MAC must be like 00:11:22:33:44:55.');
  if (!/^[A-Za-z0-9_]{1,40}$/.test(i.aclName)) e.push('ACL name: letters, digits and _ only (max 40 here).');
  if (!Number.isInteger(i.aclSeq) || i.aclSeq < 1 || i.aclSeq > 65535) e.push('ACL sequence must be 1–65535.');
  if (!parsePrefix(i.aclSrc)) e.push('ACL source must be a prefix like 10.0.0.0/24.');
  if (!Number.isInteger(i.aclDport) || i.aclDport < 0 || i.aclDport > 65535) e.push('Destination port must be 0–65535.');
  return e;
}

/** OIDs used across scenarios. Indexes are examples; the type byte is the real SAI object type. */
export function exampleOids(i: TraceInput) {
  const a = new OidAllocator(0x22);   // start like the virtual-router example in SaiSerialize.cpp
  const vr = a.alloc('VIRTUAL_ROUTER');
  const cpu = a.alloc('PORT');
  const port = (p: string) => encodeOid({ switchIndex: 0, objectType: OBJ_TYPE.PORT, globalContext: 0, extensionsFlag: 0, index: 0x100 + portNum(p) });
  const o = {
    sw: SWITCH_VID, vr, cpu, port: port(i.port), l3port: port(i.l3port),
    vlan: a.alloc('VLAN'), bport: a.alloc('BRIDGE_PORT'), vmember: a.alloc('VLAN_MEMBER'),
    rif: a.alloc('ROUTER_INTERFACE'), nh: a.alloc('NEXT_HOP'),
    aclTable: a.alloc('ACL_TABLE'), aclGroup: a.alloc('ACL_TABLE_GROUP'), aclGroupMember: a.alloc('ACL_TABLE_GROUP_MEMBER'),
    aclCounter: a.alloc('ACL_COUNTER'), aclEntry: a.alloc('ACL_ENTRY'), sample: a.alloc('SAMPLEPACKET'),
  };
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, oidStr(v)])) as Record<keyof typeof o, string>;
}

const SYS_MAC = '52:54:00:12:34:56';   // example system MAC (DEVICE_METADATA|localhost mac)
const asicKey = (type: string, oid: string) => `ASIC_STATE:SAI_OBJECT_TYPE_${type}:${oid}`;
/** sai_serialize_route_entry key order: dest, switch_id, vr (see SaiSerialize.cpp). */
export const routeKey = (dest: string, sw: string, vr: string) => `ASIC_STATE:SAI_OBJECT_TYPE_ROUTE_ENTRY:{"dest":"${dest}","switch_id":"${sw}","vr":"${vr}"}`;
/** neighbor entry serialized with json.hpp, which sorts keys: ip, rif, switch_id. */
export const neighKey = (ip: string, rif: string, sw: string) => `ASIC_STATE:SAI_OBJECT_TYPE_NEIGHBOR_ENTRY:{"ip":"${ip}","rif":"${rif}","switch_id":"${sw}"}`;

/** Redis commands of ProducerStateTable::set for an APPL_DB table. */
const pstLines = (table: string, key: string, fvs: [string, string][]) => [
  `SADD ${table}_KEY_SET ${key}`,
  ...fvs.map(([f, v]) => `HSET _${table}:${key} ${f} ${v === '' ? '""' : v}`),
  `PUBLISH ${table}_CHANNEL@0 G`,
];

const syncdStep = (obj: string, extra = ''): TraceStep => ({
  node: 'syncd', edge: 'asicdb-syncd', packet: 'create', actor: 'syncd (syncd container)', title: 'syncd pops the operation and calls the vendor SAI',
  what: `syncd pops the "create" operation from ASIC_STATE_KEY_VALUE_OP_QUEUE (the same Lua pop writes the ASIC_STATE hash shown in the previous step). It translates every virtual id (VID) in the key and attributes into the real id (RID) the vendor SAI returned earlier, calls the vendor create function for the ${obj}, and records the new VID↔RID pair in the VIDTORID and RIDTOVID hashes.${extra}`,
  next: 'In synchronous mode syncd writes the status into the GETRESPONSE table, and orchagent\'s create call returns only then. Next: the vendor SAI talks to the SDK.',
  lines: ['HSET VIDTORID <VID> <RID>    (ASIC_DB, example)', 'HSET RIDTOVID <RID> <VID>'],
  src: ['sonic-sairedis/syncd/Syncd.cpp (processOidCreate, translateVidToRid)', 'sonic-sairedis/syncd/RedisClient.cpp (VIDTORID, RIDTOVID)'],
});
const saiStep = (fn: string, hwWhat: string): TraceStep => ({
  node: 'sai', edge: 'syncd-sai', packet: fn, actor: 'vendor SAI library + SDK (inside syncd)', title: 'Vendor SAI → SDK → driver',
  what: `The vendor's libsai implements ${fn}() by calling its own SDK, which computes the hardware entries for "${hwWhat}" and writes them through the kernel driver (PCIe register and table-memory writes, often DMA).`,
  next: 'This code is closed or vendor-specific, which is exactly why SAI exists: everything above this line is the same on every ASIC.',
  src: ['platform/<vendor>/ (e.g. platform/broadcom/sai.mk, platform/marvell-prestera)'],
});

/* ---------------- the scenarios ---------------- */
export function buildTrace(id: ScenarioId, i: TraceInput = DEFAULT_INPUT): TraceStep[] {
  const o = exampleOids(i);
  const V = `Vlan${i.vlan}`;
  const ip = parsePrefix(i.ip) ?? { addr: 0x0a000001, len: 24 };
  const rt = parsePrefix(i.route) ?? { addr: 0xc0a80a00, len: 24 };
  const subnet = `${ipStr(networkOf(ip))}/${ip.len}`;
  const src = parsePrefix(i.aclSrc) ?? { addr: 0x0a000000, len: 24 };
  const aclKey = `${i.aclName}_ACL_IPV4`;
  const prio = String(65536 - i.aclSeq);

  if (id === 'vlan') {
    const appFv: [string, string][] = [['admin_status', 'up'], ['mtu', '9100'], ['mac', SYS_MAC], ['host_ifname', '']];
    return [
      { node: 'cli', actor: 'KLISH CLI (mgmt-framework container)', title: 'The operator types a command',
        lines: ['sonic# configure terminal', `sonic(config)# vlan ${i.vlan}`],
        what: `KLISH matches the input against <COMMAND name="vlan"> in cli-xml/vlan.xml and runs its ACTION: python3 $SONIC_CLI_ROOT/create_vlan.py "${i.vlan}". The XML only parses; the actioner script does the work.`,
        next: 'The actioner validates the id (1–4094) and turns the command into a RESTCONF request.', src: ['sonic-mgmt-framework/CLI/clitree/cli-xml/vlan.xml', 'sonic-mgmt-framework/CLI/actioner/create_vlan.py'] },
      { node: 'mgmt', edge: 'cli-mgmt', packet: 'PATCH', actor: 'rest-server (mgmt-framework container)', title: 'Actioner → RESTCONF PATCH',
        lines: ['PATCH https://localhost/restconf/data/sonic-vlan:sonic-vlan/VLAN/VLAN_LIST', `{"sonic-vlan:VLAN_LIST": [{"name": "${V}", "vlanid": ${i.vlan}, "admin_status": "up"}]}`],
        what: 'cli_client.py sends the request to the REST server. handler.go maps PATCH to translib.Update(). The path names a sonic-* YANG model, whose containers and lists are CONFIG_DB tables and keys, so no OpenConfig translation is needed.',
        next: 'Before writing, CVL (config validation library) checks the data against sonic-vlan.yang: the name must match a pattern (Vlan1 … Vlan4095), vlanid must be in the range 1..4094, and a must expression requires vlanid to equal the number in the name.', src: ['sonic-mgmt-framework/rest/server/handler.go', 'sonic-mgmt-common/translib/translib.go', 'sonic-yang-models/yang-models/sonic-vlan.yang'] },
      { node: 'cfgdb', edge: 'mgmt-cfgdb', packet: 'HSET', actor: 'redis (database container), db 4', title: 'CONFIG_DB now holds the intent',
        db: [{ db: 'CONFIG_DB', key: `VLAN|${V}`, fields: [['vlanid', String(i.vlan)], ['admin_status', 'up']] }],
        lines: [`__keyspace@4__:VLAN|${V}  hset   (keyspace notification)`],
        what: 'translib writes the hash VLAN|Vlan<id>. CONFIG_DB uses "|" between table and key. Redis then publishes a keyspace notification for the key.',
        next: 'Nobody "calls" the next daemon: vlanmgrd is subscribed to VLAN|* and wakes up because of the notification.' },
      { node: 'mgrd', edge: 'cfgdb-mgrd', packet: 'notify', actor: 'vlanmgrd (swss container)', title: 'vlanmgrd configures Linux',
        lines: [`bridge vlan add vid ${i.vlan} dev Bridge self && ip link add link Bridge up name ${V} address ${SYS_MAC} type vlan id ${i.vlan}`],
        db: [{ db: 'STATE_DB', key: `VLAN_TABLE|${V}`, fields: [['state', 'ok']] }],
        what: `VlanMgr::doVlanTask reads the entry through a SubscriberStateTable, runs addHostVlan() (the shell line above) so the Linux kernel gets a ${V} netdev on the "Bridge" device, and records state=ok in STATE_DB so other daemons know the VLAN exists in the kernel.`,
        next: 'Then it publishes the VLAN for orchagent in APPL_DB.', src: ['sonic-swss/cfgmgr/vlanmgr.cpp (doVlanTask, addHostVlan)'] },
      { node: 'appdb', edge: 'mgrd-appdb', packet: 'PST set', actor: 'redis (database container), db 0', title: 'APPL_DB: the application view',
        lines: pstLines('VLAN_TABLE', V, appFv),
        db: [{ db: 'APPL_DB', key: `VLAN_TABLE:${V}`, fields: appFv }],
        what: 'vlanmgrd writes through a ProducerStateTable: the fields go into a staging hash _VLAN_TABLE:<key>, the key into VLAN_TABLE_KEY_SET, and one PUBLISH wakes the consumer. APPL_DB uses ":" as separator. mtu 9100 and mac are defaults vlanmgrd fills in.',
        next: 'orchagent\'s ConsumerStateTable moves the staging hash into VLAN_TABLE:<key> when it pops (shown as the final entry).', src: ['sonic-swss-common/common/producerstatetable.cpp'] },
      { node: 'orch', edge: 'appdb-orch', packet: 'pops', actor: 'orchagent / PortsOrch (swss container)', title: 'orchagent calls SAI create_vlan',
        sai: [{ fn: 'sai_vlan_api->create_vlan', oid: o.vlan, attrs: [['SAI_VLAN_ATTR_VLAN_ID', String(i.vlan)]] }],
        what: 'The Consumer for VLAN_TABLE pops the key, PortsOrch::doVlanTask calls addVlan(), which builds one SAI attribute and calls create_vlan(). In orchagent the "SAI" is libsairedis: it does not touch hardware.',
        next: 'sairedis allocates a virtual object id (VID) for the new VLAN and serializes the call into Redis.', src: ['sonic-swss/orchagent/portsorch.cpp (addVlan)'] },
      { node: 'asicdb', edge: 'orch-asicdb', packet: 'create', actor: 'sairedis in orchagent → redis db 1', title: 'ASIC_DB: the SAI object',
        db: [{ db: 'ASIC_DB', key: asicKey('VLAN', o.vlan), fields: [['SAI_VLAN_ATTR_VLAN_ID', String(i.vlan)]] }],
        what: `The VID ${o.vlan} encodes the object type in bits 55..48: 0x26 = 38 = SAI_OBJECT_TYPE_VLAN. The operation is pushed to ASIC_STATE_KEY_VALUE_OP_QUEUE; the hash above is what you see with redis-cli -n 1 after syncd pops it.`,
        next: 'syncd consumes the queue.', src: ['sonic-sairedis/lib/RedisRemoteSaiInterface.cpp', 'sonic-sairedis/lib/VirtualObjectIdManager.cpp'] },
      syncdStep('VLAN'),
      saiStep('create_vlan', `VLAN ${i.vlan}`),
      { node: 'asic', edge: 'sai-asic', packet: 'write', actor: 'switch ASIC', title: 'Hardware VLAN table (conceptual)',
        hw: [`VLAN table[${i.vlan}]: valid = 1, member ports = { } (empty), untagged ports = { }`, 'Spanning-tree / learning state for the VLAN: vendor defaults'],
        what: 'The VLAN now exists in the forwarding pipeline but has no members, so it forwards nothing yet. Exact table names and layouts are vendor-specific.',
        next: 'Try the "Add VLAN member" scenario next.' },
    ];
  }

  if (id === 'member') {
    const mode = i.tagged ? 'tagged' : 'untagged';
    const bridgeLine = i.tagged
      ? `ip link set ${i.port} master Bridge && bridge vlan del vid 1 dev ${i.port} && bridge vlan add vid ${i.vlan} dev ${i.port} `
      : `ip link set ${i.port} master Bridge && bridge vlan del vid 1 dev ${i.port} && bridge vlan add vid ${i.vlan} dev ${i.port} pvid untagged`;
    const sai: SaiCall[] = [
      { fn: 'sai_bridge_api->create_bridge_port', oid: o.bport, attrs: [['SAI_BRIDGE_PORT_ATTR_TYPE', 'SAI_BRIDGE_PORT_TYPE_PORT'], ['SAI_BRIDGE_PORT_ATTR_PORT_ID', o.port], ['SAI_BRIDGE_PORT_ATTR_ADMIN_STATE', 'true'], ['SAI_BRIDGE_PORT_ATTR_FDB_LEARNING_MODE', 'SAI_BRIDGE_PORT_FDB_LEARNING_MODE_HW']] },
      { fn: 'sai_vlan_api->create_vlan_member', oid: o.vmember, attrs: [['SAI_VLAN_MEMBER_ATTR_VLAN_ID', o.vlan], ['SAI_VLAN_MEMBER_ATTR_BRIDGE_PORT_ID', o.bport], ['SAI_VLAN_MEMBER_ATTR_VLAN_TAGGING_MODE', i.tagged ? 'SAI_VLAN_TAGGING_MODE_TAGGED' : 'SAI_VLAN_TAGGING_MODE_UNTAGGED']] },
    ];
    if (!i.tagged) sai.push({ fn: 'sai_port_api->set_port_attribute', oid: o.port, attrs: [['SAI_PORT_ATTR_PORT_VLAN_ID', String(i.vlan)]] });
    return [
      { node: 'cli', actor: 'KLISH CLI (mgmt-framework container)', title: 'The operator adds the port to the VLAN',
        lines: [`sonic(config)# interface ${i.port}`, i.tagged ? `sonic(conf-if-${i.port})# switchport trunk allowed Vlan add ${i.vlan}` : `sonic(conf-if-${i.port})# switchport access Vlan ${i.vlan}`],
        what: i.tagged
          ? 'In this tree the "switchport trunk" ACTION (cli-xml/interface.xml) first checks that the port has no IP address, then runs sonic_cli_if.py vlan_trunk_add_remove_ethernet.'
          : 'In this tree the "switchport access" ACTION (cli-xml/interface.xml) checks that the port has no IP address and writes CONFIG_DB itself with redis-cli.',
        next: 'This vendor tree writes CONFIG_DB directly with Redis commands for this command, skipping RESTCONF, translib and CVL. Upstream management-framework designs send it through REST like the VLAN command.', src: ['sonic-mgmt-framework/CLI/clitree/cli-xml/interface.xml', 'sonic-mgmt-framework/CLI/actioner/sonic_cli_if.py'] },
      { node: 'cfgdb', edge: 'cli-cfgdb', packet: 'HSET', actor: 'redis (database container), db 4', title: 'CONFIG_DB: the membership',
        lines: i.tagged ? [`HSET PORT|${i.port} tagged_vlans@ ${i.vlan}      (field used by this tree's actioner)`, `HSET VLAN_MEMBER|${V}|${i.port} tagging_mode tagged`] : [`HSET VLAN_MEMBER|${V}|${i.port} tagging_mode untagged`],
        db: [{ db: 'CONFIG_DB', key: `VLAN_MEMBER|${V}|${i.port}`, fields: [['tagging_mode', mode]] }],
        what: 'The key has three parts joined by "|": table VLAN_MEMBER, the VLAN, the port. tagging_mode is the only field.',
        next: 'vlanmgrd is subscribed to VLAN_MEMBER and wakes up.' },
      { node: 'mgrd', edge: 'cfgdb-mgrd', packet: 'notify', actor: 'vlanmgrd (swss container)', title: 'vlanmgrd waits for its dependencies, then configures Linux',
        lines: [bridgeLine.trim()],
        db: [{ db: 'STATE_DB', key: `VLAN_MEMBER_TABLE|${V}|${i.port}`, fields: [['state', 'ok']] }],
        what: `doVlanMemberTask first checks STATE_DB: is ${i.port} ready (PORT_TABLE|${i.port} state ok) and does ${V} exist (VLAN_TABLE|${V} state ok)? If not, it leaves the entry in its to-do map and retries later. Then it enslaves the port to the Linux Bridge and sets the VLAN filter.`,
        next: 'It republishes the member in APPL_DB.', src: ['sonic-swss/cfgmgr/vlanmgr.cpp (doVlanMemberTask, addHostVlanMember)'] },
      { node: 'appdb', edge: 'mgrd-appdb', packet: 'PST set', actor: 'redis (database container), db 0', title: 'APPL_DB: VLAN_MEMBER_TABLE',
        lines: pstLines('VLAN_MEMBER_TABLE', `${V}:${i.port}`, [['tagging_mode', mode]]),
        db: [{ db: 'APPL_DB', key: `VLAN_MEMBER_TABLE:${V}:${i.port}`, fields: [['tagging_mode', mode]] }],
        what: 'Same key parts, now joined with ":" because APPL_DB uses ":".', next: 'orchagent pops it.' },
      { node: 'orch', edge: 'appdb-orch', packet: 'pops', actor: 'orchagent / PortsOrch (swss container)', title: 'Two SAI objects: a bridge port and a VLAN member',
        sai,
        what: `SAI does not put a port directly into a VLAN. PortsOrch::addBridgePort() first makes ${i.port} a bridge port of the default .1Q bridge (only once per port), then addVlanMember() links the VLAN object and the bridge port.${i.tagged ? '' : ' For untagged members it also sets the port VLAN id (PVID), so untagged frames arriving on the port are classified into this VLAN.'}`,
        next: 'Notice that the attributes hold other objects\' VIDs: the VLAN VID and the bridge-port VID.', src: ['sonic-swss/orchagent/portsorch.cpp (addBridgePort, addVlanMember)'] },
      { node: 'asicdb', edge: 'orch-asicdb', packet: 'create ×2', actor: 'sairedis in orchagent → redis db 1', title: 'ASIC_DB: BRIDGE_PORT and VLAN_MEMBER',
        db: [
          { db: 'ASIC_DB', key: asicKey('BRIDGE_PORT', o.bport), fields: sai[0].attrs },
          { db: 'ASIC_DB', key: asicKey('VLAN_MEMBER', o.vmember), fields: sai[1].attrs },
        ],
        what: 'Type byte 0x3a = 58 = BRIDGE_PORT, 0x27 = 39 = VLAN_MEMBER. Object ids inside attribute values are VIDs too.', next: 'syncd must translate them.' },
      syncdStep('bridge port and the VLAN member', ' For the VLAN member it replaces BOTH object ids in the attributes (VLAN and bridge port) with RIDs: the vendor SAI has never seen a VID.'),
      saiStep('create_vlan_member', `port ${i.port} ${mode} in VLAN ${i.vlan}`),
      { node: 'asic', edge: 'sai-asic', packet: 'write', actor: 'switch ASIC', title: 'Hardware VLAN membership (conceptual)',
        hw: [`VLAN table[${i.vlan}]: member ports = { ${i.port} }, untagged ports = { ${i.tagged ? '' : i.port + ' '}}`, `${i.port}: ingress filter allows VID ${i.vlan}${i.tagged ? '' : `; PVID = ${i.vlan}`}`, `MAC learning on ${i.port} in hardware (FDB_LEARNING_MODE_HW)`],
        what: i.tagged ? `Frames leaving ${i.port} in VLAN ${i.vlan} keep their 802.1Q tag; tagged frames arriving with VID ${i.vlan} are accepted.` : `Frames leaving ${i.port} in VLAN ${i.vlan} are sent without a tag; untagged frames arriving on ${i.port} join VLAN ${i.vlan}.`,
        next: 'Learned MACs come back up the stack as FDB notifications from syncd to orchagent (the reverse direction).' },
    ];
  }

  if (id === 'ip') {
    const ipKey = `${i.l3port}|${i.ip}`;
    return [
      { node: 'cli', actor: 'KLISH CLI (mgmt-framework container)', title: 'Give a port an IP address',
        lines: [`sonic(config)# interface ${i.l3port}`, `sonic(conf-if-${i.l3port})# ip address ${i.ip}`],
        what: 'cli-xml/ipv4.xml runs sonic_cli_ipv4_config.py. It checks that the port is not a VLAN or PortChannel member and that the subnet does not overlap another address.',
        next: 'In this tree the script then writes CONFIG_DB with redis-cli (a direct path, without translib).', src: ['sonic-mgmt-framework/CLI/clitree/cli-xml/ipv4.xml', 'sonic-mgmt-framework/CLI/actioner/sonic_cli_ipv4_config.py'] },
      { node: 'cfgdb', edge: 'cli-cfgdb', packet: 'HSET', actor: 'redis (database container), db 4', title: 'CONFIG_DB: interface and address',
        db: [{ db: 'CONFIG_DB', key: `INTERFACE|${i.l3port}`, fields: [['NULL', 'NULL']] }, { db: 'CONFIG_DB', key: `INTERFACE|${ipKey}`, fields: [['NULL', 'NULL']] }],
        what: 'Two keys: INTERFACE|<port> says "this port is routed" (it creates a router interface), INTERFACE|<port>|<prefix> adds the address. Redis cannot store an empty hash, so SONiC writes the placeholder field NULL=NULL.',
        next: 'intfmgrd is subscribed to INTERFACE.' },
      { node: 'mgrd', edge: 'cfgdb-mgrd', packet: 'notify', actor: 'intfmgrd (swss container)', title: 'intfmgrd configures the kernel',
        lines: [`ip address add ${i.ip} broadcast ${ipStr(broadcastOf(ip))} dev ${i.l3port}`],
        db: [{ db: 'STATE_DB', key: `INTERFACE_TABLE|${ipKey}`, fields: [['state', 'ok']] }],
        what: 'IntfMgr::doIntfAddrTask waits until the port is ready, adds the address to the Linux netdev (so the kernel, FRR and ping can use it) and marks it ok in STATE_DB.',
        next: 'It publishes the interface and the address in APPL_DB.', src: ['sonic-swss/cfgmgr/intfmgr.cpp (setIntfIp, doIntfAddrTask)'] },
      { node: 'appdb', edge: 'mgrd-appdb', packet: 'PST set', actor: 'redis (database container), db 0', title: 'APPL_DB: INTF_TABLE',
        db: [{ db: 'APPL_DB', key: `INTF_TABLE:${i.l3port}`, fields: [['NULL', 'NULL']] }, { db: 'APPL_DB', key: `INTF_TABLE:${i.l3port}:${i.ip}`, fields: [['scope', 'global'], ['family', 'IPv4']] }],
        lines: pstLines('INTF_TABLE', `${i.l3port}:${i.ip}`, [['scope', 'global'], ['family', 'IPv4']]),
        what: 'The address key is <port>:<prefix>. The kernel, meanwhile, adds the connected route for the subnet; zebra sees it and fpmsyncd later writes ROUTE_TABLE:' + subnet + ' with ifname ' + i.l3port + '.',
        next: 'IntfsOrch pops both keys.', src: ['sonic-swss/cfgmgr/intfmgr.cpp'] },
      { node: 'orch', edge: 'appdb-orch', packet: 'pops', actor: 'orchagent / IntfsOrch (swss container)', title: 'Router interface + "IP to me" route',
        sai: [
          { fn: 'sai_router_intfs_api->create_router_interface', oid: o.rif, attrs: [['SAI_ROUTER_INTERFACE_ATTR_VIRTUAL_ROUTER_ID', o.vr], ['SAI_ROUTER_INTERFACE_ATTR_SRC_MAC_ADDRESS', SYS_MAC], ['SAI_ROUTER_INTERFACE_ATTR_TYPE', 'SAI_ROUTER_INTERFACE_TYPE_PORT'], ['SAI_ROUTER_INTERFACE_ATTR_PORT_ID', o.l3port], ['SAI_ROUTER_INTERFACE_ATTR_MTU', '9100']] },
          { fn: 'sai_route_api->create_route_entry', attrs: [['SAI_ROUTE_ENTRY_ATTR_PACKET_ACTION', 'SAI_PACKET_ACTION_FORWARD'], ['SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID', o.cpu]] },
        ],
        what: `The router interface (RIF) is the L3 identity of the port: its MAC and VRF. addIp2MeRoute() then installs ${ipStr(ip.addr)}/32 with the CPU port as next hop, so packets addressed to the switch itself are punted to the CPU. Later the connected route ${subnet} arrives from fpmsyncd and RouteOrch points it at the RIF.`,
        next: 'A route entry has no object id: its key is a structure (destination, VRF, switch).', src: ['sonic-swss/orchagent/intfsorch.cpp (addRouterIntfs, addIp2MeRoute)'] },
      { node: 'asicdb', edge: 'orch-asicdb', packet: 'create ×2', actor: 'sairedis in orchagent → redis db 1', title: 'ASIC_DB: RIF and route entry',
        db: [
          { db: 'ASIC_DB', key: asicKey('ROUTER_INTERFACE', o.rif), fields: [['SAI_ROUTER_INTERFACE_ATTR_VIRTUAL_ROUTER_ID', o.vr], ['SAI_ROUTER_INTERFACE_ATTR_SRC_MAC_ADDRESS', SYS_MAC], ['SAI_ROUTER_INTERFACE_ATTR_TYPE', 'SAI_ROUTER_INTERFACE_TYPE_PORT'], ['SAI_ROUTER_INTERFACE_ATTR_PORT_ID', o.l3port], ['SAI_ROUTER_INTERFACE_ATTR_MTU', '9100']] },
          { db: 'ASIC_DB', key: routeKey(`${ipStr(ip.addr)}/32`, o.sw, o.vr), fields: [['SAI_ROUTE_ENTRY_ATTR_PACKET_ACTION', 'SAI_PACKET_ACTION_FORWARD'], ['SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID', o.cpu]] },
        ],
        what: 'The route key is JSON with the fields in the order dest, switch_id, vr, exactly as sai_serialize_route_entry() prints them.', next: 'syncd translates switch_id and vr inside the key as well as the attributes.' },
      syncdStep('router interface and the route'),
      saiStep('create_router_interface', `RIF on ${i.l3port}`),
      { node: 'asic', edge: 'sai-asic', packet: 'write', actor: 'switch ASIC', title: 'Hardware L3 tables (conceptual)',
        hw: [`Router-interface table: RIF → port ${i.l3port}, MAC ${SYS_MAC}, VRF default, MTU 9100`, `Route table: ${ipStr(ip.addr)}/32 → trap to CPU`, `Route table (after fpmsyncd): ${subnet} → glean/ARP via RIF ${i.l3port}`],
        what: 'Packets to the switch address go to the CPU; packets to other hosts in the subnet need a neighbor (MAC) entry first.', next: 'See the "Neighbor (ARP)" scenario.' },
    ];
  }

  if (id === 'neigh') {
    return [
      { node: 'kernel', actor: 'Linux kernel (host network stack)', title: 'A neighbor is learned, not configured',
        lines: [`ARP reply from ${i.nexthop} is at ${i.mac}  (trapped to the CPU by CoPP, delivered on netdev ${i.l3port})`, `ip neigh: ${i.nexthop} dev ${i.l3port} lladdr ${i.mac} REACHABLE`],
        what: 'There is no CLI step and no CONFIG_DB entry: the ASIC traps ARP to the CPU, the vendor driver delivers it to the Linux netdev, and the kernel ARP code adds a neighbor entry.',
        next: 'The kernel announces the change with an RTM_NEWNEIGH netlink message.' },
      { node: 'mgrd', edge: 'mgrd-kernel', packet: 'netlink', actor: 'neighsyncd (swss container)', title: 'neighsyncd mirrors the kernel table',
        what: 'neighsyncd listens on rtnetlink. For every neighbor on a front-panel or VLAN interface it writes APPL_DB, skipping incomplete entries and broadcast MACs.',
        next: 'It writes NEIGH_TABLE through a ProducerStateTable.', src: ['sonic-swss/neighsyncd/neighsync.cpp'] },
      { node: 'appdb', edge: 'mgrd-appdb', packet: 'PST set', actor: 'redis (database container), db 0', title: 'APPL_DB: NEIGH_TABLE',
        lines: pstLines('NEIGH_TABLE', `${i.l3port}:${i.nexthop}`, [['neigh', i.mac], ['family', 'IPv4']]),
        db: [{ db: 'APPL_DB', key: `NEIGH_TABLE:${i.l3port}:${i.nexthop}`, fields: [['neigh', i.mac], ['family', 'IPv4']] }],
        what: 'Key = interface : IP address. The field "neigh" holds the MAC.', next: 'NeighOrch pops it.' },
      { node: 'orch', edge: 'appdb-orch', packet: 'pops', actor: 'orchagent / NeighOrch (swss container)', title: 'Neighbor entry + next hop',
        sai: [
          { fn: 'sai_neighbor_api->create_neighbor_entry', attrs: [['SAI_NEIGHBOR_ENTRY_ATTR_DST_MAC_ADDRESS', i.mac.toUpperCase()]] },
          { fn: 'sai_next_hop_api->create_next_hop', oid: o.nh, attrs: [['SAI_NEXT_HOP_ATTR_TYPE', 'SAI_NEXT_HOP_TYPE_IP'], ['SAI_NEXT_HOP_ATTR_IP', i.nexthop], ['SAI_NEXT_HOP_ATTR_ROUTER_INTERFACE_ID', o.rif]] },
        ],
        what: 'The neighbor entry teaches the ASIC the MAC to write into frames for this IP (it also acts as a /32 host route). The next-hop object is what routes will point to. Routes waiting for this next hop can now be programmed.',
        next: 'Both go to ASIC_DB.', src: ['sonic-swss/orchagent/neighorch.cpp (addNeighbor, addNextHop)'] },
      { node: 'asicdb', edge: 'orch-asicdb', packet: 'create ×2', actor: 'sairedis in orchagent → redis db 1', title: 'ASIC_DB: NEIGHBOR_ENTRY and NEXT_HOP',
        db: [
          { db: 'ASIC_DB', key: neighKey(i.nexthop, o.rif, o.sw), fields: [['SAI_NEIGHBOR_ENTRY_ATTR_DST_MAC_ADDRESS', i.mac.toUpperCase()]] },
          { db: 'ASIC_DB', key: asicKey('NEXT_HOP', o.nh), fields: [['SAI_NEXT_HOP_ATTR_TYPE', 'SAI_NEXT_HOP_TYPE_IP'], ['SAI_NEXT_HOP_ATTR_IP', i.nexthop], ['SAI_NEXT_HOP_ATTR_ROUTER_INTERFACE_ID', o.rif]] },
        ],
        what: 'The neighbor key is JSON with keys sorted (ip, rif, switch_id) because it is serialized with json.hpp.', next: 'syncd applies both.' },
      syncdStep('neighbor and next hop'),
      saiStep('create_neighbor_entry', `${i.nexthop} → ${i.mac}`),
      { node: 'asic', edge: 'sai-asic', packet: 'write', actor: 'switch ASIC', title: 'Hardware next-hop / egress table (conceptual)',
        hw: [`Host table: ${i.nexthop} (VRF default) → egress object`, `Egress object: RIF ${i.l3port}, dst MAC ${i.mac}, src MAC ${SYS_MAC}`],
        what: 'From now on the ASIC can rewrite MAC headers for this next hop without the CPU.', next: 'Static and BGP routes via this next hop become installable.' },
    ];
  }

  if (id === 'route') {
    return [
      { node: 'cli', actor: 'KLISH CLI (mgmt-framework container)', title: 'Configure a static route',
        lines: [`sonic(config)# ip route ${i.route} ${i.nexthop}`],
        what: 'cli-xml/route_static.xml runs sonic_cli_routing.py add default <prefix> nexthop=…, which (in this tree) writes CONFIG_DB directly.',
        next: 'Several next hops for one prefix are stored as comma-separated lists in the same fields.', src: ['sonic-mgmt-framework/CLI/clitree/cli-xml/route_static.xml', 'sonic-mgmt-framework/CLI/actioner/sonic_cli_routing.py'] },
      { node: 'cfgdb', edge: 'cli-cfgdb', packet: 'HSET', actor: 'redis (database container), db 4', title: 'CONFIG_DB: STATIC_ROUTE',
        db: [{ db: 'CONFIG_DB', key: `STATIC_ROUTE|default|${i.route}`, fields: [['nexthop', i.nexthop]] }],
        what: 'Key = STATIC_ROUTE | VRF | prefix (sonic-static-route.yang list key "vrf_name prefix"). Fields left at their default (ifname, distance, blackhole…) are not written.',
        next: 'No swss daemon handles static routes. The routing stack does.' },
      { node: 'bgp', edge: 'cfgdb-bgp', packet: 'notify', actor: 'frrcfgd → staticd → zebra (bgp container)', title: 'FRR computes the route',
        lines: [`ip route ${i.route} ${i.nexthop}     (FRR configuration pushed by frrcfgd)`, `zebra: ${i.route} via ${i.nexthop}, ${i.l3port} (recursive lookup through the connected route ${subnet})`],
        what: 'In this tree the bgp container runs frrcfgd (sonic-frr-mgmt-framework), which turns CONFIG_DB tables into FRR configuration; upstream community images usually use bgpcfgd\'s StaticRouteMgr for the same job. zebra resolves the next hop over the connected subnet, installs the route in the Linux kernel and sends it to fpmsyncd over the FPM socket.',
        next: 'fpmsyncd writes the result to APPL_DB.', src: ['sonic-frr-mgmt-framework/frrcfgd/frrcfgd.py', 'dockers/docker-fpm-frr/frr/supervisord/supervisord.conf.j2', 'sonic-swss/fpmsyncd/routesync.cpp'] },
      { node: 'appdb', edge: 'bgp-appdb', packet: 'PST set', actor: 'fpmsyncd (bgp container) → redis db 0', title: 'APPL_DB: ROUTE_TABLE',
        lines: pstLines('ROUTE_TABLE', i.route, [['nexthop', i.nexthop], ['ifname', i.l3port], ['protocol', 'static']]),
        db: [{ db: 'APPL_DB', key: `ROUTE_TABLE:${i.route}`, fields: [['nexthop', i.nexthop], ['ifname', i.l3port], ['protocol', 'static']] }],
        what: 'The same table carries BGP, OSPF, static and connected routes: APPL_DB holds the result of routing, not the configuration.',
        next: 'RouteOrch pops it.' },
      { node: 'orch', edge: 'appdb-orch', packet: 'pops', actor: 'orchagent / RouteOrch (swss container)', title: 'RouteOrch needs a next-hop object',
        sai: [{ fn: 'sai_route_api->create_route_entry', attrs: [['SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID', o.nh]] }],
        what: `RouteOrch looks up the next hop ${i.nexthop}@${i.l3port} in NeighOrch. If the neighbor is not resolved yet, the route stays in the to-do map and NeighOrch asks nbrmgrd (via APPL_DB NEIGH_RESOLVE_TABLE) to send an ARP request. Once the next-hop object exists, RouteOrch creates the route entry pointing at it (bulked with other routes).`,
        next: 'Route entries are keyed by prefix, VRF and switch.', src: ['sonic-swss/orchagent/routeorch.cpp (addRoute)', 'sonic-swss/orchagent/neighorch.cpp (resolveNeighbor)'] },
      { node: 'asicdb', edge: 'orch-asicdb', packet: 'create', actor: 'sairedis in orchagent → redis db 1', title: 'ASIC_DB: ROUTE_ENTRY',
        db: [{ db: 'ASIC_DB', key: routeKey(i.route, o.sw, o.vr), fields: [['SAI_ROUTE_ENTRY_ATTR_NEXT_HOP_ID', o.nh]] }],
        what: `Type byte of the next hop 0x04 = NEXT_HOP. Forward is the default packet action, so it is not written.`, next: 'syncd programs the route.' },
      syncdStep('route entry'),
      saiStep('create_route_entry', `${i.route} → ${i.nexthop}`),
      { node: 'asic', edge: 'sai-asic', packet: 'write', actor: 'switch ASIC', title: 'Hardware LPM table (conceptual)',
        hw: [`LPM/route table: ${i.route} (VRF default) → next hop ${i.nexthop}`, `Next hop → RIF ${i.l3port}, dst MAC ${i.mac} (from the neighbor entry)`],
        what: 'A packet to any address in the prefix now matches this entry by longest-prefix match and is forwarded at line rate.', next: 'Try the ACL scenario to filter traffic on the same port.' },
    ];
  }

  if (id === 'acl') {
    const rule: [string, string][] = [['PRIORITY', prio], ['PACKET_ACTION', 'DROP'], ['IP_PROTOCOL', '6'], ['SRC_IP', i.aclSrc], ['L4_DST_PORT', String(i.aclDport)], ['IP_TYPE', 'IPV4ANY']];
    return [
      { node: 'cli', actor: 'KLISH CLI (mgmt-framework container)', title: 'Create an ACL, a rule, and bind it',
        lines: [`sonic(config)# ip access-list ${i.aclName}`, `sonic(config-ipv4-acl)# seq ${i.aclSeq} deny tcp ${i.aclSrc} any eq ${i.aclDport}`, `sonic(config)# interface ${i.l3port}`, `sonic(conf-if-${i.l3port})# ip access-group ${i.aclName} in`],
        what: 'The ACL commands in cli-xml/acl.xml run sonic-cli-acl.py, which builds OpenConfig requests (openconfig-acl:acl/acl-sets/acl-set=<name>,ACL_IPV4/…).',
        next: 'This path does go through REST and translib.', src: ['sonic-mgmt-framework/CLI/clitree/cli-xml/acl.xml', 'sonic-mgmt-framework/CLI/actioner/sonic-cli-acl.py'] },
      { node: 'mgmt', edge: 'cli-mgmt', packet: 'PATCH', actor: 'rest-server + translib acl_app (mgmt-framework container)', title: 'OpenConfig → SONiC tables',
        lines: [`PATCH /restconf/data/openconfig-acl:acl/acl-sets/acl-set=${i.aclName},ACL_IPV4/acl-entries`],
        what: `The OpenConfig model does not look like CONFIG_DB, so it must be translated. ACL uses a hand-written app module (translib/acl_app.go): the ACL name becomes ${aclKey}, sequence ${i.aclSeq} becomes RULE_${i.aclSeq} with PRIORITY = 65536 − ${i.aclSeq} = ${prio} (lower sequence ⇒ higher priority), "tcp" becomes IP_PROTOCOL 6.`,
        next: 'translib also adds a DEFAULT_RULE (priority 1, DROP) to a new ACL: the implicit "deny everything else".', src: ['sonic-mgmt-common/translib/acl_app.go (convertOCAclRuleToInternalAclRule, createDefaultDenyAclRule)'] },
      { node: 'cfgdb', edge: 'mgmt-cfgdb', packet: 'HSET', actor: 'redis (database container), db 4', title: 'CONFIG_DB: ACL_TABLE and ACL_RULE',
        db: [
          { db: 'CONFIG_DB', key: `ACL_TABLE|${aclKey}`, fields: [['type', 'L3'], ['stage', 'INGRESS'], ['ports@', i.l3port], ['policy_desc', i.aclName]] },
          { db: 'CONFIG_DB', key: `ACL_RULE|${aclKey}|RULE_${i.aclSeq}`, fields: rule },
          { db: 'CONFIG_DB', key: `ACL_RULE|${aclKey}|DEFAULT_RULE`, fields: [['PRIORITY', '1'], ['PACKET_ACTION', 'DROP'], ['IP_TYPE', 'ANY']] },
        ],
        what: 'A field name ending in "@" (ports@) holds a list, stored as a comma-separated string.',
        next: 'Unusually, no *mgrd daemon and no APPL_DB step: AclOrch subscribes to CONFIG_DB ACL_TABLE and ACL_RULE directly.' },
      { node: 'orch', edge: 'cfgdb-orch', packet: 'notify', actor: 'orchagent / AclOrch (swss container)', title: 'ACL table, binding, counter and entry',
        sai: [
          { fn: 'sai_acl_api->create_acl_table', oid: o.aclTable, attrs: [['SAI_ACL_TABLE_ATTR_ACL_STAGE', 'SAI_ACL_STAGE_INGRESS'], ['SAI_ACL_TABLE_ATTR_FIELD_SRC_IP', 'true'], ['SAI_ACL_TABLE_ATTR_FIELD_IP_PROTOCOL', 'true'], ['SAI_ACL_TABLE_ATTR_FIELD_L4_DST_PORT', 'true'], ['…', 'other match fields of the L3 table type']] },
          { fn: 'sai_acl_api->create_acl_table_group_member', oid: o.aclGroupMember, attrs: [['SAI_ACL_TABLE_GROUP_MEMBER_ATTR_ACL_TABLE_GROUP_ID', o.aclGroup], ['SAI_ACL_TABLE_GROUP_MEMBER_ATTR_ACL_TABLE_ID', o.aclTable]] },
          { fn: 'sai_acl_api->create_acl_counter', oid: o.aclCounter, attrs: [['SAI_ACL_COUNTER_ATTR_TABLE_ID', o.aclTable], ['SAI_ACL_COUNTER_ATTR_ENABLE_PACKET_COUNT', 'true'], ['SAI_ACL_COUNTER_ATTR_ENABLE_BYTE_COUNT', 'true']] },
          { fn: 'sai_acl_api->create_acl_entry', oid: o.aclEntry, attrs: [['SAI_ACL_ENTRY_ATTR_TABLE_ID', o.aclTable], ['SAI_ACL_ENTRY_ATTR_PRIORITY', prio], ['SAI_ACL_ENTRY_ATTR_FIELD_SRC_IP', `${ipStr(networkOf(src))}&mask:${ipStr(maskOf(src.len))}`], ['SAI_ACL_ENTRY_ATTR_FIELD_IP_PROTOCOL', '6&mask:0xff'], ['SAI_ACL_ENTRY_ATTR_FIELD_L4_DST_PORT', `${i.aclDport}&mask:0xffff`], ['SAI_ACL_ENTRY_ATTR_ACTION_PACKET_ACTION', 'SAI_PACKET_ACTION_DROP'], ['SAI_ACL_ENTRY_ATTR_ACTION_COUNTER', o.aclCounter]] },
        ],
        what: `The table is bound to ${i.l3port} through an ACL table group (the port's SAI_PORT_ATTR_INGRESS_ACL points at the group). Each match is a value plus a mask: that is how a TCAM matches. The SAI attribute list above is shortened; the exact set depends on the table type and the platform.`,
        next: 'Each object becomes an ASIC_STATE entry.', src: ['sonic-swss/orchagent/aclorch.cpp', 'sonic-swss/orchagent/aclorch.h (MATCH_SRC_IP, ACTION_PACKET_ACTION)'] },
      { node: 'asicdb', edge: 'orch-asicdb', packet: 'create ×4', actor: 'sairedis in orchagent → redis db 1', title: 'ASIC_DB: ACL_ENTRY (one of several)',
        db: [{ db: 'ASIC_DB', key: asicKey('ACL_ENTRY', o.aclEntry), fields: [['SAI_ACL_ENTRY_ATTR_TABLE_ID', o.aclTable], ['SAI_ACL_ENTRY_ATTR_PRIORITY', prio], ['SAI_ACL_ENTRY_ATTR_FIELD_SRC_IP', `${ipStr(networkOf(src))}&mask:${ipStr(maskOf(src.len))}`], ['SAI_ACL_ENTRY_ATTR_FIELD_IP_PROTOCOL', '6&mask:0xff'], ['SAI_ACL_ENTRY_ATTR_FIELD_L4_DST_PORT', `${i.aclDport}&mask:0xffff`], ['SAI_ACL_ENTRY_ATTR_ACTION_PACKET_ACTION', 'SAI_PACKET_ACTION_DROP'], ['SAI_ACL_ENTRY_ATTR_ACTION_COUNTER', o.aclCounter]] }],
        what: 'Type byte 0x08 = ACL_ENTRY. Match values are serialized as "value&mask:mask".', next: 'syncd programs it.' },
      syncdStep('ACL objects'),
      saiStep('create_acl_entry', `deny tcp ${i.aclSrc} → port ${i.aclDport}`),
      { node: 'asic', edge: 'sai-asic', packet: 'write', actor: 'switch ASIC', title: 'Hardware TCAM (conceptual)',
        hw: [`TCAM slice for ingress ${i.l3port}: priority ${prio}: SIP ${ipStr(networkOf(src))}/${ipStr(maskOf(src.len))}, proto 6/0xff, L4 dport ${i.aclDport}/0xffff → DROP, count`, 'priority 1: match anything → DROP (DEFAULT_RULE)'],
        what: 'All TCAM entries are compared in parallel; the highest-priority hit wins. Counters are read back by syncd\'s flex-counter thread into COUNTERS_DB.', next: 'show access-lists reads those counters.' },
    ];
  }

  // sflow
  return [
    { node: 'cli', actor: 'KLISH CLI (mgmt-framework container)', title: 'Enable sFlow on a port',
      lines: ['sonic(config)# sflow enable', `sonic(config)# interface ${i.l3port}`, `sonic(conf-if-${i.l3port})# sflow enable`],
      what: 'The sFlow commands in cli-xml/sflow.xml run sonic-cli-sflow.py (enable_sflow_global, enable_sflow_interface).',
      next: 'The script sends OpenConfig requests to the REST server.', src: ['sonic-mgmt-framework/CLI/clitree/cli-xml/sflow.xml', 'sonic-mgmt-framework/CLI/actioner/sonic-cli-sflow.py'] },
    { node: 'mgmt', edge: 'cli-mgmt', packet: 'PATCH', actor: 'rest-server + translib transformer (mgmt-framework container)', title: 'OpenConfig sampling → SONiC tables',
      lines: ['PATCH /restconf/data/openconfig-sampling-sflow:sampling/sflow/config/enabled', `PATCH /restconf/data/openconfig-sampling-sflow:sampling/sflow/interfaces   (body: interface ${i.l3port}, enabled true)`],
      what: 'This model is translated by the transformer: openconfig-sampling-sflow-annot.yang attaches subtree transformers (sflow_xfmr, sflow_interface_xfmr …) to the OpenConfig nodes, and xfmr_sflow.go implements them in Go.',
      next: 'translib writes the result to CONFIG_DB.', src: ['sonic-mgmt-common/models/yang/annotations/openconfig-sampling-sflow-annot.yang', 'sonic-mgmt-common/translib/transformer/xfmr_sflow.go'] },
    { node: 'cfgdb', edge: 'mgmt-cfgdb', packet: 'HSET', actor: 'redis (database container), db 4', title: 'CONFIG_DB: SFLOW and SFLOW_SESSION',
      db: [{ db: 'CONFIG_DB', key: 'SFLOW|global', fields: [['admin_state', 'up']] }, { db: 'CONFIG_DB', key: `SFLOW_SESSION|${i.l3port}`, fields: [['admin_state', 'up']] }],
      what: 'Without an explicit sample_rate, the rate is derived from the port speed.', next: 'sflowmgrd (in the sflow container) is subscribed.' },
    { node: 'mgrd', edge: 'cfgdb-mgrd', packet: 'notify', actor: 'sflowmgrd (sflow container)', title: 'sflowmgrd picks the sampling rate',
      what: 'SflowMgr::findSamplingRate(): a global sample_rate if configured, otherwise the port\'s operational speed (or configured speed) in Mb/s. A 100G port (speed 100000) samples 1 packet in 100 000 by default.',
      next: 'It writes the session for orchagent.', src: ['sonic-swss/cfgmgr/sflowmgr.cpp (findSamplingRate)'] },
    { node: 'appdb', edge: 'mgrd-appdb', packet: 'PST set', actor: 'redis (database container), db 0', title: 'APPL_DB: SFLOW_SESSION_TABLE',
      db: [{ db: 'APPL_DB', key: `SFLOW_SESSION_TABLE:${i.l3port}`, fields: [['admin_state', 'up'], ['sample_rate', '100000']] }],
      lines: pstLines('SFLOW_SESSION_TABLE', i.l3port, [['admin_state', 'up'], ['sample_rate', '100000']]),
      what: 'sample_rate 100000 assumes a 100G port (example).', next: 'SflowOrch pops it.' },
    { node: 'orch', edge: 'appdb-orch', packet: 'pops', actor: 'orchagent / SflowOrch (swss container)', title: 'Sample-packet object, enabled on the port',
      sai: [
        { fn: 'sai_samplepacket_api->create_samplepacket', oid: o.sample, attrs: [['SAI_SAMPLEPACKET_ATTR_SAMPLE_RATE', '100000']] },
        { fn: 'sai_port_api->set_port_attribute', oid: o.l3port, attrs: [['SAI_PORT_ATTR_INGRESS_SAMPLEPACKET_ENABLE', o.sample]] },
      ],
      what: 'One SAMPLEPACKET object per distinct rate is shared by all ports using that rate.', next: 'Both go through ASIC_DB to syncd.', src: ['sonic-swss/orchagent/sfloworch.cpp'] },
    { node: 'asicdb', edge: 'orch-asicdb', packet: 'create+set', actor: 'sairedis in orchagent → redis db 1', title: 'ASIC_DB: SAMPLEPACKET',
      db: [{ db: 'ASIC_DB', key: asicKey('SAMPLEPACKET', o.sample), fields: [['SAI_SAMPLEPACKET_ATTR_SAMPLE_RATE', '100000']] }, { db: 'ASIC_DB', key: asicKey('PORT', o.l3port), fields: [['SAI_PORT_ATTR_INGRESS_SAMPLEPACKET_ENABLE', o.sample], ['…', 'the port\'s other attributes']] }],
      what: 'A "set" updates a field of an existing ASIC_STATE hash.', next: 'syncd programs the sampler.' },
    syncdStep('sample-packet object'),
    saiStep('create_samplepacket', `1-in-100000 sampling on ${i.l3port}`),
    { node: 'asic', edge: 'sai-asic', packet: 'write', actor: 'switch ASIC', title: 'Hardware sampler (conceptual), and the way back up',
      hw: [`${i.l3port} ingress sampler: rate 1/100000`, 'Sampled copies → CPU queue → driver → psample netlink group → hsflowd (sflow container) → sFlow collector'],
      what: 'Here the data flow reverses: the ASIC sends sampled packet copies to the CPU, the vendor driver hands them to the Linux psample module, and hsflowd exports them as sFlow datagrams.',
      next: 'The CoPP policer on the sample trap protects the CPU from too many samples.' },
  ];
}
