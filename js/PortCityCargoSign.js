/* PortCityCargoSign.js
 * 1998 PSX-style rooftop harbor sign reading "PORT CITY CARGO TERMINAL".
 *
 * Reusable Three.js module. Origin (0, 0, 0) is the bottom center of the eight
 * roof mounting base plates so the asset snaps flush onto a roof.
 *
 * API:
 *   const sign = createPortCityCargoSign({ dockLabel: 'DOCK 4', includeColliders: true });
 *   scene.add(sign);
 *   sign.mountOnBuilding(roofMeshOrBox, { x: 0, z: 0 }, rotationY);
 *   sign.setNightMode(isNight);
 *   sign.update(deltaTime);
 */
(function () {
  'use strict';

  const CC = (window.CC = window.CC || {});
  const THREE = window.THREE;
  if (!CC || !THREE) return;

  const CAB_W = 11.2, CAB_H = 3.8, CAB_D = 0.7;
  const CAB_BOTTOM = 2.2, CAB_CY = CAB_BOTTOM + CAB_H * 0.5; // 4.1
  const FLAG_W = 3.4, FLAG_H = 2.0, FLAG_D = 0.55;
  const FLAG_BOTTOM = 5.4, FLAG_CY = FLAG_BOTTOM + FLAG_H * 0.5; // 6.4
  const FLAG_Z = 0.18;
  const DOCK_W = 3.8, DOCK_H = 0.65, DOCK_D = 0.45;
  const DOCK_BOTTOM = 1.65, DOCK_CY = DOCK_BOTTOM + DOCK_H * 0.5; // 1.975
  const POST_H = 2.2;
  const POST_XS = [-4.6, -1.5, 1.5, 4.6];
  const FRONT_POST_Z = 0.2;
  const REAR_FOOT_Z = -1.6;
  const PLATE = 0.55, PLATE_H = 0.14;
  const ANCHOR_DEPTH = 0.35;

  let steelTexCache = null;
  let cabinetTexCache = null;
  let backTexCache = null;
  let anchorTexCache = null;
  let faceTexCache = null;
  let flagTexCache = null;
  const dockTexCache = Object.create(null);

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function pixelTexture(canvas, repeat) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  function fitText(g, text, maxSize, maxWidth, family, weight) {
    let size = maxSize;
    do {
      g.font = (weight || '900') + ' ' + size + 'px ' + family;
      if (g.measureText(text).width <= maxWidth) break;
      size--;
    } while (size > 8);
    g.font = (weight || '900') + ' ' + size + 'px ' + family;
    return size;
  }

  /* ---------- procedural textures ---------- */
  function createSteelTexture() {
    if (steelTexCache) return steelTexCache;
    const c = makeCanvas(64, 64);
    const g = c.getContext('2d');
    g.fillStyle = '#383d42';
    g.fillRect(0, 0, 64, 64);
    let seed = 39171;
    for (let i = 0; i < 760; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = seed % 64;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = seed % 64;
      const k = (seed >>> 11) % 12;
      if (k === 0) g.fillStyle = 'rgba(130,79,45,0.46)';       // coastal rust
      else if (k === 1) g.fillStyle = 'rgba(158,98,55,0.34)';
      else if (k < 4) g.fillStyle = 'rgba(16,19,21,0.48)';     // salt grime
      else if (k < 7) g.fillStyle = 'rgba(89,97,104,0.34)';    // worn steel
      else if (k < 9) g.fillStyle = 'rgba(190,198,200,0.12)';  // salt bloom
      else g.fillStyle = 'rgba(46,52,57,0.35)';
      g.fillRect(x, y, 1, 1 + (k & 1));
    }
    g.fillStyle = 'rgba(14,16,18,0.35)';
    g.fillRect(8, 5, 1, 23); g.fillRect(27, 21, 1, 27);
    g.fillRect(44, 11, 1, 19); g.fillRect(55, 35, 2, 18);
    steelTexCache = pixelTexture(c, true);
    steelTexCache.name = 'portCityWeatheredSteel';
    return steelTexCache;
  }

  function createCabinetTexture() {
    if (cabinetTexCache) return cabinetTexCache;
    const c = makeCanvas(64, 64);
    const g = c.getContext('2d');
    g.fillStyle = '#464a4f';
    g.fillRect(0, 0, 64, 64);
    let seed = 55213;
    for (let i = 0; i < 560; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = seed % 64;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = seed % 64;
      const k = (seed >>> 10) % 10;
      if (k === 0) g.fillStyle = 'rgba(120,74,42,0.37)';
      else if (k < 3) g.fillStyle = 'rgba(16,18,21,0.42)';
      else if (k < 6) g.fillStyle = 'rgba(86,94,100,0.28)';
      else g.fillStyle = 'rgba(31,35,39,0.35)';
      g.fillRect(x, y, 1, 1 + (k & 1));
    }
    cabinetTexCache = pixelTexture(c, true);
    cabinetTexCache.name = 'portCityRustedIndustrialFrame';
    return cabinetTexCache;
  }

  function createBackTexture() {
    if (backTexCache) return backTexCache;
    const c = makeCanvas(64, 64);
    const g = c.getContext('2d');
    g.fillStyle = '#2a2e33';
    g.fillRect(0, 0, 64, 64);
    for (let x = 0; x < 64; x++) {
      const r = x % 8;
      if (r === 0) g.fillStyle = 'rgba(9,11,13,0.56)';
      else if (r === 1) g.fillStyle = 'rgba(70,76,81,0.36)';
      else if (r === 6) g.fillStyle = 'rgba(23,26,29,0.32)';
      else if (r === 7) g.fillStyle = 'rgba(54,60,64,0.23)';
      else continue;
      g.fillRect(x, 0, 1, 64);
    }
    let seed = 77129;
    for (let i = 0; i < 160; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = seed % 64;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = seed % 64;
      g.fillStyle = i % 6 === 0 ? 'rgba(114,72,43,0.25)' : 'rgba(12,14,16,0.28)';
      g.fillRect(x, y, 1, 1);
    }
    backTexCache = pixelTexture(c, true);
    backTexCache.repeat.set(5, 1);
    backTexCache.name = 'portCityCorrugatedGalvanizedBack';
    return backTexCache;
  }

  function createAnchorTexture() {
    if (anchorTexCache) return anchorTexCache;
    const c = makeCanvas(64, 64);
    const g = c.getContext('2d');
    g.fillStyle = '#4e545c';
    g.fillRect(0, 0, 64, 64);
    let seed = 81409;
    for (let i = 0; i < 620; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = seed % 64;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = seed % 64;
      const k = (seed >>> 10) % 10;
      if (k === 0) g.fillStyle = 'rgba(142,84,47,0.50)';
      else if (k === 1) g.fillStyle = 'rgba(171,105,58,0.36)';
      else if (k < 4) g.fillStyle = 'rgba(25,28,31,0.42)';
      else if (k < 7) g.fillStyle = 'rgba(104,112,120,0.34)';
      else g.fillStyle = 'rgba(56,62,68,0.36)';
      g.fillRect(x, y, 1, 1 + (k & 1));
    }
    anchorTexCache = pixelTexture(c, true);
    anchorTexCache.name = 'portCityWeatheredGunmetal';
    return anchorTexCache;
  }

  function createFaceTexture() {
    if (faceTexCache) return faceTexCache;
    const c = makeCanvas(512, 256);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const split = Math.round(256 * 0.55); // 141 px upper band

    // Upper band: warm weathered off-white / cream.
    g.fillStyle = '#efe6cf';
    g.fillRect(0, 0, 512, split);
    // Lower band: deep maritime navy.
    g.fillStyle = '#1a2d42';
    g.fillRect(0, split, 512, 256 - split);

    let seed = 401179;
    const rnd = function () {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    // Subtle PSX grain/dither across both bands.
    for (let i = 0; i < 720; i++) {
      const x = Math.floor(rnd() * 512), y = Math.floor(rnd() * 256);
      if (y < split) g.fillStyle = rnd() < 0.5 ? 'rgba(155,132,96,0.14)' : 'rgba(255,252,240,0.14)';
      else g.fillStyle = rnd() < 0.5 ? 'rgba(8,16,27,0.28)' : 'rgba(49,78,108,0.16)';
      g.fillRect(x, y, 1, 1);
    }
    // Coastal rust streaks creeping in from edges of both bands.
    for (let i = 0; i < 120; i++) {
      const edge = Math.floor(rnd() * 4);
      let x, y;
      if (edge === 0) { x = rnd() * 512; y = rnd() * 18; }
      else if (edge === 1) { x = rnd() * 512; y = 256 - rnd() * 18; }
      else if (edge === 2) { x = rnd() * 18; y = rnd() * 256; }
      else { x = 512 - rnd() * 18; y = rnd() * 256; }
      const r = 3 + rnd() * 8;
      g.fillStyle = rnd() < 0.55 ? 'rgba(139,83,44,0.25)' : 'rgba(83,55,35,0.20)';
      g.fillRect(Math.floor(x - r), Math.floor(y - r * 0.45), Math.ceil(r * 2), Math.ceil(r * 0.9));
    }
    // Rust bleed along the band divider.
    g.fillStyle = 'rgba(116,72,42,0.28)';
    for (let x = 0; x < 512; x += 13) {
      if (rnd() < 0.4) g.fillRect(x, split - 2, 6, 4);
    }
    g.fillStyle = 'rgba(18,25,33,0.48)';
    g.fillRect(0, split - 1, 512, 2);

    // PORT CITY on the upper cream band, shifted left for the 3D anchor.
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const family = 'Impact, "Arial Narrow", "Arial Black", "DejaVu Sans Condensed", sans-serif';
    fitText(g, 'PORT CITY', 88, 336, family, '900');
    g.fillStyle = 'rgba(82,36,22,0.34)';
    g.fillText('PORT CITY', 211, 76);
    g.fillStyle = '#b83527';
    g.fillText('PORT CITY', 208, 73);
    g.restore();

    // CARGO TERMINAL centered on the lower navy band.
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, 'CARGO TERMINAL', 66, 452, family, '900');
    g.fillStyle = 'rgba(8,16,26,0.45)';
    g.fillText('CARGO TERMINAL', 258, 200);
    g.fillStyle = '#f4eedc';
    g.fillText('CARGO TERMINAL', 256, 197);
    g.restore();
    // Thin painted inner rule and weathered border.
    g.strokeStyle = 'rgba(68,94,118,0.62)';
    g.lineWidth = 3;
    g.strokeRect(5, 5, 502, 246);
    g.strokeStyle = 'rgba(206,190,158,0.30)';
    g.lineWidth = 1;
    g.strokeRect(9, 9, 494, 238);

    faceTexCache = pixelTexture(c, false);
    faceTexCache.name = 'portCityCargoTerminalFace';
    return faceTexCache;
  }

  function createFlagTexture() {
    if (flagTexCache) return flagTexCache;
    const c = makeCanvas(256, 128);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const stripeH = 128 / 13;
    for (let i = 0; i < 13; i++) {
      g.fillStyle = i % 2 === 0 ? '#b22234' : '#f4f0e8';
      g.fillRect(0, Math.floor(i * stripeH), 256, Math.ceil(stripeH));
    }
    // Blue canton 7 stripes tall, ~40% width.
    const cantonW = 104, cantonH = Math.round(7 * stripeH);
    g.fillStyle = '#3c3b6e';
    g.fillRect(0, 0, cantonW, cantonH);
    // 50 pixel stars in nine alternating rows (6/5).
    g.fillStyle = '#ffffff';
    const marginX = 7, marginY = 4;
    const colStep = (cantonW - marginX * 2) / 6;
    const rowStep = (cantonH - marginY * 2) / 9;
    for (let row = 0; row < 9; row++) {
      const six = row % 2 === 0;
      const cols = six ? 6 : 5;
      for (let col = 0; col < cols; col++) {
        const cx = marginX + colStep * (col + (six ? 0 : 0.5)) + 1;
        const cy = marginY + rowStep * (row + 0.5);
        g.fillRect(Math.round(cx), Math.round(cy), 2, 2);
        if (six && col === 0) g.fillRect(Math.round(cx), Math.round(cy), 2, 2);
      }
    }
    // Edge weathering / salt grime.
    let seed = 195211;
    for (let i = 0; i < 90; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = seed % 256;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = seed % 128;
      g.fillStyle = i % 4 === 0 ? 'rgba(89,54,33,0.20)' : 'rgba(245,242,232,0.08)';
      g.fillRect(x, y, 1 + (i & 1), 1);
    }
    g.fillStyle = 'rgba(40,44,47,0.30)';
    g.fillRect(0, 0, 256, 3);
    g.fillRect(0, 125, 256, 3);
    g.fillRect(0, 0, 3, 128);
    g.fillRect(253, 0, 3, 128);
    flagTexCache = pixelTexture(c, false);
    flagTexCache.name = 'portCityUSFlagLightboxFace';
    return flagTexCache;
  }

  function createDockTexture(label) {
    const key = String(label || 'DOCK 4');
    if (dockTexCache[key]) return dockTexCache[key];
    const c = makeCanvas(512, 96);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#e6a832';
    g.fillRect(0, 0, 512, 96);
    // Subtle amber glass weathering.
    let seed = 71933;
    for (let i = 0; i < 380; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = seed % 512;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const y = seed % 96;
      g.fillStyle = i % 5 === 0 ? 'rgba(100,61,26,0.16)' : 'rgba(255,226,139,0.16)';
      g.fillRect(x, y, 1 + (i & 1), 1);
    }
    // Hazard chevron arrows flanking the label.
    function chevrons(originX, dir) {
      g.save();
      g.translate(originX, 0);
      g.scale(dir, 1);
      for (let i = 0; i < 3; i++) {
        const x = 8 + i * 23;
        g.fillStyle = '#262a30';
        g.beginPath();
        g.moveTo(x, 18);
        g.lineTo(x + 15, 18);
        g.lineTo(x + 38, 48);
        g.lineTo(x + 15, 78);
        g.lineTo(x, 78);
        g.lineTo(x + 23, 48);
        g.closePath();
        g.fill();
        g.fillStyle = '#efe6cf';
        g.beginPath();
        g.moveTo(x + 6, 18);
        g.lineTo(x + 11, 18);
        g.lineTo(x + 34, 48);
        g.lineTo(x + 11, 78);
        g.lineTo(x + 6, 78);
        g.lineTo(x + 29, 48);
        g.closePath();
        g.fill();
      }
      g.restore();
    }
    chevrons(6, 1);
    chevrons(506, -1);
    // Center label on amber backlit panel.
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const family = 'Impact, "Arial Narrow", "Arial Black", "DejaVu Sans Condensed", sans-serif';
    fitText(g, key, 58, 260, family, '900');
    g.fillStyle = 'rgba(255,234,170,0.55)';
    g.fillText(key, 258, 51);
    g.fillStyle = '#1c2a3a';
    g.fillText(key, 256, 48);
    g.restore();
    g.strokeStyle = 'rgba(70,50,24,0.62)';
    g.lineWidth = 4;
    g.strokeRect(2, 2, 508, 92);
    const tex = pixelTexture(c, false);
    tex.name = 'portCityDockSubSign_' + key.replace(/[^a-z0-9]+/gi, '_');
    dockTexCache[key] = tex;
    return tex;
  }

  /* ---------- geometry helpers ---------- */
  function addBox(parent, name, w, h, d, mat, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    m.name = name || '';
    parent.add(m);
    return m;
  }

  function addBeam(parent, name, ax, ay, az, bx, by, bz, thickness, mat) {
    const a = new THREE.Vector3(ax, ay, az);
    const b = new THREE.Vector3(bx, by, bz);
    const dir = b.clone().sub(a);
    const len = dir.length();
    if (len < 0.001) return null;
    const m = new THREE.Mesh(new THREE.BoxGeometry(thickness, len, thickness), mat);
    m.position.copy(a).addScaledVector(dir, 0.5);
    dir.normalize();
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    m.castShadow = true;
    m.receiveShadow = true;
    m.name = name || '';
    parent.add(m);
    return m;
  }

  function addPlane(parent, name, w, h, mat, x, y, z, ry) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (ry) m.rotation.y = ry;
    m.castShadow = false;
    m.receiveShadow = false;
    m.name = name || '';
    parent.add(m);
    return m;
  }

  function extrudeShape(points, depth, mat, name) {
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: depth, bevelEnabled: false, curveSegments: 1, steps: 1
    });
    geo.translate(0, 0, -depth * 0.5);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = name || '';
    return mesh;
  }

  function createAnchor(anchorMat) {
    const anchor = new THREE.Group();
    anchor.name = 'PortCityAnchorEmblem';

    // Top ring.
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.09, 5, 12), anchorMat);
    ring.position.set(0, 1.0, 0);
    ring.castShadow = true;
    ring.receiveShadow = true;
    ring.name = 'PortCityAnchorRing';
    anchor.add(ring);

    // Central shank and crossbar stock.
    addBox(anchor, 'PortCityAnchorShank', 0.25, 1.5, 0.3, anchorMat, 0, 0.16, 0);
    addBox(anchor, 'PortCityAnchorStock', 1.06, 0.21, 0.3, anchorMat, 0, 0.48, 0);
    addBox(anchor, 'PortCityAnchorStockCapL', 0.16, 0.3, 0.34, anchorMat, -0.53, 0.48, 0);
    addBox(anchor, 'PortCityAnchorStockCapR', 0.16, 0.3, 0.34, anchorMat, 0.53, 0.48, 0);

    // Chunky curved fluke arms / crescent.
    const armsPts = [
      [-0.92, 0.02], [-0.97, -0.34], [-0.84, -0.68], [-0.53, -0.95],
      [0, -1.08], [0.53, -0.95], [0.84, -0.68], [0.97, -0.34],
      [0.92, 0.02], [0.68, -0.06], [0.68, -0.35], [0.51, -0.61],
      [0.25, -0.78], [0, -0.84], [-0.25, -0.78], [-0.51, -0.61],
      [-0.68, -0.35], [-0.68, -0.06]
    ];
    const arms = extrudeShape(armsPts, ANCHOR_DEPTH, anchorMat, 'PortCityAnchorFlukes');
    anchor.add(arms);
    // Lower fluke tips.
    const tipL = extrudeShape([[-0.92, 0.02], [-1.03, 0.24], [-0.68, 0.12]], ANCHOR_DEPTH, anchorMat, 'PortCityAnchorTipL');
    const tipR = extrudeShape([[0.92, 0.02], [0.68, 0.12], [1.03, 0.24]], ANCHOR_DEPTH, anchorMat, 'PortCityAnchorTipR');
    anchor.add(tipL, tipR);
    return anchor;
  }

  function buildSign(dockLabel, includeColliders) {
    const group = new THREE.Group();
    group.name = 'PortCityCargoTerminalSign';

    const steelMat = new THREE.MeshLambertMaterial({
      color: 0xffffff, map: createSteelTexture(), flatShading: true
    });
    steelMat.name = 'portCitySteelFrame';
    const frameMat = new THREE.MeshLambertMaterial({
      color: 0xffffff, map: createCabinetTexture(), flatShading: true
    });
    frameMat.name = 'portCityCabinetFrame';
    const plateMat = new THREE.MeshLambertMaterial({ color: 0x3d4247, flatShading: true });
    plateMat.name = 'portCityRivetedCornerPlate';
    const rivetMat = new THREE.MeshLambertMaterial({ color: 0x5c636a, flatShading: true });
    const backMat = new THREE.MeshLambertMaterial({
      color: 0xffffff, map: createBackTexture(), flatShading: true
    });
    backMat.name = 'portCityCorrugatedBack';
    const anchorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: createAnchorTexture(), roughness: 0.62, metalness: 0.52, flatShading: true
    });
    anchorMat.name = 'portCityAnchorIron';

    const faceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: createFaceTexture(), emissiveMap: createFaceTexture(),
      emissive: new THREE.Color(0xfff0d4), emissiveIntensity: 0,
      roughness: 0.84, metalness: 0.06, flatShading: true
    });
    faceMat.name = 'portCityMainBacklitFace';
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: createFlagTexture(), emissiveMap: createFlagTexture(),
      emissive: new THREE.Color(0xfff0d4), emissiveIntensity: 0,
      roughness: 0.82, metalness: 0.04, flatShading: true
    });
    flagMat.name = 'portCityUSFlagBacklitFace';
    const dockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: createDockTexture(dockLabel), emissiveMap: createDockTexture(dockLabel),
      emissive: new THREE.Color(0xffb84d), emissiveIntensity: 0,
      roughness: 0.8, metalness: 0.05, flatShading: true
    });
    dockMat.name = 'portCityDockBacklitFace';

    /* ---------- eight roof base plates ---------- */
    POST_XS.forEach(function (x, i) {
      addBox(group, 'PortCityFrontBasePlate_' + i,
        PLATE, PLATE_H, PLATE, steelMat, x, PLATE_H * 0.5, FRONT_POST_Z);
      addBox(group, 'PortCityRearBasePlate_' + i,
        PLATE, PLATE_H, PLATE, steelMat, x, PLATE_H * 0.5, REAR_FOOT_Z);
    });

    /* ---------- posts, rear A-frame struts and X-bracing ---------- */
    POST_XS.forEach(function (x, i) {
      addBox(group, 'PortCityPost_' + i, 0.24, POST_H, 0.24, steelMat,
        x, POST_H * 0.5, FRONT_POST_Z);
      addBeam(group, 'PortCityRearAFrame_' + i,
        x, PLATE_H + 0.02, REAR_FOOT_Z, x, 2.05, 0.12, 0.18, steelMat);
    });
    // Front X-bracing across each bay.
    for (let i = 0; i < POST_XS.length - 1; i++) {
      const x0 = POST_XS[i], x1 = POST_XS[i + 1];
      addBeam(group, 'PortCityXBrace_' + i + 'A',
        x0, 0.28, FRONT_POST_Z, x1, 1.94, FRONT_POST_Z, 0.14, steelMat);
      addBeam(group, 'PortCityXBrace_' + i + 'B',
        x0, 1.94, FRONT_POST_Z, x1, 0.28, FRONT_POST_Z, 0.14, steelMat);
      addBeam(group, 'PortCityLowerChord_' + i,
        x0, 0.28, FRONT_POST_Z, x1, 0.28, FRONT_POST_Z, 0.14, steelMat);
    }
    addBox(group, 'PortCityTopBeamFront', 9.9, 0.16, 0.16, steelMat, 0, 2.12, FRONT_POST_Z);
    addBox(group, 'PortCityTopBeamRear', 9.9, 0.16, 0.16, steelMat, 0, 2.04, REAR_FOOT_Z);

    /* ---------- main cabinet ---------- */
    addBox(group, 'PortCityCabinet', CAB_W, CAB_H, CAB_D, frameMat, 0, CAB_CY, 0);
    // Recessed front bezel.
    const bezelZ = CAB_D * 0.5 + 0.012;
    const bezelT = 0.17;
    addBox(group, 'PortCityBezelTop', CAB_W + 0.06, bezelT, 0.09, frameMat,
      0, CAB_CY + CAB_H * 0.5 - bezelT * 0.5, bezelZ);
    addBox(group, 'PortCityBezelBottom', CAB_W + 0.06, bezelT, 0.09, frameMat,
      0, CAB_CY - CAB_H * 0.5 + bezelT * 0.5, bezelZ);
    addBox(group, 'PortCityBezelLeft', bezelT, CAB_H + 0.06, 0.09, frameMat,
      -CAB_W * 0.5 + bezelT * 0.5, CAB_CY, bezelZ);
    addBox(group, 'PortCityBezelRight', bezelT, CAB_H + 0.06, 0.09, frameMat,
      CAB_W * 0.5 - bezelT * 0.5, CAB_CY, bezelZ);
    // Riveted corner plates.
    const plateSize = 0.62;
    const cornerPositions = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
    cornerPositions.forEach(function (c, ci) {
      const px = c[0] * (CAB_W * 0.5 - plateSize * 0.5 - 0.02);
      const py = CAB_CY + c[1] * (CAB_H * 0.5 - plateSize * 0.5 - 0.02);
      const plate = addBox(group, 'PortCityCornerPlate_' + ci,
        plateSize, plateSize, 0.06, plateMat, px, py, CAB_D * 0.5 + 0.045);
      plate.castShadow = false;
      for (let rx = -1; rx <= 1; rx += 2) {
        for (let ry = -1; ry <= 1; ry += 2) {
          const rivet = addBox(group, 'PortCityCornerRivet',
            0.08, 0.08, 0.04, rivetMat,
            px + rx * 0.21, py + ry * 0.21, CAB_D * 0.5 + 0.085);
          rivet.castShadow = false;
        }
      }
    });
    // Front face recessed behind the bezel.
    const face = addPlane(group, 'PortCityFaceFront',
      CAB_W - bezelT * 2 - 0.06, CAB_H - bezelT * 2 - 0.06,
      faceMat, 0, CAB_CY, CAB_D * 0.5 + 0.012, 0);
    // Corrugated back panel.
    const back = addPlane(group, 'PortCityBackPanel',
      CAB_W - 0.12, CAB_H - 0.12, backMat, 0, CAB_CY, -CAB_D * 0.5 - 0.002, Math.PI);
    back.receiveShadow = true;

    /* ---------- raised US flag lightbox ---------- */
    const flagBox = addBox(group, 'PortCityFlagLightbox',
      FLAG_W, FLAG_H, FLAG_D, frameMat, 0, FLAG_CY, FLAG_Z);
    const flagFrameT = 0.13;
    [1, -1].forEach(function (side) {
      const zf = FLAG_Z + side * (FLAG_D * 0.5 + 0.012);
      addBox(group, 'PortCityFlagBezelTop', FLAG_W + 0.04, flagFrameT, 0.07, frameMat,
        0, FLAG_CY + FLAG_H * 0.5 - flagFrameT * 0.5, zf);
      addBox(group, 'PortCityFlagBezelBottom', FLAG_W + 0.04, flagFrameT, 0.07, frameMat,
        0, FLAG_CY - FLAG_H * 0.5 + flagFrameT * 0.5, zf);
      addBox(group, 'PortCityFlagBezelLeft', flagFrameT, FLAG_H + 0.04, 0.07, frameMat,
        -FLAG_W * 0.5 + flagFrameT * 0.5, FLAG_CY, zf);
      addBox(group, 'PortCityFlagBezelRight', flagFrameT, FLAG_H + 0.04, 0.07, frameMat,
        FLAG_W * 0.5 - flagFrameT * 0.5, FLAG_CY, zf);
      addPlane(group, side > 0 ? 'PortCityFlagFaceFront' : 'PortCityFlagFaceBack',
        FLAG_W - flagFrameT * 2 - 0.04, FLAG_H - flagFrameT * 2 - 0.04,
        flagMat, 0, FLAG_CY,
        FLAG_Z + side * (FLAG_D * 0.5 + 0.05), side > 0 ? 0 : Math.PI);
    });

    /* ---------- bottom DOCK sub-sign ---------- */
    addBox(group, 'PortCityDockSubSignBox',
      DOCK_W, DOCK_H, DOCK_D, frameMat, 0, DOCK_CY, 0.05);
    [1, -1].forEach(function (side) {
      addPlane(group, side > 0 ? 'PortCityDockFaceFront' : 'PortCityDockFaceBack',
        DOCK_W - 0.18, DOCK_H - 0.14, dockMat,
        0, DOCK_CY, 0.05 + side * (DOCK_D * 0.5 + 0.004),
        side > 0 ? 0 : Math.PI);
    });

    /* ---------- 3D low-poly maritime anchor emblem ---------- */
    const anchor = createAnchor(anchorMat);
    anchor.position.set(4.1, 4.5, 0.42);
    anchor.rotation.z = -12 * Math.PI / 180;
    group.add(anchor);

    /* ---------- warm night light ---------- */
    const pointLight = new THREE.PointLight(0xffe4b5, 0, 16);
    pointLight.name = 'PortCityCargoWarmLight';
    pointLight.position.set(0, 4.4, 1.4);
    pointLight.castShadow = false;
    pointLight.visible = false;
    group.add(pointLight);

    /* ---------- day/night + ballast flicker ---------- */
    let isNight = false;
    let nightApplied = false;
    let flickerTimer = 0;
    let nextFlicker = 4 + Math.random() * 5;
    let flickerSection = 0;
    const sections = [faceMat, flagMat, dockMat];
    const baseNight = [1.35, 1.35, 1.25];

    function applyLighting() {
      if (!isNight) {
        faceMat.emissiveIntensity = 0;
        flagMat.emissiveIntensity = 0;
        dockMat.emissiveIntensity = 0;
        pointLight.visible = false;
        pointLight.intensity = 0;
        return;
      }
      faceMat.emissiveIntensity = 1.35 * (flickerSection === 0 && flickerTimer > 0 ? 0.62 : 1);
      flagMat.emissiveIntensity = 1.35 * (flickerSection === 1 && flickerTimer > 0 ? 0.62 : 1);
      dockMat.emissiveIntensity = 1.25 * (flickerSection === 2 && flickerTimer > 0 ? 0.62 : 1);
      pointLight.visible = true;
      pointLight.intensity = 1.6;
    }

    function setNightMode(night) {
      const n = !!night;
      if (nightApplied && n === isNight) return isNight;
      isNight = n;
      nightApplied = true;
      if (isNight) {
        nextFlicker = 4 + Math.random() * 5;
        flickerTimer = 0;
      } else {
        flickerTimer = 0;
      }
      group.userData.isNight = isNight;
      applyLighting();
      return isNight;
    }

    function update(dt) {
      const step = Number(dt);
      if (!(step > 0) || !isNight) {
        if (!isNight) applyLighting();
        return;
      }
      if (flickerTimer > 0) {
        flickerTimer -= step;
        if (flickerTimer <= 0) {
          flickerTimer = 0;
          nextFlicker = 4 + Math.random() * 6;
        }
      } else {
        nextFlicker -= step;
        if (nextFlicker <= 0) {
          flickerSection = Math.floor(Math.random() * sections.length);
          flickerTimer = 0.05 + Math.random() * 0.12;
        }
      }
      applyLighting();
    }

    /* ---------- colliders + roof mounting ---------- */
    const localColliders = [
      new THREE.Box3(new THREE.Vector3(-5.0, 0, -1.95),
        new THREE.Vector3(5.0, POST_H, 0.55)),
      new THREE.Box3(new THREE.Vector3(-CAB_W * 0.5, CAB_BOTTOM, -CAB_D * 0.5),
        new THREE.Vector3(CAB_W * 0.5, CAB_BOTTOM + CAB_H, CAB_D * 0.5 + 0.06))
    ];
    const colliders = includeColliders
      ? localColliders.map(function (b) { return b.clone(); }) : [];

    function refreshColliders() {
      if (!includeColliders) return;
      group.updateMatrixWorld(true);
      for (let i = 0; i < localColliders.length; i++) {
        const world = new THREE.Box3().copy(localColliders[i]).applyMatrix4(group.matrixWorld);
        colliders[i].copy(world);
      }
      if (CC.World) {
        if (!CC.World.portCityCargoSignColliders) CC.World.portCityCargoSignColliders = [];
        if (!CC.World.signColliderBoxes) CC.World.signColliderBoxes = [];
        for (let i = 0; i < colliders.length; i++) {
          if (CC.World.portCityCargoSignColliders.indexOf(colliders[i]) < 0) {
            CC.World.portCityCargoSignColliders.push(colliders[i]);
          }
          if (CC.World.signColliderBoxes.indexOf(colliders[i]) < 0) {
            CC.World.signColliderBoxes.push(colliders[i]);
          }
        }
      }
    }

    function mountOnBuilding(buildingMeshOrBox, offset = {}, rotationY = 0) {
      const box = new THREE.Box3();
      if (buildingMeshOrBox && buildingMeshOrBox.isBox3) {
        box.copy(buildingMeshOrBox);
      } else if (buildingMeshOrBox) {
        if (buildingMeshOrBox.updateWorldMatrix) buildingMeshOrBox.updateWorldMatrix(true, true);
        box.setFromObject(buildingMeshOrBox);
      }
      if (box.isEmpty()) return group;
      const center = box.getCenter(new THREE.Vector3());
      const ox = Number(offset && offset.x) || 0;
      const oz = Number(offset && offset.z) || 0;
      group.position.set(center.x + ox, box.max.y, center.z + oz);
      group.rotation.y = isFinite(Number(rotationY)) ? Number(rotationY) : 0;
      group.updateMatrixWorld(true);
      refreshColliders();
      return group;
    }

    group.mountOnBuilding = mountOnBuilding;
    group.setNightMode = setNightMode;
    group.update = update;
    group.refreshColliders = refreshColliders;
    group.colliders = colliders;
    group.userData.isNight = false;
    group.userData.colliders = colliders;
    group.userData.faceMat = faceMat;
    group.userData.flagMat = flagMat;
    group.userData.dockMat = dockMat;
    group.userData.pointLight = pointLight;
    group.userData.mountOnBuilding = mountOnBuilding;
    group.userData.setNightMode = setNightMode;
    group.userData.update = update;
    group.userData.refreshColliders = refreshColliders;
    group.userData.info = {
      width: CAB_W, height: CAB_H, cabinetDepth: CAB_D,
      postHeight: POST_H,
      flagWidth: FLAG_W, flagHeight: FLAG_H, flagDepth: FLAG_D,
      dockWidth: DOCK_W, dockHeight: DOCK_H, dockDepth: DOCK_D,
      totalHeight: FLAG_BOTTOM + FLAG_H,
      dockLabel: dockLabel,
      face: face, back: back, flagBox: flagBox, anchor: anchor,
      colliders: colliders
    };

    group.userData.batchableRoot = true;
    group.traverse(function (o) {
      if (!o.userData) o.userData = {};
      o.userData.portCityCargoSign = true;
    });

    setNightMode(false);
    return group;
  }

  function createPortCityCargoSign(options = {}) {
    const opts = options || {};
    const dockLabel = opts.dockLabel == null ? 'DOCK 4' : String(opts.dockLabel);
    const includeColliders = opts.includeColliders !== false;
    const group = buildSign(dockLabel, includeColliders);

    if (opts.name) group.name = String(opts.name);
    const x = Number(opts.x), y = Number(opts.y), z = Number(opts.z);
    if (isFinite(x)) group.position.x = x;
    if (isFinite(y)) group.position.y = y;
    if (isFinite(z)) group.position.z = z;
    if (isFinite(Number(opts.rotationY))) group.rotation.y = Number(opts.rotationY);
    if (opts.parent && typeof opts.parent.add === 'function') opts.parent.add(group);
    else if (opts.scene && typeof opts.scene.add === 'function') opts.scene.add(group);
    if (opts.isNight === true) group.setNightMode(true);
    group.updateMatrixWorld(true);
    group.refreshColliders();
    return group;
  }

  createPortCityCargoSign.CABINET_WIDTH = CAB_W;
  createPortCityCargoSign.CABINET_HEIGHT = CAB_H;
  createPortCityCargoSign.CABINET_DEPTH = CAB_D;
  createPortCityCargoSign.TOTAL_HEIGHT = FLAG_BOTTOM + FLAG_H;

  CC.createPortCityCargoSign = createPortCityCargoSign;
  window.createPortCityCargoSign = createPortCityCargoSign;
})();
