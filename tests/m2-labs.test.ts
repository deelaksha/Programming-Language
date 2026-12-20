import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cmos, decoder, mux } from '../lib/viz/m2logic';
import { simulate as clockSim, edges } from '../lib/viz/m2clock';
import { simulate as cacheSim, stats, fields, split, presetAddrs } from '../lib/viz/m2cache';
import { PROGRAMS, trace, schedule } from '../lib/viz/m2pipe';
import { walk, splitVA, parseVA } from '../lib/viz/m2mmu';

test('CMOS gates give the right truth tables and never float or short', () => {
  for (const a of [0, 1]) for (const b of [0, 1]) {
    assert.equal(cmos('nand', a, b).out, a && b ? 0 : 1);
    assert.equal(cmos('nor', a, b).out, a || b ? 0 : 1);
  }
  assert.equal(cmos('not', 0, 0).out, 1);
  assert.equal(cmos('not', 1, 0).out, 0);
  // NAND: series nMOS both on only for 1,1
  const r = cmos('nand', 1, 1);
  assert.deepEqual(r.transistors.filter(t => t.on).map(t => t.id), ['N1', 'N2']);
});

test('decoder is one-hot and mux selects the addressed input', () => {
  for (let v = 0; v < 4; v++) {
    const y = decoder(v >> 1, v & 1);
    assert.equal(y.reduce((s, x) => s + x, 0), 1);
    assert.equal(y[v], 1);
  }
  assert.deepEqual(decoder(1, 1, 0), [0, 0, 0, 0]);
  const d = [0, 1, 1, 0];
  for (let s = 0; s < 4; s++) assert.equal(mux(d, s >> 1, s & 1).out, d[s]);
});

test('flip-flop captures only on rising edges; latch is transparent while high', () => {
  assert.deepEqual(edges(16, 2), [2, 6, 10, 14]);
  const d = [0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0];
  const s = clockSim(d, { half: 2, setup: 0, hold: 0 });
  assert.equal(s[2].ff, 1);          // captured d[1] = 1 at edge 2
  assert.equal(s[5].ff, 1);          // holds while D falls
  assert.equal(s[6].ff, 0);          // edge 6 captures d[5] = 0
  assert.equal(s[3].latch, 1);
  assert.equal(s[12].latch, 1);
  // D changes exactly at the edge (d[13] != d[12]? no: use a change at slot 6)
  const d2 = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
  const v = clockSim(d2, { half: 2, setup: 1, hold: 1 });
  assert.equal(v[6].violation, true);
  assert.equal(v[6].ff, 'X');
  assert.equal(v[10].ff, 1);         // next edge is clean again
  const ok = clockSim(d2, { half: 2, setup: 0, hold: 0 });
  assert.equal(ok[6].violation, false);
});

test('cache: tag/index/offset split and hit counts', () => {
  const cfg = { lineSize: 16, sets: 8, ways: 1 };
  assert.deepEqual(split(cfg), { offsetBits: 4, indexBits: 3, tagBits: 9 });
  assert.deepEqual(fields(cfg, 0x1234), { offset: 4, index: 3, tag: 0x24 });
  // sequential ints: one miss per 16-byte line (4 ints)
  const seq = stats(cacheSim(cfg, presetAddrs('sequential', cfg)));
  assert.deepEqual([seq.hits, seq.misses], [12, 4]);
  // conflict pattern ping-pongs in a direct-mapped cache …
  const c1 = cacheSim(cfg, presetAddrs('conflict', cfg));
  assert.equal(stats(c1).hits, 0);
  assert.ok(c1.slice(2).every(a => a.kind === 'conflict' || a.kind === 'compulsory'));
  // … and the same pattern hits in a 2-way cache with the same total size
  const cfg2 = { lineSize: 16, sets: 4, ways: 2 };
  const c2 = stats(cacheSim(cfg2, presetAddrs('conflict', cfg2)));
  assert.equal(c2.misses, 4);
  // LRU eviction
  const lru = cacheSim({ lineSize: 16, sets: 1, ways: 2 }, [0x00, 0x10, 0x00, 0x20, 0x10]);
  assert.equal(lru[3].evicted, 1);     // 0x10's tag was least recently used
  assert.equal(lru[4].hit, false);
});

test('pipeline: ideal, RAW, load-use and branch timing', () => {
  const run = (p: string, o: Partial<Parameters<typeof schedule>[1]> = {}, n = 4) =>
    schedule(trace(PROGRAMS[p].code, n), { pipelined: true, forwarding: true, predictor: '2bit', ...o });
  assert.equal(run('independent').cycles, 5 + 4);
  assert.equal(run('independent', { pipelined: false }).cycles, 25);
  assert.equal(run('chain').stalls, 0);                         // forwarding removes ALU-ALU stalls
  assert.equal(run('chain', { forwarding: false }).stalls, 6);  // 2 stalls per dependent add
  assert.equal(run('loaduse').stalls, 1);                       // the load-use bubble
  const dyn = trace(PROGRAMS.loop.code, 4);
  assert.equal(dyn.length, 2 + 4 * 2 + 1);
  assert.deepEqual(dyn.filter(d => d.taken !== undefined).map(d => d.taken), [true, true, true, false]);
  assert.equal(run('loop', { predictor: 'static' }).mispredicts, 3);
  assert.equal(run('loop', { predictor: '2bit' }).mispredicts, 2);   // first taken (counter 1) and the exit
  const s = run('loop', { predictor: 'static' });
  assert.equal(s.rows.filter(r => r.wrongPath).length, 6);
});

test('MMU: address split, walk, faults', () => {
  const { idx, offset } = splitVA(0x7ffd5c3a1e20);
  assert.deepEqual(idx, [255, 501, 225, 417]);
  assert.equal(offset, 0xe20);
  assert.deepEqual(parseVA('0xffffffff81000040'), { va48: 0xffff81000040, canonical: true });
  assert.equal(parseVA('0x0000800000000000')!.canonical, false);
  const ok = walk('0x7ffd5c3a1e20', 'read', 'user', false);
  assert.equal(ok.pa, 0x3f00e * 4096 + 0xe20);
  assert.equal(ok.steps.filter(s => s.kind === 'level').length, 4);
  const warm = walk('0x7ffd5c3a1e20', 'read', 'user', true);
  assert.equal(warm.steps.filter(s => s.kind === 'level').length, 0);
  assert.equal(walk('0x0', 'read', 'user', false).fault, '#PF (not present)');
  assert.equal(walk('0x555555554139', 'write', 'user', false).fault, '#PF (protection)');
  assert.equal(walk('0x555555558010', 'exec', 'user', false).fault, '#PF (protection)');
  assert.equal(walk('0xffffffff81000040', 'read', 'user', false).fault, '#PF (protection)');
  assert.equal(walk('0xffffffff81000040', 'read', 'kernel', false).pa, 0x01000 * 4096 + 0x40);
  assert.equal(walk('0x0000800000000000', 'read', 'user', false).fault, '#GP');
});
