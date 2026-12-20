// Module 11 lab logic: subnetting, longest-prefix match, MAC learning, ARP, TCP states, encapsulation.
// Pure functions so they can be unit-tested (tests/m11-labs.test.ts).

/* ---------------- IPv4 addresses and subnets ---------------- */
export function ipToInt(s: string): number | null {
  const p = s.trim().split('.');
  if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null;
  return ((+p[0] << 24) | (+p[1] << 16) | (+p[2] << 8) | +p[3]) >>> 0;
}
export const intToIp = (v: number) => [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255].join('.');
export const maskOf = (len: number) => (len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0);
export const bits32 = (v: number) => Array.from({ length: 32 }, (_, i) => (v >>> (31 - i)) & 1);
export const dotted = (v: number) => bits32(v).join('').replace(/(.{8})(?!$)/g, '$1.');

export function parseCidr(s: string): { addr: number; len: number } | null {
  const m = /^\s*([\d.]+)\s*\/\s*(\d{1,2})\s*$/.exec(s);
  if (!m) return null;
  const addr = ipToInt(m[1]); const len = +m[2];
  if (addr === null || len > 32) return null;
  return { addr, len };
}

export interface SubnetInfo { addr: number; len: number; mask: number; wildcard: number; network: number; broadcast: number; first: number; last: number; hosts: number; note: string }
export function subnetInfo(addr: number, len: number): SubnetInfo {
  const mask = maskOf(len), wildcard = ~mask >>> 0;
  const network = (addr & mask) >>> 0, broadcast = (network | wildcard) >>> 0;
  let first = network + 1, last = broadcast - 1, hosts = 2 ** (32 - len) - 2;
  let note = `${2 ** (32 - len)} addresses; the first (network) and last (broadcast) are reserved, so ${hosts} are usable by hosts.`;
  if (len === 31) { first = network; last = broadcast; hosts = 2; note = '/31: a point-to-point link with exactly two addresses and no broadcast address (RFC 3021).'; }
  if (len === 32) { first = last = network; hosts = 1; note = '/32: a single host route, one address.'; }
  return { addr, len, mask, wildcard, network, broadcast, first: first >>> 0, last: last >>> 0, hosts, note };
}

/* ---------------- longest-prefix match ---------------- */
export interface Route { prefix: number; len: number; nh: string; line: string; fixed: boolean }
/** One route per line: "10.1.0.0/16 via 10.0.0.2" or "0.0.0.0/0 via 192.0.2.254" or "10.0.0.0/24 dev eth0". */
export function parseRoutes(text: string): { routes: Route[]; errors: string[] } {
  const routes: Route[] = [], errors: string[] = [];
  text.split('\n').map(l => l.trim()).filter(Boolean).forEach((line, k) => {
    const [cidr, ...rest] = line.split(/\s+/);
    const c = parseCidr(cidr);
    if (!c) { errors.push(`line ${k + 1}: "${cidr}" is not a prefix like 10.0.0.0/8`); return; }
    const prefix = (c.addr & maskOf(c.len)) >>> 0;
    routes.push({ prefix, len: c.len, nh: rest.join(' ') || 'directly connected', line, fixed: prefix !== c.addr });
  });
  return { routes, errors };
}
export interface LpmStep { r: number; masked: number; match: boolean; best: number | null; note: string }
export function lpmTrace(routes: Route[], dst: number): { steps: LpmStep[]; best: number | null } {
  let best: number | null = null;
  const steps = routes.map((rt, r) => {
    const masked = (dst & maskOf(rt.len)) >>> 0;
    const match = masked === rt.prefix;
    const p = `${intToIp(rt.prefix)}/${rt.len}`;
    let note: string;
    if (!match) note = `Keep the first ${rt.len} bits of the destination: ${intToIp(masked)}. That is not ${intToIp(rt.prefix)}, so ${p} does not match.`;
    else if (best === null || rt.len > routes[best].len) {
      note = `Keep the first ${rt.len} bits: ${intToIp(masked)} equals the prefix, so ${p} matches${best === null ? '' : ` and is longer than /${routes[best].len}`}. It is the best match so far.`;
      best = r;
    } else note = `${p} matches too, but /${rt.len} is not longer than the current best /${routes[best].len}, so the best match stays.`;
    return { r, masked, match, best, note };
  });
  return { steps, best };
}

