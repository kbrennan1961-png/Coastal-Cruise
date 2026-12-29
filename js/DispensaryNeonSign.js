/* Coastal Cruise - procedural PSX storefront neon sign for Pine Market Dispensary.
 *
 * - dark wire-grid backing frame (1.6 x 1.8) with transformer boxes + chains
 * - glowing green 7-point serrated cannabis leaf tubes (#22ff44)
 * - flashing/chasing electric blue outer leaf outline tubes (#1a8cff)
 * - red "OPEN" neon tube lettering canvas (#ff2222, 256x96, NearestFilter)
 * - additive green / red glow halos + subtle electric buzz animation
 *
 * Usage:
 *   const sign = CC.createDispensaryNeonSign({ x, y, z, rotationY, scale });
 *   scene.add(sign.group);
 *   CC.updateDispensaryNeon(elapsedTime); // called automatically by the game loop
 */
(function () {
  'use strict';

  var CC = (window.CC = window.CC || {});
  var THREE = window.THREE;
  if (!CC || !THREE) return;

  var signs = [];
  CC.dispensaryNeonSigns = signs;

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(e0, e1, x) {
    var t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  }

  /* ---------- textures ---------- */
  var openTexCache = null;
  function openTexture() {
    if (openTexCache) return openTexCache;
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 96;
    var g = c.getContext('2d');
    g.clearRect(0, 0, 256, 96);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 76px Impact, "Arial Narrow", "Arial Black", "DejaVu Sans Condensed", sans-serif';
    g.lineJoin = 'round';
    g.lineCap = 'round';
    // Outer red tube halo stroke, solid red core, and a hot inner highlight.
    g.shadowColor = 'rgba(255,34,34,0.85)';
    g.shadowBlur = 9;
    g.strokeStyle = '#ff2222';
    g.lineWidth = 12;
    g.strokeText('OPEN', 128, 52);
    g.shadowBlur = 4;
    g.strokeStyle = '#ff3b30';
    g.lineWidth = 8;
    g.strokeText('OPEN', 128, 52);
    g.shadowBlur = 0;
    g.fillStyle = '#ff4a3e';
    g.fillText('OPEN', 128, 52);
    g.strokeStyle = 'rgba(255,210,195,0.9)';
    g.lineWidth = 2.2;
    g.strokeText('OPEN', 128, 52);
    var tex = new THREE.CanvasTexture(c);
    tex.name = 'dispensaryNeonOpen';
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    openTexCache = tex;
    return tex;
  }

  var redHaloTexCache = null;
  function redHaloTexture() {
    if (redHaloTexCache) return redHaloTexCache;
    var c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    var g = c.getContext('2d');
    g.clearRect(0, 0, 128, 64);
    var grad = g.createRadialGradient(64, 32, 4, 64, 32, 62);
    grad.addColorStop(0, 'rgba(255,65,50,0.55)');
    grad.addColorStop(0.45, 'rgba(255,34,34,0.26)');
    grad.addColorStop(1, 'rgba(255,20,20,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 64);
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    redHaloTexCache = tex;
    return tex;
  }

  /* ---------- leaf geometry ---------- */
  var LEAF_ANGLES = [-1.08, -0.72, -0.36, 0, 0.36, 0.72, 1.08];
  var LEAF_LENGTHS = [0.60, 0.72, 0.84, 0.92, 0.84, 0.72, 0.60];
  var LEAF_BASE_Y = -0.20;

  function leafletSidePoints(len, halfW, side) {
    var pts = [];
    var steps = 6;
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var w = Math.sin(Math.PI * t) * halfW;
      // Sawtooth serration on both edges
      var serr = (i > 0 && i < steps) ? ((i % 2 === 0) ? 1.0 : 0.62) : 1.0;
      w *= serr;
      pts.push([side * w, -t * len]);
    }
    return pts;
  }

  function transformLeafPoints(points, angle, scale, z) {
    var cs = Math.cos(angle), sn = Math.sin(angle);
    var out = [];
    for (var i = 0; i < points.length; i++) {
      var x = points[i][0] * scale, y = points[i][1] * scale;
      out.push(new THREE.Vector3(
        x * cs - y * sn,
        LEAF_BASE_Y - (x * sn + y * cs),
        z
      ));
    }
    return out;
  }

  function curvedTube(points, closed, radius, mat, segments) {
    var curve = new THREE.CatmullRomCurve3(points, !!closed, 'centripetal', 0.5);
    var geo = new THREE.TubeGeometry(curve, segments || 20, radius, 4, !!closed);
    var mesh = new THREE.Mesh(geo, mat);
    mesh.userData.dynamic = true;
    return mesh;
  }

  var leafHaloTexCache = null;
  function leafHaloTexture() {
    if (leafHaloTexCache) return leafHaloTexCache;
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 192;
    var g = c.getContext('2d');
    g.clearRect(0, 0, 256, 192);
    // Map leaf local coords into the halo canvas: x [-0.72,0.72], y [-0.28,0.82]
    var mapX = function (x) { return 128 + x * (256 / 1.44); };
    var mapY = function (y) { return 192 - ((y + 0.28) / 1.10) * 192; };
    g.save();
    g.shadowColor = 'rgba(34,255,68,0.9)';
    g.shadowBlur = 24;
    g.fillStyle = 'rgba(34,255,68,0.42)';
    for (var li = 0; li < LEAF_ANGLES.length; li++) {
      var pts = leafletSidePoints(LEAF_LENGTHS[li], LEAF_LENGTHS[li] * 0.20, 1);
      var ang = LEAF_ANGLES[li];
      var cs = Math.cos(ang), sn = Math.sin(ang);
      g.beginPath();
      var first = true;
      for (var i = 0; i < pts.length; i++) {
        var x = pts[i][0], y = pts[i][1];
        var wx = x * cs - y * sn, wy = LEAF_BASE_Y - (x * sn + y * cs);
        if (first) { g.moveTo(mapX(wx), mapY(wy)); first = false; }
        else g.lineTo(mapX(wx), mapY(wy));
      }
      var mir = leafletSidePoints(LEAF_LENGTHS[li], LEAF_LENGTHS[li] * 0.20, -1);
      for (i = mir.length - 1; i >= 0; i--) {
        var x2 = mir[i][0], y2 = mir[i][1];
        var wx2 = x2 * cs - y2 * sn, wy2 = LEAF_BASE_Y - (x2 * sn + y2 * cs);
        g.lineTo(mapX(wx2), mapY(wy2));
      }
      g.closePath();
      g.fill();
    }
    g.restore();
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    leafHaloTexCache = tex;
    return tex;
  }

  /* ---------- factory ---------- */
  CC.createDispensaryNeonSign = function (options) {
    options = options || {};
    var x = Number(options.x) || 0;
    var y = Number(options.y) || 0;
    var z = Number(options.z) || 0;
    var yaw = isFinite(Number(options.rotationY)) ? Number(options.rotationY) : 0;
    var scale = isFinite(Number(options.scale)) && Number(options.scale) > 0 ? Number(options.scale) : 1;

    var group = new THREE.Group();
    group.name = options.name || 'DispensaryNeonSign';
    group.position.set(x, y, z);
    group.rotation.y = yaw;
    group.scale.setScalar(scale);

    var darkMetal = new THREE.MeshStandardMaterial({
      color: 0x1f2226, roughness: 0.62, metalness: 0.55, flatShading: true
    });
    darkMetal.name = 'dispensaryNeonFrameMetal';
    var boxMetal = new THREE.MeshStandardMaterial({
      color: 0x2a2e32, roughness: 0.55, metalness: 0.5, flatShading: true
    });
    boxMetal.name = 'dispensaryNeonTransformer';
    var greenMat = new THREE.MeshStandardMaterial({
      color: 0x0b3718, emissive: 0x22ff44, emissiveIntensity: 1.6,
      roughness: 0.32, metalness: 0.05
    });
    greenMat.name = 'dispensaryNeonGreen';
    var blueMatA = new THREE.MeshStandardMaterial({
      color: 0x0a2747, emissive: 0x1a8cff, emissiveIntensity: 2.2,
      roughness: 0.32, metalness: 0.05
    });
    blueMatA.name = 'dispensaryNeonBlueA';
    var blueMatB = new THREE.MeshStandardMaterial({
      color: 0x0a2747, emissive: 0x1a8cff, emissiveIntensity: 0.35,
      roughness: 0.32, metalness: 0.05
    });
    blueMatB.name = 'dispensaryNeonBlueB';
    var greenHaloMat = new THREE.MeshBasicMaterial({
      map: leafHaloTexture(), transparent: true, opacity: 0.30,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    greenHaloMat.name = 'dispensaryNeonGreenHalo';
    var redHaloMat = new THREE.MeshBasicMaterial({
      map: redHaloTexture(), transparent: true, opacity: 0.38,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    redHaloMat.name = 'dispensaryNeonRedHalo';
    var openMat = new THREE.MeshBasicMaterial({
      map: openTexture(), color: 0xffffff, transparent: true,
      depthWrite: false, side: THREE.DoubleSide
    });
    openMat.name = 'dispensaryNeonOpen';

    function addBar(w, h, d, mat, px, py, pz) {
      var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(px, py, pz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    }

    // Dark metallic outer frame and wire-grid backing (1.6 wide x 1.8 tall).
    addBar(1.6, 0.055, 0.065, darkMetal, 0, 0.9, 0);
    addBar(1.6, 0.055, 0.065, darkMetal, 0, -0.9, 0);
    addBar(0.055, 1.8, 0.065, darkMetal, -0.8, 0, 0);
    addBar(0.055, 1.8, 0.065, darkMetal, 0.8, 0, 0);
    [-0.52, -0.26, 0, 0.26, 0.52].forEach(function (gx) {
      addBar(0.018, 1.72, 0.028, darkMetal, gx, 0, -0.038);
    });
    [-0.70, -0.42, -0.14, 0.14, 0.42, 0.70].forEach(function (gy) {
      addBar(1.52, 0.018, 0.028, darkMetal, 0, gy, -0.038);
    });

    // Small transformer boxes on the lower corners and a tiny junction box.
    addBar(0.22, 0.12, 0.10, boxMetal, -0.64, -0.78, -0.075);
    addBar(0.18, 0.11, 0.09, boxMetal, 0.64, -0.79, -0.075);
    addBar(0.12, 0.10, 0.08, boxMetal, -0.66, 0.68, -0.06);
    // Short black cable runs from transformers to the frame.
    addBar(0.018, 0.20, 0.018, boxMetal, -0.63, -0.62, -0.04);
    addBar(0.12, 0.018, 0.018, boxMetal, 0.57, -0.70, -0.04);
    addBar(0.018, 0.18, 0.018, boxMetal, -0.64, 0.55, -0.04);

    // Top hanging chains (two sets of low-poly links).
    var linkGeo = new THREE.TorusGeometry(0.028, 0.008, 4, 6);
    [-0.55, 0.55].forEach(function (cx) {
      for (var i = 0; i < 4; i++) {
        var link = new THREE.Mesh(linkGeo, darkMetal);
        link.position.set(cx, 0.945 + i * 0.072, 0);
        link.rotation.y = (i % 2) ? Math.PI / 2 : 0;
        link.scale.set(1, 1.38, 1);
        group.add(link);
      }
      var anchor = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.011, 4, 6), darkMetal);
      anchor.position.set(cx, 1.24, 0);
      group.add(anchor);
    });

    // Additive green leaf glow halo behind the neon tubes.
    var leafHalo = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 1.10), greenHaloMat);
    leafHalo.position.set(0, 0.265, -0.052);
    leafHalo.renderOrder = 1;
    group.add(leafHalo);

    // Green inner neon leaf tubes (7 serrated leaflets + stem).
    for (var li = 0; li < LEAF_ANGLES.length; li++) {
      var len = LEAF_LENGTHS[li];
      var hw = len * 0.20;
      var right = leafletSidePoints(len, hw, 1);
      var left = leafletSidePoints(len, hw, -1);
      var loop2D = right.concat(left.slice(1, -1).reverse());
      var loopPts = transformLeafPoints(loop2D, LEAF_ANGLES[li], 1.0, 0.058);
      group.add(curvedTube(loopPts, true, 0.0155, greenMat, 18));

      // Slightly larger blue outer outline split into alternating left/right segments.
      var rOuter = transformLeafPoints(leafletSidePoints(len * 1.14, hw * 1.14, 1), LEAF_ANGLES[li], 1.0, 0.028);
      var lOuter = transformLeafPoints(leafletSidePoints(len * 1.14, hw * 1.14, -1), LEAF_ANGLES[li], 1.0, 0.028);
      group.add(curvedTube(rOuter, false, 0.0125, (li % 2 === 0) ? blueMatA : blueMatB, 12));
      group.add(curvedTube(lOuter, false, 0.0125, (li % 2 === 0) ? blueMatB : blueMatA, 12));
    }
    // Green stem
    var stemPts = [
      new THREE.Vector3(0, LEAF_BASE_Y, 0.058),
      new THREE.Vector3(-0.015, LEAF_BASE_Y - 0.09, 0.058),
      new THREE.Vector3(0, LEAF_BASE_Y - 0.16, 0.058)
    ];
    group.add(curvedTube(stemPts, false, 0.0155, greenMat, 6));

    // Red OPEN glow halo + crisp low-res emissive OPEN text.
    var openHalo = new THREE.Mesh(new THREE.PlaneGeometry(1.40, 0.64), redHaloMat);
    openHalo.position.set(0, -0.58, 0.022);
    openHalo.renderOrder = 2;
    group.add(openHalo);
    var openMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.405), openMat);
    openMesh.position.set(0, -0.58, 0.064);
    openMesh.renderOrder = 3;
    group.add(openMesh);

    group.traverse(function (o) {
      o.userData = o.userData || {};
      o.userData.dynamic = true;
    });

    function update(elapsedTime) {
      var t = Number(elapsedTime) || 0;
      var night = (CC.Weather && typeof CC.Weather.night === 'number') ? CC.Weather.night : 0;
      // Dim somewhat in full daylight, bright at dusk and night.
      var lit = 0.42 + 0.58 * smooth(0.05, 0.55, night);

      // Green leaf: steady bright glow with subtle realistic neon hum.
      var humG = 1 + Math.sin(t * 17.3) * 0.045 + Math.sin(t * 43.7 + 0.9) * 0.022;
      greenMat.emissiveIntensity = 1.6 * lit * humG;
      greenHaloMat.opacity = lit * (0.29 + Math.sin(t * 12.1) * 0.03);

      // Blue outline: alternating bright flash/chase + electrical buzz flicker.
      var wave = Math.sin(t * 5.1);
      var brightA = Math.pow(0.5 + 0.5 * wave, 2.2);
      var brightB = Math.pow(0.5 - 0.5 * wave, 2.2);
      var buzz = 1 + Math.sin(t * 61.7) * 0.055 + Math.sin(t * 97.3 + 1.3) * 0.035;
      if (Math.sin(t * 151.1 + 0.4) > 0.94) buzz *= 0.72;
      blueMatA.emissiveIntensity = (0.22 + 2.45 * brightA) * lit * buzz;
      blueMatB.emissiveIntensity = (0.22 + 2.45 * brightB) * lit * buzz;

      // Red OPEN text: bright steady red with gentle neon hum.
      var humR = 1 + Math.sin(t * 19.7) * 0.035 + Math.sin(t * 47.1 + 1.7) * 0.018;
      var redLevel = Math.min(1.25, (0.84 + 0.28 * lit) * humR);
      openMat.color.setRGB(redLevel, redLevel, redLevel);
      redHaloMat.opacity = lit * (0.35 + 0.045 * Math.sin(t * 13.3));
    }

    update(0);
    var handle = { group: group, update: update };
    group.userData.neonUpdate = update;
    signs.push(handle);
    if (options.parent && options.parent.add) options.parent.add(group);
    return handle;
  };

  CC.updateDispensaryNeon = function (elapsedTime) {
    for (var i = 0; i < signs.length; i++) {
      if (signs[i] && typeof signs[i].update === 'function') signs[i].update(elapsedTime);
    }
  };
  window.updateDispensaryNeon = CC.updateDispensaryNeon;
  window.createDispensaryNeonSign = CC.createDispensaryNeonSign;
})();
