/* Coastal Cruise - Washington NC "Wave Transit" PSX bus stop sign.
 *
 * Low-poly 1998-style pole sign:
 *   - 0.08 x 3.4 x 0.08 galvanized square post with punched-hole pixel texture
 *   - white Stop ID header plate (0.85 x 0.32 x 0.02) at y ~3.15
 *   - royal-blue main BUS STOP plate (0.78 x 1.05 x 0.02) at y ~2.40
 *   - crisp nearest-filtered canvas textures, metallic silver backs
 *   - simple vertical box/cylinder collider around the post
 *
 * Usage: const sign = CC.createWaveTransitBusStop({ x, y, z, rotationY, stopId, routes });
 */
(function () {
  'use strict';

  var CC = (window.CC = window.CC || {});
  var THREE = window.THREE;
  if (!CC || !THREE) return;

  var POST_W = 0.08;
  var POST_H = 3.4;
  var HEADER_W = 0.85, HEADER_H = 0.32, PLATE_D = 0.02, HEADER_Y = 3.15;
  var MAIN_W = 0.78, MAIN_H = 1.05, MAIN_Y = 2.40;
  var DEFAULT_ROUTES = [
    { number: '106', color: '#2ea84a' },
    { number: '109', color: '#7b3fa0' },
    { number: '210', color: '#e5b822', textColor: '#111111' }
  ];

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

  /* ---------- textures ---------- */
  var poleTexCache = null;
  function poleTexture() {
    if (poleTexCache) return poleTexCache;
    var c = document.createElement('canvas');
    c.width = 16;
    c.height = 128;
    var g = c.getContext('2d');
    g.fillStyle = '#98a1a4';
    g.fillRect(0, 0, 16, 128);
    var seed = 5173;
    for (var i = 0; i < 230; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      var x = seed % 16;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      var y = seed % 128;
      var v = 126 + ((seed >>> 8) % 48);
      g.fillStyle = 'rgb(' + v + ',' + (v + 5) + ',' + (v + 7) + ')';
      g.fillRect(x, y, 1, 1);
    }
    g.fillStyle = 'rgba(66,74,76,0.45)';
    g.fillRect(0, 0, 1, 128);
    g.fillRect(15, 0, 1, 128);
    g.fillStyle = 'rgba(228,237,238,0.42)';
    g.fillRect(1, 0, 1, 128);
    // Repeating dark square punch-holes down the face.
    for (var hy = 3; hy < 128; hy += 8) {
      g.fillStyle = '#252c2f';
      g.fillRect(6, hy, 4, 4);
      g.fillStyle = '#b9c3c5';
      g.fillRect(6, hy + 4, 4, 1);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.name = 'waveTransitPoleSteel';
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    poleTexCache = tex;
    return tex;
  }

  function headerTexture(stopId) {
    var id = String(stopId == null ? '5136' : stopId).slice(0, 4);
    var c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#f4f5ef';
    g.fillRect(0, 0, 128, 64);
    // subtle PSX banding
    for (var y = 0; y < 64; y += 4) {
      g.fillStyle = (y / 4) % 2 ? 'rgba(180,188,186,0.12)' : 'rgba(255,255,255,0.14)';
      g.fillRect(0, y, 128, 4);
    }
    g.strokeStyle = '#263238';
    g.lineWidth = 2;
    g.strokeRect(2, 2, 124, 60);

    // Bolt dots top/bottom center.
    g.fillStyle = '#364247';
    [8, 56].forEach(function (by) {
      g.beginPath();
      g.arc(64, by, 2, 0, Math.PI * 2);
      g.fill();
    });

    // Left: blue wave swoosh over small "Wave Transit" text.
    g.strokeStyle = '#1976d2';
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(8, 23);
    g.bezierCurveTo(16, 11, 28, 35, 40, 21);
    g.bezierCurveTo(46, 14, 53, 17, 58, 22);
    g.stroke();
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(10, 30);
    g.bezierCurveTo(20, 21, 31, 38, 43, 28);
    g.bezierCurveTo(49, 23, 54, 25, 58, 29);
    g.stroke();
    g.fillStyle = '#1652b8';
    g.font = 'bold 10px Arial, "DejaVu Sans", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('Wave Transit', 34, 47, 56);

    // Right: bold dark-blue 4-digit stop ID.
    var size = 34;
    var family = 'Impact, "Arial Black", "Arial Narrow", Arial, sans-serif';
    do {
      g.font = '900 ' + size + 'px ' + family;
      if (g.measureText(id).width <= 48) break;
      size--;
    } while (size > 12);
    g.font = '900 ' + size + 'px ' + family;
    g.fillStyle = '#103b72';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(id, 96, 34, 48);

    var tex = new THREE.CanvasTexture(c);
    tex.name = 'waveTransitHeader_' + id;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function drawBusIcon(g, cx, cy, color) {
    g.fillStyle = color;
    // Pixel-art bus body.
    g.fillRect(cx - 9, cy - 6, 18, 10);
    g.fillRect(cx - 7, cy - 8, 14, 2);
    // Windows cut in blue.
    g.fillStyle = '#1652b8';
    g.fillRect(cx - 7, cy - 4, 4, 3);
    g.fillRect(cx - 2, cy - 4, 4, 3);
    g.fillRect(cx + 3, cy - 4, 4, 3);
    g.fillStyle = color;
    // Wheels.
    g.fillRect(cx - 7, cy + 4, 4, 3);
    g.fillRect(cx + 3, cy + 4, 4, 3);
  }

  function drawWheelchairIcon(g, cx, cy, color) {
    g.fillStyle = color;
    // Head
    g.fillRect(cx - 2, cy - 9, 4, 4);
    // Torso / seat
    g.fillRect(cx - 1, cy - 4, 3, 7);
    g.fillRect(cx - 1, cy + 2, 7, 2);
    // Wheel ring (blocky pixel circle)
    g.fillRect(cx - 4, cy + 2, 2, 2);
    g.fillRect(cx - 5, cy + 4, 2, 4);
    g.fillRect(cx - 4, cy + 8, 2, 2);
    g.fillRect(cx + 2, cy + 8, 3, 2);
    g.fillRect(cx + 5, cy + 5, 2, 4);
    g.fillRect(cx + 4, cy + 3, 2, 2);
  }

  function mainTexture(routes) {
    var list = (Array.isArray(routes) && routes.length ? routes : DEFAULT_ROUTES).slice(0, 3);
    var c = document.createElement('canvas');
    c.width = 128;
    c.height = 192;
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = false;

    // Royal blue face with subtle pixel banding / dither.
    g.fillStyle = '#1652b8';
    g.fillRect(0, 0, 128, 192);
    for (var y = 0; y < 192; y += 6) {
      g.fillStyle = (y / 6) % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,20,0.07)';
      g.fillRect(0, y, 128, 6);
    }
    for (var dy = 0; dy < 192; dy += 2) {
      for (var dx = 0; dx < 128; dx += 2) {
        if (((dx >> 1) + (dy >> 1)) % 2 === 0) {
          g.fillStyle = 'rgba(255,255,255,0.035)';
          g.fillRect(dx, dy, 1, 1);
        }
      }
    }

    // White inner rounded border + bolt dots.
    g.strokeStyle = '#f5f7fa';
    g.lineWidth = 2.4;
    roundRect(g, 6, 6, 116, 180, 8);
    g.stroke();
    [12, 181].forEach(function (by) {
      g.fillStyle = '#dfe6ec';
      g.beginPath();
      g.arc(64, by, 2.3, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#8391a0';
      g.lineWidth = 1;
      g.stroke();
    });

    // BUS STOP header
    g.fillStyle = '#ffffff';
    var size = 26;
    var family = 'Impact, "Arial Black", "Arial Narrow", Arial, sans-serif';
    do {
      g.font = '900 ' + size + 'px ' + family;
      if (g.measureText('BUS STOP').width <= 104) break;
      size--;
    } while (size > 12);
    g.font = '900 ' + size + 'px ' + family;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('BUS STOP', 64, 30, 104);

    // Color-coded route badges, up to three.
    var badgeH = 27, gap = 5;
    var totalH = list.length * badgeH + Math.max(0, list.length - 1) * gap;
    var startY = 48 + Math.max(0, (92 - totalH) * 0.5);
    list.forEach(function (route, i) {
      var by = startY + i * (badgeH + gap);
      var color = route && route.color ? route.color : '#2ea84a';
      var textColor = route && route.textColor ? route.textColor : '#ffffff';
      var label = String(route && route.number != null ? route.number : '');
      g.fillStyle = color;
      roundRect(g, 18, by, 92, badgeH, 6);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.65)';
      g.lineWidth = 1;
      roundRect(g, 18.5, by + 0.5, 91, badgeH - 1, 5.5);
      g.stroke();
      g.fillStyle = textColor;
      g.font = '900 19px Arial, "DejaVu Sans", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(label, 64, by + badgeH * 0.5 + 0.5, 80);
    });

    // Pixel-art bus + wheelchair icons.
    drawBusIcon(g, 47, 151, '#ffffff');
    drawWheelchairIcon(g, 78, 150, '#ffffff');

    // Footer: phone left, web right.
    g.fillStyle = '#ffffff';
    g.font = 'bold 8px Arial, "DejaVu Sans", sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillText('910-343-0106', 9, 171, 58);
    g.textAlign = 'right';
    g.fillText('wavetransit.com', 119, 171, 58);

    var tex = new THREE.CanvasTexture(c);
    tex.name = 'waveTransitBusStopMain';
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  /* ---------- factory ---------- */
  CC.createWaveTransitBusStop = function (options) {
    options = options || {};
    var x = Number(options.x) || 0;
    var y = Number(options.y) || 0;
    var z = Number(options.z) || 0;
    var yaw = isFinite(Number(options.rotationY)) ? Number(options.rotationY) : 0;
    var stopId = options.stopId != null ? String(options.stopId) : '5136';
    var routes = Array.isArray(options.routes) ? options.routes : DEFAULT_ROUTES;

    var group = new THREE.Group();
    group.userData.batchableRoot = true;
    group.name = options.name || ('WaveTransitBusStop_' + stopId);
    group.position.set(x, y, z);
    group.rotation.y = yaw;

    var poleMat = new THREE.MeshLambertMaterial({
      map: poleTexture(), color: 0xffffff, flatShading: true
    });
    poleMat.name = 'waveTransitGalvanizedPost';
    var silverMat = new THREE.MeshStandardMaterial({
      color: 0xc5cbcf, roughness: 0.38, metalness: 0.72, flatShading: true
    });
    silverMat.name = 'waveTransitAluminumBack';
    var headerMat = new THREE.MeshBasicMaterial({ map: headerTexture(stopId) });
    headerMat.name = 'waveTransitHeaderFace';
    var mainMat = new THREE.MeshBasicMaterial({ map: mainTexture(routes) });
    mainMat.name = 'waveTransitMainFace';

    // Galvanized square post, bottom at local y=0, top at y=3.4.
    var post = new THREE.Mesh(
      new THREE.BoxGeometry(POST_W, POST_H, POST_W),
      poleMat
    );
    post.position.y = POST_H * 0.5;
    post.castShadow = true;
    post.receiveShadow = true;
    post.name = 'WaveTransitPost';
    group.add(post);
    var postCap = new THREE.Mesh(new THREE.BoxGeometry(POST_W + 0.025, 0.03, POST_W + 0.025), silverMat);
    postCap.position.y = POST_H + 0.015;
    group.add(postCap);

    var plateZ = POST_W * 0.5 + PLATE_D * 0.5 + 0.002;
    function addPlate(w, h, cy, frontMat, name) {
      var plate = new THREE.Mesh(new THREE.BoxGeometry(w, h, PLATE_D), silverMat);
      plate.position.set(0, cy, plateZ);
      plate.castShadow = true;
      plate.receiveShadow = true;
      plate.name = name + 'Backing';
      group.add(plate);
      var face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), frontMat);
      face.position.set(0, cy, plateZ + PLATE_D * 0.5 + 0.001);
      face.name = name + 'Face';
      group.add(face);
      return face;
    }
    addPlate(HEADER_W, HEADER_H, HEADER_Y, headerMat, 'WaveTransitHeaderPlate');
    addPlate(MAIN_W, MAIN_H, MAIN_Y, mainMat, 'WaveTransitMainPlate');

    // Simple vertical box collider around the post + circle obstacle for
    // the shared pedestrian/vehicle sliding system.
    var collider = null;
    var colliderBox = null;
    if (options.collider !== false && CC.World) {
      collider = {
        x: x, z: z, r: 0.17, type: 'sign',
        name: 'WaveTransitBusStop', y: y
      };
      if (!CC.World.obstacles) CC.World.obstacles = [];
      CC.World.obstacles.push(collider);
      colliderBox = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(x, y + POST_H * 0.5, z),
        new THREE.Vector3(POST_W + 0.06, POST_H, POST_W + 0.06)
      );
      if (!CC.World.signColliderBoxes) CC.World.signColliderBoxes = [];
      CC.World.signColliderBoxes.push(colliderBox);
      if (!CC.World.waveTransitSignColliders) CC.World.waveTransitSignColliders = [];
      CC.World.waveTransitSignColliders.push(colliderBox);
    }

    group.userData.info = {
      stopId: stopId,
      routes: routes,
      x: x, y: y, z: z, rotationY: yaw,
      postHeight: POST_H,
      collider: collider,
      colliderBox: colliderBox
    };
    if (options.parent && options.parent.add) options.parent.add(group);
    return group;
  };

  window.createWaveTransitBusStop = CC.createWaveTransitBusStop;
})();
