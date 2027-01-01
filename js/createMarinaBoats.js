/* createMarinaBoats.js
 * Low-poly PSX slip boats + dock slip spawner.
 * Standard "three" import only.
 */
import * as THREE from 'three';

let _woodTex = null;
let _fiberTex = null;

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
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  else tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function woodTexture() {
  if (_woodTex) return _woodTex;
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#8f6a43';
  g.fillRect(0, 0, 64, 64);
  let s = 8831;
  for (let y = 0; y < 64; y += 8) {
    g.fillStyle = (y / 8) % 2 ? 'rgba(61,42,25,0.5)' : 'rgba(176,138,91,0.36)';
    g.fillRect(0, y, 64, 1);
  }
  for (let i = 0; i < 340; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const x = s & 63;
    s = (s * 1664525 + 1013904223) >>> 0;
    const y = s & 63;
    g.fillStyle = (i % 4 === 0) ? 'rgba(52,36,22,0.42)' : 'rgba(190,153,105,0.3)';
    g.fillRect(x, y, 1, 2 + (i % 4));
  }
  g.fillStyle = 'rgba(45,31,19,0.6)';
  for (let x = 11; x < 64; x += 17) g.fillRect(x, 0, 1, 64);
  _woodTex = pixelTex(c, true);
  return _woodTex;
}

function fiberTexture() {
  if (_fiberTex) return _fiberTex;
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  g.fillStyle = '#d8d8d0';
  g.fillRect(0, 0, 64, 64);
  let s = 3413;
  for (let i = 0; i < 420; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const x = s & 63;
    s = (s * 1664525 + 1013904223) >>> 0;
    const y = s & 63;
    const k = (s >>> 8) % 6;
    if (k < 2) g.fillStyle = 'rgba(126,132,130,0.34)';
    else if (k < 4) g.fillStyle = 'rgba(248,248,240,0.32)';
    else g.fillStyle = 'rgba(163,168,162,0.25)';
    g.fillRect(x, y, 1 + (k % 2), 1);
  }
  g.fillStyle = 'rgba(107,116,116,0.38)';
  g.fillRect(0, 30, 64, 1);
  g.fillRect(29, 0, 1, 64);
  _fiberTex = pixelTex(c, true);
  return _fiberTex;
}

function colorOf(v, fallback) {
  if (v == null || v === '') return new THREE.Color(fallback);
  try { return new THREE.Color(v); } catch (e) { return new THREE.Color(fallback); }
}

function bowGeometry(beam, zBack, zTip, yBottomBack, yTopBack, yBottomTip, yTopTip) {
  const hw = beam * 0.5;
  const tipW = 0.07;
  const verts = [
    -hw, yBottomBack, zBack,
     hw, yBottomBack, zBack,
    -hw, yTopBack, zBack,
     hw, yTopBack, zBack,
    -tipW, yBottomTip, zTip,
     tipW, yBottomTip, zTip,
    -tipW, yTopTip, zTip,
     tipW, yTopTip, zTip
  ];
  const idx = [
    2, 3, 7, 2, 7, 6,       // top
    0, 4, 5, 0, 5, 1,       // bottom
    0, 2, 6, 0, 6, 4,       // left
    1, 5, 7, 1, 7, 3,       // right
    0, 1, 3, 0, 3, 2,       // transom
    4, 6, 7, 4, 7, 5        // bow stem
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function addBox(parent, w, h, d, mat, x, y, z, name) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  parent.add(m);
  return m;
}

function addCyl(parent, rt, rb, h, seg, mat, x, y, z, name) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (name) m.name = name;
  parent.add(m);
  return m;
}

