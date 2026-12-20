import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../lib/binary';

test('signed/unsigned interpretation', () => {
  assert.equal(B.toSigned(0xff, 8), -1);
  assert.equal(B.toSigned(0x80, 8), -128);
  assert.equal(B.toUnsigned(-1, 8), 255);
  assert.equal(B.toUnsigned(-1, 32), 0xffffffff);
  assert.equal(B.toSigned(0x80000000, 32), -2147483648);
});
test('bits round trip', () => {
  assert.deepEqual(B.bitsOf(5, 4), [0, 1, 0, 1]);
  assert.equal(B.fromBits([1, 0, 1, 0, 0, 1, 0, 1]), 0xa5);
});
test('addition flags', () => {
  const r = B.addTrace(127, 1, 8);
  assert.equal(r.result, 128); assert.equal(r.overflowFlag, true); assert.equal(r.carryFlag, false);
  const r2 = B.addTrace(255, 1, 8);
  assert.equal(r2.result, 0); assert.equal(r2.carryFlag, true); assert.equal(r2.overflowFlag, false); assert.equal(r2.zeroFlag, true);
});
test('two\'s complement', () => {
  assert.deepEqual(B.twosComplementSteps(5, 8), { original: 5, inverted: 0xfa, result: 0xfb });
  assert.equal(B.toSigned(0xfb, 8), -5);
});
test('conversions', () => {
  assert.equal(B.parseInBase('0x3C', 16), 60);
  assert.equal(B.parseInBase('102', 2), null);
  assert.equal(B.group('10100101'), '1010 0101');
  assert.deepEqual(B.divisionTrace(6, 2).map(s => s.remainder), [0, 1, 1]);
});
test('endianness / utf8 / float', () => {
  assert.deepEqual(B.bytesOf(0x12345678, 4, 'little'), [0x78, 0x56, 0x34, 0x12]);
  assert.deepEqual(B.utf8(0x20ac), [0xe2, 0x82, 0xac]); // €
  const f = B.float32Parts(1.0); assert.equal(f.exponent, 127); assert.equal(f.mantissa, 0);
  assert.notEqual(B.float32Parts(0.1).stored, 0.1);
});
test('ethertype and VLAN decode', () => {
  assert.equal(B.decodeEtherType(0x0800).kind, 'type');
  assert.equal(B.decodeEtherType(64).kind, 'length');
  assert.deepEqual(B.decodeVlanTci(0xa064), { pcp: 5, dei: 0, vid: 100 });
});
test('gates', () => {
  assert.equal(B.gate('NAND', 1, 1), 0); assert.equal(B.gate('XNOR', 0, 0), 1);
});

import { subTrace as _sub, addTrace as _add } from '../lib/binary';
test('subTrace matches integer subtraction and x86 flags for every 8-bit pair (sampled)', () => {
  for (let a = 0; a < 256; a += 7) for (let b = 0; b < 256; b += 5) {
    const t = _sub(a, b, 8);
    assert.equal(t.result, (a - b) & 255);
    assert.equal(t.steps.reduce((acc, s) => acc | (s.diff << s.pos), 0), t.result);
    assert.equal(t.carryFlag, a < b);
    const sa = a > 127 ? a - 256 : a, sb = b > 127 ? b - 256 : b;
    assert.equal(t.overflowFlag, sa - sb > 127 || sa - sb < -128);
    const u = _add(a, b, 8);
    assert.equal(u.steps.reduce((acc, s) => acc | (s.sum << s.pos), 0), u.result);
  }
});
