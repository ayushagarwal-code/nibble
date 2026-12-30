'use strict';

const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require('playwright-core');

async function openDemo(browser, html, errors, options) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(8_000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  // A stable storage origin without starting a server or allowing network access.
  const url = 'https://nibble.test/';
  await page.route('**/*', (route) => {
    if (route.request().url() === url)
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    errors.push('Unexpected request: ' + route.request().url());
    return route.abort();
  });
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  assert.match(await page.textContent('#safety'), /Demo/i);
  assert.equal(await page.locator('.sample').count(), 3);
  return page;
}

async function checkDrag(page) {
  const sample = await page.locator('.sample').first().boundingBox();
  const buddy = await page.locator('#buddy').boundingBox();
  await page.mouse.move(sample.x + sample.width / 2, sample.y + sample.height / 2);
  await page.evaluate(() => {
    const times = [];
    let id = requestAnimationFrame(function frame(t) {
      times.push(t);
      id = requestAnimationFrame(frame);
    });
    window.finishSampling = () => {
      cancelAnimationFrame(id);
      return times;
    };
  });
  await page.mouse.down();
  await page.mouse.move(buddy.x + buddy.width / 2, buddy.y + buddy.height / 2, { steps: 24 });
  assert.ok(await page.isVisible('.dragging .ghost'));
  await page.mouse.up();
  assert.equal(await page.textContent('#meals'), '1 meal');
  await page.waitForSelector('.character:not(.speaking)');
  const times = await page.evaluate(() => window.finishSampling());
  const gaps = times
    .slice(1)
    .map((t, i) => t - times[i])
    .sort((a, b) => a - b);
  // Sampling speed depends on machine load. Never use it as a pass/fail threshold.
  const percentile = (p) => gaps[Math.floor(gaps.length * p)]?.toFixed(1) ?? 'n/a';
  console.log(
    `Drag and feed · ${times.length} frames · median ${percentile(0.5)} ms · p95 ${percentile(0.95)} ms`,
  );
}

async function checkGallery(page) {
  await page.click('#pets');
  const cards = page.locator('.choice');
  const pencils = page.locator('.edit-pet');
  assert.equal(await cards.count(), 8);
  assert.equal(await pencils.count(), 8);
  const sprites = await cards.evaluateAll((buttons) =>
    buttons.map((button) => button.querySelector('.portrait canvas:last-child').toDataURL()),
  );
  assert.equal(new Set(sprites).size, 8);
  assert.equal(await cards.first().getAttribute('aria-pressed'), 'true');

  // Name a different companion without changing the active pet or its progress.
  await pencils.nth(3).click();
  assert.equal(await page.inputValue('#nickname'), 'Biscuit');
  await page.click('#suggestName');
  const idea = await page.inputValue('#nickname');
  assert.ok(idea && idea !== 'Biscuit');
  await page.click('#suggestName');
  assert.notEqual(await page.inputValue('#nickname'), idea);
  await page.click('#backToPets');
  assert.equal(await cards.nth(3).locator('strong').textContent(), 'Biscuit');
  await pencils.nth(3).press('Enter');
  await page.fill('#nickname', '🐶'.repeat(21));
  assert.ok(await page.isDisabled('#saveName'));
  await page.fill('#nickname', '🐶'.repeat(20));
  assert.ok(await page.isEnabled('#saveName'));
  const custom = 'ゴマ <b>🌸</b>';
  await page.fill('#nickname', custom);
  await page.press('#nickname', 'Enter');
  assert.equal(await cards.nth(3).locator('strong').textContent(), custom);
  assert.equal(await cards.nth(3).locator('strong b').count(), 0);
  assert.equal(await cards.first().getAttribute('aria-pressed'), 'true');
  assert.equal(await page.textContent('#meals'), '3 meals');

  await cards.nth(3).click();
  await page.click('#dress');
  assert.equal(await page.locator('#coats button').count(), 8);
  assert.equal(await page.locator('#wear button').count(), 8);
  await page.click('#coats [title="Rose"]');
  await page.click('#wear [title="Flower"]');
  await page.click('#saveLook');
  await page.reload();
  assert.equal(await page.textContent('#rename span'), custom);
  await page.click('#dress');
  for (const value of ['Rose', 'Flower']) {
    assert.equal(await page.getAttribute(`[data-item][title="${value}"]`, 'aria-pressed'), 'true');
  }
  await page.click('#close');
  await page.click('#rename');
  await page.click('#defaultName');
  await page.click('#saveName');
  assert.equal(await page.textContent('#rename span'), 'Biscuit');
}

