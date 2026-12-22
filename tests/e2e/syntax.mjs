// Run against a local dev server with B2H_URL and CHROME set.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-zygote'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.setDefaultTimeout(90000);
  const visit = async path => {
    const res = await page.goto((process.env.B2H_URL || 'http://localhost:3000') + path, {waitUntil:'networkidle2'});
    if (res) assert.equal(res.status(),200);
  };
  const click = text => page.evaluate(label=>{
    const btn = Array.from(document.querySelectorAll('button')).find(el=>el.textContent.trim()===label);
    if (!btn) throw Error('Missing button '+label);
    btn.click();
  },text);
  const output = text => page.waitForFunction(value=>document.querySelector('.lab-out pre')?.innerText.trim()===value,{},text);
  const fits = async width => {
    await page.setViewport({width,height:900});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  };
  await visit('/syntax');
  await output('3');
  await fits(1366);
  await fits(375);
  await click('Pin for comparison');
  await click('Decimal division');
  await output('3.5');
  assert.equal(await page.$eval('.pinned > pre',el=>el.innerText),'3');
  await click('Conditions');
  await click('Inside a range');
  await output('yes');
  await click('Loops');
  await click('Count up');
  await output('6');
  await fits(320);
  await click('Examples');
  await page.waitForSelector('.lab-work select');
  await fits(390);
  await visit('/syntax#kw-goto');
  await page.waitForFunction(()=>document.querySelector('.lab-actions strong')?.textContent==='Real GCC');
  await page.waitForSelector('.lab-out pre');
  await visit('/c-basics');
  await page.waitForSelector('.guess-row button');
  await fits(390);
  await click('Run');
  await page.waitForSelector('.ex-output');
  assert.equal(await page.$eval('.ex-output pre',el=>el.innerText),'Hi');
  await click('Free play');
  await page.focus('.task-panel textarea[rows="12"]');
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.sendCharacter('#include <stdio.h>\nint main(void){printf("%d",1|2);return 0;}');
  await click('Run');
  await page.waitForFunction(()=>document.querySelector('.ex-output pre')?.innerText==='3');
  await click('Back to exercise');
  await page.waitForFunction(()=>document.querySelector('.task-panel textarea')?.value.includes('Hi'));
  await visit('/reference/kw-if');
  assert.equal(await page.$$eval('.ref-ex-actions',items=>items.filter(x=>x.innerText.includes('Real GCC')).length),1);
  await visit('/learn/m3-logic.3');
  await page.waitForSelector('.drill-link');
  assert.equal(await page.$eval('.drill-link',el=>el.getAttribute('href')),'/syntax#op-logical-or');
  await click('Template');
  await page.waitForFunction(()=>document.querySelector('.read-code pre')?.textContent.includes('||'));
  assert.deepEqual(errors,[]);
  console.log('Syntax lab, navigation, mobile layout, execution modes and free play passed');
} finally { await browser.close(); }