function makeFishingSkiff(opts) {
  const g = new THREE.Group();
  g.name = 'MarinaBoatFishingSkiff';
  const hullColor = colorOf(opts.hullColor, '#9e2a2b');
  const stripeColor = colorOf(opts.stripeColor, '#e7e1d0');
  const woodTex = woodTexture();
  const fiberTex = fiberTexture();
  const hullMat = new THREE.MeshStandardMaterial({
    map: fiberTex, color: hullColor, roughness: 0.84, metalness: 0.04,
    flatShading: true, side: THREE.DoubleSide
  });
  hullMat.name = 'skiffPaintedHull';
  const stripeMat = new THREE.MeshStandardMaterial({
    map: fiberTex, color: stripeColor, roughness: 0.82, metalness: 0.05,
    flatShading: true
  });
  stripeMat.name = 'skiffStripe';
  const deckMat = new THREE.MeshStandardMaterial({
    map: woodTex, color: 0xffffff, roughness: 0.9, metalness: 0.03,
    flatShading: true
  });
  deckMat.name = 'skiffWoodDeck';
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x30383b, roughness: 0.72, metalness: 0.28, flatShading: true
  });
  darkMat.name = 'skiffOutboardMetal';
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xb29463, roughness: 0.95, metalness: 0.01, flatShading: true
  });
  ropeMat.name = 'skiffCoiledRope';

  // Main hull body (waterline y = 0).
  addBox(g, 2.3, 0.66, 4.55, hullMat, 0, 0.17, -0.575, 'SkiffHull');
  // Angled bow stem.
  const bow = new THREE.Mesh(bowGeometry(2.3, 1.70, 3.2, -0.10, 0.50, -0.02, 0.86), hullMat);
  bow.name = 'SkiffBow';
  bow.castShadow = true;
  g.add(bow);
  // Coloured side stripe and low gunwales.
  [-1.16, 1.16].forEach(function (sx) {
    addBox(g, 0.05, 0.16, 4.5, stripeMat, sx, 0.38, -0.58, 'SkiffStripe');
    addBox(g, 0.12, 0.18, 4.55, stripeMat, sx * 0.94, 0.67, -0.58, 'SkiffGunwale');
  });
  // Open wooden deck.
  addBox(g, 1.92, 0.08, 4.38, deckMat, 0, 0.54, -0.56, 'SkiffDeck');
  // Bench seats.
  [-1.75, 0.25].forEach(function (z) {
    addBox(g, 1.86, 0.11, 0.45, deckMat, 0, 0.65, z, 'SkiffBench');
    [-0.72, 0.72].forEach(function (x) {
      addBox(g, 0.11, 0.34, 0.38, deckMat, x, 0.42, z, 'SkiffBenchLeg');
    });
  });
  // Aft outboard motor block + lower unit and tiller.
  addBox(g, 0.54, 1.12, 0.46, darkMat, 0, 0.54, -2.96, 'SkiffOutboard');
  addBox(g, 0.62, 0.18, 0.52, stripeMat, 0, 1.14, -2.96, 'SkiffMotorCowling');
  addBox(g, 0.16, 0.42, 0.18, darkMat, 0, -0.03, -3.05, 'SkiffLowerUnit');
  addBox(g, 0.34, 0.08, 0.08, darkMat, 0.28, 0.88, -2.72, 'SkiffTiller');
  // Crate and coiled rope props.
  addBox(g, 0.52, 0.42, 0.5, deckMat, 0.42, 0.8, -0.95, 'SkiffCrate');
  addBox(g, 0.55, 0.05, 0.53, stripeMat, 0.42, 0.9, -0.95, 'SkiffCrateBand');
  const rope = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.055, 5, 9), ropeMat);
  rope.rotation.x = Math.PI / 2;
  rope.position.set(-0.42, 0.64, 0.98);
  rope.name = 'SkiffCoiledRope';
  g.add(rope);

  g.userData.dimensions = { length: 6.4, beam: 2.3, height: 1.4, draft: 0.25 };
  g.userData.type = 'fishing_skiff';
  g.userData.setNightMode = function (isNight) {
    g.userData.isNight = !!isNight;
  };
  return g;
}