/* ---------------- L2 switching: MAC learning ---------------- */
export interface Host { id: string; mac: string; ip: string; port: number }
export const HOSTS: Host[] = [
  { id: 'A', mac: '02:00:00:00:00:0a', ip: '10.0.0.1', port: 1 },
  { id: 'B', mac: '02:00:00:00:00:0b', ip: '10.0.0.2', port: 2 },
  { id: 'C', mac: '02:00:00:00:00:0c', ip: '10.0.0.3', port: 3 },
  { id: 'D', mac: '02:00:00:00:00:0d', ip: '10.0.0.4', port: 4 },
  { id: 'E', mac: '02:00:00:00:00:0e', ip: '10.0.0.5', port: 4 },   // shares port 4 with D through a hub
];
export const PORTS = [1, 2, 3, 4];
export interface Frame { src: string; dst: string }   // host ids; dst 'bcast' = ff:ff:ff:ff:ff:ff
export interface MacEntry { mac: string; port: number; host: string }
export interface SwStep { frame: Frame; inPort: number; table: MacEntry[]; learned: 'new' | 'refresh' | 'move'; action: 'flood' | 'forward' | 'filter'; out: number[]; note: string }

export function switchTrace(frames: Frame[], hosts: Host[] = HOSTS): SwStep[] {
  const byId = Object.fromEntries(hosts.map(h => [h.id, h]));
  const table: MacEntry[] = [];
  return frames.map(frame => {
    const s = byId[frame.src];
    const inPort = s.port;
    const old = table.find(e => e.mac === s.mac);
    let learned: SwStep['learned'];
    if (!old) { table.push({ mac: s.mac, port: inPort, host: s.id }); learned = 'new'; }
    else if (old.port !== inPort) { old.port = inPort; learned = 'move'; } else learned = 'refresh';
    const learnTxt = learned === 'new' ? `Learn: source ${s.mac} (${s.id}) is reachable through port ${inPort}; add it to the MAC table.`
      : learned === 'move' ? `Source ${s.mac} moved to port ${inPort}: update its entry.` : `Source ${s.mac} is already known on port ${inPort}: refresh its age timer.`;
    let action: SwStep['action'], out: number[], fwd: string;
    if (frame.dst === 'bcast') {
      action = 'flood'; out = PORTS.filter(p => p !== inPort);
      fwd = `Destination is the broadcast address ff:ff:ff:ff:ff:ff: flood out of every port except the one it came in on (${out.join(', ')}).`;
    } else {
      const d = byId[frame.dst];
      const e = table.find(x => x.mac === d.mac);
      if (!e) { action = 'flood'; out = PORTS.filter(p => p !== inPort); fwd = `Destination ${d.mac} (${d.id}) is not in the table yet (unknown unicast): flood out of ports ${out.join(', ')}.`; }
      else if (e.port === inPort) { action = 'filter'; out = []; fwd = `Destination ${d.mac} (${d.id}) is on port ${e.port}, the same port the frame arrived on: filter (drop it), it has already reached its segment.`; }
      else { action = 'forward'; out = [e.port]; fwd = `Destination ${d.mac} (${d.id}) is known on port ${e.port}: forward out of that one port only.`; }
    }
    return { frame, inPort, table: table.map(e => ({ ...e })), learned, action, out, note: `${learnTxt} ${fwd}` };
  });
}

