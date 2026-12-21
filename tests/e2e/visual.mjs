// Visual Execution acceptance test in a real browser (spec §12): each program is loaded in the playground,
// run, and stepped through. At every step the rendered diagram is checked: the right operation appears,
// arrows start and end on the nodes they connect, nodes do not overlap, values match the execution engine.
// Then backward/forward stepping, full screen, resizing, the phone width and the old debugger views.
//   npm run build && npm start &   then:   npm run test:e2e:visual
// Environment: B2H_URL (http://localhost:3000), CHROME. Real gcc examples replay their recordings when no
// execution service is configured.
import puppeteer from 'puppeteer-core';

const B = process.env.B2H_URL || 'http://localhost:3000';
const SHOTS = process.env.SHOTS;          // optional folder for screenshots
const b = await puppeteer.launch({ args: ['--no-sandbox'], executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
const fails = [];
const check = (ok, what, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : '  ' + detail}`); if (!ok) fails.push(what); };
const wait = ms => new Promise(r => setTimeout(r, ms));

// example id → operations its diagrams must show
const PROGRAMS = [
  ['basics', 'integer initialization + arithmetic', ['declare', 'arith', 'ptr-declare', 'deref-write']],
  ['pointer', 'pointer initialization, dereferencing and reassignment', ['ptr-declare', 'deref-write', 'ptr-assign']],
  ['dblptr', 'double pointers', ['ptr-declare', 'deref-write']],
  ['array', 'array indexing', ['array', 'branch']],
  ['string', 'string manipulation', ['string', 'branch']],
  ['func', 'function calls', ['call', 'return', 'returned']],
  ['fib', 'recursion', ['call', 'return', 'array']],
  ['struct', 'structures (recorded gcc run)', ['ptr-declare', 'deref-write']],
  ['heap', 'dynamic allocation (recorded gcc run)', ['malloc', 'free']],
  ['list', 'linked list (recorded gcc run)', ['malloc', 'deref-write', 'call']],
  ['invalid', 'invalid memory operations', ['invalid', 'error']],
  ['countdown', 'linear recursion (call stack)', ['call', 'returned', 'output']],
  ['fibtree', 'branching recursion (recursion tree)', ['call', 'return']],
  ['hanoi', 'Towers of Hanoi', ['call', 'output']],
  ['bubble', 'bubble sort', ['array', 'branch']],
  ['bsearch', 'binary search', ['arith', 'branch']],
  ['stack', 'stack in an array', ['call', 'array']],
  ['queue', 'queue as a ring buffer', ['call', 'array']],
  ['minheap', 'binary heap', ['array', 'branch']],
  ['dfs', 'depth-first search', ['call', 'array']],
  ['simstruct', 'struct, typedef and a heap linked list (simulated)', ['deref-write', 'malloc', 'free']],
];

/** in the page: arrow ends must touch a registered node; visible nodes must not overlap */
const GEOMETRY = () => {
  const host = document.querySelector('.tab-body .vz-diagram, .walk .vz-diagram');
  if (!host) return { arrows: 0, detached: [], overlaps: [] };
  const targets = [...host.querySelectorAll('.vz-node, .vz-stored, .vz-cell, .vz-field, .vz-frame, .vz-path, .vz-xop, .vz-xn, .cs-frame, .rt-node')].map(e => e.getBoundingClientRect());
  const near = (x, y) => targets.some(r => x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6);
  const detached = [];
  const paths = [...host.querySelectorAll('.vz-arrow path')];
  for (const p of paths) {
    const m = p.getScreenCTM(); const len = p.getTotalLength();
    const a = p.getPointAtLength(0).matrixTransform(m), z = p.getPointAtLength(len).matrixTransform(m);
    if (!near(a.x, a.y) || !near(z.x, z.y)) detached.push(`${Math.round(a.x)},${Math.round(a.y)}→${Math.round(z.x)},${Math.round(z.y)}`);
  }
  const nodes = [...host.querySelectorAll('.vz-node, .vz-frame, .cs-frame, .rt-node')].filter(n => !n.parentElement.closest('.vz-node, .vz-frame')).map(n => n.getBoundingClientRect());
  const overlaps = [];
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const r = nodes[i], s = nodes[j];
    if (r.left < s.right - 2 && s.left < r.right - 2 && r.top < s.bottom - 2 && s.top < r.bottom - 2) overlaps.push(`${i}/${j}`);
  }
  return { arrows: paths.length, detached, overlaps };
};
const sceneInfo = () => {
  const c = document.querySelector('.tab-body .vz-canvas');
  return c ? { op: c.dataset.op, title: c.querySelector('.vz-op-text b')?.textContent ?? '', html: c.querySelector('.vz-diagram')?.innerText ?? '' } : null;
};

const p = await b.newPage();
const errors = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
p.on('dialog', d => d.accept());
await p.setViewport({ width: 1440, height: 900 });
await p.goto(B + '/playground', { waitUntil: 'networkidle0' });
await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'networkidle0' });

const step = async () => { await p.keyboard.press('ArrowRight'); await wait(70); };
const settle = () => wait(650);   // arrows are measured on the next animation frame; draw animation 450 ms
const load = async id => {
  await p.select('select.ex-pick', id); await wait(150);
  await p.click('.st-bar button.primary'); await wait(1200);
  await p.evaluate(() => [...document.querySelectorAll('.tabs button')].find(x => x.textContent.trim() === 'Visual')?.click());
};
/** the number of steps, from the timeline's "i/last" counter */
const total = () => p.evaluate(() => Number([...document.querySelectorAll('span.mono.small')].map(e => e.textContent.match(/^\d+\/(\d+)$/)).find(Boolean)?.[1] ?? 0));

for (const [id, what, needOps] of PROGRAMS) {
  await load(id);
  const all = await total();
  const n = Math.min(all, 150);          // long programs (recursion: 457 steps): the first 150 steps
  const seen = new Set(); let detached = 0, overlaps = 0, steps = 0, lastDetail = '';
  for (let i = 0; i < n; i++) {
    await step(); await settle();
    const s = await p.evaluate(sceneInfo); if (!s) continue;
    seen.add(s.op); steps++;
    const g = await p.evaluate(GEOMETRY);
    if (g.detached.length) { detached++; lastDetail = `step ${i + 1} ${s.op}: ${g.detached[0]}`; }
    if (g.overlaps.length) { overlaps++; lastDetail = `step ${i + 1} ${s.op}: overlap ${g.overlaps[0]}`; }
    if (SHOTS && needOps.includes(s.op)) await p.screenshot({ path: `${SHOTS}/visual-${id}-${s.op}.png` });
  }
  const missing = needOps.filter(o => !seen.has(o));
  check(steps > 0 && missing.length === 0, `${what}: diagrams for ${needOps.join(', ')}`, `missing ${missing.join(', ')}; seen ${[...seen].join(' ')}`);
  check(detached === 0 && overlaps === 0, `${what}: arrows attached and no overlapping nodes at ${steps === all ? 'all ' : ''}${steps}${steps === all ? '' : ` of ${all}`} steps`, lastDetail);
}

// values synchronized with the engine, highlighted changes, and Previous/Next consistency
await load('pointer');
const goTo = async op => { for (let i = 0; i < 40; i++) { await step(); await settle(); const s = await p.evaluate(sceneInfo); if (s?.op === op) return s; } return null; };
const w = await goTo('deref-write');
const facts = await p.evaluate(() => {
  const x = [...document.querySelectorAll('.tab-body .vz-node')].find(n => n.querySelector('.vz-name')?.textContent === 'x');
  const ptr = [...document.querySelectorAll('.tab-body .vz-node')].find(n => n.querySelector('.vz-name')?.textContent === 'ptr');
  return {
    xVal: x?.querySelector('.vz-val')?.textContent, xOld: x?.querySelector('.vz-val-row .vz-old')?.textContent,
    byte: x?.querySelector('.vz-byte.changed b')?.textContent, byteWas: x?.querySelector('.vz-byte.changed .vz-was')?.textContent,
    changedBytes: x?.querySelectorAll('.vz-byte.changed').length,
    ptrStored: ptr?.querySelector('.vz-stored b')?.textContent, ptrChanged: ptr?.classList.contains('is-changed'),
    xAddr: x?.querySelector('.vz-addr code')?.textContent,
  };
});
check(!!w && facts.xOld === '13' && facts.xVal === '18', 'dereference assignment: x shows 13 → 18', JSON.stringify(facts));
check(facts.byte === '12' && facts.byteWas === '0D' && facts.changedBytes === 1, 'only the changed byte is highlighted: 0D → 12', JSON.stringify(facts));
check(facts.ptrStored === facts.xAddr && !facts.ptrChanged, "the pointer's stored address equals &x and is unchanged", JSON.stringify(facts));
if (SHOTS) await p.screenshot({ path: `${SHOTS}/visual-pointer-deref-write-1440.png` });
const before = await p.evaluate(() => document.querySelector('.tab-body .vz-diagram')?.innerText);
await step(); await settle(); await p.keyboard.press('ArrowLeft'); await settle();
const again = await p.evaluate(() => document.querySelector('.tab-body .vz-diagram')?.innerText);
check(before === again, 'Next then Previous shows the same diagram');
const re = await goTo('ptr-assign');
const moved = await p.evaluate(() => ({ labels: [...document.querySelectorAll('.tab-body .vz-arrow text')].map(t => t.textContent), faded: document.querySelectorAll('.tab-body .vz-arrow.faded').length }));
check(!!re && moved.labels.includes('new target') && moved.faded === 1, 'pointer reassignment: new arrow plus the faded old one', JSON.stringify(moved));

// the linked list: head and three nodes chained through next
await load('list');
const listState = () => p.evaluate(() => ({ op: document.querySelector('.tab-body .vz-canvas')?.dataset.op,
  nodes: [...document.querySelectorAll('.tab-body .vz-node')].filter(n => n.querySelector('.vz-name')?.textContent === 'struct node').length,
  arrows: document.querySelectorAll('.tab-body .vz-arrow').length }));
let chain = { op: '', nodes: 0, arrows: 0 };
for (let i = 0; i < 22 && chain.nodes < 3; i++) { await step(); await settle(); chain = await listState(); }
if (SHOTS) await p.screenshot({ path: `${SHOTS}/visual-list-chain.png` });
check(chain.nodes === 3 && chain.arrows >= 3, 'linked list: three heap nodes connected by next arrows', JSON.stringify(chain));
check((await p.evaluate(GEOMETRY)).detached.length === 0, 'linked list arrows attached');

// full screen and resizing keep the arrows on their nodes
await load('pointer'); await goTo('deref-write');
await p.click('.tab-body .vz-tools button[aria-label="Full screen"]'); await wait(800);
const fsOn = await p.evaluate(() => !!document.fullscreenElement);
const gFs = await p.evaluate(() => { const h = document.fullscreenElement; return h ? (() => { const paths = [...h.querySelectorAll('.vz-arrow path')]; const t = [...h.querySelectorAll('.vz-stored, .vz-node')].map(e => e.getBoundingClientRect());
  return paths.every(pa => { const m = pa.getScreenCTM(); const z = pa.getPointAtLength(pa.getTotalLength()).matrixTransform(m); const a = pa.getPointAtLength(0).matrixTransform(m);
    const near = (x, y) => t.some(r => x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6); return near(a.x, a.y) && near(z.x, z.y); }); })() : null; });
check(fsOn ? gFs === true : true, `full screen keeps arrows attached${fsOn ? '' : ' (full screen not available in this browser: skipped)'}`);
if (fsOn) { if (SHOTS) await p.screenshot({ path: `${SHOTS}/visual-fullscreen.png` }); await p.evaluate(() => document.exitFullscreen()); await wait(500); }
for (const [vw, vh] of [[1024, 768], [1920, 1080], [1280, 720]]) {
  await p.setViewport({ width: vw, height: vh }); await wait(700);
  const g = await p.evaluate(GEOMETRY);
  check(g.arrows > 0 && !g.detached.length && !g.overlaps.length, `resize to ${vw}×${vh}: arrows attached, no overlap`, JSON.stringify(g));
}
// drag the code/diagram divider: the arrows follow
await p.setViewport({ width: 1440, height: 900 }); await wait(500);
const div = await p.$('.st-main .splitter, .st-main [role="separator"]');
if (div) {
  const r = await div.boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + 50); await p.mouse.down(); await p.mouse.move(r.x - 200, r.y + 50, { steps: 5 }); await p.mouse.up(); await wait(700);
  const g = await p.evaluate(GEOMETRY);
  check(!g.detached.length, 'dragging the panel divider keeps arrows attached', JSON.stringify(g));
}

// phone width: readable and inside the screen
await p.setViewport({ width: 390, height: 844 }); await wait(800);
const phone = await p.evaluate(() => {
  const d = document.querySelector('.tab-body .vz-diagram'); const val = d?.querySelector('.vz-val');
  const zoom = parseInt(d?.querySelector('.vz-zoom')?.textContent ?? '0', 10);
  return { overflow: document.documentElement.scrollWidth - innerWidth, zoom, px: val ? parseFloat(getComputedStyle(val).fontSize) * zoom / 100 : 0 };
});
check(phone.overflow <= 0 && phone.px >= 14, '390 px: no page overflow, values at least 14 px on screen', JSON.stringify(phone));
if (SHOTS) await p.screenshot({ path: `${SHOTS}/visual-pointer-390.png`, fullPage: false });
await p.setViewport({ width: 1440, height: 900 }); await wait(400);

// the debugger is still there: variables, memory byte map, call stack
for (const t of ['Variables', 'Memory']) {
  await p.evaluate(t => [...document.querySelectorAll('.tabs button')].find(x => x.textContent.trim() === t)?.click(), t); await wait(200);
  check(await p.evaluate(() => !!document.querySelector('.tab-body table, .tab-body .bm-region, .tab-body .mem')), `${t} view still works`);
}
await p.evaluate(() => [...document.querySelectorAll('.seg button')].find(x => x.textContent.trim() === 'Pointer diagram')?.click()); await wait(700);
check(await p.evaluate(() => document.querySelectorAll('.tab-body .vz-arrow').length > 0), 'Memory → Pointer diagram uses the new diagram with arrows');

// §26 acceptance: each declaration of the operators example is explained by its calculation, in the browser
await load('operators');
const pickView = async label => { await p.evaluate(l => [...document.querySelectorAll('.vz-views button')].find(b => b.textContent === l)?.click(), label); await settle(); };
const calcAt = async (line, pick) => {
  // step until the declaration on `line` has run
  for (let k = 0; k < 40; k++) {
    if (await p.evaluate(l => new RegExp(`line ${l}:`).test(document.querySelector('.tab-body .vz-src')?.textContent ?? ''), line)) break;
    await step();
  }
  await settle();
  if (pick) await pickView(pick);
  return p.evaluate(() => {
    const row = label => [...document.querySelectorAll('.calc .bc-row')].find(r => r.querySelector('.bc-label')?.textContent === label);
    return {
      auto: document.querySelector('.vz-views button.on')?.textContent,
      calcOn: !!document.querySelector('.tab-body .calc'),
      head: document.querySelector('.calc-detail h4')?.textContent ?? '',
      result: [...(row('result')?.querySelectorAll('.bc') ?? [])].map(c => c.textContent).join(''),
      tree: [...document.querySelectorAll('.ct-node')].map(n => n.querySelector('.ct-val')?.textContent),
      bytes: [...document.querySelectorAll('.calc .byte-row .byte b')].map(b => b.textContent).join(' '),
      ieee: [...document.querySelectorAll('.calc .ieee-fields .f')].map(f => f.lastChild.textContent).join('|'),
      conv: document.querySelector('.calc .conv p')?.textContent ?? '',
      width: document.querySelector('.tab-body .calc')?.scrollWidth <= document.querySelector('.tab-body')?.clientWidth + 1,
    };
  });
};
const ca = await calcAt(4);
check(ca.auto === 'Automatic' && ca.calcOn && /Bitwise OR/.test(ca.head) && ca.result.endsWith('00000011') && ca.bytes === '03 00 00 00',
  '§26 a = 1 | 2: the calculation view is chosen automatically, OR lines up the bits, result 00000011, bytes 03 00 00 00', JSON.stringify(ca));
const cb = await calcAt(5);
check(/Bitwise AND/.test(cb.head) && cb.result.endsWith('00000001'), '§26 b = 5 & 3 → 00000001', JSON.stringify(cb));
const cc = await calcAt(6);
check(/XOR/.test(cc.head) && cc.result.endsWith('00000110'), '§26 c = 5 ^ 3 → 00000110', JSON.stringify(cc));
const cd = await calcAt(7);
check(/Left shift/.test(cd.head) && cd.result.endsWith('00010000') && /unsigned int/.test(cd.head), '§26 d = 1u << 4: shift diagram, unsigned int, 00010000', JSON.stringify(cd));
const ce = await calcAt(8);
check(/Right shift/.test(ce.head) && ce.result.endsWith('00000101'), '§26 e = 20 >> 2 → 00000101', JSON.stringify(ce));
const cf = await calcAt(9);
check(JSON.stringify(cf.tree) === JSON.stringify(['18', '18', '20', '10', '7', '3', '2', '2', '8', '4']), '§26 f = (7 + 3) * 2 - 8 / 4: expression tree with every intermediate value', JSON.stringify(cf.tree));
const cg = await calcAt(10);
check(/Remainder/.test(cg.head) && /17\s*=\s*5\s*×\s*3\s*\+\s*2/.test(await p.$eval('.calc .eq', e => e.textContent)), '§26 g = 17 % 5: quotient and remainder', JSON.stringify(cg));
// a plain store has no operation, so Automatic shows Objects; the learner opens Calculation for the bytes
const ch = await calcAt(11, 'Calculation');
check(ch.bytes === '01 00 00 00 00 00 20 00', '§26 h = 9007199254740993ULL: exact 64-bit value in memory (Calculation view)', JSON.stringify(ch));
await pickView('Automatic');
const ci = await calcAt(12);
check(/Division/.test(ci.head) && ci.ieee.startsWith('0|10000000000|0100'), '§26 i = 5.0 / 2.0: IEEE 754 sign, exponent and fraction of 2.5', JSON.stringify(ci));
const cj = await calcAt(13);
check(/257 becomes 1/.test(cj.conv), '§26 j = (unsigned char)257: the conversion keeps the low 8 bits', JSON.stringify(cj));
check([ca, cd, cf, ci, cj].every(x => x.width), 'calculation diagrams fit the panel width (bit rows scroll inside it)');
await p.keyboard.press('ArrowLeft'); await settle();
const back = await p.evaluate(() => document.querySelector('.calc-detail h4')?.textContent ?? '');
await p.keyboard.press('ArrowRight'); await settle();
const fwd = await p.evaluate(() => document.querySelector('.calc .conv p')?.textContent ?? '');
check(/Division/.test(back) && /257 becomes 1/.test(fwd), '§26 stepping backward and forward shows each step\'s own calculation', `${back} / ${fwd}`);
if (SHOTS) await p.screenshot({ path: `${SHOTS}/visual-calc.png` });

// recursion and data-structure views
const stepUntil = async (pred, max = 200) => { for (let i = 0; i < max; i++) { if (await p.evaluate(pred)) return true; await step(); } await settle(); return p.evaluate(pred); };
await load('countdown');
await stepUntil(() => document.querySelectorAll('.cs-frame:not(.gone)').length === 7);
await settle();
const deep = await p.evaluate(() => ({ frames: [...document.querySelectorAll('.cs-frame:not(.gone) .cs-head b')].map(b => b.textContent), auto: document.querySelector('.vz-views button.on')?.textContent }));
check(deep.frames.join(' ') === 'printNumber(0) printNumber(1) printNumber(2) printNumber(3) printNumber(4) printNumber(5) main()' && deep.auto === 'Automatic',
  'recursion: the call stack is chosen automatically and shows all six calls, newest on top', JSON.stringify(deep));
await stepUntil(() => document.querySelectorAll('.cs-out code').length === 2);
await settle();
const unwind = await p.evaluate(() => ({ out: [...document.querySelectorAll('.cs-out code')].map(c => c.textContent), phase: document.querySelector('.vz-phase')?.textContent ?? '',
  base: [...document.querySelectorAll('.cs-frame .vz-badge.ok')].length }));
check(unwind.out.join(',') === '1,2' , 'recursion: output appears while the stack unwinds, 1 before 2', JSON.stringify(unwind));
check((await p.evaluate(GEOMETRY)).detached.length === 0, 'recursion: call stack arrows attached');
if (SHOTS) await p.screenshot({ path: `${SHOTS}/visual-callstack.png` });

await load('fibtree');
const n0 = await total();
for (let i = 0; i < n0 - 3; i++) await step();
// the recursion has finished here, so Automatic shows objects again: the tree stays available as a view
await p.evaluate(() => [...document.querySelectorAll('.vz-views button')].find(b => b.textContent === 'Recursion tree')?.click());
await settle();
const fibT = await p.evaluate(() => ({ nodes: [...document.querySelectorAll('.rt-node b')].map(b => b.textContent), root: document.querySelector('.rt-forest > .rt-sub > .rt-node')?.innerText ?? '' }));
check(fibT.nodes.length === 9 && /fib\(4\)[\s\S]*= 3/.test(fibT.root), 'recursion tree: fib(4) makes 9 calls and the root shows the result 3', JSON.stringify(fibT));
const gT = await p.evaluate(GEOMETRY);
check(!gT.detached.length && !gT.overlaps.length, 'recursion tree: arrows attached, no overlapping boxes', JSON.stringify(gT));
if (SHOTS) await p.screenshot({ path: `${SHOTS}/visual-rectree.png` });
await p.evaluate(() => [...document.querySelectorAll('.vz-views button')].find(b => b.textContent === 'Automatic')?.click());

await load('bsearch');
await stepUntil(() => /lo = mid \+ 1/.test(document.querySelector('.tab-body .vz-src')?.textContent ?? ''));
await settle();
const bs = await p.evaluate(() => {
  const cells = [...document.querySelectorAll('.tab-body .vz-array .vz-cell')];
  return { marks: cells.map((c, i) => [...c.querySelectorAll('.vz-mark')].map(m => `${m.textContent}@${i}`)).flat(), out: cells.map((c, i) => c.classList.contains('out') ? i : -1).filter(i => i >= 0) };
});
check(['mid@3', 'lo@4', 'hi@7'].every(m => bs.marks.includes(m)) && bs.out.join(',') === '0,1,2,3', 'binary search: lo, mid and hi sit under their cells and the discarded half is greyed', JSON.stringify(bs));
if (SHOTS) await p.screenshot({ path: `${SHOTS}/visual-bsearch.png` });

await load('stack');
await stepUntil(() => /stack\[top\] = v/.test(document.querySelector('.tab-body .vz-src')?.textContent ?? '') && [...document.querySelectorAll('.tab-body .vz-mark')].some(m => m.textContent === 'top'));
await settle();
check(await p.evaluate(() => { const c = [...document.querySelectorAll('.tab-body .vz-cell')].find(x => [...x.querySelectorAll('.vz-mark')].some(m => m.textContent === 'top')); return c?.querySelector('b')?.textContent === '10'; }),
  'stack: top marks the element just pushed');

await load('tree');
// step 47 is the printf after the loop: the tree is complete. Objects shows only what one step touches,
// so the whole structure is in All pointers
for (let i = 0; i < 47; i++) await step();
await p.evaluate(() => [...document.querySelectorAll('.vz-views button')].find(b => b.textContent === 'All pointers')?.click());
await settle();
const bst = await p.evaluate(() => {
  const keyOf = n => n.innerText.match(/\.key\s+(\d+)/)?.[1];
  const nodes = [...document.querySelectorAll('.tab-body .rt-forest .vz-node')].map(n => ({ k: keyOf(n), y: n.getBoundingClientRect().top }));
  return nodes;
});
const y = k => bst.find(n => n.k === k)?.y ?? NaN;
check(bst.length === 4 && y('50') < y('30') && y('30') < y('20') && Math.abs(y('30') - y('70')) < 4, 'binary tree on the heap is drawn as a tree: 50 on top, 30 and 70 below, 20 under 30', JSON.stringify(bst));
const gB = await p.evaluate(GEOMETRY);
check(!gB.detached.length && !gB.overlaps.length, 'binary tree: arrows attached, no overlap', JSON.stringify(gB));
if (SHOTS) await p.screenshot({ path: `${SHOTS}/visual-bst.png` });

// a printf step: Automatic picks the printf / scanf view, which shows the call's real output, coloured by part
await load('printftour');
for (let i = 0; i < 10; i++) await step();
await settle();
const fmt = await p.evaluate(() => ({ on: document.querySelector('.vz-views button.on')?.textContent, tip: document.querySelector('.vz-views button')?.dataset.tip,
  out: document.querySelector('.tab-body .fm .fm-line.out')?.getAttribute('aria-label'), specs: document.querySelectorAll('.tab-body .fm .fm-tok.spec').length }));
check(/printf \/ scanf/.test(fmt.tip ?? '') && fmt.specs === 5 && fmt.out === 'output: eth0         12.500  +7.5%  0x1f\n', 'printf step: Automatic shows the printf / scanf view with each specification', JSON.stringify(fmt));
if (SHOTS) await p.screenshot({ path: `${SHOTS}/visual-printf.png` });

// edits make the diagram stale instead of showing old values
await p.evaluate(() => [...document.querySelectorAll('.st-bar button')].find(x => x.textContent.includes('Edit'))?.click()); await wait(200);
await p.focus('textarea'); await p.keyboard.press('End'); await p.keyboard.type(' '); await wait(200);
check(!(await p.$('.tab-body .vz-diagram')), 'after an edit no stale diagram is shown');

check(errors.length === 0, 'no console errors', errors.join(' | '));
await b.close();
console.log(`\n${fails.length ? fails.length + ' failure(s)' : 'all visual checks passed'}`);
process.exit(fails.length ? 1 : 0);
