/* Coastal Cruise - Lukoil refinery roadside billboard (PSX).
 *
 * Classic script (no ES modules) so it works from file:// like the rest of
 * the project. Builds the vertical 5.4 x 7.2 m Lukoil signboard, poles,
 * concrete footings, rear cross-braces and two upward floodlights beside the
 * refinery's inland perimeter fence, registers the poles as circle obstacles
 * in the game's static collider array, and exposes setNightMode(isNight) for
 * the main day/night lighting loop.
 *
 * Texture path is relative to index.html: textures/lukoil_billboard_psx.jpg
 * Public API: CC.createLukoilBillboard(scene, colliders) / window.createLukoilBillboard
 */
(function () {
  'use strict';
  var CC = (window.CC = window.CC || {});
  var THREE = window.THREE;
  if (!CC || !THREE) return;

  var TEXTURE_PATH = 'textures/lukoil_billboard_psx.jpg';
  var SITE_X = 274;
  var SITE_Z = -388;
  var POST_RADIUS = 0.6;

  function configureTexture(tex) {
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    return tex;
  }

  function embeddedTextureUrl(path) {
    var map = CC.LukoilBillboardTextures;
    return (map && typeof map[path] === 'string') ? map[path] : null;
  }

  function loadSignTexture(loader, path) {
    var embedded = embeddedTextureUrl(path);
    var isFile = !!(window.location && window.location.protocol === 'file:');
    // Chromium blocks raw file:// images from WebGL upload (tainted texture),
    // so file:// uses the embedded data-URI copy of the same artwork. HTTP
    // builds load the real textures/lukoil_billboard_psx.jpg file.
    var useEmbedded = !!(embedded && isFile);
    var url = useEmbedded ? embedded : path;
    var tex = loader.load(url, undefined, undefined, function (err) {
      if (!useEmbedded && embedded) {
        var img = new Image();
        img.onload = function () { tex.image = img; tex.needsUpdate = true; };
        img.onerror = function () {
          if (window.console && console.warn) {
            console.warn('[LukoilBillboard] failed to load texture: ' + path, err || '');
          }
        };
        img.src = embedded;
        return;
      }
      if (window.console && console.warn) {
        console.warn('[LukoilBillboard] failed to load texture: ' + path, err || '');
      }
    });
    return configureTexture(tex);
  }

  // Existing project terrain height helper: exact rendered-mesh height with
  // bridge lift, falling back to the analytic heightfield.
  function getTerrainHeight(x, z) {
    var analytic = CC.heightAt ? CC.heightAt(x, z) : 0;
    if (typeof CC.meshAwareGround === 'function') {
      return CC.meshAwareGround(x, z, analytic);
    }
    if (typeof CC.meshGroundHeightAt === 'function') {
      var mg = CC.meshGroundHeightAt(x, z);
      if (mg != null && isFinite(mg)) return mg;
    }
    return analytic;
  }

  function createLukoilBillboard(scene, colliders) {
    colliders = colliders || [];
    var billboardGroup = new THREE.Group();
    billboardGroup.name = 'LukoilBillboard';

    // 1. Load weathered PSX texture (.jpg) with nearest-neighbor filtering.
    var loader = new THREE.TextureLoader();
    var signTexture = loadSignTexture(loader, TEXTURE_PATH);

    // Dimensions (meters)
    var signWidth = 5.4;
    var signHeight = 7.2;
    var signDepth = 0.35;
    var poleHeight = 5.0; // Bottom of sign sits at y = 5.0

    // Materials
    var frontMat = new THREE.MeshStandardMaterial({
      map: signTexture,
      roughness: 0.75,
      metalness: 0.1
    });

    var rustyMetalMat = new THREE.MeshStandardMaterial({
      color: 0x3b3532,
      roughness: 0.85,
      metalness: 0.45
    });

    var concreteMat = new THREE.MeshStandardMaterial({
      color: 0x6e6d68,
      roughness: 0.95
    });

    // 2. Signboard box (front face is +Z local; materials order +/-X, +/-Y, +/-Z).
    var boardGeo = new THREE.BoxGeometry(signWidth, signHeight, signDepth);
    var boardMaterials = [
      rustyMetalMat, // right (+X)
      rustyMetalMat, // left (-X)
      rustyMetalMat, // top (+Y)
      rustyMetalMat, // bottom (-Y)
      frontMat,      // front (+Z)
      rustyMetalMat  // back (-Z)
    ];
    var signMesh = new THREE.Mesh(boardGeo, boardMaterials);
    signMesh.name = 'LukoilSignBoard';
    signMesh.position.y = poleHeight + signHeight / 2;
    signMesh.castShadow = true;
    signMesh.receiveShadow = true;
    billboardGroup.add(signMesh);

    // 3. Support poles, concrete footings & rear cross-braces.
    var poleRadius = 0.22;
    var totalPoleLength = poleHeight + signHeight * 0.85;
    var poleGeo = new THREE.CylinderGeometry(poleRadius, poleRadius, totalPoleLength, 8);
    var footingGeo = new THREE.BoxGeometry(0.9, 0.5, 0.9);
    var poleOffsetsX = [-signWidth * 0.32, signWidth * 0.32];

    poleOffsetsX.forEach(function (offsetX) {
      var pole = new THREE.Mesh(poleGeo, rustyMetalMat);
      pole.position.set(offsetX, totalPoleLength / 2, -signDepth * 0.6);
      pole.castShadow = true;
      pole.receiveShadow = true;
      billboardGroup.add(pole);

      var footing = new THREE.Mesh(footingGeo, concreteMat);
      footing.position.set(offsetX, 0.25, -signDepth * 0.6);
      footing.receiveShadow = true;
      billboardGroup.add(footing);
    });

    // Horizontal rear cross-braces.
    var braceGeo = new THREE.BoxGeometry(signWidth * 0.92, 0.18, 0.18);
    [poleHeight + 1.2, poleHeight + signHeight - 1.2].forEach(function (braceY) {
      var brace = new THREE.Mesh(braceGeo, rustyMetalMat);
      brace.position.set(0, braceY, -signDepth * 0.55);
      billboardGroup.add(brace);
    });

    // 4. Bottom floodlight fixtures & illumination.
    var floodLights = [];
    var bulbMeshes = [];
    var armGeo = new THREE.BoxGeometry(0.1, 0.1, 1.3);
    var housingGeo = new THREE.BoxGeometry(0.45, 0.22, 0.3);
    var bulbGeo = new THREE.PlaneGeometry(0.38, 0.16);
    var bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff0cc, side: THREE.DoubleSide });

    [-1.6, 1.6].forEach(function (lightX) {
      // Mounting arm extending forward from bottom of sign.
      var arm = new THREE.Mesh(armGeo, rustyMetalMat);
      arm.position.set(lightX, poleHeight - 0.1, 0.65);
      billboardGroup.add(arm);

      // Light housing angled upward toward the sign face.
      var housing = new THREE.Mesh(housingGeo, rustyMetalMat);
      housing.position.set(lightX, poleHeight - 0.05, 1.25);
      housing.rotation.x = -Math.PI / 4;
      billboardGroup.add(housing);

      // Glowing lens.
      var bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(0, 0, -0.155);
      bulb.rotation.y = Math.PI;
      housing.add(bulb);
      bulbMeshes.push(bulb);

      // SpotLight aimed at the center of the signboard.
      var spot = new THREE.SpotLight(0xffe8b8, 3.5, 18, Math.PI / 3, 0.55, 1.2);
      spot.position.set(lightX, poleHeight + 0.1, 1.3);
      spot.target.position.set(lightX * 0.6, poleHeight + signHeight * 0.52, 0.1);
      billboardGroup.add(spot);
      billboardGroup.add(spot.target);
      floodLights.push(spot);
    });

    // 5. World placement at (x: 274, z: -388), parallel to the refinery's
    // inland perimeter fence with local +Z facing outward toward Editor Road.
    // The refinery frame maps local +x -> (T_X,T_Z) along the fence and
    // local +z -> (N_X,N_Z) = normalEast toward the road, so rotation.y =
    // SITE.theta aligns the sign plane with the fence and faces the road.
    var worldX = SITE_X;
    var worldZ = SITE_Z;
    var groundY = getTerrainHeight(worldX, worldZ);
    billboardGroup.position.set(worldX, groundY, worldZ);

    var refinerySite = CC.OilRefinerySite;
    var yaw = (refinerySite && typeof refinerySite.theta === 'number' && isFinite(refinerySite.theta))
      ? refinerySite.theta
      : Math.PI / 2;
    billboardGroup.rotation.y = yaw;

    // Keep these live-material meshes out of the static batcher.
    billboardGroup.traverse(function (o) {
      if (o.isMesh) o.userData.dynamic = true;
    });

    scene.add(billboardGroup);
    billboardGroup.updateMatrixWorld(true);

    // 6. Pole colliders: world AABBs for reference plus game circle obstacles
    // ({x, z, r, type}) in the existing static obstacle array.
    var postBoxes = [];
    var registeredObstacles = [];
    poleOffsetsX.forEach(function (offsetX) {
      var worldPolePos = new THREE.Vector3(offsetX, 0, -signDepth * 0.6);
      billboardGroup.localToWorld(worldPolePos);

      var box = new THREE.Box3(
        new THREE.Vector3(worldPolePos.x - 0.45, groundY, worldPolePos.z - 0.45),
        new THREE.Vector3(worldPolePos.x + 0.45, groundY + poleHeight, worldPolePos.z + 0.45)
      );
      postBoxes.push(box);

      var obstacle = {
        x: worldPolePos.x,
        z: worldPolePos.z,
        r: POST_RADIUS,
        type: 'billboard_post'
      };
      colliders.push(obstacle);
      registeredObstacles.push(obstacle);
    });

    var api = {
      group: billboardGroup,
      colliders: registeredObstacles,
      postBoxes: postBoxes,
      texturePath: TEXTURE_PATH,
      setNightMode: function (isNight) {
        floodLights.forEach(function (light) {
          light.intensity = isNight ? 4.0 : 0.0;
        });
        bulbMeshes.forEach(function (bulb) {
          bulb.material.color.setHex(isNight ? 0xfff0cc : 0x555555);
        });
      }
    };

    // Match the current weather state immediately; the game loop keeps it in
    // sync afterward through setNightMode(CC.Weather.night > threshold).
    api.setNightMode(!!(CC.Weather && typeof CC.Weather.night === 'number' && CC.Weather.night > 0.45));
    return api;
  }

  CC.createLukoilBillboard = createLukoilBillboard;
  window.createLukoilBillboard = createLukoilBillboard;
})();
