// Checks one parts file the way the test suite will check it once it is published, without publishing it.
//   npx tsx scripts/check-parts.ts content/parts/<parent>.draft.ts
// Checks: ids <parent>.1…n in order, structure, 3–5 quiz questions with 4 options and a valid answer, three
// worked examples, prerequisites that exist and come earlier, the program (strict gcc: no diagnostics; simulated
// programs: the simulator runs it and prints exactly what gcc prints), and the debug program (parses in the simulator).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, basename, dirname } from 'node:path';
import { runC } from '../lib/cinterp/interp';
import { allLessons, lessonById } from '../content/curriculum';
import type { Lesson } from '../lib/lesson-types';

const file = process.argv[2];
if (!file) { console.error('usage: npx tsx scripts/check-parts.ts content/parts/<parent>.draft.ts'); process.exit(2); }
const parent = basename(file).replace(/(\.draft)?\.ts$/, '');

function gcc(code: string, flags: string[], stdin = '') {
  const dir = mkdtempSync(join(tmpdir(), 'b2h-chk-'));
  try {
    writeFileSync(join(dir, 'p.c'), code);
    const c = spawnSync('gcc', [...flags, '-o', join(dir, 'p'), join(dir, 'p.c')], { encoding: 'utf8' });
    if (c.status !== 0) return { ok: false, diag: c.stderr, out: '' };
    const r = spawnSync(join(dir, 'p'), { timeout: 5000, input: stdin, encoding: 'utf8' });
    return { ok: true, diag: c.stderr, out: r.stdout ?? '', status: r.status };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

async function main() {
  const mod = await import(resolve(file));
  const parts = Object.values(mod).find(Array.isArray) as Lesson[] | undefined;
  if (!parts?.length) throw new Error('the file must export const <name>: Lesson[]');
  const p = lessonById(parent);
  const errs: string[] = [];
  const bad = (id: string, m: string) => errs.push(`${id}: ${m}`);
  if (!p) bad(parent, 'no lesson with this id: the file name must be the parent lesson id');
  // the curriculum, plus parts files other agents have published since content/parts/index.ts was generated
  const order = allLessons().map(l => l.id);
  const dir = dirname(resolve(file));
  for (const f of readdirSync(dir).filter(f => f.endsWith('.ts') && f !== 'index.ts' && !f.endsWith('.draft.ts'))) {
    const pid = f.replace(/\.ts$/, '');
    if (pid === parent || order.some(id => id.startsWith(pid + '.'))) continue;
    const other = Object.values(await import(join(dir, f))).find(Array.isArray) as Lesson[] | undefined;
    const at = order.indexOf(pid);
    if (other && at >= 0) order.splice(at + 1, 0, ...other.map(l => l.id));
  }
  const known = new Set(order);
  // "earlier" = before the parent in the curriculum, or an earlier part of this file
  const parentAt = order.indexOf(parent);
  parts.forEach((l, i) => {
    const id = l.id;
    if (id !== `${parent}.${i + 1}`) bad(id, `expected id ${parent}.${i + 1}`);
    if (p && l.module !== p.module) bad(id, `module ${l.module}, but the parent is in module ${p.module}`);
    if (l.status !== 'ready') bad(id, 'status must be ready');
    if (!l.intro.length || !l.internals.length || !l.quiz.length) bad(id, 'missing intro, internals or quiz');
    if (l.experiments.filter(e => /^Example [123]\b/.test(e)).length !== 3) bad(id, 'experiments need exactly three "Example 1/2/3: …" worked examples');
    if (!l.lab && !l.program) bad(id, 'needs a lab or a program');
    if (!l.practical.accept.length) bad(id, 'practical.accept is empty');
    if (l.quiz.length < 3 || l.quiz.length > 5) bad(id, `${l.quiz.length} quiz questions (need 3–5)`);
    l.quiz.forEach((q, k) => {
      if (q.options.length !== 4) bad(id, `quiz ${k + 1} has ${q.options.length} options (need 4)`);
      if (!(q.answer >= 0 && q.answer < q.options.length)) bad(id, `quiz ${k + 1} answer index out of range`);
      if (new Set(q.options).size !== q.options.length) bad(id, `quiz ${k + 1} has duplicate options`);
    });
    for (const pr of l.prerequisites) {
      const earlierPart = parts.slice(0, i).some(x => x.id === pr);
      if (!earlierPart && !known.has(pr)) bad(id, `unknown prerequisite ${pr}`);
      else if (!earlierPart && pr !== parent && order.indexOf(pr) > parentAt) bad(id, `prerequisite ${pr} comes after ${parent} in the curriculum`);
    }
    for (const r of l.revisitedIn ?? []) if (!known.has(r) && !parts.some(x => x.id === r)) bad(id, `unknown revisitedIn ${r}`);
    if (l.debug.realOnly) bad(id, 'debug.realOnly is not allowed in parts (it needs a shared test expectation): use a simulated debug program or none');
    if (l.debug.code) {
      const r = runC(l.debug.code);
      // a "find the compile error" exercise says "does not compile" in its brief, and then must not compile
      if (/does not compile/i.test(l.debug.brief)) { if (!r.compileError) bad(id, 'debug brief says it does not compile, but the simulator compiles it'); }
      else if (r.compileError) bad(id, `debug program does not parse in the simulator: ${JSON.stringify(r.compileError)} (if the error is the point, say "does not compile" in the brief)`);
    }
    const code = l.program?.code;
    if (code && /\bmain\s*\(/.test(code)) {
      const strict = gcc(code, ['-std=c17', '-Wall', '-Wextra', '-Wpedantic', '-Wformat=2'], l.program!.stdin ?? '');
      const diags = strict.diag.split('\n').filter(x => / (warning|error): /.test(x));
      if (!strict.ok) bad(id, `program does not compile:\n${strict.diag}`);
      else if (diags.length) bad(id, `program has compiler diagnostics (none allowed):\n${diags.join('\n')}`);
      else if (strict.status !== 0) bad(id, `program exits with status ${strict.status}`);
      else if (!strict.out.length) bad(id, 'program prints nothing');
      if (!l.program!.realOnly) {
        const stdin = l.program!.stdin ?? '';
        const r = runC(code, { stdin });
        if (r.compileError) bad(id, `simulator cannot run the program: ${JSON.stringify(r.compileError)} (make it simpler, or set realOnly: true)`);
        else if (r.snapshots.at(-1)?.error) bad(id, `simulator error: ${r.snapshots.at(-1)!.error}`);
        else if (!code.includes('%p') && strict.ok && r.output !== gcc(code, ['-std=gnu17', '-w', '-O0'], stdin).out) bad(id, `simulator output differs from gcc:\n--- simulator\n${r.output}\n--- gcc\n${strict.out}`);
        const warn = r.snapshots.flatMap(s => s.warnings ?? [])[0];
        if (warn) bad(id, `simulator warning: ${warn}`);
      }
    }
  });
  if (errs.length) { console.log(`${errs.length} problem(s):\n` + errs.join('\n')); process.exit(1); }
  console.log(`${parts.length} parts of ${parent}: all checks pass${parts.some(l => l.program?.realOnly) ? ' (real-gcc programs: the parent session records them)' : ''}`);
}
main().catch(e => { console.error(e); process.exit(1); });
