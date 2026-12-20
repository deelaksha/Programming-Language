import { test } from 'node:test';
import assert from 'node:assert/strict';
import { breakdown } from '../lib/expr-steps';
import { runC } from '../lib/cinterp/interp';

const V = (o: Record<string, number>) => new Map(Object.entries(o));

test('the spec example: result = (a + b) * (c - d);', () => {
  const b = breakdown('result = (a + b) * (c - d);', V({ a: 2, b: 3, c: 10, d: 4 }))!;
  assert.equal(b.result, 30);
  assert.deepEqual(b.steps.map(s => s.text), ['Read a', 'Read b', 'Compute 2 + 3', 'Read c', 'Read d', 'Compute 10 - 4', 'Compute 5 * 6', 'Store 30 in result']);
  assert.ok(b.notes.some(n => /does not specify which operand/.test(n)));
});

test('precedence, truncation, remainder and overflow', () => {
  assert.equal(breakdown('int x = a + b * c;', V({ a: 1, b: 2, c: 3 }))!.result, 7);
  assert.equal(breakdown('q = a / b;', V({ a: -7, b: 2 }))!.result, -3);
  assert.equal(breakdown('r = a % b;', V({ a: -7, b: 2 }))!.result, -1);
  assert.ok(breakdown('q = a / b;', V({ a: 7, b: 2 }))!.notes.some(n => /truncates/.test(n)));
  assert.ok(breakdown('m = a * b;', V({ a: 70000, b: 70000 }))!.notes.some(n => /overflow/.test(n)));
});

test('declines what it cannot explain exactly', () => {
  assert.equal(breakdown('x = f(a) + 1;', V({ a: 1 })), null, 'function call');
  assert.equal(breakdown('x = a + b;', V({ a: 1 })), null, 'unknown value');
  assert.equal(breakdown('x = a / b;', V({ a: 1, b: 0 })), null, 'division by zero');
  assert.equal(breakdown('x = 5;', V({})), null, 'nothing to break down');
  assert.equal(breakdown('x = arr[i] + 1;', V({ i: 0 })), null, 'subscript');
});

test('agrees with the simulator on what is stored', () => {
  const src = `int main(void) {
    int a = 7, b = 3, c = 10, d = 4;
    int r = (a + b) * (c - d) / 7 % 5 - -a;
    return r;
}
`;
  const s = runC(src);
  assert.ok(s.ok);
  const last = [...s.snapshots].reverse().find(x => x.frames.at(-1)?.vars.some(v => v.name === "r" && v.initialized))!;
  const r = Number(last.frames.at(-1)!.vars.find(v => v.name === 'r')!.display);
  assert.equal(breakdown('int r = (a + b) * (c - d) / 7 % 5 - -a;', V({ a: 7, b: 3, c: 10, d: 4 }))!.result, r);
});
