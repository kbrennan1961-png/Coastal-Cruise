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
  const CAR_PACK_URL = 'js/CarModelAssets.js';
  const DRACO_DECODER_PATH = 'js/vendor/draco/';

  const state = {
    manifest: [],
    templates: Object.create(null),
    instances: [],
    errors: [],
    preloadPromise: null,
    carPackPromise: null,
    dracoLoader: null,
    npcCursor: 0,
    propCursor: 0,
    lampMaterials: [],
    night: 0,
    instanceQueues: Object.create(null),
    instancedMeshes: [],
    cullTimer: 0,
    instanceStats: Object.create(null),
    instanceTotal: 0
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

  // Keep embedded pack metadata aligned with the normalized animal scale and
  // shared quad walk clips. Pack metadata normally wins over the JSON manifest,
  // so these canonical overrides are applied to both sources at load time.
  const ANIMAL_ENTRY_FIXES = {
    psx_dog_shepherd: { target: { height: 0.62 }, fit: 'height' },
    psx_dog_black: { target: { height: 0.55 }, fit: 'height' },
    psx_gull: { target: { height: 0.45 }, fit: 'height' },
    psx_duck: { target: { height: 0.32 }, fit: 'height' },
    psx_alligator: { target: { height: 0.62 }, fit: 'height' },
    psx_rabbit: { target: { height: 0.36 }, fit: 'height' },
    psx_fox: { target: { height: 0.32 }, fit: 'height' },
    itch_farm_cow: { target: { height: 1.45 }, fit: 'height' },
    itch_farm_horse: { target: { height: 1.65 }, fit: 'height' },
    itch_farm_llama: {
      target: { height: 1.70 }, fit: 'height',
      animationSource: 'itch_farm_cow', idleFromSelf: true,
      clips: { Idle: 'Idle', Walk: 'Walk', Run: 'Run' }
    },
    itch_farm_sheep: {
      target: { height: 0.95 }, fit: 'height',
      animationSource: 'itch_farm_cow', idleFromSelf: true,
      clips: { Idle: 'Idle', Walk: 'Walk', Run: 'Run' }
    },
    itch_farm_pig: {
      target: { height: 0.82 }, fit: 'height',
      animationSource: 'itch_farm_cow', idleFromSelf: true,
      clips: { Idle: 'Idle', Walk: 'Walk', Run: 'Run' }
    },
    itch_farm_pug: {
      target: { height: 0.35 }, fit: 'height',
      animationSource: 'itch_farm_cow', idleFromSelf: true,
      clips: { Idle: 'Idle', Walk: 'Walk', Run: 'Run' }
    }
  };
  function applyAnimalEntryFix(e) {
    if (!e || !e.id) return e;
    const fix = ANIMAL_ENTRY_FIXES[e.id];
    if (!fix) return e;
    if (fix.target) e.target = Object.assign({}, fix.target);
    if (fix.fit) e.fit = fix.fit;
    if (fix.animationSource) e.animationSource = fix.animationSource;
    if (fix.idleFromSelf) e.idleFromSelf = true;
    if (fix.clips) e.clips = Object.assign({}, fix.clips);
    return e;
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
      const yaw = e.yRotationOffset != null ? e.yRotationOffset
        : (e.frontYawOffset != null ? e.frontYawOffset : 0);
      e.yRotationOffset = Number(yaw) || 0;
      e.frontYawOffset = Number(e.frontYawOffset != null ? e.frontYawOffset : e.yRotationOffset) || 0;
      applyAnimalEntryFix(e);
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

  // Some downloaded rigs only ship a T/A-pose (or a zero-length Mixamo clip).
  // Build lightweight looping Idle/Walk/Run quaternion clips from the rig's
  // rest pose so the same mixer/state logic drives them. Only limbs present on
  // the skeleton get tracks; unknown rigs simply fall back to authored clips.
  function buildSyntheticClips(scene, entry) {
    const rigCfg = entry && entry.rig;
    if (!rigCfg || !THREE.AnimationClip || !THREE.QuaternionKeyframeTrack) return [];
    const rig = String(rigCfg.type || '').toLowerCase();
    if (rig !== 'mixamo' && rig !== 'friendly') return [];
    const bones = [];
    scene.traverse(function (o) { if (o && o.isBone) bones.push(o); });
    if (!bones.length) return [];
    function findBone(rx) {
      for (let i = 0; i < bones.length; i++) if (rx.test(bones[i].name || '')) return bones[i];
      return null;
    }
    const AXIS_X = new THREE.Vector3(1, 0, 0);
    const AXIS_Z = new THREE.Vector3(0, 0, 1);
    function qX(a) { return new THREE.Quaternion().setFromAxisAngle(AXIS_X, a); }
    function qZ(a) { return new THREE.Quaternion().setFromAxisAngle(AXIS_Z, a); }
    function qXZ(x, z) { return qX(x).multiply(qZ(z)); }
    let trackPlan = [];
    if (rig === 'mixamo') {
      const matches = {
        leftArm: /mixamorig[:_-]?LeftArm/i,
        rightArm: /mixamorig[:_-]?RightArm/i,
        leftForeArm: /mixamorig[:_-]?LeftForeArm/i,
        rightForeArm: /mixamorig[:_-]?RightForeArm/i,
        leftHand: /mixamorig[:_-]?LeftHand\b/i,
        rightHand: /mixamorig[:_-]?RightHand\b/i,
        leftUpLeg: /mixamorig[:_-]?LeftUpLeg/i,
        rightUpLeg: /mixamorig[:_-]?RightUpLeg/i,
        leftLeg: /mixamorig[:_-]?LeftLeg/i,
        rightLeg: /mixamorig[:_-]?RightLeg/i
      };
      const keys = Object.keys(matches);
      const found = {};
      for (let i = 0; i < keys.length; i++) {
        const b = findBone(matches[keys[i]]);
        if (b) found[keys[i]] = b;
      }
      if (!found.leftArm || !found.rightArm || !found.leftUpLeg || !found.rightUpLeg) return [];
      trackPlan = [];
      const tracked = ['leftArm', 'rightArm', 'leftForeArm', 'rightForeArm',
        'leftUpLeg', 'rightUpLeg', 'leftLeg', 'rightLeg'];
      for (let i = 0; i < tracked.length; i++) {
        const k = tracked[i];
        if (found[k]) trackPlan.push({ key: k, bone: found[k], rest: found[k].quaternion.clone() });
      }
      // Solve arm-down/swing rotations in world space from each rig's actual
      // rest-pose bone orientations. A fixed local-axis rotation works for
      // some Mixamo exports but leaves T-pose PSX characters (citizenA etc.)
      // stuck with their arms out sideways.
      scene.updateMatrixWorld(true);
      function armRestInfo(bone, child) {
        if (!bone || !child) return null;
        const wp = new THREE.Vector3(), cp = new THREE.Vector3();
        bone.getWorldPosition(wp); child.getWorldPosition(cp);
        const restDir = cp.sub(wp);
        if (restDir.lengthSq() < 1e-8) return null;
        restDir.normalize();
        const W = new THREE.Quaternion();
        bone.getWorldQuaternion(W);
        return { restDir: restDir, W: W, Winv: W.clone().invert() };
      }
      function armBaseFor(info) {
        const side = info && info.restDir.x < 0 ? -1 : 1;
        return new THREE.Vector3(side * 0.16, -1.0, 0.04).normalize();
      }
      function rotateAroundX(v, a) {
        const c = Math.cos(a), s = Math.sin(a);
        return new THREE.Vector3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
      }
      function offsetForDir(info, target) {
        const qRot = new THREE.Quaternion().setFromUnitVectors(info.restDir, target.clone().normalize());
        return info.Winv.clone().multiply(qRot).multiply(info.W);
      }
      const armInfos = {
        leftArm: armRestInfo(found.leftArm, found.leftForeArm || (found.leftArm.children || []).find(function (c) { return c.isBone; })),
        rightArm: armRestInfo(found.rightArm, found.rightForeArm || (found.rightArm.children || []).find(function (c) { return c.isBone; })),
        leftForeArm: armRestInfo(found.leftForeArm, found.leftHand || (found.leftForeArm && (found.leftForeArm.children || []).find(function (c) { return c.isBone; }))),
        rightForeArm: armRestInfo(found.rightForeArm, found.rightHand || (found.rightForeArm && (found.rightForeArm.children || []).find(function (c) { return c.isBone; })))
      };
      const armBases = {
        left: armBaseFor(armInfos.leftArm),
        right: armBaseFor(armInfos.rightArm)
      };
      const MODES = {
        Idle: { dur: 2.4, frames: 8, armSwing: 0.03, armLift: 0.02, elbow: 0.24, stride: 0.02, knee: 0.0 },
        Walk: { dur: 1.05, frames: 12, armSwing: 0.44, armLift: 0.0, elbow: 0.30, stride: 0.44, knee: 0.62 },
        Run: { dur: 0.64, frames: 10, armSwing: 0.72, armLift: 0.04, elbow: 0.62, stride: 0.76, knee: 1.0 }
      };
      function makePose(m) {
        return function (phase) {
          const s = Math.sin(phase);
          const breath = Math.sin(phase * 2);
          const idle = m.stride < 0.1;
          const out = {};
          const armBase = idle ? m.armLift * breath : 0;
          const aL = -m.armSwing * s + armBase;
          const aR = m.armSwing * s - armBase;
          if (armInfos.leftArm && armInfos.leftForeArm) {
            out.leftArm = offsetForDir(armInfos.leftArm, rotateAroundX(armBases.left, aL));
            out.leftForeArm = offsetForDir(armInfos.leftForeArm,
              rotateAroundX(armBases.left, aL - m.elbow - (idle ? 0.03 * breath : 0.16 * Math.max(0, -s))));
            out.rightArm = offsetForDir(armInfos.rightArm, rotateAroundX(armBases.right, aR));
            out.rightForeArm = offsetForDir(armInfos.rightForeArm,
              rotateAroundX(armBases.right, aR - m.elbow - (idle ? 0.03 * breath : 0.16 * Math.max(0, s))));
          } else {
            const armDown = 1.42;
            out.leftArm = qXZ(armDown, aL);
            out.rightArm = qXZ(armDown, aR);
            out.leftForeArm = qZ(m.elbow + (idle ? 0.03 * breath : 0.16 * Math.max(0, -s)));
            out.rightForeArm = qZ(m.elbow + (idle ? 0.03 * breath : 0.16 * Math.max(0, s)));
          }
          out.leftUpLeg = qX(m.stride * s);
          out.rightUpLeg = qX(-m.stride * s);
          out.leftLeg = qX(-m.knee * Math.max(0, -s));
          out.rightLeg = qX(-m.knee * Math.max(0, s));
          return out;
        };
      }
      const clips = [];
      for (const stateName in MODES) {
        const m = MODES[stateName];
        const poseFn = makePose(m);
        clips.push(sampleSyntheticClip('Synthetic' + stateName, m.dur, m.frames, trackPlan, poseFn));
      }
      return clips;
    }
    // 'friendly' (secretary): authored A-pose; upper arms/thighs swing around
    // local X, shins bend backward with +X and forearms forward with +X.
    const found = {
      leftArm: findBone(/upper_armL/i),
      rightArm: findBone(/upper_armR/i),
      leftForeArm: findBone(/forearmL/i),
      rightForeArm: findBone(/forearmR/i),
      leftUpLeg: findBone(/thighL/i),
      rightUpLeg: findBone(/thighR/i),
      leftLeg: findBone(/shinL/i),
      rightLeg: findBone(/shinR/i)
    };
    if (!found.leftArm || !found.rightArm || !found.leftUpLeg || !found.rightUpLeg) return [];
    trackPlan = [];
    for (const k in found) {
      if (found[k]) trackPlan.push({ key: k, bone: found[k], rest: found[k].quaternion.clone() });
    }
    const MODES = {
      Idle: { dur: 2.6, frames: 8, armSwing: 0.02, stride: 0.015, knee: 0.0, elbow: 0.05 },
      Walk: { dur: 1.08, frames: 12, armSwing: 0.32, stride: 0.46, knee: 0.56, elbow: 0.16 },
      Run: { dur: 0.68, frames: 10, armSwing: 0.55, stride: 0.7, knee: 0.86, elbow: 0.48 }
    };
    function makeFriendlyPose(m) {
      return function (phase) {
        const s = Math.sin(phase);
        const breath = Math.sin(phase * 2);
        const idle = m.stride < 0.1;
        const out = {};
        const arm = idle ? m.armSwing * breath : m.armSwing * s;
        out.leftArm = qX(arm);
        out.rightArm = qX(-arm);
        out.leftForeArm = qX(m.elbow + (idle ? 0.02 * breath : 0.12 * Math.max(0, s)));
        out.rightForeArm = qX(m.elbow + (idle ? 0.02 * breath : 0.12 * Math.max(0, -s)));
        out.leftUpLeg = qX(-m.stride * s);
        out.rightUpLeg = qX(m.stride * s);
        out.leftLeg = qX(m.knee * Math.max(0, -s));
        out.rightLeg = qX(m.knee * Math.max(0, s));
        return out;
      };
    }
    const clips = [];
    for (const stateName in MODES) {
      const m = MODES[stateName];
      clips.push(sampleSyntheticClip('Synthetic' + stateName, m.dur, m.frames, trackPlan, makeFriendlyPose(m)));
    }
    return clips;

    function sampleSyntheticClip(name, duration, frames, plan, poseFn) {
      const times = [];
      for (let i = 0; i <= frames; i++) times.push((duration * i) / frames);
      const samples = [];
      for (let i = 0; i < frames; i++) samples.push(poseFn((i / frames) * Math.PI * 2));
      samples.push(samples[0]);
      const tracks = [];
      for (let p = 0; p < plan.length; p++) {
        const part = plan[p];
        const values = [];
        for (let i = 0; i < samples.length; i++) {
          const off = samples[i] && samples[i][part.key];
          const q = off ? part.rest.clone().multiply(off) : part.rest;
          values.push(q.x, q.y, q.z, q.w);
        }
        tracks.push(new THREE.QuaternionKeyframeTrack(part.bone.name + '.quaternion', times, values));
      }
      return new THREE.AnimationClip(name, duration, tracks);
    }
  }

  // Add a shared emissive bulb at the lamp head so every Sketchfab
  // streetlight visibly turns on at dusk even when its texture has no
  // emissive map. The material is registered for ModelAdapter.setNight().
  function addStreetlightBulb(scene, template, entry) {
    if (!scene) return;
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    if (box.isEmpty() || !isFinite(box.min.x) || !isFinite(box.max.y)) return;
    const size = box.getSize(new THREE.Vector3());
    const topCut = box.max.y - Math.max(0.2, size.y * 0.22);
    let sx = 0, sz = 0, count = 0;
    const v = new THREE.Vector3();
    scene.traverse(function (node) {
      if (!node.isMesh || !node.geometry || !node.geometry.attributes.position) return;
      const pos = node.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 600));
      for (let i = 0; i < pos.count; i += step) {
        v.fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld);
        if (v.y >= topCut) { sx += v.x; sz += v.z; count++; }
      }
    });
    const bx = count ? sx / count : 0;
    const bz = count ? sz / count : 0;
    const by = box.max.y - Math.max(0.04, size.y * 0.035);
    const radius = Math.max(0.05, Math.min(Math.max(size.x, size.z), size.y) * 0.055);
    const mat = new THREE.MeshStandardMaterial({
      name: 'streetlight_bulb_emissive',
      color: 0xfff3d0,
      emissive: 0xffd27a,
      emissiveIntensity: LAMP_DAY_INTENSITY,
      roughness: 0.35,
      metalness: 0,
      flatShading: true
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), mat);
    bulb.name = 'StreetlightBulb';
    bulb.position.set(bx, by, bz);
    bulb.castShadow = false;
    bulb.receiveShadow = false;
    scene.add(bulb);
    if (state.lampMaterials.indexOf(mat) < 0) state.lampMaterials.push(mat);
    template.bulb = bulb;
    template.bulbMaterial = mat;
  }

  // Billboards authored as crossed cards have one normal per card, so the
  // same sun/hemisphere light paints the panels at different brightnesses.
  // Point every foliage-card normal up instead; the painted PSX texture then
  // shades uniformly from any camera angle and matches the terrain palette.
  function flattenFoliageNormals(scene) {
    scene.traverse(function (node) {
      if (!node.isMesh || !node.geometry || !node.geometry.attributes) return;
      const nor = node.geometry.attributes.normal;
      if (!nor) return;
      for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 1, 0);
      nor.needsUpdate = true;
      node.geometry.computeBoundingSphere();
    });
  }

  function prepareTemplate(entry, gltf) {
    const scene = gltf.scene || (gltf.scenes && gltf.scenes[0]);
    if (!scene) throw new Error('ModelAdapter: glTF has no scene (' + entry.path + ')');
    scene.updateMatrixWorld(true);
    patchTemplateMaterials(scene);
    if (entry.foliageCard) flattenFoliageNormals(scene);
    if (entry.type === 'prop') simplifyPropMaterials(scene);
    let animations = gltf.animations || [];
    if (entry.rig) {
      const synthetic = buildSyntheticClips(scene, entry);
      if (synthetic.length) animations = animations.concat(synthetic);
    }
    const template = {
      entry: entry,
      scene: scene,
      animations: animations,
      clipsByName: (function () {
        const map = Object.create(null);
        animations.forEach(function (clip) { map[clip.name] = clip; });
        return map;
      })()
    };
    const propKinds = Array.isArray(entry.propKinds) ? entry.propKinds : [];
    const isStreetlight = entry.category === 'streetlight' ||
      propKinds.indexOf('streetlamp') >= 0 || propKinds.indexOf('streetlight') >= 0;
    if (entry.type === 'prop' && isStreetlight) {
      const mats = [];
      scene.traverse(function (node) {
        if (!node.isMesh && !node.isSkinnedMesh) return;
        const arr = Array.isArray(node.material) ? node.material : [node.material];
        arr.forEach(function (mat) {
          if (!mat || !mat.isMaterial) return;
          const nodeName = String(node.name || '');
          const namedLamp = /bulb|lamp|light|glow|emissive/i.test(nodeName) &&
            !/pole|arm|post/i.test(nodeName);
          const hasEmissive = !!mat.emissiveMap ||
            !!(mat.emissive && (mat.emissive.r || mat.emissive.g || mat.emissive.b));
          if (!hasEmissive && !namedLamp) return;
          if (mats.indexOf(mat) < 0) mats.push(mat);
          if (state.lampMaterials.indexOf(mat) < 0) state.lampMaterials.push(mat);
          applyNightToMaterial(mat, state.night);
        });
      });
      addStreetlightBulb(scene, template, entry);
      template.lampMaterials = mats;
      const Adapter = CC.ModelAdapter;
      if (Adapter) Adapter.lampMaterials = state.lampMaterials;
    }
    return template;
  }

  function decodePackDataUri(uri) {
    const comma = uri.indexOf(',');
    if (comma < 0) throw new Error('ModelAdapter: invalid pack data URI');
    const raw = atob(uri.slice(comma + 1));
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes.buffer;
  }

  // Load the generated classic script on demand so no index.html change is
  // required; unlike fetch(), this also works from file://. The script only
  // registers CC.CarModelPack and performs no I/O.
  function ensureCarPack() {
    if (CC.CarModelPack) return Promise.resolve(CC.CarModelPack);
    if (state.carPackPromise) return state.carPackPromise;
    state.carPackPromise = new Promise(function (resolve) {
      if (typeof document === 'undefined' || !document.createElement) {
        resolve(null);
        return;
      }
      const script = document.createElement('script');
      script.src = CAR_PACK_URL;
      script.async = false;
      script.onload = function () {
        if (CC.CarModelPack) resolve(CC.CarModelPack);
        else {
          recordError(new Error('ModelAdapter: car pack did not register'));
          resolve(null);
        }
      };
      script.onerror = function () {
        recordError(new Error('ModelAdapter: failed to load ' + CAR_PACK_URL));
        resolve(null);
      };
      (document.head || document.documentElement).appendChild(script);
    });
    return state.carPackPromise;
  }

  function packUriForEntry(entry) {
    const packs = [CC.NpcModelPack, CC.CarModelPack];
    for (let i = 0; i < packs.length; i++) {
      const pack = packs[i];
      if (pack && pack.models && pack.models[entry.id]) return pack.models[entry.id];
    }
    return null;
  }

  function loadEntry(entry) {
    return new Promise(function (resolve) {
      let loader;
      try { loader = makeLoader(); }
      catch (err) { recordError(err); resolve(null); return; }
      function onGltf(gltf) {
        try {
          const template = prepareTemplate(entry, gltf);
          state.templates[entry.id] = template;
          resolve(template);
        } catch (err) {
          recordError(err);
          resolve(null);
        }
      }
      function onError(err) {
        recordError(err || new Error('ModelAdapter: failed to load ' + entry.path));
        resolve(null);
      }
      // Embedded NPC and car GLBs use the exact same bytes offline and online.
      // Props without an embedded entry retain their original HTTP-only path.
      const packUri = packUriForEntry(entry);
      if (packUri) {
        try {
          loader.parse(decodePackDataUri(packUri), '', onGltf, onError);
        } catch (err) {
          onError(err);
        }
        return;
      }
      loader.load(entry.path, onGltf, undefined, onError);
    });
  }

  function preload() {
    if (state.preloadPromise) return state.preloadPromise;
    state.preloadPromise = (async function () {
      const carPackReady = ensureCarPack();
      let fetched = [];
      if (window.location && window.location.protocol !== 'file:') {
        try {
          const res = await fetch(MANIFEST_URL, { cache: 'no-store' });
          if (!res.ok) throw new Error('ModelAdapter: manifest HTTP ' + res.status);
          fetched = normalizeManifest(await res.json());
        } catch (err) {
          recordError(err);
          fetched = [];
        }
      }
      await carPackReady;
      // Merge every embedded entry, regardless of type. Pack metadata wins over
      // a fetched entry with the same ID; unembedded props stay HTTP-only.
      let pack = [];
      const rawPacks = [CC.NpcModelPack, CC.CarModelPack];
      for (let p = 0; p < rawPacks.length; p++) {
        const rawPack = rawPacks[p];
        if (!rawPack || !Array.isArray(rawPack.entries)) continue;
        pack = pack.concat(normalizeManifest(rawPack.entries.map(function (e) {
          return Object.assign({}, e);
        })));
      }
      let manifest = fetched;
      if (pack.length) {
        const packIds = Object.create(null);
        for (let i = 0; i < pack.length; i++) packIds[pack[i].id] = true;
        manifest = fetched.filter(function (e) {
          return !packIds[e.id];
        }).concat(pack);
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
      // Vehicle kinds map onto manifest vehicleKinds. Police livery requests
      // match entries tagged 'police'; kinds with no low-poly counterpart keep
      // their existing embedded/procedural visual.
      const kind = String(options.variant === 'police'
        ? 'police' : (options.kind || options.key || 'car'));
      const matching = list.filter(function (entry) {
        return !Array.isArray(entry.vehicleKinds) || entry.vehicleKinds.indexOf(kind) >= 0;
      });
      if (!matching.length) return [];
      list = matching;
    } else if (type === 'npc') {
      const modelRole = options.modelRole;
      if (modelRole) {
        // Explicit visual variant/animal pools (woman, child, dog, gull, ...):
        // only entries tagged for that exact model role are eligible.
        list = list.filter(function (entry) {
          return Array.isArray(entry.roles) && entry.roles.indexOf(modelRole) >= 0;
        });
      } else if (options.role) {
        const role = options.role;
        const matching = list.filter(function (entry) {
          return !Array.isArray(entry.roles) || entry.roles.indexOf(role) >= 0;
        });
        if (matching.length) list = matching;
      } else {
        // Default humanoid pool: entries without roles (tagged variants and
        // animals must be requested explicitly via modelRole/modelId).
        list = list.filter(function (entry) { return !Array.isArray(entry.roles); });
      }
    } else if (type === 'prop') {
      const category = options.category;
      const kind = options.kind || options.propKind;
      if (category) {
        list = list.filter(function (entry) {
          if (entry.category === category) return true;
          return Array.isArray(entry.propKinds) && entry.propKinds.indexOf(category) >= 0;
        });
      }
      if (kind) {
        list = list.filter(function (entry) {
          if (Array.isArray(entry.propKinds)) return entry.propKinds.indexOf(kind) >= 0;
          return entry.category === kind;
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
    else if (type === 'prop') seed = (options.category || '') + '|' + (options.kind || 'prop') + '|' + (state.propCursor++);
    else seed = (options.modelRole || options.role || 'walk') + '|' + (state.npcCursor++);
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

  // Separate Sketchfab exports of the same character can share bone names and
  // hierarchy while keeping different rest offsets/rotations (e.g. the walk
  // and idle PS1 character GLBs). Applying the source clip verbatim then
  // teleports and stretches the borrowed skeleton. Rebase every track onto the
  // destination rig's rest transforms so borrowed walk/run cycles stay in place.
  function restTransformMap(root) {
    const map = Object.create(null);
    if (!root) return map;
    root.traverse(function (node) {
      if (!node.name || map[node.name]) return;
      map[node.name] = {
        position: node.position.clone(),
        quaternion: node.quaternion.clone(),
        scale: node.scale.clone()
      };
    });
    return map;
  }

  function templateRestTransforms(template) {
    if (!template.restTransforms) template.restTransforms = restTransformMap(template.scene);
    return template.restTransforms;
  }

  function retargetClip(clip, sourceTemplate, targetTemplate) {
    if (!clip || !sourceTemplate || !targetTemplate || !sourceTemplate.scene || !targetTemplate.scene) return clip;
    const srcRest = templateRestTransforms(sourceTemplate);
    const dstRest = templateRestTransforms(targetTemplate);
    const tracks = [];
    for (let i = 0; i < clip.tracks.length; i++) {
      const track = clip.tracks[i];
      const trackName = track && track.name;
      if (!trackName) continue;
      const cut = trackName.lastIndexOf('.');
      if (cut < 0) continue;
      const nodeName = trackName.slice(0, cut);
      const prop = trackName.slice(cut + 1);
      const sr = srcRest[nodeName];
      const dr = dstRest[nodeName];
      if (!sr || !dr) continue;
      const srcVals = track.values;
      const times = Array.prototype.slice.call(track.times);
      if (prop === 'quaternion') {
        const qSrcInv = sr.quaternion.clone().invert();
        const qAnim = new THREE.Quaternion();
        const qOut = new THREE.Quaternion();
        const out = new Float32Array(srcVals.length);
        for (let k = 0; k < srcVals.length; k += 4) {
          qAnim.set(srcVals[k], srcVals[k + 1], srcVals[k + 2], srcVals[k + 3]);
          qOut.copy(qAnim).multiply(qSrcInv).multiply(dr.quaternion);
          out[k] = qOut.x; out[k + 1] = qOut.y; out[k + 2] = qOut.z; out[k + 3] = qOut.w;
        }
        tracks.push(new THREE.QuaternionKeyframeTrack(nodeName + '.quaternion', times, out));
      } else if (prop === 'position') {
        const out = new Float32Array(srcVals.length);
        for (let k = 0; k < srcVals.length; k += 3) {
          out[k] = dr.position.x + (srcVals[k] - sr.position.x);
          out[k + 1] = dr.position.y + (srcVals[k + 1] - sr.position.y);
          out[k + 2] = dr.position.z + (srcVals[k + 2] - sr.position.z);
        }
        tracks.push(new THREE.VectorKeyframeTrack(nodeName + '.position', times, out));
      } else if (prop === 'scale') {
        const out = new Float32Array(srcVals.length);
        for (let k = 0; k < srcVals.length; k += 3) {
          out[k] = dr.scale.x * (sr.scale.x ? srcVals[k] / sr.scale.x : 1);
          out[k + 1] = dr.scale.y * (sr.scale.y ? srcVals[k + 1] / sr.scale.y : 1);
          out[k + 2] = dr.scale.z * (sr.scale.z ? srcVals[k + 2] / sr.scale.z : 1);
        }
        tracks.push(new THREE.VectorKeyframeTrack(nodeName + '.scale', times, out));
      }
    }
    if (!tracks.length) return clip;
    return new THREE.AnimationClip(clip.name, clip.duration, tracks);
  }

  function isAnimalModelEntry(entry, options) {
    const id = String((entry && entry.id) || (options && options.modelId) || '');
    const roles = entry && Array.isArray(entry.roles) ? entry.roles.join(' ') : '';
    const role = String((options && options.modelRole) || (entry && entry.modelRole) || roles || '');
    return /(dog|cat|rabbit|fox|gull|duck|alligator|farm|animal|pigeon)/i.test(id + ' ' + role);
  }

  // Some animal GLBs (the low-poly fox and alligator) ship a fully skinned
  // skeleton with no animation clips. Drive their limb bones procedurally so
  // they articulate while walking instead of sliding rigidly across the ground.
  function buildProceduralQuadruped(root) {
    if (!root || !THREE) return null;
    root.updateMatrixWorld(true);
    const bones = [];
    root.traverse(function (o) { if (o && o.isBone) bones.push(o); });
    if (!bones.length) return null;
    const _cands = [
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 1)
    ];
    function worldAlignedAxis(bone, comp) {
      const wq = new THREE.Quaternion();
      bone.getWorldQuaternion(wq);
      let best = null, bestScore = -1;
      for (let i = 0; i < _cands.length; i++) {
        const dir = _cands[i].clone().applyQuaternion(wq);
        const score = Math.abs(dir[comp]);
        if (score > bestScore) {
          bestScore = score;
          best = _cands[i].clone();
          best.__dot = dir[comp];
        }
      }
      if (!best) best = new THREE.Vector3(1, 0, 0);
      if (best.__dot < 0) best.negate();
      return best.normalize();
    }
    const legs = [];
    const tails = [];
    bones.forEach(function (bone, idx) {
      const raw = String(bone.name || '');
      const clean = raw.replace(/\.\d+$/, '').replace(/_\d+$/, '');
      const low = clean.toLowerCase();
      if (/tail\d*/.test(low)) {
        const rest = bone.quaternion.clone();
        tails.push({
          bone: bone, rest: rest, axis: worldAlignedAxis(bone, 'y'),
          phase: idx * 0.57, amp: 0.16
        });
        return;
      }
      if (/(spine|torso|neck|head|shoulder|pelvis|breast|waist|root)/i.test(low)) return;
      if (!/(thigh|shin|foot|toe|upperarm|forearm|hand|leg|arm)/i.test(low)) return;
      let side = 0;
      if (/(?:^|[._-])l(?:$|[._-])/i.test(raw) || /l$/i.test(clean)) side = -1;
      else if (/(?:^|[._-])r(?:$|[._-])/i.test(raw) || /r$/i.test(clean)) side = 1;
      if (!side) return;
      const front = /front|arm|hand/i.test(low) && !/back/i.test(low);
      const upper = /upperarm|thigh/i.test(low);
      const lower = /forearm|shin|foot|toe|hand/i.test(low);
      if (!upper && !lower) return;
      let phase = (front ? 0 : Math.PI) + (side > 0 ? Math.PI : 0);
      if (lower) phase += Math.PI * 0.45;
      legs.push({
        bone: bone, rest: bone.quaternion.clone(),
        axis: worldAlignedAxis(bone, 'x'),
        phase: phase,
        amp: upper ? 0.56 : 0.30,
        lower: lower
      });
    });
    if (!legs.length && !tails.length) return null;
    return { legs: legs, tails: tails, phase: 0, speed: 0 };
  }

  const _procQ = new THREE.Quaternion();
  function updateProceduralQuadruped(rig, dt) {
    if (!rig) return;
    const speed = Math.max(0, Number(rig.speed) || 0);
    const moving = speed > 0.15;
    rig.phase += dt * (moving ? (2.5 + speed * 2.0) : 0.8);
    const blend = moving ? Math.min(1, Math.max(0.35, speed / 1.3)) : 0.10;
    for (let i = 0; i < rig.legs.length; i++) {
      const leg = rig.legs[i];
      const s = Math.sin(rig.phase + leg.phase);
      const angle = leg.lower ? Math.max(0, s) * leg.amp * blend :
        s * leg.amp * blend + Math.sin(rig.phase * 0.5 + i) * 0.015;
      _procQ.setFromAxisAngle(leg.axis, angle);
      leg.bone.quaternion.copy(leg.rest).multiply(_procQ);
    }
    for (let i = 0; i < rig.tails.length; i++) {
      const tail = rig.tails[i];
      const angle = Math.sin(rig.phase * 0.72 + tail.phase) *
        tail.amp * (0.45 + 0.55 * blend);
      _procQ.setFromAxisAngle(tail.axis, angle);
      tail.bone.quaternion.copy(tail.rest).multiply(_procQ);
    }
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
    function adaptClip(clip) {
      if (!clip || !sourceTemplate || sourceTemplate === template) return clip;
      // Clips that already belong to this template (its own idle) stay as-is.
      if (template.animations && template.animations.indexOf(clip) >= 0) return clip;
      const cache = template.retargetedClips || (template.retargetedClips = Object.create(null));
      const sourceId = (sourceTemplate.entry && sourceTemplate.entry.id) || 'source';
      const key = sourceId + '|' + clip.name;
      if (!cache[key]) cache[key] = retargetClip(clip, sourceTemplate, template);
      return cache[key];
    }
    const walkClip = adaptClip(findClip('Walk') || clips.find(function (c) { return c.duration > 0.01; }) || clips[0] || null);
    const runClip = adaptClip(findClip('Run')) || walkClip;
    let idleClip = adaptClip(findClip('Idle'));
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


  /* ---------- static GLB instancing --------------------------------------
     Foliage, street furniture and building details can number in the
     thousands. Instead of cloning a whole Object3D per placement (and
     leaning on StaticBatcher to merge them later), queue placements here and
     flush them into spatial InstancedMesh tiles once world generation ends.
     The same manifest fit/center/yRotationOffset math as
     attachNormalizedModel is used, so every asset obeys its target size. */
  const _instYAxis = new THREE.Vector3(0, 1, 0);
  const _instPos = new THREE.Vector3();
  const _instQuat = new THREE.Quaternion();
  const _instScale = new THREE.Vector3();
  const _instPlace = new THREE.Matrix4();
  const _instFinal = new THREE.Matrix4();

  function canInstance(modelId) {
    const template = state.templates[modelId];
    return !!(template && template.entry && template.entry.type === 'prop');
  }

  function normalizeScaleArg(scale) {
    if (typeof scale === 'number') {
      const s = isFinite(scale) && scale > 0 ? scale : 1;
      return _instScale.set(s, s, s);
    }
    if (Array.isArray(scale)) {
      return _instScale.set(
        isFinite(scale[0]) ? Number(scale[0]) : 1,
        isFinite(scale[1]) ? Number(scale[1]) : 1,
        isFinite(scale[2]) ? Number(scale[2]) : 1);
    }
    if (scale && typeof scale === 'object') {
      return _instScale.set(
        isFinite(scale.x) ? Number(scale.x) : 1,
        isFinite(scale.y) ? Number(scale.y) : 1,
        isFinite(scale.z) ? Number(scale.z) : 1);
    }
    return _instScale.set(1, 1, 1);
  }

  function queueInstance(modelId, x, y, z, rotation, scale) {
    if (!canInstance(modelId)) return false;
    let item;
    if (x && typeof x === 'object') {
      const t = x;
      if (t.matrix && t.matrix.isMatrix4) {
        item = { matrix: t.matrix.clone() };
      } else if (t.matrix && t.matrix.length === 16) {
        item = { matrix: new THREE.Matrix4().fromArray(t.matrix) };
      } else {
        item = {
          x: Number(t.x) || 0,
          y: Number(t.y) || 0,
          z: Number(t.z) || 0,
          rotation: Number(t.rotation != null ? t.rotation : t.rotationY) || 0,
          scale: t.scale == null ? 1 : t.scale,
          fencePanel: t.fencePanel || null
        };
      }
    } else {
      item = {
        x: Number(x) || 0,
        y: Number(y) || 0,
        z: Number(z) || 0,
        rotation: Number(rotation) || 0,
        scale: scale == null ? 1 : scale
      };
    }
    let q = state.instanceQueues[modelId];
    if (!q) q = state.instanceQueues[modelId] = [];
    q.push(item);
    return true;
  }

  function queueInstanceMatrix(modelId, matrix) {
    if (!canInstance(modelId) || !matrix) return false;
    return queueInstance(modelId, { matrix: matrix.isMatrix4 ? matrix : new THREE.Matrix4().fromArray(matrix) });
  }

  // Collapse multi-mesh instanced templates (e.g. the 11-material bench)
  // into one baked BufferGeometry per shared material. This keeps draw calls
  // low: one InstancedMesh per material per spatial tile instead of one per
  // authoring sub-mesh.
  function mergeInstanceParts(parts) {
    const byMaterial = new Map();
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part.geometry || !part.geometry.attributes || !part.geometry.attributes.position) continue;
      let bucket = byMaterial.get(part.material);
      if (!bucket) { bucket = []; byMaterial.set(part.material, bucket); }
      bucket.push(part);
    }
    const merged = [];
    byMaterial.forEach(function (list, material) {
      if (list.length === 1) { merged.push(list[0]); return; }
      let vCount = 0, iCount = 0, hasColor = false;
      for (let i = 0; i < list.length; i++) {
        const g = list[i].geometry;
        const pc = g.attributes.position.count;
        vCount += pc;
        iCount += g.index ? g.index.count : pc;
        if (g.attributes.color) hasColor = true;
      }
      const positions = new Float32Array(vCount * 3);
      const normals = new Float32Array(vCount * 3);
      const uvs = new Float32Array(vCount * 2);
      const colors = hasColor ? new Float32Array(vCount * 3) : null;
      const IndexCtor = vCount > 65535 ? Uint32Array : Uint16Array;
      const indices = new IndexCtor(iCount);
      const vec = new THREE.Vector3();
      const nrm = new THREE.Vector3();
      const nmat = new THREE.Matrix3();
      let vo = 0, io = 0;
      for (let p = 0; p < list.length; p++) {
        const part = list[p];
        const g = part.geometry;
        const pos = g.attributes.position;
        const nor = g.attributes.normal;
        const uv = g.attributes.uv;
        const col = g.attributes.color;
        nmat.getNormalMatrix(part.matrix);
        for (let i = 0; i < pos.count; i++) {
          const vi = vo + i;
          vec.fromBufferAttribute(pos, i).applyMatrix4(part.matrix);
          positions[vi * 3] = vec.x; positions[vi * 3 + 1] = vec.y; positions[vi * 3 + 2] = vec.z;
          if (nor) {
            nrm.fromBufferAttribute(nor, i).applyMatrix3(nmat).normalize();
            normals[vi * 3] = nrm.x; normals[vi * 3 + 1] = nrm.y; normals[vi * 3 + 2] = nrm.z;
          } else {
            normals[vi * 3] = 0; normals[vi * 3 + 1] = 1; normals[vi * 3 + 2] = 0;
          }
          if (uv) { uvs[vi * 2] = uv.getX(i); uvs[vi * 2 + 1] = uv.getY(i); }
          if (colors) {
            if (col) { colors[vi * 3] = col.getX(i); colors[vi * 3 + 1] = col.getY(i); colors[vi * 3 + 2] = col.getZ(i); }
            else { colors[vi * 3] = 1; colors[vi * 3 + 1] = 1; colors[vi * 3 + 2] = 1; }
          }
        }
        if (g.index) {
          for (let k = 0; k < g.index.count; k++) indices[io + k] = g.index.getX(k) + vo;
          io += g.index.count;
        } else {
          for (let k = 0; k < pos.count; k++) indices[io + k] = k + vo;
          io += pos.count;
        }
        vo += pos.count;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      if (colors) geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.setIndex(new THREE.BufferAttribute(indices, 1));
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      merged.push({
        name: material.name || list[0].name || 'merged',
        geometry: geo,
        material: material,
        matrix: new THREE.Matrix4()
      });
    });
    return merged;
  }

  function prepareInstanceTemplate(entry, template) {
    const scene = template.scene;
    scene.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(scene);
    if (rawBox.isEmpty() || !isFinite(rawBox.min.x) || !isFinite(rawBox.min.y)) return null;
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const target = entry.target || {};
    const fit = entry.fit || 'height';
    let sx = 1, sy = 1, sz = 1;
    if (fit === 'height' && target.height) {
      sy = Number(target.height) / Math.max(1e-6, rawSize.y);
      sx = sy; sz = sy;
    } else if (fit === 'length' && target.length) {
      sz = Number(target.length) / Math.max(1e-6, rawSize.z);
      sx = sz; sy = sz;
    } else if (fit === 'width' && target.width) {
      sx = Number(target.width) / Math.max(1e-6, rawSize.x);
      sy = sx; sz = sx;
    } else {
      if (target.width) sx = Number(target.width) / Math.max(1e-6, rawSize.x);
      if (target.height) sy = Number(target.height) / Math.max(1e-6, rawSize.y);
      if (target.length) sz = Number(target.length) / Math.max(1e-6, rawSize.z);
    }
    const scaleMul = Number(entry.scale);
    if (isFinite(scaleMul) && scaleMul > 0 && scaleMul !== 1) {
      sx *= scaleMul; sy *= scaleMul; sz *= scaleMul;
    }
    if (!isFinite(sx) || !isFinite(sy) || !isFinite(sz) || sx <= 0 || sy <= 0 || sz <= 0) return null;
    const scaledMin = rawBox.min.clone().multiply(new THREE.Vector3(sx, sy, sz));
    const scaledMax = rawBox.max.clone().multiply(new THREE.Vector3(sx, sy, sz));
    const center = scaledMin.clone().add(scaledMax).multiplyScalar(0.5);
    const centerXZ = entry.centerXZ !== false;
    const base = new THREE.Matrix4().makeTranslation(
      centerXZ ? -center.x : 0,
      -scaledMin.y,
      centerXZ ? -center.z : 0);
    base.multiply(new THREE.Matrix4().makeScale(sx, sy, sz));
    base.multiply(new THREE.Matrix4().makeRotationY(Number(entry.yRotationOffset) || 0));

    const parts = [];
    scene.traverse(function (node) {
      if (!node.isMesh || node.isSkinnedMesh || !node.geometry || !node.material) return;
      if (Array.isArray(node.material)) return;
      const mat = base.clone().multiply(node.matrixWorld);
      parts.push({
        name: node.name || 'mesh',
        geometry: node.geometry,
        material: node.material,
        matrix: mat
      });
    });
    return { parts: mergeInstanceParts(parts) };
  }

  function flushInstances(scene) {
    scene = scene || (CC.Game && CC.Game.scene);
    const queues = state.instanceQueues;
    const ids = Object.keys(queues);
    if (!ids.length) return 0;
    if (!scene) return 0;
    let total = 0;
    const TILE = 100000; // single InstancedMesh per model part; per-instance culling below
    for (let qi = 0; qi < ids.length; qi++) {
      const modelId = ids[qi];
      const items = queues[modelId] || [];
      const template = state.templates[modelId];
      if (!items.length || !template || !template.entry || template.entry.type !== 'prop') continue;
      const prepared = prepareInstanceTemplate(template.entry, template);
      if (!prepared || !prepared.parts.length) continue;
      const tiles = new Map();
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        let pPos = null, pQuat = null, pScale = null;
        if (item.matrix) {
          _instPlace.copy(item.matrix);
        } else {
          _instPos.set(item.x, item.y, item.z);
          _instQuat.setFromAxisAngle(_instYAxis, item.rotation || 0);
          normalizeScaleArg(item.scale);
          _instPlace.compose(_instPos, _instQuat, _instScale);
          if (item.fencePanel) {
            pPos = _instPos.clone();
            pQuat = _instQuat.clone();
            pScale = _instScale.clone();
          }
        }
        const px = _instPlace.elements[12];
        const pz = _instPlace.elements[14];
        const isPanel = !!(item && item.fencePanel);
        const key = isPanel
          ? 'f' + Math.floor(px / 160) + '|' + Math.floor(pz / 160)
          : 's';
        let bucket = tiles.get(key);
        if (!bucket) { bucket = []; tiles.set(key, bucket); }
        bucket.push({
          matrix: _instPlace.clone(), item: item,
          pos: pPos, quat: pQuat, scale: pScale
        });
      }
      tiles.forEach(function (placements, tileKey) {
        for (let pi = 0; pi < prepared.parts.length; pi++) {
          const part = prepared.parts[pi];
          const mesh = new THREE.InstancedMesh(part.geometry, part.material, placements.length);
          for (let i = 0; i < placements.length; i++) {
            const pl = placements[i];
            _instFinal.multiplyMatrices(pl.matrix, part.matrix);
            mesh.setMatrixAt(i, _instFinal);
            const panel = pl.item && pl.item.fencePanel;
            if (panel && pl.pos && pl.quat && pl.scale) {
              if (!panel.instances) panel.instances = [];
              panel.instances.push({
                mesh: mesh, index: i,
                pos: pl.pos, quat: pl.quat, scale: pl.scale,
                partMatrix: part.matrix.clone()
              });
            }
          }
          mesh.instanceMatrix.needsUpdate = true;
          mesh.castShadow = false;
          mesh.receiveShadow = true;
          mesh.frustumCulled = true;
          if (typeof mesh.computeBoundingSphere === 'function') mesh.computeBoundingSphere();
          mesh.name = 'SketchfabInstances:' + modelId + ':' + part.name + ':' + tileKey;
          mesh.userData.assetTag = 'sketchfab:' + modelId;
          mesh.userData.modelAdapterId = modelId;
          mesh.userData.distanceCull = 'model';
          if (tileKey && String(tileKey).charAt(0) === 'f') mesh.userData.hasFencePanels = true;
          scene.add(mesh);
          if (state.instancedMeshes) state.instancedMeshes.push(mesh);
        }
      });
      total += items.length;
      state.instanceStats[modelId] = (state.instanceStats[modelId] || 0) + items.length;
    }
    state.instanceQueues = Object.create(null);
    state.instanceTotal += total;
    const Adapter = CC.ModelAdapter;
    if (Adapter) {
      Adapter.instanceStats = state.instanceStats;
      Adapter.instanceTotal = state.instanceTotal;
    }
    return total;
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

      // 2) Normalize actor visuals through the shared 1 unit = 1 m utility.
      //    Pedestrians/NPCs become 1.75 m tall; standard cars 4.5 m long and
      //    larger trucks/vans/SUVs 5.5 m long. Physics groups stay untouched.
      const bottomY = (options.bottomY != null && isFinite(options.bottomY))
        ? Number(options.bottomY) : 0;
      const centerXZ = options.centerXZ != null
        ? !!options.centerXZ
        : entry.centerXZ !== false;
      const normApi = CC.ModelNormalization;
      const normSpec = normApi && normApi.resolveTarget ? normApi.resolveTarget(type, entry, options) : null;
      let fitGroup = null;
      let normResult = null;

      if (normSpec && typeof CC.normalizeVisualMesh === 'function') {
        // Wrap the authored Y-rotation in an unrotated fit group so per-axis
        // vehicle dimension targets scale along world width/height/length
        // instead of the model's pre-rotated local axes.
        fitGroup = new THREE.Group();
        fitGroup.name = 'ModelAdapterFit';
        fitGroup.add(orient);
        normResult = CC.normalizeVisualMesh(fitGroup, {
          targetSize: normSpec.targetSize,
          mode: normSpec.mode,
          targetDims: normSpec.targetDims,
          targetBottom: bottomY,
          centerXZ: centerXZ
        });
        if (!normResult) throw new Error('ModelAdapter: normalization failed for ' + entry.id);
      } else {
        const rawBox = new THREE.Box3().setFromObject(orient, type === 'npc');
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
        } else if (fit === 'width' && target.width) {
          sx = Number(target.width) / Math.max(1e-6, rawSize.x);
          sy = sx; sz = sx;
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

        fitGroup = new THREE.Group();
        fitGroup.name = 'ModelAdapterFit';
        fitGroup.add(orient);
        fitGroup.scale.set(sx, sy, sz);
        fitGroup.updateMatrixWorld(true);
        // fitGroup only scales rawBox uniformly per axis about the origin, so the
        // scaled bounds can be derived directly without a second full-mesh pass.
        const scaleVec = new THREE.Vector3(sx, sy, sz);
        const scaledMin = rawBox.min.clone().multiply(scaleVec);
        const scaledMax = rawBox.max.clone().multiply(scaleVec);
        const center = scaledMin.clone().add(scaledMax).multiplyScalar(0.5);
        // 3) Align the Box3 bottom to bottomY (0 by default; callers preserving an
        // existing ground offset pass -offset). XZ is centred by default; anchored
        // props such as the pole-based streetlamp keep their authored XZ origin.
        fitGroup.position.set(
          centerXZ ? -center.x : 0,
          bottomY - scaledMin.y,
          centerXZ ? -center.z : 0
        );
      }

      container = new THREE.Group();
      container.name = 'ModelAdapter_' + entry.id;
      container.userData.modelAdapter = { id: entry.id, type: type, path: entry.path };
      container.add(fitGroup || orient);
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
      // Animal rigs without authored animation clips receive a lightweight
      // procedural limb-bone walk driver so they still articulate.
      let mixer = null;
      let actions = null;
      let procRig = null;
      let currentState = null;
      let current = null;
      if (isNpc) {
        const sourceTemplate = (entry.animationSource && state.templates[entry.animationSource]) || null;
        const clipSource = sourceTemplate || template;
        const hasClips = !!(clipSource.animations && clipSource.animations.length);
        if (hasClips) {
          if (!THREE.AnimationMixer) throw new Error('ModelAdapter: AnimationMixer unavailable');
          mixer = new THREE.AnimationMixer(clone);
          actions = resolveNpcActions(entry, template, mixer);
          const hasActions = actions && (actions.Idle || actions.Walk || actions.Run);
          if (!hasActions) { mixer = null; actions = null; }
        }
        if (!mixer && isAnimalModelEntry(entry, options)) {
          procRig = buildProceduralQuadruped(clone);
        }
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
        _procRig: procRig,
        current: null,
        speed: 0,
        runThreshold: options.runThreshold != null ? Number(options.runThreshold) : 3.2,
        entity: options.entity || null,
        normalization: normResult || null,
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
        if (!mixer || !actions) {
          if (procRig) {
            procRig.speed = s;
            handle._stateName = s <= 0.15 ? 'Idle' : (s > handle.runThreshold ? 'Run' : 'Walk');
          }
          return;
        }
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
        if (!handle.attached) return;
        const idx = state.instances.indexOf(handle);
        if (idx >= 0) state.instances.splice(idx, 1);
        if (mixer) {
          try {
            mixer.stopAllAction();
            if (handle.actions) {
              for (const key in handle.actions) {
                const entry = handle.actions[key];
                if (entry && entry.action) entry.action.stop();
              }
            }
            mixer.uncacheRoot(handle.model || rootGroup);
          } catch (err) {
            recordError(err);
          }
        }
        // Each SkeletonUtils clone owns its own Skeleton + bone texture. Release
        // those GPU resources when a dynamically spawned NPC/vehicle is removed;
        // shared geometries, materials and clips stay cached on the template.
        if (handle.model) {
          handle.model.traverse(function (o) {
            if (o.isSkinnedMesh && o.skeleton) {
              try {
                if (typeof o.skeleton.dispose === 'function') o.skeleton.dispose();
              } catch (err) {}
              o.skeleton = null;
            }
          });
        }
        mixer = null;
        actions = null;
        procRig = null;
        handle.mixer = null;
        handle.actions = null;
        handle._procRig = null;
        handle.current = null;
        handle._stateName = null;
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
        else if (procRig && rootGroup.visible) updateProceduralQuadruped(procRig, dt);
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

  /* ---------- requested high-level prop API --------------------------------
     attachNormalizedProp(rootGroup, targetDimensions, category, options)

     - targetDimensions: {width,height,length} (or {x,y,z} / {target:{...}})
       overrides the manifest target; null keeps the manifest target.
     - category: streetlight / bench / clutter / dock / boat (manifest
       category, or a legacy propKinds kind).
     - options: { modelId, kind, seed, fit, bottomY, waterline/draft, scale,
       rotation?, dynamic? ... }. Preserves rootGroup's position/rotation and
       any gameplay colliders; only child visuals are hidden. If the model is
       unavailable the procedural children stay visible as fallback. */
  function attachNormalizedProp(rootGroup, targetDimensions, category, options) {
    if (typeof targetDimensions === 'string') {
      // Legacy alias call: attachNormalizedProp(group, 'prop', opts)
      return attachNormalizedModel(rootGroup, targetDimensions, category || {});
    }
    const opts = Object.assign({},
      (options && typeof options === 'object') ? options : {});
    if (category && typeof category === 'object') {
      Object.assign(opts, category);
    } else if (typeof category === 'string' && category) {
      if (opts.category == null) opts.category = category;
    }
    if (targetDimensions && typeof targetDimensions === 'object') {
      const t = {};
      if (targetDimensions.target && typeof targetDimensions.target === 'object') {
        Object.assign(t, targetDimensions.target);
      }
      ['width', 'height', 'length'].forEach(function (k) {
        if (targetDimensions[k] != null && isFinite(targetDimensions[k])) {
          t[k] = Number(targetDimensions[k]);
        }
      });
      if (targetDimensions.x != null && t.width == null) t.width = Number(targetDimensions.x);
      if (targetDimensions.y != null && t.height == null) t.height = Number(targetDimensions.y);
      if (targetDimensions.z != null && t.length == null) t.length = Number(targetDimensions.z);
      if (targetDimensions.scale != null && opts.scale == null) opts.scale = targetDimensions.scale;
      if (Object.keys(t).length) opts.target = Object.assign({}, t, opts.target || {});
    }
    if (opts.waterline != null && opts.bottomY == null) {
      opts.bottomY = -Math.abs(Number(opts.waterline) || 0);
    } else if (opts.draft != null && opts.bottomY == null) {
      opts.bottomY = -Math.abs(Number(opts.draft) || 0);
    }
    if (!opts.fit && opts.target) {
      const tg = opts.target;
      const dims = ['width', 'height', 'length'].filter(function (k) {
        return tg[k] != null && isFinite(tg[k]);
      });
      if (dims.length === 1) {
        opts.fit = dims[0] === 'height' ? 'height' : dims[0] === 'length' ? 'length' : 'width';
      } else if (dims.length > 1) {
        opts.fit = 'stretch';
      }
    }
    return attachNormalizedModel(rootGroup, 'prop', opts);
  }

  function update(dt) {
    if (!state.instances.length) return;
    const step = Math.max(0, Math.min(0.1, Number(dt) || 0));
    state.frame = (state.frame || 0) + 1;
    const cam = CC.Game && CC.Game.camera && CC.Game.camera.position;
    const cx = cam ? cam.x : 0;
    const cz = cam ? cam.z : 0;
    const hasCam = !!cam;
    // The Sketchfab/tree/street-prop instance tiles are frustum-culled by
    // Three, but they still accumulated distance draws beyond the fog band.
    // Cull them on the same radius schedule as the static batcher.
    const instList = state.instancedMeshes;
    if (instList && instList.length) {
      state.cullTimer = (state.cullTimer || 0) - step;
      if (state.cullTimer <= 0) {
        state.cullTimer = 0.25;
        const G = CC.Game;
        const av = G && G.vehicles ? G.vehicles[G.activeKey] : null;
        const vp = (av && av.pos) || (G && G.camera && G.camera.position) || null;
        if (vp) {
          const q = CC.perfQuality || 1;
          const airK = CC.airViewFactor ? CC.airViewFactor(av) : 0;
          const radius = (q >= 1 ? 560 : q >= 0.75 ? 400 : 280) + Math.round(airK * 520);
          for (let ci = 0; ci < instList.length; ci++) {
            const m = instList[ci];
            const bs = m.boundingSphere || (m.geometry && m.geometry.boundingSphere);
            if (!bs) continue;
            const dx = bs.center.x - vp.x, dz = bs.center.z - vp.z;
            const rr = radius + bs.radius;
            const show = dx * dx + dz * dz < rr * rr;
            if (m.visible !== show) m.visible = show;
          }
        }
      }
    }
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
    attachNormalizedProp: attachNormalizedProp,
    canInstance: canInstance,
    queueInstance: queueInstance,
    queueInstanceMatrix: queueInstanceMatrix,
    flushInstances: flushInstances,
    instanceStats: state.instanceStats,
    instanceTotal: 0,
    setNight: setNight,
    update: update,
    recordError: recordError,
    entriesFor: entriesFor,
    pickEntry: pickEntry,
    buildSyntheticClips: buildSyntheticClips,
    instances: state.instances
  };
  // Also expose the requested named function directly for other modules/tests.
  CC.attachNormalizedModel = attachNormalizedModel;
  CC.attachNormalizedProp = attachNormalizedProp;
  window.attachNormalizedModel = attachNormalizedModel;
  window.attachNormalizedProp = attachNormalizedProp;
})();
