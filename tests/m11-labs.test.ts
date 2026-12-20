import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPacket, EXAMPLE, csumSteps, internetChecksum, ipv4Checksum, l4Checksum, verifies, parseMac, parseIPv4 } from '../lib/viz/m11-packet';
import { ipToInt, intToIp, maskOf, parseCidr, subnetInfo, parseRoutes, lpmTrace, switchTrace, arpTrace, tcpTrace, encapTrace } from '../lib/viz/m11-net';

const hx = (s: string) => s.trim().split(/\s+/).map(h => parseInt(h, 16));

test('m11 checksum: RFC 1071 section 3 example sums to 0xddf2', () => {
  const r = csumSteps(hx('00 01 f2 03 f4 f5 f6 f7'));
  assert.equal(r.sum, 0xddf2);
  assert.equal(r.csum, 0x220d);
});

test('m11 checksum: classic IPv4 header vector gives 0xb861', () => {
  const h = hx('45 00 00 73 00 00 40 00 40 11 00 00 c0 a8 00 01 c0 a8 00 c7');
  assert.equal(ipv4Checksum(h), 0xb861);
  h[10] = 0xb8; h[11] = 0x61;
  assert.ok(verifies(h), 'a header with a correct checksum sums to 0xffff');
  h[8] = 63;                                          // a router decrements TTL without fixing the checksum
  assert.ok(!verifies(h));
});

test('m11 checksum: odd length pads with a zero byte', () => {
  assert.equal(internetChecksum([0x12, 0x34, 0x56]), ~(0x1234 + 0x5600) & 0xffff);
});

// The frames below were written to a pcap file and checked with tcpdump 4.99.4 -vv:
// it printed "[udp sum ok]", "cksum 0x012d (correct)", "cksum 0xa9b5 (correct)", and no IP/ICMP checksum errors.
test('m11 packet: example UDP frame matches the tcpdump-verified bytes', () => {
  const b = buildPacket(EXAMPLE);
  assert.deepEqual(b.errors, []);
  assert.deepEqual(b.bytes, hx(`02 00 00 00 00 02 02 00 00 00 00 01 08 00 45 00
    00 21 1c 46 40 00 40 11 32 4a c0 00 02 01 c6 33 64 07 c3 50 27 0f 00 0d e5 65 68 65 6c 6c 6f`));
  assert.equal(b.ipCsum, 0x324a);
  assert.equal(b.l4Csum, 0xe565);
  assert.ok(verifies(b.bytes.slice(b.ipStart, b.ipStart + 20)));
});

test('m11 packet: VLAN tag adds 4 bytes and leaves the checksums unchanged', () => {
  const b = buildPacket({ ...EXAMPLE, vlan: true, vid: 100, pcp: 5 });
  assert.equal(b.bytes.length, 51);
  assert.deepEqual(b.bytes.slice(12, 18), [0x81, 0x00, 0xa0, 0x64, 0x08, 0x00]);
  assert.equal(b.ipCsum, 0x324a);
  assert.equal(b.l4Csum, 0xe565);
});

test('m11 packet: TCP and ICMP checksums match tcpdump-verified values', () => {
  assert.equal(buildPacket({ ...EXAMPLE, proto: 'tcp', dstPort: 80, seq: 1000, ack: 0, tcpFlags: 0x02, payload: '' }).l4Csum, 0x012d);
  assert.equal(buildPacket({ ...EXAMPLE, proto: 'tcp', dstPort: 80, seq: 1001, ack: 5001, tcpFlags: 0x18, payload: 'hello' }).l4Csum, 0xa9b5);
  const icmp = buildPacket({ ...EXAMPLE, proto: 'icmp', payload: 'abc' });
  assert.equal(icmp.l4Csum, 0x339b);
  assert.ok(verifies(icmp.bytes.slice(icmp.l4Start)));
  assert.equal(buildPacket({ ...EXAMPLE, payload: 'odd' }).l4Csum, 0x55d7);
});

test('m11 packet: a UDP checksum that computes to 0 is sent as 0xffff', () => {
  const src = [192, 0, 2, 1], dst = [198, 51, 100, 7];
  let found = false;
  for (let w = 0; w < 65536 && !found; w++) {
    const seg = [0xc3, 0x50, 0x27, 0x0f, 0x00, 0x0a, 0, 0, w >> 8, w & 0xff];
    const sum = csumSteps([...src, ...dst, 0, 17, 0, 10, ...seg]).sum;
    if (sum === 0xffff) { assert.equal(l4Checksum(src, dst, 17, seg), 0xffff); found = true; }
  }
  assert.ok(found);
});

test('m11 packet: bad input is reported', () => {
  assert.equal(parseMac('02:00:00:00:00'), null);
  assert.equal(parseIPv4('256.1.1.1'), null);
  assert.equal(buildPacket({ ...EXAMPLE, src: 'x' }).errors.length, 1);
});

