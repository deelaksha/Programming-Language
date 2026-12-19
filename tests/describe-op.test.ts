import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeOp } from '../lib/describe-op';

test('arithmetic on a variable', () => {
  assert.equal(describeOp('    n = n + 5;'), 'Addition by 5');
  assert.equal(describeOp('sum += i;'), 'Addition by i');
  assert.equal(describeOp('x = x * 2;  // double it'), 'Multiplication by 2');
  assert.equal(describeOp('flags |= 1u << 3;'), 'Bitwise OR with 1u << 3');
  assert.equal(describeOp('v >>= 1;'), 'Right shift by 1');
  assert.equal(describeOp('i++;'), 'Increment by 1');
  assert.equal(describeOp('--count;'), 'Decrement by 1');
  assert.equal(describeOp('a[i] = a[i] - 1;'), 'Subtraction by 1');
  assert.equal(describeOp('p->n %= 3;'), 'Remainder of division by 3');
});
test('x = y + 5 is an assignment, not an in-place addition', () => {
  assert.equal(describeOp('x = y + 5;'), 'Assignment to x');
});
test('declarations, control flow, calls', () => {
  assert.equal(describeOp('int n = 10;'), 'Declaration of n with an initial value');
  assert.equal(describeOp('static int count;'), 'Declaration of count (no initializer)');
  assert.equal(describeOp('char buf[16];'), 'Declaration of array buf (no initializer)');
  assert.equal(describeOp('int *p = malloc(4 * sizeof *p);'), 'Declaration of p, initialized with a heap allocation');
  assert.equal(describeOp('for (int i = 0; i < 3; i++) {'), 'Loop: evaluate the loop condition');
  assert.equal(describeOp('if (x > 3) {'), 'Condition check');
  assert.equal(describeOp('return a + b;'), 'Return a + b to the caller');
  assert.equal(describeOp('printf("%d\\n", x);'), 'Output: write to the standard output');
  assert.equal(describeOp('free(p);'), 'Free a heap allocation');
  assert.equal(describeOp('swap(&a, &b);'), 'Call to swap()');
  assert.equal(describeOp('}'), 'End of block');
  assert.equal(describeOp(''), null);
});
