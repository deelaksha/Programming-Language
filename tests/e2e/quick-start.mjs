// With the app running, run node tests/e2e/quick-start.mjs.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const base = process.env.B2H_URL || 'http://localhost:3000';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage();
  async function open(path, selector) {
    const response = await page.goto(base + path, { waitUntil: 'networkidle2' });
    assert.ok(response.ok(), path);
    await page.waitForSelector(selector);
    for (const width of [1376, 390]) {
      await page.setViewport({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, path);
    }
  }
  await open('/', '.bit-board');
  await page.click('.bit-line button');
  await page.waitForSelector('.bit-bottom strong');
  assert.equal(await page.$eval('.bit-bottom strong', el => el.textContent), '11');
  await open('/courses/c', '.course-filter');
  await page.click('.course-filter button');
  await page.waitForSelector('.ll-body span');
  await page.type('.course-filter input', 'printf');
  await page.waitForSelector('.course-page [role=status]');
  assert.ok(await page.$('.lesson-list a'));
  await open('/learn/m3-vars.1', '.quick-card');
  await page.click('.quick-top button:nth-child(2)');
  await page.click('.quick-card .row button:last-child');
  assert.equal(await page.$eval('.sample-pair strong', el => el.textContent), 'lives: 3');
  await open('/learn/m3-if.3', '.branch-demo');
  await page.click('.demo-switch button:last-child');
  assert.match(await page.$eval('.snippet pre', el => el.textContent), /else if \(second\)/);
  await page.focus('.branch-input input');
  await page.keyboard.press('Home');
  assert.equal(await page.$eval('.branch-input strong', el => el.textContent), 'Frozen');
  if (!await page.$('.stage-nav')) await page.click('.mode-choice');
  await page.waitForSelector('.stage-nav');
  await page.click('.quick-actions a[href="#code"]');
  await page.waitForSelector('#code:not([hidden])');
  await page.waitForFunction(()=>document.querySelector('#code').innerText.includes('temp = -10'));
  await open('/c-basics#variables', '.task-panel');
  await page.waitForFunction(()=>document.querySelector('.task-panel textarea').value.includes('score'));
  await page.click('.guess-row .primary');
  await page.waitForSelector('.task-panel .err-text');
  await page.focus('.task-panel textarea');
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.sendCharacter('int score = 25; printf("score: %d", score);');
  await page.click('.guess-row .primary');
  await page.waitForSelector('.task-panel .ok-text');
} finally {
  await browser.close();
}
