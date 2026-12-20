// Lesson audit: runs every automated check on all ready lessons and writes docs/LESSON-AUDIT.md.
// A lesson is only marked as passing a column when that check actually ran and passed here.
//   npx tsx scripts/audit.ts [--browser path/to/sweep-results.json]
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { runC } from '../lib/cinterp/interp';
import { readyLessons } from '../content/curriculum';
import { gccStrict } from '../tests/gcc';
import { DEBUG_EXPECT } from '../tests/debug-expect';
import type { Lesson } from '../lib/lesson-types';

type Mark = 'pass' | 'fail' | 'n/a' | 'not run';
interface Row { id: string; module: number; title: string; structure: Mark; execution: Mark; execNote: string; debug: Mark; quiz: Mark; practical: Mark; nav: Mark; browser: Mark; label: string; defects: string[] }

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const browserFile = arg('--browser');
const browser: { at: string; results: { width: number; id: string; stages: number; lab: boolean; loading: boolean; unknown: boolean; stepped: boolean | string | null; ov: number; wide: string[]; errors: string[] }[] } | null =
  browserFile && existsSync(browserFile) ? JSON.parse(readFileSync(browserFile, 'utf8')) : null;
const hasGcc = spawnSync('gcc', ['--version']).status === 0;
const ready = readyLessons();
const order = new Map(ready.map((l, i) => [l.id, i]));
const recIndex: Record<string, string> = existsSync('public/recorded/index.json') ? JSON.parse(readFileSync('public/recorded/index.json', 'utf8')) : {};
const hash = (code: string, stdin = '') => createHash('sha256').update(code).update('\0').update(stdin).digest('hex').slice(0, 16);

// gcc warnings that a lesson's program triggers on purpose, with the reason
const INTENDED_WARNINGS: Record<string, [RegExp, string]> = {
  'm3-bitfields': [/-Woverflow/, 'the program stores 9 in a 3-bit field to show truncation; gcc\'s warning is part of the lesson'],
};

function gccRunOut(code: string) { const r = gccStrict(code); return r.ok ? r.out : null; }

