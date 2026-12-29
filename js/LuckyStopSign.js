/* Coastal Cruise - 1998 PSX-style Lucky Stop roadside pole sign.
 *
 * Two tall 8-sided galvanized steel posts on concrete footings support a wide
 * chamfered lightbox with a beveled dark metal trim frame. Front and back
 * faces share a crisp 256x128 nearest-filtered texture with an emissive map
 * for day/night backlighting.
 *
 * Usage: scene.add(CC.createLuckyStopSign({ x, y, z, rotationY }));
 */
(function () {
  'use strict';

  var CC = (window.CC = window.CC || {});
  var THREE = window.THREE;
  if (!CC || !THREE) return;

  var TEX_W = 256, TEX_H = 128;
  var CAB_W = 10.2, CAB_H = 5.2, CAB_D = 0.90;
  var POST_SPACING = 7.6, POST_R = 0.23, POST_H = 10.0, POST_Z = -0.08;
  var FOOT_H = 0.42, FOOT_W = 0.92;

  function roundRect(g, x, y, w, h, r) {
    r = Math.min(r, w * 0.5, h * 0.5);
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }

  function drawClover(g, cx, cy, r, color, outline) {
    g.save();
    g.translate(cx, cy);
    // Four heart-shaped leaves arranged as a four-leaf clover.
    for (var i = 0; i < 4; i++) {
      g.save();
      g.rotate(i * Math.PI / 2 + Math.PI / 4);
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-r * 0.85, -r * 0.35, -r * 0.95, -r * 1.10, -r * 0.32, -r * 1.18);
      g.bezierCurveTo(-r * 0.10, -r * 1.22, 0, -r * 0.98, 0, -r * 0.86);
      g.bezierCurveTo(0, -r * 0.98, r * 0.10, -r * 1.22, r * 0.32, -r * 1.18);
      g.bezierCurveTo(r * 0.95, -r * 1.10, r * 0.85, -r * 0.35, 0, 0);
      g.closePath();
      g.fillStyle = color;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = outline;
      g.stroke();
      g.restore();
    }
    // Short stem.
    g.strokeStyle = outline;
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(0, 1);
    g.lineTo(0, r * 0.95);
    g.stroke();
    g.strokeStyle = color;
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(0, 1);
    g.lineTo(0, r * 0.92);
    g.stroke();
    g.restore();
  }

  var faceTexCache = null;
  function faceTexture() {
    if (faceTexCache) return faceTexCache;
    var c = document.createElement('canvas');
    c.width = TEX_W;
    c.height = TEX_H;
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = false;

    // Solid pitch-black background with a glowing electric-blue rounded border.
    g.fillStyle = '#030508';
    g.fillRect(0, 0, TEX_W, TEX_H);
    // Subtle PSX blue-black dithering inside the border glow.
    for (var dy = 4; dy < TEX_H - 4; dy += 4) {
      for (var dx = 4; dx < TEX_W - 4; dx += 4) {
        if (((dx + dy) / 4) % 2 === 0) {
          g.fillStyle = 'rgba(20,90,150,0.08)';
          g.fillRect(dx, dy, 2, 2);
        }
      }
    }
    g.save();
    g.shadowColor = 'rgba(30,155,255,0.9)';
    g.shadowBlur = 8;
    g.strokeStyle = '#1c8fe8';
    g.lineWidth = 7;
    roundRect(g, 5, 5, TEX_W - 10, TEX_H - 10, 13);
    g.stroke();
    g.restore();
    g.strokeStyle = '#63c9ff';
    g.lineWidth = 2.5;
    roundRect(g, 5, 5, TEX_W - 10, TEX_H - 10, 13);
    g.stroke();
    g.strokeStyle = '#0c6fc4';
    g.lineWidth = 1;
    roundRect(g, 9, 9, TEX_W - 18, TEX_H - 18, 10);
    g.stroke();

    // Top-left bright blue four-leaf clover with white outline.
    drawClover(g, 31, 32, 10.0, '#229cff', '#ffffff');

    // Top center/right: LUCKY in bold blue block letters with white outline.
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    var luckySize = 48;
    var luckyFont = 'Impact, "Arial Black", "Arial Narrow", Arial, sans-serif';
    do {
      g.font = '900 ' + luckySize + 'px ' + luckyFont;
      if (g.measureText('LUCKY').width <= 176) break;
      luckySize--;
    } while (luckySize > 16);
    g.font = '900 ' + luckySize + 'px ' + luckyFont;
    g.strokeStyle = '#ffffff';
    g.lineWidth = 7;
    g.strokeText('LUCKY', 150, 31, 176);
    g.fillStyle = '#239dff';
    g.fillText('LUCKY', 150, 31, 176);

    // Middle: italic white STOP flanked by blue speed lines.
    g.strokeStyle = '#1f9dff';
    g.lineCap = 'round';
    [[16, 58, 62, 2.5], [24, 68, 66, 3.5], [14, 78, 58, 2.5]].forEach(function (ln) {
      g.lineWidth = ln[3];
      g.beginPath();
      g.moveTo(ln[0], ln[1]);
      g.lineTo(ln[2], ln[1]);
      g.stroke();
    });
    [[194, 58, 240, 2.5], [190, 68, 232, 3.5], [198, 78, 240, 2.5]].forEach(function (ln) {
      g.lineWidth = ln[3];
      g.beginPath();
      g.moveTo(ln[0], ln[1]);
      g.lineTo(ln[2], ln[1]);
      g.stroke();
    });
    g.font = 'italic 900 48px Impact, "Arial Black", "Arial Narrow", Arial, sans-serif';
    g.strokeStyle = '#0b3f78';
    g.lineWidth = 4;
    g.strokeText('STOP', 128, 70, 116);
    g.fillStyle = '#ffffff';
    g.fillText('STOP', 128, 70, 116);

    // Lower banner: rounded electric-blue pill bar with white italic text.
    g.fillStyle = '#1d8fe8';
    roundRect(g, 38, 86, 180, 23, 11.5);
    g.fill();
    g.strokeStyle = '#73d0ff';
    g.lineWidth = 1.5;
    roundRect(g, 38, 86, 180, 23, 11.5);
    g.stroke();
    g.font = 'italic 900 14px "Arial Narrow", Arial, "DejaVu Sans", sans-serif';
    g.fillStyle = '#ffffff';
    g.fillText('\u2014 CONVENIENCE STORE \u2014', 128, 98, 162);

    // Bottom row: small white uppercase categories separated by blue dots.
    var words = ['SNACKS', 'DRINKS', 'LOTTERY', 'CIGARETTES', 'VAPE', 'MORE'];
    var sep = ' \u2022 ';
    var rowFontSize = 8;
    var rowFont = 'bold ' + rowFontSize + 'px Arial, "DejaVu Sans", sans-serif';
    g.font = rowFont;
    var totalW = 0;
    for (var wi = 0; wi < words.length; wi++) {
      totalW += g.measureText(words[wi]).width;
      if (wi < words.length - 1) totalW += g.measureText(sep).width;
    }
    while (totalW > TEX_W - 24 && rowFontSize > 6) {
      rowFontSize--;
      rowFont = 'bold ' + rowFontSize + 'px Arial, "DejaVu Sans", sans-serif';
      g.font = rowFont;
      totalW = 0;
      for (wi = 0; wi < words.length; wi++) {
        totalW += g.measureText(words[wi]).width;
        if (wi < words.length - 1) totalW += g.measureText(sep).width;
      }
    }
    var tx = Math.round((TEX_W - totalW) * 0.5);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    for (wi = 0; wi < words.length; wi++) {
      g.fillStyle = '#ffffff';
      g.fillText(words[wi], tx, 115);
      tx += g.measureText(words[wi]).width;
      if (wi < words.length - 1) {
        g.fillStyle = '#259fff';
        g.fillText(' \u2022 ', tx, 115);
        tx += g.measureText(sep).width;
      }
    }

    var tex = new THREE.CanvasTexture(c);
    tex.name = 'luckyStopLightboxFace';
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    faceTexCache = tex;
    return tex;
  }

  // Shared art/material helpers so other Lucky Stop branded signs can show
  // the exact same backlit face without duplicating the artwork.
  CC.getLuckyStopFaceTexture = faceTexture;
  CC.createLuckyStopFaceMaterial = function () {
    var mat = new THREE.MeshStandardMaterial({
      map: faceTexture(), emissiveMap: faceTexture(), emissive: 0xd8f5ff,
      emissiveIntensity: 0.25, roughness: 0.42, metalness: 0.05
    });
    mat.name = 'luckyStopBacklitFace';
    return mat;
  };

  var metalTexCache = null;
  function metalTexture() {
    if (metalTexCache) return metalTexCache;
    var c = document.createElement('canvas');
    c.width = 16;
    c.height = 64;
    var g = c.getContext('2d');
    g.fillStyle = '#4f575b';
    g.fillRect(0, 0, 16, 64);
    var seed = 9929;
    for (var i = 0; i < 170; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      var x = seed % 16;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      var y = seed % 64;
      var v = 61 + ((seed >>> 8) % 44);
      g.fillStyle = 'rgb(' + v + ',' + (v + 5) + ',' + (v + 8) + ')';
      g.fillRect(x, y, 1, 1);
    }
    g.fillStyle = 'rgba(28,32,35,0.55)';
    g.fillRect(11, 8, 1, 20);
    g.fillRect(3, 36, 1, 16);
    g.fillStyle = 'rgba(144,155,158,0.4)';
    g.fillRect(0, 0, 1, 64);
    g.fillRect(15, 0, 1, 64);
    var tex = new THREE.CanvasTexture(c);
    tex.name = 'luckyStopGalvanizedMetal';
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    metalTexCache = tex;
    return tex;
  }

  function chamferedPrismGeometry(w, h, d, bevel) {
    var hw = w * 0.5, hh = h * 0.5, c = bevel || 0.35;
    var shape = new THREE.Shape();
    shape.moveTo(-hw + c, -hh);
    shape.lineTo(hw - c, -hh);
    shape.lineTo(hw, -hh + c);
    shape.lineTo(hw, hh - c);
    shape.lineTo(hw - c, hh);
    shape.lineTo(-hw + c, hh);
    shape.lineTo(-hw, hh - c);
    shape.lineTo(-hw, -hh + c);
    shape.closePath();
    var geo = new THREE.ExtrudeGeometry(shape, {
      depth: d, bevelEnabled: false, curveSegments: 1, steps: 1
    });
    geo.translate(0, 0, -d * 0.5);
    return geo;
  }

  var signs = [];
  CC.LuckyStopSigns = signs;

  function setAllLuckyNight(night) {
    var n = Math.max(0, Math.min(1, Number(night) || 0));
    var intensity = 0.25 + (1.2 - 0.25) * n;
    for (var i = 0; i < signs.length; i++) {
      var info = signs[i] && signs[i].userData ? signs[i].userData.info : null;
      if (info && info.faceMat) info.faceMat.emissiveIntensity = intensity;
    }
  }
  CC.updateLuckyStopSigns = setAllLuckyNight;
  window.updateLuckyStopSigns = setAllLuckyNight;

  CC.createLuckyStopSign = function (options) {
    options = options || {};
    var x = Number(options.x) || 0;
    var y = Number(options.y) || 0;
    var z = Number(options.z) || 0;
    var yaw = isFinite(Number(options.rotationY)) ? Number(options.rotationY) : 0;
    var name = options.name || 'LuckyStopSign';

    var group = new THREE.Group();
    group.name = name;
    group.position.set(x, y, z);
    group.rotation.y = yaw;

    var metalMat = new THREE.MeshStandardMaterial({
      map: metalTexture(), color: 0xffffff, roughness: 0.55, metalness: 0.62,
      flatShading: true
    });
    metalMat.name = 'luckyStopDarkMetal';
    var concreteMat = new THREE.MeshStandardMaterial({
      color: 0x8e908b, roughness: 0.95, metalness: 0.02, flatShading: true
    });
    concreteMat.name = 'luckyStopFooting';
    var faceMat = CC.createLuckyStopFaceMaterial();

    // Two tall 8-sided galvanized steel posts anchored in concrete footings.
    [-POST_SPACING * 0.5, POST_SPACING * 0.5].forEach(function (px) {
      var footing = new THREE.Mesh(
        new THREE.BoxGeometry(FOOT_W, FOOT_H, FOOT_W), concreteMat
      );
      footing.position.set(px, FOOT_H * 0.5, POST_Z);
      footing.castShadow = true;
      footing.receiveShadow = true;
      footing.name = 'LuckyStopFooting';
      group.add(footing);
      var post = new THREE.Mesh(
        new THREE.CylinderGeometry(POST_R, POST_R * 1.06, POST_H, 8, 1),
        metalMat
      );
      post.position.set(px, FOOT_H * 0.5 + POST_H * 0.5, POST_Z);
      post.castShadow = true;
      post.receiveShadow = true;
      post.name = 'LuckyStopPost';
      group.add(post);
    });

    // Wide chamfered lightbox cabinet across the top of the posts.
    var cabY = POST_H + FOOT_H * 0.5 - 0.45;
    var cabinet = new THREE.Mesh(
      chamferedPrismGeometry(CAB_W, CAB_H, CAB_D, 0.42), metalMat
    );
    cabinet.position.set(0, cabY, 0);
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    cabinet.name = 'LuckyStopLightbox';
    group.add(cabinet);

    // Dark metal trim frame strips around the front/back faces.
    function trim(w, h, d, px, py, pz) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), metalMat);
      m.position.set(px, py, pz);
      m.castShadow = true;
      group.add(m);
    }
    var faceW = 9.6, faceH = 4.8;
    var trimZ = CAB_D * 0.5 + 0.045;
    [1, -1].forEach(function (side) {
      var zf = side * trimZ;
      trim(faceW + 0.36, 0.18, 0.10, 0, cabY + faceH * 0.5 + 0.04, zf);
      trim(faceW + 0.36, 0.18, 0.10, 0, cabY - faceH * 0.5 - 0.04, zf);
      trim(0.18, faceH + 0.26, 0.10, -faceW * 0.5 - 0.09, cabY, zf);
      trim(0.18, faceH + 0.26, 0.10, faceW * 0.5 + 0.09, cabY, zf);
    });

    // Backlit front (+Z) and back (-Z) faces.
    var faceFront = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), faceMat);
    faceFront.position.set(0, cabY, CAB_D * 0.5 + 0.012);
    faceFront.name = 'LuckyStopFaceFront';
    group.add(faceFront);
    var faceBack = new THREE.Mesh(new THREE.PlaneGeometry(faceW, faceH), faceMat);
    faceBack.position.set(0, cabY, -CAB_D * 0.5 - 0.012);
    faceBack.rotation.y = Math.PI;
    faceBack.name = 'LuckyStopFaceBack';
    group.add(faceBack);

    group.traverse(function (o) {
      o.userData = o.userData || {};
      o.userData.dynamic = true;
    });
    var info = {
      faceMat: faceMat,
      cabinetY: cabY,
      width: CAB_W, height: CAB_H, depth: CAB_D,
      setNight: function (night) {
        faceMat.emissiveIntensity = 0.25 + 0.95 * Math.max(0, Math.min(1, Number(night) || 0));
      }
    };
    group.userData.info = info;
    group.userData.setNight = info.setNight;
    if (signs.indexOf(group) < 0) signs.push(group);
    if (CC.Weather && typeof CC.Weather.night === 'number') info.setNight(CC.Weather.night);
    if (options.parent && options.parent.add) options.parent.add(group);
    return group;
  };

  window.createLuckyStopSign = CC.createLuckyStopSign;
})();
