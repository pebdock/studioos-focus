/* Local browser integration with synthetic study data. Run with Playwright available on NODE_PATH. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const root = path.resolve(__dirname, '..');
const cacheName = `studioos-focus-${require('../BUILD.json').build}`;
const blockId = 'R20-9001';
const mime = new Map([
  ['.css', 'text/css'], ['.html', 'text/html'], ['.js', 'text/javascript'],
  ['.json', 'application/json'], ['.png', 'image/png'], ['.svg', 'image/svg+xml'],
  ['.webmanifest', 'application/manifest+json'],
]);

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    const file = path.resolve(root, `.${decodeURIComponent(url.pathname)}`, url.pathname.endsWith('/') ? 'index.html' : '');
    if (!file.startsWith(`${root}${path.sep}`)) throw new Error('Outside application');
    const body = await fs.readFile(file);
    response.writeHead(200, { 'Content-Type': mime.get(path.extname(file)) || 'application/octet-stream' });
    response.end(body);
  } catch {
    if (!response.headersSent) response.writeHead(404);
    response.end();
  }
});

async function seed(context, fallback) {
  await context.addInitScript(({ blockId, fallback }) => {
    sessionStorage.setItem('test-motion-loads', String(Number(sessionStorage.getItem('test-motion-loads')) + 1));
    const transition = document.startViewTransition?.bind(document);
    const animate = Element.prototype.animate;
    window.testMotion = { native: !!transition && !fallback, snapshots: 0, views: 0 };
    if (fallback) Object.defineProperty(document, 'startViewTransition', { value: undefined });
    else if (transition) document.startViewTransition = (...args) => {
      window.testMotion.snapshots++;
      return transition(...args);
    };
    if (animate) Element.prototype.animate = function (...args) {
      if (this.matches('.view h2')) window.testMotion.views++;
      return animate.apply(this, args);
    };
    if (localStorage.getItem('test-motion-seeded')) return;
    const date = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date());
    const block = {
      id: blockId, row: 2, mat: 'MDP', date, from: '00:00', to: '23:59', min: 90,
      arg: 'Blocco sintetico per il movimento', stato: 'Da iniziare', fatti: 0,
      mats: 'demo.pdf', cons: 'SCALETTA: 16:00–16:35 Teoria — Apri: demo.pdf — Fai: Leggi le definizioni.',
    };
    const index = { [blockId]: block };
    for (let i = 0; i < 10; i++) {
      const id = 'R20-' + (9010 + i);
      index[id] = { ...block, id, row: 10 + i, from: '20:00', to: '21:00', arg: 'Blocco dimostrativo ' + i };
    }
    localStorage.setItem('sfocus.unlinked.index', JSON.stringify({ at: Date.now(), idx: index }));
    localStorage.setItem('sfocus.settings', JSON.stringify({
      theme: 'light', look: 'std', atmosphere: 'essential', motion: 'soft', rm: false,
      smart: false, auto: false, work: 50, brk: 10, wake: false, haptic: false, sound: 'none', amb: 'none',
    }));
    localStorage.setItem('test-motion-seeded', '1');
  }, { blockId, fallback });
}

async function activeView(page, name) {
  await page.waitForFunction(name => location.hash === `#${name}` &&
    document.querySelectorAll('.view.on').length === 1 &&
    document.getElementById(`v-${name}`).classList.contains('on') &&
    document.querySelectorAll('.tab[aria-selected="true"]').length === 1 &&
    document.getElementById(`t-${name}`).getAttribute('aria-selected') === 'true', name);
}

async function selectTab(page, name) {
  const tab = page.locator(`#t-${name}`);
  if (page.viewportSize().width < 600) await tab.tap();
  else await tab.click();
  try {
    await activeView(page, name);
  } catch (error) {
    throw new Error(`Attesa della sezione ${name}, attiva ${new URL(page.url()).hash}`, { cause: error });
  }
}

async function checkRoutes(page) {
  await selectTab(page, 'impostazioni');
  const experimental = page.getByRole('radio').and(page.locator('[data-v="experimental"]'));
  if (await experimental.isVisible()) await experimental.click();
  else await page.locator('#sMotion').selectOption('experimental');
  assert.equal(await page.locator('#sMotion').inputValue(), 'experimental');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('sfocus.settings')).motion), 'experimental');
  await selectTab(page, 'focus');
  await page.evaluate(() => window.scrollTo(0, 0));
  const baseline = await page.evaluate(() => ({ ...window.testMotion }));
  await selectTab(page, 'piano');
  const tracker = baseline.native ? 'snapshots' : 'views';
  await page.waitForFunction(({ tracker, baseline }) => window.testMotion[tracker] > baseline[tracker], { tracker, baseline });
  await selectTab(page, 'giorno');
  assert.equal(await page.locator('#v-giorno').getAttribute('aria-labelledby'), 't-giorno');
  await page.waitForFunction(() => !document.getElementById('ui-glass-reading-progress').hidden);
  assert.equal(await page.locator('#ui-glass-reading-progress').getAttribute('aria-hidden'), 'true');
  await page.evaluate(() => window.scrollTo(0, document.scrollingElement.scrollHeight));
  await page.waitForFunction(() => {
    const transform = getComputedStyle(document.getElementById('ui-glass-reading-progress')).transform;
    return scrollY > 0 && transform !== 'none' && new DOMMatrixReadOnly(transform).a >= 0.9;
  });
  await page.locator('#t-giorno').press('ArrowRight');
  await activeView(page, 'piano');
  assert.equal(await page.evaluate(() => document.activeElement.id), 't-piano');
  await page.evaluate(() => {
    for (const id of ['t-giorno', 't-registro', 't-settimana', 't-focus']) document.getElementById(id).click();
  });
  await activeView(page, 'focus');
  await page.waitForFunction(() => document.getElementById('ui-glass-reading-progress').hidden);
  assert.equal(await page.locator('html').getAttribute('lang'), 'it');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reduced = await page.evaluate(() => ({ ...window.testMotion }));
  await selectTab(page, 'piano');
  await selectTab(page, 'focus');
  const after = await page.evaluate(() => window.testMotion);
  assert.equal(after.snapshots, reduced.snapshots, 'system preference stops snapshots');
  assert.equal(after.views, reduced.views, 'system preference stops WAAPI effects');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  await selectTab(page, 'impostazioni');
  await page.locator('#sRm').check();
  const application = await page.evaluate(() => ({ ...window.testMotion }));
  await selectTab(page, 'piano');
  await selectTab(page, 'focus');
  const afterApplication = await page.evaluate(() => window.testMotion);
  assert.equal(afterApplication.snapshots, application.snapshots, 'application preference stops snapshots');
  assert.equal(afterApplication.views, application.views, 'application preference stops WAAPI effects');
  await selectTab(page, 'impostazioni');
  await page.locator('#sRm').uncheck();
  await selectTab(page, 'focus');
}

async function checkTimer(page, mobile) {
  await page.waitForFunction(blockId => window.STUDIOOS_STUDY?.snapshot().blocks.some(block => block.id === blockId), blockId);
  await page.getByRole('button', { name: 'Inizia a studiare' }).click();
  const checklist = page.getByRole('dialog', { name: 'Prima di partire' });
  await checklist.waitFor({ state: 'visible' });
  for (const input of await checklist.getByRole('checkbox').all()) await input.check();
  await checklist.getByRole('button', { name: 'Avvia', exact: true }).click();
  await page.waitForFunction(() => window.STUDIOOS_STUDY.current().run?.phase === 'work');
  const runId = await page.evaluate(() => window.STUDIOOS_STUDY.current().run.runId);
  await page.locator('#ring').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.getElementById('ringPh').getAnimations().some(animation => animation.playState === 'running'));
  const timer = page.getByRole('timer', { name: 'Tempo' });
  const firstText = await timer.textContent();
  const metrics = await page.evaluate(async () => {
    const phase = document.getElementById('ringPh');
    const offset = () => parseFloat(getComputedStyle(phase).strokeDashoffset);
    const first = offset();
    const raf = window.requestAnimationFrame;
    let frames = 0;
    window.requestAnimationFrame = callback => raf.call(window, time => { frames++; callback(time); });
    let styleWrites = 0;
    const observer = new MutationObserver(changes => { styleWrites += changes.length; });
    observer.observe(phase, { attributes: true, attributeFilter: ['style'] });
    try {
      await new Promise(resolve => setTimeout(resolve, 1250));
      return { first, last: offset(), styleWrites, frames };
    } finally {
      observer.disconnect();
      window.requestAnimationFrame = raf;
    }
  });
  assert.ok(metrics.last < metrics.first, `phase ring should advance: ${JSON.stringify(metrics)}`);
  assert.ok(metrics.styleWrites >= 1 && metrics.styleWrites <= 4 && metrics.frames >= 1 && metrics.frames <= 12,
    `timer should avoid per-frame JS writes: ${JSON.stringify(metrics)}`);
  assert.notEqual(await timer.textContent(), firstText, 'timer advances from the real time source');

  await selectTab(page, 'piano');
  await page.getByRole('group', { name: 'Timer in corso' }).waitFor({ state: 'visible' });
  await page.waitForFunction(() => !document.getElementById('ringPh').getAnimations().length);
  await page.getByRole('button', { name: 'Torna al timer' }).click();
  await activeView(page, 'focus');
  await page.waitForFunction(() => !document.getElementById('island').classList.contains('on'));
  assert.equal(await page.evaluate(() => window.STUDIOOS_STUDY.current().run.runId), runId);

  const interrupt = page.getByRole('button', { name: 'Interrompi', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Interruzione', exact: true });
  await interrupt.press('Enter');
  await dialog.waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(() => document.activeElement.id), 'miT');
  await dialog.getByRole('button', { name: 'Annulla', exact: true }).press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'miR');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => document.activeElement.id), 'bInt');

  if (!mobile) {
    await interrupt.press('Enter');
    const grab = dialog.locator('.grab');
    await grab.waitFor({ state: 'visible' });
    const drag = async distance => {
      const { x, y, width, height } = await grab.boundingBox();
      await page.mouse.move(x + width / 2, y + height / 2);
      await page.mouse.down();
      await page.mouse.move(x + width / 2, y + height / 2 + distance, { steps: 4 });
      await page.mouse.up();
    };
    await drag(36);
    await page.waitForFunction(() => {
      const dialog = document.getElementById('mInt');
      return dialog.classList.contains('on') && dialog.firstElementChild.getAnimations().every(animation => animation.playState !== 'running');
    });
    await drag(125);
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => document.activeElement.id), 'bInt');
  }

  await page.locator('#bPause').click();
  await page.getByRole('button', { name: 'Riprendi', exact: true }).waitFor({ state: 'visible' });
  await page.waitForFunction(() => window.STUDIOOS_STUDY.current().run?.phase === 'paused' && !document.getElementById('ringPh').getAnimations().length);
  return { runId, metrics };
}

async function checkOffline(context, page, runId) {
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
  await page.waitForFunction(async name => {
    if (!await caches.has(name)) return false;
    const cache = await caches.open(name);
    const assets = ['index.html', 'app.js', 'motion.js', 'navigation.js', 'focus-motion.css'];
    const matches = await Promise.all(assets.map(asset => cache.match(new URL(asset, location.href))));
    return matches.every(Boolean);
  }, cacheName);
  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  await activeView(page, 'focus');
  await page.waitForFunction(runId => {
    const run = window.STUDIOOS_STUDY?.current().run;
    return run?.runId === runId && run.phase === 'paused';
  }, runId);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('sfocus.settings')).motion), 'experimental');
  await selectTab(page, 'giorno');
  await page.waitForFunction(() => !document.getElementById('ui-glass-reading-progress').hidden);
}

async function checkEngine(engine, origin) {
  const mobile = engine === webkit;
  const browser = await engine.launch();
  const context = await browser.newContext({
    locale: 'it-IT', timezoneId: 'Europe/Rome', hasTouch: mobile,
    viewport: mobile ? { width: 390, height: 844 } : { width: 1360, height: 900 },
  });
  try {
    await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await seed(context, mobile);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(10000);
    await page.clock.install({ time: new Date('2026-12-05T15:00:00Z') });
    await page.goto(`${origin}/?norel#focus`, { waitUntil: 'load' });
    await activeView(page, 'focus');
    await page.waitForFunction(automaticReload => !!navigator.serviceWorker.controller && !!window.STUDIOOS_STUDY &&
      (!automaticReload || Number(sessionStorage.getItem('test-motion-loads')) >= 2), !mobile);
    await page.reload({ waitUntil: 'load' });
    await activeView(page, 'focus');
    await checkRoutes(page);
    const { runId, metrics } = await checkTimer(page, mobile);
    await checkOffline(context, page, runId);
    assert.deepEqual(errors, [], 'no uncaught browser errors');
    console.log(`${engine.name()}: percorsi, ARIA, movimento ridotto, timer, rAF e offline verificati (${metrics.styleWrites} scritture, ${metrics.frames} rAF/1,25 s)`);
  } finally {
    await browser.close();
  }
}

async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const engine of [chromium, webkit]) await checkEngine(engine, origin);
  } finally {
    server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