function audit(l: Lesson): Row {
  const d: string[] = [];
  const row: Row = { id: l.id, module: l.module, title: l.title, structure: 'pass', execution: 'n/a', execNote: '', debug: 'n/a', quiz: 'pass', practical: 'pass', nav: 'pass', browser: 'not run', label: '', defects: d };

  // structure and prerequisites
  if (!(l.intro.length && l.internals.length && l.experiments.length && l.quiz.length && l.summary && l.terms?.length)) { row.structure = 'fail'; d.push('missing sections'); }
  for (const p of l.prerequisites) {
    if (!order.has(p)) { row.structure = 'fail'; d.push(`unknown prerequisite ${p}`); }
    else if (order.get(p)! > order.get(l.id)!) { row.structure = 'fail'; d.push(`prerequisite ${p} comes later in the course`); }
  }

  // program execution
  if (l.program?.realOnly) {
    row.label = 'Real gcc + gdb';
    if (hasGcc) {
      const r = gccStrict(l.program.code, l.program.stdin);
      if (!r.ok) { row.execution = 'fail'; d.push('program does not compile'); }
      else if (r.diag && !(INTENDED_WARNINGS[l.id]?.[0].test(r.diag))) { row.execution = 'fail'; d.push(`gcc warnings: ${r.diag.split('\n').find(x => /warning:/.test(x)) ?? r.diag.split('\n')[0]}`); }
      else if (r.status !== 0) { row.execution = 'fail'; d.push(`program exits with ${r.status}`); }
      else row.execution = 'pass';
      row.execNote = INTENDED_WARNINGS[l.id] && r.diag ? `host gcc: intended warning (${INTENDED_WARNINGS[l.id][1]}), exit 0` : 'host gcc -Wall -Wextra: clean, exit 0';
    } else row.execution = 'not run';
    const f = `public/recorded/${l.id}.json.gz`;
    if (!existsSync(f)) { d.push('no recorded run'); row.execution = 'fail'; }
    else {
      const rec = JSON.parse(gunzipSync(readFileSync(f)).toString());
      const t = rec.result.trace;
      if (recIndex[l.id] !== hash(l.program.code, l.program.stdin ?? '')) { d.push('recorded run is stale'); row.execution = 'fail'; }
      const truncated = t?.stopReason === 'limit' && rec.result.run?.exitCode === 0;
      if (!rec.result.compile.ok || (!truncated && (t?.stopReason !== 'exited' || t?.exitCode !== 0))) { d.push(`sandbox run: ${t?.stopReason} exit ${t?.exitCode}`); row.execution = 'fail'; }
      row.execNote += truncated ? `; sandbox run exited 0; gdb trace stops at the ${t.steps.length}-step limit (long loop)` : `; sandbox gcc 12.2 + gdb trace: ${t?.steps.length} steps, exited ${t?.exitCode}`;
    }
  } else if (l.program) {
    row.label = 'Simulated';
    const r = runC(l.program.code);
    const err = r.compileError ? `simulator: ${r.compileError.message.split('\n')[0]}` : r.snapshots.at(-1)?.error;
    if (err) { row.execution = 'fail'; d.push(err); }
    else if (hasGcc && !l.program.code.includes('%p')) {
      const g = gccRunOut(l.program.code);
      if (g === null) { row.execution = 'fail'; d.push('gcc rejects the simulated program'); }
      else if (g !== r.output) { row.execution = 'fail'; d.push('simulator output differs from gcc'); }
      else { row.execution = 'pass'; row.execNote = 'simulator output = gcc output'; }
    } else { row.execution = 'pass'; row.execNote = l.program.code.includes('%p') ? 'simulator runs; prints addresses, so not compared with gcc' : 'simulator runs'; }
  }

  // debugging challenge
  if (l.debug.code) {
    if (l.debug.realOnly) {
      const check = DEBUG_EXPECT[l.id];
      if (!check) { row.debug = 'fail'; d.push('debug program has no expectation'); }
      else if (!hasGcc) row.debug = 'not run';
      else if (!check(gccStrict(l.debug.code))) { row.debug = 'fail'; d.push('debug program does not show the described bug'); }
      else row.debug = 'pass';
    } else {
      const r = runC(l.debug.code);
      const ok = l.id === 'm3-first' ? !!r.compileError : !r.compileError;
      row.debug = ok ? 'pass' : 'fail'; if (!ok) d.push('debug program does not parse in the simulator');
    }
  } else if (l.debug.rootCause) row.debug = 'pass';
  if (!l.debug.rootCause || !l.debug.brief) { row.debug = 'fail'; d.push('debug challenge lacks a brief or root cause'); }

  // quiz
  l.quiz.forEach((q, i) => {
    const bad = (m: string) => { row.quiz = 'fail'; d.push(`quiz ${i + 1}: ${m}`); };
    if (!(q.answer >= 0 && q.answer < q.options.length)) bad('answer index out of range');
    if (new Set(q.options.map(o => o.trim())).size !== q.options.length) bad('duplicate options');
    if (q.options.length < 2) bad('fewer than two options');
    if (!q.explain?.trim()) bad('no explanation');
  });

  // practical
  const acc = l.practical.accept.map(a => a.trim().toLowerCase());
  if (!acc.length || acc.some(a => !a)) { row.practical = 'fail'; d.push('practical has no accepted answer'); }
  if (!l.practical.explain?.trim()) { row.practical = 'fail'; d.push('practical has no explanation'); }

  // previous/next: every lesson but the first and last has both
  const i = order.get(l.id)!;
  if (i > 0 && !ready[i - 1]) row.nav = 'fail';
  if (i < ready.length - 1 && !ready[i + 1]) row.nav = 'fail';

  // rendered in a real browser (sweep results)
  if (browser) {
    const rs = browser.results.filter(r => r.id === l.id);
    if (rs.length) {
      row.browser = 'pass';
      for (const r of rs) {
        const p = (m: string) => { row.browser = 'fail'; d.push(`browser ${r.width}px: ${m}`); };
        if (r.stages < 5) p(`only ${r.stages} sections rendered`);
        if (l.lab && (!r.lab || r.loading || r.unknown)) p('lab did not load');
        if (r.stepped === false) p('lab Next changed nothing');
        if (r.ov > 0) p(`page ${r.ov}px wider than the screen (${r.wide.join(', ')})`);
        if (r.errors.length) p(`console: ${r.errors[0].slice(0, 120)}`);
      }
    }
  }
  return row;
}