test('m11 subnet calculator', () => {
  const s = subnetInfo(ipToInt('192.168.10.77')!, 26);
  assert.equal(intToIp(s.mask), '255.255.255.192');
  assert.equal(intToIp(s.network), '192.168.10.64');
  assert.equal(intToIp(s.broadcast), '192.168.10.127');
  assert.equal(intToIp(s.first), '192.168.10.65');
  assert.equal(intToIp(s.last), '192.168.10.126');
  assert.equal(s.hosts, 62);
  assert.equal(subnetInfo(ipToInt('10.0.0.0')!, 31).hosts, 2);
  assert.equal(subnetInfo(ipToInt('10.0.0.9')!, 32).hosts, 1);
  assert.equal(maskOf(0), 0);
  assert.equal(intToIp(maskOf(8)), '255.0.0.0');
  assert.deepEqual(parseCidr('10.1.2.3/33'), null);
});

test('m11 longest-prefix match picks the most specific route', () => {
  const { routes } = parseRoutes('0.0.0.0/0 via 192.0.2.254\n10.0.0.0/8 via 10.255.0.1\n10.1.0.0/16 via 10.0.0.2\n10.1.2.0/24 dev eth1');
  assert.equal(routes[lpmTrace(routes, ipToInt('10.1.2.3')!).best!].len, 24);
  assert.equal(routes[lpmTrace(routes, ipToInt('10.1.9.9')!).best!].len, 16);
  assert.equal(routes[lpmTrace(routes, ipToInt('10.200.0.1')!).best!].len, 8);
  assert.equal(routes[lpmTrace(routes, ipToInt('203.0.113.5')!).best!].len, 0);
  assert.equal(lpmTrace(routes.slice(1), ipToInt('203.0.113.5')!).best, null);
  const fixed = parseRoutes('10.1.2.3/16 via x').routes[0];
  assert.ok(fixed.fixed);
  assert.equal(intToIp(fixed.prefix), '10.1.0.0');
});

test('m11 MAC learning: flood, learn, forward, filter', () => {
  const s = switchTrace([{ src: 'A', dst: 'B' }, { src: 'B', dst: 'A' }, { src: 'A', dst: 'B' }, { src: 'D', dst: 'E' }, { src: 'E', dst: 'D' }, { src: 'C', dst: 'bcast' }]);
  assert.equal(s[0].action, 'flood'); assert.deepEqual(s[0].out, [2, 3, 4]);
  assert.equal(s[1].action, 'forward'); assert.deepEqual(s[1].out, [1]);
  assert.equal(s[2].action, 'forward'); assert.equal(s[2].learned, 'refresh');
  assert.equal(s[3].action, 'flood');
  assert.equal(s[4].action, 'filter');
  assert.equal(s[5].action, 'flood'); assert.deepEqual(s[5].out, [1, 2, 4]);
  assert.equal(s[5].table.length, 5);
});

test('m11 ARP: local destination vs gateway', () => {
  const local = arpTrace('10.0.0.2')!;
  assert.equal(local.at(-1)!.pkt!.ethDst, '02:00:00:00:00:0b');
  assert.equal(local[2].pkt!.ethDst, 'ff:ff:ff:ff:ff:ff');
  const remote = arpTrace('198.51.100.7')!;
  assert.equal(remote[2].pkt!.tpa, '10.0.0.254');
  assert.equal(remote.at(-1)!.pkt!.ethDst, '02:00:00:00:00:fe');
  assert.equal(remote.at(-1)!.pkt!.ipDst, '198.51.100.7');
  assert.equal(arpTrace('10.0.0.9')!.length, 4);           // nobody answers
  assert.equal(arpTrace('10.0.0.1')!.length, 1);
  assert.equal(arpTrace('nope'), null);
});

test('m11 TCP: sequence and acknowledgment numbers', () => {
  const t = tcpTrace('normal', 1000, 5000, 5);
  const segs = t.filter(s => s.seg).map(s => s.seg!);
  assert.equal(segs.length, 10);
  assert.deepEqual([segs[1].seq, segs[1].ack], [5000, 1001]);
  assert.deepEqual([segs[2].seq, segs[2].ack], [1001, 5001]);
  assert.equal(segs[4].ack, 1006);
  assert.equal(segs[7].ack, 1007);                           // FIN consumes one sequence number
  assert.equal(segs[9].ack, 5007);
  assert.equal(t.at(-2)!.c, 'TIME_WAIT');
  assert.equal(tcpTrace('refused', 7, 0, 0)[2].seg!.flags, 'RST|ACK');
  assert.ok(tcpTrace('synloss', 1, 1, 1)[1].seg!.lost);
});

test('m11 encapsulation sizes', () => {
  const small = encapTrace('tcpip', { payload: 5, l4: 'udp', vni: 1 });
  assert.equal(small.ipTotal, 33);
  assert.equal(small.frame, 64);                              // padded to the 64-byte minimum
  assert.equal(encapTrace('tcpip', { payload: 1460, l4: 'tcp', vni: 1 }).frame, 1518);
  const vx = encapTrace('vxlan', { payload: 1472, l4: 'udp', vni: 5000 });
  assert.equal(vx.ipTotal, 1550);                             // 1514-byte inner frame + 36
  assert.equal(vx.frame - 18 - (14 + 1500), 36);
  assert.ok(vx.warn.length > 0);
});
