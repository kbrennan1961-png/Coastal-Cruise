/* Coastal Cruise - ABC LIQUOR STORE roadside pole sign (1998 PSX style).
 *
 * Single cylindrical steel pole (8 radial segments, shortened height) topped
 * with a dark metal lightbox cabinet, double-sided backlit acrylic faces and
 * a simple vertical cylinder collider.
 *
 * Usage:
 *   const sign = CC.createABCLiquorSign({ x, y, z, rotationY });
 *   scene.add(sign);
 *   CC.updateABCLiquorSigns(CC.Weather.night); // also called from Details.update
 */
(function () {
  'use strict';

  var CC = (window.CC = window.CC || {});
  var THREE = window.THREE;
  if (!CC || !THREE) return;

  var CAB_W = 4.8, CAB_H = 2.6, CAB_D = 0.65;
  var DEFAULT_POLE_H = 3.0; // shortened from the original ~5.5 unit post
  var POLE_RADIUS = 0.16;
  var TEX_W = 256, TEX_H = 128;

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  /* ---------- face texture ---------- */
  var faceTexCache = null;
  function faceTexture() {
    if (faceTexCache) return faceTexCache;
    var c = document.createElement('canvas');
    c.width = TEX_W;
    c.height = TEX_H;
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = false;

    // Clean white acrylic panel with subtle PSX horizontal banding / dither.
    g.fillStyle = '#f6f5ec';
    g.fillRect(0, 0, TEX_W, TEX_H);
    for (var by = 0; by < TEX_H; by += 8) {
      g.fillStyle = ((by / 8) % 2) ? 'rgba(224,221,205,0.20)' : 'rgba(255,255,250,0.16)';
      g.fillRect(0, by, TEX_W, 8);
    }
    for (var dy = 0; dy < TEX_H; dy += 2) {
      for (var dx = 0; dx < TEX_W; dx += 2) {
        if (((dx >> 1) + (dy >> 1)) % 2 === 0) {
          g.fillStyle = 'rgba(208,204,186,0.13)';
          g.fillRect(dx, dy, 1, 1);
        }
      }
    }
    // Slight inner border shading around the acrylic panel.
    g.strokeStyle = 'rgba(170,166,148,0.55)';
    g.lineWidth = 2;
    g.strokeRect(2, 2, TEX_W - 4, TEX_H - 4);
    g.strokeStyle = 'rgba(255,255,250,0.6)';
    g.lineWidth = 1;
    g.strokeRect(4, 4, TEX_W - 8, TEX_H - 8);

    function fittedText(text, centerX, centerY, maxW, maxSize, family) {
      var size = maxSize;
      do {
        g.font = '900 ' + size + 'px ' + family;
        if (g.measureText(text).width <= maxW) break;
        size--;
      } while (size > 10);
      g.font = '900 ' + size + 'px ' + family;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      // Raised plastic lettering: dark bevel/drop shadow then bright red face.
      g.fillStyle = 'rgba(88,14,12,0.50)';
      g.fillText(text, centerX + 2, centerY + 2, maxW);
      g.fillStyle = '#7c100e';
      g.fillText(text, centerX + 1, centerY + 1, maxW);
      g.fillStyle = '#d21b18';
      g.fillText(text, centerX, centerY, maxW);
    }

    fittedText('ABC', 128, 46, 220, 68, 'Impact, "Arial Black", "Arial Narrow", sans-serif');
    fittedText('LIQUOR STORE', 128, 96, 222, 24, '"Arial Narrow", Arial, "DejaVu Sans", sans-serif');

    var tex = new THREE.CanvasTexture(c);
    tex.name = 'abcLiquorFace';
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    faceTexCache = tex;
    return tex;
  }

  /* ---------- weathered charcoal metal texture ---------- */
  var metalTexCache = null;
  function metalTexture() {
    if (metalTexCache) return metalTexCache;
    var c = document.createElement('canvas');
    c.width = 32;
    c.height = 64;
    var g = c.getContext('2d');
    g.fillStyle = '#24282b';
    g.fillRect(0, 0, 32, 64);
    var seed = 9117;
    for (var i = 0; i < 190; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      var x = seed % 32;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      var y = seed % 64;
      var kind = (seed >>> 11) % 10;
      if (kind === 0) g.fillStyle = 'rgba(116,73,42,0.62)'; // rust
      else if (kind === 1) g.fillStyle = 'rgba(145,86,45,0.44)';
      else if (kind < 4) g.fillStyle = 'rgba(16,18,20,0.55)'; // grime
      else g.fillStyle = 'rgba(92,102,106,0.34)'; // worn steel
      g.fillRect(x, y, 1 + (kind % 2), 1);
    }
    // scratches / vertical grime streaks
    g.fillStyle = 'rgba(14,16,18,0.38)';
    g.fillRect(7, 10, 1, 24);
    g.fillRect(22, 28, 1, 20);
    g.fillRect(13, 44, 2, 8);
    var tex = new THREE.CanvasTexture(c);
    tex.name = 'abcLiquorWeatheredMetal';
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    metalTexCache = tex;
    return tex;
  }

  var signs = [];
  CC.ABCLiquorSigns = signs;

  function setAllNight(night) {
    var n = clamp01(Number(night) || 0);
    var intensity = 0.85 + (1.6 - 0.85) * n;
    for (var i = 0; i < signs.length; i++) {
      var info = signs[i] && signs[i].userData ? signs[i].userData.info : null;
      if (info && info.faceMat) info.faceMat.emissiveIntensity = intensity;
    }
  }
  CC.updateABCLiquorSigns = setAllNight;
  window.updateABCLiquorSigns = setAllNight;

  CC.createABCLiquorSign = function (options) {
    options = options || {};
    var x = Number(options.x) || 0;
    var y = Number(options.y) || 0;
    var z = Number(options.z) || 0;
    var yaw = isFinite(Number(options.rotationY)) ? Number(options.rotationY) : 0;
    var scale = isFinite(Number(options.scale)) && Number(options.scale) > 0 ? Number(options.scale) : 1;
    var poleH = (options.poleHeight != null && isFinite(Number(options.poleHeight)))
      ? Math.max(1.0, Number(options.poleHeight)) : DEFAULT_POLE_H;

    var group = new THREE.Group();
    group.name = options.name || 'ABCLiquorSign';
    group.position.set(x, y, z);
    group.rotation.y = yaw;
    group.scale.setScalar(scale);

    var metalMat = new THREE.MeshStandardMaterial({
      map: metalTexture(), color: 0xffffff, roughness: 0.68, metalness: 0.48,
      flatShading: true
    });
    metalMat.name = 'abcLiquorCharcoalMetal';
    var faceMat = new THREE.MeshStandardMaterial({
      map: faceTexture(), emissiveMap: faceTexture(), emissive: 0xfff8e7,
      emissiveIntensity: 0.85, roughness: 0.48, metalness: 0.05
    });
    faceMat.name = 'abcLiquorBacklitFace';

    // Single 8-sided steel mounting pole with base at local (0,0,0).
    var pole = new THREE.Mesh(
      new THREE.CylinderGeometry(POLE_RADIUS, POLE_RADIUS, poleH, 8),
      metalMat
    );
    pole.position.y = poleH * 0.5;
    pole.castShadow = true;
    pole.receiveShadow = true;
    pole.name = 'ABCLiquorPole';
    group.add(pole);
    // Small low-poly base collar and cabinet mounting collar.
    var baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.30, 0.12, 8), metalMat);
    baseCollar.position.y = 0.06;
    group.add(baseCollar);

    // Lightbox cabinet mounted across the top of the shortened pole.
    var cabinetY = poleH + CAB_H * 0.5 - 0.35;
    var cabinet = new THREE.Mesh(new THREE.BoxGeometry(CAB_W, CAB_H, CAB_D), metalMat);
    cabinet.position.y = cabinetY;
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    cabinet.name = 'ABCLiquorCabinet';
    group.add(cabinet);
    var collar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.45), metalMat);
    collar.position.y = cabinetY - CAB_H * 0.5 - 0.08;
    group.add(collar);

    // Dark metal bezel frame strips around the cabinet front/back.
    function trim(w, h, d, px, py, pz) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), metalMat);
      m.position.set(px, py, pz);
      m.castShadow = true;
      group.add(m);
    }
    var bezelZ = CAB_D * 0.5 + 0.035;
    [1, -1].forEach(function (side) {
      var zf = side * bezelZ;
      trim(CAB_W + 0.08, 0.16, 0.09, 0, cabinetY + CAB_H * 0.5 - 0.04, zf);
      trim(CAB_W + 0.08, 0.16, 0.09, 0, cabinetY - CAB_H * 0.5 + 0.04, zf);
      trim(0.16, CAB_H, 0.09, -CAB_W * 0.5 + 0.04, cabinetY, zf);
      trim(0.16, CAB_H, 0.09, CAB_W * 0.5 - 0.04, cabinetY, zf);
    });

    // Slightly inset white acrylic faces on both front (+Z) and back (-Z).
    var faceW = CAB_W - 0.32, faceH = CAB_H - 0.30;
    var faceFront = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), faceMat);
    faceFront.position.set(0, cabinetY, CAB_D * 0.5 + 0.006);
    faceFront.name = 'ABCLiquorFaceFront';
    group.add(faceFront);
    var faceBack = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), faceMat);
    faceBack.position.set(0, cabinetY, -CAB_D * 0.5 - 0.006);
    faceBack.rotation.y = Math.PI;
    faceBack.name = 'ABCLiquorFaceBack';
    group.add(faceBack);

    // Simple vertical cylinder collider for the mounting pole.
    var collider = null;
    if (options.collider !== false && CC.World) {
      collider = {
        x: x, z: z, r: POLE_RADIUS + 0.14, type: 'sign',
        name: 'ABCLiquorSign', y: y
      };
      if (!CC.World.obstacles) CC.World.obstacles = [];
      CC.World.obstacles.push(collider);
    }

    group.traverse(function (o) {
      o.userData = o.userData || {};
      o.userData.dynamic = true;
    });
    var info = {
      faceMat: faceMat,
      collider: collider,
      poleHeight: poleH,
      cabinetY: cabinetY,
      width: CAB_W, height: CAB_H, depth: CAB_D,
      setNight: function (night) {
        faceMat.emissiveIntensity = 0.85 + 0.75 * clamp01(Number(night) || 0);
      }
    };
    group.userData.info = info;
    group.userData.setNight = info.setNight;
    if (signs.indexOf(group) < 0) signs.push(group);
    if (CC.Weather && typeof CC.Weather.night === 'number') info.setNight(CC.Weather.night);
    if (options.parent && options.parent.add) options.parent.add(group);
    return group;
  };

  window.createABCLiquorSign = CC.createABCLiquorSign;
})();