/* ---------------- ARP resolution ---------------- */
export const GW = { id: 'R', mac: '02:00:00:00:00:fe', ip: '10.0.0.254', port: 4 };
export const ARP_HOSTS: Host[] = [HOSTS[0], HOSTS[1], HOSTS[2], GW];
export interface ArpPkt { ethDst: string; ethSrc: string; type: string; op?: 'request' | 'reply'; sha?: string; spa?: string; tha?: string; tpa?: string; ipDst?: string }
export interface ArpStep {
  title: string; note: string; at: string[]; links: string[]; pkt?: ArpPkt; out?: boolean;   // out: the switch is sending towards the hosts
  cacheA: [string, string][]; cacheT: [string, string][]; mac: MacEntry[];
}
/** Host A (10.0.0.1/24) sends one IP packet to `dstIp`: the ARP exchange that has to happen first. */
export function arpTrace(dstIp: string): ArpStep[] | null {
  const dst = ipToInt(dstIp);
  if (dst === null) return null;
  const A = ARP_HOSTS[0], mask = maskOf(24);
  const local = ((dst & mask) >>> 0) === ((ipToInt(A.ip)! & mask) >>> 0);
  const nhIp = local ? dstIp.trim() : GW.ip;
  const T = ARP_HOSTS.find(h => h.ip === nhIp);
  const steps: ArpStep[] = [];
  if (nhIp === A.ip) return [{ title: 'Own address', at: ['A'], links: [], cacheA: [], cacheT: [], mac: [], note: `${A.ip} is A's own address: the packet is delivered locally (through the loopback path) and never needs ARP.` }];
  const cacheA: [string, string][] = [], cacheT: [string, string][] = [], mac: MacEntry[] = [];
  const snap = (s: Omit<ArpStep, 'cacheA' | 'cacheT' | 'mac'>) => steps.push({ ...s, cacheA: cacheA.map(x => [...x] as [string, string]), cacheT: cacheT.map(x => [...x] as [string, string]), mac: mac.map(e => ({ ...e })) });
  snap({ title: 'Same subnet?', at: ['A'], links: [], note: local
    ? `A (10.0.0.1/24) compares ${dstIp} AND 255.255.255.0 = ${intToIp((dst & mask) >>> 0)} with its own network 10.0.0.0: equal, so the destination is on the local link. A must find the MAC address of ${nhIp} itself.`
    : `A compares ${dstIp} AND 255.255.255.0 = ${intToIp((dst & mask) >>> 0)} with its own network 10.0.0.0: different, so the packet must go to the default gateway ${GW.ip}. A needs the gateway's MAC address, not the MAC of ${dstIp}.` });
  snap({ title: 'ARP cache lookup', at: ['A'], links: [], note: `A looks up ${nhIp} in its neighbour (ARP) cache: no entry. A queues the IP packet and asks the whole link.` });
  const req: ArpPkt = { ethDst: 'ff:ff:ff:ff:ff:ff', ethSrc: A.mac, type: '0x0806 (ARP)', op: 'request', sha: A.mac, spa: A.ip, tha: '00:00:00:00:00:00', tpa: nhIp };
  mac.push({ mac: A.mac, port: A.port, host: 'A' });
  snap({ title: 'ARP request (broadcast)', at: ['A', 'sw'], links: ['l-A'], pkt: req, note: `A sends "who has ${nhIp}? tell ${A.ip}" to the broadcast MAC. The switch learns A's MAC on port ${A.port} and floods the frame out of every other port.` });
  const others = ARP_HOSTS.filter(h => h.id !== 'A');
  if (!T) {
    snap({ title: 'Nobody answers', out: true, at: others.map(h => h.id), links: others.map(h => `l-${h.id}`), pkt: req, note: `Every host receives the request, but no host owns ${nhIp}, so none replies. Linux retries a few times (3 probes by default, 1 s apart) and then reports "Destination Host Unreachable" for the queued packet.` });
    return steps;
  }
  cacheT.push([A.ip, A.mac]);
  snap({ title: 'Everyone receives it', out: true, at: others.map(h => h.id), links: others.map(h => `l-${h.id}`), pkt: req, note: `B, C and R all receive the broadcast. Only ${T.id} owns ${nhIp}; the others ignore the request. ${T.id} records A's IP → MAC mapping from the sender fields, since it will need it for the reply.` });
  const rep: ArpPkt = { ethDst: A.mac, ethSrc: T.mac, type: '0x0806 (ARP)', op: 'reply', sha: T.mac, spa: T.ip, tha: A.mac, tpa: A.ip };
  mac.push({ mac: T.mac, port: T.port, host: T.id });
  snap({ title: 'ARP reply (unicast)', at: [T.id, 'sw', 'A'], links: [`l-${T.id}`, 'l-A'], pkt: rep, note: `${T.id} answers "${nhIp} is at ${T.mac}" directly to A's MAC. The switch learns ${T.id} on port ${T.port}; A's MAC is already in its table, so the reply goes out of port 1 only.` });
  cacheA.push([nhIp, T.mac]);
  snap({ title: 'Cache the answer', at: ['A'], links: [], note: `A stores ${nhIp} → ${T.mac} in its ARP cache (Linux keeps it REACHABLE for a randomized ~15–45 s by default, then re-confirms it). Now the queued packet can be sent.` });
  const ip: ArpPkt = { ethDst: T.mac, ethSrc: A.mac, type: '0x0800 (IPv4)', ipDst: dstIp.trim() };
  snap({ title: 'Send the IP packet', at: ['A', 'sw', T.id], links: ['l-A', `l-${T.id}`], pkt: ip, note: local
    ? `A sends the IP packet in a frame addressed to ${T.mac}. The switch knows that MAC on port ${T.port}, so only ${T.id} receives it.`
    : `A sends the packet to the gateway: Ethernet destination ${T.mac} (R), but IP destination still ${dstIp}. R will route it onward and build a new Ethernet header for the next link.` });
  return steps;
}

