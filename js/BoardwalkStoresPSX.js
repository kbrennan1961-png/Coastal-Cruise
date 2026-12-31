/* Coastal Cruise - PSX Boardwalk Stores.
 *
 * Twelve low-poly boardwalk shops (4 clusters of 3) placed along the wooden
 * promenade behind the amusement park. The original standalone class used an
 * ES-module import and a single local row; this build wraps it for the game's
 * classic-script setup and curves each cluster along the boardwalk deck so it
 * fits between the water rail and the stairs without blocking either end.
 */
(function () {
  'use strict';

  const THREE = window.THREE;
  const CC = window.CC = window.CC || {};
  if (!THREE) return;

  class BoardwalkStoresPSX {
    constructor(options = {}) {
      this.storeWidth = options.storeWidth ?? 7.5;
      this.storeDepth = options.storeDepth ?? 8.5;
      this.storeHeight = options.storeHeight ?? 5.2;
      this.walkwayWidth = options.walkwayWidth ?? 4.0;
      this.interactRadius = options.interactRadius ?? 2.3;
      this.onInteract = options.onInteract ?? null;
      this.autoHandle = options.autoHandle !== false;

      this.group = new THREE.Group();
      this.group.name = 'BoardwalkStoresPSX';

      this.colliders = [];
      this.interactables = [];
      this.animatedSigns = [];
      this.arcadeScreens = [];
      this.interiorLights = [];
      this.npcs = [];
      this.arcadeCenters = [];
      this.storeCount = 0;
      this.arcadeCount = 0;
      this.storeNames = [];
      this.deckY = 0;
      this.layoutMode = 'linear';
      this._cluster = null;
      this._buildParent = this.group;
      this._built = false;
      this.ready = false;

      this._buildAllClusters();
      this._buildNPCs();
      this._installObstacles();
      this._built = true;
      this.ready = true;
    }

    // --- PSX Pixel-Art Texture Generator ---
    _createPixelTexture(width, height, drawFn) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      drawFn(ctx, width, height);

      const tex = new THREE.CanvasTexture(canvas);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    _makeSignTexture(title, subtitle, bgHex, borderHex, textHex) {
      return this._createPixelTexture(128, 48, (ctx, w, h) => {
        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = borderHex;
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, w - 4, h - 4);

        ctx.fillStyle = textHex;
        ctx.font = 'bold 16px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(title, w / 2, subtitle ? h * 0.38 : h * 0.52);

        if (subtitle) {
          ctx.fillStyle = borderHex;
          ctx.font = 'bold 10px monospace';
          ctx.fillText(subtitle, w / 2, h * 0.74);
        }
      });
    }

    _makeStripeTexture(colorA, colorB) {
      return this._createPixelTexture(32, 32, (ctx, w, h) => {
        const stripeW = 8;
        for (let x = 0; x < w; x += stripeW) {
          ctx.fillStyle = (x / stripeW) % 2 === 0 ? colorA : colorB;
          ctx.fillRect(x, 0, stripeW, h);
        }
      });
    }

    _makeWallTexture(baseColor, trimColor) {
      return this._createPixelTexture(64, 64, (ctx, w, h) => {
        ctx.fillStyle = baseColor;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = trimColor;
        for (let y = 0; y < h; y += 8) {
          ctx.fillRect(0, y, w, 1);
        }
      });
    }

    _localToWorld(localX, localZ, localY) {
      const c = this._cluster;
      if (!c) return { x: localX, z: localZ, y: localY || 0 };
      return {
        x: c.ax + localX * c.cos + localZ * c.sin,
        y: c.ay + (localY || 0),
        z: c.az - localX * c.sin + localZ * c.cos
      };
    }

    _addBoxCollider(localCenterX, localCenterZ, sizeX, sizeZ, minY = 0, maxY = this.storeHeight) {
      const p = this._localToWorld(localCenterX, localCenterZ, 0);
      const c = this._cluster;
      this.colliders.push({
        x: p.x,
        z: p.z,
        hx: sizeX / 2,
        hz: sizeZ / 2,
        rot: c ? c.yaw : 0,
        y0: p.y + minY,
        y1: p.y + maxY
      });
    }

    _addWorldBoxCollider(wx, wz, sizeX, sizeZ, y0, y1) {
      this.colliders.push({
        x: wx, z: wz, hx: sizeX / 2, hz: sizeZ / 2,
        rot: 0, y0: y0, y1: y1
      });
    }

    _addInteractable(localX, localZ, radius, data) {
      const p = this._localToWorld(localX, localZ, 0);
      this.interactables.push({
        x: p.x,
        z: p.z,
        y: p.y,
        radius: radius ?? this.interactRadius,
        ...data
      });
    }

    _addWorldInteractable(wx, wz, wy, radius, data) {
      this.interactables.push({
        x: wx, z: wz, y: wy, radius: radius ?? this.interactRadius, ...data
      });
    }

    _buildAllClusters() {
      const clusters = [
        [
          { type: 'arcade', id: 'neon_arcade', name: 'NEON ARCADE', sub: '25c PLAY', wall: '#1f1b38', trim: '#382f66', signBg: '#120b29', signBorder: '#ff2a85', signText: '#00f5d4' },
          { type: 'food', id: 'pizza', name: 'PIZZA', sub: 'HOT SLICES', item: 'Boardwalk Pizza Slice', price: 4, wall: '#d9c8a9', trim: '#b59f7e', awning: ['#d62828', '#f7f7f7'], signBg: '#fcbf49', signBorder: '#d62828', signText: '#1d1d1d', prop: 'pizza' },
          { type: 'food', id: 'hotdogs', name: 'HOT DOGS', sub: '& COLD DRINKS', item: 'Jumbo Boardwalk Hot Dog', price: 3, wall: '#e6ccb2', trim: '#c7a98b', awning: ['#f77f00', '#fcbf49'], signBg: '#d62828', signBorder: '#fcbf49', signText: '#ffffff', prop: 'hotdog' }
        ],
        [
          { type: 'food', id: 'gyros', name: 'GREEK GYROS', sub: 'SOUVLAKI', item: 'Lamb & Tzatziki Gyro', price: 7, wall: '#e8eef2', trim: '#c4d3de', awning: ['#0077b6', '#ffffff'], signBg: '#023e8a', signBorder: '#90e0ef', signText: '#ffffff', prop: 'gyro' },
          { type: 'food', id: 'cotton_candy', name: 'COTTON CANDY', sub: 'FRESH SPUN', item: 'Pink Spun Cotton Candy', price: 4, wall: '#f7d6e0', trim: '#e0b1c0', awning: ['#ff70a6', '#ffffff'], signBg: '#ff477e', signBorder: '#fff0f5', signText: '#ffffff', prop: 'candy' },
          { type: 'shop', id: 'taffy', name: 'SALT WATER', sub: 'TAFFY SHOP', item: 'Box of Salt Water Taffy', price: 6, wall: '#cdeac0', trim: '#a3cf91', awning: ['#4ea8de', '#ffbe0b'], signBg: '#ffbe0b', signBorder: '#3a86ff', signText: '#1d1d1d', prop: 'taffy' }
        ],
        [
          { type: 'shop', id: 'beach_wear', name: 'BEACH WEAR', sub: 'SURF & SWIM', item: 'Retro Surf Tank & Shorts', price: 15, wall: '#f4e285', trim: '#d9c25b', awning: ['#00bbf9', '#fee440'], signBg: '#00bbf9', signBorder: '#005f73', signText: '#ffffff', prop: 'surf' },
          { type: 'shop', id: 'souvenirs', name: 'SOUVENIRS', sub: 'GIFTS & TEES', item: 'Atlantic City Postcard & Tee', price: 10, wall: '#e2ece9', trim: '#bdd1cb', awning: ['#f15bb5', '#fee440'], signBg: '#9b5de5', signBorder: '#fee440', signText: '#ffffff', prop: 'gifts' },
          { type: 'food', id: 'ice_cream', name: 'ICE CREAM', sub: 'SOFT SERVE', item: 'Vanilla-Strawberry Swirl Cone', price: 4, wall: '#fde2e4', trim: '#e8bfc3', awning: ['#ff8fab', '#a2d2ff'], signBg: '#ffffff', signBorder: '#ff8fab', signText: '#d90429', prop: 'icecream' }
        ],
        [
          { type: 'arcade', id: 'star_arcade', name: 'STAR ARCADE', sub: 'PRIZES INSIDE', wall: '#182232', trim: '#2c3e50', signBg: '#0b132b', signBorder: '#00f5d4', signText: '#fee440' },
          { type: 'food', id: 'funnel_cake', name: 'FUNNEL CAKE', sub: '& BOARDWALK FRIES', item: 'Powdered Sugar Funnel Cake', price: 6, wall: '#eddcd2', trim: '#ccb4a7', awning: ['#e63946', '#f1faee'], signBg: '#e63946', signBorder: '#fcbf49', signText: '#ffffff', prop: 'funnel' },
          { type: 'shop', id: 'sunglasses', name: 'SUNGLASSES', sub: '& BEACH GEAR', item: 'Neon Aviator Shades', price: 12, wall: '#d8e2dc', trim: '#b5c4bc', awning: ['#fb8500', '#219ebc'], signBg: '#219ebc', signBorder: '#ffb703', signText: '#ffffff', prop: 'shades' }
        ]
      ];

      const clusterWidth = this.storeWidth * 3;
      const totalRowWidth = clusters.length * clusterWidth + (clusters.length - 1) * this.walkwayWidth;
      const path = CC.Details && CC.Details.boardwalkPath;
      const zone = CC.Details && CC.Details.boardwalkZone;
      const useBoardwalk = !!(path && zone);
      this.layoutMode = useBoardwalk ? 'boardwalk' : 'linear';
      this.totalWidth = totalRowWidth;

      const layout = [];
      if (useBoardwalk) {
        const landHalf = zone.landHalf != null ? zone.landHalf : (zone.halfWidth || 15.2);
        const rowCenterZ = (zone.z0 + zone.z1) * 0.5 - 7;
        let cursorZ = rowCenterZ - totalRowWidth * 0.5;
        const anchorOffset = Math.max(6, landHalf - 1.7 - this.storeDepth * 0.5);
        const deckOff = (CC.Details && CC.Details.boardwalkDeckOffset) || 1.07;
        for (let ci = 0; ci < clusters.length; ci++) {
          const zc = cursorZ + clusterWidth * 0.5;
          const eps = 0.6;
          let tx = path(zc + eps) - path(zc - eps);
          let tz = eps * 2;
          const tl = Math.hypot(tx, tz) || 1;
          tx /= tl; tz /= tl;
          const yaw = Math.atan2(-tz, tx);
          const ex = -Math.sin(yaw), ez = -Math.cos(yaw);
          const ax = path(zc) + ex * anchorOffset;
          const az = zc + ez * anchorOffset;
          const ay = (CC.heightAt ? CC.heightAt(path(zc), zc) : 0) + deckOff;
          const cos = Math.cos(yaw), sin = Math.sin(yaw);
          let zMin = Infinity, zMax = -Infinity, xMin = Infinity, xMax = -Infinity;
          for (const lx of [-clusterWidth * 0.5, clusterWidth * 0.5]) {
            for (const lz of [-this.storeDepth * 0.5, this.storeDepth * 0.5]) {
              const wx = ax + lx * cos + lz * sin;
              const wz = az - lx * sin + lz * cos;
              if (wz < zMin) zMin = wz;
              if (wz > zMax) zMax = wz;
              if (wx < xMin) xMin = wx;
              if (wx > xMax) xMax = wx;
            }
          }
          layout.push({ ax, ay, az, yaw, zc, zMin, zMax, xMin, xMax });
          cursorZ += clusterWidth + this.walkwayWidth;
        }
        this.deckY = layout.length ? layout[0].ay : 0;
        this.rowZMin = Math.min(...layout.map(c => c.zMin));
        this.rowZMax = Math.max(...layout.map(c => c.zMax));
        this.rowCenterZ = rowCenterZ;
      } else {
        // Standalone fallback: flat straight row at the group origin.
        let cursorX = -totalRowWidth * 0.5;
        for (let ci = 0; ci < clusters.length; ci++) {
          const cx = cursorX + clusterWidth * 0.5;
          layout.push({
            ax: cx, ay: 0, az: 0, yaw: 0, zc: 0,
            zMin: -this.storeDepth * 0.5, zMax: this.storeDepth * 0.5,
            xMin: cx - clusterWidth * 0.5, xMax: cx + clusterWidth * 0.5
          });
          cursorX += clusterWidth + this.walkwayWidth;
        }
        this.deckY = 0;
        this.rowZMin = -this.storeDepth * 0.5;
        this.rowZMax = this.storeDepth * 0.5;
      }

      clusters.forEach((cluster, cIdx) => {
        const L = layout[cIdx];
        const clusterGroup = new THREE.Group();
        clusterGroup.position.set(L.ax, L.ay, L.az);
        clusterGroup.rotation.y = L.yaw;
        this.group.add(clusterGroup);
        const cos = Math.cos(L.yaw), sin = Math.sin(L.yaw);
        this._cluster = {
          group: clusterGroup, ax: L.ax, ay: L.ay, az: L.az,
          yaw: L.yaw, cos: cos, sin: sin
        };
        this._buildParent = clusterGroup;
        cluster.forEach((storeCfg, sIdx) => {
          const localCx = -this.storeWidth + sIdx * this.storeWidth;
          this.storeNames.push(storeCfg.name);
          this.storeCount++;
          if (storeCfg.type === 'arcade') {
            this.arcadeCount++;
            this.arcadeCenters.push({
              cx: localCx, group: clusterGroup,
              id: storeCfg.id, name: storeCfg.name
            });
            this._buildEnterableArcade(localCx, storeCfg);
          } else {
            this._buildStorefront(localCx, storeCfg);
          }
        });
      });
      this._cluster = null;
      this._buildParent = this.group;

      // Trash cans in the three gaps between clusters.
      for (let gi = 0; gi < clusters.length - 1; gi++) {
        if (useBoardwalk) {
          const gapZ = (layout[gi].zMax + layout[gi + 1].zMin) * 0.5;
          const gx = path(gapZ) + 2.15;
          const gy = this.deckY;
          this._buildWalkwayPropsWorld(gx, gy, gapZ);
        } else {
          const gapX = (layout[gi].xMax + layout[gi + 1].xMin) * 0.5;
          const gz = this.storeDepth * 0.5 + 0.4;
          this._buildWalkwayPropsWorld(gapX - 1.2, 0, gz);
        }
      }
    }

    // --- Enterable Arcade Interior + Open Doorway ---
    _buildEnterableArcade(cx, cfg) {
      const w = this.storeWidth;
      const d = this.storeDepth;
      const h = this.storeHeight;
      const wallThick = 0.35;
      const doorWidth = 2.6;
      const frontZ = d / 2;
      const backZ = -d / 2;

      const arcadeGroup = new THREE.Group();
      arcadeGroup.position.set(cx, 0, 0);

      const wallTex = this._makeWallTexture(cfg.wall, cfg.trim);
      const wallMat = new THREE.MeshLambertMaterial({ map: wallTex });
      const darkMat = new THREE.MeshLambertMaterial({ color: 0x111118 });

      const carpetTex = this._createPixelTexture(32, 32, (ctx, cw, ch) => {
        ctx.fillStyle = '#140c28';
        ctx.fillRect(0, 0, cw, ch);
        ctx.fillStyle = '#ff2a85';
        ctx.fillRect(4, 4, 3, 3);
        ctx.fillStyle = '#00f5d4';
        ctx.fillRect(20, 18, 3, 3);
        ctx.fillStyle = '#fee440';
        ctx.fillRect(10, 26, 2, 2);
      });
      carpetTex.wrapS = THREE.RepeatWrapping;
      carpetTex.wrapT = THREE.RepeatWrapping;
      carpetTex.repeat.set(4, 4);

      const floorMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w - wallThick, d - wallThick),
        new THREE.MeshLambertMaterial({ map: carpetTex })
      );
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.y = 0.015;
      arcadeGroup.add(floorMesh);

      const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, wallThick), wallMat);
      backWall.position.set(0, h / 2, backZ + wallThick / 2);
      arcadeGroup.add(backWall);
      this._addBoxCollider(cx, backZ + wallThick / 2, w, wallThick);

      const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, h, d), wallMat);
      leftWall.position.set(-w / 2 + wallThick / 2, h / 2, 0);
      arcadeGroup.add(leftWall);
      this._addBoxCollider(cx - w / 2 + wallThick / 2, 0, wallThick, d);

      const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, h, d), wallMat);
      rightWall.position.set(w / 2 - wallThick / 2, h / 2, 0);
      arcadeGroup.add(rightWall);
      this._addBoxCollider(cx + w / 2 - wallThick / 2, 0, wallThick, d);

      const sideFrontW = (w - doorWidth) / 2;
      const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(sideFrontW, h, wallThick), wallMat);
      frontLeft.position.set(-w / 2 + sideFrontW / 2, h / 2, frontZ - wallThick / 2);
      arcadeGroup.add(frontLeft);
      this._addBoxCollider(cx - w / 2 + sideFrontW / 2, frontZ - wallThick / 2, sideFrontW, wallThick);

      const frontRight = new THREE.Mesh(new THREE.BoxGeometry(sideFrontW, h, wallThick), wallMat);
      frontRight.position.set(w / 2 - sideFrontW / 2, h / 2, frontZ - wallThick / 2);
      arcadeGroup.add(frontRight);
      this._addBoxCollider(cx + w / 2 - sideFrontW / 2, frontZ - wallThick / 2, sideFrontW, wallThick);

      const doorH = 3.1;
      const headerH = h - doorH;
      const header = new THREE.Mesh(new THREE.BoxGeometry(doorWidth, headerH, wallThick), wallMat);
      header.position.set(0, doorH + headerH / 2, frontZ - wallThick / 2);
      arcadeGroup.add(header);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.4, d + 0.2), darkMat);
      roof.position.set(0, h + 0.2, 0);
      arcadeGroup.add(roof);

      const signTex = this._makeSignTexture(cfg.name, cfg.sub, cfg.signBg, cfg.signBorder, cfg.signText);
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 1.4, 0.25), signMat);
      signBoard.position.set(0, h - 0.85, frontZ + 0.12);
      arcadeGroup.add(signBoard);
      this.animatedSigns.push(signMat);

      const cabColors = [0xff2a85, 0x00bbf9, 0xfee440, 0x9b5de5, 0x00f5d4];
      const gameTitles = ['COASTAL RACER', 'HARBOR BLASTER', 'CLAW CRANE', 'CYBER STRIKER'];

      for (let i = 0; i < 4; i++) {
        const zPos = -2.2 + i * 1.45;
        const gameLeft = gameTitles[i % gameTitles.length];
        const cabLeft = this._createArcadeCabinet(cabColors[i % cabColors.length]);
        cabLeft.position.set(-w / 2 + 0.9, 0, zPos);
        cabLeft.rotation.y = Math.PI / 2;
        arcadeGroup.add(cabLeft);

        if (i !== 0) {
          this._addInteractable(cx - w / 2 + 1.55, zPos, 1.35, {
            type: 'arcade_cabinet',
            arcadeId: cfg.id,
            arcadeName: cfg.name,
            gameTitle: gameLeft,
            prompt: `Press [E] to play ${gameLeft}`
          });
        }

        const gameRight = gameTitles[(i + 2) % gameTitles.length];
        const cabRight = this._createArcadeCabinet(cabColors[(i + 2) % cabColors.length]);
        cabRight.position.set(w / 2 - 0.9, 0, zPos);
        cabRight.rotation.y = -Math.PI / 2;
        arcadeGroup.add(cabRight);

        if (i !== 2) {
          this._addInteractable(cx + w / 2 - 1.55, zPos, 1.35, {
            type: 'arcade_cabinet',
            arcadeId: cfg.id,
            arcadeName: cfg.name,
            gameTitle: gameRight,
            prompt: `Press [E] to play ${gameRight}`
          });
        }
      }

      this._addBoxCollider(cx - w / 2 + 0.9, -0.05, 0.95, 5.6, 0, 2.2);
      this._addBoxCollider(cx + w / 2 - 0.9, -0.05, 0.95, 5.6, 0, 2.2);

      const counterZ = backZ + 1.35;
      const counter = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.62, 1.05, 0.9),
        new THREE.MeshLambertMaterial({ color: 0x3a0ca3 })
      );
      counter.position.set(0, 0.525, counterZ);
      arcadeGroup.add(counter);
      this._addBoxCollider(cx, counterZ, w * 0.62, 0.9, 0, 1.05);

      this._addInteractable(cx, counterZ + 0.95, 1.8, {
        type: 'prize_counter',
        arcadeId: cfg.id,
        arcadeName: cfg.name,
        prompt: `Press [E] to open ${cfg.name} Prize Counter`
      });

      const interiorLight = new THREE.PointLight(0x00f5d4, 1.4, 11);
      interiorLight.position.set(0, h - 0.8, 0);
      arcadeGroup.add(interiorLight);
      this.interiorLights.push(interiorLight);

      this._buildParent.add(arcadeGroup);
    }

    _createArcadeCabinet(bodyColor) {
      const cab = new THREE.Group();
      const bodyMat = new THREE.MeshLambertMaterial({ color: bodyColor, flatShading: true });

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.1, 0.9), bodyMat);
      base.position.y = 0.55;
      cab.add(base);

      const top = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.05, 0.72), bodyMat);
      top.position.set(0, 1.62, -0.08);
      cab.add(top);

      const screenMat = new THREE.MeshBasicMaterial({ color: 0x4cc9f0 });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.55), screenMat);
      screen.position.set(0, 1.52, 0.3);
      screen.rotation.x = -0.25;
      screen.userData.dynamic = true;
      cab.add(screen);
      this.arcadeScreens.push(screenMat);

      const marquee = new THREE.Mesh(
        new THREE.PlaneGeometry(0.75, 0.22),
        new THREE.MeshBasicMaterial({ color: 0xfee440 })
      );
      marquee.position.set(0, 2.0, 0.31);
      marquee.rotation.x = 0.15;
      cab.add(marquee);

      return cab;
    }

    // --- Standard Walk-Up Storefront (Food Vendors & Beach Shops) ---
    _buildStorefront(cx, cfg) {
      const w = this.storeWidth;
      const d = this.storeDepth;
      const h = this.storeHeight;
      const frontZ = d / 2;

      const shopGroup = new THREE.Group();
      shopGroup.position.set(cx, 0, 0);

      const wallTex = this._makeWallTexture(cfg.wall, cfg.trim);
      const wallMat = new THREE.MeshLambertMaterial({ map: wallTex });

      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      body.position.set(0, h / 2, 0);
      shopGroup.add(body);

      this._addBoxCollider(cx, 0, w, d, 0, h);

      const parapet = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.08, 0.35, d + 0.15),
        new THREE.MeshLambertMaterial({ color: cfg.trim })
      );
      parapet.position.set(0, h + 0.175, 0);
      shopGroup.add(parapet);

      const signTex = this._makeSignTexture(cfg.name, cfg.sub, cfg.signBg, cfg.signBorder, cfg.signText);
      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.86, 1.25, 0.22),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      signMesh.position.set(0, h - 0.8, frontZ + 0.11);
      shopGroup.add(signMesh);

      const stripeTex = this._makeStripeTexture(cfg.awning[0], cfg.awning[1]);
      const awningMat = new THREE.MeshLambertMaterial({ map: stripeTex });
      const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.15, 1.65), awningMat);
      awning.position.set(0, 3.15, frontZ + 0.72);
      awning.rotation.x = 0.28;
      shopGroup.add(awning);

      const counter = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.88, 1.05, 0.55),
        new THREE.MeshLambertMaterial({ color: 0xf8f9fa })
      );
      counter.position.set(0, 0.525, frontZ + 0.22);
      shopGroup.add(counter);
      this._addBoxCollider(cx, frontZ + 0.22, w * 0.88, 0.55, 0, 1.05);

      this._addInteractable(cx, frontZ + 1.15, 2.3, {
        type: cfg.type === 'food' ? 'food_vendor' : 'retail_shop',
        storeId: cfg.id,
        storeName: cfg.name,
        item: cfg.item,
        price: cfg.price,
        prompt: `Press [E] to buy ${cfg.item} ($${cfg.price})`
      });

      const windowPane = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 0.82, 1.75),
        new THREE.MeshBasicMaterial({ color: 0x2b2d42 })
      );
      windowPane.position.set(0, 1.95, frontZ + 0.02);
      shopGroup.add(windowPane);

      this._addThemeProp(shopGroup, cfg.prop, frontZ, h);

      this._buildParent.add(shopGroup);
    }

    _addThemeProp(group, propType, frontZ, h) {
      if (propType === 'pizza') {
        const slice = new THREE.Mesh(
          new THREE.ConeGeometry(1.1, 1.7, 3),
          new THREE.MeshLambertMaterial({ color: 0xfcbf49, flatShading: true })
        );
        slice.position.set(0, h + 1.05, frontZ - 0.3);
        group.add(slice);
      } else if (propType === 'hotdog') {
        const dog = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.28, 2.2, 6),
          new THREE.MeshLambertMaterial({ color: 0xd62828, flatShading: true })
        );
        dog.rotation.z = Math.PI / 2;
        dog.position.set(0, h + 0.65, frontZ - 0.2);
        group.add(dog);
      } else if (propType === 'surf') {
        const colors = [0x00bbf9, 0xf15bb5, 0xfee440];
        colors.forEach((col, idx) => {
          const board = new THREE.Mesh(
            new THREE.BoxGeometry(0.45, 2.1, 0.08),
            new THREE.MeshLambertMaterial({ color: col })
          );
          board.position.set(-2.4 + idx * 0.55, 1.02, frontZ + 0.45);
          board.rotation.x = -0.18;
          group.add(board);
        });
      } else if (propType === 'icecream') {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.55, 1.3, 6),
          new THREE.MeshLambertMaterial({ color: 0xd4a373, flatShading: true })
        );
        cone.rotation.x = Math.PI;
        cone.position.set(0, h + 0.9, frontZ - 0.2);
        group.add(cone);

        const scoop = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.58, 0),
          new THREE.MeshLambertMaterial({ color: 0xff8fab, flatShading: true })
        );
        scoop.position.set(0, h + 1.65, frontZ - 0.2);
        group.add(scoop);
      } else if (propType === 'candy') {
        const puff = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.7, 1),
          new THREE.MeshLambertMaterial({ color: 0xff8fab, flatShading: true })
        );
        puff.position.set(0, h + 0.95, frontZ - 0.2);
        group.add(puff);
      } else if (propType === 'gyro') {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.55, 1.8, 8),
          new THREE.MeshLambertMaterial({ color: 0xc98f54, flatShading: true })
        );
        cone.position.set(0, h + 0.95, frontZ - 0.2);
        group.add(cone);
      } else if (propType === 'funnel') {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.72, 0.22, 6, 12),
          new THREE.MeshLambertMaterial({ color: 0xd9a066, flatShading: true })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(0, h + 0.7, frontZ - 0.2);
        group.add(ring);
      } else if (propType === 'taffy') {
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.7, 0.8),
          new THREE.MeshLambertMaterial({ color: 0xffbe0b, flatShading: true })
        );
        box.position.set(0, h + 0.42, frontZ - 0.2);
        group.add(box);
      } else if (propType === 'shades') {
        const lensMat = new THREE.MeshLambertMaterial({ color: 0x111827, flatShading: true });
        [-0.32, 0.32].forEach((ox) => {
          const lens = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.08), lensMat);
          lens.position.set(ox, h + 0.75, frontZ - 0.2);
          group.add(lens);
        });
      } else if (propType === 'gifts') {
        const gift = new THREE.Mesh(
          new THREE.BoxGeometry(0.9, 0.8, 0.9),
          new THREE.MeshLambertMaterial({ color: 0x9b5de5, flatShading: true })
        );
        gift.position.set(0, h + 0.42, frontZ - 0.2);
        group.add(gift);
      }
    }

    _buildWalkwayPropsWorld(wx, wy, wz) {
      const can = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.32, 0.95, 7),
        new THREE.MeshLambertMaterial({ color: 0x2b9348, flatShading: true })
      );
      can.position.set(wx, wy + 0.475, wz);
      this.group.add(can);
      this._addWorldBoxCollider(wx, wz, 0.76, 0.76, wy, wy + 0.95);
    }

    // --- Low-Poly PSX NPCs (Strolling Boardwalk Visitors + Arcade Patrons) ---
    _createPSXCharacter(shirtColor, pantsColor, skinColor = 0xf1c27d) {
      const npc = new THREE.Group();
      const shirtMat = new THREE.MeshLambertMaterial({ color: shirtColor, flatShading: true });
      const pantsMat = new THREE.MeshLambertMaterial({ color: pantsColor, flatShading: true });
      const skinMat = new THREE.MeshLambertMaterial({ color: skinColor, flatShading: true });

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.26), shirtMat);
      torso.position.y = 1.05;
      npc.add(torso);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), skinMat);
      head.position.y = 1.56;
      npc.add(head);

      const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.2), pantsMat);
      leftLeg.position.set(-0.13, 0.36, 0);
      npc.add(leftLeg);

      const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.2), pantsMat);
      rightLeg.position.set(0.13, 0.36, 0);
      npc.add(rightLeg);

      const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.16), skinMat);
      leftArm.position.set(-0.32, 1.05, 0);
      npc.add(leftArm);

      const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.16), skinMat);
      rightArm.position.set(0.32, 1.05, 0);
      npc.add(rightArm);

      npc.traverse((o) => {
        if (o.isMesh) {
          o.userData = o.userData || {};
          o.userData.dynamic = true;
        }
      });
      return { mesh: npc, leftLeg, rightLeg, leftArm, rightArm };
    }

    _buildNPCs() {
      const outfits = [
        [0xff2a85, 0x1d3557, 0xf1c27d],
        [0x00bbf9, 0xf8f9fa, 0x8d5524],
        [0xfee440, 0x2b2d42, 0xe0ac69],
        [0x00f5d4, 0x3a0ca3, 0xc68642],
        [0xf77f00, 0x264653, 0xffdbac],
        [0x9b5de5, 0x111118, 0x8d5524]
      ];

      const path = CC.Details && CC.Details.boardwalkPath;
      const frontZ = this.storeDepth / 2;
      const halfSpan = this.totalWidth / 2 - 1.5;

      for (let i = 0; i < 10; i++) {
        const [shirt, pants, skin] = outfits[i % outfits.length];
        const rig = this._createPSXCharacter(shirt, pants, skin);
        const dir = i % 2 === 0 ? 1 : -1;
        if (this.layoutMode === 'boardwalk' && path) {
          const minZ = this.rowZMin + 2.0;
          const maxZ = this.rowZMax - 2.0;
          const z = minZ + (i / 9) * (maxZ - minZ);
          const lat = 2.35 - (i % 3) * 1.05;
          const x = path(z) + lat;
          rig.mesh.position.set(x, this.deckY, z);
          rig.mesh.rotation.y = dir > 0 ? 0 : Math.PI;
          this.group.add(rig.mesh);
          this.npcs.push({
            role: 'stroller',
            ...rig,
            pathMode: true,
            z: z,
            lat: lat,
            dir: dir,
            speed: 1.25 + (i % 4) * 0.22,
            minZ: minZ,
            maxZ: maxZ,
            phase: i * 1.1
          });
        } else {
          const startX = -halfSpan + (i / 9) * (halfSpan * 2);
          const laneZ = frontZ + 2.2 + (i % 3) * 1.15;
          rig.mesh.position.set(startX, 0, laneZ);
          rig.mesh.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
          this.group.add(rig.mesh);
          this.npcs.push({
            role: 'stroller',
            ...rig,
            pathMode: false,
            dir,
            speed: 1.25 + (i % 4) * 0.22,
            minX: -halfSpan,
            maxX: halfSpan,
            phase: i * 1.1
          });
        }
      }

      const w = this.storeWidth;
      const backZ = -this.storeDepth / 2;
      this.arcadeCenters.forEach((arc, aIdx) => {
        const p1 = this._createPSXCharacter(0xff2a85, 0x22223b, 0xe0ac69);
        p1.mesh.position.set(arc.cx - w / 2 + 1.55, 0, -2.2);
        p1.mesh.rotation.y = -Math.PI / 2;
        arc.group.add(p1.mesh);
        this.npcs.push({ role: 'gamer', ...p1, phase: aIdx * 2.0 });

        const p2 = this._createPSXCharacter(0x00f5d4, 0x1d3557, 0x8d5524);
        p2.mesh.position.set(arc.cx + w / 2 - 1.55, 0, -2.2 + 2 * 1.45);
        p2.mesh.rotation.y = Math.PI / 2;
        arc.group.add(p2.mesh);
        this.npcs.push({ role: 'gamer', ...p2, phase: aIdx * 2.0 + 1.3 });

        const p3 = this._createPSXCharacter(0xfee440, 0x3a0ca3, 0xffdbac);
        p3.mesh.position.set(arc.cx + 0.85, 0, backZ + 2.15);
        p3.mesh.rotation.y = Math.PI;
        arc.group.add(p3.mesh);
        this.npcs.push({ role: 'browser', ...p3, phase: aIdx * 1.7 });
      });
    }

    _installObstacles() {
      if (!CC.World || !Array.isArray(CC.World.obstacles)) return;
      for (let i = 0; i < this.colliders.length; i++) {
        const c = this.colliders[i];
        CC.World.obstacles.push({
          x: c.x,
          z: c.z,
          hx: c.hx,
          hz: c.hz,
          rot: c.rot || 0,
          box: true,
          r: Math.hypot(c.hx, c.hz) + 0.15,
          y: c.y0,
          solidHeight: Math.max(0.1, c.y1 - c.y0),
          type: 'boardwalk_store'
        });
      }
    }

    // --- Interactive E-Key Hooks ---
    _findNearestInteractable(playerPosition) {
      if (!playerPosition) return null;
      const py = Number.isFinite(playerPosition.y) ? playerPosition.y : this.deckY;
      if (Math.abs(py - this.deckY) > 2.6) return null;

      let closest = null;
      let bestDistSq = Infinity;
      for (const item of this.interactables) {
        const dx = playerPosition.x - item.x;
        const dz = playerPosition.z - item.z;
        const distSq = dx * dx + dz * dz;
        if (distSq <= item.radius * item.radius && distSq < bestDistSq) {
          bestDistSq = distSq;
          closest = {
            ...item,
            worldPosition: new THREE.Vector3(item.x, item.y, item.z)
          };
        }
      }
      return closest;
    }

    getInteractionPrompt(playerPosition) {
      const target = this._findNearestInteractable(playerPosition);
      return target ? target.prompt : null;
    }

    _applyDefaultInteraction(target) {
      if (!this.autoHandle) return;
      const show = (CC.Game && CC.Game.showMessage)
        ? function (msg, dur) { CC.Game.showMessage(msg, dur); }
        : function () {};
      const cs = CC.CrimeSystem;
      if (target.type === 'food_vendor' || target.type === 'retail_shop') {
        const price = Number(target.price) || 0;
        if (cs && typeof cs.spendMoney === 'function' && price > 0 && !cs.spendMoney(price)) {
          show('Not enough cash for ' + target.item + ' ($' + price + ')', 2.6);
          return;
        }
        show('Bought ' + target.item + ' — $' + price, 2.8);
      } else if (target.type === 'arcade_cabinet') {
        if (cs && typeof cs.spendMoney === 'function' && !cs.spendMoney(0.25)) {
          show('Not enough cash for ' + target.gameTitle + ' (25c)', 2.6);
          return;
        }
        show(target.gameTitle + ' — 25c play', 2.6);
      } else if (target.type === 'prize_counter') {
        show(target.arcadeName + ' Prize Counter — tickets redeemed!', 2.8);
      }
    }

    tryInteract(playerPosition) {
      const target = this._findNearestInteractable(playerPosition);
      if (!target) return null;
      this._applyDefaultInteraction(target);
      if (typeof this.onInteract === 'function') this.onInteract(target);
      return target;
    }

    // --- Public API ---
    getColliders() {
      return this.colliders.map((c) => {
        const cos = Math.cos(c.rot || 0), sin = Math.sin(c.rot || 0);
        const ex = Math.abs(cos) * c.hx + Math.abs(sin) * c.hz;
        const ez = Math.abs(sin) * c.hx + Math.abs(cos) * c.hz;
        return {
          minX: c.x - ex,
          maxX: c.x + ex,
          minY: c.y0,
          maxY: c.y1,
          minZ: c.z - ez,
          maxZ: c.z + ez
        };
      });
    }

    update(dtOrElapsed, isNight = false, elapsedOverride = null) {
      let dt = 0.016;
      let elapsed = 0;

      if (elapsedOverride !== null) {
        dt = dtOrElapsed;
        elapsed = elapsedOverride;
      } else if (dtOrElapsed > 0.25) {
        elapsed = dtOrElapsed;
        dt = Math.min(0.05, Math.max(0.001, elapsed - (this._lastElapsed ?? elapsed - 0.016)));
        this._lastElapsed = elapsed;
      } else {
        dt = dtOrElapsed;
        this._accumTime = (this._accumTime ?? 0) + dt;
        elapsed = this._accumTime;
      }

      const pulse = 0.85 + Math.sin(elapsed * 8.0) * 0.15;
      this.animatedSigns.forEach((mat, i) => {
        const flicker = Math.sin(elapsed * 15 + i * 2.1) > -0.92 ? 1.0 : 0.45;
        mat.color.setScalar(flicker);
      });

      this.arcadeScreens.forEach((mat, i) => {
        const hue = ((elapsed * 0.15) + i * 0.17) % 1;
        mat.color.setHSL(hue, 0.85, 0.55);
      });

      this.interiorLights.forEach((light) => {
        light.intensity = (isNight ? 2.2 : 1.1) * pulse;
      });

      const path = this.layoutMode === 'boardwalk' && CC.Details && CC.Details.boardwalkPath
        ? CC.Details.boardwalkPath : null;
      for (const npc of this.npcs) {
        if (npc.role === 'stroller') {
          if (npc.pathMode && path) {
            npc.z += npc.dir * npc.speed * dt;
            if (npc.z > npc.maxZ) {
              npc.z = npc.maxZ;
              npc.dir = -1;
            } else if (npc.z < npc.minZ) {
              npc.z = npc.minZ;
              npc.dir = 1;
            }
            const x = path(npc.z) + npc.lat;
            npc.mesh.position.x = x;
            npc.mesh.position.z = npc.z;
            npc.mesh.rotation.y = npc.dir > 0 ? 0 : Math.PI;
          } else {
            npc.mesh.position.x += npc.dir * npc.speed * dt;
            if (npc.mesh.position.x > npc.maxX) {
              npc.mesh.position.x = npc.maxX;
              npc.dir = -1;
              npc.mesh.rotation.y = -Math.PI / 2;
            } else if (npc.mesh.position.x < npc.minX) {
              npc.mesh.position.x = npc.minX;
              npc.dir = 1;
              npc.mesh.rotation.y = Math.PI / 2;
            }
          }

          const swing = Math.sin(elapsed * 6.5 + npc.phase) * 0.45;
          npc.leftLeg.rotation.x = swing;
          npc.rightLeg.rotation.x = -swing;
          npc.leftArm.rotation.x = -swing * 0.7;
          npc.rightArm.rotation.x = swing * 0.7;
          const baseY = npc.pathMode ? this.deckY : 0;
          npc.mesh.position.y = baseY + Math.abs(Math.sin(elapsed * 6.5 + npc.phase)) * 0.04;
        } else if (npc.role === 'gamer') {
          npc.leftArm.rotation.x = -0.85 + Math.sin(elapsed * 14 + npc.phase) * 0.18;
          npc.rightArm.rotation.x = -0.85 + Math.cos(elapsed * 16 + npc.phase) * 0.18;
        } else if (npc.role === 'browser') {
          npc.mesh.rotation.y = Math.PI + Math.sin(elapsed * 1.8 + npc.phase) * 0.22;
        }
      }
    }
  }

  CC.BoardwalkStoresPSX = BoardwalkStoresPSX;
  window.BoardwalkStoresPSX = BoardwalkStoresPSX;
})();
