// End-to-end sweep in a real browser: every ready lesson renders all sections, its lab loads and steps,
// there are no console errors, and the page is never wider than the screen (1440 and 390 px by default).
// The other pages (dashboard, labs, map, review, playground, curriculum) are checked at every width too.
//   npm run build && npm start &   then:   npm run test:e2e [-- lesson-id-regex]
// Environment: B2H_URL (http://localhost:3000), CHROME (path to Chrome/Chromium), ONLY390=1,
//   WIDTHS=360,390,768,1024,1440,1920 (labs are stepped at the first width of 1024 px or more).
// Writes tests/e2e/results.json, which scripts/audit.ts --browser reads.
import puppeteer from 'puppeteer-core';
import { MODULES } from '../../content/catalog';
const B = process.env.B2H_URL || 'http://localhost:3000';
const lessons = MODULES.flatMap(m => m.lessons.filter(l => l.status === 'ready').map(l => ({ id: l.id, lab: !!l.lab, path: `/learn/${l.id}` })));
const PAGES = ['/', '/labs', '/map', '/review', '/playground', '/curriculum'].map(path => ({ id: path, lab: false, path, page: true }));
const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
const b = await puppeteer.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const fail = []; let n = 0; const results = [];
async function sweep(width, height, deep) {
  const p = await b.newPage(); await p.setViewport({ width, height });
  let errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  for (const l of [...PAGES, ...lessons]) {
    if (only && !only.test(l.id)) continue;
    errs = [];
    await p.goto(`${B}${l.path}${l.lab ? '#visualize' : ''}`, { waitUntil: 'networkidle0', timeout: 60000 });
    if (l.lab) await p.waitForFunction(() => !document.querySelector('.lab-loading'), { timeout: 15000 }).catch(() => {});
    const r = await p.evaluate(async (deep) => {
      const w = () => new Promise(r => setTimeout(r, 60));
      const out = { stages: document.querySelectorAll('.stage').length, lab: !!document.querySelector('#visualize .lab'), loading: !!document.querySelector('.lab-loading'),
        unknown: /Unknown lab/.test(document.body.innerText), stepped: null };
      if (deep && out.lab) {
        const lab = document.querySelector('#visualize .lab'); const nx = lab.querySelector('button[aria-label="Next step"]');
        if (nx && nx.disabled) out.stepped = 'needs-choice'; else if (nx) { const before = lab.innerText; for (let i = 0; i < 3 && !nx.disabled; i++) { nx.click(); await w(); } out.stepped = lab.innerText !== before; }
        const res = lab.querySelector('button[aria-label="Show the result"]'); if (res && !res.disabled) { res.click(); await w(); }
      }
      const wide = [...document.querySelectorAll('main *')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > innerWidth + 1 && !e.closest('.table-scroll, .code, .editor-wrap, .stage-nav, .tabs, .term, pre, .hexdump, code.code-block, [class*="-scroll"]'); });
      out.ov = document.documentElement.scrollWidth - innerWidth; out.wide = wide.slice(0, 2).map(e => (e.className?.baseVal ?? e.className) || e.tagName);
      return out;
    }, deep);
    n++; results.push({ width, id: l.id, ...r, errors: errs.slice(0, 3) });
    const probs = [];
    if (!l.page && r.stages < 5) probs.push(`stages=${r.stages}`);
    if (l.lab && (!r.lab || r.loading || r.unknown)) probs.push(`lab missing/loading/unknown`);
    if (r.stepped === false) probs.push('lab Next changed nothing');
    if (r.ov > 0) probs.push(`page overflow ${r.ov}px ${JSON.stringify(r.wide)}`);
    if (errs.length) probs.push(`errors: ${errs.slice(0, 2).join(' | ').slice(0, 300)}`);
    if (probs.length) { fail.push(`${width} ${l.id}: ${probs.join('; ')}`); console.log('FAIL', width, l.id, probs.join('; ')); }
  }
  await p.close();
}
const widths = (process.env.WIDTHS || (process.env.ONLY390 ? '390' : '1440,390')).split(',').map(Number);
const deepAt = widths.find(w => w >= 1024);
for (const w of widths) await sweep(w, w >= 1024 ? 900 : w >= 768 ? 1024 : 844, w === deepAt);
console.log(`\nchecked ${n} page loads; failures: ${fail.length}`);
(await import('node:fs')).writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify({ at: new Date().toISOString(), results }));
await b.close();
process.exit(fail.length ? 1 : 0);
