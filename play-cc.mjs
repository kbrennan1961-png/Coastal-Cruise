import { chromium } from 'playwright-core';

const context = await chromium.launchPersistentContext('/tmp/cc-playwright-profile', {
  headless: true,
  executablePath: '/usr/bin/chromium-browser',
  args: [
    '--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--autoplay-policy=no-user-gesture-required', '--disable-gpu',
  ],
  viewport: { width: 1440, height: 900 },
});
const page = context.pages()[0];
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });

try {
  await page.goto('http://127.0.0.1:5174/', { waitUntil: 'load', timeout: 120000 });

  await page.waitForFunction(() => window.CC && window.CC.Game, null, { timeout: 30000 });
  console.log('Game loaded!');

  await page.screenshot({ path: '/home/kb/.hermes/cache/scratch/cc-main-menu.png' });
  console.log('Main menu screenshot saved');

  await page.waitForTimeout(30000);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: '/home/kb/.hermes/cache/scratch/cc-gameplay.png' });
  console.log('Gameplay screenshot saved');

  const hasAmusement = await page.evaluate(() => {
    return !!window.CC && !!window.CC.AmusementParkPSX && !!window.CC.AmusementParkPSX.state && window.CC.AmusementParkPSX.state.built;
  });
  console.log('Amusement park built:', hasAmusement);

  const stations = await page.evaluate(() => {
    const D = window.CC && window.CC.Details;
    return D ? D.rideStations : [];
  });
  console.log('Ride stations:', JSON.stringify(stations, null, 2));

  await page.evaluate(() => {
    const active = window.CC.Game.vehicles[window.CC.Game.activeKey];
    active.flying = true;
    active.pos.set(-260, 60, -250);
    active.yaw = 0;
    active.pitch = -0.5;
  });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: '/home/kb/.hermes/cache/scratch/cc-from-air.png' });
  console.log('Aerial view saved');

  const parkDetails = await page.evaluate(() => {
    const AP = window.CC.AmusementParkPSX;
    if (!AP || !AP.state) return null;
    const s = AP.state;
    return {
      built: s.built,
      karts: s.karts.length,
      playerRiding: s.playerRiding,
      hasCoaster: !!s.coaster,
      hasParachute: !!s.parachute,
      hasTiltAWhirl: !!s.tiltAWhirl,
      hasFerrisWheel: !!s.ferrisWheel,
      hasMerryGoRound: !!s.merryGoRound,
      hasCalliope: !!s.calliope,
      hasFireworks: !!s.fireworks,
      rideStations: window.CC.Details ? window.CC.Details.rideStations : [],
    };
  });
  console.log('Park details:', JSON.stringify(parkDetails, null, 2));

  await page.evaluate(() => {
    const active = window.CC.Game.vehicles[window.CC.Game.activeKey];
    active.pos.set(-260, 8, -250);
    active.yaw = 0;
    active.pitch = -0.2;
  });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: '/home/kb/.hermes/cache/scratch/cc-park-ground.png' });
  console.log('Ground-level park view saved');

  await page.keyboard.press('e');
  await page.waitForTimeout(2000);

  const ridingKart = await page.evaluate(() => {
    const AP = window.CC.AmusementParkPSX;
    return AP && AP.state && AP.state.playerRiding;
  });
  console.log('Player riding kart:', ridingKart);

  await page.screenshot({ path: '/home/kb/.hermes/cache/scratch/cc-in-kart.png' });
  console.log('In go-kart screenshot saved');

  await page.keyboard.down('w');
  await page.waitForTimeout(5000);
  await page.keyboard.up('w');
  await page.screenshot({ path: '/home/kb/.hermes/cache/scratch/cc-driving-kart.png' });
  console.log('Driving kart screenshot saved');

  const lapInfo = await page.evaluate(() => {
    const AP = window.CC.AmusementParkPSX;
    if (!AP || !AP.state || !AP.state.playerKart) return null;
    const pk = AP.state.playerKart;
    return { lap: pk.lap, u: pk.u, speed: pk.speed };
  });
  console.log('Kart info:', JSON.stringify(lapInfo, null, 2));

  await page.keyboard.press('f');
  await page.waitForTimeout(1000);

  await page.evaluate(() => {
    const active = window.CC.Game.vehicles[window.CC.Game.activeKey];
    active.pos.set(-252, 6, -295);
    active.yaw = 0;
    active.pitch = 0;
  });
  await page.waitForTimeout(1000);
  await page.keyboard.press('e');
  await page.waitForTimeout(3000);

  await page.screenshot({ path: '/home/kb/.hermes/cache/scratch/cc-coaster.png' });
  console.log('Coaster screenshot saved');

  await page.keyboard.press('f');
  await page.waitForTimeout(1000);

  await page.evaluate(() => {
    const active = window.CC.Game.vehicles[window.CC.Game.activeKey];
    active.pos.set(-225, 6, -281);
    active.yaw = 0;
    active.pitch = 0;
  });
  await page.waitForTimeout(1000);
  await page.keyboard.press('e');
  await page.waitForTimeout(3000);

  const ridingParachute = await page.evaluate(() => {
    const AP = window.CC.AmusementParkPSX;
    return AP && AP.state && AP.state.parachute && AP.state.parachute.riding;
  });
  console.log('Riding parachute:', ridingParachute);

  await page.screenshot({ path: '/home/kb/.hermes/cache/scratch/cc-parachute.png' });
  console.log('Parachute screenshot saved');

  await page.keyboard.press('f');
  await page.waitForTimeout(1000);

  // Fly to cartel mansion
  await page.evaluate(() => {
    const active = window.CC.Game.vehicles[window.CC.Game.activeKey];
    active.pos.set(563, 60, -86);
    active.yaw = 0;
    active.pitch = -0.5;
  });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: '/home/kb/.hermes/cache/scratch/cc-cartel-from-air.png' });
  console.log('Cartel mansion aerial saved');

  console.log('Errors:', errors.length > 0 ? errors : 'none');

} catch (err) {
  console.error('Script error:', err.message);
  console.log('Errors:', errors.length > 0 ? errors : 'none');
} finally {
  await context.close();
}
