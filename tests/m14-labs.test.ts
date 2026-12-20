import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildNicTrace, owner, DESC_DD, ICR_RXT0, RCTL_EN } from '../lib/viz/m14nic';
import { CAPTURED_CONFIG, CAPTURED_SIZES, decodeBars, decodeHeader, sizingSteps, sizeFromMask, commandBits } from '../lib/viz/m14pci';
import { bindTrace, DEVICES, matchDriver, modalias } from '../lib/viz/m14bind';
import { translate, splitIova } from '../lib/viz/m14iommu';
import { i2cWrite, spiXfer, uartChar } from '../lib/viz/m14serial';

const last = <T,>(a: T[]) => a[a.length - 1];

test('m14 nic: enable posts size-1 buffers and leaves one slot free', () => {
  const t = buildNicTrace([], { size: 8, refill: true });
  const s = last(t).s;
  assert.equal(s.regs.RCTL & RCTL_EN, RCTL_EN);
  assert.equal(s.regs.RDH, 0);
  assert.equal(s.regs.RDT, 7);
  assert.equal(s.desc.filter(d => d.addr !== null).length, 7);
  assert.equal(owner(s, 0), 'device');
  assert.equal(owner(s, 7), 'empty');
});

test('m14 nic: a packet is DMAed, DD set, head advanced, IRQ raised', () => {
  const s = last(buildNicTrace([{ kind: 'pkt', payload: 'hi' }], { size: 4, refill: true })).s;
  assert.equal(s.desc[0].status & DESC_DD, DESC_DD);
  assert.equal(s.desc[0].len, 2);
  assert.deepEqual(s.buf[s.desc[0].addr!], [0x68, 0x69]);
  assert.equal(s.regs.RDH, 1);
  assert.equal(s.regs.ICR & ICR_RXT0, ICR_RXT0);
  assert.equal(s.irq, true);
  assert.equal(owner(s, 0), 'done');
});

test('m14 nic: servicing delivers, refills and bumps the tail', () => {
  const s = last(buildNicTrace([{ kind: 'pkt', payload: 'a' }, { kind: 'pkt', payload: 'b' }, { kind: 'service' }], { size: 4, refill: true })).s;
  assert.deepEqual(s.delivered, ['a', 'b']);
  assert.equal(s.ntc, 2);
  assert.equal(s.regs.RDT, 1);       // slots 3 and 0 refilled, one gap kept at 1
  assert.equal(s.regs.ICR, 0);
  assert.equal(s.irq, false);
  assert.equal(s.regs.IMS, ICR_RXT0);
});

test('m14 nic: without refill the ring starves and drops', () => {
  const ev = [] as { kind: 'pkt' | 'service'; payload: string }[];
  for (let k = 0; k < 4; k++) ev.push({ kind: 'pkt', payload: 'x' });
  const s = last(buildNicTrace(ev as never, { size: 4, refill: false })).s;
  assert.equal(s.regs.MPC, 1);       // 3 buffers posted, 4th packet dropped
  assert.equal(s.regs.RDH, s.regs.RDT);
});

test('m14 pci: decodes the captured virtio-net header', () => {
  const h = decodeHeader(CAPTURED_CONFIG);
  assert.equal(h[0].value, 0x1af4);
  assert.equal(h[1].value, 0x1041);
  assert.deepEqual(commandBits(h[2].value), ['I/O space', 'memory space', 'bus master', 'SERR#', 'INTx disable']);
  assert.equal(h.find(f => f.name === 'Class code')!.value, 0x020000);
  const bars = decodeBars(CAPTURED_CONFIG);
  assert.equal(bars[0].kind, 'unused');
  assert.equal(bars[1].kind, 'mem32');
  assert.equal(bars[1].address, 0xfe880000n);
  assert.equal(bars[4].kind, 'mem64');
  assert.equal(bars[4].prefetch, true);
  assert.equal(bars[4].address, 0x386800000000n);
  assert.equal(bars[5].kind, 'mem64-upper');
  assert.equal(CAPTURED_SIZES[1], 0x1000);
});

test('m14 pci: BAR sizing arithmetic', () => {
  assert.equal(sizeFromMask(0xfffff000, 0xf), 0x1000);
  assert.equal(sizeFromMask(0xffffc00c, 0xf), 0x4000);
  assert.equal(sizeFromMask(0xffffffe1, 0x3), 0x20);
  const st = sizingSteps('mem32', 0x1000, 0xfe880000);
  assert.equal(st[2].readBack, '0xfffff000');
  const st64 = sizingSteps('mem64', 0x4000, 0x0000000c, true);
  assert.equal(st64[2].readBack, '0xffffc00c');
  assert.equal(st64[3].readBack, '0xffffffff');
});

test('m14 bind: match, defer and remove', () => {
  assert.equal(matchDriver(DEVICES[0].id)!.name, 'virtio-pci');
  assert.equal(matchDriver(DEVICES[3].id), undefined);
  assert.equal(modalias(DEVICES[0].id), 'pci:v00001AF4d00001041sv*sd*bc*sc*i*');
  assert.equal(last(bindTrace(DEVICES[0], 'ok', false)).bound, 'virtio-pci');
  assert.ok(bindTrace(DEVICES[0], 'defer', false).some(s => s.stage === 'retry'));
  assert.equal(last(bindTrace(DEVICES[0], 'ok', true)).stage, 'unbound');
  assert.equal(last(bindTrace(DEVICES[0], 'enodev', false)).bound, null);
  assert.equal(last(bindTrace(DEVICES[3], 'ok', false)).stage, 'match');
});

test('m14 iommu: translate, permission fault, unmapped fault, IOTLB', () => {
  assert.deepEqual(splitIova(0xfffff123), { l1: 0x3ff, l2: 0x3ff, off: 0x123 });
  const a = translate(0xfffff123, 'write', true, []);
  assert.equal(a.pa, 0x12345123);
  assert.equal(a.tlbHit, false);
  const b = translate(0xfffff010, 'write', true, a.tlb);
  assert.equal(b.tlbHit, true);
  assert.equal(translate(0xfffff000, 'read', true, []).fault, 'permission');
  assert.equal(translate(0x00400000, 'read', true, []).fault, 'not mapped');
  assert.equal(translate(0x00400000, 'read', false, []).pa, 0x00400000);
});

test('m14 serial: I2C, SPI and UART framing', () => {
  const i = i2cWrite(0x50, 0x10, 0xa5);
  assert.equal(i.slots.length, 1 + 27 + 1);
  assert.deepEqual(i.slots.slice(1, 9).map(s => s.lv.SDA[0]), [1, 0, 1, 0, 0, 0, 0, 0]);   // 0xa0
  const s = spiXfer(0x9f, 0x3c);
  assert.deepEqual(s.slots.slice(1, 9).map(x => x.lv.MOSI[0]), [1, 0, 0, 1, 1, 1, 1, 1]);
  assert.deepEqual(s.slots.slice(1, 9).map(x => x.lv.MISO[0]), [0, 0, 1, 1, 1, 1, 0, 0]);
  const u = uartChar(0x41);
  assert.deepEqual(u.slots.map(x => x.lv.TX[0]), [1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1]);
});
