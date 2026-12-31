/* Coastal Cruise - PSX Tilt-A-Whirl.
 * Adapted from the self-contained TiltAWhirlPSX module for the game's classic
 * script pipeline (global THREE / CC, no ES module imports). */
(function () {
  'use strict';
  const THREE = window.THREE;
  const CC = window.CC = window.CC || {};
  if (!THREE) return;

  class TiltAWhirlPSX {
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
      this.platformRadius = options.platformRadius || 8.5;
      this.carCount = options.carCount || 7;
      this.platformSpeed = options.platformSpeed || 0.72; // rad/sec
      this.isNight = options.isNight !== undefined ? options.isNight : true;

      this.root = new THREE.Group();
      this.root.name = 'TiltAWhirlPSX';
      this.root.position.copy(this.position);
      this.root.rotation.y = this.rotationY;

      this.colliders = [];
      this.seatAnchors = [];
      this.cars = [];
      this.chaseBulbs = [];
      this.time = 0;
      this.platformAngle = 0;

      this._initTextures();
      this._initMaterials();
      this._buildRide();
      this._setupChaseBulbs();

      this.root.updateMatrixWorld(true);
      this._buildColliders();
    }

    _makePixelTexture(width, height, drawFn) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      drawFn(ctx, width, height);

      const tex = new THREE.CanvasTexture(canvas);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    _initTextures() {
      this.texCheckerDeck = this._makePixelTexture(32, 32, (ctx, w, h) => {
        ctx.fillStyle = '#3a404a';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#5c6473';
        ctx.fillRect(0, 0, 16, 16);
        ctx.fillRect(16, 16, 16, 16);
      });
      this.texCheckerDeck.repeat.set(8, 8);

      this.texStripes = this._makePixelTexture(32, 32, (ctx, w, h) => {
        ctx.fillStyle = '#f2e8cf';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#c13832';
        ctx.fillRect(0, 0, 16, h);
      });
      this.texStripes.repeat.set(10, 1);

      this.texMarquee = this._makePixelTexture(128, 32, (ctx, w, h) => {
        ctx.fillStyle = '#1b263b';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#ffbe0b';
        ctx.lineWidth = 3;
        ctx.strokeRect(2, 2, w - 4, h - 4);
        ctx.fillStyle = '#ff006e';
        ctx.font = 'bold 16px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('TILT-A-WHIRL', w / 2, h / 2 + 1);
      });
    }

    _initMaterials() {
      const psxMat = (params) => new THREE.MeshLambertMaterial(Object.assign({
        flatShading: true
      }, params));

      this.matDeck = psxMat({ map: this.texCheckerDeck });
      this.matStripes = psxMat({ map: this.texStripes });
      this.matSteel = psxMat({ color: 0x6b727a });
      this.matDarkSteel = psxMat({ color: 0x353940 });
      this.matWood = psxMat({ color: 0x7a583a });
      this.matChrome = psxMat({ color: 0xc9d1d9 });
      this.matMarquee = new THREE.MeshBasicMaterial({ map: this.texMarquee });

      this.carColors = [
        psxMat({ color: 0xd94e67 }),
        psxMat({ color: 0x4ea8de }),
        psxMat({ color: 0xf4a261 }),
        psxMat({ color: 0x52b788 }),
        psxMat({ color: 0xb56576 }),
        psxMat({ color: 0xe9c46a }),
        psxMat({ color: 0x6d597a })
      ];
    }

    _getTrackElevation(theta) {
      return 0.45 + Math.sin(theta * 3.0) * 0.28;
    }

    _buildRide() {
      const R = this.platformRadius;

      // Stationary outer wooden apron
      const outerApron = new THREE.Mesh(
        new THREE.CylinderGeometry(R + 0.8, R + 0.95, 0.32, 20),
        this.matStripes
      );
      outerApron.position.y = 0.16;
      outerApron.receiveShadow = true;
      this.root.add(outerApron);

      // Perimeter operator fence & marquee arch at front (+Z)
      const archGroup = new THREE.Group();
      archGroup.position.set(0, 0, R + 0.95);
      this.root.add(archGroup);

      [-1.6, 1.6].forEach((px) => {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 3.3, 0.22),
          this.matDarkSteel
        );
        post.position.set(px, 1.65, 0);
        archGroup.add(post);
      });

      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(3.6, 0.72, 0.24),
        [
          this.matDarkSteel,
          this.matDarkSteel,
          this.matDarkSteel,
          this.matDarkSteel,
          this.matMarquee,
          this.matMarquee
        ]
      );
      signBoard.position.set(0, 3.1, 0);
      archGroup.add(signBoard);

      for (let i = 0; i < 12; i++) {
        const bx = -1.65 + (i / 11) * 3.3;
        this.chaseBulbs.push({
          parent: archGroup,
          localPos: new THREE.Vector3(bx, 2.68, 0.14),
          phase: i * 0.35,
          scale: 0.9
        });
      }

      this.interactPoint = new THREE.Object3D();
      this.interactPoint.position.set(0, 0.35, R + 1.2);
      this.root.add(this.interactPoint);

      // Rotating main turntable
      this.turntable = new THREE.Group();
      this.root.add(this.turntable);

      // Undulating 3-hill segmented floor mesh
      const segs = 24;
      const deckGeo = new THREE.CylinderGeometry(R, R, 0.22, segs, 1);
      const posAttr = deckGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);
        const dist = Math.hypot(vx, vz);
        if (dist > 1.2) {
          const theta = Math.atan2(vz, vx);
          const hill = Math.sin(theta * 3.0) * 0.28 * (dist / R);
          posAttr.setY(i, vy + hill);
        }
      }
      deckGeo.computeVertexNormals();

      const deckMesh = new THREE.Mesh(deckGeo, this.matDeck);
      deckMesh.position.y = 0.45;
      deckMesh.receiveShadow = true;
      this.turntable.add(deckMesh);

      // Central drive hub & neon light cap
      const centerHub = new THREE.Mesh(
        new THREE.CylinderGeometry(1.3, 1.5, 1.35, 10),
        this.matStripes
      );
      centerHub.position.y = 0.85;
      this.turntable.add(centerHub);

      const hubCap = new THREE.Mesh(
        new THREE.ConeGeometry(1.35, 0.75, 10),
        this.matChrome
      );
      hubCap.position.y = 1.9;
      this.turntable.add(hubCap);

      // Outer rotating rim bulbs
      const rimBulbs = 28;
      for (let b = 0; b < rimBulbs; b++) {
        const a = (b / rimBulbs) * Math.PI * 2;
        const hillY = 0.58 + Math.sin(a * 3.0) * 0.28;
        this.chaseBulbs.push({
          parent: this.turntable,
          localPos: new THREE.Vector3(
            Math.cos(a) * (R - 0.12), hillY, Math.sin(a) * (R - 0.12)),
          phase: b * 0.22,
          scale: 0.95
        });
      }

      // Free-spinning whip-action clam-shell cars
      const orbitRadius = R * 0.64;
      for (let i = 0; i < this.carCount; i++) {
        const baseTheta = (i / this.carCount) * Math.PI * 2;

        const carriage = new THREE.Group();
        carriage.position.set(
          Math.cos(baseTheta) * orbitRadius,
          this._getTrackElevation(baseTheta) + 0.14,
          Math.sin(baseTheta) * orbitRadius
        );
        this.turntable.add(carriage);

        const carSpinPivot = new THREE.Group();
        carriage.add(carSpinPivot);

        const carMat = this.carColors[i % this.carColors.length];
        const carMesh = this._createTiltCarMesh(carMat);
        carSpinPivot.add(carMesh);

        const seatAnchor = new THREE.Object3D();
        seatAnchor.name = 'TiltAWhirlSeat_' + i;
        seatAnchor.position.set(0, 0.42, 0.05);
        carSpinPivot.add(seatAnchor);

        this.cars.push({
          carriage: carriage,
          spinPivot: carSpinPivot,
          baseTheta: baseTheta,
          orbitRadius: orbitRadius,
          spinAngle: i * 0.9,
          spinVelocity: (i % 2 === 0 ? 1 : -1) * 1.4
        });
        this.seatAnchors.push(seatAnchor);
      }

      this.root.traverse(function (o) {
        if (o.isMesh) o.userData.dynamic = true;
      });
    }

    _createTiltCarMesh(bodyMat) {
      const group = new THREE.Group();

      const floor = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 0.95, 0.28, 8),
        this.matDarkSteel
      );
      floor.position.y = 0.14;
      group.add(floor);

      const hoodBack = new THREE.Mesh(
        new THREE.CylinderGeometry(1.18, 1.18, 1.05, 8, 1, false,
          Math.PI * 0.55, Math.PI * 0.9),
        bodyMat
      );
      hoodBack.position.y = 0.72;
      group.add(hoodBack);

      const canopy = new THREE.Mesh(
        new THREE.SphereGeometry(1.18, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.42),
        bodyMat
      );
      canopy.position.set(0, 1.08, -0.15);
      canopy.scale.set(1.0, 0.65, 0.95);
      group.add(canopy);

      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(1.35, 0.22, 0.55),
        this.matWood
      );
      bench.position.set(0, 0.36, -0.22);
      group.add(bench);

      const lapBar = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.07, 0.07),
        this.matChrome
      );
      lapBar.position.set(0, 0.62, 0.28);
      group.add(lapBar);

      return group;
    }

    _setupChaseBulbs() {
      const count = this.chaseBulbs.length;
      const bulbGeo = new THREE.OctahedronGeometry(0.11, 0);
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

      this.bulbInstancedMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, count);
      this.bulbInstancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.bulbInstancedMesh.frustumCulled = false;
      this.root.add(this.bulbInstancedMesh);

      this._dummyObj = new THREE.Object3D();
      this._tempColor = new THREE.Color();
      this._worldPos = new THREE.Vector3();
    }

    _updateChaseBulbs() {
      if (!this.bulbInstancedMesh) return;

      this.root.updateMatrixWorld(true);
      const invRootMatrix = new THREE.Matrix4().copy(this.root.matrixWorld).invert();

      for (let i = 0; i < this.chaseBulbs.length; i++) {
        const b = this.chaseBulbs[i];
        this._worldPos.copy(b.localPos).applyMatrix4(b.parent.matrixWorld);
        this._worldPos.applyMatrix4(invRootMatrix);

        const hue = (((b.phase - this.time * 1.6) % 1) + 1) % 1;
        const flash = Math.sin(this.time * 9.0 + b.phase * 5.0) > -0.3 ? 1.0 : 0.35;
        const brightness = this.isNight ? flash : 0.45;

        this._tempColor.setHSL(hue, 0.95, 0.55 * brightness);
        this.bulbInstancedMesh.setColorAt(i, this._tempColor);

        const s = b.scale * (flash > 0.8 ? 1.15 : 0.85);
        this._dummyObj.position.copy(this._worldPos);
        this._dummyObj.scale.set(s, s, s);
        this._dummyObj.updateMatrix();
        this.bulbInstancedMesh.setMatrixAt(i, this._dummyObj.matrix);
      }

      this.bulbInstancedMesh.instanceMatrix.needsUpdate = true;
      if (this.bulbInstancedMesh.instanceColor) {
        this.bulbInstancedMesh.instanceColor.needsUpdate = true;
      }
    }

    _buildColliders() {
      this.colliders.length = 0;
      const worldCenter = new THREE.Vector3();
      this.root.getWorldPosition(worldCenter);

      // Central drive hub collider
      this.colliders.push(
        new THREE.Box3().setFromCenterAndSize(
          new THREE.Vector3(worldCenter.x, worldCenter.y + 1.1, worldCenter.z),
          new THREE.Vector3(2.8, 2.2, 2.8)
        )
      );
    }

    update(dt, isNight) {
      if (isNight === undefined) isNight = this.isNight;
      this.isNight = isNight;
      this.time += dt;
      this.platformAngle = (this.platformAngle + this.platformSpeed * dt) % (Math.PI * 2);
      this.turntable.rotation.y = this.platformAngle;

      // Pendulum whip physics as each car crests and drops over the 3 hills.
      for (const car of this.cars) {
        const worldTheta = car.baseTheta + this.platformAngle;
        const slope = Math.cos(worldTheta * 3.0);
        const angularAccel = slope * 6.5 - car.spinVelocity * 0.85;
        car.spinVelocity = THREE.MathUtils.clamp(
          car.spinVelocity + angularAccel * dt, -5.2, 5.2);
        car.spinAngle += car.spinVelocity * dt;
        car.spinPivot.rotation.y = car.spinAngle;

        car.carriage.rotation.z = Math.cos(car.baseTheta * 3.0) * 0.12;
        car.carriage.rotation.x = Math.sin(car.baseTheta * 3.0) * 0.12;
      }

      this._updateChaseBulbs();
    }

    getColliders() { return this.colliders; }
    getRideSeatAnchors() { return this.seatAnchors; }

    tryInteract(playerWorldPos, maxDistance) {
      const gatePos = new THREE.Vector3();
      this.interactPoint.getWorldPosition(gatePos);
      if (playerWorldPos.distanceTo(gatePos) > (maxDistance || 5.5)) return null;
      let nearest = null, bestDist = Infinity;
      const temp = new THREE.Vector3();
      for (const anchor of this.seatAnchors) {
        anchor.getWorldPosition(temp);
        const d = playerWorldPos.distanceTo(temp);
        if (d < bestDist) { bestDist = d; nearest = anchor; }
      }
      return nearest;
    }
  }

  CC.TiltAWhirlPSX = TiltAWhirlPSX;
})();
