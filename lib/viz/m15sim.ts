// Module 15: a teaching model of a switch ASIC forwarding pipeline.
// Generic, publicly documented structure (parser -> match-action stages -> traffic manager -> egress),
// NOT any vendor's chip. Table layouts, stage order and the CoPP numbers are examples. The CoPP groups are
// modelled on SONiC's default files/image_config/copp/copp_cfg.j2 (values change between releases).

export type StageId = 'parse' | 'vlan' | 'l2' | 'rmac' | 'lpm' | 'nh' | 'acl' | 'policer' | 'queue' | 'egress' | 'out';
export const STAGES: { id: StageId; name: string; sub: string }[] = [
  { id: 'parse', name: 'Parser', sub: 'bytes → fields' },
  { id: 'vlan', name: 'Ingress VLAN', sub: 'tag / PVID / filter' },
  { id: 'l2', name: 'L2 FDB', sub: 'learn src, find dst' },
  { id: 'rmac', name: 'Router MAC', sub: 'bridge or route?' },
  { id: 'lpm', name: 'L3 LPM', sub: 'longest prefix' },
  { id: 'nh', name: 'Next hop', sub: 'neighbor, rewrite' },
  { id: 'acl', name: 'ACL TCAM', sub: 'priority match' },
  { id: 'policer', name: 'Policer', sub: 'token bucket' },
  { id: 'queue', name: 'Queue', sub: 'traffic class' },
  { id: 'egress', name: 'Egress VLAN', sub: 'tag or untag' },
  { id: 'out', name: 'Output', sub: 'port / flood / CPU' },
];

export type PktType = 'ipv4' | 'arp-req' | 'arp-reply' | 'lldp' | 'lacp';
export type Proto = 'tcp' | 'udp' | 'icmp';
export interface Packet {
  inPort: number; dst: string; src: string; vlan: number | null; pcp: number;
  type: PktType; srcIp: string; dstIp: string; proto: Proto; dport: number; ttl: number; dscp: number;
}
export interface VlanCfg { vid: number; members: { port: number; tagged: boolean }[]; svi?: { ip: string; len: number } }
export interface FdbEntry { vid: number; mac: string; port: number; type: 'static' | 'dynamic' }
export interface RouteCfg { prefix: string; len: number; kind: 'nexthop' | 'drop'; nh?: string }
export interface NeighborCfg { ip: string; mac: string; vid: number }
export type AclAction = 'permit' | 'deny' | 'police' | 'trap';
export interface AclCfg { prio: number; src: string; dst: string; proto: Proto | 'any'; dport: number | null; action: AclAction; cir?: number; cbs?: number; name: string }
export interface SwitchCfg { ports: number[]; routerMac: string; vlans: VlanCfg[]; fdb: FdbEntry[]; routes: RouteCfg[]; neighbors: NeighborCfg[]; acl: AclCfg[] }
/** State that survives between injected packets: learned FDB entries and policer tokens. */
export interface SwitchState { fdb: FdbEntry[]; tokens: Record<string, number> }

export interface CoppGroup { id: string; queue: number; cir: number; cbs: number; action: 'trap' | 'copy' }
// Example CoPP groups (packets per second, sr_tcm), after SONiC's default copp_cfg.j2.
export const COPP: Record<string, CoppGroup> = {
  queue4_group1: { id: 'queue4_group1', queue: 4, cir: 6000, cbs: 6000, action: 'trap' },
  queue4_group2: { id: 'queue4_group2', queue: 4, cir: 600, cbs: 600, action: 'copy' },
  queue4_group3: { id: 'queue4_group3', queue: 4, cir: 100, cbs: 100, action: 'trap' },
  queue1_group1: { id: 'queue1_group1', queue: 1, cir: 6000, cbs: 6000, action: 'trap' },
  queue1_group3: { id: 'queue1_group3', queue: 1, cir: 200, cbs: 200, action: 'trap' },
  default: { id: 'default', queue: 0, cir: 600, cbs: 600, action: 'trap' },
};
// trap id -> [SAI trap type, CoPP group]
export const TRAPS: Record<string, { sai: string; group: string }> = {
  lacp: { sai: 'SAI_HOSTIF_TRAP_TYPE_LACP', group: 'queue4_group1' },
  bgp: { sai: 'SAI_HOSTIF_TRAP_TYPE_BGP', group: 'queue4_group1' },
  arp_req: { sai: 'SAI_HOSTIF_TRAP_TYPE_ARP_REQUEST', group: 'queue4_group2' },
  arp_resp: { sai: 'SAI_HOSTIF_TRAP_TYPE_ARP_RESPONSE', group: 'queue4_group2' },
  lldp: { sai: 'SAI_HOSTIF_TRAP_TYPE_LLDP', group: 'queue4_group3' },
  ip2me: { sai: 'SAI_HOSTIF_TRAP_TYPE_IP2ME', group: 'queue1_group1' },
  neighbor_miss: { sai: 'SAI_HOSTIF_TRAP_TYPE_NEIGHBOR_MISS', group: 'queue1_group3' },
  ttl_error: { sai: 'SAI_HOSTIF_TRAP_TYPE_TTL_ERROR', group: 'default' },
  acl: { sai: 'ACL action TRAP', group: 'default' },
};

// ------------------------------------------------------------------ addresses
export const BCAST = 'ff:ff:ff:ff:ff:ff';
export const LLDP_MAC = '01:80:c2:00:00:0e';
export const LACP_MAC = '01:80:c2:00:00:02';
export function parseMac(s: string): number[] | null {
  const p = s.trim().toLowerCase().split(/[:-]/);
  if (p.length !== 6 || p.some(x => !/^[0-9a-f]{1,2}$/.test(x))) return null;
  return p.map(x => parseInt(x, 16));
}
export const fmtMac = (b: number[]) => b.map(x => x.toString(16).padStart(2, '0')).join(':');
export const normMac = (s: string) => { const b = parseMac(s); return b ? fmtMac(b) : s.trim().toLowerCase(); };
export function parseIp(s: string): number | null {
  const p = s.trim().split('.');
  if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null;
  return ((+p[0] << 24) | (+p[1] << 16) | (+p[2] << 8) | +p[3]) >>> 0;
}
export const fmtIp = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
export const maskOf = (len: number) => (len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0);
/** 'any' or 'a.b.c.d/len' -> value/mask (ternary form). */
export function cidr(s: string): { v: number; m: number; len: number } | null {
  if (s.trim() === 'any' || s.trim() === '') return { v: 0, m: 0, len: 0 };
  const [ip, l] = s.split('/');
  const v = parseIp(ip); const len = l === undefined ? 32 : +l;
  if (v === null || !Number.isInteger(len) || len < 0 || len > 32) return null;
  return { v: (v & maskOf(len)) >>> 0, m: maskOf(len), len };
}
const isMulticast = (mac: string) => ((parseMac(mac)?.[0] ?? 0) & 1) === 1;
const hex = (n: number, w: number) => '0x' + n.toString(16).padStart(w, '0');

