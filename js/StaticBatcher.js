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
  const MIN_GROUP = 5;    // don't bother merging tiny groups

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
