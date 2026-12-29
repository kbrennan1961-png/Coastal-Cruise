/* Coastal Cruise - reusable PSX street sign module.
 *
 * Loads textures/street_sign_blank.png once, crops away any outer transparent /
 * background margin around the green blade, then stamps crisp white pixel-style
 * street names onto a 256x64 CanvasTexture (cached per street name).
 *
 * Public API:
 *   CC.createStreetSignTexture(streetName) -> THREE.CanvasTexture
 *   CC.createStreetSign(options)           -> THREE.Group
 *     options: { x, y, z, rotationY|yaw, streetA, streetB, collider }
 */
(function () {
  'use strict';

  var CC = (window.CC = window.CC || {});
  var THREE = window.THREE;
  if (!CC || !THREE) return;

  var TEX_W = 256;
  var TEX_H = 64;
  var BLANK_URL = 'textures/street_sign_blank.png';

  var base = {
    url: BLANK_URL,
    img: null,
    canvas: null,
    loaded: false,
    failed: false,
    rect: null,
    promise: null
  };

  var textureCache = Object.create(null);

  function fallbackBlade(g) {
    g.fillStyle = '#1b673b';
    g.fillRect(0, 0, TEX_W, TEX_H);
    g.fillStyle = '#f4f6f0';
    g.fillRect(2, 2, TEX_W - 4, 3);
    g.fillRect(2, TEX_H - 5, TEX_W - 4, 3);
    g.fillRect(2, 2, 3, TEX_H - 4);
    g.fillRect(TEX_W - 5, 2, 3, TEX_H - 4);
    g.fillStyle = '#175632';
    g.fillRect(5, 5, TEX_W - 10, TEX_H - 10);
  }

  // Find the rectangle occupied by the green blade + white border. Handles
  // transparent-margin PNGs as well as opaque images with a plain background.
  function detectBladeRect(img) {
    var w = img.naturalWidth || img.width || TEX_W;
    var h = img.naturalHeight || img.height || TEX_H;
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    var data;
    try { data = g.getImageData(0, 0, w, h).data; }
    catch (err) { return { x: 0, y: 0, w: w, h: h }; }
    var transparentBg = data[3] < 16;
    var corner = [data[0], data[1], data[2], data[3]];
    var minX = w, minY = h, maxX = -1, maxY = -1;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4;
        var r = data[i], gg = data[i + 1], b = data[i + 2], a = data[i + 3];
        var content = false;
        if (a > 24) {
          if (transparentBg) content = true;
          else {
            var dr = Math.abs(r - corner[0]), dg = Math.abs(gg - corner[1]), db = Math.abs(b - corner[2]);
            var da = Math.abs(a - corner[3]);
            content = (dr + dg + db + da) > 36;
          }
        }
        if (!content) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX < minX || maxY < minY) return { x: 0, y: 0, w: w, h: h };
    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  function loadBaseImage() {
    if (base.promise) return base.promise;
    base.promise = new Promise(function (resolve) {
      if (typeof Image === 'undefined' || !document) {
        base.failed = true;
        resolve(null);
        return;
      }
      var img = new Image();
      img.onload = function () {
        base.img = img;
        base.loaded = true;
        base.failed = false;
        base.rect = detectBladeRect(img);
        // Redraw every cached street texture now that the blank blade arrived.
        Object.keys(textureCache).forEach(function (key) {
          var entry = textureCache[key];
          redrawEntry(entry);
          if (entry.texture) entry.texture.needsUpdate = true;
        });
        resolve(img);
      };
      img.onerror = function () {
        base.failed = true;
        base.loaded = false;
        resolve(null);
      };
      img.src = BLANK_URL;
      base.img = img;
    });
    return base.promise;
  }

  function drawStreetName(g, streetName) {
    var label = String(streetName == null ? '' : streetName).trim().toUpperCase() || 'STREET';
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    var maxW = TEX_W - 28;
    var size = 34;
    var family = '"Arial Black", Impact, "Arial Narrow", Arial, sans-serif';
    do {
      g.font = '900 ' + size + 'px ' + family;
      if (g.measureText(label).width <= maxW) break;
      size--;
    } while (size > 10);
    g.font = '900 ' + size + 'px ' + family;
    var x = TEX_W * 0.5;
    var y = TEX_H * 0.5 + 1;
    // Subtle 1px dark drop shadow for PSX readability, then off-white vinyl.
    g.fillStyle = 'rgba(0, 0, 0, 0.72)';
    g.fillText(label, x + 1, y + 1, maxW);
    g.fillStyle = '#f4f6f0';
    g.fillText(label, x, y, maxW);
    g.restore();
  }

  function redrawEntry(entry) {
    var g = entry.canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, TEX_W, TEX_H);
    if (base.loaded && base.img && base.rect) {
      var r = base.rect;
      g.drawImage(base.img, r.x, r.y, r.w, r.h, 0, 0, TEX_W, TEX_H);
    } else {
      fallbackBlade(g);
    }
    drawStreetName(g, entry.name);
  }

  function createStreetSignTexture(streetName) {
    var label = String(streetName == null ? '' : streetName).trim().toUpperCase() || 'STREET';
    if (textureCache[label]) return textureCache[label].texture;
    loadBaseImage();
    var canvas = document.createElement('canvas');
    canvas.width = TEX_W;
    canvas.height = TEX_H;
    var entry = { name: label, canvas: canvas, texture: null };
    textureCache[label] = entry;
    redrawEntry(entry);
    var tex = new THREE.CanvasTexture(canvas);
    tex.name = 'streetSign_' + label;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    entry.texture = tex;
    return tex;
  }

  var postTexCache = null;
  function postTexture() {
    if (postTexCache) return postTexCache;
    var c = document.createElement('canvas');
    c.width = 16;
    c.height = 128;
    var g = c.getContext('2d');
    g.fillStyle = '#939c9e';
    g.fillRect(0, 0, 16, 128);
    var seed = 4301;
    for (var i = 0; i < 220; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      var x = seed % 16;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      var y = seed % 128;
      var v = 126 + ((seed >>> 8) % 46);
      g.fillStyle = 'rgb(' + v + ',' + (v + 5) + ',' + (v + 7) + ')';
      g.fillRect(x, y, 1, 1);
    }
    // Edge shadow / galvanized highlight strips.
    g.fillStyle = 'rgba(70,78,80,0.45)';
    g.fillRect(0, 0, 1, 128);
    g.fillRect(15, 0, 1, 128);
    g.fillStyle = 'rgba(225,235,235,0.42)';
    g.fillRect(1, 0, 1, 128);
    // Single punched-hole column down the square steel post.
    for (var hy = 4; hy < 128; hy += 8) {
      g.fillStyle = '#2b3234';
      g.fillRect(6, hy, 4, 4);
      g.fillStyle = '#b8c2c4';
      g.fillRect(6, hy + 4, 4, 1);
    }
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    postTexCache = tex;
    return tex;
  }

  var steelMatCache = null;
  function steelMaterial() {
    if (!steelMatCache) {
      steelMatCache = new THREE.MeshLambertMaterial({ color: 0x8e989a, flatShading: true });
      steelMatCache.name = 'streetSignBracketSteel';
    }
    return steelMatCache;
  }
  var bladeEdgeMatCache = null;
  function bladeEdgeMaterial() {
    if (!bladeEdgeMatCache) {
      bladeEdgeMatCache = new THREE.MeshLambertMaterial({ color: 0x1b5d3b, flatShading: true });
      bladeEdgeMatCache.name = 'streetSignBladeEdge';
    }
    return bladeEdgeMatCache;
  }
  var postMatCache = null;
  function postMaterial() {
    if (!postMatCache) {
      postMatCache = new THREE.MeshLambertMaterial({ map: postTexture(), color: 0xffffff });
      postMatCache.name = 'streetSignPostMaterial';
    }
    return postMatCache;
  }

  function addBox(group, w, h, d, material, x, y, z) {
    var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  function makeBlade(streetName, y, rotY) {
    var blade = new THREE.Group();
    blade.name = 'StreetSignBlade_' + String(streetName).toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    blade.position.y = y;
    blade.rotation.y = rotY || 0;
    var W = 1.4, H = 0.35, TH = 0.022, GAP = 0.055;
    var edgeMat = bladeEdgeMaterial();
    var faceMat = new THREE.MeshLambertMaterial({
      map: createStreetSignTexture(streetName),
      color: 0xffffff
    });
    faceMat.name = 'streetSignFace_' + String(streetName).toUpperCase();
    // Two thin panels sandwich the post so the lettering reads correctly from
    // both directions along the road.
    [1, -1].forEach(function (side) {
      var backing = addBox(blade, W, H, TH, edgeMat, 0, 0, side * GAP);
      backing.name = 'StreetSignBladePanel';
      var face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), faceMat);
      face.position.set(0, 0, side * (GAP + TH * 0.5 + 0.0015));
      if (side < 0) face.rotation.y = Math.PI;
      face.name = 'StreetSignBladeFace';
      blade.add(face);
    });
    return blade;
  }

  function createStreetSign(options) {
    options = options || {};
    var x = Number(options.x) || 0;
    var z = Number(options.z) || 0;
    var y = (options.y != null && isFinite(Number(options.y)))
      ? Number(options.y)
      : ((typeof CC.heightAt === 'function') ? CC.heightAt(x, z) : 0);
    y = Number(y) || 0;
    var yawOpt = options.rotationY != null ? options.rotationY : options.yaw;
    var yaw = isFinite(Number(yawOpt)) ? Number(yawOpt) : 0;
    var streetA = options.streetA || options.nameA || options.street || options.name || 'STREET';
    var streetB = options.streetB || options.nameB || null;
    if (streetB && String(streetB).trim().toUpperCase() === String(streetA).trim().toUpperCase()) streetB = null;

    var group = new THREE.Group();
    group.name = 'StreetSign_' + String(streetA).toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    group.position.set(x, y, z);
    group.rotation.y = yaw;

    // Slender galvanized square post: top ~2.8 above the sidewalk, buried 0.2.
    var postH = 3.0;
    var post = addBox(group, 0.088, postH, 0.088, postMaterial(), 0, 1.3, 0);
    post.name = 'StreetSignPost';
    // Small metal cap and mounting collars.
    var steel = steelMaterial();
    addBox(group, 0.13, 0.055, 0.13, steel, 0, 2.825, 0).name = 'StreetSignCap';
    addBox(group, 0.145, 0.07, 0.145, steel, 0, 2.70, 0).name = 'StreetSignBracket';

    var bladeA = makeBlade(streetA, 2.53, 0);
    group.add(bladeA);
    var bladeB = null;
    if (streetB) {
      addBox(group, 0.145, 0.06, 0.145, steel, 0, 2.13, 0).name = 'StreetSignLowerBracket';
      bladeB = makeBlade(streetB, 2.13, Math.PI / 2);
      group.add(bladeB);
    }

    // Optional lightweight collision box + circle obstacle for the post.
    var collider = null;
    var colliderBox = null;
    if (options.collider !== false && CC.World) {
      if (!CC.World.obstacles) CC.World.obstacles = [];
      collider = {
        x: x, z: z, r: 0.24, type: 'sign', y: y,
        street: String(streetA).toUpperCase()
      };
      CC.World.obstacles.push(collider);
      colliderBox = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(x, y + 1.3, z),
        new THREE.Vector3(0.20, postH, 0.20)
      );
      if (!CC.World.signColliderBoxes) CC.World.signColliderBoxes = [];
      CC.World.signColliderBoxes.push(colliderBox);
    }

    group.userData.info = {
      streetA: String(streetA).toUpperCase(),
      streetB: streetB ? String(streetB).toUpperCase() : null,
      x: x, y: y, z: z, rotationY: yaw,
      postHeight: 2.8,
      bladeWidth: 1.4,
      bladeHeight: 0.35,
      collider: collider,
      colliderBox: colliderBox
    };
    if (options.parent && options.parent.add) options.parent.add(group);
    else if (options.scene && options.scene.add) options.scene.add(group);
    return group;
  }

  CC.StreetSigns = {
    createStreetSignTexture: createStreetSignTexture,
    createStreetSign: createStreetSign,
    loadBaseImage: function () { return loadBaseImage(); },
    baseImageLoaded: function () { return !!base.loaded; },
    clearCache: function () { textureCache = Object.create(null); },
    textureWidth: TEX_W,
    textureHeight: TEX_H
  };
  CC.createStreetSignTexture = createStreetSignTexture;
  CC.createStreetSign = createStreetSign;
  window.createStreetSignTexture = createStreetSignTexture;
  window.createStreetSign = createStreetSign;
})();
