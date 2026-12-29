/* MarinaDock.js
 * Low-poly 1998 PSX Harbor Marina dock & fuel pier.
 * Standard "three" import only.
 */
import * as THREE from 'three';
import { populateDockSlips } from './createMarinaBoats.js';

const DECK_TOP = 1.12;
const WALK_W = 3.2;
const WALK_LEN = 58.0;
const SLIP_GAP = 1.5;
const FUEL_START = 46.0;
const FUEL_END = 58.0;
const FUEL_W = 11.0;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function pixelTex(canvas, repeat) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function createDeckTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#96734d';
  g.fillRect(0, 0, 64, 64);
  let s = 5521;
  for (let i = 0; i < 480; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const x = s & 63;
    s = (s * 1664525 + 1013904223) >>> 0;
    const y = s & 63;
    const k = (s >>> 8) % 7;
    if (k < 2) g.fillStyle = 'rgba(67,48,31,0.45)';
    else if (k < 4) g.fillStyle = 'rgba(177,146,105,0.32)';
    else if (k === 4) g.fillStyle = 'rgba(81,95,86,0.30)';
    else g.fillStyle = 'rgba(118,91,63,0.28)';
    g.fillRect(x, y, 1, 1 + (k % 3));
  }
  // Plank seams and nail heads.
  g.fillStyle = 'rgba(47,34,23,0.64)';
  for (let y = 8; y < 64; y += 16) g.fillRect(0, y, 64, 1);
  g.fillStyle = 'rgba(39,29,20,0.78)';
  [[6, 4], [22, 4], [40, 4], [58, 4], [14, 20], [33, 20], [52, 20],
   [7, 36], [27, 36], [46, 36], [17, 52], [38, 52], [59, 52]].forEach(function (p) {
    g.fillRect(p[0], p[1], 2, 2);
  });
  return pixelTex(c, true);
}

function createMetalTexture() {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#5c666b';
  g.fillRect(0, 0, 64, 64);
  let s = 8813;
  for (let i = 0; i < 360; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const x = s & 63;
    s = (s * 1664525 + 1013904223) >>> 0;
    const y = s & 63;
    const k = (s >>> 8) % 7;
    if (k < 3) g.fillStyle = 'rgba(31,38,42,0.42)';
    else if (k < 5) g.fillStyle = 'rgba(153,161,161,0.30)';
    else g.fillStyle = 'rgba(110,74,48,0.26)';
    g.fillRect(x, y, 1, 1);
  }
  g.fillStyle = 'rgba(34,40,43,0.55)';
  g.fillRect(0, 21, 64, 1);
  g.fillRect(0, 44, 64, 1);
  return pixelTex(c, true);
}

function createSignTexture(title, sub, bg, fg) {
  const c = makeCanvas(256, 64);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = bg || '#1c3f55';
  g.fillRect(0, 0, 256, 64);
  g.strokeStyle = fg || '#f4e9c8';
  g.lineWidth = 4;
  g.strokeRect(4, 4, 248, 56);
  g.fillStyle = fg || '#f4e9c8';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 34;
  while (size > 10) {
    g.font = '900 ' + size + 'px "Arial Narrow", "DejaVu Sans Condensed", Impact, sans-serif';
    if (g.measureText(title).width <= 232) break;
    size--;
  }
  g.fillText(title, 128, 23);
  g.font = '700 16px Arial, sans-serif';
  g.fillText(sub || '', 128, 48);
  return pixelTex(c, false);
}

function box(parent, w, h, d, mat, x, y, z, name) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  parent.add(m);
  return m;
}

function cyl(parent, rt, rb, h, seg, mat, x, y, z, name) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (name) m.name = name;
  parent.add(m);
  return m;
}

