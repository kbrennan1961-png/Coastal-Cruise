/* CoralClubRooftopSign.js
 * Self-contained ES6 module - standard "three" import only.
 * Low-poly 1998 PSX-style rooftop neon sign rig for the Coral Club.
 */
import * as THREE from 'three';

const DEFAULT_TEXTURE_URL = 'textures/coral-club-247-neon.png';
const TEX_SIZE = 320;
const SIGN_W = 5.4;
const SIGN_H = 4.5;
const SIGN_BOTTOM = 1.2;
const SIGN_CENTER_Y = SIGN_BOTTOM + SIGN_H * 0.5;
const FACE_Z = 0.125;

function tuneNeonTexture(tex) {
  if (!tex) return tex;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function cropTexture(tex, x0, y0, x1, y1) {
  tuneNeonTexture(tex);
  tex.repeat.set((x1 - x0) / TEX_SIZE, (y1 - y0) / TEX_SIZE);
  tex.offset.set(x0 / TEX_SIZE, 1 - y1 / TEX_SIZE);
  tex.needsUpdate = true;
  return tex;
}

function addBox(parent, w, h, d, material, x, y, z, name) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function addCylinder(parent, radius, height, segments, material, x, y, z, name) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, height, segments || 6),
    material
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

// Low-poly square-section strut aligned between two local points.
function addStrut(parent, ax, ay, az, bx, by, bz, thickness, depth, material, name) {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx, by, bz);
  const dir = b.clone().sub(a);
  const len = dir.length() || 0.001;
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(thickness, thickness, len),
    material
  );
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
  mesh.scale.z = 1;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function addIBeamPost(parent, x, z, bottomY, topY, material) {
  const h = topY - bottomY;
  const cy = bottomY + h * 0.5;
  const post = new THREE.Group();
  post.name = 'CoralClubIBeamPost';
  post.position.set(x, cy, z);
  // 0.16 wide I-beam with two flanges and a recessed web.
  addBox(post, 0.16, h, 0.035, material, 0, 0, 0.09);
  addBox(post, 0.16, h, 0.035, material, 0, 0, -0.09);
  addBox(post, 0.05, h, 0.18, material, 0, 0, 0);
  parent.add(post);
  return post;
}