// ------------------------------------------------------------------ frame bytes and parser
const PROTO_NUM: Record<Proto, number> = { icmp: 1, tcp: 6, udp: 17 };
const ETYPE: Record<PktType, number> = { ipv4: 0x0800, 'arp-req': 0x0806, 'arp-reply': 0x0806, lldp: 0x88cc, lacp: 0x8809 };
const be16 = (v: number) => [(v >> 8) & 255, v & 255];
const be32 = (v: number) => [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];

export function ipChecksum(h: number[]): number {
  let s = 0;
  for (let i = 0; i < h.length; i += 2) s += (h[i] << 8) | h[i + 1];
  while (s > 0xffff) s = (s & 0xffff) + (s >>> 16);
  return ~s & 0xffff;
}

/** Builds the first bytes of the frame on the wire (no preamble, no FCS). */
export function buildFrame(p: Packet): number[] {
  const out = [...(parseMac(p.dst) ?? [0, 0, 0, 0, 0, 0]), ...(parseMac(p.src) ?? [0, 0, 0, 0, 0, 0])];
  if (p.vlan !== null) out.push(0x81, 0x00, ...be16(((p.pcp & 7) << 13) | (p.vlan & 0xfff)));
  out.push(...be16(ETYPE[p.type]));
  const sip = parseIp(p.srcIp) ?? 0, dip = parseIp(p.dstIp) ?? 0;
  if (p.type === 'ipv4') {
    const l4len = p.proto === 'tcp' ? 20 : 8;
    const h = [0x45, (p.dscp & 63) << 2, ...be16(20 + l4len), 0, 0, 0x40, 0, p.ttl & 255, PROTO_NUM[p.proto], 0, 0, ...be32(sip), ...be32(dip)];
    const c = ipChecksum(h); h[10] = c >> 8; h[11] = c & 255;
    out.push(...h);
    if (p.proto === 'icmp') out.push(8, 0, 0, 0);
    else out.push(...be16(49152), ...be16(p.dport));
  } else if (p.type === 'arp-req' || p.type === 'arp-reply') {
    out.push(0, 1, 8, 0, 6, 4, 0, p.type === 'arp-req' ? 1 : 2, ...(parseMac(p.src) ?? []), ...be32(sip),
      ...(p.type === 'arp-req' ? [0, 0, 0, 0, 0, 0] : (parseMac(p.dst) ?? [])), ...be32(dip));
  } else {
    out.push(0, 0, 0, 0);   // start of the LLDP / LACP payload (not decoded by this model)
  }
  return out;
}

export interface Hdr { name: string; start: number; end: number }
export interface Parsed {
  dst: string; src: string; vlan: number | null; pcp: number; etype: number;
  ip?: { src: string; dst: string; proto: number; ttl: number; dscp: number; ihl: number; csumOk: boolean };
  l4?: { sport: number; dport: number };
  arp?: { op: number; spa: string; tpa: string };
  headers: Hdr[]; states: string[];
}