export function createMarinaDock(options = {}) {
  const slipPairs = Math.max(1, Math.min(6, Math.round(Number(options.slipPairs) || 4)));
  const slipWidth = Number(options.slipWidth) > 2 ? Number(options.slipWidth) : 8.0;
  const fingerLength = Number(options.fingerLength) > 2 ? Number(options.fingerLength) : 8.5;
  const hasFuelCanopy = options.hasFuelCanopy !== false;
  const hasShoreShack = options.hasShoreShack !== false;

  const group = new THREE.Group();
  group.name = options.name || 'HarborMarinaDock';
  group.userData.isDock = true;

  const deckTex = createDeckTexture();
  deckTex.repeat.set(2, 10);
  const metalTex = createMetalTexture();
  metalTex.repeat.set(2, 2);

  const deckMat = new THREE.MeshStandardMaterial({
    map: deckTex, color: 0xffffff, roughness: 0.9, metalness: 0.03,
    flatShading: true
  });
  deckMat.name = 'marinaDockWoodDeck';
  const timberMat = new THREE.MeshStandardMaterial({
    map: deckTex, color: 0x7d6850, roughness: 0.94, metalness: 0.02,
    flatShading: true
  });
  timberMat.name = 'marinaDockWeatheredTimber';
  const metalMat = new THREE.MeshStandardMaterial({
    map: metalTex, color: 0x9ca6aa, roughness: 0.62, metalness: 0.48,
    flatShading: true
  });
  metalMat.name = 'marinaDockGalvanizedMetal';
  const darkMetalMat = new THREE.MeshStandardMaterial({
    map: metalTex, color: 0x4a555b, roughness: 0.7, metalness: 0.45,
    flatShading: true
  });
  darkMetalMat.name = 'marinaDockDarkMetal';
  const redMat = new THREE.MeshStandardMaterial({
    map: metalTex, color: 0xa53932, roughness: 0.74, metalness: 0.18,
    flatShading: true
  });
  redMat.name = 'marinaDockRedPaint';
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xe8e1cf, roughness: 0.86, metalness: 0.04, flatShading: true
  });
  creamMat.name = 'marinaDockCreamTrim';
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xb09161, roughness: 0.96, metalness: 0.01, flatShading: true
  });
  ropeMat.name = 'marinaDockMooringRope';

  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffe2a8, emissive: new THREE.Color(0xffb84d),
    emissiveIntensity: 0.07, roughness: 0.46, metalness: 0.05,
    flatShading: true
  });
  lampMat.name = 'marinaDockLanternGlow';
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x35525c, emissive: new THREE.Color(0xffc46a),
    emissiveIntensity: 0.04, roughness: 0.42, metalness: 0.06,
    flatShading: true
  });
  windowMat.name = 'marinaDockShackWindowGlow';
  const pumpPanelMat = new THREE.MeshStandardMaterial({
    color: 0x1f4a55, emissive: new THREE.Color(0x37d7d0),
    emissiveIntensity: 0.06, roughness: 0.5, metalness: 0.15,
    flatShading: true
  });
  pumpPanelMat.name = 'marinaDockPumpDisplay';

  const fuelSignTex = createSignTexture('MARINE FUEL', 'GASOLINE · DIESEL · ICE', '#1f4e66', '#f6edcf');
  const fuelSignMat = new THREE.MeshStandardMaterial({
    map: fuelSignTex, emissiveMap: fuelSignTex,
    emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.05,
    roughness: 0.8, metalness: 0.05, flatShading: true
  });
  fuelSignMat.name = 'marinaDockFuelSign';
  const shackSignTex = createSignTexture('HARBOR MARINA', 'FUEL · ICE · BAIT', '#2d4e5d', '#f3e8c6');
  const shackSignMat = new THREE.MeshStandardMaterial({
    map: shackSignTex, emissiveMap: shackSignTex,
    emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.04,
    roughness: 0.85, metalness: 0.04, flatShading: true
  });
  shackSignMat.name = 'marinaDockShackSign';

  const nightMats = [
    { mat: lampMat, night: 2.0, day: 0.07 },
    { mat: windowMat, night: 2.0, day: 0.04 },
    { mat: pumpPanelMat, night: 1.3, day: 0.06 },
    { mat: fuelSignMat, night: 0.9, day: 0.05 },
    { mat: shackSignMat, night: 0.8, day: 0.04 }
  ];

  /* ---------- main walkway + pilings ---------- */
  box(group, WALK_W, 0.20, WALK_LEN, deckMat,
    0, DECK_TOP - 0.10, WALK_LEN * 0.5, 'MarinaMainWalkway');
  [-1.52, 1.52].forEach(function (x) {
    box(group, 0.10, 0.18, WALK_LEN, timberMat,
      x, DECK_TOP - 0.27, WALK_LEN * 0.5, 'MarinaWalkwayStringer');
  });
  for (let z = 1.6; z <= 56.0; z += 4.4) {
    [-1.72, 1.72].forEach(function (x) {
      cyl(group, 0.15, 0.18, 2.4, 6, timberMat,
        x, 0.28, z, 'MarinaDockPiling');
    });
  }
  // Low wooden edge kerbs along the main walkway.
  [-1.52, 1.52].forEach(function (x) {
    box(group, 0.14, 0.12, WALK_LEN, timberMat,
      x, DECK_TOP + 0.06, WALK_LEN * 0.5, 'MarinaWalkwayKerb');
  });

  /* ---------- slip finger piers + 8 slip trigger boxes ---------- */
  const rowStart = 5.25;
  const rowSpacing = slipWidth + SLIP_GAP;
  const rows = [];
  for (let i = 0; i < slipPairs; i++) rows.push(rowStart + i * rowSpacing);
  const fingerZ = [];
  for (let i = 0; i < rows.length; i++) {
    fingerZ.push(rows[i] - (slipWidth * 0.5 + SLIP_GAP * 0.5));
  }
  fingerZ.push(rows[rows.length - 1] + slipWidth * 0.5 + SLIP_GAP * 0.5);

  fingerZ.forEach(function (fz) {
    [-1, 1].forEach(function (side) {
      const cx = side * (WALK_W * 0.5 + fingerLength * 0.5);
      const finger = box(group, fingerLength, 0.18, 1.15, deckMat,
        cx, DECK_TOP - 0.09, fz, 'MarinaFingerPier');
      finger.userData.side = side;
      // Outer support posts on each finger tip.
      [-0.34, 0.34].forEach(function (dz) {
        cyl(group, 0.13, 0.16, 2.3, 6, timberMat,
          side * (WALK_W * 0.5 + fingerLength - 0.15), 0.25, fz + dz,
          'MarinaFingerPiling');
      });
      // A mooring cleat near the walkway end.
      box(group, 0.12, 0.34, 0.28, metalMat,
        side * (WALK_W * 0.5 + 0.75), DECK_TOP + 0.11, fz, 'MarinaMooringCleat');
    });
  });

  const boatSlipZones = [];
  for (let r = 0; r < rows.length; r++) {
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? 1 : -1;
      const z = rows[r];
      const xInner = WALK_W * 0.5;
      const xOuter = WALK_W * 0.5 + fingerLength;
      const x0 = side > 0 ? xInner : -xOuter;
      const x1 = side > 0 ? xOuter : -xInner;
      const zone = new THREE.Box3(
        new THREE.Vector3(x0, -0.4, z - slipWidth * 0.5),
        new THREE.Vector3(x1, 2.8, z + slipWidth * 0.5)
      );
      zone.slipIndex = boatSlipZones.length;
      zone.side = side;
      zone.row = rows[r];
      zone.zCenter = z;
      zone.xCenter = side * (xInner + fingerLength * 0.5);
      zone.rotationY = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      boatSlipZones.push(zone);
    }
  }

  /* ---------- widened fuel pier at the outer end ---------- */
  box(group, FUEL_W, 0.22, FUEL_END - FUEL_START, deckMat,
    0, DECK_TOP - 0.11, (FUEL_START + FUEL_END) * 0.5, 'MarinaFuelPierDeck');
  [-FUEL_W * 0.5 + 0.22, FUEL_W * 0.5 - 0.22].forEach(function (x) {
    box(group, 0.18, 0.20, FUEL_END - FUEL_START, timberMat,
      x, DECK_TOP - 0.26, (FUEL_START + FUEL_END) * 0.5, 'MarinaFuelPierBeam');
  });
  [47.2, 52.0, 57.0].forEach(function (z) {
    [-5.15, 5.15].forEach(function (x) {
      cyl(group, 0.17, 0.20, 2.6, 6, timberMat,
        x, 0.28, z, 'MarinaFuelPierPiling');
    });
  });

  // Low-poly fuel pumps with hoses and illuminated display panels.
  [-2.55, 2.55].forEach(function (px) {
    const pz = 54.1;
    box(group, 0.78, 0.18, 0.72, creamMat, px, DECK_TOP + 0.09, pz, 'MarinaFuelPumpBase');
    box(group, 0.66, 1.15, 0.52, creamMat, px, DECK_TOP + 0.75, pz, 'MarinaFuelPump');
    box(group, 0.74, 0.20, 0.60, redMat, px, DECK_TOP + 1.40, pz, 'MarinaFuelPumpTop');
    const panel = box(group, 0.36, 0.28, 0.035, pumpPanelMat,
      px, DECK_TOP + 1.02, pz + 0.275, 'MarinaFuelPumpPanel');
    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 4, 8, Math.PI * 1.25), darkMetalMat);
    hose.position.set(px + (px > 0 ? 0.43 : -0.43), DECK_TOP + 0.72, pz);
    hose.rotation.y = Math.PI / 2;
    hose.name = 'MarinaFuelHose';
    group.add(hose);
    cyl(group, 0.035, 0.035, 0.42, 5, darkMetalMat,
      px + (px > 0 ? 0.62 : -0.62), DECK_TOP + 0.58, pz + 0.10, 'MarinaFuelNozzle');
    box(group, 0.92, 0.12, 0.70, darkMetalMat, px, DECK_TOP + 1.52, pz, 'MarinaFuelPumpCap');
  });

  if (hasFuelCanopy) {
    const roofY = DECK_TOP + 3.35;
    [[-4.55, 48.4], [4.55, 48.4], [-4.55, 55.6], [4.55, 55.6]].forEach(function (p) {
      cyl(group, 0.15, 0.18, 3.35, 6, metalMat,
        p[0], DECK_TOP + 1.675, p[1], 'MarinaCanopyPost');
    });
    box(group, 10.4, 0.24, 8.6, redMat, 0, roofY + 0.12, 52.0, 'MarinaFuelCanopyRoof');
    box(group, 10.65, 0.18, 8.85, creamMat, 0, roofY + 0.02, 52.0, 'MarinaFuelCanopyFascia');
    // Underside tube lights.
    [[-2.4, 50.6], [2.4, 50.6], [0, 53.7]].forEach(function (p) {
      box(group, 0.95, 0.10, 0.22, lampMat, p[0], roofY - 0.05, p[1], 'MarinaCanopyLamp');
    });
    // Fuel sign planes facing out over the water and back toward shore.
    const fuelSignFront = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.15), fuelSignMat);
    fuelSignFront.position.set(0, roofY - 0.35, 56.39);
    fuelSignFront.name = 'MarinaFuelSignFront';
    group.add(fuelSignFront);
    const fuelSignBack = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.15), fuelSignMat);
    fuelSignBack.position.set(0, roofY - 0.35, 47.61);
    fuelSignBack.rotation.y = Math.PI;
    fuelSignBack.name = 'MarinaFuelSignBack';
    group.add(fuelSignBack);
  }

  /* ---------- optional shore shack ---------- */
  const shackX = -6.4, shackZ = -4.5;
  if (hasShoreShack) {
    const sg = new THREE.Group();
    sg.name = 'MarinaShoreShack';
    sg.position.set(shackX, 0, shackZ);
    const baseY = 1.06;
    const wallMat = new THREE.MeshStandardMaterial({
      map: deckTex, color: 0xc6b99b, roughness: 0.9, metalness: 0.03,
      flatShading: true
    });
    wallMat.name = 'marinaShackWall';
    const roofMat = new THREE.MeshStandardMaterial({
      map: metalTex, color: 0x6c4c45, roughness: 0.8, metalness: 0.22,
      flatShading: true
    });
    roofMat.name = 'marinaShackRoof';
    box(sg, 4.2, 2.85, 3.25, wallMat, 0, baseY + 1.425, 0, 'MarinaShackWalls');
    box(sg, 4.8, 0.24, 3.85, roofMat, 0, baseY + 2.97, 0, 'MarinaShackRoof');
    box(sg, 4.55, 0.14, 3.6, creamMat, 0, baseY + 2.82, 0, 'MarinaShackTrim');
    // Door facing main walkway (+X) and a framed window facing the dock (+Z).
    box(sg, 0.10, 2.05, 0.95, darkMetalMat, 2.12, baseY + 1.025, -0.35, 'MarinaShackDoor');
    box(sg, 0.10, 0.10, 0.95, creamMat, 2.14, baseY + 2.08, -0.35, 'MarinaShackDoorHeader');
    box(sg, 1.25, 0.82, 0.10, windowMat, -0.45, baseY + 1.55, 1.63, 'MarinaShackWindow');
    box(sg, 1.42, 0.10, 0.13, creamMat, -0.45, baseY + 1.99, 1.64, 'MarinaShackWindowTop');
    box(sg, 1.42, 0.10, 0.13, creamMat, -0.45, baseY + 1.11, 1.64, 'MarinaShackWindowSill');
    // Shack sign on the +X wall facing the main dock.
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.82), shackSignMat);
    sign.position.set(2.14, baseY + 2.38, 0.55);
    sign.rotation.y = Math.PI / 2;
    sign.name = 'MarinaShackSign';
    sg.add(sign);
    group.add(sg);
  }

  /* ---------- dock lanterns ---------- */
  [8.0, 20.0, 32.0, 43.0].forEach(function (z, i) {
    const x = i % 2 === 0 ? 1.62 : -1.62;
    cyl(group, 0.055, 0.075, 2.25, 6, darkMetalMat,
      x, DECK_TOP + 1.08, z, 'MarinaLanternPost');
    box(group, 0.26, 0.24, 0.26, darkMetalMat, x, DECK_TOP + 2.26, z, 'MarinaLanternCap');
    box(group, 0.18, 0.22, 0.18, lampMat, x, DECK_TOP + 2.13, z, 'MarinaLantern');
  });

  /* ---------- collider data ---------- */
  const minY = -0.5, maxY = 4.0;
  const fuelZones = [
    new THREE.Box3(new THREE.Vector3(-5.5, minY, 58.0), new THREE.Vector3(5.5, maxY, 62.5)),
    new THREE.Box3(new THREE.Vector3(-8.0, minY, 46.0), new THREE.Vector3(-5.5, maxY, 62.5)),
    new THREE.Box3(new THREE.Vector3(5.5, minY, 46.0), new THREE.Vector3(8.0, maxY, 62.5))
  ];
  fuelZones[0].name = 'FUEL_ZONE_END';
  fuelZones[1].name = 'FUEL_ZONE_LEFT_BUFFER';
  fuelZones[2].name = 'FUEL_ZONE_RIGHT_BUFFER';

  const colliders = {
    boatSlipZones: boatSlipZones,
    fuelZones: fuelZones,
    FUEL_ZONE: fuelZones,
    walkwayBox: new THREE.Box3(
      new THREE.Vector3(-WALK_W * 0.5, -0.5, 0),
      new THREE.Vector3(WALK_W * 0.5, DECK_TOP + 0.3, WALK_LEN)
    ),
    fuelPierBox: new THREE.Box3(
      new THREE.Vector3(-FUEL_W * 0.5, -0.5, FUEL_START),
      new THREE.Vector3(FUEL_W * 0.5, DECK_TOP + 0.3, FUEL_END)
    ),
    shackBox: hasShoreShack ? new THREE.Box3(
      new THREE.Vector3(shackX - 2.1, 0, shackZ - 1.62),
      new THREE.Vector3(shackX + 2.1, 4.2, shackZ + 1.62)
    ) : null
  };
  group.userData.colliders = colliders;
  group.userData.FUEL_ZONE = fuelZones;
  group.userData.fuelZones = fuelZones;
  group.userData.boatSlipZones = boatSlipZones;

  group.userData.isNight = options.isNight === true;
  group.userData.slipPairs = slipPairs;
  group.userData.slipWidth = slipWidth;
  group.userData.fingerLength = fingerLength;

  function setNightMode(isNight) {
    const n = !!isNight;
    group.userData.isNight = n;
    for (let i = 0; i < nightMats.length; i++) {
      const e = nightMats[i];
      e.mat.emissiveIntensity = n ? e.night : e.day;
    }
    const boats = group.userData.mooredBoats || [];
    for (let i = 0; i < boats.length; i++) {
      const b = boats[i];
      if (b && b.userData && typeof b.userData.setNightMode === 'function') {
        b.userData.setNightMode(n);
      }
    }
  }

  function update(time, dt) {
    if (typeof group.userData.updateMooredBoats === 'function') {
      group.userData.updateMooredBoats(time);
    }
    // Slow radar scanner rotation on cabin cruisers.
    const boats = group.userData.mooredBoats || [];
    for (let i = 0; i < boats.length; i++) {
      const b = boats[i];
      if (!b || b.userData.type !== 'cabin_cruiser') continue;
      const radar = b.getObjectByName('CruiserRadarBar');
      if (radar) radar.rotation.y = (Number(time) || 0) * 1.8 + i;
    }
  }

  group.userData.setNightMode = setNightMode;
  group.userData.update = update;
  group.userData.updateMooredBoats = function () {};

  // Moored boats, using the slip trigger boxes created above.
  populateDockSlips(group, {
    mooredBoats: options.mooredBoats || undefined,
    boats: options.boats || undefined
  });

  setNightMode(group.userData.isNight);
  update(0, 0);

  group.userData.dispose = function () {
    const geos = new Set();
    const mats = new Set();
    const texs = new Set([deckTex, metalTex, fuelSignTex, shackSignTex]);
    group.traverse(function (o) {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) {
        const list = Array.isArray(o.material) ? o.material : [o.material];
        list.forEach(function (m) { mats.add(m); });
      }
    });
    geos.forEach(function (g) { g.dispose(); });
    mats.forEach(function (m) {
      if (m.map) texs.add(m.map);
      if (m.emissiveMap) texs.add(m.emissiveMap);
      m.dispose();
    });
    texs.forEach(function (t) { if (t && t.dispose) t.dispose(); });
    if (group.parent) group.parent.remove(group);
  };

  if (options.position) {
    const p = options.position;
    if (Array.isArray(p)) group.position.set(Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0);
    else group.position.set(Number(p.x) || 0, Number(p.y) || 0, Number(p.z) || 0);
  }
  if (options.rotationY != null) group.rotation.y = Number(options.rotationY) || 0;
  if (options.scale != null && Number(options.scale) > 0) group.scale.setScalar(Number(options.scale));

  group.updateMatrixWorld(true);
  group.userData.recomputeBoatColliders && group.userData.recomputeBoatColliders();
  return group;
}

export default createMarinaDock;
