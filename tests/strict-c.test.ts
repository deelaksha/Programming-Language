import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { allLessons } from '../content/curriculum';

// Every lesson program is compiled as strict ISO C17. A diagnostic is allowed only where the lesson
// teaches it: the program demonstrates the very pitfall the compiler warns about. Each one is listed
// here with its reason; any other diagnostic fails, so a format mismatch such as %p with int * cannot return.
const INTENDED: Record<string, [RegExp, string]> = {
  'm1-binary': [/binary constants are a C2X feature/, 'the lesson shows 0b literals and says they are C23 or a GCC extension'],
  'm1-signed': [/-Wsign-compare/, 'demonstrates -1 < 1u being false'],
  'm3-overflow': [/-Wsign-compare/, 'demonstrates the signed/unsigned comparison surprise'],
  'm3-precedence': [/-Wparentheses/, 'demonstrates that == binds tighter than &'],
  'm3-bitfields': [/-Woverflow/, 'demonstrates a value truncated to a 3-bit field'],
  'm5-arrays': [/-Wsizeof-array-argument/, 'demonstrates that an array parameter decays to a pointer'],
  'm3-vars': [/unused variable .not_set./, 'shows an uninitialized variable in the memory view; the lesson says never to read it'],
  'm3-functions': [/-Wunused-but-set-parameter/, 'demonstrates that changing a by-value parameter does not reach the caller'],
  'm4-libs': [/ISO C forbids conversion of (object|function) pointer to (function|object) pointer/, 'dlsym returns and dladdr takes void *; POSIX (not ISO C) defines these conversions, as the lesson says'],
};

test('lesson programs compile as strict C17 with no diagnostic except the documented teaching ones', () => {
  const dir = mkdtempSync(join(tmpdir(), 'b2h-strict-'));
  const unexpected: string[] = [], seen = new Set<string>();
  for (const l of allLessons()) {
    const lx = l as { id: string; status?: string; program?: { code: string } };
    const code = lx.program?.code;
    if (lx.status !== 'ready' || !code || !/\bmain\s*\(/.test(code)) continue;
    const f = join(dir, `${lx.id}.c`); writeFileSync(f, code);
    const r = spawnSync('gcc', ['-std=c17', '-Wall', '-Wextra', '-Wpedantic', '-Wformat=2', '-fsyntax-only', f], { encoding: 'utf8' });
    const diags = (r.stderr ?? '').split('\n').filter(x => / (warning|error): /.test(x)).map(x => x.replace(f + ':', ''));
    for (const d of diags) {
      const ok = INTENDED[lx.id]?.[0].test(d);
      if (ok) seen.add(lx.id); else unexpected.push(`${lx.id}: ${d}`);
    }
  }
  assert.deepEqual(unexpected, [], 'unexpected compiler diagnostics');
  assert.deepEqual(Object.keys(INTENDED).filter(id => !seen.has(id)), [], 'an intended diagnostic no longer occurs: remove it from INTENDED');
});
