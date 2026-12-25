# Heavy 8x8 Rocket Transporter–Erector–Launcher

`RocketLauncherTEL.js` is a self-contained Three.js ES6 module for an angular,
flat-shaded PSX-style 8x8 TEL. `RocketLauncherTEL.global.js` is generated from
that same source and exposes the offline classic-script API
`CC.RocketLauncherTEL.create(options)`. No implementation is duplicated.

The supplied Sketchfab **V2 Rocket** is retained under
`assets/downloaded_src/v2_rocket/` and baked as runtime model key **`v2_rocket`**
in `js/RocketAssets.js`. The baked data registers itself with
`CC.GeneratedAssets`, so `CC.AssetLoader.buildModel('v2_rocket')` works without a
network request or `file://` module/CORS problems.

## Files

| Path | Purpose |
| --- | --- |
| `RocketLauncherTEL.js` | ES6 source of truth; real named exports |
| `RocketLauncherTEL.global.js` | Generated classic-script browser build |
| `tools/build-rocket-tel.js` | Rebuilds the global wrapper from the ES6 source |
| `js/RocketAssets.js` | Generated, embedded offline rocket geometry and vertex colours |
| `tools/import-rocket-assets.js` | Reproducible glTF-to-AssetLoader baker |
| `assets/models/v2_rocket.manifest.json` | Exact source/normalized bounds and provenance |
| `assets/downloaded_src/v2_rocket/` | Original `scene.gltf`, `scene.bin`, and `license.txt` |
| `tools/test-rocket-tel.js` | Live Chromium/WebGL create/attach/deploy/fire/reload test |

## Offline game usage (`file://` safe)

Load Three.js, the rocket data, the existing AssetLoader, and the generated TEL
build with classic script tags. `RocketAssets.js` creates `window.CC` when needed;
when the game already has `CC.GeneratedAssets`, it merges into that object.

```html
<script src="js/vendor/three.min.js"></script>
<script src="js/RocketAssets.js"></script>
<script src="js/AssetLoader.js"></script>
<script src="RocketLauncherTEL.global.js"></script>
<script>
  // `scene` is the game's existing THREE.Scene.
  const tel = CC.RocketLauncherTEL.create({
    THREE: THREE,                 // optional when globalThis.THREE exists
    scene: scene,                 // recommended: world-preserving launch parent
    position: [342.20, 0, 284.19]
  });
  scene.add(tel.group);

  const rocket = CC.AssetLoader.buildModel('v2_rocket');
  tel.attachRocket(rocket);
  tel.deployOutriggers(true);
  tel.setElevation(65);

  const clock = new THREE.Clock();
  function animateTEL() {
    tel.update(Math.min(clock.getDelta(), 0.1));
    requestAnimationFrame(animateTEL);
  }
  animateTEL();

  // Later, after the actual (not merely target) elevation is suitable:
  // const flyingRocket = tel.fireRocket();
  // To replace either an unfired or flying rocket:
  // tel.reloadRocket(CC.AssetLoader.buildModel('v2_rocket'));
</script>
```

The integration position above is only the requested game placement; the module
has no mission, terrain, physics, or game-loop dependency.

## ES6 module and source glTF usage

Serve the document over HTTP when using `GLTFLoader.load` with the retained
external glTF/bin files. The TEL itself and the baked rocket path above remain
`file://` safe.

```js
import { create } from './RocketLauncherTEL.js';

const tel = create({ THREE, scene });
scene.add(tel.group);

new THREE.GLTFLoader().load(
  'assets/downloaded_src/v2_rocket/scene.gltf',
  gltf => {
    tel.attachRocket(gltf.scene);
    tel.deployOutriggers(true).setElevation(65);
  },
  undefined,
  error => console.error('V2 glTF load failed', error)
);

// In the game's existing animation loop:
// tel.update(deltaSeconds);
// const flyingRocket = tel.fireRocket();
```

Named exports are:

```js
import { create, TELController, TEL_DEFAULTS, VERSION } from './RocketLauncherTEL.js';
```

The classic namespace exposes the same capabilities as
`CC.RocketLauncherTEL.create`, `.Controller`, `.DEFAULTS`, and `.VERSION`.

## API

### `create(options) -> TELController`

All options are optional except that Three.js must be available either as
`options.THREE` or `globalThis.THREE`.