const rows = ready.map(audit);
const cols: (keyof Row)[] = ['structure', 'execution', 'debug', 'quiz', 'practical', 'nav', 'browser'];
const count = (k: keyof Row, m: Mark) => rows.filter(r => r[k] === m).length;
const icon = (m: Mark) => (m === 'pass' ? '✓' : m === 'fail' ? '✗' : m === 'n/a' ? '–' : '?');

const choice = browser ? new Set(browser.results.filter(r => r.stepped === 'needs-choice').map(r => r.id)).size : 0;
let md = `# Lesson audit\n\nGenerated by \`scripts/audit.ts\` on ${new Date().toISOString().slice(0, 10)}. Every mark comes from a check that ran;\n` +
  `nothing is marked verified by assumption.\n\n` +
  `| Check | What it does | Pass | Fail | Not applicable / not run |\n|---|---|---|---|---|\n` +
  `| Structure | all sections present; prerequisites exist and come earlier in the course | ${count('structure', 'pass')} | ${count('structure', 'fail')} | 0 |\n` +
  `| Execution | Simulated: simulator runs and its output equals gcc's. Real: gcc -Wall -Wextra compiles cleanly, exits 0, and the recorded sandbox run (gcc 12.2 + gdb) is current and exited 0 | ${count('execution', 'pass')} | ${count('execution', 'fail')} | ${count('execution', 'n/a') + count('execution', 'not run')} |\n` +
  `| Debugging | the challenge has a brief and root cause; its program shows the described bug (gcc) or parses (simulator) | ${count('debug', 'pass')} | ${count('debug', 'fail')} | ${count('debug', 'n/a') + count('debug', 'not run')} |\n` +
  `| Quiz | answer index valid, options distinct, explanation present | ${count('quiz', 'pass')} | ${count('quiz', 'fail')} | 0 |\n` +
  `| Practical | at least one accepted answer and an explanation | ${count('practical', 'pass')} | ${count('practical', 'fail')} | 0 |\n` +
  `| Navigation | previous and next lessons exist | ${count('nav', 'pass')} | ${count('nav', 'fail')} | 0 |\n` +
  `| Browser | ${browser ? `real Chrome, ${browser.at.slice(0, 10)}: page renders all sections, lab loads and steps, no console errors, no horizontal overflow at 1440 and 390 px` : 'not run for this report'} | ${count('browser', 'pass')} | ${count('browser', 'fail')} | ${count('browser', 'not run')} |\n\n` +
  `**Not covered by automation:** whether the prose is technically right in every detail, whether each quiz's\nmarked answer is the right one, and whether a lab's model matches real hardware. Those need a person to review;\nthis report does not claim them. ${choice ? `In the browser check, ${choice} labs wait for the learner to pick an\noperation before Next is enabled; they were loaded and checked for errors but not stepped.` : ''} Specific facts that were checked by hand during development are listed in\nREADME.md (Verification).\n\n`;
const bad = rows.filter(r => r.defects.length);
md += `## Open defects (${bad.length} lessons)\n\n` + (bad.length ? bad.map(r => `- **${r.id}** (${r.title}): ${r.defects.join('; ')}`).join('\n') : 'None.') + '\n\n';
md += `## All lessons\n\n✓ pass · ✗ fail · – not applicable · ? not run\n\n| Lesson | Module | Title | Runs as | ${cols.map(c => c[0].toUpperCase() + c.slice(1)).join(' | ')} | Execution detail |\n|---|---|---|---|${cols.map(() => '---').join('|')}|---|\n` +
  rows.map(r => `| ${r.id} | ${r.module} | ${r.title.replace(/\|/g, '\\|')} | ${r.label || '—'} | ${cols.map(c => icon(r[c] as Mark)).join(' | ')} | ${r.execNote} |`).join('\n') + '\n';
mkdirSync('docs', { recursive: true });
writeFileSync('docs/LESSON-AUDIT.md', md);
console.log(`audited ${rows.length} lessons; ${bad.length} with defects; browser ${browser ? 'included' : 'not included'}`);
for (const r of bad) console.log(`  ${r.id}: ${r.defects.join('; ')}`);