export function createCoralClubRooftopSign(textureLoader, options = {}) {
  const loader = textureLoader || new THREE.TextureLoader();
  const url = options.textureUrl || DEFAULT_TEXTURE_URL;
  const enablePointLight = options.enablePointLight !== false;

  const group = new THREE.Group();
  group.name = options.name || 'CoralClubRooftopSign';

  const mainTex = tuneNeonTexture(loader.load(url));
  const arrowTex = cropTexture(loader.load(url), 238, 112, 314, 200);
  const silhouetteTex = cropTexture(loader.load(url), 100, 112, 232, 242);

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d24, roughness: 0.75, metalness: 0.65, flatShading: true
  });
  steelMat.name = 'coralClubGunmetal';
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x242832, roughness: 0.72, metalness: 0.62, flatShading: true
  });
  frameMat.name = 'coralClubTrussSteel';
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d12, roughness: 0.86, metalness: 0.35, flatShading: true
  });
  darkMat.name = 'coralClubTransformerBlack';

  const signMat = new THREE.MeshStandardMaterial({
    map: mainTex,
    emissiveMap: mainTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.45,
    roughness: 0.5,
    metalness: 0.08,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide
  });
  signMat.name = 'coralClubNeonFace';

  /* ---------- multi-tier dark metal backing silhouette ---------- */
  // Wide top header bar for "CORAL CLUB".
  addBox(group, 5.4, 1.52, 0.25, steelMat, 0, 4.94, 0, 'CoralClubHeaderBacking');
  // L-shaped backing: vertical LIVE strip + horizontal NUDES bar.
  addBox(group, 1.44, 2.74, 0.25, steelMat, -1.85, 2.74, 0, 'CoralClubLiveBacking');
  addBox(group, 2.5, 0.96, 0.25, steelMat, 0.0, 1.87, 0, 'CoralClubNudesBacking');
  // Lower-right 24/7 sub-frame.
  addBox(group, 1.18, 1.34, 0.25, steelMat, 1.92, 2.04, 0, 'CoralClub247Backing');
  // Vertical steel struts bridging the header down to the lower frames.
  [-0.92, 0.86, 1.92].forEach(function (x) {
    addBox(group, 0.13, 1.92, 0.17, frameMat, x, 3.24, -0.035, 'CoralClubVerticalStrut');
  });

  /* ---------- rooftop baseplates, I-beam posts, rear A-frame braces ---------- */
  [-1.65, 1.65].forEach(function (x) {
    // Flat roof baseplate with bolt heads.
    addBox(group, 0.78, 0.08, 0.92, steelMat, x, 0.04, -0.05, 'CoralClubRoofBaseplate');
    [-0.27, 0.27].forEach(function (bx) {
      [-0.34, 0.34].forEach(function (bz) {
        const bolt = addCylinder(group, 0.05, 0.07, 6, frameMat,
          x + bx, 0.115, -0.05 + bz, 'CoralClubBaseplateBolt');
        bolt.rotation.y = 0.4;
      });
    });
    // Tall vertical I-beam post anchored behind the backing.
    addIBeamPost(group, x, -0.2, 0.08, 5.52, frameMat);

    // Rear A-frame diagonal braces extending 1.6 units back onto the roof.
    const rearZ = -1.6;
    addStrut(group, x, 3.72, -0.24, x, 0.14, rearZ, 0.11, 0.11, frameMat,
      'CoralClubRearBraceUpper');
    addStrut(group, x, 1.85, -0.24, x, 0.14, rearZ, 0.1, 0.1, frameMat,
      'CoralClubRearBraceLower');
    addBox(group, 0.48, 0.07, 0.48, steelMat, x, 0.035, rearZ,
      'CoralClubRearRoofFoot');
  });

  // Horizontal angle-iron crossbars across the back of the sign.
  [2.1, 3.25, 4.58].forEach(function (y) {
    addBox(group, 4.35, 0.085, 0.09, frameMat, 0, y, -0.32,
      'CoralClubBackCrossbar');
  });
  // Tie bar connecting the two rear roof footprints.
  addBox(group, 3.5, 0.09, 0.1, frameMat, 0, 0.13, -1.6,
    'CoralClubRearTieBar');

  // Low-poly black electrical transformer box and conduit on the back.
  const transformer = addBox(group, 0.58, 0.72, 0.28, darkMat, -0.88, 2.55, -0.4,
    'CoralClubTransformerBox');
  transformer.castShadow = true;
  addBox(group, 0.44, 0.08, 0.32, frameMat, -0.88, 2.94, -0.4,
    'CoralClubTransformerCap');
  addCylinder(group, 0.035, 0.78, 6, darkMat, -0.42, 2.56, -0.42,
    'CoralClubConduit').rotation.z = Math.PI / 2;
  addCylinder(group, 0.03, 1.05, 6, darkMat, -0.88, 3.45, -0.42,
    'CoralClubConduitRiser');

  // Small neon tube standoff pegs on the front face.
  const pegs = [
    [-2.5, 1.5], [2.48, 1.5], [-2.5, 4.08], [2.48, 4.1],
    [-1.18, 2.15], [1.22, 2.15], [-1.18, 4.02], [1.22, 4.02],
    [1.38, 2.62], [2.46, 2.62], [0, 5.58]
  ];
  pegs.forEach(function (p) {
    const peg = addCylinder(group, 0.028, 0.075, 6, frameMat,
      p[0], p[1], FACE_Z + 0.012, 'CoralClubNeonStandoff');
    peg.rotation.x = Math.PI / 2;
  });

  /* ---------- combined neon face plane (+0.03 in front of backing) ---------- */
  const neonFace = new THREE.Mesh(
    new THREE.PlaneGeometry(SIGN_W, SIGN_H),
    signMat
  );
  neonFace.position.set(0, SIGN_CENTER_Y, FACE_Z + 0.03);
  neonFace.name = 'CoralClubNeonTexturePlane';
  neonFace.renderOrder = 3;
  group.add(neonFace);

  // Chase overlay planes sample the lower silhouette + arrow regions from
  // the same 320x320 neon texture so they can pulse independently.
  const overlayOpts = {
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0,
    toneMapped: false,
    fog: false
  };
  const silhouetteMat = new THREE.MeshBasicMaterial(Object.assign({}, overlayOpts, {
    map: silhouetteTex
  }));
  silhouetteMat.name = 'coralClubSilhouetteChase';
  const silhouettePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.23, 1.83),
    silhouetteMat
  );
  silhouettePlane.position.set(0.101, 3.212, FACE_Z + 0.036);
  silhouettePlane.name = 'CoralClubSilhouetteOverlay';
  silhouettePlane.renderOrder = 4;
  group.add(silhouettePlane);

  const arrowMat = new THREE.MeshBasicMaterial(Object.assign({}, overlayOpts, {
    map: arrowTex
  }));
  arrowMat.name = 'coralClubArrowChase';
  const arrowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.28, 1.24),
    arrowMat
  );
  arrowPlane.position.set(1.958, 3.506, FACE_Z + 0.036);
  arrowPlane.name = 'CoralClubArrowOverlay';
  arrowPlane.renderOrder = 4;
  group.add(arrowPlane);

  /* ---------- pink neon spill light ---------- */
  let pointLight = null;
  if (enablePointLight) {
    pointLight = new THREE.PointLight(0xff4f8b, 0, 16, 2);
    pointLight.position.set(0, 3.35, 1.25);
    pointLight.name = 'CoralClubNeonSpill';
    group.add(pointLight);
  }

  group.userData.batchableRoot = true;
  group.traverse(function (o) {
    o.userData = o.userData || {};
  });

  /* ---------- day/night flashing API ---------- */
  function update(elapsedTime, isNight) {
    const t = Number(elapsedTime) || 0;
    const night = isNight === true ||
      (typeof isNight === 'number' && isNight > 0.5);

    if (!night) {
      signMat.emissiveIntensity = 0.45;
      silhouetteMat.opacity = 0;
      arrowMat.opacity = 0;
      if (pointLight) pointLight.intensity = 0;
      return signMat.emissiveIntensity;
    }

    // Steady tube hum with tiny transformer buzz.
    let glow = 2.72 +
      Math.sin(t * 23.1) * 0.13 +
      Math.sin(t * 57.3 + 0.8) * 0.055 +
      Math.sin(t * 101.7 + 1.7) * 0.025;
    // Rare short ballast buzz dip.
    const buzz = (t % 5.7);
    if (buzz > 5.52 && buzz < 5.66) glow *= 0.9;
    signMat.emissiveIntensity = Math.max(2.4, Math.min(3.0, glow));

    // Rhythmic chase: silhouette flash, then arrow flash, repeating.
    const chase = ((t * 2.4) % 2 + 2) % 2;
    const silPulse = chase < 1 ? Math.sin(Math.PI * chase) : 0;
    const arrPulse = chase >= 1 ? Math.sin(Math.PI * (chase - 1)) : 0;
    silhouetteMat.opacity = 0.95 * Math.pow(Math.max(0, silPulse), 1.65);
    arrowMat.opacity = 0.95 * Math.pow(Math.max(0, arrPulse), 1.65);

    if (pointLight) {
      const spill = 1.78 +
        Math.sin(t * 6.0) * 0.16 +
        (silPulse + arrPulse) * 0.22 +
        Math.sin(t * 43.0) * 0.045;
      pointLight.intensity = Math.max(1.5, Math.min(2.2, spill));
    }
    return signMat.emissiveIntensity;
  }

  function dispose() {
    const geos = new Set();
    const mats = new Set();
    const texts = new Set([mainTex, arrowTex, silhouetteTex]);
    group.traverse(function (o) {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) {
        const list = Array.isArray(o.material) ? o.material : [o.material];
        list.forEach(function (m) { mats.add(m); });
      }
    });
    geos.forEach(function (g) { g.dispose(); });
    mats.forEach(function (m) {
      if (m.map) texts.add(m.map);
      if (m.emissiveMap) texts.add(m.emissiveMap);
      m.dispose();
    });
    texts.forEach(function (t) { if (t && t.dispose) t.dispose(); });
    if (group.parent) group.parent.remove(group);
  }

  group.userData.update = update;
  group.userData.dispose = dispose;
  group.userData.signMaterial = signMat;
  group.userData.neonPlane = neonFace;
  group.userData.pointLight = pointLight;
  group.userData.texture = mainTex;
  group.userData.arrowOverlay = arrowPlane;
  group.userData.silhouetteOverlay = silhouettePlane;
  group.userData.width = SIGN_W;
  group.userData.height = SIGN_H;
  group.userData.update(0, false);
  return group;
}

export default createCoralClubRooftopSign;
