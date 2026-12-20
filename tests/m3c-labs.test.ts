import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeLiteral, intCandidates } from '../lib/viz/m3c-literal';

// Expected values were checked against gcc 13.3 (-std=c17, x86-64 Linux) with _Generic and sizeof.
test('m3c literal: integer constant types', () => {
  const t = (s: string) => decodeLiteral(s).type;
  assert.equal(t('2147483647'), 'int');
  assert.equal(t('2147483648'), 'long');
  assert.equal(t('0x7FFFFFFF'), 'int');
  assert.equal(t('0x80000000'), 'unsigned int');
  assert.equal(t('0xFFFFFFFFFFFFFFFF'), 'unsigned long');
  assert.equal(t('10u'), 'unsigned int');
  assert.equal(t('10ll'), 'long long');
  assert.equal(t('10UL'), 'unsigned long');
  assert.equal(t('9223372036854775807'), 'long');
  assert.deepEqual(intCandidates('', true), ['int', 'long', 'long long']);
});

test('m3c literal: integer values, bytes and errors', () => {
  const d = decodeLiteral('017');
  assert.equal(d.value, '15');
  assert.deepEqual(d.bytes, [15, 0, 0, 0]);
  assert.deepEqual(decodeLiteral('0x1234').bytes, [0x34, 0x12, 0, 0]);
  assert.match(decodeLiteral('09').error!, /invalid digit "9" in octal constant/);
  const big = decodeLiteral('18446744073709551615');
  assert.equal(big.type, '__int128');
  assert.equal(big.size, 16);
  assert.ok(big.warnings.includes('integer constant is so large that it is unsigned'));
  assert.match(decodeLiteral('18446744073709551616').error!, /too large/);
  assert.equal(decodeLiteral('0b101').value, '5');
  assert.ok(decodeLiteral('0b101').warnings.length === 1);
  assert.ok(decodeLiteral('10q').error);
});

test('m3c literal: character constants', () => {
  const a = decodeLiteral("'A'");
  assert.equal(a.type, 'int');
  assert.equal(a.size, 4);
  assert.equal(a.value, '65');
  assert.equal(decodeLiteral("'\\xff'").value, '-1');
  assert.equal(decodeLiteral("'\\377'").value, '-1');
  assert.deepEqual(decodeLiteral("'\\xff'").bytes, [255, 255, 255, 255]);
  const ab = decodeLiteral("'ab'");
  assert.equal(ab.value, '24930');
  assert.deepEqual(ab.warnings, ['multi-character character constant']);
  assert.equal(decodeLiteral("'\\''").value, '39');
  assert.equal(decodeLiteral("'\\\\'").value, '92');
  assert.ok(decodeLiteral("''").error);
  assert.ok(decodeLiteral("'\\'").error);
});

test('m3c literal: strings, escapes and concatenation', () => {
  const s = decodeLiteral('"A\\x42\\103" "D\\n"');
  assert.deepEqual(s.bytes, [0x41, 0x42, 0x43, 0x44, 0x0a, 0]);
  assert.equal(s.type, 'char[6]');
  const bad = decodeLiteral('"\\x41BAD"');
  assert.deepEqual(bad.bytes, [0xad, 0]);
  assert.deepEqual(bad.warnings, ['hex escape sequence out of range']);
  assert.deepEqual(decodeLiteral('"\\x41" "BAD"').bytes, [0x41, 0x42, 0x41, 0x44, 0]);
  assert.deepEqual(decodeLiteral('"\\0123"').bytes, [10, 0x33, 0]);
  assert.deepEqual(decodeLiteral('"\\777"').bytes, [0xff, 0]);
  assert.deepEqual(decodeLiteral('"\\q"').bytes, [0x71, 0]);
  assert.deepEqual(decodeLiteral('"\\e"').bytes, [27, 0]);
  assert.deepEqual(decodeLiteral('"é"').bytes, [0xc3, 0xa9, 0]);
  assert.deepEqual(decodeLiteral('"a\\0b"').bytes, [0x61, 0, 0x62, 0]);
  assert.deepEqual(decodeLiteral('""').bytes, [0]);
  assert.ok(decodeLiteral('"abc').error);
  assert.ok(decodeLiteral('"\\x"').error);
  // every byte comes from exactly one piece
  const flat = s.pieces.flatMap(p => p.bytes);
  assert.deepEqual(flat, s.bytes);
});