| Option | Default / meaning |
| --- | --- |
| `THREE` | Three.js namespace; useful for ES module builds |
| `scene` | Scene used as the world-preserving flight detach parent |
| `name` | Root object name |
| `position` | `THREE.Vector3` or `[x,y,z]`; default `[0,0,0]` |
| `rotationY` | Vehicle heading in radians |
| `scale` | Uniform root scale; default `1` |
| `pivotY`, `pivotZ` | Rear hinge in root-local coordinates; defaults `4.05`, `-11.8` |
| `elevation` | Initial actual and target elevation, clamped to `0–85°` |
| `elevationSpeed` | Exponential interpolation rate; default `3.2` |
| `outriggersDeployed` | Initial deployed state; `true` also starts fully deployed |
| `deploymentSpeed` | Outrigger interpolation rate; default `3.8` |
| `wheelRadius` | Default `1.12` root-local units |
| `speed`, `steering` | Initial wheel speed and front steering angle |
| `rocketScale` | Uniform mount scale; default `1` |
| `rocketLength` | If positive, overrides `rocketScale` to obtain this exact fitted length |
| `rocketForward` | Optional source-frame nose direction, e.g. `[0,1,0]` |
| `launchSpeed` | Initial flight speed; default `7` units/s |
| `launchAcceleration` | Forward acceleration; default `19` units/s² |
| `castShadow`, `receiveShadow` | Set to `false` to disable respective mesh flags |

### Mounting and operation

- **`attachRocket(rocketScene) -> fit`**
  - Accepts a glTF `scene`, any mesh-containing `THREE.Object3D`, or the result of
    `CC.AssetLoader.buildModel('v2_rocket')`.
  - Uses `THREE.Box3` for source, oriented, scaled, and final erector-local bounds.
  - By default, the longest source axis is the rocket axis and its positive end is
    the nose. Override with `options.rocketForward` or
    `rocketScene.userData.forwardAxis` when an asset has a different convention.
  - Rotates that nose to cradle **+Z**, applies optional scale, centres the exact
    bounds over the supports, and parents the mount below `erectorGroup`.
  - Rebuilds rail/crossmember/lattice lengths, clamp positions and arm lengths,
    hydraulic attachment position, and the blast deflector from the fitted length
    and maximum cross-section radius.
  - Returns the same fit object exposed as `tel.fit` and `tel.state.rocketFit`.
    Important values are `length`, `radius`, `diameter`, `scale`, `tailMargin`,
    `centerY`, `centerZ`, `tailZ`, `noseZ`, `sourceForward`, `forwardAxis`,
    `sourceBounds`, `normalizedBounds`, and `erectorBounds`. Bounds records have
    `{min:[x,y,z], max:[x,y,z]}` form.
  - Replacing an attached, unfired rocket removes its old mount. After firing,
    call `reloadRocket` instead; `attachRocket` deliberately rejects an active
    post-fire state.

- **`deployOutriggers(deployedBoolean) -> tel`**
  Sets the target for all four hydraulic outriggers. `update(dt)` smoothly moves
  the telescopic beams, pistons, and footpads. Fully deployed pad centres are at
  root-local `y=0.12` before root transforms.

- **`setElevation(degrees) -> tel`**
  Sets a target clamped to `0–85°`. `update(dt)` smoothly rotates the rear hinge;
  positive elevation raises the +Z nose. Firing uses the **actual interpolated
  elevation**, not the target.

- **`setSpeed(signedUnitsPerSecond) -> tel`**
  Animates all eight independent wheel roll pivots. It does not move the vehicle
  or run vehicle physics.

- **`setSteering(radians) -> tel`**
  Sets front steering, clamped to ±0.48 radians. The first axle receives full
  angle, the second 65%, and the rear two remain fixed.

- **`update(dtSeconds)`**
  Advances outriggers, boom and multi-stage hydraulics, clamps, wheels, spinning
  beacons, accelerating flight, pooled smoke/fire particles, smoke trail, and the
  flickering orange launch light. Input is clamped to `0–0.25s` for stability.

- **`fireRocket() -> flyingRocketObject3D | null`**
  Opens the clamp targets, preserves world position/orientation with
  `Object3D.attach`, detaches the rocket from `erectorGroup`, and starts forward
  flight along the current elevated cradle +Z. Initial PSX flame/smoke bursts,
  continuous exhaust, and a flickering orange `PointLight` are included. Returns
  `null` if there is no loaded rocket or it was already fired. The initial detach
  is immediate; clamp opening animates on subsequent updates.

- **`reloadRocket(newRocketScene) -> fit`**
  Removes the prior attached or flying object, clears live particles and launch
  light, resets fired/flight/clamp state, and mounts the new object. Elevation and
  outrigger deployment are retained.

- **`dispose()`**
  Removes the TEL and its current flight object and disposes only module-owned
  geometries, materials, and procedural textures. It does not dispose geometry,
  materials, or textures belonging to loaded rocket assets.

