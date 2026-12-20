// Module 11 packet builder: serializes Ethernet (+ optional 802.1Q) + IPv4 + UDP/TCP/ICMP headers into
// network-order bytes and computes the Internet checksums (RFC 791 / 768 / 793 / 792, algorithm RFC 1071).

export type L4 = 'udp' | 'tcp' | 'icmp';
export type Layer = 'eth' | 'vlan' | 'ip' | 'l4' | 'payload';

export interface PacketSpec {
  dstMac: string; srcMac: string;
  vlan: boolean; pcp: number; dei: number; vid: number;
  dscp: number; ipId: number; df: boolean; ttl: number; src: string; dst: string;
  proto: L4;
  srcPort: number; dstPort: number;
  seq: number; ack: number; tcpFlags: number; window: number;
  icmpType: number; icmpCode: number; icmpId: number; icmpSeq: number;
  payload: string;
}

export interface Field { layer: Layer; name: string; off: number; len: number; text: string }
export interface Built {
  bytes: number[]; fields: Field[];
  ipStart: number; l4Start: number; l4Len: number;
  ipCsum: number; l4Csum: number;
  errors: string[];
}

/** An example packet (documentation addresses from RFC 5737, locally administered MACs). */
export const EXAMPLE: PacketSpec = {
  dstMac: '02:00:00:00:00:02', srcMac: '02:00:00:00:00:01',
  vlan: false, pcp: 0, dei: 0, vid: 100,
  dscp: 0, ipId: 0x1c46, df: true, ttl: 64, src: '192.0.2.1', dst: '198.51.100.7',
  proto: 'udp', srcPort: 50000, dstPort: 9999,
  seq: 1000, ack: 0, tcpFlags: 0x02, window: 64240,
  icmpType: 8, icmpCode: 0, icmpId: 1, icmpSeq: 1,
  payload: 'hello',
};

export const TCP_FLAGS: [string, number][] = [['CWR', 0x80], ['ECE', 0x40], ['URG', 0x20], ['ACK', 0x10], ['PSH', 0x08], ['RST', 0x04], ['SYN', 0x02], ['FIN', 0x01]];
export const flagNames = (f: number) => TCP_FLAGS.filter(([, b]) => f & b).map(([n]) => n).join('|') || 'none';

export function parseMac(s: string): number[] | null {
  const p = s.trim().split(/[:-]/);
  if (p.length !== 6 || p.some(x => !/^[0-9a-fA-F]{1,2}$/.test(x))) return null;
  return p.map(x => parseInt(x, 16));
}
export function parseIPv4(s: string): number[] | null {
  const p = s.trim().split('.');
  if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null;
  return p.map(Number);
}
export const hex2 = (b: number) => b.toString(16).padStart(2, '0');
export const hex4 = (w: number) => w.toString(16).padStart(4, '0');
const be16 = (v: number) => [(v >>> 8) & 0xff, v & 0xff];
const be32 = (v: number) => [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff];

export interface CsumStep { i: number; word: number; sum: number; carry: boolean }
/**
 * RFC 1071 one's-complement sum: add the data as big-endian 16-bit words (an odd last byte is padded
 * with a zero byte), folding any carry out of bit 15 back into bit 0 after each addition.
 */
export function csumSteps(data: number[]): { steps: CsumStep[]; sum: number; csum: number } {
  const steps: CsumStep[] = [];
  let sum = 0;
  for (let i = 0; i < data.length; i += 2) {
    const word = (data[i] << 8) | (i + 1 < data.length ? data[i + 1] : 0);
    sum += word;
    const carry = sum > 0xffff;
    if (carry) sum = (sum & 0xffff) + 1;
    steps.push({ i, word, sum, carry });
  }
  return { steps, sum, csum: ~sum & 0xffff };
}
export const internetChecksum = (data: number[]) => csumSteps(data).csum;

/** IPv4 header checksum: computed over the header with its checksum field (bytes 10–11) taken as zero. */
export function ipv4Checksum(header: number[]): number {
  const h = header.slice(); h[10] = 0; h[11] = 0;
  return internetChecksum(h);
}

