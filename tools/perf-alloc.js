/* Allocation profile during deterministic simulation steps (no renderer). */
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');

async function main() {
  const browser = await chromium.launch({
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  });
  const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
  const cdp = await page.context().newCDPSession(page);
  await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.CC && CC.Game && CC.World && CC.World.terrain &&
    CC.ImageMap && CC.ImageMap.ready && CC.Game.vehicles.coupe, null, { timeout: 240000 });
  await page.evaluate(() => {
    CC.Game.finishStart();
    CC.Game.manualFrame = true;
    CC.Game.renderer.render = function () {};
  });

  await cdp.send('HeapProfiler.enable');
  await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096 });
  await page.evaluate(() => {
    for (let i = 0; i < 1800; i++) CC.Game.stepFrame(1 / 60);
  });
  const { profile } = await cdp.send('HeapProfiler.stopSampling');

  const agg = new Map();
  (function walk(node) {
    const cf = node.callFrame || {};
    const name = (cf.functionName || '(anonymous)') + ' @ ' +
      String(cf.url || '').split('/').pop() + ':' + (cf.lineNumber + 1);
    const self = (node.selfSize || 0);
    if (self > 0) {
      const cur = agg.get(name) || { bytes: 0, count: 0 };
      cur.bytes += self;
      cur.count += 1;
      agg.set(name, cur);
    }
    (node.children || []).forEach(walk);
  })(profile.head);

  const top = Array.from(agg.entries()).sort((a, b) => b[1].bytes - a[1].bytes).slice(0, 40);
  console.log('total sampled MB:', (profile.samples.reduce((a, s) => a + (s.size || 0), 0) / 1048576).toFixed(1));
  for (const [name, v] of top) {
    console.log((v.bytes / 1048576).toFixed(2).padStart(9) + ' MB  ' + String(v.count).padStart(6) + '  ' + name);
  }
  await browser.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
