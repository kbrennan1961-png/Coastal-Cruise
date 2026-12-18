#!/usr/bin/env node
/* Headless browser smoke test: boots the game, runs a few seconds of frames,
   and reports console errors, WebGL warnings and basic runtime state. */
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

// Playwright's own browser download may be missing on unsupported distros;
// fall back to any full Chromium build already in the shared Playwright cache.
function cachedChromium() {
  const dir = path.join(process.env.HOME || process.env.USERPROFILE || '', '.cache', 'ms-playwright');
  try {
    const cands = fs.readdirSync(dir)
      .filter(n => /^chromium-\d+$/.test(n))
      .map(n => path.join(dir, n, 'chrome-linux64', 'chrome'))
      .filter(p => fs.existsSync(p))
      .sort();
    return cands.length ? cands[cands.length - 1] : null;
  } catch (e) { return null; }
}

(async () => {
  const launchArgs = [
    '--enable-unsafe-swiftshader',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--autoplay-policy=no-user-gesture-required'
  ];
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: launchArgs });
  } catch (err) {
    const exe = cachedChromium();
    if (!exe) throw err;
    browser = await chromium.launch({ headless: true, executablePath: exe, args: launchArgs });
  }
  const context = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [], warnings = [];
  page.on('console', msg => {
    const t = msg.type(), text = msg.text();
    if (t === 'error') errors.push(text);
    else if (t === 'warning' || t === 'warn') warnings.push(text);
  });
  page.on('pageerror', err => errors.push('pageerror: ' + (err && err.message)));

  const url = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(
    () => window.CC && window.CC.Game && window.CC.Game.renderer && window.CC.bootStage === 'ready',
    null, { timeout: 180000 });

  const stats = await page.evaluate(async () => {
    const start = performance.now();
    let frames = 0;
    await new Promise(resolve => {
      function tick() {
        frames++;
        if (performance.now() - start > 4000) resolve();
        else requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
    const CC = window.CC;
    return {
      bootStage: CC.bootStage,
      fps: Math.round(frames / ((performance.now() - start) / 1000)),
      sceneChildren: CC.Game.scene ? CC.Game.scene.children.length : 0,
      lightingReady: !!(CC.LightingSystem && CC.LightingSystem.ready),
      watercraft: CC.NPCSystem ? CC.NPCSystem.watercraft.length : 0,
      drones: CC.NPCSystem ? CC.NPCSystem.drones.length : 0,
      platoons: CC.NPCSystem ? CC.NPCSystem.platoons.length : 0,
      shaderErrors: CC.Game.renderer && CC.Game.renderer.info
        ? (CC.Game.renderer.info.programs ? CC.Game.renderer.info.programs.length : 0) : 0
    };
  });

  await page.screenshot({ path: path.join(__dirname, '..', 'smoke-test.png') });

  console.log('SMOKE TEST RESULT');
  console.log('  boot:', stats.bootStage, '| fps (headless SwiftShader):', stats.fps);
  console.log('  scene children:', stats.sceneChildren, '| lighting ready:', stats.lightingReady);
  console.log('  watercraft:', stats.watercraft, '| drones:', stats.drones, '| platoons:', stats.platoons, '| shader programs:', stats.shaderErrors);
  console.log('  console errors:', errors.length);
  errors.slice(0, 20).forEach(e => console.log('    ERROR:', e));
  console.log('  console warnings:', warnings.length);
  warnings.slice(0, 20).forEach(w => console.log('    WARN:', w));

  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch(err => { console.error('SMOKE TEST FAILED:', err); process.exit(2); });
