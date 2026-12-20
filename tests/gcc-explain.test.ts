// Each case compiles a real broken program with the local gcc, so the rules match gcc's actual wording.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { explainGcc } from '../lib/gcc-explain';

const dir = mkdtempSync(join(tmpdir(), 'b2h-gcc-'));
function gcc(src: string, lang: string): string {
  const f = join(dir, 'prog.c'); writeFileSync(f, src);
  const r = spawnSync('gcc', ['-std=c17', '-Wall', '-o', join(dir, 'prog'), f], { encoding: 'utf8', env: { ...process.env, LANG: lang, LC_ALL: lang } });
  return r.stderr;
}
const CASES: [string, string, RegExp][] = [
  ['undeclared', 'int main(void) { return x; }\n', /`x` is used here but was never declared/],
  ['missing semicolon', 'int main(void) {\n    int a = 1\n    return a;\n}\n', /missing its semicolon/],
  ['unclosed brace', 'int main(void) {\n    return 0;\n', /a `\{` has no matching `\}`/],
  ['lvalue', 'int main(void) { int a = 1; if (1 = a) return 1; return 0; }\n', /Only something that names memory/],
  ['too few args', 'int f(int a, int b) { return a + b; }\nint main(void) { return f(1); }\n', /`f` is called with too few arguments/],
  ['. on pointer', 'struct s { int v; };\nint main(void) { struct s x = {1}; struct s *p = &x; return p.v; }\n', /reached with `->`/],
  ['undefined reference', 'int g(void);\nint main(void) { return g(); }\n', /no definition of it/],
  ['implicit declaration (an error in C17 with gcc ≥ 14, a warning before)', 'int main(void) { return h(); }\n', /./],
];
for (const lang of ['C', 'C.UTF-8']) {
  for (const [what, src, re] of CASES) {
    test(`${what} (${lang})`, () => {
      const out = gcc(src, lang);
      const e = explainGcc(out);
      if (/implicit/.test(what) && !/error/.test(out.split('\n').find(l => /implicit/.test(l)) ?? '')) return; // only a warning on this gcc
      assert.ok(e, `no explanation for:\n${out}`);
      assert.match(e!, re);
    });
  }
}
test('unknown errors get no invented explanation', () => {
  assert.equal(explainGcc('prog.c:1:1: error: something gcc has never said\n'), null);
});
