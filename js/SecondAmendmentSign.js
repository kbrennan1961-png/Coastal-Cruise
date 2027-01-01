/* Coastal Cruise - 1998 PSX-style Second Amendment rooftop / roadside sign.
 *
 * A weathered 5.6m x 2.8m x 0.35m gun-shop lightbox with an AR-15 silhouette,
 * numbered bullseye target, mil-dot scope crosshairs, four gooseneck lamps and
 * animated red/amber neon tubes. Supports roadside poles or a short rooftop
 * stanchion/brace frame, plus a Box3 auto-snap mounting helper.
 *
 * Usage:
 *   const sign = createSecondAmendmentSign({ mountStyle: 'rooftop', isNight: true });
 *   scene.add(sign);
 *   mountSignOnBuilding(sign, roofMesh, { edge: 'front', inset: 0.4 });
 *   sign.update(elapsedTime, isNight);
 */
(function () {
  'use strict';

  const CC = (window.CC = window.CC || {});
  const THREE = window.THREE;
  if (!CC || !THREE) return;

  const CAB_W = 5.6;
  const CAB_H = 2.8;
  const CAB_D = 0.35;
  const FACE_W = 5.24;
  const FACE_H = 2.48;
  const ROOF_CAB_BOTTOM = 0.92;      // short stanchions below cabinet (~0.9m)
  const ROAD_CAB_BOTTOM = 4.9;       // tall roadside poles
  const POST_X = 1.85;
  const ROAD_POLE_X = 1.75;
  const NEON_Z = 0.19;
  const BRACE_BOTTOM_Z = -2.65;

  const RED_ON = 0xff2a2a;
  const RED_OFF = 0x331111;
  const AMBER_ON = 0xffaa11;
  const AMBER_OFF = 0x332208;

  const BULLSEYE_PX = { x: 396, y: 142 };
  const BULLSEYE_RADII_PX = [60, 46, 32, 18];

  let faceTexCache = null;
  let metalTexCache = null;
  let rustTexCache = null;

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function seeded(seed) {
    let s = seed >>> 0;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function canvasTexture(canvas, repeat, name) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (repeat) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    } else {
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    }
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    if (name) tex.name = name;
    tex.needsUpdate = true;
    return tex;
  }

  function pxToLocalX(px) { return (px / 512 - 0.5) * FACE_W; }
  function pyToLocalY(py) { return (0.5 - py / 256) * FACE_H; }

  function fitFontSize(g, text, maxSize, maxWidth, family) {
    let size = maxSize;
    do {
      g.font = '900 ' + size + 'px ' + family;
      if (g.measureText(text).width <= maxWidth) break;
      size--;
    } while (size > 10);
    return size;
  }

  function drawAr15(g, x, y, scale) {
    g.save();
    g.translate(x, y);
    g.scale(scale, scale);
    g.lineJoin = 'miter';
    const steel = '#c9c2af';
    const dark = '#141618';
    const outline = '#17191b';
    g.strokeStyle = outline;
    g.lineWidth = 1.8;
    g.fillStyle = steel;
    function poly(pts, fill) {
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.closePath();
      if (fill) { g.fillStyle = fill; g.fill(); }
      g.stroke();
    }
    // Buttstock.
    poly([[0, 19], [26, 15], [28, 30], [8, 34], [0, 31]], steel);
    g.fillStyle = dark; g.fillRect(4, 21, 16, 3);
    // Lower receiver + pistol grip.
    poly([[28, 16], [104, 16], [103, 29], [78, 31], [70, 39], [50, 39], [43, 31], [28, 30]], steel);
    poly([[55, 30], [67, 30], [61, 52], [47, 55], [43, 51]], '#9c9788');
    // Trigger guard.
    g.strokeStyle = outline;
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(68, 31); g.quadraticCurveTo(78, 44, 91, 31);
    g.stroke();
    // Trigger.
    g.beginPath(); g.moveTo(77, 31); g.lineTo(75, 39); g.stroke();
    // Magazine.
    poly([[80, 31], [96, 31], [102, 59], [86, 62], [79, 36]], '#a9a391');
    g.fillStyle = outline; g.fillRect(84, 34, 2, 23);
    // Handguard / barrel.
    poly([[104, 16], [164, 16], [164, 28], [104, 29]], steel);
    g.fillStyle = outline;
    for (let rx = 110; rx < 160; rx += 7) g.fillRect(rx, 18, 3, 3);
    g.fillStyle = '#7f7b70';
    g.fillRect(164, 21, 60, 5);
    g.fillStyle = steel;
    g.fillRect(164, 16, 7, 13);
    g.fillRect(204, 19, 18, 9);
    // Front sight post.
    poly([[218, 20], [223, 8], [227, 8], [230, 20]], steel);
    // Rear sight / carry handle.
    poly([[90, 15], [95, 4], [120, 4], [126, 15]], steel);
    g.fillStyle = dark; g.fillRect(99, 8, 15, 3);
    // Muzzle.
    g.fillStyle = outline; g.fillRect(222, 20, 8, 7);
    g.restore();
  }

  /* ---------- 512x256 pixelated sign face ---------- */
  function faceTexture() {
    if (faceTexCache) return faceTexCache;
    const W = 512, H = 256;
    const c = makeCanvas(W, H);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;

    // Dark weathered steel back panel.
    g.fillStyle = '#11171b';
    g.fillRect(0, 0, W, H);
    const rnd = seeded(0x2a4d101);
    for (let i = 0; i < 1500; i++) {
      const x = (rnd() * W) | 0, y = (rnd() * H) | 0;
      const r = rnd();
      if (r < 0.3) g.fillStyle = 'rgba(4,8,10,0.35)';
      else if (r < 0.58) g.fillStyle = 'rgba(42,56,62,0.22)';
      else if (r < 0.78) g.fillStyle = 'rgba(101,70,42,0.16)';
      else g.fillStyle = 'rgba(134,148,148,0.10)';
      g.fillRect(x, y, rnd() < 0.22 ? 2 : 1, rnd() < 0.22 ? 2 : 1);
    }
    for (let i = 0; i < 28; i++) {
      const edge = (i % 4);
      let x, y;
      if (edge === 0) { x = rnd() * W; y = rnd() * 10; }
      else if (edge === 1) { x = rnd() * W; y = H - rnd() * 10; }
      else if (edge === 2) { x = rnd() * 10; y = rnd() * H; }
      else { x = W - rnd() * 10; y = rnd() * H; }
      g.fillStyle = 'rgba(116,72,40,0.28)';
      g.fillRect(x | 0, y | 0, 2 + ((rnd() * 4) | 0), 2 + ((rnd() * 7) | 0));
    }

    // Weathered cream border + thin red inner keyline.
    g.strokeStyle = '#cdc4ae';
    g.lineWidth = 4;
    g.strokeRect(8, 8, W - 16, H - 16);
    g.strokeStyle = '#7f2d25';
    g.lineWidth = 2;
    g.strokeRect(13, 13, W - 26, H - 26);

    // Header: THE 2ND AMENDMENT.
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const header = 'THE 2ND AMENDMENT';
    const headFamily = 'Impact, "Arial Black", "Arial Narrow", "DejaVu Sans Condensed", sans-serif';
    fitFontSize(g, header, 46, 430, headFamily);
    g.strokeStyle = '#f4ecd8';
    g.lineWidth = 8;
    g.strokeText(header, 256, 40);
    g.fillStyle = '#dd3029';
    g.fillText(header, 256, 40);
    g.fillStyle = 'rgba(255,196,170,0.35)';
    g.fillRect(54, 65, 404, 2);

    // AR-15 silhouette on the left.
    drawAr15(g, 22, 88, 1.02);

    // Sub-header: GUNS & AMMO.
    const sub = 'GUNS & AMMO';
    fitFontSize(g, sub, 44, 246, headFamily);
    g.strokeStyle = '#120d05';
    g.lineWidth = 7;
    g.strokeText(sub, 136, 207);
    g.fillStyle = '#ffb21d';
    g.fillText(sub, 136, 207);
    g.fillStyle = 'rgba(255,170,17,0.35)';
    g.fillRect(18, 228, 238, 2);

    // Numbered bullseye target on the right.
    const bx = BULLSEYE_PX.x, by = BULLSEYE_PX.y;
    g.fillStyle = '#e8dec4';
    g.beginPath(); g.arc(bx, by, 65, 0, Math.PI * 2); g.fill();
    g.lineWidth = 3; g.strokeStyle = '#16120f'; g.stroke();
    g.fillStyle = '#181410';
    g.beginPath(); g.arc(bx, by, 50, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e8dec4';
    g.beginPath(); g.arc(bx, by, 36, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#181410';
    g.beginPath(); g.arc(bx, by, 23, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#b82922';
    g.beginPath(); g.arc(bx, by, 10, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e8dec4';
    g.beginPath(); g.arc(bx, by, 2.4, 0, Math.PI * 2); g.fill();
    // Numbered rings.
    g.font = 'bold 9px Arial, "DejaVu Sans", sans-serif';
    g.textBaseline = 'middle';
    const ringNumbers = [
      ['6', 57, '#181410'], ['7', 43, '#f2ead6'], ['8', 29.5, '#181410'],
      ['9', 16.5, '#f2ead6'], ['10', 0, '#fff5d8']
    ];
    ringNumbers.forEach(function (rn) {
      g.fillStyle = rn[2];
      g.fillText(rn[0], bx - 30, by - rn[1]);
    });
    // Mil-dot scope crosshairs behind/over the target.
    g.strokeStyle = 'rgba(255,178,25,0.72)';
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(bx - 72, by); g.lineTo(bx + 72, by); g.stroke();
    g.beginPath(); g.moveTo(bx, by - 72); g.lineTo(bx, by + 72); g.stroke();
    g.fillStyle = 'rgba(255,205,80,0.9)';
    [-48, -32, -16, 16, 32, 48].forEach(function (o) {
      g.fillRect(bx + o - 1, by - 4, 2, 2);
      g.fillRect(bx + o - 1, by + 2, 2, 2);
      g.fillRect(bx - 4, by + o - 1, 2, 2);
      g.fillRect(bx + 2, by + o - 1, 2, 2);
    });
    g.fillStyle = '#181410';
    g.beginPath(); g.arc(bx, by, 2.8, 0, Math.PI * 2); g.fill();

    // Rivet dots in the four corners.
    g.fillStyle = '#8d8b80';
    [[22, 22], [W - 22, 22], [22, H - 22], [W - 22, H - 22]].forEach(function (p) {
      g.fillRect(p[0] - 2, p[1] - 2, 4, 4);
      g.fillStyle = '#4d4e4a'; g.fillRect(p[0], p[1], 2, 2); g.fillStyle = '#8d8b80';
    });

    faceTexCache = canvasTexture(c, false, 'secondAmendmentFace');
    return faceTexCache;
  }

  /* ---------- weathered steel textures ---------- */
  function metalTexture() {
    if (metalTexCache) return metalTexCache;
    const c = makeCanvas(64, 64);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#4b5154';
    g.fillRect(0, 0, 64, 64);
    const rnd = seeded(0x4e41544c);
    for (let i = 0; i < 900; i++) {
      const x = (rnd() * 64) | 0, y = (rnd() * 64) | 0;
      const r = rnd();
      if (r < 0.22) g.fillStyle = 'rgba(24,27,29,0.45)';
      else if (r < 0.46) g.fillStyle = 'rgba(109,116,118,0.30)';
      else if (r < 0.64) g.fillStyle = 'rgba(108,68,40,0.30)';
      else if (r < 0.8) g.fillStyle = 'rgba(146,84,44,0.20)';
      else g.fillStyle = 'rgba(72,78,80,0.32)';
      g.fillRect(x, y, 1 + (rnd() < 0.18 ? 1 : 0), 1 + (rnd() < 0.18 ? 1 : 0));
    }
    metalTexCache = canvasTexture(c, true, 'secondAmendmentSteel');
    return metalTexCache;
  }

  function rustTexture() {
    if (rustTexCache) return rustTexCache;
    const c = makeCanvas(32, 32);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#6e452f';
    g.fillRect(0, 0, 32, 32);
    const rnd = seeded(0x52555354);
    for (let i = 0; i < 420; i++) {
      const r = rnd();
      g.fillStyle = r < 0.3 ? '#43291e' : r < 0.58 ? '#8b5a3b' : r < 0.76 ? '#a36a42' : '#593827';
      g.fillRect((rnd() * 32) | 0, (rnd() * 32) | 0, 1, 1);
    }
    rustTexCache = canvasTexture(c, true, 'secondAmendmentRustySteel');
    return rustTexCache;
  }

  function addBox(parent, name, w, h, d, material, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x || 0, y || 0, z || 0);
    m.name = name || '';
    m.castShadow = false;
    m.receiveShadow = false;
    parent.add(m);
    return m;
  }

  function addTubeBetween(parent, a, b, radius, material, sides, name) {
    const start = new THREE.Vector3(a[0], a[1], a[2]);
    const end = new THREE.Vector3(b[0], b[1], b[2]);
    const dir = end.clone().sub(start);
    const len = dir.length();
    if (!(len > 0.001)) return null;
    const geo = new THREE.CylinderGeometry(radius, radius, len, sides || 5, 1, false);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.copy(start).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    if (name) mesh.name = name;
    parent.add(mesh);
    return mesh;
  }

  function addNeonRect(parent, material, x0, x1, y0, y1, z, r) {
    addTubeBetween(parent, [x0, y1, z], [x1, y1, z], r, material, 5, 'neonRectTop');
    addTubeBetween(parent, [x0, y0, z], [x1, y0, z], r, material, 5, 'neonRectBottom');
    addTubeBetween(parent, [x0, y0, z], [x0, y1, z], r, material, 5, 'neonRectLeft');
    addTubeBetween(parent, [x1, y0, z], [x1, y1, z], r, material, 5, 'neonRectRight');
  }

  function createSign(options) {
    const opts = options || {};
    const mountStyle = opts.mountStyle === 'rooftop' ? 'rooftop' : 'roadside';
    const singleSided = opts.singleSided != null
      ? !!opts.singleSided
      : mountStyle === 'rooftop';
    const cabBottom = mountStyle === 'rooftop' ? ROOF_CAB_BOTTOM : ROAD_CAB_BOTTOM;
    const cabCenterY = cabBottom + CAB_H * 0.5;
    const cabTop = cabBottom + CAB_H;

    const group = new THREE.Group();
    group.name = opts.name || 'SecondAmendmentSign';

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: metalTexture(), roughness: 0.82, metalness: 0.34,
      flatShading: true
    });
    steelMat.name = 'secondAmendmentWeatheredSteel';
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x3a4042, roughness: 0.86, metalness: 0.28, flatShading: true
    });
    darkSteelMat.name = 'secondAmendmentDarkFrame';
    const rustMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: rustTexture(), roughness: 0.94, metalness: 0.18,
      flatShading: true
    });
    rustMat.name = 'secondAmendmentRustySteel';
    const boltMat = new THREE.MeshStandardMaterial({
      color: 0x24282a, roughness: 0.7, metalness: 0.55, flatShading: true
    });
    boltMat.name = 'secondAmendmentBolts';
    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0x8f918c, roughness: 0.95, metalness: 0.02, flatShading: true
    });
    concreteMat.name = 'secondAmendmentFooting';

    const faceTex = faceTexture();
    const faceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: faceTex, emissiveMap: faceTex,
      emissive: 0xfff2d6, emissiveIntensity: 0.2,
      roughness: 0.78, metalness: 0.06, flatShading: true
    });
    faceMat.name = 'secondAmendmentBacklitFace';

    /* ---------- cabinet + frames ---------- */
    addBox(group, 'SecondAmendmentCabinet', CAB_W, CAB_H, CAB_D, steelMat, 0, cabCenterY, 0);
    const bezelMat = darkSteelMat;
    const faceZ = CAB_D * 0.5 + 0.004;
    const sides = singleSided ? [1] : [1, -1];
    sides.forEach(function (side) {
      const z = side * (CAB_D * 0.5 + 0.025);
      addBox(group, 'SecondAmendmentBezelTop_' + side, CAB_W, 0.16, 0.05, bezelMat,
        0, cabCenterY + CAB_H * 0.5 - 0.08, z);
      addBox(group, 'SecondAmendmentBezelBottom_' + side, CAB_W, 0.16, 0.05, bezelMat,
        0, cabCenterY - CAB_H * 0.5 + 0.08, z);
      addBox(group, 'SecondAmendmentBezelLeft_' + side, 0.16, CAB_H, 0.05, bezelMat,
        -CAB_W * 0.5 + 0.08, cabCenterY, z);
      addBox(group, 'SecondAmendmentBezelRight_' + side, 0.16, CAB_H, 0.05, bezelMat,
        CAB_W * 0.5 - 0.08, cabCenterY, z);

      const faceGeo = new THREE.PlaneGeometry(FACE_W, FACE_H);
      const face = new THREE.Mesh(faceGeo, faceMat);
      face.name = side > 0 ? 'SecondAmendmentFaceFront' : 'SecondAmendmentFaceBack';
      face.position.set(0, cabCenterY, side * faceZ);
      face.rotation.y = side > 0 ? 0 : Math.PI;
      group.add(face);
    });
    if (singleSided && opts.rearTruss !== false) {
      // Rear steel truss/catwalk backing keeps the back of the roof sign tidy.
      const zBack = -CAB_D * 0.5 - 0.07;
      addBox(group, 'SecondAmendmentRearTrussTop', CAB_W - 0.4, 0.09, 0.09, darkSteelMat,
        0, cabCenterY + CAB_H * 0.5 - 0.22, zBack);
      addBox(group, 'SecondAmendmentRearTrussBottom', CAB_W - 0.4, 0.09, 0.09, darkSteelMat,
        0, cabCenterY - CAB_H * 0.5 + 0.22, zBack);
      [-1.75, 0, 1.75].forEach(function (x, i) {
        addBox(group, 'SecondAmendmentRearTrussUpright_' + i, 0.09, CAB_H - 0.44, 0.09,
          darkSteelMat, x, cabCenterY, zBack);
      });
      addBox(group, 'SecondAmendmentRearCatwalk', CAB_W * 0.78, 0.07, 0.55, darkSteelMat,
        0, cabCenterY - CAB_H * 0.5 - 0.06, -CAB_D * 0.5 - 0.34);
      [-1.9, 1.9].forEach(function (x, i) {
        addBox(group, 'SecondAmendmentRearCatwalkBracket_' + i, 0.08, 0.3, 0.08,
          darkSteelMat, x, cabCenterY - CAB_H * 0.5 - 0.25, -CAB_D * 0.5 - 0.56);
      });
    } else if (singleSided) {
      addBox(group, 'SecondAmendmentRearBacking', CAB_W - 0.15, CAB_H - 0.15, 0.035,
        darkSteelMat, 0, cabCenterY, -CAB_D * 0.5 - 0.02);
    }

    /* ---------- 4 top gooseneck floodlights ---------- */
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff1c8, emissive: 0xffcf7a, emissiveIntensity: 0.2,
      roughness: 0.4, metalness: 0.0
    });
    bulbMat.name = 'secondAmendmentLampBulb';
    const hoodMat = darkSteelMat;
    [-2.05, -0.68, 0.68, 2.05].forEach(function (x, i) {
      const y0 = cabTop - 0.02;
      const pts = [
        [x, y0, 0.02],
        [x, y0 + 0.24, 0.02],
        [x, y0 + 0.33, 0.14],
        [x, y0 + 0.27, 0.34],
        [x, y0 + 0.15, 0.48]
      ];
      for (let k = 0; k < pts.length - 1; k++) {
        addTubeBetween(group, pts[k], pts[k + 1], 0.032, darkSteelMat, 5,
          'SecondAmendmentGooseneck_' + i + '_' + k);
      }
      // Downward-angled hood shade + warm bulb.
      const hoodPos = new THREE.Vector3(x, y0 + 0.1, 0.5);
      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.18, 0.22, 7, 1, true), hoodMat);
      hood.position.copy(hoodPos);
      hood.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(0, -0.74, -0.67).normalize());
      hood.name = 'SecondAmendmentLampHood_' + i;
      group.add(hood);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), bulbMat);
      bulb.position.copy(hoodPos).add(new THREE.Vector3(0, -0.08, -0.075));
      bulb.name = 'SecondAmendmentLampBulb_' + i;
      group.add(bulb);
    });

    /* ---------- neon tube materials / groups ---------- */
    function neonMat(color, name) {
      const m = new THREE.MeshBasicMaterial({ color: color, toneMapped: false });
      m.name = name;
      return m;
    }
    const redHeaderMat = neonMat(RED_OFF, 'secondAmendmentNeonRedHeader');
    const amberSubMat = neonMat(AMBER_OFF, 'secondAmendmentNeonAmberSub');
    const amberCrossMat = neonMat(AMBER_OFF, 'secondAmendmentNeonAmberCross');
    const ringMats = [];
    for (let i = 0; i < 4; i++) {
      ringMats.push(neonMat(RED_OFF, 'secondAmendmentNeonRedRing_' + i));
    }

    function buildNeonSide(side) {
      const ng = new THREE.Group();
      ng.name = side > 0 ? 'SecondAmendmentNeonFront' : 'SecondAmendmentNeonBack';
      ng.rotation.y = side > 0 ? 0 : Math.PI;
      ng.position.set(0, cabCenterY, side * NEON_Z);
      const z = 0;

      // Red neon outlines around the header lettering block.
      const hx0 = pxToLocalX(28), hx1 = pxToLocalX(484);
      const hyTop = pyToLocalY(14), hyBot = pyToLocalY(68);
      addNeonRect(ng, redHeaderMat, hx0, hx1, hyBot, hyTop, z, 0.032);
      // Corner tick accents on the header.
      addTubeBetween(ng, [hx0 + 0.22, hyBot + 0.16, z], [hx0 + 0.62, hyBot + 0.16, z],
        0.024, redHeaderMat, 4, 'neonHeaderTickL');
      addTubeBetween(ng, [hx1 - 0.62, hyBot + 0.16, z], [hx1 - 0.22, hyBot + 0.16, z],
        0.024, redHeaderMat, 4, 'neonHeaderTickR');

      // Amber outlines around the GUNS & AMMO sub-header block.
      const sx0 = pxToLocalX(8), sx1 = pxToLocalX(282);
      const syTop = pyToLocalY(179), syBot = pyToLocalY(231);
      addNeonRect(ng, amberSubMat, sx0, sx1, syBot, syTop, z, 0.03);
      addTubeBetween(ng, [sx0 + 0.2, syBot + 0.15, z], [sx1 - 0.2, syBot + 0.15, z],
        0.022, amberSubMat, 4, 'neonSubAccent');

      // Concentric red bullseye rings.
      const bx = pxToLocalX(BULLSEYE_PX.x);
      const by = pyToLocalY(BULLSEYE_PX.y);
      const ringLocalY = by;
      BULLSEYE_RADII_PX.forEach(function (rpx, i) {
        const r = (rpx / 512) * FACE_W;
        const torus = new THREE.Mesh(
          new THREE.TorusGeometry(r, 0.026, 4, 28),
          ringMats[i]
        );
        torus.position.set(bx, ringLocalY, z);
        torus.name = 'SecondAmendmentBullseyeRing_' + i;
        ng.add(torus);
      });

      // Amber mil-dot scope crosshairs over the bullseye.
      const cg = new THREE.Group();
      cg.name = 'SecondAmendmentScopeCrosshairs';
      const arm = 0.76;
      addTubeBetween(cg, [bx - arm, ringLocalY, z], [bx + arm, ringLocalY, z],
        0.021, amberCrossMat, 4, 'crosshairH');
      addTubeBetween(cg, [bx, ringLocalY - arm, z], [bx, ringLocalY + arm, z],
        0.021, amberCrossMat, 4, 'crosshairV');
      [-0.54, -0.36, -0.18, 0.18, 0.36, 0.54].forEach(function (o, i) {
        addTubeBetween(cg, [bx + o, ringLocalY - 0.035, z], [bx + o, ringLocalY + 0.035, z],
          0.025, amberCrossMat, 4, 'milDotH_' + i);
        addTubeBetween(cg, [bx - 0.035, ringLocalY + o, z], [bx + 0.035, ringLocalY + o, z],
          0.025, amberCrossMat, 4, 'milDotV_' + i);
      });
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 4), amberCrossMat);
      dot.position.set(bx, ringLocalY, z + 0.02);
      dot.name = 'SecondAmendmentCrosshairCenterDot';
      cg.add(dot);
      ng.add(cg);
      return ng;
    }

    group.add(buildNeonSide(1));
    if (!singleSided) group.add(buildNeonSide(-1));

    /* ---------- red / amber bounce lights ---------- */
    const redLight = new THREE.PointLight(0xff2a2a, 0, 9, 2);
    redLight.position.set(-0.8, cabCenterY + 0.2, 0.85);
    redLight.name = 'SecondAmendmentRedBounceLight';
    redLight.visible = false;
    group.add(redLight);
    const amberLight = new THREE.PointLight(0xffaa11, 0, 9, 2);
    amberLight.position.set(0.9, cabCenterY - 0.45, 0.85);
    amberLight.name = 'SecondAmendmentAmberBounceLight';
    amberLight.visible = false;
    group.add(amberLight);

    /* ---------- support frame ---------- */
    function addBaseplate(x, z, plateSize, withFooting) {
      if (withFooting) {
        addBox(group, 'SecondAmendmentFooting', 0.78, 0.32, 0.78, concreteMat, x, 0.16, z);
        addBox(group, 'SecondAmendmentFootingPlate', plateSize, 0.05, plateSize,
          darkSteelMat, x, 0.345, z);
        const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
        corners.forEach(function (c) {
          const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 6), boltMat);
          bolt.position.set(x + c[0] * plateSize * 0.32, 0.395, z + c[1] * plateSize * 0.32);
          group.add(bolt);
        });
        return 0.37;
      }
      addBox(group, 'SecondAmendmentBaseplate', plateSize, 0.05, plateSize,
        rustMat, x, 0.025, z);
      const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      corners.forEach(function (c) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.035, 6), boltMat);
        bolt.position.set(x + c[0] * plateSize * 0.33, 0.068, z + c[1] * plateSize * 0.33);
        group.add(bolt);
      });
      return 0.05;
    }

    const localColliders = [];
    function pushLocalBox(minX, minY, minZ, maxX, maxY, maxZ) {
      localColliders.push(new THREE.Box3(
        new THREE.Vector3(minX, minY, minZ),
        new THREE.Vector3(maxX, maxY, maxZ)));
    }

    if (mountStyle === 'rooftop') {
      // Two short heavy-duty rusted vertical stanchions near the outer thirds.
      [-POST_X, POST_X].forEach(function (x, i) {
        const plateTop = addBaseplate(x, 0, 0.46, false);
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.095, 0.115, ROOF_CAB_BOTTOM - plateTop, 6),
          rustMat);
        post.position.set(x, plateTop + (ROOF_CAB_BOTTOM - plateTop) * 0.5, 0);
        post.name = 'SecondAmendmentStanchion_' + i;
        group.add(post);
        addBox(group, 'SecondAmendmentStanchionFlange_' + i, 0.34, 0.06, 0.34,
          rustMat, x, ROOF_CAB_BOTTOM - 0.03, 0);
        pushLocalBox(x - 0.23, 0, -0.23, x + 0.23, ROOF_CAB_BOTTOM, 0.23);
      });
      // Two 45-degree rear bracing struts from the upper back frame down to
      // bolted mounting pads on the roof deck.
      const braceTopY = 2.62;
      const braceTopZ = -CAB_D * 0.5 - 0.06;
      const braceBotY = 0.05;
      const braceBotZ = BRACE_BOTTOM_Z;
      [-POST_X, POST_X].forEach(function (x, i) {
        const plateTop = addBaseplate(x, braceBotZ, 0.44, false);
        addTubeBetween(group,
          [x, braceBotY, braceBotZ], [x, braceTopY, braceTopZ],
          0.072, rustMat, 5, 'SecondAmendmentRearStrut_' + i);
        // Top gusset bracket on the back frame.
        addBox(group, 'SecondAmendmentRearStrutBracket_' + i, 0.2, 0.24, 0.16,
          darkSteelMat, x, braceTopY - 0.02, braceTopZ + 0.02);
        // Low-poly collider segments following the diagonal strut.
        for (let k = 0; k < 5; k++) {
          const t = (k + 0.5) / 5;
          const cy = braceBotY + (braceTopY - braceBotY) * t;
          const cz = braceBotZ + (braceTopZ - braceBotZ) * t;
          pushLocalBox(x - 0.15, cy - 0.22, cz - 0.22,
            x + 0.15, cy + 0.22, cz + 0.22);
        }
      });
    } else {
      // Roadside tall twin poles on concrete footings.
      [-ROAD_POLE_X, ROAD_POLE_X].forEach(function (x, i) {
        const footTop = addBaseplate(x, 0, 0.62, true);
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.17, cabBottom - footTop, 8),
          steelMat);
        post.position.set(x, footTop + (cabBottom - footTop) * 0.5, 0);
        post.name = 'SecondAmendmentRoadPole_' + i;
        group.add(post);
        addBox(group, 'SecondAmendmentRoadPoleFlange_' + i, 0.42, 0.07, 0.42,
          darkSteelMat, x, cabBottom - 0.035, 0);
        pushLocalBox(x - 0.35, 0, -0.35, x + 0.35, cabBottom, 0.35);
      });
      // Crossbar between the poles just under the cabinet.
      addTubeBetween(group, [-ROAD_POLE_X, cabBottom - 0.22, 0], [ROAD_POLE_X, cabBottom - 0.22, 0],
        0.075, steelMat, 6, 'SecondAmendmentRoadPoleCrossbar');
    }
    // Sign cabinet collider.
    pushLocalBox(-CAB_W * 0.5, cabBottom, -CAB_D * 0.5 - 0.12,
      CAB_W * 0.5, cabTop + 0.35, CAB_D * 0.5 + 0.55);

    const worldColliders = localColliders.map(function () { return new THREE.Box3(); });
    function refreshColliders() {
      group.updateMatrixWorld(true);
      for (let i = 0; i < localColliders.length; i++) {
        worldColliders[i].copy(localColliders[i]).applyMatrix4(group.matrixWorld);
      }
    }
    refreshColliders();

    /* ---------- flashing animation ---------- */
    let night = opts.isNight === true;
    let nightInitialized = false;
    let lastElapsed = 0;
    let wholeFlashNow = false;

    function setNeon(material, on, type) {
      const onColor = type === 'red' ? RED_ON : AMBER_ON;
      const offColor = type === 'red' ? RED_OFF : AMBER_OFF;
      material.color.setHex(on && night ? onColor : offColor);
    }

    function applyAnimation(elapsed) {
      const t = Math.max(0, Number(elapsed) || 0);
      const CYCLE = 2.5;
      const c = ((t % CYCLE) + CYCLE) % CYCLE;
      let headerOn = false, subOn = false, crossOn = false;
      const ringsOn = [false, false, false, false];
      let wholeFlash = false;

      if (night) {
        if (c < 1.5) {
          // Cycle 1: header + sub-header steady; bullseye rings flash inward.
          headerOn = true;
          subOn = true;
          const slot = 1.5 / 4;
          const idx = Math.min(3, Math.floor(c / slot));
          const inSlot = c - idx * slot;
          for (let i = 0; i < 4; i++) ringsOn[i] = (i === idx) && inSlot < slot * 0.78;
        } else {
          // Cycle 2: crosshair lock-on ticks then a brief whole-sign flash.
          const p = c - 1.5;
          if (p < 0.78) {
            headerOn = true;
            subOn = true;
            crossOn = (p < 0.12) || (p >= 0.24 && p < 0.36) || (p >= 0.48 && p < 0.60);
          } else if (p >= 0.78 && p < 0.94) {
            headerOn = true;
            subOn = true;
            crossOn = true;
            ringsOn[0] = ringsOn[1] = ringsOn[2] = ringsOn[3] = true;
            wholeFlash = true;
          }
        }
      }
      wholeFlashNow = wholeFlash;

      setNeon(redHeaderMat, headerOn, 'red');
      setNeon(amberSubMat, subOn, 'amber');
      setNeon(amberCrossMat, crossOn, 'amber');
      for (let i = 0; i < 4; i++) setNeon(ringMats[i], ringsOn[i], 'red');

      const anyRed = night && (headerOn || ringsOn[0] || ringsOn[1] || ringsOn[2] || ringsOn[3]);
      const anyAmber = night && (subOn || crossOn);
      redLight.visible = anyRed;
      redLight.intensity = anyRed ? (wholeFlash ? 1.55 : 0.85) : 0;
      amberLight.visible = anyAmber;
      amberLight.intensity = anyAmber ? (wholeFlash ? 1.7 : 0.95) : 0;

      faceMat.emissiveIntensity = night ? (wholeFlash ? 1.15 : 0.62) : 0.16;
      bulbMat.emissiveIntensity = night ? (wholeFlash ? 1.75 : 1.2) : 0.14;
    }

    function setNightMode(isNight) {
      const n = !!isNight;
      if (nightInitialized && n === night) return night;
      night = n;
      nightInitialized = true;
      group.userData.isNight = night;
      applyAnimation(lastElapsed);
      return night;
    }

    function update(elapsedTime, isNight) {
      if (typeof isNight === 'boolean' && (!nightInitialized || isNight !== night)) {
        setNightMode(isNight);
      }
      lastElapsed = Math.max(0, Number(elapsedTime) || 0);
      applyAnimation(lastElapsed);
    }

    setNightMode(opts.isNight === true);
    applyAnimation(0);

    // Positioning / chaining.
    if (opts.position && isFinite(Number(opts.position.x))) {
      group.position.set(Number(opts.position.x) || 0,
        Number(opts.position.y) || 0, Number(opts.position.z) || 0);
    }
    if (isFinite(Number(opts.x))) group.position.x = Number(opts.x);
    if (isFinite(Number(opts.y))) group.position.y = Number(opts.y);
    if (isFinite(Number(opts.z))) group.position.z = Number(opts.z);
    if (isFinite(Number(opts.rotationY))) group.rotation.y = Number(opts.rotationY);
    else if (isFinite(Number(opts.rotY))) group.rotation.y = Number(opts.rotY);
    if (opts.parent && typeof opts.parent.add === 'function') opts.parent.add(group);
    refreshColliders();

    group.mountSignOnBuilding = function (buildingMesh, mountOpts) {
      return mountSignOnBuilding(group, buildingMesh, mountOpts);
    };
    group.mountOnBuilding = group.mountSignOnBuilding;
    group.update = update;
    group.updateNeon = update;
    group.setNightMode = setNightMode;
    group.userData.mountStyle = mountStyle;
    group.userData.singleSided = singleSided;
    group.userData.colliders = worldColliders;
    group.userData.refreshColliders = refreshColliders;
    group.userData.setNightMode = setNightMode;
    group.userData.update = update;
    group.userData.updateNeon = update;
    group.userData.faceMat = faceMat;
    group.userData.redNeonMat = redHeaderMat;
    group.userData.amberNeonMat = amberSubMat;
    group.userData.crosshairMat = amberCrossMat;
    group.userData.ringMats = ringMats;
    group.userData.bounceLights = { red: redLight, amber: amberLight };
    group.userData.info = {
      mountStyle: mountStyle,
      singleSided: singleSided,
      width: CAB_W,
      height: CAB_H,
      depth: CAB_D,
      cabinetBottom: cabBottom,
      faceMat: faceMat,
      update: update,
      setNightMode: setNightMode
    };

    group.userData.batchableRoot = true;
    group.traverse(function (o) {
      o.userData = o.userData || {};
      o.userData.secondAmendmentSign = true;
    });
    return group;
  }

  /* ---------- auto-snap rooftop mount helper ---------- */
  function mountSignOnBuilding(signGroup, buildingMesh, options) {
    if (!signGroup) return signGroup;
    const opts = options || {};
    const box = new THREE.Box3();
    if (buildingMesh && buildingMesh.isBox3) {
      box.copy(buildingMesh);
    } else if (buildingMesh) {
      if (buildingMesh.updateWorldMatrix) buildingMesh.updateWorldMatrix(true, true);
      else if (buildingMesh.updateMatrixWorld) buildingMesh.updateMatrixWorld(true);
      box.setFromObject(buildingMesh);
    }
    if (box.isEmpty()) return signGroup;
    const center = box.getCenter(new THREE.Vector3());
    const edge = String(opts.edge || 'front').toLowerCase();
    const inset = opts.inset != null && isFinite(Number(opts.inset)) ? Number(opts.inset) : 0.4;
    const offsetX = isFinite(Number(opts.offsetX)) ? Number(opts.offsetX) : 0;
    const elevationOffset = isFinite(Number(opts.elevationOffset))
      ? Number(opts.elevationOffset) : 0;
    let x = center.x, z = center.z, yaw = 0;
    if (edge === 'back') {
      x = center.x + offsetX;
      z = box.min.z + inset;
      yaw = Math.PI;
    } else if (edge === 'left') {
      x = box.min.x + inset;
      z = center.z + offsetX;
      yaw = -Math.PI / 2;
    } else if (edge === 'right') {
      x = box.max.x - inset;
      z = center.z + offsetX;
      yaw = Math.PI / 2;
    } else {
      x = center.x + offsetX;
      z = box.max.z - inset;
      yaw = 0;
    }
    if (opts.rotationY != null && isFinite(Number(opts.rotationY))) {
      yaw = Number(opts.rotationY);
    }
    signGroup.position.set(x, box.max.y + elevationOffset, z);
    signGroup.rotation.y = yaw;
    signGroup.updateMatrixWorld(true);
    if (signGroup.userData && typeof signGroup.userData.refreshColliders === 'function') {
      signGroup.userData.refreshColliders();
    }
    return signGroup;
  }

  CC.createSecondAmendmentSign = createSign;
  CC.mountSignOnBuilding = mountSignOnBuilding;
  window.createSecondAmendmentSign = createSign;
  window.mountSignOnBuilding = mountSignOnBuilding;
})();
