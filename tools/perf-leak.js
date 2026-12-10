/* Long-run leak probe: forced GC + object counts every 5s of game time. */
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');

async function main() {
  const browser = await chromium.launch({
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
      '--js-flags=--expose-gc', '--enable-precise-memory-info']
  });
  const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
  await page.goto(pathToFileURL(path.join(ROOT, 'index.html')).href, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.CC && CC.Game && CC.World && CC.World.terrain &&
    CC.ImageMap && CC.ImageMap.ready && CC.Game.vehicles.coupe, null, { timeout: 240000 });
  await page.evaluate(() => {
    CC.Game.finishStart();
    CC.Game.manualFrame = true;
    CC.Game.renderer.render = function () {};
  });

  const snap = async () => page.evaluate(() => {
    if (window.gc) { window.gc(); window.gc(); }
    const objs = { count: 0, meshes: 0, geoms: new Set(), mats: new Set() };
    CC.Game.scene.traverse((o) => {
      objs.count++;
      if (o.isMesh) { objs.meshes++; if (o.geometry) objs.geoms.add(o.geometry.uuid); if (o.material) objs.mats.add(o.material.uuid); }
    });
    const n = CC.NPCSystem || {};
    const arr = (a) => (a ? a.length : -1);
    return {
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : -1,
      sceneChildren: CC.Game.scene.children.length,
      objs: objs.count, meshes: objs.meshes, geoms: objs.geoms.size, mats: objs.mats.size,
      npc: {
        traffic: arr(n.traffic), buses: arr(n.buses), policeCars: arr(n.policeCars),
        gangCars: arr(n.gangCars), pedestrians: arr(n.pedestrians), dogs: arr(n.dogs),
        critters: arr(n.critters), birds: arr(n.birds), ducks: arr(n.ducks),
        alligators: arr(n.alligators), aircraft: arr(n.aircraft), drones: arr(n.drones),
        watercraft: arr(n.watercraft), shots: arr(n.shots)
      },
      obstacles: arr(CC.World.obstacles),
      particles: CC.World.particles ? (CC.World.particles.pool ? CC.World.particles.pool.length : -1) : -1,
      roads: arr(CC.roadDefs),
      details: CC.Details && CC.Details.signals ? CC.Details.signals.length : -1
    };
  });

  const rows = [];
  rows.push(await snap());
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => { for (let k = 0; k < 300; k++) CC.Game.stepFrame(1 / 60); });
    rows.push(await snap());
  }
  rows.forEach((r, i) => console.log(i * 5 + 's', JSON.stringify(r)));
  await browser.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
