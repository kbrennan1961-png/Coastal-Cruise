/* Coastal Cruise - PSX Merry-Go-Round / Carousel.
 * Classic script pipeline: global THREE / CC, no ES module imports.
 * Scalloped striped canopy, mirrored central column, brass poles, twelve
 * galloping pastel horses, rainbow chase lights, seat anchors and colliders. */
(function () {
  'use strict';
  const THREE = window.THREE;
  const CC = window.CC = window.CC || {};
  if (!THREE) return;

  const TAU = Math.PI * 2;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  class MerryGoRoundPSX {
    constructor(options) {
      options = options || {};
      const pos = options.position;
      this.position = pos && pos.isVector3
        ? pos.clone()
        : new THREE.Vector3(
          pos && pos.x != null ? pos.x : 0,
          pos && pos.y != null ? pos.y : 0,
          pos && pos.z != null ? pos.z : 0);
      this.rotationY = options.rotationY || 0;
      this.radius = options.radius || 5.2;
      this.horseCount = options.horseCount || 12;
      this.rotationSpeed = options.rotationSpeed == null ? 0.62 : options.rotationSpeed;
      this.isNight = options.isNight !== undefined ? options.isNight : true;

      this.root = new THREE.Group();
      this.root.name = 'MerryGoRoundPSX';
      this.root.position.copy(this.position);
      this.root.rotation.y = this.rotationY;

      this.colliders = [];
      this.seatAnchors = [];
      this.horses = [];
      this.bulbSets = [];
      this.time = 0;
      this.platformAngle = 0;

      this._initMaterials();
      this._buildRide();
      this._setupBulbs();
      this.root.updateMatrixWorld(true);
      this._buildColliders();
    }

    _texture(w, h, draw) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      draw(g, w, h);
      const t = new THREE.CanvasTexture(c);
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }

    _initMaterials() {
      const L = (params) => new THREE.MeshLambertMaterial(Object.assign({
        flatShading: true
      }, params));
      this.texStripes = this._texture(64, 64, function (g, w, h) {
        g.fillStyle = '#f2e8cf'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#b83a34'; g.fillRect(0, 0, w / 2, h);
      });
      this.texStripes.repeat.set(8, 1);
      this.texChecker = this._texture(32, 32, function (g, w, h) {
        g.fillStyle = '#d8d2c2'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#57606c'; g.fillRect(0, 0, 16, 16);
        g.fillRect(16, 16, 16, 16);
      });
      this.texChecker.repeat.set(7, 7);
      this.matStripes = L({ map: this.texStripes, side: THREE.DoubleSide });
      this.matDeck = L({ map: this.texChecker });
      this.matCream = L({ color: 0xefe5c8 });
      this.matRed = L({ color: 0xb83a34 });
      this.matDarkRed = L({ color: 0x762622 });
      this.matWood = L({ color: 0x7a583a });
      this.matDarkWood = L({ color: 0x4a3422 });
      this.matGold = L({ color: 0xd4a83a, emissive: 0x2a1c05 });
      this.matBrass = new THREE.MeshStandardMaterial({
        color: 0xd9ae45, metalness: 0.62, roughness: 0.3, flatShading: true,
        emissive: 0x1c1403, emissiveIntensity: 0.45
      });
      this.matMirror = new THREE.MeshStandardMaterial({
        color: 0xbfe3ee, metalness: 0.55, roughness: 0.22, flatShading: true,
        emissive: 0x244854, emissiveIntensity: 0.35
      });
      this.matMirrorGold = new THREE.MeshStandardMaterial({
        color: 0xf0d36a, metalness: 0.58, roughness: 0.24, flatShading: true,
        emissive: 0x4a3706, emissiveIntensity: 0.35
      });
      this.matDark = L({ color: 0x242a30 });
      this.pastels = [
        0xf7a8b8, 0xa8e6cf, 0xb5d8ff, 0xffe6a8,
        0xd7bde2, 0xffc9a8, 0xf9b7c8, 0xbfe6df
      ].map((c) => L({ color: c }));
      this.maneMats = [
        L({ color: 0x8a4f6d }), L({ color: 0x5c709e }),
        L({ color: 0x9a6a3a }), L({ color: 0x75538e })
      ];
    }

    _box(parent, w, h, d, mat, x, y, z) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x || 0, y || 0, z || 0);
      m.castShadow = false; m.receiveShadow = true;
      parent.add(m);
      return m;
    }
    _cyl(parent, rt, rb, h, seg, mat, x, y, z) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 8), mat);
      m.position.set(x || 0, y || 0, z || 0);
      m.castShadow = false; m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    _buildRide() {
      const R = this.radius;
      const baseR = R + 1.05;
      const canopyR = R + 1.45;
      this.baseRadius = baseR;
      this.canopyRadius = canopyR;
      this.deckY = 0.42;

      // Stationary stepped base with striped skirt
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(baseR, baseR + 0.15, 0.38, 24, 1),
        this.matStripes
      );
      base.position.y = 0.19;
      base.receiveShadow = true;
      this.root.add(base);
      const step = new THREE.Mesh(
        new THREE.CylinderGeometry(baseR + 0.35, baseR + 0.5, 0.16, 24),
        this.matCream
      );
      step.position.y = 0.08;
      this.root.add(step);

      // Front entry steps
      this._box(this.root, 2.0, 0.12, 0.8, this.matCream, 0, 0.14, baseR + 0.55);

      this.turntable = new THREE.Group();
      this.root.add(this.turntable);

      // Rotating checker deck
      const deck = new THREE.Mesh(
        new THREE.CylinderGeometry(R + 0.82, R + 0.82, 0.16, 28),
        this.matDeck
      );
      deck.position.y = this.deckY;
      deck.receiveShadow = true;
      this.turntable.add(deck);
      const deckRim = new THREE.Mesh(
        new THREE.TorusGeometry(R + 0.82, 0.09, 5, 30),
        this.matGold
      );
      deckRim.rotation.x = Math.PI / 2;
      deckRim.position.y = this.deckY + 0.02;
      this.turntable.add(deckRim);

      // Central mirrored column
      const colBase = this._cyl(this.turntable, 0.95, 1.1, 0.5, 12,
        this.matDarkWood, 0, this.deckY + 0.25, 0);
      const column = this._cyl(this.turntable, 0.55, 0.62, 3.55, 12,
        this.matGold, 0, 2.35, 0);
      column.position.y = 2.35;
      const panelCount = 8;
      for (let i = 0; i < panelCount; i++) {
        const a = (i / panelCount) * TAU;
        const mat = i % 2 ? this.matMirror : this.matMirrorGold;
        const panel = this._box(this.turntable, 0.07, 2.45, 0.56, mat,
          Math.cos(a) * 0.52, 2.32, Math.sin(a) * 0.52);
        panel.rotation.y = -a + Math.PI / 2;
      }
      // Decorative collars
      [1.05, 2.35, 3.65].forEach((y) => {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.62, 0.07, 5, 16), this.matBrass);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = y;
        this.turntable.add(ring);
      });
      void colBase;

      // Canopy underside, striped roof cone and gold rim
      const canopyUnder = new THREE.Mesh(
        new THREE.CylinderGeometry(canopyR - 0.15, canopyR - 0.15, 0.14, 24),
        this.matCream
      );
      canopyUnder.position.y = 4.38;
      this.turntable.add(canopyUnder);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(canopyR, 2.05, 24, 1, false),
        this.matStripes
      );
      roof.position.y = 5.45;
      roof.receiveShadow = true;
      this.turntable.add(roof);
      const roofRim = new THREE.Mesh(
        new THREE.TorusGeometry(canopyR, 0.11, 6, 28), this.matGold);
      roofRim.rotation.x = Math.PI / 2;
      roofRim.position.y = 4.44;
      this.turntable.add(roofRim);
      const innerRing = new THREE.Mesh(
        new THREE.TorusGeometry(R + 0.72, 0.06, 5, 24), this.matGold);
      innerRing.rotation.x = Math.PI / 2;
      innerRing.position.y = 4.3;
      this.turntable.add(innerRing);

      // Scalloped valance hanging from the canopy rim
      const scallopN = 24;
      for (let i = 0; i < scallopN; i++) {
        const a = (i / scallopN) * TAU;
        const mat = i % 3 === 0 ? this.matGold : (i % 2 ? this.matRed : this.matCream);
        const scallop = new THREE.Mesh(
          new THREE.CircleGeometry(0.47, 6, Math.PI, Math.PI), mat);
        scallop.material.side = THREE.DoubleSide;
        scallop.position.set(
          Math.cos(a) * (canopyR - 0.02), 4.34, Math.sin(a) * (canopyR - 0.02));
        scallop.rotation.y = Math.PI / 2 - a;
        this.turntable.add(scallop);
      }

      // Top finial and pennant
      this._cyl(this.turntable, 0.07, 0.1, 1.45, 6, this.matBrass, 0, 7.1, 0);
      const finialBall = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 8, 6), this.matGold);
      finialBall.position.y = 6.62;
      this.turntable.add(finialBall);
      const pennant = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.9, 4), this.matRed);
      pennant.rotation.z = -Math.PI / 2;
      pennant.position.set(0.48, 7.55, 0);
      this.turntable.add(pennant);

      // Brass poles and twelve galloping horses
      const orbit = R * 0.72;
      this.orbitRadius = orbit;
      for (let i = 0; i < this.horseCount; i++) {
        const a = (i / this.horseCount) * TAU;
        const px = Math.cos(a) * orbit, pz = Math.sin(a) * orbit;
        const pole = this._cyl(this.turntable, 0.065, 0.075, 3.95, 7,
          this.matBrass, px, 2.38, pz);

        const horse = this._buildHorse(i);
        horse.group.position.set(px, 0.62, pz);
        horse.group.rotation.y = Math.PI - a;
        this.turntable.add(horse.group);

        const anchor = new THREE.Object3D();
        anchor.name = 'MerryGoRoundSeat_' + i;
        anchor.position.set(0, 1.08, 0);
        horse.group.add(anchor);
        horse.seatAnchor = anchor;
        horse.baseAngle = a;
        horse.phase = i * (Math.PI * 2 / this.horseCount) * 2.0;
        horse.baseX = px;
        horse.baseZ = pz;
        this.horses.push(horse);
        this.seatAnchors.push(anchor);
        void pole;
      }

      this.interactPoint = new THREE.Object3D();
      this.interactPoint.position.set(0, 0.52, R + 2.05);
      this.root.add(this.interactPoint);

      this.root.traverse(function (o) {
        if (o.isMesh) o.userData.dynamic = true;
      });
    }

    _buildHorse(index) {
      const group = new THREE.Group();
      const bodyMat = this.pastels[index % this.pastels.length];
      const maneMat = this.maneMats[index % this.maneMats.length];
      const trim = index % 2 ? this.matGold : this.matCream;
      const saddleMat = index % 2 ? this.matRed : this.matDarkRed;

      // Barrel body and chest/rump blocks
      this._box(group, 0.48, 0.5, 1.12, bodyMat, 0, 0.78, 0);
      this._box(group, 0.44, 0.42, 0.42, bodyMat, 0, 0.83, 0.52);
      this._box(group, 0.44, 0.42, 0.4, bodyMat, 0, 0.8, -0.52);
      // Neck and head
      const neck = this._box(group, 0.3, 0.62, 0.3, bodyMat, 0, 1.16, 0.55);
      neck.rotation.x = -0.38;
      const head = this._box(group, 0.29, 0.3, 0.48, bodyMat, 0, 1.47, 0.78);
      head.rotation.x = 0.22;
      this._box(group, 0.22, 0.19, 0.24, bodyMat, 0, 1.37, 1.04);
      // Ears
      [1, -1].forEach((s) => {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 4), bodyMat);
        ear.position.set(s * 0.11, 1.68, 0.72);
        group.add(ear);
      });
      // Eyes
      [1, -1].forEach((s) => {
        this._box(group, 0.045, 0.045, 0.03, this.matDark,
          s * 0.135, 1.52, 0.89);
      });
      // Mane
      this._box(group, 0.1, 0.5, 0.3, maneMat, 0, 1.38, 0.5).rotation.x = -0.4;
      // Tail
      const tail = this._box(group, 0.14, 0.16, 0.62, maneMat, 0, 0.92, -0.93);
      tail.rotation.x = 0.5;
      // Saddle, blanket and stirrups
      this._box(group, 0.56, 0.08, 0.58, trim, 0, 1.03, -0.02);
      this._box(group, 0.4, 0.09, 0.38, saddleMat, 0, 1.09, -0.02);
      [1, -1].forEach((s) => {
        this._box(group, 0.09, 0.38, 0.12, trim, s * 0.31, 0.8, 0.02);
      });
      // Four articulated legs
      const legs = [];
      [[-0.16, 0.35], [0.16, 0.35], [-0.17, -0.37], [0.17, -0.37]].forEach((p, i) => {
        const legPivot = new THREE.Group();
        legPivot.position.set(p[0], 0.62, p[1]);
        const leg = this._box(legPivot, 0.13, 0.48, 0.14, bodyMat, 0, -0.23, 0);
        const hoof = this._box(legPivot, 0.15, 0.09, 0.17, this.matDark, 0, -0.47, 0.01);
        group.add(legPivot);
        legs.push({ pivot: legPivot, front: i < 2 });
        void leg; void hoof;
      });

      return { group: group, legs: legs, bodyMat: bodyMat };
    }

    _setupBulbs() {
      const positions = [];
      const rimCount = 36;
      for (let i = 0; i < rimCount; i++) {
        const a = (i / rimCount) * TAU;
        positions.push(new THREE.Vector3(
          Math.cos(a) * (this.canopyRadius + 0.02),
          4.48, Math.sin(a) * (this.canopyRadius + 0.02)));
      }
      // Inner chase ring under the canopy
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        positions.push(new THREE.Vector3(
          Math.cos(a) * (this.radius + 0.72), 4.26,
          Math.sin(a) * (this.radius + 0.72)));
      }
      const geo = new THREE.OctahedronGeometry(0.11, 0);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const mesh = new THREE.InstancedMesh(geo, mat, positions.length);
      mesh.frustumCulled = false;
      const dummy = new THREE.Object3D();
      for (let i = 0; i < positions.length; i++) {
        dummy.position.copy(positions[i]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      this.turntable.add(mesh);
      this.bulbSets.push({
        mesh: mesh,
        phases: positions.map(function (_, i) { return i * 0.175; })
      });
    }

    _buildColliders() {
      this.colliders.length = 0;
      const baseBox = new THREE.Box3().setFromObject(
        this.root.children.find((o) => o.isMesh && o.geometry &&
          o.geometry.type === 'CylinderGeometry' && Math.abs(o.position.y - 0.19) < 0.01));
      if (baseBox.isEmpty()) {
        const c = new THREE.Vector3();
        this.root.getWorldPosition(c);
        baseBox.setFromCenterAndSize(
          new THREE.Vector3(c.x, c.y + 0.4, c.z),
          new THREE.Vector3((this.radius + 1.05) * 2, 0.9, (this.radius + 1.05) * 2));
      }
      this.colliders.push(baseBox);
      // Central mirrored column collider
      const c = new THREE.Vector3();
      this.root.getWorldPosition(c);
      this.colliders.push(new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(c.x, c.y + 2.2, c.z),
        new THREE.Vector3(1.3, 3.8, 1.3)
      ));
    }

    update(dt, isNight) {
      if (isNight === undefined) isNight = this.isNight;
      this.isNight = isNight;
      this.time += dt;
      this.platformAngle = (this.platformAngle + this.rotationSpeed * dt) % TAU;
      this.turntable.rotation.y = this.platformAngle;

      for (let i = 0; i < this.horses.length; i++) {
        const h = this.horses[i];
        const phase = this.time * 3.1 + h.phase;
        const lift = 0.5 + Math.sin(phase) * 0.27;
        h.group.position.y = 0.62 + lift;
        h.group.rotation.x = Math.sin(phase + 0.8) * 0.1;
        if (h.legs) {
          for (let li = 0; li < h.legs.length; li++) {
            const leg = h.legs[li];
            const swing = Math.sin(phase + (leg.front ? 0 : Math.PI)) * 0.45;
            leg.pivot.rotation.x = swing;
          }
        }
      }

      for (let si = 0; si < this.bulbSets.length; si++) {
        const set = this.bulbSets[si];
        const mesh = set.mesh;
        if (!mesh) continue;
        const col = this._bulbColor || (this._bulbColor = new THREE.Color());
        for (let i = 0; i < set.phases.length; i++) {
          const hue = (((set.phases[i] - this.time * 0.6) % 1) + 1) % 1;
          const flash = Math.sin(this.time * 8 + set.phases[i] * 6.5) > -0.25 ? 1 : 0.42;
          col.setHSL(hue, 0.95, 0.55 * (isNight ? flash : 0.44));
          mesh.setColorAt(i, col);
        }
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }

    tryInteract(playerWorldPos, maxDistance) {
      const gatePos = new THREE.Vector3();
      this.interactPoint.getWorldPosition(gatePos);
      if (!playerWorldPos || playerWorldPos.distanceTo(gatePos) > (maxDistance == null ? 5.5 : maxDistance)) {
        return null;
      }
      let nearest = null, bestDist = Infinity;
      const temp = new THREE.Vector3();
      for (let i = 0; i < this.seatAnchors.length; i++) {
        this.seatAnchors[i].getWorldPosition(temp);
        const d = playerWorldPos.distanceTo(temp);
        if (d < bestDist) { bestDist = d; nearest = this.seatAnchors[i]; }
      }
      return nearest;
    }

    getColliders() { return this.colliders; }
    getRideSeatAnchors() { return this.seatAnchors; }
  }

  CC.MerryGoRoundPSX = MerryGoRoundPSX;
})();
