/* Coastal Cruise - unified 1 unit = 1 metre actor visual normalization.
 *
 * Classic script: exposes CC.normalizeVisualMesh (and window.normalizeVisualMesh)
 * plus CC.ModelNormalization target helpers. Physics/entity root containers stay
 * untouched; only the child visual mesh hierarchy is scaled uniformly and
 * grounded so feet/tyres rest on y = 0 (or the requested bottomY).
 */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  if (!window.THREE) return;
  const THREE = window.THREE;

  const TARGETS = {
    PEDESTRIAN_HEIGHT: 1.75,
    STANDARD_CAR_LENGTH: 4.5,
    LARGE_VEHICLE_LENGTH: 5.5
  };

  function isIgnoredNode(node) {
    if (!node) return true;
    if (node.isLight || node.isCamera || node.isLine || node.isPoints || node.isSprite) return true;
    if (node.visible === false) return true;
    const ud = node.userData || {};
    if (ud.isShadow || ud.isHelper || ud.ignoreBounds || ud.boundsIgnore) return true;
    const name = String(node.name || '');
    if (/(^|[_\-\s])(shadow|helper|collider|proxy|boundsignore)([_\-\s]|$)/i.test(name) ||
        /^shadow/i.test(name)) return true;
    return false;
  }

  function visibleInChain(node, root) {
    let cur = node;
    while (cur) {
      if (cur.visible === false) return false;
      if (cur === root) break;
      cur = cur.parent;
    }
    return true;
  }

  // Rest pose bind-pose bounds without helper nodes / lights / invisible planes.
  function measureBounds(visualRoot, parentInverse) {
    visualRoot.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const tmp = new THREE.Box3();
    const matrix = new THREE.Matrix4();
    let found = false;

    // Clones/templates are measured in their authored rest pose before the
    // animation mixer advances. If an active mixer is supplied we reset it to
    // frame 0 in normalizeVisualMesh before calling here.
    visualRoot.updateMatrixWorld(true);

    visualRoot.traverse(function (node) {
      if (!node || (!node.isMesh && !node.isSkinnedMesh)) return;
      if (!node.geometry || !node.geometry.attributes || !node.geometry.attributes.position) return;
      if (isIgnoredNode(node) || !visibleInChain(node, visualRoot)) return;
      const geom = node.geometry;
      let geoBox = null;
      if (node.isSkinnedMesh) {
        // Skinned geometry can be authored in tiny bind units; use the
        // SkinnedMesh skinned-pose bounds (rest pose via skeleton.pose()).
        try {
          if (typeof node.computeBoundingBox === 'function') node.computeBoundingBox();
          if (node.boundingBox && !node.boundingBox.isEmpty()) geoBox = node.boundingBox;
        } catch (err) {}
        if (!geoBox) {
          if (!geom.boundingBox) {
            try { geom.computeBoundingBox(); } catch (err) {}
          }
          geoBox = geom.boundingBox;
        }
      } else {
        if (!geom.boundingBox) {
          try { geom.computeBoundingBox(); } catch (err) {}
        }
        if (geom.boundingBox && !geom.boundingBox.isEmpty()) geoBox = geom.boundingBox;
      }
      if (!geoBox) {
        try {
          const attr = geom.attributes.position;
          tmp.makeEmpty();
          for (let i = 0; i < attr.count; i++) {
            const x = attr.getX(i), y = attr.getY(i), z = attr.getZ(i);
            tmp.expandByPoint(new THREE.Vector3(x, y, z));
          }
          geoBox = tmp;
        } catch (err) { return; }
      }
      if (!geoBox || geoBox.isEmpty()) return;
      matrix.copy(node.matrixWorld);
      if (parentInverse) matrix.premultiply(parentInverse);
      tmp.copy(geoBox).applyMatrix4(matrix);
      if (!tmp.isEmpty()) { box.union(tmp); found = true; }
    });
    return found ? box : null;
  }

  function boundsPayload(box) {
    if (!box) return null;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    return {
      min: box.min.toArray(), max: box.max.toArray(),
      size: size.toArray(), center: center.toArray(),
      width: size.x, height: size.y, length: Math.max(size.x, size.z)
    };
  }

  /**
   * Normalize a child visual model hierarchy to a real-world size and ground it.
   * @param {THREE.Object3D} visualRoot Child visual root (never the entity physics group).
   * @param {Object} options { targetSize, mode: 'height'|'length'|'width', targetBottom=0, centerXZ=true, mixer }
   */
  function normalizeVisualMesh(visualRoot, options) {
    if (!visualRoot || typeof visualRoot.updateMatrixWorld !== 'function') return null;
    const opts = options || {};
    const mode = opts.mode === 'length' ? 'length' : (opts.mode === 'width' ? 'width' : 'height');
    const targetSize = Number(opts.targetSize);
    const targetBottom = (opts.targetBottom != null && isFinite(opts.targetBottom))
      ? Number(opts.targetBottom) : 0;
    const centerXZ = opts.centerXZ !== false;

    // Reset any ad-hoc scale/position hacks on the visual root before measuring.
    visualRoot.scale.set(1, 1, 1);
    visualRoot.position.set(0, 0, 0);
    if (opts.mixer && typeof opts.mixer.setTime === 'function') {
      try { opts.mixer.setTime(0); } catch (err) {}
    }

    // Work in the visual root's parent coordinate space.
    let parentInverse = null;
    if (visualRoot.parent) {
      visualRoot.parent.updateWorldMatrix(true, false);
      parentInverse = new THREE.Matrix4().copy(visualRoot.parent.matrixWorld).invert();
    }
    const before = measureBounds(visualRoot, parentInverse);
    if (!before) return null;
    const beforePayload = boundsPayload(before);

    let scaleFactor = 1;
    let scaleX = 1, scaleY = 1, scaleZ = 1;
    const rawSize = before.getSize(new THREE.Vector3());
    // Optional per-axis real-world dimensions for vehicles. The visual root
    // must be an unrotated wrapper (ModelAdapter creates one) because local
    // scale is applied before any authored model rotation.
    const dims = opts.targetDims && typeof opts.targetDims === 'object' ? opts.targetDims : null;
    if (dims && ((Number(dims.width) > 0) || (Number(dims.height) > 0) || (Number(dims.length) > 0))) {
      let uniform = 1;
      if (isFinite(targetSize) && targetSize > 0) {
        let dim = rawSize.y;
        if (mode === 'length') dim = Math.max(rawSize.x, rawSize.z);
        else if (mode === 'width') dim = rawSize.x;
        if (!(dim > 1e-5)) return null;
        uniform = targetSize / dim;
      }
      scaleX = Number(dims.width) > 0 ? Number(dims.width) / Math.max(1e-5, rawSize.x) : uniform;
      scaleY = Number(dims.height) > 0 ? Number(dims.height) / Math.max(1e-5, rawSize.y) : uniform;
      scaleZ = Number(dims.length) > 0 ? Number(dims.length) / Math.max(1e-5, rawSize.z) : uniform;
      if (!isFinite(scaleX) || !isFinite(scaleY) || !isFinite(scaleZ) ||
          scaleX <= 0 || scaleY <= 0 || scaleZ <= 0) return null;
      scaleFactor = scaleY;
      visualRoot.scale.set(scaleX, scaleY, scaleZ);
    } else {
      if (isFinite(targetSize) && targetSize > 0) {
        let dim = rawSize.y;
        if (mode === 'length') dim = Math.max(rawSize.x, rawSize.z);
        else if (mode === 'width') dim = rawSize.x;
        if (!(dim > 1e-5)) return null;
        scaleFactor = targetSize / dim;
      }
      if (!isFinite(scaleFactor) || scaleFactor <= 0) return null;
      scaleX = scaleY = scaleZ = scaleFactor;
      visualRoot.scale.setScalar(scaleFactor);
    }
    visualRoot.updateMatrixWorld(true);
    const scaled = measureBounds(visualRoot, parentInverse);
    if (!scaled) return null;

    // Re-measure after scaling and align XZ centre to (0,0), bottom to targetBottom.
    const center = scaled.getCenter(new THREE.Vector3());
    if (centerXZ) {
      visualRoot.position.x -= center.x;
      visualRoot.position.z -= center.z;
    }
    visualRoot.position.y += targetBottom - scaled.min.y;
    visualRoot.updateMatrixWorld(true);

    let finalBox = measureBounds(visualRoot, parentInverse);
    if (!finalBox) finalBox = scaled;
    const result = {
      scaleFactor: scaleFactor,
      scaleAxes: [scaleX, scaleY, scaleZ],
      mode: dims ? 'dimensions' : mode,
      targetSize: isFinite(targetSize) ? targetSize : null,
      targetDims: dims ? { width: Number(dims.width) || null, height: Number(dims.height) || null, length: Number(dims.length) || null } : null,
      before: beforePayload,
      after: boundsPayload(finalBox),
      bounds: finalBox.clone()
    };
    visualRoot.userData = visualRoot.userData || {};
    visualRoot.userData.normalizedVisual = {
      scaleFactor: result.scaleFactor, mode: mode,
      size: result.after ? result.after.size.slice() : null
    };
    return result;
  }

  function isHumanNpcEntry(entry, options) {
    if (!entry) return false;
    const id = String(entry.id || '');
    const kind = String((options && options.modelRole) || entry.modelRole || '').toLowerCase();
    if (/(dog|gull|duck|alligator|rabbit|fox|farm|animal|pigeon|cat)/.test(id) ||
        /(dog|gull|duck|alligator|rabbit|fox|farm_animal|animal)/.test(kind)) return false;
    if (entry.type === 'npc' && /(character|woman|child|human|person|ped|soldier|man)/i.test(id)) return true;
    return entry.type === 'npc';
  }

  // Real-world uniform height targets (metres) for every animal NPC / pet GLB.
  // Animal silhouettes are scaled uniformly so limb proportions and rigs stay
  // coherent instead of inheriting wildly different authored export units.
  const ANIMAL_HEIGHT_TARGETS = {
    psx_dog_shepherd: 0.62,
    psx_dog_black: 0.55,
    itch_farm_pug: 0.35,
    psx_rabbit: 0.36,
    psx_fox: 0.32,
    psx_gull: 0.45,
    psx_duck: 0.32,
    psx_alligator: 0.62,
    itch_farm_cow: 1.45,
    itch_farm_horse: 1.65,
    itch_farm_llama: 1.70,
    itch_farm_pig: 0.82,
    itch_farm_sheep: 0.95
  };

  function resolveAnimalTarget(entry, options) {
    const id = String((entry && entry.id) || (options && options.modelId) || '');
    const roles = entry && Array.isArray(entry.roles) ? entry.roles.join(' ') : '';
    const kind = String(
      (options && (options.animalKind || options.kind || options.modelRole)) ||
      (entry && entry.modelRole) || roles || ''
    ).toLowerCase();
    if (Object.prototype.hasOwnProperty.call(ANIMAL_HEIGHT_TARGETS, id)) {
      return { targetSize: ANIMAL_HEIGHT_TARGETS[id], mode: 'height' };
    }
    if (/alligator|gator|croc/.test(id + ' ' + kind)) return { targetSize: 0.62, mode: 'height' };
    if (/shepherd|husky|wolf/.test(id + ' ' + kind)) return { targetSize: 0.62, mode: 'height' };
    if (/black.?dog|shiba|pug|dog/.test(id + ' ' + kind)) return { targetSize: 0.52, mode: 'height' };
    if (/rabbit|bunny/.test(id + ' ' + kind)) return { targetSize: 0.36, mode: 'height' };
    if (/fox/.test(id + ' ' + kind)) return { targetSize: 0.32, mode: 'height' };
    if (/gull|bird|pigeon/.test(id + ' ' + kind)) return { targetSize: 0.45, mode: 'height' };
    if (/duck/.test(id + ' ' + kind)) return { targetSize: 0.32, mode: 'height' };
    if (/cow|cattle/.test(id + ' ' + kind)) return { targetSize: 1.45, mode: 'height' };
    if (/horse|pony/.test(id + ' ' + kind)) return { targetSize: 1.65, mode: 'height' };
    if (/llama|alpaca/.test(id + ' ' + kind)) return { targetSize: 1.70, mode: 'height' };
    if (/sheep|ram|ewe/.test(id + ' ' + kind)) return { targetSize: 0.95, mode: 'height' };
    if (/pig|hog|boar/.test(id + ' ' + kind)) return { targetSize: 0.82, mode: 'height' };
    // Generic fallback for any future animal GLB: use its manifest height.
    const target = (entry && entry.target) || {};
    if (Number(target.height) > 0) return { targetSize: Number(target.height), mode: 'height' };
    return null;
  }

  function resolveTarget(type, entry, options) {
    options = options || {};
    if (type === 'npc') {
      if (!isHumanNpcEntry(entry, options)) return resolveAnimalTarget(entry, options);
      return { targetSize: TARGETS.PEDESTRIAN_HEIGHT, mode: 'height' };
    }
    if (type === 'car') {
      const key = String(options.key || '').toLowerCase();
      const kinds = String((entry && entry.vehicleKinds || []).join(' ') || '').toLowerCase();
      const id = String((entry && entry.id) || '').toLowerCase();
      const req = options.target || {};
      // Bikes and golf carts keep their natural authored proportions with a
      // single length scale; they are too narrow/tall for car axis targets.
      if (key === 'motorcycle' || /motorcycle|motorbike/.test(id)) {
        return { targetSize: 2.5, mode: 'length' };
      }
      if (key === 'cart' || key === 'atv' || /golf|cart/.test(id)) {
        return { targetSize: 2.75, mode: 'length' };
      }
      // Road cars/vans/trucks/buses use absolute real-world width, height and
      // length targets (manifest asset dimensions unless an explicit vehicle
      // override supplies all three). This keeps every class in proportion:
      // huge source models can no longer become 3-4 m wide just because they
      // were scaled uniformly to a class length.
      const base = (entry && entry.target) || {};
      let width = Number(req.width != null ? req.width : base.width);
      let height = Number(req.height != null ? req.height : base.height);
      let length = Number(req.length != null ? req.length : base.length);
      if (key === 'bus' || /bus/.test(id)) {
        if (!(length > 0)) length = 10.2;
        if (!(width > 0)) width = 2.55;
        if (!(height > 0)) height = 3.15;
      } else if (key === 'limo' || /limo/.test(id)) {
        if (!(length > 0)) length = 7.6;
        if (!(width > 0)) width = 2.0;
        if (!(height > 0)) height = 1.65;
      } else if (!(length > 0)) {
        if (key === 'truck' || key === 'offroad' || /truck|van|suv|pickup|stepvan|minivan/.test(id) ||
            /truck/.test(kinds)) {
          length = TARGETS.LARGE_VEHICLE_LENGTH;
        } else {
          length = TARGETS.STANDARD_CAR_LENGTH;
        }
      }
      if (!(width > 0)) width = length >= 5.2 ? 2.15 : 1.9;
      if (!(height > 0)) height = length >= 5.2 ? 2.25 : 1.55;
      return {
        mode: 'dimensions',
        targetSize: length,
        targetDims: { width: width, height: height, length: length }
      };
    }
    return null;
  }

  const API = {
    TARGETS: TARGETS,
    normalizeVisualMesh: normalizeVisualMesh,
    resolveTarget: resolveTarget,
    isHumanNpcEntry: isHumanNpcEntry
  };
  CC.normalizeVisualMesh = normalizeVisualMesh;
  CC.ModelNormalization = API;
  window.normalizeVisualMesh = normalizeVisualMesh;
  window.CC.ModelNormalization = API;
})();
