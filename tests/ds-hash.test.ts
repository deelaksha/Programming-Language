import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hash31, newHash, traceHash, hashKeys, HashS, HashOp } from '../lib/ds/hash';
import { newTrie, traceTrie, TrieS, TrieOp } from '../lib/ds/trie';
import { newBitset, traceBitset, members, maskHex, newBloom, traceBloom, bloomPos, BLOOM_DEFAULT, BLOOM_FP_HINT, BloomS } from '../lib/ds/bitset';

const last = <T>(st: { s: T }[]) => st[st.length - 1].s;
const h = (s: HashS, op: HashOp) => traceHash(s, op);
const note = (s: HashS, op: HashOp) => { const st = h(s, op); return st[st.length - 1].note; };

test('hash31 matches the C reference (uint32_t h = h * 31 + c)', () => {
  // values printed by gcc-compiled C with uint32_t arithmetic
  const ref: [string, number][] = [['a', 97], ['bob', 97717], ['alice', 92903040], ['Ethernet0', 953535257], ['00:1a:2b:3c:4d:5e', 3715381962]];
  for (const [k, v] of ref) assert.equal(hash31(k), v, k);
});

for (const mode of ['chain', 'probe'] as const) {
  test(`hash ${mode}: inserted keys are found, deleted keys are not, across resizes`, () => {
    let s = newHash(mode);
    const keys = Array.from({ length: 20 }, (_, i) => `key${i}`);
    for (const k of keys) s = last(h(s, { kind: 'insert', key: k }));
    assert.ok(s.m >= (mode === 'chain' ? 32 : 64), `grew to ${s.m}`);
    assert.equal(s.n, 20);
    assert.deepEqual([...hashKeys(s)].sort(), [...keys].sort());
    for (const k of keys) assert.match(note(s, { kind: 'search', key: k }), /found/, k);
    for (const k of keys.filter((_, i) => i % 3 === 0)) s = last(h(s, { kind: 'delete', key: k }));
    for (const [i, k] of keys.entries()) {
      if (i % 3 === 0) assert.match(note(s, { kind: 'search', key: k }), /not in the table/, k);
      else assert.match(note(s, { kind: 'search', key: k }), /found/, k);
    }
    // re-insert deleted keys (probe mode reuses tombstones) and check nothing was lost
    for (const k of keys.filter((_, i) => i % 3 === 0)) s = last(h(s, { kind: 'insert', key: k }));
    assert.equal(s.n, 20);
    assert.equal(hashKeys(s).length, 20);
    for (const k of keys) assert.match(note(s, { kind: 'search', key: k }), /found/, k);
    assert.match(note(s, { kind: 'insert', key: 'key5' }), /already present/);
  });
}

test('hash: the load factor never exceeds the limit', () => {
  for (const mode of ['chain', 'probe'] as const) {
    let s = newHash(mode);
    for (let i = 0; i < 30; i++) { s = last(h(s, { kind: 'insert', key: `k${i}` })); assert.ok(s.n / s.m <= (mode === 'chain' ? 0.75 : 0.5), `${mode} ${s.n}/${s.m}`); }
  }
});

test('hash probe: a key placed past a tombstone is still found', () => {
  let s = newHash('probe', ['alice', 'eth1']);          // both hash to index 0: eth1 lands in slot 1
  s = last(h(s, { kind: 'delete', key: 'alice' }));
  assert.deepEqual(s.slots[0], { tomb: true });
  assert.match(note(s, { kind: 'search', key: 'eth1' }), /found/);
  s = last(h(s, { kind: 'insert', key: 'port1' }));      // also index 0: reuses the tombstone
  assert.deepEqual(s.slots[0], { k: 'port1' });
});

const t = (s: TrieS, op: TrieOp) => traceTrie(s, op);
test('trie: search and prefix listing', () => {
  const words = ['to', 'tea', 'ten', 'in', 'inn', 'team', 'i', 'tent'];
  let s = newTrie([]);
  for (const w of words) s = last(t(s, { kind: 'insert', word: w }));
  for (const w of words) assert.match(t(s, { kind: 'search', word: w }).at(-1)!.note, /is present/, w);
  assert.match(t(s, { kind: 'search', word: 'te' }).at(-1)!.note, /only a prefix/);
  assert.match(t(s, { kind: 'search', word: 'cat' }).at(-1)!.note, /not in the trie/);
  for (const p of ['', 't', 'te', 'ten', 'i', 'in', 'x', 'teams']) {
    const got = last(t(s, { kind: 'prefix', word: p })).found;
    assert.deepEqual([...got].sort(), words.filter(w => w.startsWith(p)).sort(), `prefix ${p}`);
  }
  // shared prefixes: no duplicate nodes
  assert.equal(s.nodes.length, 1 + new Set(words.flatMap(w => [...w].map((_, i) => w.slice(0, i + 1)))).size);
});

test('bitset: set/clear/test and set algebra', () => {
  assert.equal(maskHex(0), '0x0000000000000001');
  assert.equal(maskHex(40), '0x0000010000000000');
  assert.equal(maskHex(63), '0x8000000000000000');
  let s = newBitset([1, 3, 5, 40], [3, 4, 40, 63]);
  s = last(traceBitset(s, { kind: 'set', x: 12, which: 'A' }));
  s = last(traceBitset(s, { kind: 'clear', x: 1, which: 'A' }));
  assert.deepEqual(members(s.A), [3, 5, 12, 40]);
  assert.match(traceBitset(s, { kind: 'test', x: 12, which: 'A' }).at(-1)!.note, /is a member/);
  assert.match(traceBitset(s, { kind: 'test', x: 1, which: 'A' }).at(-1)!.note, /not a member/);
  assert.deepEqual(members(last(traceBitset(s, { kind: 'union' })).R!), [3, 4, 5, 12, 40, 63]);
  assert.deepEqual(members(last(traceBitset(s, { kind: 'intersect' })).R!), [3, 40]);
});

test('bloom: no false negatives; the hinted word is a false positive; an absent word is rejected', () => {
  let s: BloomS = newBloom();
  const extra = ['horse', 'zebra', 'owl', 'eel'];
  for (const w of extra) s = last(traceBloom(s, { kind: 'insert', key: w }));
  for (const w of [...BLOOM_DEFAULT, ...extra]) {
    for (const p of bloomPos(w)) assert.equal(s.bits[p], 1);
    assert.match(traceBloom(s, { kind: 'query', key: w }).at(-1)!.note, /POSSIBLY present/, w);
  }
  const d = newBloom();
  assert.ok(!BLOOM_DEFAULT.includes(BLOOM_FP_HINT));
  assert.match(traceBloom(d, { kind: 'query', key: BLOOM_FP_HINT }).at(-1)!.note, /FALSE POSITIVE/);
  assert.match(traceBloom(d, { kind: 'query', key: 'horse' }).at(-1)!.note, /DEFINITELY NOT/);
});