### Exposed groups and state

The controller intentionally exposes `group`, `chassisGroup`, `cabGroup`,
`erectorGroup`, `cradleGroup`, `effectsGroup`, `rocket`, `rocketMount`, `fit`,
`flight`, `wheels`, `outriggers`, `clamps`, `beacons`, `hydraulics`, `deflector`,
`textures`, `materials`, `smokeParticles`, `flameParticles`, `launchLight`, and
`state` for integration and tests.

`state` contains actual/target elevation, elevation limits, deployed/target
outrigger amount, clamp state/amount, attached/fired/flight flags, wheel speed,
steering, elapsed time, and `rocketFit`. Rocket flight remains active until
`reloadRocket` or `dispose`; collision, range limits, damage, and automatic
despawn belong to the game.

## Rocket coordinates and exact bounds

The source glTF's scene transforms cancel to a long axis of **source +Y**, with
the nose at +Y. Its source-world bounds are:

```text
min [-3.34634, -11.88646, -3.34634]
max [ 3.34634,  14.00000,  3.34634]
```

The baker rotates source +Y to **runtime +Z** (source -Z becomes runtime +Y) and
centres all three bounds axes. `v2_rocket` has 3,175 triangles, three vertex-
coloured material parts, no external textures, and these normalized bounds:

```text
min [-3.34634, -3.34634, -12.94323]
max [ 3.34634,  3.34634,  12.94323]
size [ 6.69268,  6.69268,  25.88646]
nose +Z | up +Y | origin = bounding-box centre
```

`AssetLoader.buildModel` applies its normal standalone ground offset to
`group.position.y`; `attachRocket` intentionally measures and removes that offset
when centring the rocket in the cradle. The fitted radius is the exact maximum
cross-section bound, including fins—not an estimated body-tube radius.

## Geometry, textures, and performance

The chassis has ladder rails/crossmembers, tanks, reservoirs, winch and tow hitch;
eight independent octagonal wheels with suspension and mudguards; four hydraulic
outriggers; split armoured cabs with visors, mirrors, wipers, roof hatches,
snorkel, antennas and spinning beacons; and a rear-hinge lattice erector with
three-stage lift cylinders and an angled blast deflector. Useful armour panels
use one-segment `ExtrudeGeometry` bevels, while repetitive structural pieces use
shared unit geometry.

Six 64–128 pixel procedural `CanvasTexture`s provide olive/dark camouflage, hard
panel seams and rivets, yellow/black hazard stripes, tire tread, rims/lugs, lamps
and an emissive console. Every one uses `NearestFilter` for min/mag filtering and
has mipmaps disabled. Smoke and flame use two fixed-size `InstancedMesh` pools
rather than allocating sprites during flight. The live test scene reported 291
TEL meshes and 11,385 submitted triangles with the rocket attached.

## Rebuild and test

```bash
node tools/import-rocket-assets.js       # regenerate js/RocketAssets.js + manifest
node tools/build-rocket-tel.js           # regenerate the classic-script wrapper
node --check RocketLauncherTEL.js
node --check RocketLauncherTEL.global.js
node --check js/RocketAssets.js
node --check tools/test-rocket-tel.js
node tools/test-rocket-tel.js            # live headless Chromium/WebGL test
```

The browser test uses the **generated global build**, parses the actual supplied
glTF with its binary embedded in memory, verifies the offline `AssetLoader` path,
and asserts create/attach/fit/deploy/elevation/steering/fire/world-preservation/
flight/particles/reload. It writes `capture/rocket-tel-smoke.png` and
`capture/rocket-tel-fired.png`. The separate existing `smoke-test.png` and
`editor improvements.pdf` are not used or modified.

## Required attribution (CC BY 4.0)

The existing root `ATTRIBUTION.md` was already modified by other work, so this
module does not edit it. Add the following as a unique section when integrating:

> ## V2 Rocket — Heavy 8x8 TEL
>
> This work is based on "V2 Rocket" (https://sketchfab.com/3d-models/v2-rocket-c12726a34e534e53af7134e22b1f9cca) by Diccbudd (https://sketchfab.com/Diccbudd) licensed under CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/).
>
> The original `scene.gltf`, `scene.bin`, and licence are retained in `assets/downloaded_src/v2_rocket/`. `tools/import-rocket-assets.js` applies the source node transforms, rotates the nose from +Y to +Z, centres the bounds, preserves all 3,175 triangles and the three source material colours, and bakes indexed geometry into `js/RocketAssets.js` for offline use. No mesh decimation or retexturing is applied.