/** The 12-byte IPv4 pseudo-header used by the UDP and TCP checksums. */
export function pseudoHeader(src: number[], dst: number[], proto: number, len: number): number[] {
  return [...src, ...dst, 0, proto, ...be16(len)];
}

/** UDP (proto 17) or TCP (proto 6) checksum over pseudo-header + segment (checksum field taken as zero). */
export function l4Checksum(src: number[], dst: number[], proto: 6 | 17, segment: number[]): number {
  const s = segment.slice();
  const at = proto === 17 ? 6 : 16;
  s[at] = 0; s[at + 1] = 0;
  const c = internetChecksum([...pseudoHeader(src, dst, proto, s.length), ...s]);
  // UDP: a computed 0 is sent as 0xFFFF, because 0 in the field means "no checksum" (RFC 768)
  return proto === 17 && c === 0 ? 0xffff : c;
}

export const protoNum = (p: L4) => (p === 'udp' ? 17 : p === 'tcp' ? 6 : 1);

export function buildPacket(s: PacketSpec): Built {
  const errors: string[] = [];
  const dmac = parseMac(s.dstMac) ?? (errors.push('destination MAC must be six hex bytes, e.g. 02:00:00:00:00:02'), [0, 0, 0, 0, 0, 0]);
  const smac = parseMac(s.srcMac) ?? (errors.push('source MAC must be six hex bytes'), [0, 0, 0, 0, 0, 0]);
  const sip = parseIPv4(s.src) ?? (errors.push('source IPv4 must look like 192.0.2.1'), [0, 0, 0, 0]);
  const dip = parseIPv4(s.dst) ?? (errors.push('destination IPv4 must look like 198.51.100.7'), [0, 0, 0, 0]);
  const payload = Array.from(new TextEncoder().encode(s.payload));
  const fields: Field[] = [];
  const bytes: number[] = [];
  const put = (layer: Layer, name: string, b: number[], text: string) => { fields.push({ layer, name, off: bytes.length, len: b.length, text }); bytes.push(...b); };
  const macTxt = (m: number[]) => m.map(hex2).join(':');

  put('eth', 'Destination MAC', dmac, `${macTxt(dmac)}${dmac.every(b => b === 0xff) ? ' (broadcast)' : dmac[0] & 1 ? ' (multicast: bit 0 of the first byte is 1)' : ' (unicast)'}`);
  put('eth', 'Source MAC', smac, macTxt(smac));
  if (s.vlan) {
    put('vlan', 'TPID', be16(0x8100), '0x8100: an 802.1Q tag follows');
    const tci = ((s.pcp & 7) << 13) | ((s.dei & 1) << 12) | (s.vid & 0xfff);
    put('vlan', 'TCI (PCP | DEI | VID)', be16(tci), `0x${hex4(tci)}: PCP ${s.pcp & 7}, DEI ${s.dei & 1}, VLAN ID ${s.vid & 0xfff}`);
  }
  put('eth', 'EtherType', be16(0x0800), '0x0800: IPv4');

  const l4Len = (s.proto === 'udp' ? 8 : s.proto === 'tcp' ? 20 : 8) + payload.length;
  const totalLen = 20 + l4Len;
  if (totalLen > 65535) errors.push('IPv4 total length cannot exceed 65535');
  const ipStart = bytes.length;
  const tos = (s.dscp & 63) << 2;
  const fl = s.df ? 0x4000 : 0;
  put('ip', 'Version | IHL', [0x45], '0x45: version 4, header length 5 × 4 = 20 bytes');
  put('ip', 'DSCP | ECN', [tos], `DSCP ${s.dscp & 63}, ECN 0`);
  put('ip', 'Total length', be16(totalLen), `${totalLen} bytes (20 IP header + ${l4Len} ${s.proto.toUpperCase()})`);
  put('ip', 'Identification', be16(s.ipId & 0xffff), `0x${hex4(s.ipId & 0xffff)} (used to reassemble fragments)`);
  put('ip', 'Flags | Fragment offset', be16(fl), s.df ? "0x4000: DF (don't fragment) set, offset 0" : '0x0000: may be fragmented, offset 0');
  put('ip', 'TTL', [s.ttl & 0xff], `${s.ttl & 0xff} (each router subtracts 1; at 0 the packet is dropped)`);
  put('ip', 'Protocol', [protoNum(s.proto)], `${protoNum(s.proto)} = ${s.proto.toUpperCase()}`);
  put('ip', 'Header checksum', [0, 0], '');
  put('ip', 'Source IP', sip, sip.join('.'));
  put('ip', 'Destination IP', dip, dip.join('.'));
  const ipCsum = ipv4Checksum(bytes.slice(ipStart, ipStart + 20));
  bytes[ipStart + 10] = ipCsum >> 8; bytes[ipStart + 11] = ipCsum & 0xff;
  fields.find(f => f.name === 'Header checksum')!.text = `0x${hex4(ipCsum)} (one's-complement sum of the 10 header words, inverted)`;

  const l4Start = bytes.length;
  let l4Csum = 0;
  if (s.proto === 'udp') {
    put('l4', 'Source port', be16(s.srcPort & 0xffff), String(s.srcPort & 0xffff));
    put('l4', 'Destination port', be16(s.dstPort & 0xffff), String(s.dstPort & 0xffff));
    put('l4', 'UDP length', be16(l4Len), `${l4Len} bytes (8 header + ${payload.length} data)`);
    put('l4', 'UDP checksum', [0, 0], '');
  } else if (s.proto === 'tcp') {
    put('l4', 'Source port', be16(s.srcPort & 0xffff), String(s.srcPort & 0xffff));
    put('l4', 'Destination port', be16(s.dstPort & 0xffff), String(s.dstPort & 0xffff));
    put('l4', 'Sequence number', be32(s.seq >>> 0), String(s.seq >>> 0));
    put('l4', 'Acknowledgment number', be32(s.ack >>> 0), String(s.ack >>> 0));
    put('l4', 'Data offset | flags', [0x50, s.tcpFlags & 0xff], `header 5 × 4 = 20 bytes; flags ${flagNames(s.tcpFlags & 0xff)}`);
    put('l4', 'Window', be16(s.window & 0xffff), `${s.window & 0xffff} bytes the receiver can accept`);
    put('l4', 'TCP checksum', [0, 0], '');
    put('l4', 'Urgent pointer', [0, 0], '0 (unused)');
  } else {
    put('l4', 'ICMP type | code', [s.icmpType & 0xff, s.icmpCode & 0xff], `type ${s.icmpType & 0xff}, code ${s.icmpCode & 0xff}${s.icmpType === 8 ? ' = echo request' : s.icmpType === 0 ? ' = echo reply' : ''}`);
    put('l4', 'ICMP checksum', [0, 0], '');
    put('l4', 'Identifier', be16(s.icmpId & 0xffff), String(s.icmpId & 0xffff));
    put('l4', 'Sequence number', be16(s.icmpSeq & 0xffff), String(s.icmpSeq & 0xffff));
  }
  if (payload.length) put('payload', 'Data', payload, JSON.stringify(s.payload));
  const seg = bytes.slice(l4Start);
  const at = s.proto === 'udp' ? 6 : s.proto === 'tcp' ? 16 : 2;
  l4Csum = s.proto === 'icmp' ? internetChecksum(seg) : l4Checksum(sip, dip, protoNum(s.proto) as 6 | 17, seg);
  bytes[l4Start + at] = l4Csum >> 8; bytes[l4Start + at + 1] = l4Csum & 0xff;
  const cf = fields.find(f => f.off === l4Start + at)!;
  cf.text = s.proto === 'icmp' ? `0x${hex4(l4Csum)} (over the ICMP header and data)` : `0x${hex4(l4Csum)} (over pseudo-header + ${s.proto.toUpperCase()} header + data)`;
  return { bytes, fields, ipStart, l4Start, l4Len, ipCsum, l4Csum, errors };
}

/** Verification: summing a header that already contains its checksum gives 0xFFFF (checksum 0). */
export const verifies = (data: number[]) => csumSteps(data).sum === 0xffff;
