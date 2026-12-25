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

  // River and ocean share the same animated texture and palette. The river is
  // calmer (22% swell) and smoothly blends to ocean waves at its mouth; only
  // the shoreline attenuates troughs so they never expose the terrain grid.
  function waveFactor(x, z) {
    let f = 1;
    if (CC.coast && typeof CC.coast.riverDepth === 'function') {
      const d = CC.coast.riverDepth(x, z);
      if (d <= 0) f = 0.22;
      else if (d < 14) {
        const t = d / 14;
        f = 0.22 + 0.78 * t * t * (3 - 2 * t);
      }
    }
    if (CC.coast && CC.coast.distanceToWater) {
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
    const psx = state && state.psx;
    if (psx) {
      // PSXWater: CPU mirror of the vertex shader (includes the baked
      // river/shore calm attenuation from the height map).
      return psx.getWaterHeightAt(x, z, t);
    }
    return seaLevel() + waveSum(x, z, t) * waveFactor(x, z);
  }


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
    const outerShelfSea = (CC.PortalIsland && CC.PortalIsland.outerShelfWaterAt) || null;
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
        // The coarse editor island polygon overhangs the real shelf by one
        // raster cell in places. Those grid cells are sea, not walkable land.
        const forcedOuterSea = !!(outerShelfSea && outerShelfSea(wx, wz));
        if (forcedOuterSea) isSea = true;
        // (kept cheap: explicit water class + off-town bounds + island check
        //  are enough; we do NOT call CC.coast.isWater per cell on load)
        if (isSea && islandOn && islandOn(wx, wz)) isSea = false;
        // Grid-sea: gridded extension cells that are not genuine land.
        // Editor land/beach paint (ov 1/2, which includes rasterized raised
        // elevation) and anything taller than the flat 1.2 m grid clamp
        // plus a small shoreline allowance stays dry land; everything else
        // outside town gets the water-textured overlay sheet.
        if (outsideTown && (forcedOuterSea ||
            (ov !== 1 && ov !== 2 && !(islandOn && islandOn(wx, wz))))) {
          if (forcedOuterSea || ov === 3 || coarseHeight(x >> 1, y >> 1) <= 1.5) gridSea[i] = 1;
        }
        if (!isSea) continue;
        // Keep the same ocean wave/calm classification in the river channel;
        // the old separate river mask is retained only for compatibility.
        calm[i] = 1;
      }
    }
    return {
      calm: maskTexture(IM.W, IM.H, calm),
      river: maskTexture(IM.W, IM.H, river),
      gridSea: maskTexture(IM.W, IM.H, gridSea)
    };
  }

  /* ---------- PSXWater integration ---------- */
  let state = null;

  // Terrain depth / wave-attenuation sampler for the PSX water height map.
  // Water cells (river, bay and editor-painted water) get the shared depth
  // profile and the analytic calm factor; dry cells only need a value above
  // the shader's sea-level discard threshold. Skipping the full terrain height
  // query for dry cells keeps the much finer 1024px height map cheap to bake.
  function makeHeightSampler() {
    const pier = CC.Details && CC.Details.pierRect;
    const zones = (CC.World && CC.World.noBoatZones) || [];
    const coast = CC.coast;
    return function (x, z) {
      if (!(coast && coast.isWater && coast.isWater(x, z))) {
        return { height: 2, calm: 0 };
      }
      const sl = seaLevel();
      // Town/river water sits on the baked map (terrain clamped to -12 m):
      // synthesise a depth profile from the shoreline so PSX depth
      // absorption/foam read correctly: shallow shelves near land, deeper
      // river channel and bay offshore. The same depth profile is used for
      // the river and the ocean so the PSX water texture and palette match
      // exactly where the river meets the bay.
      const dw = coast.distanceToWater ? coast.distanceToWater(x, z) : -10;
      const inside = Math.max(0, -dw);
      let h = sl - Math.min(12.0, 0.35 + inside * 0.60);
      if (pier && x > pier.endX - 2 && x < pier.startX + 2 && Math.abs(z - pier.z) < pier.halfZ + 2) {
        h = Math.min(h, sl - 0.1);
      }
      for (let i = 0; i < zones.length; i++) {
        const q = zones[i];
        if (Math.abs(x - q.x) < (q.hw || 20) && Math.abs(z - q.z) < (q.hz || 20)) {
          h = Math.min(h, sl - 0.1);
          break;
        }
      }
      return { height: h, calm: waveFactor(x, z) };
    };
  }

  function createRetroWater(scene, size) {
    if (state) {
      if (state.psx) state.psx.dispose();
      if (state.masks) {
        if (state.masks.calm) state.masks.calm.dispose();
        if (state.masks.river) state.masks.river.dispose();
        if (state.masks.gridSea) state.masks.gridSea.dispose();
      }
      state = null;
    }
    const masks = makeWaterMasks();
    const W = C.WORLD;
    const width = size && size.width ? size.width : W.maxX - W.minX;
    const height = size && size.height ? size.height : W.maxZ - W.minZ;
    const cx = size && size.cx != null ? size.cx : (W.minX + W.maxX) * 0.5;
    const cz = size && size.cz != null ? size.cz : (W.minZ + W.maxZ) * 0.5;
    const PSX = window.PSXWater || (CC && CC.PSXWater);
    if (!PSX) {
      console.warn('[PSXWater] js/PSXWater.global.js not loaded');
      state = { scene: scene, psx: null, masks: masks, width: width, height: height, layers: [], allLayers: [] };
      CC.RetroWater.state = state;
      return state;
    }
    const psx = new PSX({
      THREE: window.THREE,
      scene: scene,
      width: width, height: height, cx: cx, cz: cz,
      seaLevel: seaLevel(),
      segmentsX: 180, segmentsZ: 264,
      skirtSize: 8000,
      preset: 'OPEN_OCEAN',
      presetOverrides: {
        // Game-tuned open-bay palette + moderate swell so boats/buoyancy
        // keep their tuned floating feel while the PSX waves animate.
        waveHeight: 0.62,
        waveSpeed: 1.0,
        flowSpeed: 1.0,
        flowDirection: [0.65, 0.35],
        foamThreshold: 0.58,
        reflectivity: 0.5,
        specular: 1.0,
        shallowColor: '#2fae9a',
        deepColor: '#0a2a4e',
        skyColor: '#9fc9e8',
        foamColor: '#eef7ff',
        sunColor: '#fff6d8'
      }
    });
    psx.bakeHeightMap(makeHeightSampler(), { res: 1024, minHeight: -14, maxHeight: 2 });
    psx.setTime(CC.Game ? CC.Game.time || 0 : 0);
    state = {
      scene: scene, psx: psx, masks: masks,
      width: width, height: height,
      layers: [], allLayers: [psx.mesh]
    };
    if (CC.World) CC.World.ocean = psx.mesh;
    if (CC.Details) CC.Details.waterMaterial = psx.material;
    CC.RetroWater.state = state;
    return state;
  }

  function updateRetroWater(deltaTime, elapsedTime) {
    if (!state || !state.psx) return;
    // Keep the shader clock on the host game clock so the CPU height queries
    // (waterYFor / getWaterHeight / buoyancy) match what is drawn.
    state.psx.setTime(Number(elapsedTime) || 0);
  }

  function gridSeaAt(wx, wz) {
    const A = (CC.C && CC.C.ASSET_WORLD) || null;
    if (!A) return false;
    if (!(wx < A.minX || wx > A.maxX || wz < A.minZ || wz > A.maxZ)) return false;
    if (CC.PortalIsland && CC.PortalIsland.onIsland && CC.PortalIsland.onIsland(wx, wz)) return false;
    if (CC.PortalIsland && CC.PortalIsland.outerShelfWaterAt && CC.PortalIsland.outerShelfWaterAt(wx, wz)) return true;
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
  // Reusable scratch objects for the 4-point pontoon solver (no per-frame GC).
  const CORNERS = [0, 1, 2, 3].map(function () { return { x: 0, z: 0 }; });
  const SAMPLES = [0, 1, 2, 3].map(function () {
    return { x: 0, z: 0, waterY: 0, depth: 0 };
  });
  const BUOY_RESULT = { submersion: 0, averageDepth: 0, slam: 0 };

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
    const prevVy = vel.y;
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

    // Upward spring force proportional to depth; gravity acts whether the
    // hull is in the water or flying between crests (otherwise a storm launch
    // would let a boat climb forever).
    const stiffness = Number(s.stiffness) || 16;
    const buoyancyFactor = s.buoyancyFactor == null ? 1.6 : s.buoyancyFactor;
    const gravity = s.gravity == null ? 9.8 : s.gravity;
    if (submerged > 0.01) {
      vel.y += (Math.max(0, avgDepth) * stiffness * buoyancyFactor - gravity) * dt;
      vel.y -= vel.y * (Number(s.verticalDamping) || 4.2) * submerged * dt;
    } else {
      vel.y -= gravity * dt;
    }
    vel.y = Math.max(-14, Math.min(14, vel.y));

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
    BUOY_RESULT.slam = (submerged > 0.04 && prevVy < -1.8) ? -prevVy : 0;
    return BUOY_RESULT;
  }

  // Small helper for buoys/dolphins/fish so they bob on the same surface.
  function waterYFor(x, z, elapsedTime, offset) {
    return getWaterHeight(x, z, elapsedTime) + (Number(offset) || 0);
  }

  function refreshMasks() {
    if (!state) return false;
    const masks = makeWaterMasks();
    if (masks) {
      if (state.masks) {
        if (state.masks.calm) state.masks.calm.dispose();
        if (state.masks.river) state.masks.river.dispose();
        if (state.masks.gridSea) state.masks.gridSea.dispose();
      }
      state.masks = masks;
    }
    if (state.psx) state.psx.refreshHeightMap();
    return !!(masks || state.psx);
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
