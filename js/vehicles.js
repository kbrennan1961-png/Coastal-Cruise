/* Coastal Cruise - low-poly vehicle factory + arcade driving physics. */
(function () {
  'use strict';

  const CC = window.CC;
  const C = CC.C, U = CC.util;

  // Cached materials for consistent vehicle rendering across all instances
  const tyreMat = new THREE.MeshLambertMaterial({ color: 0x24282b, flatShading: true });
  const hubMat = new THREE.MeshLambertMaterial({ color: 0xc6ccd0, flatShading: true });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x3a6b83, emissive: 0x0b1a22, metalness: 0.18, roughness: 0.22,
    transparent: true, opacity: 0.78, side: THREE.DoubleSide
  });
  const chromeMat = new THREE.MeshLambertMaterial({ color: 0xd9dfe2, flatShading: true });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0x303437, flatShading: true });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xffb347, emissive: 0xff8c1a, emissiveIntensity: 0.7, flatShading: true
  });
  const sharedHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4, emissive: 0xffdf9a, emissiveIntensity: 0.8
  });

  // Ground height on the rendered terrain: road surfaces follow the mesh
  // exactly, off-road surfaces use the mesh when it agrees with analytic.
  function groundedY(x, z, surfaceType, currentY) {
    if (CC.getSurfaceHeight) {
      var opts = { surface: surfaceType, mode: 'pedestrian' };
      if (currentY != null) opts.y = currentY;
      return CC.getSurfaceHeight(x, z, opts);
    }
    const analytic = CC.heightAt(x, z);
    if (CC.roadMeshGround) {
      const r = CC.roadMeshGround(x, z, analytic, surfaceType);
      if (r !== analytic) return r;
    }
    return CC.meshAwareGround ? CC.meshAwareGround(x, z, analytic) : analytic;
  }

  // Distance from a freshly built vehicle group origin to the lowest visual
  // vertex (the tyre polygon bottoms). Group origin must sit at surfaceY minus
  // this offset so tyres are flush with the ground instead of hovering by a
  // wheel radius. Also works for low-poly wheel polygons whose lowest vertex
  // sits slightly above/below the nominal radius.
  function groundOffsetFor(group) {
    if (!group) return 0;
    group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(group);
    return isFinite(box.min.y) ? -box.min.y : 0;
  }

  /**
   * Creates a rectangular box mesh with optional position offset.
   * @param {number} w - Width of the box.
   * @param {number} h - Height of the box.
   * @param {number} d - Depth of the box.
   * @param {THREE.Material} m - Material to apply to the box.
   * @param {number} [x=0] - X position offset.
   * @param {number} [y=0] - Y position offset.
   * @param {number} [z=0] - Z position offset.
   * @returns {THREE.Mesh} The created box mesh with shadow properties enabled.
   */
  function box(w, h, d, m, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }

  // Cache for wheel geometry objects to avoid recreating identical geometries
  const wheelGeoCache = new Map();

  // One shared vertex-coloured material for every wheel: tyre (dark) and hub
  // (pale) are baked into a single cached geometry, halving wheel draws.
  const wheelMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

  function mergedWheelGeometry(radius, width) {
    const tyre = new THREE.CylinderGeometry(radius, radius, width, 10).toNonIndexed();
    const hub = new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, width + 0.03, 8).toNonIndexed();
    const parts = [
      { geo: tyre, color: new THREE.Color(0x24282b) },
      { geo: hub, color: new THREE.Color(0xc6ccd0) }
    ];
    let count = 0;
    parts.forEach(function (p) { count += p.geo.attributes.position.count; });
    const position = new Float32Array(count * 3);
    const normal = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    const color = new Float32Array(count * 3);
    let offset = 0;
    parts.forEach(function (p) {
      const n = p.geo.attributes.position.count;
      position.set(p.geo.attributes.position.array, offset * 3);
      normal.set(p.geo.attributes.normal.array, offset * 3);
      if (p.geo.attributes.uv) uv.set(p.geo.attributes.uv.array, offset * 2);
      for (let i = 0; i < n; i++) {
        const o = (offset + i) * 3;
        color[o] = p.color.r; color[o + 1] = p.color.g; color[o + 2] = p.color.b;
      }
      offset += n;
      p.geo.dispose();
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geo.computeBoundingSphere();
    return geo;
  }

  /**
   * Gets or creates the cached merged (tyre + hub) wheel geometry for the
   * given dimensions, avoiding per-vehicle geometry churn.
   * @param {number} radius - Radius of the wheel.
   * @param {number} width - Width (thickness) of the wheel.
   * @returns {THREE.BufferGeometry} Merged wheel geometry.
   */
  function wheelGeometry(radius, width) {
    const key = radius.toFixed(3) + '|' + width.toFixed(3);
    let geo = wheelGeoCache.get(key);
    if (!geo) {
      geo = mergedWheelGeometry(radius, width);
      wheelGeoCache.set(key, geo);
    }
    return geo;
  }

  /**
   * Creates and adds a wheel (tyre + hub) as a child of the parent object.
   * The wheel is oriented correctly for vehicle models with Z-forward convention.
   * @param {THREE.Group} parent - Parent object to add the wheel to.
   * @param {number} x - X position of the wheel.
   * @param {number} y - Y position of the wheel.
   * @param {number} z - Z position of the wheel.
   * @param {number} radius - Radius of the wheel.
   * @param {number} width - Width (thickness) of the wheel.
   * @returns {THREE.Mesh} The tyre mesh for later manipulation (e.g., rotation for spinning).
   */
  function addWheel(parent, x, y, z, radius, width) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    pivot.rotation.z = Math.PI / 2;
    const wheel = new THREE.Mesh(wheelGeometry(radius, width), wheelMat);
    wheel.castShadow = true;
    pivot.add(wheel);
    parent.add(pivot);
    return wheel;
  }

  // Cache for vehicle paint materials by color hex value
  const paintCache = {};

  /**
   * Gets or creates a paint material for the given color, with environmental reflections.
   * Materials are cached to avoid creating duplicate materials for the same color.
   * Includes a shared PMREM sky reflection for realistic clearcoat glint on low-poly models.
   * @param {number|THREE.Color} hex - Color as hex number or Color object.
   * @returns {THREE.MeshStandardMaterial} Material with metallic, rough finish and optional envMap.
   */
  function paint(hex) {
    const key = Number(hex) >>> 0;
    if (paintCache[key]) return paintCache[key];
    // One lazy PMREM sky reflection shared by every body panel. Flat shading
    // keeps the low-poly silhouette while roughness gives a clearcoat glint.
    const env = CC.TextureGenerator && CC.TextureGenerator.environmentMap();
    if (env && !glassMat.envMap) {
      glassMat.envMap = env;
      glassMat.envMapIntensity = 0.85;
      glassMat.needsUpdate = true;
    }
    paintCache[key] = new THREE.MeshStandardMaterial({
      color: hex, metalness: 0.34, roughness: 0.26,
      envMap: env || null, envMapIntensity: 0.95, flatShading: true
    });
    return paintCache[key];
  }

  /**
   * Builds damage effect particles (smoke and flames) attached to a vehicle group.
   * These render when damage accumulates and are initially invisible.
   * @param {THREE.Group} group - The vehicle group to attach damage FX to.
   * @returns {{group: THREE.Group, smoke: THREE.Mesh[], flames: THREE.Mesh[]}} Object containing the FX group and arrays of smoke/flame meshes.
   */
  function buildDamageFx(group) {
    const fx = new THREE.Group();
    const smoke = [], flames = [];
    const smokeGeo = new THREE.SphereGeometry(0.8, 7, 6);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(smokeGeo, new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0x777a78 : 0x3d4042,
        transparent: true, opacity: 0, depthWrite: false
      }));
      const data = {
        bx: U.randRange(Math.random, -1.1, 1.1),
        bz: U.randRange(Math.random, -1.6, 1.6),
        phase: Math.random() * Math.PI * 2,
        base: U.randRange(Math.random, 0.75, 1.25)
      };
      m.position.set(data.bx, 1.2, data.bz);
      m.userData = data;
      fx.add(m);
      smoke.push(m);
    }
    const flameGeo = new THREE.ConeGeometry(0.48, 1.5, 6);
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({
        color: i % 2 ? 0xffb02e : 0xff5a1e,
        transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
      }));
      const data = {
        bx: U.randRange(Math.random, -0.9, 0.9),
        bz: U.randRange(Math.random, -1.3, 1.3),
        phase: Math.random() * Math.PI * 2,
        base: U.randRange(Math.random, 0.8, 1.2)
      };
      m.position.set(data.bx, 1.1, data.bz);
      m.rotation.z = U.randRange(Math.random, -0.35, 0.35);
      m.userData = data;
      fx.add(m);
      flames.push(m);
    }
    // Undamaged cars are the norm; keep all sixteen transparent meshes out of
    // the render list until damage actually appears.
    fx.visible = false;
    group.add(fx);
    return { group: fx, smoke: smoke, flames: flames };
  }

  /**
   * Merges multiple box geometries into a single mesh to reduce draw calls.
   * Used for vehicle trim pieces (mirrors, door handles, lights, etc.) that share a material.
   * @param {Array<Array<number>>} parts - Array of box definitions [w, h, d, x, y, z, rx, ry, rz].
   * @param {THREE.Material} material - Material to apply to the merged mesh.
   * @returns {THREE.Mesh} Single merged mesh containing all box parts.
   */
  function mergedBoxes(parts, material) {
    const src = new THREE.BoxGeometry(1, 1, 1);
    const sp = src.attributes.position.array, sn = src.attributes.normal.array, si = src.index.array;
    const pos = [], norm = [], idx = [];
    const v = new THREE.Vector3(), n = new THREE.Vector3();
    const nm = new THREE.Matrix3();
    parts.forEach(function (p) {
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(p[3], p[4], p[5]),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(p[6] || 0, p[7] || 0, p[8] || 0)),
        new THREE.Vector3(p[0], p[1], p[2])
      );
      nm.getNormalMatrix(m);
      const off = pos.length / 3;
      for (let i = 0; i < sp.length; i += 3) {
        v.set(sp[i], sp[i + 1], sp[i + 2]).applyMatrix4(m);
        n.set(sn[i], sn[i + 1], sn[i + 2]).applyMatrix3(nm).normalize();
        pos.push(v.x, v.y, v.z); norm.push(n.x, n.y, n.z);
      }
      for (let i = 0; i < si.length; i++) idx.push(off + si[i]);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  }

  /* ---------- detailed low-poly character ---------- */
  // Every character used to allocate its own six or seven materials. Hundreds
  // of townsfolk and ride riders meant thousands of unique materials, which
  // shows up as shader/uniform churn in the renderer. Share by colour instead.
  // Cache for character materials keyed by color hex — shared across all characters.
  const characterMatCache = Object.create(null);

  /**
   * Gets or creates a Lambert material for a character color, cached by hex value.
   * Sharing materials by color avoids thousands of unique materials when many NPCs are present.
   * @param {number|THREE.Color} color - Color of the material.
   * @returns {THREE.MeshLambertMaterial} Material shared across characters of the same color.
   */
  function sharedCharacterMat(color) {
    const hex = (color && color.isColor ? color.getHex() : Number(color)) >>> 0;
    let material = characterMatCache[hex];
    if (!material) {
      material = new THREE.MeshLambertMaterial({ color: hex, flatShading: true });
      characterMatCache[hex] = material;
    }
    return material;
  }

  /**
   * Merges static character meshes that share a material into a single mesh.
   * Used for non-animated ride riders (ferris wheel, coaster, carousel) to reduce draw calls
   * while preserving the group transform that the ride animates.
   * @param {THREE.Group} group - Group containing character meshes to merge.
   */
  function mergeStaticCharacter(group, exclude) {
    if (!group || !group.children.length) return;
    group.updateMatrixWorld(true);
    const inverse = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const buckets = new Map();
    group.traverse(function (object) {
      if (exclude && exclude.has(object)) return;
      if (!object.isMesh || object.isSkinnedMesh || Array.isArray(object.material)) return;
      const geo = object.geometry;
      if (!geo || !geo.attributes.position || !geo.attributes.normal || !geo.attributes.uv) return;
      if (!object.material || object.material.transparent || object.material.isShaderMaterial) return;
      let items = buckets.get(object.material);
      if (!items) {
        items = [];
        buckets.set(object.material, items);
      }
      items.push({
        mesh: object,
        matrix: new THREE.Matrix4().multiplyMatrices(inverse, object.matrixWorld)
      });
    });
    buckets.forEach(function (items, material) {
      if (items.length < 2) return;
      let count = 0;
      const parts = items.map(function (item) {
        const source = item.mesh.geometry;
        const geo = source.index ? source.toNonIndexed() : source;
        count += geo.attributes.position.count;
        return { geo: geo, source: source, matrix: item.matrix };
      });
      const position = new Float32Array(count * 3);
      const normal = new Float32Array(count * 3);
      const uv = new Float32Array(count * 2);
      const normalMatrix = new THREE.Matrix3();
      const v = new THREE.Vector3();
      let offset = 0;
      parts.forEach(function (part) {
        const pa = part.geo.attributes.position.array;
        const na = part.geo.attributes.normal.array;
        const ua = part.geo.attributes.uv.array;
        normalMatrix.getNormalMatrix(part.matrix);
        for (let i = 0; i < part.geo.attributes.position.count; i++) {
          const s3 = i * 3, d3 = (offset + i) * 3, d2 = (offset + i) * 2;
          v.set(pa[s3], pa[s3 + 1], pa[s3 + 2]).applyMatrix4(part.matrix);
          position[d3] = v.x; position[d3 + 1] = v.y; position[d3 + 2] = v.z;
          v.set(na[s3], na[s3 + 1], na[s3 + 2]).applyMatrix3(normalMatrix).normalize();
          normal[d3] = v.x; normal[d3 + 1] = v.y; normal[d3 + 2] = v.z;
          uv[d2] = ua[i * 2]; uv[d2 + 1] = ua[i * 2 + 1];
        }
        offset += part.geo.attributes.position.count;
        if (part.geo !== part.source) part.geo.dispose();
      });
      const mergedGeo = new THREE.BufferGeometry();
      mergedGeo.setAttribute('position', new THREE.BufferAttribute(position, 3));
      mergedGeo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
      mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      mergedGeo.computeBoundingSphere();
      const merged = new THREE.Mesh(mergedGeo, material);
      merged.castShadow = items[0].mesh.castShadow;
      merged.receiveShadow = items[0].mesh.receiveShadow;
      group.add(merged);
      items.forEach(function (item) {
        if (item.mesh.parent) item.mesh.parent.remove(item.mesh);
      });
    });
  }

  /**
   * Builds a character (NPC pedestrian) with procedural geometry and shared materials.
   * Collapses static body parts (torso, head, limbs) by material into merged meshes,
   * drastically reducing draw calls when hundreds of townsfolk are on screen.
   * The character group includes both procedural and downloadable character variants.
   * @param {Object} [opts] - Optional configuration.
   * @param {number} [opts.skin=0xe8bd96] - Skin color hex.
   * @param {number} [opts.shirt=0xf2b84b] - Shirt color hex.
   * @param {number} [opts.pants=0x405466] - Pants color hex.
   * @param {number} [opts.hair=0x3b2c24] - Hair color hex.
   * @param {number} [opts.hat] - Hat color hex or object.
   * @param {number} [opts.bag] - Bag color hex or object.
   * @returns {{group: THREE.Group, head: THREE.Mesh, legL: THREE.Group, legR: THREE.Group,
   *   armL: THREE.Group, armR: THREE.Group, blob: THREE.Group|null}} Character object with
   *   all parts, including head reference for aiming and limb groups for walking animation.
   */
  // One shared vertex-colored Lambert material for procedural character
  // body parts. Merging parts of different colors into a single geometry
  // removes several per-pedestrian draw calls without changing silhouette or
  // shading (all parts previously used flat-shaded MeshLambertMaterials).
  const characterVertexMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  function mergeColoredGroup(group) {
    if (!group || !group.children || !group.children.length) return;
    group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const meshes = [];
    for (let i = 0; i < group.children.length; i++) {
      const m = group.children[i];
      if (!m.isMesh || m.isSkinnedMesh || Array.isArray(m.material)) continue;
      const g = m.geometry;
      if (!g || !g.attributes.position || !g.attributes.normal || !g.attributes.uv) continue;
      meshes.push(m);
    }
    if (meshes.length < 2) return;
    let total = 0;
    const parts = [];
    for (let i = 0; i < meshes.length; i++) {
      const m = meshes[i];
      const src = m.geometry;
      const geo = src.index ? src.toNonIndexed() : src;
      const count = geo.attributes.position.count;
      total += count;
      parts.push({
        mesh: m, src: src, geo: geo, count: count,
        matrix: new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)
      });
    }
    const position = new Float32Array(total * 3);
    const normal = new Float32Array(total * 3);
    const uv = new Float32Array(total * 2);
    const color = new Float32Array(total * 3);
    const normalMatrix = new THREE.Matrix3();
    const v = new THREE.Vector3();
    let offset = 0;
    for (let p = 0; p < parts.length; p++) {
      const part = parts[p];
      const pa = part.geo.attributes.position.array;
      const na = part.geo.attributes.normal.array;
      const ua = part.geo.attributes.uv.array;
      const count = part.count;
      const col = part.mesh.material && part.mesh.material.color ? part.mesh.material.color : null;
      const cr = col ? col.r : 1, cg = col ? col.g : 1, cb = col ? col.b : 1;
      normalMatrix.getNormalMatrix(part.matrix);
      for (let i = 0; i < count; i++) {
        const s3 = i * 3, d3 = (offset + i) * 3, d2 = (offset + i) * 2;
        v.set(pa[s3], pa[s3 + 1], pa[s3 + 2]).applyMatrix4(part.matrix);
        position[d3] = v.x; position[d3 + 1] = v.y; position[d3 + 2] = v.z;
        v.set(na[s3], na[s3 + 1], na[s3 + 2]).applyMatrix3(normalMatrix);
        if (v.lengthSq() > 1e-12) v.normalize(); else v.set(0, 1, 0);
        normal[d3] = v.x; normal[d3 + 1] = v.y; normal[d3 + 2] = v.z;
        uv[d2] = ua[i * 2]; uv[d2 + 1] = ua[i * 2 + 1];
        color[d3] = cr; color[d3 + 1] = cg; color[d3 + 2] = cb;
      }
      offset += count;
    }
    const mergedGeo = new THREE.BufferGeometry();
    mergedGeo.setAttribute('position', new THREE.BufferAttribute(position, 3));
    mergedGeo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    mergedGeo.setAttribute('color', new THREE.BufferAttribute(color, 3));
    mergedGeo.computeBoundingSphere();
    const out = new THREE.Mesh(mergedGeo, characterVertexMat);
    out.castShadow = meshes.some(function (m) { return m.castShadow; });
    out.receiveShadow = meshes.some(function (m) { return m.receiveShadow; });
    group.add(out);
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (part.mesh.parent) part.mesh.parent.remove(part.mesh);
      if (part.geo !== part.src) part.geo.dispose();
    }
  }

  let characterFootOffsetCache = null;
  CC.CharacterFactory = {
    build(opts) {
      const o = opts || {};
      const lam = sharedCharacterMat;
      const skin = lam(o.skin || 0xe8bd96), shirt = lam(o.shirt || 0xf2b84b);
      const pants = lam(o.pants || 0x405466), shoes = lam(o.shoes || 0x37342f);
      const hair = lam(o.hair || 0x3b2c24), dark = lam(0x2b2c2e);
      const group = new THREE.Group();
      // Static body parts never animate; merge them by material so a walking
      // ped costs a few draws instead of twenty.
      const staticGroup = new THREE.Group();
      group.add(staticGroup);

      // Torso, belt and collar.
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.32, 0.92, 8), shirt);
      torso.position.y = 1.16; torso.castShadow = true;
      staticGroup.add(torso);
      staticGroup.add(box(0.6, 0.09, 0.36, dark, 0, 0.76, 0));
      staticGroup.add(box(0.34, 0.07, 0.3, lam(new THREE.Color(o.shirt || 0xf2b84b).offsetHSL(0, 0, -0.12).getHex()), 0, 1.58, 0));

      // Neck, head, ears, hair and simple face.
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.18, 6), skin);
      neck.position.y = 1.64; staticGroup.add(neck);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 7), skin);
      head.position.y = 1.85; head.castShadow = true;
      staticGroup.add(head);
      [-0.23, 0.23].forEach(function (x) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 5), skin);
        ear.position.set(x, 1.84, 0); staticGroup.add(ear);
      });
      const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.258, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), hair);
      hairCap.position.y = 1.87; staticGroup.add(hairCap);
      [-0.095, 0.095].forEach(function (x) {
        staticGroup.add(box(0.055, 0.045, 0.02, dark, x, 1.88, 0.222));
        staticGroup.add(box(0.075, 0.022, 0.02, hair, x, 1.95, 0.222));
      });
      staticGroup.add(box(0.07, 0.09, 0.09, skin, 0, 1.8, 0.24));
      staticGroup.add(box(0.13, 0.022, 0.02, lam(0x8c5a4c), 0, 1.71, 0.235));

      // Limbs are groups pivoting at shoulder / hip so walking looks natural.
      // Each limb has a second joint (elbow / knee) so the shin and forearm can
      // bend independently while the old single-pivot names keep working.
      function arm(side) {
        const g = new THREE.Group();
        g.position.set(side * 0.36, 1.52, 0);
        g.add(box(0.16, 0.4, 0.18, shirt, 0, -0.2, 0));
        const elbow = new THREE.Group();
        elbow.position.set(0, -0.4, 0);
        elbow.add(box(0.14, 0.32, 0.16, skin, 0, -0.15, 0));
        elbow.add(box(0.16, 0.16, 0.18, skin, 0, -0.38, 0.02));
        // Both forearm boxes share one material; merge them into a single
        // draw (same silhouette, still pivots at the elbow).
        mergeStaticCharacter(elbow);
        g.add(elbow);
        g.userData.elbow = elbow;
        return g;
      }
      function leg(side) {
        const g = new THREE.Group();
        g.position.set(side * 0.145, 0.76, 0);
        g.add(box(0.2, 0.4, 0.22, pants, 0, -0.2, 0));
        const knee = new THREE.Group();
        knee.position.set(0, -0.4, 0);
        knee.add(box(0.18, 0.32, 0.2, pants, 0, -0.15, 0));
        knee.add(box(0.21, 0.13, 0.36, shoes, 0, -0.37, 0.07));
        mergeColoredGroup(knee);
        g.add(knee);
        g.userData.knee = knee;
        return g;
      }
      const legL = leg(-1), legR = leg(1), armL = arm(-1), armR = arm(1);
      group.add(legL, legR, armL, armR);

      if (o.hat) {
        const hat = lam(o.hat);
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.27, 0.15, 10), hat);
        crown.position.y = 2.09; staticGroup.add(crown);
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.035, 10), hat);
        brim.position.set(0, 2.01, 0.14); staticGroup.add(brim);
      }
      if (o.bag) staticGroup.add(box(0.45, 0.6, 0.26, lam(o.bag), 0, 1.19, -0.36));

      mergeColoredGroup(staticGroup);

      // Wrap the procedural body in a child visual group and normalize it to
      // the shared 1.75 m pedestrian height with feet resting on y = 0. The
      // outer entity group stays untouched for movement/collision logic.
      const visual = new THREE.Group();
      visual.name = 'CharacterVisual';
      while (group.children.length) visual.add(group.children[0]);
      group.add(visual);
      let normResult = null;
      if (typeof CC.normalizeVisualMesh === 'function') {
        const targetH = (CC.ModelNormalization && CC.ModelNormalization.TARGETS &&
          CC.ModelNormalization.TARGETS.PEDESTRIAN_HEIGHT) || 1.75;
        normResult = CC.normalizeVisualMesh(visual, {
          targetSize: targetH, mode: 'height', targetBottom: 0
        });
      }
      if (!normResult) {
        group.updateMatrixWorld(true);
        const footBox = new THREE.Box3().setFromObject(group, true);
        characterFootOffsetCache = isFinite(footBox.min.y) ? -footBox.min.y : 0;
      } else {
        characterFootOffsetCache = 0;
      }
      const footOffset = characterFootOffsetCache;
      CC.CharacterFactory.footOffset = footOffset;

      const blob = CC.EnvironmentManager
        ? CC.EnvironmentManager.attachBlobShadow(group, 1.15, 0.028, 1.05) : null;
      return {
        group: group, head: head, legL: legL, legR: legR, armL: armL, armR: armR, blob: blob,
        legLKnee: legL.userData.knee, legRKnee: legR.userData.knee,
        armLElbow: armL.userData.elbow, armRElbow: armR.userData.elbow,
        footOffset: footOffset
      };
    }
  };

  const carAssetModels = ['sedan', 'hatchback', 'muscle', 'sports', 'roadster'];
  const truckAssetModels = ['pickup', 'pickup', 'boxTruck', 'suv', 'van'];

  /**
   * Determines the asset model name to use for a vehicle based on key, color, and variant.
   * Checks if a custom asset model is specified in vehicle specs and available,
   * otherwise falls back to color-based model selection for cars and trucks.
   * @param {string} key - Vehicle type key (e.g., 'car', 'truck', 'motorcycle').
   * @param {number} [colorOverride] - Override color value to influence model selection.
   * @param {string} [variant] - Vehicle variant (e.g., 'police') which may force specific models.
   * @returns {string|null} Asset model name (e.g., 'sedan', 'police') or null if not applicable.
   */
  function chooseAssetVehicle(key, colorOverride, variant) {
    const spec = CC.vehicleSpecs[key];
    if (spec && spec.assetModel && CC.AssetLoader && CC.AssetLoader.models[spec.assetModel]) {
      return spec.assetModel;
    }
    if (variant === 'police' || colorOverride === 0xf3f4f0) return 'police';
    if (key !== 'car' && key !== 'truck') return null;
    if (colorOverride == null) return key === 'car' ? 'sedan' : 'pickup';
    const c = Number(colorOverride) >>> 0;
    const hash = ((c >> 16) ^ (c >> 8) ^ c) >>> 0;
    const list = key === 'car' ? carAssetModels : truckAssetModels;
    return list[hash % list.length];
  }

  /**
   * Optional GLB low-poly visual swap for cars/trucks, selectable land
   * variants (coupe/taxi/offroad/compact), police cruisers and the player golf
   * cart / motorcycle. Physics, wheelbase, collision radius, spawning and
   * wheel spin loops stay untouched; on any load/build failure the original
   * visual remains visible.
   */
  const MODEL_SWAP_VEHICLE_KEYS = {
    car: true, truck: true, coupe: true, muscleCar: true, taxi: true,
    limo: true, bus: true, atv: true, offroad: true, compact: true,
    cart: true, motorcycle: true, boat: true, c10: true
  };
  // Kinds without a manifest vehicleKinds tag still have an explicit downloaded
  // visual. Only these visual dimensions change; physics specs stay authoritative.
  const MODEL_VEHICLE_OVERRIDES = {
    muscleCar: { modelId: 'itch_gg_vintage', target: { width: 2.05, height: 1.65, length: 5.1 } },
    limo: { modelId: 'itch_gg_saloon', target: { width: 2.0, height: 1.65, length: 7.6 } },
    bus: { modelId: 'itch_gg_stepvan', target: { width: 2.55, height: 3.15, length: 10.2 } },
    atv: { modelId: 'sk_golf_cart', target: { width: 1.65, height: 1.7, length: 2.75 } },
    boat: { modelId: 'fast_assault_boat', target: { width: 2.15, height: 2.2, length: 7.3 } },
    c10: { modelId: 'chevrolet_c10', target: { width: 2.14, height: 2.14, length: 5.1 } }
  };
  function applySketchfabVehicleVisual(visual, key, color, variant) {
    if (!CC.ModelAdapter || typeof CC.ModelAdapter.attachNormalizedModel !== 'function') return false;
    if (!MODEL_SWAP_VEHICLE_KEYS[key]) return false;
    const kind = variant === 'police' ? 'police' : key;
    try {
      // Boats use their own waterline rather than the land-vehicle ground
      // offset: the procedural hull's groundOffset is measured against grass,
      // which pushed the normalized boat model more than a metre underwater.
      const bottomY = key === 'boat' ? -0.28 : -(visual.groundOffset || 0);
      const options = {
        key: key,
        kind: kind,
        color: color,
        variant: variant || null,
        spec: visual.spec,
        bottomY: bottomY
      };
      const override = MODEL_VEHICLE_OVERRIDES[key];
      if (override) {
        options.modelId = override.modelId;
        options.target = override.target;
      }
      const handle = CC.ModelAdapter.attachNormalizedModel(visual.tilt, 'car', options);
      if (!handle || !handle.attached) return false;
      if (Array.isArray(handle.wheels)) {
        visual.wheels.length = 0;
        for (let i = 0; i < handle.wheels.length; i++) visual.wheels.push(handle.wheels[i]);
      }
      visual.modelAdapter = handle;
      visual.sketchfabModel = handle.id;
      return true;
    } catch (err) {
      if (CC.ModelAdapter && CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err);
      return false;
    }
  }

  // Road vehicles with enclosed cabs get a working driver-side door. The
  // visible models are single textured body meshes, so the door is a slim
  // shaped panel (painted in the body's dominant paint colour, with a dark
  // glass opening and handle) hinged on the left-front pillar. While it
  // swings open a dark doorway backing covers the body side so the opening
  // reads as an entry rather than a panel stuck on the outside.
  const DRIVER_DOOR_KEYS = {
    car:      { hinge: 0.31, len: 0.24, bottom: 0.23, top: 0.83 },
    truck:    { hinge: 0.17, len: 0.24, bottom: 0.25, top: 0.86 },
    coupe:    { hinge: 0.30, len: 0.23, bottom: 0.23, top: 0.83 },
    muscleCar:{ hinge: 0.31, len: 0.23, bottom: 0.24, top: 0.82 },
    taxi:     { hinge: 0.31, len: 0.24, bottom: 0.23, top: 0.83 },
    limo:     { hinge: 0.30, len: 0.15, bottom: 0.23, top: 0.82 },
    bus:      { hinge: 0.16, len: 0.11, bottom: 0.20, top: 0.74 },
    offroad:  { hinge: 0.28, len: 0.24, bottom: 0.25, top: 0.82 },
    compact:  { hinge: 0.29, len: 0.23, bottom: 0.23, top: 0.83 },
    cart:     { hinge: 0.16, len: 0.24, bottom: 0.28, top: 0.76 }
  };
  const _doorMatCache = new Map();
  function dominantMapColor(map) {
    if (!map || !map.image) return null;
    const img = map.image;
    try {
      const size = 32;
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, size, size);
      const d = g.getImageData(0, 0, size, size).data;
      const buckets = new Map();
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 96) continue;
        const r = d[i], gg = d[i + 1], bb = d[i + 2];
        if (r < 24 && gg < 24 && bb < 24) continue;
        const key = ((r >> 4) << 8) | ((gg >> 4) << 4) | (bb >> 4);
        let e = buckets.get(key);
        if (!e) { e = { n: 0, r: 0, g: 0, b: 0 }; buckets.set(key, e); }
        e.n++; e.r += r; e.g += gg; e.b += bb;
      }
      let best = null;
      buckets.forEach(function (e) { if (!best || e.n > best.n) best = e; });
      if (!best) return null;
      return new THREE.Color(best.r / best.n / 255, best.g / best.n / 255, best.b / best.n / 255);
    } catch (e) { return null; }
  }
  function doorSolidMaterial(srcMat, fallbackColor, cacheKey) {
    if (srcMat && !srcMat.map) return srcMat;
    const key = cacheKey || (srcMat ? ('map:' + srcMat.uuid) : ('col:' + (fallbackColor == null ? 0 : fallbackColor)));
    if (_doorMatCache.has(key)) return _doorMatCache.get(key);
    let col = dominantMapColor(srcMat && srcMat.map);
    if (!col) col = new THREE.Color(fallbackColor == null ? 0x8b9094 : fallbackColor);
    if (srcMat && srcMat.color) col.multiply(srcMat.color);
    const m = new THREE.MeshLambertMaterial({ color: col });
    m.name = 'driverDoorSolid';
    _doorMatCache.set(key, m);
    return m;
  }
  function attachDriverDoor(visual) {
    if (!visual || !visual.tilt) return;
    const cfg = DRIVER_DOOR_KEYS[visual.key];
    if (!cfg) return;
    const tilt = visual.tilt;
    visual.group.updateMatrixWorld(true);
    function visibleChain(o) {
      let p = o;
      while (p && p !== visual.group) {
        if (p.visible === false) return false;
        p = p.parent;
      }
      return true;
    }
    const b = new THREE.Box3();
    const tmpBox = new THREE.Box3();
    let bestVerts = -1;
    let bodyMat = paint(visual.color);
    tilt.traverse(function (o) {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      if (!visibleChain(o)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      if (o.geometry.boundingBox && isFinite(o.geometry.boundingBox.min.x)) {
        tmpBox.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
        if (isFinite(tmpBox.min.x) && isFinite(tmpBox.max.x)) b.union(tmpBox);
      }
      if (!Array.isArray(o.material) && o.material && !o.material.transparent) {
        const count = o.geometry.attributes.position.count;
        if (count > bestVerts) { bestVerts = count; bodyMat = o.material; }
      }
    });
    if (b.isEmpty()) return;
    const w = b.max.x - b.min.x, h = b.max.y - b.min.y, l = b.max.z - b.min.z;
    if (!(w > 0.5 && h > 0.4 && l > 1)) return;
    const solid = doorSolidMaterial(bodyMat, visual.color, 'door:' + visual.key);
    const glass = new THREE.MeshLambertMaterial({ color: 0x1b2731 });
    glass.name = 'driverDoorGlassMat';
    const dark = new THREE.MeshLambertMaterial({ color: 0x14181a });
    dark.name = 'driverDoorOpeningMat';
    // Shape axes: sx = distance rearward from hinge (0..L), sy = height.
    function shapeFrom(pts) {
      const sh = new THREE.Shape();
      sh.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
      sh.closePath();
      return sh;
    }
    function buildDoor(spec) {
      const sideX = spec.side < 0 ? b.min.x + 0.005 : b.max.x - 0.005;
      const hingeZ = b.max.z - l * cfg.hinge;
      const doorL = Math.max(0.55, l * cfg.len);
      const bottom = b.min.y + h * cfg.bottom;
      const top = b.min.y + h * cfg.top;
      const doorH = Math.max(0.45, top - bottom);
      const pivot = new THREE.Group();
      pivot.name = spec.name + 'Pivot';
      pivot.position.set(sideX, bottom, hingeZ);
      if (spec.side > 0) pivot.scale.x = -1;

      // Outer door: vertical front edge, raked A-pillar, level roof, vertical
      // rear edge. Extruded a few centimetres inboard.
      const outer = shapeFrom([
        [0, 0], [doorL, 0], [doorL, doorH * 0.94],
        [doorL * 0.24, doorH * 0.94], [0, doorH * 0.58]
      ]);
      const winHole = new THREE.Path();
      const wpts = [
        [doorL * 0.09, doorH * 0.63], [doorL * 0.88, doorH * 0.63],
        [doorL * 0.86, doorH * 0.88], [doorL * 0.31, doorH * 0.88]
      ];
      winHole.moveTo(wpts[0][0], wpts[0][1]);
      for (let i = 1; i < wpts.length; i++) winHole.lineTo(wpts[i][0], wpts[i][1]);
      winHole.closePath();
      outer.holes.push(winHole);
      const thickness = 0.052;
      const panelGeo = new THREE.ExtrudeGeometry(outer, { depth: thickness, bevelEnabled: false, curveSegments: 1 });
      // Map shape (sx, sy, sz) to door-local (-0.018 + sz, sy, -sx): outward
      // is -X so the shape's front edge stays at the hinge.
      const mapDoor = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(0, 0, -1),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(1, 0, 0)
      );
      mapDoor.setPosition(-0.018, 0, 0);
      panelGeo.applyMatrix4(mapDoor);
      const panel = new THREE.Mesh(panelGeo, solid);
      panel.name = spec.name + 'Lower';
      panel.castShadow = true; panel.receiveShadow = true;
      panel.userData.dynamic = true;
      pivot.add(panel);

      const glassShape = shapeFrom([
        [doorL * 0.10, doorH * 0.64], [doorL * 0.87, doorH * 0.64],
        [doorL * 0.85, doorH * 0.87], [doorL * 0.32, doorH * 0.87]
      ]);
      const glassGeo = new THREE.ExtrudeGeometry(glassShape, { depth: 0.014, bevelEnabled: false, curveSegments: 1 });
      const mapGlass = new THREE.Matrix4().makeBasis(
        new THREE.Vector3(0, 0, -1),
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(1, 0, 0)
      );
      mapGlass.setPosition(-0.002, 0, 0);
      glassGeo.applyMatrix4(mapGlass);
      const glassMesh = new THREE.Mesh(glassGeo, glass);
      glassMesh.name = spec.name + 'Glass';
      glassMesh.userData.dynamic = true;
      pivot.add(glassMesh);

      const handle = box(0.045, 0.055, Math.min(0.24, doorL * 0.24), chromeMat,
        -0.045, doorH * 0.55, -doorL * 0.80);
      handle.name = spec.name + 'Handle';
      handle.userData.dynamic = true;
      pivot.add(handle);

      // Dark doorway backing shown only while the door is open.
      const opening = box(0.012, doorH * 0.90, doorL * 0.94, dark,
        spec.side < 0 ? b.min.x - 0.008 : b.max.x + 0.008,
        bottom + doorH * 0.5, hingeZ - doorL * 0.5);
      opening.name = spec.name + 'Opening';
      opening.userData.dynamic = true;
      opening.visible = false;
      tilt.add(opening);

      pivot.visible = false;
      pivot.traverse(function (o) { o.userData.dynamic = true; });
      tilt.add(pivot);
      return {
        pivot: pivot, sideX: sideX, side: spec.side,
        hingeZ: hingeZ, length: doorL, height: doorH, bottom: bottom,
        seatX: spec.side < 0 ? b.min.x + w * 0.34 : b.max.x - w * 0.34,
        seatZ: hingeZ - doorL * 0.45,
        opening: opening,
        openAngle: spec.openAngle, amount: 0
      };
    }
    // Driver door on the left side and matching passenger door on the right.
    // Both stay hidden while closed so no spare slab hangs off parked cars;
    // they only appear during entry / exit animation.
    visual.door = buildDoor({ name: 'DriverDoor', side: -1, openAngle: 1.02 });
    visual.passengerDoor = buildDoor({ name: 'PassengerDoor', side: 1, openAngle: -1.02 });
  }

  // Supplied War Thunder strike drone, normalized once per visual instance.
  // The source is a complete textured quad with an underslung kinetic payload;
  // keep its own materials rather than repainting it like a road vehicle.
  function buildStrikeDroneModel() {
    const loader = CC.AssetLoader;
    const record = loader && loader.models && loader.models.strike_drone;
    if (!record || !record.bounds || typeof loader.buildModel !== 'function') return null;
    const b = record.bounds;
    const sx = b.max[0] - b.min[0], sy = b.max[1] - b.min[1], sz = b.max[2] - b.min[2];
    if (!(sx > 0 && sy > 0 && sz > 0)) return null;
    const model = loader.buildModel('strike_drone', { scale: 1, wheels: false });
    if (!model) return null;
    model.position.set(
      -(b.min[0] + b.max[0]) * 0.5,
      -(b.min[1] + b.max[1]) * 0.5,
      -(b.min[2] + b.max[2]) * 0.5
    );
    const root = new THREE.Group();
    root.name = 'SuppliedUAVStrikeDrone';
    root.add(model);
    root.scale.setScalar(2.1 / sx);
    root.userData.sharedAsset = true;
    root.userData.assetModel = 'strike_drone';
    root.traverse(function (o) { o.userData.sharedAsset = true; });
    return root;
  }
  CC.BuildStrikeDroneModel = buildStrikeDroneModel;

  function assignVehicleCollision(visual, group, spec) {
    let colW = 0, colH = 0, colL = 0;
    const norm = visual.modelAdapter && visual.modelAdapter.normalization;
    if (norm && norm.after && norm.after.size && norm.after.size.length === 3) {
      colW = Math.abs(norm.after.size[0]) || 0;
      colH = Math.abs(norm.after.size[1]) || 0;
      colL = Math.abs(norm.after.size[2]) || 0;
    }
    if (!(colW > 0.1 && colL > 0.4)) {
      const r = Number(spec && spec.radius) || 1.2;
      colW = r * 1.42;
      colL = r * 2.55;
      colH = r * 1.5;
    }
    const collision = {
      width: colW, height: colH, length: colL,
      halfWidth: Math.max(0.32, colW * 0.46),
      halfLength: Math.max(0.65, colL * 0.47)
    };
    visual.collision = collision;
    if (group) group.userData.vehicleCollision = collision;
    return collision;
  }

  const Factory = (CC.VehicleFactory = {
    /** @type {number} Count of built vehicle assets. */
    builtAssets: 0,
    /** @type {Object.<string, number>} Map of asset names to usage count. */
    assetNames: {},

    /**
     * Constructs a vehicle's visual components (mesh group, wheels, materials, etc.)
     * based on the vehicle type, color, and optional variant.
     * @param {string} key - Vehicle type key (e.g., 'car', 'truck', 'motorcycle', 'boat', 'plane', 'helicopter', 'fpv', 'jetpack').
     * @param {number} [colorOverride] - RGB color value to override the spec's default color.
     * @param {string} [variant] - Vehicle variant (e.g., 'police') which may select specific models.
     * @returns {Object} Vehicle visual components:
     *   - {@code group} {THREE.Group} Main vehicle group node
     *   - {@code tilt} {THREE.Group} Body/tilt group for lean and pitch animations
     *   - {@code wheels} {Array<THREE.Mesh>} Array of wheel meshes
     *   - {@code brakeMat} {THREE.MeshStandardMaterial} Brake light material
     *   - {@code headMat} {THREE.MeshStandardMaterial} Headlight material
     *   - {@code beams} {Array<THREE.Mesh>} Headlight beam meshes
     *   - {@code blob} {THREE.Mesh|null} Shadow blob for ground contact
     *   - {@code spec} {Object} Vehicle specification from vehicleSpecs
     *   - {@code key} {string} Vehicle type key
     *   - {@code spin} {Object} Animation spinners (propellers, wheels, flames)
     *   - {@code assetModel} {string|null} Asset model name if loaded from external source
     */
    build(key, colorOverride, variant) {
      // Unknown keys build as the sedan fallback instead of throwing: a bad
      // key here would otherwise abort the whole frame loop mid-tick.
      if (!CC.vehicleSpecs[key]) key = 'car';
      const spec = CC.vehicleSpecs[key];
      const color = colorOverride == null ? spec.color : colorOverride;
      const bodyMat = paint(color);
      const darkMat = paint(new THREE.Color(color).offsetHSL(0, 0, -0.18).getHex());
      const group = new THREE.Group();
      const tilt = new THREE.Group();
      group.add(tilt);
      const wheels = [];
      const spin = {};
      const beams = [];
      let brakeMat, headMat;

      // The supplied CC0 submarine is already textured. Use it directly rather
      // than the painted road-vehicle path, normalize it to a long hull and
      // retain a separate stern propeller for the ballast-driving animation.
      if (key === 'submarine' && CC.AssetLoader && CC.AssetLoader.models.submarine) {
        const loader = CC.AssetLoader;
        const raw = loader.buildModel('submarine', { scale: 1, wheels: false });
        if (raw) {
          const record = loader.models.submarine;
          const b = record.bounds;
          const center = new THREE.Vector3(
            (b.min[0] + b.max[0]) * 0.5,
            (b.min[1] + b.max[1]) * 0.5,
            (b.min[2] + b.max[2]) * 0.5
          );
          raw.position.sub(center);
          const hull = new THREE.Group();
          hull.add(raw);
          hull.scale.set(2.8 / (b.max[0] - b.min[0]), 2.4 / (b.max[1] - b.min[1]),
            12 / (b.max[2] - b.min[2]));
          tilt.add(hull);
          spin.prop = new THREE.Group();
          spin.prop.add(box(0.12, 1.1, 0.10, trimMat, 0, 0, 0));
          spin.prop.add(box(1.1, 0.12, 0.10, trimMat, 0, 0, 0));
          spin.prop.position.set(0, 0, -6.18);
          tilt.add(spin.prop);
          brakeMat = new THREE.MeshStandardMaterial({ color: 0x7a2018, emissive: 0x000000, roughness: 0.4 });
          headMat = sharedHeadMat;
          const groundOffset = groundOffsetFor(group);
          Factory.builtAssets++;
          Factory.assetNames.submarine = (Factory.assetNames.submarine || 0) + 1;
          const subVisual = {
            group: group, tilt: tilt, wheels: wheels, brakeMat: brakeMat,
            headMat: headMat, beams: beams, blob: null, spec: spec, key: key,
            spin: spin, assetModel: 'submarine', groundOffset: groundOffset,
            factoryKey: key, color: color, variant: variant || null
          };
          assignVehicleCollision(subVisual, group, spec);
          return subVisual;
        }
      }

      const assetName = chooseAssetVehicle(key, colorOverride, variant);
      if (assetName && CC.AssetLoader && CC.AssetLoader.available) {
        const av = CC.AssetLoader.buildVehicle(assetName, color, spec);
        if (av) {
          tilt.add(av.group);
          av.wheels.forEach(function (w) {
            wheels.push(addWheel(tilt, w.x, w.y, w.z, spec.wheelRadius, spec.wheelRadius * 0.72));
          });
          brakeMat = av.brakeMat;
          headMat = av.headMat;
          const beamY = Math.max(0.75, spec.wheelRadius + 0.45);
          if (CC.EnvironmentManager) {
            [-1, 1].forEach(function (s) {
              const beam = CC.EnvironmentManager.createHeadlightBeam(
                s * av.width * 0.32, beamY, av.frontZ - 0.05);
              tilt.add(beam);
              beams.push(beam);
            });
          }
          const groundOffset = groundOffsetFor(group);
          const blobY = Math.max(0.025, -groundOffset + 0.035);
          const blob = (CC.EnvironmentManager && !spec.flying)
            ? CC.EnvironmentManager.attachBlobShadow(
              group, spec.radius * 2.35, blobY, spec.radius * 3.1)
            : null;
          // Ground asset vehicles are fully static apart from their wheels,
          // so bake parts into one mesh per material. Aircraft/boats keep
          // their separate parts (rotors/props may live inside the model).
          if (!spec.flying && !spec.fpv && !spec.water) {
            const exclude = new Set();
            wheels.forEach(function (w) { if (w) exclude.add(w); });
            mergeStaticCharacter(tilt, exclude);
          }
          Factory.builtAssets++;
          Factory.assetNames[assetName] = (Factory.assetNames[assetName] || 0) + 1;
          const visual = {
            group: group, tilt: tilt, wheels: wheels, brakeMat: brakeMat,
            headMat: headMat, beams: beams, blob: blob, spec: spec, key: key,
            spin: spin, assetModel: assetName, sirenMats: av.sirenMats,
            groundOffset: groundOffset, factoryKey: key, color: color,
            variant: variant || null
          };
          applySketchfabVehicleVisual(visual, key, color, variant);
          attachDriverDoor(visual);
          assignVehicleCollision(visual, group, spec);
          return visual;
        }
      }

      brakeMat = new THREE.MeshStandardMaterial({ color: 0x7a2018, emissive: 0x000000, roughness: 0.4 });
      // Headlight glow depends only on the global night level (see
      // EnvironmentManager.updateVehicleLights), so every procedural vehicle
      // can share one material instead of allocating ~130 duplicates.
      headMat = sharedHeadMat;

      function lights(w, y, z) {
        for (const s of [-1, 1]) {
          const rear = box(0.28, 0.2, 0.09, brakeMat, s * w * 0.32, y, -z);
          tilt.add(rear);
          const front = box(0.26, 0.2, 0.09, headMat, s * w * 0.32, y, z);
          tilt.add(front);
          if (CC.EnvironmentManager) {
            const beam = CC.EnvironmentManager.createHeadlightBeam(s * w * 0.32, y, z);
            tilt.add(beam);
            beams.push(beam);
          }
        }
      }

      if (key === 'motorcycle') {
        tilt.add(box(0.28, 0.28, 1.7, darkMat, 0, 0.72, 0));
        const tank = new THREE.Mesh(new THREE.SphereGeometry(0.46, 8, 6), bodyMat);
        tank.scale.set(0.9, 0.7, 1.35);
        tank.position.set(0, 0.98, 0.2); tank.castShadow = true;
        tilt.add(tank);
        tilt.add(box(0.5, 0.12, 0.65, tyreMat, 0, 1.12, -0.35));
        tilt.add(box(0.9, 0.08, 0.08, chromeMat, 0, 1.28, 0.62));
        tilt.add(box(0.12, 0.42, 0.12, darkMat, 0, 1.05, 0.72));
        tilt.add(box(0.72, 0.06, 0.06, chromeMat, 0, 0.28, 1.05));
        wheels.push(addWheel(tilt, 0, 0.38, 0.86, 0.38, 0.18));
        wheels.push(addWheel(tilt, 0, 0.38, -0.86, 0.38, 0.18));
        lights(0.5, 0.95, 0.96);
        tilt.add(mergedBoxes([
          [0.07, 0.07, 0.9, -0.12, 0.85, 1.28, 0.28], [0.07, 0.07, 0.9, 0.12, 0.85, 1.28, 0.28],
          [0.5, 0.22, 0.5, 0, 0.62, 0.1],
          [0.42, 0.16, 0.7, 0, 1.12, -0.45],
          [0.07, 0.5, 0.07, -0.52, 1.45, 0.62], [0.07, 0.5, 0.07, 0.52, 1.45, 0.62],
          [0.07, 0.55, 0.07, -0.55, 1.35, -0.7], [0.07, 0.55, 0.07, 0.55, 1.35, -0.7],
          [0.8, 0.06, 0.1, 0, 0.25, -1.0]
        ], trimMat));
        tilt.add(mergedBoxes([
          [0.06, 0.9, 0.06, -0.14, 0.9, 1.25, 0.28], [0.06, 0.9, 0.06, 0.14, 0.9, 1.25, 0.28],
          [0.05, 0.05, 0.7, -0.4, 1.06, -0.9], [0.05, 0.05, 0.7, 0.4, 1.06, -0.9],
          [0.18, 0.12, 0.12, -0.62, 1.72, 0.62], [0.18, 0.12, 0.12, 0.62, 1.72, 0.62],
          [0.1, 0.1, 0.45, -0.62, 1.78, 0.72], [0.1, 0.1, 0.45, 0.62, 1.78, 0.72],
          [0.35, 0.25, 0.35, 0, 0.98, 1.0]
        ], chromeMat));
      } else if (key === 'atv') {
        tilt.add(box(1.45, 0.55, 2.0, bodyMat, 0, 0.95, 0));
        tilt.add(box(1.2, 0.22, 0.9, tyreMat, 0, 1.32, -0.25));
        tilt.add(box(1.25, 0.16, 0.7, bodyMat, 0, 1.18, 0.72));
        tilt.add(box(1.5, 0.09, 0.09, chromeMat, 0, 1.55, 0.6));
        for (const x of [-0.72, 0.72]) {
          wheels.push(addWheel(tilt, x, 0.55, 0.82, 0.55, 0.42));
          wheels.push(addWheel(tilt, x, 0.55, -0.82, 0.55, 0.42));
          tilt.add(box(0.1, 0.5, 0.1, chromeMat, x * 0.9, 1.28, 0.6));
        }
        lights(1.3, 1.05, 1.02);
      } else if (key === 'cart') {
        tilt.add(box(1.45, 0.72, 2.25, bodyMat, 0, 0.82, 0));
        tilt.add(box(1.35, 0.12, 1.1, tyreMat, 0, 1.24, -0.3));
        tilt.add(box(1.35, 0.12, 0.7, tyreMat, 0, 1.24, 0.72));
        for (const x of [-0.68, 0.68]) {
          tilt.add(box(0.09, 0.85, 0.09, chromeMat, x, 1.55, 0.75));
          tilt.add(box(0.09, 0.85, 0.09, chromeMat, x, 1.55, -0.75));
        }
        tilt.add(box(1.65, 0.12, 2.3, darkMat, 0, 2.0, 0));
        const glass = box(1.4, 0.55, 0.06, glassMat, 0, 1.6, 1.02);
        tilt.add(glass);
        for (const x of [-0.76, 0.76]) for (const z of [-0.78, 0.78]) {
          wheels.push(addWheel(tilt, x, 0.34, z, 0.34, 0.22));
        }
        lights(1.2, 0.95, 1.14);
        tilt.add(mergedBoxes([
          [1.3, 0.12, 0.5, 0, 1.16, -0.35], [1.3, 0.12, 0.5, 0, 1.16, 0.72],
          [0.5, 0.16, 0.35, 0, 0.98, 0.2], [1.2, 0.1, 0.4, 0, 0.9, -1.0]
        ], trimMat));
        tilt.add(mergedBoxes([
          [0.07, 0.9, 0.07, -0.75, 1.65, 1.02], [0.07, 0.9, 0.07, 0.75, 1.65, 1.02],
          [1.6, 0.08, 0.08, 0, 2.06, 1.02],
          [0.35, 0.3, 0.1, -0.36, 1.3, 0.28], [0.1, 0.1, 0.45, -0.36, 1.3, 0.5],
          [0.5, 0.2, 0.45, 0, 1.35, -1.0]
        ], chromeMat));
        const cartWheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 5, 12), trimMat);
        cartWheel.position.set(-0.36, 1.35, 0.58); cartWheel.rotation.y = 0.5; tilt.add(cartWheel);
      } else if (key === 'car') {
        tilt.add(box(1.9, 0.62, 4.3, bodyMat, 0, 0.78, 0));
        tilt.add(box(1.68, 0.72, 2.15, darkMat, 0, 1.42, -0.25));
        const wind = box(1.55, 0.62, 0.08, glassMat, 0, 1.48, 0.86);
        wind.rotation.x = -0.3;
        tilt.add(wind);
        const rearGlass = box(1.5, 0.5, 0.08, glassMat, 0, 1.48, -1.32);
        rearGlass.rotation.x = 0.25;
        tilt.add(rearGlass);
        tilt.add(box(1.95, 0.14, 0.22, chromeMat, 0, 0.7, 2.16));
        tilt.add(box(1.95, 0.14, 0.22, chromeMat, 0, 0.7, -2.16));
        for (const x of [-0.96, 0.96]) for (const z of [-1.45, 1.45]) {
          wheels.push(addWheel(tilt, x, 0.42, z, 0.42, 0.3));
        }
        lights(1.7, 0.95, 2.18);
        // Side glass, pillars, seams, arches and lamps.
        tilt.add(mergedBoxes([
          [0.05, 0.46, 0.95, -0.94, 1.5, 0.35], [0.05, 0.46, 0.95, 0.94, 1.5, 0.35],
          [0.05, 0.5, 0.9, -0.94, 1.5, -0.72], [0.05, 0.5, 0.9, 0.94, 1.5, -0.72]
        ], glassMat));
        tilt.add(mergedBoxes([
          [0.07, 0.68, 0.11, -0.94, 1.45, 0.9, -0.3], [0.07, 0.68, 0.11, 0.94, 1.45, 0.9, -0.3],
          [0.07, 0.62, 0.11, -0.94, 1.45, -0.2], [0.07, 0.62, 0.11, 0.94, 1.45, -0.2],
          [0.04, 0.58, 0.05, -0.97, 0.86, -0.28], [0.04, 0.58, 0.05, 0.97, 0.86, -0.28],
          [0.12, 0.16, 1.14, -0.99, 0.79, 1.45], [0.12, 0.16, 1.14, 0.99, 0.79, 1.45],
          [0.12, 0.16, 1.14, -0.99, 0.79, -1.45], [0.12, 0.16, 1.14, 0.99, 0.79, -1.45],
          [1.3, 0.3, 0.08, 0, 0.74, 2.19],
          [1.0, 0.035, 0.05, -0.32, 1.18, 0.91, 0, 0.16],
          [1.0, 0.035, 0.05, 0.32, 1.18, 0.91, 0, -0.16],
          [0.6, 0.16, 0.5, -0.48, 0.95, -0.5], [0.6, 0.16, 0.5, 0.48, 0.95, -0.5],
          [1.5, 0.18, 0.45, 0, 1.0, 0.62]
        ], trimMat));
        tilt.add(mergedBoxes([
          [1.15, 0.045, 0.07, 0, 0.84, 2.24], [1.15, 0.045, 0.07, 0, 0.7, 2.24],
          [1.15, 0.045, 0.07, 0, 0.58, 2.24],
          [0.06, 0.06, 0.85, -0.99, 0.7, 0], [0.06, 0.06, 0.85, 0.99, 0.7, 0],
          [0.24, 0.07, 0.09, -0.98, 0.94, 0.24], [0.24, 0.07, 0.09, 0.98, 0.94, 0.24],
          [0.24, 0.07, 0.09, -0.98, 0.94, -0.72], [0.24, 0.07, 0.09, 0.98, 0.94, -0.72],
          [0.07, 0.07, 0.26, -1.06, 1.36, 0.72], [0.07, 0.07, 0.26, 1.06, 1.36, 0.72],
          [0.26, 0.17, 0.1, -1.16, 1.4, 0.78], [0.26, 0.17, 0.1, 1.16, 1.4, 0.78],
          [0.55, 0.24, 0.04, 0, 0.58, 2.26],
          [0.18, 0.18, 0.35, -0.72, 0.42, -2.25]
        ], chromeMat));
        tilt.add(mergedBoxes([
          [0.16, 0.12, 0.08, -0.68, 0.94, 2.2], [0.16, 0.12, 0.08, 0.68, 0.94, 2.2],
          [0.16, 0.1, 0.08, -0.68, 0.9, -2.2], [0.16, 0.1, 0.08, 0.68, 0.9, -2.2]
        ], amberMat));
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.035, 5, 12), trimMat);
        wheel.position.set(-0.48, 1.16, 0.62); wheel.rotation.y = 0.5; tilt.add(wheel);
      } else if (key === 'truck') {
        // Truck.
        tilt.add(box(2.1, 0.78, 5.3, bodyMat, 0, 1.08, 0));
        tilt.add(box(1.95, 1.05, 1.85, bodyMat, 0, 1.95, 1.5));
        const wind = box(1.75, 0.72, 0.08, glassMat, 0, 2.1, 2.44);
        wind.rotation.x = -0.22;
        tilt.add(wind);
        tilt.add(box(1.85, 0.55, 0.09, glassMat, 0, 2.1, -2.65));
        tilt.add(box(2.15, 0.16, 0.25, chromeMat, 0, 0.95, 2.7));
        for (const x of [-1.04, 1.04]) {
          tilt.add(box(0.12, 0.65, 2.9, darkMat, x, 1.62, -1.15));
          wheels.push(addWheel(tilt, x, 0.55, 1.75, 0.55, 0.36));
          wheels.push(addWheel(tilt, x, 0.55, -1.75, 0.55, 0.36));
        }
        tilt.add(box(1.9, 0.12, 2.9, darkMat, 0, 1.48, -1.15));
        lights(1.85, 1.32, 2.72);
        // Cab glass, bed rails, mirrors, grille and work-truck extras.
        tilt.add(mergedBoxes([
          [0.05, 0.55, 1.1, -1.0, 2.12, 1.5], [0.05, 0.55, 1.1, 1.0, 2.12, 1.5]
        ], glassMat));
        tilt.add(mergedBoxes([
          [0.08, 0.8, 0.12, -1.0, 2.05, 2.42, -0.22], [0.08, 0.8, 0.12, 1.0, 2.05, 2.42, -0.22],
          [0.06, 0.7, 0.06, -1.06, 1.6, -1.15], [0.06, 0.7, 0.06, 1.06, 1.6, -1.15],
          [1.5, 0.28, 0.08, 0, 1.12, 2.73],
          [0.75, 0.16, 0.5, -0.55, 1.62, 1.45], [0.75, 0.16, 0.5, 0.55, 1.62, 1.45],
          [2.1, 0.2, 0.12, 0, 2.1, 0.55]
        ], trimMat));
        tilt.add(mergedBoxes([
          [1.5, 0.05, 0.08, 0, 1.2, 2.78], [1.5, 0.05, 0.08, 0, 1.04, 2.78],
          [0.28, 0.08, 0.1, -1.02, 1.66, 1.65], [0.28, 0.08, 0.1, 1.02, 1.66, 1.65],
          [0.1, 0.1, 0.42, -1.2, 1.78, 1.7], [0.1, 0.1, 0.42, 1.2, 1.78, 1.7],
          [0.42, 0.34, 0.12, -1.32, 1.9, 1.72], [0.42, 0.34, 0.12, 1.32, 1.9, 1.72],
          [2.4, 0.12, 0.14, -1.12, 0.72, 0.4], [2.4, 0.12, 0.14, 1.12, 0.72, 0.4],
          [0.6, 0.26, 0.05, 0, 1.0, 2.78],
          [0.22, 0.22, 0.4, 0.86, 1.85, -2.3]
        ], chromeMat));
        tilt.add(mergedBoxes([
          [0.2, 0.14, 0.08, -0.78, 1.4, 2.76], [0.2, 0.14, 0.08, 0.78, 1.4, 2.76],
          [0.2, 0.12, 0.08, -0.78, 1.3, -2.7], [0.2, 0.12, 0.08, 0.78, 1.3, -2.7],
          [0.18, 0.12, 0.1, -0.6, 2.36, 2.3], [0.18, 0.12, 0.1, 0.6, 2.36, 2.3]
        ], amberMat));
      } else if (key === 'boat') {
        // Small outboard runabout — no wheels, a pointed bow and an open deck.
        const deckMat = paint(0xd9c8a2);
        const trimMat = paint(0x3c7fa5);
        tilt.add(box(2.35, 0.72, 5.0, bodyMat, 0, 0.42, 0));
        const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 1.18, 2.6, 4), bodyMat);
        bow.rotation.x = Math.PI / 2;
        bow.rotation.y = Math.PI / 4;
        bow.position.set(0, 0.42, 3.55);
        bow.castShadow = true; bow.receiveShadow = true;
        tilt.add(bow);
        tilt.add(box(2.05, 0.12, 5.5, deckMat, 0, 0.83, 0.25));
        // Console, windscreen and bench seats.
        tilt.add(box(1.5, 0.5, 0.65, darkMat, 0, 1.2, 0.25));
        const screen = box(1.62, 0.72, 0.07, glassMat, 0, 1.65, 0.62);
        screen.rotation.x = -0.22;
        tilt.add(screen);
        for (const z of [-0.6, -1.55]) tilt.add(box(1.55, 0.2, 0.68, trimMat, 0, 1.02, z));
        // Stern motor and propeller.
        tilt.add(box(1.5, 0.65, 0.22, darkMat, 0, 1.0, -2.6));
        tilt.add(box(0.55, 0.8, 0.55, darkMat, 0, 0.62, -2.95));
        const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.07, 8), chromeMat);
        prop.rotation.x = Math.PI / 2;
        prop.position.set(0, 0.44, -3.3);
        tilt.add(prop);
        // Rails and navigation lights.
        for (const s of [-1, 1]) {
          tilt.add(box(0.07, 0.07, 4.7, chromeMat, s * 1.16, 1.18, 0.3));
          for (const z of [-1.9, 0.1, 2.0]) tilt.add(box(0.07, 0.58, 0.07, chromeMat, s * 1.16, 0.92, z));
        }
        const navMat = new THREE.MeshStandardMaterial({
          color: 0xff5a44, emissive: 0xff3b22, emissiveIntensity: 1.4, flatShading: true
        });
        tilt.add(box(0.14, 0.14, 0.14, navMat, -0.95, 1.06, 2.3));
        tilt.add(box(0.14, 0.14, 0.14, navMat, 0.95, 1.06, 2.3));
      } else if (key === 'jetpack') {
        // GTA-style jetpack: backpack, twin nozzles, straps, and a small pilot silhouette.
        const packMat = paint(0x55616d);
        const nozzleMat = paint(0x2b333b);
        const flameMat = new THREE.MeshBasicMaterial({ color: 0xff7a2d, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
        tilt.add(box(0.72, 0.82, 0.42, packMat, 0, 1.18, -0.12));
        tilt.add(box(0.54, 0.18, 0.28, chromeMat, 0, 1.62, -0.08));
        for (const s of [-1, 1]) {
          tilt.add(box(0.18, 0.72, 0.18, nozzleMat, s * 0.22, 0.72, -0.16));
          const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.22, 8), chromeMat);
          nozzle.position.set(s * 0.22, 0.34, -0.16);
          tilt.add(nozzle);
          const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.55, 7), flameMat.clone());
          flame.rotation.x = Math.PI;
          flame.position.set(s * 0.22, 0.02, -0.16);
          flame.visible = false;
          tilt.add(flame);
          (spin.flames || (spin.flames = [])).push(flame);
        }
        tilt.add(box(0.18, 0.08, 0.42, chromeMat, -0.26, 1.08, 0.12));
        tilt.add(box(0.18, 0.08, 0.42, chromeMat, 0.26, 1.08, 0.12));
        tilt.add(box(0.34, 0.36, 0.28, paint(0x3f6fb8), 0, 1.16, 0.14));
        tilt.add(box(0.26, 0.26, 0.24, paint(0xe6c7a8), 0, 1.52, 0.12));
        tilt.add(box(0.18, 0.34, 0.18, paint(0x2d353d), -0.16, 0.78, 0.08));
        tilt.add(box(0.18, 0.34, 0.18, paint(0x2d353d), 0.16, 0.78, 0.08));
        tilt.add(box(0.14, 0.38, 0.14, paint(0x3f6fb8), -0.34, 1.0, 0.08));
        tilt.add(box(0.14, 0.38, 0.14, paint(0x3f6fb8), 0.34, 1.0, 0.08));
      } else if (key === 'plane') {
        // Parked/player light aircraft: broad wings, tail fin and a spinning prop.
        const accent = paint(0xc75040);
        const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.38, 9.2, 10), bodyMat);
        fuse.rotation.x = Math.PI / 2; fuse.position.y = 0.25; fuse.castShadow = true;
        tilt.add(fuse);
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.4, 10), accent);
        nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.25, 5.25); tilt.add(nose);
        tilt.add(box(13.4, 0.22, 1.9, bodyMat, 0, 0.08, 0.5));
        tilt.add(box(4.8, 0.18, 1.3, bodyMat, 0, 0.12, -4.0));
        tilt.add(box(0.18, 2.0, 1.45, accent, 0, 1.12, -4.25));
        const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.72, 10, 7), glassMat);
        canopy.scale.set(0.85, 0.62, 1.6); canopy.position.set(0, 0.85, 1.45); tilt.add(canopy);
        for (const s of [-1, 1]) {
          tilt.add(box(0.16, 0.7, 0.45, accent, s * 6.3, 0.12, 0.5));
          const wheel = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), tyreMat);
          wheel.position.set(s * 1.5, -0.3, 1.1); tilt.add(wheel);
        }
        const tailWheel = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), tyreMat);
        tailWheel.position.set(0, -0.2, -4.6); tilt.add(tailWheel);
        spin.prop = new THREE.Group();
        spin.prop.add(box(0.16, 3.1, 0.1, trimMat, 0, 0, 0));
        spin.prop.add(box(3.1, 0.16, 0.1, trimMat, 0, 0, 0));
        spin.prop.position.set(0, 0.25, 6.05); tilt.add(spin.prop);
      } else if (key === 'helicopter' && CC.AssetLoader && CC.AssetLoader.models &&
                 CC.AssetLoader.models.apache &&
                 typeof CC.AssetLoader.buildModel === 'function') {
        // Westland WAH-64D Apache AH Mk.1 baked from the supplied Sketchfab
        // model. Its rotor meshes carry their own hub pivots, so the stock
        // spin.rotor / spin.tailRotor animation hooks drive them directly.
        const apache = CC.AssetLoader.buildModel('apache', { scale: 1 });
        apache.position.y = -1.4;
        tilt.add(apache);
        const rotors = apache.userData.rotors || {};
        spin.rotor = rotors.main || null;
        spin.tailRotor = rotors.tail || null;
      } else if (key === 'helicopter') {
        const body = new THREE.Mesh(new THREE.SphereGeometry(1.25, 12, 8), bodyMat);
        body.scale.set(1.05, 0.86, 1.9); body.position.y = 0.3; body.castShadow = true;
        tilt.add(body);
        const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 8), glassMat);
        bubble.scale.set(0.9, 0.8, 1.15); bubble.position.set(0, 0.5, 1.55); tilt.add(bubble);
        tilt.add(box(0.44, 0.44, 5.0, bodyMat, 0, 0.45, -3.0));
        tilt.add(box(0.14, 1.5, 0.85, bodyMat, 0, 1.1, -5.1));
        for (const s of [-1, 1]) {
          tilt.add(box(0.14, 0.14, 4.2, chromeMat, s * 1.05, -1.15, 0));
          for (const z of [-1.2, 1.2]) tilt.add(box(0.12, 0.95, 0.12, chromeMat, s * 1.05, -0.7, z));
        }
        spin.rotor = new THREE.Group();
        spin.rotor.add(box(10.5, 0.12, 0.32, trimMat, 0, 0, 0));
        spin.rotor.add(box(0.32, 0.12, 10.5, trimMat, 0, 0, 0));
        spin.rotor.position.y = 1.75; tilt.add(spin.rotor);
        spin.tailRotor = new THREE.Group();
        spin.tailRotor.add(box(0.1, 1.9, 0.12, trimMat, 0, 0, 0));
        spin.tailRotor.add(box(0.1, 0.12, 1.9, trimMat, 0, 0, 0));
        spin.tailRotor.position.set(0.3, 1.1, -5.15); tilt.add(spin.tailRotor);
      } else if (key === 'fpv' && CC.AssetLoader && CC.AssetLoader.models.strike_drone) {
        const strikeDrone = buildStrikeDroneModel();
        if (strikeDrone) {
          tilt.add(strikeDrone);
          spin.rotors = [];
          group.userData.assetModel = 'strike_drone';
        }
      } else if (key === 'fpv') {
        // Procedural fallback used only when the supplied strike drone is absent.
        const accent = paint(0xff6b3d);
        const shell = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.24, 1.05), bodyMat);
        shell.castShadow = true; tilt.add(shell);
        const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), glassMat);
        canopy.scale.set(1, 0.7, 1.35); canopy.position.set(0, 0.2, 0.34); tilt.add(canopy);
        tilt.add(box(0.18, 0.12, 0.32, accent, 0, 0.02, 0.72));
        spin.rotors = [];
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const arm = box(0.11, 0.1, 1.35, trimMat, sx * 0.475, 0, sz * 0.475);
          arm.rotation.y = Math.atan2(sx, sz);
          tilt.add(arm);
          const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 8), bodyMat);
          pod.position.set(sx * 0.95, 0.06, sz * 0.95); tilt.add(pod);
          const rotor = new THREE.Group();
          rotor.add(box(0.9, 0.035, 0.075, trimMat, 0, 0.14, 0));
          rotor.add(box(0.075, 0.035, 0.9, trimMat, 0, 0.14, 0));
          rotor.position.set(sx * 0.95, 0.06, sz * 0.95);
          tilt.add(rotor);
          spin.rotors.push(rotor);
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5),
            new THREE.MeshStandardMaterial({
              color: sz > 0 ? 0x7dffb2 : 0xff4d5e,
              emissive: sz > 0 ? 0x35ff8a : 0xff2038,
              emissiveIntensity: 1.8
            }));
          lamp.position.set(sx * 0.95, 0.06, sz * 1.22); tilt.add(lamp);
        }
      }

      const groundOffset = groundOffsetFor(group);
      const blobY = Math.max(0.025, -groundOffset + 0.035);
      const blob = (CC.EnvironmentManager && !spec.flying && key !== 'boat')
        ? CC.EnvironmentManager.attachBlobShadow(
          group, spec.radius * 2.35, blobY, spec.radius * 3.1)
        : null;
      // Bake the static bodywork into one mesh per material (like characters):
      // traffic cars drop from ~20 draws to a handful. Wheels and every
      // `spin` part (props, rotors, jetpack flames) keep their own pivots.
      {
        const exclude = new Set();
        wheels.forEach(function (w) { if (w) exclude.add(w); });
        Object.keys(spin).forEach(function (k) {
          const v = spin[k];
          const list = Array.isArray(v) ? v : [v];
          list.forEach(function (o) {
            if (o && o.traverse) o.traverse(function (d) { exclude.add(d); });
          });
        });
        mergeStaticCharacter(tilt, exclude);
      }
      const visual = { group, tilt, wheels, brakeMat, headMat, beams, blob, spec, key, spin, groundOffset,
        factoryKey: key, color: color, variant: variant || null };
      applySketchfabVehicleVisual(visual, key, color, variant);
      attachDriverDoor(visual);
      // Store a consistent collision footprint in metres (visible body size)
      // for vehicle-vs-vehicle contact and spawn overlap checks.
      assignVehicleCollision(visual, group, spec);
      return visual;
    }
  });

  /* ---------- player vehicle ---------- */

  /**
   * Represents a drivable or controllable vehicle in the game world.
   * Handles physics simulation, damage, visual updates, and interactions.
   * Supports ground vehicles (car, truck, motorcycle), flying vehicles (plane, helicopter, boat),
   * and special units like the jetpack and FpvDrone.
   */
  class Vehicle {
    /**
     * Creates a new vehicle instance.
     * @param {string} key - Vehicle type key matching a specification in CC.vehicleSpecs.
     * @param {THREE.Scene} scene - The Three.js scene to add the vehicle's mesh to.
     */
    constructor(key, scene) {
      this.key = key;
      this.spec = CC.vehicleSpecs[key];
      this.isWaterVehicle = !!this.spec.water;
      this.maxFuel = this.spec.maxFuel != null ? Number(this.spec.maxFuel)
        : (this.isWaterVehicle ? 100 : 0);
      this.fuel = this.spec.fuel != null ? Number(this.spec.fuel) : this.maxFuel;
      this.visual = Factory.build(key);
      this.assetModel = this.visual.assetModel || null;
      this.groundOffset = this.visual.groundOffset || 0;
      this.group = this.visual.group;
      this.tilt = this.visual.tilt;
      this.wheels = this.visual.wheels;
      this.brakeMat = this.visual.brakeMat;
      this.spin = this.visual.spin || {};
      this.subDepth = 0;
      scene.add(this.group);

      this.pos = new THREE.Vector3();
      this.heading = 0;
      this.speed = 0;
      this.latVel = 0;
      this.vy = 0;
      this.airborne = false;
      this.steerSmoothed = 0;
      this.bob = 0;
      this.dustTimer = 0;
      this.lastSafe = new THREE.Vector3();
      this.needReset = false;
      this.crashFlash = 0;
      this.damage = 0;
      this.damageStage = 0;
      // A few impacts only dent the car; later ones smoke, burn and blow.
      this.crashCount = 0;
      this.crashCooldown = 0;
      this.fuse = 0;
      this.exploded = false;
      this.damageFx = buildDamageFx(this.group);
      this.exhaustTimer = Math.random() * 0.2;
      this.heavySmoker = false;
      this.setVisible(false);
    }

    /**
     * Sets the visibility of the vehicle's visual mesh.
     * @param {boolean} v - Whether the vehicle should be visible.
     */
    setVisible(v) { this.group.visible = v; }

    _setDoorAmount(door, amount) {
      if (!door || !door.pivot) return;
      const a = U.clamp(Number(amount) || 0, 0, 1);
      door.amount = a;
      door.pivot.visible = a > 0.015;
      door.pivot.rotation.y = a * door.openAngle;
      if (door.opening) door.opening.visible = a > 0.06;
    }

    setDriverDoor(amount) {
      this._setDoorAmount(this.visual && this.visual.door, amount);
    }

    setPassengerDoor(amount) {
      this._setDoorAmount(this.visual && this.visual.passengerDoor, amount);
    }

    /**
     * Rebuilds the body visual with another factory spec (used when the player
     * steals a roadside car: the stolen color/model should carry over to the
     * drivable vehicle). Passing null restores this key's default visual.
     * @param {Object|null} appearance - { key, color, variant }
     */
    applyStolenAppearance(appearance) {
      const wantKey = (appearance && appearance.key) || this.key;
      const wantColor = appearance && appearance.color != null ? appearance.color : undefined;
      const wantVariant = appearance && appearance.variant ? appearance.variant : undefined;
      const sig = wantKey + '|' + (wantColor == null ? '' : (Number(wantColor) >>> 0)) + '|' + (wantVariant || '');
      if (!appearance && this._appearanceSig == null) return;
      if (this._appearanceSig === sig) return;
      let nextVisual;
      try {
        nextVisual = appearance
          ? Factory.build(wantKey, wantColor, wantVariant)
          : Factory.build(this.key);
      } catch (err) {
        return;
      }
      if (!nextVisual || !nextVisual.group) return;
      const oldGroup = this.group;
      const oldVisual = this.visual;
      const parent = oldGroup && oldGroup.parent;
      if (oldGroup) {
        nextVisual.group.visible = oldGroup.visible;
        nextVisual.group.position.copy(oldGroup.position);
        nextVisual.group.rotation.copy(oldGroup.rotation);
      }
      if (this.damageFx && this.damageFx.group) {
        if (this.damageFx.group.parent) this.damageFx.group.parent.remove(this.damageFx.group);
        nextVisual.group.add(this.damageFx.group);
      }
      if (oldVisual && oldVisual.modelAdapter) {
        try { oldVisual.modelAdapter.detach(false); } catch (e) {}
        oldVisual.modelAdapter = null;
      }
      if (CC.EnvironmentManager && CC.EnvironmentManager.detachVehicleFx) {
        CC.EnvironmentManager.detachVehicleFx(oldGroup);
      }
      if (parent) {
        parent.remove(oldGroup);
        parent.add(nextVisual.group);
      } else if (CC.Game && CC.Game.scene) {
        CC.Game.scene.add(nextVisual.group);
      }
      this.visual = nextVisual;
      this.assetModel = nextVisual.assetModel || null;
      this.groundOffset = nextVisual.groundOffset || 0;
      this.group = nextVisual.group;
      this.tilt = nextVisual.tilt;
      this.wheels = nextVisual.wheels;
      this.brakeMat = nextVisual.brakeMat;
      this.setDriverDoor(0);
      this.setPassengerDoor(0);
      if (CC.PSXDetailPass && CC.PSXDetailPass.replaceVehicleVisual) {
        CC.PSXDetailPass.replaceVehicleVisual(oldVisual, nextVisual, this.key);
      }
      this._appearanceSig = appearance ? sig : null;
    }

    /**
     * Resets all damage-related state to clean values.
     * Hides the damage effect group and clears damage, crash count, fuse, and exploded state.
     */
    clearDamage() {
      this.damage = 0;
      this.damageStage = 0;
      this.crashCount = 0;
      this.crashCooldown = 0;
      this.fuse = 0;
      this.exploded = false;
      this.damageFx.smoke.forEach(function (m) { m.material.opacity = 0; });
      this.damageFx.flames.forEach(function (m) { m.material.opacity = 0; });
      this.damageFx.group.visible = false;
    }

    /**
     * Registers a collision impact and updates damage state.
     * Vehicles accumulate crash count; at threshold, engine fire begins with a fuse timer.
     * @param {number} impact - Impact severity value (higher = harder collision).
     */
    registerCrash(impact) {
      if (this.exploded || this.spec.water || this.crashCooldown > 0) return;
      const amount = U.clamp((impact - 8) / 45, 0.04, 0.18);
      this.damage = U.clamp(this.damage + amount, 0, 1);
      this.crashCount++;
      this.crashCooldown = 0.7;
      // The first couple of knocks only hurt performance. Eight knocks — or a
      // pile of very hard hits — light the engine and start the short fuse.
      if ((this.crashCount >= 8 || this.damage >= 1) && this.fuse <= 0) {
        this.fuse = 6;
        this.damageStage = 3;
        if (CC.Game && CC.Game.showMessage) {
          CC.Game.showMessage('Engine fire — get out before it blows!', 3.4);
        }
      }
    }

    /**
     * Detonates the vehicle's engine fire, destroying it visually.
     * Spawns particle effects, plays explosion audio, and triggers game over if active.
     * @param {Object} [world] - World object containing particle system for effects.
     */
    explode(world) {
      if (this.exploded) return;
      this.exploded = true;
      if (world && world.particles) {
        world.particles.spawn(this.pos.x, this.pos.y + 1.1, this.pos.z, 34, 0xff8a24, 1.8);
        world.particles.spawn(this.pos.x, this.pos.y + 1.5, this.pos.z, 22, 0x3c3e3e, 1.3);
        world.particles.spawn(this.pos.x, this.pos.y + 0.8, this.pos.z, 14, 0xffefc2, 1.1);
      }
      if (CC.Audio && CC.Audio.explosion) CC.Audio.explosion();
      const active = CC.Game && CC.Game.vehicles && CC.Game.vehicles[CC.Game.activeKey] === this;
      this.setVisible(false);
      if (active && CC.Game && CC.Game.wasted) CC.Game.wasted('crash fire explosion');
    }

    /**
     * Updates the vehicle's damage state over time.
     * Manages damage progression from dents to smoke to fire, and triggers the fuse timer
     * when damage thresholds are reached.
     * @param {number} dt - Time delta in seconds since last update.
     * @param {Object} [world] - World object for spawning damage particles.
     * @param {number} time - Global game time for animation cycles.
     */
    updateDamage(dt, world, time) {
      if (this.exploded) return;
      this.crashCooldown = Math.max(0, this.crashCooldown - dt);
      const smoking = this.crashCount >= 3 || this.damage >= 0.4;
      const burning = this.crashCount >= 5 || this.damage >= 0.7;
      const stage = this.fuse > 0 ? 3 : burning ? 2 : smoking ? 1 : 0;
      if (stage > this.damageStage && CC.Game && CC.Game.showMessage) {
        if (stage === 1) CC.Game.showMessage('Smoke pouring from the engine — find a repair soon', 2.6);
        else if (stage === 2) CC.Game.showMessage('Engine fire! Bail out now', 2.6);
      }
      const prevStage = this.damageStage;
      this.damageStage = stage;
      if (this.fuse > 0) {
        this.fuse -= dt;
        if (this.fuse <= 0) { this.explode(world); return; }
      }
      // Undamaged cars are the norm. Their smoke/flame meshes are already at
      // zero opacity, so skip sixteen transform and material writes per frame.
      if (stage === 0) {
        if (prevStage > 0) {
          this.damageFx.smoke.forEach(function (m) { m.material.opacity = 0; });
          this.damageFx.flames.forEach(function (m) { m.material.opacity = 0; });
          this.damageFx.group.visible = false;
        }
        return;
      }
      this.damageFx.group.visible = true;
      const smokeAmt = this.fuse > 0 ? 1 : burning ? 0.95
        : U.clamp(0.45 + (this.damage - 0.4) * 1.4, 0.45, 0.85);
      const fireAmt = (stage >= 2 || this.fuse > 0)
        ? U.clamp(0.7 + (this.damage - 0.7) * 1.2, 0.55, 1) : 0;
      const showSmoke = smokeAmt > 0;
      this.damageFx.smoke.forEach(function (m) {
        const d = m.userData;
        const rise = (time * 0.5 + d.phase) % 2;
        m.visible = showSmoke;
        if (!showSmoke) return;
        m.position.set(d.bx + Math.sin(time * 1.4 + d.phase) * 0.25,
          1.05 + rise * 1.6, d.bz + Math.cos(time * 1.1 + d.phase) * 0.2);
        m.scale.setScalar(d.base * (0.4 + rise * 0.5));
        m.material.opacity = smokeAmt * Math.max(0, 0.2 - rise * 0.085);
      });
      const showFlames = fireAmt > 0;
      this.damageFx.flames.forEach(function (m) {
        const d = m.userData;
        const flick = 0.55 + 0.45 * Math.sin(time * 12 + d.phase);
        m.visible = showFlames;
        if (!showFlames) return;
        m.scale.set(d.base, d.base * (0.7 + flick * 0.7), d.base);
        m.material.opacity = fireAmt * (0.45 + flick * 0.45);
      });
      // Occasional damaged vehicles belch extra smoke.
      if (world && world.particles && stage > 0 && this.heavySmoker &&
          !(CC.PSXDetailPass && CC.PSXDetailPass.pureStaticMode)) {
        this.exhaustTimer -= dt;
        if (this.exhaustTimer <= 0) {
          this.exhaustTimer = 0.38 + Math.random() * 0.25;
          const f = this.forward();
          world.particles.spawn(
            this.pos.x - f.x * this.spec.length * 0.55,
            this.pos.y + 0.5, this.pos.z - f.z * this.spec.length * 0.55,
            1, stage >= 2 ? 0x3a3d3f : 0x7a7f82, 0.35
          );
        }
      }
    }

    /**
     * Sets the vehicle's position, orientation, and velocity.
     * Positions the vehicle at the appropriate height based on terrain or water surface.
     * @param {number} x - X coordinate position.
     * @param {number} z - Z coordinate position.
     * @param {number} [heading=0] - Vehicle heading in radians (0 = positive Z direction).
     * @param {number} [speed=0] - Initial speed value.
     */
    setPose(x, z, heading, speed, baseY) {
      const surface = CC.surfaceAt ? CC.surfaceAt(x, z) : 'paved';
      const surfaceY = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(x, z, { surface: surface, mode: 'vehicle', y: baseY })
        : CC.heightAt(x, z);
      const y = this.spec.water
        ? (CC.RetroWater ? CC.RetroWater.waterYFor(x, z, 0, -0.08) : C.SEA_LEVEL - 0.08)
        : surfaceY + this.groundOffset;
      this.pos.set(x, y, z);
      this.heading = heading || 0;
      this.speed = speed || 0;
      this.latVel = 0; this.vy = 0; this.airborne = false;
      if (this.spec.submarine) this.subDepth = 0;
      this.lastSafe.copy(this.pos);
      this.syncMesh(0);
    }

    /**
     * Gets the forward direction vector based on the vehicle's heading.
     * @returns {Object} Forward direction with x and z components.
     */
    forward() {
      const f = this._fwd || (this._fwd = { x: 0, z: 0 });
      f.x = Math.sin(this.heading); f.z = Math.cos(this.heading);
      return f;
    }

    /**
     * Resets the vehicle to a safe spawn location.
     * For water vehicles, finds the nearest spawn (marina or river).
     * For land vehicles, finds the nearest road or defaults to world origin.
     * @param {Object} [world] - World object for spawning particles.
     */
    reset(world) {
      this.clearDamage();
      if (this.spec.water) {
        const marina = CC.marinaSpawn || { x: -318, z: 103, heading: -Math.PI / 2 };
        const river = CC.riverBoatSpawn || { x: -275, z: 278, heading: Math.PI / 2 };
        const riverD = U.distance2D(this.pos.x, this.pos.z, river.x, river.z);
        const marinaD = U.distance2D(this.pos.x, this.pos.z, marina.x, marina.z);
        const spawn = riverD < marinaD ? river : marina;
        this.setPose(spawn.x, spawn.z, spawn.heading, 0);
        if (world && world.particles) {
          world.particles.spawn(spawn.x, CC.RetroWater ? CC.RetroWater.waterYFor(spawn.x, spawn.z, (CC.Game && CC.Game.time) || 0, 0.3) : C.SEA_LEVEL + 0.3, spawn.z, 14, C.COLORS.foam, 0.9);
        }
        this.crashFlash = 0.5;
        return;
      }
      const nr = CC.nearestRoad(this.pos.x, this.pos.z, 'paved') || CC.nearestRoad(this.pos.x, this.pos.z);
      if (nr) {
        const x = nr.x + nr.dx * 0, z = nr.z + nr.dz * 0;
        this.setPose(x, z, Math.atan2(nr.dx, nr.dz), 0);
      } else {
        this.setPose(0, 0, 0, 0);
      }
      if (world && world.particles) {
        world.particles.spawn(this.pos.x, this.pos.y, this.pos.z, 18, 0xf2e2bd, 1.2);
      }
      this.crashFlash = 0.8;
    }

    /**
     * Main update loop for vehicle physics and animation.
     * Handles input processing, physics simulation, collision detection,
     * water interactions, and damage updates.
     * @param {number} dt - Time delta in seconds since last update.
     * @param {Object} input - Input state object with throttle, steer, boost, handbrake properties.
     * @param {Object} [world] - World object for collision data and particle effects.
     * @param {number} time - Global game time for animations.
     * @returns {string|null} Current surface type (e.g., 'sand', 'water'), or null if exploded.
     */
    update(dt, input, world, time) {
      const spec = this.spec;
      const boat = !!spec.water;
      this._solidDampCd = Math.max(0, (this._solidDampCd || 0) - dt);
      const surface = boat ? 'water' : CC.surfaceAt(this.pos.x, this.pos.z);
      this.inWater = boat;
      let offFactor = 1;
      if (!boat) {
        if (surface === 'sand') offFactor = spec.sandFactor;
        else if (surface === 'grass') offFactor = spec.grassFactor;
        else if (surface === 'marsh') offFactor = Math.min(1, spec.grassFactor * 0.75);
        else if (surface === 'water') offFactor = 0;
        else if (surface === 'boardwalk') offFactor = Math.min(1, spec.grassFactor + 0.1);
      }

      const boost = !!input.boost;
      const pace = CC.pace ? CC.pace.vehicle : 1;
      const maxSpeed = spec.maxSpeed * pace * offFactor * (boost ? spec.boost : 1);
      const accel = spec.accel * pace * offFactor * (boost ? 1.55 : 1);
      const brakeForce = spec.brake * pace * offFactor;

      if (input.throttle > 0) this.speed += accel * dt;
      else if (input.throttle < 0) {
        if (this.speed > 0.5) this.speed -= brakeForce * dt;
        else this.speed -= accel * 0.75 * dt;
      } else {
        this.speed -= this.speed * Math.min(1, 0.9 * dt);
      }
      // Air/rolling drag.
      this.speed -= this.speed * Math.abs(this.speed) * 0.0016 * dt;
      // Reverse still reads as a lower gear, but close enough to forward that
      // backing down the map no longer looks half speed.
      this.speed = U.clamp(this.speed, -maxSpeed * 0.72, maxSpeed);

      const speedAbs = Math.abs(this.speed);
      const speedFactor = U.clamp(speedAbs / 7, 0, 1);
      // A small steering boost keeps the same turning feel now that everyone
      // covers more ground, without making the bikes twitchy at low speed.
      const turnPace = 1 + (pace - 1) * 0.45;
      const steerRate = spec.turn * turnPace * speedFactor * (this.speed < -0.2 ? -1 : 1);
      this.steerSmoothed = U.damp(this.steerSmoothed, input.steer, 9, dt);
      this.heading += this.steerSmoothed * steerRate * dt * (input.handbrake ? 1.18 : 1);

      // Lateral slip / drift model.
      const grip = input.handbrake ? spec.driftGrip : spec.grip;
      this.latVel -= this.latVel * Math.min(1, grip * dt);
      if (input.handbrake && speedAbs > 5) {
        this.latVel += this.steerSmoothed * this.speed * 0.85 * dt;
      }
      this.latVel = U.clamp(this.latVel, -14, 14);

      const fwd = this.forward();
      const right = this._right || (this._right = { x: 0, z: 0 });
      right.x = Math.cos(this.heading); right.z = -Math.sin(this.heading);
      const prevX = this.pos.x, prevZ = this.pos.z, prevY = this.pos.y;
      this.pos.x += (fwd.x * this.speed + right.x * this.latVel) * dt;
      this.pos.z += (fwd.z * this.speed + right.z * this.latVel) * dt;

      // Water is impassable for wheeled vehicles. Refuse any step that would
      // take a car off dry land (ramps and bridges are still drivable), so it
      // cannot creep or coast across the sea even at high speed. Boats and
      // pedestrians handle water separately below.
      if (!boat) {
        const nextSurface = CC.surfaceAt(this.pos.x, this.pos.z);
        const nextBridge = CC.coast.onBridge && CC.coast.onBridge(this.pos.x, this.pos.z, 1);
        if (nextSurface === 'water' && !nextBridge) {
          this.pos.x = prevX;
          this.pos.z = prevZ;
          this.speed = 0;
          this.latVel = 0;
        }
      }

      if (boat) {
        // Solid world layer: moored vessels, docks, buildings, bridges and
        // shore structures. Sub-stepped so fast boats cannot tunnel through.
        if (CC.Solid) {
          const col = this.visual && this.visual.collision;
          const hw = col ? col.halfWidth : (spec.radius || 1.5) * 0.7;
          const hl = col ? col.halfLength : (spec.radius || 2.2);
          const hgt = col ? col.height : 3.2;
          const solidHit = CC.Solid.resolveBox(
            this.pos, this.heading, hw, hl, -0.5, Math.max(2.4, hgt - 0.3),
            'water', { x: prevX, y: prevY, z: prevZ }, dt
          );
          if (solidHit && !(this._solidDampCd > 0)) {
            this._solidDampCd = 0.3;
            this.speed *= 0.25;
            this.latVel *= 0.3;
          }
        } else {
          // Legacy moored-boat hull collider fallback when the solid layer is absent.
          const marinaDock = CC.Details && CC.Details.marinaDock;
          const hulls = marinaDock && marinaDock.userData && marinaDock.userData.boatColliders;
          if (hulls && hulls.length) {
            const pad = 1.0;
            for (let hi = 0; hi < hulls.length; hi++) {
              const hb = hulls[hi];
              if (!hb || hb.isEmpty || hb.isEmpty()) continue;
              if (this.pos.x > hb.min.x - pad && this.pos.x < hb.max.x + pad &&
                  this.pos.z > hb.min.z - pad && this.pos.z < hb.max.z + pad) {
                this.pos.x = prevX; this.pos.z = prevZ;
                this.speed *= -0.25;
                this.latVel *= -0.3;
                break;
              }
            }
          }
        }
        // Boats stay on the waterline and bounce off the shore instead of
        // falling through the terrain or being teleported by the land safety net.
        // Keep a few metres of depth under the hull so boats cannot beach
        // themselves on the sand at the waterline.
        const inWater = CC.coast.isWater(this.pos.x, this.pos.z) &&
          CC.coast.distanceToWater(this.pos.x, this.pos.z) < -8 &&
          C.inOuterBounds(this.pos.x, this.pos.z, 3);
        if (!inWater) {
          this.pos.x = prevX; this.pos.z = prevZ;
          this.speed *= -0.25;
          this.latVel *= -0.3;
          if (world && world.particles) world.particles.spawn(
            this.pos.x, CC.RetroWater ? CC.RetroWater.waterYFor(this.pos.x, this.pos.z, time, 0.4) : C.SEA_LEVEL + 0.4,
            this.pos.z, 8, C.COLORS.foam, 0.8);
        } else {
          this.lastSafe.copy(this.pos);
        }
        if (spec.submarine) this.applySubmarineBallast(dt, time, input);
        else this.applyWaterBuoyancy(dt, time, true);
        this.airborne = false;
      } else {
        // Ground vehicles only stop at the far outer boundary of the expanded
        // ocean, not at the old pre-expansion mid-map rectangle.
        const PW = C.OUTER_BOUNDS || C.WORLD, edge = 2;
        this.pos.x = U.clamp(this.pos.x, PW.minX + edge, PW.maxX - edge);
        this.pos.z = U.clamp(this.pos.z, PW.minZ + edge, PW.maxZ - edge);
        // Four-wheel planting through the unified surface resolver (terrain,
        // road ribbons, bridges, underpass/tunnel, docks and paved pads).
        const wb = Math.max(1.6, (spec.length || 4.6) * 0.64);
        const track = Math.max(0.9, (spec.width || 1.8) * 0.8);
        const hAt = (x, z) => {
          if (CC.getSurfaceHeight) {
            return CC.getSurfaceHeight(x, z, {
              y: this.pos.y, heading: this.heading, surface: surface
            });
          }
          const t = CC.tunnelGroundAt && CC.tunnelGroundAt(x, z, this.pos.y);
          if (t != null) return t;
          const analytic = CC.underpassVehicleHeightAt
            ? CC.underpassVehicleHeightAt(x, z, this.heading, 0)
            : CC.heightAt(x, z);
          if (CC.roadMeshGround && (surface === 'paved' || surface === 'gravel' || surface === 'dirt')) {
            return CC.roadMeshGround(x, z, analytic, surface);
          }
          if (CC.meshAwareGround && !(CC.inUnderpassZone && CC.inUnderpassZone(x, z))) {
            return CC.meshAwareGround(x, z, analytic);
          }
          return analytic;
        };
        const fx2 = fwd.x * wb * 0.5, fz2 = fwd.z * wb * 0.5;
        const rx2 = right.x * track * 0.5, rz2 = right.z * track * 0.5;
        const hFL = hAt(this.pos.x + fx2 - rx2, this.pos.z + fz2 - rz2);
        const hFR = hAt(this.pos.x + fx2 + rx2, this.pos.z + fz2 + rz2);
        const hRL = hAt(this.pos.x - fx2 - rx2, this.pos.z - fz2 - rz2);
        const hRR = hAt(this.pos.x - fx2 + rx2, this.pos.z - fz2 + rz2);
        let groundY;
        if (surface === 'water') {
          groundY = hAt(this.pos.x, this.pos.z) + this.groundOffset;
        } else {
          groundY = (hFL + hFR + hRL + hRR) * 0.25 + this.groundOffset;
        }
        if (this.pos.y <= groundY + 0.06) {
          if (this.airborne && this.vy < -6 && world && world.particles) {
            world.particles.spawn(this.pos.x, groundY, this.pos.z, 8, 0xe8d4a2, 0.7);
          }
          this.pos.y = groundY;
          this.vy = 0;
          this.airborne = false;
        } else {
          this.vy -= C.GRAVITY * dt;
          this.pos.y += this.vy * dt;
          this.airborne = true;
        }

        // Cresting a dune at speed launches the vehicle a little.
        if (!this.airborne && speedAbs > 10 && surface !== 'paved') {
          const ahead = CC.heightAt(this.pos.x + fwd.x * 2.5, this.pos.z + fwd.z * 2.5);
          const here = CC.heightAt(this.pos.x, this.pos.z);
          if (here - ahead > 0.55) { this.vy = (here - ahead) * 2.6; this.airborne = true; }
        }

        // Pitch/roll targets from the wheel samples (damped in syncMesh;
        // airborne resets them to zero).
        if (!this.airborne) {
          this._terrainPitch = U.clamp(-Math.atan2((hFL + hFR) * 0.5 - (hRL + hRR) * 0.5, wb), -0.45, 0.45);
          this._terrainRoll = U.clamp(Math.atan2((hFR + hRR) * 0.5 - (hFL + hRL) * 0.5, track), -0.45, 0.45);
        } else {
          this._terrainPitch = 0;
          this._terrainRoll = 0;
        }

        this._prevX = prevX; this._prevZ = prevZ;
        this.handleCollisions(world, speedAbs, surface);
        if (this.needReset) { this.reset(world); this.needReset = false; }

        if (surface === 'paved' || surface === 'gravel' || surface === 'dirt') this.lastSafe.copy(this.pos);
        const bridge = CC.coast.onBridge && CC.coast.onBridge(this.pos.x, this.pos.z, 1);
        const waterDepth = bridge ? 1 : CC.coast.distanceToWater(this.pos.x, this.pos.z);
        if (!bridge && surface === 'water') {
          // Let the car wallow in the shared wave field briefly before the
          // deep-water safety net recovers it, so entering a river reads as a
          // splash and sink rather than an instant teleport.
          this.waterTime = (this.waterTime || 0) + dt;
          this.applyWaterBuoyancy(dt, time, false);
        } else {
          this.waterTime = 0;
          if (this._buoyAng) { this._buoyAng.x *= 0.9; this._buoyAng.z *= 0.9; }
        }
        if (!bridge && waterDepth < -14 && this.waterTime > 1.1) {
          this.pos.copy(this.lastSafe);
          this.speed *= 0.2;
          this.waterTime = 0;
          if (this._buoyAng) { this._buoyAng.x = 0; this._buoyAng.z = 0; }
          if (world && world.particles) world.particles.spawn(this.pos.x, this.pos.y + 0.5, this.pos.z, 16, 0xeaf7f5, 1.1);
        }
      }

      // Dust / spray.
      this.dustTimer -= dt;
      if (this.dustTimer <= 0 && speedAbs > 4 && world && world.particles &&
          !(CC.PSXDetailPass && CC.PSXDetailPass.pureStaticMode)) {
        if (boat) {
          const back = this._back || (this._back = { x: 0, z: 0 });
          back.x = -fwd.x * 3.0; back.z = -fwd.z * 3.0;
          const sx = this.pos.x + back.x, sz = this.pos.z + back.z;
          world.particles.spawn(
            sx, CC.RetroWater ? CC.RetroWater.waterYFor(sx, sz, time, 0.15) : C.SEA_LEVEL + 0.15,
            sz, 4, C.COLORS.foam, 0.55 + speedAbs * 0.02
          );
          this.dustTimer = 0.05;
        } else {
          const rough = surface === 'sand' || surface === 'grass' || surface === 'gravel' || surface === 'dirt';
          const sliding = input.handbrake && speedAbs > 9;
          if (rough || sliding) {
            const back = this._back || (this._back = { x: 0, z: 0 });
            back.x = -fwd.x * spec.wheelRadius * 2.2;
            back.z = -fwd.z * spec.wheelRadius * 2.2;
            const color = surface === 'gravel' ? 0xb9a98b : C.COLORS.sand;
            world.particles.spawn(
              this.pos.x + back.x, this.pos.y + Math.max(0.12, spec.wheelRadius * 0.45), this.pos.z + back.z,
              sliding ? 4 : 3, color, rough ? 0.8 + speedAbs * 0.018 : 0.7
            );
            this.dustTimer = 0.045;
          }
        }
      }

      this.updateDamage(dt, world, time);
      if (this.exploded) return surface;
      this.syncMesh(dt, input, speedAbs, surface);
      return surface;
    }

    /**
     * Handles collision detection and response with world obstacles and destructibles.
     * Slides along scenery surfaces to prevent clipping through buildings, rocks, signs, trees.
     * Knock-down effects on destructible props and speed reduction on impact.
     * @param {Object} [world] - World object containing destructibles array and particle system.
     * @param {number} impact - Impact severity value affecting crash registration.
     * @param {string} surface - Current surface type for collision response tuning.
     */
    handleCollisions(world, impact, surface) {
      if (!world) return;
      const r = this.spec.radius;
      const oldX = this._prevX != null ? this._prevX : this.pos.x;
      const oldZ = this._prevZ != null ? this._prevZ : this.pos.z;
      // Smash through wooden/chain-link fence panels first; solid scenery
      // (trees, buildings, rocks, signs) stays impassable below.
      if (CC.FenceSystem && CC.FenceSystem.smashBetween) {
        const smashed = CC.FenceSystem.smashBetween(oldX, oldZ, this.pos.x, this.pos.z, r, this);
        if (smashed) {
          this.speed *= this.spec.bulldoze ? 0.92 : 0.84;
          this.latVel *= 0.7;
          if (world.particles && impact > 3) {
            world.particles.spawn(this.pos.x, this.pos.y + 0.45, this.pos.z, 5, 0xcbb897, 0.6);
          }
        }
      }
      // Cars never pass through scenery, even in the woods; slide along the
      // surface so they steer around buildings, rocks, signs and trees.
      const slide = CC.resolveObstacleSlide && CC.resolveObstacleSlide(
        this.pos, oldX, oldZ, r, { allowWoods: false, padding: 0 }
      );
      if (slide) {
        const loss = this.key === 'motorcycle' ? 0.28 : 0.5;
        this.speed *= loss;
        this.latVel *= 0.3;
        const mx = this.pos.x - oldX, mz = this.pos.z - oldZ;
        if (Math.hypot(mx, mz) > 0.05) {
          this.heading = U.angleLerp(this.heading, Math.atan2(mx, mz), 0.28);
        }
        if (this.key === 'motorcycle' && impact > 21) this.needReset = true;
        if (impact > 8) this.registerCrash(impact);
        if (world.particles && impact > 8) {
          world.particles.spawn(this.pos.x - slide.nx * 0.5, this.pos.y + 0.2,
            this.pos.z - slide.nz * 0.5, 6, 0xd8c9a5, 0.8);
        }
      }

      const props = world.destructibles;
      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        if (!p.alive) continue;
        const dx = this.pos.x - p.x, dz = this.pos.z - p.z;
        const minD = p.r + r;
        if (dx * dx + dz * dz >= minD * minD) continue;
        const d = Math.hypot(dx, dz) || 0.001;
        world.knockDown(p, -dx / d, -dz / d, U.clamp(impact / 14, 0.4, 1.4));
        if (impact > 14) this.registerCrash(impact);
        if (this.spec.bulldoze) this.speed *= 0.94;
        else if (this.key === 'motorcycle') this.speed *= 0.6;
        else this.speed *= 0.78;
      }
    }

    /** Controlled ballast for the smuggling submarine (Space dive / Shift climb). */
    applySubmarineBallast(dt, time, input) {
      const spec = this.spec;
      const descend = (input.dive || input.handbrake) ? 1 : 0;
      const ascend = input.climb ? 1 : 0;
      const command = descend - ascend;
      this.subDepth = U.clamp(this.subDepth + command * 3.2 * dt, 0, spec.maxDepth || 10);
      const waterY = CC.RetroWater ? CC.RetroWater.waterYFor(this.pos.x, this.pos.z, time, 0.25) : C.SEA_LEVEL + 0.25;
      const seabed = CC.groundHeightAt ? CC.groundHeightAt(this.pos.x, this.pos.z) : -12;
      const targetY = Math.max(seabed + 1.2, waterY - this.subDepth);
      this.vy += ((targetY - this.pos.y) * 7.0 - this.vy * 4.0) * dt;
      this.pos.y += this.vy * dt;
      this.inWater = true;
      this.tilt.rotation.x = U.damp(this.tilt.rotation.x, command * 0.10, 4, dt);
      this.subBubbleTimer = (this.subBubbleTimer || 0) - dt;
      if (this.subDepth > 0.45 && this.subBubbleTimer <= 0 && CC.World && CC.World.particles) {
        const f = this.forward();
        CC.World.particles.spawn(this.pos.x - f.x * 4.8, this.pos.y + 0.45, this.pos.z - f.z * 4.8,
          2, 0xdff2ff, 0.32, { spread: 0.15, rise: 1.4, vxz: 0.12, life: 1.1, baseVy: 0.02 });
        this.subBubbleTimer = 0.16;
      }
    }

    /**
     * Applies water buoyancy physics to the vehicle.
     * Uses 4-point pontoon simulation for boats; vehicles use lower buoyancy factor
     * so they wallow and sink before the deep-water safety reset pulls them back.
     * @param {number} dt - Time delta in seconds.
     * @param {number} time - Global game time for wave animations.
     * @param {boolean} [boat] - True if this is a water vehicle (boat).
     */

    applyWaterBuoyancy(dt, time, boat) {
      if (!CC.RetroWater) {
        this.pos.y = C.SEA_LEVEL + 0.25 + Math.sin(time * 2.1 + this.pos.x * 0.08) * 0.09;
        this.vy = 0;
        this.inWater = true;
        return;
      }
      const spec = this.spec;
      const fwd = this.forward();
      const right = this._right || (this._right = { x: 0, z: 0 });
      right.x = Math.cos(this.heading); right.z = -Math.sin(this.heading);
      const storm = CC.StormSystem && CC.StormSystem.ready ? CC.StormSystem : null;
      const sf = storm ? U.clamp(storm.intensity, 0, 1) : 0;

      // Wind drift and crosswind pressure. The hull keeps its heading but the
      // sea pushes it sideways, especially in a squall.
      if (boat && storm && sf > 0.01) {
        const cross = storm.windDirX * right.x + storm.windDirZ * right.z;
        const along = storm.windDirX * fwd.x + storm.windDirZ * fwd.z;
        this.latVel += cross * sf * (0.40 + storm.gust * 0.85) * dt;
        this.latVel = U.clamp(this.latVel, -14, 14);
        this.speed += along * sf * (0.22 + storm.gust * 0.35) * dt;
      }

      const vel = this._buoyVel || (this._buoyVel = { x: 0, y: 0, z: 0 });
      vel.x = fwd.x * this.speed + right.x * this.latVel;
      vel.y = this.vy || 0;
      vel.z = fwd.z * this.speed + right.z * this.latVel;
      const ang = this._buoyAng || (this._buoyAng = { x: 0, y: 0, z: 0 });
      // Reuse the vehicle's existing tilt group so pitch/roll show up directly.
      const body = this._buoyBody || (this._buoyBody = {
        position: this.pos, rotation: this.tilt.rotation
      });
      const st = this._buoyState || (this._buoyState = {});
      st.velocity = vel; st.angularVelocity = ang; st.yaw = this.heading;
      // Wider pontoons for the player boat so storm swells read as pitch and
      // roll instead of a single bobbing point.
      st.halfLength = boat ? Math.max(2.4, (spec.radius || 2.1) * 1.38)
        : Math.max(1.6, (spec.radius || 1) * 1.6);
      st.halfWidth = boat ? Math.max(1.0, (spec.radius || 2.1) * 0.58)
        : Math.max(0.8, (spec.radius || 1) * 0.8);
      // The boat's visual origin sits at its waterline; letting the pontoon
      // solver pivot around that origin keeps the hull skimming the surface
      // instead of settling ~0.4 m low and burying the model.
      st.centerOffsetY = boat ? 0.0 : (spec.wheelRadius || 0.45);
      st.buoyancyFactor = boat ? 2.6 : 0.62;
      st.stiffness = boat ? 40 : 12;
      st.gravity = C.GRAVITY;
      st.maxDepth = boat ? 0.8 : 2.2;
      st.verticalDamping = boat ? 5.5 : 2.6;
      st.forwardDrag = boat ? 0.45 : 2.6;
      st.lateralDrag = boat ? 1.9 : 3.2;
      st.pitchStiffness = boat ? 10 + sf * 2.5 : 5;
      st.rollStiffness = boat ? 10 + sf * 3.5 : 5;
      st.angularDamping = boat ? Math.max(3.0, 4.5 - sf * 1.5) : 4.5;
      const result = CC.RetroWater.applyBuoyancy(body, st, time, dt);
      this.vy = vel.y;
      this.speed = vel.x * fwd.x + vel.z * fwd.z;
      this.latVel = vel.x * right.x + vel.z * right.z;
      this.inWater = true;

      // Bow spray on a crest slam, plus a steady wind-blown plume in storms.
      if (boat && CC.World && CC.World.particles &&
          !(CC.PSXDetailPass && CC.PSXDetailPass.pureStaticMode)) {
        this._bowSprayTimer = (this._bowSprayTimer || 0) - dt;
        const slam = result ? result.slam || 0 : 0;
        const wantSlam = slam > 1.6;
        const wantPlume = sf > 0.42 && Math.abs(this.speed) > 3.5;
        if (this._bowSprayTimer <= 0 && (wantSlam || wantPlume)) {
          this._bowSprayTimer = wantSlam ? 0.09 : 0.16;
          const bx = this.pos.x + fwd.x * (st.halfLength + 0.4);
          const bz = this.pos.z + fwd.z * (st.halfLength + 0.4);
          const by = this.pos.y + 0.22;
          const windPush = storm ? storm.windSpeed * 0.035 : 0;
          const opts = this._bowSprayOpts || (this._bowSprayOpts = {});
          opts.spread = 0.9 + sf * 0.8;
          opts.rise = wantSlam ? 2.2 : 1.0;
          opts.vy = wantSlam ? 2.6 : 1.0;
          opts.vxz = 1.1 + sf * 1.8;
          opts.life = wantSlam ? 0.85 : 0.55;
          opts.vx = fwd.x * 1.8 + (storm ? storm.windDirX * windPush : 0);
          opts.vz = fwd.z * 1.8 + (storm ? storm.windDirZ * windPush : 0);
          const count = wantSlam ? 3 + Math.round(sf * 4) : 1 + Math.round(sf * 2);
          CC.World.particles.spawn(bx, by, bz, count, 0xdff2ff, 0.55 + sf * 0.85, opts);
        }
      }
    }

    /**
     * Synchronizes the vehicle's 3D mesh with its current physics state.
     * Updates position, heading, tilt (lean/pitch), wheel rotations, brake lights, and exhaust particles.
     * @param {number} dt - Time delta in seconds.
     * @param {Object} [input] - Current input state for brake light and pitch effects.
     * @param {number} speedAbs - Absolute speed value for wheel spin animation.
     * @param {string} surface - Current surface type for bounce and lean calculations.
     */
    syncMesh(dt, input, speedAbs, surface) {
      const spec = this.spec;
      this.bob += dt * (7 + (speedAbs || 0) * 0.5);
      const bounce = this.airborne ? 0 : Math.sin(this.bob) * 0.055 * spec.suspension * U.clamp((speedAbs || 0) / 12, 0, 1) *
        (surface === 'sand' || surface === 'grass' ? 2.2 : 1);
      this.group.position.set(this.pos.x, this.pos.y + bounce, this.pos.z);
      this.group.rotation.y = this.heading;
      if (!this.inWater) {
        // Terrain alignment from the four wheel samples (damped, zero while
        // airborne) blends with steering lean and throttle squat.
        this._terrPitch = U.damp(this._terrPitch || 0, this._terrainPitch || 0, 8, dt);
        this._terrRoll = U.damp(this._terrRoll || 0, this._terrainRoll || 0, 8, dt);
        const leanTarget = -(this.steerSmoothed || 0) * spec.lean * U.clamp((speedAbs || 0) / 16, 0, 1) + this._terrRoll;
        this.tilt.rotation.z = U.damp(this.tilt.rotation.z, leanTarget, 8, dt);
        const pitch = (input && input.throttle < 0 ? 0.04 : input && input.throttle > 0 ? -0.025 : 0) + this._terrPitch;
        this.tilt.rotation.x = U.damp(this.tilt.rotation.x, pitch, 6, dt);
      }
      const spin = ((speedAbs || 0) / spec.wheelRadius) * dt;
      for (let i = 0; i < this.wheels.length; i++) this.wheels[i].rotation.y += spin;
      const braking = (input && input.throttle < 0) || (input && input.handbrake);
      const night = CC.Weather ? U.clamp(CC.Weather.night || 0, 0, 1) : 0;
      if (CC.EnvironmentManager) {
        CC.EnvironmentManager.updateVehicleLights(this.visual || this, braking, night);
      } else {
        this.brakeMat.emissive.setHex(braking ? 0xff2a14 : 0x000000);
        this.brakeMat.emissiveIntensity = braking ? 1.6 : 0;
      }
      if (this.crashFlash > 0) this.crashFlash = Math.max(0, this.crashFlash - dt);
      if (this.spec.submarine && this.spin.prop) {
        this.spin.prop.rotation.z += dt * (12 + speedAbs * 1.2);
      }
      this.emitExhaust(dt, speedAbs, input);
    }

    /**
     * Spawns exhaust particle effects from the vehicle's tailpipe.
     * Called when the vehicle is exploding or has a heavy smoker state.
     * @param {number} dt - Time delta in seconds.
     * @param {number} speedAbs - Absolute speed for particle velocity.
     * @param {Object} [input] - Input state for throttle detection.
     */
    emitExhaust(dt, speedAbs, input) {
      const world = CC.World;
      if (CC.PSXDetailPass && CC.PSXDetailPass.pureStaticMode) return;
      if (!world || !world.particles || this.exploded || this.spec.water) return;
      this.exhaustTimer -= dt;
      const heavy = !!this.heavySmoker;
      const interval = heavy ? 0.42 : 0.85;
      if (this.exhaustTimer > 0) return;
      this.exhaustTimer = interval;
      const f = this.forward();
      const right = { x: Math.cos(this.heading), z: -Math.sin(this.heading) };
      const moving = Math.abs(this.speed || 0) > 0.5;
      const throttle = (input && input.throttle > 0) ? 1.15 : 1;
      const count = 1;
      const strength = (heavy ? 0.05 : 0.02) * throttle;
      const color = heavy ? 0x9ea3a7 : 0xb6babe;
      // Tailpipe: rear center-low, slightly offset to avoid spawning inside bumper.
      const bx = this.pos.x - f.x * (this.spec.length * 0.52) + right.x * (this.spec.width * 0.18);
      const by = this.pos.y + Math.max(0.32, this.spec.wheelRadius * 1.15);
      const bz = this.pos.z - f.z * (this.spec.length * 0.52) + right.z * (this.spec.width * 0.18);
      const backVel = -0.45 - Math.min(1.2, Math.abs(this.speed || 0) * 0.04);
      const opts = this._exhaustOpts || (this._exhaustOpts = {});
      opts.spread = 0.06; opts.rise = 0.1; opts.vy = 0.22; opts.vxz = 0.1;
      opts.life = heavy ? 0.42 : 0.26; opts.vx = f.x * backVel; opts.vz = f.z * backVel; opts.baseVy = 0.02;
      world.particles.spawn(bx, by, bz, count, color, strength, opts);
      if (heavy && moving && Math.random() < 0.1) {
        world.particles.spawn(bx - f.x * 0.05, by + 0.02, bz - f.z * 0.05, 1, 0x9a9fa3, strength * 0.55, opts);
      }
    }
  }

  CC.Vehicle = Vehicle;

  /**
   * Aircraft vehicle class supporting planes, helicopters, and jetpacks.
   * Same public API as Vehicle, with altitude controlled by boost/handbrake.
   * Planes need airspeed to stay up; helicopters can hover in place.
   */
  class FlyingVehicle {
    /**
     * Creates a new flying vehicle instance.
     * @param {string} key - Vehicle type key matching a specification in CC.vehicleSpecs.
     * @param {THREE.Scene} scene - The Three.js scene to add the vehicle's mesh to.
     */
    constructor(key, scene) {
      this.key = key;
      this.spec = CC.vehicleSpecs[key];
      this.isAircraft = true;
      this.visual = Factory.build(key);
      this.group = this.visual.group;
      this.tilt = this.visual.tilt;
      this.spin = this.visual.spin || {};
      scene.add(this.group);
      this.pos = new THREE.Vector3();
      this.heading = 0;
      this.speed = 0;
      this.vy = 0;
      this.vx = 0;
      this.vz = 0;
      this.pitchSmoothed = 0;
      this.rollSmoothed = 0;
      this.steerSmoothed = 0;
      this.spawnIndex = key === 'plane' ? 0 : 0;
      this.needReset = false;
      this.dustTimer = 0;
      this.exhaustTimer = Math.random() * 0.2;
      this.heavySmoker = false;
      if (key === 'plane') this.setupPlaneVisual();
      this.setVisible(false);
    }

    /**
     * Replaces the old procedural prop plane with the baked low-poly jet that
     * the player actually boarded. The default plane is the Me-163 Komet.
     */
    setupPlaneVisual() {
      const tilt = this.tilt;
      while (tilt.children.length) tilt.remove(tilt.children[0]);
      if (this.visual) { this.visual.spin = {}; this.visual.beams = []; }
      this.spin = {};
      this._planeModelHolder = new THREE.Group();
      this._planeModelHolder.name = 'PlayerPlaneModel';
      tilt.add(this._planeModelHolder);
      this._planeModels = {};
      this._planeModel = null;
      this._planeModelKey = null;
      this.setPlaneModel('me163_komet');
    }

    setPlaneModel(assetKey) {
      if (this.key !== 'plane' || !this._planeModelHolder) return false;
      const loader = CC.AssetLoader;
      if (!assetKey || !loader || !loader.models || !loader.models[assetKey]) return false;
      if (this._planeModelKey === assetKey && this._planeModel) return true;
      if (this._planeModel) this._planeModel.visible = false;
      let model = this._planeModels[assetKey];
      if (!model) {
        model = loader.buildModel(assetKey, { scale: 1 });
        if (!model) return false;
        // Airport spawn models sit at ground + 0.03; the flying vehicle origin
        // uses spawn altitude 1.3, so shift the baked model down to match.
        model.position.y -= 1.3;
        model.traverse(function (o) {
          o.userData = o.userData || {};
          o.userData.dynamic = true;
        });
        this._planeModels[assetKey] = model;
      }
      if (model.parent !== this._planeModelHolder) this._planeModelHolder.add(model);
      model.visible = true;
      this._planeModel = model;
      this._planeModelKey = assetKey;
      this.assetModel = assetKey;
      return true;
    }

    /**
     * Sets the visibility of the vehicle's visual mesh.
     * @param {boolean} v - Whether the vehicle should be visible.
     */
    setVisible(v) { this.group.visible = v; }

    /**
     * Sets the vehicle's position, orientation, speed, and altitude.
     * @param {number} x - X coordinate position.
     * @param {number} z - Z coordinate position.
     * @param {number} [heading=0] - Vehicle heading in radians.
     * @param {number} [speed=0] - Velocity magnitude.
     * @param {number} [altitude] - Target altitude above ground.
     */
    setPose(x, z, heading, speed, altitude) {
      const alt = altitude == null ? (this.spec.defaultAltitude || 3) : altitude;
      const surface = CC.surfaceAt ? CC.surfaceAt(x, z) : 'grass';
      const ground = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(x, z, { surface: surface, mode: 'vehicle' })
        : CC.heightAt(x, z);
      this.pos.set(x, ground + alt, z);
      this.heading = heading || 0;
      this.speed = speed || 0;
      this.vy = 0;
      this.vx = 0;
      this.vz = 0;
      this.pitchSmoothed = 0;
      this.rollSmoothed = 0;
      this.steerSmoothed = 0;
      this.tilt.rotation.set(0, 0, 0);
      this.syncMesh(0, 0, 0);
    }

    /**
     * Gets the forward direction vector based on the vehicle's heading.
     * @returns {Object} Forward direction with x and z components.
     */
    forward() {
      const f = this._fwd || (this._fwd = { x: 0, z: 0 });
      f.x = Math.sin(this.heading); f.z = Math.cos(this.heading);
      return f;
    }

    /**
     * Resets the aircraft to its spawn position.
     * Uses CC.aircraftSpawn to find the appropriate spawn point for this vehicle type.
     * @param {Object} [world] - World object for spawning particles.
     */
    reset(world) {
      const spawn = CC.aircraftSpawn ? CC.aircraftSpawn(this.key, this.spawnIndex) : null;
      if (spawn) this.setPose(spawn.x, spawn.z, spawn.heading, 0, spawn.altitude);
      if (world && world.particles) {
        world.particles.spawn(this.pos.x, this.pos.y, this.pos.z, 14, C.COLORS.foam, 1.2);
      }
    }

    /**
     * Main update loop for aircraft physics and animation.
     * Handles helicopter collective control, plane airspeed, jetpack thrust, and position wrapping.
     * @param {number} dt - Time delta in seconds.
     * @param {Object} input - Input state for pitch, roll, yaw, throttle.
     * @param {Object} [world] - World object for floor collision and particles.
     * @param {number} time - Global game time.
     * @returns {string} Always returns 'air' to indicate airborne status.
     */
    update(dt, input, world, time) {
      const spec = this.spec;
      const heli = !!spec.hover;
      this._solidDampCd = Math.max(0, (this._solidDampCd || 0) - dt);
      const prevPos = this._solidPrev || (this._solidPrev = { x: 0, y: 0, z: 0 });
      prevPos.x = this.pos.x; prevPos.y = this.pos.y; prevPos.z = this.pos.z;
      const pitchIn = U.clamp(input.pitch != null ? input.pitch :
        (input.fpvPitch || 0), -1, 1);
      const rollIn = U.clamp(input.roll != null ? input.roll :
        (input.fpvRoll != null ? input.fpvRoll : (input.steer || 0)), -1, 1);
      const yawIn = U.clamp(input.yaw != null ? input.yaw :
        (input.fpvYaw || 0), -1, 1);
      const boost = !!input.boost;
      const rawLift = input.lift != null ? input.lift :
        ((input.climb || boost) ? 1 : 0) -
        ((input.descend || input.handbrake || input.dive) ? 1 : 0);
      const liftIn = U.clamp(rawLift, -1, 1);

      if (heli) {
        // Mode 2 helicopter: right stick tilts the rotor, left stick yaws and
        // sets collective. Neutral collective holds the current altitude.
        this.pitchSmoothed = U.damp(this.pitchSmoothed, pitchIn * 0.52, 4.5, dt);
        this.rollSmoothed = U.damp(this.rollSmoothed, rollIn * 0.66, 5.5, dt);
        this.heading += yawIn * spec.turn * dt;
        this.steerSmoothed = this.rollSmoothed;
        const f = this.forward();
        const rx = Math.cos(this.heading), rz = -Math.sin(this.heading);
        const targetVx = (f.x * this.pitchSmoothed + rx * this.rollSmoothed * 0.72) * spec.maxSpeed;
        const targetVz = (f.z * this.pitchSmoothed + rz * this.rollSmoothed * 0.72) * spec.maxSpeed;
        this.vx = U.damp(this.vx, targetVx, 3.2, dt);
        this.vz = U.damp(this.vz, targetVz, 3.2, dt);
        this.speed = Math.hypot(this.vx, this.vz);
        this.pos.x += this.vx * dt;
        this.pos.z += this.vz * dt;
        this.vy = U.damp(this.vy, liftIn * spec.climb, 5, dt);
        this.pos.y += this.vy * dt;
      } else {
        // Planes use left stick Y for airspeed. Right-stick pitch flies the
        // nose up/down, roll banks the wings and left-stick X adds rudder yaw.
        const maxSpeed = spec.maxSpeed * (boost ? 1.18 : 1);
        if (input.throttle > 0) this.speed += spec.accel * dt;
        else if (input.throttle < 0) {
          this.speed -= (this.speed > 0.5 ? spec.brake : spec.accel * 0.45) * dt;
        } else this.speed -= this.speed * Math.min(1, 0.35 * dt);
        this.speed -= this.speed * Math.abs(this.speed) * 0.0009 * dt;
        this.speed = U.clamp(this.speed, -maxSpeed * 0.22, maxSpeed);

        this.pitchSmoothed = U.damp(this.pitchSmoothed, pitchIn, 4.5, dt);
        this.steerSmoothed = U.damp(this.steerSmoothed, rollIn, 6, dt);
        this.rollSmoothed = this.steerSmoothed;
        const authority = U.clamp(Math.abs(this.speed) / 16, 0.15, 1);
        this.heading += (yawIn * 0.7 + rollIn * authority * 0.55) * spec.turn * dt;

        const f = this.forward();
        this.vx = f.x * this.speed;
        this.vz = f.z * this.speed;
        this.pos.x += this.vx * dt;
        this.pos.z += this.vz * dt;

        const air = U.clamp(Math.abs(this.speed) / 12, 0, 1);
        const levelLift = air * 1.2 - (1 - air) * 3.6;
        const targetVy = -this.pitchSmoothed * spec.climb * (0.35 + 0.65 * air) + levelLift;
        this.vy = U.damp(this.vy, targetVy, 2.8, dt);
        this.pos.y += this.vy * dt;
      }

      // Storm wind pushes aircraft off track and buffets them vertically.
      const storm = CC.StormSystem && CC.StormSystem.ready ? CC.StormSystem : null;
      if (storm) {
        const sf = U.clamp(storm.intensity, 0, 1);
        if (sf > 0.02) {
          const push = (0.02 + sf * 0.055) * storm.windSpeed;
          this.pos.x += storm.windDirX * push * dt;
          this.pos.z += storm.windDirZ * push * dt;
          const buffet = Math.sin(time * 1.35 + this.pos.x * 0.011 + this.pos.z * 0.017);
          this.vy += buffet * sf * 1.8 * dt;
          this.pos.y += buffet * sf * 0.22 * dt;
        }
      }

      const tunF = CC.tunnelGroundAt && CC.tunnelGroundAt(this.pos.x, this.pos.z, this.pos.y);
      const floorSurf = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(this.pos.x, this.pos.z, { y: this.pos.y, mode: 'aircraft' })
        : (tunF != null ? tunF : CC.heightAt(this.pos.x, this.pos.z));
      const floor = floorSurf + spec.minAltitude;
      if (this.pos.y < floor) {
        this.pos.y = floor;
        this.vy = Math.max(0, this.vy);
        this.speed *= 0.94;
        this.dustTimer -= dt;
        if (this.dustTimer <= 0 && world && world.particles && Math.abs(this.speed) > 6 &&
            !(CC.PSXDetailPass && CC.PSXDetailPass.pureStaticMode)) {
          world.particles.spawn(this.pos.x, floor, this.pos.z, 5, 0xe8d4a2, 0.8);
          this.dustTimer = 0.35;
        }
      }
      const ceiling = spec.ceiling || (heli ? 620 : 700);
      if (this.pos.y > ceiling) {
        this.pos.y = ceiling;
        this.vy = Math.min(0, this.vy);
      }

      // Solid collision against buildings, trees, fences, bridges and moored
      // vessels. Sub-stepping prevents fast jets clipping through thin props.
      if (CC.Solid) {
        const col = this.visual && this.visual.collision;
        const hw = col ? col.halfWidth : (spec.radius || 4) * 0.7;
        const hl = col ? col.halfLength : (spec.radius || 4) * 0.9;
        const hgt = col ? col.height : (spec.radius || 4) * 1.5;
        const yMin = spec.jetpack ? -0.4 : (heli ? -1.1 : -1.4);
        const yMax = spec.jetpack ? Math.max(1.2, hgt)
          : (heli ? Math.max(3.2, hgt - 1.1) : Math.max(2.8, hgt - 1.4));
        const solidHit = CC.Solid.resolveBox(
          this.pos, this.heading, hw, hl, yMin, yMax, 'air', prevPos, dt
        );
        if (solidHit && !(this._solidDampCd > 0)) {
          this._solidDampCd = 0.3;
          if (heli || spec.jetpack) {
            this.vx *= 0.3; this.vz *= 0.3;
          } else {
            this.speed *= 0.5;
          }
          if (this.vy > 0) this.vy *= 0.4;
        }
      }

      const W = C.OUTER_BOUNDS || C.WORLD, m = 40;
      if (this.pos.x > W.maxX + m) this.pos.x = W.minX - m;
      if (this.pos.x < W.minX - m) this.pos.x = W.maxX + m;
      if (this.pos.z > W.maxZ + m) this.pos.z = W.minZ - m;
      if (this.pos.z < W.minZ - m) this.pos.z = W.maxZ + m;

      this.syncMesh(dt, liftIn, Math.abs(this.speed));
      return 'air';
    }

    /**
     * Spawns exhaust particle effects from the aircraft's tailpipe or jetpack nozzles.
     * Disabled for jetpack vehicles which handle their flames in syncMesh.
     * @param {number} dt - Time delta in seconds.
     * @param {number} speed - Current speed value.
     */
    emitExhaust(dt, speed) {
      const world = CC.World;
      if (CC.PSXDetailPass && CC.PSXDetailPass.pureStaticMode) return;
      if (!world || !world.particles || this.spec.jetpack) return;
      this.exhaustTimer -= dt;
      const heavy = !!this.heavySmoker;
      const interval = heavy ? 0.36 : 0.72;
      if (this.exhaustTimer > 0) return;
      this.exhaustTimer = interval;
      const f = this.forward();
      const moving = Math.abs(speed || this.speed || 0) > 0.5;
      const count = 1;
      const strength = heavy ? 0.08 : 0.035;
      const color = heavy ? 0x9ea3a7 : 0xb6babe;
      const bx = this.pos.x - f.x * (this.spec.length || 6) * 0.45;
      const by = this.pos.y + (this.spec.hover ? 0.1 : 0.35);
      const bz = this.pos.z - f.z * (this.spec.length || 6) * 0.45;
      const opts = this._exhaustOpts || (this._exhaustOpts = {});
      opts.spread = 0.12; opts.rise = 0.14; opts.vy = 0.35; opts.vxz = 0.18;
      opts.life = heavy ? 0.5 : 0.32; opts.vx = -f.x * 1.2; opts.vz = -f.z * 1.2; opts.baseVy = 0.02;
      world.particles.spawn(bx, by, bz, count, color, strength, opts);
      if (heavy && moving && Math.random() < 0.15) world.particles.spawn(bx - f.x * 0.12, by + 0.04, bz - f.z * 0.12, 1, 0x9a9fa3, strength * 0.6, opts);
    }

    /**
     * Synchronizes the aircraft's 3D mesh with its current physics state.
     * Updates position, heading, tilt (bank/pitch), and propeller/rotor rotations.
     * Handles jetpack flames, helicopter lean, and plane banking appropriately.
     * @param {number} dt - Time delta in seconds.
     * @param {number} climb - Climb input value (-1 to 1).
     * @param {number} speed - Current speed value.
     */
    syncMesh(dt, climb, speed) {
      this.group.position.copy(this.pos);
      this.group.rotation.y = this.heading;
      if (this.spec.jetpack) {
        this.tilt.rotation.z = U.damp(this.tilt.rotation.z, -this.rollSmoothed * 0.28, 7, dt);
        this.tilt.rotation.x = U.damp(this.tilt.rotation.x, this.pitchSmoothed * 0.22, 7, dt);
        const flameOn = Math.abs(climb || 0) > 0.05 || Math.abs(speed) > 0.5 || Math.abs(this.vy || 0) > 0.2;
        // Keep the flame flicker on simulation time so pause and slow motion
        // affect it like everything else.
        this.flamePhase = (this.flamePhase || 0) + (dt || 0) * 20;
        const flames = this.spin.flames || [];
        for (let i = 0; i < flames.length; i++) {
          const f = flames[i];
          f.visible = flameOn;
          if (flameOn) {
            const s = 0.75 + Math.sin(this.flamePhase + i * 1.7) * 0.2 + Math.abs(climb || 0) * 0.25;
            f.scale.set(1, s, 1);
            f.material.opacity = 0.55 + Math.random() * 0.3;
          }
        }
      } else if (this.spec.hover) {
        // Positive roll/pitch move right/forward, so the model must lean that
        // way too: a right bank is a negative Z rotation and a forward pitch
        // is a positive X rotation for a nose pointing along +Z.
        this.tilt.rotation.z = U.damp(this.tilt.rotation.z, -this.rollSmoothed * 0.55, 6, dt);
        this.tilt.rotation.x = U.damp(this.tilt.rotation.x, this.pitchSmoothed * 0.38, 6, dt);
      } else {
        this.tilt.rotation.z = U.damp(this.tilt.rotation.z,
          -(this.steerSmoothed || 0) * 0.48, 6, dt);
        this.tilt.rotation.x = U.damp(this.tilt.rotation.x,
          (this.pitchSmoothed || 0) * 0.18 - 0.02, 5, dt);
      }
      const rotorBoost = 1 + Math.abs(climb || 0) * 0.08;
      if (this.spin.prop) this.spin.prop.rotation.z += dt * (20 + speed * 0.8) * rotorBoost;
      if (this.spin.rotor) this.spin.rotor.rotation.y += dt * (24 + speed * 0.35) * rotorBoost;
      if (this.spin.tailRotor) this.spin.tailRotor.rotation.x += dt * (30 + speed * 0.4) * rotorBoost;
      this.emitExhaust(dt, speed);
    }
  }

  CC.FlyingVehicle = FlyingVehicle;

  /**
   * Call signs for FPV drone names.
   * @type {string[]}
   */
  const FPV_NAMES = [
    'NIGHT WASP', 'SAND DEVIL', 'IRON HORNET', 'GHOST LANCER', 'REAPER 7',
    'STORM VULTURE', 'SUNSET STRIKE', 'THUNDER MOTH', 'SCORPION 9',
    'RED KITE', 'DUNE FALCON', 'HELLCAT 12', 'SILENT ARROW', 'EMBER WRAITH'
  ];

  /**
   * FPV (First Person View) drone vehicle class.
   * Deliberately separate from FlyingVehicle: an acro quad is controlled by
   * pitch/roll/yaw axes instead of a throttle + steering heading, and it has a
   * 15-minute sortie battery that is swapped after a safe airport landing.
   * Features kamikaze mode with explosive payloads.
   */
  class FpvDrone {
    /**
     * Creates a new FPV drone instance.
     * @param {string} key - Vehicle type key matching a specification in CC.vehicleSpecs.
     * @param {THREE.Scene} scene - The Three.js scene to add the vehicle's mesh to.
     */
    constructor(key, scene) {
      this.key = key;
      this.spec = CC.vehicleSpecs[key];
      this.isAircraft = true;
      this.isFpv = true;
      this.visual = Factory.build(key);
      this.group = this.visual.group;
      this.tilt = this.visual.tilt;
      this.rotors = (this.visual.spin && this.visual.spin.rotors) || [];
      scene.add(this.group);
      this.pos = new THREE.Vector3();
      this.prevPos = new THREE.Vector3();
      this.home = new THREE.Vector3();
      this.homeHeading = 0;
      this.pilotLocked = false;
      this.spawnFlash = 0;
      this.velocity = new THREE.Vector3();
      this.heading = 0;
      this.pitch = 0;
      this.roll = 0;
      this.vy = 0;
      this.speed = 0;
      this.radius = this.spec.radius;
      this.battery = 100;
      this.powerLoss = false;
      this.lowBatteryWarned = false;
      this.batteryAlertUntil = 0;
      this.sats = 12;
      this.sortie = 0;
      this.kills = 0;
      this.name = FPV_NAMES[Math.floor(Math.random() * FPV_NAMES.length)];
      this.state = 'ready';
      this.respawnTimer = 0;
      this.landCooldown = 0;
      this.setVisible(false);
    }

    /**
     * Sets the visibility of the drone's 3D mesh.
     * @param {boolean} v - Whether the drone should be visible.
     */
    setVisible(v) { this.group.visible = !!v; }

    /**
     * Sets the drone's position, heading, and initial state.
     * @param {number} x - X coordinate.
     * @param {number} z - Z coordinate.
     * @param {number} heading - Heading angle in radians.
     * @param {number} speed - Initial speed.
     * @param {number} [altitude] - Altitude above ground.
     */
    setPose(x, z, heading, speed, altitude) {
      const alt = altitude == null ? (this.spec.defaultAltitude || 1.4) : altitude;
      const surface = CC.surfaceAt ? CC.surfaceAt(x, z) : 'grass';
      const ground = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(x, z, { surface: surface, mode: 'vehicle' })
        : CC.heightAt(x, z);
      this.pos.set(x, ground + alt, z);
      this.prevPos.copy(this.pos);
      this.home.copy(this.pos);
      this.heading = heading || 0;
      this.pitch = 0;
      this.roll = 0;
      this.vy = 0;
      this.speed = 0;
      this.velocity.set(0, 0, 0);
      this.groundImpact = false;
      this.landCooldown = 0;
      this.powerLoss = false;
      this.syncMesh(0);
    }

    // The launch/respawn point is the airbase FPV pad. Keeping it on the drone
    // gives the HUD home arrow and post-explosion respawn a single source of
    // truth while the remote pilot stays behind.

    /**
     * Captures and stores the launch-pad position as the home spawn point.
     * Called when FPV is chosen for the airbase launch pad.
     * Sets home position, heading, and marks the launch point as locked.
     * @param {number} x - X coordinate of spawn position.
     * @param {number} z - Z coordinate of spawn position.
     * @param {number} heading - Heading angle in radians.
     * @param {number} altitude - Altitude above ground.
     */
    claimPilotPose(x, z, heading, altitude) {
      const alt = altitude == null ? (this.spec.defaultAltitude || 2.2) : altitude;
      this.setPose(x, z, heading, 0, alt);
      this.homeHeading = heading || 0;
      this.pilotLocked = true;
      this.beginSpawnFlash();
    }

    /**
     * Begins the spawn flash effect when a new drone is created or respawned.
     * Shows the airframe briefly before the goggles take over.
     * Sets a bright white flash that fades out over time.
     */
    beginSpawnFlash() {
      this.spawnFlash = 0.42;
      this.setVisible(true);
    }

    /**
     * Ends the spawn flash effect when the timer reaches zero.
     * Called exactly once when the launch flash timer expires.
     * Hides the airframe if goggles are active, otherwise leaves it visible.
     */
    endSpawnFlash() {
      this.spawnFlash = 0;
      const active = CC.Game && CC.Game.activeKey === this.key && CC.Game.fpvActive;
      this.setVisible(!active);
    }

    /**
     * Returns a normalized forward direction vector based on the drone's heading.
     * @returns {Object} Forward direction with x and z components.
     */
    forward() {
      const f = this._fwd || (this._fwd = { x: 0, z: 0 });
      f.x = Math.sin(this.heading); f.z = Math.cos(this.heading);
      return f;
    }

    /**
     * Resets the drone to a spawn position for respawn after destruction.
     * If pilot is locked, respawns at the captured home position.
     * Otherwise uses a spawn point from CC.aircraftSpawn if available.
     * @param {Object} world - World object for spawning particle effects.
     */
    reset(world) {
      if (this.pilotLocked) {
        const hg = CC.getSurfaceHeight
          ? CC.getSurfaceHeight(this.home.x, this.home.z, { mode: 'vehicle' })
          : CC.heightAt(this.home.x, this.home.z);
        const alt = this.home.y - hg;
        this.setPose(this.home.x, this.home.z, this.homeHeading, 0, alt);
      } else {
        const spawn = CC.aircraftSpawn ? CC.aircraftSpawn(this.key, this.spawnIndex || 0) : null;
        if (spawn) this.setPose(spawn.x, spawn.z, spawn.heading, 0, spawn.altitude);
      }
      this.battery = 100;
      this.powerLoss = false;
      this.lowBatteryWarned = false;
      this.batteryAlertUntil = 0;
      this.state = 'ready';
      this.name = FPV_NAMES[Math.floor(Math.random() * FPV_NAMES.length)];
      if (world && world.particles) {
        world.particles.spawn(this.pos.x, this.pos.y, this.pos.z, 12, 0x9fe6ff, 1);
      }
    }

    /**
     * Starts a new sortie, incrementing the sortie counter and resetting battery.
     * Called when landing at home or respawning after destruction.
     */
    newSortie() {
      this.sortie++;
      this.battery = 100;
      this.powerLoss = false;
      this.lowBatteryWarned = false;
      this.batteryAlertUntil = 0;
      this.sats = 11 + Math.floor(Math.random() * 5);
      this.name = FPV_NAMES[Math.floor(Math.random() * FPV_NAMES.length)];
    }

    /**
     * Main update loop for FPV drone physics and animation.
     * Handles input processing, physics simulation, battery drain, and sync.
     * @param {number} dt - Time delta in seconds since last update.
     * @param {Object} input - Input state object with pitch, roll, yaw, lift properties.
     * @param {Object} world - World object for physics and particle effects.
     * @param {number} time - Global game time for animations.
     * @returns {string} Always returns 'air' as the drone is always in the air.
     */
    update(dt, input, world, time) {
      if (this.spawnFlash > 0) {
        this.spawnFlash = Math.max(0, this.spawnFlash - dt);
        if (this.spawnFlash === 0) this.endSpawnFlash();
      }
      if (this.state === 'destroyed') {
        this.respawnTimer -= dt;
        if (this.respawnTimer <= 0) this.respawn(world);
        return 'air';
      }

      this.prevPos.copy(this.pos);
      this.groundImpact = false;
      this.landCooldown = Math.max(0, (this.landCooldown || 0) - dt);
      const spec = this.spec;
      // 15-minute sortie. At empty the motors quit and the quad falls; the
      // player can still guide it onto a target before the impact fireball.
      this.battery = Math.max(0, this.battery - dt / (spec.batterySeconds || 900) * 100);
      if (this.battery <= 0 && !this.powerLoss) {
        this.powerLoss = true;
        this.vy = Math.min(this.vy, 0);
        if (CC.Game && CC.Game.fpvMessage) {
          CC.Game.fpvMessage('BATTERY DEPLETED — LAND OR FIND A TARGET', 3.4);
        }
      }

      const pitchIn = U.clamp(input.pitch != null ? input.pitch :
        (input.fpvPitch || 0), -1, 1);
      const rollIn = U.clamp(input.roll != null ? input.roll :
        (input.fpvRoll || 0), -1, 1);
      const yawIn = U.clamp(input.yaw != null ? input.yaw :
        (input.fpvYaw || 0), -1, 1);
      // Identical mapping and damping to the jetpack. Game.readInput flips the
      // A/D axis for both vehicles, so W/S, A/D, Q/Z and Shift/Space behave the
      // same way whichever one the player has equipped.
      this.pitch = U.damp(this.pitch, pitchIn * 0.52, 4.5, dt);
      this.roll = U.damp(this.roll, rollIn * 0.66, 5.5, dt);
      this.heading += yawIn * spec.turn * dt;

      const rawLift = input.lift != null ? input.lift :
        ((input.climb || input.boost) ? 1 : 0) -
        ((input.descend || input.handbrake || input.dive) ? 1 : 0);
      const climbInput = this.powerLoss ? -1 : U.clamp(rawLift, -1, 1);
      this.vy = U.damp(this.vy, climbInput * spec.climb, 5, dt);
      if (this.powerLoss) this.vy = Math.max(-22, this.vy - 9.8 * dt);

      const f = this.forward();
      const rx = Math.cos(this.heading), rz = -Math.sin(this.heading);
      const authority = this.powerLoss ? 0 : 1;
      const targetVx = (f.x * this.pitch + rx * this.roll * 0.72) * spec.maxSpeed * authority;
      const targetVz = (f.z * this.pitch + rz * this.roll * 0.72) * spec.maxSpeed * authority;
      this.velocity.x = U.damp(this.velocity.x, targetVx, 3.2, dt);
      this.velocity.z = U.damp(this.velocity.z, targetVz, 3.2, dt);
      this.speed = Math.hypot(this.velocity.x, this.velocity.z);

      this.pos.x += this.velocity.x * dt;
      this.pos.z += this.velocity.z * dt;
      this.pos.y += this.vy * dt;
      const tunF = CC.tunnelGroundAt && CC.tunnelGroundAt(this.pos.x, this.pos.z, this.pos.y);
      const floorSurf = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(this.pos.x, this.pos.z, { y: this.pos.y, mode: 'aircraft' })
        : (tunF != null ? tunF : CC.heightAt(this.pos.x, this.pos.z));
      const floor = floorSurf + spec.minAltitude;
      if (this.pos.y < floor) {
        // Record the impact before the clamp erases the vertical speed. A
        // hard landing or a fast low pass detonates the explosive payload;
        // a gentle hover at the minimum altitude stays safe.
        if (this.vy < -2.5 || this.speed > 12) this.groundImpact = true;
        this.pos.y = floor;
        this.vy = Math.max(0, this.vy);
        this.velocity.x *= 0.94;
        this.velocity.z *= 0.94;
        this.speed *= 0.94;
      }
      const ceiling = spec.ceiling || 620;
      if (this.pos.y > ceiling) { this.pos.y = ceiling; this.vy = Math.min(0, this.vy); }
      const W = C.OUTER_BOUNDS || C.WORLD, margin = 40;
      if (this.pos.x > W.maxX + margin) this.pos.x = W.minX - margin;
      if (this.pos.x < W.minX - margin) this.pos.x = W.maxX + margin;
      if (this.pos.z > W.maxZ + margin) this.pos.z = W.minZ - margin;
      if (this.pos.z < W.minZ - margin) this.pos.z = W.maxZ + margin;
      if (time && Math.random() < dt * 0.08) this.sats = 11 + Math.floor(Math.random() * 5);
      this.syncMesh(dt, time);
      return 'air';
    }

    /**
     * Synchronizes the drone's 3D mesh with its current physics state.
     * Updates position, heading, tilt (bank/pitch), and rotor rotation.
     * @param {number} dt - Time delta in seconds.
     * @param {number} time - Global game time for animations.
     */
    syncMesh(dt, time) {
      this.group.position.copy(this.pos);
      this.group.rotation.y = this.heading;
      // Match the goggles: right roll banks the body right, forward pitch tips
      // the nose down, so both signs are the reverse of the old visual tilt.
      this.tilt.rotation.z = U.damp(this.tilt.rotation.z, -this.roll * 0.7, 8, dt || 0.016);
      this.tilt.rotation.x = U.damp(this.tilt.rotation.x, this.pitch * 0.55, 8, dt || 0.016);
      const rate = 46 + this.speed * 1.3;
      for (let i = 0; i < this.rotors.length; i++) {
        this.rotors[i].rotation.y += (dt || 0) * rate * (i % 2 ? -1 : 1);
      }
    }

    /**
     * Returns a camera-relative Euler orientation for the FPV view.
     * Kept for callers that still ask for drone orientation; the gameplay
     * camera is now a forward windshield view with roll shown on the HUD.
     * @param {THREE.Euler} [out] - Output Euler object to populate.
     * @returns {THREE.Euler} The camera's orientation.
     */
    cameraEuler(out) {
      const e = out || new THREE.Euler(0, 0, 0, 'YXZ');
      e.set(-this.pitch, this.heading + Math.PI, 0, 'YXZ');
      return e;
    }

    /**
     * Attempts to land the drone at the home base and swap the battery.
     * @param {Object} world - World object for spawning particle effects.
     * @returns {boolean} True if landing was successful, false otherwise.
     */
    landAtHome(world) {
      if (this.state !== 'ready' || this.landCooldown > 0) return false;
      const d = U.distance2D(this.pos.x, this.pos.z, this.home.x, this.home.z);
      const homeGround = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(this.pos.x, this.pos.z, { mode: 'vehicle' })
        : CC.heightAt(this.pos.x, this.pos.z);
      const agl = this.pos.y - homeGround;
      if (d > 7 || agl > 1.6 || this.speed > 4) return false;
      this.velocity.set(0, 0, 0);
      this.vy = 0;
      this.pitch = 0;
      this.roll = 0;
      this.landCooldown = 3;
      this.newSortie();
      if (world && world.particles) {
        world.particles.spawn(this.pos.x, this.pos.y, this.pos.z, 22, 0x62e0ff, 1.4);
      }
      if (CC.Game && CC.Game.fpvMessage) CC.Game.fpvMessage('BATTERY SWAPPED — SORTIE ' + this.sortie, 2.4);
      return true;
    }

    /**
     * Destroys the drone with an explosion effect.
     * If kamikaze mode is enabled, creates multiple explosion effects.
     * @param {Object} world - World object for creating explosions.
     * @param {string} [reason] - Optional reason for the explosion message.
     * @param {Object} [opts] - Optional explosion options.
     * @param {boolean} [opts.kamikaze] - If true, creates larger explosion with secondary effects.
     */
    explode(world, reason, opts) {
      if (this.state === 'destroyed') return;
      const kamikaze = !!(opts && opts.kamikaze);
      this.state = 'destroyed';
      this.respawnTimer = kamikaze ? 2.6 : 1.8;
      this.spawnFlash = 0;
      this.setVisible(false);
      const x = this.pos.x, y = this.pos.y, z = this.pos.z;
      if (world && world.createExplosion) {
        world.createExplosion(x, z, {
          scale: kamikaze ? 16 : 5.5, y: y, duration: kamikaze ? 44 : 26
        });
        if (kamikaze) {
          // The airframe is packed with explosives: a huge primary fireball,
          // two secondary blasts and a tall smoke column make every impact —
          // target or terrain — unmistakable from an ordinary crash.
          world.createExplosion(x + 2.6, z - 1.9, { scale: 9, y: y + 1.5, duration: 34 });
          world.createExplosion(x - 3.0, z + 2.5, { scale: 8, y: y + 0.8, duration: 32 });
          world.createExplosion(x + 0.7, z + 0.6, { scale: 7, y: y + 6, duration: 30 });
        }
      } else if (world && world.particles) {
        world.particles.spawn(x, y, z, kamikaze ? 620 : 240, 0xffb347, kamikaze ? 12 : 6);
        if (kamikaze) world.particles.spawn(x, y + 4, z, 260, 0x3a3b3c, 17);
      }
      if (CC.Game && CC.Game.fpvMessage) {
        CC.Game.fpvMessage(reason || 'DRONE DOWN', kamikaze ? 3.6 : 3);
      }
    }

    /**
     * Respawns the drone after destruction.
     * A replacement quad appears at the captured airbase launch pad.
     * @param {Object} world - World object for spawning particle effects.
     */
    respawn(world) {
      if (this.pilotLocked) {
        const hg = CC.getSurfaceHeight
          ? CC.getSurfaceHeight(this.home.x, this.home.z, { mode: 'vehicle' })
          : CC.heightAt(this.home.x, this.home.z);
        const alt = this.home.y - hg;
        this.setPose(this.home.x, this.home.z, this.homeHeading, 0, alt);
      } else {
        const spawn = CC.aircraftSpawn ? CC.aircraftSpawn(this.key, this.spawnIndex || 0) : null;
        if (spawn) this.setPose(spawn.x, spawn.z, spawn.heading, 0, spawn.altitude);
      }
      this.battery = 100;
      this.powerLoss = false;
      this.lowBatteryWarned = false;
      this.batteryAlertUntil = 0;
      this.sats = 11 + Math.floor(Math.random() * 5);
      this.state = 'ready';
      this.landCooldown = 0;
      this.beginSpawnFlash();
      if (world && world.particles) {
        world.particles.spawn(this.pos.x, this.pos.y, this.pos.z, 18, 0x9fe6ff, 1.2);
      }
      if (CC.Game && CC.Game.fpvMessage) {
        CC.Game.fpvMessage('NEW AIRFRAME AT LAUNCH PAD — SORTIE ' + this.sortie, 2.2);
      }
    }
  }

  CC.FpvDrone = FpvDrone;

  /* ---------- player pedestrian ----------
     Exposes the same API as Vehicle, so the game can swap between driving and
     walking without special-casing the main loop. */
  /**
   * Player pedestrian class for on-foot movement.
   * Provides walking, swimming, and sprinting mechanics with stamina management.
   * Can be rendered with procedural meshes or downloaded GLB character models.
   */
  class PlayerPed {
    /**
     * Creates a new player pedestrian instance.
     * @param {string} key - Vehicle type key matching a specification in CC.vehicleSpecs.
     * @param {THREE.Scene} scene - The Three.js scene to add the character's mesh to.
     */
    constructor(key, scene) {
      this.key = key;
      this.spec = CC.vehicleSpecs[key];
      this.isPedestrian = true;
      this.group = new THREE.Group();

      const character = CC.CharacterFactory.build({
        skin: 0xe8bd96, shirt: 0xf2b84b, pants: 0x405466,
        hair: 0x35291f, hat: 0x2f7d88, bag: 0x8f5b45
      });
      this.group = character.group;
      this.footOffset = character.footOffset || 0;
      this.proceduralChildren = this.group.children.slice();
      this.downloaded = null;
      this.downloadedKey = 'default';
      this._swimRig = null;
      this._swimQuat = new THREE.Quaternion();
      this._swimAxisX = new THREE.Vector3(1, 0, 0);
      // Yaw first, then pitch: swimming must tilt along the travel direction
      // instead of rolling the character onto its side when heading east/west.
      this.group.rotation.order = 'YXZ';
      this.head = character.head;
      this.legL = character.legL; this.legR = character.legR;
      this.armL = character.armL; this.armR = character.armR;
      this.legLKnee = character.legLKnee; this.legRKnee = character.legRKnee;
      this.armLElbow = character.armLElbow; this.armRElbow = character.armRElbow;
      // Optional Sketchfab PSX pedestrian model; procedural rig stays cached
      // for setSkin('default') fallback and all movement physics is untouched.
      this.modelAdapter = null;
      if (CC.ModelAdapter && typeof CC.ModelAdapter.attachNormalizedModel === 'function') {
        try {
          const modelHandle = CC.ModelAdapter.attachNormalizedModel(this.group, 'npc', {
            role: 'player',
            entity: this,
            modelId: 'psx_character_animtest',
            bottomY: -this.footOffset
          });
          if (modelHandle && modelHandle.attached) this.modelAdapter = modelHandle;
        } catch (err) {
          if (CC.ModelAdapter.recordError) CC.ModelAdapter.recordError(err);
        }
      }
      scene.add(this.group);

      this.pos = new THREE.Vector3();
      this.heading = 0;
      this.speed = 0;
      this.walkPhase = 0;
      this.runBlend = 0;
      this.stamina = 1;
      this.exhausted = false;
      this.sprinting = false;
      this.lastSafe = new THREE.Vector3();
      this.needReset = false;
      this.isSwimming = false;
      this.swimDepth = 0;
      this.vy = 0;
      this.airborne = false;
      this.jumpCooldown = 0;
      this._jumpInputHeld = false;
      this.setVisible(false);
      // The rigged Major Sergey Nechaev (P-3) GLB is the on-foot body.
      // setSkin keeps the Sketchfab/procedural rigs as automatic fallbacks.
      this.setSkin((CC.Game && CC.Game.pedSkin) || 'nechaev');
    }

    /**
     * Sets the visibility of the pedestrian's 3D mesh.
     * @param {boolean} v - Whether the pedestrian should be visible.
     */
    setVisible(v) { this.group.visible = v; }

    /**
     * Swaps the on-foot body for a baked animated GLB character model.
     * Passing null or 'default' restores the original procedural pedestrian.
     * @param {string|null} key - Character model key to load, or null/'default' for procedural.
     * @returns {Promise<Object|null>} Promise resolving to the loaded rig or null.
     */
    setSkin(key) {
      const wanted = key && key !== 'default' ? key : 'default';
      if (this.downloaded) {
        this.group.remove(this.downloaded.group);
        this.downloaded = null;
      }
      this.downloadedKey = 'default';
      this._swimRig = null;
      this._skinRequest = wanted;
      function showAdapterModel(ped) {
        if (ped.modelAdapter) {
          ped.modelAdapter.setEnabled(true);
          ped.proceduralChildren.forEach(function (child) { child.visible = false; });
          return true;
        }
        return false;
      }
      if (wanted === 'default') {
        if (!showAdapterModel(this)) {
          this.proceduralChildren.forEach(function (child) { child.visible = true; });
        }
        return Promise.resolve(null);
      }
      if (this.modelAdapter) this.modelAdapter.setEnabled(false);
      this.proceduralChildren.forEach(function (child) { child.visible = true; });
      const DL = CC.DownloadedCharacterLoader;
      if (!DL || !DL.build) {
        if (showAdapterModel(this)) return Promise.resolve(null);
        return Promise.resolve(null);
      }
      const ped = this;
      return DL.build(wanted, { clip: 'Idle' }).then(function (rig) {
        if (!rig || ped._skinRequest !== wanted) {
          if (ped._skinRequest === wanted) showAdapterModel(ped);
          return null;
        }
        ped.proceduralChildren.forEach(function (child) { child.visible = false; });
        ped.group.add(rig.group);
        ped.downloaded = rig;
        ped.downloadedKey = wanted;
        ped._swimRig = null;
        ped.ensureSwimRig(rig);
        return rig;
      }).catch(function (e) {
        if (DL) DL.lastError = String((e && (e.stack || e)) || e);
        if (ped._skinRequest === wanted) showAdapterModel(ped);
        return null;
      });
    }

    /**
     * Sets the pedestrian's position, heading, and initial state.
     * @param {number} x - X coordinate.
     * @param {number} z - Z coordinate.
     * @param {number} heading - Heading angle in radians.
     * @param {number} speed - Initial speed.
     */
    setPose(x, z, heading, speed, baseY) {
      const surface = CC.surfaceAt ? CC.surfaceAt(x, z) : 'grass';
      this.pos.set(x, groundedY(x, z, surface, baseY) + this.footOffset, z);
      this.heading = heading || 0;
      this.speed = speed || 0;
      this.lastSafe.copy(this.pos);
      this.isSwimming = CC.coast.isWater(x, z);
      this.swimDepth = this.isSwimming ? 0.45 : 0;
      this.vy = 0;
      this.airborne = false;
      this.jumpCooldown = 0;
      this._jumpInputHeld = false;
      if (this.isSwimming) this.pos.y = C.SEA_LEVEL - this.swimDepth;
      this.syncMesh(0, false);
    }

    /** Start a small on-foot jump. Space / gamepad A still dives in water. */
    jump() {
      if (this.isSwimming || this.airborne || this.jumpCooldown > 0) return false;
      this.vy = 6.3;
      this.airborne = true;
      this.jumpCooldown = 0.20;
      return true;
    }

    /**
     * Returns a normalized forward direction vector based on the pedestrian's heading.
     * @returns {Object} Forward direction with x and z components.
     */
    forward() {
      const f = this._fwd || (this._fwd = { x: 0, z: 0 });
      f.x = Math.sin(this.heading); f.z = Math.cos(this.heading);
      return f;
    }

    /**
     * Resets the pedestrian to the nearest paved road or origin position.
     * Spawns a particle effect at the new position.
     * @param {Object} world - World object for spawning particle effects.
     */
    reset(world) {
      const nr = CC.nearestRoad(this.pos.x, this.pos.z, 'paved') || CC.nearestRoad(this.pos.x, this.pos.z);
      if (nr) this.setPose(nr.x, nr.z, Math.atan2(nr.dx, nr.dz), 0);
      else this.setPose(0, 0, 0, 0);
      if (world && world.particles) world.particles.spawn(this.pos.x, this.pos.y + 0.5, this.pos.z, 10, 0xf2e2bd, 0.7);
    }

    /**
     * Main update loop for pedestrian physics and animation.
     * Handles input processing, movement, swimming, obstacle collision, and stamina.
     * @param {number} dt - Time delta in seconds since last update.
     * @param {Object} input - Input state object with throttle, boost, dive, handbrake, steer properties.
     * @param {Object} world - World object for collision data and particle effects.
     * @param {number} time - Global game time for animations.
     * @returns {string} Current surface type ('diving', 'swimming', 'paved') or ground surface.
     */
    update(dt, input, world, time) {
      const spec = this.spec;
      const onBridge = !!(CC.coast.onBridge && CC.coast.onBridge(this.pos.x, this.pos.z, 1.5));
      const waterDist = CC.coast.distanceToWater(this.pos.x, this.pos.z);
      const inWater = !onBridge && waterDist < -0.6 && CC.coast.isWater(this.pos.x, this.pos.z);
      if (inWater) {
        this.isSwimming = true;
        this.airborne = false;
        this.vy = 0;
      } else if (!onBridge && waterDist > 0.8 && this.swimDepth < 0.9) this.isSwimming = false;

      this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
      const jumpPressed = !!input.jump && !this._jumpInputHeld;
      this._jumpInputHeld = !!input.jump;
      if (jumpPressed && !this.isSwimming) this.jump();

      const surface = CC.surfaceAt(this.pos.x, this.pos.z);
      const offFactor = this.isSwimming ? 0.62 : surface === 'sand' ? spec.sandFactor : 1;
      // Shift sprints like GTA San Andreas: a faster stride that burns a
      // stamina bar, then forces a short breather before sprinting again.
      const wantsRun = !!input.boost;
      const running = wantsRun && !this.exhausted && this.stamina > 0.01 && !this.isSwimming;
      if (running) this.stamina -= dt * 0.21;
      else this.stamina += dt * (this.exhausted ? 0.13 : 0.17);
      this.stamina = U.clamp(this.stamina, 0, 1);
      if (this.stamina <= 0) this.exhausted = true;
      else if (this.exhausted && this.stamina >= 0.35) this.exhausted = false;
      this.sprinting = running;
      const pace = CC.pace ? CC.pace.pedestrian : 1;
      const maxSpeed = spec.maxSpeed * pace * (running ? spec.boost : 1) * offFactor;

      if (input.throttle > 0) this.speed += spec.accel * pace * (running ? 1.9 : 1) * dt;
      else if (input.throttle < 0) {
        if (this.speed > 0.3) this.speed -= spec.brake * pace * dt;
        else this.speed -= spec.accel * pace * 0.8 * dt;
      } else this.speed -= this.speed * Math.min(1, 8 * dt);
      this.speed -= this.speed * Math.abs(this.speed) * 0.02 * dt;
      // Walking backward should not feel like wading compared with forward.
      this.speed = U.clamp(this.speed, -maxSpeed * 0.8, maxSpeed);

      // Walkers can pivot gently on the spot, like the wandering townsfolk.
      const turnScale = 0.35 + 0.65 * U.clamp(Math.abs(this.speed) / 3, 0, 1);
      this.heading += input.steer * spec.turn * turnScale * (running ? 0.85 : 1) * dt;
      const fwd = this.forward();
      const oldX = this.pos.x, oldZ = this.pos.z;
      this.pos.x += fwd.x * this.speed * dt;
      this.pos.z += fwd.z * this.speed * dt;
      const PW = C.OUTER_BOUNDS || C.WORLD, edge = 2;
      this.pos.x = U.clamp(this.pos.x, PW.minX + edge, PW.maxX - edge);
      this.pos.z = U.clamp(this.pos.z, PW.minZ + edge, PW.maxZ - edge);

      // A bridge deck is solid ground even though the river is below it. A
      // pedestrian who is already diving can still pass underneath.
      const bridgeNow = !!(CC.coast.onBridge && CC.coast.onBridge(this.pos.x, this.pos.z, 1.5));
      if (bridgeNow && this.isSwimming && this.swimDepth < 1.2) {
        this.isSwimming = false;
        this.swimDepth = 0;
      }
      const waterDistNow = bridgeNow ? 1 : CC.coast.distanceToWater(this.pos.x, this.pos.z);

      // Solid buildings, trees and landmarks cannot be walked through. Water
      // has no land obstacles, so swimmers pass under piers and jetties.
      if (!this.isSwimming && world && CC.resolveObstacleSlide) {
        // The old full-array scan tested every tree in town for every walker.
        // The shared spatial index checks only nearby scenery and keeps the
        // same speed penalty when someone bumps into something solid.
        const bump = CC.resolveObstacleSlide(
          this.pos, oldX, oldZ, spec.radius, { allowWoods: true }
        );
        if (bump) this.speed *= 0.4;
      }

      const dive = !!(input.dive || input.handbrake);
      if (this.isSwimming) {
        // Holding Space/A paddles down; releasing floats back to the surface.
        const targetDepth = dive ? 9.0 : 0.42;
        this.swimDepth = U.damp(this.swimDepth, targetDepth, dive ? 2.1 : 3.0, dt);
        this.pos.y = C.SEA_LEVEL - this.swimDepth;
        if (waterDistNow > 0.8 && this.swimDepth < 0.9) {
          this.isSwimming = false;
          this.swimDepth = 0;
          const tun = CC.tunnelGroundAt && CC.tunnelGroundAt(this.pos.x, this.pos.z, this.pos.y);
          const lower = tun != null ? tun : (CC.underpassGroundAt && CC.underpassGroundAt(this.pos.x, this.pos.z));
          this.pos.y = (lower == null ? groundedY(this.pos.x, this.pos.z, surface, this.pos.y) : lower) + this.footOffset;
        }
      } else {
        this.swimDepth = U.damp(this.swimDepth, 0, 6, dt);
        const tun = CC.tunnelGroundAt && CC.tunnelGroundAt(this.pos.x, this.pos.z, this.pos.y);
        const lower = tun != null ? tun : (CC.underpassGroundAt && CC.underpassGroundAt(this.pos.x, this.pos.z));
        const floorY = (lower == null ? groundedY(this.pos.x, this.pos.z, surface, this.pos.y) : lower) + this.footOffset;
        if (this.airborne) {
          this.vy -= C.GRAVITY * dt;
          this.pos.y += this.vy * dt;
          if (this.pos.y <= floorY) {
            this.pos.y = floorY;
            this.vy = 0;
            this.airborne = false;
          }
        } else {
          this.pos.y = floorY;
        }
        if (waterDistNow > 1.5 && !this.airborne) this.lastSafe.copy(this.pos);
      }

      this.syncMesh(dt, running);
      if (this.isSwimming) return this.swimDepth > 1.3 ? 'diving' : 'swimming';
      return bridgeNow ? 'paved' : surface;
    }

    /**
     * Caches the downloaded rig's arm/leg bones and neutral local rotations so
     * the swimming stroke can drive them after the idle AnimationMixer update.
     * The active player skin is a downloaded rig, so rotating the hidden
     * procedural arm groups alone never moved the visible swimmer's arms.
     */
    ensureSwimRig(rig) {
      if (this._swimRig && this._swimRig.rig === rig) return this._swimRig;
      var names = ['upper_arm_L', 'upper_arm_R', 'forearm_L', 'forearm_R',
        'thigh_L', 'thigh_R', 'calf_L', 'calf_R'];
      var bones = {}, base = {};
      for (var i = 0; i < names.length; i++) {
        var b = rig.group.getObjectByName(names[i]);
        if (!b) continue;
        bones[names[i]] = b;
        base[names[i]] = b.quaternion.clone();
      }
      if (!bones.upper_arm_L && !bones.upper_arm_R) {
        this._swimRig = { rig: rig, bones: bones, base: base };
        return this._swimRig;
      }
      this._swimRig = { rig: rig, bones: bones, base: base };
      return this._swimRig;
    }

    applyDownloadedSwimRig(rig) {
      var cache = this.ensureSwimRig(rig);
      var bones = cache.bones, base = cache.base;
      var q = this._swimQuat, xAxis = this._swimAxisX;
      function pose(name, angle) {
        var b = bones[name];
        if (!b) return;
        q.setFromAxisAngle(xAxis, angle);
        b.quaternion.copy(base[name]).multiply(q);
      }
      var ph = this.walkPhase * 0.85;
      var stroke = Math.sin(ph);
      // Breaststroke: both arms sweep from an overhead glide down/back along
      // the body, with the elbows folding on the recovery stroke.
      var armPitch = -1.55 - stroke * 1.05;
      var elbow = -0.16 - Math.max(0, Math.cos(ph + 0.35)) * 0.95;
      pose('upper_arm_L', armPitch);
      pose('upper_arm_R', armPitch);
      pose('forearm_L', elbow);
      pose('forearm_R', elbow);
      // Alternating flutter kick to complete the swimming motion.
      var kick = Math.sin(ph * 1.65) * 0.42;
      pose('thigh_L', kick);
      pose('thigh_R', -kick);
      pose('calf_L', 0.18 + Math.max(0, kick) * 0.65);
      pose('calf_R', 0.18 + Math.max(0, -kick) * 0.65);
    }

    applyDownloadedJumpRig(rig) {
      var cache = this.ensureSwimRig(rig);
      var bones = cache.bones, base = cache.base;
      var q = this._swimQuat, xAxis = this._swimAxisX;
      function pose(name, angle) {
        var b = bones[name];
        if (!b) return;
        q.setFromAxisAngle(xAxis, angle);
        b.quaternion.copy(base[name]).multiply(q);
      }
      // Tucked knees and slightly raised arms read as a jump even though the
      // supplied Nechaev rig has no authored Jump clip.
      pose('thigh_L', -0.72);
      pose('thigh_R', -0.48);
      pose('calf_L', 1.05);
      pose('calf_R', 0.86);
      pose('upper_arm_L', -0.42);
      pose('upper_arm_R', -0.42);
      pose('forearm_L', -0.22);
      pose('forearm_R', -0.22);
    }

    applyEntryArmRig(rig) {
      if (!rig || !this.ensureSwimRig) return;
      var cache = this.ensureSwimRig(rig);
      var bones = cache.bones, base = cache.base;
      var q = this._swimQuat, xAxis = this._swimAxisX;
      var amount = U.clamp(this.entryArmAmount || 0, 0, 1);
      function pose(name, angle) {
        var b = bones[name];
        if (!b) return;
        q.setFromAxisAngle(xAxis, angle);
        b.quaternion.copy(base[name]).multiply(q);
      }
      // Right arm reaches forward to the handle, then pulls back as the door
      // swings open. The left arm counterbalances slightly.
      pose('upper_arm_R', -0.18 - 1.22 * amount);
      pose('forearm_R', -0.12 - 0.42 * amount);
      pose('upper_arm_L', -0.04 - 0.18 * amount);
      pose('forearm_L', -0.08 - 0.12 * amount);
    }

    /** Pose the walker's arm at a vehicle door during the entry sequence. */
    applyVehicleEntryReach(amount) {
      this.entryArmAmount = U.clamp(Number(amount) || 0, 0, 1);
      const a = this.entryArmAmount;
      if (this.armR) {
        this.armR.rotation.x = -0.16 - 1.22 * a;
        this.armR.rotation.z = 0.04 * a;
      }
      if (this.armRElbow) this.armRElbow.rotation.x = -0.16 - 0.42 * a;
      if (this.armL) {
        this.armL.rotation.x = -0.05 - 0.18 * a;
        this.armL.rotation.z = -0.04 * a;
      }
      if (this.armLElbow) this.armLElbow.rotation.x = -0.18 - 0.12 * a;
      if (this.downloaded) this.applyEntryArmRig(this.downloaded);
      if (this.modelAdapter && this.modelAdapter.root && this.modelAdapter.root.getObjectByName) {
        const upper = this.modelAdapter.root.getObjectByName('upper_arm_R');
        const fore = this.modelAdapter.root.getObjectByName('forearm_R');
        if (upper) upper.rotation.x = (upper.userData._entryBaseX || 0) - 1.05 * a;
        if (fore) fore.rotation.x = (fore.userData._entryBaseX || 0) - 0.35 * a;
      }
    }

    /**
     * Updates the pedestrian's 3D mesh animations for walking, swimming, and sprinting.
     * Applies stride-based leg/arm swings and handles swimming-specific pose adjustments.
     * @param {number} dt - Time delta in seconds since last update.
     * @param {boolean} running - Whether the pedestrian is sprinting.
     */
    syncMesh(dt, running) {
      const moving = U.clamp(Math.abs(this.speed) / 2.5, 0, 1);
      // Sprinting is a boolean input, but blending it in over a few frames
      // keeps the stride, lean and joint bends from snapping when it toggles.
      this.runBlend = U.damp(this.runBlend || 0, running ? 1 : 0, 6, dt);
      const run = this.runBlend;
      const stride = this.isSwimming ? 8 :
        (5 + run * 3.5) + Math.abs(this.speed) * (1.5 + run * 0.3);
      this.walkPhase += dt * stride;
      // Fade the arm/leg swing out with speed. Previously the stride had a
      // constant 0.18 amplitude, so the arms and legs kept swinging in place
      // whenever the pedestrian stood still. `gait` reaches a full stride at
      // walking pace and drops to zero when stopped, so idle limbs rest.
      const gait = Math.min(1, moving * 3);
      const swing = Math.sin(this.walkPhase) * (0.18 + moving * 0.5) * gait * (1 + run * 0.3);
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
      this.armL.rotation.x = -swing * 0.85;
      this.armR.rotation.x = swing * 0.85;
      // Second joints: knee bends as the leg swings back, elbow keeps a
      // natural bend. Idle adds a slow breathing sway.
      if (this.legLKnee) this.legLKnee.rotation.x = Math.max(0, -Math.sin(this.walkPhase)) * (0.55 + run * 0.3) * gait;
      if (this.legRKnee) this.legRKnee.rotation.x = Math.max(0, Math.sin(this.walkPhase)) * (0.55 + run * 0.3) * gait;
      if (this.armLElbow) this.armLElbow.rotation.x = -0.22 - run * 0.2 - Math.max(0, Math.sin(this.walkPhase)) * 0.3 * gait;
      if (this.armRElbow) this.armRElbow.rotation.x = -0.22 - run * 0.2 - Math.max(0, -Math.sin(this.walkPhase)) * 0.3 * gait;
      const idle = 1 - moving;
      if (idle > 0.02 && !this.isSwimming) {
        const breathe = Math.sin(this.walkPhase * 0.35) * 0.012 * idle;
        this.group.scale.y = 1 + breathe;
        this.armL.rotation.z = -0.04 * idle;
        this.armR.rotation.z = 0.04 * idle;
      } else {
        this.group.scale.y = 1;
        this.armL.rotation.z = 0;
        this.armR.rotation.z = 0;
      }
      this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
      this.group.rotation.y = this.heading;
      if (this.isSwimming) {
        // Face-down breaststroke aligned with heading; deeper dives flatten
        // out a little more. Keep the roll tiny so it never reads as side-swim.
        const diveTilt = U.clamp(this.swimDepth / 9.0, 0, 1);
        this.group.rotation.x = U.damp(this.group.rotation.x, 1.35 - diveTilt * 0.3, 7, dt);
        this.group.rotation.z = Math.sin(this.walkPhase * 0.7) * 0.04;
        this.armL.rotation.x = Math.sin(this.walkPhase) * 1.05;
        this.armR.rotation.x = -Math.sin(this.walkPhase) * 1.05;
        this.legL.rotation.x = -Math.sin(this.walkPhase * 0.8) * 0.55;
        this.legR.rotation.x = Math.sin(this.walkPhase * 0.8) * 0.55;
      } else {
        this.group.position.y += Math.abs(Math.sin(this.walkPhase)) * (0.045 + run * 0.02) * moving;
        this.group.rotation.x = U.damp(this.group.rotation.x, (0.03 + run * 0.09) * moving, 8, dt);
        this.group.rotation.z = Math.sin(this.walkPhase) * (0.03 + run * 0.015) * moving;
      }
      if (this.downloaded) {
        const rig = this.downloaded;
        const absSpeed = Math.abs(this.speed);
        const movingNow = !this.isSwimming && absSpeed > 0.15;
        if (rig.actions && rig.actions.Idle) {
          // Switch to the run cycle as soon as ground speed leaves a walking
          // pace, then sync playback rate to the authored stride (Walk covers
          // ~1.73 m/s, Run ~4.22 m/s) so the feet track the pavement instead of
          // sliding while the legs barely move.
          const wantClip = !movingNow ? 'Idle'
            : ((absSpeed >= 2.8 && rig.actions.Run) ? 'Run' : 'Walk');
          const clipName = rig.actions[wantClip] ? wantClip : 'Walk';
          if (rig.actions[clipName]) {
            if (rig._pedClip !== clipName) {
              rig.setClip(clipName, true);
              rig._pedClip = clipName;
            }
            const action = rig.actions[clipName];
            let rate = 1;
            if (clipName === 'Walk') {
              rate = U.clamp(this.speed / 1.73, -1.65, 1.65);
              if (Math.abs(rate) < 0.6) rate = rate < 0 ? -0.6 : 0.6;
            } else if (clipName === 'Run') {
              rate = U.clamp(this.speed / 4.22, -2.15, 2.15);
              if (Math.abs(rate) < 0.8) rate = rate < 0 ? -0.8 : 0.8;
            }
            if (action && action.setEffectiveTimeScale) action.setEffectiveTimeScale(rate);
          } else {
            rig.setMoving(movingNow);
          }
        } else {
          rig.setMoving(movingNow);
        }
        rig.update(dt);
        if (this.isSwimming) this.applyDownloadedSwimRig(rig);
        else if (this.airborne) this.applyDownloadedJumpRig(rig);
      }
      if (this.modelAdapter) {
        this.modelAdapter.setSpeed(this.isSwimming ? 0 : (moving > 0.05 ? Math.abs(this.speed) : 0));
      }
      if (this.visual && this.visual.blob) {
        this.visual.blob.userData.forceHidden = this.isSwimming;
      }
    }
  }

  CC.PlayerPed = PlayerPed;
})();
