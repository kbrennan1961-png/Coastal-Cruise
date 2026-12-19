/* Coastal Cruise - Shell Beach causeway welcome/leaving billboards (PSX).
 *
 * Classic script (no ES modules) so it works from file:// like the rest of
 * the project. Builds the two low-poly roadside billboards from the supplied
 * ShellBeachBillboards design (12 x 6.75 board, wooden posts and footings,
 * X-bracing, three gooseneck floodlights), snaps them to the rendered terrain,
 * registers their posts as circle obstacles in CC.World.obstacles, and drives
 * the night face glow / bulb colour from the game's time-of-day clock.
 *
 * Public API:
 *   var signs = CC.initShellBeachBillboards(scene, {
 *     terrain: CC.World.terrain,
 *     welcomeTexture: 'textures/welcome_shell_beach.jpg',
 *     leavingTexture: 'textures/leaving_shell_beach.jpg',
 *     initialTime: CC.Weather.timeOfDay
 *   });
 *   signs.update(CC.Weather.timeOfDay);   // 0..1 cycle or 0..24 hour float
 */
(function () {
  'use strict';
  var CC = (window.CC = window.CC || {});
  var THREE = window.THREE;
  if (!CC || !THREE) return;

  var DEFAULT_WELCOME_TEXTURE = 'textures/welcome_shell_beach.jpg';
  var DEFAULT_LEAVING_TEXTURE = 'textures/leaving_shell_beach.jpg';

  // Resolved water-side causeway shoulder anchors (the originally supplied
  // 758,338 point is offshore in ~4.8 m water, and 758,-461 puts a post in
  // the road). Both faces look back along the causeway toward oncoming
  // town -> north traffic, angled a few degrees toward the carriageway.
  var DEFAULT_SITES = {
    welcome: { x: 749, z: 329, yaw: -1.35, label: 'Welcome to Shell Beach' },
    leaving: { x: 767.6, z: -461.2, yaw: 0.35, label: 'You are leaving Shell Beach' }
  };

  var _raycaster = null;
  var _rayOrigin = null;
  var _rayDown = null;
  var _postCenter = null;

  function configureSignTexture(tex) {
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    return tex;
  }

  function embeddedTextureUrl(path) {
    var map = CC.ShellBeachBillboardTextures;
    return (map && typeof map[path] === 'string') ? map[path] : null;
  }

  function srgbTexture(loader, path) {
    var embedded = embeddedTextureUrl(path);
    var isFile = !!(window.location && window.location.protocol === 'file:');
    // Chromium refuses to upload raw file:// images into WebGL (they taint
    // the texture as cross-origin), so file:// uses the embedded data-URI copy
    // of the exact same artwork. Served builds load the real textures/ file.
    var useEmbedded = !!(embedded && isFile);
    var url = useEmbedded ? embedded : path;
    var tex = loader.load(url, undefined, undefined, function (err) {
      if (!useEmbedded && embedded) {
        var img = new Image();
        img.onload = function () { tex.image = img; tex.needsUpdate = true; };
        img.onerror = function () {
          if (window.console && console.warn) {
            console.warn('[ShellBeachBillboards] failed to load texture: ' + path, err || '');
          }
        };
        img.src = embedded;
        return;
      }
      if (window.console && console.warn) {
        console.warn('[ShellBeachBillboards] failed to load texture: ' + path, err || '');
      }
    });
    return configureSignTexture(tex);
  }

  // Height of the rendered terrain surface at (x,z). Uses the world's exact
  // mesh-height grid when available (it is built from the same terrain mesh
  // vertices as the triangle mesh) and falls back to raycasting the supplied
  // terrain object for other maps/modules.
  function getGroundY(x, z, terrainMesh) {
    if (CC.meshGroundHeightAt) {
      var mg = CC.meshGroundHeightAt(x, z);
      if (mg != null && isFinite(mg)) return mg;
    }
    if (terrainMesh && THREE.Raycaster) {
      if (!_raycaster) {
        _raycaster = new THREE.Raycaster();
        _rayOrigin = new THREE.Vector3();
        _rayDown = new THREE.Vector3(0, -1, 0);
      }
      _rayOrigin.set(x, 200, z);
      _raycaster.set(_rayOrigin, _rayDown);
      var hits = _raycaster.intersectObject(terrainMesh, true);
      if (hits.length) return hits[0].point.y;
    }
    if (CC.heightAt) return CC.heightAt(x, z);
    return 0;
  }

  function buildBillboardMesh(texturePath, options) {
    options = options || {};
    var width = options.width == null ? 12 : options.width;
    var height = options.height == null ? 6.75 : options.height;
    var postHeight = options.postHeight == null ? 4.5 : options.postHeight;
    var initialTime = options.initialTime == null ? 12 : options.initialTime;

    var group = new THREE.Group();

    // Load & configure crisp PSX-style texture (no mipmaps, nearest sampling).
    var loader = new THREE.TextureLoader();
    var signTexture = srgbTexture(loader, texturePath);

    // Materials (one set per billboard so each sign updates independently).
    var woodMat = new THREE.MeshLambertMaterial({ color: 0x6e5844 });
    var darkWoodMat = new THREE.MeshLambertMaterial({ color: 0x4a3b2c });
    var metalMat = new THREE.MeshLambertMaterial({ color: 0x555a60 });
    var bulbMat = new THREE.MeshBasicMaterial({ color: 0x333333 });

    var faceMat = new THREE.MeshLambertMaterial({
      map: signTexture,
      emissive: new THREE.Color(0xffe6a3),
      emissiveMap: signTexture,
      emissiveIntensity: 0.0
    });
    if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(faceMat);

    // Main sign board & backing.
    var boardDepth = 0.35;
    var boardY = postHeight + height / 2;

    var backMesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, boardDepth),
      darkWoodMat
    );
    backMesh.position.set(0, boardY, 0);
    backMesh.castShadow = true;
    backMesh.receiveShadow = true;
    group.add(backMesh);

    var faceMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width - 0.4, height - 0.4),
      faceMat
    );
    faceMesh.position.set(0, boardY, boardDepth / 2 + 0.01);
    faceMesh.castShadow = false;
    faceMesh.receiveShadow = false;
    faceMesh.userData.shellBeachSignFace = true;
    group.add(faceMesh);

    // Support poles, footings & collider references.
    var postOffsetX = width * 0.32;
    var totalPostHeight = postHeight + height * 0.85;
    var postGeo = new THREE.BoxGeometry(0.45, totalPostHeight, 0.45);
    var footingGeo = new THREE.BoxGeometry(0.85, 0.3, 0.85);
    var postMeshes = [];

    [-postOffsetX, postOffsetX].forEach(function (x) {
      var post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(x, totalPostHeight / 2, -0.25);
      post.castShadow = true;
      group.add(post);
      postMeshes.push(post);

      var footing = new THREE.Mesh(footingGeo, darkWoodMat);
      footing.position.set(x, 0.15, -0.25);
      footing.castShadow = true;
      footing.receiveShadow = true;
      group.add(footing);
    });

    // Diagonal X-bracing.
    var braceSpanX = postOffsetX * 2;
    var braceSpanY = postHeight * 0.75;
    var braceLength = Math.hypot(braceSpanX, braceSpanY);
    var braceAngle = Math.atan2(braceSpanY, braceSpanX);
    var braceGeo = new THREE.BoxGeometry(braceLength, 0.28, 0.15);

    [1, -1].forEach(function (dir) {
      var brace = new THREE.Mesh(braceGeo, woodMat);
      brace.position.set(0, postHeight * 0.5, -0.25 + dir * 0.25);
      brace.rotation.z = dir * braceAngle;
      brace.castShadow = true;
      group.add(brace);
    });

    // Three gooseneck floodlights on top.
    var lampXPositions = [-width * 0.33, 0, width * 0.33];
    var topY = postHeight + height;
    var stemGeo = new THREE.BoxGeometry(0.1, 0.8, 0.1);
    var armGeo = new THREE.BoxGeometry(0.1, 0.1, 1.1);
    var hoodGeo = new THREE.ConeGeometry(0.45, 0.4, 4);
    var bulbGeo = new THREE.BoxGeometry(0.25, 0.1, 0.25);

    lampXPositions.forEach(function (lx) {
      var lampGroup = new THREE.Group();
      lampGroup.position.set(lx, topY, 0);

      var stem = new THREE.Mesh(stemGeo, metalMat);
      stem.position.set(0, 0.4, -0.1);
      stem.castShadow = true;
      lampGroup.add(stem);

      var arm = new THREE.Mesh(armGeo, metalMat);
      arm.position.set(0, 0.8, 0.4);
      arm.castShadow = true;
      lampGroup.add(arm);

      var hood = new THREE.Mesh(hoodGeo, metalMat);
      hood.position.set(0, 0.65, 0.9);
      hood.rotation.y = Math.PI / 4;
      hood.rotation.x = -0.35;
      hood.castShadow = true;
      lampGroup.add(hood);

      var bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(0, 0.48, 0.88);
      bulb.userData.shellBeachBulb = true;
      lampGroup.add(bulb);

      group.add(lampGroup);
    });

    // Keep these meshes out of the static batcher even if it runs later; the
    // face and bulbs share live materials driven by the time-of-day update.
    group.traverse(function (o) {
      if (o.isMesh) o.userData.dynamic = true;
    });

    // World-space post colliders (Box3 per post).
    group.userData.getPostColliders = function () {
      group.updateMatrixWorld(true);
      return postMeshes.map(function (post) {
        return {
          box: new THREE.Box3().setFromObject(post),
          type: 'billboard_post',
          mesh: post
        };
      });
    };

    // Time-of-day lighting controller: accepts 0-24 hour float OR normalized
    // 0.0-1.0 cycle. Full glow >= 19.5 or < 5.5, dusk 18-19.5, dawn 5.5-7.
    var offColor = new THREE.Color(0x333333);
    var onColor = new THREE.Color(0xffe6a3);

    group.userData.updateTimeOfDay = function (timeValue) {
      var t = timeValue;
      if (t == null) t = 12;
      var hour = t <= 1.0 ? t * 24 : t;

      var glowFactor = 0.0;
      if (hour >= 19.5 || hour < 5.5) {
        glowFactor = 1.0; // Full night
      } else if (hour >= 18.0 && hour < 19.5) {
        glowFactor = (hour - 18.0) / 1.5; // Dusk fade-in
      } else if (hour >= 5.5 && hour < 7.0) {
        glowFactor = 1.0 - (hour - 5.5) / 1.5; // Dawn fade-out
      }

      faceMat.emissiveIntensity = glowFactor * 0.65;
      bulbMat.color.copy(offColor).lerp(onColor, glowFactor);
    };

    group.userData.updateTimeOfDay(initialTime);
    return group;
  }

  // Convert the module's world-space post Box3 colliders into the game's
  // lightweight circle obstacle format ({ x, z, r, type }).
  function registerPostObstacles(colliders, targetList, postRadius) {
    var added = [];
    if (!colliders || !targetList) return added;
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      if (!c || !c.box) continue;
      var cx = (c.box.min.x + c.box.max.x) * 0.5;
      var cz = (c.box.min.z + c.box.max.z) * 0.5;
      var r = postRadius;
      if (!(r > 0)) {
        var halfW = Math.max(c.box.max.x - c.box.min.x, c.box.max.z - c.box.min.z) * 0.5;
        r = Math.max(0.5, halfW + 0.28);
      }
      var obstacle = {
        x: cx,
        z: cz,
        r: r,
        type: 'billboard_post'
      };
      targetList.push(obstacle);
      added.push(obstacle);
    }
    return added;
  }

  /**
   * Spawns both Shell Beach roadside billboards on the water side of the
   * causeway and returns their meshes, post colliders, registered obstacles
   * and an update(currentTime) function.
   */
  function initShellBeachBillboards(scene, options) {
    options = options || {};
    if (!scene) throw new Error('initShellBeachBillboards requires a scene');

    var terrain = options.terrain || null;
    var welcomeTexture = options.welcomeTexture || DEFAULT_WELCOME_TEXTURE;
    var leavingTexture = options.leavingTexture || DEFAULT_LEAVING_TEXTURE;
    var initialTime = options.initialTime == null ? 12 : options.initialTime;
    var siteOverrides = options.sites || {};
    var welcomeSite = Object.assign({}, DEFAULT_SITES.welcome, siteOverrides.welcome || {});
    var leavingSite = Object.assign({}, DEFAULT_SITES.leaving, siteOverrides.leaving || {});
    var postRadius = options.postRadius == null ? 0.6 : options.postRadius;

    var billboards = [];
    var colliders = [];

    function addSign(site, texturePath, id) {
      var sign = buildBillboardMesh(texturePath, { initialTime: initialTime });
      sign.name = 'ShellBeachBillboard_' + id;
      sign.userData.billboardId = id;
      sign.userData.label = site.label || id;
      sign.position.set(site.x, getGroundY(site.x, site.z, terrain), site.z);
      sign.rotation.y = site.yaw;
      scene.add(sign);
      billboards.push(sign);
      colliders.push.apply(colliders, sign.userData.getPostColliders());
      return sign;
    }

    addSign(welcomeSite, welcomeTexture, 'welcome');
    addSign(leavingSite, leavingTexture, 'leaving');

    var obstacleList;
    if (options.registerColliders === false) {
      obstacleList = null;
    } else if (options.obstacles) {
      obstacleList = options.obstacles;
    } else {
      obstacleList = (CC.World && CC.World.obstacles) || null;
    }
    var addedObstacles = registerPostObstacles(colliders, obstacleList, postRadius);

    var controller = {
      billboards: billboards,
      colliders: colliders,
      obstacles: addedObstacles,
      update: function (currentTime) {
        var t = currentTime;
        if (t == null && CC.Weather && typeof CC.Weather.timeOfDay === 'number') {
          t = CC.Weather.timeOfDay;
        }
        if (t == null) t = 12;
        for (var i = 0; i < billboards.length; i++) {
          billboards[i].userData.updateTimeOfDay(t);
        }
      },
      updateTimeOfDay: function (timeValue) {
        for (var i = 0; i < billboards.length; i++) {
          billboards[i].userData.updateTimeOfDay(timeValue);
        }
      }
    };

    CC.ShellBeachBillboards.instance = controller;
    return controller;
  }

  CC.initShellBeachBillboards = initShellBeachBillboards;
  window.initShellBeachBillboards = initShellBeachBillboards;
  CC.ShellBeachBillboards = {
    init: initShellBeachBillboards,
    buildBillboardMesh: buildBillboardMesh,
    getGroundY: getGroundY,
    registerPostObstacles: registerPostObstacles,
    defaults: {
      welcomeTexture: DEFAULT_WELCOME_TEXTURE,
      leavingTexture: DEFAULT_LEAVING_TEXTURE,
      sites: DEFAULT_SITES
    },
    instance: null
  };
})();
