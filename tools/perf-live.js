/* Live (headed, real GPU) frame pacing probe: 45s of normal gameplay. */
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');

(async () => {
  const browser = await chromium.launch({
    headless: false,
    args: ['--window-position=40,40', '--window-size=1152,720',
      '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding']
  });
  const page = await browser.newPage({ viewport: { width: 1152, height: 720 } });
  await page.bringToFront();
  const gpu = await page.evaluate(() => {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    const d = gl && gl.getExtension('WEBGL_debug_renderer_info');
    return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  console.log('gpu:', gpu);
  await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
  console.log('loaded, waiting ready...');
  await page.waitForFunction(() => window.CC && CC.Game && CC.World && CC.World.terrain &&
    CC.ImageMap && CC.ImageMap.ready && CC.Game.vehicles.coupe, null, { timeout: 240000 });
  console.log('ready');
  await page.evaluate(() => {
    CC.Game.finishStart();
    const G = CC.Game;
    const frames = [];
    let renderMs = 0;
    const r = G.renderer;
    const orig = r.render.bind(r);
    r.render = function (a, b) {
      const t0 = performance.now();
      const out = orig(a, b);
      renderMs = performance.now() - t0;
      return out;
    };
    window.__probe = { frames };
    let prev = performance.now();
    let start = prev;
    function loop(now) {
      const dt = now - prev;
      prev = now;
      frames.push({ t: +(now - start).toFixed(0), dt: +dt.toFixed(1), r: +renderMs.toFixed(1), heap: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(0) : 0 });
      renderMs = 0;
      if (now - start < 45000) requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    // Drive the car so traffic/police/chase logic runs.
    const input = () => { CC.Game.readInput = function () {
      return { throttle: 1, steer: Math.sin(performance.now() / 3200) * 0.5, boost: false, handbrake: false, dive: false };
    }; };
    input();
  });
  await page.waitForTimeout(47000);
  const frames = await page.evaluate(() => window.__probe.frames);
  await browser.close();
  await page.context().close().catch(() => {});
  const dts = frames.map((f) => f.dt).sort((a, b) => a - b);
  const avg = frames.reduce((a, f) => a + f.dt, 0) / frames.length;
  console.log('frames', frames.length, 'avg', avg.toFixed(1), 'median', dts[(dts.length / 2) | 0].toFixed(1),
    'p95', dts[(dts.length * 0.95) | 0].toFixed(1), 'p99', dts[(dts.length * 0.99) | 0].toFixed(1),
    'max', dts[dts.length - 1].toFixed(1));
  const bad = frames.filter((f) => f.dt > 60).sort((a, b) => b.dt - a.dt).slice(0, 25);
  console.log('worst frames (t, dt, renderMs, heapMB):');
  bad.forEach((f) => console.log(f.t, f.dt, f.r, f.heap));
  const longSim = frames.filter((f) => f.dt > 60 && f.dt - f.r > 50).sort((a, b) => b.dt - a.dt).slice(0, 15);
  console.log('worst non-render frames:', longSim.map((f) => [f.t, f.dt, f.r, f.heap]));
})().catch((e) => { console.error(e); process.exit(1); });
