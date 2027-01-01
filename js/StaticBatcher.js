/* StaticBatcher - collapses thousands of static decorative meshes into a
 * handful of merged meshes at boot time. The procedural world builds each
 * plank, post, frond and window as its own THREE.Mesh, which leaves the game
 * with >20k scene nodes and >3000 draw calls. Materials are shared, so all
 * meshes using the same material in the same part of the world can be baked
 * into a single buffer without changing how the scene looks.
 *
 * Anything that an animation system holds a reference to (lamps, animals,
 * gates, clouds, vehicle shadows, ...) is detected and left alone.
 */
(function () {
  const CC = window.CC;
  const THREE = window.THREE;
  if (!CC || !THREE) return;

  const Batcher = {};
  CC.StaticBatcher = Batcher;

  const TILE = 200;       // world units per spatial bucket (keeps culling useful)
  const MIN_GROUP = 2;    // even a pair saves one draw call/state switch

  const HOLDER_KEYS = [
    'group', 'mesh', 'object', 'line', 'ring', 'inner', 'beam', 'light',
    'tail', 'top', 'armL', 'armR', 'head', 'body', 'node', 'target', 'prop'
  ];

  function isObj(o) {
    return !!(o && typeof o === 'object' && o.isObject3D);
  }

  // Walk the module-level state of every system that animates objects and
  // collect the Object3Ds it keeps references to. Their subtrees must not be
  // merged away.
  function collectDynamicRoots() {
    const roots = new Set();
    const seen = new Set();

    function scan(value, depth) {
      if (!value || typeof value !== 'object' || depth > 4 || seen.has(value)) return;
      if (value.nodeType) return; // DOM node
      if (isObj(value)) {
        // An explicitly static group may be referenced for updates that only
        // touch materials or individually flagged dynamic children. Do not
        // protect its whole subtree from batching.
        if (!value.isScene && !(value.userData && value.userData.batchableRoot)) roots.add(value);
        return;
      }
      seen.add(value);
      if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) scan(value[i], depth + 1);
        return;
      }
      for (let k = 0; k < HOLDER_KEYS.length; k++) {
        const child = value[HOLDER_KEYS[k]];
        if (isObj(child) && !(child.userData && child.userData.batchableRoot)) roots.add(child);
      }
      if (depth < 3) {
        for (const key in value) {
          const child = value[key];
          if (child && typeof child === 'object' && !isObj(child)) scan(child, depth + 1);
        }
      }
    }

    const modules = [CC.Details, CC.World, CC.Drawbridges, CC.EnvironmentManager,
      CC.Weather, CC.LightingSystem, CC.RetroWater, CC.NortheastExpansion, CC.PortalIsland,
      CC.StormSystem];
    for (let i = 0; i < modules.length; i++) {
      const mod = modules[i];
      if (!mod) continue;
      for (const key in mod) {
        if (key === 'scene' || key === 'renderer' || key === 'camera') continue;
        scan(mod[key], 0);
      }
    }
    return roots;
  }

  function mergeGroup(items, material) {
    let vertexCount = 0;
    const parts = [];
    const dropped = [];
    for (let i = 0; i < items.length; i++) {
      const mesh = items[i];
      const source = mesh.geometry;
      if (!source || !source.attributes || !source.attributes.position ||
          !source.attributes.normal || !source.attributes.uv) {
        dropped.push(mesh);
        continue;
      }
      let geo;
      try {
        geo = source.index ? source.toNonIndexed() : source;
      } catch (e) {
        dropped.push(mesh);
        continue;
      }
      const pa = geo.attributes.position && geo.attributes.position.array;
      const na = geo.attributes.normal && geo.attributes.normal.array;
      const ua = geo.attributes.uv && geo.attributes.uv.array;
      const me = mesh.matrixWorld && mesh.matrixWorld.elements;
      let valid = !!(pa && na && ua && me);
      if (valid) {
        for (let e = 0; e < me.length; e++) {
          if (!Number.isFinite(me[e])) { valid = false; break; }
        }
      }
      const count = valid ? geo.attributes.position.count : 0;
      if (valid && (na.length < count * 3 || ua.length < count * 2)) valid = false;
      if (valid) {
        for (let k = 0; k < count * 3; k += 3) {
          if (!Number.isFinite(pa[k]) || !Number.isFinite(pa[k + 1]) || !Number.isFinite(pa[k + 2])) {
            valid = false;
            break;
          }
        }
      }
      if (!valid) {
        if (geo && geo !== source) geo.dispose();
        dropped.push(mesh);
        continue;
      }
      parts.push({ geo: geo, source: source, matrix: mesh.matrixWorld, count: count });
      vertexCount += count;
    }
    if (!parts.length) return { geometry: null, dropped: dropped, kept: 0 };

    const position = new Float32Array(vertexCount * 3);
    const normal = new Float32Array(vertexCount * 3);
    const uv = new Float32Array(vertexCount * 2);
    const normalMatrix = new THREE.Matrix3();
    const v = new THREE.Vector3();
    let offset = 0;

    for (let p = 0; p < parts.length; p++) {
      const part = parts[p];
      const pa = part.geo.attributes.position.array;
      const na = part.geo.attributes.normal.array;
      const ua = part.geo.attributes.uv.array;
      const count = part.count;
      normalMatrix.getNormalMatrix(part.matrix);
      for (let i = 0; i < count; i++) {
        const o = i * 3, t = (offset + i) * 3, q = (offset + i) * 2;
        v.set(pa[o], pa[o + 1], pa[o + 2]).applyMatrix4(part.matrix);
        position[t] = v.x; position[t + 1] = v.y; position[t + 2] = v.z;
        v.set(na[o], na[o + 1], na[o + 2]).applyMatrix3(normalMatrix);
        if (v.lengthSq() > 1e-12 && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)) {
          v.normalize();
        } else {
          v.set(0, 1, 0);
        }
        normal[t] = v.x; normal[t + 1] = v.y; normal[t + 2] = v.z;
        uv[q] = ua[i * 2]; uv[q + 1] = ua[i * 2 + 1];
      }
      offset += count;
      if (part.geo !== part.source) part.geo.dispose();
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    merged.computeBoundingSphere();
    return { geometry: merged, dropped: dropped, kept: parts.length };
  }

  Batcher.run = function (scene) {
    if (!scene || Batcher.done) return Batcher.stats;
    Batcher.done = true;
    Batcher.merged = [];
    Batcher._gridTimer = 0;
    const stats = Batcher.stats = {
      candidates: 0, mergedMeshes: 0, batches: 0, skippedDynamic: 0, savedDraws: 0
    };
    const roots = collectDynamicRoots();
    const dynamic = new Set();
    roots.forEach(function (root) {
      // Only the referenced object and its own subtree can be animated. A
      // decorated parent group does not need protection just because one of
      // its distant children is held by a system.
      root.traverse(function (o) { dynamic.add(o); });
    });

    scene.updateMatrixWorld(true);
    const groups = new Map();
    scene.traverse(function (mesh) {
      if (!mesh.isMesh || mesh.isInstancedMesh || mesh.isSkinnedMesh || mesh.isScene) return;
      // Animated surfaces (retro water) must keep their live BufferGeometry.
      if (mesh.userData && mesh.userData.dynamic) { stats.skippedDynamic++; return; }
      if (dynamic.has(mesh)) { stats.skippedDynamic++; return; }
      const mat = mesh.material;
      if (!mat || Array.isArray(mat) || mat.transparent || mat.isShaderMaterial) return;
      const geo = mesh.geometry;
      if (!geo || !geo.attributes.position || !geo.attributes.normal || !geo.attributes.uv) return;
      for (const name in geo.attributes) {
        if (name !== 'position' && name !== 'normal' && name !== 'uv') return;
      }
      if (mesh.morphTargetInfluences) return;
      stats.candidates++;
      const e = mesh.matrixWorld.elements;
      const tileX = Math.floor(e[12] / TILE), tileZ = Math.floor(e[14] / TILE);
      const key = mat.uuid + '|' + tileX + '|' + tileZ + '|' +
        (mesh.castShadow ? 1 : 0) + '|' + (mesh.receiveShadow ? 1 : 0) + '|' + mesh.renderOrder;
      let group = groups.get(key);
      if (!group) {
        group = { material: mat, items: [], castShadow: mesh.castShadow,
          receiveShadow: mesh.receiveShadow, renderOrder: mesh.renderOrder,
          alwaysVisible: false };
        groups.set(key, group);
      }
      if (mesh.userData && mesh.userData.alwaysVisible) group.alwaysVisible = true;
      group.items.push(mesh);
    });

    groups.forEach(function (group) {
      if (group.items.length < MIN_GROUP) return;
      let mergedResult;
      try {
        mergedResult = mergeGroup(group.items, group.material);
      } catch (e) {
        return; // leave the originals in place if a mesh has an odd geometry
      }
      if (!mergedResult) return;
      const dropped = mergedResult.dropped || [];
      if (dropped.length) {
        // Drop only the invalid (NaN/corrupt) source meshes; valid meshes in
        // the same material batch must still render.
        for (let i = 0; i < dropped.length; i++) {
          const mesh = dropped[i];
          if (mesh.parent) mesh.parent.remove(mesh);
        }
        stats.discardedInvalid = (stats.discardedInvalid || 0) + dropped.length;
      }
      const mergedGeo = mergedResult.geometry;
      if (!mergedGeo) return;
      const keptCount = group.items.length - dropped.length;
      const merged = new THREE.Mesh(mergedGeo, group.material);
      merged.castShadow = group.castShadow;
      merged.receiveShadow = group.receiveShadow;
      merged.renderOrder = group.renderOrder;
      if (group.alwaysVisible) merged.userData.alwaysVisible = true;
      merged.matrixAutoUpdate = false;
      merged.updateMatrix();
      scene.add(merged);
      Batcher.merged.push(merged);
      for (let i = 0; i < group.items.length; i++) {
        const mesh = group.items[i];
        if (mesh.parent) mesh.parent.remove(mesh);
      }
      stats.batches++;
      stats.mergedMeshes += keptCount;
      stats.savedDraws += Math.max(0, keptCount - 1);
    });
    return stats;
  };

  // Merge the rigid opaque mesh children of an animated root group (a boat,
  // a vehicle body, a sign) by material, in the root's local space. Subtrees
  // listed in preserveList (rotating radar, propellers, gimbals...) are left
  // untouched. This keeps the root's own transform animation intact while
  // collapsing dozens of tiny body parts into a handful of draw calls.
  Batcher.mergeRigid = function (root, preserveList) {
    if (!root || !root.updateMatrixWorld) return 0;
    root.updateMatrixWorld(true);
    const keep = new Set();
    if (preserveList) {
      for (let i = 0; i < preserveList.length; i++) {
        const p = preserveList[i];
        if (!p) continue;
        if (p.traverse) p.traverse(function (o) { keep.add(o); });
        else keep.add(p);
      }
    }
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const groups = new Map();
    const toRemove = [];
    root.traverse(function (m) {
      if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh) return;
      if (keep.has(m)) return;
      if (m.userData && m.userData.dynamic) return;
      const mat = m.material;
      if (!mat || Array.isArray(mat) || mat.transparent || mat.isShaderMaterial) return;
      const geo = m.geometry;
      if (!geo || !geo.attributes || !geo.attributes.position ||
          !geo.attributes.normal || !geo.attributes.uv) return;
      for (const name in geo.attributes) {
        if (name !== 'position' && name !== 'normal' && name !== 'uv') return;
      }
      if (m.morphTargetInfluences) return;
      const local = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      const key = mat.uuid + '|' + (m.castShadow ? 1 : 0) + '|' + (m.receiveShadow ? 1 : 0) + '|' + m.renderOrder;
      let g = groups.get(key);
      if (!g) {
        g = { material: mat, items: [], mesh: [], castShadow: m.castShadow,
          receiveShadow: m.receiveShadow, renderOrder: m.renderOrder };
        groups.set(key, g);
      }
      g.items.push({ geometry: geo, matrixWorld: local });
      g.mesh.push(m);
    });
    let mergedCount = 0;
    groups.forEach(function (g) {
      if (g.items.length < 2) return;
      let result;
      try { result = mergeGroup(g.items, g.material); } catch (e) { return; }
      if (!result || !result.geometry) return;
      const out = new THREE.Mesh(result.geometry, g.material);
      out.name = (root.name || 'Rigid') + '_Merged_' + mergedCount;
      out.castShadow = g.castShadow;
      out.receiveShadow = g.receiveShadow;
      out.renderOrder = g.renderOrder;
      out.matrixAutoUpdate = false;
      root.add(out);
      mergedCount++;
      for (let i = 0; i < g.mesh.length; i++) toRemove.push(g.mesh[i]);
    });
    for (let i = 0; i < toRemove.length; i++) {
      const m = toRemove[i];
      if (m.parent) m.parent.remove(m);
    }
    if (root.userData) root.userData.rigidMerged = mergedCount;
    return mergedCount;
  };

  // Per-instance camera frustum culling for static InstancedMesh batches.
  // Spatial tiles still reduce draw calls, while instances inside each tile
  // that sit behind the camera are compacted out of the instance buffer so
  // they are never vertex/fragment processed. Nothing visible changes.
  const _instanceEntries = [];
  const _frustumMat = new THREE.Matrix4();
  const _frustum = new THREE.Frustum();
  const _frustumPlanes = [];
  let _frustumInit = false;
  let _instScanTimer = 0;
  Batcher.registerInstanced = function (mesh) {
    if (!mesh || !mesh.isInstancedMesh || !mesh.instanceMatrix) return mesh;
    if (mesh.userData && (mesh.userData._instRegistered || mesh.userData._instSkipped)) return mesh;
    mesh.userData = mesh.userData || {};
    if (mesh.userData.dynamic || mesh.userData.hasFencePanels ||
        mesh.instanceMatrix.usage === THREE.DynamicDrawUsage ||
        mesh.skeleton || mesh.isSkinnedMesh) {
      mesh.userData._instSkipped = true;
      return mesh;
    }
    const count = mesh.count;
    if (!(count > 1)) { mesh.userData._instSkipped = true; return mesh; }
    const arr = mesh.instanceMatrix.array;
    if (arr.length < count * 16) { mesh.userData._instSkipped = true; return mesh; }
    let center = { x: 0, y: 0, z: 0 };
    let geoRadius = 1;
    const g = mesh.geometry;
    if (g && g.boundingSphere) {
      center = g.boundingSphere.center;
      geoRadius = g.boundingSphere.radius;
    } else if (g && g.computeBoundingSphere) {
      g.computeBoundingSphere();
      if (g.boundingSphere) { center = g.boundingSphere.center; geoRadius = g.boundingSphere.radius; }
    }
    if (!Number.isFinite(geoRadius) || geoRadius <= 0) { mesh.userData._instSkipped = true; return mesh; }
    const base = new Float32Array(count * 16);
    base.set(arr.subarray(0, count * 16));
    const centers = new Float32Array(count * 3);
    const radii = new Float32Array(count);
    const mask = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      const o = i * 16;
      const m00 = base[o], m01 = base[o + 1], m02 = base[o + 2];
      const m10 = base[o + 4], m11 = base[o + 5], m12 = base[o + 6];
      const m20 = base[o + 8], m21 = base[o + 9], m22 = base[o + 10];
      const tx = base[o + 12], ty = base[o + 13], tz = base[o + 14];
      centers[i * 3] = m00 * center.x + m10 * center.y + m20 * center.z + tx;
      centers[i * 3 + 1] = m01 * center.x + m11 * center.y + m21 * center.z + ty;
      centers[i * 3 + 2] = m02 * center.x + m12 * center.y + m22 * center.z + tz;
      const s1 = Math.hypot(m00, m01, m02);
      const s2 = Math.hypot(m10, m11, m12);
      const s3 = Math.hypot(m20, m21, m22);
      radii[i] = geoRadius * Math.max(s1, s2, s3);
    }
    let colorBase = null;
    if (mesh.instanceColor && mesh.instanceColor.array && mesh.instanceColor.array.length >= count * 3) {
      colorBase = new Float32Array(count * 3);
      colorBase.set(mesh.instanceColor.array.subarray(0, count * 3));
    }
    mesh.userData._instRegistered = true;
    _instanceEntries.push({
      mesh: mesh, base: base, colorBase: colorBase,
      centers: centers, radii: radii, mask: mask,
      count: count, lastCount: -1, wasHidden: true,
      distanceCull: !!(mesh.userData && mesh.userData.distanceCull)
    });
    return mesh;
  };
  Batcher.cullInstances = function (camera) {
    if (!camera || !Batcher.done) return;
    // Register direct Scene-level static InstancedMeshes. Tiles built by
    // AssetLoader / ModelAdapter / PSXDetailPass / details are all added at
    // the top level, while animated instanced batches live under groups.
    const scene = camera.scene || (CC.Game && CC.Game.scene);
    if (scene && scene.children) {
      for (let i = 0; i < scene.children.length; i++) {
        const o = scene.children[i];
        if (o && o.isInstancedMesh && !(o.userData && (o.userData._instRegistered || o.userData._instSkipped))) {
          if (o.userData && o.userData.dynamic) { o.userData._instSkipped = true; continue; }
          // Animated per-instance transforms use DynamicDrawUsage.
          if (o.instanceMatrix && o.instanceMatrix.usage === THREE.DynamicDrawUsage) { o.userData = o.userData || {}; o.userData._instSkipped = true; continue; }
          Batcher.registerInstanced(o);
        }
      }
    }
    if (!_instanceEntries.length) return;
    if (!_frustumInit) {
      _frustumInit = true;
      for (let i = 0; i < 6; i++) _frustumPlanes.push(new THREE.Plane());
    }
    if (camera.updateMatrixWorld) camera.updateMatrixWorld();
    if (camera.matrixWorldInverse && camera.updateMatrixWorld) camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    _frustumMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_frustumMat);
    const planes = _frustum.planes;
    for (let pi = 0; pi < 6; pi++) {
      const src = planes[pi], dst = _frustumPlanes[pi];
      dst.normal.copy(src.normal);
      dst.constant = src.constant;
    }
    // Distance cutoff matching the fog band / original tile culling radius
    // for distant foliage and rock instances. Aircraft and cutscenes keep a
    // wide view so nothing pops out of an aerial or scripted camera.
    const camPos = camera.position || { x: 0, y: 0, z: 0 };
    let farCut = Infinity;
    const cutscene = !!(CC.CutsceneManager && CC.CutsceneManager.isPlaying && CC.CutsceneManager.isPlaying());
    if (cutscene) farCut = 900;
    else if (camPos.y <= 14) farCut = 620;
    const camX = camPos.x, camZ = camPos.z;
    const farCut2 = farCut * farCut;
    for (let ei = 0; ei < _instanceEntries.length; ei++) {
      const e = _instanceEntries[ei];
      const mesh = e.mesh;
      if (!mesh || !mesh.parent) continue;
      if (mesh.visible === false) { e.wasHidden = true; continue; }
      const force = e.wasHidden || e.lastCount < 0;
      e.wasHidden = false;
      const count = e.count, centers = e.centers, radii = e.radii, mask = e.mask;
      const useDist = e.distanceCull && farCut < 1e8;
      let changed = force, n = 0;
      for (let i = 0; i < count; i++) {
        const cx = centers[i * 3], cy = centers[i * 3 + 1], cz = centers[i * 3 + 2];
        const r = radii[i];
        let inside = true;
        if (useDist) {
          const ddx = cx - camX, ddz = cz - camZ;
          const lim = farCut + r;
          if (ddx * ddx + ddz * ddz > lim * lim) inside = false;
        }
        if (inside) for (let pi = 0; pi < 6; pi++) {
          const pl = _frustumPlanes[pi];
          const nx = pl.normal.x, ny = pl.normal.y, nz = pl.normal.z;
          if (nx * cx + ny * cy + nz * cz + pl.constant < -r) { inside = false; break; }
        }
        const bit = inside ? 1 : 0;
        if (mask[i] !== bit) { mask[i] = bit; changed = true; }
        if (inside) n++;
      }
      if (changed || e.lastCount !== n) {
        const out = mesh.instanceMatrix.array;
        let outI = 0;
        const colorBase = e.colorBase;
        const colorOut = colorBase && mesh.instanceColor ? mesh.instanceColor.array : null;
        for (let i = 0; i < count; i++) {
          if (mask[i] !== 1) continue;
          const so = i * 16, to = outI * 16;
          for (let k = 0; k < 16; k++) out[to + k] = e.base[so + k];
          if (colorOut) {
            const co = i * 3, cd = outI * 3;
            colorOut[cd] = colorBase[co];
            colorOut[cd + 1] = colorBase[co + 1];
            colorOut[cd + 2] = colorBase[co + 2];
          }
          outI++;
        }
        mesh.count = n;
        e.lastCount = n;
        mesh.instanceMatrix.needsUpdate = true;
        if (colorOut) mesh.instanceColor.needsUpdate = true;
      }
    }
  };

  // Distance-cull merged static chunks to current + surrounding grid area.
  // Frustum culling handles off-screen; this reduces far in-frustum draws on old laptops.
  Batcher.update = function (playerPos, dt, radius) {
    if (!playerPos || !Batcher.merged || !Batcher.merged.length) return;
    Batcher._gridTimer = (Batcher._gridTimer || 0) - (dt || 0);
    if (Batcher._gridTimer > 0) return;
    Batcher._gridTimer = 0.25;
    const r = radius || 520;
    for (let i = 0; i < Batcher.merged.length; i++) {
      const m = Batcher.merged[i];
      if (m.userData && m.userData.alwaysVisible) {
        if (!m.visible) m.visible = true;
        continue;
      }
      const bs = m.geometry && m.geometry.boundingSphere;
      if (!bs) continue;
      const dx = bs.center.x - playerPos.x;
      const dz = bs.center.z - playerPos.z;
      const rr = r + bs.radius;
      const visible = (dx * dx + dz * dz) < rr * rr;
      if (m.visible !== visible) m.visible = visible;
    }
  };
})();
