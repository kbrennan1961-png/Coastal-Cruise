/* Coastal Cruise - world generation: terrain, ocean, roads, props, gates, particles. */
(function () {
  'use strict';

  const CC = window.CC;
  const C = CC.C, U = CC.util;
  const World = (CC.World = {
    obstacles: [],
    destructibles: [],
    explosions: [],
    challengeGates: [],
    particles: null,
    scene: null,
    time: 0,
    imageMode: false,
    imageBuildings: [],
    imageLandmarks: [],
    imageTexture: null,
    bridgeRailGaps: 0,
    bridgeStreetLamps: 0
  });

  const rng = CC.rng(20261119);
  const tmpMat = {};
  const boxGeoCache = Object.create(null);
  // Density budgets. The baked trees are high-poly; cutting their count is the
  // cheapest way to keep the same town silhouette without multi-second frames.
  const SCENERY = { trees: 650, beachPalms: 95, groundCover: 650 };

  // Tree, shrub, palm and rock placement tests run tens of thousands of times
  // at startup. Build the reserved-zone list once instead of concatenating a
  // new array for every rejection test.
  let reservedZoneCache = null;
  function reservedZones() {
    if (!reservedZoneCache) {
      reservedZoneCache = Object.freeze(
        ['park', 'farm', 'boardwalk', 'amusement', 'pier', 'gas', 'fastfood', 'trailhead']
          .concat(CC.serviceZoneNames ? CC.serviceZoneNames() : []));
    }
    return reservedZoneCache;
  }
  // Keep the sand approaches to both boardwalk staircases open: trees and
  // tall brush from the baked/extra vegetation passes were crowding the
  // south end and hiding the BOARDWALK arch and steps.
  CC.inBoardwalkApproachClear = function (x, z, pad) {
    const IM = CC.ImageMap;
    if (!IM || !IM.zones || !IM.shoreLine) return false;
    const q = IM.zones.boardwalk;
    if (!q) return false;
    const z0 = q.z - q.h * 0.5 + 8, z1 = q.z + q.h * 0.5 - 8;
    const cx0 = IM.shoreLine(z0) + 18 + 5.2;
    const cx1 = IM.shoreLine(z1) + 18 + 5.2;
    const hw = 23 + (pad || 0), reach = 19 + (pad || 0);
    if (x >= cx0 - hw && x <= cx0 + hw && z >= z0 - reach && z <= z0 + 4) return true;
    if (x >= cx1 - hw && x <= cx1 + hw && z >= z1 - 4 && z <= z1 + reach) return true;
    return false;
  };

  const plainMatCache = {};
  function mat(color, opts) {
    // Shared flat Lambert cache for the common no-options case (static
    // scenery). Callers with custom opts (maps, emissive, opacity...) still
    // get a fresh material, so per-instance mutation stays safe there.
    const plain = !opts || !Object.keys(opts).length;
    if (plain && plainMatCache[color]) return plainMatCache[color];
    opts = opts || {};
    // Global surface grain: every flat material gets subtle noise unless it
    // already supplies its own map.
    if (!opts.map && CC.TextureGenerator && CC.TextureGenerator.surfaceGrain) {
      opts.map = CC.TextureGenerator.surfaceGrain();
    }
    const m = new THREE.MeshLambertMaterial(Object.assign({ color, flatShading: true }, opts));
    if (plain) plainMatCache[color] = m;
    return m;
  }
  // Foliage/trunk materials that should lean and flutter in the storm wind
  // (shared wind uniforms come from CC.windifyMaterial, set up by AssetLoader).
  const TREE_MATS = { trunk: 1, pine: 1, broadleaf: 1, palm: 1 };
  function getMat(key, color, opts) {
    if (!tmpMat[key]) {
      tmpMat[key] = mat(color, opts);
      if (TREE_MATS[key] && CC.windifyMaterial) CC.windifyMaterial(tmpMat[key]);
    }
    return tmpMat[key];
  }
  function box(w, h, d, material, x, y, z) {
    // StaticBatcher only reads source geometries, so identical props can share
    // one BufferGeometry instead of allocating thousands at world build time.
    const key = w + '|' + h + '|' + d;
    const geo = boxGeoCache[key] || (boxGeoCache[key] = new THREE.BoxGeometry(w, h, d));
    const m = new THREE.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  /* ---------- canvas textures ---------- */
  function stripeTexture(base, stripe, vertical) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, 64, 64);
    g.fillStyle = stripe;
    for (let i = 0; i < 64; i += 8) {
      if (vertical) g.fillRect(i, 0, 2, 64);
      else g.fillRect(0, i, 64, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(vertical ? 1 : 4, vertical ? 6 : 1);
    return tex;
  }
  let chainTexCache = null;
  function chainTexture() {
    if (chainTexCache) return chainTexCache;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(215,225,228,0.85)';
    g.lineWidth = 2;
    for (let i = -64; i < 128; i += 12) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke();
      g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1.5);
    chainTexCache = tex;
    return tex;
  }
  const sidingCache = {};
  function sidingMaterial(hex) {
    const key = 'siding' + hex;
    if (!sidingCache[key]) {
      const col = new THREE.Color(hex);
      const light = '#' + col.clone().offsetHSL(0, -0.03, 0.08).getHexString();
      const dark = '#' + col.clone().offsetHSL(0, 0, -0.08).getHexString();
      sidingCache[key] = new THREE.MeshLambertMaterial({
        color: 0xffffff, map: stripeTexture(dark, light, false), flatShading: true
      });
    }
    return sidingCache[key];
  }
  const roofTexCache = {};
  function roofMaterial(hex) {
    const key = 'roof' + hex;
    if (!roofTexCache[key]) {
      const col = new THREE.Color(hex);
      const a = '#' + col.getHexString();
      const b = '#' + col.clone().offsetHSL(0, 0, -0.1).getHexString();
      roofTexCache[key] = new THREE.MeshLambertMaterial({
        color: 0xffffff, map: stripeTexture(a, b, true), flatShading: true
      });
    }
    return roofTexCache[key];
  }

  /* ---------- ocean ---------- */
  // Placement height on the rendered terrain mesh (falls back to analytic).
  function groundYAt(x, z) {
    const a = CC.heightAt(x, z);
    return CC.meshAwareGround ? CC.meshAwareGround(x, z, a) : a;
  }
  // The old scrolling-noise shader is gone. Both the baked-map overlay and the
  // procedural-map ocean now come from the shared retro-water module.
  // The water-textured sea covers the ENTIRE map (including the extra north +
  // east gridded extension and any offshore islands). The masked animated
  // plane matches the WORLD rect exactly (mask UV alignment); RetroWater
  // adds an unmasked 8 km horizon skirt beyond it.
  function buildOcean(scene) {
    if (CC.RetroWater) {
      const W = C.WORLD;
      // Water plane dimensions match the baked map exactly (no padding).
      // The alpha mask dimensions (IM.W x IM.H) must match the geometry dimensions.
      // Terrain areas outside ASSET_WORLD will show as water via the outsideTown check.
      CC.RetroWater.createRetroWater(scene, {
        width: W.maxX - W.minX,
        height: W.maxZ - W.minZ,
        cx: (W.minX + W.maxX) * 0.5,
        cz: (W.minZ + W.maxZ) * 0.5,
        segments: 32
      });
    }
  }

  /* ---------- terrain ---------- */
  function buildTerrain(scene) {
    if (World.imageMode && World.imageTexture) {
      // The baked canvas covers the full playable world, but the mesh is split:
      // the original town keeps its dense mesh so its hills look unchanged,
      // while the flat gridded extension uses cheap low-poly strips. Every
      // strip samples the same UV sub-rectangle of the shared ground texture.
      const W = C.WORLD;
      // A low-alpha grit pass keeps the baked map readable while adding the
      // mottled grass/dirt grain of a PS2-era street-level surface.
      const source = World.imageTexture && World.imageTexture.image;
      const groundCanvas = CC.TextureGenerator
        ? CC.TextureGenerator.grittyCopy(source, 0.15) : source;
      const groundTex = groundCanvas && groundCanvas !== source
        ? new THREE.CanvasTexture(groundCanvas) : World.imageTexture;
      if (groundTex && CC.TextureGenerator) groundTex.anisotropy = CC.TextureGenerator.anisotropy();
      if (groundTex && THREE.SRGBColorSpace) groundTex.colorSpace = THREE.SRGBColorSpace;
      const groundMat = new THREE.MeshStandardMaterial({
        map: groundTex, roughness: 1, metalness: 0, vertexColors: true
      });
      function remapUV(geo, rect) {
        const uv = geo.attributes.uv;
        const u0 = (rect.minX - W.minX) / (W.maxX - W.minX);
        const u1 = (rect.maxX - W.minX) / (W.maxX - W.minX);
        const vSouth = (W.maxZ - rect.maxZ) / (W.maxZ - W.minZ);
        const vNorth = (W.maxZ - rect.minZ) / (W.maxZ - W.minZ);
        for (let i = 0; i < uv.count; i++) {
          uv.setXY(i, u0 + (u1 - u0) * uv.getX(i),
            vSouth + (vNorth - vSouth) * uv.getY(i));
        }
        uv.needsUpdate = true;
      }
      // A solid dry-sand shelf along the boardwalk shoreline: coarse 5 m
      // terrain cells used to slope from -12 m seabed to +1.2 m land across
      // the beach, so walkers near the boardwalk sank into the mesh/water.
      // Hold a narrow band of vertices on the beach side above sea level.
      const SAND_SHELF_Y = 1.2;
      function terrainSampleY(x, z) {
        let y = (CC.groundHeightAt || CC.heightAt)(x, z);
        if (z > -356 && z < -186 && CC.ImageMap && CC.ImageMap.shoreLine) {
          const shore = CC.ImageMap.shoreLine(z);
          if (x >= shore - 6.5 && x <= shore + 46 && y < SAND_SHELF_Y) y = SAND_SHELF_Y;
        }
        return y;
      }
      function splitGroundChunks(geo, material, cx, cz, rect, segX, segZ, tileCells) {
        const pos = geo.attributes.position;
        const nor = geo.attributes.normal;
        const uv = geo.attributes.uv;
        const col = geo.attributes.color;
        const idx = geo.index ? geo.index.array : null;
        const triCount = idx ? (idx.length / 3) : Math.floor(pos.count / 3);
        const cellW = (rect.maxX - rect.minX) / segX;
        const cellH = (rect.maxZ - rect.minZ) / segZ;
        const tileW = cellW * tileCells;
        const tileH = cellH * tileCells;
        const buckets = new Map();
        for (let t = 0; t < triCount; t++) {
          const a = idx ? idx[t * 3] : t * 3;
          const b = idx ? idx[t * 3 + 1] : t * 3 + 1;
          const c = idx ? idx[t * 3 + 2] : t * 3 + 2;
          const wx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3 + cx;
          const wz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3 + cz;
          const tx = Math.floor((wx - rect.minX) / tileW);
          const tz = Math.floor((wz - rect.minZ) / tileH);
          const key = tx + '|' + tz;
          let bucket = buckets.get(key);
          if (!bucket) { bucket = []; buckets.set(key, bucket); }
          bucket.push(a, b, c);
        }
        const group = new THREE.Group();
        group.name = 'WorldTerrainChunks';
        const hasColor = !!col;
        let chunkIndex = 0;
        buckets.forEach(function (tris, key) {
          const remap = new Map();
          const order = [];
          for (let i = 0; i < tris.length; i++) {
            const oi = tris[i];
            if (!remap.has(oi)) { remap.set(oi, order.length); order.push(oi); }
          }
          const vc = order.length;
          const cp = new Float32Array(vc * 3);
          const cn = new Float32Array(vc * 3);
          const cu = new Float32Array(vc * 2);
          const cc = hasColor ? new Float32Array(vc * 3) : null;
          for (let i = 0; i < vc; i++) {
            const oi = order[i];
            cp[i * 3] = pos.getX(oi); cp[i * 3 + 1] = pos.getY(oi); cp[i * 3 + 2] = pos.getZ(oi);
            cn[i * 3] = nor.getX(oi); cn[i * 3 + 1] = nor.getY(oi); cn[i * 3 + 2] = nor.getZ(oi);
            cu[i * 2] = uv.getX(oi); cu[i * 2 + 1] = uv.getY(oi);
            if (hasColor) {
              cc[i * 3] = col.getX(oi); cc[i * 3 + 1] = col.getY(oi); cc[i * 3 + 2] = col.getZ(oi);
            }
          }
          const IndexArr = vc > 65535 ? Uint32Array : Uint16Array;
          const ci = new IndexArr(tris.length);
          for (let i = 0; i < tris.length; i++) ci[i] = remap.get(tris[i]);
          const cg = new THREE.BufferGeometry();
          cg.setAttribute('position', new THREE.BufferAttribute(cp, 3));
          cg.setAttribute('normal', new THREE.BufferAttribute(cn, 3));
          cg.setAttribute('uv', new THREE.BufferAttribute(cu, 2));
          if (hasColor) cg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
          cg.setIndex(new THREE.BufferAttribute(ci, 1));
          cg.computeBoundingBox();
          cg.computeBoundingSphere();
          const mesh = new THREE.Mesh(cg, material);
          mesh.name = 'WorldTerrain_' + (chunkIndex++) + '_' + key;
          mesh.position.set(cx, 0, cz);
          mesh.receiveShadow = true;
          mesh.matrixAutoUpdate = false;
          mesh.updateMatrix();
          group.add(mesh);
        });
        return group;
      }
      function groundStrip(rect, segX, segZ) {
        const cx = (rect.minX + rect.maxX) * 0.5;
        const cz = (rect.minZ + rect.maxZ) * 0.5;
        const geo = new THREE.PlaneGeometry(rect.maxX - rect.minX,
          rect.maxZ - rect.minZ, segX, segZ);
        geo.rotateX(-Math.PI / 2);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          pos.setY(i, terrainSampleY(pos.getX(i) + cx, pos.getZ(i) + cz));
        }
        pos.needsUpdate = true;
        geo.computeVertexNormals();
        // Height/slope tint so hills read against the flat painted texture:
        // strong 6 m contour bands, altitude brightening toward pale
        // summits, and rockier brown-grey on steep faces. Multiplies the
        // ground texture (values may exceed 1 to brighten high ground).
        {
          const nrm = geo.attributes.normal;
          const tint = new Float32Array(pos.count * 3);
          for (let i = 0; i < pos.count; i++) {
            const h = pos.getY(i);
            const slope = 1 - nrm.getY(i); // 0 flat -> larger on steep faces
            const bandPos = ((h / 6) % 1 + 1) % 1;
            const band = 0.80 + 0.20 * Math.abs(bandPos - 0.5) * 2;
            const alt = Math.min(1, Math.max(0, h / 40));
            let r = band * (0.82 + alt * 0.38);
            let g = band * (0.92 + alt * 0.20);
            let b = band * (0.88 + alt * 0.05);
            const rock = Math.min(1, Math.max(0, (slope - 0.04) / 0.16));
            if (rock > 0) {
              r += (0.58 - r) * rock * 0.9;
              g += (0.52 - g) * rock * 0.9;
              b += (0.45 - b) * rock * 0.9;
            }
            tint[i * 3] = r; tint[i * 3 + 1] = g; tint[i * 3 + 2] = b;
          }
          geo.setAttribute('color', new THREE.BufferAttribute(tint, 3));
        }
        // Remember the exact grid so entities can ground on the rendered
        // mesh (barycentric) instead of the analytic height, which differs
        // from the coarse mesh by up to ~0.6 m on hill slopes.
        {
          const heights = new Float32Array(pos.count);
          for (let i = 0; i < pos.count; i++) heights[i] = pos.getY(i);
          World.terrainGrid = {
            minX: rect.minX, minZ: rect.minZ,
            cellW: (rect.maxX - rect.minX) / segX, cellH: (rect.maxZ - rect.minZ) / segZ,
            segX: segX, segZ: segZ, heights: heights
          };
        }
        remapUV(geo, rect);
        if (segX * segZ >= 32 * 32 * 4) {
          const group = splitGroundChunks(geo, groundMat, cx, cz, rect, segX, segZ, 32);
          geo.dispose();
          scene.add(group);
          return group;
        }
        const mesh = new THREE.Mesh(geo, groundMat);
        mesh.position.set(cx, 0, cz);
        mesh.receiveShadow = true;
        scene.add(mesh);
        return mesh;
      }
      const A = C.ASSET_WORLD;
      // Render ground for the full world so editor-drawn land outside the
      // baked town bounds (north/east expansions) has a terrain surface.
      // 5 m cells so editor hills (r=80 peaks) and roads sit on the visible
      // mesh instead of cutting through coarse 8.5x13.7 m cells.
      World.terrain = groundStrip(W, 372, 548);
      World.terrainExtension = [];
      return;
    }
    const geo = new THREE.PlaneGeometry(900, 800, 130, 116);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cGrass = new THREE.Color(C.COLORS.grass);
    const cGrassD = new THREE.Color(C.COLORS.grassDark);
    const cSand = new THREE.Color(C.COLORS.sand);
    const cSandD = new THREE.Color(C.COLORS.sandDark);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + 0, z = pos.getZ(i) + 10;
      const y = (CC.groundHeightAt || CC.heightAt)(x, z);
      pos.setY(i, y);
      const dw = CC.coast.distanceToWater(x, z);
      const n = (Math.sin(x * 0.11) * Math.cos(z * 0.13) + 1) * 0.5;
      if (CC.coast.isWater(x, z)) {
        tmp.copy(cSandD);
      } else if (dw < 48) {
        tmp.copy(cSandD).lerp(cSand, 0.35 + n * 0.55);
        if (dw < 3) tmp.lerp(cSandD, 0.6);
      } else {
        tmp.copy(cGrassD).lerp(cGrass, 0.3 + n * 0.6);
      }
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    {
      const heights = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i++) heights[i] = pos.getY(i);
      World.terrainGrid = {
        minX: -450, minZ: -390, cellW: 900 / 130, cellH: 800 / 116,
        segX: 130, segZ: 116, heights: heights
      };
    }
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors: true, map: CC.TextureGenerator ? CC.TextureGenerator.grassDirt() : null,
      roughness: 1, metalness: 0, flatShading: false
    }));
    mesh.position.z = 10;
    mesh.receiveShadow = true;
    scene.add(mesh);
    World.terrain = mesh;
  }

  // Exact height of the rendered terrain mesh at (x, z) via barycentric
  // interpolation on the same grid/triangulation used to build it. Returns
  // null outside the grid (or before the terrain is built). Entities that
  // ground on this walk/drive exactly on the visible surface instead of the
  // analytic heightfield, which can differ by ~0.6 m on coarse hill slopes.
  CC.meshGroundHeightAt = function (x, z) {
    const g = World.terrainGrid;
    if (!g) return null;
    const gx = (x - g.minX) / g.cellW, gz = (z - g.minZ) / g.cellH;
    if (gx < 0 || gz < 0 || gx > g.segX || gz > g.segZ) return null;
    const ix = Math.min(g.segX - 1, Math.floor(gx)), iz = Math.min(g.segZ - 1, Math.floor(gz));
    const fx = gx - ix, fz = gz - iz, w = g.segX + 1;
    const h00 = g.heights[iz * w + ix], h10 = g.heights[iz * w + ix + 1];
    const h01 = g.heights[(iz + 1) * w + ix], h11 = g.heights[(iz + 1) * w + ix + 1];
    if (fx + fz <= 1) return h00 * (1 - fx - fz) + h10 * fx + h01 * fz;
    return h10 * (1 - fz) + h11 * (fx + fz - 1) + h01 * (1 - fx);
  };

  // Mesh ground corrected by bridge lift, falling back to the analytic
  // height when the mesh is unavailable or disagrees strongly (raised
  // decks such as the island airstrip, where the analytic height is right).
  CC.meshAwareGround = function (x, z, analyticY) {
    const mg = CC.meshGroundHeightAt ? CC.meshGroundHeightAt(x, z) : null;
    if (mg == null) return analyticY;
    const cand = mg + (CC.bridgeLiftAt ? CC.bridgeLiftAt(x, z, mg) : 0);
    return Math.abs(cand - analyticY) <= 2.0 ? cand : analyticY;
  };

  // Road surfaces follow the visible terrain exactly: on paved/gravel/dirt
  // the mesh height (+ bridge lift + the 11 cm pavement ribbon lift) is
  // authoritative, so wheels sit on the asphalt instead of sinking into it.
  // Off-road callers get the analytic height back unchanged.
  const ROAD_SURFACE_LIFT = 0.11;
  CC.roadMeshGround = function (x, z, analyticY, surface) {
    if (surface !== 'paved' && surface !== 'gravel' && surface !== 'dirt') return analyticY;
    if (CC.inUnderpassZone && CC.inUnderpassZone(x, z)) return analyticY;
    const mg = CC.meshGroundHeightAt ? CC.meshGroundHeightAt(x, z) : null;
    if (mg == null) return analyticY;
    return mg + (CC.bridgeLiftAt ? CC.bridgeLiftAt(x, z, mg) : 0) + ROAD_SURFACE_LIFT;
  };

  /* ---------- continuous walkable/drivable surface resolution ----------
     Terrain + road ribbons + bridges cover the natural ground; this registry
     adds the raised man-made surfaces (paved pads/lots/driveways, boardwalk,
     fishing pier, marina pier, Beacon dock, refinery dock decks). Every query
     is spatially indexed so pedestrians and vehicles can call it every frame. */
  CC._surfacePatches = [];
  CC._surfaceProviders = [];
  CC._staticSurfaceProviders = CC._staticSurfaceProviders || [];
  CC._staticSurfacePatches = [];
  let surfacePatchGrid = null;
  const SURFACE_CELL = 24;
  const _surfaceKey = function (cx, cz) { return cx + ',' + cz; };
  const _surfaceV = new THREE.Vector3();

  CC.registerSurfacePatchOriented = function (cx, cz, ux, uz, vx, vz, hw, hd, topY) {
    if (!isFinite(cx) || !isFinite(cz) || !isFinite(topY) || !(hw > 0.005) || !(hd > 0.005)) return null;
    const patch = { cx: cx, cz: cz, ux: ux, uz: uz, vx: vx, vz: vz, hw: hw, hd: hd, topY: topY };
    CC._surfacePatches.push(patch);
    if (surfacePatchGrid) {
      const cell = surfacePatchGrid.cell;
      const ex = Math.abs(ux) * hw + Math.abs(vx) * hd;
      const ez = Math.abs(uz) * hw + Math.abs(vz) * hd;
      const x0 = Math.floor((cx - ex) / cell), x1 = Math.floor((cx + ex) / cell);
      const z0 = Math.floor((cz - ez) / cell), z1 = Math.floor((cz + ez) / cell);
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const key = _surfaceKey(ix, iz);
          (surfacePatchGrid.buckets[key] || (surfacePatchGrid.buckets[key] = [])).push(patch);
        }
      }
    }
    return patch;
  };

  CC.registerSurfacePatchRect = function (cx, cz, hw, hd, topY, yaw) {
    const a = yaw || 0, c = Math.cos(a), s = Math.sin(a);
    // Three.js Y rotation: local +X -> (c, -s), local +Z -> (s, c).
    return CC.registerSurfacePatchOriented(cx, cz, c, -s, s, c, hw, hd, topY);
  };

  CC.registerSurfaceProvider = function (fn, persistent) {
    if (typeof fn !== 'function') return fn;
    if (CC._surfaceProviders.indexOf(fn) < 0) CC._surfaceProviders.push(fn);
    if (persistent && CC._staticSurfaceProviders.indexOf(fn) < 0) {
      CC._staticSurfaceProviders.push(fn);
    }
    return fn;
  };

  // Persistent explicit patch descriptor (survives rebuildSurfacePatches).
  CC.addStaticSurfacePatchRect = function (cx, cz, hw, hd, topY, yaw) {
    const p = { cx: cx, cz: cz, hw: hw, hd: hd, topY: topY, yaw: yaw || 0 };
    CC._staticSurfacePatches.push(p);
    if (surfacePatchGrid) CC.registerSurfacePatchRect(cx, cz, hw, hd, topY, yaw || 0);
    return p;
  };

  function addMeshSurfacePatch(mesh) {
    if (!mesh || !mesh.isMesh || mesh.isInstancedMesh || !mesh.geometry) return;
    if (!(mesh.userData && mesh.userData.paved)) return;
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const lb = g.boundingBox;
    if (!lb) return;
    const m = mesh.matrixWorld;
    if (!m) return;
    const ex = _surfaceV.setFromMatrixColumn(m, 0).clone();
    const ey = _surfaceV.setFromMatrixColumn(m, 1).clone();
    const ez = _surfaceV.setFromMatrixColumn(m, 2).clone();
    const hx = Math.hypot(ex.x, ex.z), hy = Math.hypot(ey.x, ey.z), hz = Math.hypot(ez.x, ez.z);
    const axes = [
      { len: hx, half: Math.abs(lb.max.x - lb.min.x) * 0.5, ux: hx > 1e-6 ? ex.x / hx : 1, uz: hx > 1e-6 ? ex.z / hx : 0 },
      { len: hy, half: Math.abs(lb.max.y - lb.min.y) * 0.5, ux: hy > 1e-6 ? ey.x / hy : 0, uz: hy > 1e-6 ? ey.z / hy : 1 },
      { len: hz, half: Math.abs(lb.max.z - lb.min.z) * 0.5, ux: hz > 1e-6 ? ez.x / hz : 1, uz: hz > 1e-6 ? ez.z / hz : 0 }
    ].filter(function (a) { return a.len > 1e-6; }).sort(function (a, b) { return b.len - a.len; });
    if (axes.length < 2) return;
    const a0 = axes[0], a1 = axes[1];
    const hw = a0.half * a0.len, hd = a1.half * a1.len;
    if (!(hw > 0.01) || !(hd > 0.01)) return;
    const center = new THREE.Vector3(
      (lb.min.x + lb.max.x) * 0.5,
      (lb.min.y + lb.max.y) * 0.5,
      (lb.min.z + lb.max.z) * 0.5).applyMatrix4(m);
    let topY = -Infinity;
    for (let ix = 0; ix < 2; ix++) {
      for (let iy = 0; iy < 2; iy++) {
        for (let iz = 0; iz < 2; iz++) {
          _surfaceV.set(ix ? lb.max.x : lb.min.x, iy ? lb.max.y : lb.min.y, iz ? lb.max.z : lb.min.z).applyMatrix4(m);
          if (_surfaceV.y > topY) topY = _surfaceV.y;
        }
      }
    }
    if (!isFinite(topY)) return;
    CC.registerSurfacePatchOriented(center.x, center.z, a0.ux, a0.uz, a1.ux, a1.uz, hw, hd, topY);
  }

  CC.rebuildSurfacePatches = function (scene) {
    CC._surfacePatches.length = 0;
    CC._surfaceProviders.length = 0;
    // Reinstall persistent providers (e.g. the curved lighthouse gravel trail)
    // before transient providers are rebuilt.
    if (CC._staticSurfaceProviders) {
      for (let i = 0; i < CC._staticSurfaceProviders.length; i++) {
        CC._surfaceProviders.push(CC._staticSurfaceProviders[i]);
      }
    }
    surfacePatchGrid = { cell: SURFACE_CELL, buckets: Object.create(null) };

    // Persistent landmark slabs (restaurant/store floors) first.
    if (CC._staticSurfacePatches) {
      for (let i = 0; i < CC._staticSurfacePatches.length; i++) {
        const sp = CC._staticSurfacePatches[i];
        if (sp) CC.registerSurfacePatchRect(sp.cx, sp.cz, sp.hw, sp.hd, sp.topY, sp.yaw || 0);
      }
    }
    // Explicit dock/pier descriptors recorded by the world builders.
    const D = CC.Details;
    if (D && D.surfacePatches) {
      for (let i = 0; i < D.surfacePatches.length; i++) {
        const p = D.surfacePatches[i];
        if (p) CC.registerSurfacePatchRect(p.cx, p.cz, p.hw, p.hd, p.topY, p.yaw || 0);
      }
    }
    // Boardwalk follows the shoreline and the terrain height along its path.
    if (D && D.boardwalkZone && D.boardwalkPath) {
      const bz = D.boardwalkZone, path = D.boardwalkPath;
      CC.registerSurfaceProvider(function (x, z) {
        if (z < bz.z0 || z > bz.z1) return null;
        const dx = x - path(z);
        const waterHalf = bz.waterHalf != null ? bz.waterHalf : bz.halfWidth;
        const landHalf = bz.landHalf != null ? bz.landHalf : bz.halfWidth;
        if (dx < -waterHalf || dx > landHalf) return null;
        return (CC.heightAt ? CC.heightAt(x, z) : 0) + bz.offset;
      });
    }
    // Flat pads / parking lots / driveways marked userData.paved.
    if (scene && scene.traverse) {
      if (scene.updateMatrixWorld) scene.updateMatrixWorld(true);
      scene.traverse(function (o) { addMeshSurfacePatch(o); });
    }
    // Refinery fuel-dock deck colliders are already world-space oriented boxes.
    if (CC.OilRefinery && CC.OilRefinery.colliders) {
      const cols = CC.OilRefinery.colliders;
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (!c || c.type !== 'dock_deck' || !c.center || !c.box3) continue;
        const ax = c.axes && c.axes.x ? c.axes.x : { x: 1, z: 0 };
        const az = c.axes && c.axes.z ? c.axes.z : { x: 0, z: 1 };
        const hx = c.size ? c.size.x * 0.5 : (c.box3.max.x - c.box3.min.x) * 0.5;
        const hz = c.size ? c.size.z * 0.5 : (c.box3.max.z - c.box3.min.z) * 0.5;
        CC.registerSurfacePatchOriented(c.center.x, c.center.z, ax.x, ax.z, az.x, az.z, hx, hz, c.box3.max.y);
      }
    }
    return CC._surfacePatches.length;
  };

  // Highest registered man-made walkable/drivable surface at (x,z), or null.
  CC.surfacePatchHeightAt = function (x, z) {
    let best = null;
    if (surfacePatchGrid) {
      const cell = surfacePatchGrid.cell;
      const bucket = surfacePatchGrid.buckets[_surfaceKey(Math.floor(x / cell), Math.floor(z / cell))];
      if (bucket) {
        for (let i = 0; i < bucket.length; i++) {
          const p = bucket[i];
          const dx = x - p.cx, dz = z - p.cz;
          const u = dx * p.ux + dz * p.uz;
          const v = dx * p.vx + dz * p.vz;
          if (Math.abs(u) <= p.hw + 0.001 && Math.abs(v) <= p.hd + 0.001) {
            if (best == null || p.topY > best) best = p.topY;
          }
        }
      }
    }
    const providers = CC._surfaceProviders;
    for (let i = 0; i < providers.length; i++) {
      const y = providers[i](x, z);
      if (y != null && isFinite(y) && (best == null || y > best)) best = y;
    }
    return best;
  };

  // Unified continuous surface height: terrain mesh / analytic height, road
  // surfaces, bridges, underpass/tunnel rules, docks and paved pads. Callers
  // pass opts.heading for vehicles, or opts.mode === 'pedestrian' for walkers.
  CC.getSurfaceHeight = function (x, z, opts) {
    opts = opts || {};
    if (opts.y != null && CC.tunnelGroundAt) {
      const tg = CC.tunnelGroundAt(x, z, opts.y);
      if (tg != null) return tg;
    }
    // Aircraft floor: terrain only. Bridge-deck lift and raised surface
    // patches must not snap a plane/heli/drone that is flying *below* a
    // deck up onto it (the classic invisible wall under bridges and over
    // open drawbridge channels). A deck/pad only becomes the floor when
    // the aircraft is already at or above its level, so landings on
    // bridges and pads still work.
    if (opts.mode === 'aircraft' || opts.aircraft) {
      const terrain = CC.groundHeightAt ? CC.groundHeightAt(x, z)
        : (CC.heightAt ? CC.heightAt(x, z) : 0);
      let base = terrain;
      const mg = CC.meshGroundHeightAt ? CC.meshGroundHeightAt(x, z) : null;
      if (mg != null && isFinite(mg)) base = mg;
      if (CC.bridgeLiftAt) {
        const lift = CC.bridgeLiftAt(x, z, terrain);
        if (lift > 0) {
          const deckY = terrain + lift;
          if (opts.y != null && opts.y >= deckY - 1.2 && deckY > base) base = deckY;
        }
      }
      const apatch = CC.surfacePatchHeightAt ? CC.surfacePatchHeightAt(x, z) : null;
      if (apatch != null && apatch > base &&
          (opts.y == null || opts.y >= apatch - 2.0)) base = apatch;
      return base;
    }
    const inUnder = !!(CC.inUnderpassZone && CC.inUnderpassZone(x, z));
    const heading = opts.heading;
    const lowerUnder = inUnder &&
      (heading == null ? true : Math.abs(Math.sin(heading)) < 0.45);
    let analytic;
    if (heading != null && CC.underpassVehicleHeightAt) {
      analytic = CC.underpassVehicleHeightAt(x, z, heading, 0);
    } else if (lowerUnder && CC.underpassGroundAt) {
      analytic = CC.underpassGroundAt(x, z);
    } else {
      analytic = CC.heightAt ? CC.heightAt(x, z) : (CC.groundHeightAt ? CC.groundHeightAt(x, z) : 0);
    }
    let surface = opts.surface;
    if (surface == null && CC.surfaceAt) surface = CC.surfaceAt(x, z);
    let base;
    if (lowerUnder) {
      const mg = CC.meshGroundHeightAt ? CC.meshGroundHeightAt(x, z) : null;
      base = (mg != null && Math.abs(mg - analytic) <= 2.0) ? mg : analytic;
    } else if (surface && CC.roadMeshGround && (surface === 'paved' || surface === 'gravel' || surface === 'dirt')) {
      base = CC.roadMeshGround(x, z, analytic, surface);
    } else if (CC.meshAwareGround) {
      base = CC.meshAwareGround(x, z, analytic);
    } else {
      base = analytic;
    }
    const patch = CC.surfacePatchHeightAt ? CC.surfacePatchHeightAt(x, z) : null;
    if (patch != null && patch > base) base = patch;
    return base;
  };

  // Drop an Object3D so its world-space Box3 bottom rests exactly on surfaceY.
  // Returns the world-space adjustment applied (positive = raised).
  CC.snapObjectBottomToSurface = function (group, surfaceY) {
    if (!group || !isFinite(surfaceY)) return 0;
    group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(group);
    if (!isFinite(box.min.y)) return 0;
    let parentScaleY = 1;
    if (group.parent) {
      const ws = group.parent.getWorldScale(_surfaceV);
      parentScaleY = ws.y || 1;
    }
    const delta = surfaceY - box.min.y;
    group.position.y += delta / parentScaleY;
    group.updateMatrixWorld(true);
    return delta;
  };

  // Final grounding pass for static scenery cars created during Details build.
  // Runs after paved pads/docks are registered and before StaticBatcher bakes
  // their world matrices into merged static meshes.
  CC.groundStaticParkedCars = function (scene) {
    const list = CC.staticParkedCars || [];
    const report = { count: 0, maxAdjustment: 0, worstGap: 0 };
    if (!list.length) return report;
    if (scene && scene.updateMatrixWorld) scene.updateMatrixWorld(true);
    const wp = new THREE.Vector3();
    for (let i = 0; i < list.length; i++) {
      const group = list[i];
      if (!group || !group.parent) continue;
      group.getWorldPosition(wp);
      const surface = CC.getSurfaceHeight(wp.x, wp.z, {
        surface: CC.surfaceAt ? CC.surfaceAt(wp.x, wp.z) : undefined
      });
      const delta = CC.snapObjectBottomToSurface(group, surface);
      if (Math.abs(delta) > report.maxAdjustment) report.maxAdjustment = Math.abs(delta);
      const box = new THREE.Box3().setFromObject(group);
      if (isFinite(box.min.y)) {
        const residual = Math.abs(box.min.y - surface);
        if (residual > report.worstGap) report.worstGap = residual;
      }
      report.count++;
    }
    if (scene && scene.updateMatrixWorld) scene.updateMatrixWorld(true);
    CC.staticParkedGrounding = report;
    return report;
  };

  /* ---------- roads ---------- */
  let asphaltMat = null;
  function asphaltMaterial() {
    if (asphaltMat) return asphaltMat;
    // Shared procedural canvas: grit, cracks and a baked dashed centre line.
    // TextureGenerator applies the renderer's maximum anisotropy for us.
    const tex = CC.TextureGenerator ? CC.TextureGenerator.asphalt() : null;
    asphaltMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: tex, roughness: 0.96, metalness: 0.0
    });
    return asphaltMat;
  }

  let islandGravelMat = null, islandGravelShoulderMat = null, islandGravelCanvasTex = null;
  function islandGravelTexture() {
    if (islandGravelCanvasTex) return islandGravelCanvasTex;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c6b696';
    ctx.fillRect(0, 0, 256, 256);
    // Crushed pale stone/gravel speckle with darker chips and faint tyre wear.
    let seed = 0x5ec0a1;
    function rnd() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (let i = 0; i < 5200; i++) {
      const x = Math.floor(rnd() * 256), y = Math.floor(rnd() * 256);
      const v = 135 + Math.floor(rnd() * 90);
      const warm = Math.floor(rnd() * 20);
      ctx.fillStyle = 'rgb(' + Math.min(255, v + warm) + ',' +
        Math.min(255, v + Math.floor(warm * 0.72)) + ',' +
        Math.max(0, v - 12) + ')';
      const s = rnd() < 0.25 ? 4 : (rnd() < 0.6 ? 3 : 2);
      ctx.fillRect(x, y, s, s);
    }
    for (let i = 0; i < 180; i++) {
      const x = Math.floor(rnd() * 256), y = Math.floor(rnd() * 256);
      ctx.fillStyle = 'rgba(74,66,54,' + (0.12 + rnd() * 0.2).toFixed(2) + ')';
      ctx.fillRect(x, y, rnd() < 0.5 ? 5 : 3, rnd() < 0.5 ? 4 : 2);
    }
    ctx.fillStyle = 'rgba(112,98,78,0.13)';
    ctx.fillRect(64, 0, 30, 256);
    ctx.fillRect(162, 0, 30, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    islandGravelCanvasTex = tex;
    return tex;
  }
  function islandGravelMaterial() {
    if (islandGravelMat) return islandGravelMat;
    islandGravelMat = new THREE.MeshLambertMaterial({
      color: 0xffffff, map: islandGravelTexture(), side: THREE.DoubleSide
    });
    return islandGravelMat;
  }
  function islandGravelShoulderMaterial() {
    if (islandGravelShoulderMat) return islandGravelShoulderMat;
    islandGravelShoulderMat = new THREE.MeshLambertMaterial({
      color: 0xd7c7aa, map: islandGravelTexture(), side: THREE.DoubleSide
    });
    return islandGravelShoulderMat;
  }

  let dirtRoadMat = null;
  function dirtRoadMaterial() {
    if (dirtRoadMat) return dirtRoadMat;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#9b8767';
    ctx.fillRect(0, 0, 256, 256);
    const img = ctx.getImageData(0, 0, 256, 256);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 34;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i+1] = Math.max(0, Math.min(255, d[i+1] + n * 0.92));
      d[i+2] = Math.max(0, Math.min(255, d[i+2] + n * 0.75));
    }
    ctx.putImageData(img, 0, 0);
    ctx.strokeStyle = 'rgba(90,70,45,0.18)';
    for (let i = 0; i < 120; i++) {
      ctx.lineWidth = Math.random() * 1.8;
      ctx.beginPath();
      const x = Math.random() * 256, y = Math.random() * 256;
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 18, y + (Math.random() - 0.5) * 18);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 4);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    dirtRoadMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: 1, metalness: 0 });
    return dirtRoadMat;
  }

  // Filleted render path for a road: sharp polyline corners are replaced
  // with tangent circular arcs (radius ~1.6x half-width) so the ribbon, its
  // painted lines and the guardrails all follow one smooth contour and never
  // fold back over themselves at kinks. Cached per road.
  function roadFilletPath(road) {
    if (road._filletPath) return road._filletPath;
    // Build the path, then publish it so markings/props can follow the same
    // smooth contour as the pavement ribbon.
    const source = road.points;
    const path = [];
    const filletR = Math.max((road.width || 10) * 0.5 * 1.6, 2.5);
    function emitCorner(a, b, c) {
      let d1x = b[0] - a[0], d1z = b[1] - a[1];
      let d2x = c[0] - b[0], d2z = c[1] - b[1];
      const l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z);
      if (l1 < 1e-6 || l2 < 1e-6) { path.push(b); return; }
      d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
      const turn = Math.acos(Math.max(-1, Math.min(1, d1x * d2x + d1z * d2z)));
      if (turn < 0.12) { path.push(b); return; }
      const tanH = Math.tan(turn / 2);
      const trim = Math.min(filletR * tanH, l1 * 0.45, l2 * 0.45);
      const R = trim / tanH;
      let bx = -d1x + d2x, bz = -d1z + d2z;
      const bl = Math.hypot(bx, bz) || 1;
      bx /= bl; bz /= bl;
      const cd = R / Math.cos(turn / 2);
      const cx = b[0] + bx * cd, cz = b[1] + bz * cd;
      const ix = b[0] - d1x * trim, iz = b[1] - d1z * trim;
      const ox = b[0] + d2x * trim, oz = b[1] + d2z * trim;
      const a0 = Math.atan2(iz - cz, ix - cx);
      const a1 = Math.atan2(oz - cz, ox - cx);
      let da = a1 - a0;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      const K = 6;
      for (let k = 0; k <= K; k++) {
        const ang = a0 + da * (k / K);
        path.push([cx + R * Math.cos(ang), cz + R * Math.sin(ang)]);
      }
    }
    if (road.closed && source.length > 2) {
      const n = source.length;
      for (let i = 0; i < n; i++) {
        emitCorner(source[(i + n - 1) % n], source[i], source[(i + 1) % n]);
      }
      // Close the ribbon back to the first sample so circular turnarounds and
      // ring roads have no missing wedge at the seam.
      if (path.length) path.push([path[0][0], path[0][1]]);
    } else {
      for (let i = 0; i < source.length; i++) {
        if (i === 0 || i === source.length - 1) { path.push(source[i]); continue; }
        emitCorner(source[i - 1], source[i], source[i + 1]);
      }
    }
    road._filletPath = path;
    return path;
  }
  // Shared with the markings/props code in details.js.
  CC.roadFilletPath = roadFilletPath;

  function ribbonGeometry(road, halfWidth, lift) {
    // Sample every few metres instead of only at control points. Without this
    // the elevated bridge ramps would be a single long straight triangle and
    // the visible deck would not match the drivable height.
    const path = roadFilletPath(road);
    const pts = [];
    // Hill roads in the expansions get 1 m sampling so the pavement edges
    // stay smooth through bends instead of saw-toothing at 2 m chords.
    const stepLen = road._hillExpansion ? 1 : 2;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / stepLen));
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    pts.push(path[path.length - 1]);
    const verts = [], indices = [], uvs = [];
    let running = 0;
    // Hill roads get a 5-column cross-section, every vertex draped on the
    // terrain mesh: a single ruled strip lets diagonal mesh triangles bulge
    // through at crests/bends (green poke-through); per-vertex draping with
    // centre rows keeps the pavement glued to the visible surface.
    // Causeway-textured connector roads (harbor bridge and the Playback FM
    // garage road) hug the terrain mesh at the shared waterfront junction.
    // Keeping them as plain two-column ribbons pinned to the mesh height
    // avoids each width picking a different level-across maximum and opening
    // a stepped seam where the two road caps meet.
    const flatRibbon = !!road.causewayTex;
    const cols = flatRibbon ? [1, 0.5, 0, -0.5, -1]
      : (road._hillExpansion ? [1, 0.8, 0.6, 0.4, 0.2, 0, -0.2, -0.4, -0.6, -0.8, -1] : [1, -1]);
    // Expanded-section roads are level across: the whole cross-section
    // takes the centreline grade (the terrain is carved to match), so the
    // carriageway never tilts sideways on a hill slope.
    const levelAcross = !!road._levelAcross && !flatRibbon;
    const baseAt = function (x, z) {
      let base = CC.roadSurfaceHeightAt
        ? CC.roadSurfaceHeightAt(x, z, road)
        : (CC.groundHeightAt ? CC.groundHeightAt(x, z) : CC.heightAt(x, z)) +
          CC.bridgeLiftAt(x, z, CC.groundHeightAt ? CC.groundHeightAt(x, z) : 0);
      if (CC.meshGroundHeightAt && !(CC.inUnderpassZone && CC.inUnderpassZone(x, z))) {
        const mg = CC.meshGroundHeightAt(x, z);
        if (mg != null) base = mg + (CC.bridgeLiftAt ? CC.bridgeLiftAt(x, z, mg) : 0);
      }
      return base;
    };
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      let dx = next[0] - prev[0], dz = next[1] - prev[1];
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      const nx = dz, nz = -dx;
      if (i > 0) running += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      // Level across: take the highest terrain sample across the pavement so
      // the flat ribbon always sits above the (5 m-meshed) ground and the
      // pavement never fragments against the hillside.
      const rowBase = levelAcross ? (function () {
        const lvlHalf = (road.width || 10) * 0.5 + 0.9;
        let m = baseAt(p[0], p[1]);
        for (let q = 0; q < 6; q++) {
          const ofs = [-1, -0.6, -0.25, 0.25, 0.6, 1][q] * lvlHalf;
          const h = baseAt(p[0] + nx * ofs, p[1] + nz * ofs);
          if (h > m) m = h;
        }
        return m + lift;
      })() : 0;
      for (let c = 0; c < cols.length; c++) {
        const frac = cols[c];
        const vx = p[0] + nx * halfWidth * frac;
        const vz = p[1] + nz * halfWidth * frac;
        verts.push(vx, levelAcross ? rowBase : baseAt(vx, vz) + lift, vz);
        uvs.push((1 - frac) / 2, running / 8);
      }
      if (i < pts.length - 1) {
        const a = i * cols.length;
        for (let c = 0; c < cols.length - 1; c++) {
          indices.push(a + c, a + c + 1, a + cols.length + c,
            a + c + 1, a + cols.length + c + 1, a + cols.length + c);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Continuous guardrails along both edges of paved/gravel roads (outer
  // edge through curves, both edges on straights), broken only where other
  // roads join. One instanced post mesh + one instanced rail mesh total.
  function buildGuardrails(scene) {
    const segs = CC.roadSegments || [];
    if (!segs.length) return;
    const nearOtherRoad = function (x, z, ownIndex) {
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (s.roadIndex === ownIndex) continue;
        const lim = s.width * 0.5 + 4.5;
        if (x < Math.min(s.ax, s.bx) - lim || x > Math.max(s.ax, s.bx) + lim ||
            z < Math.min(s.az, s.bz) - lim || z > Math.max(s.az, s.bz) + lim) continue;
        const dx = s.bx - s.ax, dz = s.bz - s.az;
        const l2 = dx * dx + dz * dz || 1e-6;
        let t = ((x - s.ax) * dx + (z - s.az) * dz) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = s.ax + dx * t, pz = s.az + dz * t;
        if ((x - px) * (x - px) + (z - pz) * (z - pz) < lim * lim) return true;
      }
      return false;
    };
    const edgeY = function (x, z, road) {
      const analytic = CC.roadSurfaceHeightAt ? CC.roadSurfaceHeightAt(x, z, road) : CC.heightAt(x, z);
      return CC.roadMeshGround ? CC.roadMeshGround(x, z, analytic, road.type || 'paved') : analytic;
    };
    const posts = [], rails = [];
    const smp = {};
    CC.roadDefs.forEach(function (road) {
      if (road.type === 'boardwalk' || road.type === 'dirt' || road.dirt) return;
      // Guardrails only where they are asked for: roads through the hills
      // of the north/east expansions (outside ASSET_WORLD with real relief).
      if (!road._hillExpansion) return;
      // Bridge roads carry their own span rails; verge posts beside a high
      // deck would float over the water.
      if (road.noGuardrails) return;
      // Follow the same filleted contour as the pavement ribbon so the rail
      // sweeps around bends instead of folding back on itself at corners.
      const path = roadFilletPath(road);
      const step = 4;
      const gpts = [];
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i], b = path[i + 1];
        const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const n = Math.max(1, Math.round(segLen / step));
        for (let k = 0; k < n; k++) {
          const t = k / n;
          gpts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      gpts.push(path[path.length - 1]);
      const grad = gpts.map(function (pt, i) {
        const a = gpts[Math.max(0, i - 1)], b = gpts[Math.min(gpts.length - 1, i + 1)];
        const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
        return [dx / l, dz / l];
      });
      // Expanded hill roads render their pavement out to +0.9 m beyond the
      // nominal width. Keep the guardrail right on that edge (no gap for a
      // wheel or a walker to slip through).
      const railEdge = road.width * 0.5 + 0.9 + 0.04;
      for (const side of [-1, 1]) {
        let prev = null;
        for (let i = 0; i < gpts.length; i++) {
          const p = gpts[i], tg = grad[i];
          const nx = tg[1] * side, nz = -tg[0] * side;
          const ex = p[0] + nx * railEdge;
          const ez = p[1] + nz * railEdge;
          // Cut the guardrail where the oil refinery service road branches
          // off the map road and along the refinery access corridor. The
          // refinery road defs are registered later, so nearOtherRoad() alone
          // cannot see this connection yet.
          if (nearOtherRoad(ex, ez, road._index) ||
              (CC.isOilRefineryClearZone && CC.isOilRefineryClearZone(ex, ez, 0.9))) {
            prev = null;
            continue;
          }
          const post = { x: ex, y: edgeY(ex, ez, road), z: ez };
          posts.push(post);
          if (prev) rails.push({ a: prev, b: post });
          prev = post;
        }
      }
    });
    if (!posts.length) return;
    const postGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.85, 6);
    postGeo.translate(0, 0.42, 0);
    const postMesh = new THREE.InstancedMesh(postGeo, getMat('guardrailPost', 0x6d757c), posts.length);
    const dummy = new THREE.Object3D();
    posts.forEach(function (p, i) {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postMesh.setMatrixAt(i, dummy.matrix);
    });
    postMesh.instanceMatrix.needsUpdate = true;
    postMesh.castShadow = false;
    postMesh.receiveShadow = true;
    postMesh.frustumCulled = false;
    scene.add(postMesh);

    const railGeo = new THREE.BoxGeometry(1, 0.16, 0.07);
    const railMesh = new THREE.InstancedMesh(railGeo, getMat('guardrailSteel', 0xa7b0b6), rails.length);
    const xAxis = new THREE.Vector3(1, 0, 0);
    const dirV = new THREE.Vector3();
    // Continuous collision along every rendered guardrail run. Spacing is
    // tight enough that cars and pedestrians cannot thread between circles.
    let obsCount = 0;
    rails.forEach(function (r, i) {
      const top = 0.62;
      const ax = r.a.x, ay = r.a.y + top, az = r.a.z;
      const bx = r.b.x, by = r.b.y + top, bz = r.b.z;
      dirV.set(bx - ax, by - ay, bz - az);
      const len = dirV.length() || 1;
      dummy.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
      dummy.quaternion.setFromUnitVectors(xAxis, dirV.normalize());
      dummy.scale.set(len, 1, 1);
      dummy.updateMatrix();
      railMesh.setMatrixAt(i, dummy.matrix);
      const dxr = r.b.x - r.a.x, dzr = r.b.z - r.a.z;
      const segLen = Math.hypot(dxr, dzr) || 1;
      const n = Math.max(1, Math.ceil(segLen / 1.4));
      for (let k = 0; k <= n; k++) {
        if (k === 0 && i > 0) {
          const pa = rails[i - 1].b;
          if (Math.abs(pa.x - r.a.x) < 0.01 && Math.abs(pa.z - r.a.z) < 0.01) continue;
        }
        const t = k / n;
        CC.World.obstacles.push({
          x: r.a.x + dxr * t, z: r.a.z + dzr * t,
          y: r.a.y + (r.b.y - r.a.y) * t,
          r: 0.5, type: 'guardrail'
        });
        obsCount++;
      }
    });
    World.guardrailObstacles = obsCount;
    railMesh.instanceMatrix.needsUpdate = true;
    railMesh.castShadow = false;
    railMesh.receiveShadow = true;
    railMesh.frustumCulled = false;
    scene.add(railMesh);
    World.guardrailPosts = posts.length;
  }

  // Continuous twin-beam guardrails along both sides of the northern River
  // Port Road, from just beyond the Park Loop B crosswalks north to the port
  // security gate / guardhouse. The rail height follows the pavement contour
  // (including the ground-level pass under Main Street Bridge).
  function buildRiverPortGuardrails(scene) {
    const road = (CC.roadDefs || []).find(function (r) { return r && r.name === 'River Port Road'; });
    if (!road || !road.points || road.points.length < 2) return;
    const path = roadFilletPath(road);
    if (!path || path.length < 2) return;
    const gpts = [];
    const step = 2.4;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.round(segLen / step));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        gpts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    gpts.push(path[path.length - 1]);
    const grad = gpts.map(function (pt, i) {
      const a = gpts[Math.max(0, i - 1)], b = gpts[Math.min(gpts.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      return [dx / l, dz / l];
    });
    const edgeY = function (x, z) {
      const analytic = CC.roadSurfaceHeightAt ? CC.roadSurfaceHeightAt(x, z, road)
        : (CC.groundHeightAt ? CC.groundHeightAt(x, z) : CC.heightAt(x, z));
      if (CC.meshGroundHeightAt && !(CC.inUnderpassZone && CC.inUnderpassZone(x, z))) {
        const mg = CC.meshGroundHeightAt(x, z);
        if (mg != null) return mg + (CC.bridgeLiftAt ? CC.bridgeLiftAt(x, z, mg) : 0);
      }
      return analytic;
    };
    const railEdge = road.width * 0.5 + 0.38;
    const posts = [], rails = [];
    for (const side of [-1, 1]) {
      let prev = null;
      for (let i = 0; i < gpts.length; i++) {
        const p = gpts[i];
        if (p[1] > 9.5 || p[1] < -169.05) { prev = null; continue; }
        // Leave a pedestrian opening through both guardrails under the Main
        // Street Bridge so walkers can pass beneath the span along the bank
        // path and cross between the road shoulder and river side.
        if (CC.UNDERPASS && CC.UNDERPASS.halfLength > 0 &&
            Math.abs(p[1] - CC.UNDERPASS.z) <= CC.UNDERPASS.halfLength + 0.8) {
          prev = null;
          continue;
        }
        const tg = grad[i];
        const nx = tg[1] * side, nz = -tg[0] * side;
        const ex = p[0] + nx * railEdge, ez = p[1] + nz * railEdge;
        const post = { x: ex, y: edgeY(ex, ez), z: ez };
        posts.push(post);
        if (prev) rails.push({ a: prev, b: post });
        prev = post;
      }
    }
    if (!posts.length) return;
    const postGeo = new THREE.CylinderGeometry(0.09, 0.115, 1.18, 6);
    postGeo.translate(0, 0.59, 0);
    const postMesh = new THREE.InstancedMesh(postGeo, getMat('guardrailPost', 0x6d757c), posts.length);
    const dummy = new THREE.Object3D();
    posts.forEach(function (p, i) {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postMesh.setMatrixAt(i, dummy.matrix);
    });
    postMesh.instanceMatrix.needsUpdate = true;
    postMesh.castShadow = false;
    postMesh.receiveShadow = true;
    postMesh.frustumCulled = false;
    scene.add(postMesh);

    const railGeo = new THREE.BoxGeometry(1, 0.15, 0.075);
    const railLevels = [0.62, 1.04];
    const railMesh = new THREE.InstancedMesh(railGeo, getMat('guardrailSteel', 0xa7b0b6), rails.length * railLevels.length);
    const xAxis = new THREE.Vector3(1, 0, 0);
    const dirV = new THREE.Vector3();
    let instIdx = 0;
    rails.forEach(function (r) {
      railLevels.forEach(function (level) {
        const ax = r.a.x, ay = r.a.y + level, az = r.a.z;
        const bx = r.b.x, by = r.b.y + level, bz = r.b.z;
        dirV.set(bx - ax, by - ay, bz - az);
        const len = dirV.length() || 1;
        dummy.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
        dummy.quaternion.setFromUnitVectors(xAxis, dirV.normalize());
        dummy.scale.set(len, 1, 1);
        dummy.updateMatrix();
        railMesh.setMatrixAt(instIdx++, dummy.matrix);
      });
      const dxr = r.b.x - r.a.x, dzr = r.b.z - r.a.z;
      const segLen = Math.hypot(dxr, dzr) || 1;
      const n = Math.max(1, Math.ceil(segLen / 1.35));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        CC.World.obstacles.push({
          x: r.a.x + dxr * t, z: r.a.z + dzr * t,
          y: r.a.y + (r.b.y - r.a.y) * t,
          r: 0.5, type: 'guardrail'
        });
      }
    });
    railMesh.instanceMatrix.needsUpdate = true;
    railMesh.castShadow = false;
    railMesh.receiveShadow = true;
    railMesh.frustumCulled = false;
    scene.add(railMesh);
    World.riverPortGuardrailPosts = posts.length;
    World.riverPortGuardrailRuns = rails.length;
  }

  function buildRoads(scene) {
    // The picture map has black asphalt roads with dark shoulders.
    const roadMat = World.imageMode ? asphaltMaterial() : getMat('road', C.COLORS.road);
    const gravelMat = getMat('gravel', C.COLORS.gravel);
    const boardMat = getMat('board', C.COLORS.boardwalk);
    const concrete = CC.TextureGenerator ? CC.TextureGenerator.concrete() : null;
    const shoulderMat = World.imageMode
      ? getMat('shoulderDark', 0x707376, { map: concrete })
      : getMat('shoulder', 0xa99a78, { map: concrete });
    // North-expansion roads flagged in the map patch wear the same surface
    // as the coastal causeway deck: gravel grain, packed tyre tracks and
    // solid yellow shoulder lines, no centreline paint.
    let causewayMat = null;
    if (CC.causewayRoadTexture) {
      causewayMat = getMat('causewayRoadTex', 0xffffff, {
        map: CC.causewayRoadTexture(), side: THREE.DoubleSide
      });
      causewayMat.polygonOffset = true;
      causewayMat.polygonOffsetFactor = -2;
      causewayMat.polygonOffsetUnits = -2;
    }
    // Causeway-textured roads carry a gravel skirt instead of the dark
    // asphalt shoulder strip.
    let causewaySkirtMat = null;
    if (CC.causewaySkirtTexture) {
      causewaySkirtMat = getMat('causewaySkirt', 0xffffff, {
        map: CC.causewaySkirtTexture(), side: THREE.DoubleSide
      });
    }

    const playbackRoadSurfaces = {};
    CC.roadDefs.forEach(function (road) {
      if (road.type === 'boardwalk') {
        // Plank deck.
        const deck = new THREE.Mesh(ribbonGeometry(road, road.width * 0.5, 1.15), boardMat);
        deck.receiveShadow = true; deck.castShadow = true;
        scene.add(deck);
        const plankGeo = new THREE.BoxGeometry(road.width * 0.96, 0.06, 0.22);
        const plankMat = getMat('plankLine', 0x6f4f31);
        const count = Math.floor(road._length / 1.3);
        const inst = new THREE.InstancedMesh(plankGeo, plankMat, count);
        const dummy = new THREE.Object3D();
        for (let i = 0; i < count; i++) {
          const s = i * 1.3 + 0.6;
          const p = CC.sampleRoad(road, s);
          dummy.position.set(p.x, CC.heightAt(p.x, p.z) + 1.2, p.z);
          dummy.rotation.set(0, Math.atan2(p.dx, p.dz), 0);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.castShadow = false; inst.receiveShadow = true;
        scene.add(inst);
        return;
      }
      // Raised user causeways (detected in NE.prepare) get their own deck
      // ribbon from CoastalRoad.js, centred on this same polyline. Drawing
      // the normal shoulder/surface here too would double the road.
      const cwDefs = CC.NortheastExpansion && CC.NortheastExpansion.userCauseways;
      if (cwDefs && cwDefs.some(function (c) { return c.def === road; })) return;
      // Span-lifted bridge roads (the harbor bridge) draw only their
      // surface ribbon: the concrete deck below is the shoulder, and a
      // ground-draped shoulder strip would curtain down to the seabed.
      const spanLifted = (CC.bridgeSegments || []).some(function (s) {
        return (CC.roadDefs || [])[s.roadIndex] === road;
      });
      const isGravel = road.type === 'gravel';
      const isDirt = road.type === 'dirt' || road.dirt;
      // Hill road in the expansions? (shared with guardrails below)
      {
        let inExp = false, hMin = Infinity, hMax = -Infinity;
        const smp = {};
        for (let s2 = 0; s2 <= road._length; s2 += 12) {
          const pp = CC.sampleRoad(road, s2, smp);
          if (pp.z < -360 || pp.x > 430) inExp = true;
          const hh = CC.heightAt(pp.x, pp.z);
          if (hh < hMin) hMin = hh;
          if (hh > hMax) hMax = hh;
        }
        road._hillExpansion = !!(inExp && hMax - hMin >= 4);
        // Expanded-section roads run level across (terrain carved to the
        // centreline grade); the ribbon uses the centreline height for the
        // whole cross-section.
        road._levelAcross = inExp;
      }
      if (!spanLifted) {
        const shoulderUse = road.gravelTex ? islandGravelShoulderMaterial()
          : (causewaySkirtMat && road.causewayTex ? causewaySkirtMat : shoulderMat);
        const shoulder = new THREE.Mesh(ribbonGeometry(road, road.width * 0.5 + 1.8, 0.05), shoulderUse);
        shoulder.receiveShadow = true;
        shoulder.name = 'road-shoulder:' + road.name;
        scene.add(shoulder);
      }
      const surfaceMat = isDirt ? dirtRoadMaterial()
        : (road.gravelTex ? islandGravelMaterial()
          : (causewayMat && road.causewayTex ? causewayMat
            : (isGravel ? gravelMat : roadMat)));
      // On hill roads the pavement runs almost to the guardrail line
      // (rails sit at +1.1 m), leaving only a sliver of shoulder.
      const surfHalf = road.width * 0.5 + (road._hillExpansion ? 0.9 : 0);
      const surface = new THREE.Mesh(
        ribbonGeometry(road, surfHalf, 0.11),
        surfaceMat
      );
      surface.receiveShadow = true;
      surface.name = 'road-surface:' + road.name;
      scene.add(surface);
      if (road.name === 'HARBOR BRIDGE ROAD' || road.name === 'PLAYBACK FM GARAGE ROAD') {
        playbackRoadSurfaces[road.name] = surface;
      }
    });

    // Playback FM harbor bridge junction fill.
    // The bridge road and the garage road both start at (188,-648) at an acute
    // angle; their two ribbon start-caps leave an uncovered ocean-side wedge
    // between their edges. Fill it with matching causeway asphalt, carry the
    // yellow shoulder line continuously around the ocean edge, and register a
    // persistent sloped surface provider so it is solid on foot and in cars.
    (function buildPlaybackBridgeJunctionFill() {
      const bridge = (CC.roadDefs || []).find(function (r) { return r.name === 'HARBOR BRIDGE ROAD'; });
      const garage = (CC.roadDefs || []).find(function (r) { return r.name === 'PLAYBACK FM GARAGE ROAD'; });
      if (!bridge || !garage || bridge.points.length < 2 || garage.points.length < 2) return;
      const A = { x: bridge.points[0][0], z: bridge.points[0][1] };
      function tangent(road) {
        const p0 = road.points[0], p1 = road.points[1];
        const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
        const l = Math.hypot(dx, dz) || 1;
        return { x: dx / l, z: dz / l };
      }
      function normal(t) { return { x: -t.z, z: t.x }; }
      const tb = tangent(bridge), tg = tangent(garage);
      const nb = normal(tb), ng = normal(tg);
      // The two roads leave the shared node in a narrow V. Their start caps
      // meet at A, leaving the outer (ocean-side) wedge between the two
      // seaward shoulders uncovered. Find that seaward side from the V's
      // outer bisector and use the matching edge corner on each road.
      let ox = -(tb.x + tg.x), oz = -(tb.z + tg.z);
      const ol = Math.hypot(ox, oz);
      if (ol < 1e-4) { ox = 0; oz = -1; } else { ox /= ol; oz /= ol; }
      function seawardCorner(n, half) {
        const s = (n.x * ox + n.z * oz) >= 0 ? 1 : -1;
        return { n: { x: n.x * s, z: n.z * s }, p: { x: A.x + n.x * s * half, z: A.z + n.z * s * half } };
      }
      const hb = bridge.width * 0.5, hg = garage.width * 0.5;
      const cb = seawardCorner(nb, hb);
      const cg = seawardCorner(ng, hg);
      const B = cb.p, C = cg.p;
      const originals = [A, B, C];
      const cx = (A.x + B.x + C.x) / 3, cz = (A.z + B.z + C.z) / 3;
      const roadMeshes = [];
      if (playbackRoadSurfaces['HARBOR BRIDGE ROAD']) roadMeshes.push(playbackRoadSurfaces['HARBOR BRIDGE ROAD']);
      if (playbackRoadSurfaces['PLAYBACK FM GARAGE ROAD']) roadMeshes.push(playbackRoadSurfaces['PLAYBACK FM GARAGE ROAD']);
      const raycaster = new THREE.Raycaster();
      const down = new THREE.Vector3(0, -1, 0);
      function surfaceHeightNear(x, z) {
        let top = -Infinity;
        if (roadMeshes.length) {
          const offs = [0, 0.18, -0.18];
          for (let i = 0; i < offs.length; i++) {
            for (let j = 0; j < offs.length; j++) {
              raycaster.set(new THREE.Vector3(x + offs[i], 120, z + offs[j]), down);
              const hits = raycaster.intersectObjects(roadMeshes, false);
              if (hits.length && hits[0].point.y > top) top = hits[0].point.y;
            }
          }
        }
        if (isFinite(top)) return top;
        let base = CC.roadSurfaceHeightAt ? CC.roadSurfaceHeightAt(x, z)
          : (CC.heightAt ? CC.heightAt(x, z) : 0);
        if (CC.meshGroundHeightAt) {
          const mg = CC.meshGroundHeightAt(x, z);
          if (mg != null) base = mg + (CC.bridgeLiftAt ? CC.bridgeLiftAt(x, z, mg) : 0);
        }
        return base + 0.11;
      }
      const heights = [];
      for (let i = 0; i < 3; i++) {
        const p = originals[i];
        const analytic = CC.roadSurfaceHeightAt ? CC.roadSurfaceHeightAt(p.x, p.z)
          : (CC.heightAt ? CC.heightAt(p.x, p.z) : 0);
        const base = CC.roadMeshGround ? CC.roadMeshGround(p.x, p.z, analytic, 'paved') : analytic;
        heights.push(base + 0.02);
      }
      const yVerts = [heights[0], heights[1], heights[2]];
      // Planar UVs kept inside the centre band of the causeway texture so
      // the shared texture's baked yellow shoulder lines never appear as
      // stray interior stripes on the wedge.
      let chx = C.x - B.x, chz = C.z - B.z;
      const chl = Math.hypot(chx, chz) || 1;
      chx /= chl; chz /= chl;
      const px = -chz, pz = chx;
      const posArr = [], uvArr = [];
      for (let i = 0; i < 3; i++) {
        const p = originals[i];
        posArr.push(p.x, yVerts[i], p.z);
        const lat = (p.x - A.x) * px + (p.z - A.z) * pz;
        const along = (p.x - A.x) * chx + (p.z - A.z) * chz;
        // Stay in the plain centre band (u 0.4..0.6) between the texture's
        // two dark tyre-track strips so the wedge reads as clean gravel.
        uvArr.push(0.5 + Math.max(-0.1, Math.min(0.1, lat / 24)), 0.25 + along / 10);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
      geo.setIndex([0, 1, 2]);
      geo.computeVertexNormals();
      const fillMat = causewayMat || getMat('playbackJunctionFill', 0x857a68, { side: THREE.DoubleSide });
      const fill = new THREE.Mesh(geo, fillMat);
      fill.name = 'PlaybackFM_JunctionFill';
      fill.receiveShadow = false;
      fill.userData.paved = true;
      fill.userData.dynamic = true;
      scene.add(fill);

      // Sloped height provider matching the visible fill triangle (barycentric).
      const x0 = A.x, z0 = A.z, x1 = B.x, z1 = B.z, x2 = C.x, z2 = C.z;
      const den = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2) || 1;
      function fillHeight(x, z) {
        const w0 = ((z1 - z2) * (x - x2) + (x2 - x1) * (z - z2)) / den;
        const w1 = ((z2 - z0) * (x - x2) + (x0 - x2) * (z - z2)) / den;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) return null;
        return w0 * yVerts[0] + w1 * yVerts[1] + w2 * yVerts[2];
      }
      CC.registerSurfaceProvider(fillHeight, true);

      // Continuous yellow shoulder line around the outer corner. The baked
      // causeway edge lines sit 24.5/256 of the width in from each road edge;
      // match that inset and stripe width so both ribbons flow into it.
      const INSET = 1 - 2 * (24.5 / 256);
      const BL = { x: A.x + cb.n.x * (hb * INSET), z: A.z + cb.n.z * (hb * INSET) };
      const CL = { x: A.x + cg.n.x * (hg * INSET), z: A.z + cg.n.z * (hg * INSET) };
      const mid = { x: (BL.x + CL.x) * 0.5 + ox * 0.9, z: (BL.z + CL.z) * 0.5 + oz * 0.9 };
      const curve = [];
      const STEPS = 10;
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS, u = 1 - t;
        curve.push({
          x: u * u * BL.x + 2 * u * t * mid.x + t * t * CL.x,
          z: u * u * BL.z + 2 * u * t * mid.z + t * t * CL.z,
          hw: (bridge.width * (1 - t) + garage.width * t) * (9 / 512)
        });
      }
      const stripeMat = getMat('causewayEdgeLine', 0xd8a838, { side: THREE.DoubleSide });
      const linePos = [], lineIdx = [];
      for (let i = 0; i < curve.length; i++) {
        const a = curve[Math.max(0, i - 1)], b = curve[Math.min(curve.length - 1, i + 1)];
        const tdx = b.x - a.x, tdz = b.z - a.z, tl = Math.hypot(tdx, tdz) || 1;
        const nx = tdz / tl, nz = -tdx / tl;
        for (let s = -1; s <= 1; s += 2) {
          const sx = curve[i].x + nx * curve[i].hw * s, sz = curve[i].z + nz * curve[i].hw * s;
          const fy = fillHeight(sx, sz);
          const sy = (fy != null ? fy : surfaceHeightNear(sx, sz)) + 0.035;
          linePos.push(sx, sy, sz);
        }
        if (i > 0) {
          const base = (i - 1) * 2;
          lineIdx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
        }
      }
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
      lineGeo.setIndex(lineIdx);
      lineGeo.computeVertexNormals();
      const stripe = new THREE.Mesh(lineGeo, stripeMat);
      stripe.name = 'PlaybackFM_JunctionEdgeLine';
      stripe.userData.dynamic = true;
      scene.add(stripe);
    })();

    // Harbor Bridge / NC 12 junction fill. The bridge deck ends at (398,-551)
    // while NC 12 leaves the same node at an angle; the two causeway ribbons
    // leave an uncovered wedge on the south side between their end caps. Fill
    // it with matching causeway gravel, carry the yellow shoulder line around
    // the corner, and keep the wedge solid for walking/driving.
    (function buildHarborBridgeNC12JunctionFill() {
      const bridge = (CC.roadDefs || []).find(function (r) { return r.name === 'HARBOR BRIDGE ROAD'; });
      const nc = (CC.roadDefs || []).find(function (r) { return r.name === 'NC 12'; });
      if (!bridge || !nc || bridge.points.length < 2 || nc.points.length < 2) return;
      const bLast = bridge.points[bridge.points.length - 1];
      const nFirst = nc.points[0];
      if (Math.hypot(bLast[0] - nFirst[0], bLast[1] - nFirst[1]) > 3) return;
      const A = { x: nFirst[0], z: nFirst[1] };
      const bp = bridge.points[bridge.points.length - 2];
      let ubx = A.x - bp[0], ubz = A.z - bp[1];
      const ubl = Math.hypot(ubx, ubz) || 1; ubx /= ubl; ubz /= ubl;
      const np = nc.points[1];
      let ugx = np[0] - A.x, ugz = np[1] - A.z;
      const ugl = Math.hypot(ugx, ugz) || 1; ugx /= ugl; ugz /= ugl;
      // Outward normals on the wedge (south) side of both shared end caps.
      const nbx = -ubz, nbz = ubx;
      const ngx = -ugz, ngz = ugx;
      const hb = bridge.width * 0.5 + (bridge._hillExpansion ? 0.9 : 0);
      const hg = nc.width * 0.5;
      const B = { x: A.x + nbx * hb, z: A.z + nbz * hb };
      const C = { x: A.x + ngx * hg, z: A.z + ngz * hg };
      function roadTopY(x, z) {
        const analytic = CC.roadSurfaceHeightAt ? CC.roadSurfaceHeightAt(x, z)
          : (CC.heightAt ? CC.heightAt(x, z) : 0);
        const base = CC.roadMeshGround ? CC.roadMeshGround(x, z, analytic, 'paved') : analytic;
        return base + 0.02;
      }
      const yVerts = [roadTopY(A.x, A.z), roadTopY(B.x, B.z), roadTopY(C.x, C.z)];
      let chx = C.x - B.x, chz = C.z - B.z;
      const chl = Math.hypot(chx, chz) || 1; chx /= chl; chz /= chl;
      const px = -chz, pz = chx;
      const posArr = [], uvArr = [];
      const pts3 = [A, B, C];
      for (let i = 0; i < 3; i++) {
        const p = pts3[i];
        posArr.push(p.x, yVerts[i], p.z);
        const lat = (p.x - A.x) * px + (p.z - A.z) * pz;
        const along = (p.x - A.x) * chx + (p.z - A.z) * chz;
        uvArr.push(0.5 + Math.max(-0.1, Math.min(0.1, lat / 24)), 0.25 + along / 10);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
      geo.setIndex([0, 1, 2]);
      geo.computeVertexNormals();
      const fillMat = causewayMat || getMat('harborNC12JunctionFill', 0x857a68, { side: THREE.DoubleSide });
      const fill = new THREE.Mesh(geo, fillMat);
      fill.name = 'HarborBridgeNC12_JunctionFill';
      fill.receiveShadow = false;
      fill.userData.paved = true;
      fill.userData.dynamic = true;
      scene.add(fill);
      const x0 = A.x, z0 = A.z, x1 = B.x, z1 = B.z, x2 = C.x, z2 = C.z;
      const den = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2) || 1;
      function fillHeight(x, z) {
        const w0 = ((z1 - z2) * (x - x2) + (x2 - x1) * (z - z2)) / den;
        const w1 = ((z2 - z0) * (x - x2) + (x0 - x2) * (z - z2)) / den;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) return null;
        return w0 * yVerts[0] + w1 * yVerts[1] + w2 * yVerts[2];
      }
      CC.registerSurfaceProvider(fillHeight, true);
      const INSET = 1 - 2 * (24.5 / 256);
      const BL = { x: A.x + nbx * (hb * INSET), z: A.z + nbz * (hb * INSET) };
      const CL = { x: A.x + ngx * (hg * INSET), z: A.z + ngz * (hg * INSET) };
      let ox = nbx + ngx, oz = nbz + ngz;
      const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
      const mid = { x: (BL.x + CL.x) * 0.5 + ox * 0.85, z: (BL.z + CL.z) * 0.5 + oz * 0.85 };
      const curve = [];
      const STEPS = 10;
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS, u = 1 - t;
        curve.push({
          x: u * u * BL.x + 2 * u * t * mid.x + t * t * CL.x,
          z: u * u * BL.z + 2 * u * t * mid.z + t * t * CL.z,
          hw: (bridge.width * (1 - t) + nc.width * t) * (9 / 512)
        });
      }
      const lineMat = getMat('causewayEdgeLineHarborNC12', 0xd8a838, { side: THREE.DoubleSide });
      const linePos = [], lineIdx = [];
      for (let i = 0; i < curve.length; i++) {
        const a = curve[Math.max(0, i - 1)], b = curve[Math.min(curve.length - 1, i + 1)];
        const tdx = b.x - a.x, tdz = b.z - a.z, tl = Math.hypot(tdx, tdz) || 1;
        const lnx = tdz / tl, lnz = -tdx / tl;
        for (let s = -1; s <= 1; s += 2) {
          const sx = curve[i].x + lnx * curve[i].hw * s, sz = curve[i].z + lnz * curve[i].hw * s;
          const fy = fillHeight(sx, sz);
          const sy = (fy != null ? fy : roadTopY(sx, sz)) + 0.035;
          linePos.push(sx, sy, sz);
        }
        if (i > 0) {
          const base = (i - 1) * 2;
          lineIdx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
        }
      }
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
      lineGeo.setIndex(lineIdx);
      lineGeo.computeVertexNormals();
      const stripe = new THREE.Mesh(lineGeo, lineMat);
      stripe.name = 'HarborBridgeNC12_JunctionEdgeLine';
      stripe.userData.dynamic = true;
      scene.add(stripe);
    })();
    buildGuardrails(scene);
    buildRiverPortGuardrails(scene);

    // Dashed center lines for paved roads, batched into one InstancedMesh.
    // The picture map already draws its own road markings, so skip these.
    if (World.imageMode) return;
    const dashGeo = new THREE.BoxGeometry(0.22, 0.03, 3.6);
    const dashMat = getMat('dash', C.COLORS.roadEdge);
    const transforms = [];
    CC.roadDefs.forEach(function (road) {
      if (road.type !== 'paved' || road.causewayTex) return;
      const cwDash = CC.NortheastExpansion && CC.NortheastExpansion.userCauseways;
      if (cwDash && cwDash.some(function (c) { return c.def === road; })) return; // causeway deck has painted markings
      for (let s = 6; s < road._length - 4; s += 9) {
        const p = CC.sampleRoad(road, s);
        transforms.push({ x: p.x, z: p.z, r: Math.atan2(p.dx, p.dz), road: road });
      }
    });
    const inst = new THREE.InstancedMesh(dashGeo, dashMat, transforms.length);
    const d = new THREE.Object3D();
    transforms.forEach(function (t, i) {
      const base = CC.roadSurfaceHeightAt
        ? CC.roadSurfaceHeightAt(t.x, t.z, t.road) : CC.heightAt(t.x, t.z);
      d.position.set(t.x, base + 0.14, t.z);
      d.rotation.set(0, t.r, 0);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    });
    scene.add(inst);
  }

  /* ---------- vegetation ---------- */
  function makePalm() {
    const g = new THREE.Group();
    const trunkMat = getMat('trunk', C.COLORS.trunk);
    const leafMat = getMat('palm', C.COLORS.palm);
    const h = U.randRange(rng, 5, 9);
    const segs = 5;
    for (let i = 0; i < segs; i++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.22 - i * 0.02, 0.28 - i * 0.02, h / segs, 6), trunkMat);
      seg.position.set(Math.sin(i * 0.4) * 0.18, (i + 0.5) * h / segs, Math.cos(i * 0.3) * 0.1);
      seg.rotation.z = -0.06 + Math.sin(i) * 0.04;
      seg.castShadow = true;
      g.add(seg);
    }
    const crownX = Math.sin(segs * 0.4) * 0.18;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + rng() * 0.3;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.62, 3.8, 4), leafMat);
      frond.position.set(crownX + Math.cos(a) * 1.5, h + 0.35 - Math.abs(Math.sin(a)) * 0.2, Math.sin(a) * 1.5);
      frond.rotation.set(Math.PI / 2 - 0.35, 0, -a + Math.PI / 2);
      frond.scale.set(1, 1, 0.22);
      frond.castShadow = true;
      g.add(frond);
    }
    return g;
  }
  function makePine() {
    const g = new THREE.Group();
    const trunkMat = getMat('trunk', C.COLORS.trunk);
    const leafMat = getMat('pine', C.COLORS.pine);
    const h = U.randRange(rng, 4, 7);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, h * 0.5, 5), trunkMat);
    trunk.position.y = h * 0.25; trunk.castShadow = true;
    g.add(trunk);
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.6 - i * 0.38, h * 0.52, 6), leafMat);
      cone.position.y = h * (0.42 + i * 0.23);
      cone.castShadow = true;
      g.add(cone);
    }
    return g;
  }
  function makeBroadleaf() {
    const g = new THREE.Group();
    const trunkMat = getMat('trunk', C.COLORS.trunk);
    const leafMat = getMat('broadleaf', 0x5d9a52);
    const h = U.randRange(rng, 4.5, 7.5);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, h * 0.55, 6), trunkMat);
    trunk.position.y = h * 0.275; trunk.castShadow = true;
    g.add(trunk);
    for (let i = 0; i < 3; i++) {
      const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(U.randRange(rng, 1.3, 2.1), 0), leafMat);
      blob.position.set(U.randRange(rng, -0.9, 0.9), h * 0.72 + U.randRange(rng, -0.3, 0.6), U.randRange(rng, -0.9, 0.9));
      blob.castShadow = true;
      g.add(blob);
    }
    return g;
  }
  function placeTree(scene, type, x, z) {

    const y = groundYAt(x, z);
    const rotation = rng() * Math.PI * 2;
    let s = U.randRange(rng, 0.8, 1.25);
    const useBakedVegetation = !(CC.perfQuality && CC.perfQuality < 0.75);
    const sk = useBakedVegetation && CC.ModelAdapter &&
      typeof CC.ModelAdapter.canInstance === 'function' ? CC.ModelAdapter : null;
    let queued = false;
    // Sketchfab PSX replacements for the main play-area trees and palms (oak,
    // pine and coastal coconut palm). They are flushed into InstancedMesh tiles
    // after world generation, so tree counts and collider radii stay intact.
    if (sk) {
      if (type === 'palm' && sk.canInstance('sk_palm_tree')) {
        s = U.randRange(rng, 0.84, 1.16);
        queued = sk.queueInstance('sk_palm_tree', { x: x, y: y, z: z, rotation: rotation, scale: s });
      } else if (type === 'broadleaf' && sk.canInstance('sk_oak_tree')) {
        s = U.randRange(rng, 0.78, 1.14);
        queued = sk.queueInstance('sk_oak_tree', { x: x, y: y, z: z, rotation: rotation, scale: s });
      } else if (type === 'pine' && sk.canInstance('sk_pine_tree')) {
        if (rng() < 0.06 && CC.AssetVegetation && CC.AssetVegetation.available !== false) {
          s = U.randRange(rng, 0.72, 1.12);
          CC.AssetVegetation.queue('deadTree', x, y, z, s, rotation);
          queued = true;
        } else {
          s = U.randRange(rng, 0.72, 1.12);
          queued = sk.queueInstance('sk_pine_tree', { x: x, y: y, z: z, rotation: rotation, scale: s });
        }
      }
    }
    if (!queued && type !== 'palm' && useBakedVegetation && CC.AssetVegetation &&
        CC.AssetVegetation.available !== false) {
      // Remaining CC0 nature models (birch, dead tree) keep backdrop variety.
      let model = 'pine';
      if (type === 'broadleaf') {
        model = rng() < 0.63 ? 'oak' : 'birch';
        s = U.randRange(rng, 1.0, 1.45);
      } else if (rng() < 0.06) {
        model = 'deadTree';
      } else {
        s = U.randRange(rng, 0.72, 1.12);
      }
      CC.AssetVegetation.queue(model, x, y, z, s, rotation);
    } else if (!queued) {
      const t = type === 'palm' ? makePalm() : type === 'broadleaf' ? makeBroadleaf() : makePine();
      t.position.set(x, y, z);
      t.rotation.y = rotation;
      t.scale.setScalar(s);
      t.name = 'sceneryTree';
      t.userData.sceneryTree = true;
      t.userData.treeX = x;
      t.userData.treeZ = z;
      t.userData.treeType = type;
      scene.add(t);
    }
    World.obstacles.push({ x, z, r: (type === 'palm' ? 0.7 : 1.0) * s, type: 'tree' });
  }

  /* ---------- mobile homes ---------- */
  const pastels = [0xe9d7bd, 0xbcd9d0, 0xe7c5b5, 0xd7d3b0, 0xc6d3e5, 0xe6d3a6, 0xd9c4dc, 0xcfe0c0];
  const roofColors = [0x9aa3a6, 0xb7aaa0, 0x8e9aa0, 0xa8a08f];

  function makeMobileHome(doubleWide) {
    const g = new THREE.Group();
    const P = CC.PSXBuildings || null;
    const w = doubleWide ? 7.4 : 4.3;
    const l = doubleWide ? 15 : 13.5;
    const bodyColor = U.pick(rng, pastels);
    const roofColor = U.pick(rng, roofColors);

    const skirting = box(w + 0.25, 0.85, l + 0.25,
      P ? P.wallMaterial('cinder', 0x8d8c85) : getMat('skirt', 0x8d8c83), 0, 0.42, 0);
    g.add(skirting);
    const body = box(w, 2.9, l,
      P ? P.wallMaterial('clapboard', bodyColor) : sidingMaterial(bodyColor), 0, 2.25, 0);
    g.add(body);

    const roofMat = P ? P.roofMaterial(doubleWide ? 'shingle' : 'tin', roofColor) : roofMaterial(roofColor);
    if (P) {
      const rise = doubleWide ? 0.95 : 0.8;
      P.addGableRoof(g, w, l, rise, roofMat, 0, 3.7, 0);
      P.addBox(g, P.trimMaterial(0x777f7f), 0.24, 0.12, l + 0.72, 0, 3.7 + rise + 0.02, 0);
    } else {
      for (const side of [-1, 1]) {
        const roof = box(w / 2 + 0.45, 0.18, l + 0.7, roofMat, side * w * 0.25, 3.78, 0);
        roof.rotation.z = side * -0.085;
        g.add(roof);
      }
      const ridge = box(0.35, 0.28, l + 0.7, roofMat, 0, 3.92, 0);
      g.add(ridge);
    }

    // Porch + steps at local +Z (front).
    const porch = box(w + 0.5, 0.22, 2.5, getMat('deck', 0xa67f55), 0, 0.78, l / 2 + 1.2);
    g.add(porch);
    for (const px of [-w * 0.35, w * 0.35]) {
      const post = box(0.14, 2.5, 0.14, getMat('post', 0xeee6d2), px, 2.02, l / 2 + 2.1);
      g.add(post);
    }
    const awning = box(w + 0.7, 0.14, 2.7, roofMat, 0, 3.32, l / 2 + 1.25);
    awning.rotation.x = -0.08;
    g.add(awning);
    g.add(box(2.2, 0.16, 0.75, getMat('step', 0x9c906f), w * 0.28, 0.35, l / 2 + 2.75));

    // Door, windows, AC.
    if (P) {
      g.add(box(1.3, 2.3, 0.08, P.trimMaterial(0xf0ead9), -w * 0.25, 1.85, l / 2 + 0.02));
      g.add(box(1.1, 2.1, 0.12, P.doorMaterial(0x6d8a86), -w * 0.25, 1.85, l / 2 + 0.07));
      P.addSconce(g, -w * 0.25 + 1.0, 2.6, l / 2 + 0.08, 0, 'warm');
      P.addWallPool(g, -w * 0.25 + 1.0, 2.5, l / 2 + 0.19, 2.3, 1.9, 0, 'warm');
      P.addGroundPool(g, -w * 0.25 + 1.0, 0.115, l / 2 + 1.45, 3.2, 2.1, 'warm');
      const variants = ['warm', 'warmDim', 'tv', 'fluor', 'warm'];
      const wseed = Math.abs(Math.round(bodyColor * 3 + (doubleWide ? 17 : 5)));
      const winCount = doubleWide ? 3 : 2;
      for (let i = 0; i < winCount; i++) {
        const wx = -w * 0.05 + i * (w / (winCount + 0.6));
        const variant = variants[(wseed + i * 2) % variants.length];
        P.addPane(g, variant, 1.35, 1.1, wx, 2.2, l / 2 + 0.08, 0);
        g.add(box(1.55, 0.12, 0.18, P.trimMaterial(0xf0ead9), wx, 2.8, l / 2 + 0.1));
        g.add(box(1.55, 0.12, 0.18, P.trimMaterial(0xf0ead9), wx, 1.62, l / 2 + 0.1));
        P.addWallShutters(g, wx, 2.2, l / 2 + 0.13, 0, 1.35, 1.1, 0x587a72);
      }
      for (const side of [-1, 1]) {
        const variant = variants[(wseed + (side > 0 ? 1 : 3)) % variants.length];
        P.addPane(g, variant, 1.5, 1.1, side * (w / 2 + 0.075), 2.2, -l * 0.18,
          side > 0 ? Math.PI / 2 : -Math.PI / 2);
        g.add(box(0.14, 0.12, 1.65, P.trimMaterial(0xf0ead9), side * (w / 2 + 0.1), 2.8, -l * 0.18));
        g.add(box(0.14, 0.12, 1.65, P.trimMaterial(0xf0ead9), side * (w / 2 + 0.1), 1.62, -l * 0.18));
      }
      P.addAC(g, w / 2, 2.35, -l * 0.34, Math.PI / 2);
      // hose reel / outdoor cleanout on the side wall
      P.addBox(g, P.trimMaterial(0x4b5a5c), 0.35, 0.55, 0.14, -w / 2 - 0.12, 1.25, l * 0.12);
      P.addBox(g, P.trimMaterial(0x6d4a35), 0.25, 0.25, 0.25, -w / 2 - 0.25, 1.25, l * 0.12);
    } else {
      const dark = getMat('window', 0x27485c, { emissive: 0x0d1d26 });
      g.add(box(1.1, 2.1, 0.12, getMat('door', 0x6d8a86), -w * 0.25, 1.85, l / 2 + 0.06));
      const winCount = doubleWide ? 3 : 2;
      for (let i = 0; i < winCount; i++) {
        const wx = -w * 0.05 + i * (w / (winCount + 0.6));
        g.add(box(1.35, 1.1, 0.13, dark, wx, 2.2, l / 2 + 0.08));
        g.add(box(1.5, 0.12, 0.2, getMat('trim', 0xf0ead9), wx, 2.8, l / 2 + 0.1));
      }
      for (const side of [-1, 1]) {
        g.add(box(0.13, 1.1, 1.5, dark, side * (w / 2 + 0.07), 2.2, -l * 0.18));
      }
      const ac = box(0.55, 0.55, 0.75, getMat('ac', 0xd6d9d4), w / 2 + 0.35, 2.4, -l * 0.34);
      g.add(ac);
      for (let i = 0; i < 4; i++) g.add(box(0.06, 0.4, 0.06, getMat('acVent', 0x8f9797), w / 2 + 0.66, 2.4, -l * 0.34 - 0.25 + i * 0.17));
    }

    // Propane tank.
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.15, 8), getMat('propane', C.COLORS.rust));
    tank.position.set(-w / 2 - 0.6, 0.85, -l * 0.32);
    tank.castShadow = true;
    g.add(tank);

    g.userData.bounds = { w, l };
    return g;
  }

  function addFence(scene, x, z, angle, length) {
    const group = new THREE.Group();
    const postMat = getMat('fencePost', 0x8f9a9d);
    const wireMat = getMat('chainWire', 0xc3cbcc, {
      map: chainTexture(), transparent: true, alphaTest: 0.28, side: THREE.DoubleSide
    });
    group.position.set(x, CC.heightAt(x, z), z);
    group.rotation.y = angle;
    if (CC.FenceSystem && CC.FenceSystem.buildChainLinkRun) {
      CC.FenceSystem.buildChainLinkRun(group, -length * 0.5, 0, length * 0.5, 0, 0,
        postMat, wireMat, 1.85, 2.4);
    } else {
      const n = Math.max(2, Math.round(length / 2.4));
      for (let i = 0; i <= n; i++) {
        const p = box(0.12, 1.85, 0.12, postMat, -length / 2 + (length / n) * i, 0.95, 0);
        group.add(p);
      }
      const wire = new THREE.Mesh(new THREE.PlaneGeometry(length, 1.7), wireMat);
      wire.position.y = 1.05;
      group.add(wire);
      const fdx = Math.cos(angle), fdz = -Math.sin(angle);
      const steps = Math.max(1, Math.round(length / 1.4));
      for (let i = 0; i <= steps; i++) {
        const t = -length / 2 + (length * i) / steps;
        World.obstacles.push({ x: x + fdx * t, z: z + fdz * t, r: 0.6, type: 'fence' });
      }
    }
    scene.add(group);
    return group;
  }

  /* ---------- small destructible yard props ---------- */
  function makeMailbox() {
    const g = new THREE.Group();
    g.add(box(0.12, 1.35, 0.12, getMat('mailPost', 0x7b6a55), 0, 0.68, 0));
    g.add(box(0.62, 0.42, 0.9, getMat('mailBox', 0x6f95b8), 0, 1.48, 0));
    const flag = box(0.06, 0.42, 0.08, getMat('flag', 0xd8503f), 0.34, 1.72, 0);
    g.add(flag);
    return g;
  }
  function makeTrashCan() {
    const g = new THREE.Group();
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.35, 1.0, 8), getMat('trash', 0x4f6b74));
    can.position.y = 0.5; can.castShadow = true;
    g.add(can);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.1, 8), getMat('lid', 0x364d53));
    lid.position.y = 1.04;
    g.add(lid);
    return g;
  }
  function makeLawnChair() {
    const g = new THREE.Group();
    const cm = getMat('chair', 0xdd8f6a);
    const seat = box(0.95, 0.1, 0.9, cm, 0, 0.48, 0);
    seat.rotation.x = -0.12;
    g.add(seat);
    const back = box(0.95, 0.9, 0.1, cm, 0, 0.95, -0.42);
    back.rotation.x = -0.28;
    g.add(back);
    for (const x of [-0.4, 0.4]) for (const z of [-0.35, 0.35]) {
      g.add(box(0.07, 0.48, 0.07, getMat('chairLeg', 0xb6b3a5), x, 0.24, z));
    }
    return g;
  }
  function addDestructible(scene, type, x, z, angle) {
    const mesh = type === 'mailbox' ? makeMailbox() : type === 'trash' ? makeTrashCan() : makeLawnChair();
    mesh.position.set(x, CC.heightAt(x, z), z);
    mesh.rotation.y = angle || rng() * Math.PI * 2;
    scene.add(mesh);
    const d = { mesh, x, z, type, alive: true, r: type === 'chair' ? 0.8 : 0.5, vy: 0, spin: 0, fallen: false };
    World.destructibles.push(d);
    return d;
  }

  function makeBoatTrailer() {
    const g = new THREE.Group();
    const hullMat = getMat('boatHull', 0xf0ece0);
    const trimMat = getMat('boatTrim', 0x3c7fa5);
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.55, 5.4, 6, 1, false, 0, Math.PI), hullMat);
    hull.rotation.z = Math.PI / 2;
    hull.rotation.y = Math.PI / 2;
    hull.scale.set(1, 1, 0.55);
    hull.position.y = 1.75;
    hull.castShadow = true;
    g.add(hull);
    g.add(box(1.5, 0.5, 2.4, trimMat, 0, 1.55, 0.4));
    g.add(box(0.12, 0.6, 3.6, getMat('trailerFrame', 0x5b6064), 0, 0.72, 0));
    g.add(box(2.2, 0.12, 0.12, getMat('trailerFrame', 0x5b6064), 0, 0.72, -1.4));
    for (const x of [-1.05, 1.05]) for (const z of [-1.4, 1.3]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 10), getMat('tyre', 0x2c3033));
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.45, z);
      g.add(wheel);
    }
    return g;
  }

  function makeUmbrella() {
    const g = new THREE.Group();
    g.add(box(0.08, 2.4, 0.08, getMat('umPole', 0xd9d2bc), 0, 1.2, 0));
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.8, 8), getMat('umbrella', U.pick(rng, [0xef8c72, 0x68b8c4, 0xe9c65e])));
    top.position.y = 2.6; top.castShadow = true;
    g.add(top);
    return g;
  }

  function farFromObstacles(x, z, minDist) {
    for (let i = 0; i < World.obstacles.length; i++) {
      const o = World.obstacles[i];
      if (U.distance2D(x, z, o.x, o.z) < minDist + o.r) return false;
    }
    return true;
  }

  function buildProps(scene) {
    // Mobile homes along the roads, facing the street.
    let homes = 0;
    const pavedRoads = CC.roadDefs.filter(r => r.type === 'paved' && r._length > 14);
    const outer = pavedRoads.slice(0, 5);
    for (let pass = 0; pass < 3 && homes < 36; pass++) {
      for (let ri = 0; ri < outer.length && homes < 36; ri++) {
        const road = outer[ri];
        for (let s = 20 + pass * 13; s < road._length - 14 && homes < 36; s += 42) {
          if (rng() > 0.62) continue;
          const p = CC.sampleRoad(road, s);
          const side = rng() < 0.5 ? 1 : -1;
          const nx = p.dz * side, nz = -p.dx * side;
          const off = road.width * 0.5 + U.randRange(rng, 12, 21);
          const x = p.x + nx * off, z = p.z + nz * off;
          if (CC.coast.isWater(x, z) || CC.coast.distanceToWater(x, z) < 8) continue;
          if (!farFromObstacles(x, z, 16)) continue;
          const doubleWide = rng() < 0.38;
          const home = makeMobileHome(doubleWide);
          home.position.set(x, CC.heightAt(x, z), z);
          home.rotation.y = Math.atan2(-nx, -nz);
          scene.add(home);
          const b = home.userData.bounds;
          // Three circles along the (arbitrarily rotated) long axis so the
          // long walls are covered, not just the inscribed centre circle.
          {
            const yaw = home.rotation.y;
            const longIsZ = b.l >= b.w;
            const axX = longIsZ ? Math.sin(yaw) : Math.cos(yaw);
            const axZ = longIsZ ? Math.cos(yaw) : -Math.sin(yaw);
            const hr = Math.min(b.w, b.l) * 0.52;
            const hOff = Math.max(b.w, b.l) * 0.30;
            World.obstacles.push({ x: x, z: z, r: hr, type: 'home' });
            if (hOff > 0.6) {
              World.obstacles.push({ x: x + axX * hOff, z: z + axZ * hOff, r: hr, type: 'home' });
              World.obstacles.push({ x: x - axX * hOff, z: z - axZ * hOff, r: hr, type: 'home' });
            }
          }
          homes++;

          // Yard details.
          if (rng() < 0.65) {
            const fx = x + nx * (b.w * 0.5 + 5) + U.randRange(rng, -2, 2);
            const fz = z + nz * (b.w * 0.5 + 5) + U.randRange(rng, -2, 2);
            if (!CC.coast.isWater(fx, fz)) addFence(scene, fx, fz, Math.atan2(p.dx, p.dz), U.randRange(rng, 8, 16));
          }
          const mx = p.x + nx * (road.width * 0.5 + 3.2);
          const mz = p.z + nz * (road.width * 0.5 + 3.2);
          if (!CC.coast.isWater(mx, mz) &&
              !(CC.PortalIsland && CC.PortalIsland.onIsland && CC.PortalIsland.onIsland(mx, mz))) {
            addDestructible(scene, 'mailbox', mx, mz, home.rotation.y);
          }
          if (rng() < 0.7) {
            const tx = x - nx * (b.w * 0.5 + 2.6) + U.randRange(rng, -3, 3);
            const tz = z - nz * (b.w * 0.5 + 2.6) + U.randRange(rng, -3, 3);
            addDestructible(scene, rng() < 0.6 ? 'trash' : 'chair', tx, tz);
          }
        }
      }
    }

    // Trees.
    let trees = 0;
    let attempts = 0;
    while (trees < 115 && attempts < 1800) {
      attempts++;
      const x = U.randRange(rng, C.ASSET_WORLD.minX + 25, C.ASSET_WORLD.maxX - 25);
      const z = U.randRange(rng, C.ASSET_WORLD.minZ + 25, C.ASSET_WORLD.maxZ - 25);
      if (CC.coast.isWater(x, z) || CC.coast.distanceToWater(x, z) < 10) continue;
      if (CC.inBoardwalkApproachClear && CC.inBoardwalkApproachClear(x, z, 1)) continue;
      const nr = CC.nearestRoad(x, z);
      if (nr && nr.dist < nr.width * 0.5 + 4) continue;
      if (!farFromObstacles(x, z, 3.5)) continue;
      if (CC.nearNatureTrail && CC.nearNatureTrail(x, z)) continue;
      if (CC.isSceneryBlocked && CC.isSceneryBlocked(x, z, 1.0)) continue;
      const nearBeach = CC.coast.distanceToWater(x, z) < 85;
      placeTree(scene, nearBeach || rng() < 0.45 ? 'palm' : 'pine', x, z);
      trees++;
    }

    // Boats on trailers near the shore.
    let boats = 0;
    attempts = 0;
    while (boats < 9 && attempts < 600) {
      attempts++;
      const x = U.randRange(rng, -270, 150);
      const z = U.randRange(rng, -320, 255);
      const dw = CC.coast.distanceToWater(x, z);
      if (CC.coast.isWater(x, z) || dw < 14 || dw > 90) continue;
      const nr = CC.nearestRoad(x, z);
      if (nr && nr.dist < nr.width * 0.5 + 7) continue;
      if (!farFromObstacles(x, z, 10)) continue;
      const boat = makeBoatTrailer();
      boat.position.set(x, CC.heightAt(x, z), z);
      boat.rotation.y = rng() * Math.PI * 2;
      scene.add(boat);
      World.obstacles.push({ x, z, r: 3.0, type: 'boat' });
      boats++;
    }

    // Beach umbrellas.
    for (let i = 0; i < 16; i++) {
      const nearSouth = rng() < 0.5;
      let x, z;
      if (nearSouth) {
        x = U.randRange(rng, -260, 320);
        z = CC.coast.southLine(x) - U.randRange(rng, 8, 30);
      } else {
        z = U.randRange(rng, -320, 250);
        x = CC.coast.westLine(z) + U.randRange(rng, 8, 30);
      }
      if (CC.coast.isWater(x, z)) continue;
      const u = makeUmbrella();
      u.position.set(x, CC.heightAt(x, z), z);
      u.rotation.y = rng() * Math.PI;
      scene.add(u);
      World.obstacles.push({ x, z, r: 0.6, type: 'umbrella' });
    }

    // Extra scattered yard props along gravel/inner roads.
    const propRoads = CC.roadDefs.filter(r => r.type !== 'boardwalk' && r._length > 4);
    for (let i = 0; i < 26 && propRoads.length; i++) {
      const road = U.pick(rng, propRoads);
      const p = CC.sampleRoad(road, rng() * road._length);
      const side = rng() < 0.5 ? 1 : -1;
      const x = p.x + p.dz * side * (road.width * 0.5 + U.randRange(rng, 3, 9));
      const z = p.z - p.dx * side * (road.width * 0.5 + U.randRange(rng, 3, 9));
      if (CC.coast.isWater(x, z)) continue;
      if (CC.PortalIsland && CC.PortalIsland.onIsland && CC.PortalIsland.onIsland(x, z)) continue;
      let propType = U.pick(rng, ['mailbox', 'trash', 'chair']);
      if (propType === 'mailbox' && CC.roadsideHasHome && !CC.roadsideHasHome(road, x, z, 70)) {
        propType = 'trash';
      }
      addDestructible(scene, propType, x, z);
    }
  }

  /* ---------- buildings and greenery traced from the picture ---------- */
  function buildImageBuildings(scene) {
    const margin = (CC.imageMapDef && CC.imageMapDef.lawnMargin) || 3;
    const lawnGeo = {};
    const retroNames = ['retro1', 'retro2', 'retro3', 'retro4', 'retro5'];
    const trailerNames = ['trailer1', 'trailer2', 'trailer3', 'trailer4', 'trailer5', 'trailer6'];
    const canUseAssets = CC.AssetBuildings && CC.AssetLoader && CC.AssetLoader.footprint &&
      !(CC.perfQuality && CC.perfQuality < 0.75);
    // Rooftop/base detail transforms, batched into three InstancedMeshes.
    const detailSkirt = [], detailParapet = [], detailHvac = [];
    (World.imageBuildings || []).forEach(function (b, i) {
      // Neon City Island exports its own procedural landmarks through
      // ImageMap for the map/editor. Never grow a generic house/trailer asset
      // or lawn on top of the island's runways, data centers and roads.
      if (b && b.islandExport) return;
      const y = Math.max(0, CC.heightAt(b.x, b.z));
      const key = b.w + 'x' + b.l;
      if (!lawnGeo[key]) lawnGeo[key] = new THREE.PlaneGeometry(b.w + margin * 2, b.l + margin * 2);
      const group = new THREE.Group();
      group.userData.batchableRoot = true;
      group.position.set(b.x, 0, b.z);
      group.rotation.y = b.rot || 0;

      // A patch of green grass around each small trailer home.
      const lawn = new THREE.Mesh(lawnGeo[key], getMat('lawn' + (i % 2), i % 2 ? 0x6b9c49 : 0x79a851, {
        map: CC.TextureGenerator ? CC.TextureGenerator.grassDirt() : null
      }));
      lawn.rotation.x = -Math.PI / 2;
      lawn.position.set(0, y + 0.06, 0);
      lawn.receiveShadow = true;
      group.add(lawn);

      const isRetro = i % 4 === 0;
      const name = isRetro ? retroNames[i % retroNames.length] : trailerNames[i % trailerNames.length];
      const fp = canUseAssets ? CC.AssetLoader.footprint(name) : null;
      if (fp) {
        // Keep the baked footprint and collision math. The model's long axis
        // follows the row, so the detailed body never reaches a neighbouring
        // lot or the shoulder of the road.
        const alongX = b.w >= b.l;
        const shortSide = alongX ? b.l : b.w;
        const longSide = alongX ? b.w : b.l;
        const scale = {
          x: shortSide / fp.w * 0.94,
          z: longSide / fp.l * 0.94,
          y: U.clamp((b.h + (isRetro ? 1.35 : 0.5)) / fp.h, 0.42, 1)
        };
        const rotation = (alongX ? Math.PI / 2 : 0) + (i % 2 ? Math.PI : 0);
        if (isRetro) CC.AssetBuildings.queueHouse(name, b.x, y + 0.08, b.z, rotation, scale, b.color);
        else CC.AssetBuildings.queueTrailer(name, b.x, y + 0.08, b.z, rotation, scale);
        b.asset = name;
      } else {
        const roofColor = [0x7f8b90, 0x949a9b, 0xa8a196][i % 3];
        if (CC.PSXBuildings) {
          const wall = CC.PSXBuildings.wallMaterial('clapboard', b.color);
          const body = box(b.w, b.h, b.l, wall, 0, y + 0.1 + b.h * 0.5, 0);
          group.add(body);
          const roofMat = CC.PSXBuildings.roofMaterial(i % 2 ? 'tin' : 'shingle', roofColor);
          const rise = Math.min(2.0, Math.max(0.9, Math.min(b.w, b.l) * 0.3));
          CC.PSXBuildings.addGableRoof(group, b.w, b.l, rise, roofMat, 0, y + 0.1 + b.h, 0);
          // Brick chimney with stone cap, kept inside the old lawn margin.
          const chimneyH = Math.max(1.3, rise + 0.5);
          const cx = -b.w * 0.26, cz = -b.l * 0.18;
          CC.PSXBuildings.addBox(group, CC.PSXBuildings.wallMaterial('brick', 0x9a6b56),
            0.62, chimneyH, 0.62, cx, y + 0.1 + b.h + rise * 0.55, cz);
          CC.PSXBuildings.addBox(group, CC.PSXBuildings.trimMaterial(0xcfc8b8),
            0.78, 0.12, 0.78, cx, y + 0.1 + b.h + rise * 0.55 + chimneyH * 0.5 + 0.05, cz);
        } else {
          const body = box(b.w, b.h, b.l, sidingMaterial(b.color), 0, y + 0.1 + b.h * 0.5, 0);
          group.add(body);
          const roof = box(b.w + 0.4, 0.22, b.l + 0.4, getMat('imgRoof' + (i % 3), roofColor), 0, y + 0.1 + b.h + 0.11, 0);
          group.add(roof);
          // Architectural relief: roof parapet lip and occasional HVAC unit.
          detailParapet.push({
            x: b.x, y: y + 0.1 + b.h + 0.36, z: b.z,
            w: b.w + 0.9, h: 0.34, l: b.l + 0.9
          });
          if (i % 3 === 0) {
            detailHvac.push({
              x: b.x + (i % 2 ? 1 : -1) * Math.min(2.5, b.w * 0.2),
              y: y + 0.1 + b.h + 0.6, z: b.z,
              w: Math.min(3, b.w * 0.35), h: 0.8, l: Math.min(2.4, b.l * 0.35)
            });
          }
        }
      }
      // Grounded contact grime: a dark skirt where the walls meet the ground.
      const swap = Math.abs(Math.sin(b.rot || 0)) > 0.5;
      detailSkirt.push({
        x: b.x, y: y + 0.15, z: b.z,
        w: (swap ? b.l : b.w) + 0.5, h: 0.5, l: (swap ? b.w : b.l) + 0.5
      });
      if (CC.EnvironmentManager) {
        group.userData.staticBlobShadow = true;
        CC.EnvironmentManager.attachBlobShadow(group, b.w * 1.55, y + 0.075, b.l * 1.35);
      }
      scene.add(group);
      // Three circles along the long axis: a single inscribed circle left
      // the long walls exposed (vehicle centre could end up inside the
      // footprint approaching the long side).
      {
        const hw2 = swap ? b.l : b.w, hl2 = swap ? b.w : b.l;
        const hr = Math.min(hw2, hl2) * 0.52;
        const hOff = Math.max(hw2, hl2) * 0.30;
        const alongX = hw2 >= hl2;
        World.obstacles.push({ x: b.x, z: b.z, r: hr, type: 'home' });
        if (hOff > 0.6) {
          World.obstacles.push({ x: b.x + (alongX ? hOff : 0), z: b.z + (alongX ? 0 : hOff), r: hr, type: 'home' });
          World.obstacles.push({ x: b.x - (alongX ? hOff : 0), z: b.z - (alongX ? 0 : hOff), r: hr, type: 'home' });
        }
      }
    });

    function addDetailInstances(list, color, name) {
      if (!list.length) return;
      const inst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshLambertMaterial({ color: color, flatShading: true }),
        list.length);
      const dummy = new THREE.Object3D();
      list.forEach(function (q, k) {
        dummy.position.set(q.x, q.y, q.z);
        dummy.scale.set(q.w, q.h, q.l);
        dummy.updateMatrix();
        inst.setMatrixAt(k, dummy.matrix);
      });
      inst.name = name;
      scene.add(inst);
    }
    addDetailInstances(detailSkirt, 0x3a3a33, 'BUILDING_BASE_SKIRTS');
    addDetailInstances(detailParapet, 0x8d8a80, 'BUILDING_ROOF_PARAPETS');
    addDetailInstances(detailHvac, 0x9aa0a0, 'BUILDING_ROOF_HVAC');
  }

  /* ---------- waterfront and town landmarks ---------- */
  function addLandmarkObstacle(x, z, r, y) {
    const o = { x: x, z: z, r: r, type: 'landmark' };
    if (y != null) o.y = y;
    World.obstacles.push(o);
    return o;
  }

  function makePicnicTable(x, z, angle) {
    const g = new THREE.Group();
    const wood = getMat('picnicWood', 0xb08256);
    g.add(box(2.6, 0.16, 1.5, wood, 0, 1.05, 0));
    for (const side of [-1, 1]) {
      g.add(box(2.6, 0.14, 0.42, wood, 0, 0.62, side * 1.15));
      for (const px of [-1.0, 1.0]) {
        g.add(box(0.14, 1.0, 0.14, getMat('picnicLeg', 0x7d6146), px, 0.5, side * 0.55));
      }
    }
    g.position.set(x, CC.heightAt(x, z), z);
    g.rotation.y = angle || 0;
    return g;
  }

  function buildLandmarks(scene) {
    World.harborGrillColliders = [];
    (CC.World.imageLandmarks || []).forEach(function (l, i) {
      // The oversized picnic pavilion beside Burger Bay read as an out-of-place
      // civic-center building; keep the landmark data but remove its structure,
      // obstacle and scattered tables.
      if (l && l.type === 'pavilion') return;
      const group = new THREE.Group();
      group.userData.batchableRoot = true;
      group.position.set(l.x, 0, l.z);
      group.rotation.y = l.rot || 0;
      const front = l.l * 0.5;

      if (l.type === 'store' || l.type === 'restaurant') {
        // Seat the floor slab on the rendered terrain + 0.15 m pad offset.
        // Previously the group sat at y=0, burying restaurants (Harbor Grill
        // at (-118,-292) has 1.2 m terrain) by over a metre.
        const groundY = CC.meshAwareGround
          ? CC.meshAwareGround(l.x, l.z, CC.heightAt(l.x, l.z))
          : CC.heightAt(l.x, l.z);
        const floorY = groundY + 0.15;
        group.position.set(l.x, floorY, l.z);
        const body = new THREE.Group();
        group.add(body);
        const slabMat = getMat('landmarkFloorSlab', 0x8f8d84);
        // Concrete foundation slab: top flush with floorY, extending below grade.
        body.add(box(l.w + 1.4, 0.4, l.l + 1.4, slabMat, 0, -0.2, 0));
        // Shallow front step down to grade (half-riser from pad, half from ground).
        body.add(box(4.6, 0.075, 0.9, slabMat, 0, -0.1125, front + 1.15));
        // Register the raised slab/step in the shared surface resolver.
        const lr = l.rot || 0, lcs = Math.cos(lr), lsn = Math.sin(lr);
        CC.addStaticSurfacePatchRect(l.x, l.z, l.w * 0.5 + 0.7, l.l * 0.5 + 0.7, floorY, lr);
        const stepZ = front + 1.15;
        CC.addStaticSurfacePatchRect(
          l.x + stepZ * lsn, l.z + stepZ * lcs, 2.3, 0.45, groundY + 0.075, lr);

        const bodyColor = l.type === 'store' ? 0xe6d6ad : 0xd9c7a8;
        if (CC.PSXBuildings) {
          const edge = l.type === 'store' ? 0x9b5c46 : 0x7a4f45;
          const wall = CC.PSXBuildings.wallMaterial(l.type === 'store' ? 'clapboard' : 'stucco', bodyColor);
          const roof = CC.PSXBuildings.roofMaterial('shingle', edge);
          body.add(box(l.w, 4.6, l.l, wall, 0, 2.3, 0));
          body.add(box(l.w + 1.2, 0.55, l.l + 1.4, roof, 0, 4.8, 0));
          const isPineMarket = /PINE\s*MARKET/i.test(l.name || '');
          CC.PSXBuildings.decorateStorefront(body, {
            name: l.name,
            sub: l.type === 'restaurant' ? 'SEAFOOD & GRILL' : 'GROCERY & PROVISIONS',
            w: l.w, l: l.l, h: 4.6, bz: 0, front: front,
            kind: l.type === 'restaurant' ? 'restaurant' : 'market',
            trim: 0xece2cc, roofY: 5.075,
            awning1: l.type === 'restaurant' ? '#9b3b30' : '#2f7d88',
            awning2: '#efe4c9',
            signBg: l.type === 'restaurant' ? '#6e2a26' : '#1f5663',
            signFg: '#fff2d0',
            doorColor: l.type === 'restaurant' ? 0x6b3f34 : 0x3f6360,
            signW: Math.min(l.w - 2.2, 16), signY: 5.90,
            noSign: isPineMarket
          });
          if (isPineMarket && CC.createPineMarketSign) {
            const rot = l.rot || 0, rc = Math.cos(rot), rs = Math.sin(rot);
            // Replace the old rooftop/fascia sign with the new board minus legs.
            const roofLocalZ = front + 0.05;
            const roofX = l.x + roofLocalZ * rs;
            const roofZ = l.z + roofLocalZ * rc;
            const roofY = floorY + 5.075 + 0.04;
            const roofSign = CC.createPineMarketSign({
              x: roofX, y: roofY, z: roofZ, rotationY: rot,
              legs: false, colliders: false
            });
            if (roofSign) {
              scene.add(roofSign);
              World.pineMarketRoofSign = roofSign;
            }
            // Roadside sign on the south side of the building facing Main Street
            // near the bridge, set several feet back from the road edge.
            const roadSignX = l.x;
            const roadSignZ = l.z + l.w * 0.5 + 8;
            let roadSignY = floorY - 0.15;
            if (typeof CC.heightAt === 'function') {
              const h = CC.meshAwareGround
                ? CC.meshAwareGround(roadSignX, roadSignZ, CC.heightAt(roadSignX, roadSignZ))
                : CC.heightAt(roadSignX, roadSignZ);
              if (isFinite(h)) roadSignY = h;
            }
            const roadSign = CC.createPineMarketSign({
              x: roadSignX, y: roadSignY, z: roadSignZ, rotationY: 0,
              legs: true, colliders: true
            });
            if (roadSign) {
              scene.add(roadSign);
              World.pineMarketRoadSign = roadSign;
            }
            if (CC.createDispensaryNeonSign) {
              const localPoint = function (lx, ly, lz) {
                return {
                  x: l.x + lx * rc + lz * rs,
                  y: floorY + ly,
                  z: l.z - lx * rs + lz * rc
                };
              };
              // Storefront window immediately left of the front door.
              const fp = localPoint(-6, 1.62, front + 0.24);
              const frontNeon = CC.createDispensaryNeonSign({
                x: fp.x, y: fp.y, z: fp.z, rotationY: rot, scale: 0.78,
                name: 'PineMarketFrontNeon'
              });
              scene.add(frontNeon.group);
              World.pineMarketFrontNeon = frontNeon;
              // South exterior wall — the side closest to Main Street / bridge.
              const sp = localPoint(-15.18, 3.05, 6);
              const sideNeon = CC.createDispensaryNeonSign({
                x: sp.x, y: sp.y, z: sp.z, rotationY: 0, scale: 0.95,
                name: 'PineMarketSideNeon'
              });
              scene.add(sideNeon.group);
              World.pineMarketSideNeon = sideNeon;
            }
          }
        } else {
          body.add(box(l.w, 4.6, l.l, sidingMaterial(bodyColor), 0, 2.3, 0));
          body.add(box(l.w + 1.2, 0.55, l.l + 1.4,
            getMat(l.type + 'Roof', l.type === 'store' ? 0x9b5c46 : 0x7a4f45), 0, 4.8, 0));
          const awning = box(l.w + 1.4, 0.22, 3.2,
            getMat('awn' + i, l.type === 'restaurant' ? 0xc8503f : 0x2f7d88), 0, 3.2, front + 1.4);
          awning.rotation.x = -0.13;
          body.add(awning);
          const dark = getMat('shopWindow', 0x2b4f5e, { emissive: 0x0d1d26 });
          for (const side of [-1, 1]) {
            body.add(box(l.w * 0.26, 1.7, 0.14, dark, side * l.w * 0.3, 2.0, front + 0.08));
            body.add(box(l.w * 0.28, 0.16, 0.2, getMat('shopTrim', 0xf3ead6), side * l.w * 0.3, 2.91, front + 0.2));
          }
          body.add(box(1.8, 2.6, 0.16, getMat('shopDoor', 0x5c7d78), 0, 1.4, front + 0.1));
        }
        addLandmarkObstacle(l.x, l.z, Math.max(l.w, l.l) * 0.52, floorY);

        if (/HARBOR\s*GRILL/i.test(l.name || '')) {
          // Matching world-space Box3 colliders for the raised building and
          // front step. Keep the circle obstacle too for gameplay sliding.
          const rot = l.rot || 0, c = Math.cos(rot), s = Math.sin(rot);
          function rotatedBox(cxLocal, czLocal, hw, hd, minY, maxY) {
            let mnx = Infinity, mxx = -Infinity, mnz = Infinity, mxz = -Infinity;
            for (let ix = -1; ix <= 1; ix += 2) {
              for (let iz = -1; iz <= 1; iz += 2) {
                const lx = cxLocal + ix * hw, lz = czLocal + iz * hd;
                const wx = l.x + lx * c + lz * s;
                const wz = l.z - lx * s + lz * c;
                if (wx < mnx) mnx = wx; if (wx > mxx) mxx = wx;
                if (wz < mnz) mnz = wz; if (wz > mxz) mxz = wz;
              }
            }
            return new THREE.Box3(
              new THREE.Vector3(mnx, minY, mnz),
              new THREE.Vector3(mxx, maxY, mxz));
          }
          const mainBox = rotatedBox(0, 0, l.w * 0.5 + 0.7, l.l * 0.5 + 0.7, groundY - 0.3, floorY + 5.15);
          const stepBox = rotatedBox(0, front + 1.15, 2.3, 0.45, groundY, floorY - 0.075);
          World.harborGrillColliders.push(mainBox, stepBox);
          World.harborGrill = {
            name: l.name, x: l.x, z: l.z, w: l.w, l: l.l, rot: rot,
            groundY: groundY, floorY: floorY, slabTopY: floorY,
            colliders: World.harborGrillColliders
          };
        }

      } else if (l.type === 'launch') {
        // The old baked boat ramp and slab sat directly under the new Harbor
        // Marina pier, leaving a large tan/grey block poking through the
        // water. The marina dock now owns this waterfront, so keep the
        // landmark coordinates (Details.buildMarina uses them) but leave the
        // water completely clear underneath the docks.
      } else if (l.type === 'pavilion') {
        // Seat the picnic shelter on the terrain instead of burying its slab
        // and posts below grade; the low roof used to read like a loose roof
        // resting on the ground beside Burger Bay.
        const pavY = CC.meshAwareGround
          ? CC.meshAwareGround(l.x, l.z, CC.heightAt(l.x, l.z))
          : CC.heightAt(l.x, l.z);
        group.position.set(l.x, pavY, l.z);
        group.add(box(l.w, 0.35, l.l, getMat('pavSlab', 0xb8b6a7), 0, 0.2, 0));
        const postMat = getMat('pavPost', 0xe9e5d4);
        const beamMat = getMat('pavBeam', 0xd8d2bd);
        const px0 = l.w * 0.42, pz0 = l.l * 0.42;
        for (const px of [-px0, 0, px0]) {
          for (const pz of [-pz0, pz0]) {
            group.add(box(0.28, 4.2, 0.28, postMat, px, 2.3, pz));
          }
        }
        for (const px of [-px0, px0]) {
          group.add(box(0.28, 4.2, 0.28, postMat, px, 2.3, 0));
        }
        // Perimeter tie beams under the eave make the supported shelter read
        // clearly from the road and parking lot.
        group.add(box(px0 * 2 + 0.3, 0.24, 0.24, beamMat, 0, 4.28, pz0));
        group.add(box(px0 * 2 + 0.3, 0.24, 0.24, beamMat, 0, 4.28, -pz0));
        group.add(box(0.24, 0.24, pz0 * 2 + 0.3, beamMat, px0, 4.28, 0));
        group.add(box(0.24, 0.24, pz0 * 2 + 0.3, beamMat, -px0, 4.28, 0));
        // Square pyramid sized to the 18 x 16 m slab with a clean 0.9 m
        // overhang (the old cone radius was nearly twice the slab footprint).
        const roofGeo = new THREE.ConeGeometry(Math.SQRT2, 2.4, 4);
        roofGeo.rotateY(Math.PI / 4);
        const roof = new THREE.Mesh(roofGeo, getMat('pavRoof', 0x4e7f88));
        roof.scale.set(l.w * 0.5 + 0.9, 1, l.l * 0.5 + 0.9);
        roof.position.y = 5.55; roof.castShadow = true;
        group.add(roof);
        addLandmarkObstacle(l.x, l.z, 4.5, pavY);
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2;
          scene.add(makePicnicTable(l.x + Math.cos(a) * 16, l.z + Math.sin(a) * 16, a));
        }
      }
      scene.add(group);
    });
  }

  function buildImageProps(scene) {
    const IM = CC.ImageMap;
    // Beach umbrellas first, so the trees are kept clear of them.
    let umbrellas = 0, uAttempts = 0;
    while (umbrellas < 18 && uAttempts < 6000) {
      uAttempts++;
      const x = U.randRange(rng, C.ASSET_WORLD.minX + 18, C.ASSET_WORLD.minX + 180);
      const z = U.randRange(rng, C.ASSET_WORLD.minZ + 18, C.ASSET_WORLD.maxZ - 18);
      if (!IM || IM.classify(x, z) !== IM.CLS.SAND) continue;
      if (CC.coast.distanceToWater(x, z) > 10) continue;
      if (!farFromObstacles(x, z, 5)) continue;
      const u = makeUmbrella();
      u.position.set(x, CC.heightAt(x, z), z);
      scene.add(u);
      World.obstacles.push({ x: x, z: z, r: 1.2, type: 'umbrella' });
      umbrellas++;
    }
    // Transit shelters are placed later in Details, so reserve their positions
    // here while the baked trees and shrubs are still being scattered.
    const busStopPoints = CC.busStopPoints ? CC.busStopPoints() : [];
    function nearBusStop(x, z, radius) {
      for (let i = 0; i < busStopPoints.length; i++) {
        if (U.distance2D(x, z, busStopPoints[i].x, busStopPoints[i].z) < radius) return true;
      }
      return false;
    }

    // Dense woods, packed yard trees and lots of palms along the shore.
    let placed = 0, palms = 0, attempts = 0;
    // More of the same baked Nature_Terrain trees, with a slightly wider road
    // margin so the larger broadleaf canopies never hang over the shoulder.
    while (placed < SCENERY.trees && attempts < 55000) {
      attempts++;
      const x = U.randRange(rng, C.ASSET_WORLD.minX + 12, C.ASSET_WORLD.maxX - 12);
      const z = U.randRange(rng, C.ASSET_WORLD.minZ + 12, C.ASSET_WORLD.maxZ - 12);
      const c = IM ? IM.classify(x, z) : IM.CLS.ROAD;
      if (c === IM.CLS.ROAD || c === IM.CLS.BUILDING || c === IM.CLS.WATER) continue;
      if (IM && reservedZones().some(function (name) {
        return IM.inZone(x, z, name);
      })) continue;
      if (CC.inBoardwalkApproachClear && CC.inBoardwalkApproachClear(x, z, 1)) continue;
      if (CC.nearNatureTrail && CC.nearNatureTrail(x, z)) continue;
      if (nearBusStop(x, z, 5.5)) continue;
      // Leave some open sand for umbrellas and beachgoers.
      if (c === IM.CLS.SAND && rng() > 0.32) continue;
      if (CC.isSceneryBlocked && CC.isSceneryBlocked(x, z, 1.0)) continue;
      const nr = CC.nearestRoad(x, z);
      if (nr && nr.dist < nr.width * 0.5 + 3.2) continue;
      if (!farFromObstacles(x, z, 3.2)) continue;
      const nearWater = !IM || c === IM.CLS.SAND || CC.coast.distanceToWater(x, z) < 28;
      const palmChance = nearWater ? 0.55 : c === IM.CLS.FOREST ? 0.02 : 0.12;
      const broadChance = c === IM.CLS.FOREST ? 0.12 : 0.24;
      const roll = rng();
      let type = 'pine';
      if (roll < palmChance) type = 'palm';
      else if (roll < palmChance + broadChance) type = 'broadleaf';
      if (type === 'palm') palms++;
      placeTree(scene, type, x, z);
      placed++;
    }
    World.treeCount = placed;
    World.palmCount = palms;
    World.imageTreeTarget = SCENERY.trees;

    // Extra shoreline palms. The general woods pass only picks a palm around
    // half the time on sand, so this dedicated sweep fills the beachfront with
    // a denser tropical line while still avoiding roads, buildings and sites.
    let beachPalms = 0, beachAttempts = 0;
    while (beachPalms < SCENERY.beachPalms && beachAttempts < 32000) {
      beachAttempts++;
      const x = U.randRange(rng, C.ASSET_WORLD.minX + 8, C.ASSET_WORLD.maxX - 8);
      const z = U.randRange(rng, C.ASSET_WORLD.minZ + 8, C.ASSET_WORLD.maxZ - 8);
      if (!IM || !IM.classify || IM.classify(x, z) !== IM.CLS.SAND) continue;
      const dw = CC.coast.distanceToWater(x, z);
      if (CC.coast.isWater(x, z) || dw < 5 || dw > 38) continue;
      if (IM.inZone && reservedZones().some(function (name) {
        return IM.inZone(x, z, name);
      })) continue;
      if (CC.inBoardwalkApproachClear && CC.inBoardwalkApproachClear(x, z, 1)) continue;
      if (CC.nearNatureTrail && CC.nearNatureTrail(x, z)) continue;
      if (nearBusStop(x, z, 6)) continue;
      if (CC.isSceneryBlocked && CC.isSceneryBlocked(x, z, 0.9)) continue;
      const nr = CC.nearestRoad(x, z);
      if (nr && nr.dist < nr.width * 0.5 + 5) continue;
      if (!farFromObstacles(x, z, 4.5)) continue;
      placeTree(scene, 'palm', x, z);
      beachPalms++;
    }
    World.palmCount += beachPalms;
    World.beachPalmCount = beachPalms;

    // CC0 ferns, bushes and rocks replace most of the old scattered
    // vegetation, batched into one instanced draw per model. Grass and
    // wildflowers are rendered by the instanced PSXGrass system instead.
    if (!(CC.perfQuality && CC.perfQuality < 0.75) && CC.AssetVegetation &&
        CC.AssetVegetation.available !== false) {
      let cover = 0, coverAttempts = 0;
      // Denser baked shrubbery from the same CC0 Nature_Terrain pack.
      while (cover < SCENERY.groundCover && coverAttempts < 60000) {
        coverAttempts++;
        const x = U.randRange(rng, C.ASSET_WORLD.minX + 14, C.ASSET_WORLD.maxX - 14);
        const z = U.randRange(rng, C.ASSET_WORLD.minZ + 14, C.ASSET_WORLD.maxZ - 14);
        const c = IM ? IM.classify(x, z) : IM.CLS.GRASS;
        if (c === IM.CLS.ROAD || c === IM.CLS.BUILDING || c === IM.CLS.WATER) continue;
        if (c === IM.CLS.SAND && rng() > 0.18) continue;
        if (IM && reservedZones().some(function (name) {
          return IM.inZone(x, z, name);
        })) continue;
        if (CC.inBoardwalkApproachClear && CC.inBoardwalkApproachClear(x, z, 1)) continue;
        if (CC.nearNatureTrail && CC.nearNatureTrail(x, z)) continue;
        if (nearBusStop(x, z, 4.5)) continue;
        if (CC.isSceneryBlocked && CC.isSceneryBlocked(x, z, 0.6)) continue;
        const nr = CC.nearestRoad(x, z);
        if (nr && nr.dist < nr.width * 0.5 + 3.4) continue;
        if (!farFromObstacles(x, z, 1.15)) continue;
        const nearWater = CC.coast.distanceToWater(x, z) < 34;
        const roll = rng();
        let model;
        if (nearWater && roll < 0.26) model = 'fern';
        else if (roll < 0.64) model = 'bush';
        else if (roll < 0.82) model = 'rocks';
        else if (roll < 0.94) model = 'boulder';
        else model = 'stump';
        const scale = model === 'boulder' ? U.randRange(rng, 0.6, 1.4)
          : model === 'stump' ? U.randRange(rng, 0.7, 1.1)
            : U.randRange(rng, 0.85, 1.6);
        const gy = groundYAt(x, z);
        let queuedCover = false;
        const MA = CC.ModelAdapter;
        if (MA && typeof MA.canInstance === 'function') {
          if (model === 'bush' && rng() < 0.62 && MA.canInstance('sk_bush')) {
            queuedCover = MA.queueInstance('sk_bush', {
              x: x, y: gy, z: z, rotation: rng() * Math.PI * 2,
              scale: U.randRange(rng, 0.72, 1.25)
            });
          } else if ((model === 'boulder' || model === 'rocks') && MA.canInstance('sk_rock')) {
            queuedCover = MA.queueInstance('sk_rock', {
              x: x, y: gy, z: z, rotation: rng() * Math.PI * 2,
              scale: model === 'boulder' ? U.randRange(rng, 0.78, 1.25) : U.randRange(rng, 0.5, 0.92)
            });
          }
        }
        if (!queuedCover) CC.AssetVegetation.queue(model, x, gy, z, scale, rng() * Math.PI * 2);
        cover++;
      }
      World.assetGroundCover = cover;
      World.bakedCoverTarget = SCENERY.groundCover;
    }

    // Desert cacti inland. Coastal reeds at the waterline are now planted by
    // the PSXGrass system (marsh / cordgrass species).
    function makeCactus(x, y, z, s) {
      const g = new THREE.Group();
      const green = getMat('cactus', 0x4f7a3f);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.42 * s, 3.2 * s, 7), green);
      trunk.position.y = 1.6 * s;
      g.add(trunk);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * s, 0.24 * s, 1.2 * s, 6), green);
      arm.position.set(0.55 * s, 2.0 * s, 0);
      arm.rotation.z = 0.5;
      g.add(arm);
      const armUp = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.2 * s, 0.8 * s, 6), green);
      armUp.position.set(0.85 * s, 2.6 * s, 0);
      g.add(armUp);
      g.position.set(x, y, z);
      return g;
    }
    let cacti = 0, cactusTries = 0;
    while (cacti < 20 && cactusTries < 9000) {
      cactusTries++;
      const x = U.randRange(rng, C.ASSET_WORLD.minX + 20, C.ASSET_WORLD.maxX - 20);
      const z = U.randRange(rng, C.ASSET_WORLD.minZ + 20, C.ASSET_WORLD.maxZ - 20);
      const c = IM ? IM.classify(x, z) : IM.CLS.GRASS;
      if (c === IM.CLS.WATER || c === IM.CLS.ROAD || c === IM.CLS.BUILDING) continue;
      if (CC.coast.isWater(x, z)) continue;
      const dw = CC.coast.distanceToWater(x, z);
      if (CC.isSceneryBlocked && CC.isSceneryBlocked(x, z, 0.6)) continue;
      if (!farFromObstacles(x, z, 1.5)) continue;
      const nr = CC.nearestRoad(x, z);
      if (nr && nr.dist < nr.width * 0.5 + 2) continue;
      if (dw > 12 && rng() < 0.5) {
        scene.add(makeCactus(x, groundYAt(x, z), z, U.randRange(rng, 0.8, 1.3)));
        cacti++;
      }
    }

    // Downloaded rock pack: scatter the five individually baked stones across
    // dry land, keeping them clear of roads, bus stops, trails and buildings.
    const rockNames = ['downloadedRock0', 'downloadedRock1', 'downloadedRock2',
      'downloadedRock3', 'downloadedRock4'];
    if (CC.AssetRocks && rockNames.every(function (n) { return CC.AssetRocks.queue(n, 1e6, 0, 1e6, 1, 0); })) {
      CC.AssetRocks.queues = {};
      let rocks = 0, attempts = 0;
      while (rocks < 95 && attempts < 14000) {
        attempts++;
        const x = U.randRange(rng, C.ASSET_WORLD.minX + 10, C.ASSET_WORLD.maxX - 10);
        const z = U.randRange(rng, C.ASSET_WORLD.minZ + 10, C.ASSET_WORLD.maxZ - 10);
        const c = IM ? IM.classify(x, z) : IM.CLS.GRASS;
        if (c === IM.CLS.ROAD || c === IM.CLS.BUILDING || c === IM.CLS.WATER) continue;
        if (c === IM.CLS.SAND && rng() > 0.32) continue;
        // Service-zone car parks are paved at runtime, so the baked image can
        // still classify an empty lot as grass. Keep every rock out of them.
        if (IM && CC.serviceZoneNames().some(function (name) {
          return IM.inZone(x, z, name);
        })) continue;
        if (CC.inBoardwalkApproachClear && CC.inBoardwalkApproachClear(x, z, 1)) continue;
        if (CC.nearNatureTrail && CC.nearNatureTrail(x, z)) continue;
        if (nearBusStop(x, z, 5)) continue;
        if (CC.isSceneryBlocked && CC.isSceneryBlocked(x, z, 0.9)) continue;
        const nr = CC.nearestRoad(x, z);
        if (nr && nr.dist < nr.width * 0.5 + 3.8) continue;
        if (!farFromObstacles(x, z, 2.4)) continue;
        const name = U.pick(rng, rockNames);
        const bounds = CC.AssetLoader.footprint ? CC.AssetLoader.footprint(name) : null;
        const scale = U.randRange(rng, 0.85, 1.45);
        const footprint = bounds ? Math.max(bounds.w, bounds.l) * 0.5 * scale : 1;
        if (!farFromObstacles(x, z, footprint + 1.6)) continue;
        CC.AssetRocks.queue(name, x, groundYAt(x, z), z, scale, rng() * Math.PI * 2);
        World.obstacles.push({ x: x, z: z, r: Math.max(0.55, footprint * 0.8), type: 'rock' });
        rocks++;
      }
      World.downloadedRockCount = rocks;
    }
    // A few knock-overable props beside the roads.
    const paved = CC.roadDefs.filter(function (r) { return r.type === 'paved'; });
    for (let i = 0; i < 22 && paved.length; i++) {
      const road = U.pick(rng, paved);
      const p = CC.sampleRoad(road, rng() * road._length);
      const side = rng() < 0.5 ? 1 : -1;
      const x = p.x + p.dz * side * (road.width * 0.5 + 3.2);
      const z = p.z - p.dx * side * (road.width * 0.5 + 3.2);
      if (!CC.coast.isWater(x, z) &&
          !(CC.PortalIsland && CC.PortalIsland.onIsland && CC.PortalIsland.onIsland(x, z))) {
        let propType = U.pick(rng, ['mailbox', 'trash', 'chair']);
        if (propType === 'mailbox' && CC.roadsideHasHome && !CC.roadsideHasHome(road, x, z, 70)) {
          propType = 'trash';
        }
        addDestructible(scene, propType, x, z);
      }
    }
  }

  /* ---------- time-trial gates ---------- */
  function gateLabel(text, color) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(10,25,35,0.65)';
    g.roundRect ? g.roundRect(2, 2, 252, 60, 12) : g.fillRect(2, 2, 252, 60);
    g.fill();
    g.font = 'bold 28px Arial';
    g.fillStyle = '#' + new THREE.Color(color).getHexString();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 128, 33);
    const tex = new THREE.CanvasTexture(c);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    spr.scale.set(12, 3, 1);
    return spr;
  }

  function buildGates(scene) {
    CC.challengeDefs.forEach(function (ch) {
      try { ch.best = Number(localStorage.getItem('cc_best_' + ch.id)) || null; }
      catch (e) { ch.best = null; }
      const col = new THREE.Color(ch.color);
      const ringMat = new THREE.MeshStandardMaterial({
        color: col, emissive: col, emissiveIntensity: 1.5, roughness: 0.3, metalness: 0.1
      });
      const beamMat = new THREE.MeshBasicMaterial({
        color: col, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      ch.gates.forEach(function (coord, i) {
        const x = coord[0], z = coord[1];
        const y = CC.heightAt(x, z);
        const next = ch.gates[i + 1] || ch.gates[i - 1];
        const prev = ch.gates[i - 1] || ch.gates[i + 1];
        const dir = new THREE.Vector3(next[0] - prev[0], 0, next[1] - prev[1]).normalize();
        const group = new THREE.Group();
        group.position.set(x, y + 3.2, z);
        group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);

        const ring = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.22, 6, 20), ringMat.clone());
        group.add(ring);
        const inner = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.06, 5, 20), ringMat.clone());
        group.add(inner);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 7, 16, 1, true), beamMat.clone());
        beam.rotation.x = Math.PI / 2;
        beam.position.z = 0;
        group.add(beam);
        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 3.2, 6), getMat('gatePost', 0xe8e8dd));
          post.position.set(side * 3.35, -1.6, 0);
          post.castShadow = true;
          group.add(post);
        }
        if (i === 0) {
          const label = gateLabel(ch.name, ch.color);
          label.position.set(0, 5.2, 0);
          group.add(label);
        }
        scene.add(group);
        World.challengeGates.push({ group, ring, inner, beam, challenge: ch, index: i, x, z, y, color: col });
      });
    });
  }

  /* ---------- dust particle pool ---------- */
  function buildParticles(scene) {
    const MAX = 1800;
    const positions = new Float32Array(MAX * 3);
    const colors = new Float32Array(MAX * 3);
    const life = new Float32Array(MAX);
    const vel = new Float32Array(MAX * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexShader: [
        'attribute float aLife; varying vec3 vColor; varying float vLife;',
        'void main(){ vColor=color; vLife=aLife;',
        ' vec4 mv = modelViewMatrix * vec4(position,1.0);',
        ' gl_PointSize = (46.0 + aLife*38.0) / max(1.0, -mv.z) * 11.0;',
        ' gl_Position = projectionMatrix * mv; }'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vColor; varying float vLife;',
        'void main(){ vec2 d=gl_PointCoord-vec2(0.5); float a=smoothstep(0.5,0.05,length(d))*vLife*0.72;',
        ' if(a<0.01) discard; gl_FragColor=vec4(vColor,a); }'
      ].join('\n'),
      vertexColors: true
    });
    const points = new THREE.Points(geo, material);
    points.frustumCulled = false;
    scene.add(points);
    const scratchColor = new THREE.Color();
    World.particles = {
      points, geo, positions, colors, life, vel, MAX, cursor: 0, alive: 0,
      spawn(x, y, z, count, colorHex, strength, opts) {
        const col = scratchColor.set(colorHex == null ? C.COLORS.sand : colorHex);
        const o = opts || {};
        const spread = o.spread == null ? 0.7 : o.spread;
        const rise = o.rise == null ? 0.8 : o.rise;
        const vy = o.vy == null ? 1.6 : o.vy;
        const vxz = o.vxz == null ? 1.8 : o.vxz;
        const life = o.life == null ? 1.25 : o.life;
        const decay = o.decay == null ? 0.65 : o.decay;
        for (let n = 0; n < count; n++) {
          const i = this.cursor++ % this.MAX;
          if (this.life[i] <= 0) this.alive++;
          this.positions[i * 3] = x + (Math.random() - 0.5) * spread;
          this.positions[i * 3 + 1] = y + Math.random() * spread * 0.35;
          this.positions[i * 3 + 2] = z + (Math.random() - 0.5) * spread;
          const s = strength || 1;
          this.vel[i * 3] = (Math.random() - 0.5) * vxz * s + (o.vx || 0);
          this.vel[i * 3 + 1] = (rise + Math.random() * vy) * s + (o.baseVy || 0);
          this.vel[i * 3 + 2] = (Math.random() - 0.5) * vxz * s + (o.vz || 0);
          const v = 0.82 + Math.random() * 0.18;
          this.colors[i * 3] = col.r * v; this.colors[i * 3 + 1] = col.g * v; this.colors[i * 3 + 2] = col.b * v;
          this.life[i] = life * (0.8 + Math.random() * 0.4);
        }
        this.geo.attributes.position.needsUpdate = true;
        this.geo.attributes.color.needsUpdate = true;
        this.geo.attributes.aLife.needsUpdate = true;
      },
      update(dt) {
        // Idle particles are the common case. Skip the full 1800-slot scan and
        // both GPU buffer uploads when nothing is alive.
        if (this.alive === 0) {
          this.points.visible = false;
          return;
        }
        this.points.visible = true;
        let alive = 0;
        for (let i = 0; i < this.MAX; i++) {
          if (this.life[i] <= 0) continue;
          this.life[i] -= dt * 0.65;
          if (this.life[i] <= 0) {
            this.life[i] = 0;
            continue;
          }
          alive++;
          this.positions[i * 3] += this.vel[i * 3] * dt;
          this.positions[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
          this.positions[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
          this.vel[i * 3 + 1] += 0.55 * dt;
          this.vel[i * 3] *= 1 - dt * 0.7;
          this.vel[i * 3 + 2] *= 1 - dt * 0.7;
        }
        this.alive = alive;
        if (alive === 0) this.points.visible = false;
        this.geo.attributes.position.needsUpdate = true;
        this.geo.attributes.aLife.needsUpdate = true;
      }
    };
  }

  /* ---------- knock-down helper ---------- */
  World.knockDown = function (prop, dirX, dirZ, force) {
    if (!prop.alive) return false;
    prop.alive = false;
    prop.fallen = true;
    prop.spin = (Math.random() - 0.5) * 7 * force;
    prop.vy = 3.2 * force;
    prop.vx = dirX * 5 * force;
    prop.vz = dirZ * 5 * force;
    World.particles.spawn(prop.x, CC.heightAt(prop.x, prop.z) + 0.6, prop.z, 7, 0xe8d4a2, 0.7);
    return true;
  };

  // Large impact explosion: particle burst, expanding shockwave, a column of
  // flame and smoke, a hot point light, and physics for nearby props.
  // Unit geometries are shared across all explosions (per-flame size goes
  // into mesh scale/userData) so a blast no longer uploads ~23 fresh GPU
  // buffers; only the lightweight materials are created and disposed.
  let expRingGeo = null, expConeGeo = null, expSphereGeo = null;
  function expSharedGeos() {
    if (!expRingGeo) {
      expRingGeo = new THREE.RingGeometry(1, 1.18, 40);
      expConeGeo = new THREE.ConeGeometry(1, 1, 6);
      expSphereGeo = new THREE.SphereGeometry(1, 7, 6);
    }
    return [expRingGeo, expConeGeo, expSphereGeo];
  }

  World.createExplosion = function (x, z, opts) {
    if (!World.scene) return null;
    const options = opts || {};
    const scale = options.scale || 1;
    const y = options.y == null ? CC.heightAt(x, z) + 1 : options.y;
    if (World.particles) {
      World.particles.spawn(x, y, z, Math.round(48 * scale), 0xff8a24, 2.4 * scale);
      World.particles.spawn(x, y + 2, z, Math.round(28 * scale), 0x3f4140, 1.6 * scale);
      World.particles.spawn(x, y + 1, z, Math.round(18 * scale), 0xffefc2, 1.5 * scale);
    }

    const group = new THREE.Group();
    group.position.set(x, y, z);
    World.scene.add(group);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd28a, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false
    });
    const sharedGeos = expSharedGeos();
    const ring = new THREE.Mesh(sharedGeos[0], ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.18;
    group.add(ring);

    const fires = [], smokes = [];
    for (let i = 0; i < 10; i++) {
      const h = U.randRange(Math.random, 4, 10) * scale;
      const radius = U.randRange(Math.random, 0.8, 1.8) * scale;
      const m = new THREE.Mesh(
        sharedGeos[1],
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xffe178 : i % 3 === 1 ? 0xff9a2e : 0xff5b20,
          transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending,
          depthWrite: false, fog: false
        })
      );
      m.scale.set(radius, h, radius);
      const a = Math.random() * Math.PI * 2, r = Math.random() * 3.2 * scale;
      m.position.set(Math.cos(a) * r, h * 0.5, Math.sin(a) * r);
      m.userData = { phase: Math.random() * Math.PI * 2, base: h, radius: radius, x: m.position.x, z: m.position.z };
      group.add(m); fires.push(m);
    }
    for (let i = 0; i < 12; i++) {
      const radius = U.randRange(Math.random, 1.3, 3.2) * scale;
      const m = new THREE.Mesh(
        sharedGeos[2],
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0x6b6c68 : 0x34373a,
          transparent: true, opacity: 0.55, depthWrite: false, fog: false
        })
      );
      m.scale.setScalar(radius);
      const a = Math.random() * Math.PI * 2, r = Math.random() * 4.5 * scale;
      m.position.set(Math.cos(a) * r, U.randRange(Math.random, 4, 16) * scale, Math.sin(a) * r);
      m.userData = {
        phase: Math.random() * Math.PI * 2, radius: radius,
        base: m.position.y, x: m.position.x, z: m.position.z, rise: U.randRange(Math.random, 0.6, 1.5)
      };
      group.add(m); smokes.push(m);
    }
    const light = new THREE.PointLight(0xff7a2a, 10 * scale, 95 * scale, 2);
    light.position.y = 4 * scale;
    group.add(light);

    const blastRadius = 16 * scale;
    for (let i = 0; i < World.destructibles.length; i++) {
      const d = World.destructibles[i];
      if (!d.alive) continue;
      const dx = d.x - x, dz = d.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist < blastRadius && dist > 0.01) {
        World.knockDown(d, dx / dist, dz / dist, U.clamp(1.8 - dist / blastRadius, 0.4, 1.8) * scale);
      }
    }
    if (CC.Audio && CC.Audio.explosion) CC.Audio.explosion();

    const explosion = {
      group: group, ring: ring, light: light, fires: fires, smokes: smokes,
      x: x, y: y, z: z, scale: scale, t: 0, duration: options.duration || 22
    };
    World.explosions.push(explosion);
    return explosion;
  };

  // Sample the actual road centreline across a bridge span so rails and
  // barriers can follow the road contour instead of cutting straight across.
  function bridgeRoadInfo(s) {
    if (s._railInfo) return s._railInfo;
    const road = (CC.roadDefs && CC.roadDefs[s.roadIndex]) || null;
    const dx = s.bx - s.ax, dz = s.bz - s.az;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    const info = {
      road: road, ax: s.ax, az: s.az, dx: dx, dz: dz, len: len,
      ux: ux, uz: uz, rx: uz, rz: -ux,
      roadWidth: (road && road.width) || s.width || 10,
      lats: null
    };
    if (road && road._length && CC.sampleRoad) {
      let s0 = 0, s1 = 0, d0 = Infinity, d1 = Infinity;
      for (let ss = 0; ss <= road._length; ss += 1) {
        const p = CC.sampleRoad(road, ss);
        const da = (p.x - s.ax) * (p.x - s.ax) + (p.z - s.az) * (p.z - s.az);
        const db = (p.x - s.bx) * (p.x - s.bx) + (p.z - s.bz) * (p.z - s.bz);
        if (da < d0) { d0 = da; s0 = ss; }
        if (db < d1) { d1 = db; s1 = ss; }
      }
      if (Math.abs(s1 - s0) < 1) s1 = Math.min(road._length, s0 + len);
      const lats = new Float32Array(101);
      const heights = new Float32Array(101);
      for (let i = 0; i <= 100; i++) {
        const t = i / 100;
        const ss = Math.max(0, Math.min(road._length, s0 + (s1 - s0) * t));
        const p = CC.sampleRoad(road, ss);
        const ex = s.ax + dx * t, ez = s.az + dz * t;
        lats[i] = (p.x - ex) * uz - (p.z - ez) * ux;
        const cx = ex + uz * lats[i], cz = ez - ux * lats[i];
        heights[i] = CC.heightAt ? CC.heightAt(cx, cz) : 0;
      }
      info.lats = lats;
      info.heights = heights;
    }
    s._railInfo = info;
    return info;
  }
  function bridgeLateralAt(info, t) {
    if (!info || !info.lats) return 0;
    const f = Math.max(0, Math.min(1, t)) * 100;
    const i = Math.floor(f), j = Math.min(100, i + 1), k = f - i;
    return info.lats[i] * (1 - k) + info.lats[j] * k;
  }
  function bridgeHeightAt(info, t) {
    if (!info || !info.heights) return 0;
    const f = Math.max(0, Math.min(1, t)) * 100;
    const i = Math.floor(f), j = Math.min(100, i + 1), k = f - i;
    return info.heights[i] * (1 - k) + info.heights[j] * k;
  }
  function bridgeRailOffset(info) {
    return info.roadWidth * 0.5 + 0.10;
  }
  function addBridgeRailObstacles(s, intervals) {
    if (!CC.World || !CC.World.obstacles) return;
    const info = bridgeRoadInfo(s);
    const obs = CC.World.obstacles;
    const edgeHalf = bridgeRailOffset(info);
    // Dense circles so neither a car nor a pedestrian can slip between them.
    const spacing = 1.5;
    const radius = 0.5;
    intervals.forEach(function (part) {
      const lo = part[0], hi = part[1];
      if (!(hi - lo > 0.5)) return;
      const n = Math.max(1, Math.ceil((hi - lo) / spacing));
      for (let i = 0; i <= n; i++) {
        const along = lo + (hi - lo) * i / n;
        const t = Math.max(0, Math.min(1, along / info.len));
        const lat = bridgeLateralAt(info, t);
        const y = bridgeHeightAt(info, t);
        const cx = s.ax + info.dx * t, cz = s.az + info.dz * t;
        [-1, 1].forEach(function (side) {
          const off = lat + side * edgeHalf;
          const x = cx + info.rx * off, z = cz + info.rz * off;
          obs.push({ x: x, z: z, r: radius, y: y, type: 'guardrail' });
        });
      }
    });
  }

  // Rails must stop where another street meets a bridge. A continuous rail
  // would fence off every junction on the long middle crossings, so find the
  // closest approach of each other road and leave a gap around it.
  function bridgeRailLayout(span, len) {
    const threshold = span.width * 0.5 + 7;
    const gapRadius = span.width * 0.5 + 6.5;
    // Keep rails continuous on bridges near sensitive areas (water tower /
    // police station) for a clean safety barrier. North Cross is fixed and
    // needs full guard rails.
    const spanRoad = (CC.roadDefs && CC.roadDefs[span.roadIndex]) || {};
    // Whitelisted crossings always carry continuous rails, even if an
    // editor edit widens the road beyond the declared span width. The rails
    // themselves are sliced along the bridge profile so they follow the road
    // contour on every arch, ramp and curve.
    if (spanRoad.name === 'South Cross' || spanRoad.name === 'Main Street' ||
        spanRoad.name === 'North Cross' || spanRoad.name === 'MAIN STREET BRIDGE') {
      return { gaps: [], intervals: [[0, len]] };
    }
    // If the road is wider than the bridge, leave a full gap at the connection
    // point so guardrails don't overlap the bridge structure.
    if (spanRoad.width && spanRoad.width > span.width) {
      return { gaps: [[0, len]], intervals: [] };
    }
    const centers = [];
    (CC.roadSegments || []).forEach(function (other) {
      if (other.roadIndex === span.roadIndex) return;
      const otherLen = Math.hypot(other.bx - other.ax, other.bz - other.az) || 1;
      const steps = Math.max(2, Math.ceil(otherLen / 3));
      let best = null;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const x = other.ax + (other.bx - other.ax) * t;
        const z = other.az + (other.bz - other.az) * t;
        const r = U.distanceToSegment(x, z, span.ax, span.az, span.bx, span.bz);
        if (!best || r.dist < best.dist) best = { dist: r.dist, at: r.t * len };
      }
      if (best && best.dist <= threshold) centers.push(best.at);
    });
    centers.sort(function (a, b) { return a - b; });
    const gaps = [];
    centers.forEach(function (at) {
      const gap = { lo: Math.max(0, at - gapRadius), hi: Math.min(len, at + gapRadius) };
      const last = gaps[gaps.length - 1];
      if (last && gap.lo <= last.hi) last.hi = Math.max(last.hi, gap.hi);
      else gaps.push(gap);
    });
    let intervals = [[0, len]];
    gaps.forEach(function (gap) {
      const next = [];
      intervals.forEach(function (part) {
        if (gap.hi <= part[0] || gap.lo >= part[1]) { next.push(part); return; }
        if (gap.lo > part[0]) next.push([part[0], gap.lo]);
        if (gap.hi < part[1]) next.push([gap.hi, part[1]]);
      });
      intervals = next;
    });
    return {
      gaps: gaps,
      intervals: intervals.filter(function (part) { return part[1] - part[0] >= 4; })
    };
  }

  // A deck slice follows the analytic bridge profile at both ends, so the
  // roadway is a continuous slope rather than a staircase of flat boxes.
  function bridgeDeckSliceGeometry(s, dx, dz, len, t0, t1, halfWidth) {
    const steps = Math.max(1, Math.ceil((t1 - t0) * len / 2));
    const verts = [], indices = [];
    for (let k = 0; k <= steps; k++) {
      const t = t0 + (t1 - t0) * k / steps;
      const wx = s.ax + dx * t * len, wz = s.az + dz * t * len;
      // Match the height the road ribbon actually renders at (mesh ground +
      // bridge lift), not CC.heightAt(), which can differ near the bank by
      // enough to let the concrete deck poke through the pavement.
      const analytic = CC.heightAt ? CC.heightAt(wx, wz) : 0;
      const y = CC.roadMeshGround ? CC.roadMeshGround(wx, wz, analytic, 'paved') - 0.11 : analytic;
      const z = (t - 0.5) * len;
      // Keep the concrete deck just below the road ribbon (which carries the
      // drivable surface +0.11 m). Near the bank the old +0.02 top poked
      // through the pavement and covered the bridge/junction approach with
      // dark concrete.
      verts.push(-halfWidth, y - 0.14, z, halfWidth, y - 0.14, z,
        -halfWidth, y - 0.50, z, halfWidth, y - 0.50, z);
      if (k === 0) continue;
      const a = (k - 1) * 4, b = k * 4;
      indices.push(a, b, b + 1, a, b + 1, a + 1);          // top
      indices.push(a + 2, a + 3, b + 3, a + 2, b + 3, b + 2); // bottom
      indices.push(a + 2, b + 2, b, a + 2, b, a);          // left edge
      indices.push(a + 1, b + 1, b + 3, a + 1, b + 3, a + 3); // right edge
    }
    indices.push(0, 2, 3, 0, 3, 1);
    const last = steps * 4;
    indices.push(last, last + 1, last + 3, last, last + 3, last + 2);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Rails and girders are boxes laid along the local +Z axis (the road
  // direction). Tilting each piece by its own elevation change keeps them
  // parallel to the roadway instead of cutting across it.
  function bridgeSlopePiece(s, dx, dz, len, t0, t1, side, offset, yOffset, w, h, mat) {
    const info = bridgeRoadInfo(s);
    const lat0 = bridgeLateralAt(info, t0), lat1 = bridgeLateralAt(info, t1);
    const y0 = bridgeHeightAt(info, t0) + yOffset;
    const y1 = bridgeHeightAt(info, t1) + yOffset;
    const horizontal = (t1 - t0) * len;
    const dy = y1 - y0;
    const x0 = side * offset + lat0, x1 = side * offset + lat1;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, Math.hypot(horizontal, dy, x1 - x0) + 0.14), mat);
    m.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, ((t0 + t1) * 0.5 - 0.5) * len);
    m.rotation.order = 'YXZ';
    m.rotation.y = Math.atan2(x1 - x0, horizontal);
    m.rotation.x = -Math.atan2(dy, horizontal);
    m.castShadow = false; m.receiveShadow = true;
    return m;
  }

  // A free-standing rail beam between two local-space points (follows both
  // the horizontal road contour and the vertical bridge profile).
  function addLocalBeam(parent, a, b, thick, mat) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz) || 0.01;
    const m = new THREE.Mesh(new THREE.BoxGeometry(thick, thick, len + 0.06), mat);
    m.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5);
    m.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(dx / len, dy / len, dz / len)
    );
    m.castShadow = false; m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  // Shared warm sodium fixtures / light pools for every bridge deck lamp.
  let bridgeLampHeadMat = null, bridgeLampPoolMat = null, bridgeLampGlowMat = null;
  function bridgeLampMaterials() {
    if (bridgeLampHeadMat) return;
    bridgeLampHeadMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8 });
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,238,194,0.95)');
    gr.addColorStop(0.42, 'rgba(255,220,150,0.48)');
    gr.addColorStop(0.75, 'rgba(255,211,134,0.16)');
    gr.addColorStop(1, 'rgba(255,205,120,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
    bridgeLampPoolMat = new THREE.MeshBasicMaterial({
      map: tex, color: 0xffdca4, transparent: true, opacity: 0.12,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    });
    bridgeLampGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffe2a8, transparent: true, opacity: 0.24,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    });
  }
  // Add one street lamp to a bridge/deck group. Local +Z is aimed across the
  // roadway toward the centreline (side +1 = right/east, -1 = left/west).
  function addBridgeStreetLamp(parent, x, y, z, side, opts) {
    opts = opts || {};
    bridgeLampMaterials();
    const H = opts.height || 7.2;
    const armLen = opts.armLength || 2.4;
    const rig = new THREE.Group();
    rig.name = 'BridgeStreetLamp';
    rig.position.set(x, y, z);
    rig.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    const poleMat = getMat('bridgeLampPole', 0x4d565b);
    rig.add(box(0.18, H, 0.18, poleMat, 0, H * 0.5, 0));
    rig.add(box(0.44, 0.30, 0.44, poleMat, 0, 0.15, 0));
    rig.add(box(0.12, 0.12, armLen, poleMat, 0, H - 0.08, armLen * 0.5));
    rig.add(box(0.72, 0.14, 1.05, getMat('bridgeLampHousing', 0x353d42), 0, H - 0.10, armLen));
    rig.add(box(0.86, 0.12, 1.14, bridgeLampHeadMat, 0, H - 0.22, armLen));
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.54, 7, 5), bridgeLampGlowMat);
    glow.position.set(0, H - 0.34, armLen);
    glow.scale.set(1.25, 0.46, 1.0);
    rig.add(glow);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bridgeLampPoolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.075, armLen * 0.9);
    const across = Math.max(5.5, Math.min(9.0, (opts.roadWidth || 11) * 0.72));
    pool.scale.set(opts.poolAlong || 11.5, across, 1);
    pool.renderOrder = 3;
    rig.add(pool);
    parent.add(rig);
    World.bridgeStreetLamps = (World.bridgeStreetLamps || 0) + 1;
    return rig;
  }
  function addBridgeStreetLightsAlong(parent, s, info, len, t0, t1, count, opts) {
    if (!(count > 0) || t1 <= t0 || len <= 0) return;
    const railOff = bridgeRailOffset(info) + 0.34;
    const points = [];
    if (count === 1) {
      points.push({ t: (t0 + t1) * 0.5, side: 1 });
    } else {
      for (let i = 0; i < count; i++) {
        points.push({
          t: t0 + (t1 - t0) * ((i + 0.5) / count),
          side: (i % 2 === 0) ? 1 : -1
        });
      }
    }
    points.forEach(function (pt) {
      const lat = bridgeLateralAt(info, pt.t);
      const deckY = bridgeHeightAt(info, pt.t);
      addBridgeStreetLamp(parent, lat + pt.side * railOff, deckY + 0.04,
        (pt.t - 0.5) * len, pt.side,
        Object.assign({ roadWidth: info.roadWidth || s.width || 10 }, opts || {}));
    });
  }

  // Road ribbons already cover the drivable deck. These meshes add the
  // girders, rails and abutments. Slicing the deck lets it follow the raised
  // road profile and lets the drawbridge leaves lift with the drivable surface.
  function buildBasculeBridge(scene, s) {
    const dx = (s.bx - s.ax) / (Math.hypot(s.bx - s.ax, s.bz - s.az) || 1);
    const dz = (s.bz - s.az) / (Math.hypot(s.bx - s.ax, s.bz - s.az) || 1);
    const len = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
    const g = new THREE.Group();
    g.position.set((s.ax + s.bx) * 0.5, 0, (s.az + s.bz) * 0.5);
    g.rotation.y = Math.atan2(dx, dz);
    const concrete = getMat('bridgeConcrete', 0x8d9290, { map: CC.TextureGenerator ? CC.TextureGenerator.concrete() : null });
    const steel = getMat('bridgeSteel', 0x535b60);
    const rail = getMat('bridgeRail', 0xb9c0bd);
    const asphalt = getMat('roadPaved', 0xffffff, { map: CC.TextureGenerator ? CC.TextureGenerator.asphalt ? CC.TextureGenerator.asphalt() : null : null });
    const stripe = getMat('roadStripe', 0xe2d06a);
    const wood = getMat('bridgeWood', 0x6d5135);
    const info = bridgeRoadInfo(s);
    const railOff = bridgeRailOffset(info);

    const deckYAt = function (t) { return bridgeHeightAt(info, t); };
    // Rail point in the bridge group's local frame (follows road contour).
    const railPointAt = function (t, side, height) {
      const lat = bridgeLateralAt(info, t);
      return {
        x: lat + side * railOff,
        y: bridgeHeightAt(info, t) + height,
        z: (t - 0.5) * len
      };
    };
    const ws = s.waterStart == null ? len * 0.3 : s.waterStart;
    const we = s.waterEnd == null ? len * 0.7 : s.waterEnd;
    const channelMid = (ws + we) * 0.5;
    const leafLen = Math.max(4, (we - ws) * 0.5 - 0.4);
    const leftHinge = channelMid - leafLen;
    const rightHinge = channelMid + leafLen;
    const deckW = s.width * 0.5 + 0.7;

    function addFixedSegment(t0, t1) {
      const segLen = (t1 - t0) * len;
      const sliceCount = Math.max(1, Math.ceil(segLen / 3));
      // Slice the fixed approach so its concrete deck, asphalt cap and stripe
      // follow the curved road contour and the smooth arched height profile
      // instead of cutting straight across it (which buried the roadway and
      // made walkers and cars sink into the high mid-ramp section).
      for (let si = 0; si < sliceCount; si++) {
        const ta = t0 + (t1 - t0) * (si / sliceCount);
        const tb = t0 + (t1 - t0) * ((si + 1) / sliceCount);
        const tm = (ta + tb) * 0.5;
        const za = (ta - 0.5) * len, zb = (tb - 0.5) * len;
        const dzs = zb - za;
        const y0 = bridgeHeightAt(info, ta), y1 = bridgeHeightAt(info, tb);
        const ymid = (y0 + y1) * 0.5;
        const latMid = bridgeLateralAt(info, tm);
        const sliceLen = Math.hypot(dzs, y1 - y0) + 0.08;
        const tilt = -Math.atan2(y1 - y0, Math.abs(dzs) || 1);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(s.width + 1.4, 0.6, sliceLen), concrete);
        slab.position.set(latMid, ymid - 0.33, (za + zb) * 0.5);
        slab.rotation.x = tilt;
        slab.receiveShadow = true; g.add(slab);
        const top = new THREE.Mesh(new THREE.BoxGeometry(s.width + 0.4, 0.14, sliceLen), asphalt);
        top.position.set(latMid, ymid - 0.01, (za + zb) * 0.5);
        top.rotation.x = tilt; top.receiveShadow = true; g.add(top);
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, sliceLen * 0.9), stripe);
        line.position.set(latMid, ymid + 0.04, (za + zb) * 0.5);
        line.rotation.x = tilt; g.add(line);
      }
      [-1,1].forEach(function(side){
        // Continuous double guardrails with posts, hugging the curved road
        // edge and the vertical bridge profile over the whole fixed approach.
        const railSegs = Math.max(1, Math.ceil(segLen / 3));
        [[1.08, 0.18], [0.62, 0.18]].forEach(function (railDef) {
          for (let k = 0; k < railSegs; k++) {
            const ta = t0 + (t1 - t0) * (k / railSegs);
            const tb = t0 + (t1 - t0) * ((k + 1) / railSegs);
            const beam = addLocalBeam(g, railPointAt(ta, side, railDef[0]),
              railPointAt(tb, side, railDef[0]), railDef[1], rail);
            beam.name = 'bridgeRail';
            beam.userData.bridgeSpan = s;
          }
        });
        const postCount = Math.max(1, Math.round(segLen / 4));
        for (let pi = 0; pi <= postCount; pi++) {
          const tt = t0 + (t1 - t0) * pi / postCount;
          const p = railPointAt(tt, side, 0.5);
          g.add(box(0.14, 1.2, 0.14, steel, p.x, p.y, p.z));
        }
      });
      // pylons under fixed approaches
      const n = Math.max(1, Math.floor(segLen / 8));
      for (let i = 0; i <= n; i++) {
        const tt = t0 + (t1 - t0) * i / n;
        const wx = s.ax + dx * tt * len, wz = s.az + dz * tt * len;
        const pyTop = bridgeHeightAt(info, tt) - 0.5;
        const groundY = CC.groundHeightAt(wx, wz);
        const h = Math.max(1.2, pyTop - groundY + 0.2);
        [-1,1].forEach(function(side){
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.45,0.55,h,8), concrete);
          p.position.set(side * (s.width * 0.5 - 0.2), groundY + h * 0.5 - 0.1, (tt - 0.5) * len);
          g.add(p);
        });
      }
    }

    addFixedSegment(0, leftHinge / len);
    addFixedSegment(rightHinge / len, 1);
    // Street lights on both fixed bridge approaches.
    const leftApproach = leftHinge;
    const rightApproach = len - rightHinge;
    if (leftApproach > 5) {
      addBridgeStreetLightsAlong(g, s, info, len, 0.06, leftHinge / len - 0.04,
        Math.max(1, Math.min(4, Math.round(leftApproach / 18))));
    }
    if (rightApproach > 5) {
      addBridgeStreetLightsAlong(g, s, info, len, rightHinge / len + 0.04, 0.94,
        Math.max(1, Math.min(4, Math.round(rightApproach / 18))));
    }

    function addLeaf(sideSign) {
      // sideSign -1: left leaf, hinge at leftHinge, extends toward center (+z local)
      // sideSign +1: right leaf, hinge at rightHinge, extends toward center (-z local)
      const hingeT = sideSign < 0 ? leftHinge / len : rightHinge / len;
      const hingeZ = (hingeT - 0.5) * len;
      const hingeY = deckYAt(hingeT);
      const leaf = new THREE.Group();
      leaf.position.set(0, hingeY, hingeZ);
      g.add(leaf);
      const dir = sideSign < 0 ? 1 : -1; // local z direction leaf extends
      const L = leafLen;
      const tEnd = hingeT + dir * L / len;
      const leafMidT = (hingeT + tEnd) * 0.5;
      const leafLat = bridgeLateralAt(info, leafMidT);
      // The deck spans the full fenced footprint so the curved road edge and
      // its edge-mounted guardrail always sit on structure, never in mid-air.
      const deck = new THREE.Mesh(new THREE.BoxGeometry(s.width + 1.4, 0.55, L), concrete);
      deck.position.set(leafLat, -0.28, dir * L * 0.5);
      deck.receiveShadow = true; leaf.add(deck);
      const top = new THREE.Mesh(new THREE.BoxGeometry(s.width + 0.4, 0.14, L - 0.1), asphalt);
      top.position.set(leafLat, 0.04, dir * L * 0.5); top.receiveShadow = true; leaf.add(top);
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, L * 0.7), stripe);
      line.position.set(leafLat, 0.08, dir * L * 0.5); leaf.add(line);
      // Point in the leaf's rotating local frame (relative to the hinge).
      const leafRailPointAt = function (t, side, height) {
        const lat = bridgeLateralAt(info, t);
        return {
          x: lat + side * railOff,
          y: bridgeHeightAt(info, t) - hingeY + height,
          z: (t - hingeT) * len
        };
      };
      // truss railings follow the curved road edge and stay flush with the
      // fixed approach rails at both hinges.
      [-1,1].forEach(function(side){
        const leafSegs = Math.max(2, Math.ceil(L / 3));
        [[1.08, 0.18], [0.62, 0.18]].forEach(function (railDef) {
          for (let k = 0; k < leafSegs; k++) {
            const ta = hingeT + (tEnd - hingeT) * (k / leafSegs);
            const tb = hingeT + (tEnd - hingeT) * ((k + 1) / leafSegs);
            const beam = addLocalBeam(leaf, leafRailPointAt(ta, side, railDef[0]),
              leafRailPointAt(tb, side, railDef[0]), railDef[1], rail);
            beam.name = 'bridgeRail';
            beam.userData.bridgeSpan = s;
          }
        });
        for (let i = 0; i <= 4; i++) {
          const tt = hingeT + (tEnd - hingeT) * (i / 4);
          const p = leafRailPointAt(tt, side, 0.5);
          leaf.add(box(0.14, 1.2, 0.14, steel, p.x, p.y, p.z));
        }
      });
      // A pair of street lights rides on each moving leaf so the deck stays
      // illuminated even while the bascule span is raised.
      {
        const lightT = hingeT + (tEnd - hingeT) * 0.58;
        const lightLat = bridgeLateralAt(info, lightT);
        const lightZ = (lightT - hingeT) * len;
        [-1, 1].forEach(function (side) {
          addBridgeStreetLamp(leaf, lightLat + side * (railOff + 0.34), 0.05, lightZ, side, {
            roadWidth: info.roadWidth || s.width || 10,
            height: 6.8, armLength: 2.2, poolAlong: 7.5
          });
        });
      }
      // counterweight / pivot housing - keep clear of roadway
      const cw = new THREE.Mesh(new THREE.BoxGeometry(s.width + 1.8, 2.0, 2.2), concrete);
      cw.position.set(0, -1.25, -dir * 1.6); leaf.add(cw);
      const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.5,s.width+2.0,10), steel);
      pivot.rotation.z = Math.PI/2; pivot.position.set(0,-0.05,0); leaf.add(pivot);

      if (CC.Drawbridges) CC.Drawbridges.registerBasculeLeaf(leaf, s, sideSign);
    }
    addLeaf(-1);
    addLeaf(1);
    addBridgeRailObstacles(s, [[0, len]]);

    // fenders and marine signals - keep to water channel only, avoid roadway/debris
    const fz0 = (ws/len - 0.5) * len + 1.2;
    const fz1 = (we/len - 0.5) * len - 1.2;
    const roadName = (CC.roadDefs && CC.roadDefs[s.roadIndex] && CC.roadDefs[s.roadIndex].name) || '';
    // Fenders on these spans created long rectangular artifacts across the river.
    const allowFenders = roadName !== 'Cul-de-sac South' && !s.bascule;
    if (allowFenders && fz1 > fz0 + 1) {
      [-1,1].forEach(function(side){
        const f = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, (fz1-fz0)), wood);
        f.position.set(side * (s.width * 0.5 + 2.6), 0.8, (fz0+fz1)*0.5);
        f.receiveShadow = true; g.add(f);
      });
    }
    const redMat = new THREE.MeshBasicMaterial({ color: 0xff3333 });
    const greenMat = new THREE.MeshBasicMaterial({ color: 0x44ff66 });
    s._marineLights = [];
    [-1,1].forEach(function(side){
      [fz0 + 0.7, fz1 - 0.7].forEach(function(zz, idx){
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08,0.08,2.2,6), steel);
        pole.position.set(side * (s.width * 0.5 + 2.6), 2.9, zz); g.add(pole);
        const red = new THREE.Mesh(new THREE.SphereGeometry(0.22,8,6), redMat.clone());
        red.position.set(side * (s.width * 0.5 + 2.6), 4.0, zz); g.add(red);
        const green = new THREE.Mesh(new THREE.SphereGeometry(0.22,8,6), greenMat.clone());
        green.position.set(side * (s.width * 0.5 + 2.6), 4.0, zz); green.visible = false; g.add(green);
        s._marineLights.push({ red:red, green:green });
      });
    });

    scene.add(g);
  }

  function buildBridges(scene) {
    const spans = CC.bridgeSegments || [];
    World.bridgeRailGaps = 0;
    if (!spans.length) return;
    const concrete = getMat('bridgeConcrete', 0x8d9290, { map: CC.TextureGenerator ? CC.TextureGenerator.concrete() : null });
    const steel = getMat('bridgeSteel', 0x535b60);
    const rail = getMat('bridgeRail', 0xb9c0bd);
    spans.forEach(function (s) {
      if (s.bascule) { buildBasculeBridge(scene, s); return; }
      const dx = (s.bx - s.ax) / (Math.hypot(s.bx - s.ax, s.bz - s.az) || 1);
      const dz = (s.bz - s.az) / (Math.hypot(s.bx - s.ax, s.bz - s.az) || 1);
      const len = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
      const layout = bridgeRailLayout(s, len);
      World.bridgeRailGaps += layout.gaps.length;
      const info = bridgeRoadInfo(s);
      const railOff = bridgeRailOffset(info);
      const g = new THREE.Group();
      g.position.set((s.ax + s.bx) * 0.5, 0, (s.az + s.bz) * 0.5);
      g.rotation.y = Math.atan2(dx, dz);
      // Street lights along the bridge deck, alternating sides so both lanes
      // are washed by the warm sodium pools.
      const bridgeLampCount = Math.max(2, Math.min(8, Math.round(len / 18)));
      addBridgeStreetLightsAlong(g, s, info, len, 0.08, 0.92, bridgeLampCount);
      // 4.5 m slices keep the analytic slope smooth while cutting moving
      // drawbridge pieces (and their post/rail children) by almost half.
      const slices = Math.max(2, Math.ceil(len / 4.5));
      for (let i = 0; i < slices; i++) {
        const t0 = i / slices, t1 = (i + 1) / slices, tm = (t0 + t1) * 0.5;
        const piece = new THREE.Group();
        const deck = new THREE.Mesh(
          bridgeDeckSliceGeometry(s, dx, dz, len, t0, t1, s.width * 0.5 + (s.arch ? 1.1 : 0.6)), concrete);
        deck.receiveShadow = true;
        piece.add(deck);
        const railHere = layout.intervals.some(function (part) {
          return tm * len >= part[0] && tm * len <= part[1];
        });
        [-1, 1].forEach(function (side) {
          piece.add(bridgeSlopePiece(s, dx, dz, len, t0, t1, side,
            s.width * 0.5 + 0.35, -0.42, 0.32, 0.65, steel));
          if (!railHere) return;
          const upperRail = bridgeSlopePiece(s, dx, dz, len, t0, t1, side,
            railOff, 1.08, 0.18, 0.18, rail);
          upperRail.name = 'bridgeRail';
          upperRail.userData.bridgeSpan = s;
          piece.add(upperRail);
          const lowerRail = bridgeSlopePiece(s, dx, dz, len, t0, t1, side,
            railOff, 0.62, 0.18, 0.18, rail);
          lowerRail.name = 'bridgeRail';
          lowerRail.userData.bridgeSpan = s;
          piece.add(lowerRail);
          const posts = Math.max(1, Math.round((t1 - t0) * len / 4));
          for (let j = 0; j <= posts; j++) {
            const tt = t0 + (t1 - t0) * j / posts;
            const lat = bridgeLateralAt(info, tt);
            piece.add(box(0.14, 1.2, 0.14, steel,
              lat + side * railOff, bridgeHeightAt(info, tt) + 0.5,
              (tt - 0.5) * len));
          }
        });
        g.add(piece);
        if (s.drawbridge && CC.Drawbridges) {
          const weight = CC.Drawbridges.weightAt(tm, s);
          if (weight > 0.01) CC.Drawbridges.registerVisual(piece, 0, weight, s);
        }
      }
      addBridgeRailObstacles(s, layout.intervals);
      // Bank abutments reach from the approach deck down to dry land, but stay
      // outside the navigable channel so boats pass beneath the high span.
      const abutRoad = (CC.roadDefs && CC.roadDefs[s.roadIndex]) || {};
      [-1, 1].forEach(function (end) {
        // The Main Street and Harbor bridge ramps end flush with the road on
        // the bank; no full-width concrete cross-slab should sit on the
        // carriageway or protrude above the waterfront junction.
        if (abutRoad.name === 'MAIN STREET BRIDGE' || abutRoad.name === 'HARBOR BRIDGE ROAD') return;
        if (layout.gaps.some(function (gap) {
          return end < 0 ? gap.lo <= 1 : gap.hi >= len - 1;
        })) return;
        const ex = end < 0 ? s.ax : s.bx;
        const ez = end < 0 ? s.az : s.bz;
        const bankY = CC.heightAt(ex, ez);
        const height = bankY + 2.2;
        const z = end * (len * 0.5 + 0.7);
        g.add(box(s.width + 2.2, height, 1.4, concrete, 0, (bankY - 0.8) * 0.5, z));
      });
      // Fixed level decks get visible pylons: North Cross at its regular
      // spacing, content-declared fixed spans (the harbor bridge) at
      // explicit positions that keep the navigation channel clear.
      const spanRoad = (CC.roadDefs && CC.roadDefs[s.roadIndex]) || {};
      const addPylonAt = function (t) {
        const wx = s.ax + dx * t * len, wz = s.az + dz * t * len;
        const deckY = CC.heightAt(wx, wz);
        const groundY = CC.groundHeightAt(wx, wz);
        const h = Math.max(1.4, deckY - groundY + 0.4);
        const py = groundY + h * 0.5 - 0.2;
        const pz = (t - 0.5) * len;
        [-1, 1].forEach(function (side) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, h, 8), concrete);
          p.position.set(side * (s.width * 0.5 - 0.4), py, pz);
          p.castShadow = false; p.receiveShadow = true;
          g.add(p);
          g.add(box(0.9, 0.32, 0.9, steel, side * (s.width * 0.5 - 0.4), deckY - 0.35, pz));
        });
        g.add(box(s.width * 0.9, 0.35, 0.8, steel, 0, deckY - 0.45, pz));
      };
      if (spanRoad.name === 'North Cross') {
        const ws = s.waterStart == null ? 0 : s.waterStart;
        const we = s.waterEnd == null ? len : s.waterEnd;
        const mid = (ws + we) * 0.5;
        const gapHalf = s.lowWaterCrossing ? 8 : 0;
        for (let t = 0.12; t <= 0.88; t += 0.19) {
          const along = t * len;
          if (gapHalf > 0 && Math.abs(along - mid) < gapHalf) continue; // boat gap
          addPylonAt(t);
        }
        // Optional timber fenders at boat gap
        if (s.lowWaterCrossing) {
          const fMat = getMat('bridgeWood', 0x6d5135);
          [-1, 1].forEach(function (side) {
            const fz = (mid - 0.5 * len);
            g.add(box(0.6, 2.2, 2.0, fMat, side * (s.width * 0.5 + 1.6), 0.7, fz - gapHalf - 1.2));
            g.add(box(0.6, 2.2, 2.0, fMat, side * (s.width * 0.5 + 1.6), 0.7, fz + gapHalf + 1.2));
          });
        }
      } else if (s.pylonTs && s.pylonTs.length) {
        // Content-declared fixed spans place their pylons at explicit
        // along-fractions so the navigation channel stays clear.
        s.pylonTs.forEach(addPylonAt);
      }
      // Floating channel marker buoys for low water crossing
      if (s.lowWaterCrossing) {
        const ws = s.waterStart == null ? 0 : s.waterStart;
        const we = s.waterEnd == null ? len : s.waterEnd;
        const mid = (ws + we) * 0.5;
        const buoyDefs = [
          { z: (mid - 14 - 0.5 * len), side: -1, color: 0xe24a3b },
          { z: (mid - 14 - 0.5 * len), side: 1, color: 0x49c45d },
          { z: (mid + 14 - 0.5 * len), side: -1, color: 0xe24a3b },
          { z: (mid + 14 - 0.5 * len), side: 1, color: 0x49c45d }
        ];
        buoyDefs.forEach(function (bd) {
          const bg = new THREE.Group();
          bg.position.set(bd.side * 4.2, 0, bd.z);
          const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 1.2, 8), getMat('buoyBody'+bd.color, bd.color));
          body.position.y = 0.35; bg.add(body);
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,1.3,6), getMat('buoyMast',0x8a9398));
          mast.position.y = 1.25; bg.add(mast);
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16,8,6), new THREE.MeshBasicMaterial({ color: bd.color }));
          beacon.position.y = 1.95; bg.add(beacon);
          bg.userData.buoy = true; bg.userData.phase = Math.random() * Math.PI * 2;
          bg.userData.baseY = CC.SEA_LEVEL || 0;
          g.add(bg);
          if (!World.channelBuoysAnim) World.channelBuoysAnim = [];
          World.channelBuoysAnim.push(bg);
        });
      }
      scene.add(g);
    });
  }

  // Move the baked house that sat directly in front of Harbor Grill east so
  // it lines up directly across North Cross from the roadside bus shelter.
  // Must run before any world/detail stage so the house mesh, colliders,
  // driveway, yard fence, mailbox and clearance checks all follow together.
  function relocateHarborGrillHouse() {
    const homes = World.imageBuildings || [];
    if (!homes.length) return;
    // The bus shelter on the south shoulder of North Cross (PSXDetailPass)
    // sits at x = -87.84, z = -242.6.
    const targetX = -87.84;
    let target = null, best = Infinity;
    for (let i = 0; i < homes.length; i++) {
      const b = homes[i];
      if (!b || b.w > 16 || b.l > 10) continue;
      const d = Math.hypot(b.x + 122.6, b.z + 273.9);
      if (d < best && d < 12) { best = d; target = b; }
    }
    if (!target) return;
    target.x = targetX;
    target.z = -273.9;
    target.forceDriveway = true;
    target.relocatedTo = 'HarborGrillAcrossBusStop';
  }

  // Staged startup description. World.init() runs it synchronously for
  // compatibility; World.initAsync() time-slices the same stages with yields
  // so the loading overlay can paint progress between builds.
  World.buildInitStages = function (scene) {
    World.scene = scene;
    relocateHarborGrillHouse();
    const stages = [];
    const add = function (name, fn) {
      stages.push({ name: 'world:' + name, run: fn });
    };
    add('ne.prepare', function () {
      if (CC.NortheastExpansion && CC.NortheastExpansion.prepare) CC.NortheastExpansion.prepare();
    });
    add('cartelPrepare', function () {
      if (CC.prepareCartelWhiteHouse) {
        try { CC.prepareCartelWhiteHouse(); }
        catch (err) { if (window.console) console.warn('[CartelWhiteHouse] prepare failed:', err); }
      }
    });
    if (!World.imageMode) add('ocean', function () { buildOcean(scene); });
    add('terrain', function () { buildTerrain(scene); });
    add('roads', function () { buildRoads(scene); });
    add('bridges', function () { buildBridges(scene); });
    if (CC.prepareLighthouseComplex) {
      add('lighthousePrepare', function () {
        try { CC.prepareLighthouseComplex(); }
        catch (err) { if (window.console) console.warn('[Lighthouse] prepare failed:', err); }
      });
    }
    if (World.imageMode) {
      add('landmarks', function () { buildLandmarks(scene); });
      add('buildings', function () { buildImageBuildings(scene); });
      add('props', function () { buildImageProps(scene); });
    } else {
      add('props', function () { buildProps(scene); });
    }
    add('gates', function () { buildGates(scene); });
    add('particles', function () { buildParticles(scene); });
    if (CC.Details && CC.Details.buildInitStages) {
      const dStages = CC.Details.buildInitStages(scene);
      for (let i = 0; i < dStages.length; i++) stages.push(dStages[i]);
    } else if (CC.Details) {
      add('details', function () { CC.Details.init(scene); });
    }
    if (CC.NortheastExpansion && CC.NortheastExpansion.buildStages) {
      if (!CC.NortheastExpansion.ready) {
        CC.NortheastExpansion.ready = true;
        const nStages = CC.NortheastExpansion.buildStages(scene);
        for (let i = 0; i < nStages.length; i++) {
          const ns = nStages[i];
          stages.push({
            name: ns.name,
            run: function () {
              try { ns.run(); } catch (err) {
                if (window.console) console.warn('[NortheastExpansion] build failed:', err);
              }
            }
          });
        }
      }
    } else if (CC.NortheastExpansion && CC.NortheastExpansion.build) {
      add('northeast', function () { CC.NortheastExpansion.build(scene); });
    }
    if (CC.buildLighthouseComplex) {
      add('lighthouse', function () {
        try { CC.buildLighthouseComplex(scene); }
        catch (err) { if (window.console) console.warn('[Lighthouse] build failed:', err); }
      });
    }
    if (CC.AssetBuildings) add('assetBuildings', function () { CC.AssetBuildings.flush(scene); });
    if (CC.AssetVegetation) add('assetVegetation', function () { CC.AssetVegetation.flush(scene); });
    if (CC.AssetRocks) add('assetRocks', function () { CC.AssetRocks.flush(scene); });
    // Static props exported from the offline map editor.
    if (CC.buildMapEdits) add('mapEdits', function () { CC.buildMapEdits(scene); });
    // Flush shared PSX building fixtures (AC units, sconces, floodlights,
    // roof vents and additive night light pools) into InstancedMeshes once
    // every building/prop stage has queued its transforms.
    if (CC.PSXBuildings) add('psxBuildings', function () { CC.PSXBuildings.flush(scene); });
    // Coastal oil refinery + 50 m fuel dock + access-road gap patch. Runs
    // before grass generation so the grass mask sees the yard/roads/obstacles.
    if (CC.buildOilRefinery) {
      add('refinery', function () {
        try { CC.buildOilRefinery(scene); }
        catch (err) { if (window.console) console.warn('[OilRefinery] build failed:', err); }
      });
    }
    if (CC.buildCartelWhiteHouse) {
      add('cartelWhiteHouse', function () {
        try { CC.buildCartelWhiteHouse(scene); }
        catch (err) { if (window.console) console.warn('[CartelWhiteHouse] build failed:', err); }
      });
    }
    // Street lamp late pass: every expansion/refinery/cartel road definition
    // now exists, so add lamps and roadway light pools for any roads missed.
    add('lateStreetLamps', function () {
      if (CC.Details && CC.Details.addMissingStreetLamps) {
        try { CC.Details.addMissingStreetLamps(scene); }
        catch (err) { if (window.console) console.warn('[StreetLamps] late pass failed:', err); }
      }
    });
    // Procedural PSX/PS2 grass & coastal foliage (replaces all legacy grass).
    // Built last so its blocked mask / biome queries see every road, trail,
    // building, prop and beach dune in the final scene.
    if (CC.clearRiverPortRoadObstacles) {
      add('riverPortRoadClearance', function () {
        try { CC.clearRiverPortRoadObstacles(); }
        catch (err) { if (window.console) console.warn('[RiverPortRoad] clearance failed:', err); }
      });
    }
    if (CC.buildPSXGrass) add('grass', function () { CC.buildPSXGrass(scene); });
    // Register pads/docks/boardwalk/pier surfaces, then snap every static
    // scenery car flush to its exact surface before StaticBatcher bakes it.
    add('surfacePatches', function () {
      if (CC.rebuildSurfacePatches) CC.rebuildSurfacePatches(scene);
      if (CC.groundStaticParkedCars) CC.groundStaticParkedCars(scene);
    });
    add('cleanupSummary', function () {
      const report = (CC.worldCleanupReport = CC.worldCleanupReport || {});
      const markers = CC.channelMarkers || [];
      const markersOrig = CC.channelMarkersOriginal || markers.length;
      const psx = (CC.PSXGrass && CC.PSXGrass.stats) || {};
      const neFlowers = (CC.NortheastExpansion && CC.NortheastExpansion.northAirportWoods &&
        CC.NortheastExpansion.northAirportWoods.flowers) || 0;
      const psxWild = psx.wildflower || 0;
      const sandGrass = psx.sandHillGrass != null ? psx.sandHillGrass : (psx.dune || 0);
      const pierLen = (CC.OilRefinery && CC.OilRefinery.dockLength) ||
        (CC.OilRefinerySite && CC.OilRefinerySite.dockLength) || 0;
      let portDunes = 0;
      const obstacles = (CC.World && CC.World.obstacles) || [];
      if (CC.inRiverPortZone) {
        for (let i = 0; i < obstacles.length; i++) {
          const o = obstacles[i];
          if (o && o.type === 'dune' && CC.inRiverPortZone(o.x, o.z, 0)) portDunes++;
        }
      }
      const summary = {
        navigationBuoys: {
          count: markers.length,
          original: markersOrig,
          removed: markersOrig - markers.length,
          pattern: 'staggered 50%: pair 1 keep red, pair 2 keep green'
        },
        pierLength: {
          meters: pierLen,
          originalMeters: 50,
          scale: '25%'
        },
        wildflowerInstances: {
          total: psxWild + neFlowers,
          psxGrassTufts: psxWild,
          flowerAssets: neFlowers,
          retainedPercent: 40
        },
        sandHillGrassInstances: {
          count: sandGrass,
          rule: '85-90% sand-hill/dune grass removed (10% retained)'
        },
        portDunesInZone: portDunes
      };
      report.navigationBuoys = markers.length;
      report.navigationBuoysOriginal = markersOrig;
      report.pierLength = pierLen;
      report.wildflowers = psxWild + neFlowers;
      report.psxWildflowerTufts = psxWild;
      report.wildflowerAssets = neFlowers;
      report.sandHillGrass = sandGrass;
      report.portDunes = portDunes;
      CC.worldCleanupSummary = summary;
      if (window.console) console.info('[WorldCleanup] summary:', JSON.stringify(summary));
    });
    return stages;
  };

  World.init = function (scene) {
    const stages = World.buildInitStages(scene);
    if (CC.runStagesSync) return CC.runStagesSync(stages);
    for (let i = 0; i < stages.length; i++) stages[i].run();
    return stages.length;
  };

  World.initAsync = async function (scene, opts) {
    const stages = World.buildInitStages(scene);
    if (CC.runStagesAsync) return CC.runStagesAsync(stages, opts);
    for (let i = 0; i < stages.length; i++) stages[i].run();
    return stages.length;
  };

  World._detailsTimer = 0;
  World.update = function (dt, time) {
    World.time = time;
    if (CC.WindTime) CC.WindTime.value = time;
    if (bridgeLampHeadMat) {
      const bn = CC.Weather && typeof CC.Weather.night === 'number'
        ? Math.max(0, Math.min(1, CC.Weather.night)) : 0.2;
      const bl = 0.24 + 0.76 * bn;
      bridgeLampHeadMat.color.setRGB(bl, bl * 0.86, bl * 0.58);
      if (bridgeLampPoolMat) bridgeLampPoolMat.opacity = 0.07 + 0.48 * bn;
      if (bridgeLampGlowMat) bridgeLampGlowMat.opacity = 0.12 + 0.42 * bn;
    }
    World._detailsTimer -= dt;
    if (CC.Details && World._detailsTimer <= 0) {
      // Sine-driven signs, bulbs and animals do not need 20 Hz. Halving the
      // sweep cuts renderer-side material churn without visible change.
      CC.Details.update(Math.min(0.1, 0.1 - World._detailsTimer), time);
      World._detailsTimer = 0.1;
    }
    if (CC.RetroWater) CC.RetroWater.updateRetroWater(dt, time);
    if (CC.updateDispensaryNeon) CC.updateDispensaryNeon(time);
    if (CC.Details && CC.Details.updatePowerArcs) CC.Details.updatePowerArcs(dt, time);
    if (CC.Details && CC.Details.updateChannelBuoys) {
      // Channel buoy instancing is low-frequency ocean bobbing; 15 Hz looks
      // identical and avoids re-uploading the matrices every frame.
      World._buoyInstTimer = (World._buoyInstTimer || 0) - dt;
      if (World._buoyInstTimer <= 0) {
        World._buoyInstTimer = 0.066;
        CC.Details.updateChannelBuoys(time);
      }
    }
    if (CC.OilRefinery && CC.OilRefinery.update) CC.OilRefinery.update(time);
    if (CC.PSXGrass && CC.PSXGrass.ready) {
      const cam = CC.Game && CC.Game.camera;
      if (cam && cam.position) {
        const ents = World._grassEntities || (World._grassEntities = []);
        ents.length = 0;
        const px = cam.position.x, pz = cam.position.z, R2 = 72 * 72;
        const active = (CC.Game.vehicles && CC.Game.vehicles[CC.Game.activeKey]) || null;
        const addEnt = function (obj, checkAir) {
          const op = obj && (obj.pos || obj.position);
          if (!op || !isFinite(op.x) || !isFinite(op.z)) return;
          const dx = op.x - px, dz = op.z - pz;
          if (dx * dx + dz * dz > R2) return;
          // Ground-bound pedestrians/traffic are already on the surface; only
          // sample terrain height for objects that can fly (the player).
          if (checkAir && op.y != null && isFinite(op.y)) {
            const gy = CC.heightAt(op.x, op.z);
            if (op.y - gy > 4.5 || op.y - gy < -3.5) return;
          }
          ents.push(obj);
        };
        if (active) addEnt(active, true);
        const N = CC.NPCSystem;
        if (N) {
          if (N.traffic) for (let i = 0; i < N.traffic.length; i++) addEnt(N.traffic[i], false);
          if (N.policeCars) for (let i = 0; i < N.policeCars.length; i++) addEnt(N.policeCars[i], false);
          if (N.pedestrians) for (let i = 0; i < N.pedestrians.length; i++) addEnt(N.pedestrians[i], false);
        }
        const storm = CC.StormSystem && CC.StormSystem.ready ? CC.StormSystem : null;
        const gust = storm
          ? 0.40 + storm.intensity * 0.78 + storm.gust * 0.16 * storm.intensity
          : 0.46 + 0.2 * Math.sin(time * 0.37) + 0.08 * Math.sin(time * 1.21 + 0.7);
        const windDir = storm ? [storm.windDirX, storm.windDirZ] : [0.82, 0.57];
        CC.PSXGrass.setWind(gust, windDir);
        CC.PSXGrass.update(dt, cam, ents);
      }
    }
    if (World.channelBuoysAnim) {
      // Buoy bobbing is low-frequency; 15 Hz sampling is visually identical
      // and avoids evaluating the water-height solver for every buoy per frame.
      World._buoyAnimTimer = (World._buoyAnimTimer || 0) - dt;
      if (World._buoyAnimTimer <= 0) {
        World._buoyAnimTimer = 0.066;
        const v = CC.Game && CC.Game.vehicles ? CC.Game.vehicles[CC.Game.activeKey] : null;
        const px = v && v.pos ? v.pos.x : 0, pz = v && v.pos ? v.pos.z : 0;
        for (let i = 0; i < World.channelBuoysAnim.length; i++) {
          const b = World.channelBuoysAnim[i];
          const dx = b.position.x - px, dz = b.position.z - pz;
          if (dx*dx + dz*dz > 260*260) { b.visible = false; continue; }
          b.visible = true;
          const ph = b.userData.phase || 0;
          b.position.y = CC.RetroWater
            ? CC.RetroWater.waterYFor(b.position.x, b.position.z, time, 0.15)
            : (b.userData.baseY || 0) + Math.sin(time * 1.8 + ph) * 0.12;
          b.rotation.z = CC.RetroWater
            ? Math.sin(time * 1.3 + ph) * 0.05 +
              (CC.RetroWater.getWaterHeight(b.position.x + 1, b.position.z, time) -
               CC.RetroWater.getWaterHeight(b.position.x - 1, b.position.z, time)) * 0.08
            : Math.sin(time * 1.3 + ph) * 0.08;
          b.rotation.x = Math.cos(time * 1.1 + ph) * 0.06;
        }
      }
    }
    for (let i = 0; i < World.challengeGates.length; i++) {
      const g = World.challengeGates[i];
      const pulse = 0.5 + 0.5 * Math.sin(time * 3 + i * 0.8);
      g.ring.material.emissiveIntensity = 0.9 + pulse * 1.1;
      g.inner.material.emissiveIntensity = 0.6 + pulse * 0.8;
      g.beam.material.opacity = 0.08 + pulse * 0.10;
      g.group.rotation.z = Math.sin(time * 0.8 + i) * 0.05;
    }
    for (let ei = World.explosions.length - 1; ei >= 0; ei--) {
      const e = World.explosions[ei];
      e.t += dt;
      const flash = U.clamp(e.t / 0.7, 0, 1);
      const fade = U.clamp((e.duration - e.t) / 4, 0, 1);
      e.ring.scale.setScalar(1 + flash * 15 * e.scale);
      e.ring.material.opacity = Math.max(0, (1 - flash) * 0.85);
      e.light.intensity = (flash < 1 ? 14 * (1 - flash) : 0) * e.scale +
        (2.2 + Math.sin(time * 17 + ei) * 0.8) * fade * e.scale;
      for (let i = 0; i < e.fires.length; i++) {
        const m = e.fires[i], d = m.userData;
        const flick = 0.7 + 0.3 * Math.sin(time * 12 + d.phase);
        m.scale.set(d.radius * flick, d.base * (0.7 + flick * 0.6), d.radius * flick);
        m.position.y = d.base * 0.5 + Math.sin(time * 8 + d.phase) * 0.4;
        m.rotation.z = Math.sin(time * 3 + d.phase) * 0.2;
        m.material.opacity = 0.9 * fade * flick;
      }
      for (let i = 0; i < e.smokes.length; i++) {
        const m = e.smokes[i], d = m.userData;
        m.position.y = d.base + e.t * d.rise * 0.8;
        m.position.x = d.x + Math.sin(time * 0.6 + d.phase) * e.t * 0.25;
        m.position.z = d.z + Math.cos(time * 0.5 + d.phase) * e.t * 0.25;
        m.scale.setScalar(d.radius * (1 + e.t * 0.035));
        m.material.opacity = 0.5 * fade;
      }
      if (World.particles && Math.random() < dt * 12) {
        World.particles.spawn(e.x, e.y + 3 * e.scale, e.z, 3,
          Math.random() < 0.5 ? 0xff8a24 : 0x4a4c4a, 0.9 * e.scale);
      }
      if (e.t >= e.duration) {
        World.scene.remove(e.group);
        const shared = expSharedGeos();
        e.group.traverse(function (o) {
          // Shared unit geometries stay alive for the next explosion.
          if (o.geometry && shared.indexOf(o.geometry) < 0) o.geometry.dispose();
          if (o.material) {
            if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); });
            else o.material.dispose();
          }
        });
        World.explosions.splice(ei, 1);
      }
    }
    for (let i = 0; i < World.destructibles.length; i++) {
      const d = World.destructibles[i];
      if (!d.fallen) continue;
      d.vy -= C.GRAVITY * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.x += (d.vx || 0) * dt;
      d.mesh.position.z += (d.vz || 0) * dt;
      d.mesh.rotation.z += d.spin * dt;
      d.mesh.rotation.x += d.spin * 0.4 * dt;
      const ground = CC.heightAt(d.mesh.position.x, d.mesh.position.z);
      if (d.mesh.position.y < ground + 0.1) {
        d.mesh.position.y = ground + 0.1;
        if (Math.abs(d.vy) < 0.6) { d.fallen = false; d.vy = 0; d.spin = 0; }
        else d.vy *= -0.28;
      }
    }
    if (World.particles) World.particles.update(dt);
  };
})();