function makeCabinCruiser(opts) {
  const g = new THREE.Group();
  g.name = 'MarinaBoatCabinCruiser';
  const hullColor = colorOf(opts.hullColor, '#f4f1de');
  const stripeColor = colorOf(opts.stripeColor, '#244a6d');
  const woodTex = woodTexture();
  const fiberTex = fiberTexture();
  const hullMat = new THREE.MeshStandardMaterial({
    map: fiberTex, color: hullColor, roughness: 0.78, metalness: 0.07,
    flatShading: true, side: THREE.DoubleSide
  });
  hullMat.name = 'cruiserFiberglassHull';
  const stripeMat = new THREE.MeshStandardMaterial({
    map: fiberTex, color: stripeColor, roughness: 0.8, metalness: 0.05,
    flatShading: true
  });
  stripeMat.name = 'cruiserHullStripe';
  const deckMat = new THREE.MeshStandardMaterial({
    map: woodTex, color: 0xd6c8aa, roughness: 0.88, metalness: 0.04,
    flatShading: true
  });
  deckMat.name = 'cruiserAftDeck';
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x4c575d, roughness: 0.55, metalness: 0.4, flatShading: true
  });
  darkMat.name = 'cruiserMetal';
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x294854, emissive: new THREE.Color(0xffc56a),
    emissiveIntensity: 0.04, roughness: 0.4, metalness: 0.08,
    flatShading: true
  });
  windowMat.name = 'cruiserCabinWindows';

  // Step-down fiberglass hull.
  addBox(g, 2.5, 0.72, 5.65, hullMat, 0, 0.14, -0.175, 'CruiserHull');
  const bow = new THREE.Mesh(bowGeometry(2.5, 2.65, 3.5, -0.18, 0.50, 0.04, 1.02), hullMat);
  bow.name = 'CruiserBow';
  bow.castShadow = true;
  g.add(bow);
  // Upper stepped deck / side gunwale.
  addBox(g, 2.25, 0.28, 4.7, hullMat, 0, 0.62, -0.52, 'CruiserUpperHull');
  [-1.26, 1.26].forEach(function (x) {
    addBox(g, 0.045, 0.18, 5.35, stripeMat, x, 0.28, -0.10, 'CruiserHullStripe');
  });
  // Aft swim platform.
  addBox(g, 2.12, 0.11, 0.66, deckMat, 0, 0.47, -3.17, 'CruiserSwimPlatform');
  addBox(g, 2.0, 0.07, 0.35, hullMat, 0, 0.56, -2.90, 'CruiserTransomStep');
  // Aft cockpit deck and bench.
  addBox(g, 1.78, 0.08, 1.42, deckMat, 0, 0.57, -1.78, 'CruiserAftDeck');
  addBox(g, 1.66, 0.11, 0.42, deckMat, 0, 0.74, -2.32, 'CruiserAftBench');

  // Forward wheelhouse cabin.
  addBox(g, 2.05, 0.92, 2.55, hullMat, 0, 1.08, 0.36, 'CruiserCabin');
  // Sloped front windshield and side cabin windows.
  const windshield = addBox(g, 1.72, 0.48, 0.055, windowMat, 0, 1.38, 1.63, 'CruiserWindshield');
  windshield.rotation.x = -0.38;
  [-1.03, 1.03].forEach(function (x) {
    addBox(g, 0.045, 0.34, 0.78, windowMat, x, 1.35, 0.56, 'CruiserSideWindowFront');
    addBox(g, 0.045, 0.32, 0.58, windowMat, x, 1.35, -0.38, 'CruiserSideWindowRear');
  });
  // Roof, radar arch/mast and scanner bar.
  addBox(g, 2.16, 0.12, 2.62, hullMat, 0, 1.61, 0.36, 'CruiserCabinRoof');
  addBox(g, 0.12, 0.34, 0.12, darkMat, 0, 1.82, 0.28, 'CruiserRadarMast');
  addBox(g, 0.74, 0.09, 0.17, darkMat, 0, 2.01, 0.28, 'CruiserRadarBar');
  addCyl(g, 0.045, 0.055, 0.25, 6, darkMat, 0.48, 1.76, 0.82, 'CruiserAntenna');
  // Small bow rail posts.
  [-0.42, 0.42].forEach(function (x) {
    addCyl(g, 0.025, 0.025, 0.38, 5, darkMat, x, 0.98, 2.75, 'CruiserBowRail');
  });

  g.userData.dimensions = { length: 7.0, beam: 2.5, height: 2.1, draft: 0.28 };
  g.userData.type = 'cabin_cruiser';
  g.userData.windowMaterial = windowMat;
  g.userData.setNightMode = function (isNight) {
    const n = !!isNight;
    windowMat.emissiveIntensity = n ? 2.2 : 0.04;
    g.userData.isNight = n;
  };
  return g;
}

export function createMarinaBoat(options = {}) {
  const type = options.type === 'cabin_cruiser' ? 'cabin_cruiser' : 'fishing_skiff';
  const boat = type === 'cabin_cruiser' ? makeCabinCruiser(options) : makeFishingSkiff(options);
  boat.userData.createMarinaBoat = true;
  boat.userData.options = {
    type: type,
    hullColor: options.hullColor,
    stripeColor: options.stripeColor
  };
  boat.userData.setNightMode(!!options.isNight);
  if (CC.StaticBatcher && typeof CC.StaticBatcher.mergeRigid === 'function') {
    const radar = boat.getObjectByName('CruiserRadarBar');
    CC.StaticBatcher.mergeRigid(boat, radar ? [radar] : null);
  }
  return boat;
}

