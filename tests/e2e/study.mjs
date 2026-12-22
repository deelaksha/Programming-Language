import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({executablePath:process.env.CHROME || '/usr/bin/google-chrome',args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
try {
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(90000);
  async function visit(path) {
    const response=await page.goto((process.env.B2H_URL || 'http://localhost:3000')+path,{waitUntil:'networkidle2'});
    assert.equal(response.status(),200,path);
    for (const width of [1366,320,390]) {
      await page.setViewport({width,height:850});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+' at '+width);
      if(process.env.CAPTURE && width!==320) await page.screenshot({path:process.env.CAPTURE+path.replace(/[^a-z]/g,'')+width+'.png'});
    }
  }
  await visit('/');
  await page.click('.first-run input',{clickCount:3});
  await page.keyboard.type('Alex');
  await page.waitForFunction(()=>document.querySelector('#greet-out').textContent.includes('Alex'));
  assert.equal(await page.$eval('.flow-line [aria-current]',e=>e.innerText.includes('main')),true);
  await page.click('.walk-buttons .primary');
  assert.ok(await page.$eval('.first-run .is-line',e=>e.innerText.includes('printf')));
  await page.click('.walk-buttons .primary');
  assert.ok(await page.$eval('.first-run .is-line',e=>e.innerText.includes('return')));
  await page.click('.walk-buttons .primary');
  assert.ok(await page.$eval('.walk-buttons button',e=>e.disabled));
  await page.click('button[aria-label="Switch to dark theme"]');
  await page.waitForSelector('html[data-theme="dark"]');
  if(process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE+'dark.png'});
  await page.click('button[aria-label="Switch to light theme"]');
  await visit('/learn');
  assert.equal(await page.$$eval('.unit a',a=>a.length),22);
  assert.equal(await page.$$eval('.course-card',a=>a.length),16);
  await page.type('.study input','pointer');
  await page.waitForSelector('.lesson-results a');
  await visit('/c-basics#hello');
  await page.click('.task-panel textarea',{clickCount:3});
  await page.keyboard.type('printf("I am learning C");');
  await page.click('.guess-row .primary');
  await page.waitForSelector('.task-panel .ok-text');
  await visit('/');
  assert.equal(await page.$eval('.hero-actions .primary',e=>e.hash),'#variables');
  await visit('/c-basics#vlan');
  await page.waitForFunction(()=>document.querySelector('.worked').innerText.includes('291'));
  await visit('/practice');
  assert.deepEqual(errors,[]);
  console.log('Study path, progress, search and responsive layouts passed');
} finally { await browser.close(); }
