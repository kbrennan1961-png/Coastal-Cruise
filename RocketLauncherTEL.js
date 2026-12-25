/*
 * RocketLauncherTEL.js — procedural low-poly PSX heavy 8x8 TEL (ES6 module).
 * Three.js r160+ is the only runtime dependency; pass it as options.THREE or
 * expose globalThis.THREE. No models, images, fetches, or module imports are
 * required by this file.
 *
 * Minimal source-glTF usage (serve the page over HTTP for GLTFLoader.load):
 *
 *   import { create } from './RocketLauncherTEL.js';
 *   const tel = create({ THREE, scene });
 *   scene.add(tel.group);
 *   new THREE.GLTFLoader().load(
 *     'assets/downloaded_src/v2_rocket/scene.gltf',
 *     gltf => tel.attachRocket(gltf.scene)
 *   );
 *   tel.deployOutriggers(true).setElevation(65);
 *   // In the animation loop: tel.update(Math.min(clock.getDelta(), 0.1));
 *   // Launch after the boom has risen: tel.fireRocket();
 *
 * For file://, load RocketLauncherTEL.global.js and js/RocketAssets.js instead:
 *   const rocket = CC.AssetLoader.buildModel('v2_rocket');
 *   const tel = CC.RocketLauncherTEL.create({ scene });
 *   scene.add(tel.group);
 *   tel.attachRocket(rocket);
 */

export const VERSION = '1.0.0';
export const TEL_DEFAULTS = Object.freeze({
  minElevation: 0,
  maxElevation: 85,
  pivotY: 4.05,
  pivotZ: -11.8,
  elevationSpeed: 3.2,
  deploymentSpeed: 3.8,
  wheelRadius: 1.12,
  rocketScale: 1
});

const DEG = Math.PI / 180;
const HYDRAULIC_SPANS = [[0, 0.58], [0.38, 0.84], [0.68, 1]];
const HYDRAULIC_RADII = [0.25, 0.18, 0.115];

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

function smoothApproach(current, target, speed, dt) {
  const value = current + (target - current) * (1 - Math.exp(-speed * dt));
  return Math.abs(value - target) < 0.0001 ? target : value;
}

function vectorFrom(THREE, value, fallback) {
  if (value && value.isVector3) return value.clone();
  if (Array.isArray(value)) return new THREE.Vector3(value[0] || 0, value[1] || 0, value[2] || 0);
  return fallback.clone();
}

function boundsRecord(box) {
  return {
    min: [box.min.x, box.min.y, box.min.z],
    max: [box.max.x, box.max.y, box.max.z]
  };
}

/** Controller returned by create(). Public groups and state are intentional. */
export class TELController {
  constructor(options) {
    this.options = options || {};
    const THREE = this.THREE = this.options.THREE || globalThis.THREE;
    if (!THREE) throw new Error('RocketLauncherTEL requires options.THREE or globalThis.THREE');

    this.group = new THREE.Group();
    this.group.name = this.options.name || 'Heavy 8x8 Transporter Erector Launcher';
    this.chassisGroup = new THREE.Group();
    this.chassisGroup.name = 'TEL ladder chassis and running gear';
    this.cabGroup = new THREE.Group();
    this.cabGroup.name = 'TEL split armoured cab';
    this.erectorGroup = new THREE.Group();
    this.erectorGroup.name = 'TEL rear-hinge erector';
    this.cradleGroup = new THREE.Group();
    this.cradleGroup.name = 'TEL fitted lattice cradle';
    this.effectsGroup = new THREE.Group();
    this.effectsGroup.name = 'TEL PSX launch effects';
    this.group.add(this.chassisGroup, this.cabGroup, this.erectorGroup, this.effectsGroup);
    this.erectorGroup.add(this.cradleGroup);

    this.pivotY = Number.isFinite(this.options.pivotY) ? this.options.pivotY : TEL_DEFAULTS.pivotY;
    this.pivotZ = Number.isFinite(this.options.pivotZ) ? this.options.pivotZ : TEL_DEFAULTS.pivotZ;
    this.erectorGroup.position.set(0, this.pivotY, this.pivotZ);
    this.group.position.copy(vectorFrom(THREE, this.options.position, new THREE.Vector3()));
    this.group.rotation.y = Number(this.options.rotationY) || 0;
    if (this.options.scale != null) this.group.scale.setScalar(Math.max(0.001, Number(this.options.scale) || 1));

    this.state = {
      elevation: 0,
      targetElevation: 0,
      minElevation: TEL_DEFAULTS.minElevation,
      maxElevation: TEL_DEFAULTS.maxElevation,
      outriggersDeployed: false,
      outriggerAmount: 0,
      clampsOpen: false,
      clampAmount: 0,
      attached: false,
      fired: false,
      flight: false,
      speed: Number(this.options.speed) || 0,
      steering: Number(this.options.steering) || 0,
      elapsed: 0
    };
    this.rocket = null;
    this.rocketMount = null;
    this.fit = null;
    this.flight = null;
    this.wheels = [];
    this.outriggers = [];
    this.clamps = [];
    this.beacons = [];
    this.hydraulics = [];
    this.textures = {};
    this.materials = {};
    this._geometries = new Set();
    this._materials = new Set();
    this._textureSet = new Set();
    this._smokeAccumulator = 0;
    this._flameAccumulator = 0;
    this._flash = 0;
    this._disposed = false;

    this._v0 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._q0 = new THREE.Quaternion();
    this._m0 = new THREE.Matrix4();
    this._scale0 = new THREE.Vector3();
    this._identityQ = new THREE.Quaternion();
    this._color0 = new THREE.Color();
    this._unitY = new THREE.Vector3(0, 1, 0);
    this._forwardZ = new THREE.Vector3(0, 0, 1);

    this.unitBox = this._geometry(new THREE.BoxGeometry(1, 1, 1));
    this.unitCylinder = this._geometry(new THREE.CylinderGeometry(1, 1, 1, 8, 1, false));
    this.wheelRadius = Number(this.options.wheelRadius) > 0 ? Number(this.options.wheelRadius) : TEL_DEFAULTS.wheelRadius;

    this._buildTextures();
    this._buildMaterials();
    this._buildChassis();
    this._buildCab();
    this._buildOutriggers();
    this._buildErector();
    this._buildEffects();

    this.setElevation(this.options.elevation || 0);
    this.state.elevation = this.state.targetElevation;
    this.erectorGroup.rotation.x = -this.state.elevation * DEG;
    this.deployOutriggers(!!this.options.outriggersDeployed);
    if (this.options.outriggersDeployed) {
      this.state.outriggerAmount = 1;
      this._applyOutriggers();
    }
    this._updateHydraulics();
    this.group.traverse(object => {
      if (object.isMesh) {
        object.castShadow = this.options.castShadow !== false;
        object.receiveShadow = this.options.receiveShadow !== false;
      }
    });
    this.group.userData.tel = this;
  }

