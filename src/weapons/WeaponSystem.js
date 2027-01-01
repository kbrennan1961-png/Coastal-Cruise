/* Coastal Cruise - on-foot weapon inventory, hitscan combat and effects.
 *
 * The radial UI lives in WeaponWheel.js. This module owns the actual weapon:
 * selection, held models, muzzle flashes, tracers, damage, recoil and audio.
 * Everything is classic-script / file:// safe; gunshots use the existing
 * procedural WebAudio noise bus and the models/icons are local baked assets.
 */
(function () {
  'use strict';

  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE) return;

  const DEFS = [
    { id: 'm9', name: 'M9', model: 'm9', icon: 'assets/ui/weapons/m9.png', damage: 0.75, range: 82, interval: 0.28, pellets: 1, spread: 0.007, length: 0.52, recoil: 0.34, flash: 0.46, sound: 'pistol', ammoText: '∞' },
    { id: 'desert_eagle', name: 'DESERT EAGLE', model: 'desert_eagle', icon: 'assets/ui/weapons/desert_eagle.png', damage: 1.35, range: 96, interval: 0.58, pellets: 1, spread: 0.006, length: 0.62, recoil: 0.72, flash: 0.62, sound: 'heavy', ammoText: '∞' },
    { id: 'mini_uzi', name: 'MINI UZI', model: 'mini_uzi', icon: 'assets/ui/weapons/mini_uzi.png', damage: 0.36, range: 68, interval: 0.082, pellets: 1, spread: 0.026, length: 0.62, recoil: 0.18, flash: 0.43, sound: 'smg', automatic: true, ammoText: '∞' },
    { id: 'm1014', name: 'M1014', model: 'm1014', icon: 'assets/ui/weapons/m1014.png', damage: 0.40, range: 42, interval: 0.82, pellets: 8, spread: 0.115, length: 1.02, recoil: 0.90, flash: 0.82, sound: 'shotgun', ammoText: '∞' },
    { id: 'ak47', name: 'AK47', model: 'ak47', icon: 'assets/ui/weapons/ak47.png', damage: 0.62, range: 122, interval: 0.105, pellets: 1, spread: 0.014, length: 1.02, recoil: 0.30, flash: 0.62, sound: 'rifle', automatic: true, ammoText: '∞' },
    { id: 'm4a1', name: 'M4A1', model: 'm4a1', icon: 'assets/ui/weapons/m4a1.png', damage: 0.72, range: 138, interval: 0.135, pellets: 1, spread: 0.009, length: 1.02, recoil: 0.24, flash: 0.58, sound: 'rifle', automatic: true, ammoText: '∞' },
    { id: 'awp', name: 'AWP', model: 'awp', icon: 'assets/ui/weapons/awp.png', damage: 2.5, range: 240, interval: 1.05, pellets: 1, spread: 0.0015, length: 1.26, recoil: 1.0, flash: 0.86, sound: 'sniper', ammoText: '∞' }
  ];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  function humanTarget(p) {
    if (!p || !p.position || p.isPlayer || p.inVehicle || p._crimeDown || p._crimeRobbed) return false;
    return !/dog|gull|duck|fish|roach|fox|rabbit|deer|raccoon|possum|squirrel|alligator|llama|cow|horse|sheep|pig/i.test(String(p.role || ''));
  }
  function segmentAabb2D(origin, dir, maxT, minX, maxX, minZ, maxZ) {
    let lo = 0, hi = maxT;
    const axes = [
      [origin.x, dir.x, minX, maxX],
      [origin.z, dir.z, minZ, maxZ]
    ];
    for (let i = 0; i < 2; i++) {
      const a = axes[i], o = a[0], d = a[1];
      if (Math.abs(d) < 1e-8) {
        if (o < a[2] || o > a[3]) return null;
      } else {
        let t0 = (a[2] - o) / d, t1 = (a[3] - o) / d;
        if (t0 > t1) { const q = t0; t0 = t1; t1 = q; }
        lo = Math.max(lo, t0); hi = Math.min(hi, t1);
        if (lo > hi) return null;
      }
    }
    return lo >= 0 ? lo : hi >= 0 ? hi : null;
  }

  function normalizeWeaponModel(raw, def) {
    const pivot = new THREE.Group();
    pivot.add(raw);
    raw.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(raw);
    if (box.isEmpty()) return pivot;
    const center = box.getCenter(new THREE.Vector3());
    raw.position.sub(center);
    const size = box.getSize(new THREE.Vector3());
    const packs = CC.WeaponAssets && CC.WeaponAssets.weapons;
    let meta = packs && packs[def.id];
    if (!meta && packs && Array.isArray(packs)) {
      for (let i = 0; i < packs.length; i++) if (packs[i].key === def.id) { meta = packs[i]; break; }
    }
    const barrelAxis = meta && meta.muzzle && Array.isArray(meta.muzzle.axis)
      ? meta.muzzle.axis : (meta && Array.isArray(meta.muzzleAxis) ? meta.muzzleAxis : null);
    let axis, length;
    if (barrelAxis) {
      const ai = Math.abs(barrelAxis[0]) > 0.5 ? 0 : (Math.abs(barrelAxis[1]) > 0.5 ? 1 : 2);
      axis = new THREE.Vector3(
        ai === 0 ? Math.sign(barrelAxis[0]) || 1 : 0,
        ai === 1 ? Math.sign(barrelAxis[1]) || 1 : 0,
        ai === 2 ? Math.sign(barrelAxis[2]) || 1 : 0
      );
      length = ai === 0 ? size.x : (ai === 1 ? size.y : size.z);
    } else {
      const axes = [
        { n: size.x, v: new THREE.Vector3(1, 0, 0) },
        { n: size.y, v: new THREE.Vector3(0, 1, 0) },
        { n: size.z, v: new THREE.Vector3(0, 0, 1) }
      ];
      axes.sort((a, b) => b.n - a.n);
      axis = axes[0].v;
      length = axes[0].n;
    }
    pivot.quaternion.setFromUnitVectors(axis, new THREE.Vector3(0, 0, 1));
    const scale = (def.length || 1) / Math.max(0.001, length);
    pivot.scale.setScalar(scale);
    const holder = new THREE.Group();
    holder.add(pivot);
    holder.userData.muzzleY = meta && meta.muzzle && Array.isArray(meta.muzzle.offsetApprox)
      ? Number(meta.muzzle.offsetApprox[1]) * scale : 0;
    return holder;
  }

  const S = CC.WeaponSystem = {
    defs: DEFS,
    selected: 0,
    wheelOpen: false,
    scene: null,
    initialized: false,
    cooldown: 0,
    punchTime: 0,
    punchCooldown: 0,
    flashTime: 0,
    recoil: 0,
    _fireHeld: false,
    mouseHeld: false,
    _socket: null,
    _socketBone: null,
    _rigGroup: null,
    _held: null,
    _flash: null,
    _flashLight: null,
    _qRoot: null,
    _qBone: null,
    _lastItemSig: '',
    aiming: false,
    mouseAim: false,
    _aimYaw: 0,
    _aimPitch: 0,
    _crosshair: null,

    init(scene) {
      this.scene = scene || (CC.Game && CC.Game.scene);
      if (!this.scene) return this;
      this._qRoot = new THREE.Quaternion();
      this._qBone = new THREE.Quaternion();
      if (!this._flash) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 64;
        const g = canvas.getContext('2d');
        const grad = g.createRadialGradient(32, 32, 1, 32, 32, 31);
        grad.addColorStop(0, 'rgba(255,255,235,1)');
        grad.addColorStop(0.20, 'rgba(255,220,95,0.98)');
        grad.addColorStop(0.52, 'rgba(255,125,24,0.70)');
        grad.addColorStop(1, 'rgba(255,70,0,0)');
        g.fillStyle = grad;
        g.beginPath(); g.arc(32, 32, 31, 0, Math.PI * 2); g.fill();
        const tex = new THREE.CanvasTexture(canvas);
        const mat = new THREE.SpriteMaterial({
          map: tex, color: 0xffd080, transparent: true, opacity: 1,
          blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false
        });
        this._flash = new THREE.Sprite(mat);
        this._flash.name = 'PlayerWeaponMuzzleFlash';
        this._flash.visible = false;
        this._flash.renderOrder = 18;
        this.scene.add(this._flash);
        this._flashLight = new THREE.PointLight(0xffa43c, 0, 5.5, 2);
        this._flashLight.visible = false;
        this.scene.add(this._flashLight);
      }
      if (!this._crosshair) {
        const cross = document.createElement('div');
        cross.id = 'weaponCrosshair';
        cross.className = 'weaponCrosshair hidden';
        cross.setAttribute('aria-hidden', 'true');
        cross.innerHTML = '<i class="wcTop"></i><i class="wcRight"></i><i class="wcBottom"></i><i class="wcLeft"></i><b></b>';
        (document.getElementById('hud') || document.body).appendChild(cross);
        this._crosshair = cross;
      }
      this.initialized = true;
      this.select(this.selected);
      if (CC.WeaponWheel && CC.WeaponWheel.init) CC.WeaponWheel.init(this);
      return this;
    },

    current() { return this.defs[this.selected] || this.defs[0]; },

    canOpenWheel() {
      const G = CC.Game;
      if (!G || !G.started || G.paused || G.mapOpen || G.activeKey === 'fpv') return false;
      if (G.ride || G.privateMoment) return false;
      if (CC.CutsceneManager && CC.CutsceneManager.isPlaying && CC.CutsceneManager.isPlaying()) return false;
      if (CC.MissionMenu && CC.MissionMenu.isOpen && CC.MissionMenu.isOpen()) return false;
      if (CC.MissionManager && CC.MissionManager.isFpvControlActive && CC.MissionManager.isFpvControlActive()) return false;
      if (CC.GTA3UI && CC.GTA3UI.pause && CC.GTA3UI.pause.open) return false;
      if (CC.InteriorSystem && CC.InteriorSystem.current) return false;
      if (CC.NPCSystem && CC.NPCSystem.arrest && CC.NPCSystem.arrest.active) return false;
      return true;
    },

    canUseWeapons() {
      const G = CC.Game;
      if (!this.canOpenWheel() || G.activeKey !== 'pedestrian') return false;
      const ped = G.vehicles && G.vehicles.pedestrian;
      return !!(ped && !ped.isSwimming);
    },

    select(index) {
      const n = this.defs.length;
      this.selected = ((Math.floor(Number(index) || 0) % n) + n) % n;
      this.recoil = 0;
      this.cooldown = Math.min(this.cooldown, 0.12);
      this._buildHeld();
      this.updateItemBox();
      if (CC.WeaponWheel && CC.WeaponWheel.render && CC.WeaponWheel.dom) CC.WeaponWheel.render();
      return this.current();
    },

    updateItemBox() {
      const G = CC.Game, UI = CC.GTA3UI;
      if (!G || !UI || !UI.el) return;
      const sig = G.activeKey + '|' + this.selected + '|' + this.current().id;
      if (sig === this._lastItemSig) return;
      this._lastItemSig = sig;
      if (G.activeKey !== 'pedestrian') { if (UI.setItemBox) UI.setItemBox(G.vehicles[G.activeKey]); return; }
      const d = this.current();
      if (UI.el.itemIcon && d) {
        UI.el.itemIcon.innerHTML = '<img class="gta3WeaponItemIcon" src="' + d.icon + '" alt="" draggable="false">';
      }
      if (UI.el.itemLabel) UI.el.itemLabel.textContent = d ? d.name : 'ON FOOT';
    },

    _buildHeld() {
      const G = CC.Game;
      if (!G || !G.vehicles) return;
      const ped = G.vehicles.pedestrian;
      if (!ped || !ped.group) return;
      const rigGroup = ped.downloaded && ped.downloaded.group;
      const bone = rigGroup && rigGroup.getObjectByName('forearm_R');
      const parent = bone || ped.group;
      if (this._socket && this._socket.parent) this._socket.parent.remove(this._socket);
      this._socket = new THREE.Group();
      this._socket.name = 'PlayerWeaponSocket';
      parent.add(this._socket);
      this._socketBone = bone || null;
      this._rigGroup = rigGroup || null;
      if (bone) this._socket.position.set(0, 0.055, 0.015);
      else this._socket.position.set(0.40, 1.24, 0.34);
      const d = this.current();
      let raw = null;
      if (CC.AssetLoader && CC.AssetLoader.buildModel && CC.AssetLoader.models[d.model]) {
        try { raw = CC.AssetLoader.buildModel(d.model, { scale: 1 }); } catch (e) {}
      }
      if (!raw && CC.SoldierRigs && CC.SoldierRigs.makeRifle) {
        try { raw = CC.SoldierRigs.makeRifle(d.id === 'awp' ? 'kar98k' : 'ak'); } catch (e) {}
      }
      this._held = raw ? normalizeWeaponModel(raw, d) : new THREE.Group();
      this._held.name = 'PlayerHeldWeapon_' + d.id;
      this._socket.add(this._held);
    },

    _muzzleWorld() {
      const d = this.current();
      if (this._socket) {
        this._socket.updateWorldMatrix(true, false);
        return this._socket.localToWorld(new THREE.Vector3(0,
          (this._held && this._held.userData.muzzleY) || 0, d.length * 0.55));
      }
      const ped = CC.Game.vehicles.pedestrian, f = ped.forward();
      return new THREE.Vector3(ped.pos.x + f.x * 0.55, ped.pos.y + 1.30, ped.pos.z + f.z * 0.55);
    },

    _updateHeld(dt) {
      const G = CC.Game, ped = G && G.vehicles.pedestrian;
      const rigGroup = ped && ped.downloaded && ped.downloaded.group;
      if (rigGroup !== this._rigGroup || !this._socket || !this._held) this._buildHeld();
      if (!this._socket || !this._held) return;
      const visible = !!(ped && G.activeKey === 'pedestrian' && ped.group.visible && !ped.isSwimming && this.punchTime <= 0);
      this._socket.visible = visible;
      if (this._socketBone) {
        // Only the bone's ancestor chain is needed. Updating the whole player
        // rig subtree every frame forced every skeleton bone through a full
        // matrix update (one of the largest per-frame CPU costs).
        ped.group.getWorldQuaternion(this._qRoot);
        this._socketBone.getWorldQuaternion(this._qBone);
        this._qBone.invert();
        this._socket.quaternion.copy(this._qBone).multiply(this._qRoot);
      } else {
        this._socket.rotation.set(0, 0, 0);
      }
      this.recoil = Math.max(0, this.recoil - dt * 4.8);
      this._held.position.z = -this.recoil * 0.075;
      this._held.rotation.x = -this.recoil * 0.12;
      this.updateItemBox();
    },

    beginAim() {
      if (!this.canUseWeapons() || this.wheelOpen) return false;
      this.mouseAim = true;
      return true;
    },

    endAim() {
      this.mouseAim = false;
      this.aiming = false;
      if (this._crosshair) this._crosshair.classList.add('hidden');
      try {
        if (typeof document !== 'undefined' && document.pointerLockElement && document.exitPointerLock) {
          document.exitPointerLock();
        }
      } catch (e) {}
      if (CC.Game && CC.Game.resetCameraLook) CC.Game.resetCameraLook();
    },

    _updateAim(dt, pad) {
      const G = CC.Game;
      const padAim = !!(pad && pad.leftTrigger > 0.35);
      const active = this.canUseWeapons() && !this.wheelOpen && (this.mouseAim || padAim);
      if (!active) {
        if (this.aiming) this.endAim();
        else if (this._crosshair) this._crosshair.classList.add('hidden');
        return;
      }
      const ped = G.vehicles.pedestrian;
      if (!this.aiming) {
        const dir = G.camera.getWorldDirection(new THREE.Vector3());
        this._aimYaw = Math.atan2(dir.x, dir.z);
        this._aimPitch = Math.asin(clamp(dir.y, -1, 1));
        this.aiming = true;
      }
      const left = G.keys && (G.keys.a || G.keys.arrowleft);
      const right = G.keys && (G.keys.d || G.keys.arrowright);
      this._aimYaw += ((left ? 1 : 0) - (right ? 1 : 0)) * 1.9 * dt;
      if (pad) {
        this._aimYaw += (pad.lookX || 0) * 2.1 * dt;
        this._aimPitch += (pad.lookY || 0) * 1.25 * dt;
      }
      this._aimPitch = clamp(this._aimPitch, -0.78, 0.72);
      ped.heading = this._aimYaw;
      const cp = Math.cos(this._aimPitch);
      const forward = new THREE.Vector3(
        Math.sin(this._aimYaw) * cp,
        Math.sin(this._aimPitch),
        Math.cos(this._aimYaw) * cp
      );
      const flat = new THREE.Vector3(Math.sin(this._aimYaw), 0, Math.cos(this._aimYaw));
      const shoulder = new THREE.Vector3(flat.z, 0, -flat.x);
      const target = new THREE.Vector3(ped.pos.x, ped.pos.y + 1.38, ped.pos.z);
      const desired = target.clone().addScaledVector(forward, -3.1).addScaledVector(shoulder, 0.82);
      const look = target.clone().addScaledVector(forward, 38);
      const blend = 1 - Math.exp(-16 * dt);
      G.camera.position.lerp(desired, blend);
      G.camTarget.lerp(look, blend);
      G.camera.lookAt(G.camTarget);
      const wantFov = this.current().id === 'awp' ? 42 : 50;
      G.camera.fov += (wantFov - G.camera.fov) * Math.min(1, dt * 10);
      G.camera.updateProjectionMatrix();
      if (this._crosshair) this._crosshair.classList.remove('hidden');
    },

    _worldHitDistance(origin, dir, maxT) {
      let best = maxT;
      const W = CC.World || {};
      const obs = W.obstacles || [];
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        if (!o || (o.r || 0) < 1.8) continue;
        const type = String(o.type || '');
        if (!/home|building|landmark|warehouse|hangar|terminal|refinery|tower|barracks|oil rig/i.test(type)) continue;
        const vx = o.x - origin.x, vz = o.z - origin.z;
        const t = vx * dir.x + vz * dir.z;
        if (t <= 0.5 || t >= best) continue;
        const px = origin.x + dir.x * t, pz = origin.z + dir.z * t;
        if (Math.hypot(px - o.x, pz - o.z) < o.r * 0.88) best = t;
      }
      const buildings = W.imageBuildings || [];
      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        if (!b) continue;
        const w = b.w || 8, l = b.l || 8, rot = b.rot || 0;
        const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
        const hx = (c * w + s * l) * 0.5, hz = (s * w + c * l) * 0.5;
        const t = segmentAabb2D(origin, dir, best, b.x - hx, b.x + hx, b.z - hz, b.z + hz);
        if (t == null || t < 0.3 || t >= best) continue;
        const gy = CC.heightAt ? CC.heightAt(b.x, b.z) : 0;
        const y = origin.y + dir.y * t;
        if (y > gy - 1 && y < gy + (b.h || 8) + 1) best = t;
      }
      // Stop at steep terrain rather than shooting through a hillside.
      const steps = 10;
      for (let i = 1; i <= steps; i++) {
        const t = maxT * i / steps;
        if (t >= best) break;
        const x = origin.x + dir.x * t, z = origin.z + dir.z * t;
        const gy = CC.heightAt ? CC.heightAt(x, z) : -6;
        if (gy > origin.y + dir.y * t + 0.12) { best = t; break; }
      }
      return best;
    },

    _trace(origin, dir, range, damage) {
      let distance = this._worldHitDistance(origin, dir, range);
      let victim = null;
      const people = (CC.NPCSystem && CC.NPCSystem.pedestrians) || [];
      for (let i = 0; i < people.length; i++) {
        const p = people[i];
        if (!humanTarget(p)) continue;
        const center = {
          x: p.position.x - origin.x,
          y: p.position.y + 0.92 - origin.y,
          z: p.position.z - origin.z
        };
        const t = dot(center, dir);
        if (t <= 0.4 || t >= distance) continue;
        const px = origin.x + dir.x * t, py = origin.y + dir.y * t, pz = origin.z + dir.z * t;
        const dx = p.position.x - px, dy = p.position.y + 0.92 - py, dz = p.position.z - pz;
        if (dx * dx + dy * dy + dz * dz < 0.72 * 0.72) {
          distance = t;
          victim = p;
        }
      }
      const point = new THREE.Vector3(
        origin.x + dir.x * distance,
        origin.y + dir.y * distance,
        origin.z + dir.z * distance
      );
      if (victim && CC.CrimeSystem && CC.CrimeSystem.damagePedestrian) {
        CC.CrimeSystem.damagePedestrian(victim, damage, {
          silent: true,
          reason: victim.role === 'cop' ? 'Shoot police officer' : 'Shoot pedestrian',
          delay: 12
        });
      } else if (CC.World && CC.World.particles) {
        CC.World.particles.spawn(point.x, point.y, point.z, 4, 0xffc06a, 0.45,
          { spread: 0.08, rise: 0.35, vxz: 0.6, life: 0.35, baseVy: 0.01 });
      }
      return point;
    },

    _playSound(def) {
      if (!CC.Audio) return;
      if (CC.Audio.init) CC.Audio.init();
      if (CC.Audio.gunshot) CC.Audio.gunshot();
      if (!CC.Audio.ready || !def.sound || def.sound === 'pistol' || def.sound === 'smg') return;
      const ctx = CC.Audio.ctx, now = ctx.currentTime;
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      const heavy = def.sound === 'shotgun' || def.sound === 'sniper';
      osc.type = 'sine';
      osc.frequency.setValueAtTime(heavy ? 115 : 170, now);
      osc.frequency.exponentialRampToValueAtTime(heavy ? 38 : 65, now + (heavy ? 0.22 : 0.12));
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(heavy ? 0.12 : 0.065, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (heavy ? 0.30 : 0.16));
      osc.connect(gain); gain.connect(CC.Audio.sfxGain);
      osc.start(now); osc.stop(now + (heavy ? 0.32 : 0.18));
    },

    punch() {
      if (!this.canUseWeapons() || this.wheelOpen || this.punchCooldown > 0) return false;
      const G = CC.Game, ped = G.vehicles.pedestrian;
      this.punchTime = 0.44;
      this.punchCooldown = 0.46;
      if (ped.downloaded && ped.downloaded.trigger) ped.downloaded.trigger('Attack', { duration: 0.44 });
      const hit = CC.CrimeSystem && CC.CrimeSystem.attack ? CC.CrimeSystem.attack(ped.pos) : false;
      this.lastPunchHit = !!hit;
      if (hit && CC.World && CC.World.particles && CC.CrimeSystem.lastVictim) {
        const p = CC.CrimeSystem.lastVictim.position;
        CC.World.particles.spawn(p.x, p.y + 0.95, p.z, 7, 0xffd19a, 0.45,
          { spread: 0.08, rise: 0.25, vxz: 0.5, life: 0.28, baseVy: 0.01 });
      }
      return true;
    },

    fire() {
      if (!this.canUseWeapons() || this.wheelOpen || this.cooldown > 0 || this.punchTime > 0) return false;
      const G = CC.Game, ped = G.vehicles.pedestrian, d = this.current();
      this.cooldown = d.interval;
      this.recoil = Math.min(1, this.recoil + d.recoil);
      this.flashTime = 0.065;
      const muzzle = this._muzzleWorld();
      if (this._flash) {
        this._flash.position.copy(muzzle);
        this._flash.scale.set(d.flash, d.flash, 1);
        this._flash.material.rotation = Math.random() * Math.PI * 2;
        this._flash.visible = true;
      }
      if (this._flashLight) {
        this._flashLight.position.copy(muzzle);
        this._flashLight.intensity = 2.4;
        this._flashLight.visible = true;
      }
      if (ped.downloaded && ped.downloaded.trigger) ped.downloaded.trigger('Attack', { duration: 0.32 });
      const origin = this.aiming
        ? G.camera.position.clone()
        : new THREE.Vector3(ped.pos.x, ped.pos.y + 1.34, ped.pos.z);
      const baseYaw = this.aiming ? this._aimYaw : ped.heading;
      const basePitch = this.aiming ? this._aimPitch : 0;
      let finalPoint = null;
      for (let i = 0; i < d.pellets; i++) {
        const yaw = baseYaw + (Math.random() - 0.5) * d.spread * 2;
        const pitch = basePitch + (Math.random() - 0.5) * d.spread * 1.3;
        const cp = Math.cos(pitch);
        const dir = { x: Math.sin(yaw) * cp, y: Math.sin(pitch), z: Math.cos(yaw) * cp };
        const point = this._trace(origin, dir, d.range, d.damage);
        finalPoint = point;
        if (CC.NPCSystem && CC.NPCSystem._makeTracer && CC.NPCSystem.effects) {
          CC.NPCSystem._makeTracer(muzzle.x, muzzle.y, muzzle.z, point.x, point.y, point.z, 0xffe3a0, 0.085);
        }
      }
      this._playSound(d);
      if (CC.NPCSystem && CC.NPCSystem.reportCrimeDelayed) {
        CC.NPCSystem.reportCrimeDelayed('Discharge firearm in public', 8);
      }
      return !!finalPoint;
    },

    applyInput(input) {
      if (this.wheelOpen) {
        input.throttle = 0; input.steer = 0; input.boost = false; input.handbrake = true;
        input.dive = false; input.yaw = 0; input.lift = 0; input.pitch = 0; input.roll = 0;
      } else if (this.aiming) {
        input.throttle *= 0.45;
      }
    },

    update(dt, pad) {
      const step = clamp(Number(dt) || 0, 0, 0.05);
      this.cooldown = Math.max(0, this.cooldown - step);
      this.punchTime = Math.max(0, this.punchTime - step);
      this.punchCooldown = Math.max(0, this.punchCooldown - step);
      this.flashTime = Math.max(0, this.flashTime - step);
      if (this._flash) this._flash.visible = this.flashTime > 0;
      if (this._flashLight) {
        this._flashLight.intensity = this.flashTime > 0 ? 2.4 * clamp(this.flashTime / 0.065, 0, 1) : 0;
        this._flashLight.visible = this.flashTime > 0;
      }
      this._updateAim(step, pad);
      this._updateHeld(step);
      if (CC.WeaponWheel && CC.WeaponWheel.tick) CC.WeaponWheel.tick(step, pad);
      const usable = this.canUseWeapons();
      const wheelAllowed = this.canOpenWheel();
      if (!wheelAllowed && this.wheelOpen && CC.WeaponWheel && CC.WeaponWheel.forceClose) CC.WeaponWheel.forceClose();
      const rt = pad && pad.rightTrigger != null ? pad.rightTrigger :
        (pad && pad.buttons && pad.buttons[7] ? (pad.buttons[7].value || (pad.buttons[7].pressed ? 1 : 0)) : 0);
      const held = !!(this.mouseHeld || rt > 0.42 || (CC.Game.keys && CC.Game.keys.f));
      const edge = held && !this._fireHeld;
      const d = this.current();
      if (usable && !this.wheelOpen && ((d.automatic && held) || (!d.automatic && edge))) this.fire();
      this._fireHeld = held;
    },

    resetForTitle() {
      this.endAim();
      this.mouseHeld = false;
      this._fireHeld = false;
      this.cooldown = 0;
      this.punchTime = 0;
      this.punchCooldown = 0;
      this.flashTime = 0;
      if (this._flash) this._flash.visible = false;
      if (this._flashLight) this._flashLight.visible = false;
      if (CC.WeaponWheel && CC.WeaponWheel.forceClose) CC.WeaponWheel.forceClose();
    }
  };
})();
