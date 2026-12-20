import { test } from 'node:test';
import assert from 'node:assert/strict';
import { explainToken, tokenize, type Ctx } from '../lib/c-tokens';

const title = (line: string, which: number, ctx: Ctx = {}) => { const t = tokenize(line); return explainToken(t, which, ctx).title; };
const nth = (line: string, text: string, k = 0) => { let n = -1; return tokenize(line).findIndex(t => t.text === text && ++n === k); };
const at = (line: string, text: string, k = 0, ctx: Ctx = {}) => title(line, nth(line, text, k), ctx);

test('the spec example: int *ptr = &number;', () => {
  const L = 'int *ptr = &number;';
  assert.equal(at(L, 'int'), 'int');
  assert.equal(at(L, '*'), '* (pointer declarator)');
  assert.match(explainToken(tokenize(L), nth(L, 'ptr')).text, /declares a new variable named ptr/);
  assert.equal(at(L, '='), '= (initialization)');
  assert.equal(at(L, '&'), '& (address-of)');
  assert.match(explainToken(tokenize(L), nth(L, ';')).text, /Ends the declaration/);
});

test('* means three different things', () => {
  const L = '*p = *p * 2;';
  assert.equal(at(L, '*', 0), '* (dereference)');
  assert.equal(at(L, '*', 1), '* (dereference)');
  assert.equal(at(L, '*', 2), '* (multiplication)');
  assert.equal(at('int x = *q;', '*'), '* (dereference)');
  assert.equal(at('int y = a * b;', '*'), '* (multiplication)');
  assert.equal(at('return n * fact(n - 1);', '*'), '* (multiplication)');
  assert.equal(at('char **argv;', '*', 1), '* (pointer declarator)');
  assert.equal(at('const int *cp = 0;', '*'), '* (pointer declarator)');
});

test('& and = and - by context', () => {
  assert.equal(at('int low = n & 0xff;', '&'), '& (bitwise AND)');
  assert.equal(at('scanf("%d", &x);', '&'), '& (address-of)');
  assert.equal(at('if (a && b) x = 1;', '&&'), '&& (logical AND)');
  assert.equal(at('total = a + b;', '='), '= (assignment)');
  assert.equal(at('for (int i = 0; i < 5; i++) {', '='), '= (initialization)');
  assert.equal(at('int a = 1, b = 2;', '=', 1), '= (initialization)');
  assert.equal(at('x = -y;', '-'), '- (negation)');
  assert.equal(at('x = a - y;', '-'), '- (subtraction)');
  assert.equal(at('i++;', '++'), '++ (postfix)');
  assert.equal(at('++i;', '++'), '++ (prefix)');
});

test('identifiers use the current execution state, labelled real or illustrative', () => {
  const ctx: Ctx = { lookup: n => (n === 'number' ? { type: 'int', addr: 0x7ffc10, display: '42', kind: 'local' } : undefined) };
  const e = explainToken(tokenize('int *ptr = &number;'), 4, ctx);
  assert.match(e.text, /address of number/);
  assert.match(e.text, /0x7ffc10 \(illustrative address\)/);
  assert.match(e.text, /value now 42/);
  assert.match(explainToken(tokenize('printf("%d\\n", x);'), 0).text, /buffer/);
  assert.equal(at('int add(int a, int b) {', 'add'), 'add()');
  assert.match(explainToken(tokenize('int add(int a, int b) {'), 1).text, /declares or defines/);
  assert.match(explainToken(tokenize('s = add(1, 2);'), 2).text, /Call of the function add/);
});

test('constants and literals', () => {
  assert.match(explainToken(tokenize('x = 0x1f;'), 2).text, /= 31 in decimal/);
  assert.match(explainToken(tokenize('x = 017;'), 2).text, /= 15 in decimal/);
  assert.match(explainToken(tokenize('char *s = "hi";'), 4).text, /terminating 0 byte/);
  assert.equal(explainToken(tokenize('#include <stdio.h>'), 0).title, 'Preprocessor directive');
});