  _geometry(geometry) {
    this._geometries.add(geometry);
    return geometry;
  }

  _material(material) {
    this._materials.add(material);
    return material;
  }

  _pixelTexture(key, size, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d', { alpha: false });
    context.imageSmoothingEnabled = false;
    paint(context, size);
    const THREE = this.THREE;
    const texture = new THREE.CanvasTexture(canvas);
    texture.name = 'TEL pixel ' + key;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    this.textures[key] = texture;
    this._textureSet.add(texture);
    return texture;
  }

  _buildTextures() {
    this._pixelTexture('camo', 128, (ctx, size) => {
      ctx.fillStyle = '#596044';
      ctx.fillRect(0, 0, size, size);
      const patches = [
        ['#343c2e', 0, 8, 42, 25], ['#343c2e', 70, 0, 42, 30],
        ['#343c2e', 31, 69, 48, 34], ['#747654', 42, 27, 38, 29],
        ['#747654', 89, 64, 39, 35], ['#454b36', 0, 99, 31, 29],
        ['#454b36', 97, 30, 31, 23], ['#7f805a', 9, 48, 25, 18]
      ];
      patches.forEach(p => {
        ctx.fillStyle = p[0];
        ctx.fillRect(p[1], p[2], p[3], p[4]);
        ctx.fillRect((p[1] + 7) % size, (p[2] + size - 5) % size, Math.max(5, p[3] - 12), 5);
      });
      // Deliberately hard one-pixel panel seams and two-pixel rivets.
      ctx.fillStyle = '#252c24';
      [1, 63, 126].forEach(x => ctx.fillRect(x, 0, 1, size));
      [2, 62, 125].forEach(y => ctx.fillRect(0, y, size, 1));
      ctx.fillStyle = '#9a9b70';
      for (let y = 6; y < size; y += 12) {
        for (let x = 6; x < size; x += 16) ctx.fillRect(x, y, 2, 2);
      }
      ctx.fillStyle = 'rgba(20,24,18,0.32)';
      for (let i = 0; i < 90; i++) {
        const x = (i * 37 + 11) % size, y = (i * 61 + 7) % size;
        ctx.fillRect(x, y, 2, 1);
      }
    });
    this._pixelTexture('hazard', 64, (ctx, size) => {
      ctx.fillStyle = '#d6aa24';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#1d211e';
      for (let x = -size; x < size * 2; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 12, 0);
        ctx.lineTo(x + size + 12, size);
        ctx.lineTo(x + size, size);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#f1ca3d';
      for (let y = 3; y < size; y += 16) ctx.fillRect(0, y, size, 1);
    });
    this._pixelTexture('tire', 64, (ctx, size) => {
      ctx.fillStyle = '#202421';
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 12) {
        for (let x = 0; x < size; x += 16) {
          ctx.fillStyle = '#0e1210';
          ctx.fillRect(x + ((y / 12) % 2) * 8, y, 8, 7);
          ctx.fillStyle = '#3b4038';
          ctx.fillRect(x + ((y / 12) % 2) * 8, y, 8, 2);
        }
      }
      ctx.fillStyle = '#111512';
      ctx.fillRect(0, 30, size, 3);
    });
    this._pixelTexture('rim', 64, (ctx, size) => {
      ctx.fillStyle = '#323a32';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#777c67';
      ctx.fillRect(4, 4, 56, 56);
      ctx.fillStyle = '#424b40';
      ctx.fillRect(10, 10, 44, 44);
      ctx.fillStyle = '#94977b';
      ctx.fillRect(23, 23, 18, 18);
      ctx.fillStyle = '#1c241f';
      [[15, 15], [43, 15], [15, 43], [43, 43], [29, 10], [29, 48], [10, 29], [48, 29]]
        .forEach(p => ctx.fillRect(p[0], p[1], 6, 6));
      ctx.fillStyle = '#b2b395';
      ctx.fillRect(29, 29, 6, 6);
    });
    this._pixelTexture('lights', 64, (ctx, size) => {
      ctx.fillStyle = '#493d25';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#ffbc45';
      ctx.fillRect(5, 5, 54, 54);
      ctx.fillStyle = '#fff2b0';
      ctx.fillRect(10, 10, 44, 34);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(14, 14, 36, 16);
      ctx.fillStyle = '#bb6a22';
      for (let x = 8; x < 60; x += 8) ctx.fillRect(x, 46, 3, 12);
    });
    this._pixelTexture('console', 64, (ctx, size) => {
      ctx.fillStyle = '#101b18';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#24352a';
      for (let y = 4; y < 60; y += 15) ctx.fillRect(3, y, 58, 11);
      ctx.fillStyle = '#78d68a';
      for (let i = 0; i < 16; i++) ctx.fillRect(6 + (i % 4) * 14, 7 + Math.floor(i / 4) * 15, 7, 3);
      ctx.fillStyle = '#d6b94c';
      [[8, 12], [36, 27], [22, 42], [50, 57]].forEach(p => ctx.fillRect(p[0], p[1], 3, 3));
      ctx.fillStyle = '#b84b35';
      ctx.fillRect(49, 8, 6, 6);
    });
  }

  _buildMaterials() {
    const THREE = this.THREE;
    const lambert = (color, map, extra) => this._material(new THREE.MeshLambertMaterial(Object.assign({
      color, map: map || null, flatShading: true
    }, extra || {})));
    this.materials.camo = lambert(0xffffff, this.textures.camo);
    this.materials.camoDark = lambert(0x78806c, this.textures.camo);
    this.materials.olive = lambert(0x4b533d);
    this.materials.oliveLight = lambert(0x73795a);
    this.materials.dark = lambert(0x202722);
    this.materials.steel = lambert(0x737c78);
    this.materials.piston = lambert(0xaeb8ae);
    this.materials.hazard = lambert(0xffffff, this.textures.hazard);
    this.materials.tire = lambert(0xffffff, this.textures.tire);
    this.materials.rim = lambert(0xffffff, this.textures.rim);
    this.materials.glass = lambert(0x69838a, null, {
      transparent: true, opacity: 0.82, depthWrite: true
    });
    this.materials.light = this._material(new THREE.MeshLambertMaterial({
      color: 0xffffff, map: this.textures.lights, emissive: 0xffa12d,
      emissiveMap: this.textures.lights, emissiveIntensity: 1.25, flatShading: true
    }));
    this.materials.console = this._material(new THREE.MeshLambertMaterial({
      color: 0xffffff, map: this.textures.console, emissive: 0x3caa60,
      emissiveMap: this.textures.console, emissiveIntensity: 0.8, flatShading: true
    }));
    this.materials.beacon = this._material(new THREE.MeshLambertMaterial({
      color: 0xe36c19, emissive: 0xff5a08, emissiveIntensity: 1.5, flatShading: true
    }));
    this.materials.redLight = this._material(new THREE.MeshLambertMaterial({
      color: 0xa3291c, emissive: 0xff2c12, emissiveIntensity: 0.5, flatShading: true
    }));
  }

  _box(parent, width, height, depth, x, y, z, material) {
    const mesh = new this.THREE.Mesh(this.unitBox, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    parent.add(mesh);
    return mesh;
  }

  _bevelBox(parent, width, height, depth, x, y, z, material, bevel) {
    const THREE = this.THREE;
    const b = Math.min(bevel == null ? 0.1 : bevel, width * 0.2, height * 0.2, depth * 0.2);
    const shape = new THREE.Shape();
    const left = -width / 2 + b, right = width / 2 - b;
    const bottom = -height / 2 + b, top = height / 2 - b;
    shape.moveTo(left, bottom);
    shape.lineTo(right, bottom);
    shape.lineTo(right, top);
    shape.lineTo(left, top);
    shape.closePath();
    const geometry = this._geometry(new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.001, depth - 2 * b), steps: 1,
      bevelEnabled: b > 0, bevelSegments: 1, bevelSize: b,
      bevelThickness: b, curveSegments: 1
    }));
    geometry.translate(0, 0, -depth / 2 + b);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  _cylinder(parent, radius, length, x, y, z, material, axis) {
    const mesh = new this.THREE.Mesh(this.unitCylinder, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(radius, length, radius);
    if (axis === 'x') mesh.rotation.z = Math.PI / 2;
    else if (axis === 'z') mesh.rotation.x = Math.PI / 2;
    parent.add(mesh);
    return mesh;
  }

  _beam(parent, start, end, width, material, depth) {
    const THREE = this.THREE;
    const a = vectorFrom(THREE, start, new THREE.Vector3());
    const b = vectorFrom(THREE, end, new THREE.Vector3());
    const direction = b.clone().sub(a);
    const length = Math.max(0.001, direction.length());
    const mesh = new THREE.Mesh(this.unitBox, material);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.scale.set(width, length, depth == null ? width : depth);
    mesh.quaternion.setFromUnitVectors(this._unitY, direction.normalize());
    parent.add(mesh);
    return mesh;
  }

  _setCylinderBetween(mesh, start, end, radius) {
    const direction = this._v0.copy(end).sub(start);
    const length = Math.max(0.001, direction.length());
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.scale.set(radius, length, radius);
    mesh.quaternion.setFromUnitVectors(this._unitY, direction.normalize());
  }

  _buildChassis() {
    const THREE = this.THREE;
    const m = this.materials;
    const group = this.chassisGroup;
    // Twin ladder rails, eight crossmembers and a tread-plate equipment deck.
    [-1.55, 1.55].forEach(x => {
      this._bevelBox(group, 0.42, 0.66, 26.2, x, 2.05, 0, m.dark, 0.07);
      this._box(group, 0.1, 0.1, 25.7, x, 2.42, 0, m.hazard);
    });
    for (let z = -12; z <= 12; z += 3.4) {
      this._box(group, 3.5, 0.35, 0.32, 0, 2.03, z, m.steel);
      this._beam(group, [-1.5, 1.77, z - 0.65], [1.5, 1.77, z + 0.65], 0.12, m.dark);
    }
    this._box(group, 4.8, 0.18, 20.8, 0, 2.52, -1.0, m.camoDark);
    this._bevelBox(group, 5.5, 0.4, 0.48, 0, 1.95, 13.05, m.hazard, 0.06);
    this._bevelBox(group, 5.2, 0.42, 0.5, 0, 2.0, -13.2, m.dark, 0.06);

    // Fuel tanks, air reservoirs and their retention straps.
    [-1, 1].forEach(side => {
      this._cylinder(group, 0.57, 3.2, side * 2.18, 1.82, 0.3, m.oliveLight, 'z');
      [-0.85, 1.45].forEach(z => this._cylinder(group, 0.595, 0.12, side * 2.18, 1.82, z, m.dark, 'z'));
      this._cylinder(group, 0.24, 1.6, side * 1.96, 1.42, -2.25, m.steel, 'z');
      this._cylinder(group, 0.19, 1.25, side * 1.98, 1.35, 3.15, m.steel, 'z');
      this._box(group, 0.14, 0.14, 2.1, side * 2.42, 2.52, 0.3, m.hazard);
    });

    // Front winch, cable drum, fairlead and rear towing hardware.
    this._cylinder(group, 0.44, 1.9, 0, 2.65, 12.25, m.dark, 'x');
    this._cylinder(group, 0.34, 1.45, 0, 2.65, 12.25, m.steel, 'x');
    [-1.02, 1.02].forEach(x => this._box(group, 0.18, 0.95, 0.75, x, 2.55, 12.2, m.olive));
    this._box(group, 1.6, 0.18, 0.18, 0, 2.08, 13.35, m.steel);
    this._beam(group, [0, 1.95, -13.1], [0, 1.25, -13.9], 0.25, m.steel);
    const hitch = new THREE.Mesh(this._geometry(new THREE.TorusGeometry(0.32, 0.09, 4, 8)), m.steel);
    hitch.position.set(0, 1.18, -14.0);
    group.add(hitch);

    const axleZ = [9.55, 4.25, -4.25, -9.55];
    const tireGeometry = this._geometry(new THREE.CylinderGeometry(
      this.wheelRadius, this.wheelRadius, 0.76, 8, 1, false));
    axleZ.forEach((z, axle) => {
      this._cylinder(group, 0.18, 4.95, 0, 1.22, z, m.dark, 'x');
      this._cylinder(group, 0.34, 0.7, 0, 1.22, z, m.steel, 'x');
      [-1, 1].forEach(side => {
        const steeringPivot = new THREE.Group();
        const rollPivot = new THREE.Group();
        steeringPivot.position.set(side * 2.6, this.wheelRadius, z);
        steeringPivot.add(rollPivot);
        group.add(steeringPivot);
        const tire = new THREE.Mesh(tireGeometry, m.tire);
        tire.rotation.z = Math.PI / 2;
        rollPivot.add(tire);
        const rim = this._cylinder(rollPivot, this.wheelRadius * 0.49, 0.8, 0, 0, 0, m.rim, 'x');
        const hub = this._cylinder(rollPivot, this.wheelRadius * 0.18, 0.86, 0, 0, 0, m.steel, 'x');
        this._beam(group, [side * 1.45, 1.85, z - 0.55], [side * 2.38, 1.08, z], 0.15, m.steel);
        this._beam(group, [side * 1.45, 1.85, z + 0.55], [side * 2.38, 1.08, z], 0.15, m.steel);
        const shock = this._cylinder(group, 0.105, 1, 0, 0, 0, m.piston);
        this._setCylinderBetween(shock,
          new THREE.Vector3(side * 1.75, 2.25, z), new THREE.Vector3(side * 2.38, 1.25, z), 0.105);
        this._bevelBox(group, 1.18, 0.2, this.wheelRadius * 2.35,
          side * 2.55, this.wheelRadius * 2 + 0.22, z, m.camo, 0.04);
        this._box(group, 0.12, 0.68, this.wheelRadius * 2.05,
          side * 3.08, this.wheelRadius * 1.76, z, m.camoDark);
        this.wheels.push({ steeringPivot, rollPivot, tire, rim, hub, axle, side, z, shock });
      });
    });

    // Head/tail lamps are geometry, so the module does not depend on night lights.
    [-1.8, 1.8].forEach(x => this._bevelBox(group, 0.52, 0.42, 0.12, x, 2.55, 13.32, m.light, 0.035));
    [-2.05, 2.05].forEach(x => this._box(group, 0.38, 0.3, 0.1, x, 2.3, -13.48, m.redLight));
  }

  _buildCab() {
    const THREE = this.THREE;
    const m = this.materials;
    const group = this.cabGroup;
    [-1, 1].forEach(side => {
      const x = side * 1.42;
      this._bevelBox(group, 2.35, 2.75, 4.15, x, 3.73, 10.05, m.camo, 0.18);
      this._bevelBox(group, 2.44, 0.22, 4.28, x, 5.14, 10.02, m.camoDark, 0.05);
      this._bevelBox(group, 2.18, 0.65, 0.18, x, 2.73, 12.12, m.camoDark, 0.05);
      // Sloped armoured visor, side glazing, console and two separate wipers.
      const visor = this._bevelBox(group, 1.91, 0.84, 0.075, x, 4.28, 12.15, m.glass, 0.025);
      visor.rotation.x = -0.11;
      this._bevelBox(group, 0.075, 0.76, 1.55, side * 2.615, 4.24, 10.25, m.glass, 0.02);
      const consoleMesh = this._box(group, 1.55, 0.5, 0.055, x, 3.69, 11.86, m.console);
      consoleMesh.rotation.x = -0.24;
      [-0.47, 0.47].forEach(offset => {
        this._beam(group, [x + offset - 0.25, 3.94, 12.225], [x + offset + 0.21, 4.47, 12.175], 0.035, m.dark);
      });
      this._box(group, 0.36, 0.09, 0.08, side * 2.64, 3.36, 9.75, m.steel);
      this._box(group, 0.07, 1.7, 0.05, side * 2.625, 3.52, 9.0, m.dark);

      // Mirror arms and angular mirror housings.
      this._beam(group, [side * 2.55, 4.55, 11.45], [side * 3.05, 4.55, 11.68], 0.055, m.steel);
      this._beam(group, [side * 3.05, 4.55, 11.68], [side * 3.12, 4.12, 11.68], 0.05, m.steel);
      this._bevelBox(group, 0.16, 0.6, 0.42, side * 3.13, 4.04, 11.68, m.dark, 0.035);
      this._box(group, 0.03, 0.46, 0.3, side * 3.225, 4.04, 11.68, m.glass);

      this._cylinder(group, 0.64, 0.14, x, 5.3, 9.63, m.dark);
      this._cylinder(group, 0.53, 0.17, x, 5.39, 9.63, m.camoDark);
      this._beam(group, [x - 0.35, 5.5, 9.63], [x + 0.35, 5.5, 9.63], 0.055, m.steel);

      // Whip antennas and a spinning two-lamp amber beacon on each roof.
      this._cylinder(group, 0.09, 0.18, side * 2.05, 5.32, 8.45, m.dark);
      this._cylinder(group, 0.025, 1.55, side * 2.05, 6.15, 8.45, m.steel);
      const beacon = new THREE.Group();
      beacon.position.set(x, 5.42, 11.0);
      group.add(beacon);
      this._cylinder(beacon, 0.23, 0.12, 0, 0, 0, m.dark);
      this._box(beacon, 0.5, 0.24, 0.18, 0, 0.19, 0, m.beacon);
      this._box(beacon, 0.12, 0.29, 0.34, 0, 0.19, 0, m.beacon);
      this.beacons.push(beacon);
    });

    // Right-side snorkel: octagonal vertical stack, elbow and rain cap.
    this._cylinder(group, 0.115, 3.0, 2.79, 4.05, 8.55, m.dark);
    this._beam(group, [2.79, 5.47, 8.55], [2.79, 5.47, 9.0], 0.2, m.dark);
    this._cylinder(group, 0.18, 0.14, 2.79, 5.56, 9.0, m.steel);
    this._box(group, 0.08, 2.4, 0.12, 2.61, 3.75, 8.55, m.hazard);
    // Armoured central tunnel keeps the two cabs visibly split.
    this._bevelBox(group, 0.42, 1.18, 4.4, 0, 2.98, 10.0, m.dark, 0.08);
  }

  _buildOutriggers() {
    const m = this.materials;
    const group = this.chassisGroup;
    [-7.6, 6.25].forEach(z => {
      [-1, 1].forEach(side => {
        const anchor = new this.THREE.Group();
        anchor.position.set(side * 1.9, 2.15, z);
        group.add(anchor);
        this._bevelBox(anchor, 1.15, 0.54, 0.72, side * 0.25, 0, 0, m.camoDark, 0.06);
        const extension = this._box(anchor, 1, 0.3, 0.42, 0, 0, 0, m.steel);
        const leg = new this.THREE.Group();
        anchor.add(leg);
        this._cylinder(leg, 0.25, 1.1, 0, -0.45, 0, m.olive);
        const piston = this._cylinder(leg, 0.13, 1, 0, -1, 0, m.piston);
        const pad = this._bevelBox(leg, 1.15, 0.16, 1.05, 0, -2, 0, m.hazard, 0.04);
        this._cylinder(leg, 0.2, 0.22, 0, -1.82, 0, m.dark);
        this.outriggers.push({ anchor, extension, leg, piston, pad, side, z });
      });
    });
    this._applyOutriggers();
  }

  _applyOutriggers() {
    const t = this.state.outriggerAmount;
    this.outriggers.forEach(unit => {
      const reach = 0.55 + t * 2.35;
      unit.extension.scale.x = reach;
      unit.extension.position.x = unit.side * reach * 0.5;
      unit.leg.position.x = unit.side * reach;
      const footY = -0.2 - t * 1.83;
      unit.pad.position.y = footY;
      const pistonTop = -0.55;
      const length = Math.max(0.15, pistonTop - footY);
      unit.piston.position.y = footY + length * 0.5;
      unit.piston.scale.y = length;
      unit.leg.rotation.z = unit.side * (1 - t) * -0.13;
    });
  }

  _buildErector() {
    const m = this.materials;
    const group = this.erectorGroup;
    // Rear trunnion and gearbox stay visibly associated with the hinge.
    this._cylinder(group, 0.58, 4.1, 0, 0, 0, m.dark, 'x');
    [-2.15, 2.15].forEach(x => {
      this._cylinder(group, 0.74, 0.28, x, 0, 0, m.camoDark, 'x');
      this._cylinder(group, 0.28, 0.36, x, 0, 0, m.steel, 'x');
    });
    this._bevelBox(this.chassisGroup, 4.9, 0.8, 1.6, 0, this.pivotY - 0.55, this.pivotZ, m.camo, 0.12);
    this.hydraulicAttachZ = 7.5;
    [-1, 1].forEach(side => {
      const stages = [];
      for (let stage = 0; stage < 3; stage++) {
        const material = stage === 2 ? m.piston : (stage === 1 ? m.steel : m.oliveLight);
        const mesh = this._cylinder(this.chassisGroup, 1, 1, 0, 0, 0, material);
        stages.push(mesh);
      }
      this.hydraulics.push({
        side,
        stages,
        anchor: new this.THREE.Vector3(side * 1.5, 2.55, -3.75),
        end: new this.THREE.Vector3(),
        starts: stages.map(() => new this.THREE.Vector3()),
        ends: stages.map(() => new this.THREE.Vector3())
      });
    });
    // Default empty cradle is replaced and exactly resized by attachRocket().
    this._fitCradle({ length: 21, radius: 1.65, tailMargin: 0.8, centerZ: 11.3 });
  }

  _clearCradle() {
    while (this.cradleGroup.children.length) this.cradleGroup.remove(this.cradleGroup.children[0]);
    this.clamps.length = 0;
  }

  _fitCradle(fit) {
    const THREE = this.THREE;
    const m = this.materials;
    this._clearCradle();
    const length = fit.length;
    const radius = fit.radius;
    const tail = fit.tailMargin;
    const centerZ = fit.centerZ;
    const width = radius * 2 + 0.9;
    const railLength = length + tail * 1.5;
    const railX = radius * 0.64 + 0.35;
    [-railX, railX].forEach(x => {
      this._bevelBox(this.cradleGroup, 0.28, 0.36, railLength, x, 0.16, centerZ, m.camoDark, 0.04);
      this._box(this.cradleGroup, 0.12, 0.12, railLength - 0.3, x, 0.41, centerZ, m.steel);
    });
    this._box(this.cradleGroup, 0.32, 0.28, railLength, 0, -0.02, centerZ, m.dark);
    const bays = Math.max(5, Math.ceil(length / 2.4));
    for (let i = 0; i <= bays; i++) {
      const z = tail - 0.25 + length * i / bays;
      this._box(this.cradleGroup, width, 0.18, 0.2, 0, 0.22, z, i % 3 === 0 ? m.hazard : m.steel);
      if (i < bays) {
        const nextZ = tail - 0.25 + length * (i + 1) / bays;
        [-1, 1].forEach(side => {
          const x = side * (radius + 0.34);
          this._beam(this.cradleGroup, [x, 0.02, z], [x, 0.7, nextZ], 0.1, m.oliveLight);
          this._beam(this.cradleGroup, [x, 0.7, z], [x, 0.02, nextZ], 0.1, m.oliveLight);
        });
      }
    }
    // Three adjustable paired clamps. Their pivots, arm length and pad span all
    // derive from the normalized rocket radius and exact longitudinal extent.
    [0.18, 0.5, 0.82].forEach((fraction, index) => {
      const z = tail + length * fraction;
      [-1, 1].forEach(side => {
        const pivot = new THREE.Group();
        pivot.position.set(side * (radius + 0.32), 0.46, z);
        this.cradleGroup.add(pivot);
        const armLength = Math.max(0.85, radius * 0.83);
        this._bevelBox(pivot, 0.2, armLength, 0.34, 0, armLength * 0.5, 0, m.camo, 0.035);
        this._box(pivot, 0.36, 0.32, 0.56, -side * 0.14, armLength, 0, m.dark);
        this._cylinder(pivot, 0.18, 0.46, 0, 0, 0, m.steel, 'z');
        this.clamps.push({ pivot, side, index, radius, z });
      });
    });

    this.deflector = new THREE.Group();
    this.deflector.name = 'Fitted angled jet-blast deflector';
    this.deflector.position.set(0, -0.28, tail - Math.max(0.85, radius * 0.38));
    this.deflector.rotation.x = -0.55;
    this.cradleGroup.add(this.deflector);
    const deflectorLength = Math.max(1.8, radius * 0.92);
    this._bevelBox(this.deflector, width + 0.6, 0.22, deflectorLength,
      0, 0, 0, m.steel, 0.04);
    this._box(this.deflector, width + 0.35, 0.055, deflectorLength * 0.82,
      0, 0.14, 0, m.hazard);
    [-1, 1].forEach(side => this._beam(this.deflector,
      [side * width * 0.43, -0.1, -deflectorLength * 0.4],
      [side * width * 0.43, -0.9, deflectorLength * 0.35], 0.13, m.dark));
    this.hydraulicAttachZ = clamp(length * 0.36, 5.5, 10.5);
  }

  _buildEffects() {
    const THREE = this.THREE;
    const smokeMaterial = this._material(new THREE.MeshLambertMaterial({
      color: 0x76786f, flatShading: true, transparent: true, opacity: 0.58,
      depthWrite: false
    }));
    const flameMaterial = this._material(new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.9,
      depthWrite: false
    }));
    this.smokeMesh = new THREE.InstancedMesh(
      this._geometry(new THREE.IcosahedronGeometry(1, 0)), smokeMaterial, 88);
    this.flameMesh = new THREE.InstancedMesh(
      this._geometry(new THREE.OctahedronGeometry(1, 0)), flameMaterial, 48);
    this.smokeMesh.name = 'Pooled PSX smoke';
    this.flameMesh.name = 'Pooled PSX flame';
    this.smokeMesh.frustumCulled = this.flameMesh.frustumCulled = false;
    if (THREE.DynamicDrawUsage) {
      this.smokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.flameMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    this.effectsGroup.add(this.smokeMesh, this.flameMesh);
    this.smokeParticles = this._makeParticlePool(this.smokeMesh, 88);
    this.flameParticles = this._makeParticlePool(this.flameMesh, 48);
    this.launchLight = new THREE.PointLight(0xff6818, 0, 24, 2);
    this.launchLight.name = 'Flickering launch light';
    this.effectsGroup.add(this.launchLight);
  }

  _makeParticlePool(mesh, count) {
    const particles = [];
    this._m0.makeScale(0, 0, 0);
    for (let i = 0; i < count; i++) {
      mesh.setMatrixAt(i, this._m0);
      particles.push({
        alive: false, position: new this.THREE.Vector3(), velocity: new this.THREE.Vector3(),
        life: 0, maxLife: 1, size: 1, growth: 0
      });
    }
    mesh.instanceMatrix.needsUpdate = true;
    return particles;
  }

  _spawnParticle(pool, mesh, worldPosition, worldVelocity, life, size, growth, smoke) {
    let particle = null;
    let index = -1;
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].alive) { particle = pool[i]; index = i; break; }
    }
    if (!particle) {
      index = Math.floor(Math.random() * pool.length);
      particle = pool[index];
    }
    this.effectsGroup.updateWorldMatrix(true, false);
    particle.position.copy(worldPosition);
    this.effectsGroup.worldToLocal(particle.position);
    this._m0.copy(this.effectsGroup.matrixWorld).invert();
    particle.velocity.copy(worldVelocity).transformDirection(this._m0)
      .multiplyScalar(worldVelocity.length());
    particle.life = particle.maxLife = life;
    particle.size = size;
    particle.growth = growth;
    particle.alive = true;
    if (!smoke && mesh.setColorAt) {
      this._color0.setHex(Math.random() > 0.45 ? 0xffb128 : 0xff4b0b);
      mesh.setColorAt(index, this._color0);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  _spawnLaunchParticles(nozzle, direction, initial) {
    const THREE = this.THREE;
    const countSmoke = initial ? 16 : 1;
    const countFlame = initial ? 24 : 2;
    for (let i = 0; i < countFlame; i++) {
      const position = nozzle.clone().add(new THREE.Vector3(
        (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5));
      const velocity = direction.clone().multiplyScalar(-5 - Math.random() * 9);
      velocity.x += (Math.random() - 0.5) * 4;
      velocity.y += (Math.random() - 0.5) * 4;
      velocity.z += (Math.random() - 0.5) * 4;
      this._spawnParticle(this.flameParticles, this.flameMesh, position, velocity,
        0.25 + Math.random() * 0.35, 0.22 + Math.random() * 0.5, 0.8, false);
    }
    for (let i = 0; i < countSmoke; i++) {
      const position = nozzle.clone().addScaledVector(direction, -Math.random() * 1.3);
      const velocity = direction.clone().multiplyScalar(-1.5 - Math.random() * 3.0);
      velocity.x += (Math.random() - 0.5) * 2.1;
      velocity.y += 0.8 + Math.random() * 1.5;
      velocity.z += (Math.random() - 0.5) * 2.1;
      this._spawnParticle(this.smokeParticles, this.smokeMesh, position, velocity,
        1.5 + Math.random() * 2.2, 0.35 + Math.random() * 0.6, 0.65 + Math.random() * 0.5, true);
    }
    this.launchLight.position.copy(nozzle);
    this.effectsGroup.worldToLocal(this.launchLight.position);
  }

  _updateParticlePool(pool, mesh, dt, smoke) {
    for (let i = 0; i < pool.length; i++) {
      const particle = pool[i];
      if (!particle.alive) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.alive = false;
        this._m0.makeScale(0, 0, 0);
        mesh.setMatrixAt(i, this._m0);
        continue;
      }
      particle.position.addScaledVector(particle.velocity, dt);
      if (smoke) particle.velocity.y += dt * 0.22;
      const age = 1 - particle.life / particle.maxLife;
      const fadeScale = smoke ? Math.min(1, particle.life * 2) : Math.min(1, particle.life * 6);
      const size = Math.max(0.001, (particle.size + particle.growth * age) * fadeScale);
      // Quantised PSX particle sizes/positions shimmer instead of smooth sprites.
      const snap = smoke ? 0.0625 : 0.125;
      this._v0.set(
        Math.round(particle.position.x / snap) * snap,
        Math.round(particle.position.y / snap) * snap,
        Math.round(particle.position.z / snap) * snap);
      this._scale0.setScalar(Math.max(0.015, Math.round(size / snap) * snap));
      this._m0.compose(this._v0, this._identityQ, this._scale0);
      mesh.setMatrixAt(i, this._m0);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Normalize and mount a glTF scene or AssetLoader model. The longest bounding
   * axis is treated as positive-end nose-forward unless userData.forwardAxis (or
   * options.rocketForward) supplies a direction. Exact fitted dimensions are
   * returned and retained as controller.fit / state.rocketFit.
   */
  attachRocket(rocketScene) {
    const THREE = this.THREE;
    if (!rocketScene || !rocketScene.isObject3D) throw new TypeError('attachRocket expects a THREE.Object3D/glTF scene');
    if (this.flight) throw new Error('Use reloadRocket(newRocketScene) after firing');
    if (this.rocketMount) {
      this.erectorGroup.remove(this.rocketMount);
      this.rocketMount = null;
      this.rocket = null;
    }

    const mount = new THREE.Group();
    mount.name = 'Box3-normalized rocket mount';
    mount.add(rocketScene);
    mount.updateMatrixWorld(true);
    const sourceBox = new THREE.Box3().setFromObject(rocketScene);
    if (sourceBox.isEmpty()) throw new Error('Rocket has no visible geometry');
    const sourceSize = sourceBox.getSize(new THREE.Vector3());
    let forward = null;
    const metadataForward = rocketScene.userData && rocketScene.userData.forwardAxis;
    const specified = this.options.rocketForward || metadataForward;
    if (specified) {
      forward = vectorFrom(THREE, specified, this._forwardZ);
      if (forward.lengthSq() < 0.0001) forward = null;
    }
    if (!forward) {
      const dimensions = [sourceSize.x, sourceSize.y, sourceSize.z];
      const axis = dimensions.indexOf(Math.max(...dimensions));
      forward = new THREE.Vector3();
      forward.setComponent(axis, 1);
    }
    forward.normalize();
    mount.quaternion.setFromUnitVectors(forward, this._forwardZ);
    mount.updateMatrixWorld(true);
    const orientedBox = new THREE.Box3().setFromObject(mount);
    const orientedSize = orientedBox.getSize(new THREE.Vector3());
    const sourceLength = orientedSize.z;
    if (!(sourceLength > 0.0001)) throw new Error('Rocket has zero forward length');

    const requestedLength = Number(this.options.rocketLength);
    const requestedScale = Number(this.options.rocketScale);
    const scale = requestedLength > 0 ? requestedLength / sourceLength :
      (requestedScale > 0 ? requestedScale : TEL_DEFAULTS.rocketScale);
    mount.scale.setScalar(scale);
    mount.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(mount);
    const scaledSize = scaledBox.getSize(new THREE.Vector3());
    const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
    const length = scaledSize.z;
    const radius = Math.max(scaledSize.x, scaledSize.y) * 0.5;
    const tailMargin = Math.max(0.7, radius * 0.18);
    const centerZ = tailMargin + length * 0.5;
    const centerY = radius + 0.76;
    mount.position.set(-scaledCenter.x, centerY - scaledCenter.y, centerZ - scaledCenter.z);
    this.erectorGroup.add(mount);
    mount.updateMatrixWorld(true);

    const localBounds = scaledBox.clone();
    localBounds.min.add(mount.position);
    localBounds.max.add(mount.position);
    this.rocket = rocketScene;
    this.rocketMount = mount;
    this.fit = {
      length,
      radius,
      diameter: radius * 2,
      scale,
      tailMargin,
      centerZ,
      centerY,
      tailZ: centerZ - length * 0.5,
      noseZ: centerZ + length * 0.5,
      sourceForward: [forward.x, forward.y, forward.z],
      forwardAxis: [0, 0, 1],
      sourceBounds: boundsRecord(sourceBox),
      normalizedBounds: boundsRecord(scaledBox),
      erectorBounds: boundsRecord(localBounds)
    };
    this.state.attached = true;
    this.state.fired = false;
    this.state.flight = false;
    this.state.rocketFit = this.fit;
    this.state.clampsOpen = false;
    this.state.clampAmount = 0;
    this._fitCradle(this.fit);
    this._updateHydraulics();
    return this.fit;
  }

  /** Smoothly extend/retract all four hydraulic outriggers. */
  deployOutriggers(deployed) {
    this.state.outriggersDeployed = !!deployed;
    return this;
  }

  /** Set the rear-hinge target in degrees; interpolation is done by update(dt). */
  setElevation(degrees) {
    const value = Number(degrees);
    this.state.targetElevation = clamp(Number.isFinite(value) ? value : 0,
      this.state.minElevation, this.state.maxElevation);
    return this;
  }

  /** Signed forward speed in local units/s, used to animate all eight wheels. */
  setSpeed(speed) {
    this.state.speed = Number(speed) || 0;
    return this;
  }

  /** Front-axle steering angle in radians, clamped to a heavy-truck range. */
  setSteering(radians) {
    this.state.steering = clamp(Number(radians) || 0, -0.48, 0.48);
    return this;
  }

  _updateHydraulics() {
    const angle = -this.state.elevation * DEG;
    const cosine = Math.cos(angle), sine = Math.sin(angle);
    const localY = -0.12, localZ = this.hydraulicAttachZ;
    this.hydraulics.forEach(hydraulic => {
      // Rotation about X plus rear-hinge translation; vector work allocates nothing.
      const end = hydraulic.end.set(
        hydraulic.side * 1.35,
        localY * cosine - localZ * sine + this.erectorGroup.position.y,
        localY * sine + localZ * cosine + this.erectorGroup.position.z);
      hydraulic.stages.forEach((mesh, index) => {
        const start = hydraulic.starts[index].copy(hydraulic.anchor)
          .lerp(end, HYDRAULIC_SPANS[index][0]);
        const finish = hydraulic.ends[index].copy(hydraulic.anchor)
          .lerp(end, HYDRAULIC_SPANS[index][1]);
        this._setCylinderBetween(mesh, start, finish, HYDRAULIC_RADII[index]);
      });
    });
  }

  /**
   * Open the clamps, world-preserving detach the rocket, and start accelerating
   * forward flight. Returns the flying Object3D, or null when nothing is loaded
   * or the loaded rocket has already been fired.
   */
  fireRocket() {
    if (!this.rocket || this.state.fired) return null;
    const THREE = this.THREE;
    this.group.updateWorldMatrix(true, true);
    const object = this.rocket;
    const mount = this.rocketMount;
    const detachParent = this.options.scene || this.group.parent || this.group;
    const worldPosition = object.getWorldPosition(new THREE.Vector3());
    const centerWorld = this.erectorGroup.localToWorld(
      new THREE.Vector3(0, this.fit.centerY, this.fit.centerZ));
    const centerOffset = centerWorld.sub(worldPosition);
    this.erectorGroup.getWorldQuaternion(this._q0);
    const flightDirection = this._forwardZ.clone().applyQuaternion(this._q0).normalize();
    detachParent.attach(object); // Object3D.attach preserves matrixWorld exactly.
    this.erectorGroup.remove(mount);
    this.rocket = null;
    this.rocketMount = null;
    this.state.attached = false;
    this.state.fired = true;
    this.state.flight = true;
    this.state.clampsOpen = true;
    this._flash = 1;
    this.flight = {
      object,
      parent: detachParent,
      worldPosition,
      centerOffset,
      direction: flightDirection,
      speed: Number(this.options.launchSpeed) > 0 ? Number(this.options.launchSpeed) : 7,
      acceleration: Number(this.options.launchAcceleration) > 0 ? Number(this.options.launchAcceleration) : 19,
      age: 0,
      length: this.fit.length,
      radius: this.fit.radius
    };
    const nozzle = worldPosition.clone().add(centerOffset)
      .addScaledVector(flightDirection, -this.fit.length * 0.5);
    this._spawnLaunchParticles(nozzle, flightDirection, true);
    return object;
  }

  /** Remove any prior/flight rocket, clear live particles, and mount a new one. */
  reloadRocket(newRocketScene) {
    if (this.flight && this.flight.object && this.flight.object.parent) {
      this.flight.object.parent.remove(this.flight.object);
    }
    this.flight = null;
    if (this.rocketMount) {
      this.erectorGroup.remove(this.rocketMount);
      this.rocketMount = null;
    }
    this.rocket = null;
    this.state.fired = false;
    this.state.flight = false;
    this.state.attached = false;
    this.state.clampsOpen = false;
    this.state.clampAmount = 0;
    this._flash = 0;
    [this.smokeParticles, this.flameParticles].forEach((pool, poolIndex) => {
      const mesh = poolIndex === 0 ? this.smokeMesh : this.flameMesh;
      pool.forEach((particle, index) => {
        particle.alive = false;
        this._m0.makeScale(0, 0, 0);
        mesh.setMatrixAt(index, this._m0);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
    this.launchLight.intensity = 0;
    return this.attachRocket(newRocketScene);
  }

  /** Advance deployment, elevation, hydraulics, wheels, beacons and launch FX. */
  update(dt) {
    if (this._disposed) return;
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.25);
    if (dt <= 0) return;
    this.state.elapsed += dt;
    this.state.outriggerAmount = smoothApproach(this.state.outriggerAmount,
      this.state.outriggersDeployed ? 1 : 0,
      Number(this.options.deploymentSpeed) || TEL_DEFAULTS.deploymentSpeed, dt);
    this._applyOutriggers();

    this.state.elevation = smoothApproach(this.state.elevation, this.state.targetElevation,
      Number(this.options.elevationSpeed) || TEL_DEFAULTS.elevationSpeed, dt);
    this.erectorGroup.rotation.x = -this.state.elevation * DEG;
    this._updateHydraulics();
    this.state.clampAmount = smoothApproach(this.state.clampAmount,
      this.state.clampsOpen ? 1 : 0, 7.5, dt);
    this.clamps.forEach(clampItem => {
      clampItem.pivot.rotation.z = -clampItem.side * this.state.clampAmount * 1.18;
    });

    this.wheels.forEach(wheel => {
      wheel.rollPivot.rotation.x -= this.state.speed * dt / this.wheelRadius;
      const steeringFactor = wheel.axle === 0 ? 1 : (wheel.axle === 1 ? 0.65 : 0);
      wheel.steeringPivot.rotation.y = this.state.steering * steeringFactor;
    });
    this.beacons.forEach((beacon, index) => {
      beacon.rotation.y += dt * (5.5 + index * 0.35);
    });
    this.materials.beacon.emissiveIntensity = 1.15 + Math.sin(this.state.elapsed * 11) * 0.35;

    if (this.flight) {
      const flight = this.flight;
      flight.age += dt;
      flight.speed += flight.acceleration * dt;
      flight.worldPosition.addScaledVector(flight.direction, flight.speed * dt);
      flight.object.position.copy(flight.worldPosition);
      if (flight.parent) {
        // Convert world flight position to the actual parent's coordinates.
        flight.parent.updateWorldMatrix(true, false);
        flight.parent.worldToLocal(flight.object.position);
      }
      const nozzle = this._v2.copy(flight.worldPosition).add(flight.centerOffset)
        .addScaledVector(flight.direction, -flight.length * 0.5);
      this._smokeAccumulator += dt;
      this._flameAccumulator += dt;
      if (this._smokeAccumulator >= 0.055) {
        this._smokeAccumulator %= 0.055;
        this._spawnLaunchParticles(nozzle, flight.direction, false);
      }
      if (this._flameAccumulator >= 0.03) {
        this._flameAccumulator %= 0.03;
        // Flame-only top-up between smoke puffs.
        for (let i = 0; i < 2; i++) {
          const velocity = flight.direction.clone().multiplyScalar(-7 - Math.random() * 5);
          this._spawnParticle(this.flameParticles, this.flameMesh, nozzle, velocity,
            0.22 + Math.random() * 0.2, 0.28 + Math.random() * 0.32, 0.65, false);
        }
      }
      this.launchLight.position.copy(nozzle);
      this.effectsGroup.worldToLocal(this.launchLight.position);
    }

    this._flash = Math.max(0, this._flash - dt * 1.6);
    const activeLight = this.flight ? 3.2 : 0;
    this.launchLight.intensity = (activeLight + this._flash * 18) *
      (0.82 + Math.random() * 0.36);
    this._updateParticlePool(this.smokeParticles, this.smokeMesh, dt, true);
    this._updateParticlePool(this.flameParticles, this.flameMesh, dt, false);
  }

  /** Dispose only module-owned GPU resources; loaded rocket assets are untouched. */
  dispose() {
    if (this._disposed) return;
    if (this.flight && this.flight.object && this.flight.object.parent) {
      this.flight.object.parent.remove(this.flight.object);
    }
    if (this.group.parent) this.group.parent.remove(this.group);
    this._geometries.forEach(geometry => geometry.dispose());
    this._materials.forEach(material => material.dispose());
    this._textureSet.forEach(texture => texture.dispose());
    this._disposed = true;
    this.flight = null;
    this.rocket = null;
    this.rocketMount = null;
  }
}

/** Factory used by both the ES module and the generated CC classic-script API. */
export function create(options) {
  return new TELController(options);
}