/* ---------------- TCP connection states ---------------- */
export type TcpScenario = 'normal' | 'refused' | 'synloss';
export interface TcpSeg { dir: 'c2s' | 's2c'; flags: string; seq: number; ack?: number; len: number; lost?: boolean }
export interface TcpStep { seg?: TcpSeg; c: string; s: string; call: string; note: string }
export const TCP_STATES = ['CLOSED', 'LISTEN', 'SYN_SENT', 'SYN_RECEIVED', 'ESTABLISHED', 'FIN_WAIT_1', 'FIN_WAIT_2', 'CLOSE_WAIT', 'LAST_ACK', 'TIME_WAIT'];

export function tcpTrace(sc: TcpScenario, x: number, y: number, n: number): TcpStep[] {
  const u = (v: number) => v >>> 0;
  if (sc === 'refused') return [
    { c: 'CLOSED', s: 'CLOSED', call: 'server: nothing listening on the port', note: 'No program has called listen() on this port, so the server host has no socket for it.' },
    { seg: { dir: 'c2s', flags: 'SYN', seq: u(x), len: 0 }, c: 'SYN_SENT', s: 'CLOSED', call: 'client: connect()', note: `connect() sends SYN with the client's initial sequence number ${u(x)}.` },
    { seg: { dir: 's2c', flags: 'RST|ACK', seq: 0, ack: u(x + 1), len: 0 }, c: 'CLOSED', s: 'CLOSED', call: 'client: connect() returns -1, errno = ECONNREFUSED', note: `The server's kernel finds no listening socket and answers with RST (reset), acknowledging ${u(x + 1)}. connect() fails with "Connection refused".` },
  ];
  const steps: TcpStep[] = [{ c: 'CLOSED', s: 'LISTEN', call: 'server: socket(), bind(), listen()', note: 'The server has a listening socket: the kernel will complete handshakes for it and queue them until accept().' }];
  steps.push({ seg: { dir: 'c2s', flags: 'SYN', seq: u(x), len: 0, lost: sc === 'synloss' }, c: 'SYN_SENT', s: 'LISTEN', call: 'client: connect()', note: `connect() sends SYN, seq = ${u(x)} (the client's initial sequence number, ISN).${sc === 'synloss' ? ' This SYN is lost in the network.' : ''}` });
  if (sc === 'synloss') steps.push({ seg: { dir: 'c2s', flags: 'SYN', seq: u(x), len: 0 }, c: 'SYN_SENT', s: 'LISTEN', call: 'client: retransmission timer fires', note: `No SYN|ACK arrived, so the client sends the same SYN again (same seq ${u(x)}). Linux waits 1 s before the first SYN retransmission and doubles the wait each time (tcp_syn_retries, default 6).` });
  steps.push(
    { seg: { dir: 's2c', flags: 'SYN|ACK', seq: u(y), ack: u(x + 1), len: 0 }, c: 'SYN_SENT', s: 'SYN_RECEIVED', call: 'server kernel', note: `The server replies SYN|ACK: its own ISN ${u(y)}, and ack = ${u(x + 1)}: "I received everything up to ${u(x)}; the SYN counts as one sequence number."` },
    { seg: { dir: 'c2s', flags: 'ACK', seq: u(x + 1), ack: u(y + 1), len: 0 }, c: 'ESTABLISHED', s: 'ESTABLISHED', call: 'client: connect() returns 0; server: accept() can return', note: `The client acknowledges the server's SYN with ack = ${u(y + 1)}. Both sides are now ESTABLISHED: three segments, the three-way handshake.` },
    { seg: { dir: 'c2s', flags: 'PSH|ACK', seq: u(x + 1), ack: u(y + 1), len: n }, c: 'ESTABLISHED', s: 'ESTABLISHED', call: `client: send(${n} bytes)`, note: `The client sends ${n} bytes, numbered ${u(x + 1)} to ${u(x + n)}.` },
    { seg: { dir: 's2c', flags: 'PSH|ACK', seq: u(y + 1), ack: u(x + 1 + n), len: n }, c: 'ESTABLISHED', s: 'ESTABLISHED', call: `server: recv(), then send(${n} bytes) back`, note: `The server echoes ${n} bytes. Its ack = ${u(x + 1 + n)} also acknowledges the client's data: the next byte it expects.` },
    { seg: { dir: 'c2s', flags: 'ACK', seq: u(x + 1 + n), ack: u(y + 1 + n), len: 0 }, c: 'ESTABLISHED', s: 'ESTABLISHED', call: 'client kernel', note: `The client acknowledges the echoed bytes: ack = ${u(y + 1 + n)}.` },
    { seg: { dir: 'c2s', flags: 'FIN|ACK', seq: u(x + 1 + n), ack: u(y + 1 + n), len: 0 }, c: 'FIN_WAIT_1', s: 'ESTABLISHED', call: 'client: close()', note: 'close() sends FIN: "I have no more data to send." Like SYN, FIN uses one sequence number.' },
    { seg: { dir: 's2c', flags: 'ACK', seq: u(y + 1 + n), ack: u(x + 2 + n), len: 0 }, c: 'FIN_WAIT_2', s: 'CLOSE_WAIT', call: 'server kernel; server recv() returns 0 (end of stream)', note: `The server acknowledges the FIN (ack = ${u(x + 2 + n)}). It may still send data; its recv() now returns 0.` },
    { seg: { dir: 's2c', flags: 'FIN|ACK', seq: u(y + 1 + n), ack: u(x + 2 + n), len: 0 }, c: 'FIN_WAIT_2', s: 'LAST_ACK', call: 'server: close()', note: 'The server closes its side too and sends its own FIN.' },
    { seg: { dir: 'c2s', flags: 'ACK', seq: u(x + 2 + n), ack: u(y + 2 + n), len: 0 }, c: 'TIME_WAIT', s: 'CLOSED', call: 'client kernel', note: 'The client acknowledges the last FIN. The server is CLOSED; the client waits in TIME_WAIT (60 s on Linux) so a late duplicate segment cannot be mistaken for a new connection.' },
    { c: 'CLOSED', s: 'CLOSED', call: 'TIME_WAIT timer expires', note: 'After TIME_WAIT both sides are CLOSED. 10 segments carried 2 × ' + n + ' bytes of data.' },
  );
  return steps;
}

