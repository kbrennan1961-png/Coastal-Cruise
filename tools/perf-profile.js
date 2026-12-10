/* Profile per-subsystem frame cost during deterministic stepping. */
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');

async function main() {
  const browser = await chromium.launch({
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  });
  const page = await browser.newPage({ viewport: { width: 480, height: 320 } });
  await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.CC && CC.Game && CC.World && CC.World.terrain &&
    CC.ImageMap && CC.ImageMap.ready && CC.Game.vehicles.coupe, null, { timeout: 240000 });
  await page.evaluate(() => { CC.Game.finishStart(); CC.Game.manualFrame = true; });

  const out = await page.evaluate(() => {
    const G = CC.Game;
    const stats = {};
    const order = [];
    function wrap(name, getFn, setFn) {
      const fn = getFn();
      if (typeof fn !== 'function') return;
      stats[name] = { total: 0, max: 0, count: 0, samples: [] };
      if (!order.includes(name)) order.push(name);
      setFn(function () {
        const t0 = performance.now();
        try { return fn.apply(this, arguments); }
        finally {
          const d = performance.now() - t0;
          const s = stats[name];
          s.total += d; s.count++; if (d > s.max) s.max = d;
          s.samples.push(d);
        }
      });
    }
    wrap('World.update', () => CC.World.update, (f) => { CC.World.update = f; });
    wrap('NPCSystem.update', () => CC.NPCSystem.update, (f) => { CC.NPCSystem.update = f; });
    wrap('AnimalSystem.update', () => CC.AnimalSystem && CC.AnimalSystem.update, (f) => { CC.AnimalSystem.update = f; });
    wrap('FishSystem.update', () => CC.FishSystem && CC.FishSystem.update, (f) => { CC.FishSystem.update = f; });
    wrap('EnvironmentManager.update', () => CC.EnvironmentManager && CC.EnvironmentManager.update, (f) => { CC.EnvironmentManager.update = f; });
    wrap('InteriorSystem.update', () => CC.InteriorSystem && CC.InteriorSystem.update, (f) => { CC.InteriorSystem.update = f; });
    wrap('CrimeSystem.update', () => CC.CrimeSystem && CC.CrimeSystem.update, (f) => { CC.CrimeSystem.update = f; });
    wrap('Weather.update', () => CC.Weather && CC.Weather.update, (f) => { CC.Weather.update = f; });
    wrap('LightingSystem.update', () => CC.LightingSystem && CC.LightingSystem.update, (f) => { CC.LightingSystem.update = f; });
    wrap('StaticBatcher.update', () => CC.StaticBatcher && CC.StaticBatcher.update, (f) => { CC.StaticBatcher.update = f; });
    wrap('AssetLoader.updateBatches', () => CC.AssetLoader && CC.AssetLoader.updateBatches, (f) => { CC.AssetLoader.updateBatches = f; });
    wrap('Drawbridges.update', () => CC.Drawbridges && CC.Drawbridges.update, (f) => { CC.Drawbridges.update = f; });
    wrap('updateCamera', () => G.updateCamera, (f) => { G.updateCamera = f; });
    wrap('updateChallenges', () => G.updateChallenges, (f) => { G.updateChallenges = f; });
    wrap('readInput', () => G.readInput, (f) => { G.readInput = f; });
    wrap('drawMinimap', () => G.drawMinimap, (f) => { G.drawMinimap = f; });
    wrap('drawGauge', () => G.drawGauge, (f) => { G.drawGauge = f; });
    wrap('updateWorldUI', () => G.updateWorldUI, (f) => { G.updateWorldUI = f; });
    wrap('updateWantedHud', () => G.updateWantedHud, (f) => { G.updateWantedHud = f; });
    wrap('renderer.render', () => G.renderer && G.renderer.render, (f) => { G.renderer.render = f; });
    wrap('Audio.update', () => CC.Audio && CC.Audio.update, (f) => { CC.Audio.update = f; });

    const steps = [];
    const N = 900;
    for (let i = 0; i < N; i++) {
      for (const k of order) stats[k].samples.length = 0;
      const t0 = performance.now();
      G.stepFrame(1 / 60);
      const total = performance.now() - t0;
      const row = { i, total };
      for (const k of order) row[k] = stats[k].samples.reduce((a, b) => a + b, 0);
      steps.push(row);
    }

    const summary = order.map((name) => {
      const s = stats[name];
      const samples = steps.map((r) => r[name]);
      const sorted = samples.slice().sort((a, b) => a - b);
      return {
        name,
        avg: +(s.total / N).toFixed(3),
        max: +Math.max.apply(null, samples).toFixed(3),
        p95: +sorted[Math.floor(sorted.length * 0.95)].toFixed(3),
        p99: +sorted[Math.floor(sorted.length * 0.99)].toFixed(3),
        count: s.count
      };
    }).sort((a, b) => b.avg - a.avg);

    const totals = steps.map((r) => r.total);
    const top = totals.map((t, i) => ({ i, total: t })).sort((a, b) => b.total - a.total).slice(0, 12);
    const spikeDetail = top.map((t) => {
      const row = steps[t.i];
      const parts = order.map((k) => ({ k, v: +(row[k] || 0).toFixed(2) }))
        .filter((p) => p.v > 0.05).sort((a, b) => b.v - a.v);
      return { step: t.i, total: +t.total.toFixed(2), parts };
    });

    const avgTotal = totals.reduce((a, b) => a + b, 0) / totals.length;
    const sortedTotals = totals.slice().sort((a, b) => a - b);
    return {
      steps: N,
      avgTotalMs: +avgTotal.toFixed(2),
      medianMs: +sortedTotals[(totals.length / 2) | 0].toFixed(2),
      p95Ms: +sortedTotals[(totals.length * 0.95) | 0].toFixed(2),
      maxMs: +Math.max.apply(null, totals).toFixed(2),
      spikeDetail,
      summary
    };
  });

  console.log(JSON.stringify(out, null, 2));
  await browser.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
