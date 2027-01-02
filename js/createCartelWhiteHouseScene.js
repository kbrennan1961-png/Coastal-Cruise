/* Coastal Cruise - Cartel Del Sol White House compound + connecting road.
 *
 * Export:
 *   const api = createCartelWhiteHouseScene({ scene, position, rotationY, ... })
 * Also wires itself into the main world loader through
 * CC.prepareCartelWhiteHouse / CC.buildCartelWhiteHouse.
 */
(function () {
  'use strict';

  const THREE = window.THREE;
  const CC = window.CC = window.CC || {};
  if (!THREE) return;

  const SITE = { x: 562.90, z: -85.79 };
  const PAD_Y = 3.2;
  const ROT_Y = 1.35;
  const COS = Math.cos(ROT_Y);
  const SIN = Math.sin(ROT_Y);
  const FENCE = 55;
  const BASE_HALF = 60;
  const ROAD_NAME = 'Cartel White House Drive';
  const ROAD_WIDTH = 12;
  const GATE_Z = 55;
  const GATE_HALF = 6;

  const nativeCreateExplosion = CC.World && CC.World.createExplosion
    ? CC.World.createExplosion.bind(CC.World) : null;

  const moduleState = {
    prepared: false,
    route: null,
    roadRef: null,
    preparedRouteRef: null,
    prevGroundAt: null,
    prevHeightAt: null
  };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function localToWorldStatic(lx, lz) {
    return {
      x: SITE.x + lx * COS + lz * SIN,
      z: SITE.z - lx * SIN + lz * COS
    };
  }
  function worldToLocalStatic(x, z) {
    const dx = x - SITE.x, dz = z - SITE.z;
    return { x: dx * COS - dz * SIN, z: dx * SIN + dz * COS };
  }

  /* ------------------------------------------------------------------ */
  /* Connecting road route, terrain carve, clear zone                    */
  /* ------------------------------------------------------------------ */
  function sampleRoadPoint(road, s) {
    if (CC.sampleRoad) return CC.sampleRoad(road, clamp(s, 0, road._length || 0));
    const pts = road.points || [];
    return { x: pts[0][0], z: pts[0][1], dx: 0, dz: 1 };
  }

  function findRoute() {
    const gate = localToWorldStatic(0, GATE_Z);
    const roads = CC.roadDefs || [];
    const nc = roads.find(function (r) { return r && r.name === 'NC 12'; });
    let end = { x: gate.x + SIN * 120, z: gate.z + COS * 120 };
    let endY = 0.9;
    let ncTangent = { x: SIN, z: COS };
    if (nc && nc._length > 8) {
      let nearS = 0, nearD = Infinity;
      for (let s = 0; s <= nc._length; s += 2) {
        const p = sampleRoadPoint(nc, s);
        const d = Math.hypot(p.x - gate.x, p.z - gate.z);
        if (d < nearD) { nearD = d; nearS = s; }
      }
      // Find the point on NC 12 where a straight spur meets it at ~90 deg.
      let bestS = nearS, bestScore = Infinity;
      for (let ds = -70; ds <= 70; ds += 1) {
        const s = clamp(nearS + ds, 0, nc._length);
        const p = sampleRoadPoint(nc, s);
        const vx = p.x - gate.x, vz = p.z - gate.z;
        const d = Math.hypot(vx, vz) || 1;
        const dot = Math.abs((vx * p.dx + vz * p.dz) / d);
        const score = dot * dot * 900 + d * 0.15;
        if (score < bestScore) {
          bestScore = score;
          bestS = s;
          end = { x: p.x, z: p.z };
          ncTangent = { x: p.dx, z: p.dz };
        }
      }
      if (CC.heightAt) endY = CC.heightAt(end.x, end.z);
    }
    const dx = end.x - gate.x, dz = end.z - gate.z;
    const len = Math.hypot(dx, dz) || 1;
    return {
      start: gate,
      end: end,
      len: len,
      ux: dx / len, uz: dz / len,
      nx: dz / len, nz: -dx / len,
      ncTangent: ncTangent,
      startY: PAD_Y,
      endY: endY
    };
  }

  function getRoute() {
    if (!moduleState.route || moduleState.route.roadRef !== CC.roadDefs) {
      if (CC.roadDefs) {
        moduleState.route = findRoute();
        moduleState.route.roadRef = CC.roadDefs;
      }
    }
    if (!moduleState.route) {
      const gate = localToWorldStatic(0, GATE_Z);
      moduleState.route = {
        start: gate,
        end: { x: gate.x + SIN * 120, z: gate.z + COS * 120 },
        len: 120, ux: SIN, uz: COS, nx: COS, nz: -SIN,
        startY: PAD_Y, endY: 0.9, ncTangent: { x: SIN, z: COS },
        roadRef: CC.roadDefs
      };
    }
    return moduleState.route;
  }

  function routeProject(x, z) {
    const r = getRoute();
    const vx = x - r.start.x, vz = z - r.start.z;
    let t = (vx * r.ux + vz * r.uz) / r.len;
    t = clamp(t, 0, 1);
    const px = r.start.x + r.ux * r.len * t;
    const pz = r.start.z + r.uz * r.len * t;
    return { t: t, dist: Math.hypot(x - px, z - pz), y: r.startY + (r.endY - r.startY) * t };
  }

  function isCartelWhiteHouseClearZone(x, z, extra) {
    const dx0 = x - SITE.x, dz0 = z - SITE.z;
    if (dx0 * dx0 + dz0 * dz0 > 360 * 360) return false;
    const e = extra || 0;
    const p = worldToLocalStatic(x, z);
    if (Math.abs(p.x) <= BASE_HALF + e && Math.abs(p.z) <= BASE_HALF + e) return true;
    const rp = routeProject(x, z);
    if (rp.dist <= 18 + e) return true;
    const r = getRoute();
    if (Math.hypot(x - r.end.x, z - r.end.z) <= 32 + e) return true;
    return false;
  }

  // Hook the existing clear-zone predicates so every early vegetation,
  // roadside-prop and map-edit pass leaves the compound and spur clear.
  CC.isCartelWhiteHouseClearZone = isCartelWhiteHouseClearZone;
  if (typeof CC.isSceneryBlocked === 'function') {
    const prevScenery = CC.isSceneryBlocked;
    CC.isSceneryBlocked = function (x, z, extent, margin) {
      if (prevScenery.call(CC, x, z, extent, margin)) return true;
      const e = (extent || 0) + (margin == null ? 0.35 : margin);
      return isCartelWhiteHouseClearZone(x, z, e);
    };
  }
  if (typeof CC.isOilRefineryClearZone === 'function') {
    const prevOil = CC.isOilRefineryClearZone;
    CC.isOilRefineryClearZone = function (x, z, extra) {
      if (prevOil.call(CC, x, z, extra)) return true;
      return isCartelWhiteHouseClearZone(x, z, extra || 0);
    };
  }

  function carvedHeight(x, z, base) {
    // Fast reject: terrain far from the estate and its spur is untouched.
    const dx0 = x - SITE.x, dz0 = z - SITE.z;
    if (dx0 * dx0 + dz0 * dz0 > 360 * 360) return base;
    let h = base;
    // Compound pad with soft outer skirt.
    const p = worldToLocalStatic(x, z);
    const qx = Math.abs(p.x) - BASE_HALF;
    const qz = Math.abs(p.z) - BASE_HALF;
    const dOut = Math.hypot(Math.max(qx, 0), Math.max(qz, 0));
    if (dOut < 22) {
      const w = dOut <= 0 ? 1 : smooth(1 - dOut / 22);
      h = h + (PAD_Y - h) * w;
    }
    // Spur road corridor, wider than the 12 m deck so the terrain mesh is
    // level under both road edges, shoulders, guardrails, palms and lights.
    const rp = routeProject(x, z);
    if (rp.dist < 24) {
      const w = rp.dist <= 12 ? 1 : smooth(1 - (rp.dist - 12) / 12);
      h = h + (rp.y - h) * w;
    }
    return h;
  }

  function prepareCartelWhiteHouse() {
    if (moduleState.prepared) return true;
    if (!CC.roadDefs) return false;
    const route = getRoute();
    let road = CC.roadDefs.find(function (r) { return r && r.name === ROAD_NAME; });
    if (!road) {
      road = {
        name: ROAD_NAME, type: 'paved', width: ROAD_WIDTH, closed: false,
        causewayTex: true, noGuardrails: true, noTraffic: true,
        noNpcCars: true, noPolice: true, noParkedCars: true, points: []
      };
      CC.roadDefs.push(road);
    }
    road.points = [[route.start.x, route.start.z], [route.end.x, route.end.z]];
    road.width = ROAD_WIDTH;
    road.causewayTex = true;
    road.noGuardrails = true;
    road.noTraffic = true;
    road.noNpcCars = true;
    road.noPolice = true;
    road.noParkedCars = true;
    if (CC.buildRoadSegments) CC.buildRoadSegments();

    const prevG = CC.groundHeightAt;
    const prevH = CC.heightAt;
    moduleState.prevGroundAt = prevG;
    moduleState.prevHeightAt = prevH;
    if (typeof prevG === 'function') {
      CC.groundHeightAt = function (x, z) {
        return carvedHeight(x, z, prevG.call(CC, x, z));
      };
    }
    if (typeof prevH === 'function') {
      CC.heightAt = function (x, z) {
        return carvedHeight(x, z, prevH.call(CC, x, z));
      };
    }
    moduleState.prepared = true;
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Factory                                                             */
  /* ------------------------------------------------------------------ */
  function createCartelWhiteHouseScene(context) {
    const ctx = context || {};
    const scene = ctx.scene || (CC.Game && CC.Game.scene);
    if (!scene) return null;
    const pos = {
      x: ctx.position && isFinite(ctx.position.x) ? ctx.position.x : SITE.x,
      z: ctx.position && isFinite(ctx.position.z) ? ctx.position.z : SITE.z
    };
    const yaw = typeof ctx.rotationY === 'number' ? ctx.rotationY : ROT_Y;
    const baseY = typeof ctx.groundY === 'number' ? ctx.groundY : PAD_Y;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const route = ctx.route || (Math.abs(pos.x - SITE.x) < 1 && Math.abs(pos.z - SITE.z) < 1 ? getRoute() : null);
    const obstacles = (CC.World && CC.World.obstacles) || (ctx.worldObstacles || []);

    function toWorld(lx, ly, lz) {
      return new THREE.Vector3(pos.x + lx * cs + lz * sn, baseY + (ly || 0), pos.z - lx * sn + lz * cs);
    }
    function toWorld2(lx, lz) {
      return { x: pos.x + lx * cs + lz * sn, z: pos.z - lx * sn + lz * cs };
    }
    function toLocal(wx, wy, wz) {
      const dx = wx - pos.x, dz = wz - pos.z;
      return {
        x: dx * cs - dz * sn,
        y: (wy == null ? 0 : wy) - baseY,
        z: dx * sn + dz * cs
      };
    }
    function toLocal2(wx, wz) {
      const dx = wx - pos.x, dz = wz - pos.z;
      return { x: dx * cs - dz * sn, z: dx * sn + dz * cs };
    }
    const atMainSite = Math.abs(pos.x - SITE.x) < 1 && Math.abs(pos.z - SITE.z) < 1;

    const siteCenter = { x: pos.x, z: pos.z };
    const gateWorld = { x: pos.x + FENCE * sn, z: pos.z + FENCE * cs };
    const root = new THREE.Group();
    root.name = 'CartelWhiteHouse';
    const frame = new THREE.Group();
    frame.name = 'CartelWhiteHouse_Frame';
    frame.position.set(pos.x, baseY, pos.z);
    frame.rotation.y = yaw;
    root.add(frame);
    scene.add(root);

    /* ---------- PSX materials & procedural textures ---------- */
    function psxApply(mat) {
      mat.onBeforeCompile = function (shader) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          '#include <dithering_fragment>\n' +
          'float cpx = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233))) * 43758.5453);\n' +
          'gl_FragColor.rgb = floor(clamp(gl_FragColor.rgb, 0.0, 1.0) * 24.0 + cpx * 0.5) / 24.0;'
        );
      };
      mat.customProgramCacheKey = function () { return 'cartel-psx-v1'; };
      return mat;
    }
    function lam(color, opts) {
      opts = opts || {};
      const m = new THREE.MeshLambertMaterial({
        color: color == null ? 0xffffff : color,
        map: opts.map || null,
        flatShading: true,
        transparent: !!opts.transparent,
        opacity: opts.opacity == null ? 1 : opts.opacity,
        side: opts.side || THREE.FrontSide,
        alphaTest: opts.alphaTest || 0,
        emissive: opts.emissive == null ? 0x000000 : opts.emissive,
        emissiveIntensity: opts.emissiveIntensity == null ? 1 : opts.emissiveIntensity
      });
      if (opts.psx !== false) psxApply(m);
      return m;
    }
    function basic(color, opts) {
      opts = opts || {};
      return new THREE.MeshBasicMaterial({
        color: color,
        map: opts.map || null,
        transparent: !!opts.transparent,
        opacity: opts.opacity == null ? 1 : opts.opacity,
        alphaTest: opts.alphaTest || 0,
        side: opts.side || THREE.FrontSide,
        depthWrite: opts.depthWrite !== false,
        blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        fog: opts.fog !== false
      });
    }
    function canvasTex(w, h, draw, opts) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      draw(g, w, h);
      const t = new THREE.CanvasTexture(c);
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      t.wrapS = t.wrapT = (opts && opts.repeat === false) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }
    function noiseTex(size, base, variation, lines) {
      return canvasTex(size, size, function (g, w, h) {
        const img = g.createImageData(w, h);
        const d = img.data;
        let seed = 1337;
        function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
        for (let i = 0; i < w * h; i++) {
          const n = Math.floor((rnd() - 0.5) * variation * 2);
          const p = i * 4;
          d[p] = clamp(base[0] + n, 0, 255);
          d[p + 1] = clamp(base[1] + n, 0, 255);
          d[p + 2] = clamp(base[2] + n, 0, 255);
          d[p + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        if (lines) {
          g.strokeStyle = 'rgba(50,45,40,0.25)';
          g.lineWidth = 2;
          for (let y = 0; y < h; y += 32) {
            g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
          }
        }
      });
    }
    const stoneTex = noiseTex(128, [224, 218, 202], 14, true);
    stoneTex.repeat.set(4, 4);
    const creamTex = noiseTex(128, [231, 217, 187], 12, true);
    creamTex.repeat.set(3, 3);
    const concreteTex = noiseTex(128, [150, 150, 143], 22, false);
    concreteTex.repeat.set(4, 4);
    const asphaltTex = noiseTex(128, [62, 64, 67], 24, false);
    asphaltTex.repeat.set(6, 6);
    const grassTex = noiseTex(128, [82, 124, 64], 32, false);
    grassTex.repeat.set(10, 10);
    const soilTex = noiseTex(128, [91, 69, 45], 28, false);
    soilTex.repeat.set(6, 6);
    const chainTex = canvasTex(64, 64, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = '#7f8d92';
      g.lineWidth = 2.4;
      for (let i = -64; i <= 64; i += 16) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke();
        g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke();
      }
    });
    chainTex.repeat.set(3, 4);
    const glowTex = canvasTex(64, 64, function (g, w, h) {
      const gr = g.createRadialGradient(32, 32, 1, 32, 32, 31);
      gr.addColorStop(0, 'rgba(255,246,200,1)');
      gr.addColorStop(0.35, 'rgba(255,215,120,0.55)');
      gr.addColorStop(1, 'rgba(255,180,60,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    }, { repeat: false });
    const floodGlowTex = canvasTex(64, 64, function (g, w, h) {
      const gr = g.createRadialGradient(32, 32, 1, 32, 32, 31);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.35, 'rgba(255,255,255,0.62)');
      gr.addColorStop(0.72, 'rgba(255,255,255,0.22)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    }, { repeat: false });
    floodGlowTex.magFilter = THREE.LinearFilter;
    floodGlowTex.minFilter = THREE.LinearFilter;

    const M = {
      stone: lam(0xffffff, { map: stoneTex }),
      cream: lam(0xffffff, { map: creamTex }),
      concrete: lam(0xffffff, { map: concreteTex }),
      asphalt: lam(0xffffff, { map: asphaltTex }),
      grass: lam(0xffffff, { map: grassTex }),
      soil: lam(0xffffff, { map: soilTex }),
      whiteTrim: lam(0xf2ede0),
      dark: lam(0x25272a),
      darkGlass: lam(0x162a35, { emissive: 0x0b1820 }),
      gold: lam(0xc8a23e, { emissive: 0x2b1e05 }),
      steel: lam(0x7d878c),
      darkSteel: lam(0x40484d),
      olive: lam(0x59613f),
      oliveDark: lam(0x3e452e),
      black: lam(0x161819),
      sandbag: lam(0xb9aa80),
      red: lam(0xa9302a),
      wood: lam(0x513724),
      chain: lam(0xffffff, { map: chainTex, alphaTest: 0.5, side: THREE.DoubleSide, transparent: false }),
      beamCyan: basic(0x54ecff, { transparent: true, opacity: 0.16, additive: true, depthWrite: false, side: THREE.DoubleSide, fog: false }),
      beamRed: basic(0xff3327, { transparent: true, opacity: 0.22, additive: true, depthWrite: false, side: THREE.DoubleSide, fog: false })
    };

    function box(parent, w, h, d, material, x, y, z) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      m.position.set(x || 0, y || 0, z || 0);
      m.castShadow = false; m.receiveShadow = true;
      parent.add(m);
      return m;
    }
    function cyl(parent, rt, rb, h, seg, material, x, y, z) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 8), material);
      m.position.set(x || 0, y || 0, z || 0);
      parent.add(m);
      return m;
    }
    function markDynamic(obj) {
      if (!obj) return obj;
      obj.traverse(function (o) {
        o.userData = o.userData || {};
        o.userData.dynamic = true;
      });
      return obj;
    }
    // Collapse the direct opaque child meshes of a dynamic group by material.
    // Animated groups are skipped by StaticBatcher, so this keeps their draw
    // calls low without detaching anything that still needs to move.
    function mergeGroupStaticChildren(group) {
      if (!group || !group.children || group.children.length < 2) return group;
      const buckets = new Map();
      for (let ci = 0; ci < group.children.length; ci++) {
        const child = group.children[ci];
        if (!child.isMesh || child.isInstancedMesh || child.isSkinnedMesh) continue;
        const mat = child.material;
        if (!mat || Array.isArray(mat) || mat.transparent || mat.isShaderMaterial) continue;
        const geo = child.geometry;
        if (!geo || !geo.attributes || !geo.attributes.position ||
            !geo.attributes.normal || !geo.attributes.uv) continue;
        let simple = true;
        for (const name in geo.attributes) {
          if (name !== 'position' && name !== 'normal' && name !== 'uv') { simple = false; break; }
        }
        if (!simple || child.morphTargetInfluences) continue;
        let list = buckets.get(mat);
        if (!list) buckets.set(mat, list = []);
        list.push(child);
      }
      buckets.forEach(function (list, mat) {
        if (list.length < 2) return;
        const parts = [];
        let total = 0;
        for (let i = 0; i < list.length; i++) {
          const child = list[i];
          const src = child.geometry;
          let geo;
          try { geo = src.index ? src.toNonIndexed() : src; }
          catch (e) { continue; }
          const pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv;
          if (!pos || !nrm || !uv || nrm.count < pos.count || uv.count < pos.count) {
            if (geo !== src) geo.dispose();
            continue;
          }
          child.updateMatrix();
          parts.push({ geo: geo, src: src, count: pos.count, matrix: child.matrix, child: child });
          total += pos.count;
        }
        if (parts.length < 2) {
          for (let i = 0; i < parts.length; i++) if (parts[i].geo !== parts[i].src) parts[i].geo.dispose();
          return;
        }
        const positions = new Float32Array(total * 3);
        const normals = new Float32Array(total * 3);
        const uvs = new Float32Array(total * 2);
        const normalMatrix = new THREE.Matrix3();
        const v = new THREE.Vector3();
        let offset = 0, castShadow = false, receiveShadow = false;
        for (let p = 0; p < parts.length; p++) {
          const part = parts[p];
          const pa = part.geo.attributes.position.array;
          const na = part.geo.attributes.normal.array;
          const ua = part.geo.attributes.uv.array;
          const count = part.count, mat4 = part.matrix;
          normalMatrix.getNormalMatrix(mat4);
          if (part.child.castShadow) castShadow = true;
          if (part.child.receiveShadow) receiveShadow = true;
          for (let i = 0; i < count; i++) {
            const o = i * 3, t = (offset + i) * 3, q = (offset + i) * 2;
            v.set(pa[o], pa[o + 1], pa[o + 2]).applyMatrix4(mat4);
            positions[t] = v.x; positions[t + 1] = v.y; positions[t + 2] = v.z;
            v.set(na[o], na[o + 1], na[o + 2]).applyMatrix3(normalMatrix);
            if (v.lengthSq() > 1e-12) v.normalize(); else v.set(0, 1, 0);
            normals[t] = v.x; normals[t + 1] = v.y; normals[t + 2] = v.z;
            uvs[q] = ua[i * 2]; uvs[q + 1] = ua[i * 2 + 1];
          }
          offset += count;
          if (part.geo !== part.src) part.geo.dispose();
        }
        const mergedGeo = new THREE.BufferGeometry();
        mergedGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        mergedGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
        mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        mergedGeo.computeBoundingSphere();
        const merged = new THREE.Mesh(mergedGeo, mat);
        merged.castShadow = castShadow;
        merged.receiveShadow = receiveShadow;
        merged.userData.dynamic = true;
        for (let i = 0; i < parts.length; i++) {
          const child = parts[i].child;
          if (child.parent === group) group.remove(child);
        }
        group.add(merged);
      });
      return group;
    }
    function addBeamBetween(parent, a, b, thick, mat) {
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const len = Math.hypot(dx, dy, dz) || 0.05;
      const m = new THREE.Mesh(new THREE.BoxGeometry(thick, thick, len), mat);
      m.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(dx / len, dy / len, dz / len));
      parent.add(m);
      return m;
    }

    const VISOR_CYAN = 0x56f1ff;
    const VISOR_RED = 0xff2e22;

    const state = {
      root: root, frame: frame, scene: scene, pos: pos, yaw: yaw, baseY: baseY, route: route,
      alert: 'PEACEFUL',
      alertTimer: 0,
      gunfireHeat: 0,
      cctvExposure: 0,
      cctvAlarmTimer: 0,
      time: 0,
      hitBoxes: [],
      plants: [],
      guards: [],
      dogs: [],
      jeeps: [],
      wildlife: [],
      floods: [],
      viceFloods: [],
      cams: [],
      missiles: [],
      ownObstacles: [],
      signPanels: [],
      gate: null,
      ironDome: null,
      flowers: [],
      safeNoticeCooldown: 0,
      lastPlayerLocal: { x: 0, z: 0, y: 0 },
      ballroomWomen: 0,
      vehicles: [],
      wehrmachtGuards: [],
      extrasInit: false,
      limoCount: 0,
      sportsCarCount: 0,
      whiteHouseFlagRow: null,
      whiteHouseFlagRowNight: null,
      wildflowers: 0,
      wildflowerTufts: 0
    };

    function addObstacleCircle(lx, lz, r, type, extra) {
      const w = toWorld2(lx, lz);
      const o = Object.assign({ x: w.x, z: w.z, r: r, type: type }, extra || {});
      obstacles.push(o);
      state.ownObstacles.push(o);
      return o;
    }
    function addPerimeterObstacles(cx, cz, hw, hd, r, spacing, type) {
      function edge(x0, z0, x1, z1) {
        const len = Math.hypot(x1 - x0, z1 - z0);
        const n = Math.max(1, Math.ceil(len / spacing));
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          addObstacleCircle(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, r, type);
        }
      }
      edge(cx - hw, cz - hd, cx + hw, cz - hd);
      edge(cx + hw, cz - hd, cx + hw, cz + hd);
      edge(cx + hw, cz + hd, cx - hw, cz + hd);
      edge(cx - hw, cz + hd, cx - hw, cz - hd);
    }
    function addSurfacePatch(lx, lz, hw, hd, topY, patchYaw) {
      if (!CC.addStaticSurfacePatchRect) return;
      const w = toWorld2(lx, lz);
      const worldTop = baseY + topY;
      CC.addStaticSurfacePatchRect(w.x, w.z, hw, hd, worldTop, patchYaw == null ? yaw : patchYaw);
    }
    function addHitBox(boxDef) {
      boxDef.alive = boxDef.alive !== false;
      boxDef.hp = boxDef.hp == null ? 100 : boxDef.hp;
      boxDef.maxHp = boxDef.maxHp == null ? boxDef.hp : boxDef.maxHp;
      state.hitBoxes.push(boxDef);
      return boxDef;
    }
    function burstWorld(x, y, z, count, color, strength, opts) {
      if (CC.World && CC.World.particles) CC.World.particles.spawn(x, y, z, count, color, strength, opts);
    }
    function msg(text, dur) {
      if (CC.Game && CC.Game.showMessage) CC.Game.showMessage(text, dur || 2.8);
    }

    /* ---------- ground, compound floor and paths ---------- */
    {
      // The compound grass is the world terrain itself (same shared ground
      // material/texture as everywhere else); no local grass plane here.
      // Main driveway gate -> mansion steps
      const drive = new THREE.Mesh(new THREE.PlaneGeometry(12, 65), M.asphalt);
      drive.rotation.x = -Math.PI / 2;
      drive.position.set(0, 0.045, 23.5);
      frame.add(drive);
      // Mansion and annex forecourt paving
      const plaza = new THREE.Mesh(new THREE.PlaneGeometry(46, 12), M.concrete);
      plaza.rotation.x = -Math.PI / 2;
      plaza.position.set(-2, 0.05, -10);
      frame.add(plaza);
      const ballPlaza = new THREE.Mesh(new THREE.PlaneGeometry(28, 9), M.concrete);
      ballPlaza.rotation.x = -Math.PI / 2;
      ballPlaza.position.set(32, 0.05, -9.0);
      frame.add(ballPlaza);
      // Low curbs along the driveway
      [-6.25, 6.25].forEach(function (x) {
        box(frame, 0.35, 0.18, 64, M.concrete, x, 0.10, 23.5);
      });
      // Terraced front garden z=-6..+12: soil beds and stone borders only;
      // surrounding grass is the shared world terrain.
      [-1, 1].forEach(function (side) {
        const cx = side * 27;
        const t2 = new THREE.Mesh(new THREE.PlaneGeometry(42, 6.0), M.soil);
        t2.rotation.x = -Math.PI / 2; t2.position.set(cx, 0.07, 3.0); frame.add(t2);
        // Low terrace stone borders
        [-5.8, 0.2, 6.2, 11.8].forEach(function (zz) {
          box(frame, 42, 0.16, 0.28, M.concrete, cx, 0.14, zz);
        });
      });
      // Whole compound walkable pad (keeps feet/cars on top of the finished surface)
      addSurfacePatch(0, 0, BASE_HALF - 0.5, BASE_HALF - 0.5, 0.055);
    }

    /* ---------- Main mansion (White House) at local (0,-28) ---------- */
    (function buildMansion() {
      const g = new THREE.Group();
      g.name = 'CartelWhiteHouse_Mansion';
      g.position.set(0, 0, -28);
      frame.add(g);
      const W = 32, D = 22, H = 11, BASE = 1.0;
      // Plinth and body
      box(g, W + 2.2, BASE, D + 2.2, M.concrete, 0, BASE * 0.5, 0);
      box(g, W, H, D, M.stone, 0, BASE + H * 0.5, 0);
      box(g, W + 1.0, 0.55, D + 1.0, M.whiteTrim, 0, BASE + H + 0.275, 0);
      // Cornice and roof deck
      box(g, W + 1.4, 0.35, D + 1.4, M.whiteTrim, 0, BASE + H + 0.72, 0);
      // Portico: six fluted columns across the front
      const colX = [-12.5, -7.5, -2.5, 2.5, 7.5, 12.5];
      colX.forEach(function (x) {
        box(g, 1.35, 0.45, 1.35, M.whiteTrim, x, BASE + 0.225, 11.6);
        const shaft = cyl(g, 0.46, 0.54, 9.4, 10, M.stone, x, BASE + 0.45 + 4.7, 11.6);
        shaft.name = 'CartelColumn';
        box(g, 1.3, 0.42, 1.3, M.whiteTrim, x, BASE + 10.05, 11.6);
      });
      box(g, 28.6, 1.15, 4.8, M.whiteTrim, 0, BASE + 10.78, 9.9);
      // Pediment triangle (front & back faces + sloping top boxes)
      const pedShape = new THREE.Shape();
      pedShape.moveTo(-14.5, 0); pedShape.lineTo(14.5, 0); pedShape.lineTo(0, 4.4); pedShape.closePath();
      const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 2.2, bevelEnabled: false });
      const ped = new THREE.Mesh(pedGeo, M.stone);
      ped.position.set(0, BASE + 11.35, 6.8);
      g.add(ped);
      const pedRoofL = box(g, 15.8, 0.28, 2.6, M.whiteTrim, -7.25, BASE + 13.5, 7.9);
      pedRoofL.rotation.z = 0.29;
      const pedRoofR = box(g, 15.8, 0.28, 2.6, M.whiteTrim, 7.25, BASE + 13.5, 7.9);
      pedRoofR.rotation.z = -0.29;
      // Steps from the garden up to the portico (raised walkable patches)
      for (let i = 0; i < 5; i++) {
        const stepH = 0.2 * (i + 1);
        const stepZ = 13.6 - i * 1.0;
        box(g, 19 + i * 1.1, stepH, 1.1, M.concrete, 0, stepH * 0.5, stepZ);
        addSurfacePatch(0, -28 + stepZ, (19 + i * 1.1) * 0.5, 0.55, stepH);
      }
      addSurfacePatch(0, -28 + 10.6, 12.2, 1.5, BASE);
      // Front door + gold trim
      box(g, 3.6, 5.0, 0.25, M.whiteTrim, 0, BASE + 2.5, D * 0.5 + 0.14);
      box(g, 3.0, 4.4, 0.22, M.wood, 0, BASE + 2.2, D * 0.5 + 0.29);
      box(g, 0.14, 4.4, 0.24, M.gold, 0, BASE + 2.2, D * 0.5 + 0.31);
      [-0.75, 0.75].forEach(function (x) {
        cyl(g, 0.06, 0.06, 0.35, 6, M.gold, x, BASE + 2.2, D * 0.5 + 0.34).rotation.x = Math.PI / 2;
      });
      // Shuttered windows, front and sides, two floors
      function windowAt(x, y, z, ry, w, h) {
        const wg = new THREE.Group();
        wg.position.set(x, y, z);
        wg.rotation.y = ry || 0;
        box(wg, w + 0.32, h + 0.32, 0.12, M.whiteTrim, 0, 0, 0);
        box(wg, w, h, 0.14, M.darkGlass, 0, 0, 0.02);
        box(wg, 0.09, h, 0.16, M.whiteTrim, 0, 0, 0.04);
        box(wg, w, 0.09, 0.16, M.whiteTrim, 0, 0, 0.04);
        [-1, 1].forEach(function (s) {
          box(wg, w * 0.38, h, 0.12, M.darkSteel, s * (w * 0.5 + w * 0.2), 0, 0.03);
        });
        g.add(wg);
      }
      for (let fl = 0; fl < 2; fl++) {
        const wy = BASE + 2.6 + fl * 4.6;
        for (let k = 0; k < 6; k++) {
          const wx = -12.5 + k * 5.0;
          if (Math.abs(wx) > 1.8) windowAt(wx, wy, D * 0.5 + 0.09, 0, 1.45, 2.35);
        }
        for (let k = 0; k < 4; k++) {
          const wz = -7.5 + k * 5.0;
          windowAt(-W * 0.5 - 0.08, wy, wz, -Math.PI / 2, 1.45, 2.35);
          windowAt(W * 0.5 + 0.08, wy, wz, Math.PI / 2, 1.45, 2.35);
        }
      }
      // Roof balustrade
      const balY = BASE + H + 1.18;
      box(g, W + 1.0, 0.18, 0.22, M.whiteTrim, 0, balY, D * 0.5 + 0.55);
      box(g, W + 1.0, 0.18, 0.22, M.whiteTrim, 0, balY, -D * 0.5 - 0.55);
      box(g, 0.22, 0.18, D + 1.1, M.whiteTrim, W * 0.5 + 0.55, balY, 0);
      box(g, 0.22, 0.18, D + 1.1, M.whiteTrim, -W * 0.5 - 0.55, balY, 0);
      for (let x = -W * 0.5 - 0.5; x <= W * 0.5 + 0.5; x += 1.8) {
        box(g, 0.22, 1.0, 0.22, M.whiteTrim, x, balY - 0.45, D * 0.5 + 0.55);
        box(g, 0.22, 1.0, 0.22, M.whiteTrim, x, balY - 0.45, -D * 0.5 - 0.55);
      }
      for (let z = -D * 0.5 - 0.45; z <= D * 0.5 + 0.45; z += 1.8) {
        box(g, 0.22, 1.0, 0.22, M.whiteTrim, W * 0.5 + 0.55, balY - 0.45, z);
        box(g, 0.22, 1.0, 0.22, M.whiteTrim, -W * 0.5 - 0.55, balY - 0.45, z);
      }
      // Sandbagged roof emplacements
      [[-11, -6], [11, -6], [-11, 6], [11, 6]].forEach(function (p) {
        const eg = new THREE.Group();
        eg.position.set(p[0], BASE + H + 0.9, p[1]);
        for (let row = 0; row < 2; row++) {
          for (let i = 0; i < 5; i++) {
            const b = box(eg, 1.05, 0.38, 0.62, M.sandbag, -2.1 + i * 1.05, 0.19 + row * 0.33, Math.sin(i * 1.7) * 0.12);
            b.rotation.y = (i % 2 ? 0.12 : -0.1);
          }
        }
        [-1.9, 1.9].forEach(function (x) {
          box(eg, 0.6, 0.8, 0.6, M.sandbag, x, 0.4, 0.2);
        });
        const gun = box(eg, 0.16, 0.16, 2.2, M.black, 0, 0.85, 1.0);
        gun.rotation.x = -0.12;
        cyl(eg, 0.07, 0.07, 1.4, 5, M.black, 0, 0.84, 2.4).rotation.x = Math.PI / 2;
        g.add(eg);
      });
      // Mansion solid footprint + hit box
      addPerimeterObstacles(0, -28, W * 0.5 + 0.4, D * 0.5 + 0.4, 0.9, 1.5, 'cartel_building');
      addHitBox({
        kind: 'solid', cx: 0, cy: BASE + H * 0.5 + 1.0, cz: -28,
        hx: W * 0.5 + 0.7, hy: H * 0.5 + 1.0, hz: D * 0.5 + 0.7, hp: Infinity, damageScale: 0
      });
    })();

    /* ---------- Annex: Big Beautiful Ballroom at local (+32,-22) ---------- */
    (function buildBallroom() {
      const g = new THREE.Group();
      g.name = 'CartelWhiteHouse_Ballroom';
      g.position.set(32, 0, -22);
      frame.add(g);
      const W = 24, D = 18, H = 9, BASE = 0.7;
      box(g, W + 1.6, BASE, D + 1.6, M.concrete, 0, BASE * 0.5, 0);
      box(g, W, H, D, M.cream, 0, BASE + H * 0.5, 0);
      box(g, W + 1.2, 0.45, D + 1.2, M.whiteTrim, 0, BASE + H + 0.22, 0);
      box(g, W + 1.8, 0.25, D + 1.8, M.gold, 0, BASE + H + 0.55, 0);
      // Rooftop rainbow from Poly by Google (IronEqual, CC BY 4.0), baked
      // offline into js/RainbowAssets.js. Centered on the gold roof cap,
      // scaled to 16 m wide so it frames the 24 m ballroom roof.
      (function buildRooftopRainbow() {
        const loader = CC.AssetLoader;
        const rec = loader && loader.models && loader.models.rainbow;
        if (!rec || !rec.parts || typeof loader.geometry !== 'function') return;
        const rainbow = new THREE.Group();
        rainbow.name = 'BigBeautifulBallroom_RooftopRainbow';
        const rawW = (rec.bounds.max[0] - rec.bounds.min[0]) || 389.15;
        const s = 16.0 / rawW;
        rec.parts.forEach(function (part, i) {
          const col = part.color == null ? 0xffffff : (Number(part.color) >>> 0);
          const mat = new THREE.MeshLambertMaterial({
            color: col,
            side: THREE.DoubleSide,
            flatShading: false,
            emissive: col,
            emissiveIntensity: 0.2
          });
          if (typeof psxApply === 'function') psxApply(mat);
          const mesh = new THREE.Mesh(loader.geometry(part), mat);
          mesh.name = 'BallroomRainbowBand' + i;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData = mesh.userData || {};
          mesh.userData.dynamic = true;
          rainbow.add(mesh);
        });
        const roofTop = BASE + H + 0.55 + 0.125;
        rainbow.position.set(0, roofTop + 0.02, 0);
        rainbow.scale.setScalar(s);
        g.add(rainbow);
        markDynamic(rainbow);
        state.ballroomRainbow = rainbow;
      })();
      // Pilasters and gold cornice band
      for (let x = -10; x <= 10; x += 4) {
        box(g, 0.75, H - 0.5, 0.35, M.whiteTrim, x, BASE + H * 0.5, D * 0.5 + 0.12);
      }
      box(g, W + 0.3, 0.35, 0.3, M.gold, 0, BASE + H - 1.1, D * 0.5 + 0.16);
      // Double gold-trimmed doors
      box(g, 5.8, 4.6, 0.3, M.whiteTrim, 0, BASE + 2.35, D * 0.5 + 0.2);
      [-1.35, 1.35].forEach(function (x) {
        box(g, 2.5, 4.1, 0.26, M.wood, x, BASE + 2.2, D * 0.5 + 0.35);
        box(g, 2.2, 0.18, 0.3, M.gold, x, BASE + 3.9, D * 0.5 + 0.38);
        box(g, 2.2, 0.18, 0.3, M.gold, x, BASE + 1.0, D * 0.5 + 0.38);
        box(g, 0.18, 3.2, 0.3, M.gold, x, BASE + 2.2, D * 0.5 + 0.38);
        cyl(g, 0.07, 0.07, 0.52, 6, M.gold, x + (x < 0 ? 0.9 : -0.9), BASE + 2.15, D * 0.5 + 0.5);
      });
      box(g, 6.4, 0.3, 1.8, M.gold, 0, BASE + 4.75, D * 0.5 + 0.5);
      // Ballroom windows
      function bw(x) {
        box(g, 2.0, 2.8, 0.16, M.whiteTrim, x, BASE + 3.2, D * 0.5 + 0.12);
        box(g, 1.7, 2.5, 0.18, M.darkGlass, x, BASE + 3.2, D * 0.5 + 0.15);
        box(g, 0.9, 0.12, 0.2, M.gold, x, BASE + 3.2, D * 0.5 + 0.17);
      }
      [-8.6, -5.6, 5.6, 8.6].forEach(bw);
      for (let z = -5; z <= 5; z += 5) {
        box(g, 0.16, 2.8, 2.0, M.whiteTrim, W * 0.5 + 0.12, BASE + 3.2, z);
        box(g, 0.18, 2.5, 1.7, M.darkGlass, W * 0.5 + 0.15, BASE + 3.2, z);
      }
      // Steps
      for (let i = 0; i < 4; i++) {
        const sh = 0.17 * (i + 1);
        const sz = 9.6 + i * 0.9;
        box(g, 7.2 + i * 0.9, sh, 0.95, M.concrete, 0, sh * 0.5, sz);
        addSurfacePatch(32, -22 + sz, (7.2 + i * 0.9) * 0.5, 0.48, sh);
      }
      // Colonnade connecting to the mansion
      box(g, 6.2, 0.55, 3.0, M.whiteTrim, -14.6, 5.9, 0);
      [-16.5, -14.6, -12.7].forEach(function (x) {
        cyl(g, 0.38, 0.43, 5.2, 8, M.stone, x, 3.1, 0);
        box(g, 1.0, 0.32, 1.0, M.whiteTrim, x, 0.16, 0);
        box(g, 0.95, 0.32, 0.95, M.whiteTrim, x, 5.55, 0);
      });
      addPerimeterObstacles(32, -22, W * 0.5 + 0.4, D * 0.5 + 0.4, 0.85, 1.5, 'cartel_building');
      addHitBox({
        kind: 'solid', cx: 32, cy: BASE + H * 0.5 + 0.6, cz: -22,
        hx: W * 0.5 + 0.6, hy: H * 0.5 + 0.6, hz: D * 0.5 + 0.6, hp: Infinity, damageScale: 0
      });
    })();

    /* ---------- Pink / light-blue / light-green ground floodlights ---------- */
    // Vice City-style pastel floods: low ground cans aimed up at the White
    // House portico and the Big Beautiful Ballroom, each with an additive
    // volumetric beam, facade wash, ground pool and a real spotlight. Six per
    // building alternate the three colors across the facade.
    (function buildViceFloodlights() {
      const COLORS = { pink: 0xff2a8a, blue: 0x12b5ff, green: 0x35ff72 };
      const root = new THREE.Group();
      root.name = 'CartelWhiteHouse_PastelFloodlights';
      frame.add(root);
      markDynamic(root);
      const sharedPlane = new THREE.PlaneGeometry(1, 1);
      const addOne = function (spec, index) {
        const color = COLORS[spec.color] || 0xffffff;
        const lx = spec.lx, lz = spec.lz;
        const ax = spec.ax, ay = spec.ay, az = spec.az;
        const fixture = new THREE.Group();
        fixture.name = 'PastelFloodlight_' + spec.color + '_' + index;
        fixture.position.set(lx, 0, lz);
        root.add(fixture);
        box(fixture, 0.76, 0.16, 0.76, M.concrete, 0, 0.08, 0);
        box(fixture, 0.18, 0.34, 0.18, M.darkSteel, 0, 0.31, 0);
        const headPos = new THREE.Vector3(lx, 0.62, lz);
        const aimPos = new THREE.Vector3(ax, ay, az);
        const dir = aimPos.clone().sub(headPos);
        const dist = dir.length() || 1;
        dir.normalize();
        const head = new THREE.Group();
        head.position.set(0, 0.62, 0);
        fixture.add(head);
        box(head, 0.78, 0.54, 0.58, M.darkSteel, 0, 0, 0);
        box(head, 0.96, 0.10, 0.82, M.black, 0, 0.31, 0.03);
        const lensMat = basic(color, { fog: false });
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.27, 12), lensMat);
        lens.position.set(0, 0, 0.301);
        head.add(lens);
        const haloMat = basic(color, {
          map: floodGlowTex, transparent: true, opacity: 0.65,
          additive: true, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        const halo = new THREE.Mesh(sharedPlane, haloMat);
        halo.position.set(0, 0, 0.345);
        halo.scale.set(1.55, 1.55, 1);
        head.add(halo);
        head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);

        const beamOpacity = spec.beamOpacity || 0.085;
        const poolOpacity = spec.poolOpacity || 0.25;
        const washOpacity = spec.washOpacity || 0.32;
        const coneGeo = new THREE.ConeGeometry(spec.beamRadius || 2.8, dist, 10, 1, true);
        coneGeo.translate(0, -dist * 0.5, 0);
        coneGeo.rotateX(-Math.PI / 2);
        coneGeo.computeBoundingSphere();
        const beamMat = basic(color, {
          transparent: true, opacity: beamOpacity, additive: true,
          depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        const beam = new THREE.Mesh(coneGeo, beamMat);
        beam.position.copy(headPos);
        beam.quaternion.copy(head.quaternion);
        beam.renderOrder = 2;
        root.add(beam);

        const poolMat = basic(color, {
          map: floodGlowTex, transparent: true, opacity: poolOpacity,
          additive: true, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        const pool = new THREE.Mesh(sharedPlane, poolMat);
        pool.rotation.x = -Math.PI / 2;
        const hx = ax - lx, hz = az - lz;
        const hl = Math.hypot(hx, hz) || 1;
        pool.position.set(lx + hx / hl * 1.7, 0.115, lz + hz / hl * 1.7);
        const poolSize = spec.poolSize || 5.2;
        pool.scale.set(poolSize * 1.35, poolSize, 1);
        pool.renderOrder = 2;
        root.add(pool);

        const washMat = basic(color, {
          map: floodGlowTex, transparent: true, opacity: washOpacity,
          additive: false, depthWrite: false, side: THREE.DoubleSide, fog: false
        });
        const wash = new THREE.Mesh(sharedPlane, washMat);
        wash.position.set(ax, ay, spec.washZ);
        wash.scale.set(spec.washW || 5.8, spec.washH || 7.2, 1);
        wash.renderOrder = 3;
        root.add(wash);

        let light = null;
        const lightBase = spec.spotIntensity || 175;
        if (spec.spot) {
          const angle = Math.max(0.18, Math.min(0.62, Math.atan2((spec.washW || 5.8) * 0.58, dist)));
          light = new THREE.SpotLight(color, lightBase, 36, angle, 0.72, 1.5);
          light.position.copy(headPos);
          light.target.position.copy(aimPos);
          light.castShadow = false;
          root.add(light);
          root.add(light.target);
        }
        addObstacleCircle(lx, lz, 0.34, 'cartel_floodlight');
        state.viceFloods.push({
          index: index, color: spec.color, fixture: fixture, head: head,
          lensMat: lensMat, haloMat: haloMat, haloBase: 0.65,
          beamMat: beamMat, beamBase: beamOpacity,
          poolMat: poolMat, poolBase: poolOpacity,
          washMat: washMat, washBase: washOpacity,
          light: light, lightBase: lightBase,
          phase: index * 0.71
        });
      };

      const mansionWashZ = -15.74;
      const ballroomWashZ = -12.52;
      const specs = [
        // White House portico (front wall at frame z = -17; columns at -16.4)
        { color: 'pink', lx: -20.5, lz: -5.6, ax: -11.2, ay: 8.2, az: -17.0, washZ: mansionWashZ, washW: 7.0, washH: 9.2, beamRadius: 3.2, poolSize: 5.6, spot: true, spotIntensity: 155 },
        { color: 'blue', lx: -11.4, lz: -10.2, ax: -4.4, ay: 7.4, az: -17.0, washZ: mansionWashZ, washW: 6.6, washH: 8.8, beamRadius: 3.0, poolSize: 5.2, spot: true, spotIntensity: 145 },
        { color: 'green', lx: -7.7, lz: -12.0, ax: -1.8, ay: 4.2, az: -17.0, washZ: mansionWashZ, washW: 5.2, washH: 6.4, beamRadius: 2.4, poolSize: 4.8, spot: false },
        { color: 'green', lx: 20.5, lz: -5.6, ax: 11.2, ay: 8.2, az: -17.0, washZ: mansionWashZ, washW: 7.0, washH: 9.2, beamRadius: 3.2, poolSize: 5.6, spot: true, spotIntensity: 155 },
        { color: 'blue', lx: 11.4, lz: -10.2, ax: 4.4, ay: 7.4, az: -17.0, washZ: mansionWashZ, washW: 6.6, washH: 8.8, beamRadius: 3.0, poolSize: 5.2, spot: false },
        { color: 'pink', lx: 7.7, lz: -12.0, ax: 1.8, ay: 4.2, az: -17.0, washZ: mansionWashZ, washW: 5.2, washH: 6.4, beamRadius: 2.4, poolSize: 4.8, spot: false },
        // Big Beautiful Ballroom (front wall at frame z = -13; pilasters at -12.88)
        { color: 'pink', lx: 20.8, lz: -4.9, ax: 25.2, ay: 7.2, az: -13.0, washZ: ballroomWashZ, washW: 6.0, washH: 7.6, beamRadius: 2.7, poolSize: 5.0, spot: true, spotIntensity: 135 },
        { color: 'green', lx: 24.7, lz: -8.5, ax: 28.2, ay: 4.0, az: -13.0, washZ: ballroomWashZ, washW: 4.8, washH: 5.6, beamRadius: 2.3, poolSize: 4.6, spot: true, spotIntensity: 120 },
        { color: 'blue', lx: 27.9, lz: -6.3, ax: 30.6, ay: 6.8, az: -13.0, washZ: ballroomWashZ, washW: 5.2, washH: 6.8, beamRadius: 2.5, poolSize: 4.8, spot: false },
        { color: 'pink', lx: 43.2, lz: -4.9, ax: 38.8, ay: 7.2, az: -13.0, washZ: ballroomWashZ, washW: 6.0, washH: 7.6, beamRadius: 2.7, poolSize: 5.0, spot: false },
        { color: 'green', lx: 39.3, lz: -8.5, ax: 35.8, ay: 4.0, az: -13.0, washZ: ballroomWashZ, washW: 4.8, washH: 5.6, beamRadius: 2.3, poolSize: 4.6, spot: false },
        { color: 'blue', lx: 36.1, lz: -6.3, ax: 33.4, ay: 6.8, az: -13.0, washZ: ballroomWashZ, washW: 5.2, washH: 6.8, beamRadius: 2.5, poolSize: 4.8, spot: true, spotIntensity: 125 }
      ];
      specs.forEach(addOne);
    })();

    /* ---------- Destructible neon signs ---------- */
    function signTextureText(text, opts) {
      opts = opts || {};
      return canvasTex(opts.w || 128, opts.h || 256, function (g, w, h) {
        g.fillStyle = opts.bg || '#10151b';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = opts.frame || '#ffd65a';
        g.lineWidth = 4;
        g.strokeRect(4, 4, w - 8, h - 8);
        g.font = opts.font || ('bold ' + Math.floor(h * 0.68) + 'px Arial');
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.shadowColor = opts.glow || '#ffca35';
        g.shadowBlur = 8;
        g.fillStyle = opts.color || '#fff4bd';
        g.fillText(text, w * 0.5, h * 0.53);
        g.shadowBlur = 0;
        g.fillStyle = 'rgba(255,255,255,0.22)';
        g.fillRect(0, 0, w, h * 0.28);
      }, { repeat: false });
    }
    function buildCartelSign() {
      const letters = 'CARTELDELSOL'.split('');
      const boardY = 14.9, boardZ = -18.55;
      const totalW = letters.length * 1.72;
      const startX = -totalW * 0.5 + 0.86;
      const boardGeo = new THREE.BoxGeometry(1.6, 3.7, 0.32);
      const faceGeo = new THREE.PlaneGeometry(1.45, 3.42);
      const boardMat = lam(0x131a20);
      // Steel support frame behind the letters
      box(frame, totalW + 1.6, 0.28, 0.35, M.darkSteel, 0, boardY - 2.0, boardZ - 0.24);
      box(frame, totalW + 1.6, 0.28, 0.35, M.darkSteel, 0, boardY + 2.0, boardZ - 0.24);
      [-10.5, -5.25, 0, 5.25, 10.5].forEach(function (x) {
        box(frame, 0.26, 4.6, 0.26, M.darkSteel, x, boardY, boardZ - 0.3);
      });
      letters.forEach(function (ch, i) {
        const pg = new THREE.Group();
        const lx = startX + i * 1.72;
        pg.position.set(lx, boardY, boardZ);
        const board = new THREE.Mesh(boardGeo, boardMat);
        pg.add(board);
        const tex = signTextureText(ch, { w: 128, h: 256 });
        const faceMat = basic(0xffffff, { map: tex, transparent: false });
        const face = new THREE.Mesh(faceGeo, faceMat);
        face.position.z = 0.17;
        pg.add(face);
        markDynamic(pg);
        frame.add(pg);
        const panel = {
          index: i, ch: ch, group: pg, mat: faceMat, face: face, boardMat: boardMat,
          hp: 100, maxHp: 100, damageScale: 10, alive: true,
          flicker: 0, shorted: false, kind: 'signPanel'
        };
        state.signPanels.push(panel);
        addHitBox({
          kind: 'signPanel', panel: panel,
          cx: lx, cy: boardY, cz: boardZ, hx: 0.85, hy: 1.9, hz: 0.32,
          hp: 100, damageScale: 10, alive: true,
          onDestroy: function () { destroySignPanel(panel); }
        });
      });
    }
    function buildBallroomSign() {
      const g = new THREE.Group();
      g.position.set(32, 6.55, -12.3);
      const boardMat = lam(0x12161b);
      box(g, 16.4, 3.25, 0.28, boardMat, 0, 0, 0);
      const tex = canvasTex(768, 160, function (c, w, h) {
        c.fillStyle = '#10151b'; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#ffcf58'; c.lineWidth = 6; c.strokeRect(5, 5, w - 10, h - 10);
        let fs = 68;
        c.font = 'italic bold ' + fs + 'px Georgia, serif';
        while (c.measureText('Big Beautiful Ballroom').width > w - 54 && fs > 22) {
          fs -= 3;
          c.font = 'italic bold ' + fs + 'px Georgia, serif';
        }
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.shadowColor = '#ff4fb8'; c.shadowBlur = 12;
        c.fillStyle = '#ffe9fb';
        c.fillText('Big Beautiful Ballroom', w * 0.5, h * 0.53);
      }, { repeat: false });
      const faceMat = basic(0xffffff, { map: tex });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(16.0, 3.05), faceMat);
      face.position.z = 0.16;
      g.add(face);
      markDynamic(g);
      frame.add(g);
      const sign = {
        group: g, mat: faceMat, boardMat: boardMat, hp: 80, maxHp: 80,
        damageScale: 10, alive: true, flicker: 0, shorted: false
      };
      state.ballroomSign = sign;
      addHitBox({
        kind: 'ballroomSign', sign: sign,
        cx: 32, cy: 6.55, cz: -12.3, hx: 8.3, hy: 1.75, hz: 0.32,
        hp: 80, damageScale: 10, alive: true,
        onDestroy: function () { destroyBallroomSign(sign); }
      });
    }
    function destroySignPanel(panel) {
      if (!panel.alive) return;
      panel.alive = false;
      panel.group.visible = false;
      const w = toWorld(panel.group.position.x, panel.group.position.y, panel.group.position.z);
      burstWorld(w.x, w.y, w.z, 22, 0xffd257, 1.5, { spread: 1.2, rise: 1.4, life: 1.2 });
      burstWorld(w.x, w.y, w.z, 12, 0x30343b, 1.0, { spread: 1.0, rise: 0.7, life: 1.0 });
      const live = state.signPanels.filter(function (p) { return p.alive; }).length;
      if (live === 0 && !state.cartelSignDown) {
        state.cartelSignDown = true;
        const c = toWorld(0, 14.5, -18.55);
        burstWorld(c.x, c.y, c.z, 46, 0xffc23d, 2.2, { spread: 5, rise: 2.2, life: 1.6 });
        if (CC.Audio && CC.Audio.explosion) { try { CC.Audio.explosion(); } catch (e) {} }
        setAlert('HOSTILE', 'Cartel Del Sol sign destroyed');
      } else {
        setAlert('SUSPICIOUS', 'Cartel sign damaged');
      }
    }
    function destroyBallroomSign(sign) {
      if (!sign.alive) return;
      sign.alive = false;
      sign.group.visible = false;
      const w = toWorld(32, 6.6, -12.6);
      burstWorld(w.x, w.y, w.z, 30, 0xff6ac8, 1.6, { spread: 3.5, rise: 1.3, life: 1.2 });
      burstWorld(w.x, w.y, w.z, 16, 0xffdf8a, 1.4, { spread: 2.5, rise: 1.8, life: 0.9 });
      if (CC.Audio && CC.Audio.gunshot) { try { CC.Audio.gunshot(); } catch (e) {} }
      setAlert('HOSTILE', 'Ballroom neon sign shorted out');
    }
    buildCartelSign();
    buildBallroomSign();

    /* ---------- Opium poppies & marijuana plants (instanced, trampleable) ---------- */
    (function buildPlants() {
      const poppyPos = [], weedPos = [];
      function addPlant(type, lx, lz) {
        const s = 0.8 + Math.random() * 0.5;
        const p = { type: type, lx: lx, lz: lz, scale: s, alive: true, state: 0 };
        state.plants.push(p);
        if (type === 'poppy') poppyPos.push(p); else weedPos.push(p);
      }
      // Garden beds z=-5..11, kept out of central drive and Iron Dome pad.
      for (let i = 0; i < 190; i++) {
        const lx = -48 + Math.random() * 96;
        if (Math.abs(lx) < 7.5) continue;
        const lz = -4.8 + Math.random() * 15.6;
        if (lx > 8 && lx < 21 && lz > -2 && lz < 10) continue;
        addPlant(Math.random() < 0.58 ? 'poppy' : 'weed', lx, lz);
      }
      for (let i = 0; i < 120; i++) {
        const lx = -46 + Math.random() * 92;
        if (Math.abs(lx) < 8) continue;
        const lz = -5.2 + Math.random() * 16.4;
        if (lx > 7.5 && lx < 21.5 && lz > -2.5 && lz < 10.5) continue;
        addPlant(Math.random() < 0.5 ? 'poppy' : 'weed', lx, lz);
      }
      const dummy = new THREE.Object3D();
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      function initInstanced(geo, mat, list, yOff, colorFn) {
        const inst = new THREE.InstancedMesh(geo, mat, list.length);
        inst.frustumCulled = false;
        inst.userData.dynamic = true;
        list.forEach(function (p, i) {
          dummy.position.set(p.lx, yOff * p.scale, p.lz);
          dummy.rotation.set(0, i * 1.37, 0);
          dummy.scale.setScalar(p.scale);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          p['m' + (colorFn ? colorFn(i, inst) : '')] = null;
        });
        inst.instanceMatrix.needsUpdate = true;
        frame.add(inst);
        return inst;
      }
      // Poppies: stems + red/pink heads
      const pStem = initInstanced(new THREE.CylinderGeometry(0.022, 0.035, 0.62, 4), lam(0x4e7b42), poppyPos, 0.31, function (i) {
        poppyPos[i].stemY = 0.31;
        return '';
      });
      const pHeadMat = lam(0xffffff);
      const pHead = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.19, 0), pHeadMat, poppyPos.length);
      pHead.frustumCulled = false; pHead.userData.dynamic = true;
      const c = new THREE.Color();
      poppyPos.forEach(function (p, i) {
        dummy.position.set(p.lx, 0.65 * p.scale, p.lz);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        pHead.setMatrixAt(i, dummy.matrix);
        c.setHex([0xe8384a, 0xf25d7a, 0xd92f55, 0xff7b8f][i % 4]);
        pHead.setColorAt(i, c);
        p.inst = [pStem, i, pHead, i];
        p.yHead = 0.65 * p.scale;
      });
      pHead.instanceMatrix.needsUpdate = true;
      if (pHead.instanceColor) pHead.instanceColor.needsUpdate = true;
      frame.add(pHead);
      // Marijuana: stems + leafy green cone clusters
      const wStem = initInstanced(new THREE.CylinderGeometry(0.03, 0.05, 0.72, 4), lam(0x3e7032), weedPos, 0.36, function (i) {
        weedPos[i].stemY = 0.36;
        return '';
      });
      const wLeafMat = lam(0xffffff);
      const wLeaf = new THREE.InstancedMesh(new THREE.ConeGeometry(0.32, 0.85, 5), wLeafMat, weedPos.length);
      wLeaf.frustumCulled = false; wLeaf.userData.dynamic = true;
      weedPos.forEach(function (p, i) {
        dummy.position.set(p.lx, 0.66 * p.scale, p.lz);
        dummy.rotation.set(0.08 * Math.sin(i), i * 0.9, 0.05 * Math.cos(i));
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        wLeaf.setMatrixAt(i, dummy.matrix);
        c.setHex([0x3b7e2e, 0x4c9437, 0x2e6e27, 0x67a744][i % 4]);
        wLeaf.setColorAt(i, c);
        p.inst = [wStem, i, wLeaf, i];
        p.yHead = 0.66 * p.scale;
      });
      wLeaf.instanceMatrix.needsUpdate = true;
      if (wLeaf.instanceColor) wLeaf.instanceColor.needsUpdate = true;
      frame.add(wLeaf);
      state.plantZero = zero;
      state.plantDummy = dummy;
    })();

    function tramplePlantNear(lx, lz, radius, velocityBoost) {
      let hits = 0;
      const dummy = state.plantDummy, zero = state.plantZero;
      const r2 = radius * radius;
      for (let i = 0; i < state.plants.length; i++) {
        const p = state.plants[i];
        if (!p.alive) continue;
        const dx = p.lx - lx, dz = p.lz - lz;
        if (dx * dx + dz * dz > r2) continue;
        p.alive = false;
        const meshes = p.inst;
        meshes[0].setMatrixAt(meshes[1], zero);
        meshes[0].instanceMatrix.needsUpdate = true;
        meshes[2].setMatrixAt(meshes[3], zero);
        meshes[2].instanceMatrix.needsUpdate = true;
        const w = toWorld(p.lx, 0.3, p.lz);
        burstWorld(w.x, w.y, w.z, 7, p.type === 'poppy' ? 0xe84858 : 0x58a844, 0.8,
          { spread: 0.8, rise: 0.6 + (velocityBoost || 0) * 0.08, vxz: 1.4, life: 0.75 });
        hits++;
      }
      if (hits && state.plantsTrampled != null) state.plantsTrampled += hits;
      else if (hits) state.plantsTrampled = hits;
      return hits;
    }

    /* ---------- Perimeter fence + razor wire (~10 ft / 3.05 m) ---------- */
    (function buildFence() {
      const fenceH = 3.05;
      const runs = [
        { ax: -FENCE, az: -FENCE, bx: FENCE, bz: -FENCE, skipGate: false },
        { ax: -FENCE, az: -FENCE, bx: -FENCE, bz: FENCE, skipGate: false },
        { ax: FENCE, az: -FENCE, bx: FENCE, bz: FENCE, skipGate: false },
        { ax: -FENCE, az: FENCE, bx: -GATE_HALF - 0.5, bz: FENCE, skipGate: false },
        { ax: GATE_HALF + 0.5, az: FENCE, bx: FENCE, bz: FENCE, skipGate: false }
      ];
      const postMat = M.steel;
      runs.forEach(function (run) {
        const dx = run.bx - run.ax, dz = run.bz - run.az;
        const len = Math.hypot(dx, dz);
        if (len < 0.5) return;
        const ux = dx / len, uz = dz / len;
        // PlaneGeometry width runs along local X and its normal is +Z, so
        // rotate local X onto the fence run direction (dx, dz).
        const yawSeg = Math.atan2(-dz, dx);
        const midX = (run.ax + run.bx) * 0.5, midZ = (run.az + run.bz) * 0.5;
        const planeGeo = new THREE.PlaneGeometry(len, fenceH);
        const mat = M.chain.clone();
        mat.map = chainTex.clone();
        mat.map.needsUpdate = true;
        mat.map.repeat.set(Math.max(1, len / 3.6), 2.1);
        const mesh = new THREE.Mesh(planeGeo, mat);
        mesh.position.set(midX, fenceH * 0.5, midZ);
        mesh.rotation.y = yawSeg;
        mesh.receiveShadow = false;
        frame.add(mesh);
        // Posts, rails and razor wire
        const nPosts = Math.max(1, Math.round(len / 5.5));
        for (let i = 0; i <= nPosts; i++) {
          const t = i / nPosts;
          const px = run.ax + dx * t, pz = run.az + dz * t;
          cyl(frame, 0.10, 0.12, fenceH + 0.15, 6, postMat, px, (fenceH + 0.15) * 0.5, pz);
          box(frame, 0.16, 0.16, 0.16, postMat, px, fenceH + 0.1, pz);
        }
        addBeamBetween(frame,
          new THREE.Vector3(run.ax, fenceH - 0.05, run.az),
          new THREE.Vector3(run.bx, fenceH - 0.05, run.bz), 0.11, postMat);
        addBeamBetween(frame,
          new THREE.Vector3(run.ax, 1.35, run.az),
          new THREE.Vector3(run.bx, 1.35, run.bz), 0.08, postMat);
        // Build razor wire as a thin zig-zag tube line
        const pts = [];
        const turns = Math.max(2, Math.round(len / 1.1));
        for (let i = 0; i <= turns * 8; i++) {
          const t = i / (turns * 9);
          const angle = i * 1.1;
          const cx = run.ax + dx * t, cz = run.az + dz * t;
          const nx = uz, nz = -ux;
          const lat = Math.cos(angle) * 0.34;
          const px = cx + nx * lat, pz = cz + nz * lat;
          const py = fenceH + 0.32 + Math.sin(angle) * 0.30;
          pts.push(new THREE.Vector3(px, py, pz));
        }
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const wire = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xaeb8bd, transparent: true, opacity: 0.8 }));
        frame.add(wire);
        // Full collision line of circles along the run.
        const steps = Math.max(1, Math.ceil(len / 1.1));
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          addObstacleCircle(run.ax + dx * t, run.az + dz * t, 0.52, 'cartel_fence');
        }
      });
      // Corner gate pillars
      [-1, 1].forEach(function (s) {
        const x = s * (GATE_HALF + 0.55);
        box(frame, 1.25, 4.6, 1.25, M.concrete, x, 2.3, FENCE);
        box(frame, 1.5, 0.35, 1.5, M.whiteTrim, x, 4.72, FENCE);
        if (CC.EnvironmentManager) { /* no-op: PSX emissive sconces */ }
        box(frame, 0.22, 0.36, 0.22, basic(0xffd26a), x, 4.15, FENCE + 0.62);
        addObstacleCircle(x, FENCE, 0.85, 'cartel_gate_post');
      });
    })();

    /* ---------- Corner guard towers + CCTV cameras ---------- */
    function buildCctv(localX, localY, localZ, facingLocalYaw, sweepPhase) {
      const g = new THREE.Group();
      g.position.set(localX, localY, localZ);
      box(g, 0.36, 0.36, 1.2, M.darkSteel, 0, 0, 0.55);
      box(g, 0.58, 0.46, 0.86, M.cream, 0, -0.22, 1.25);
      box(g, 0.42, 0.28, 0.1, M.black, 0, -0.22, 1.7);
      const lensMat = basic(0x58f3ff, { fog: false });
      const lens = box(g, 0.16, 0.12, 0.08, lensMat, 0, -0.22, 1.77);
      const coneGeo = new THREE.ConeGeometry(1, 1, 12, 1, true);
      coneGeo.translate(0, -0.5, 0);
      coneGeo.rotateX(Math.PI / 2);
      const coneMat = basic(0x55e9ff, { transparent: true, opacity: 0.11, additive: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.scale.set(9, 5.4, 22);
      cone.position.set(0, -0.22, 1.8);
      cone.rotation.x = 0.18;
      g.add(cone);
      markDynamic(g);
      frame.add(g);
      const cam = {
        group: g, lensMat: lensMat, coneMat: coneMat, cone: cone,
        lx: localX, ly: localY, lz: localZ, yaw: facingLocalYaw, baseYaw: facingLocalYaw,
        sweepPhase: sweepPhase || 0, active: true, hp: 30, maxHp: 30,
        damageScale: 10, range: 22, fov: Math.cos(0.62)
      };
      g.rotation.y = cam.yaw;
      state.cams.push(cam);
      addHitBox({
        kind: 'cctv', cam: cam,
        cx: localX, cy: localY - 0.22, cz: localZ + 1.3,
        hx: 0.36, hy: 0.3, hz: 0.55, hp: 30, damageScale: 10, alive: true,
        onDestroy: function () { destroyCctv(cam); }
      });
      return cam;
    }
    function destroyCctv(cam) {
      if (!cam.active) return;
      cam.active = false;
      cam.cone.visible = false;
      cam.lensMat.color.setHex(0x221111);
      const w = toWorld(cam.lx, cam.ly, cam.lz);
      burstWorld(w.x, w.y + 0.3, w.z, 16, 0x74f2ff, 1.2, { spread: 0.8, rise: 0.7, life: 0.7 });
      setAlert('HOSTILE', 'CCTV camera destroyed');
    }
    (function buildTowersAndCctv() {
      const corners = [[-52, -52], [52, -52], [52, 52], [-52, 52]];
      corners.forEach(function (c, ci) {
        const g = new THREE.Group();
        g.position.set(c[0], 0, c[1]);
        // Steel legs + cross-bracing
        [[-1.7, -1.7], [1.7, -1.7], [1.7, 1.7], [-1.7, 1.7]].forEach(function (p) {
          box(g, 0.22, 6.4, 0.22, M.darkSteel, p[0], 3.2, p[1]);
          addObstacleCircle(c[0] + p[0], c[1] + p[1], 0.35, 'cartel_tower');
        });
        box(g, 4.8, 0.32, 4.8, M.concrete, 0, 6.4, 0);
        box(g, 4.2, 0.22, 4.2, M.steel, 0, 6.58, 0);
        // Railing
        [[-2.1, 0], [2.1, 0], [0, -2.1], [0, 2.1]].forEach(function (p) {
          box(g, p[0] ? 0.16 : 4.3, 1.05, p[0] ? 4.3 : 0.16, M.steel, p[0], 7.25, p[1]);
        });
        // Canopy roof on four posts
        [[-1.9, -1.9], [1.9, -1.9], [1.9, 1.9], [-1.9, 1.9]].forEach(function (p) {
          box(g, 0.18, 2.7, 0.18, M.darkSteel, p[0], 8.1, p[1]);
        });
        box(g, 5.2, 0.26, 5.2, M.darkSteel, 0, 9.55, 0);
        box(g, 5.5, 0.2, 5.5, M.oliveDark, 0, 9.75, 0);
        // Ladder
        for (let y = 0.8; y < 7.2; y += 0.6) box(g, 0.55, 0.08, 0.08, M.steel, -2.35, y, 0);
        box(g, 0.07, 7.0, 0.07, M.steel, -2.55, 3.5, 0);
        box(g, 0.07, 7.0, 0.07, M.steel, -2.15, 3.5, 0);
        frame.add(g);
        const inward = c[0] < 0 ? -1 : 1; // local offset toward centre
        // Tower guard occupies the platform
        const guard = createRobotGuard({
          lx: c[0] - inward * 0.4, ly: 6.75, lz: c[1] - (c[1] < 0 ? -0.4 : 0.4),
          heading: Math.atan2(-c[0], -c[1]), fixed: true, tower: true, index: ci
        });
        guard.heading = Math.atan2(-c[0], -c[1]);
        // CCTV camera on outer corner of the roof
        const cctvSide = ci % 4;
        const camOff = [[-1.9, 1.9], [1.9, 1.9], [1.9, -1.9], [-1.9, -1.9]][cctvSide];
        buildCctv(c[0] + camOff[0], 8.9, c[1] + camOff[1],
          Math.atan2(-camOff[0], -camOff[1]), ci * 1.4);
      });
      // One extra camera at the gatehouse
      buildCctv(9.2, 4.4, 52.6, -1.9, 0.8);
    })();

    /* ---------- Gatehouse, sliding steel gate, boom arm & terminal ---------- */
    (function buildGate() {
      const gate = {
        open: 0, target: 0, authorized: false, destroyed: false,
        colliders: [], group: new THREE.Group(), boomPivot: new THREE.Group(),
        terminalLocal: [-7.8, 54.2], screenMat: basic(0x55ff9c), hacked: false
      };
      state.gate = gate;
      // Guardhouse booth at local (-10.2, 51.4)
      const gh = new THREE.Group();
      gh.position.set(-10.2, 0, 51.4);
      box(gh, 4.7, 0.25, 4.1, M.concrete, 0, 0.125, 0);
      box(gh, 4.3, 2.55, 3.7, M.cream, 0, 1.52, 0);
      box(gh, 4.9, 0.22, 4.3, M.darkSteel, 0, 2.95, 0);
      // Windows
      box(gh, 2.4, 1.25, 0.12, M.darkGlass, 0.5, 1.85, 1.9);
      box(gh, 0.12, 1.25, 2.0, M.darkGlass, 2.2, 1.85, 0);
      box(gh, 0.12, 1.25, 2.0, M.darkGlass, -2.2, 1.85, 0);
      box(gh, 1.8, 0.15, 0.2, M.whiteTrim, 0.5, 2.55, 1.95);
      // Door + light
      box(gh, 1.1, 2.2, 0.12, M.darkSteel, -1.25, 1.25, 2.0);
      box(gh, 0.22, 0.25, 0.22, basic(0xffd26a), 0.5, 3.25, 1.0);
      const safePlaqueTex = canvasTex(512, 96, function (c, w, h) {
        c.fillStyle = '#102026'; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#c8a23e'; c.lineWidth = 4; c.strokeRect(4, 4, w - 8, h - 8);
        c.font = 'bold 30px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#f5e6b8';
        c.fillText('MAJOR NECHAEV · SAFE HOUSE', w * 0.5, h * 0.53);
      }, { repeat: false });
      const safePlaque = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.6), basic(0xffffff, { map: safePlaqueTex }));
      safePlaque.position.set(0.45, 2.42, 1.92);
      gh.add(safePlaque);
      frame.add(gh);
      addPerimeterObstacles(-10.2, 51.4, 2.25, 1.95, 0.65, 1.4, 'cartel_guardhouse');
      addHitBox({
        kind: 'solid', cx: -10.2, cy: 1.6, cz: 51.4,
        hx: 2.25, hy: 1.6, hz: 1.95, hp: Infinity, damageScale: 0
      });
      // Gate control terminal pedestal near the gate
      const tg = new THREE.Group();
      tg.position.set(gate.terminalLocal[0], 0, gate.terminalLocal[1]);
      box(tg, 0.55, 1.15, 0.42, M.darkSteel, 0, 0.58, 0);
      box(tg, 0.72, 0.18, 0.56, M.iron || M.steel, 0, 1.22, 0);
      const screen = box(tg, 0.5, 0.34, 0.05, gate.screenMat, 0, 0.94, 0.23);
      box(tg, 0.16, 0.12, 0.06, basic(0xffd257), 0.12, 0.48, 0.22);
      frame.add(tg);
      addObstacleCircle(gate.terminalLocal[0], gate.terminalLocal[1], 0.38, 'cartel_terminal');
      // Sliding steel gate (closed across x -6..6 at z=55)
      gate.group.position.set(0, 0, FENCE);
      const gateMat = M.darkSteel;
      box(gate.group, 12.2, 0.18, 0.24, gateMat, 0, 3.05, 0);
      box(gate.group, 12.2, 0.18, 0.24, gateMat, 0, 0.28, 0);
      box(gate.group, 12.2, 0.14, 0.2, gateMat, 0, 1.65, 0);
      for (let x = -5.9; x <= 5.9; x += 0.62) {
        box(gate.group, 0.1, 2.9, 0.14, gateMat, x, 1.66, 0);
      }
      const gateSignTex = canvasTex(256, 64, function (g, w, h) {
        g.fillStyle = '#1a1c1d'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#c8a23e'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
        g.font = 'bold 26px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#f5e9c5';
        g.fillText('CARTEL DEL SOL', w * 0.5, h * 0.53);
      }, { repeat: false });
      const gateSign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), basic(0xffffff, { map: gateSignTex }));
      gateSign.position.set(0, 2.55, 0.2);
      gate.group.add(gateSign);
      mergeGroupStaticChildren(gate.group);
      markDynamic(gate.group);
      frame.add(gate.group);
      // Gate collision row (disabled while open/destroyed)
      for (let x = -5.8; x <= 5.8; x += 1.05) {
        const o = addObstacleCircle(x, FENCE, 0.64, 'cartel_gate');
        gate.colliders.push(o);
      }
      // Boom barrier arm (red/white stripes) hinged on the left pillar
      gate.boomPivot.position.set(-6.9, 1.18, FENCE + 0.3);
      const armTex = canvasTex(256, 32, function (g, w, h) {
        for (let i = 0; i < 8; i++) {
          g.fillStyle = i % 2 ? '#f0ede4' : '#cf362b';
          g.fillRect(i * 32, 0, 32, h);
        }
      }, { repeat: false });
      armTex.repeat.set(1, 1);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.24, 0.24), lam(0xffffff, { map: armTex }));
      arm.position.set(6.4, 0, 0);
      gate.boomPivot.add(arm);
      cyl(gate.boomPivot, 0.26, 0.3, 1.45, 8, M.darkSteel, 0, -0.55, 0);
      mergeGroupStaticChildren(gate.boomPivot);
      markDynamic(gate.boomPivot);
      frame.add(gate.boomPivot);
    })();

    function openGateForPlayer() {
      const gate = state.gate;
      if (!gate || gate.destroyed) return;
      gate.authorized = true;
      gate.hacked = true;
      gate.screenMat.color.setHex(0x55ff9c);
    }
    function destroyGate(reason) {
      const gate = state.gate;
      if (!gate || gate.destroyed) return;
      gate.destroyed = true;
      gate.group.visible = false;
      gate.colliders.forEach(function (o) { o.disabled = true; });
      gate.open = 1; gate.target = 1;
      const w = toWorld(0, 1.6, FENCE);
      burstWorld(w.x, w.y, w.z, 34, 0xffb347, 1.8, { spread: 4.5, rise: 1.7, life: 1.2 });
      burstWorld(w.x, w.y, w.z, 18, 0x3c4043, 1.3, { spread: 4.0, rise: 1.0, life: 1.1 });
      if (CC.Audio && CC.Audio.explosion) { try { CC.Audio.explosion(); } catch (e) {} }
      msg('Security gate destroyed!', 3.2);
      setAlert('HOSTILE', reason || 'Gate breached');
    }

    /* ---------- Four articulated anti-aircraft floodlights ---------- */
    (function buildFloodlights() {
      const spots = [[-24, -5], [24, -5], [-24, 20], [24, 20]];
      spots.forEach(function (s, i) {
        const g = new THREE.Group();
        g.position.set(s[0], 0, s[1]);
        cyl(g, 0.16, 0.24, 8.3, 6, M.darkSteel, 0, 4.15, 0);
        box(g, 0.75, 0.35, 0.75, M.concrete, 0, 0.18, 0);
        const head = new THREE.Group();
        head.position.set(0, 8.35, 0);
        box(head, 0.75, 0.55, 0.8, M.darkSteel, 0, 0, 0);
        const lensMat = basic(0x5cf0ff, { fog: false });
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.31, 8), lensMat);
        lens.position.set(0, 0, 0.42);
        head.add(lens);
        const beamMat = basic(0x5cf0ff, { transparent: true, opacity: 0.17, additive: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
        // Narrow end at the searchlight housing, widening toward the sky.
        const beamGeo = new THREE.CylinderGeometry(2.8, 0.16, 28, 8, 1, true);
        beamGeo.rotateX(Math.PI / 2);
        beamGeo.translate(0, 0, 14.1);
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(0, 0, 0.4);
        head.add(beam);
        markDynamic(head);
        g.add(head);
        frame.add(g);
        addObstacleCircle(s[0], s[1], 0.42, 'cartel_floodpole');
        state.floods.push({
          group: g, head: head, lensMat: lensMat, beamMat: beamMat,
          lx: s[0], lz: s[1], ly: 8.35, phase: i * 1.3, yaw: i * 1.4, pitch: -0.55
        });
      });
    })();

    /* ---------- Iron Dome / Tamir battery at local (+14,+4) ---------- */
    function buildIronDome() {
      const g = new THREE.Group();
      g.name = 'CartelIronDome';
      g.position.set(14, 0, 4);
      g.rotation.y = -0.25;
      // Flatbed trailer
      box(g, 3.3, 0.42, 8.4, M.oliveDark, 0, 1.15, 0);
      box(g, 3.0, 0.22, 7.8, M.olive, 0, 1.44, 0);
      box(g, 2.8, 0.35, 0.35, M.darkSteel, 0, 0.85, 4.2);
      cyl(g, 0.12, 0.12, 1.5, 6, M.darkSteel, 0, 0.85, 4.8).rotation.x = Math.PI / 2;
      // Wheels
      [-3.0, 1.5].forEach(function (z) {
        [-1.72, 1.72].forEach(function (x) {
          const w = cyl(g, 0.62, 0.62, 0.42, 10, M.black, x, 0.62, z);
          w.rotation.z = Math.PI / 2;
          box(g, 0.5, 0.5, 0.5, M.steel, x * 0.93, 0.62, z);
        });
      });
      // Hydraulic jacks at four corners
      [[-1.35, -3.5], [1.35, -3.5], [-1.35, 3.5], [1.35, 3.5]].forEach(function (p) {
        cyl(g, 0.16, 0.16, 1.35, 6, M.steel, p[0], 0.68, p[1]);
        box(g, 0.55, 0.14, 0.55, M.darkSteel, p[0], 0.07, p[1]);
        cyl(g, 0.09, 0.09, 0.85, 5, M.concrete, p[0], 1.65, p[1]);
      });
      // Generator / radar unit on the rear of the bed
      box(g, 1.3, 1.1, 1.6, M.oliveDark, -0.7, 2.0, -2.8);
      box(g, 1.1, 0.55, 1.3, M.darkSteel, 0.6, 1.85, -2.8);
      cyl(g, 0.09, 0.12, 2.3, 6, M.darkSteel, 0.6, 3.25, -2.8);
      // Rotating search radar
      const radar = new THREE.Group();
      radar.position.set(0.6, 4.4, -2.8);
      box(radar, 2.3, 0.28, 1.5, M.olive, 0, 0, 0);
      box(radar, 0.22, 0.9, 0.5, M.darkSteel, 0, -0.4, 0);
      const beaconMat = basic(0xff3b2f, { fog: false });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 4), beaconMat);
      beacon.position.set(0.6, 0.55, 0.65);
      radar.add(beacon);
      mergeGroupStaticChildren(radar);
      markDynamic(radar);
      g.add(radar);
      // Launcher turret (20-cell 4x5 rack)
      const launcher = new THREE.Group();
      launcher.position.set(0, 2.15, -0.2);
      box(launcher, 2.5, 0.5, 2.6, M.oliveDark, 0, 0, 0);
      box(launcher, 1.0, 0.7, 1.0, M.steel, 0, -0.55, 0);
      const rack = new THREE.Group();
      rack.position.set(0, 0.95, 0);
      const tubeGeo = new THREE.CylinderGeometry(0.23, 0.25, 3.5, 7, 1);
      tubeGeo.rotateX(Math.PI / 2);
      const capGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.08, 6);
      capGeo.rotateX(Math.PI / 2);
      const tubeMat = M.olive;
      const capMat = M.darkSteel;
      let cells = 0;
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 5; col++) {
          const tx = (col - 2) * 0.61;
          const ty = (row - 1.5) * 0.57;
          const tube = new THREE.Mesh(tubeGeo, tubeMat);
          tube.position.set(tx, ty, 0.3);
          rack.add(tube);
          const cap = new THREE.Mesh(capGeo, capMat);
          cap.position.set(tx, ty, 2.06);
          rack.add(cap);
          cells++;
        }
      }
      box(rack, 3.15, 0.22, 0.35, M.oliveDark, 0, 1.35, 0.8);
      box(rack, 3.15, 0.22, 0.35, M.oliveDark, 0, -1.35, 0.8);
      mergeGroupStaticChildren(rack);
      markDynamic(rack);
      launcher.add(rack);
      mergeGroupStaticChildren(launcher);
      markDynamic(launcher);
      g.add(launcher);
      frame.add(g);
      // Solid-ish battery footprint
      addPerimeterObstacles(14, 4, 2.3, 4.7, 0.7, 1.5, 'cartel_irondome');
      addHitBox({
        kind: 'solid', cx: 14, cy: 1.7, cz: 4,
        hx: 2.2, hy: 1.8, hz: 4.6, hp: Infinity, damageScale: 0
      });
      state.ironDome = {
        group: g, launcher: launcher, rack: rack, radar: radar, beaconMat: beaconMat,
        lx: 14, lz: 4, ly: 2.15, yaw: -0.25, pitch: 0.9,
        targetYaw: 0, targetPitch: 0.9, cooldown: 0, radarAngle: 0,
        active: false, target: null, missiles: []
      };
    }
    buildIronDome();

    /* ---------- Armed robot soldiers ---------- */
    function makeRobotMesh(scale) {
      const g = new THREE.Group();
      const bodyMat = lam(0x5d656a);
      const darkMat = lam(0x2d3236);
      const jointMat = lam(0x15181b);
      const visorMat = basic(VISOR_CYAN, { fog: false });
      const torso = box(g, 0.85, 0.95, 0.52, bodyMat, 0, 1.32, 0);
      box(g, 0.63, 0.38, 0.57, darkMat, 0, 1.62, 0.02);
      box(g, 0.2, 0.16, 0.22, jointMat, 0, 1.96, 0);
      const head = box(g, 0.52, 0.42, 0.48, bodyMat, 0, 2.23, 0);
      box(g, 0.44, 0.13, 0.1, visorMat, 0, 2.25, 0.25);
      box(g, 0.28, 0.5, 0.22, darkMat, 0, 1.48, -0.39);
      // Arms
      const armL = new THREE.Group(); armL.position.set(-0.53, 1.72, 0);
      box(armL, 0.25, 0.72, 0.28, bodyMat, 0, -0.35, 0);
      box(armL, 0.22, 0.62, 0.26, bodyMat, 0, -0.98, 0.08);
      g.add(armL);
      const armR = new THREE.Group(); armR.position.set(0.53, 1.72, 0);
      box(armR, 0.25, 0.72, 0.28, bodyMat, 0, -0.35, 0);
      box(armR, 0.22, 0.62, 0.26, bodyMat, 0, -0.98, 0.08);
      // Rifle
      box(armR, 0.11, 0.18, 1.15, darkMat, 0.05, -1.3, 0.55);
      box(armR, 0.07, 0.08, 0.65, jointMat, 0.05, -1.3, 1.32);
      box(armR, 0.09, 0.24, 0.2, darkMat, 0.05, -1.52, 0.32);
      g.add(armR);
      // Legs
      const legL = new THREE.Group(); legL.position.set(-0.26, 0.88, 0);
      box(legL, 0.29, 0.78, 0.3, darkMat, 0, -0.4, 0);
      box(legL, 0.28, 0.68, 0.3, bodyMat, 0, -1.0, 0);
      box(legL, 0.31, 0.17, 0.48, jointMat, 0, -1.38, 0.09);
      g.add(legL);
      const legR = new THREE.Group(); legR.position.set(0.26, 0.88, 0);
      box(legR, 0.29, 0.78, 0.3, darkMat, 0, -0.4, 0);
      box(legR, 0.28, 0.68, 0.3, bodyMat, 0, -1.0, 0);
      box(legR, 0.31, 0.17, 0.48, jointMat, 0, -1.38, 0.09);
      g.add(legR);
      mergeGroupStaticChildren(g);
      mergeGroupStaticChildren(armL);
      mergeGroupStaticChildren(armR);
      mergeGroupStaticChildren(legL);
      mergeGroupStaticChildren(legR);
      g.scale.setScalar(scale || 1);
      return { group: g, visorMat: visorMat, armL: armL, armR: armR, legL: legL, legR: legR, torso: torso, head: head };
    }

    function createRobotGuard(o) {
      const mesh = makeRobotMesh(o.scale || 1.04);
      const g = mesh.group;
      markDynamic(g);
      g.position.set(o.lx || 0, o.ly || 0, o.lz || 0);
      frame.add(g);
      // Red laser sight line
      const laserGeo = new THREE.BufferGeometry();
      laserGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const laser = new THREE.Line(laserGeo, new THREE.LineBasicMaterial({
        color: 0xff2420, transparent: true, opacity: 0.72, depthWrite: false, fog: false
      }));
      laser.frustumCulled = false;
      laser.visible = false;
      frame.add(laser);
      const guard = {
        kind: 'robot', group: g, mesh: mesh, laser: laser, laserGeo: laserGeo,
        lx: o.lx || 0, ly: o.ly || 0, lz: o.lz || 0,
        heading: o.heading || 0, baseHeading: o.heading || 0,
        fixed: !!o.fixed, tower: !!o.tower, index: o.index || 0,
        waypoints: o.waypoints || null, wp: 0, speed: o.speed || 2.3,
        hp: 110, maxHp: 110, alive: true, state: 'patrol',
        walkPhase: (o.index || 0) * 1.1, fireCooldown: 0.7 + (o.index || 0) * 0.17,
        coverTimer: 0, strafeDir: (o.index || 0) % 2 ? 1 : -1,
        firingLaser: 0, coverPoint: null,
        coverPoints: [[-18.5, -10], [-18.5, 8], [18.5, -8], [20.5, 9], [-24, 28], [23, 29], [40, 35], [-40, 30]]
      };
      g.rotation.y = guard.heading;
      state.guards.push(guard);
      return guard;
    }

    // Four roaming courtyard robots + four tower guards (tower guards built above)
    const patrolRoutes = [
      [[-25, 36], [-25, 15], [-8.5, 15], [-8.5, 36]],
      [[24, 37], [24, 15], [38, 15], [38, 37]],
      [[-40, -8], [-21, -8], [-21, 12], [-40, 12]],
      [[7, 45], [44, 45], [44, 36], [7, 36]]
    ];
    patrolRoutes.forEach(function (route, i) {
      createRobotGuard({
        lx: route[0][0], ly: 0, lz: route[0][1],
        heading: Math.atan2(route[1][0] - route[0][0], route[1][1] - route[0][1]),
        waypoints: route, speed: 2.1 + i * 0.08, index: i + 10, scale: 1.02
      });
    });

    /* ---------- Guard dogs ---------- */
    function makeDogMesh() {
      const g = new THREE.Group();
      const fur = lam(0x5b4633);
      const darkFur = lam(0x33261d);
      box(g, 0.48, 0.46, 1.24, fur, 0, 0.72, 0);
      box(g, 0.42, 0.42, 0.46, fur, 0, 0.99, 0.68);
      box(g, 0.26, 0.24, 0.38, darkFur, 0, 0.93, 1.04);
      box(g, 0.11, 0.2, 0.08, darkFur, -0.17, 1.26, 0.58).rotation.z = 0.2;
      box(g, 0.11, 0.2, 0.08, darkFur, 0.17, 1.26, 0.58).rotation.z = -0.2;
      box(g, 0.13, 0.12, 0.52, darkFur, 0, 0.92, -0.92).rotation.x = -0.5;
      const legs = [];
      [[-0.3, 0.42], [0.3, 0.42], [-0.3, -0.38], [0.3, -0.38]].forEach(function (p) {
        const leg = new THREE.Group();
        leg.position.set(p[0], 0.5, p[1]);
        box(leg, 0.16, 0.52, 0.18, fur, 0, -0.26, 0);
        box(leg, 0.17, 0.12, 0.24, darkFur, 0, -0.52, 0.04);
        g.add(leg);
        legs.push(leg);
      });
      const collar = box(g, 0.4, 0.1, 0.38, lam(0xa8322b), 0, 1.02, 0.84);
      mergeGroupStaticChildren(g);
      return { group: g, legs: legs };
    }
    function addDog(lx, lz, idx) {
      const mesh = makeDogMesh();
      markDynamic(mesh.group);
      mesh.group.position.set(lx, 0, lz);
      frame.add(mesh.group);
      const dog = {
        kind: 'dog', group: mesh.group, legs: mesh.legs, lx: lx, ly: 0, lz: lz,
        heading: idx * 1.8, hp: 45, maxHp: 45, alive: true,
        patrol: [[lx - 5, lz - 4], [lx + 5, lz - 2], [lx + 4, lz + 5], [lx - 4, lz + 4]],
        wp: 0, wanderTimer: 0, barkCooldown: 0, biteCooldown: 0, runPhase: idx
      };
      state.dogs.push(dog);
      return dog;
    }
    addDog(-14, 30, 0);
    addDog(18, 26, 1);
    addDog(2, 42, 2);

    /* ---------- Armed guard jeeps ---------- */
    function makeJeepMesh() {
      const g = new THREE.Group();
      const olive = M.olive, dark = M.oliveDark;
      box(g, 2.2, 0.65, 4.4, olive, 0, 0.92, 0);
      box(g, 2.0, 0.38, 1.1, dark, 0, 1.35, 1.55);
      box(g, 2.05, 0.72, 1.7, dark, 0, 1.55, 0.2);
      box(g, 1.88, 0.55, 1.1, olive, 0, 1.43, -1.0);
      // Windshield + roll cage
      box(g, 1.95, 0.55, 0.08, M.darkGlass, 0, 1.62, 1.05);
      [[-0.95, 1.0], [0.95, 1.0], [-0.95, -1.4], [0.95, -1.4]].forEach(function (p) {
        box(g, 0.1, 1.55, 0.1, M.darkSteel, p[0], 2.18, p[1]);
      });
      box(g, 2.0, 0.12, 2.55, M.oliveDark, 0, 2.96, -0.2);
      // Wheels
      [-1.45, 1.45].forEach(function (z) {
        [-1.12, 1.12].forEach(function (x) {
          const w = cyl(g, 0.48, 0.48, 0.34, 9, M.black, x, 0.5, z);
          w.rotation.z = Math.PI / 2;
          box(g, 0.36, 0.36, 0.36, M.steel, x * 0.98, 0.5, z);
        });
      });
      // Mounted machine gun
      const mount = new THREE.Group();
      mount.position.set(0, 2.2, 0.4);
      cyl(mount, 0.12, 0.16, 0.8, 6, M.darkSteel, 0, 0.4, 0);
      const gun = new THREE.Group();
      gun.position.set(0, 0.63, 0);
      box(gun, 0.14, 0.18, 1.75, M.black, 0, 0, 0.45);
      box(gun, 0.08, 0.08, 1.0, M.black, 0, 0, 1.55);
      box(gun, 0.5, 0.25, 0.25, M.darkSteel, 0, 0, 0.1);
      mergeGroupStaticChildren(gun);
      mount.add(gun);
      // Armed robot driver + rear gunner riding in the jeep
      const crewVisor = basic(VISOR_CYAN, { fog: false });
      const crewBody = lam(0x5d656a);
      const crewDark = lam(0x2c3134);
      // Driver silhouette in the front cabin
      box(g, 0.52, 0.62, 0.34, crewBody, -0.45, 2.12, 0.65);
      box(g, 0.36, 0.34, 0.34, crewBody, -0.45, 2.66, 0.68);
      box(g, 0.28, 0.1, 0.06, crewVisor, -0.45, 2.67, 0.86);
      box(g, 0.35, 0.5, 0.28, crewDark, -0.45, 1.72, 0.7);
      // Rear gunner behind the mounted machine gun
      box(g, 0.6, 0.68, 0.38, crewBody, 0.48, 2.16, 0.08);
      box(g, 0.4, 0.38, 0.36, crewBody, 0.48, 2.73, 0.12);
      box(g, 0.3, 0.11, 0.06, crewVisor, 0.48, 2.74, 0.31);
      box(g, 0.2, 0.58, 0.22, crewBody, 0.78, 2.38, 0.3).rotation.x = -0.7;
      box(g, 0.2, 0.58, 0.22, crewBody, 0.18, 2.38, 0.3).rotation.x = -0.7;
      mergeGroupStaticChildren(g);
      g.add(mount);
      return { group: g, mount: mount, gun: gun, visorMat: crewVisor };
    }
    (function buildJeeps() {
      const loop = [
        [-46, 45], [44, 45], [47, 40], [47, -44], [42, -47],
        [-43, -47], [-47, -42], [-47, 42]
      ];
      for (let j = 0; j < 2; j++) {
        const mesh = makeJeepMesh();
        markDynamic(mesh.group);
        frame.add(mesh.group);
        const wp = j === 0 ? 0 : Math.floor(loop.length / 2);
        const jeep = {
          kind: 'jeep', group: mesh.group, mount: mesh.mount, gun: mesh.gun, visorMat: mesh.visorMat,
          loop: loop, wp: wp, lx: loop[wp][0], lz: loop[wp][1],
          heading: 0, speed: 7.2, hp: 180, maxHp: 180, alive: true,
          fireCooldown: 1.2 + j * 0.6, phase: j * 1.7
        };
        state.jeeps.push(jeep);
      }
    })();

    /* ---------- Peaceful roaming wildlife (deer/fox/rabbit/bird) ---------- */
    function makeAnimal(kind) {
      const g = new THREE.Group();
      const legs = [];
      if (kind === 'deer') {
        const fur = lam(0x9b7650), dark = lam(0x5f4630);
        box(g, 0.58, 0.62, 1.35, fur, 0, 1.0, 0);
        box(g, 0.34, 0.62, 0.42, fur, 0, 1.38, 0.58);
        box(g, 0.36, 0.3, 0.55, fur, 0, 1.96, 0.78);
        box(g, 0.22, 0.16, 0.34, dark, 0, 1.9, 1.07);
        [-0.2, 0.2].forEach(function (x) {
          box(g, 0.08, 0.46, 0.08, dark, x, 2.4, 0.72).rotation.z = x < 0 ? -0.3 : 0.3;
          box(g, 0.16, 0.08, 0.08, dark, x * 1.8, 2.52, 0.72).rotation.z = x < 0 ? 0.5 : -0.5;
        });
        [[-0.22, 0.46], [0.22, 0.46], [-0.22, -0.44], [0.22, -0.44]].forEach(function (p) {
          const leg = new THREE.Group(); leg.position.set(p[0], 0.82, p[1]);
          box(leg, 0.16, 0.82, 0.18, fur, 0, -0.41, 0);
          box(leg, 0.17, 0.14, 0.22, dark, 0, -0.82, 0.02);
          g.add(leg); legs.push(leg);
        });
        box(g, 0.22, 0.32, 0.16, dark, 0, 1.12, -0.78);
      } else if (kind === 'fox') {
        const fur = lam(0xb95d2c), cream = lam(0xe8d8bc), dark = lam(0x2e2018);
        box(g, 0.38, 0.4, 0.95, fur, 0, 0.62, 0);
        box(g, 0.3, 0.32, 0.36, fur, 0, 0.88, 0.48);
        box(g, 0.18, 0.16, 0.3, cream, 0, 0.83, 0.77);
        box(g, 0.1, 0.16, 0.08, dark, -0.12, 1.13, 0.42).rotation.z = 0.2;
        box(g, 0.1, 0.16, 0.08, dark, 0.12, 1.13, 0.42).rotation.z = -0.2;
        box(g, 0.18, 0.2, 0.9, fur, 0, 0.76, -0.78).rotation.x = -0.45;
        box(g, 0.14, 0.14, 0.3, cream, 0, 0.98, -1.22).rotation.x = -0.45;
        [[-0.15, 0.3], [0.15, 0.3], [-0.15, -0.3], [0.15, -0.3]].forEach(function (p) {
          const leg = new THREE.Group(); leg.position.set(p[0], 0.48, p[1]);
          box(leg, 0.11, 0.48, 0.12, fur, 0, -0.24, 0);
          box(leg, 0.12, 0.09, 0.16, dark, 0, -0.48, 0.02);
          g.add(leg); legs.push(leg);
        });
      } else if (kind === 'rabbit') {
        const fur = lam(0x9e9380);
        box(g, 0.26, 0.28, 0.42, fur, 0, 0.26, 0);
        box(g, 0.22, 0.23, 0.24, fur, 0, 0.46, 0.23);
        box(g, 0.08, 0.24, 0.06, fur, -0.08, 0.68, 0.2).rotation.z = -0.15;
        box(g, 0.08, 0.24, 0.06, fur, 0.08, 0.68, 0.2).rotation.z = 0.15;
        box(g, 0.16, 0.16, 0.16, lam(0xf0ece2), 0, 0.3, -0.28);
        [[-0.1, 0.14], [0.1, 0.14], [-0.1, -0.14], [0.1, -0.14]].forEach(function (p) {
          const leg = new THREE.Group(); leg.position.set(p[0], 0.2, p[1]);
          box(leg, 0.07, 0.2, 0.08, fur, 0, -0.1, 0);
          g.add(leg); legs.push(leg);
        });
      } else {
        const fur = lam(0xd8d2c6), dark = lam(0x41454a);
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 4), fur);
        body.scale.set(1.4, 0.7, 0.8); body.position.y = 0.1; g.add(body);
        box(g, 0.14, 0.12, 0.18, fur, 0, 0.13, 0.25);
        box(g, 0.07, 0.05, 0.16, lam(0xd39a36), 0, 0.11, 0.38);
        const wings = [];
        [-1, 1].forEach(function (s) {
          const w = new THREE.Group(); w.position.set(0, 0.15, 0);
          box(w, 0.8, 0.04, 0.3, dark, s * 0.42, 0, 0);
          g.add(w); wings.push(w);
        });
        g.userData.wings = wings;
      }
      mergeGroupStaticChildren(g);
      return { group: g, legs: legs };
    }
    (function buildWildlife() {
      const kinds = ['deer', 'deer', 'deer', 'deer', 'fox', 'fox', 'fox', 'rabbit', 'rabbit', 'rabbit', 'rabbit', 'bird', 'bird', 'bird', 'bird', 'bird'];
      kinds.forEach(function (kind, i) {
        const mesh = makeAnimal(kind);
        markDynamic(mesh.group);
        // Distribute animals around the lawns/garden and outside the inner walls.
        const zones = [
          [-36, 4], [36, 6], [-30, 30], [30, 30], [0, 28],
          [-42, 18], [42, 18], [-6, 46], [8, 46], [-32, 42],
          [32, 42], [-42, -12], [42, -8], [12, 34], [-18, 28], [20, 40]
        ];
        const z = zones[i % zones.length];
        const lx = z[0] + (Math.random() - 0.5) * 5;
        const lz = z[1] + (Math.random() - 0.5) * 5;
        const ly = kind === 'bird' ? 1.15 : 0;
        mesh.group.position.set(lx, ly, lz);
        frame.add(mesh.group);
        const a = {
          kind: kind, group: mesh.group, legs: mesh.legs, wings: mesh.group.userData.wings || null,
          lx: lx, ly: ly, lz: lz, homeX: lx, homeZ: lz,
          heading: Math.random() * 6.28, speed: kind === 'bird' ? 0 : (kind === 'rabbit' ? 1.5 : 2.3),
          targetX: lx, targetZ: lz, targetLx: lx, targetLz: lz,
          panic: 0, state: 'idle', timer: Math.random() * 3, wingPhase: i, baseLy: ly,
          radius: kind === 'deer' ? 1.2 : kind === 'fox' ? 0.65 : kind === 'rabbit' ? 0.4 : 0.35
        };
        state.wildlife.push(a);
      });
    })();

    /* ---------- Connecting asphalt road furniture (rails, lights, palms, flowers) ---------- */
    (function buildRoadFurniture() {
      if (!route || !route.len) return;
      const roadGroup = new THREE.Group();
      roadGroup.name = 'CartelWhiteHouse_SpurRoad';
      root.add(roadGroup);
      const rx = route.ux, rz = route.uz, nx = route.nx, nz = route.nz;
      const L = route.len;
      function pointAt(s, lat) {
        const cx = route.start.x + rx * s, cz = route.start.z + rz * s;
        return { x: cx + nx * lat, z: cz + nz * lat };
      }
      const sBegin = 13, sEnd = Math.max(16, L - 15);
      // Guardrails along both sides, stopping short of the gate and NC 12 mouth.
      const railMat = M.steel;
      const postMat = M.darkSteel;
      [-1, 1].forEach(function (side) {
        const lat = side * (ROAD_WIDTH * 0.5 + 0.12);
        const segs = Math.max(1, Math.ceil((sEnd - sBegin) / 3));
        for (let i = 0; i <= segs; i++) {
          const s = sBegin + (sEnd - sBegin) * i / segs;
          const p = pointAt(s, lat);
          const gy = CC.heightAt ? CC.heightAt(p.x, p.z) : route.startY;
          if (i < segs) {
            const p2 = pointAt(sBegin + (sEnd - sBegin) * (i + 1) / segs, lat);
            const gy2 = CC.heightAt ? CC.heightAt(p2.x, p2.z) : route.startY;
            const a = new THREE.Vector3(p.x, gy + 1.08, p.z);
            const b = new THREE.Vector3(p2.x, gy2 + 1.08, p2.z);
            addBeamBetween(roadGroup, a, b, 0.18, railMat);
            const a2 = new THREE.Vector3(p.x, gy + 0.62, p.z);
            const b2 = new THREE.Vector3(p2.x, gy2 + 0.62, p2.z);
            addBeamBetween(roadGroup, a2, b2, 0.18, railMat);
          }
          if (i % 2 === 0 || i === segs) {
            const post = box(roadGroup, 0.14, 1.25, 0.14, postMat, p.x, gy + 0.55, p.z);
            post.rotation.y = Math.atan2(rx, rz);
          }
        }
        // Dense guardrail collision line (swept & continuous)
        const steps = Math.max(1, Math.ceil((sEnd - sBegin) / 1.4));
        for (let i = 0; i <= steps; i++) {
          const s = sBegin + (sEnd - sBegin) * i / steps;
          const p = pointAt(s, lat);
          obstacles.push({ x: p.x, z: p.z, r: 0.5, type: 'guardrail' });
        }
      });
      // Street lights every ~22 m, alternating sides.
      const lampMat = lam(0x4a5358);
      const bulbMat = basic(0xffe8a8, { fog: false });
      const poolGeo = new THREE.PlaneGeometry(11, 11);
      const poolMat = basic(0xffdd99, { transparent: true, opacity: 0.12, additive: true, depthWrite: false, fog: false });
      const glowSpriteMat = new THREE.SpriteMaterial({
        map: glowTex, color: 0xffdc99, transparent: true, opacity: 0.75,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false
      });
      let side = -1;
      for (let s = 16; s <= L - 10; s += 22) {
        const lat = side * (ROAD_WIDTH * 0.5 + 2.4);
        const p = pointAt(s, lat);
        const gy = CC.heightAt ? CC.heightAt(p.x, p.z) : route.startY;
        const pole = cyl(roadGroup, 0.14, 0.2, 7.2, 7, lampMat, p.x, gy + 3.6, p.z);
        pole.name = 'cartel_spur_light';
        const armDir = -side;
        const ax = p.x + nx * armDir * 1.9, az = p.z + nz * armDir * 1.9;
        addBeamBetween(roadGroup,
          new THREE.Vector3(p.x, gy + 7.05, p.z),
          new THREE.Vector3(ax, gy + 7.25, az), 0.16, lampMat);
        box(roadGroup, 0.75, 0.2, 0.48, M.darkSteel, ax, gy + 7.18, az);
        box(roadGroup, 0.5, 0.08, 0.32, bulbMat, ax, gy + 7.05, az);
        const glow = new THREE.Sprite(glowSpriteMat);
        glow.position.set(ax, gy + 7.0, az);
        glow.scale.set(5.2, 5.2, 1);
        roadGroup.add(glow);
        // Ground light pool
        const pool = new THREE.Mesh(poolGeo, poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(ax, gy + 0.13, az);
        roadGroup.add(pool);
        obstacles.push({ x: p.x, z: p.z, r: 0.35, type: 'lamp' });
        side = -side;
      }
      // Palms along both sides. Materials and geometry are shared across the
      // whole row so StaticBatcher can merge every palm into a few batches.
      const palmTrunkMat = lam(0x8a6c47);
      const palmLeafMat = lam(0x3f8a3c);
      const palmLeafMat2 = lam(0x4f9f46);
      const palmCrownMat = lam(0x6c5339);
      const palmLeafGeo = new THREE.BoxGeometry(2.9, 0.1, 0.58);
      function makePalmTree(height, seed) {
        const g = new THREE.Group();
        let segs = Math.max(4, Math.round(height / 1.1));
        let px = 0, pz = 0;
        for (let i = 0; i < segs; i++) {
          const t = i / segs;
          const th = height / segs;
          const seg = cyl(g, 0.22 - t * 0.1, 0.26 - t * 0.09, th + 0.05, 6, palmTrunkMat, px, th * (i + 0.5), pz);
          seg.rotation.z = 0.035 * Math.sin(seed + i);
          px += Math.sin(seed + i * 0.6) * 0.08;
          pz += Math.cos(seed + i * 0.5) * 0.06;
        }
        const topY = height;
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2 + seed;
          const leaf = new THREE.Mesh(palmLeafGeo, i % 2 ? palmLeafMat : palmLeafMat2);
          leaf.position.set(px + Math.sin(a) * 1.35, topY - 0.12 + Math.sin(i * 1.7) * 0.1, pz + Math.cos(a) * 1.35);
          leaf.rotation.y = a;
          leaf.rotation.z = -0.25 + Math.sin(i * 2.1) * 0.08;
          g.add(leaf);
        }
        cyl(g, 0.24, 0.22, 0.42, 6, palmCrownMat, px, topY, pz);
        return g;
      }
      [-1, 1].forEach(function (side) {
        let idx = 0;
        for (let s = 12; s <= L - 8; s += 15, idx++) {
          const lat = side * (ROAD_WIDTH * 0.5 + (9.5 + (idx % 2) * 1.5));
          const p = pointAt(s, lat);
          const gy = CC.heightAt ? CC.heightAt(p.x, p.z) : route.startY;
          const palm = makePalmTree(6.2 + (idx % 3) * 0.7, idx * 1.7 + (side > 0 ? 2 : 0));
          palm.position.set(p.x, gy, p.z);
          palm.rotation.y = idx * 1.31;
          roadGroup.add(palm);
          obstacles.push({ x: p.x, z: p.z, r: 0.7, type: 'tree' });
        }
      });
      // Colorful flowers along both shoulders
      const flowerPositions = [];
      for (let s = 10; s <= L - 6; s += 1.35) {
        [-1, 1].forEach(function (side) {
          for (let k = 0; k < 2; k++) {
            const lat = side * (ROAD_WIDTH * 0.5 + 1.1 + Math.random() * 3.0);
            const p = pointAt(s + (Math.random() - 0.5) * 1.2, lat);
            const gy = CC.heightAt ? CC.heightAt(p.x, p.z) : route.startY;
            flowerPositions.push({ x: p.x, y: gy, z: p.z, color: [0xff4b58, 0xffd84a, 0xff7ec8, 0xfff1e0, 0xc66bff][Math.floor(Math.random() * 5)], s: 0.75 + Math.random() * 0.6 });
          }
        });
      }
      const stemInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.032, 0.5, 4), lam(0x3e7b35), flowerPositions.length);
      const headInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 0), lam(0xffffff), flowerPositions.length);
      stemInst.frustumCulled = false; headInst.frustumCulled = false;
      stemInst.userData.dynamic = true; headInst.userData.dynamic = true;
      const dummy = new THREE.Object3D(), col = new THREE.Color();
      flowerPositions.forEach(function (f, i) {
        dummy.position.set(f.x, f.y + 0.25 * f.s, f.z);
        dummy.rotation.set(0, i, 0);
        dummy.scale.setScalar(f.s);
        dummy.updateMatrix();
        stemInst.setMatrixAt(i, dummy.matrix);
        dummy.position.set(f.x, f.y + 0.58 * f.s, f.z);
        dummy.scale.setScalar(f.s);
        dummy.updateMatrix();
        headInst.setMatrixAt(i, dummy.matrix);
        col.setHex(f.color);
        headInst.setColorAt(i, col);
      });
      stemInst.instanceMatrix.needsUpdate = true;
      headInst.instanceMatrix.needsUpdate = true;
      if (headInst.instanceColor) headInst.instanceColor.needsUpdate = true;
      roadGroup.add(stemInst);
      roadGroup.add(headInst);
      // Asphalt junction apron connecting neatly to NC 12
      const apron = new THREE.Mesh(new THREE.CircleGeometry(12.5, 20),
        lam(0x51565a, { map: asphaltTex }));
      apron.rotation.x = -Math.PI / 2;
      apron.position.set(route.end.x, route.endY + 0.075, route.end.z);
      apron.receiveShadow = true;
      roadGroup.add(apron);
      if (CC.addStaticSurfacePatchRect) {
        CC.addStaticSurfacePatchRect(route.end.x, route.end.z, 11.5, 11.5, route.endY + 0.075, 0);
      }
    })();

    /* ---------- Palm grove inside the compound perimeter ---------- */
    (function buildCompoundPalms() {
      const trunkMat = lam(0x8a6c47);
      const trunkDark = lam(0x6c5339);
      const leafMatA = lam(0x3d8b3a);
      const leafMatB = lam(0x56a74b);
      const leafGeo = new THREE.BoxGeometry(2.9, 0.1, 0.56);
      const coreGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.42, 6);
      const segGeo = new THREE.CylinderGeometry(0.2, 0.25, 1.15, 6);
      const spots = [];
      // Outer perimeter avenue inside the fence (kept clear of towers/gate).
      for (let z = -42; z <= 42; z += 7) {
        spots.push([-51, z]);
        spots.push([51, z]);
      }
      for (let x = -42; x <= 42; x += 7) {
        if (Math.abs(x) < 8) continue;
        spots.push([x, -51]);
      }
      for (let x = -44; x <= 44; x += 8) {
        if (Math.abs(x) < 12) continue;
        spots.push([x, 51]);
      }
      // Inner garden / courtyard clusters.
      const inner = [
        [-40, 8], [-33, 20], [-40, 34], [-26, 36], [-20, 28], [-30, 4],
        [30, 18], [40, 26], [30, 36], [39, 38], [22, 22], [24, 42],
        [-34, -44], [-12, -44], [12, -44], [32, -44],
        [-34, 38], [-18, 41], [18, 39], [34, 41],
        [-43, -8], [-43, -22], [43, -40], [40, -44]
      ];
      inner.forEach(function (p) { spots.push(p); });
      // One instanced mesh per material keeps the whole grove at 4 draw calls
      // instead of ~1,000 individual mesh nodes.
      const trunkMats = [];
      const crownMats = [];
      const leafMatsA = [];
      const leafMatsB = [];
      const rootM = new THREE.Matrix4();
      const partM = new THREE.Matrix4();
      const dummy = new THREE.Object3D();
      function pushPart(list, px, py, pz, rx, ry, rz, sx, sy, sz, order) {
        dummy.position.set(px, py, pz);
        dummy.rotation.order = order || 'XYZ';
        dummy.rotation.set(rx, ry, rz);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        partM.multiplyMatrices(rootM, dummy.matrix);
        list.push(partM.clone());
      }
      let count = 0;
      spots.forEach(function (p, idx) {
        const lx = p[0], lz = p[1];
        // Keep clear of buildings, tower corners, gate and Iron Dome pad.
        if (Math.abs(lx) > 53 || Math.abs(lz) > 53) return;
        if (Math.abs(lx) > 47 && Math.abs(lz) > 47) return;
        if (lx > -17 && lx < 17 && lz > -40 && lz < -16) return;
        if (lx > 19 && lx < 45 && lz > -32 && lz < -12) return;
        if (lx > 9 && lx < 19 && lz > -2 && lz < 10) return;
        if (Math.abs(lx) < 7.5 && lz > -12) return;
        if (lx > -14 && lx < -6 && lz > 47) return;
        const height = 6.2 + ((idx * 37) % 17) * 0.16;
        const seed = idx * 1.73 + 0.4;
        rootM.makeRotationY(seed);
        rootM.setPosition(lx, 0.02, lz);
        let px = 0, pz = 0;
        const segs = Math.max(4, Math.round(height / 1.25));
        const segH = height / segs;
        for (let i = 0; i < segs; i++) {
          const t = i / segs;
          const sc = 0.82 + (1 - t) * 0.2;
          pushPart(trunkMats, px, segH * (i + 0.5), pz,
            0.032 * Math.cos(seed * 0.7 + i * 0.5), 0, 0.045 * Math.sin(seed + i * 0.65),
            sc, segH / 1.15, sc, 'XYZ');
          px += Math.sin(seed + i * 0.6) * 0.055;
          pz += Math.cos(seed + i * 0.5) * 0.045;
        }
        pushPart(crownMats, px, height + 0.02, pz, 0, 0, 0, 1, 1, 1, 'XYZ');
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2 + seed;
          const target = (i % 2 ? leafMatsA : leafMatsB);
          pushPart(target,
            px + Math.sin(a) * 1.32,
            height - 0.08 + Math.sin(i * 1.9 + seed) * 0.1,
            pz + Math.cos(a) * 1.32,
            0.08 * Math.cos(i * 1.4 + seed), a,
            -0.27 + Math.sin(i * 2.1 + seed) * 0.08,
            1, 1, 1, 'YXZ');
        }
        addObstacleCircle(lx, lz, 0.66, 'tree');
        count++;
      });
      function addInstanced(geo, mat, list) {
        if (!list.length) return;
        const inst = new THREE.InstancedMesh(geo, mat, list.length);
        for (let i = 0; i < list.length; i++) inst.setMatrixAt(i, list[i]);
        inst.instanceMatrix.needsUpdate = true;
        inst.frustumCulled = false;
        frame.add(inst);
      }
      addInstanced(segGeo, trunkMat, trunkMats);
      addInstanced(coreGeo, trunkDark, crownMats);
      addInstanced(leafGeo, leafMatA, leafMatsA);
      addInstanced(leafGeo, leafMatB, leafMatsB);
      state.compoundPalms = count;
    })();

    /* ---------- Dense wildflowers across the grassy compound lawns ---------- */
    (function buildCompoundWildflowers() {
      let seed = 0x9e3779b9;
      function rnd() {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      }
      // Mixed meadow palette: daisies/buttercups dominate with purple, pink,
      // orange, blue and red accents.
      const HEAD_COLORS = [
        0xfff7e6, 0xfff7e6, 0xfff7e6,
        0xffe356, 0xffe356, 0xffe356, 0xfff29b,
        0xff8fc7, 0xff8fc7, 0xf06fd0,
        0xb88cff, 0xb88cff, 0x9668ff,
        0xff9a4d, 0xff7a5c,
        0x8fd7ff, 0x72c4ff,
        0xff5d6c, 0xf04a62
      ];
      const STEM_COLORS = [0x4e8b3d, 0x5a9c45, 0x427d36, 0x69ae50];
      const TUFT_COLORS = [0x4f8f3c, 0x63a84a, 0x3d7c35, 0x73b653];

      const flowers = [];
      const tufts = [];

      function isGrass(lx, lz) {
        if (Math.abs(lx) > 53.2 || Math.abs(lz) > 53.2) return false;
        if (Math.abs(lx) > 49.5 && Math.abs(lz) > 49.5) return false; // corner towers
        // Main mansion + steps/portico
        if (lx > -20 && lx < 20 && lz > -43 && lz < -13.2) return false;
        // Ballroom + annex steps/colonnade
        if (lx > 17.5 && lx < 46.5 && lz > -33 && lz < -10.8) return false;
        // Mansion forecourt and ballroom forecourt paving
        if (lx > -26 && lx < 22 && lz > -17 && lz < -3.2) return false;
        if (lx > 17 && lx < 47 && lz > -15 && lz < -3.2) return false;
        // Central driveway from the gate to the mansion steps
        if (Math.abs(lx) < 7.4 && lz > -10) return false;
        // Terraced soil beds / poppy garden (leave those to the existing crops)
        if (lz > -5.4 && lz < 12.2 && Math.abs(lx) > 6.2 && Math.abs(lx) < 49.5) return false;
        // Gatehouse and gate approach pad
        if (lx > -14.5 && lx < -5.5 && lz > 45.0) return false;
        return true;
      }
      function clearOfObstacles(wx, wz, margin) {
        for (let i = 0; i < obstacles.length; i++) {
          const o = obstacles[i];
          if (!o || !isFinite(o.x) || !isFinite(o.z)) continue;
          const r = (o.r != null ? o.r : 0.5) + margin;
          const dx = wx - o.x, dz = wz - o.z;
          if (dx * dx + dz * dz < r * r) return false;
        }
        return true;
      }

      const step = 1.55;
      for (let gx = -52.4; gx <= 52.4; gx += step) {
        for (let gz = -52.4; gz <= 52.4; gz += step) {
          const lx = gx + (rnd() - 0.5) * step * 0.9;
          const lz = gz + (rnd() - 0.5) * step * 0.9;
          if (!isGrass(lx, lz)) continue;
          if (rnd() > 0.66) continue;
          const w = toWorld2(lx, lz);
          if (!clearOfObstacles(w.x, w.z, 0.42)) continue;

          // A clump is usually one flower, sometimes a little cluster of 2-3.
          const extraRoll = rnd();
          const count = extraRoll < 0.25 ? 2 : (extraRoll > 0.92 ? 3 : 1);
          for (let k = 0; k < count; k++) {
            const ox = k === 0 ? 0 : (rnd() - 0.5) * 0.62;
            const oz = k === 0 ? 0 : (rnd() - 0.5) * 0.62;
            const flx = lx + ox, flz = lz + oz;
            if (!isGrass(flx, flz)) continue;
            const fw = toWorld2(flx, flz);
            if (!clearOfObstacles(fw.x, fw.z, 0.30)) continue;
            const h = 0.24 + rnd() * 0.26;
            const s = 0.78 + rnd() * 0.58;
            flowers.push({
              lx: flx, lz: flz,
              h: h,
              s: s,
              color: HEAD_COLORS[Math.floor(rnd() * HEAD_COLORS.length)],
              stemColor: STEM_COLORS[Math.floor(rnd() * STEM_COLORS.length)],
              yaw: rnd() * Math.PI * 2,
              tiltX: (rnd() - 0.5) * 0.5,
              tiltZ: (rnd() - 0.5) * 0.5
            });
          }
          if (tufts.length < 2600 && rnd() < 0.72) {
            tufts.push({
              lx: lx + (rnd() - 0.5) * 0.28,
              lz: lz + (rnd() - 0.5) * 0.28,
              s: 0.8 + rnd() * 0.85,
              color: TUFT_COLORS[Math.floor(rnd() * TUFT_COLORS.length)],
              yaw: rnd() * Math.PI * 2
            });
          }
        }
      }

      if (!flowers.length) return;

      // Thin stem, base at local y = 0.
      const stemGeo = new THREE.CylinderGeometry(0.018, 0.030, 1, 4);
      stemGeo.translate(0, 0.5, 0);

      // Low-poly 5-petal flower face lying in the XZ plane.
      const headGeo = new THREE.BufferGeometry();
      const hp = [0, 0, 0];
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2;
        const rr = (i & 1) === 0 ? 0.155 : 0.055;
        hp.push(Math.cos(a) * rr, 0, Math.sin(a) * rr);
      }
      const hi = [];
      for (let i = 0; i < 10; i++) hi.push(0, 1 + i, 1 + ((i + 1) % 10));
      headGeo.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
      headGeo.setIndex(hi);
      headGeo.computeVertexNormals();

      // Small three-blade grass tuft.
      const tuftGeo = new THREE.BufferGeometry();
      const tp = [];
      for (let b = 0; b < 3; b++) {
        const a = b / 3 * Math.PI * 2;
        const dx = Math.cos(a), dz = Math.sin(a);
        const px = -dz * 0.045, pz = dx * 0.045;
        tp.push(px, 0, pz, -px, 0, -pz, dx * 0.11, 0.24, dz * 0.11);
      }
      tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
      tuftGeo.computeVertexNormals();

      const stemMat = lam(0xffffff);
      const headMat = lam(0xffffff, { side: THREE.DoubleSide });
      const tuftMat = lam(0xffffff, { side: THREE.DoubleSide });
      const stemInst = new THREE.InstancedMesh(stemGeo, stemMat, flowers.length);
      const headInst = new THREE.InstancedMesh(headGeo, headMat, flowers.length);
      const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tufts.length);
      stemInst.name = 'CartelWildflowerStems';
      headInst.name = 'CartelWildflowerHeads';
      tuftInst.name = 'CartelWildflowerTufts';
      stemInst.frustumCulled = false;
      headInst.frustumCulled = false;
      tuftInst.frustumCulled = false;

      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      const baseY = 0.025;

      for (let i = 0; i < flowers.length; i++) {
        const f = flowers[i];
        dummy.position.set(f.lx, baseY, f.lz);
        dummy.rotation.set(0, f.yaw, 0);
        dummy.scale.set(f.s * 0.9, f.h, f.s * 0.9);
        dummy.updateMatrix();
        stemInst.setMatrixAt(i, dummy.matrix);
        col.setHex(f.stemColor);
        stemInst.setColorAt(i, col);

        dummy.position.set(f.lx, baseY + f.h, f.lz);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(f.tiltX, f.yaw, f.tiltZ);
        dummy.scale.set(f.s, f.s, f.s);
        dummy.updateMatrix();
        headInst.setMatrixAt(i, dummy.matrix);
        col.setHex(f.color);
        headInst.setColorAt(i, col);
      }
      dummy.rotation.order = 'XYZ';
      for (let i = 0; i < tufts.length; i++) {
        const t = tufts[i];
        dummy.position.set(t.lx, baseY, t.lz);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.set(t.s, t.s, t.s);
        dummy.updateMatrix();
        tuftInst.setMatrixAt(i, dummy.matrix);
        col.setHex(t.color);
        tuftInst.setColorAt(i, col);
      }
      stemInst.instanceMatrix.needsUpdate = true;
      headInst.instanceMatrix.needsUpdate = true;
      tuftInst.instanceMatrix.needsUpdate = true;
      if (stemInst.instanceColor) stemInst.instanceColor.needsUpdate = true;
      if (headInst.instanceColor) headInst.instanceColor.needsUpdate = true;
      if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
      frame.add(stemInst);
      frame.add(headInst);
      if (tufts.length) frame.add(tuftInst);
      state.wildflowers = flowers.length;
      state.wildflowerTufts = tufts.length;
    })();

    /* ---------- Alert state & helpers ---------- */
    function applyAlertVisuals() {
      const hostile = state.alert === 'HOSTILE';
      const suspicious = state.alert === 'SUSPICIOUS';
      const visorColor = hostile ? VISOR_RED : (suspicious ? 0xffb347 : VISOR_CYAN);
      state.guards.forEach(function (g) { g.mesh.visorMat.color.setHex(visorColor); });
      state.jeeps.forEach(function (j) { if (j.visorMat) j.visorMat.color.setHex(visorColor); });
      state.floods.forEach(function (f) {
        const col = hostile ? 0xff3a2c : (suspicious ? 0xffc44d : 0x5cf0ff);
        f.lensMat.color.setHex(col);
        f.beamMat.color.setHex(col);
        f.beamMat.opacity = hostile ? 0.25 : 0.17;
      });
      state.cams.forEach(function (c) {
        if (!c.active) return;
        c.lensMat.color.setHex(hostile ? 0xff3a2c : (suspicious ? 0xffc44d : 0x58f3ff));
        c.coneMat.color.setHex(hostile ? 0xff3a2c : (suspicious ? 0xffc44d : 0x55e9ff));
        c.coneMat.opacity = hostile ? 0.18 : 0.11;
      });
      if (state.gate) {
        if (!state.gate.destroyed) state.gate.screenMat.color.setHex(hostile ? 0xff3b2f : (state.gate.authorized ? 0x55ff9c : 0xffd257));
      }
      if (state.ironDome) {
        state.ironDome.active = hostile;
        if (!hostile) state.ironDome.target = null;
      }
    }

    function setAlert(level, reason) {
      if (level !== 'PEACEFUL' && level !== 'SUSPICIOUS' && level !== 'HOSTILE') return;
      const order = { PEACEFUL: 0, SUSPICIOUS: 1, HOSTILE: 2 };
      if (order[level] < order[state.alert]) return;
      if (level === state.alert) {
        if (level === 'SUSPICIOUS') state.alertTimer = 0;
        return;
      }
      state.alert = level;
      state.alertTimer = 0;
      if (level === 'SUSPICIOUS') {
        msg('Cartel security: SUSPICIOUS', 2.4);
      } else if (level === 'HOSTILE') {
        if (state.gate) {
          state.gate.authorized = false;
          state.gate.target = 0;
        }
        msg('CARTEL ALERT: HOSTILE' + (reason ? ' — ' + reason : ''), 3.6);
      }
      applyAlertVisuals();
    }

    function damagePlayer(amount) {
      const G = CC.Game;
      if (!G || !G.vehicles) return;
      const p = G.vehicles[G.activeKey];
      if (!p || p.exploded) return;
      if (CC.GTA3UI && CC.GTA3UI.damage) CC.GTA3UI.damage(amount);
      if (!p.isPedestrian && p.registerCrash) p.registerCrash(Math.min(30, 10 + amount));
    }
    function playerPosition() {
      const G = CC.Game;
      const p = G && G.vehicles && G.vehicles[G.activeKey];
      return p && p.pos ? p.pos : null;
    }
    function fireTracer(fromWorld, toWorld, spread, hitChance, damage) {
      const tx = toWorld.x + (Math.random() - 0.5) * (spread || 1.2);
      const ty = toWorld.y + (Math.random() - 0.5) * (spread || 1.2) * 0.6;
      const tz = toWorld.z + (Math.random() - 0.5) * (spread || 1.2);
      if (CC.NPCSystem && CC.NPCSystem._makeTracer && CC.NPCSystem.effects) {
        CC.NPCSystem._makeTracer(fromWorld.x, fromWorld.y, fromWorld.z, tx, ty, tz, 0xff6a45, 0.085);
      }
      if (CC.Audio && CC.Audio.gunshot) { try { CC.Audio.gunshot(); } catch (e) {} }
      if (Math.random() < (hitChance == null ? 0.28 : hitChance)) damagePlayer(damage || 8);
      onGunfire(toWorld, true);
    }
    function onGunfire(pos, fromGuard) {
      if (!pos || fromGuard) return;
      if (state.onGunfire) state.onGunfire(pos);
    }
    // Fix the odd no-op helper above with a clean implementation for the
    // actual public entry point.
    state.onGunfire = function (pos) {
      if (!pos) return;
      const wc = toWorld2(0, 0);
      const dist = Math.hypot(pos.x - wc.x, pos.z - wc.z);
      state.wildlife.forEach(function (a) {
        const aw = toWorld(a.lx, 0, a.lz);
        if (Math.hypot(aw.x - pos.x, aw.z - pos.z) < 85) {
          a.panic = 7 + Math.random() * 2;
          a.state = 'panic';
        }
      });
      if (dist < 165) {
        const lp = toLocal2(pos.x, pos.z);
        const inCompound = Math.abs(lp.x) <= 68 && Math.abs(lp.z) <= 68;
        const rp = atMainSite ? routeProject(pos.x, pos.z) : { dist: 999 };
        if (inCompound || rp.dist <= 26) {
          state.gunfireHeat += 1;
          if (state.gunfireHeat >= 2) setAlert('HOSTILE', 'Gunfire inside compound');
          else setAlert('SUSPICIOUS', 'Gunfire');
        }
      }
    };

    /* ---------- Damage / hitscan ---------- */
    function applyBoxDamage(boxDef, rawDamage, hitWorld) {
      if (!boxDef.alive) return;
      if (boxDef.kind === 'solid') {
        burstWorld(hitWorld.x, hitWorld.y, hitWorld.z, 4, 0xd9cfc0, 0.55, { spread: 0.15, rise: 0.4, life: 0.3 });
        return;
      }
      const amount = rawDamage * (boxDef.damageScale || 10);
      boxDef.hp -= amount;
      burstWorld(hitWorld.x, hitWorld.y, hitWorld.z, 8, 0xffe28a, 0.9, { spread: 0.35, rise: 0.9, life: 0.5 });
      if (boxDef.kind === 'signPanel') {
        const p = boxDef.panel;
        p.flicker = 0.5; p.hp = boxDef.hp;
        if (p.hp <= 0 && p.alive) { boxDef.alive = false; p.alive = false; destroySignPanel(p); }
        else setAlert('SUSPICIOUS', 'Cartel sign damaged');
      } else if (boxDef.kind === 'ballroomSign') {
        const s = boxDef.sign;
        s.flicker = 0.5; s.hp = boxDef.hp;
        if (s.hp <= 0 && s.alive) { boxDef.alive = false; s.alive = false; destroyBallroomSign(s); }
        else setAlert('SUSPICIOUS', 'Ballroom sign damaged');
      } else if (boxDef.kind === 'cctv') {
        boxDef.hp = Math.max(0, boxDef.hp);
        if (boxDef.hp <= 0 && boxDef.cam.active) { boxDef.alive = false; destroyCctv(boxDef.cam); }
        else setAlert('SUSPICIOUS', 'CCTV damaged');
      }
    }

    function applyDynamicHit(target, rawDamage, hitWorld) {
      if (!target.alive) return;
      const amount = rawDamage * 13;
      target.hp -= amount;
      burstWorld(hitWorld.x, hitWorld.y, hitWorld.z, 7, 0xffb347, 0.8, { spread: 0.35, rise: 0.8, life: 0.45 });
      if (target.kind === 'dog') {
        if (target.hp <= 0) {
          target.alive = false;
          target.group.visible = false;
          burstWorld(hitWorld.x, hitWorld.y, hitWorld.z, 12, 0x7d2927, 0.9, { spread: 0.5, rise: 0.4, life: 0.8 });
        }
        setAlert('HOSTILE', 'Cartel dog attacked');
      } else if (target.kind === 'robot') {
        if (target.hp <= 0) {
          target.alive = false;
          target.group.visible = false;
          target.laser.visible = false;
          burstWorld(hitWorld.x, hitWorld.y + 1.2, hitWorld.z, 18, 0xffa53a, 1.2, { spread: 0.8, rise: 1.0, life: 0.8 });
          burstWorld(hitWorld.x, hitWorld.y + 1.0, hitWorld.z, 10, 0x4c5358, 1.0, { spread: 0.8, rise: 0.6, life: 1.1 });
          if (CC.Audio && CC.Audio.explosion) { try { CC.Audio.explosion(); } catch (e) {} }
        }
        setAlert('HOSTILE', 'Cartel guard attacked');
      } else if (target.kind === 'jeep') {
        if (target.hp <= 0) {
          target.alive = false;
          target.group.visible = false;
          burstWorld(hitWorld.x, hitWorld.y, hitWorld.z, 26, 0xff9d2e, 1.6, { spread: 1.8, rise: 1.3, life: 1.1 });
          burstWorld(hitWorld.x, hitWorld.y, hitWorld.z, 14, 0x363a3e, 1.2, { spread: 1.6, rise: 1.2, life: 1.3 });
          if (CC.Audio && CC.Audio.explosion) { try { CC.Audio.explosion(); } catch (e) {} }
        }
        setAlert('HOSTILE', 'Cartel jeep attacked');
      }
    }

    function hitScan(origin, dir, maxT, damage) {
      if (!origin || !dir) return null;
      const oL = toLocal(origin.x, origin.y, origin.z);
      const dL = {
        x: dir.x * cs - dir.z * sn,
        y: dir.y,
        z: dir.x * sn + dir.z * cs
      };
      let bestT = maxT, hitType = null, hitObj = null;
      // Local axis-aligned hit boxes
      for (let i = 0; i < state.hitBoxes.length; i++) {
        const b = state.hitBoxes[i];
        if (!b.alive) continue;
        const minX = b.cx - b.hx, maxX = b.cx + b.hx;
        const minY = b.cy - b.hy, maxY = b.cy + b.hy;
        const minZ = b.cz - b.hz, maxZ = b.cz + b.hz;
        let tmin = 0, tmax = Infinity;
        const axes = [
          [oL.x, dL.x, minX, maxX],
          [oL.y, dL.y, minY, maxY],
          [oL.z, dL.z, minZ, maxZ]
        ];
        let miss = false;
        for (let a = 0; a < 3; a++) {
          const o = axes[a][0], d = axes[a][1], lo = axes[a][2], hi = axes[a][3];
          if (Math.abs(d) < 1e-8) {
            if (o < lo || o > hi) { miss = true; break; }
          } else {
            let t1 = (lo - o) / d, t2 = (hi - o) / d;
            if (t1 > t2) { const q = t1; t1 = t2; t2 = q; }
            if (t1 > tmin) tmin = t1;
            if (t2 < tmax) tmax = t2;
            if (tmin > tmax) { miss = true; break; }
          }
        }
        if (miss) continue;
        const t = tmin > 0.05 ? tmin : (tmax > 0.05 ? tmax : null);
        if (t == null || t >= bestT) continue;
        bestT = t; hitType = 'box'; hitObj = b;
      }
      // Dynamic sphere targets
      function testSphere(target, lx, ly, lz, r) {
        const ox = oL.x - lx, oy = oL.y - ly, oz = oL.z - lz;
        const a = dL.x * dL.x + dL.y * dL.y + dL.z * dL.z;
        if (a < 1e-8) return;
        const b = 2 * (ox * dL.x + oy * dL.y + oz * dL.z);
        const c = ox * ox + oy * oy + oz * oz - r * r;
        const disc = b * b - 4 * a * c;
        if (disc < 0) return;
        const t = (-b - Math.sqrt(disc)) / (2 * a);
        if (t <= 0.05 || t >= bestT) return;
        bestT = t; hitType = 'dyn'; hitObj = target;
      }
      for (let i = 0; i < state.guards.length; i++) {
        const g = state.guards[i];
        if (!g.alive) continue;
        testSphere(g, g.lx, g.ly + 1.35, g.lz, 0.82);
      }
      for (let i = 0; i < state.dogs.length; i++) {
        const d = state.dogs[i];
        if (!d.alive) continue;
        testSphere(d, d.lx, d.ly + 0.75, d.lz, 0.62);
      }
      for (let i = 0; i < state.jeeps.length; i++) {
        const j = state.jeeps[i];
        if (!j.alive) continue;
        testSphere(j, j.lx, 1.5, j.lz, 1.8);
      }
      if (!hitType) return null;
      const px = origin.x + dir.x * bestT;
      const py = origin.y + dir.y * bestT;
      const pz = origin.z + dir.z * bestT;
      const hitWorld = { x: px, y: py, z: pz };
      if (hitType === 'box') applyBoxDamage(hitObj, damage, hitWorld);
      else applyDynamicHit(hitObj, damage, hitWorld);
      return { t: bestT, point: new THREE.Vector3(px, py, pz), kind: hitType === 'box' ? hitObj.kind : hitObj.kind };
    }

    function onExplosion(x, z, opts) {
      const scale = (opts && opts.scale) || 1;
      const radius = Math.max(6, 16 * scale);
      const wc = toWorld2(0, 0);
      const nearDist = Math.hypot(x - wc.x, z - wc.z);
      if (nearDist > 210) return;
      // Wildlife panics from blasts.
      state.wildlife.forEach(function (a) {
        const aw = toWorld(a.lx, 0, a.lz);
        if (Math.hypot(aw.x - x, aw.z - z) < radius * 3) {
          a.panic = 9 + Math.random() * 3;
          a.state = 'panic';
        }
      });
      // Plants destroyed in the blast.
      const lp = toLocal(x, 0, z);
      tramplePlantNear(lp.x, lp.z, radius * 0.8, scale);
      // Signs, cameras, guards, dogs and the gate.
      for (let i = 0; i < state.hitBoxes.length; i++) {
        const b = state.hitBoxes[i];
        if (!b.alive || b.kind === 'solid') continue;
        const cw = toWorld(b.cx, b.cy, b.cz);
        const d = Math.hypot(cw.x - x, cw.z - z);
        if (d < radius) {
          const raw = (radius - d) / radius * (scale > 1 ? 12 : 6);
          applyBoxDamage(b, raw, { x: cw.x, y: cw.y, z: cw.z });
        }
      }
      state.guards.forEach(function (g) {
        if (!g.alive) return;
        const gw = toWorld(g.lx, g.ly, g.lz);
        const d = Math.hypot(gw.x - x, gw.z - z);
        if (d < radius) applyDynamicHit(g, (radius - d) / radius * 8 * scale, gw);
      });
      state.dogs.forEach(function (d0) {
        if (!d0.alive) return;
        const dw = toWorld(d0.lx, d0.ly, d0.lz);
        const d = Math.hypot(dw.x - x, dw.z - z);
        if (d < radius) applyDynamicHit(d0, (radius - d) / radius * 9 * scale, dw);
      });
      state.jeeps.forEach(function (j) {
        if (!j.alive) return;
        const jw = toWorld(j.lx, 0, j.lz);
        const d = Math.hypot(jw.x - x, jw.z - z);
        if (d < radius) applyDynamicHit(j, (radius - d) / radius * 9 * scale, jw);
      });
      if (state.gate && !state.gate.destroyed) {
        const gw = toWorld(0, 1.5, FENCE);
        const d = Math.hypot(gw.x - x, gw.z - z);
        if (d < radius + 2 && scale >= 1.2) destroyGate('Explosive breach');
      }
      if (nearDist < 190) setAlert('HOSTILE', 'Explosion at compound');
    }

    /* ---------- Iron Dome missiles ---------- */
    function ironDomeFire(target) {
      const dome = state.ironDome;
      if (!dome || !target) return;
      frame.updateMatrixWorld(true);
      dome.launcher.updateMatrixWorld(true);
      const muzzle = dome.launcher.localToWorld(new THREE.Vector3(0, 1.6, 2.0));
      const start = new THREE.Vector3().copy(muzzle);
      // Low-poly Tamir interceptor mesh
      const mg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.1, 6), lam(0xd8d5c8));
      body.rotation.x = Math.PI / 2; mg.add(body);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.55, 6), lam(0x8f2c26));
      nose.rotation.x = Math.PI / 2; nose.position.z = 1.25; mg.add(nose);
      const finMat = lam(0x5f6368);
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (f) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(f[0] ? 0.55 : 0.06, f[1] ? 0.55 : 0.06, 0.55), finMat);
        fin.position.set(f[0] * 0.28, f[1] * 0.28, -0.78);
        mg.add(fin);
      });
      markDynamic(mg);
      mg.position.copy(start);
      scene.add(mg);
      const trailGeo = new THREE.BufferGeometry().setFromPoints([start.clone(), start.clone()]);
      const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xffe4b0, transparent: true, opacity: 0.85, depthWrite: false }));
      scene.add(trail);
      const vel = new THREE.Vector3(dome.launcher.getWorldDirection(new THREE.Vector3()).x,
        dome.launcher.getWorldDirection(new THREE.Vector3()).y,
        dome.launcher.getWorldDirection(new THREE.Vector3()).z).multiplyScalar(22);
      dome.missiles.push({
        mesh: mg, trail: trail, trailGeo: trailGeo, pos: start.clone(), vel: vel,
        life: 6.5, smokeTimer: 0, target: target, radius: 2.2
      });
    }
    function updateIronDomeMissiles(dt) {
      const dome = state.ironDome;
      if (!dome) return;
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = dome.missiles.length - 1; i >= 0; i--) {
        const m = dome.missiles[i];
        m.life -= dt;
        const t = m.target;
        const player = CC.Game && CC.Game.vehicles && CC.Game.vehicles[CC.Game.activeKey];
        const targetPos = (t && t.pos) ? t.pos : (player && player.pos ? player.pos : null);
        if (m.life <= 0 || !targetPos) {
          disposeIronMissile(dome, i);
          continue;
        }
        const to = new THREE.Vector3(targetPos.x, targetPos.y + 1.0, targetPos.z).sub(m.pos);
        const dist = to.length();
        if (dist < 4.0) {
          // Proximity detonation
          const pos = m.pos.clone();
          if (nativeCreateExplosion) nativeCreateExplosion(pos.x, pos.z, { scale: 1.35, y: pos.y });
          if (CC.Audio && CC.Audio.explosion) { try { CC.Audio.explosion(); } catch (e) {} }
          if (player && player.pos) {
            const pd = Math.hypot(player.pos.x - pos.x, (player.pos.y || 0) - pos.y, player.pos.z - pos.z);
            if (pd < 16) {
              const k = 1 - pd / 16;
              if (CC.GTA3UI && CC.GTA3UI.damage) CC.GTA3UI.damage(26 + 20 * k);
              if (player.registerCrash) player.registerCrash(28 + 20 * k);
              if (!player.isPedestrian) {
                const dx = player.pos.x - pos.x, dz = player.pos.z - pos.z;
                const dl = Math.hypot(dx, dz) || 1;
                player.pos.x += dx / dl * k * 2.2; player.pos.z += dz / dl * k * 2.2;
                if (player.speed) player.speed *= 0.6;
              }
            }
          }
          msg('Iron Dome Tamir interceptor detonation!', 2.2);
          disposeIronMissile(dome, i);
          continue;
        }
        // Lead the target a little.
        const lead = Math.min(0.85, dist / 110);
        const tv = { x: 0, y: 0, z: 0 };
        if (player && player.pos === targetPos) {
          const sp = player.speed || 0;
          const hd = player.heading != null ? player.heading : (player.group ? player.group.rotation.y : 0);
          tv.x = Math.sin(hd) * sp * lead;
          tv.z = Math.cos(hd) * sp * lead;
          tv.y = (player.velY || 0) * lead;
        }
        const want = new THREE.Vector3(targetPos.x + tv.x, targetPos.y + 1.0 + tv.y, targetPos.z + tv.z).sub(m.pos);
        const wl = want.length() || 1;
        want.multiplyScalar(1 / wl);
        m.vel.lerp(want.multiplyScalar(58), clamp(dt * 4.5, 0, 1));
        const vl = m.vel.length() || 1;
        m.vel.multiplyScalar(58 / vl);
        const stepTime = Math.min(dt, Math.max(0.006, (dist - 0.6) / 58));
        m.pos.addScaledVector(m.vel, stepTime);
        m.mesh.position.copy(m.pos);
        const dir = m.vel.clone().normalize();
        m.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
        const arr = m.trailGeo.attributes.position.array;
        arr[0] = m.pos.x; arr[1] = m.pos.y; arr[2] = m.pos.z;
        arr[3] = m.pos.x - dir.x * 4.5; arr[4] = m.pos.y - dir.y * 4.5; arr[5] = m.pos.z - dir.z * 4.5;
        m.trailGeo.attributes.position.needsUpdate = true;
        m.smokeTimer -= dt;
        if (m.smokeTimer <= 0) {
          m.smokeTimer = 0.045;
          burstWorld(m.pos.x, m.pos.y, m.pos.z, 1, 0xbdb8ad, 0.28,
            { spread: 0.25, rise: 0.25, vxz: 0.3, life: 0.65 });
        }
      }
    }
    function disposeIronMissile(dome, idx) {
      const m = dome.missiles[idx];
      if (!m) return;
      scene.remove(m.mesh);
      scene.remove(m.trail);
      if (m.trailGeo) m.trailGeo.dispose();
      m.mesh.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
      });
      dome.missiles.splice(idx, 1);
    }

    /* ---------- Terminal interaction ---------- */
    function currentHint(playerWorldPos) {
      if (!playerWorldPos) return '';
      const g = state.gate;
      if (!g || g.destroyed) return '';
      const dx = playerWorldPos.x - pos.x, dz = playerWorldPos.z - pos.z;
      if (dx * dx + dz * dz > 70 * 70) return '';
      const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      const tx = g.terminalLocal[0], tz = g.terminalLocal[1];
      const tdx = lx - tx, tdz = lz - tz;
      if (tdx * tdx + tdz * tdz > 5.7 * 5.7) return '';
      if (state.alert === 'HOSTILE') return 'GATE TERMINAL &nbsp;•&nbsp; LOCKED — HOSTILE ALERT';
      return 'E / R3 &nbsp;•&nbsp; ' + (g.authorized ? 'CYCLE SECURITY GATE' : 'HACK GATE TERMINAL');
    }
    function interact(player) {
      const G = CC.Game;
      const p = player || (G && G.vehicles && G.vehicles[G.activeKey]);
      if (!p || !p.pos) return false;
      const l = toLocal2(p.pos.x, p.pos.z);
      const g = state.gate;
      if (!g || g.destroyed) return false;
      const tx = g.terminalLocal[0], tz = g.terminalLocal[1];
      if (Math.hypot(l.x - tx, l.z - tz) > 5.7) return false;
      if (state.alert === 'HOSTILE') {
        msg('Gate terminal locked — hostile alert', 2.2);
        return true;
      }
      if (!g.authorized) {
        g.authorized = true;
        g.hacked = true;
        g.screenMat.color.setHex(0x55ff9c);
        msg('Gate terminal hacked — security gate opening', 2.8);
        setAlert('SUSPICIOUS', 'Terminal hacked');
      } else {
        g.authorized = false;
        g.screenMat.color.setHex(0xffd257);
        msg('Security gate secured', 2.2);
      }
      return true;
    }

    /* ---------- Per-frame update ---------- */
    function update(dt, player) {
      dt = Math.min(0.05, Math.max(0, Number(dt) || 0));
      state.time += dt;

      // Weather-driven flag cloth + pastel White House night floods.
      if (state.whiteHouseFlagRow) {
        const W = CC.Weather;
        const storm = CC.StormSystem;
        const stormReady = !!(storm && storm.ready);
        const windNorm = stormReady && typeof storm.windNorm === 'number'
          ? storm.windNorm
          : (W && typeof W.wind === 'number' ? W.wind : 0.05);
        const gust = stormReady && typeof storm.gust === 'number' ? storm.gust : undefined;
        const windSpeed = 0.65 + Math.max(0, Math.min(1, windNorm)) * 2.4 +
          (gust != null ? (gust - 0.5) * 0.22 : 0);
        const wx = W && isFinite(W.windX) ? W.windX : 0;
        const wz = W && isFinite(W.windZ) ? W.windZ : 0;
        const windAngleRad = (Math.abs(wx) + Math.abs(wz) > 1e-4) ? Math.atan2(wz, wx) : 0.35;
        const wetness = W && isFinite(W.rain) ? Math.max(0, Math.min(1, W.rain)) : 0;
        state.whiteHouseFlagRow.update(dt, {
          windAngleRad: windAngleRad,
          windSpeed: windSpeed,
          wetness: wetness,
          gust: gust
        });
        const flagNight = !!(W && W.night > 0.45);
        if (state.whiteHouseFlagRowNight !== flagNight) {
          state.whiteHouseFlagRowNight = flagNight;
          state.whiteHouseFlagRow.setNightMode(flagNight);
        }
      }

      const G = CC.Game, N = CC.NPCSystem;
      const active = player || (G && G.vehicles && G.vehicles[G.activeKey]);
      const ppos = active && active.pos ? active.pos : null;
      const worldCenter = siteCenter;
      const localPlayer = { x: 0, z: 0, y: 0 };
      let distToSite = Infinity;
      if (ppos) {
        const pdx = ppos.x - worldCenter.x, pdz = ppos.z - worldCenter.z;
        localPlayer.x = pdx * cs - pdz * sn;
        localPlayer.y = (ppos.y || 0) - baseY;
        localPlayer.z = pdx * sn + pdz * cs;
        distToSite = Math.hypot(pdx, pdz);
      }
      state.lastPlayerLocal = localPlayer;
      // Nothing inside the estate simulates once the player is far away.
      const simulateNear = distToSite < 360 || state.missiles.length > 0;

      // ---- safe-house rule: police forbidden, crimes ignored inside ----
      state.safeNoticeCooldown = Math.max(0, state.safeNoticeCooldown - dt);
      const safe = ppos && isSafeZone(ppos.x, ppos.z);
      if (safe && N) {
        if (N.wanted && N.clearWanted && state.safeNoticeCooldown <= 0) {
          N.clearWanted();
          state.safeNoticeCooldown = 4;
          msg('Cartel safe house — police will not enter', 2.6);
        }
        if (N.policeCars) {
          N.policeCars.forEach(function (pc) {
            if (!pc || pc.disabled) return;
            const pp = pc.pos || (pc.group && pc.group.position);
            if (pp && Math.hypot(pp.x - worldCenter.x, pp.z - worldCenter.z) < 130) {
              pc.chase = false;
            }
          });
        }
      }

      // ---- Sync with the native wanted system ----
      if (N && N.wantedStars >= 2 && ppos && Math.hypot(ppos.x - worldCenter.x, ppos.z - worldCenter.z) < 150) {
        setAlert('HOSTILE', 'Wanted level');
      }
      if (N && N.wantedStars > 0 && safe) {
        // Player crime escalation inside the compound still alarms the cartel.
        if (state.alert === 'PEACEFUL') setAlert('SUSPICIOUS', 'Wanted player nearby');
      }

      // ---- Suspicion decay ----
      state.alertTimer += dt;
      if (state.alert === 'SUSPICIOUS' && state.alertTimer > 14) {
        state.alert = 'PEACEFUL';
        state.alertTimer = 0;
        state.cctvExposure = 0;
        state.gunfireHeat = 0;
        applyAlertVisuals();
      }
      state.gunfireHeat = Math.max(0, state.gunfireHeat - dt * 0.28);
      if (state.alert === 'HOSTILE' && ppos) {
        const dist = Math.hypot(ppos.x - worldCenter.x, ppos.z - worldCenter.z);
        if (dist > 260 && (!N || !N.wanted) && state.alertTimer > 35) {
          state.alert = 'PEACEFUL';
          state.alertTimer = 0;
          state.cctvExposure = 0;
          applyAlertVisuals();
        }
      }

      // ---- Gate animation & authorization ----
      const gate = state.gate;
      if (gate) {
        const pdistGate = ppos ? Math.hypot(ppos.x - gateWorld.x, ppos.z - gateWorld.z) : 999;
        if (gate.destroyed) gate.target = 1;
        else gate.target = (gate.authorized && state.alert !== 'HOSTILE' && pdistGate < 34) ? 1 : 0;
        gate.open += (gate.target - gate.open) * (1 - Math.exp(-5.5 * dt));
        if (gate.open < 0.015) gate.open = 0;
        if (gate.open > 0.985) gate.open = 1;
        if (!gate.destroyed) {
          gate.group.position.x = -11.4 * gate.open;
          gate.boomPivot.rotation.z = -1.15 * gate.open;
          const blockOn = gate.open < 0.55;
          gate.colliders.forEach(function (o) { o.disabled = !blockOn; });
        }
      }

      // ---- CCTV sweep & intrusion detection ----
      if (simulateNear) {
        let seen = false;
        state.cams.forEach(function (cam) {
          if (!cam.active) return;
          const sweep = Math.sin(state.time * 0.55 + cam.sweepPhase) * 0.72;
          cam.yaw = cam.baseYaw + sweep;
          cam.group.rotation.y = cam.yaw;
          cam.cone.rotation.x = 0.17 + Math.sin(state.time * 0.37 + cam.sweepPhase) * 0.05;
          if (!ppos) return;
          const wx = pos.x + cam.lx * cs + cam.lz * sn;
          const wz = pos.z - cam.lx * sn + cam.lz * cs;
          const dx = ppos.x - wx, dz = ppos.z - wz;
          const dist = Math.hypot(dx, dz);
          if (dist > cam.range || dist < 0.5) return;
          const fwdX = Math.sin(cam.yaw), fwdZ = Math.cos(cam.yaw);
          const dot = (dx * fwdX + dz * fwdZ) / dist;
          if (dot < cam.fov) return;
          // Ignore if player is extremely high above the cone.
          if ((ppos.y || 0) - (baseY + cam.ly) > 18) return;
          seen = true;
        });
        if (seen && state.alert !== 'HOSTILE') {
          state.cctvExposure += dt;
          if (state.cctvExposure > 1.8) setAlert('SUSPICIOUS', 'Seen by CCTV');
          if (state.cctvExposure > 5.2) setAlert('HOSTILE', 'Lingered in CCTV cone');
        } else {
          state.cctvExposure = Math.max(0, state.cctvExposure - dt * 0.5);
        }
      }

      const hostile = state.alert === 'HOSTILE';
      const suspicious = state.alert === 'SUSPICIOUS';
      const playerSpeed = active && active.pos ? Math.abs(active.speed != null ? active.speed : (active.vel ? active.vel.length() : 0)) : 0;

      // ---- Sign flicker ----
      if (simulateNear) {
        state.signPanels.forEach(function (p) {
          if (!p.alive) return;
          if (p.flicker > 0) p.flicker = Math.max(0, p.flicker - dt);
          const damaged = p.hp < p.maxHp;
          if (damaged) {
            const fl = p.flicker > 0 ? 0.35 + Math.random() * 0.7 : (0.72 + Math.sin(state.time * 18 + p.index) * 0.2);
            p.mat.color.setScalar(Math.max(0.25, fl));
            p.face.visible = !(p.flicker > 0 && Math.random() < 0.35);
          } else {
            p.mat.color.setScalar(1);
            p.face.visible = true;
          }
        });
        if (state.ballroomSign && state.ballroomSign.alive) {
          const s = state.ballroomSign;
          if (s.flicker > 0) s.flicker = Math.max(0, s.flicker - dt);
          if (s.hp < s.maxHp) {
            const fl = s.flicker > 0 ? 0.25 + Math.random() * 0.7 : (0.7 + Math.sin(state.time * 22) * 0.22);
            s.mat.color.setScalar(Math.max(0.22, fl));
            s.group.visible = !(s.flicker > 0 && Math.random() < 0.35);
          } else {
            s.mat.color.setScalar(1);
            s.group.visible = true;
          }
        }
      }

      // ---- Pastel ground floodlights (subtle shimmer, independent of alert) ----
      if (state.viceFloods.length) {
        for (let i = 0; i < state.viceFloods.length; i++) {
          const f = state.viceFloods[i];
          const wave = 0.93 + 0.07 * Math.sin(state.time * 0.85 + f.phase);
          f.beamMat.opacity = f.beamBase * wave;
          f.poolMat.opacity = f.poolBase * wave;
          f.washMat.opacity = f.washBase * wave;
          f.haloMat.opacity = f.haloBase * (0.88 + 0.12 * wave);
          if (f.light) f.light.intensity = f.lightBase * (0.94 + 0.06 * wave);
        }
      }

      // ---- Floodlights & Iron Dome radar ----
      if (simulateNear) {
      state.floods.forEach(function (f, i) {
        let ty, tp;
        if (hostile && ppos) {
          const tx = localPlayer.x - f.lx, tz = localPlayer.z - f.lz;
          ty = Math.atan2(tx, tz);
          const flat = Math.hypot(tx, tz) || 1;
          tp = clamp(Math.atan2(localPlayer.y - 0.5, flat), -0.85, 0.2);
        } else if (suspicious) {
          ty = Math.PI + Math.sin(state.time * 0.8 + f.phase) * 0.6;
          tp = -0.22;
        } else {
          ty = Math.sin(state.time * 0.35 + f.phase) * 1.25;
          tp = -0.58 + Math.sin(state.time * 0.22 + i) * 0.12;
        }
        let dy = ty - f.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        f.yaw += clamp(dy, -dt * (hostile ? 3.8 : 0.8), dt * (hostile ? 3.8 : 0.8));
        f.pitch += (tp - f.pitch) * Math.min(1, dt * (hostile ? 5 : 1.3));
        f.head.rotation.order = 'YXZ';
        f.head.rotation.y = f.yaw;
        f.head.rotation.x = f.pitch;
      });
      if (state.ironDome) {
        const dome = state.ironDome;
        dome.radarAngle += dt * (dome.active ? 1.8 : 0.55);
        dome.radar.rotation.y = dome.radarAngle;
        const blink = Math.sin(state.time * 5.5) > 0;
        dome.beaconMat.color.setHex(dome.active ? (blink ? 0xff3b2f : 0x401512) : (blink ? 0x66ff99 : 0x163b22));
        dome.cooldown = Math.max(0, dome.cooldown - dt);
        // Locate airborne player vehicle during HOSTILE.
        let target = null;
        if (dome.active && ppos) {
          const ground = CC.heightAt ? CC.heightAt(ppos.x, ppos.z) : 0;
          const alt = (ppos.y || 0) - ground;
          const aerial = !!(active && (active.isAircraft || active.key === 'fpv' || active.key === 'jetpack')) || alt > 8;
          if (aerial && alt > 6 && Math.hypot(ppos.x - worldCenter.x, ppos.z - worldCenter.z) < 430) {
            target = active;
          }
        }
        dome.target = target;
        if (target) {
          const tx = ppos.x - worldCenter.x, tz = ppos.z - worldCenter.z;
          const desiredYaw = Math.atan2(tx, tz);
          let dy = desiredYaw - dome.yaw;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          dome.yaw += clamp(dy, -dt * 2.1, dt * 2.1);
          const flat = Math.hypot(tx, tz) || 1;
          const desiredPitch = clamp(Math.atan2((ppos.y || 0) - (baseY + 3), flat), 0.15, 1.35);
          dome.pitch += (desiredPitch - dome.pitch) * Math.min(1, dt * 2.5);
          if (dome.cooldown <= 0 && Math.abs(dy) < 0.22) {
            ironDomeFire(target);
            dome.cooldown = 2.6;
          }
        } else {
          dome.yaw += dt * 0.18;
        }
        dome.launcher.rotation.y = dome.yaw;
        dome.launcher.rotation.x = -dome.pitch;
        updateIronDomeMissiles(dt);
      }

      // ---- Robot guards ----
      state.guards.forEach(function (g) {
        if (!g.alive) return;
        let moving = false;
        let aiming = false;
        if (g.fixed) {
          const desired = hostile && ppos ? Math.atan2(localPlayer.x - g.lx, localPlayer.z - g.lz) : g.baseHeading;
          let dy = desired - g.heading;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          g.heading += clamp(dy, -dt * 2.4, dt * 2.4);
          aiming = hostile && Math.abs(dy) < 0.55;
        } else if (hostile && ppos) {
          const dx = localPlayer.x - g.lx, dz = localPlayer.z - g.lz;
          const dist = Math.hypot(dx, dz) || 1;
          const wantHeading = Math.atan2(dx, dz);
          let dy = wantHeading - g.heading;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          g.heading += clamp(dy, -dt * 5.2, dt * 5.2);
          aiming = Math.abs(dy) < 0.35;
          // Hold cover range ~12-18m and strafe around the intruder unless tower/melee.
          if (dist > 20) {
            const sp = g.speed * 1.25 * dt;
            g.lx += (dx / dist) * sp; g.lz += (dz / dist) * sp; moving = true;
          } else if (dist < 10) {
            const sp = g.speed * dt;
            g.lx -= (dx / dist) * sp; g.lz -= (dz / dist) * sp; moving = true;
          } else {
            const strafe = Math.sin(state.time * 0.9 + g.index * 1.7) * g.strafeDir;
            const sp = g.speed * 0.75 * dt * strafe;
            g.lx += (-dz / dist) * sp; g.lz += (dx / dist) * sp; moving = Math.abs(strafe) > 0.15;
          }
          // Keep courtyard guards inside fence/near their patrol zone.
          g.lx = clamp(g.lx, -49, 49);
          g.lz = clamp(g.lz, -49, 50);
        } else if (g.waypoints && g.waypoints.length) {
          const wp = g.waypoints[g.wp % g.waypoints.length];
          const dx = wp[0] - g.lx, dz = wp[1] - g.lz;
          const d = Math.hypot(dx, dz);
          if (d < 0.8) {
            g.wp = (g.wp + 1) % g.waypoints.length;
          } else {
            const sp = g.speed * (suspicious ? 1.25 : 1.0) * dt;
            g.lx += dx / d * sp; g.lz += dz / d * sp;
            const want = Math.atan2(dx, dz);
            let dy = want - g.heading;
            while (dy > Math.PI) dy -= Math.PI * 2;
            while (dy < -Math.PI) dy += Math.PI * 2;
            g.heading += clamp(dy, -dt * 4.5, dt * 4.5);
            moving = true;
          }
        }
        g.group.position.set(g.lx, g.ly, g.lz);
        g.group.rotation.y = g.heading;
        // Leg/arm animation
        if (moving) g.walkPhase += dt * 7.5;
        const swing = moving ? Math.sin(g.walkPhase) * 0.5 : 0;
        g.mesh.legL.rotation.x = swing;
        g.mesh.legR.rotation.x = -swing;
        g.mesh.armL.rotation.x = aiming ? -1.28 : -0.12 + swing * 0.25;
        g.mesh.armR.rotation.x = aiming ? -1.38 : -0.18 - swing * 0.25;
        g.mesh.armR.rotation.z = aiming ? 0.12 : 0;
        g.group.position.y = g.ly + (moving ? Math.abs(Math.sin(g.walkPhase * 2)) * 0.035 : 0);

        // Laser sight and firing
        const showLaser = hostile && ppos && aiming && g.tower !== true ? true : (hostile && ppos && aiming);
        // Scripted cover: damaged guards or periodic break-offs dart to nearby
        // courtyard cover, crouch low, then pop back up to return fire.
        g.coverTimer = Math.max(0, g.coverTimer - dt);
        if (hostile && ppos && !g.fixed) {
          if (g.coverTimer <= 0 && g.hp < g.maxHp * 0.72 && Math.random() < dt * 0.45) {
            let best = null, bestD = Infinity;
            const cps = g.coverPoints || [];
            for (let ci = 0; ci < cps.length; ci++) {
              const dx = cps[ci][0] - g.lx, dz = cps[ci][1] - g.lz;
              const d = Math.hypot(dx, dz);
              if (d > 34 || d < 2) continue;
              const pd = Math.hypot(cps[ci][0] - localPlayer.x, cps[ci][1] - localPlayer.z);
              if (pd < 7) continue;
              if (d + Math.max(0, 24 - pd) * 0.2 < bestD) { bestD = d + Math.max(0, 24 - pd) * 0.2; best = cps[ci]; }
            }
            if (best) { g.coverPoint = best; g.coverTimer = 3.4; }
          }
          if (g.coverTimer > 0 && g.coverPoint) {
            const dx = g.coverPoint[0] - g.lx, dz = g.coverPoint[1] - g.lz;
            const d = Math.hypot(dx, dz);
            if (d > 0.9) {
              const sp = g.speed * 1.8 * dt;
              g.lx += dx / d * sp; g.lz += dz / d * sp;
              moving = true;
            }
            aiming = false;
          }
        }
        const crouch = g.coverTimer > 0 && g.coverPoint &&
          Math.hypot(g.coverPoint[0] - g.lx, g.coverPoint[1] - g.lz) < 1.4;
        g.group.scale.y = crouch ? 0.76 : 1;
        g.laser.visible = !!showLaser && !crouch;
        if (showLaser) {
          const wpLocal = toLocal(ppos.x, ppos.y + 1.1, ppos.z);
          const arr = g.laser.geometry.attributes.position.array;
          const hx = Math.sin(g.heading), hz = Math.cos(g.heading);
          arr[0] = g.lx + hx * 0.5 + hz * 0.33;
          arr[1] = g.ly + 1.42;
          arr[2] = g.lz + hz * 0.5 - hx * 0.33;
          arr[3] = wpLocal.x; arr[4] = wpLocal.y; arr[5] = wpLocal.z;
          g.laser.geometry.attributes.position.needsUpdate = true;
        }
        g.fireCooldown -= dt;
        if (hostile && ppos && aiming && g.fireCooldown <= 0) {
          const dist = Math.hypot(localPlayer.x - g.lx, localPlayer.z - g.lz);
          if (dist < 78) {
            g.fireCooldown = 0.85 + Math.random() * 0.85;
            const muzzle = toWorld(
              g.lx + Math.sin(g.heading) * 0.35 + Math.cos(g.heading) * 0.3,
              g.ly + 1.42,
              g.lz + Math.cos(g.heading) * 0.35 - Math.sin(g.heading) * 0.3
            );
            const targetW = new THREE.Vector3(ppos.x, (ppos.y || 0) + 0.9, ppos.z);
            const chance = clamp(0.34 - dist / 260 - (playerSpeed > 12 ? 0.1 : 0), 0.06, 0.3);
            fireTracer(muzzle, targetW, 1.1 + dist * 0.012, chance, 6 + Math.random() * 4);
          }
        }
      });

      // ---- Guard dogs ----
      state.dogs.forEach(function (d) {
        if (!d.alive) return;
        let moving = false;
        let run = false;
        d.barkCooldown = Math.max(0, d.barkCooldown - dt);
        d.biteCooldown = Math.max(0, d.biteCooldown - dt);
        const dxp = localPlayer.x - d.lx, dzp = localPlayer.z - d.lz;
        const pd = Math.hypot(dxp, dzp);
        if (hostile && ppos && pd < 85 && (active && active.isPedestrian)) {
          run = true;
          const sp = 8.8 * dt;
          if (pd > 1.6) {
            // Flank slightly: spiral approach around the player.
            const ang = Math.atan2(-dxp, -dzp) + Math.sin(state.time * 1.7 + d.runPhase) * 0.45;
            d.lx += Math.cos(ang) * -sp * -1;
            d.lz += Math.sin(ang) * -sp * -1;
            moving = true;
          }
          const want = Math.atan2(dxp, dzp);
          let dy = want - d.heading;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          d.heading += clamp(dy, -dt * 7, dt * 7);
          if (pd < 2.2 && d.biteCooldown <= 0) {
            d.biteCooldown = 1.1;
            damagePlayer(10);
            if (d.barkCooldown <= 0) { d.barkCooldown = 1.4; burstWorld(toWorld(d.lx, 0.8, d.lz).x, baseY + 0.8, toWorld(d.lx, 0.8, d.lz).z, 4, 0x774533, 0.6); }
          }
        } else if (hostile && ppos && pd < 35) {
          const want = Math.atan2(dxp, dzp);
          let dy = want - d.heading;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          d.heading += clamp(dy, -dt * 3, dt * 3);
        } else {
          const wp = d.patrol[d.wp % d.patrol.length];
          const dx = wp[0] - d.lx, dz = wp[1] - d.lz;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.9) {
            d.wanderTimer -= dt;
            if (d.wanderTimer <= 0) {
              d.wanderTimer = 2 + Math.random() * 3;
              d.wp = (d.wp + 1 + Math.floor(Math.random() * 2)) % d.patrol.length;
            }
          } else {
            const sp = (suspicious ? 3.2 : 2.5) * dt;
            d.lx += dx / dist * sp; d.lz += dz / dist * sp;
            const want = Math.atan2(dx, dz);
            let dy = want - d.heading;
            while (dy > Math.PI) dy -= Math.PI * 2;
            while (dy < -Math.PI) dy += Math.PI * 2;
            d.heading += clamp(dy, -dt * 5, dt * 5);
            moving = true;
          }
        }
        d.group.position.set(d.lx, 0, d.lz);
        d.group.rotation.y = d.heading;
        const phase = state.time * (run ? 15 : 7) + d.runPhase;
        d.legs.forEach(function (leg, li) {
          leg.rotation.x = moving ? Math.sin(phase + (li % 2) * Math.PI + (li > 1 ? Math.PI : 0)) * 0.65 : 0;
        });
      });

      // ---- Armed jeeps patrol ---
      state.jeeps.forEach(function (j) {
        if (!j.alive) return;
        const loop = j.loop;
        const wp = loop[j.wp % loop.length];
        const dx = wp[0] - j.lx, dz = wp[1] - j.lz;
        const d = Math.hypot(dx, dz);
        if (d < 1.3) {
          j.wp = (j.wp + 1) % loop.length;
        } else {
          const speed = hostile ? 8.4 : 6.3;
          j.lx += dx / d * speed * dt;
          j.lz += dz / d * speed * dt;
          const want = Math.atan2(dx, dz);
          let dy = want - j.heading;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          j.heading += clamp(dy, -dt * 2.7, dt * 2.7);
        }
        j.group.position.set(j.lx, 0.02 + Math.sin(state.time * 8 + j.phase) * 0.025, j.lz);
        j.group.rotation.y = j.heading;
        // Mounted gun tracks the player during HOSTILE
        let aiming = false;
        if (hostile && ppos) {
          const tx = localPlayer.x - j.lx, tz = localPlayer.z - j.lz;
          const targetYaw = Math.atan2(tx, tz) - j.heading;
          let dy = targetYaw - j.mount.rotation.y;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          j.mount.rotation.y += clamp(dy, -dt * 3, dt * 3);
          const flat = Math.hypot(tx, tz) || 1;
          const targetPitch = clamp(-Math.atan2((ppos.y || 0) - 1.6, flat), -0.6, 0.3);
          j.gun.rotation.x += (targetPitch - j.gun.rotation.x) * Math.min(1, dt * 4);
          aiming = Math.abs(dy) < 0.4;
          j.fireCooldown -= dt;
          if (aiming && j.fireCooldown <= 0 && Math.hypot(tx, tz) < 90) {
            j.fireCooldown = 1.25 + Math.random() * 0.9;
            const hit = toLocal(ppos.x, ppos.y || 0, ppos.z);
            const rot = j.heading + j.mount.rotation.y;
            const muzzle = toWorld(j.lx + Math.sin(rot) * 1.0, 2.8, j.lz + Math.cos(rot) * 1.0);
            const targetW = new THREE.Vector3(ppos.x, (ppos.y || 0) + 1.0, ppos.z);
            fireTracer(muzzle, targetW, 1.4, 0.17, 7);
            void hit;
          }
        } else {
          j.mount.rotation.y *= (1 - Math.min(1, dt * 1.5));
          j.gun.rotation.x *= (1 - Math.min(1, dt * 1.5));
        }
      });

      // ---- Wildlife ----
      state.wildlife.forEach(function (a) {
        a.panic = Math.max(0, a.panic - dt);
        if (a.kind === 'bird') {
          const wing = a.wings;
          if (a.panic > 0) {
            a.state = 'flee';
            a.ly += dt * 5.2;
            const ang = Math.atan2(a.lx - localPlayer.x, a.lz - localPlayer.z) + Math.sin(state.time * 2 + a.wingPhase) * 0.4;
            a.lx += Math.sin(ang) * dt * 11;
            a.lz += Math.cos(ang) * dt * 11;
            a.ly = Math.min(a.ly, 38);
            a.heading = ang;
          } else {
            a.ly += (a.baseLy - a.ly) * Math.min(1, dt * 1.8);
            a.timer -= dt;
            if (a.timer <= 0) {
              a.timer = 2 + Math.random() * 4;
              a.targetLx = a.homeX + (Math.random() - 0.5) * 30;
              a.targetLz = a.homeZ + (Math.random() - 0.5) * 22;
            }
            const dx = a.targetLx - a.lx, dz = a.targetLz - a.lz;
            const d = Math.hypot(dx, dz);
            if (d > 0.5) {
              a.lx += dx / d * dt * 3.2;
              a.lz += dz / d * dt * 3.2;
              a.heading = Math.atan2(dx, dz);
            }
          }
          a.group.position.set(a.lx, a.ly, a.lz);
          a.group.rotation.y = a.heading;
          if (wing) {
            const flap = Math.sin(state.time * (a.panic > 0 ? 16 : 9) + a.wingPhase) * 0.65;
            wing[0].rotation.z = flap;
            wing[1].rotation.z = -flap;
          }
          return;
        }
        let moving = false;
        if (a.panic > 0) {
          a.state = 'flee';
          const ang = Math.atan2(a.lx - localPlayer.x, a.lz - localPlayer.z) + Math.sin(state.time * 1.4 + a.wingPhase) * 0.5;
          const sp = (a.kind === 'rabbit' ? 6.2 : a.kind === 'fox' ? 6.8 : 6.0) * dt;
          let nx = a.lx + Math.sin(ang) * sp;
          let nz = a.lz + Math.cos(ang) * sp;
          if (Math.abs(nx) > 49 || Math.abs(nz) > 49) {
            nx = clamp(nx, -49, 49); nz = clamp(nz, -49, 49);
            a.panic = 0;
          }
          a.lx = nx; a.lz = nz;
          a.heading = ang;
          moving = true;
        } else {
          a.timer -= dt;
          if (a.timer <= 0) {
            a.timer = 2.5 + Math.random() * 4;
            a.targetLx = clamp(a.homeX + (Math.random() - 0.5) * 18, -48, 48);
            a.targetLz = clamp(a.homeZ + (Math.random() - 0.5) * 14, -48, 48);
            a.state = 'walk';
          }
          if (a.state === 'walk') {
            const dx = a.targetLx - a.lx, dz = a.targetLz - a.lz;
            const d = Math.hypot(dx, dz);
            if (d > 0.4) {
              a.lx += dx / d * a.speed * dt;
              a.lz += dz / d * a.speed * dt;
              const want = Math.atan2(dx, dz);
              let dy = want - a.heading;
              while (dy > Math.PI) dy -= Math.PI * 2;
              while (dy < -Math.PI) dy += Math.PI * 2;
              a.heading += clamp(dy, -dt * 3.5, dt * 3.5);
              moving = true;
            } else {
              a.state = 'idle';
            }
          }
        }
        // The pad is flat at local y=0; no per-animal height queries needed.
        a.group.position.set(a.lx, 0, a.lz);
        a.group.rotation.y = a.heading;
        if (a.legs && a.legs.length) {
          const ph = state.time * (a.panic > 0 ? 15 : 5.5) + a.wingPhase;
          a.legs.forEach(function (leg, li) {
            leg.rotation.x = moving ? Math.sin(ph + (li < 2 ? 0 : Math.PI)) * 0.55 : 0;
          });
        }
      });
      } // simulateNear

      // ---- Trample plants under the player's vehicle / on foot ----
      if (ppos && active && distToSite < 110) {
        if (Math.abs(localPlayer.x) < 55 && Math.abs(localPlayer.z) < 55) {
          const speed = Math.abs(active.speed || 0);
          if (!active.isPedestrian && speed > 1.0) tramplePlantNear(localPlayer.x, localPlayer.z, 2.6 + Math.min(1.5, speed * 0.06), speed);
          else if (active.isPedestrian && speed > 2.2) tramplePlantNear(localPlayer.x, localPlayer.z, 0.85, speed);
        }
      }

      // ---- Cleanup any police inside the private estate ----
      if (N && safe) {
        if (N.policeHelicopters) {
          N.policeHelicopters.forEach(function (h) {
            if (h && h.pos && Math.hypot(h.pos.x - worldCenter.x, h.pos.z - worldCenter.z) < 140) {
              h.active = false; h.chase = false;
            }
          });
        }
      }
    }

    // Populate scene-level NPCs and vehicles after NPCSystem.init so every
    // spawn uses the finished surface patches and native NPC/vehicle lists.
    function initExtras(targetScene) {
      if (state.extrasInit) return;
      state.extrasInit = true;
      const sc = targetScene || (CC.Game && CC.Game.scene) || scene;
      if (!sc) return;

      // Five ceremonial flagpoles in front of the White House, at the
      // requested forecourt spot and aligned with the mansion's facade.
      if (CC.createWhiteHouseFlagRow && !state.whiteHouseFlagRow) {
        const fx = 551.22, fz = -71.34;
        let fy = baseY + 0.055;
        try {
          if (CC.getSurfaceHeight) {
            const sh = CC.getSurfaceHeight(fx, fz, {
              surface: CC.surfaceAt ? CC.surfaceAt(fx, fz) : 'paved'
            });
            if (isFinite(sh)) fy = sh;
          }
        } catch (err) {}
        const flagRow = CC.createWhiteHouseFlagRow({
          name: 'CartelWhiteHouseFlagRow',
          x: fx, y: fy, z: fz,
          rotationY: yaw,
          isNight: !!(CC.Weather && CC.Weather.night > 0.45)
        });
        sc.add(flagRow.group);
        state.whiteHouseFlagRow = flagRow;
        state.whiteHouseFlagRowNight = !!(CC.Weather && CC.Weather.night > 0.45);
        if (Array.isArray(obstacles)) {
          flagRow.colliders.forEach(function (b) {
            const c = b.getCenter(new THREE.Vector3());
            const sx = b.max.x - b.min.x, sz = b.max.z - b.min.z;
            const obs = {
              x: c.x, z: c.z, box: true,
              hx: sx * 0.5, hz: sz * 0.5,
              y: b.min.y, solidHeight: b.max.y - b.min.y,
              type: 'flagpole'
            };
            obstacles.push(obs);
            if (Array.isArray(state.ownObstacles)) state.ownObstacles.push(obs);
          });
        }
      }

      const N = CC.NPCSystem;
      if (!N) return;

      // Four limousines and three sports coupes parked on the driveway,
      // leaving the central lane open. They are normal stealable ParkedCars.
      const fleet = [
        { kind: 'limo', lx: -4.0, lz: 5, color: 0x14161a },
        { kind: 'limo', lx: 4.0, lz: 5, color: 0x1b1e25 },
        { kind: 'limo', lx: -4.0, lz: 20, color: 0xd8d5cb },
        { kind: 'limo', lx: 4.0, lz: 20, color: 0x101216 },
        { kind: 'coupe', lx: -4.0, lz: 35, color: 0xd9262b },
        { kind: 'coupe', lx: 4.0, lz: 35, color: 0xf2c12e },
        { kind: 'coupe', lx: 4.0, lz: 44, color: 0x2f80d0 }
      ];
      if (typeof N.spawnParkedCar === 'function') {
        fleet.forEach(function (c) {
          const w = toWorld2(c.lx, c.lz);
          const car = N.spawnParkedCar(sc, w.x, w.z, yaw + Math.PI, c.kind, c.color);
          if (!car) return;
          state.vehicles.push(car);
          if (c.kind === 'limo') state.limoCount++;
          else state.sportsCarCount++;
        });
      }

      // A crowd of NPC women mingling around the Big Beautiful Ballroom
      // forecourt, steps and side terrace.
      const ballroomW = toWorld2(32, -22);
      const womenSpots = [
        [23.0, -7.4], [25.4, -5.4], [28.0, -7.6], [30.2, -5.0],
        [33.6, -5.0], [36.2, -7.2], [38.8, -5.3], [41.4, -7.4],
        [24.4, -10.2], [39.8, -10.0], [28.0, -3.6], [32.0, -3.4],
        [36.0, -3.5], [46.4, -25.2], [46.4, -19.0], [46.4, -14.2],
        [19.0, -11.2], [20.6, -6.0]
      ];
      if (CC.Pedestrian && Array.isArray(N.pedestrians)) {
        womenSpots.forEach(function (spot, i) {
          const w = toWorld2(spot[0], spot[1]);
          const face = Math.atan2(ballroomW.x - w.x, ballroomW.z - w.z);
          const ped = new CC.Pedestrian(sc, w.x, w.z, 'patron', {
            x: w.x, z: w.z,
            spread: 2.4 + (i % 4) * 0.45,
            yaw: face, modelRole: 'woman'
          });
          if (!ped) return;
          ped.heading = face;
          ped.idleTimer = 0.5 + (i % 5) * 0.7;
          N.pedestrians.push(ped);
          state.ballroomWomen++;
        });
      }

      // Wehrmacht platoon patrolling the outside of the perimeter fence,
      // plus two sentries flanking the road approach outside the gate.
      if (typeof N.spawnCartelGuard === 'function') {
        const P = 57.2;
        const loopWorld = [[-P, -P], [P, -P], [P, P], [-P, P]].map(function (p) {
          const w = toWorld2(p[0], p[1]);
          return { x: w.x, z: w.z };
        });
        const base = {
          rigKey: (CC.SoldierRigs && CC.SoldierRigs.keys && CC.SoldierRigs.keys.wehrmacht) || 'wehrmacht',
          weapon: 'kar98k', height: 1.9
        };
        function addSquad(startOffset, reverse, speed) {
          for (let k = 0; k < 4; k++) {
            const guard = N.spawnCartelGuard(sc, Object.assign({}, base, {
              name: 'outer perimeter patrol',
              points: loopWorld,
              speed: speed + k * 0.015,
              offset: (startOffset + k * 0.0042) % 1,
              reverse: reverse
            }), 'CartelWehrmachtGuard');
            if (guard) state.wehrmachtGuards.push(guard);
          }
        }
        addSquad(0.00, false, 1.24);
        addSquad(0.50, false, 1.20);
        addSquad(0.125, true, 1.22);
        [[-8.4, 58.4], [8.4, 58.4]].forEach(function (p) {
          const w = toWorld2(p[0], p[1]);
          const guard = N.spawnCartelGuard(sc, Object.assign({}, base, {
            name: 'gate sentry', fixed: true,
            points: [{ x: w.x, z: w.z }],
            heading: yaw, speed: 0
          }), 'CartelWehrmachtGuard');
          if (guard) state.wehrmachtGuards.push(guard);
        });
      }
    }

    function isSafeZone(x, z) {
      const dx = x - pos.x, dz = z - pos.z;
      if (dx * dx + dz * dz > 320 * 320) return false;
      const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      if (Math.abs(lx) <= BASE_HALF + 2 && Math.abs(lz) <= BASE_HALF + 2) return true;
      if (atMainSite && route) {
        const rp = routeProject(x, z);
        if (rp.dist <= 22) return true;
      }
      return false;
    }

    applyAlertVisuals();
    const api = {
      group: root,
      frame: frame,
      route: route,
      state: state,
      hitScan: hitScan,
      onExplosion: onExplosion,
      onGunfire: function (pos) { state.onGunfire(pos); },
      currentHint: currentHint,
      interact: interact,
      setAlert: setAlert,
      isSafeZone: isSafeZone,
      initExtras: initExtras,
      destroyGate: destroyGate,
      update: update,
      get alert() { return state.alert; },
      get gateOpen() { return state.gate ? state.gate.open : 0; },
      get plantCount() { return state.plants.filter(function (p) { return p.alive; }).length; }
    };
    state.onGunfirePublic = api.onGunfire;
    return api;
  }

  /* ------------------------------------------------------------------ */
  /* Game integration                                                    */
  /* ------------------------------------------------------------------ */
  CC.prepareCartelWhiteHouse = prepareCartelWhiteHouse;
  CC.createCartelWhiteHouseScene = createCartelWhiteHouseScene;
  window.createCartelWhiteHouseScene = createCartelWhiteHouseScene;
  CC.CartelWhiteHouse = null;

  CC.buildCartelWhiteHouse = function (scene) {
    if (CC.CartelWhiteHouse) return CC.CartelWhiteHouse;
    if (!scene) scene = CC.Game && CC.Game.scene;
    if (!scene) return null;
    if (!moduleState.prepared) prepareCartelWhiteHouse();

    // Clear pre-existing scenery obstacles and destructibles from the estate
    // and the connecting road corridor (including NC-12 guardrail/barrier gap).
    if (CC.World && Array.isArray(CC.World.obstacles)) {
      CC.World.obstacles = CC.World.obstacles.filter(function (o) {
        if (!o) return true;
        if (!isFinite(o.x) || !isFinite(o.z)) return true;
        return !isCartelWhiteHouseClearZone(o.x, o.z, 1.2);
      });
    }
    if (CC.World && Array.isArray(CC.World.destructibles)) {
      CC.World.destructibles = CC.World.destructibles.filter(function (d) {
        if (!d) return true;
        const x = d.x != null ? d.x : (d.mesh ? d.mesh.position.x : null);
        const z = d.z != null ? d.z : (d.mesh ? d.mesh.position.z : null);
        if (x == null || z == null) return true;
        if (!isCartelWhiteHouseClearZone(x, z, 1.2)) return true;
        if (d.mesh && d.mesh.parent) d.mesh.parent.remove(d.mesh);
        return false;
      });
    }
    // Remove late roadside tree/rock groups that were placed directly in scene.
    const doomed = [];
    scene.traverse(function (o) {
      if (!o || !o.userData || !o.userData.sceneryTree) return;
      const x = o.userData.treeX != null ? o.userData.treeX : o.position.x;
      const z = o.userData.treeZ != null ? o.userData.treeZ : o.position.z;
      if (isCartelWhiteHouseClearZone(x, z, 1.5)) doomed.push(o);
    });
    doomed.forEach(function (o) { if (o.parent) o.parent.remove(o); });

    // Keep grass/prop placement masks clear of the finished estate and spur.
    if (!Array.isArray(CC._pavedRects)) CC._pavedRects = [];
    {
      const corners = [
        localToWorldStatic(-BASE_HALF - 6, -BASE_HALF - 6),
        localToWorldStatic(BASE_HALF + 6, -BASE_HALF - 6),
        localToWorldStatic(BASE_HALF + 6, BASE_HALF + 6),
        localToWorldStatic(-BASE_HALF - 6, BASE_HALF + 6)
      ];
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      corners.forEach(function (p) {
        if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x;
        if (p.z < z0) z0 = p.z; if (p.z > z1) z1 = p.z;
      });
      CC._pavedRects.push({ x0: x0, z0: z0, x1: x1, z1: z1 });
      if (moduleState.route) {
        const a = moduleState.route.start, b = moduleState.route.end;
        CC._pavedRects.push({
          x0: Math.min(a.x, b.x) - 15, z0: Math.min(a.z, b.z) - 15,
          x1: Math.max(a.x, b.x) + 15, z1: Math.max(a.z, b.z) + 15
        });
      }
    }

    const api = createCartelWhiteHouseScene({
      scene: scene,
      position: { x: SITE.x, z: SITE.z },
      rotationY: ROT_Y,
      groundY: PAD_Y,
      route: getRoute(),
      worldObstacles: CC.World && CC.World.obstacles
    });
    CC.CartelWhiteHouse = api;
    return api;
  };

  /* Native hooks: player weapon hits, explosions, police safe-house rules. */
  const W = CC.WeaponSystem;
  if (W) {
    const origFire = W.fire;
    W.fire = function () {
      const ok = origFire && origFire.apply(this, arguments);
      if (ok && CC.CartelWhiteHouse && CC.CartelWhiteHouse.onGunfire) {
        const ped = CC.Game && CC.Game.vehicles && CC.Game.vehicles.pedestrian;
        const p = CC.Game && CC.Game.vehicles && CC.Game.vehicles[CC.Game.activeKey];
        if (p && p.pos) CC.CartelWhiteHouse.onGunfire(p.pos);
        void ped;
      }
      return ok;
    };
  }
  const originalTrace = W && W._trace;
  if (W && originalTrace) {
    W._trace = function (origin, dir, range, damage) {
      const api = CC.CartelWhiteHouse;
      if (api && api.hitScan) {
        const hit = api.hitScan(origin, dir, range, damage);
        if (hit && hit.t < range) {
          if (CC.NPCSystem && CC.NPCSystem._makeTracer && CC.NPCSystem.effects && W._muzzleWorld) {
            const m = W._muzzleWorld();
            CC.NPCSystem._makeTracer(m.x, m.y, m.z, hit.point.x, hit.point.y, hit.point.z, 0xffe3a0, 0.085);
          }
          if (CC.World && CC.World.particles) {
            CC.World.particles.spawn(hit.point.x, hit.point.y, hit.point.z, 4, 0xffc06a, 0.45,
              { spread: 0.08, rise: 0.35, vxz: 0.6, life: 0.35, baseVy: 0.01 });
          }
          return hit.point;
        }
      }
      return originalTrace.apply(this, arguments);
    };
  }
  if (CC.World && nativeCreateExplosion) {
    CC.World.createExplosion = function (x, z, opts) {
      const result = nativeCreateExplosion.call(CC.World, x, z, opts);
      if (CC.CartelWhiteHouse && CC.CartelWhiteHouse.onExplosion) {
        try { CC.CartelWhiteHouse.onExplosion(x, z, opts || {}); } catch (e) {}
      }
      return result;
    };
  }
  const N = CC.NPCSystem;
  if (N) {
    const safePlayer = function () {
      const p = (CC.Game && CC.Game.vehicles && CC.Game.vehicles[CC.Game.activeKey]) ||
        (N.currentPlayer || null);
      if (!p || !p.pos) return false;
      return CC.CartelWhiteHouse && CC.CartelWhiteHouse.isSafeZone &&
        CC.CartelWhiteHouse.isSafeZone(p.pos.x, p.pos.z);
    };
    if (N.reportCrime) {
      const origReport = N.reportCrime;
      N.reportCrime = function (reason, opts) {
        if (safePlayer()) return;
        return origReport.apply(this, arguments);
      };
    }
    if (N.reportCrimeDelayed) {
      const origDelayed = N.reportCrimeDelayed;
      N.reportCrimeDelayed = function (reason, delay) {
        if (safePlayer()) return;
        return origDelayed.apply(this, arguments);
      };
    }
  }
})();
