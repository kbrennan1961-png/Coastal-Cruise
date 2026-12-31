/* Wild/roaming animal models from CC.AnimalAssets (embedded GLBs). */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const U = CC.util;

  let _templates = null;
  let _loading = null;

  function parseGlb(base64) {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function loadTemplates() {
    if (_templates) return Promise.resolve(_templates);
    if (_loading) return _loading;
    const assets = CC.AnimalAssets || {};
    const keys = Object.keys(assets);
    if (!keys.length || !THREE.GLTFLoader) {
      _templates = {};
      return Promise.resolve(_templates);
    }
    const loader = new THREE.GLTFLoader();
    _loading = Promise.all(keys.map(function (key) {
      return new Promise(function (resolve) {
        loader.parse(parseGlb(assets[key]), '', function (gltf) {
          const scene = gltf.scene || new THREE.Group();
          scene.traverse(function (obj) {
            if (obj.isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              if (obj.material) {
                const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                mats.forEach(function (m) { m.side = THREE.FrontSide; m.needsUpdate = true; });
              }
            }
          });
          // Normalize to roughly target size by bounding box height.
          const box = new THREE.Box3().setFromObject(scene);
          const size = new THREE.Vector3(); box.getSize(size);
          const center = new THREE.Vector3(); box.getCenter(center);
          scene.position.sub(center);
          scene.position.y += size.y * 0.5;
          resolve({ key: key, scene: scene, size: size });
        }, function () { resolve(null); });
      });
    })).then(function (items) {
      _templates = {};
      items.forEach(function (it) { if (it) _templates[it.key] = it; });
      return _templates;
    }).catch(function () { _templates = {}; return _templates; });
    return _loading;
  }

  function findLandSpot(rng, minX, maxX, minZ, maxZ, tries) {
    for (let i = 0; i < (tries || 80); i++) {
      const x = U.randRange(rng, minX, maxX);
      const z = U.randRange(rng, minZ, maxZ);
      if (CC.isOnGoKartTrack && CC.isOnGoKartTrack(x, z, 3)) continue;
      if (CC.coast.isWater(x, z) || CC.coast.distanceToWater(x, z) < 3) continue;
      const nr = CC.nearestRoad(x, z);
      if (nr && nr.dist < nr.width * 0.5 + 2.5) continue;
      let bad = false;
      const obs = CC.World.obstacles || [];
      for (let j = 0; j < obs.length; j++) {
        const o = obs[j];
        if (Math.hypot(x - o.x, z - o.z) < (o.r || 1) + 2.2) { bad = true; break; }
      }
      if (bad) continue;
      const y = CC.heightAt(x, z);
      if (y < -0.5) continue;
      return { x: x, y: y, z: z };
    }
    return null;
  }

  // Lower-level Neon City Island land spot (outer shelf outside the raised
  // city plateau, clear of roads, the oil-terminal yard, the aerodrome
  // footprint and scenery obstacles).
  function findIslandSpot(rng) {
    const P = CC.PortalIsland;
    if (!P || typeof P.isLowerLevel !== 'function') return null;
    const S = P.OUTER_SHELF || { x: 74, z: -1854, radius: 300 };
    for (let i = 0; i < 260; i++) {
      const a = rng() * Math.PI * 2;
      const r = 160 + Math.sqrt(rng()) * 112;
      const x = S.x + Math.cos(a) * r;
      const z = S.z + Math.sin(a) * r;
      if (!P.isLowerLevel(x, z)) continue;
      if (x >= -100 && x <= 150 && z >= -1735 && z <= -1595) continue;
      if (P.inTunnelPortalClearZone && P.inTunnelPortalClearZone(x, z, 4)) continue;
      if (CC.coast.isWater(x, z) || CC.coast.distanceToWater(x, z) < 3) continue;
      const nr = CC.nearestRoad(x, z);
      if (nr && nr.dist < (nr.width || 8) * 0.5 + 3) continue;
      let bad = false;
      const obs = CC.World.obstacles || [];
      for (let j = 0; j < obs.length; j++) {
        const o = obs[j];
        if (!o || (o.y != null && o.y > 20)) continue;
        if (Math.hypot(x - o.x, z - o.z) < (o.r || 1) + 2.4) { bad = true; break; }
      }
      if (bad) continue;
      const y = CC.heightAt(x, z);
      if (y < -0.5) continue;
      return { x: x, y: y, z: z };
    }
    return null;
  }

  function cloneTemplate(tpl) {
    // Rebind each SkinnedMesh skeleton to the cloned bones; a plain
    // Object3D.clone() shares the template skeleton and collapses the body
    // while leaving rigid meshes such as the stag's antlers floating alone.
    const root = (THREE.SkeletonUtils && typeof THREE.SkeletonUtils.clone === 'function')
      ? THREE.SkeletonUtils.clone(tpl.scene)
      : tpl.scene.clone(true);
    // clone materials to avoid shared-state issues
    root.traverse(function (obj) {
      if (obj.isMesh && obj.material) {
        obj.material = Array.isArray(obj.material) ? obj.material.map(function (m) { return m.clone(); }) : obj.material.clone();
      }
    });
    return root;
  }

  const _boneQ = new THREE.Quaternion();
  const _candAxes = [
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, 0, 1)
  ];

  function collectRigBones(model) {
    const rig = Object.create(null);
    if (!model) return rig;
    model.updateMatrixWorld(true);
    model.traverse(function (o) {
      if (!o || !o.isBone) return;
      const name = o.name || '';
      if (!/^(Front|Back|Neck|Head|Tail|Torso|Body)/.test(name)) return;
      const wq = new THREE.Quaternion();
      o.getWorldQuaternion(wq);
      function pickAxis(component) {
        let bestAxis = null, bestScore = -1;
        for (let i = 0; i < _candAxes.length; i++) {
          const cand = _candAxes[i].clone();
          const dir = cand.clone().applyQuaternion(wq);
          const score = Math.abs(dir[component]);
          if (score > bestScore) {
            bestScore = score;
            bestAxis = cand;
            bestAxis.__worldDot = dir[component];
          }
        }
        if (bestAxis && bestAxis.__worldDot < 0) bestAxis.negate();
        return bestAxis || new THREE.Vector3(1, 0, 0);
      }
      rig[name.replace(/\./g, '')] = {
        bone: o,
        rest: o.quaternion.clone(),
        axis: pickAxis('x'),
        yAxis: pickAxis('y')
      };
    });
    return rig;
  }

  function setRigBone(rig, name, angle, axisKey) {
    const key = String(name || '').replace(/\./g, '');
    const e = rig && rig[key];
    if (!e) return;
    if (!isFinite(angle) || Math.abs(angle) < 1e-5) {
      e.bone.quaternion.copy(e.rest);
      return;
    }
    const ax = e[axisKey || 'axis'] || e.axis;
    _boneQ.setFromAxisAngle(ax, angle);
    e.bone.quaternion.copy(e.rest).multiply(_boneQ);
  }

  function animateAnimalRig(a, dt, moving) {
    if (!a || !a.rig) return;
    const target = moving ? 1 : 0;
    a.moveBlend += (target - a.moveBlend) * Math.min(1, dt * 9);
    if (moving) a.gait += dt * (4.4 + a.baseSpeed * 1.55);
    a.idleTime += dt;
    const rig = a.rig;
    const blend = a.moveBlend;
    const g = a.gait;
    const s = Math.sin(g);
    const amp = (a.gaitAmp || 0.55) * blend;
    // Diagonal quadruped walk: front-left/back-right and front-right/back-left.
    setRigBone(rig, 'FrontUpperLeg.L', -s * amp);
    setRigBone(rig, 'FrontUpperLeg.R', s * amp);
    setRigBone(rig, 'BackUpperLeg.L', s * amp * 0.92);
    setRigBone(rig, 'BackUpperLeg.R', -s * amp * 0.92);
    const bend = amp * 1.35;
    setRigBone(rig, 'FrontLowerLeg.L', Math.max(0, s) * bend);
    setRigBone(rig, 'FrontLowerLeg.R', Math.max(0, -s) * bend);
    setRigBone(rig, 'BackLowerLeg.L', Math.max(0, -s) * bend * 0.86);
    setRigBone(rig, 'BackLowerLeg.R', Math.max(0, s) * bend * 0.86);
    // Neck/head counter-bob plus subtle idle breathing.
    const nod = Math.sin(g * 2 + 0.4) * 0.035 * blend + Math.sin(a.idleTime * 1.15 + a.phase) * 0.018;
    setRigBone(rig, 'Neck1', nod * 0.7);
    setRigBone(rig, 'Neck2', nod * 0.5);
    setRigBone(rig, 'Head', -nod * 0.55);
    // Tail side-to-side sway around vertical.
    for (let i = 1; i <= 8; i++) {
      const tail = rig['Tail' + i];
      if (!tail) continue;
      const sway = Math.sin(a.idleTime * 2.3 + a.phase + i * 0.42) * (0.055 + 0.09 * blend);
      setRigBone(rig, 'Tail' + i, sway, 'yAxis');
    }
  }

  function makeAnimal(kind, tpl, pos, opts) {
    opts = opts || {};
    const group = new THREE.Group();
    const model = cloneTemplate(tpl);
    const targetH = opts.height || 1.2;
    // Use the shared skinned-aware normalizer (1 unit = 1 metre) so the GLB's
    // authored export units and rest-pose offsets can never inflate an animal.
    let normalized = null;
    if (typeof CC.normalizeVisualMesh === 'function') {
      normalized = CC.normalizeVisualMesh(model, {
        targetSize: targetH, mode: 'height', targetBottom: 0, centerXZ: true
      });
    }
    if (!normalized) {
      const s = targetH / Math.max(0.001, tpl.size.y || 1);
      model.scale.setScalar(s);
    }
    group.add(model);
    const rig = collectRigBones(model);
    group.position.set(pos.x, pos.y, pos.z);
    group.rotation.y = opts.heading || Math.random() * Math.PI * 2;
    return {
      kind: kind,
      group: group,
      model: model,
      rig: rig,
      gaitAmp: kind === 'Stag' ? 0.52 : 0.62,
      gait: Math.random() * Math.PI * 2,
      idleTime: Math.random() * 10,
      moveBlend: 0,
      pos: group.position,
      heading: group.rotation.y,
      baseSpeed: opts.baseSpeed || 1.2,
      colliderRadius: kind === 'Stag' ? 0.72 : (kind === 'Wolf' || kind === 'Husky' ? 0.55 : 0.42),
      blockedTime: 0,
      wanderR: opts.wanderR || 18,
      islandLower: !!opts.islandLower,
      home: new THREE.Vector3(pos.x, pos.y, pos.z),
      target: new THREE.Vector3(pos.x, pos.y, pos.z),
      timer: Math.random() * 2,
      phase: Math.random() * Math.PI * 2,
      pack: opts.pack || null,
      packTarget: new THREE.Vector3(),
      animTime: 0,
      roadTimer: 0,
      nearRoad: false,
      alive: true
    };
  }

  function pickTarget(animal, rng) {
    const home = animal.pack ? animal.pack.center : animal.home;
    const r = animal.pack ? animal.pack.wanderR : animal.wanderR;
    const lower = animal.islandLower || !!(animal.pack && animal.pack.islandLower);
    for (let i = 0; i < 30; i++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * r;
      const x = home.x + Math.cos(a) * d;
      const z = home.z + Math.sin(a) * d;
      if (lower && (!CC.PortalIsland || !CC.PortalIsland.isLowerLevel(x, z))) continue;
      if (lower && x >= -100 && x <= 150 && z >= -1735 && z <= -1595) continue;
      if (CC.isOnGoKartTrack && CC.isOnGoKartTrack(x, z, 2.5)) continue;
      if (CC.coast.isWater(x, z)) continue;
      const nr = CC.nearestRoad(x, z);
      if (nr && nr.dist < nr.width * 0.5 + 2.0) continue;
      animal.target.set(x, CC.heightAt(x, z), z);
      return;
    }
    animal.target.copy(home);
  }

  const AnimalSystem = {
    animals: [],
    packs: [],
    ready: false,

    init: function (scene) {
      this.scene = scene;
      this.animals.length = 0;
      this.packs.length = 0;
      this.ready = false;
      const self = this;
      loadTemplates().then(function (templates) {
        const rng = (CC.rng || CC.util.rng)(0x414e494d); // "ANIM"
        const defs = [
          { key: 'Fox', count: 7, height: 0.32, speed: 2.0, wanderR: 28 },
          { key: 'ShibaInu', count: 7, height: 0.46, speed: 1.8, wanderR: 20 },
          { key: 'Husky', count: 7, height: 0.62, speed: 1.9, wanderR: 22 },
          { key: 'Stag', count: 7, height: 1.9, speed: 1.8, wanderR: 24 }
        ];
        defs.forEach(function (def) {
          const tpl = templates[def.key];
          if (!tpl) return;
          for (let i = 0; i < def.count; i++) {
            const pos = findLandSpot(rng, -320, 320, -320, 320, 140);
            if (!pos) continue;
            const a = makeAnimal(def.key, tpl, pos, {
              height: def.height, baseSpeed: def.speed, wanderR: def.wanderR, heading: rng() * Math.PI * 2
            });
            scene.add(a.group);
            self.animals.push(a);
            pickTarget(a, rng);
          }
        });

        // Wild animals roaming the lower level of Neon City Island (outer
        // shelf): foxes, deer, and free-running island dogs.
        const islandDefs = [
          { key: 'Fox', count: 9, height: 0.32, speed: 2.1, wanderR: 30 },
          { key: 'Stag', count: 8, height: 1.9, speed: 1.8, wanderR: 26 },
          { key: 'ShibaInu', count: 8, height: 0.46, speed: 1.9, wanderR: 22 },
          { key: 'Husky', count: 8, height: 0.62, speed: 2.0, wanderR: 24 }
        ];
        islandDefs.forEach(function (def) {
          const tpl = templates[def.key];
          if (!tpl) return;
          for (let i = 0; i < def.count; i++) {
            const pos = findIslandSpot(rng);
            if (!pos) continue;
            const a = makeAnimal(def.key, tpl, pos, {
              height: def.height, baseSpeed: def.speed, wanderR: def.wanderR,
              heading: rng() * Math.PI * 2, islandLower: true
            });
            scene.add(a.group);
            self.animals.push(a);
            pickTarget(a, rng);
          }
        });

        // Wolf pack: 6 wolves roaming together.
        const wtpl = templates.Wolf;
        if (wtpl) {
          const centerPos = findLandSpot(rng, -220, 220, -220, 220, 160) || { x: 120, y: CC.heightAt(120, 120), z: 120 };
          const pack = {
            center: new THREE.Vector3(centerPos.x, centerPos.y, centerPos.z),
            target: new THREE.Vector3(centerPos.x, centerPos.y, centerPos.z),
            timer: 0,
            wanderR: 65,
            speed: 2.6
          };
          self.packs.push(pack);
          for (let i = 0; i < 6; i++) {
            const a = rng() * Math.PI * 2;
            const d = 1.8 + i * 0.9;
            const x = centerPos.x + Math.cos(a) * d;
            const z = centerPos.z + Math.sin(a) * d;
            const y = CC.heightAt(x, z);
            const wolf = makeAnimal('Wolf', wtpl, { x: x, y: y, z: z }, {
              height: 0.85, baseSpeed: 2.6, wanderR: 12, heading: rng() * Math.PI * 2, pack: pack
            });
            scene.add(wolf.group);
            self.animals.push(wolf);
          }
        }
        self.ready = true;
      });
    },

    update: function (dt, playerPos) {
      if (!this.ready) return;
      const rng = Math.random;
      // Update pack centers
      for (let p = 0; p < this.packs.length; p++) {
        const pack = this.packs[p];
        pack.timer -= dt;
        if (pack.timer <= 0 || pack.center.distanceTo(pack.target) < 2.5 ||
            (CC.isOnGoKartTrack && CC.isOnGoKartTrack(pack.target.x, pack.target.z, 3))) {
          pickTarget({ pack: pack, home: pack.center, target: pack.target, wanderR: pack.wanderR }, rng);
          pack.target.y = CC.heightAt(pack.target.x, pack.target.z);
          pack.timer = 4 + rng() * 6;
        }
        const dx = pack.target.x - pack.center.x;
        const dz = pack.target.z - pack.center.z;
        const dist = Math.hypot(dx, dz) || 1;
        const step = Math.min(dist, pack.speed * dt);
        const pcx = pack.center.x + dx / dist * step;
        const pcz = pack.center.z + dz / dist * step;
        if (!(CC.isOnGoKartTrack && CC.isOnGoKartTrack(pcx, pcz, 2.5))) {
          pack.center.x = pcx;
          pack.center.z = pcz;
          pack.center.y = CC.heightAt(pack.center.x, pack.center.z);
        } else {
          pack.timer = 0;
        }
      }

      const px = playerPos ? playerPos.x : 0;
      const pz = playerPos ? playerPos.z : 0;
      for (let i = 0; i < this.animals.length; i++) {
        const a = this.animals[i];
        if (!a.alive) continue;
        if (CC.isOnGoKartTrack && CC.isOnGoKartTrack(a.pos.x, a.pos.z, 0.9) &&
            CC.nearestOffGoKartPoint) {
          const safe = CC.nearestOffGoKartPoint(a.pos.x, a.pos.z, 1.6);
          a.pos.x = safe.x; a.pos.z = safe.z;
          if (!a.pack) pickTarget(a, rng);
        }
        const dPlayer = Math.hypot(a.pos.x - px, a.pos.z - pz);
        const visible = dPlayer < 260;
        a.group.visible = visible;
        if (!visible) continue;

        a.timer -= dt;
        const home = a.pack ? a.pack.center : a.home;
        const target = a.pack ? a.packTarget.set(
          home.x + Math.cos(a.phase + i * 0.9) * (1.8 + (i % 3) * 0.9),
          0,
          home.z + Math.sin(a.phase + i * 1.7) * (1.8 + (i % 3) * 0.9)
        ) : a.target;
        if (a.pack) target.y = CC.heightAt(target.x, target.z);
        else if (a.timer <= 0 || a.pos.distanceTo(a.target) < 1.2) {
          pickTarget(a, rng);
          a.timer = 2 + rng() * 5;
        }

        const dx = target.x - a.pos.x;
        const dz = target.z - a.pos.z;
        const dist = Math.hypot(dx, dz);
        let moving = false;
        if (dist > 0.25) {
          moving = true;
          const sp = a.baseSpeed;
          const step = Math.min(dist, sp * dt);
          const nx = a.pos.x + dx / dist * step;
          const nz = a.pos.z + dz / dist * step;
          const offLower = a.islandLower && CC.PortalIsland &&
            !CC.PortalIsland.isLowerLevel(nx, nz);
          const onTrack = CC.isOnGoKartTrack && CC.isOnGoKartTrack(nx, nz, 2.2);
          if (!CC.coast.isWater(nx, nz) && !offLower && !onTrack) {
            // nearestRoad scans the whole baked road network, so refresh the
            // answer a few times a second rather than on every movement step.
            // Roam freely across roads instead of freezing whenever the
            // cached "nearRoad" flag happened to be true (that made foxes
            // animate their legs in place forever).
            const oldX = a.pos.x, oldZ = a.pos.z;
            a.pos.x = nx; a.pos.z = nz;
            if (CC.resolveObstacleSlide) {
              const hit = CC.resolveObstacleSlide(a.pos, oldX, oldZ,
                a.colliderRadius || 0.42, { allowWoods: true, padding: 0.05 });
              if (hit) {
                a.blockedTime = (a.blockedTime || 0) + dt;
                if (a.blockedTime > 0.65) {
                  a.blockedTime = 0;
                  if (!a.pack) { pickTarget(a, rng); a.timer = 0.5; }
                }
              } else {
                a.blockedTime = 0;
              }
            }
            const movedX = a.pos.x - oldX, movedZ = a.pos.z - oldZ;
            const moved = Math.hypot(movedX, movedZ);
            if (moved > 0.002) a.heading = Math.atan2(movedX, movedZ);
            else a.heading = Math.atan2(dx / dist, dz / dist);
            if (moved < step * 0.08 && !a.pack) {
              a.blockedTime = (a.blockedTime || 0) + dt;
              if (a.blockedTime > 0.55) { pickTarget(a, rng); a.timer = 0.4; a.blockedTime = 0; }
            }
          } else if (!a.pack) {
            pickTarget(a, rng);
            a.timer = 0.5;
          }
        }
        a.pos.y = CC.heightAt(a.pos.x, a.pos.z);
        a.group.position.copy(a.pos);
        const cur = a.group.rotation.y;
        let delta = a.heading - cur;
        delta = ((delta + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (delta < -Math.PI) delta += Math.PI * 2;
        a.group.rotation.y = cur + delta * Math.min(1, dt * 4);
        a.animTime += dt;
        animateAnimalRig(a, dt, moving);
        const bob = moving ? Math.abs(Math.sin(a.gait)) * 0.032 * (a.kind === 'Stag' ? 1.0 : 0.8) : 0;
        a.group.position.y += bob;
      }
    }
  };

  CC.AnimalSystem = AnimalSystem;
})();
