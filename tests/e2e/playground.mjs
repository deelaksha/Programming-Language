// Playground regressions in a real browser (the bugs fixed in the playground upgrade):
// the workspace fits the window, stale output is hidden after an edit, memory is listed lowest address
// first, frame ranges are inclusive and correct, tokens and expressions are explained, and a Real gcc
// example replays its recording when no execution service is configured.
//   npm run build && npm start &   then:   npm run test:e2e:playground
// Environment: B2H_URL (http://localhost:3000), CHROME (path to Chrome/Chromium).
import puppeteer from 'puppeteer-core';

const B = process.env.B2H_URL || 'http://localhost:3000';
const b = await puppeteer.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const fails = [];
const check = (ok, what, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : '  ' + detail}`); if (!ok) fails.push(what); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const p = await b.newPage();
const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
p.on('dialog', d => d.accept());
const clickText = (sel, text) => p.evaluate((sel, text) => [...document.querySelectorAll(sel)].find(x => x.textContent.trim() === text)?.click(), sel, text);
const termBottom = () => p.$eval('.out-canvas', t => Math.round(t.getBoundingClientRect().bottom));

for (const [w, h] of [[1440, 900], [1920, 1080], [1024, 768]]) {
  await p.setViewport({ width: w, height: h });
  await p.goto(B + '/playground', { waitUntil: 'networkidle0' });
  await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'networkidle0' });
  // on short windows the page heading may be scrolled away; the whole workspace must then fit under the top bar
  await p.evaluate(() => { const r = document.querySelector('.stepper').getBoundingClientRect(); const bar = document.querySelector('.topnav').offsetHeight; if (r.bottom > innerHeight) window.scrollTo({ top: scrollY + r.top - bar, behavior: 'instant' }); });
  await wait(100);
  const top = await p.$eval('.st-bar', e => Math.round(e.getBoundingClientRect().top));
  check(await termBottom() <= h && top >= 0, `${w}×${h}: toolbar and output inside the window`, `toolbar top ${top}, output bottom ${await termBottom()}`);
}

// the default example is the beginner one, stepped in the browser
check(/int apples = 3;/.test(await p.$eval('textarea', t => t.value)), 'default example is the beginner one');
await p.click('.st-bar button.primary'); await wait(500);
for (let i = 0; i < 4; i++) { await p.keyboard.press('ArrowRight'); await wait(60); }
// the Visual view is the default; the text explanation with micro-steps and tokens is under Details
await clickText('.tabs button', 'Details'); await wait(150);
const micro = await p.$$eval('.micro li', l => l.map(x => x.textContent));
check(micro.join('|') === 'Read apples → 3|Read oranges → 5|Compute 3 + 5 → 8|Store 8 in total (its initial value)', 'expression micro-steps for total = apples + oranges', JSON.stringify(micro));
check((await p.$$('.all-vars tr')).length >= 3, 'variables are shown beside the explanation');

// tokens: a chip of the executed line, and a click on a token in the code
for (const c of await p.$$('.tok-chip')) if ((await c.evaluate(x => x.textContent)) === '+') { await c.click(); break; }
check(/\+ \(addition\)/.test(await p.$eval('.tok-explain', e => e.textContent).catch(() => '')), 'token chip explains + as addition');
const amp = await p.evaluate(() => {
  const src = [...document.querySelectorAll('.ln .src')].find(s => s.textContent.includes('&total'));
  const walker = document.createTreeWalker(src, NodeFilter.SHOW_TEXT); let tn;
  while ((tn = walker.nextNode())) { const i = tn.textContent.indexOf('&'); if (i >= 0) { const r = document.createRange(); r.setStart(tn, i); r.setEnd(tn, i + 1); const b = r.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; } }
});
await p.mouse.click(amp.x, amp.y); await wait(100);
check(/address-of/.test(await p.$eval('.tok-explain b', e => e.textContent).catch(() => '')), 'clicking & in the code explains address-of');

// memory: lowest address first
await clickText('.tabs button', 'Memory'); await wait(150);
const addrs = await p.$$eval('.bm-var .bm-addr', a => a.map(x => parseInt(x.textContent, 16)));
check(addrs.length >= 3 && addrs.every((a, i) => i === 0 || addrs[i - 1] < a), 'byte map lists objects lowest address first', JSON.stringify(addrs.map(a => a.toString(16))));

// call stack: frame range from the lowest address to the last byte of the highest object
await clickText('.tabs button', 'More'); await wait(100); await clickText('button', 'Call stack'); await wait(150);
const range = await p.$eval('.cs-detail p', e => e.textContent).catch(() => '');
const m = range.match(/0x([0-9a-f]+)–0x([0-9a-f]+) \((\d+) bytes, both ends inclusive/);
check(!!m && parseInt(m[2], 16) - parseInt(m[1], 16) + 1 === Number(m[3]) && m[1] !== m[2], 'frame range is inclusive and consistent', range.slice(0, 120));

// stale results disappear after an edit
await clickText('.st-bar button', 'Edit'); await wait(150);
await p.focus('textarea'); await p.keyboard.press('End'); await p.keyboard.type(' ');
await wait(150);
check(/source changed since the last run/.test(await p.$eval('.out-body', e => e.innerText)), 'editing marks the previous run stale');
await wait(1200);
const term = await p.$eval('.out-body', e => e.innerText);
check(!/source changed/.test(term) && /total = 16/.test(term), 'simulated mode re-runs in the background after typing stops', term.slice(0, 120));
check(!/gcc|\$ /.test(term), 'the output shows the program\'s output, not compiler commands', term.slice(0, 120));

// a Real gcc example without an execution service replays its recording
await p.select('select.ex-pick', 'heap'); await wait(200);
await p.click('.st-bar button.primary'); await wait(1500);
check(/Recorded execution/.test(await p.$eval('.callout.rec', e => e.textContent).catch(() => '')) || /genuine gcc/.test(await p.content()), 'Real gcc example replays its recording');

check(errors.length === 0, 'no console errors', errors.join(' | '));
await b.close();
console.log(`\n${fails.length ? fails.length + ' failure(s)' : 'all playground checks passed'}`);
process.exit(fails.length ? 1 : 0);
