/* Simulation-only profile: no renderer, heap sampling, long run. */
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');

async function main() {
  const browser = await chromium.launch({
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
      '--enable-precise-memory-info', '--js-flags=--expose-gc']
  });
  const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
  await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.CC && CC.Game && CC.World && CC.World.terrain &&
    CC.ImageMap && CC.ImageMap.ready && CC.Game.vehicles.coupe, null, { timeout: 240000 });
  await page.evaluate(() => {
    CC.Game.finishStart();
    CC.Game.manualFrame = true;
    CC.Game._realRender = CC.Game.renderer.render;
    CC.Game.renderer.render = function () {};
  });

  const out = await page.evaluate(() => {
    const G = CC.Game;
    const stats = {};
    const order = [];
    function wrap(name, getFn, setFn) {
      const fn = getFn();
      if (typeof fn !== 'function') return;
      stats[name] = { total: 0, max: 0, count: 0, last: 0 };
      order.push(name);
      setFn(function () {
        const t0 = performance.now();
        try { return fn.apply(this, arguments); }
        finally {
          const d = performance.now() - t0;
          const s = stats[name];
          s.total += d; s.count++; s.last = d; if (d > s.max) s.max = d;
        }
      });
    }
    wrap('World.update', () => CC.World.update, (f) => { CC.World.update = f; });
    wrap('NPCSystem.update', () => CC.NPCSystem.update, (f) => { CC.NPCSystem.update = f; });
    wrap('AnimalSystem.update', () => CC.AnimalSystem.update, (f) => { CC.AnimalSystem.update = f; });
    wrap('FishSystem.update', () => CC.FishSystem.update, (f) => { CC.FishSystem.update = f; });
    wrap('EnvironmentManager.update', () => CC.EnvironmentManager.update, (f) => { CC.EnvironmentManager.update = f; });
    wrap('Weather.update', () => CC.Weather.update, (f) => { CC.Weather.update = f; });
    wrap('LightingSystem.update', () => CC.LightingSystem.update, (f) => { CC.LightingSystem.update = f; });
    wrap('StaticBatcher.update', () => CC.StaticBatcher.update, (f) => { CC.StaticBatcher.update = f; });
    wrap('AssetLoader.updateBatches', () => CC.AssetLoader.updateBatches, (f) => { CC.AssetLoader.updateBatches = f; });
    wrap('Drawbridges.update', () => CC.Drawbridges.update, (f) => { CC.Drawbridges.update = f; });
    wrap('updateCamera', () => G.updateCamera, (f) => { G.updateCamera = f; });
    wrap('updateChallenges', () => G.updateChallenges, (f) => { G.updateChallenges = f; });
    wrap('CrimeSystem.update', () => CC.CrimeSystem.update, (f) => { CC.CrimeSystem.update = f; });
    wrap('Audio.update', () => CC.Audio.update, (f) => { CC.Audio.update = f; });
    wrap('drawMinimap', () => G.drawMinimap, (f) => { G.drawMinimap = f; });
    wrap('drawGauge', () => G.drawGauge, (f) => { G.drawGauge = f; });
    wrap('updateWorldUI', () => G.updateWorldUI, (f) => { G.updateWorldUI = f; });
    wrap('updateWantedHud', () => G.updateWantedHud, (f) => { G.updateWantedHud = f; });

    const N = 3000;
    const steps = new Array(N);
    const heapStart = performance.memory ? performance.memory.usedJSHeapSize : 0;
    for (let i = 0; i < N; i++) {
      for (const k of order) stats[k].last = 0;
      const t0 = performance.now();
      G.stepFrame(1 / 60);
      const total = performance.now() - t0;
      const row = { i, total: +total.toFixed(2), heap: performance.memory ? performance.memory.usedJSHeapSize : 0 };
      for (const k of order) row[k] = +stats[k].last.toFixed(2);
      steps[i] = row;
    }
    const heapEnd = performance.memory ? performance.memory.usedJSHeapSize : 0;

    const summary = order.map((name) => {
      const vals = steps.map((r) => r[name]).sort((a, b) => a - b);
      return {
        name,
        avg: +(stats[name].total / N).toFixed(3),
        p95: +vals[Math.floor(N * 0.95)].toFixed(2),
        p99: +vals[Math.floor(N * 0.99)].toFixed(2),
        max: +vals[N - 1].toFixed(2)
      };
    }).sort((a, b) => b.avg - a.avg);

    const totals = steps.map((r) => r.total);
    const sortedT = totals.slice().sort((a, b) => a - b);
    const top = steps.slice().sort((a, b) => b.total - a.total).slice(0, 15).map((r) => {
      const row = Object.assign({}, r);
      delete row.heap;
      return row;
    });
    // Heap drops bigger than 2 MB = likely GC.
    const gc = [];
    for (let i = 1; i < N; i++) {
      const d = steps[i].heap - steps[i - 1].heap;
      if (d < -2 * 1024 * 1024) gc.push({ i, dropMB: +(d / 1048576).toFixed(1), total: steps[i].total, heapMB: +(steps[i].heap / 1048576).toFixed(1) });
    }
    return {
      steps: N,
      avgTotalMs: +(totals.reduce((a, b) => a + b, 0) / N).toFixed(3),
      medianMs: +sortedT[(N / 2) | 0].toFixed(2),
      p95Ms: +sortedT[(N * 0.95) | 0].toFixed(2),
      p99Ms: +sortedT[(N * 0.99) | 0].toFixed(2),
      maxMs: +sortedT[N - 1].toFixed(2),
      heapStartMB: +(heapStart / 1048576).toFixed(1),
      heapEndMB: +(heapEnd / 1048576).toFixed(1),
      heapMaxMB: +(Math.max.apply(null, steps.map((r) => r.heap)) / 1048576).toFixed(1),
      gcCount: gc.length,
      gc: gc.slice(0, 20),
      top,
      summary
    };
  });

  console.log(JSON.stringify(out, null, 2));
  await browser.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