async function checkDesktop(page) {
  await checkDrag(page);
  await page.locator('#buddy').evaluate((target) => {
    const dataTransfer = new DataTransfer();
    for (const name of ['résumé.txt', 'empty.csv']) dataTransfer.items.add(new File([], name));
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
  });
  assert.match(await page.textContent('#message span'), /No files moved/);
  assert.equal(await page.textContent('#meals'), '3 meals');
  assert.equal(await page.textContent('#stage'), 'Junior');
  await page.click('#sky');
  await page.click('#settings');
  assert.ok(await page.isChecked('#night'));
  assert.equal(await page.isChecked('#dark'), false);
  const sky = () => page.locator('#world').evaluate((canvas) => canvas.toDataURL());
  const sunset = await sky();
  await page.check('#dark');
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).colorScheme), 'dark');
  assert.notEqual(await sky(), sunset);
  assert.ok(await page.isChecked('#night'));
  await page.uncheck('#night');
  const moonlight = await sky();
  await page.reload();
  await page.waitForSelector('body.dark');
  await page.waitForFunction(() => document.querySelector('#world').height === 250);
  assert.equal(await sky(), moonlight);
  await page.click('#settings');
  assert.ok(await page.isChecked('#dark'));
  assert.equal(await page.isChecked('#night'), false);
  assert.equal(await page.locator('#startup').count(), 0);
  await page.uncheck('#dark');
  assert.equal(await page.locator('body.dark').count(), 0);
  assert.notEqual(await sky(), moonlight);
  await page.click('#slim');
  assert.equal(await page.textContent('#meals'), '3 meals');
  await checkGallery(page);
  await page.click('#pets');
  await page.locator('.choice').nth(1).click();
  assert.equal(await page.textContent('#meals'), '0 meals');
  await page.click('#dress');
  await page.click('#wear [title="Crown"]');
  await page.click('#saveLook');
  await page.reload();
  assert.equal(await page.textContent('#rename span'), 'Clover');
  await page.click('#dress');
  assert.equal(await page.getAttribute('#wear [title="Crown"]', 'aria-pressed'), 'true');
}

async function checkMobile(page) {
  await page.tap('#rename');
  await page.fill('#nickname', '   ');
  assert.ok(await page.isDisabled('#saveName'));
  await page.fill('#nickname', '  Nori 🐾  ');
  await page.tap('#saveName');
  await page.reload();
  assert.equal(await page.textContent('#rename span'), 'Nori 🐾');
  await page.tap('#snack');
  assert.equal(await page.textContent('#meals'), '1 meal');
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  await page.tap('#settings');
  await page.tap('#dark');
  await page.tap('#close');
  assert.equal(await page.locator('body.dark').count(), 1);
  await page.setViewportSize({ width: 320, height: 600 });
  await page.tap('#pets');
  const fitsDialog = () => page.locator('#modal').evaluate((el) => el.scrollWidth <= el.clientWidth);
  assert.ok(await fitsDialog());
  await page.locator('.edit-pet').last().tap();
  assert.ok(await fitsDialog());
  await page.fill('#nickname', '🌱'.repeat(20));
  await page.tap('#saveName');
  assert.ok(await fitsDialog());
  await page.locator('.choice').last().tap();
  assert.equal(await page.textContent('#rename span'), '🌱'.repeat(20));
  await page.tap('#dress');
  assert.ok(await fitsDialog());
  await page.tap('#close');
  for (const width of [320, 390, 430, 655, 656, 768, 1024]) {
    await page.setViewportSize({ width, height: 812 });
    const fits = await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('header, .panel, .sample, #buddy')].every((node) => {
          const rect = node.getBoundingClientRect();
          return rect.width > 0 && rect.left >= 0 && rect.right <= innerWidth;
        }),
    );
    assert.ok(fits, `Layout overflow at ${width}px`);
  }
}

async function main() {
  const html = await readFile(join(__dirname, '../dist/Nibble.html'));
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || '/usr/bin/chromium',
    headless: true,
  });
  const errors = [];
  try {
    await checkDesktop(
      await openDemo(browser, html, errors, { viewport: { width: 1280, height: 840 } }),
    );
    await checkMobile(
      await openDemo(browser, html, errors, {
        viewport: { width: 390, height: 812 },
        isMobile: true,
        hasTouch: true,
        reducedMotion: 'reduce',
      }),
    );
    assert.deepEqual(errors, []);
    console.log('Standalone demo passed pet gallery, naming, wardrobe, dark mode, touch and layout checks.');
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
