// Records real gcc + gdb runs of every Real-only lesson program and every Real playground example
// (saved as pg-<example id>), using the local sandbox (Docker + the
// b2h-sandbox image). The web app replays a recording only for the unmodified lesson program, labeled
// "Recorded execution" with its date and toolchain, when no live execution service is available.
//   npx tsx scripts/record-runs.ts [lesson-id-regex]
// Output: public/recorded/<lesson>.json.gz (decompressed in the browser) and index.json (lesson -> hash).
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { readyLessons } from '../content/curriculum';
import { PLAYGROUND_EXAMPLES } from '../content/playground-examples';
import { VISUALS } from '../content/visuals';
import { runInSandbox, health } from '../exec-service/runner.mjs';

const codeHash = (code: string, stdin = '') => createHash('sha256').update(code).update('\0').update(stdin).digest('hex').slice(0, 16);

async function main() {
const OUT = 'public/recorded';
const re = new RegExp(process.argv[2] ?? '.');
const h = await health();
if (!h.ok) { console.error('sandbox unavailable:', h.reason); process.exit(1); }
mkdirSync(OUT, { recursive: true });
const todo = [
  ...readyLessons().filter(l => l.program?.realOnly).map(l => ({ id: l.id, code: l.program!.code, stdin: l.program!.stdin ?? '' })),
  ...PLAYGROUND_EXAMPLES.filter(x => x.mode === 'real').map(x => ({ id: `pg-${x.id}`, code: x.code, stdin: x.stdin ?? '' })),
  ...Object.entries(VISUALS).filter(([, v]) => v.mode === 'real').map(([id, v]) => ({ id: `viz-${id}`, code: v.code, stdin: '' })),
].filter(x => re.test(x.id));
const index: Record<string, string> = existsSync(`${OUT}/index.json`) ? JSON.parse(readFileSync(`${OUT}/index.json`, 'utf8')) : {};
let n = 0, total = 0;
async function one(id: string, code: string, stdin: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await runInSandbox({ code, std: 'c17', sanitize: false, stdin });
      const hash = codeHash(code, stdin);
      const body = JSON.stringify({ lessonId: id, hash, recordedAt: new Date().toISOString().slice(0, 10), std: 'c17', result });
      writeFileSync(`${OUT}/${id}.json.gz`, gzipSync(body, { level: 9 })); index[id] = hash; total += body.length;
      console.log(`${++n}/${todo.length} ${id} ${(body.length / 1024).toFixed(0)} KiB steps=${result.trace?.steps.length ?? 0} ${result.trace?.stopReason ?? ''}`);
      return;
    } catch (e) { if (!/busy/.test((e as Error).message)) { console.log('FAIL', id, (e as Error).message); return; } await new Promise(r => setTimeout(r, 500)); }
  }
}
const queue = [...todo];
await Promise.all([0, 1].map(async () => { for (let l; (l = queue.shift());) await one(l.id, l.code, l.stdin); }));
writeFileSync(`${OUT}/index.json`, JSON.stringify(index, Object.keys(index).sort()));
console.log(`recorded ${n}, ${(total / 1048576).toFixed(1)} MiB`);
}
main();
