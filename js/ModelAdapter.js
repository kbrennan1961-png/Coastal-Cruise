/* Coastal Cruise — ModelAdapter.js
 *
 * Runtime adapter that swaps optional Sketchfab low-poly GLB visuals onto the
 * existing car, pedestrian/npc and static street-prop groups without touching
 * their physics, pathfinding, hitboxes, colliders or spawn coordinates.
 *
 * Public API:
 *   CC.ModelAdapter.preload()                       -> Promise<entries[]>
 *   CC.ModelAdapter.attachNormalizedModel(group, type, options)
 *   CC.ModelAdapter.update(dt)                      -> advances mixers + steering
 *
 * The adapter keeps the original procedural meshes intact (only hidden) and
 * restores them inside try/catch if loading, cloning or normalization fails.
 */
(function () {
  'use strict';

  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE) return;

  const MANIFEST_URL = 'assets/models/manifest.json';
  const DRACO_DECODER_PATH = 'js/vendor/draco/';

  const state = {
    manifest: [],
    templates: Object.create(null),
    instances: [],
    errors: [],
    preloadPromise: null,
    dracoLoader: null,
    npcCursor: 0,
    propCursor: 0,
    lampMaterials: [],
    night: 0
  };

  function recordError(err) {
    const msg = String((err && (err.stack || err.message || err)) || err);
    state.errors.push(msg);
    if (state.errors.length > 64) state.errors.shift();
    const Adapter = CC.ModelAdapter;
    if (Adapter) Adapter.lastError = msg;
    return msg;
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    const s = String(str == null ? '' : str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function makeLoader() {
    if (!THREE.GLTFLoader) throw new Error('ModelAdapter: GLTFLoader is not available');
    const loader = new THREE.GLTFLoader();
    if (THREE.DRACOLoader) {
      try {
        if (!state.dracoLoader) {
          state.dracoLoader = new THREE.DRACOLoader();
          state.dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
        }
        loader.setDRACOLoader(state.dracoLoader);
      } catch (err) {
        recordError(err);
      }
    }
    return loader;
  }

  function pixelateTexture(tex) {
    if (!tex || !tex.isTexture) return;
    if (tex.magFilter !== THREE.NearestFilter) tex.magFilter = THREE.NearestFilter;
    if (tex.minFilter !== THREE.NearestFilter) tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.anisotropy = 1;
    tex.needsUpdate = true;
  }

  const TEXTURE_SLOTS = [
    'map', 'alphaMap', 'aoMap', 'bumpMap', 'displacementMap', 'emissiveMap',
    'envMap', 'lightMap', 'metalnessMap', 'normalMap', 'roughnessMap',
    'specularMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap',
    'sheenColorMap', 'sheenRoughnessMap', 'transmissionMap', 'thicknessMap'
  ];

  function patchTemplateMaterials(scene) {
    const seenMats = new Set();
    scene.traverse(function (node) {
      if (!node.isMesh && !node.isSkinnedMesh) return;
      node.castShadow = true;
      node.receiveShadow = true;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      mats.forEach(function (mat) {
        if (!mat || seenMats.has(mat)) return;
        seenMats.add(mat);
        for (let i = 0; i < TEXTURE_SLOTS.length; i++) {
          const tex = mat[TEXTURE_SLOTS[i]];
          if (tex && tex.isTexture) pixelateTexture(tex);
        }
        // Keep low-poly silhouettes crisp without overriding authored colours.
        if ('flatShading' in mat) mat.flatShading = true;
        mat.needsUpdate = true;
      });
    });
  }

  function normalizeManifest(json) {
    const raw = Array.isArray(json) ? json : ((json && json.models) || []);
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const e = raw[i];
      if (!e || !e.id || !e.path) continue;
      const type = String(e.type || '').toLowerCase();
      if (type !== 'car' && type !== 'npc' && type !== 'prop') continue;
      if (!e.target || typeof e.target !== 'object') e.target = {};
      e.type = type;
      e.yRotationOffset = Number(e.yRotationOffset) || 0;
      out.push(e);
    }
    return out;
  }

  // Props are static PSX dressing: swap glTF PBR materials for the game's
  // cheaper MeshLambertMaterial (textures/emissive preserved) and drop the
  // unused tangent attribute so StaticBatcher can merge the clones into a
  // handful of world batches. Cars/NPCs keep their existing material path.
  function simplifyPropMaterials(scene) {
    const cache = new Map();
    function texKey(tex) {
      if (!tex) return '';
      return String(tex.uuid || tex.id || '');
    }
    // Many Sketchfab props split one texture across several material slots
    // with identical settings. Collapse them by visual signature so the parts
    // share one material and StaticBatcher can merge them into one batch.
    function materialSignature(src) {
      return [
        src.color ? src.color.getHexString() : '',
        texKey(src.map),
        src.emissive ? src.emissive.getHexString() : '',
        texKey(src.emissiveMap),
        src.emissiveIntensity != null ? src.emissiveIntensity : 1,
        src.transparent ? 1 : 0,
        src.opacity != null ? src.opacity : 1,
        src.alphaTest || 0,
        src.side != null ? src.side : 0,
        src.vertexColors ? 1 : 0,
        src.depthWrite !== false ? 1 : 0,
        src.fog !== false ? 1 : 0
      ].join('|');
    }
    function asLambert(src) {
      if (!src || !src.isMaterial) return src;
      const sig = materialSignature(src);
      if (cache.has(sig)) return cache.get(sig);
      const mat = new THREE.MeshLambertMaterial({
        name: (src.name || 'prop') + '_lambert',
        color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
        map: src.map || null,
        emissive: src.emissive ? src.emissive.clone() : new THREE.Color(0x000000),
        emissiveMap: src.emissiveMap || null,
        emissiveIntensity: src.emissiveIntensity != null ? src.emissiveIntensity : 1,
        transparent: !!src.transparent,
        opacity: src.opacity != null ? src.opacity : 1,
        alphaTest: src.alphaTest || 0,
        side: src.side != null ? src.side : THREE.FrontSide,
        vertexColors: !!src.vertexColors,
        depthWrite: src.depthWrite !== false,
        flatShading: true
      });
      mat.fog = src.fog !== false;
      cache.set(sig, mat);
      return mat;
    }
    scene.traverse(function (node) {
      if (!node.isMesh && !node.isSkinnedMesh) return;
      const geo = node.geometry;
      if (geo && geo.attributes && geo.attributes.tangent && geo.deleteAttribute) {
        geo.deleteAttribute('tangent');
      }
      if (Array.isArray(node.material)) node.material = node.material.map(asLambert);
      else node.material = asLambert(node.material);
    });
  }

  // Streetlamp GLBs carry their lit head as an emissive texture; drive that
  // emissive from the existing day/night cycle instead of spawning PointLights.
  const LAMP_DAY_INTENSITY = 0.05;
  const LAMP_NIGHT_INTENSITY = 2.6;
  function applyNightToMaterial(mat, night) {
    if (!mat || !('emissiveIntensity' in mat)) return;
    mat.emissiveIntensity = LAMP_DAY_INTENSITY +
      night * (LAMP_NIGHT_INTENSITY - LAMP_DAY_INTENSITY);
  }
  function setNight(value) {
    const n = Math.max(0, Math.min(1, Number(value) || 0));
    state.night = n;
    if (CC.ModelAdapter) CC.ModelAdapter.night = n;
    for (let i = 0; i < state.lampMaterials.length; i++) {
      applyNightToMaterial(state.lampMaterials[i], n);
    }
    return n;
  }

  function prepareTemplate(entry, gltf) {
    const scene = gltf.scene || (gltf.scenes && gltf.scenes[0]);
    if (!scene) throw new Error('ModelAdapter: glTF has no scene (' + entry.path + ')');
    scene.updateMatrixWorld(true);
    patchTemplateMaterials(scene);
    if (entry.type === 'prop') simplifyPropMaterials(scene);
    const template = {
      entry: entry,
      scene: scene,
      animations: gltf.animations || [],
      clipsByName: (function () {
        const map = Object.create(null);
        (gltf.animations || []).forEach(function (clip) { map[clip.name] = clip; });
        return map;
      })()
    };
    const propKinds = Array.isArray(entry.propKinds) ? entry.propKinds : [];
    if (entry.type === 'prop' && propKinds.indexOf('streetlamp') >= 0) {
      const mats = [];
      scene.traverse(function (node) {
        if (!node.isMesh && !node.isSkinnedMesh) return;
        const arr = Array.isArray(node.material) ? node.material : [node.material];
        arr.forEach(function (mat) {
          if (!mat || !mat.isMaterial) return;
          const hasEmissive = !!mat.emissiveMap ||
            !!(mat.emissive && (mat.emissive.r || mat.emissive.g || mat.emissive.b));
          if (!hasEmissive) return;
          if (mats.indexOf(mat) < 0) mats.push(mat);
          if (state.lampMaterials.indexOf(mat) < 0) state.lampMaterials.push(mat);
          applyNightToMaterial(mat, state.night);
        });
      });
      template.lampMaterials = mats;
      const Adapter = CC.ModelAdapter;
      if (Adapter) Adapter.lampMaterials = state.lampMaterials;
    }
    return template;
  }

  function loadEntry(entry) {
    return new Promise(function (resolve) {
      let loader;
      try { loader = makeLoader(); }
      catch (err) { recordError(err); resolve(null); return; }
      loader.load(entry.path, function (gltf) {
        try {
          const template = prepareTemplate(entry, gltf);
          state.templates[entry.id] = template;
          resolve(template);
        } catch (err) {
          recordError(err);
          resolve(null);
        }
      }, undefined, function (err) {
        recordError(err || new Error('ModelAdapter: failed to load ' + entry.path));
        resolve(null);
      });
    });
  }

  function preload() {
    if (state.preloadPromise) return state.preloadPromise;
    state.preloadPromise = (async function () {
      let manifest = [];
      if (window.location && window.location.protocol === 'file:') {
        // Browsers block fetch() on file://. Keep the original procedural
        // visuals instead of emitting a console/CORS error; serve over HTTP
        // to load the optional Sketchfab GLB pack.
        manifest = [];
      } else {
        try {
          const res = await fetch(MANIFEST_URL, { cache: 'no-store' });
          if (!res.ok) throw new Error('ModelAdapter: manifest HTTP ' + res.status);
          manifest = normalizeManifest(await res.json());
        } catch (err) {
          recordError(err);
          manifest = [];
        }
      }
      state.manifest = manifest;
      const Adapter = CC.ModelAdapter;
      Adapter.manifest = manifest;
      Adapter.entries = manifest;
      if (manifest.length && THREE.GLTFLoader) {
        // Load every GLB once; entries that fail stay unavailable and fall back.
        await Promise.all(manifest.map(loadEntry));
      }
      Adapter.templates = state.templates;
      Adapter.loaded = true;
      Adapter.available = Object.keys(state.templates).length > 0;
      return manifest;
    })();
    return state.preloadPromise;
  }

  function entriesFor(type, options) {
    options = options || {};
    let list = state.manifest.filter(function (entry) {
      return entry.type === type && !!state.templates[entry.id];
    });
    if (options.modelId) {
      return list.filter(function (entry) { return entry.id === options.modelId || entry.path === options.modelId; });
    }
    if (type === 'car') {
      // Never replace vehicles that have no suitable Sketchfab counterpart
      // (police livery, planes, boats, bikes, ATVs, carts, bus, etc.).
      if (options.variant === 'police') return [];
      const kind = String(options.kind || options.key || 'car');
      const matching = list.filter(function (entry) {
        return !Array.isArray(entry.vehicleKinds) || entry.vehicleKinds.indexOf(kind) >= 0;
      });
      if (!matching.length) return [];
      list = matching;
    } else if (type === 'npc') {
      const role = options.role;
      if (role) {
        const matching = list.filter(function (entry) {
          return !Array.isArray(entry.roles) || entry.roles.indexOf(role) >= 0;
        });
        if (matching.length) list = matching;
      }
    } else if (type === 'prop') {
      const kind = options.kind || options.propKind;
      if (kind) {
        list = list.filter(function (entry) {
          return !Array.isArray(entry.propKinds) || entry.propKinds.indexOf(kind) >= 0;
        });
      }
    }
    return list;
  }

  function pickEntry(type, options) {
    options = options || {};
    const list = entriesFor(type, options);
    if (!list.length) return null;
    if (options.modelId) return list[0];
    let seed;
    if (options.seed != null) seed = options.seed;
    else if (type === 'car') seed = (options.color != null ? options.color : '') + '|' + (options.key || options.kind || 'car');
    else if (type === 'prop') seed = (options.kind || 'prop') + '|' + (state.propCursor++);
    else seed = (options.role || 'walk') + '|' + (state.npcCursor++);
    const idx = hashString(seed) % list.length;
    return list[idx];
  }

  function findWheelNodes(sceneRoot, entry) {
    const found = [];
    const seen = new Set();
    if (Array.isArray(entry.wheelNodes) && entry.wheelNodes.length) {
      const wanted = new Set(entry.wheelNodes.map(String));
      sceneRoot.traverse(function (node) {
        if (wanted.has(String(node.name || '')) && !seen.has(node)) {
          seen.add(node);
          found.push(node);
        }
      });
      return found;
    }
    const rx = /wheel|tire|tyre|rim/i;
    sceneRoot.traverse(function (node) {
      if (!node.name || !rx.test(node.name)) return;
      let hasMesh = false;
      node.traverse(function (c) { if (c.isMesh || c.isSkinnedMesh) hasMesh = true; });
      if (!hasMesh) return;
      let p = node.parent;
      while (p && p !== sceneRoot) {
        if (p.name && rx.test(p.name)) return;
        p = p.parent;
      }
      if (!seen.has(node)) {
        seen.add(node);
        found.push(node);
      }
    });
    return found;
  }

  function buildWheelPivots(sceneRoot, entry, container) {
    const wheels = [];
    const steerPivots = [];
    const nodes = findWheelNodes(sceneRoot, entry);
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!node.parent) continue;
      const wb = new THREE.Box3().setFromObject(node);
      if (wb.isEmpty()) continue;
      const wc = wb.getCenter(new THREE.Vector3());
      const localCenter = container.worldToLocal(wc.clone());

      // Steer pivot (vertical yaw) -> spin pivot (local Y = vehicle lateral X).
      // WheelSpin uses Euler ZYX so rotation.z = -90 maps its local Y to +X,
      // while the counter-rotated wheelMount preserves the model's rest pose.
      const steerPivot = new THREE.Group();
      steerPivot.name = 'ModelWheelSteer_' + (i + 1);
      steerPivot.position.copy(localCenter);
      container.add(steerPivot);
      const spinPivot = new THREE.Group();
      spinPivot.name = 'ModelWheelSpin_' + (i + 1);
      spinPivot.rotation.order = 'ZYX';
      spinPivot.rotation.z = -Math.PI / 2;
      steerPivot.add(spinPivot);
      const wheelMount = new THREE.Group();
      wheelMount.name = 'ModelWheelMount_' + (i + 1);
      wheelMount.rotation.z = Math.PI / 2;
      spinPivot.add(wheelMount);
      steerPivot.updateMatrixWorld(true);
      wheelMount.updateMatrixWorld(true);
      wheelMount.attach(node);
      wheelMount.updateMatrixWorld(true);
      const wb2 = new THREE.Box3().setFromObject(node);
      if (!wb2.isEmpty()) {
        const wc2 = wb2.getCenter(new THREE.Vector3());
        const localC = wheelMount.worldToLocal(wc2.clone());
        node.position.sub(localC);
      }
      spinPivot.updateMatrixWorld(true);
      steerPivot.userData.isFront = localCenter.z >= 0;
      steerPivot.userData.wheelName = node.name || ('wheel_' + i);
      wheels.push(spinPivot);
      steerPivots.push(steerPivot);
    }
    return { wheels: wheels, steerPivots: steerPivots };
  }

  function canonicalState(name) {
    const base = String(name || '').split('|').pop().toLowerCase();
    if (/idle|static|stand/.test(base)) return 'Idle';
    if (/run|sprint|jog/.test(base)) return 'Run';
    if (/walk/.test(base)) return 'Walk';
    return null;
  }

  function resolveNpcActions(entry, template, mixer) {
    // Some rigs ship as separate idle/walk GLBs with an identical skeleton;
    // allow walk/run clips to be borrowed from another cached template while
    // keeping this model's own idle clip when requested.
    const sourceTemplate = (entry.animationSource && state.templates[entry.animationSource]) || null;
    const clipTemplate = sourceTemplate || template;
    const clips = clipTemplate.animations || [];
    const byName = clipTemplate.clipsByName || {};
    const ownByName = template.clipsByName || {};
    const explicit = entry.clips || {};
    const classified = {};
    for (let i = 0; i < clips.length; i++) {
      const stateName = canonicalState(clips[i].name);
      if (stateName && !classified[stateName]) classified[stateName] = clips[i];
    }
    function findClip(stateName) {
      const want = explicit[stateName];
      if (want) {
        if (stateName === 'Idle' && entry.idleFromSelf && ownByName[want]) return ownByName[want];
        if (byName[want]) return byName[want];
        if (ownByName[want]) return ownByName[want];
      }
      if (classified[stateName]) return classified[stateName];
      return null;
    }
    const walkClip = findClip('Walk') || clips.find(function (c) { return c.duration > 0.01; }) || clips[0] || null;
    const runClip = findClip('Run') || walkClip;
    let idleClip = findClip('Idle');
    let freezeIdle = !!entry.freezeMissingIdle;
    if (!idleClip) {
      // No idle clip: hold the first frame of the walk clip instead of T-posing.
      idleClip = walkClip;
      freezeIdle = true;
    }
    if (idleClip && idleClip.duration <= 0.001) freezeIdle = true;

    function makeStateAction(stateName, clip, opts) {
      if (!clip) return null;
      const action = mixer.clipAction(clip);
      action.enabled = true;
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
      return {
        state: stateName,
        clip: clip,
        action: action,
        freeze: !!(opts && opts.freeze),
        timeScale: (opts && opts.timeScale) || 1,
        fade: (opts && opts.fade != null) ? opts.fade : 0.2
      };
    }
    const walkSameAsRun = runClip === walkClip;
    const actions = {
      Idle: makeStateAction('Idle', idleClip, { freeze: freezeIdle, fade: 0.2 }),
      Walk: makeStateAction('Walk', walkClip, { freeze: false, timeScale: 1, fade: 0.18 }),
      Run: makeStateAction('Run', runClip, {
        freeze: false,
        timeScale: walkSameAsRun ? (Number(entry.runTimeScale) || 1.5) : 1,
        fade: 0.16
      })
    };
    return actions;
  }

  function attachNormalizedModel(rootGroup, type, options) {
    options = options || {};
    if (!rootGroup || (type !== 'car' && type !== 'npc' && type !== 'prop')) return null;
    const entry = pickEntry(type, options);
    if (!entry) return null;
    const template = state.templates[entry.id];
    if (!template) return null;

    let container = null;
    let hidden = [];
    let handle = null;
    try {
      const mount = options.mount || rootGroup;
      const isNpc = type === 'npc';
      const isProp = type === 'prop';
      const clone = isNpc && THREE.SkeletonUtils && typeof THREE.SkeletonUtils.clone === 'function'
        ? THREE.SkeletonUtils.clone(template.scene)
        : template.scene.clone(true);
      clone.name = (clone.name || 'model') + '_' + entry.id;
      clone.visible = true;

      // 1) Y-rotation to match the game's +Z forward axis.
      const orient = new THREE.Group();
      orient.name = 'ModelAdapterOrient';
      orient.add(clone);
      orient.rotation.y = entry.yRotationOffset || 0;
      orient.updateMatrixWorld(true);

      // 2) Measure and auto-scale the Box3 to the manifest target / collider.
      const rawBox = new THREE.Box3().setFromObject(orient);
      if (rawBox.isEmpty() || !isFinite(rawBox.min.x) || !isFinite(rawBox.min.y)) {
        throw new Error('ModelAdapter: invalid bounding box for ' + entry.id);
      }
      const rawSize = rawBox.getSize(new THREE.Vector3());
      const target = Object.assign({}, entry.target || {}, options.target || {});
      const fit = options.fit || entry.fit || (isNpc ? 'height' : 'stretch');
      let sx = 1, sy = 1, sz = 1;
      if (fit === 'height' && target.height) {
        sy = Number(target.height) / Math.max(1e-6, rawSize.y);
        sx = sy; sz = sy;
      } else if (fit === 'length' && target.length) {
        sz = Number(target.length) / Math.max(1e-6, rawSize.z);
        sx = sz; sy = sz;
      } else {
        if (target.width) sx = Number(target.width) / Math.max(1e-6, rawSize.x);
        if (target.height) sy = Number(target.height) / Math.max(1e-6, rawSize.y);
        if (target.length) sz = Number(target.length) / Math.max(1e-6, rawSize.z);
      }
      if (!isFinite(sx) || !isFinite(sy) || !isFinite(sz) || sx <= 0 || sy <= 0 || sz <= 0) {
        throw new Error('ModelAdapter: invalid scale for ' + entry.id);
      }
      const scaleMul = Number(options.scale != null ? options.scale : entry.scale);
      if (isFinite(scaleMul) && scaleMul > 0 && scaleMul !== 1) {
        sx *= scaleMul; sy *= scaleMul; sz *= scaleMul;
      }

      const fitGroup = new THREE.Group();
      fitGroup.name = 'ModelAdapterFit';
      fitGroup.add(orient);
      fitGroup.scale.set(sx, sy, sz);
      fitGroup.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(fitGroup);
      const center = scaledBox.getCenter(new THREE.Vector3());
      const bottomY = (options.bottomY != null && isFinite(options.bottomY))
        ? Number(options.bottomY) : 0;
      // 3) Align the Box3 bottom to bottomY (0 by default; callers preserving an
      // existing ground offset pass -offset). XZ is centred by default; anchored
      // props such as the pole-based streetlamp keep their authored XZ origin.
      const centerXZ = options.centerXZ != null
        ? !!options.centerXZ
        : entry.centerXZ !== false;
      fitGroup.position.set(
        centerXZ ? -center.x : 0,
        bottomY - scaledBox.min.y,
        centerXZ ? -center.z : 0
      );

      container = new THREE.Group();
      container.name = 'ModelAdapter_' + entry.id;
      container.userData.modelAdapter = { id: entry.id, type: type, path: entry.path };
      container.add(fitGroup);
      mount.add(container);
      mount.updateMatrixWorld(true);

      // 4) Car wheels: pivot separated wheels for steering/spinning; merged
      // meshes simply return an empty wheel list and still render via fallback.
      let wheels = [], steerPivots = [];
      if (type === 'car') {
        const wheelInfo = buildWheelPivots(clone, entry, container);
        wheels = wheelInfo.wheels;
        steerPivots = wheelInfo.steerPivots;
      }
      // Optional dynamic flag for props that bob/move (floating trawlers).
      if (isProp && options.dynamic) {
        container.traverse(function (o) {
          o.userData = o.userData || {};
          o.userData.dynamic = true;
        });
      }

      // 5) NPC rig: clone skeleton, attach AnimationMixer with Idle/Walk/Run.
      let mixer = null;
      let actions = null;
      let currentState = null;
      let current = null;
      if (isNpc) {
        if (!THREE.AnimationMixer) throw new Error('ModelAdapter: AnimationMixer unavailable');
        mixer = new THREE.AnimationMixer(clone);
        actions = resolveNpcActions(entry, template, mixer);
      }

      handle = {
        attached: true,
        type: type,
        id: entry.id,
        entry: entry,
        rootGroup: rootGroup,
        mount: mount,
        container: container,
        model: clone,
        wheels: wheels,
        steerPivots: steerPivots,
        mixer: mixer,
        actions: actions,
        current: null,
        speed: 0,
        runThreshold: options.runThreshold != null ? Number(options.runThreshold) : 3.2,
        entity: options.entity || null,
        enabled: true,
        _hidden: [],
        _stateName: null
      };

      function applyAction(stateName, speed) {
        if (!mixer || !actions) return;
        const next = actions[stateName] || actions.Idle || actions.Walk;
        if (!next) return;
        const changed = handle._stateName !== stateName || handle.current !== next;
        const a = next.action;
        if (changed) {
          // Fade out every other state action.
          for (const key in actions) {
            const other = actions[key];
            if (!other || other === next) continue;
            if (other.action.isRunning()) other.action.fadeOut(0.18);
            else other.action.stop();
          }
          a.reset();
          a.enabled = true;
          if (next.freeze) {
            a.setEffectiveTimeScale(0);
            a.setEffectiveWeight(1);
            a.play();
          } else {
            a.setEffectiveTimeScale(next.timeScale);
            a.setEffectiveWeight(1);
            a.fadeIn(next.fade).play();
          }
          handle._stateName = stateName;
          handle.current = next;
        }
        if (next.freeze) {
          a.setEffectiveTimeScale(0);
        } else {
          const s = Math.abs(Number(speed) || 0);
          const ref = stateName === 'Run' ? 4.5 : 1.6;
          const mul = Math.max(0.65, Math.min(1.65, s / ref));
          a.setEffectiveTimeScale(next.timeScale * mul);
        }
      }

      handle.setSpeed = function (speed) {
        const s = Math.abs(Number(speed) || 0);
        handle.speed = s;
        if (!mixer || !actions) return;
        const stateName = s <= 0.15 ? 'Idle' : (s > handle.runThreshold ? 'Run' : 'Walk');
        applyAction(stateName, s);
      };

      handle.setVisible = function (visible) {
        if (container) container.visible = !!visible;
        handle.enabled = !!visible;
        if (!visible) {
          if (mixer) mixer.stopAllAction();
          handle._stateName = null;
          handle.current = null;
        }
      };

      handle.setEnabled = function (enabled) {
        handle.setVisible(enabled !== false);
      };

      handle.detach = function (restoreProcedural) {
        const idx = state.instances.indexOf(handle);
        if (idx >= 0) state.instances.splice(idx, 1);
        if (mixer) mixer.stopAllAction();
        if (container && container.parent) container.parent.remove(container);
        if (restoreProcedural !== false) {
          for (let i = 0; i < handle._hidden.length; i++) {
            const h = handle._hidden[i];
            if (h && h.child) h.child.visible = h.visible;
          }
        }
        handle.attached = false;
        handle.enabled = false;
      };

      handle.update = function (dt) {
        if (!handle.attached || !handle.enabled) return;
        if (mixer && rootGroup.visible) mixer.update(dt);
        if (steerPivots && steerPivots.length && handle.entity &&
            typeof handle.entity.steerSmoothed === 'number') {
          const steer = -handle.entity.steerSmoothed * 0.42;
          for (let i = 0; i < steerPivots.length; i++) {
            if (steerPivots[i].userData.isFront) steerPivots[i].rotation.y = steer;
          }
        }
      };

      // 6) Only after the model is fully built, hide the old procedural/baked
      // visual children (never touch rootGroup transforms or colliders). Mark
      // the hidden originals dynamic so StaticBatcher (which ignores visible)
      // never merges them back into a visible batch; model meshes stay static
      // and can still be batched unless explicitly requested dynamic.
      hidden = [];
      for (let i = 0; i < rootGroup.children.length; i++) {
        const child = rootGroup.children[i];
        if (child === container) continue;
        hidden.push({ child: child, visible: child.visible });
        child.visible = false;
        child.traverse(function (o) {
          o.userData = o.userData || {};
          o.userData.dynamic = true;
        });
      }
      handle._hidden = hidden;

      if (isNpc) handle.setSpeed(options.speed != null ? options.speed : 0);
      state.instances.push(handle);
      return handle;
    } catch (err) {
      recordError(err);
      if (container && container.parent) container.parent.remove(container);
      for (let i = 0; i < hidden.length; i++) {
        if (hidden[i] && hidden[i].child) hidden[i].child.visible = hidden[i].visible;
      }
      return null;
    }
  }

  function update(dt) {
    if (!state.instances.length) return;
    const step = Math.max(0, Math.min(0.1, Number(dt) || 0));
    state.frame = (state.frame || 0) + 1;
    const cam = CC.Game && CC.Game.camera && CC.Game.camera.position;
    const cx = cam ? cam.x : 0;
    const cz = cam ? cam.z : 0;
    const hasCam = !!cam;
    for (let i = state.instances.length - 1; i >= 0; i--) {
      const h = state.instances[i];
      if (!h || !h.attached || h.type === 'prop' || typeof h.update !== 'function') continue;
      // NPC animation LOD: the crowd has ~300 skinned rigs. Updating every
      // mixer every frame is wasted work for distant silhouettes, so throttle
      // mixer advancement by distance and coalesce the skipped time.
      if (hasCam && h.type === 'npc' && h.mixer && h.enabled && h.rootGroup && h.rootGroup.visible) {
        const ep = (h.entity && h.entity.position) || h.rootGroup.position;
        const dx = ep.x - cx, dz = ep.z - cz;
        const d2 = dx * dx + dz * dz;
        const phase = state.frame + i;
        let skip = false;
        if (d2 > 85 * 85) skip = (phase & 3) !== 0;
        else if (d2 > 40 * 40) skip = (phase & 1) !== 0;
        if (skip) {
          h._lodDt = Math.min(0.1, (h._lodDt || 0) + step);
          continue;
        }
        const lodDt = h._lodDt ? Math.min(0.1, h._lodDt + step) : step;
        h._lodDt = 0;
        h.update(lodDt);
        continue;
      }
      h.update(step);
    }
  }

  const ModelAdapter = CC.ModelAdapter = {
    available: false,
    loaded: false,
    manifest: [],
    entries: [],
    templates: state.templates,
    errors: state.errors,
    lastError: '',
    manifestUrl: MANIFEST_URL,
    night: 0,
    lampMaterials: state.lampMaterials,
    preload: preload,
    attachNormalizedModel: attachNormalizedModel,
    attachNormalizedProp: attachNormalizedModel,
    setNight: setNight,
    update: update,
    recordError: recordError,
    entriesFor: entriesFor,
    pickEntry: pickEntry,
    instances: state.instances
  };
  // Also expose the requested named function directly for other modules/tests.
  CC.attachNormalizedModel = attachNormalizedModel;
  CC.attachNormalizedProp = attachNormalizedModel;
  window.attachNormalizedModel = attachNormalizedModel;
  window.attachNormalizedProp = attachNormalizedModel;
})();
