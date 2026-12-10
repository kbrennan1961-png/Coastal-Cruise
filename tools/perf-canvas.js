/* HUD canvas 2D cost probe + per-step spike attribution. */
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
  await page.evaluate(() => {
    CC.Game.finishStart();
    CC.Game.manualFrame = true;
    CC.Game.renderer.render = function () {};
  });

  const out = await page.evaluate(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const ops = ['drawImage', 'fillRect', 'clearRect', 'stroke', 'fill', 'arc', 'fillText', 'getImageData'];
    const acc = {};
    ops.forEach((op) => {
      const fn = proto[op];
      acc[op] = { ms: 0, n: 0 };
      proto[op] = function () {
        const t = performance.now();
        try { return fn.apply(this, arguments); }
        finally { const d = performance.now() - t; acc[op].ms += d; acc[op].n++; }
      };
    });
    let hudMs = 0;
    // Time the recurring HUD block by wrapping the canvas ops only is noisy;
    // instead just run and report canvas totals per 60 steps.
    const rows = [];
    for (let i = 0; i < 1200; i++) {
      const t0 = performance.now();
      CC.Game.stepFrame(1 / 60);
      rows.push(performance.now() - t0);
    }
    const perFrameCanvas = {};
    ops.forEach((op) => { perFrameCanvas[op] = { totalMs: +acc[op].ms.toFixed(1), calls: acc[op].n, msPerFrame: +(acc[op].ms / 1200).toFixed(3) }; });
    const sorted = rows.slice().sort((a, b) => a - b);
    return {
      avg: +(rows.reduce((a, b) => a + b, 0) / rows.length).toFixed(3),
      p95: +sorted[(rows.length * 0.95) | 0].toFixed(2),
      p99: +sorted[(rows.length * 0.99) | 0].toFixed(2),
      max: +sorted[rows.length - 1].toFixed(2),
      perFrameCanvas
    };
  });
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
