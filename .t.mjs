import puppeteer from 'puppeteer-core';
const S = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], protocolTimeout: 120000 });
for (const id of ['m3-vars', 'm3-bitwise', 'm6-format', 'm6-stdio']) {
  const p = await b.newPage(); await p.setViewport({ width: 1400, height: 1000 });
  await p.goto(`http://localhost:3123/learn/${id}`, { waitUntil: 'networkidle0', timeout: 180000 });
  await p.waitForSelector('.ig-card');
  const t = Date.now();
  try { await (await p.$('#ig2')).screenshot({ path: `${S}/${id}-2.png` }); console.log(id, 'ok', Date.now() - t, 'ms'); }
  catch (e) { console.log(id, 'FAIL', Date.now() - t, 'ms'); }
  await p.close();
}
await b.close();
