#!/usr/bin/env node
'use strict';

/* Live Chromium/WebGL smoke test for the generated classic-script TEL build.
 * Usage: node tools/test-rocket-tel.js
 * Screenshots: capture/rocket-tel-smoke.png and capture/rocket-tel-fired.png
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const TEMP = '/tmp/opencode';
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/models/v2_rocket.manifest.json'), 'utf8'));
const gltf = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/downloaded_src/v2_rocket/scene.gltf'), 'utf8'));
const bin = fs.readFileSync(path.join(ROOT, 'assets/downloaded_src/v2_rocket/scene.bin'));
gltf.buffers[0].uri = 'data:application/octet-stream;base64,' + bin.toString('base64');

function cachedChromium() {
  const dir = path.join(process.env.HOME || process.env.USERPROFILE || '', '.cache', 'ms-playwright');
  try {
    const candidates = fs.readdirSync(dir)
      .filter(name => /^chromium-\d+$/.test(name))
      .map(name => path.join(dir, name, 'chrome-linux64', 'chrome'))
      .filter(file => fs.existsSync(file))
      .sort();
    return candidates.length ? candidates[candidates.length - 1] : null;
  } catch (_) { return null; }
}

(async () => {
  fs.mkdirSync(TEMP, { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'capture'), { recursive: true });
  const files = [
    'js/vendor/three.min.js',
    'js/vendor/GLTFLoader.js',
    'js/RocketAssets.js',
    'js/AssetLoader.js',
    'RocketLauncherTEL.global.js'
  ];
  const html = '<!doctype html><html><head><meta charset="utf-8"><style>' +
    'html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#9aa99e}' +
    '</style></head><body>' +
    files.map(file => '<script src="' + pathToFileURL(path.join(ROOT, file)).href + '"></script>').join('\n') +
    '</body></html>';
  const testPage = path.join(TEMP, 'rocket-tel-test.html');
  fs.writeFileSync(testPage, html);
  const launchArgs = ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'];
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: launchArgs });
  } catch (error) {
    const executablePath = cachedChromium();
    if (!executablePath) throw error;
    browser = await chromium.launch({ headless: true, executablePath, args: launchArgs });
  }
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(pathToFileURL(testPage).href, { waitUntil: 'load', timeout: 120000 });

  const result = await page.evaluate(async ({ gltfJson, expected }) => {
    const checks = [];
    function assert(condition, label) {
      if (!condition) throw new Error('Assertion failed: ' + label);
      checks.push(label);
    }
    function near(actual, target, epsilon, label) {
      assert(Math.abs(actual - target) <= epsilon,
        label + ' (actual=' + actual + ', expected=' + target + ')');
    }
    function advance(tel, frames) {
      for (let i = 0; i < frames; i++) tel.update(1 / 60);
    }
    function under(parent, child) {
      for (let object = child; object; object = object.parent) if (object === parent) return true;
      return false;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9aa99e);
    const renderer = new THREE.WebGLRenderer({ antialias: false });
    renderer.setPixelRatio(1);
    renderer.setSize(innerWidth, innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false;
    document.body.appendChild(renderer.domElement);
    const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 400);
    camera.position.set(38, 27, 44);
    camera.lookAt(0, 8, 0);
    scene.add(new THREE.HemisphereLight(0xdde8df, 0x414637, 2.1));
    const sun = new THREE.DirectionalLight(0xffe5bd, 2.4);
    sun.position.set(35, 55, 24);
    scene.add(sun);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180),
      new THREE.MeshLambertMaterial({ color: 0x596052, flatShading: true }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    const grid = new THREE.GridHelper(160, 80, 0x747d68, 0x656d5d);
    grid.position.y = 0.012;
    scene.add(grid);

    assert(!!(window.CC && CC.RocketLauncherTEL), 'classic build exposes CC.RocketLauncherTEL');
    assert(typeof CC.RocketLauncherTEL.create === 'function', 'factory is callable');
    assert(CC.AssetLoader.available && CC.GeneratedAssets.models.v2_rocket,
      'offline v2_rocket is registered with AssetLoader');
    const tel = CC.RocketLauncherTEL.create({ scene, name: 'Browser smoke TEL' });
    scene.add(tel.group);
    assert(tel.chassisGroup.parent === tel.group && tel.cabGroup.parent === tel.group &&
      tel.erectorGroup.parent === tel.group, 'required chassis/cab/erector hierarchy');
    assert(tel.wheels.length === 8, 'eight independent wheels');
    assert(new Set(tel.wheels.map(wheel => wheel.rollPivot)).size === 8, 'wheel pivots are independent');
    assert(tel.outriggers.length === 4, 'four hydraulic outriggers');
    assert(tel.hydraulics.length === 2 && tel.hydraulics.every(h => h.stages.length === 3),
      'two three-stage telescoping lift hydraulics');
    assert(Object.keys(tel.textures).length >= 6, 'procedural texture suite exists');
    Object.keys(tel.textures).forEach(key => {
      const texture = tel.textures[key];
      assert(texture.magFilter === THREE.NearestFilter && texture.minFilter === THREE.NearestFilter &&
        texture.generateMipmaps === false && texture.image.width >= 64 && texture.image.width <= 128,
      'pixel texture ' + key + ' is 64–128 nearest/no-mipmap');
    });

    const gltfScene = await new Promise((resolve, reject) => {
      new THREE.GLTFLoader().parse(gltfJson, '', loaded => resolve(loaded.scene), reject);
    });
    const fit = tel.attachRocket(gltfScene);
    near(fit.length, expected.dimensions[2], 0.0002, 'GLTF Box3 normalization fits exact length');
    near(fit.radius, expected.dimensions[0] / 2, 0.0002, 'GLTF Box3 normalization fits exact radius');
    assert(fit.sourceForward[1] === 1 && fit.forwardAxis[2] === 1,
      'source +Y nose is normalized to cradle +Z');
    near(fit.erectorBounds.max[2] - fit.erectorBounds.min[2], fit.length, 0.0001,
      'cradle fit retains exact erector-local length');
    near(fit.erectorBounds.max[0] - fit.erectorBounds.min[0], fit.radius * 2, 0.0001,
      'clamp fit retains exact erector-local width');
    assert(under(tel.erectorGroup, gltfScene), 'loaded glTF is parented below erectorGroup');
    assert(tel.clamps.length === 6 && tel.deflector, 'six adjustable clamp arms and blast deflector');

    tel.deployOutriggers(true);
    advance(tel, 150);
    assert(tel.state.outriggersDeployed && tel.state.outriggerAmount > 0.995,
      'outriggers deploy smoothly to target');
    tel.group.updateMatrixWorld(true);
    tel.outriggers.forEach((unit, index) => {
      const y = unit.pad.getWorldPosition(new THREE.Vector3()).y;
      near(y, 0.12, 0.025, 'deployed footpad ' + index + ' reaches ground');
    });
    tel.setElevation(120);
    near(tel.state.targetElevation, 85, 0, 'elevation input is clamped to 85 degrees');
    advance(tel, 240);
    near(tel.state.elevation, 85, 0.02, 'erector smoothly reaches elevation target');
    near(tel.erectorGroup.rotation.x, -85 * Math.PI / 180, 0.0005,
      'rear hinge rotates nose upward');
    tel.setSpeed(5).setSteering(0.25);
    const rollBefore = tel.wheels[0].rollPivot.rotation.x;
    advance(tel, 10);
    assert(tel.wheels.every(wheel => wheel.rollPivot.rotation.x !== 0) &&
      tel.wheels[0].rollPivot.rotation.x !== rollBefore, 'update animates every wheel');
    near(tel.wheels[0].steeringPivot.rotation.y, 0.25, 0.0001, 'front steering is applied');
    near(tel.wheels[4].steeringPivot.rotation.y, 0, 0.0001, 'rear steering remains fixed');

    tel.group.updateMatrixWorld(true);
    const beforePosition = gltfScene.getWorldPosition(new THREE.Vector3());
    const beforeQuaternion = gltfScene.getWorldQuaternion(new THREE.Quaternion());
    const flying = tel.fireRocket();
    assert(flying === gltfScene && tel.state.fired && tel.state.flight,
      'fireRocket starts flight and marks fired state');
    assert(tel.state.clampsOpen && !tel.state.attached, 'fireRocket opens clamps and unmounts');
    assert(flying.parent === scene && !under(tel.erectorGroup, flying),
      'rocket detaches from erector to world scene');
    scene.updateMatrixWorld(true);
    const afterPosition = flying.getWorldPosition(new THREE.Vector3());
    const afterQuaternion = flying.getWorldQuaternion(new THREE.Quaternion());
    near(afterPosition.distanceTo(beforePosition), 0, 0.0001, 'detach preserves world position');
    near(afterQuaternion.angleTo(beforeQuaternion), 0, 0.0001, 'detach preserves world orientation');
    const launchOrigin = afterPosition.clone();
    advance(tel, 60);
    scene.updateMatrixWorld(true);
    const flightPosition = flying.getWorldPosition(new THREE.Vector3());
    assert(flightPosition.distanceTo(launchOrigin) > 10, 'rocket accelerates forward in flight');
    assert(flightPosition.y > launchOrigin.y + 5, 'flight follows elevated cradle direction');
    assert(tel.smokeParticles.some(particle => particle.alive) &&
      tel.flameParticles.some(particle => particle.alive), 'launch creates live smoke and flame particles');
    assert(tel.launchLight.intensity > 0, 'flickering orange launch light is active');
    renderer.render(scene, camera);

    const replacement = CC.AssetLoader.buildModel('v2_rocket');
    assert(replacement, 'AssetLoader.buildModel returns normalized v2_rocket');
    const refit = tel.reloadRocket(replacement);
    near(refit.length, fit.length, 0.0002, 'reload fits baked rocket to same length');
    near(refit.radius, fit.radius, 0.0002, 'reload fits baked rocket to same radius');
    assert(tel.state.attached && !tel.state.fired && !tel.state.flight && !tel.state.clampsOpen,
      'reload resets attached/fired/flight/clamp state');
    assert(!flying.parent && under(tel.erectorGroup, replacement),
      'reload removes old flight object and mounts replacement');
    advance(tel, 30);
    assert(tel.smokeParticles.every(particle => !particle.alive) &&
      tel.flameParticles.every(particle => !particle.alive), 'reload clears particle pools');
    tel.setElevation(52);
    advance(tel, 210);
    renderer.render(scene, camera);
    window.smokeTEL = tel;
    window.smokeScene = scene;
    window.smokeCamera = camera;
    window.smokeRenderer = renderer;
    return {
      checks,
      fit: {
        length: fit.length,
        radius: fit.radius,
        sourceForward: fit.sourceForward,
        normalizedBounds: fit.normalizedBounds,
        erectorBounds: fit.erectorBounds
      },
      flightDistance: flightPosition.distanceTo(launchOrigin),
      meshCount: (() => { let count = 0; tel.group.traverse(object => { if (object.isMesh) count++; }); return count; })(),
      triangles: renderer.info.render.triangles
    };
  }, { gltfJson: gltf, expected: manifest });

  // Exercise real requestAnimationFrame presentation, not just synchronous math.
  await page.evaluate(() => new Promise(resolve => {
    let frames = 0;
    function frame() {
      smokeTEL.update(1 / 60);
      smokeRenderer.render(smokeScene, smokeCamera);
      if (++frames >= 12) resolve();
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }));
  const readyShot = path.join(ROOT, 'capture/rocket-tel-smoke.png');
  await page.screenshot({ path: readyShot });
  await page.evaluate(() => {
    const rocket = smokeTEL.fireRocket();
    for (let i = 0; i < 12; i++) smokeTEL.update(1 / 60);
    smokeRenderer.render(smokeScene, smokeCamera);
    return !!rocket;
  });
  const firedShot = path.join(ROOT, 'capture/rocket-tel-fired.png');
  await page.screenshot({ path: firedShot });
  await browser.close();

  console.log('ROCKET TEL LIVE SMOKE TEST: PASS');
  console.log('  assertions:', result.checks.length);
  console.log('  rocket length/radius:', result.fit.length.toFixed(5), result.fit.radius.toFixed(5));
  console.log('  source forward:', result.fit.sourceForward.join(','), '=> cradle +Z');
  console.log('  one-second flight distance:', result.flightDistance.toFixed(3));
  console.log('  module meshes:', result.meshCount, '| rendered triangles:', result.triangles);
  console.log('  screenshots:', path.relative(ROOT, readyShot), path.relative(ROOT, firedShot));
  console.log('  console/page errors:', errors.length);
  errors.forEach(error => console.log('    ERROR:', error));
  if (errors.length) process.exit(1);
})().catch(error => {
  console.error('ROCKET TEL LIVE SMOKE TEST FAILED:', error && error.stack || error);
  process.exit(2);
});
