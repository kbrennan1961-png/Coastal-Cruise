/* Measure explicit render cost at several pixel ratios on the real GPU. */
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');

(async () => {
  const browser = await chromium.launch({ headless: false, args: ['--window-position=40,40', '--window-size=1152,720'] });
  const page = await browser.newPage({ viewport: { width: 1152, height: 720 } });
  await page.bringToFront();
  await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.CC && CC.Game && CC.World && CC.World.terrain &&
    CC.ImageMap && CC.ImageMap.ready && CC.Game.vehicles.coupe, null, { timeout: 240000 });
  const out = await page.evaluate(() => {
    const G = CC.Game, r = G.renderer;
    G.finishStart();
    G.manualFrame = true;
    for (let i = 0; i < 60; i++) G.stepFrame(1 / 60);
    const gpu = (() => {
      const gl = r.getContext(); const d = gl.getExtension('WEBGL_debug_renderer_info');
      return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?';
    })();
    function bench(n) {
      r.render(G.scene, G.camera);
      const t0 = performance.now();
      for (let i = 0; i < n; i++) r.render(G.scene, G.camera);
      const ms = (performance.now() - t0) / n;
      return { ms: +ms.toFixed(2), calls: r.info.render.calls, tris: r.info.render.triangles };
    }
    const res = { gpu, ratios: [], culls: [] };
    [1, 0.85, 0.7, 0.6, 0.5].forEach((ratio) => {
      r.setPixelRatio(ratio);
      r.setSize(window.innerWidth, window.innerHeight);
      res.ratios.push({ ratio, ...bench(8) });
    });
    r.setPixelRatio(1); r.setSize(window.innerWidth, window.innerHeight);

    const n = CC.NPCSystem;
    const saveVis = [];
    function test(label, roots) {
      const state = [];
      roots.forEach((root) => {
        root.traverse((o) => { if (o.isMesh) { state.push([o, o.visible]); o.visible = false; } });
      });
      const b = bench(3);
      state.forEach(([o, v]) => { o.visible = v; });
      res.culls.push({ label, calls: b.calls, tris: b.tris, saved: res.ratios[0].calls - b.calls });
    }
    test('staticBatches', CC.StaticBatcher.merged || []);
    test('pedestrians', n.pedestrians.filter((p) => p.group && p.group.visible).map((p) => p.group));
    test('npcVehicles', [].concat(n.traffic, n.buses, n.policeCars, n.gangCars).filter((c) => c.group && c.group.visible).map((c) => c.group));
    return res;
  });
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