export function populateDockSlips(dockGroup, options = {}) {
  if (!dockGroup) return [];
  const zones = dockGroup.userData && dockGroup.userData.colliders &&
    dockGroup.userData.colliders.boatSlipZones;
  if (!Array.isArray(zones) || !zones.length) return [];

  // Clear any previous spawner boats.
  const existing = dockGroup.userData.mooredBoats || [];
  for (let i = 0; i < existing.length; i++) {
    if (existing[i] && existing[i].parent) existing[i].parent.remove(existing[i]);
  }
  dockGroup.userData.mooredBoats = [];
  dockGroup.userData.boatColliders = [];
  dockGroup.userData._boatBobbers = [];

  let list = options.mooredBoats || options.boats || null;
  if (!Array.isArray(list) || !list.length) {
    list = [
      { slipIndex: 0, type: 'fishing_skiff', hullColor: '#9e2a2b' },
      { slipIndex: 2, type: 'cabin_cruiser', hullColor: '#f4f1de' },
      { slipIndex: 5, type: 'cabin_cruiser', hullColor: '#2b4c7e' },
      { slipIndex: 7, type: 'fishing_skiff', hullColor: '#e09f3e' }
    ];
  }
  const used = new Set();
  const _c = new THREE.Vector3();
  const _corner = new THREE.Vector3();

  list.forEach(function (spec, order) {
    if (!spec || spec.skip === true) return;
    let idx = Number.isFinite(Number(spec.slipIndex)) ? Math.round(Number(spec.slipIndex)) : order;
    idx = Math.max(0, Math.min(zones.length - 1, idx));
    // If a slot is already occupied, leave it empty unless the entry explicitly
    // requested this exact slot in a duplicate list.
    if (used.has(idx)) return;
    used.add(idx);
    const zone = zones[idx];
    if (!zone || typeof zone.getCenter !== 'function') return;
    zone.getCenter(_c);
    const side = zone.side != null ? zone.side : (_c.x >= 0 ? 1 : -1);
    const boat = createMarinaBoat(spec);
    boat.position.set(_c.x, 0, _c.z);
    boat.rotation.order = 'YXZ';
    const bowInward = spec.bowInward === true;
    const outwardYaw = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    boat.rotation.y = bowInward ? -outwardYaw : outwardYaw;
    boat.rotation.z = 0;
    boat.name = (boat.userData.type === 'cabin_cruiser' ? 'CabinCruiser_' : 'FishingSkiff_') + idx;
    boat.userData.slipIndex = idx;
    boat.userData.side = side;
    boat.userData.baseY = 0;
    boat.userData.bobPhase = idx * 1.713 + order * 0.47;
    boat.userData.setNightMode(!!(dockGroup.userData.isNight));
    const hull = new THREE.Box3();
    boat.userData.hullCollider = hull;
    dockGroup.userData.boatColliders.push(hull);
    dockGroup.userData.mooredBoats.push(boat);
    dockGroup.userData._boatBobbers.push({
      boat: boat, phase: boat.userData.bobPhase, hull: hull,
      dims: boat.userData.dimensions
    });
    dockGroup.add(boat);
  });

  function refreshHullBox(entry) {
    const boat = entry.boat;
    const d = entry.dims;
    boat.updateWorldMatrix(true, true);
    const halfL = d.length * 0.5;
    const halfW = d.beam * 0.5;
    entry.hull.makeEmpty();
    for (let ix = -1; ix <= 1; ix += 2) {
      for (let iy = 0; iy <= 1; iy++) {
        for (let iz = -1; iz <= 1; iz += 2) {
          _corner.set(ix * halfW, iy ? d.height : -d.draft, iz * halfL)
            .applyMatrix4(boat.matrixWorld);
          entry.hull.expandByPoint(_corner);
        }
      }
    }
    return entry.hull;
  }

  dockGroup.userData.updateMooredBoats = function (time) {
    const t = Number(time) || 0;
    const list = dockGroup.userData._boatBobbers || [];
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e || !e.boat) continue;
      const bob = Math.sin(t * 2.1 + e.phase) * 0.04;
      const roll = Math.sin(t * 1.8 + e.phase * 1.31) * 0.025;
      e.boat.position.y = bob;
      e.boat.rotation.z = roll;
      refreshHullBox(e);
    }
    return list.length;
  };

  dockGroup.userData.recomputeBoatColliders = function () {
    const list = dockGroup.userData._boatBobbers || [];
    for (let i = 0; i < list.length; i++) refreshHullBox(list[i]);
    return list.length;
  };

  dockGroup.updateMatrixWorld(true);
  dockGroup.userData.updateMooredBoats(0);
  return dockGroup.userData.mooredBoats.slice();
}

export default createMarinaBoat;
