/* Coastal Cruise - PSX Ferris Wheel with midway booths, operators and
 * procedural Web Audio (spatial calliope organ, wheel creaks, turnstile click).
 * Classic script pipeline: global THREE / CC, no ES module imports. */
(function () {
  'use strict';
  const THREE = window.THREE;
  const CC = window.CC = window.CC || {};
  if (!THREE) return;

  const TAU = Math.PI * 2;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  class FerrisWheelPSX {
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
      this.wheelRadius = options.wheelRadius || 9.0;
      this.gondolaCount = options.gondolaCount || 14;
      this.rotationSpeed = options.rotationSpeed == null ? 0.28 : options.rotationSpeed;
      this.isNight = options.isNight !== undefined ? options.isNight : true;

      this.root = new THREE.Group();
      this.root.name = 'FerrisWheelPSX';
      this.root.position.copy(this.position);
      this.root.rotation.y = this.rotationY;

      this.colliders = [];
      this.seatAnchors = [];
      this.gondolas = [];
      this.operators = [];
      this.bulbSets = [];
      this.time = 0;
      this.wheelAngle = 0;
      this._disposed = false;

      /* ---- Web Audio state ---- */
      this.audio = {
        ctx: null, master: null, input: null, panner: null, spatialGain: null,
        organA: null, organB: null, organGain: null, organFilter: null,
        creakSrc: null, creakFilter: null, creakGain: null,
        noiseBuffer: null, unlocked: false, gestureBound: false,
        stepTimer: 0, step: 0, creakAccum: 0, lastClickAt: -1,
        sources: new Set(), oneShots: new Set()
      };
      this._organNotes = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46,
        880.0, 698.46, 523.25, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 587.33];
      this._onGesture = (function () { this.unlockAudio(); }).bind(this);
      this._bindAudioGesture();

      this._initMaterials();
      this._buildRide();
      this._setupBulbs();
      this.root.updateMatrixWorld(true);
      this._buildColliders();
    }

    /* ------------------------------------------------------------------ */
    /*  Materials / helpers                                               */
    /* ------------------------------------------------------------------ */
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
        g.fillStyle = '#c13832'; g.fillRect(0, 0, w / 2, h);
      });
      this.texStripes.repeat.set(3, 1);
      this.texCreamStripes = this._texture(64, 64, function (g, w, h) {
        g.fillStyle = '#f2e8cf'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#2f6f8f'; g.fillRect(0, 0, w / 2, h);
      });
      this.texGoldStripes = this._texture(64, 64, function (g, w, h) {
        g.fillStyle = '#f2e8cf'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#d49a2a'; g.fillRect(0, 0, w / 2, h);
      });
      this.matSteel = L({ color: 0x8c969c });
      this.matDarkSteel = L({ color: 0x394146 });
      this.matCream = L({ color: 0xefe5c8 });
      this.matRed = L({ color: 0xc13832 });
      this.matDarkRed = L({ color: 0x7e2928 });
      this.matGold = L({ color: 0xd4a83a, emissive: 0x2a1c05 });
      this.matWood = L({ color: 0x7a583a });
      this.matDarkWood = L({ color: 0x4c3728 });
      this.matConcrete = L({ color: 0xa8a49a });
      this.matGlass = new THREE.MeshStandardMaterial({
        color: 0x9ccbd6, emissive: 0x102830, roughness: 0.22, metalness: 0.12,
        transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide
      });
      this.matStripes = L({ map: this.texStripes });
      this.matCreamStripes = L({ map: this.texCreamStripes });
      this.matGoldStripes = L({ map: this.texGoldStripes });
      this.gondolaColors = [
        0xd94e67, 0x4ea8de, 0xf4a261, 0x52b788, 0xb56576, 0xe9c46a, 0x6d597a
      ].map((c) => L({ color: c }));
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
    _beam(parent, a, b, r, mat, seg) {
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const len = Math.hypot(dx, dy, dz) || 0.01;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg || 5), mat);
      m.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(dx / len, dy / len, dz / len));
      parent.add(m);
      return m;
    }

    _signTexture(text, bg, fg) {
      return this._texture(256, 64, function (g, w, h) {
        g.fillStyle = bg || '#1b263b'; g.fillRect(0, 0, w, h);
        g.strokeStyle = fg || '#ffd166'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
        g.textAlign = 'center'; g.textBaseline = 'middle';
        let fs = 30;
        while (fs > 12) {
          g.font = 'bold ' + fs + 'px Arial';
          if (g.measureText(text).width <= w - 22) break;
          fs -= 2;
        }
        g.fillStyle = fg || '#ffe9a8';
        g.fillText(text, w / 2, h * 0.53);
      });
    }

    _label(parent, text, w, h, x, y, z, bg, fg) {
      const mat = new THREE.MeshBasicMaterial({
        map: this._signTexture(text, bg, fg), side: THREE.DoubleSide
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    }

    /* ------------------------------------------------------------------ */
    /*  Ride geometry                                                     */
    /* ------------------------------------------------------------------ */
    _buildRide() {
      const R = this.wheelRadius;
      this.hubY = R + 2.2;
      const hubY = this.hubY;

      // Stationary base foundation
      this._box(this.root, 12.2, 0.24, 4.4, this.matConcrete, 0, 0.12, 0);
      this._box(this.root, 10.4, 0.16, 3.4, this.matWood, 0, 0.31, 0);

      // Two parallel A-frame support towers either side of the wheel plane.
      [-1.2, 1.2].forEach((z) => {
        [-5.0, 5.0].forEach((fx) => {
          this._box(this.root, 1.0, 0.35, 1.0, this.matDarkSteel, fx, 0.4, z);
          this._beam(this.root, new THREE.Vector3(fx, 0.42, z),
            new THREE.Vector3(0, hubY, z), 0.15, this.matSteel, 6);
        });
        this._beam(this.root, new THREE.Vector3(-3.1, hubY * 0.47, z),
          new THREE.Vector3(3.1, hubY * 0.47, z), 0.1, this.matSteel, 5);
        this._beam(this.root, new THREE.Vector3(-1.8, hubY * 0.19, z),
          new THREE.Vector3(1.8, hubY * 0.64, z), 0.07, this.matDarkSteel, 5);
        this._beam(this.root, new THREE.Vector3(1.8, hubY * 0.19, z),
          new THREE.Vector3(-1.8, hubY * 0.64, z), 0.07, this.matDarkSteel, 5);
      });
      // Axle hub
      const axle = this._cyl(this.root, 0.5, 0.5, 3.1, 10, this.matDarkSteel, 0, hubY, 0);
      axle.rotation.x = Math.PI / 2;
      const hubCap = this._cyl(this.root, 0.72, 0.72, 0.35, 12, this.matGold, 0, hubY, 1.65);
      hubCap.rotation.x = Math.PI / 2;
      const hubCap2 = this._cyl(this.root, 0.72, 0.72, 0.35, 12, this.matGold, 0, hubY, -1.65);
      hubCap2.rotation.x = Math.PI / 2;

      // Rotating wheel (plane XY, normal local Z)
      this.wheelGroup = new THREE.Group();
      this.wheelGroup.position.set(0, hubY, 0);
      this.root.add(this.wheelGroup);

      const rimMat = this.matRed;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.18, 6, 36), rimMat);
      this.wheelGroup.add(rim);
      const rimInner = new THREE.Mesh(new THREE.TorusGeometry(R * 0.58, 0.09, 5, 28), this.matCream);
      this.wheelGroup.add(rimInner);
      const hubRing = new THREE.Mesh(new THREE.TorusGeometry(R * 0.22, 0.1, 5, 16), this.matGold);
      this.wheelGroup.add(hubRing);

      for (let i = 0; i < this.gondolaCount; i++) {
        const a = (i / this.gondolaCount) * TAU;
        const cx = Math.cos(a) * R, cy = Math.sin(a) * R;
        this._beam(this.wheelGroup, new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(cx, cy, 0), 0.075, this.matSteel, 5);
        this._beam(this.wheelGroup, new THREE.Vector3(Math.cos(a) * R * 0.22, Math.sin(a) * R * 0.22, 0),
          new THREE.Vector3(cx, cy, 0), 0.04, this.matDarkSteel, 4);
      }
      // Cross-bracing between spoke sectors
      for (let i = 0; i < this.gondolaCount; i += 2) {
        const a = (i / this.gondolaCount) * TAU;
        const b = ((i + 2) / this.gondolaCount) * TAU;
        this._beam(this.wheelGroup,
          new THREE.Vector3(Math.cos(a) * R * 0.58, Math.sin(a) * R * 0.58, 0.05),
          new THREE.Vector3(Math.cos(b) * R * 0.58, Math.sin(b) * R * 0.58, 0.05),
          0.045, this.matDarkSteel, 4);
        this._beam(this.wheelGroup,
          new THREE.Vector3(Math.cos(a) * R * 0.58, Math.sin(a) * R * 0.58, -0.05),
          new THREE.Vector3(Math.cos(b) * R * 0.58, Math.sin(b) * R * 0.58, -0.05),
          0.045, this.matDarkSteel, 4);
      }

      const seatColors = [0xd3a27e, 0xe8bd96, 0xb98a67, 0xf0c9a4];
      for (let i = 0; i < this.gondolaCount; i++) {
        const a = (i / this.gondolaCount) * TAU;
        const pivot = new THREE.Group();
        pivot.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
        this.wheelGroup.add(pivot);

        const arm = this._box(pivot, 0.1, 0.58, 0.1, this.matDarkSteel, 0, -0.29, 0);
        const cap = this._box(pivot, 0.95, 0.16, 0.9, this.matGold, 0, -0.62, 0);
        const body = this._box(pivot, 0.98, 0.52, 0.92, this.gondolaColors[i % this.gondolaColors.length], 0, -1.14, 0);
        const lip = this._box(pivot, 1.04, 0.12, 0.98, this.matCream, 0, -0.82, 0);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.78, 0.34, 8),
          this.matCreamStripes);
        roof.position.set(0, -0.44, 0);
        roof.rotation.y = Math.PI / 8;
        pivot.add(roof);
        const seat = new THREE.Object3D();
        seat.name = 'FerrisSeat_' + i;
        seat.position.set(0, -1.38, 0.02);
        pivot.add(seat);
        // Open window band on the front and back of the tub
        this._box(pivot, 0.72, 0.3, 0.94, this.matGlass, 0, -0.93, 0);
        void arm; void cap; void body; void lip; void seatColors;

        this.gondolas.push({ pivot: pivot, baseAngle: a, phase: i * 0.73 });
        this.seatAnchors.push(seat);
      }

      // Marquee sign fixed just below the axle on the front face
      this._label(this.root, 'FERRIS WHEEL  $2.50', 4.7, 0.9, 0, hubY - 1.15, 1.2,
        '#1b263b', '#ffd166');
      // Sign backing beam
      this._box(this.root, 4.8, 0.98, 0.1, this.matDarkSteel, 0, hubY - 1.15, 1.12);

      // Midway booths and their animated blocky PSX operators
      this.ticketBooth = this._createBooth('ticket', -7.4, 4.8);
      this.ringToss = this._createBooth('ring', 7.4, 4.8);
      this.cornDogs = this._createBooth('corndogs', 0, 8.8);
      this._box(this.root, 10.2, 0.12, 2.1, this.matWood, 0, 0.33, 4.8);
      this._box(this.root, 3.2, 0.12, 1.8, this.matWood, 0, 0.33, 8.8);

      this.interactPoint = new THREE.Object3D();
      this.interactPoint.position.set(0, 0.48, 3.15);
      this.root.add(this.interactPoint);

      this.root.traverse(function (o) {
        if (o.isMesh) o.userData.dynamic = true;
      });
    }

    _createBooth(kind, x, z) {
      const g = new THREE.Group();
      g.position.set(x, 0.24, z);
      this.root.add(g);
      const label = kind === 'ticket' ? 'TICKETS'
        : kind === 'ring' ? 'RING TOSS' : 'CORN DOGS';
      const trimMat = kind === 'ticket' ? this.matCreamStripes
        : kind === 'ring' ? this.matGoldStripes : this.matStripes;
      const rowMat = kind === 'ticket' ? this.matRed
        : kind === 'ring' ? this.matCream : this.matDarkRed;

      // Base counter, sides and back wall
      this._box(g, 2.9, 0.95, 1.35, this.matWood, 0, 0.48, 0);
      this._box(g, 3.05, 0.14, 1.48, this.matCream, 0, 1.0, 0);
      this._box(g, 2.9, 2.25, 0.18, this.matDarkWood, 0, 1.25, -0.62);
      this._box(g, 0.18, 2.2, 1.35, rowMat, -1.42, 1.25, 0);
      this._box(g, 0.18, 2.2, 1.35, rowMat, 1.42, 1.25, 0);

      // Striped canopy roof and scalloped valance
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.26, 2.15), trimMat);
      roof.position.set(0, 2.85, 0.12);
      roof.rotation.x = -0.1;
      g.add(roof);
      for (let i = 0; i < 6; i++) {
        const scallop = new THREE.Mesh(new THREE.CircleGeometry(0.24, 6, 0, Math.PI),
          i % 2 ? this.matCream : rowMat);
        scallop.position.set(-1.25 + i * 0.5, 2.62, 1.12);
        scallop.rotation.y = Math.PI;
        g.add(scallop);
      }
      this._box(g, 2.5, 0.66, 0.12, this.matDarkSteel, 0, 3.22, 0.55);
      this._label(g, label, 2.4, 0.58, 0, 3.22, 0.62,
        kind === 'ticket' ? '#1b3a5b' : kind === 'ring' ? '#2f2157' : '#5b1e1a',
        '#ffe9a8');
      // Little corner posts
      [-1.46, 1.46].forEach((px) => {
        this._box(g, 0.12, 2.85, 0.12, this.matDarkSteel, px, 1.42, 0.76);
      });

      // Booth-specific dressing
      if (kind === 'ticket') {
        this._box(g, 1.55, 0.95, 0.1, this.matGlass, -0.35, 1.72, 0.43);
        this._box(g, 0.5, 0.12, 0.3, this.matGold, 0.85, 1.12, 0.5);
        this._box(g, 0.32, 0.06, 0.24, this.matCream, 0.85, 1.21, 0.5);
      } else if (kind === 'ring') {
        // Shelf of colourful bottles and hanging rings
        const bottleCols = [0xd94e67, 0x4ea8de, 0xf4a261, 0x52b788, 0xe9c46a];
        for (let i = 0; i < 5; i++) {
          this._cyl(g, 0.09, 0.12, 0.38, 6,
            new THREE.MeshLambertMaterial({ color: bottleCols[i], flatShading: true }),
            -0.9 + i * 0.45, 1.29, 0.28);
          this._cyl(g, 0.045, 0.06, 0.14, 6, this.matCream,
            -0.9 + i * 0.45, 1.54, 0.28);
        }
        for (let i = 0; i < 4; i++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 4, 8),
            new THREE.MeshLambertMaterial({
              color: bottleCols[(i + 1) % bottleCols.length], flatShading: true
            }));
          ring.position.set(-0.95 + i * 0.63, 2.1, 0.42);
          ring.rotation.y = 0.3;
          g.add(ring);
        }
      } else {
        // Corndog warmer with golden sticks
        this._box(g, 1.55, 0.55, 0.48, this.matGlass, -0.35, 1.34, 0.25);
        for (let i = 0; i < 5; i++) {
          const stick = this._cyl(g, 0.04, 0.04, 0.55, 5, this.matGold,
            -0.9 + i * 0.26, 1.4, 0.25);
          stick.rotation.x = 0.35;
        }
        this._box(g, 0.9, 0.18, 0.4, this.matCream, 0.82, 1.15, 0.38);
        this._box(g, 0.55, 0.16, 0.3, this.matRed, 0.82, 1.32, 0.38);
      }

      // Animated operator behind the counter
      const op = this._createOperator(kind);
      op.group.position.set(0, 0.03, -0.18);
      g.add(op.group);
      op.baseY = op.group.position.y;
      op.boothPosition = { x: x, z: z };
      this.operators.push(op);

      return { group: g, operator: op, kind: kind, width: 3.05, depth: 1.48, x: x, z: z };
    }

    _createOperator(kind) {
      const group = new THREE.Group();
      const skin = new THREE.MeshLambertMaterial({ color: 0xe8bd96, flatShading: true });
      const shirtColor = kind === 'ticket' ? 0xc13832
        : kind === 'ring' ? 0x3f7aa3 : 0xd7a23b;
      const shirt = new THREE.MeshLambertMaterial({ color: shirtColor, flatShading: true });
      const pants = new THREE.MeshLambertMaterial({ color: 0x2e3c4e, flatShading: true });
      const hatMat = new THREE.MeshLambertMaterial({
        color: kind === 'ticket' ? 0xf2e8cf : 0xf2e8cf, flatShading: true
      });

      const body = this._box(group, 0.5, 0.66, 0.3, shirt, 0, 1.02, 0);
      // Little apron / uniform trim
      this._box(group, 0.34, 0.26, 0.02, kind === 'corndogs' ? shirt : this.matCream,
        0, 0.9, 0.16);
      const headPivot = new THREE.Group();
      headPivot.position.set(0, 1.4, 0);
      group.add(headPivot);
      this._box(headPivot, 0.36, 0.34, 0.32, skin, 0, 0.17, 0);
      this._box(headPivot, 0.4, 0.14, 0.36, hatMat, 0, 0.37, 0);
      this._box(headPivot, 0.42, 0.06, 0.44, hatMat, 0, 0.29, 0.05);
      // Eyes (facing local +Z)
      this._box(headPivot, 0.055, 0.055, 0.02, this.matDarkSteel, -0.08, 0.19, 0.165);
      this._box(headPivot, 0.055, 0.055, 0.02, this.matDarkSteel, 0.08, 0.19, 0.165);
      // Nose / mouth
      this._box(headPivot, 0.07, 0.07, 0.05, skin, 0, 0.11, 0.18);

      // Legs hidden mostly behind the counter
      this._box(group, 0.17, 0.62, 0.2, pants, -0.14, 0.36, 0);
      this._box(group, 0.17, 0.62, 0.2, pants, 0.14, 0.36, 0);
      // Shoes
      this._box(group, 0.2, 0.1, 0.28, this.matDarkSteel, -0.14, 0.05, 0.04);
      this._box(group, 0.2, 0.1, 0.28, this.matDarkSteel, 0.14, 0.05, 0.04);

      const armL = new THREE.Group();
      armL.position.set(-0.33, 1.28, 0);
      group.add(armL);
      this._box(armL, 0.15, 0.52, 0.17, shirt, 0, -0.25, 0);
      this._box(armL, 0.15, 0.14, 0.16, skin, 0, -0.55, 0);
      const armR = new THREE.Group();
      armR.position.set(0.33, 1.28, 0);
      group.add(armR);
      this._box(armR, 0.15, 0.52, 0.17, shirt, 0, -0.25, 0);
      this._box(armR, 0.15, 0.14, 0.16, skin, 0, -0.55, 0);

      // Kind-specific hat style
      if (kind === 'corndogs') {
        this._box(headPivot, 0.46, 0.05, 0.5, hatMat, 0, 0.3, 0.07);
      } else if (kind === 'ring') {
        const brim = this._box(headPivot, 0.36, 0.07, 0.22, hatMat, 0, 0.4, 0.18);
        brim.rotation.x = 0.15;
      }

      return {
        group: group, body: body, headPivot: headPivot,
        armL: armL, armR: armR, kind: kind,
        phase: kind === 'ticket' ? 0.2 : kind === 'ring' ? 2.1 : 4.3,
        baseY: 0
      };
    }

    _setupBulbs() {
      const makeSet = (parent, positions, size, phaseStep) => {
        const geo = new THREE.OctahedronGeometry(size || 0.12, 0);
        const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const mesh = new THREE.InstancedMesh(geo, mat, positions.length);
        mesh.frustumCulled = false;
        const dummy = new THREE.Object3D();
        for (let i = 0; i < positions.length; i++) {
          const p = positions[i];
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        parent.add(mesh);
        const phases = positions.map(function (_, i) { return i * (phaseStep || 0.25); });
        this.bulbSets.push({ mesh: mesh, phases: phases, baseScale: 1 });
      };

      // Rainbow bulbs on the rotating wheel rim
      const rimCount = 32;
      const rimPositions = [];
      for (let i = 0; i < rimCount; i++) {
        const a = (i / rimCount) * TAU;
        rimPositions.push(new THREE.Vector3(
          Math.cos(a) * (this.wheelRadius + 0.16),
          Math.sin(a) * (this.wheelRadius + 0.16),
          0.12
        ));
      }
      makeSet(this.wheelGroup, rimPositions, 0.13, 0.2);

      // Booth awning bulbs (stationary)
      const boothPositions = [];
      [[-7.4, 4.8], [7.4, 4.8], [0, 8.8]].forEach((b) => {
        for (let i = 0; i < 6; i++) {
          boothPositions.push(new THREE.Vector3(
            b[0] - 1.3 + i * 0.52, 3.08, b[1] + 1.0));
        }
      });
      makeSet(this.root, boothPositions, 0.1, 0.31);
    }

    _buildColliders() {
      this.colliders.length = 0;
      const boxes = this.colliders;
      // Booths and support feet
      this.root.updateMatrixWorld(true);
      const addBox = function (mesh) {
        if (mesh) boxes.push(new THREE.Box3().setFromObject(mesh));
      };
      // Booth boxes via their groups (ignore operator children velocity)
      [this.ticketBooth, this.ringToss, this.cornDogs].forEach(function (b) {
        if (!b || !b.group) return;
        addBox(b.group);
      });
      // Central wheel support feet
      this.root.traverse(function (o) {
        if (o.isMesh && o.geometry && o.geometry.type === 'BoxGeometry' &&
            o.position.y === 0.4 && Math.abs(o.position.z) <= 1.3) {
          // Only the 4 support foot blocks have dimensions 1 x 0.35 x 1
          if (Math.abs(o.scale.x - 1) < 0.01 && o.geometry.parameters.width === 1) addBox(o);
        }
      });
      // Central hub box as a small footprint
      const worldPos = new THREE.Vector3();
      this.root.getWorldPosition(worldPos);
      boxes.push(new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(worldPos.x, worldPos.y + 1.0, worldPos.z),
        new THREE.Vector3(3.2, 2.0, 2.4)
      ));
    }

    /* ------------------------------------------------------------------ */
    /*  Animated blocky operators                                         */
    /* ------------------------------------------------------------------ */
    _updateOperators(time) {
      for (let i = 0; i < this.operators.length; i++) {
        const op = this.operators[i];
        const t = time + op.phase;
        op.group.position.y = op.baseY + Math.abs(Math.sin(t * 1.6)) * 0.02;
        op.body.scale.y = 1 + Math.sin(t * 2.4) * 0.025;
        op.headPivot.rotation.y = Math.sin(t * 0.62) * 0.42 +
          Math.sin(t * 0.27 + op.phase) * 0.16;
        op.headPivot.rotation.x = Math.sin(t * 1.15) * 0.06;
        const wave = Math.pow(Math.max(0, Math.sin(t * 1.85)), 4);
        if (op.kind === 'ticket') {
          op.armR.rotation.z = 0.14 + wave * 2.0;
          op.armR.rotation.x = -0.08 - wave * 0.25;
          op.armL.rotation.z = -0.14 - wave * 0.15;
          op.armL.rotation.x = 0;
        } else if (op.kind === 'ring') {
          const toss = Math.pow(Math.max(0, Math.sin(t * 1.55)), 6);
          op.armR.rotation.z = 0.14 + toss * 2.15;
          op.armR.rotation.x = -0.1 - toss * 0.75;
          op.armL.rotation.z = -0.14 - toss * 0.7;
          op.armL.rotation.x = 0.1 + toss * 0.35;
        } else {
          op.armR.rotation.z = 0.14 + wave * 2.05;
          op.armR.rotation.x = -0.08 - wave * 0.2;
          op.armL.rotation.z = -0.14 - wave * 1.15;
          op.armL.rotation.x = 0;
        }
      }
    }

    /* ------------------------------------------------------------------ */
    /*  Procedural Web Audio Engine                                       */
    /* ------------------------------------------------------------------ */
    _bindAudioGesture() {
      if (this.audio.gestureBound || typeof window === 'undefined') return;
      this.audio.gestureBound = true;
      window.addEventListener('pointerdown', this._onGesture, { passive: true });
      window.addEventListener('keydown', this._onGesture);
    }

    _trackSource(node, oneShot) {
      return node;
    }

    unlockAudio() {
      if (this._disposed) return null;
      const A = this.audio;
      if (A.ctx) {
        if (A.ctx.state === 'suspended') {
          try {
            const p = A.ctx.resume();
            if (p && p.catch) p.catch(function () {});
          } catch (e) {}
        }
        A.unlocked = true;
        return A.ctx;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      let ctx;
      try { ctx = new AC(); } catch (e) { return null; }
      A.ctx = ctx;
      A.master = ctx.createGain();
      A.master.gain.value = 0.55;
      A.master.connect(ctx.destination);

      A.input = ctx.createGain();
      A.input.gain.value = 1;
      A.panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      A.spatialGain = ctx.createGain();
      A.spatialGain.gain.value = 0.25;
      if (A.panner) {
        A.input.connect(A.panner);
        A.panner.connect(A.spatialGain);
      } else {
        A.input.connect(A.spatialGain);
      }
      A.spatialGain.connect(A.master);
      if (A.panner) A.panner.pan.value = 0;

      // Noise buffer for metallic wheel bearing hiss and one-shot clicks
      try {
        const len = Math.floor(ctx.sampleRate * 1.5);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        A.noiseBuffer = buf;
      } catch (e) { A.noiseBuffer = null; }

      // ---- Calliope organ loop (two persistent voices sequenced in update) ----
      A.organFilter = ctx.createBiquadFilter();
      A.organFilter.type = 'lowpass';
      A.organFilter.frequency.value = 1850;
      A.organFilter.Q.value = 0.8;
      A.organGain = ctx.createGain();
      A.organGain.gain.value = 0.042;
      A.organFilter.connect(A.organGain);
      A.organGain.connect(A.input);
      A.organA = ctx.createOscillator();
      A.organA.type = 'square';
      A.organA.frequency.value = this._organNotes[0];
      A.organB = ctx.createOscillator();
      A.organB.type = 'triangle';
      A.organB.frequency.value = this._organNotes[0] * 2;
      A.organA.connect(A.organFilter);
      A.organB.connect(A.organFilter);
      A.organA.start();
      A.organB.start();
      A.sources.add(A.organA); A.sources.add(A.organB);

      // ---- Continuous wheel-bearing creak bed ----
      if (A.noiseBuffer) {
        A.creakSrc = ctx.createBufferSource();
        A.creakSrc.buffer = A.noiseBuffer;
        A.creakSrc.loop = true;
        A.creakFilter = ctx.createBiquadFilter();
        A.creakFilter.type = 'bandpass';
        A.creakFilter.frequency.value = 520;
        A.creakFilter.Q.value = 4.2;
        A.creakGain = ctx.createGain();
        A.creakGain.gain.value = 0;
        A.creakSrc.connect(A.creakFilter);
        A.creakFilter.connect(A.creakGain);
        A.creakGain.connect(A.input);
        A.creakSrc.start();
        A.sources.add(A.creakSrc);
      }
      A.unlocked = true;
      this._scheduleOrganStep(0);
      return ctx;
    }

    _scheduleOrganStep(stepIdx) {
      const A = this.audio;
      if (!A.ctx || !A.organA || !A.organB) return;
      const now = A.ctx.currentTime;
      const n = this._organNotes[stepIdx % this._organNotes.length];
      try {
        A.organA.frequency.setTargetAtTime(n, now, 0.012);
        A.organB.frequency.setTargetAtTime(n * 2, now, 0.012);
      } catch (e) {}
    }

    _playCreakBurst() {
      const A = this.audio;
      const ctx = A.ctx;
      if (!ctx || !A.input) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(230, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.5);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(560, now);
      bp.frequency.exponentialRampToValueAtTime(360, now + 0.5);
      bp.Q.value = 5.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.06, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      osc.connect(bp); bp.connect(g); g.connect(A.input);
      osc.start(now); osc.stop(now + 0.58);
      A.oneShots.add(osc);
      osc.onended = function () {
        A.oneShots.delete(osc);
        try { osc.disconnect(); bp.disconnect(); g.disconnect(); } catch (e) {}
      };
    }

    playTurnstileClick() {
      if (!this.audio.ctx) this.unlockAudio();
      const A = this.audio, ctx = A.ctx;
      if (!ctx || !A.input) return;
      A.lastClickAt = ctx.currentTime;
      for (let k = 0; k < 3; k++) {
        const start = ctx.currentTime + k * 0.048;
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(k === 0 ? 1350 : 1180, start);
        osc.frequency.exponentialRampToValueAtTime(720, start + 0.03);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1450;
        bp.Q.value = 3.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(0.11, start + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.045);
        osc.connect(bp); bp.connect(g); g.connect(A.input);
        osc.start(start); osc.stop(start + 0.06);
        A.oneShots.add(osc);
        osc.onended = function () {
          A.oneShots.delete(osc);
          try { osc.disconnect(); bp.disconnect(); g.disconnect(); } catch (e) {}
        };
      }
    }

    _updateAudio(dt, playerWorldPos, cameraRightVec) {
      const A = this.audio;
      if (!A.ctx || !A.panner || !A.spatialGain) return;
      const now = A.ctx.currentTime;
      // Organ melody sequencer
      A.stepTimer -= dt;
      if (A.stepTimer <= 0) {
        A.stepTimer += 0.27;
        A.step = (A.step + 1) % this._organNotes.length;
        this._scheduleOrganStep(A.step);
      }
      // Wheel-bearing creaks synchronized to wheel rotation speed
      const speed = Math.abs(this.rotationSpeed);
      const speedNorm = clamp(speed / 0.5, 0, 1);
      A.creakAccum += dt * speed * 2.2;
      if (A.creakAccum > 0.62) {
        A.creakAccum -= 0.62;
        this._playCreakBurst();
      }
      if (A.creakGain && A.creakFilter) {
        try {
          A.creakGain.gain.setTargetAtTime(0.012 * speedNorm, now, 0.08);
          A.creakFilter.frequency.setTargetAtTime(430 + 170 * speedNorm, now, 0.08);
        } catch (e) {}
      }

      // Spatial pan + distance attenuation from listener/camera
      const worldPos = this._worldCenter || (this._worldCenter = new THREE.Vector3());
      this.root.getWorldPosition(worldPos);
      let lx = 0, ly = 0, lz = 0;
      if (playerWorldPos) {
        lx = playerWorldPos.x; ly = playerWorldPos.y; lz = playerWorldPos.z;
      } else if (CC.Game && CC.Game.camera) {
        const c = CC.Game.camera.getWorldPosition(new THREE.Vector3());
        lx = c.x; ly = c.y; lz = c.z;
      }
      const dx = worldPos.x - lx, dz = worldPos.z - lz;
      const dist = Math.hypot(dx, dz);
      const atten = 1 / (1 + (dist / 26) * (dist / 26));
      let rx = 1, rz = 0;
      if (cameraRightVec) {
        rx = cameraRightVec.x || 0; rz = cameraRightVec.z || 0;
      } else if (CC.Game && CC.Game.camera && CC.Game.camera.matrixWorld) {
        const m = CC.Game.camera.matrixWorld.elements;
        rx = m[0]; rz = m[2];
      }
      const rl = Math.hypot(rx, rz) || 1;
      const pan = clamp(((dx / (dist || 1)) * rx + (dz / (dist || 1)) * rz) / rl * 0.92, -0.92, 0.92);
      try {
        A.panner.pan.setTargetAtTime(pan, now, 0.03);
        A.spatialGain.gain.setTargetAtTime(clamp(atten, 0, 1), now, 0.04);
      } catch (e) {}
      A.listenerDistance = dist;
      A.lastPan = pan;
    }

    disposeAudio() {
      const A = this.audio;
      if (!A) return;
      if (typeof window !== 'undefined') {
        try { window.removeEventListener('pointerdown', this._onGesture); } catch (e) {}
        try { window.removeEventListener('keydown', this._onGesture); } catch (e) {}
      }
      A.gestureBound = false;
      A.sources.forEach(function (s) {
        try { if (s.stop) s.stop(); } catch (e) {}
        try { if (s.disconnect) s.disconnect(); } catch (e) {}
      });
      A.sources.clear();
      A.oneShots.forEach(function (s) {
        try { if (s.stop) s.stop(); } catch (e) {}
        try { if (s.disconnect) s.disconnect(); } catch (e) {}
      });
      A.oneShots.clear();
      [A.organGain, A.organFilter, A.creakGain, A.creakFilter, A.input,
        A.panner, A.spatialGain, A.master].forEach(function (n) {
        try { if (n && n.disconnect) n.disconnect(); } catch (e) {}
      });
      if (A.ctx) {
        try {
          const p = A.ctx.close();
          if (p && p.catch) p.catch(function () {});
        } catch (e) {}
      }
      A.ctx = null; A.master = null; A.input = null; A.panner = null;
      A.spatialGain = null; A.organA = null; A.organB = null;
      A.organGain = null; A.organFilter = null; A.creakSrc = null;
      A.creakFilter = null; A.creakGain = null; A.unlocked = false;
    }

    getAudioState() {
      const A = this.audio;
      return {
        ctx: A.ctx,
        state: A.ctx ? A.ctx.state : null,
        unlocked: A.unlocked,
        pans: A.panner ? A.panner.pan.value : null,
        lastPan: A.lastPan,
        nodes: A.sources.size + A.oneShots.size,
        lastClickAt: A.lastClickAt,
        listenerDistance: A.listenerDistance
      };
    }

    /* ------------------------------------------------------------------ */
    /*  Frame update / interaction API                                    */
    /* ------------------------------------------------------------------ */
    update(dt, isNight, playerWorldPos, cameraRightVec) {
      if (this._disposed) return;
      if (isNight === undefined) isNight = this.isNight;
      this.isNight = isNight;
      this.time += dt;
      this.wheelAngle = (this.wheelAngle + this.rotationSpeed * dt) % TAU;
      this.wheelGroup.rotation.z = this.wheelAngle;
      for (let i = 0; i < this.gondolas.length; i++) {
        const g = this.gondolas[i];
        // Gondolas hang upright while swinging slightly as they crest the rim.
        g.pivot.rotation.z = -this.wheelAngle +
          Math.sin(this.wheelAngle * 1.4 + g.phase) * 0.045;
      }
      // Rainbow chase bulbs
      for (let si = 0; si < this.bulbSets.length; si++) {
        const set = this.bulbSets[si];
        const mesh = set.mesh;
        if (!mesh) continue;
        const col = this._bulbColor || (this._bulbColor = new THREE.Color());
        for (let i = 0; i < set.phases.length; i++) {
          const hue = (((set.phases[i] - this.time * 0.55) % 1) + 1) % 1;
          const flash = Math.sin(this.time * 8 + set.phases[i] * 7) > -0.25 ? 1 : 0.42;
          col.setHSL(hue, 0.95, 0.55 * (isNight ? flash : 0.42));
          mesh.setColorAt(i, col);
        }
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      this._updateOperators(this.time);
      this._updateAudio(dt, playerWorldPos, cameraRightVec);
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
      if (nearest) this.playTurnstileClick();
      return nearest;
    }

    getColliders() { return this.colliders; }
    getRideSeatAnchors() { return this.seatAnchors; }
  }

  CC.FerrisWheelPSX = FerrisWheelPSX;
})();
