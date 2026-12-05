'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { runInNewContext } = require('node:vm');
const { performance } = require('node:perf_hooks');
const { chromium } = require('playwright');

const { pathToFileURL } = require('node:url');
const root = new URL('../', pathToFileURL(__filename));
const mime = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json'
};
const base = process.env.UI_BASE || 'origin/main';
const assets = new Map();

const server = http.createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://127.0.0.1');
  const match = /^\/(before|after)\/([a-z0-9._/-]*)$/i.exec(pathname);
  if (!match || match[2].split('/').some(part => part.startsWith('.'))) {
    response.writeHead(404);
    response.end();
    return;
  }
  const [, variant, requested] = match;
  const file = requested || 'index.html';
  const type = mime[file.slice(file.lastIndexOf('.'))];
  if (!type) {
    response.writeHead(404);
    response.end();
    return;
  }
  try {
    if (!assets.has(pathname)) {
      assets.set(pathname, variant === 'before'
        ? execFileSync('git', ['show', `${base}:${file}`], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] })
        : fs.readFileSync(new URL(file, root)));
    }
    response.writeHead(200, { 'content-type': type });
    response.end(assets.get(pathname));
  } catch {
    response.writeHead(404);
    response.end();
  }
});

async function measure(browser, origin, variant) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', serviceWorkers: 'block' });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await context.addInitScript(() => {
    const block = {
      id: 'R20-9901', mat: 'BD', date: '2026-12-05', from: '09:45', to: '11:45', min: 90,
      arg: 'Progettazione di basi di dati',
      cons: 'SCALETTA: 09:45–10:15 Teoria — Fai: Leggi le definizioni; 10:15–11:45 Esercizi — Fai: Risolvi i quesiti'
    };
    localStorage.setItem('sfocus.unlinked.index', JSON.stringify({ at: Date.now(), idx: { [block.id]: block } }));
    localStorage.setItem('sfocus.settings', JSON.stringify({
      theme: 'dark', look: 'glass', smart: false, auto: false, sound: 'none', haptic: false, wake: false
    }));
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.clock.install({ time: new Date('2026-12-05T09:10:00Z') });
    await page.goto(`${origin}/${variant}/?norel#focus`);
    await page.locator('#bStudy').click();
    if (await page.locator('#mConc.on').isVisible()) {
      for (const box of await page.locator('#mConc [data-conc-check]').all()) await box.check();
      await page.locator('#concGo').click();
    }
    await page.waitForFunction(() => document.documentElement.dataset.lgPhase === 'work');
    await page.locator('#focusCard').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('#toasts .toast'));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({name,value}) => [name,value]));

    await page.evaluate(() => {
      const probe = window.__focusPerf = { ring: 0, static: 0, pointer: 0 };
      probe.ringObserver = new MutationObserver(records => { probe.ring += records.length; });
      for (const id of ['ringPh', 'ringNet']) {
        probe.ringObserver.observe(document.getElementById(id), { attributes: true, attributeFilter: ['style'] });
      }
      probe.staticObserver = new MutationObserver(records => { probe.static += records.length; });
      for (const id of ['phase', 'planInfo', 'bPause', 'netInfo']) {
        probe.staticObserver.observe(document.getElementById(id), { subtree: true, childList: true });
      }
      probe.timer = document.getElementById('timer').textContent;
    });
    const first = await metrics();
    await page.waitForTimeout(5000);
    const last = await metrics();

    const result = await page.evaluate(async () => {
      const probe = window.__focusPerf;
      probe.ringObserver.disconnect();
      probe.staticObserver.disconnect();
      const elapsed = document.getElementById('timer').textContent !== probe.timer;
      const originalRect = Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect = function () {
        probe.pointer++;
        return originalRect.call(this);
      };
      try {
        const button = document.getElementById('bPause');
        for (let i = 0; i < 12; i++) {
          button.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 120 + i }));
          await new Promise(resolve => requestAnimationFrame(resolve));
        }
      } finally {
        Element.prototype.getBoundingClientRect = originalRect;
      }
      return { elapsed, ringWrites: probe.ring, staticRewrites: probe.static, pointerLayoutReads: probe.pointer };
    });
    // A real phase boundary can fall between two whole seconds.
    await page.evaluate(() => {
      const current = window.STUDIOOS_STUDY.current().run;
      current.cfg.auto = true;
      current.curBrk = 5;
      current.phaseEnd = Date.now() + 1400;
    });
    await page.waitForFunction(() => document.documentElement.dataset.lgPhase === 'break');
    assert.match(await page.locator('#nextInfo').innerText(),/riprendi alle/);
    assert.ok(result.elapsed, `${variant} timer must keep advancing`);
    assert.deepEqual(errors, []);
    return {
      ...result,
      scriptMs: Math.round(1000 * (last.ScriptDuration - first.ScriptDuration)),
      layoutMs: Math.round(1000 * (last.LayoutDuration - first.LayoutDuration))
    };
  } finally {
    await context.close();
  }
}

function measureAgendaDates() {
  const prior = { exports: {} };
  const source = execFileSync('git', ['show', `${base}:learning.js`], { cwd: root, encoding: 'utf8' });
  runInNewContext(source, { module: prior, Intl, Date });
  const current = require('../learning.js');
  const slots = Array.from({ length: 500 }, (_, i) => [
    new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10), i % 2 ? '07:30' : '23:15'
  ]);
  for (const date of ['2026-03-29', '2026-10-25']) {
    for (const time of ['01:15', '02:15', '03:15']) slots.push([date, time]);
  }
  const measure = api => {
    const start = performance.now();
    const values = slots.map(([date, time]) => api.at(date, time));
    return { values, ms: Math.round(performance.now() - start) };
  };
  const before = measure(prior.exports), after = measure(current);
  assert.deepEqual(after.values, before.values, 'Rome time conversion and DST boundaries must stay identical');
  return { slots: slots.length, beforeMs: before.ms, afterMs: after.ms };
}

async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  try {
    const before = await measure(browser, origin, 'before');
    const after = await measure(browser, origin, 'after');
    console.log(JSON.stringify({ windowSeconds: 5, before, after, agendaDates: measureAgendaDates() }));
    if (process.env.FOCUS_PERF_MEASURE_ONLY) return;
    assert.ok(after.ringWrites <= 14, `Timer ring repaint budget exceeded: ${after.ringWrites}`);
    assert.equal(after.staticRewrites, 0, 'Stable timer labels should stay in the DOM');
    assert.equal(after.pointerLayoutReads, 0, 'Pointer motion over the timer should not read geometry');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.close());