/* ---------------- encapsulation through the layers ---------------- */
export interface Hdr { name: string; layer: string; size: number; detail: string; outer?: boolean; trailer?: boolean }
export interface EncStep { stack: Hdr[]; layer: string; dir: 'down' | 'wire' | 'up'; note: string }
export interface EncOpts { payload: number; l4: 'tcp' | 'udp'; vni: number }

export function encapTrace(mode: 'tcpip' | 'vxlan', o: EncOpts): { steps: EncStep[]; ipTotal: number; frame: number; warn: string } {
  const l4h = o.l4 === 'tcp' ? 20 : 8;
  const ipTotal = 20 + l4h + o.payload;
  const data: Hdr = { name: 'Application data', layer: 'L7', size: o.payload, detail: `${o.payload} bytes handed to send()` };
  const L4: Hdr = { name: o.l4 === 'tcp' ? 'TCP header' : 'UDP header', layer: 'L4', size: l4h, detail: o.l4 === 'tcp' ? 'ports, sequence/ack numbers, flags, window, checksum' : 'ports, length, checksum' };
  const L3: Hdr = { name: 'IPv4 header', layer: 'L3', size: 20, detail: `addresses, TTL, protocol ${o.l4 === 'tcp' ? 6 : 17}, total length ${ipTotal}` };
  const pad = Math.max(0, 46 - ipTotal);
  const L2: Hdr = { name: 'Ethernet header', layer: 'L2', size: 14, detail: 'destination MAC, source MAC, EtherType 0x0800' };
  const PAD: Hdr = { name: 'Padding', layer: 'L2', size: pad, detail: `zeros: an Ethernet payload must be at least 46 bytes`, trailer: true };
  const FCS: Hdr = { name: 'FCS (CRC-32)', layer: 'L2', size: 4, detail: 'frame check sequence, computed by the NIC', trailer: true };
  const PHY: Hdr = { name: 'Preamble + SFD', layer: 'L1', size: 8, detail: 'clock-sync pattern; plus a 12-byte idle gap after the frame' };
  const frame = 14 + ipTotal + pad + 4;
  const steps: EncStep[] = [];
  if (mode === 'tcpip') {
    const tail = pad ? [PAD, FCS] : [FCS];
    steps.push(
      { stack: [data], layer: 'Application (L7)', dir: 'down', note: `The program calls send() with ${o.payload} bytes. To the network stack this is opaque data.` },
      { stack: [L4, data], layer: 'Transport (L4)', dir: 'down', note: `${o.l4.toUpperCase()} adds a ${l4h}-byte header in front. The ports in it say which socket on the receiver gets the data.${o.l4 === 'tcp' ? ' TCP also numbers every byte so lost data can be resent.' : ''}` },
      { stack: [L3, L4, data], layer: 'Network (L3)', dir: 'down', note: `IP adds a 20-byte header with source and destination IP addresses: the end-to-end address, unchanged by routers (except TTL and checksum). IP packet: ${ipTotal} bytes.` },
      { stack: [L2, L3, L4, data, ...tail], layer: 'Data link (L2)', dir: 'down', note: `Ethernet adds a 14-byte header (MAC addresses: only for this one link) and the NIC appends a 4-byte CRC.${pad ? ` The payload is under 46 bytes, so ${pad} bytes of zero padding are added: minimum frame 64 bytes.` : ''} Frame: ${frame} bytes.` },
      { stack: [PHY, L2, L3, L4, data, ...tail], layer: 'Physical (L1)', dir: 'wire', note: `The PHY sends a preamble, the frame as bits on the medium, then stays idle for at least 12 byte times. On the wire this costs ${frame + 8 + 12} byte times; ${o.payload} of them are your data (${(100 * o.payload / (frame + 20)).toFixed(1)}%).` },
      { stack: [L2, L3, L4, data, ...tail], layer: 'Data link (L2) — receiver', dir: 'up', note: 'The receiving NIC recomputes the CRC (a mismatch = drop), checks the destination MAC is its own (or broadcast/multicast), strips the Ethernet header and uses EtherType 0x0800 to hand the rest to IPv4.' },
      { stack: [L3, L4, data], layer: 'Network (L3) — receiver', dir: 'up', note: `IP verifies the header checksum and that the destination IP is local, then uses the protocol field (${o.l4 === 'tcp' ? 6 : 17}) to choose ${o.l4.toUpperCase()}.${pad ? ' The total length field tells it where the padding starts, so padding is discarded.' : ''}` },
      { stack: [L4, data], layer: 'Transport (L4) — receiver', dir: 'up', note: `${o.l4.toUpperCase()} verifies its checksum and finds the socket by the (addresses, ports) tuple. It strips its header.` },
      { stack: [data], layer: 'Application (L7) — receiver', dir: 'up', note: `recv() returns the ${o.payload} bytes. Every header that was added on the way down was removed on the way up, by the same layer on the other side.` },
    );
    const warn = ipTotal > 1500 ? `${ipTotal} bytes is above the usual Ethernet MTU of 1500: ${o.l4 === 'tcp' ? 'TCP would split the data into segments of at most 1460 bytes (MSS)' : 'IP would fragment the datagram (or drop it if DF is set)'}.` : '';
    return { steps, ipTotal, frame, warn };
  }
  // VXLAN: the inner Ethernet frame (without its FCS) becomes the payload of an outer UDP datagram
  const inner: Hdr = { name: 'Inner Ethernet frame', layer: 'inner', size: 14 + ipTotal, detail: `tenant frame: 14 + ${ipTotal} bytes (its own FCS is not carried)` };
  const vni = o.vni & 0xffffff;
  const VX: Hdr = { name: 'VXLAN header', layer: 'VXLAN', size: 8, detail: `flags 0x08 (VNI valid), VNI ${vni}`, outer: true };
  const OU: Hdr = { name: 'Outer UDP', layer: 'L4', size: 8, detail: 'dst port 4789; src port = hash of the inner headers (spreads flows over ECMP paths)', outer: true };
  const OI: Hdr = { name: 'Outer IPv4', layer: 'L3', size: 20, detail: 'VTEP source IP → VTEP destination IP, protocol 17', outer: true };
  const OE: Hdr = { name: 'Outer Ethernet', layer: 'L2', size: 14, detail: 'MACs of this underlay hop, EtherType 0x0800', outer: true };
  const OF: Hdr = { name: 'FCS', layer: 'L2', size: 4, detail: 'CRC of the outer frame', outer: true, trailer: true };
  const outerIp = 14 + ipTotal + 8 + 8 + 20;
  steps.push(
    { stack: [inner], layer: 'Tenant frame', dir: 'down', note: `A VM sends an ordinary Ethernet frame (${14 + ipTotal} bytes without FCS) into its virtual switch. Its destination MAC is behind a different VTEP (VXLAN tunnel endpoint).` },
    { stack: [VX, inner], layer: 'VXLAN', dir: 'down', note: `The VTEP looks up which VNI (virtual network) the frame belongs to and prepends the 8-byte VXLAN header: bytes 08 00 00 00 ${[(vni >> 16) & 255, (vni >> 8) & 255, vni & 255].map(b => b.toString(16).padStart(2, '0')).join(' ')} 00.` },
    { stack: [OU, VX, inner], layer: 'Outer UDP', dir: 'down', note: 'A UDP header with destination port 4789 (IANA VXLAN). The source port is a hash of the inner flow so that routers doing ECMP spread different flows over different paths.' },
    { stack: [OI, OU, VX, inner], layer: 'Outer IPv4', dir: 'down', note: `An IP header from the local VTEP to the remote VTEP. Outer IP packet: ${outerIp} bytes. The underlay routers only look at this header.` },
    { stack: [OE, OI, OU, VX, inner, OF], layer: 'Outer Ethernet', dir: 'wire', note: `An Ethernet header for the first underlay hop. Added in total: 14 + 20 + 8 + 8 = 50 bytes (outer Ethernet + IPv4 + UDP + VXLAN, no VLAN tag). Frame: ${outerIp + 14 + 4} bytes.` },
    { stack: [VX, inner], layer: 'Remote VTEP', dir: 'up', note: 'The remote VTEP receives UDP port 4789 addressed to its IP, strips outer Ethernet, IP and UDP, and reads the VNI to choose the right tenant network.' },
    { stack: [inner], layer: 'Tenant frame delivered', dir: 'up', note: 'It strips the VXLAN header and switches the original frame to the destination VM, which never sees the tunnel.' },
  );
  const warn = outerIp > 1500 ? `The outer IP packet is ${outerIp} bytes, above a 1500-byte underlay MTU. Real deployments raise the underlay MTU (often to 9000+) or lower the tenant MTU to 1450.` : '';
  return { steps, ipTotal: outerIp, frame: outerIp + 18, warn };
}
