// Memory explorer invariants: address order, inclusive ranges, and the same for real gdb traces.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { runC } from '../lib/cinterp/interp';
import { realToSnapshots } from '../lib/real/adapt';
import { memoryRegions } from '../components/stepper/MemoryView';
import { frameRange } from '../components/stepper/CallStackView';
import type { Snapshot } from '../lib/cinterp/types';

function assertSorted(s: Snapshot, where: string) {
  const regions = memoryRegions(s);
  let lastStart = -Infinity;
  for (const [id, , vars] of regions) {
    for (let i = 1; i < vars.length; i++) assert.ok(vars[i].addr >= vars[i - 1].addr, `${where}: ${id} not ascending at ${vars[i].name}`);
    assert.ok(vars[0].addr >= lastStart, `${where}: region ${id} out of order`);
    lastStart = vars[0].addr;
  }
}

test('frame range covers the last byte of the highest object, inclusive', () => {
  assert.deepEqual(frameRange([{ addr: 0x1000, size: 8 }]), [0x1000, 0x1007], 'one 8-byte object');
  assert.deepEqual(frameRange([{ addr: 0x1010, size: 4 }, { addr: 0x1000, size: 8 }]), [0x1000, 0x1013]);
  assert.deepEqual(frameRange([{ addr: 0x2000, size: 1 }]), [0x2000, 0x2000]);
});

test('simulated snapshots: regions and objects are lowest address first', () => {
  const src = `#include <stdio.h>
int g = 3;
static int z;
int sq(int x) { int y = x * x; return y; }
int main(void) {
    int a = 1; long b = 2; char c = 'c'; int arr[3] = {1, 2, 3}; int *p = &a;
    a = sq(arr[1]) + g + z;
    printf("%d %ld %c %d\\n", a, b, c, *p);
    return 0;
}
`;
  const r = runC(src);
  assert.ok(r.ok, JSON.stringify(r.compileError));
  for (const [i, s] of r.snapshots.entries()) assertSorted(s, `step ${i}`);
});

test('real recorded traces: regions and objects are lowest address first', () => {
  const dir = new URL('../public/recorded/', import.meta.url);
  const files = readdirSync(dir).filter(f => f.endsWith('.json.gz')).slice(0, 25);
  for (const f of files) {
    const rec = JSON.parse(gunzipSync(readFileSync(new URL(f, dir))).toString());
    const snaps = realToSnapshots(rec.result);
    for (const s of snaps) assertSorted(s, f);
  }
});
