/* Coastal Cruise - low-poly PS2-era water and 4-point buoyancy.
 *
 * Everything that touches the water surface shares getWaterHeight(). The same
 * deterministic wave equation moves the mesh vertices, floats boats/props and
 * tilts hulls, so what you see is what things float on.
 *
 * Tuning quick reference:
 *   Wave amplitude ....... WAVE_AMPLITUDE below (or the amps in getWaterHeight).
 *   Mesh detail .......... SEGMENTS in createRetroWater() (48 = visible facets).
 *   Boat float height .... state.floatHeight / centerOffsetY in applyBuoyancy().
 *   Car sinking .......... state.buoyancyFactor (boats > 1, cars < 1).
 *   Choppiness ........... updateRetroWater() uv scroll speeds.
 *   Pattern .............. makePixelWaterTexture() cutscene teal/amber glints.
 */
(function () {
  'use strict';

  const CC = (window.CC = window.CC || {});
  const C = CC.C || { SEA_LEVEL: 0, WORLD: { minX: -430, maxX: 430, minZ: -370, maxZ: 370 } };

  // Global wave scale. 1 = the classic gentle coastal swell used by the game.
  const WAVE_AMPLITUDE = 1;

  // Height of the rare, slow global swell added on top of the gentle waves.
  const OCCASIONAL_WAVE_AMPLITUDE = 0.6;

  function seaLevel() { return Number(C.SEA_LEVEL) || 0; }

  // The river is a calm, flat channel. Fade swells out across the last few
  // metres of bank/mouth so the transition into open-bay waves is not a seam.
  // coast.riverDepth() is negative inside the river in both the procedural and
  // baked maps; custom editor maps with no river report a large positive value.
  function waveFactor(x, z) {
    if (!CC.coast || typeof CC.coast.riverDepth !== 'function') return 1;
    const d = CC.coast.riverDepth(x, z);
    let f = 1;
    if (d <= 0) f = 0;
    else if (d < 14) {
      const t = d / 14;
      f = t * t * (3 - 2 * t);
    }
    // Fade the swell out across a narrow shoreline band (6 m offshore to
    // 4 m inland) so crests dissipate at the beach edge instead of washing
    // up the slope, and wave troughs never expose the terrain grid there.
    // Beyond +4 m inland the factor is zero, and the alpha mask + terrain
    // depth keep the interior dry wherever ground sits above the wash.
    if (CC.coast.distanceToWater) {
      const dw = CC.coast.distanceToWater(x, z);
      const t = Math.max(0, Math.min(1, (4 - dw) / 10));
      f *= t * t * (3 - 2 * t);
    }
    return f;
  }

  /* ---------- shared wave equation ----------
     Layered sine/cosine swells in world X/Z + elapsed seconds. No randomness,
     no GPU-only math: physics can call this at any arbitrary point. The river
     corridor is deliberately flat. waveSum is split out so the mesh can cache
     the static river factor per vertex instead of re-querying it 30 times/sec. */
  function waveSum(x, z, t) {
    let h = 0;
    h += Math.sin(x * 0.075 + t * 1.15) * 0.42;
    h += Math.cos(z * 0.095 - t * 0.85) * 0.34;
    h += Math.sin((x + z) * 0.045 + t * 0.60) * 0.25;
    h += Math.cos((x - z) * 0.130 + t * 1.65) * 0.08;
    // Occasional larger swell: a slow, rare global burst on top of the
    // continuous gentle swell. `pow` keeps it mostly at rest, then a soft
    // peak passes every ~90 s. Shared by mesh + buoyancy, so it stays
    // physically consistent ("what you see is what things float on").
    const burst = Math.pow(Math.max(0, Math.sin(t * (Math.PI * 2 / 90) + 1.0)), 14);
    h += burst * OCCASIONAL_WAVE_AMPLITUDE;
    return h * WAVE_AMPLITUDE;
  }

  function getWaterHeight(x, z, elapsedTime) {
    const t = Number(elapsedTime) || 0;
    return seaLevel() + waveSum(x, z, t) * waveFactor(x, z);
  }

  /* ---------- blue triangle water texture ----------
     Small triangles in varied blues with occasional white highlights.
     Two scrolling layers (base + highlight pass) create the moving water look.
     `ridgesOnly` draws only light/white highlights for the top shimmer layer. */
  function makePixelWaterTexture(repeat, opts) {
    const o = opts || {};
    const size = 128;
    const phase = Number(o.phase) || 0;
    const ridgesOnly = !!o.ridgesOnly;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    let seed = (phase + 7) >>> 0;
    function rand() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    // Base water fill.
    ctx.fillStyle = ridgesOnly ? 'rgba(0,0,0,0)' : '#1e6fb3';
    ctx.fillRect(0, 0, size, size);

    const blues = ['#1a5fa3', '#2474b8', '#2d8fd0', '#3aa0de', '#1f6aa8', '#4bb3e6', '#165a96'];
    const whites = ['#dff4ff', '#ffffff', '#bfe9ff', '#eaf9ff'];

    function tri(x1,y1,x2,y2,x3,y3,color,alpha) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.lineTo(x3,y3);
      ctx.closePath();
      ctx.fill();
    }

    // Draw a grid of small triangles with slight jitter.
    const step = ridgesOnly ? 16 : 12;
    for (let y = -step; y < size + step; y += step) {
      for (let x = -step; x < size + step; x += step) {
        const jx = (rand() - 0.5) * step * 0.45;
        const jy = (rand() - 0.5) * step * 0.45;
        const x0 = x + jx, y0 = y + jy;
        const x1 = x + step + (rand() - 0.5) * step * 0.45;
        const y1 = y + (rand() - 0.5) * step * 0.45;
        const x2 = x + (rand() - 0.5) * step * 0.45;
        const y2 = y + step + (rand() - 0.5) * step * 0.45;
        const x3 = x + step + (rand() - 0.5) * step * 0.45;
        const y3 = y + step + (rand() - 0.5) * step * 0.45;

        if (ridgesOnly) {
          // Sparse white/bright highlights only.
          if (rand() < 0.22) {
            const c = whites[(rand() * whites.length) | 0];
            tri(x0,y0,x1,y1,x2,y2,c,0.18 + rand() * 0.35);
          }
          if (rand() < 0.18) {
            const c = whites[(rand() * whites.length) | 0];
            tri(x1,y1,x3,y3,x2,y2,c,0.12 + rand() * 0.28);
          }
        } else {
          const c1 = blues[(rand() * blues.length) | 0];
          const c2 = blues[(rand() * blues.length) | 0];
          tri(x0,y0,x1,y1,x2,y2,c1,0.75 + rand() * 0.25);
          tri(x1,y1,x3,y3,x2,y2,c2,0.75 + rand() * 0.25);
          // Occasional white glint.
          if (rand() < 0.12) {
            const c = whites[(rand() * whites.length) | 0];
            tri(x0,y0,x1,y1,x2,y2,c,0.20 + rand() * 0.25);
          }
        }
      }
    }

    // A few larger soft white highlight triangles for sparkle.
    const sparkCount = ridgesOnly ? 18 : 10;
    for (let i = 0; i < sparkCount; i++) {
      const cx = rand() * size, cy = rand() * size;
      const s = 4 + rand() * (ridgesOnly ? 10 : 7);
      const c = whites[(rand() * whites.length) | 0];
      tri(cx - s, cy + s * 0.6, cx + s, cy + s * 0.6, cx + (rand()-0.5)*s, cy - s, c, ridgesOnly ? (0.18 + rand() * 0.25) : (0.08 + rand() * 0.15));
    }

    ctx.globalAlpha = 1;

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const rx = Array.isArray(repeat) ? repeat[0] : (repeat || 14);
    const ry = Array.isArray(repeat) ? repeat[1] : rx;
    tex.repeat.set(rx, ry);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // The river is drawn as a separate, dead-flat sheet, so the animated sheets
  // must be masked out of the channel. Both masks come from the same water
  // classification pass, which guarantees no seam or uncovered gap at the bank.
  const RIVER_CALM_EDGE = 6;

  function inCalmRiver(x, z) {
    return !!(CC.coast && typeof CC.coast.riverDepth === 'function' &&
      CC.coast.riverDepth(x, z) < RIVER_CALM_EDGE);
  }

  function maskTexture(w, h, values) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(w, h);
    const d = img.data;
    // Flip vertically to match Three.js UV coordinates.
    // Three.js UV (0,0) = bottom-left samples texture pixel (0,h-1) = top-left in ImageData
    //   = world (minX, minZ).
    // ImageData row 0 = top = world Z = minZ.
    // To align: ImageData row y must go to canvas row (h-1-y).
    for (let y = 0; y < h; y++) {
      const srcRow = y * w;
      const dstRow = (h - 1 - y) * w;
      for (let x = 0; x < w; x++) {
        const i = srcRow + x;
        const p = dstRow * 4 + x * 4;
        const v = values[i] ? 255 : 0;
        d[p] = d[p + 1] = d[p + 2] = v;
        d[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    return tex;
  }

  // The baked map paints water into the ground image. Build two matching masks
  // so animated swells stay out of the river while the calm sheet covers only
  // the channel. Returns null when running the procedural fallback map.
  function makeWaterMasks() {
    const IM = CC.ImageMap;
    if (!CC.World || !CC.World.imageMode || !IM || !IM.classes || !IM.W || !IM.H) return null;
    const n = IM.W * IM.H;
    const calm = new Uint8Array(n), river = new Uint8Array(n), gridSea = new Uint8Array(n);
    // Coarse 2x2-block terrain-height cache for the grid-sea test below:
    // pure grid cells sit at the 1.2 m land clamp, while genuine raised
    // land (editor elevation crests) is far higher.
    const BW = Math.ceil(IM.W / 2), BH = Math.ceil(IM.H / 2);
    const blockH = new Float32Array(BW * BH);
    const blockDone = new Uint8Array(BW * BH);
    function coarseHeight(bx, by) {
      const bi = by * BW + bx;
      if (!blockDone[bi]) {
        blockDone[bi] = 1;
        const wx = IM.toWorldX(Math.min(IM.W - 1, bx * 2) + 0.5);
        const wz = IM.toWorldZ(Math.min(IM.H - 1, by * 2) + 0.5);
        blockH[bi] = CC.groundHeightAt ? CC.groundHeightAt(wx, wz) : 0;
      }
      return blockH[bi];
    }
    const hasRiver = !!(CC.coast && typeof CC.coast.riverDepth === 'function');
    const A = (CC.C && CC.C.ASSET_WORLD) || null;
    const islandOn = (CC.PortalIsland && CC.PortalIsland.onIsland) || null;
    // Helper: editor terrain areas can override sea/land outside the baked town.
    // Fast path uses the per-pixel lookup built by MapEditsRuntime.applyTerrainAreas.
    const editorType = IM.editorTerrainType || null;
    function terrainOverrideAtIndex(i) {
      if (!editorType) return 0;
      return editorType[i] || 0; // 0 none, 1 land/grass, 2 beach, 3 water
    }

    for (let y = 0; y < IM.H; y++) {
      const wz = IM.toWorldZ(y + 0.5);
      for (let x = 0; x < IM.W; x++) {
        const i = y * IM.W + x;
        const wx = IM.toWorldX(x + 0.5);
        // Sea cells: explicitly water-classed, OR outside the baked town
        // (the gridded north/east extension is open sea), unless an offshore
        // island covers the point.
        let isSea = IM.classes[i] === IM.CLS.WATER;
        const outsideTown = A && (wx < A.minX || wx > A.maxX || wz < A.minZ || wz > A.maxZ);
        if (!isSea && outsideTown) isSea = true;
        // Editor terrain areas override: land/grass/beach force no-sea, water forces sea.
        const ov = terrainOverrideAtIndex(i);
        if (ov === 3) isSea = true;
        else if (ov === 1 || ov === 2) isSea = false;
        // (kept cheap: explicit water class + off-town bounds + island check
        //  are enough; we do NOT call CC.coast.isWater per cell on load)
        if (isSea && islandOn && islandOn(wx, wz)) isSea = false;
        // Grid-sea: gridded extension cells that are not genuine land.
        // Editor land/beach paint (ov 1/2, which includes rasterized raised
        // elevation) and anything taller than the flat 1.2 m grid clamp
        // plus a small shoreline allowance stays dry land; everything else
        // outside town gets the water-textured overlay sheet.
        if (outsideTown && ov !== 1 && ov !== 2 && !(islandOn && islandOn(wx, wz))) {
          if (ov === 3 || coarseHeight(x >> 1, y >> 1) <= 1.5) gridSea[i] = 1;
        }
        if (!isSea) continue;
        if (hasRiver && inCalmRiver(wx, wz)) river[i] = 1;
        else calm[i] = 1;
      }
    }
    return {
      calm: maskTexture(IM.W, IM.H, calm),
      river: maskTexture(IM.W, IM.H, river),
      gridSea: maskTexture(IM.W, IM.H, gridSea)
    };
  }

  /* ---------- animated water planes ---------- */
  let state = null;

  // Reused every buoyancy call so the physics loop allocates nothing.
  const CORNERS = [{ x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }];
  const SAMPLES = [
    { x: 0, z: 0, waterY: 0, depth: 0 }, { x: 0, z: 0, waterY: 0, depth: 0 },
    { x: 0, z: 0, waterY: 0, depth: 0 }, { x: 0, z: 0, waterY: 0, depth: 0 }
  ];
  const BUOY_RESULT = { submersion: 0, averageDepth: 0, corners: SAMPLES };

  // One geometry is shared by both sheets. With flatShading the GPU derives
  // face normals itself, so no normal buffer is ever rebuilt at runtime.
  function makeWaterGeometry(width, height, cx, cz, segments) {
    const geo = new THREE.PlaneGeometry(width, height, segments, segments);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const wx = new Float32Array(pos.count);
    const wz = new Float32Array(pos.count);
    const wf = new Float32Array(pos.count);
    const baseY = seaLevel();
    for (let i = 0; i < pos.count; i++) {
      wx[i] = cx + pos.getX(i);
      wz[i] = cz + pos.getZ(i);
      wf[i] = waveFactor(wx[i], wz[i]);
      pos.setY(i, waveSum(wx[i], wz[i], 0) * wf[i]);
    }
    pos.needsUpdate = true;
    return { geometry: geo, wx: wx, wz: wz, wf: wf, baseY: baseY };
  }

  function makeLayer(plane, cx, cz, baseY, tex, mask, opacity, scroll, order, dynamic) {
    // Blue water with a subtle cool emissive so it reads blue in shade.
    const mat = new THREE.MeshLambertMaterial({
      map: tex,
      color: 0xffffff,
      emissive: 0x0a2a4a,
      flatShading: true,
      side: THREE.FrontSide,
      transparent: opacity < 1,
      opacity: opacity,
      depthWrite: opacity >= 1
    });
    if (mask) {
      mat.alphaMap = mask;
      mat.alphaTest = 0.42;
    }
    const mesh = new THREE.Mesh(plane.geometry, mat);
    mesh.position.set(cx, baseY, cz);
    mesh.renderOrder = order;
    mesh.receiveShadow = false;
    mesh.castShadow = false;
    // StaticBatcher must never freeze an animated surface. The river sheet
    // opts out because it is deliberately static.
    if (dynamic !== false) mesh.userData.dynamic = true;
    return { mesh: mesh, texture: tex, scroll: scroll };
  }

  /* Grid-sea test for one world point (mirrors the gridSea mask built in
     makeWaterMasks): outside the baked town and not editor land/island,
     with terrain no higher than the flat grid clamp + shore allowance. */
  function gridSeaAt(wx, wz) {
    const A = (CC.C && CC.C.ASSET_WORLD) || null;
    if (!A) return false;
    if (!(wx < A.minX || wx > A.maxX || wz < A.minZ || wz > A.maxZ)) return false;
    if (CC.PortalIsland && CC.PortalIsland.onIsland && CC.PortalIsland.onIsland(wx, wz)) return false;
    const IM = CC.ImageMap;
    if (IM && IM.editorTerrainType && IM.W && IM.H && CC.C && CC.C.WORLD) {
      const W = CC.C.WORLD;
      const ix = Math.floor((wx - W.minX) / (W.maxX - W.minX) * IM.W);
      const iy = Math.floor((wz - W.minZ) / (W.maxZ - W.minZ) * IM.H);
      if (ix >= 0 && iy >= 0 && ix < IM.W && iy < IM.H) {
        const ov = IM.editorTerrainType[iy * IM.W + ix] || 0;
        if (ov === 1 || ov === 2) return false;
        if (ov === 3) return true;
      }
    }
    const h = CC.groundHeightAt ? CC.groundHeightAt(wx, wz) : 0;
    return h <= 1.5;
  }

  /* Water-textured sheet draped just above the gridded extension so the
     survey grid reads as open sea. Vertices outside grid-sea cells drop
     10 m below the surface (and the alpha mask gates fragments), so dry
     land is never covered. */
  function makeGridSeaGeometry(width, height, cx, cz) {
    const geo = new THREE.PlaneGeometry(width, height, 110, 140);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const baseY = seaLevel();
    for (let i = 0; i < pos.count; i++) {
      const wx = cx + pos.getX(i);
      const wz = cz + pos.getZ(i);
      if (gridSeaAt(wx, wz)) {
        const gy = CC.groundHeightAt ? CC.groundHeightAt(wx, wz) : baseY;
        pos.setY(i, Math.max(gy + 0.35, baseY) - baseY);
      } else {
        pos.setY(i, -10);
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return { geometry: geo };
  }

  /* Create (or replace) the retro water surface.
     size may be { width, height, cx, cz, segments }. */
  function createRetroWater(scene, size) {
    if (!scene || !THREE) return null;
    if (state) {
      state.allLayers.forEach(function (l) {
        if (l.mesh.parent) l.mesh.parent.remove(l.mesh);
        l.texture.dispose();
      });
      if (state.masks) {
        state.masks.calm.dispose();
        if (state.masks.river) state.masks.river.dispose();
        if (state.masks.gridSea) state.masks.gridSea.dispose();
      }
      state.planes.forEach(function (p) { p.geometry.dispose(); });
      state = null;
    }
    const W = C.WORLD;
    const width = size && size.width ? size.width : W.maxX - W.minX;
    const height = size && size.height ? size.height : W.maxZ - W.minZ;
    const cx = size && size.cx != null ? size.cx : (W.minX + W.maxX) * 0.5;
    const cz = size && size.cz != null ? size.cz : (W.minZ + W.maxZ) * 0.5;
    // 32 subdivisions keeps the visible facets while cutting the per-frame
    // wave upload by more than half compared with the old 48x48 sheet.
    const segments = size && size.segments ? size.segments : 32;
    const masks = makeWaterMasks();
    const texA = makePixelWaterTexture(14, { phase: 0 });
    const texB = makePixelWaterTexture(20, { phase: 3, ridgesOnly: true });
    const plane = makeWaterGeometry(width, height, cx, cz, segments);
    const planes = [plane];

    const base = makeLayer(plane, cx, cz, seaLevel(), texA,
      masks ? masks.calm : null, 1, { x: 0.016, y: 0.010 }, 1);
    // A second, semi-transparent sheet with ridge-only diamonds scrolling at a
    // different angle produces the shimmering cross-hatch from the harbour
    // reference without extra shader work.
    const top = makeLayer(plane, cx, cz, seaLevel() + 0.12, texB,
      masks ? masks.calm : null, 0.42, { x: -0.024, y: 0.018 }, 2);
    texB.offset.set(0.37, 0.21);

    const allLayers = [base, top];
    scene.add(base.mesh);
    scene.add(top.mesh);

    // The channel gets its own static, unscrolled sheet. Its vertices never
    // move, so boats in the river sit on genuinely still water instead of
    // inheriting wave interpolation from neighbouring bay vertices.
    let riverLayer = null;
    if (masks && masks.river) {
      // The river is masked and unscrolled, so two triangles render identically
      // to a full 48x48 clone of the animated bay mesh.
      const flatGeo = new THREE.PlaneGeometry(width, height, 1, 1);
      flatGeo.rotateX(-Math.PI / 2);
      const flat = { geometry: flatGeo };
      planes.push(flat);
      riverLayer = makeLayer(flat, cx, cz, seaLevel() + 0.03,
        makePixelWaterTexture(10, { phase: 8 }),
        masks.river, 1, { x: 0, y: 0 }, 1.5, false);
      allLayers.push(riverLayer);
      scene.add(riverLayer.mesh);
    }

    // Grid-sea overlay: water texture over the gridded extension cells
    // (the flat survey plane sits above the sea-level sheet, so without
    // this drape the grid shows through the open ocean). Masked to
    // grid-sea cells only — genuine land stays dry.
    let gridLayer = null;
    if (masks && masks.gridSea) {
      const gridPlane = makeGridSeaGeometry(width, height, cx, cz);
      planes.push(gridPlane);
      gridLayer = makeLayer(gridPlane, cx, cz, seaLevel(),
        makePixelWaterTexture(14, { phase: 11 }), masks.gridSea, 1,
        { x: 0.016, y: 0.010 }, 1.8, false);
      gridLayer.mesh.frustumCulled = false;
      allLayers.push(gridLayer);
      scene.add(gridLayer.mesh);
    }

    // Horizon skirt: an unmasked 8 km sheet centred on the world so the
    // horizon is water in every direction (no void/grid past the WORLD
    // rect). It sits 1.25 m below sea level — under the deepest wave trough
    // (waveSum min is about -1.09) — so it can never poke through the
    // animated plane, and UVs are scaled to keep the same texel density.
    const SKIRT = 8000;
    const skirtGeo = new THREE.PlaneGeometry(SKIRT, SKIRT, 1, 1);
    skirtGeo.rotateX(-Math.PI / 2);
    const skirtUV = skirtGeo.attributes.uv;
    for (let i = 0; i < skirtUV.count; i++) {
      skirtUV.setXY(i, skirtUV.getX(i) * (SKIRT / width), skirtUV.getY(i) * (SKIRT / height));
    }
    planes.push({ geometry: skirtGeo });
    const skirtLayer = makeLayer({ geometry: skirtGeo }, cx, cz, seaLevel() - 1.25,
      makePixelWaterTexture(14, { phase: 5 }), null, 1, { x: 0, y: 0 }, 0, false);
    skirtLayer.mesh.frustumCulled = false;
    allLayers.push(skirtLayer);
    scene.add(skirtLayer.mesh);

    state = {
      scene: scene, layers: [base, top], allLayers: allLayers, masks: masks,
      riverLayer: riverLayer, gridLayer: gridLayer, plane: plane, planes: planes,
      width: width, height: height, lastVertTime: -1
    };
    if (CC.World) CC.World.ocean = base.mesh;
    if (CC.Details) CC.Details.waterMaterial = base.mesh.material;
    CC.RetroWater.state = state;
    updateRetroWater(0, CC.Game ? CC.Game.time || 0 : 0);
    return state;
  }

  /* Scroll UVs every frame (cheap), but only re-displace vertices at 30 Hz.
     The waves move at ~1 rad/sec, so 30 Hz is visually indistinguishable and
     halves the CPU/buffer-upload cost. */
  function updateRetroWater(deltaTime, elapsedTime) {
    if (!state) return;
    const dt = Math.min(0.1, Math.max(0, Number(deltaTime) || 0));
    const t = Number(elapsedTime) || 0;
    for (let li = 0; li < state.layers.length; li++) {
      const l = state.layers[li];
      l.texture.offset.x = (l.texture.offset.x + l.scroll.x * dt) % 1;
      l.texture.offset.y = (l.texture.offset.y + l.scroll.y * dt) % 1;
    }
    if (state.gridLayer) {
      const gl = state.gridLayer;
      gl.texture.offset.x = (gl.texture.offset.x + gl.scroll.x * dt) % 1;
      gl.texture.offset.y = (gl.texture.offset.y + gl.scroll.y * dt) % 1;
    }
    if (state.lastVertTime >= 0 && t - state.lastVertTime < 1 / 30) return;
    state.lastVertTime = t;
    const pos = state.plane.geometry.attributes.position;
    const wx = state.plane.wx, wz = state.plane.wz, wf = state.plane.wf;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, waveSum(wx[i], wz[i], t) * wf[i]);
    }
    pos.needsUpdate = true;
  }

  /* ---------- 4-corner pontoon buoyancy ----------
     object3D needs .position and optionally .rotation. physicsState supplies
     velocity/angularVelocity vectors (plain {x,y,z} objects) and tuning:
       halfLength, halfWidth   pontoon spacing from centre
       centerOffsetY           hull origin above the waterline contact
       buoyancyFactor          >1 floats, <1 sinks (cars)
       stiffness, gravity, maxDepth
       forwardDrag, lateralDrag, verticalDamping
       pitchStiffness, rollStiffness, angularDamping
       yaw                     optional override of object3D.rotation.y
     Returns the submerged fraction and the four corner samples. */
  function applyBuoyancy(object3D, physicsState, elapsedTime, deltaTime) {
    if (!object3D || !object3D.position || !physicsState) return null;
    const s = physicsState;
    const dt = Math.min(0.05, Math.max(0, Number(deltaTime) || 0));
    const t = Number(elapsedTime) || 0;
    const vel = s.velocity || (s.velocity = { x: 0, y: 0, z: 0 });
    const ang = s.angularVelocity || (s.angularVelocity = { x: 0, y: 0, z: 0 });
    const rot = object3D.rotation || { x: 0, y: 0, z: 0 };
    const yaw = s.yaw != null ? s.yaw : (rot.y || 0);
    const halfL = Math.max(0.2, Number(s.halfLength) || 2);
    const halfW = Math.max(0.2, Number(s.halfWidth) || 1);
    const centerY = object3D.position.y + (Number(s.centerOffsetY) || 0);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);

    // Front-left, front-right, back-left, back-right in object-local space.
    CORNERS[0].x = -halfW; CORNERS[0].z = halfL;
    CORNERS[1].x = halfW; CORNERS[1].z = halfL;
    CORNERS[2].x = -halfW; CORNERS[2].z = -halfL;
    CORNERS[3].x = halfW; CORNERS[3].z = -halfL;
    const pitchSin = Math.sin(rot.x || 0), rollSin = Math.sin(rot.z || 0);
    for (let i = 0; i < 4; i++) {
      const p = CORNERS[i], out = SAMPLES[i];
      const wx = object3D.position.x + cy * p.x + sy * p.z;
      const wz = object3D.position.z - sy * p.x + cy * p.z;
      // Small-angle pitch/roll correction for each corner's own height.
      const cornerY = centerY - pitchSin * p.z + rollSin * p.x;
      out.x = wx; out.z = wz;
      out.waterY = getWaterHeight(wx, wz, t);
      out.depth = out.waterY - cornerY;
    }
    const samples = SAMPLES;
    const avgDepth = (samples[0].depth + samples[1].depth + samples[2].depth + samples[3].depth) * 0.25;
    const maxDepth = Math.max(0.2, Number(s.maxDepth) || 2);
    const submerged = Math.max(0, Math.min(1, avgDepth / maxDepth));

    // Upward spring force proportional to depth; gravity only acts while any
    // part of the body is actually in the water.
    const stiffness = Number(s.stiffness) || 16;
    const buoyancyFactor = s.buoyancyFactor == null ? 1.6 : s.buoyancyFactor;
    const gravity = s.gravity == null ? 9.8 : s.gravity;
    if (submerged > 0.01) {
      vel.y += (Math.max(0, avgDepth) * stiffness * buoyancyFactor - gravity) * dt;
      vel.y -= vel.y * (Number(s.verticalDamping) || 4.2) * submerged * dt;
    }

    // Torque from the height difference across the front/back and left/right
    // pontoons. Sign convention matches Three.js X pitch / Z roll.
    const front = (samples[0].waterY + samples[1].waterY) * 0.5;
    const back = (samples[2].waterY + samples[3].waterY) * 0.5;
    const left = (samples[0].waterY + samples[2].waterY) * 0.5;
    const right = (samples[1].waterY + samples[3].waterY) * 0.5;
    const targetPitch = -Math.atan2(front - back, 2 * halfL) * submerged;
    const targetRoll = Math.atan2(right - left, 2 * halfW) * submerged;
    const pitchK = Number(s.pitchStiffness) || 9;
    const rollK = Number(s.rollStiffness) || 9;
    const damping = Number(s.angularDamping) || 4.5;
    ang.x += ((targetPitch - (rot.x || 0)) * pitchK - ang.x * damping) * dt;
    ang.z += ((targetRoll - (rot.z || 0)) * rollK - ang.z * damping) * dt;
    ang.x = Math.max(-3, Math.min(3, ang.x));
    ang.z = Math.max(-3, Math.min(3, ang.z));

    // Water drag in the body's own forward/right axes.
    if (submerged > 0.01) {
      const fx = sy, fz = cy, rx = cy, rz = -sy;
      const vf = vel.x * fx + vel.z * fz;
      const vr = vel.x * rx + vel.z * rz;
      const fDrag = Math.min(1, (Number(s.forwardDrag) || 0.6) * submerged * dt);
      const rDrag = Math.min(1, (Number(s.lateralDrag) || 2.4) * submerged * dt);
      const nvf = vf * (1 - fDrag), nvr = vr * (1 - rDrag);
      vel.x += fx * (nvf - vf) + rx * (nvr - vr);
      vel.z += fz * (nvf - vf) + rz * (nvr - vr);
    }

    object3D.position.y += vel.y * dt;
    if (object3D.rotation) {
      object3D.rotation.x = Math.max(-0.35, Math.min(0.35, (rot.x || 0) + ang.x * dt));
      object3D.rotation.z = Math.max(-0.35, Math.min(0.35, (rot.z || 0) + ang.z * dt));
    }
    BUOY_RESULT.submersion = submerged;
    BUOY_RESULT.averageDepth = avgDepth;
    return BUOY_RESULT;
  }

  // Small helper for buoys/dolphins/fish so they bob on the same surface.
  function waterYFor(x, z, elapsedTime, offset) {
    return getWaterHeight(x, z, elapsedTime) + (Number(offset) || 0);
  }

  function refreshMasks() {
    if (!state) return false;
    const masks = makeWaterMasks();
    if (!masks) return false;
    // Dispose old masks
    if (state.masks) {
      if (state.masks.calm) state.masks.calm.dispose();
      if (state.masks.river) state.masks.river.dispose();
      if (state.masks.gridSea) state.masks.gridSea.dispose();
    }
    state.masks = masks;
    // Update calm/sea layers (base + top)
    for (let i = 0; i < state.layers.length; i++) {
      const mesh = state.layers[i].mesh;
      if (mesh && mesh.material) {
        mesh.material.alphaMap = masks.calm;
        mesh.material.alphaTest = 0.42;
        mesh.material.needsUpdate = true;
      }
    }
    // Update river layer if present
    if (state.riverLayer && state.riverLayer.mesh && state.riverLayer.mesh.material) {
      state.riverLayer.mesh.material.alphaMap = masks.river;
      state.riverLayer.mesh.material.alphaTest = 0.42;
      state.riverLayer.mesh.material.needsUpdate = true;
    }
    if (state.gridLayer && state.gridLayer.mesh && state.gridLayer.mesh.material) {
      state.gridLayer.mesh.material.alphaMap = masks.gridSea;
      state.gridLayer.mesh.material.alphaTest = 0.42;
      state.gridLayer.mesh.material.needsUpdate = true;
    }
    return true;
  }

  CC.RetroWater = {
    getWaterHeight: getWaterHeight,
    createRetroWater: createRetroWater,
    updateRetroWater: updateRetroWater,
    applyBuoyancy: applyBuoyancy,
    waterYFor: waterYFor,
    refreshMasks: refreshMasks,
    gridSeaAt: gridSeaAt,
    state: null
  };
})();