/** A parse graph over a byte array: ethernet -> [vlan] -> ipv4 -> l4 | arp | accept. */
export function parseFrame(b: number[]): Parsed {
  const rd16 = (o: number) => (b[o] << 8) | b[o + 1];
  const rd32 = (o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  const r: Parsed = { dst: fmtMac(b.slice(0, 6)), src: fmtMac(b.slice(6, 12)), vlan: null, pcp: 0, etype: 0, headers: [{ name: 'Ethernet', start: 0, end: 14 }], states: ['parse_ethernet'] };
  let off = 12;
  let et = rd16(off); off += 2;
  if (et === 0x8100) {
    const tci = rd16(off); r.pcp = tci >> 13; r.vlan = tci & 0xfff;
    r.headers[0].end = 12; r.headers.push({ name: '802.1Q tag', start: 12, end: 16 });
    off += 2; et = rd16(off); off += 2; r.states.push('parse_vlan');
    r.headers.push({ name: 'EtherType', start: 16, end: 18 });
  }
  r.etype = et;
  if (et === 0x0800) {
    r.states.push('parse_ipv4');
    const ihl = b[off] & 15;
    r.ip = { dscp: b[off + 1] >> 2, ttl: b[off + 8], proto: b[off + 9], src: fmtIp(rd32(off + 12)), dst: fmtIp(rd32(off + 16)), ihl, csumOk: ipChecksum(b.slice(off, off + ihl * 4)) === 0 };
    r.headers.push({ name: 'IPv4', start: off, end: off + ihl * 4 });
    off += ihl * 4;
    if (r.ip.proto === 6 || r.ip.proto === 17) {
      r.states.push(r.ip.proto === 6 ? 'parse_tcp' : 'parse_udp');
      r.l4 = { sport: rd16(off), dport: rd16(off + 2) };
      r.headers.push({ name: r.ip.proto === 6 ? 'TCP ports' : 'UDP ports', start: off, end: off + 4 });
    } else if (r.ip.proto === 1) {
      r.states.push('parse_icmp'); r.headers.push({ name: 'ICMP', start: off, end: off + 4 });
    }
  } else if (et === 0x0806) {
    r.states.push('parse_arp');
    r.arp = { op: rd16(off + 6), spa: fmtIp(rd32(off + 14)), tpa: fmtIp(rd32(off + 24)) };
    r.headers.push({ name: 'ARP', start: off, end: off + 28 });
  } else {
    r.headers.push({ name: et === 0x88cc ? 'LLDP payload' : et === 0x8809 ? 'LACP payload' : 'payload', start: off, end: b.length });
  }
  r.states.push('accept');
  return r;
}

// ------------------------------------------------------------------ lookups (also used by tests)
export function fdbLookup(fdb: FdbEntry[], vid: number, mac: string): number {
  const m = normMac(mac);
  return fdb.findIndex(e => e.vid === vid && normMac(e.mac) === m);
}

export interface RouteRow { prefix: string; len: number; kind: 'local' | 'connected' | 'nexthop' | 'drop'; nh?: string; vid?: number }
/** The routing table the ASIC holds: local /32s and connected subnets from the VLAN interfaces, plus configured routes. */
export function routeTable(cfg: SwitchCfg): RouteRow[] {
  const rows: RouteRow[] = [];
  for (const v of cfg.vlans) if (v.svi) {
    const c = cidr(`${v.svi.ip}/${v.svi.len}`);
    if (!c) continue;
    rows.push({ prefix: v.svi.ip, len: 32, kind: 'local', vid: v.vid });
    rows.push({ prefix: fmtIp(c.v), len: c.len, kind: 'connected', vid: v.vid });
  }
  for (const r of cfg.routes) { const c = cidr(`${r.prefix}/${r.len}`); if (c) rows.push({ prefix: fmtIp(c.v), len: c.len, kind: r.kind, nh: r.nh }); }
  return rows;
}
/** Longest prefix match: among the rows whose prefix covers ip, the one with the largest length. */
export function lpm(rows: RouteRow[], ip: string): number {
  const a = parseIp(ip); if (a === null) return -1;
  let best = -1;
  rows.forEach((r, i) => {
    const p = parseIp(r.prefix)!;
    if (((a & maskOf(r.len)) >>> 0) === ((p & maskOf(r.len)) >>> 0) && (best < 0 || r.len > rows[best].len)) best = i;
  });
  return best;
}

export interface AclKey { src: number; dst: number; proto: number; dport: number }
/** Ternary (TCAM) form of an ACL entry: one value/mask pair per field. */
export function aclTernary(e: AclCfg) {
  const s = cidr(e.src) ?? { v: 0, m: 0 }, d = cidr(e.dst) ?? { v: 0, m: 0 };
  return {
    src: { v: s.v, m: s.m }, dst: { v: d.v, m: d.m },
    proto: e.proto === 'any' ? { v: 0, m: 0 } : { v: PROTO_NUM[e.proto], m: 0xff },
    dport: e.dport === null ? { v: 0, m: 0 } : { v: e.dport, m: 0xffff },
  };
}
const tmatch = (k: number, f: { v: number; m: number }) => ((k & f.m) >>> 0) === ((f.v & f.m) >>> 0);
/** Returns the index (into acl) of the highest-priority matching entry, or -1. Larger prio wins. */
export function aclLookup(acl: AclCfg[], k: AclKey): number {
  let best = -1;
  acl.forEach((e, i) => {
    const t = aclTernary(e);
    if (tmatch(k.src, t.src) && tmatch(k.dst, t.dst) && tmatch(k.proto, t.proto) && tmatch(k.dport, t.dport) && (best < 0 || e.prio > acl[best].prio)) best = i;
  });
  return best;
}

// ------------------------------------------------------------------ the pipeline
export interface TableView { name: string; cols: string[]; rows: string[][]; hit?: number; hitTone?: 'ok' | 'err' | 'warn'; note?: string }
export type StepStatus = 'pass' | 'hit' | 'miss' | 'learn' | 'drop' | 'trap' | 'skip' | 'flood' | 'green' | 'red';
export interface SimStep { stage: StageId; status: StepStatus; label: string; note: string; tables: TableView[]; meta: [string, string][] }
export interface OutCopy { port: number; tagged: boolean; vid: number }
export interface SimResult {
  action: 'forward' | 'flood' | 'drop' | 'trap';
  ports: OutCopy[]; reason: string;
  cpu?: { trap: string; sai: string; group: string; queue: number; admitted: boolean; copy: boolean };
  rewrite?: { src: string; dst: string; ttl: number };
}
export interface SimRun { parsed: Parsed; bytes: number[]; steps: SimStep[]; result: SimResult; state: SwitchState }

const fdbView = (fdb: FdbEntry[], hit?: number, tone?: TableView['hitTone'], note?: string): TableView =>
  ({ name: 'FDB (exact match on VLAN + MAC)', cols: ['VLAN', 'MAC', 'port', 'type'], rows: fdb.map(e => [String(e.vid), normMac(e.mac), `p${e.port}`, e.type]), hit, hitTone: tone, note });
const vlanView = (cfg: SwitchCfg, hit?: number, tone?: TableView['hitTone']): TableView =>
  ({ name: 'VLAN membership', cols: ['VLAN', 'members (u = untagged, t = tagged)'], rows: cfg.vlans.map(v => [String(v.vid), v.members.map(m => `p${m.port}${m.tagged ? 't' : 'u'}`).join(' ') || '—']), hit, hitTone: tone });
const routeView = (rows: RouteRow[], hit?: number, tone?: TableView['hitTone']): TableView =>
  ({ name: 'Routes (LPM)', cols: ['prefix', 'action'], rows: rows.map(r => [`${r.prefix}/${r.len}`, r.kind === 'local' ? 'local: to CPU (IP2ME)' : r.kind === 'connected' ? `connected, Vlan${r.vid}` : r.kind === 'drop' ? 'drop (blackhole)' : `via ${r.nh}`]), hit, hitTone: tone });
const nbrView = (cfg: SwitchCfg, hit?: number, tone?: TableView['hitTone']): TableView =>
  ({ name: 'Neighbors (IP → MAC)', cols: ['IP', 'MAC', 'VLAN'], rows: cfg.neighbors.map(n => [n.ip, normMac(n.mac), String(n.vid)]), hit, hitTone: tone });
const aclView = (acl: AclCfg[], hit?: number, tone?: TableView['hitTone']): TableView =>
  ({ name: 'Ingress ACL (TCAM, larger priority wins)', cols: ['prio', 'src', 'dst', 'proto', 'dport', 'action'], rows: acl.map(e => [String(e.prio), e.src, e.dst, e.proto, e.dport === null ? 'any' : String(e.dport), e.action === 'police' ? `police ${e.cir} pps` : e.action]), hit, hitTone: tone });
const coppView = (gid: string, tokens: number): TableView => {
  const g = COPP[gid];
  return { name: 'CoPP trap group', cols: ['group', 'action', 'CPU queue', 'CIR (pps)', 'CBS', 'tokens now'], rows: [[g.id, g.action, String(g.queue), String(g.cir), String(g.cbs), String(tokens)]], hit: 0 };
};

export const tokenKey = { acl: (i: number) => `acl${i}`, copp: (g: string) => `copp:${g}` };
export function initialTokens(cfg: SwitchCfg): Record<string, number> {
  const t: Record<string, number> = {};
  cfg.acl.forEach((e, i) => { if (e.action === 'police') t[tokenKey.acl(i)] = e.cbs ?? 1; });
  for (const g of Object.values(COPP)) t[tokenKey.copp(g.id)] = g.cbs;
  return t;
}
/** One second passes: every bucket gains CIR tokens, capped at CBS. */
export function refill(cfg: SwitchCfg, st: SwitchState, seconds = 1): SwitchState {
  const t = { ...st.tokens };
  cfg.acl.forEach((e, i) => { if (e.action === 'police') t[tokenKey.acl(i)] = Math.min(e.cbs ?? 1, (t[tokenKey.acl(i)] ?? 0) + (e.cir ?? 0) * seconds); });
  for (const g of Object.values(COPP)) t[tokenKey.copp(g.id)] = Math.min(g.cbs, (t[tokenKey.copp(g.id)] ?? 0) + g.cir * seconds);
  return { ...st, tokens: t };
}

export function simulate(cfg: SwitchCfg, st0: SwitchState, p: Packet): SimRun {
  const st: SwitchState = { fdb: st0.fdb.map(e => ({ ...e })), tokens: { ...st0.tokens } };
  const bytes = buildFrame(p);
  const pr = parseFrame(bytes);
  const steps: SimStep[] = [];
  const meta: Record<string, string> = {};
  const push = (stage: StageId, status: StepStatus, label: string, note: string, tables: TableView[] = []) =>
    steps.push({ stage, status, label, note, tables, meta: Object.entries(meta) });
  const rmac = normMac(cfg.routerMac);

  // decision state
  const D = { final: null as SimResult | null };          // set when the packet is dropped or fully trapped
  let where = '';
  let cpu: { trap: string; copy: boolean } | null = null;
  let vid = 0;
  let bridgeTo: number | 'flood' | null = null;
  let routed: { vid: number; mac: string; port: number } | null = null;
  let aclPolice = -1;
  const drop = (stage: string, reason: string) => { D.final = { action: 'drop', ports: [], reason }; where = stage; };
  const trap = (stage: string, t: string) => { cpu = { trap: t, copy: false }; D.final = { action: 'trap', ports: [], reason: '' }; where = stage; };
  const skipNote = () => `Skipped: the packet was already ${D.final!.action === 'drop' ? 'dropped' : 'sent to the CPU'} at the ${where} stage.`;

  // 1. parser
  meta['in port'] = `p${p.inPort}`;
  meta['EtherType'] = hex(pr.etype, 4);
  if (pr.vlan !== null) meta['tag VID'] = String(pr.vlan);
  if (pr.ip) { meta['dst IP'] = pr.ip.dst; meta['TTL'] = String(pr.ip.ttl); }
  push('parse', 'pass', pr.states.length - 1 + ' headers',
    `The parser walks the bytes as a state machine: ${pr.states.join(' → ')}. It copies the fields later stages need (MACs, VLAN tag, EtherType${pr.ip ? ', IP addresses, protocol, TTL' : ''}${pr.l4 ? ', L4 ports' : ''}) into a fixed-format header vector. The bytes themselves wait in the packet buffer.`);

  // 2. ingress port + VLAN
  const isLink = pr.dst === LLDP_MAC || pr.dst === LACP_MAC;
  if (!cfg.ports.includes(p.inPort)) {
    drop('ingress VLAN', `port p${p.inPort} does not exist`);
    push('vlan', 'drop', 'no port', `There is no port p${p.inPort} on this switch.`);
  } else if (isLink) {
    trap('ingress VLAN', pr.dst === LLDP_MAC ? 'lldp' : 'lacp');
    push('vlan', 'trap', 'trap', `Destination ${pr.dst} is a reserved link-local address (IEEE 802.1 range 01:80:c2:00:00:0x) used by ${pr.dst === LLDP_MAC ? 'LLDP' : 'LACP'}. Switches never forward these frames; in this model a trap rule sends them straight to the CPU before VLAN processing.`);
  } else if (pr.vlan !== null && pr.vlan !== 0) {
    vid = pr.vlan;
    const vi = cfg.vlans.findIndex(v => v.vid === vid);
    const mem = vi >= 0 ? cfg.vlans[vi].members.find(m => m.port === p.inPort) : undefined;
    if (!mem || !mem.tagged) {
      drop('ingress VLAN', `ingress VLAN filter: p${p.inPort} is not a tagged member of VLAN ${vid}`);
      push('vlan', 'drop', 'filtered', `The frame carries tag VID ${vid}, but p${p.inPort} is ${vi < 0 ? `in no VLAN ${vid} (the VLAN does not exist)` : mem ? 'only an untagged member' : 'not a member'} of VLAN ${vid}. Ingress filtering drops it.`, [vlanView(cfg, vi >= 0 ? vi : undefined, 'err')]);
    } else {
      meta['VLAN'] = String(vid);
      push('vlan', 'pass', `VLAN ${vid}`, `Tagged frame: VID ${vid} comes from the tag, and p${p.inPort} is a tagged member of VLAN ${vid}, so the frame is accepted.`, [vlanView(cfg, vi, 'ok')]);
    }
  } else {
    const vi = cfg.vlans.findIndex(v => v.members.some(m => m.port === p.inPort && !m.tagged));
    if (vi < 0) {
      drop('ingress VLAN', `untagged frame and p${p.inPort} has no untagged VLAN (no PVID)`);
      push('vlan', 'drop', 'no PVID', `The frame has no VLAN tag${pr.vlan === 0 ? ' (VID 0 is a priority tag)' : ''}, so it belongs to the port's native VLAN (PVID). p${p.inPort} is not an untagged member of any VLAN, so there is no PVID: drop.`, [vlanView(cfg)]);
    } else {
      vid = cfg.vlans[vi].vid; meta['VLAN'] = String(vid);
      push('vlan', 'pass', `PVID ${vid}`, `Untagged frame${pr.vlan === 0 ? ' (priority tag, VID 0)' : ''}: it is assigned the port VLAN ID (PVID) of p${p.inPort}, which is ${vid} because p${p.inPort} is an untagged member of VLAN ${vid}.`, [vlanView(cfg, vi, 'ok')]);
    }
  }

  // 3. L2: learn the source, look up the destination
  if (D.final) push('l2', 'skip', 'skipped', skipNote());
  else {
    let learnNote = '';
    let status: StepStatus = 'hit';
    const si = fdbLookup(st.fdb, vid, pr.src);
    if (isMulticast(pr.src)) learnNote = 'The source MAC is a multicast address, which is invalid as a source: nothing is learned.';
    else if (si < 0) { st.fdb.push({ vid, mac: pr.src, port: p.inPort, type: 'dynamic' }); learnNote = `Source ${pr.src} is new in VLAN ${vid}: learned on p${p.inPort} (a new dynamic entry).`; status = 'learn'; }
    else if (st.fdb[si].port !== p.inPort) {
      if (st.fdb[si].type === 'static') learnNote = `Source ${pr.src} is a static entry on p${st.fdb[si].port}; static entries do not move.`;
      else { learnNote = `Source ${pr.src} was on p${st.fdb[si].port} and now arrives on p${p.inPort}: station move, the entry is updated.`; st.fdb[si] = { ...st.fdb[si], port: p.inPort }; status = 'learn'; }
    } else learnNote = `Source ${pr.src} is already known on p${p.inPort} (in hardware this refreshes its age).`;
    const srcRow = fdbLookup(st.fdb, vid, pr.src);
    if (pr.dst === rmac) {
      push('l2', status, status === 'learn' ? 'learned' : 'src known', `${learnNote} The destination is the router MAC, so the bridging result is not used: the router MAC stage decides.`, [fdbView(st.fdb, srcRow, 'ok')]);
    } else if (isMulticast(pr.dst)) {
      bridgeTo = 'flood';
      if (p.type === 'arp-req') cpu = { trap: 'arp_req', copy: true };
      push('l2', 'flood', pr.dst === BCAST ? 'broadcast' : 'multicast', `${learnNote} Destination ${pr.dst} is ${pr.dst === BCAST ? 'broadcast' : 'multicast'}: flood to every member of VLAN ${vid} except p${p.inPort}.${p.type === 'arp-req' ? ' It is an ARP request, so the arp_req trap (action copy) also sends one copy to the CPU.' : ''}`, [fdbView(st.fdb, srcRow, 'ok')]);
      meta['L2'] = 'flood';
    } else {
      const di = fdbLookup(st.fdb, vid, pr.dst);
      if (di < 0) {
        bridgeTo = 'flood'; meta['L2'] = 'unknown unicast: flood';
        push('l2', status === 'learn' ? 'learn' : 'miss', 'dst miss', `${learnNote} Destination ${pr.dst} is not in the FDB for VLAN ${vid} (unknown unicast): flood to every member of VLAN ${vid} except p${p.inPort}. The answer will teach the switch where it lives.`, [fdbView(st.fdb, srcRow, 'ok')]);
      } else {
        bridgeTo = st.fdb[di].port; meta['L2'] = `dst on p${bridgeTo}`;
        push('l2', status === 'learn' ? 'learn' : 'hit', 'dst hit', `${learnNote} Destination ${pr.dst} in VLAN ${vid} hits the FDB: it lives behind p${bridgeTo}.`, [fdbView(st.fdb, di, 'ok')]);
      }
    }
  }

  // 4. router MAC
  const vlanCfg = cfg.vlans.find(v => v.vid === vid);
  let toL3 = false;
  if (D.final) push('rmac', 'skip', 'skipped', skipNote());
  else if (pr.dst !== rmac) {
    push('rmac', 'miss', 'bridge', `Destination MAC ${pr.dst} is not the router MAC ${rmac}, so the packet is bridged inside VLAN ${vid}. The L3 stages are bypassed.`);
  } else if (!vlanCfg?.svi) {
    drop('router MAC', `sent to the router MAC, but VLAN ${vid} has no router interface`);
    push('rmac', 'drop', 'no RIF', `The destination is the router MAC, but VLAN ${vid} has no IP interface (router interface), so the packet cannot be routed: drop.`);
  } else if (pr.arp) {
    trap('router MAC', 'arp_resp');
    push('rmac', 'trap', 'ARP to me', `An ARP ${pr.arp.op === 2 ? 'reply' : 'packet'} addressed to the router MAC: the switch's own ARP process must read it to fill the neighbor table. Trap (arp_resp) to the CPU.`);
  } else if (!pr.ip) {
    drop('router MAC', 'non-IP packet sent to the router MAC');
    push('rmac', 'drop', 'not IP', 'Only IPv4 is routed in this model.');
  } else {
    toL3 = true; meta['path'] = 'routed';
    push('rmac', 'hit', 'route', `Destination MAC is the router MAC ${rmac} and VLAN ${vid} has a router interface (Vlan${vid} ${vlanCfg.svi.ip}/${vlanCfg.svi.len}): the packet enters L3 routing.`);
  }

  // 5. LPM
  const rows = routeTable(cfg);
  let route: RouteRow | null = null;
  if (D.final) push('lpm', 'skip', 'skipped', skipNote());
  else if (!toL3) push('lpm', 'skip', 'bridged', 'Bridged packet: no route lookup.');
  else {
    const ri = lpm(rows, pr.ip!.dst);
    if (pr.ip!.ttl <= 1) {
      trap('L3 LPM', 'ttl_error');
      push('lpm', 'trap', 'TTL ≤ 1', `TTL is ${pr.ip!.ttl}. A router must decrement TTL, and a packet that would reach 0 must not be forwarded: it is trapped to the CPU so the control plane can send an ICMP Time Exceeded message (that is how traceroute works).`, [routeView(rows, ri >= 0 ? ri : undefined, 'warn')]);
    } else if (ri < 0) {
      drop('L3 LPM', `no route to ${pr.ip!.dst}`);
      push('lpm', 'drop', 'no route', `No prefix covers ${pr.ip!.dst} and there is no default route: drop.`, [routeView(rows)]);
    } else {
      route = rows[ri]; meta['route'] = `${route.prefix}/${route.len}`;
      const cand = rows.map((r, i) => [r, i] as const).filter(([r]) => lpm([r], pr.ip!.dst) === 0).map(([r]) => `/${r.len}`).join(', ');
      if (route.kind === 'local') {
        const bgp = pr.ip!.proto === 6 && pr.l4?.dport === 179;
        trap('L3 LPM', bgp ? 'bgp' : 'ip2me');
        push('lpm', 'trap', 'to me', `Matching prefixes: ${cand}. The longest is ${route.prefix}/32, the switch's own address on Vlan${route.vid}. The packet is for the switch itself, so it goes to the CPU${bgp ? ': TCP port 179 matches the more specific BGP trap' : ' (IP2ME trap)'}.`, [routeView(rows, ri, 'warn')]);
      } else if (route.kind === 'drop') {
        drop('L3 LPM', `route ${route.prefix}/${route.len} is a blackhole (drop)`);
        push('lpm', 'drop', 'blackhole', `Matching prefixes: ${cand}. The longest, ${route.prefix}/${route.len}, has action drop.`, [routeView(rows, ri, 'err')]);
      } else {
        push('lpm', 'hit', `/${route.len}`, `Matching prefixes: ${cand}. Longest prefix wins: ${route.prefix}/${route.len} → ${route.kind === 'connected' ? `directly connected on Vlan${route.vid}, so the next hop is the destination itself` : `next hop ${route.nh}`}.`, [routeView(rows, ri, 'ok')]);
      }
    }
  }

  // 6. next hop / neighbor
  if (D.final) push('nh', 'skip', 'skipped', skipNote());
  else if (!toL3 || !route) push('nh', 'skip', 'bridged', 'Bridged packet: no next hop.');
  else {
    const nhIp = route.kind === 'connected' ? pr.ip!.dst : route.nh!;
    const ni = cfg.neighbors.findIndex(n => n.ip === nhIp);
    if (ni < 0) {
      trap('next hop', 'neighbor_miss');
      push('nh', 'trap', 'no neighbor', `Next hop ${nhIp} has no neighbor (ARP) entry, so the switch does not know its MAC. The packet is trapped to the CPU (neighbor miss); the kernel sends an ARP request and, once answered, the neighbor is programmed into the ASIC.`, [nbrView(cfg, undefined)]);
    } else {
      const n = cfg.neighbors[ni];
      const fi = fdbLookup(st.fdb, n.vid, n.mac);
      if (fi < 0) {
        drop('next hop', `neighbor ${normMac(n.mac)} not in the FDB of VLAN ${n.vid}: egress port unknown`);
        push('nh', 'drop', 'port unknown', `Neighbor ${nhIp} is ${normMac(n.mac)} in VLAN ${n.vid}, but that MAC is not in the FDB, so the egress port is unknown. This model drops; real chips differ (some flood, some trap).`, [nbrView(cfg, ni, 'ok'), fdbView(st.fdb)]);
      } else {
        routed = { vid: n.vid, mac: normMac(n.mac), port: st.fdb[fi].port };
        meta['next hop'] = nhIp; meta['egress VLAN'] = String(n.vid); meta['egress port'] = `p${routed.port}`;
        push('nh', 'hit', `p${routed.port}`, `Next hop ${nhIp} → neighbor MAC ${routed.mac} in VLAN ${n.vid}; the FDB says that MAC is behind p${routed.port}. The packet will be rewritten: source MAC = router MAC, destination MAC = ${routed.mac}, TTL ${pr.ip!.ttl} → ${pr.ip!.ttl - 1} (and the IP checksum updated).`, [nbrView(cfg, ni, 'ok'), fdbView(st.fdb, fi, 'ok')]);
      }
    }
  }

  // 7. ACL
  if (D.final) push('acl', 'skip', 'skipped', skipNote());
  else if (!pr.ip) push('acl', 'skip', 'not IP', 'This model\'s ACL matches IPv4 fields only, so a non-IP packet does not use it.');
  else {
    const key: AclKey = { src: parseIp(pr.ip.src)!, dst: parseIp(pr.ip.dst)!, proto: pr.ip.proto, dport: pr.l4?.dport ?? 0 };
    const ai = aclLookup(cfg.acl, key);
    const keyTxt = `key = {src ${pr.ip.src}, dst ${pr.ip.dst}, proto ${pr.ip.proto}, dport ${pr.l4 ? pr.l4.dport : '—'}}`;
    if (ai < 0) push('acl', 'miss', 'no match', `${keyTxt}. No entry matches, so the default action (permit) applies.`, [aclView(cfg.acl)]);
    else {
      const e = cfg.acl[ai];
      meta['ACL'] = `${e.name} (${e.action})`;
      const others = cfg.acl.filter((x, i) => i !== ai && aclLookup([x], key) === 0).map(x => `prio ${x.prio}`);
      const why = `${keyTxt}. Every TCAM row compares against the key at once; ${others.length ? `rows with ${[`prio ${e.prio}`, ...others].join(', ')} match, and the highest priority wins` : `only prio ${e.prio} matches`}: "${e.name}".`;
      if (e.action === 'deny') { drop('ACL', `ACL "${e.name}" denies it`); push('acl', 'drop', 'deny', `${why} Action deny: drop.`, [aclView(cfg.acl, ai, 'err')]); }
      else if (e.action === 'trap') { trap('ACL', 'acl'); push('acl', 'trap', 'trap', `${why} Action trap: send to the CPU instead of forwarding.`, [aclView(cfg.acl, ai, 'warn')]); }
      else if (e.action === 'police') { aclPolice = ai; push('acl', 'hit', 'police', `${why} Action police: the packet is forwarded only if the entry's policer has a token.`, [aclView(cfg.acl, ai, 'warn')]); }
      else push('acl', 'hit', 'permit', `${why} Action permit.`, [aclView(cfg.acl, ai, 'ok')]);
    }
  }

  // 8. policer (ACL policer for data traffic, CoPP policer for anything going to the CPU)
  let cpuRes: SimResult['cpu'];
  const c = cpu as { trap: string; copy: boolean } | null;
  if (c) {
    const t = TRAPS[c.trap], g = COPP[t.group], k = tokenKey.copp(g.id);
    const have = st.tokens[k] ?? 0;
    const ok = have >= 1;
    if (ok) st.tokens[k] = have - 1;
    cpuRes = { trap: c.trap, sai: t.sai, group: g.id, queue: g.queue, admitted: ok, copy: c.copy };
    meta['CPU'] = `${c.trap} → ${g.id}`;
    push('policer', ok ? 'green' : 'red', ok ? 'CoPP: green' : 'CoPP: red', `${c.copy ? 'The CPU copy' : 'The trapped packet'} (trap ${c.trap}, ${t.sai}) belongs to CoPP group ${g.id}. Its policer (CIR ${g.cir} pps, burst ${g.cbs}) has ${have} token${have === 1 ? '' : 's'}: ${ok ? 'one is taken, the packet goes on to the CPU queue' : 'none left, so the packet is red and dropped. This protects the CPU from floods'}.`, [coppView(g.id, have)]);
    if (D.final && !ok) { D.final = { action: 'drop', ports: [], reason: `CoPP policer of ${g.id} dropped the trapped packet` }; }
  } else if (D.final) push('policer', 'skip', 'skipped', skipNote());
  else if (aclPolice >= 0) {
    const e = cfg.acl[aclPolice], k = tokenKey.acl(aclPolice);
    const have = st.tokens[k] ?? 0;
    const tv: TableView = { name: 'Policer (token bucket)', cols: ['ACL entry', 'CIR (pps)', 'CBS', 'tokens now'], rows: [[e.name, String(e.cir), String(e.cbs), String(have)]], hit: 0, hitTone: have >= 1 ? 'ok' : 'err' };
    if (have >= 1) { st.tokens[k] = have - 1; push('policer', 'green', 'green', `The bucket holds ${have} token${have === 1 ? '' : 's'}; this packet takes one (${have - 1} left). Green: forward. Tokens come back at CIR = ${e.cir} per second, up to CBS = ${e.cbs}.`, [tv]); }
    else { drop('policer', `policer of "${e.name}" is out of tokens (red)`); push('policer', 'red', 'red: drop', `The bucket is empty: the traffic exceeds CIR = ${e.cir} pps beyond the burst of ${e.cbs}. Red: drop. Press "1 second passes" to refill.`, [tv]); }
  } else push('policer', 'skip', 'none', 'No policer applies to this packet.');

  // 9. queue
  const tc = pr.ip ? pr.ip.dscp >> 3 : pr.vlan !== null ? pr.pcp : 0;
  const tcWhy = pr.ip ? `DSCP ${pr.ip.dscp} (DSCP >> 3, an example map)` : pr.vlan !== null ? `PCP ${pr.pcp} in the VLAN tag` : 'the port default (untagged, non-IP)';
  if (cpuRes && cpuRes.admitted && (!D.final || D.final.action === 'trap')) {
    meta['CPU queue'] = String(cpuRes.queue);
    if (!D.final) meta['queue'] = String(tc);
    push('queue', 'pass', `CPU q${cpuRes.queue}`, `The CPU-bound packet goes to CPU queue ${cpuRes.queue} (set by its CoPP group). CPU queues are scheduled toward the host CPU over PCIe.${D.final ? '' : ` The forwarded copy uses traffic class ${tc}, from ${tcWhy}.`}`);
  } else if (D.final) push('queue', 'skip', 'skipped', skipNote());
  else {
    meta['queue'] = String(tc);
    push('queue', 'pass', `queue ${tc}`, `Traffic class ${tc}, from ${tcWhy}. The packet is stored in the shared buffer and its descriptor waits in egress queue ${tc} until the scheduler picks it.`);
  }

  // 10. egress VLAN + 11. output
  let result: SimResult;
  if (D.final) {
    push('egress', 'skip', 'skipped', skipNote());
    const f = D.final as SimResult;
    if (f.action === 'trap') result = { ...f, cpu: cpuRes, reason: `trapped to the CPU (${cpuRes!.trap}, CPU queue ${cpuRes!.queue})${cpuRes!.admitted ? '' : ' but dropped by CoPP'}` };
    else result = { ...f, cpu: cpuRes };
  } else {
    const copies: OutCopy[] = [];
    let note = '';
    let filteredMsg = '';
    if (routed) {
      const ev = cfg.vlans.find(v => v.vid === routed!.vid);
      const m = ev?.members.find(x => x.port === routed!.port);
      if (!m) filteredMsg = `p${routed.port} is not a member of VLAN ${routed.vid}`;
      else { copies.push({ port: routed.port, tagged: m.tagged, vid: routed.vid }); note = `Routed into VLAN ${routed.vid}: p${routed.port} is ${m.tagged ? `a tagged member, so a tag with VID ${routed.vid} is added` : 'an untagged member, so the frame leaves without a tag'}.`; }
    } else if (bridgeTo === 'flood') {
      for (const m of vlanCfg?.members ?? []) if (m.port !== p.inPort) copies.push({ port: m.port, tagged: m.tagged, vid });
      note = copies.length ? `Flood in VLAN ${vid}: ${copies.map(x => `p${x.port} ${x.tagged ? `(tagged, VID ${vid})` : '(untagged)'}`).join(', ')}. Each copy is tagged or untagged per port.` : `VLAN ${vid} has no other member: nothing to flood to.`;
    } else if (typeof bridgeTo === 'number') {
      const m = vlanCfg?.members.find(x => x.port === bridgeTo);
      if (bridgeTo === p.inPort) filteredMsg = `the destination is on the ingress port p${p.inPort} (a switch never sends a frame back out of its ingress port)`;
      else if (!m) filteredMsg = `egress VLAN filter: p${bridgeTo} is not a member of VLAN ${vid}`;
      else { copies.push({ port: bridgeTo, tagged: m.tagged, vid }); note = `p${bridgeTo} is ${m.tagged ? `a tagged member of VLAN ${vid}: the frame leaves with tag VID ${vid}` : `an untagged member of VLAN ${vid}: the tag (if any) is removed`}.`; }
    }
    if (filteredMsg) {
      push('egress', 'drop', 'filtered', `Drop: ${filteredMsg}.`, [vlanView(cfg)]);
      result = { action: 'drop', ports: [], reason: filteredMsg, cpu: cpuRes };
    } else {
      push('egress', copies.length > 1 ? 'flood' : 'pass', copies.length ? copies.map(x => `p${x.port}${x.tagged ? 't' : 'u'}`).join(' ') : 'none', note, [vlanView(cfg, cfg.vlans.findIndex(v => v.vid === (routed ? routed.vid : vid)), 'ok')]);
      result = {
        action: routed ? 'forward' : bridgeTo === 'flood' ? 'flood' : 'forward', ports: copies, cpu: cpuRes,
        reason: routed ? `routed via ${meta['next hop']}` : bridgeTo === 'flood' ? (pr.dst === BCAST || isMulticast(pr.dst) ? 'flooded (broadcast/multicast)' : 'flooded (unknown unicast)') : 'bridged (FDB hit)',
        rewrite: routed ? { src: rmac, dst: routed.mac, ttl: pr.ip!.ttl - 1 } : undefined,
      };
      if (!copies.length) result = { action: 'drop', ports: [], reason: 'no egress port', cpu: cpuRes };
    }
  }
  const outTxt = result.action === 'drop' ? `DROP: ${result.reason}.`
    : result.action === 'trap' ? `TO CPU: ${result.reason}.`
    : `${result.action === 'flood' ? 'FLOOD' : 'FORWARD'} to ${result.ports.map(x => `p${x.port}${x.tagged ? ` (tag ${x.vid})` : ' (untagged)'}`).join(', ')}: ${result.reason}.`;
  const cpuTxt = result.cpu && result.action !== 'trap' ? ` Plus a copy to the CPU (${result.cpu.trap}, queue ${result.cpu.queue})${result.cpu.admitted ? '' : ', which CoPP dropped'}.` : '';
  push('out', result.action === 'drop' ? 'drop' : result.action === 'trap' ? 'trap' : result.action === 'flood' ? 'flood' : 'pass',
    result.action === 'drop' ? 'drop' : result.action === 'trap' ? 'CPU' : result.ports.map(x => `p${x.port}`).join(' '), outTxt + cpuTxt);
  return { parsed: pr, bytes, steps, result, state: st };
}

// ------------------------------------------------------------------ example configuration and presets
export const H = { h1: '02:00:00:00:00:01', h2: '02:00:00:00:00:02', h3: '02:00:00:00:00:03', h4: '02:00:00:00:00:04', r: '02:00:00:00:00:fe', rmac: '02:00:00:00:00:aa' };
export function defaultConfig(): SwitchCfg {
  return {
    ports: [1, 2, 3, 4], routerMac: H.rmac,
    vlans: [
      { vid: 10, members: [{ port: 1, tagged: false }, { port: 2, tagged: false }, { port: 4, tagged: true }], svi: { ip: '10.0.10.1', len: 24 } },
      { vid: 20, members: [{ port: 3, tagged: false }, { port: 4, tagged: true }], svi: { ip: '10.0.20.1', len: 24 } },
    ],
    fdb: [
      { vid: 10, mac: H.h2, port: 2, type: 'dynamic' },
      { vid: 20, mac: H.h3, port: 3, type: 'dynamic' },
      { vid: 20, mac: H.r, port: 4, type: 'static' },
    ],
    routes: [
      { prefix: '0.0.0.0', len: 0, kind: 'nexthop', nh: '10.0.20.254' },
      { prefix: '192.168.0.0', len: 16, kind: 'nexthop', nh: '10.0.20.13' },
      { prefix: '172.16.0.0', len: 12, kind: 'drop' },
    ],
    neighbors: [
      { ip: '10.0.10.12', mac: H.h2, vid: 10 },
      { ip: '10.0.20.13', mac: H.h3, vid: 20 },
      { ip: '10.0.20.254', mac: H.r, vid: 20 },
    ],
    acl: [
      { prio: 30, name: 'no telnet to VLAN 20', src: 'any', dst: '10.0.20.0/24', proto: 'tcp', dport: 23, action: 'deny' },
      { prio: 20, name: 'limit UDP from VLAN 10', src: '10.0.10.0/24', dst: 'any', proto: 'udp', dport: null, action: 'police', cir: 2, cbs: 3 },
      { prio: 10, name: 'permit all', src: 'any', dst: 'any', proto: 'any', dport: null, action: 'permit' },
    ],
  };
}
export const initialState = (cfg: SwitchCfg): SwitchState => ({ fdb: cfg.fdb.map(e => ({ ...e })), tokens: initialTokens(cfg) });

const base: Packet = { inPort: 1, dst: H.h2, src: H.h1, vlan: null, pcp: 0, type: 'ipv4', srcIp: '10.0.10.11', dstIp: '10.0.10.12', proto: 'udp', dport: 53, ttl: 64, dscp: 0 };
export const PRESETS: Record<string, { label: string; pkt: Packet }> = {
  'l2-unknown': { label: 'Unknown unicast (flood)', pkt: { ...base, dst: H.h4, dstIp: '10.0.10.14', proto: 'icmp' } },
  'l2-known': { label: 'Known unicast (FDB hit)', pkt: { ...base, proto: 'icmp' } },
  'vlan-drop': { label: 'Wrong VLAN tag (filtered)', pkt: { ...base, vlan: 20, proto: 'icmp' } },
  'trunk': { label: 'Tagged frame on the trunk', pkt: { ...base, inPort: 4, vlan: 20, src: H.r, dst: H.h3, srcIp: '10.0.20.254', dstIp: '10.0.20.13', proto: 'icmp' } },
  'l3': { label: 'Routed between VLANs', pkt: { ...base, dst: H.rmac, dstIp: '10.0.20.13', proto: 'tcp', dport: 443 } },
  'default': { label: 'Default route', pkt: { ...base, dst: H.rmac, dstIp: '8.8.8.8', proto: 'tcp', dport: 443, dscp: 46 } },
  'blackhole': { label: 'Blackhole route', pkt: { ...base, dst: H.rmac, dstIp: '172.16.1.1', proto: 'tcp', dport: 443 } },
  'acl-deny': { label: 'ACL deny (telnet)', pkt: { ...base, dst: H.rmac, dstIp: '10.0.20.13', proto: 'tcp', dport: 23 } },
  'police': { label: 'Policed UDP', pkt: { ...base, dst: H.rmac, dstIp: '10.0.20.13', proto: 'udp', dport: 53 } },
  'arp': { label: 'ARP request (flood + copy)', pkt: { ...base, dst: BCAST, type: 'arp-req', dstIp: '10.0.10.1' } },
  'bgp': { label: 'BGP to the switch (trap)', pkt: { ...base, inPort: 4, vlan: 20, src: H.r, dst: H.rmac, srcIp: '10.0.20.254', dstIp: '10.0.20.1', proto: 'tcp', dport: 179, dscp: 48 } },
  'ttl': { label: 'TTL 1 (trap)', pkt: { ...base, dst: H.rmac, dstIp: '8.8.8.8', proto: 'udp', dport: 33434, ttl: 1 } },
  'nbr-miss': { label: 'Neighbor miss (trap)', pkt: { ...base, dst: H.rmac, dstIp: '10.0.20.77', proto: 'icmp' } },
  'lldp': { label: 'LLDP frame (trap)', pkt: { ...base, inPort: 4, dst: LLDP_MAC, src: H.r, type: 'lldp' } },
};

// ------------------------------------------------------------------ text form of the configuration (lab editor)
export interface CfgText { vlans: string; fdb: string; routes: string; neighbors: string; acl: string }
export function cfgToText(c: SwitchCfg): CfgText {
  return {
    vlans: c.vlans.map(v => `vlan ${v.vid}: ${v.members.map(m => `${m.port}${m.tagged ? 't' : 'u'}`).join(' ')}${v.svi ? ` ip ${v.svi.ip}/${v.svi.len}` : ''}`).join('\n'),
    fdb: c.fdb.map(e => `vlan ${e.vid} ${normMac(e.mac)} port ${e.port} ${e.type}`).join('\n'),
    routes: c.routes.map(r => `${r.prefix}/${r.len} ${r.kind === 'drop' ? 'drop' : `via ${r.nh}`}`).join('\n'),
    neighbors: c.neighbors.map(n => `${n.ip} ${normMac(n.mac)} vlan ${n.vid}`).join('\n'),
    acl: c.acl.map(e => `prio ${e.prio} ${e.action === 'police' ? `police ${e.cir}/${e.cbs}` : e.action} src ${e.src} dst ${e.dst} proto ${e.proto} dport ${e.dport ?? 'any'} # ${e.name}`).join('\n'),
  };
}
const lines = (s: string) => s.split('\n').map((l, i) => [l.trim(), i + 1] as const).filter(([l]) => l && !l.startsWith('//'));
/** Parses the editor text. Returns the configuration, or the list of errors (section, line, message). */
export function textToCfg(t: CfgText, ports: number[], routerMac: string): { cfg?: SwitchCfg; errors: string[] } {
  const errors: string[] = [];
  const err = (sec: string, n: number, m: string) => errors.push(`${sec} line ${n}: ${m}`);
  const vlans: VlanCfg[] = [];
  for (const [l, n] of lines(t.vlans)) {
    const m = /^vlan\s+(\d+)\s*:\s*((?:\d+[ut]\s*)*)(?:ip\s+(\S+))?$/i.exec(l);
    if (!m) { err('VLANs', n, 'expected "vlan 10: 1u 2u 4t ip 10.0.10.1/24"'); continue; }
    const vid = +m[1];
    if (vid < 1 || vid > 4094) { err('VLANs', n, 'VLAN ID must be 1..4094'); continue; }
    const members = (m[2].match(/\d+[ut]/gi) ?? []).map(x => ({ port: parseInt(x), tagged: /t$/i.test(x) }));
    const bad = members.find(x => !ports.includes(x.port));
    if (bad) { err('VLANs', n, `no port ${bad.port} (ports are ${ports.join(', ')})`); continue; }
    let svi: VlanCfg['svi'];
    if (m[3]) { const [ip, len] = m[3].split('/'); if (parseIp(ip) === null || !cidr(m[3]) || len === undefined) { err('VLANs', n, 'bad interface address, e.g. 10.0.10.1/24'); continue; } svi = { ip, len: +len }; }
    vlans.push({ vid, members, svi });
  }
  for (const p of ports) if (vlans.filter(v => v.members.some(m => m.port === p && !m.tagged)).length > 1) errors.push(`VLANs: port ${p} is untagged in more than one VLAN (it can have only one PVID)`);
  const fdb: FdbEntry[] = [];
  for (const [l, n] of lines(t.fdb)) {
    const m = /^vlan\s+(\d+)\s+(\S+)\s+port\s+(\d+)(?:\s+(static|dynamic))?$/i.exec(l);
    if (!m || !parseMac(m[2])) { err('FDB', n, 'expected "vlan 10 02:00:00:00:00:02 port 2 static"'); continue; }
    if (!ports.includes(+m[3])) { err('FDB', n, `no port ${m[3]}`); continue; }
    fdb.push({ vid: +m[1], mac: normMac(m[2]), port: +m[3], type: (m[4]?.toLowerCase() as FdbEntry['type']) ?? 'static' });
  }
  const routes: RouteCfg[] = [];
  for (const [l, n] of lines(t.routes)) {
    const m = /^(\S+)\s+(?:via\s+(\S+)|(drop))$/i.exec(l);
    const c = m && cidr(m[1].includes('/') ? m[1] : 'x');
    if (!m || !c) { err('Routes', n, 'expected "192.168.0.0/16 via 10.0.20.13" or "172.16.0.0/12 drop"'); continue; }
    if (m[2] && parseIp(m[2]) === null) { err('Routes', n, 'bad next-hop address'); continue; }
    routes.push({ prefix: fmtIp(c.v), len: c.len, kind: m[3] ? 'drop' : 'nexthop', nh: m[2] });
  }
  const neighbors: NeighborCfg[] = [];
  for (const [l, n] of lines(t.neighbors)) {
    const m = /^(\S+)\s+(\S+)\s+vlan\s+(\d+)$/i.exec(l);
    if (!m || parseIp(m[1]) === null || !parseMac(m[2])) { err('Neighbors', n, 'expected "10.0.20.13 02:00:00:00:00:03 vlan 20"'); continue; }
    neighbors.push({ ip: m[1], mac: normMac(m[2]), vid: +m[3] });
  }
  const acl: AclCfg[] = [];
  for (const [l, n] of lines(t.acl)) {
    const m = /^prio\s+(\d+)\s+(permit|deny|trap|police\s+(\d+)\/(\d+))\s+src\s+(\S+)\s+dst\s+(\S+)\s+proto\s+(tcp|udp|icmp|any)\s+dport\s+(\d+|any)(?:\s*#\s*(.*))?$/i.exec(l);
    if (!m || !cidr(m[5]) || !cidr(m[6])) { err('ACL', n, 'expected "prio 30 deny src any dst 10.0.20.0/24 proto tcp dport 23 # name" (action: permit, deny, trap or police CIR/CBS)'); continue; }
    const action = (m[2].toLowerCase().startsWith('police') ? 'police' : m[2].toLowerCase()) as AclAction;
    acl.push({ prio: +m[1], action, cir: m[3] ? +m[3] : undefined, cbs: m[4] ? +m[4] : undefined, src: m[5], dst: m[6], proto: m[7].toLowerCase() as AclCfg['proto'], dport: m[8] === 'any' ? null : +m[8], name: m[9]?.trim() || `entry ${acl.length + 1}` });
  }
  if (!parseMac(routerMac)) errors.push('Router MAC: bad MAC address');
  if (errors.length) return { errors };
  return { cfg: { ports, routerMac: normMac(routerMac), vlans, fdb, routes, neighbors, acl }, errors };
}
