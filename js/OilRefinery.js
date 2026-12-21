/* Coastal Cruise - low-poly PSX coastal oil refinery, shortened 12.5 m (25%) westward fuel dock
 * and access-road gap connection at (276, -333).
 *
 * Public factory:
 *   const refinery = createOilRefineryScene({
 *     THREE, scene, getTerrainHeight, existingObstacles, trees, ...
 *   });
 *   // -> { group, colliders, clearedTreeIds, update, ... }
 *
 * Game integration (CC.buildOilRefinery) is appended at the bottom of this
 * file and called from World.init before PSX grass is generated.
 */
(function () {
  'use strict';

  const THREE = window.THREE;
  const CC = (window.CC = window.CC || {});
  if (!THREE) return;

  /* ------------------------------------------------------------------ */
  /* Site coordinates                                                    */
  /* ------------------------------------------------------------------ */
  // Shoreline bulkhead line A -> B. Local frame: x = along-shore s (A=-16.1
  // to B=+16.1), z = inland depth d (west seaward d is negative). Local
  // origin is the shoreline midpoint M=(231.5,-419); frame rotation maps
  // local +x to (0.5899,-0.8074) and local +z to (0.8074,0.5900).
  const ORIGIN = { x: 231.5, z: -419 };
  const T_X = 0.5899, T_Z = -0.8074;       // A -> B along shore
  const N_X = 0.8074, N_Z = 0.5900;        // inland east-southeast normal
  const THETA = Math.atan2(N_X, T_X);      // local -> world yaw
  const COS_T = Math.cos(THETA), SIN_T = Math.sin(THETA);
  const SPAN_HALF = 16.1;
  const YARD_DEPTH = 50;
  const DOCK_ORIG_LENGTH = 50;
  const DOCK_LENGTH = 12.5;             // 25% of the original 50 m fuel dock
  const DOCK_K = DOCK_LENGTH / DOCK_ORIG_LENGTH;
  const TANKER_MOOR_D = -DOCK_LENGTH - 4.1; // keeps the original 0.45 m fender gap
  const GATE_S = -8;
  // The service road now branches directly from the repaired map road at
  // the repaired junction, keeping clear of the houses on both sides.
  const JUNCTION = { x: 284.35, z: -334.2 };

  function localToWorld(s, d) {
    return {
      x: ORIGIN.x + s * COS_T + d * SIN_T,
      z: ORIGIN.z - s * SIN_T + d * COS_T
    };
  }
  function worldToLocal(x, z) {
    const dx = x - ORIGIN.x, dz = z - ORIGIN.z;
    return { s: dx * COS_T - dz * SIN_T, d: dx * SIN_T + dz * COS_T };
  }
  const DOCK_HEAD = localToWorld(0, -DOCK_LENGTH); // (191.1, -448.5)
  const GATE_WORLD = localToWorld(GATE_S, YARD_DEPTH);

  // Route from the repaired road junction at (276,-333) to the main gate.
  // The final point before the gate sits 6 m outside the fence along
  // +N_east so vehicles enter perpendicular to the perimeter.
  const GATE_OUT = localToWorld(GATE_S, YARD_DEPTH + 6);
  // Starts on the repaired map-road centreline (x=284.35, z=-334.2) and
  // sweeps west/north through the clear corridor between the existing road
  // props before turning into the gate. It stays well clear of both house
  // properties flanking the junction.
  const ACCESS_ROUTE = [
    { x: JUNCTION.x, z: JUNCTION.z },
    { x: 279.0, z: -337.3 },
    { x: 272.3, z: -343.2 },
    { x: 265.8, z: -350.2 },
    { x: 262.8, z: -357.3 },
    { x: 262.0, z: -364.5 },
    { x: 263.7, z: -371.3 },
    { x: GATE_OUT.x, z: GATE_OUT.z },
    { x: GATE_WORLD.x, z: GATE_WORLD.z }
  ];
  const GAP_ROUTE = [
    { x: 283.4000, z: -341.9262 },
    { x: 284.15, z: -337.0 },
    { x: 284.45, z: -333.0 },
    { x: 284.80, z: -329.4 },
    { x: 285.9316, z: -324.0997 }
  ];

  function distToPolyline(x, z, pts) {
    let best = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const l2 = dx * dx + dz * dz || 1e-6;
      let t = ((x - a.x) * dx + (z - a.z) * dz) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = a.x + dx * t, pz = a.z + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < best) best = d;
    }
    return best;
  }

  // Tree / foliage exclusion zone used both by the factory (options.trees)
  // and by early vegetation passes in details.js / MapEditsRuntime.js.
  function isOilRefineryClearZone(x, z, extra) {
    const m = extra || 0;
    const p = worldToLocal(x, z);
    const s = p.s, d = p.d;
    // Compound lot + 4 m perimeter fence buffer.
    if (s > -SPAN_HALF - 4 - m && s < SPAN_HALF + 4 + m &&
        d > -4 - m && d < YARD_DEPTH + 4 + m) return true;
    // Gate apron / approach throat outside the inland fence.
    if (s > GATE_S - 6 - m && s < GATE_S + 6 + m &&
        d >= YARD_DEPTH && d < YARD_DEPTH + 9 + m) return true;
    // Shortened dock footprint, T-head, dolphins and repositioned tanker.
    if (d < 3 && d > -24 - m && Math.abs(s) < 21 + m) return true;
    // Access spur corridor: road half-width 4 m + 3.5 m shoulder margin.
    if (distToPolyline(x, z, ACCESS_ROUTE) <= 7.5 + m) return true;
    // Repaired gap patch + compact junction throat.
    if (distToPolyline(x, z, GAP_ROUTE) <= 9.5 + m) return true;
    if (Math.hypot(x - JUNCTION.x, z - JUNCTION.z) <= 10 + m) return true;
    return false;
  }

  const SITE = (CC.OilRefinerySite = {
    A: { x: 222, z: -406 },
    B: { x: 241, z: -432 },
    midpoint: { x: ORIGIN.x, z: ORIGIN.z },
    normalWest: { x: -N_X, z: -N_Z },
    normalEast: { x: N_X, z: N_Z },
    tangent: { x: T_X, z: T_Z },
    dockHead: { x: DOCK_HEAD.x, z: DOCK_HEAD.z },
    dockLength: DOCK_LENGTH,
    junction: { x: JUNCTION.x, z: JUNCTION.z },
    gate: { x: GATE_WORLD.x, z: GATE_WORLD.z },
    yardDepth: YARD_DEPTH,
    theta: THETA,
    localToWorld: localToWorld,
    worldToLocal: worldToLocal,
    accessRoute: ACCESS_ROUTE,
    gapRoute: GAP_ROUTE,
    isClearZone: isOilRefineryClearZone
  });
  CC.isOilRefineryClearZone = isOilRefineryClearZone;

  /* ------------------------------------------------------------------ */
  /* Deterministic textures                                              */
  /* ------------------------------------------------------------------ */
  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const BAYER4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5]
  ];
  function ditherPixel(v, x, y) {
    const b = (BAYER4[y & 3][x & 3] + 0.5) / 16 - 0.5;
    return Math.max(0, Math.min(1, v + b * 0.055));
  }
  function ditherImage(ctx, w, h) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        const b = (BAYER4[y & 3][x & 3] + 0.5) / 16 - 0.5;
        const off = b * 14;
        d[p] = Math.max(0, Math.min(255, d[p] + off));
        d[p + 1] = Math.max(0, Math.min(255, d[p + 1] + off));
        d[p + 2] = Math.max(0, Math.min(255, d[p + 2] + off));
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  function canvasTexture(w, h, draw, opts) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = (opts && opts.clamp) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = (opts && opts.clamp) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
  function cloneTex(tex, rx, ry) {
    const t = tex.clone();
    t.repeat.set(rx == null ? 1 : rx, ry == null ? 1 : ry);
    t.needsUpdate = true;
    return t;
  }

  function makeRefineryTextures() {
    const T = {};

    // Speckled gray/brown crushed gravel with Bayer dithering.
    T.gravel = canvasTexture(128, 128, function (g, w, h) {
      const rnd = mulberry(9012);
      g.fillStyle = '#817b70'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        const x = rnd() * w, y = rnd() * h, r = 4 + rnd() * 16;
        g.fillStyle = rnd() < 0.5 ? 'rgba(62,58,52,0.22)' : 'rgba(164,155,138,0.18)';
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
      for (let i = 0; i < 4200; i++) {
        const v = 78 + Math.floor(rnd() * 92);
        const warm = Math.floor(rnd() * 20);
        g.fillStyle = 'rgb(' + (v + warm) + ',' + (v + Math.floor(warm * 0.6)) + ',' + (v - 6) + ')';
        const sz = rnd() < 0.22 ? 3 : (rnd() < 0.5 ? 2 : 1);
        g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), sz, sz);
      }
      for (let i = 0; i < 7; i++) {
        const x = rnd() * w, y = rnd() * h, r = 8 + rnd() * 22;
        const gr = g.createRadialGradient(x, y, 1, x, y, r);
        gr.addColorStop(0, 'rgba(30,27,23,0.35)');
        gr.addColorStop(1, 'rgba(30,27,23,0)');
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
    // Second gravel texture with stronger oil stains for the yard surface.
    T.gravelYard = canvasTexture(128, 128, function (g, w, h) {
      const rnd = mulberry(9013);
      g.fillStyle = '#7c766b'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 4400; i++) {
        const v = 70 + Math.floor(rnd() * 96);
        const warm = Math.floor(rnd() * 18);
        g.fillStyle = 'rgb(' + (v + warm) + ',' + (v + Math.floor(warm * 0.6)) + ',' + (v - 5) + ')';
        g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), rnd() < 0.25 ? 3 : 2, rnd() < 0.25 ? 3 : 2);
      }
      // Oil stain patches / tire wear.
      for (let i = 0; i < 6; i++) {
        const x = rnd() * w, y = rnd() * h, r = 10 + rnd() * 20;
        const gr = g.createRadialGradient(x, y, 1, x, y, r);
        gr.addColorStop(0, 'rgba(24,22,20,0.45)');
        gr.addColorStop(0.7, 'rgba(30,28,24,0.20)');
        gr.addColorStop(1, 'rgba(30,28,24,0)');
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      ditherImage(g, w, h);
    });
    // Asphalt surface matching the town roads, with optional painted lines.
    function asphaltCanvas(withLines) {
      return canvasTexture(128, 128, function (g, w, h) {
        const rnd = mulberry(withLines ? 7731 : 7732);
        g.fillStyle = '#565a5e'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 18; i++) {
          const pw = 16 + rnd() * 52, ph = 14 + rnd() * 44;
          const v = 74 + Math.floor(rnd() * 34);
          g.fillStyle = 'rgba(' + v + ',' + (v + 3) + ',' + (v + 6) + ',0.36)';
          g.fillRect(rnd() * (w - pw), rnd() * (h - ph), pw, ph);
        }
        g.fillStyle = 'rgba(48,52,55,0.30)';
        g.fillRect(w * 0.20, 0, w * 0.13, h);
        g.fillRect(w * 0.67, 0, w * 0.13, h);
        for (let i = 0; i < 2400; i++) {
          const v = 56 + Math.floor(rnd() * 108);
          g.fillStyle = 'rgba(' + v + ',' + (v + 2) + ',' + (v + 4) + ',0.5)';
          const sz = rnd() < 0.16 ? 2 : 1;
          g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), sz, sz);
        }
        g.strokeStyle = 'rgba(30,33,36,0.65)'; g.lineWidth = 1.4; g.lineCap = 'round';
        for (let i = 0; i < 14; i++) {
          let x = rnd() * w, y = rnd() * h;
          g.beginPath(); g.moveTo(x, y);
          for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 24; y += (rnd() - 0.5) * 24; g.lineTo(x, y); }
          g.stroke();
        }
        if (withLines) {
          // White edge lines and dashed yellow center line along V.
          g.fillStyle = '#d7d7cd';
          g.fillRect(6, 0, 3, h);
          g.fillRect(w - 9, 0, 3, h);
          g.fillStyle = 'rgba(40,42,44,0.45)';
          for (let y = 10; y < h; y += 28) { g.fillRect(6, y, 3, 6); g.fillRect(w - 9, y + 11, 3, 5); }
          g.fillStyle = '#cdb355';
          g.fillRect(w * 0.5 - 2, 4, 4, 50);
          g.fillRect(w * 0.5 - 2, 74, 4, 48);
          g.fillStyle = 'rgba(240,226,160,0.35)';
          g.fillRect(w * 0.5 - 1, 5, 1, 48);
          g.fillRect(w * 0.5 - 1, 75, 1, 46);
          g.fillStyle = 'rgba(86,90,94,0.35)';
          for (let i = 0; i < 90; i++) g.fillRect(rnd() * w, rnd() * h, 1, 2);
        }
      });
    }
    T.asphaltLines = asphaltCanvas(true);
    T.asphaltPlain = asphaltCanvas(false);

    // Diamond chain-link mesh (alpha cutout, double sided).
    T.chainLink = canvasTexture(64, 64, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(190,198,202,0.95)';
      g.lineWidth = 1.4;
      for (let k = -h; k < w + h; k += 8) {
        g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.stroke();
        g.beginPath(); g.moveTo(k + h, 0); g.lineTo(k, h); g.stroke();
      }
      g.strokeStyle = 'rgba(230,235,238,0.45)';
      g.lineWidth = 0.7;
      for (let k = -h; k < w + h; k += 16) {
        g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.stroke();
      }
    });

    // Corrugated sheet steel with rust runs.
    T.corrugated = canvasTexture(128, 128, function (g, w, h) {
      const rnd = mulberry(4421);
      for (let x = 0; x < w; x++) {
        const ridge = Math.sin((x / w) * Math.PI * 2 * 16);
        const v = 116 + Math.round(ridge * 22) + Math.round((rnd() - 0.5) * 8);
        g.fillStyle = 'rgb(' + v + ',' + (v + 2) + ',' + (v + 3) + ')';
        g.fillRect(x, 0, 1, h);
      }
      for (let i = 0; i < 22; i++) {
        const x = rnd() * w, len = 14 + rnd() * 70, y = rnd() * (h - len);
        g.fillStyle = 'rgba(' + (120 + Math.floor(rnd() * 50)) + ',' + (58 + Math.floor(rnd() * 24)) + ',26,' + (0.25 + rnd() * 0.35).toFixed(2) + ')';
        g.fillRect(x, y, 2 + rnd() * 3, len);
      }
      for (let i = 0; i < 12; i++) {
        g.fillStyle = 'rgba(60,42,28,0.35)';
        g.fillRect(rnd() * w, rnd() * h, 4 + rnd() * 12, 3 + rnd() * 8);
      }
      ditherImage(g, w, h);
    });

    // Weathered white/light-gray tank steel with seams and rust streaks.
    T.tank = canvasTexture(128, 128, function (g, w, h) {
      const rnd = mulberry(7281);
      g.fillStyle = '#d6d8d4'; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 22) {
        g.fillStyle = 'rgba(90,92,90,0.30)'; g.fillRect(x, 0, 1, h);
        g.fillStyle = 'rgba(245,245,240,0.28)'; g.fillRect(x + 1, 0, 1, h);
      }
      for (let y = 18; y < h; y += 30) {
        g.fillStyle = 'rgba(105,108,106,0.32)'; g.fillRect(0, y, w, 1);
      }
      // Rust drips from seams and heavy weathering near the base.
      for (let i = 0; i < 28; i++) {
        const x = 8 + Math.floor(rnd() * (w - 12));
        const y = 6 + rnd() * 70;
        const len = 10 + rnd() * 54;
        g.fillStyle = 'rgba(' + (118 + Math.floor(rnd() * 42)) + ',' + (56 + Math.floor(rnd() * 22)) + ',24,' + (0.22 + rnd() * 0.38).toFixed(2) + ')';
        g.fillRect(x, y, 2 + Math.floor(rnd() * 3), len);
      }
      const grad = g.createLinearGradient(0, h * 0.72, 0, h);
      grad.addColorStop(0, 'rgba(110,66,32,0)');
      grad.addColorStop(1, 'rgba(98,58,28,0.48)');
      g.fillStyle = grad; g.fillRect(0, h * 0.7, w, h * 0.3);
      for (let i = 0; i < 18; i++) {
        g.fillStyle = 'rgba(70,45,26,' + (0.18 + rnd() * 0.28).toFixed(2) + ')';
        g.fillRect(rnd() * w, h * 0.72 + rnd() * h * 0.26, 3 + rnd() * 7, 2 + rnd() * 5);
      }
      ditherImage(g, w, h);
    });

    // Weathered creosote timber planks.
    T.wood = canvasTexture(64, 64, function (g, w, h) {
      const rnd = mulberry(815);
      g.fillStyle = '#66513a'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        const v = 74 + Math.floor(rnd() * 34);
        g.fillStyle = 'rgb(' + (v + 24) + ',' + (v + 4) + ',' + (v - 18) + ')';
        g.fillRect(0, y + 1, w, 6);
        g.fillStyle = 'rgba(22,18,14,0.65)'; g.fillRect(0, y, w, 1);
        for (let i = 0; i < 8; i++) {
          g.fillStyle = 'rgba(40,29,19,0.35)';
          g.fillRect(rnd() * w, y + 1 + rnd() * 5, 5 + rnd() * 18, 1);
        }
      }
      ditherImage(g, w, h);
    });

    // Yellow/black hazard stripes.
    T.hazard = canvasTexture(64, 64, function (g, w, h) {
      g.fillStyle = '#e0b52c'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1b1c1d';
      for (let k = -h; k < w + h; k += 16) {
        g.beginPath();
        g.moveTo(k, 0); g.lineTo(k + 8, 0); g.lineTo(k + 8 + h, h); g.lineTo(k + h, h);
        g.closePath(); g.fill();
      }
      ditherImage(g, w, h);
    });

    T.concrete = canvasTexture(64, 64, function (g, w, h) {
      const rnd = mulberry(1201);
      g.fillStyle = '#999a92'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) {
        const v = 112 + Math.floor(rnd() * 58);
        g.fillStyle = 'rgb(' + v + ',' + v + ',' + (v - 7) + ')';
        g.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1 + Math.floor(rnd() * 2), 1 + Math.floor(rnd() * 2));
      }
      g.strokeStyle = 'rgba(52,54,52,0.45)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, 20); g.lineTo(w, 22); g.stroke();
      g.beginPath(); g.moveTo(30, 0); g.lineTo(33, h); g.stroke();
      ditherImage(g, w, h);
    });

    T.grate = canvasTexture(64, 64, function (g, w, h) {
      g.fillStyle = '#4c5054'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        g.fillStyle = '#2b2f32'; g.fillRect(0, y, w, 3);
        g.fillStyle = '#71787c'; g.fillRect(0, y + 3, w, 1);
      }
      for (let x = 0; x < w; x += 8) {
        g.fillStyle = 'rgba(118,124,128,0.55)'; g.fillRect(x, 0, 2, h);
      }
    });

    // DANGER - FLAMMABLE / NO SMOKING sign.
    T.sign = canvasTexture(128, 128, function (g, w, h) {
      g.fillStyle = '#e7b72a'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#141516';
      g.fillRect(0, 0, w, 7); g.fillRect(0, h - 7, w, 7);
      g.fillRect(0, 0, 7, h); g.fillRect(w - 7, 0, 7, h);
      g.fillStyle = '#a22a22'; g.fillRect(10, 12, w - 20, 32);
      g.fillStyle = '#fff7dc'; g.font = 'bold 25px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('DANGER', w / 2, 28);
      g.fillStyle = '#17181a'; g.font = 'bold 18px monospace';
      g.fillText('FLAMMABLE', w / 2, 66);
      g.fillStyle = '#a22a22'; g.font = 'bold 16px monospace';
      g.fillText('NO SMOKING', w / 2, 96);
      g.fillStyle = '#17181a';
      g.fillRect(16, 110, w - 32, 2);
      ditherImage(g, w, h);
    }, { clamp: true });

    // Oil stain / ground blotch.
    T.stain = canvasTexture(64, 64, function (g, w, h) {
      const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
      gr.addColorStop(0, 'rgba(20,18,16,0.75)');
      gr.addColorStop(0.6, 'rgba(26,24,22,0.40)');
      gr.addColorStop(1, 'rgba(26,24,22,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, { clamp: true });

    // Warm sodium light pool / glow.
    T.pool = canvasTexture(64, 64, function (g, w, h) {
      const gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,214,132,0.90)');
      gr.addColorStop(0.45, 'rgba(255,186,92,0.45)');
      gr.addColorStop(1, 'rgba(255,170,70,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, { clamp: true });

    T.warningLabel = canvasTexture(64, 64, function (g, w, h) {
      g.fillStyle = '#b02a22'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f4ead0'; g.fillRect(4, 4, w - 8, h - 8);
      g.fillStyle = '#b02a22'; g.fillRect(8, 8, w - 16, h - 16);
      g.fillStyle = '#f4ead0'; g.fillRect(24, 14, 16, 7); g.fillRect(28, 18, 8, 28); g.fillRect(20, 44, 24, 6);
    }, { clamp: true });

    return T;
  }

  /* ------------------------------------------------------------------ */
  /* Factory                                                             */
  /* ------------------------------------------------------------------ */
  function createOilRefineryScene(options) {
    options = options || {};
    const getH = typeof options.getTerrainHeight === 'function'
      ? options.getTerrainHeight
      : (CC.heightAt ? (x, z) => CC.heightAt(x, z) : () => 0);
    const worldObstacles = options.worldObstacles || (CC.World && CC.World.obstacles) || null;
    const pavedRects = options.pavedRects || (CC._pavedRects = CC._pavedRects || []);
    const rng = mulberry(options.seed || 0x0FEF1E);

    const root = new THREE.Group();
    root.name = 'OilRefinery';
    const frame = new THREE.Group();
    frame.name = 'OilRefinery_Frame';
    frame.position.set(ORIGIN.x, 0, ORIGIN.z);
    frame.rotation.y = THETA;
    root.add(frame);
    // Shortened dock sub-frame: retains all original section widths/heights
    // and compresses only the seaward d-axis to 25% around shoreline d = 0.
    const dockFrame = new THREE.Group();
    dockFrame.name = 'OilRefinery_DockFrame';
    dockFrame.scale.set(1, 1, DOCK_K);
    frame.add(dockFrame);
    const roadGroup = new THREE.Group();
    roadGroup.name = 'OilRefinery_Roads';
    root.add(roadGroup);

    // ---- PSX material polish ----
    const psxUniforms = {
      uPSXSnap: { value: options.psxSnap === false ? 0 : 1 },
      uPSXRes: { value: new THREE.Vector2(320, 240) },
      uPSXQuant: { value: options.psxQuantize === false ? 0 : 1 }
    };
    function applyPSX(mat) {
      if (options.psxStyle === false) return mat;
      mat.onBeforeCompile = function (shader) {
        shader.uniforms.uPSXSnap = psxUniforms.uPSXSnap;
        shader.uniforms.uPSXRes = psxUniforms.uPSXRes;
        shader.uniforms.uPSXQuant = psxUniforms.uPSXQuant;
        shader.vertexShader = 'uniform float uPSXSnap;\nuniform vec2 uPSXRes;\n' + shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n' +
          'if (uPSXSnap > 0.5 && gl_Position.w > 0.02) {\n' +
          '  vec2 psxN = gl_Position.xy / gl_Position.w;\n' +
          '  psxN = floor(psxN * uPSXRes + 0.5) / uPSXRes;\n' +
          '  gl_Position.xy = psxN * gl_Position.w;\n' +
          '}'
        );
        shader.fragmentShader = 'uniform float uPSXQuant;\n' +
          'float psxBay2(vec2 a){ a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }\n' +
          'float psxBay4(vec2 a){ return psxBay2(0.5 * a) * 0.25 + psxBay2(a); }\n' +
          shader.fragmentShader.replace(
            '#include <dithering_fragment>',
            '#include <dithering_fragment>\n' +
            'if (uPSXQuant > 0.5) {\n' +
            '  float psxB = psxBay4(gl_FragCoord.xy);\n' +
            '  gl_FragColor.rgb = floor(clamp(gl_FragColor.rgb, 0.0, 1.0) * 31.0 + psxB) / 31.0;\n' +
            '}'
          );
      };
      mat.customProgramCacheKey = function () { return 'psx-refinery'; };
      return mat;
    }
    function mat(color, map, opt) {
      opt = opt || {};
      const m = new THREE.MeshLambertMaterial({
        color: color == null ? 0xffffff : color,
        map: map || null,
        flatShading: opt.flat !== false,
        transparent: !!opt.transparent,
        opacity: opt.opacity == null ? 1 : opt.opacity,
        alphaTest: opt.alphaTest || 0,
        side: opt.side || THREE.FrontSide,
        depthWrite: opt.depthWrite == null ? true : opt.depthWrite,
        emissive: opt.emissive == null ? 0x000000 : opt.emissive,
        emissiveIntensity: opt.emissiveIntensity == null ? 1 : opt.emissiveIntensity,
        blending: opt.additive ? THREE.AdditiveBlending : THREE.NormalBlending
      });
      if (opt.psx !== false) applyPSX(m);
      return m;
    }
    function basic(color, opt) {
      opt = opt || {};
      const m = new THREE.MeshBasicMaterial({
        color: color,
        transparent: !!opt.transparent,
        opacity: opt.opacity == null ? 1 : opt.opacity,
        alphaTest: opt.alphaTest || 0,
        side: opt.side || THREE.FrontSide,
        depthWrite: opt.depthWrite == null ? true : opt.depthWrite,
        blending: opt.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        fog: opt.fog !== false
      });
      return m;
    }

    const T = makeRefineryTextures();
    const gravelYardTex = cloneTex(T.gravelYard, 11, 17);
    const concreteMat = mat(0xffffff, T.concrete);
    const concreteDark = mat(0x777870, T.concrete);
    const gravelYardMat = mat(0xffffff, gravelYardTex, { flat: false });
    const gravelSkirtMat = mat(0x8a8275, T.gravel);
    const woodMat = mat(0xffffff, T.wood);
    const woodDark = mat(0x5c4632, T.wood);
    const steelMat = mat(0x70777b);
    const steelDark = mat(0x3d4245);
    const steelLight = mat(0xaeb5b8);
    const galvanized = mat(0x9aa3a8);
    const rustMat = mat(0x8a4d30);
    const rustDark = mat(0x5e3524);
    const whitePaint = mat(0xe2e2db);
    const blackMat = mat(0x1b1d1f);
    const redPaint = mat(0x9f2f26);
    const redRust = mat(0x7e3427);
    const hullRedMat = mat(0xa63f30, null, { side: THREE.DoubleSide });
    const hullBlackMat = mat(0x1b1d1f, null, { side: THREE.DoubleSide });
    const yellowMat = mat(0xd7ac2d);
    const orangeMat = mat(0xd96c28);
    const corrugatedMat = mat(0xffffff, T.corrugated);
    const corrugatedDark = mat(0xb2b8ba, T.corrugated);
    const tankMatA = mat(0xffffff, T.tank);
    const tankMatB = mat(0xcdd0cc, T.tank);
    const hazardMat = mat(0xffffff, T.hazard);
    const chainLinkMat = mat(0xdfe6e8, T.chainLink, { transparent: true, alphaTest: 0.42, side: THREE.DoubleSide, flat: false });
    const grateMat = mat(0xffffff, T.grate, { side: THREE.DoubleSide });
    const glassGlow = basic(0xffdf96);
    const glassDark = mat(0x1d3644, null, { emissive: 0x243c45, emissiveIntensity: 0.45 });
    const signMat = basic(0xffffff, { side: THREE.DoubleSide, fog: true });
    signMat.map = T.sign;
    const pipeMats = {
      silver: mat(0xb9c2c6),
      red: mat(0x9a4333),
      yellow: mat(0xc5a032),
      dark: mat(0x464c4f),
      blue: mat(0x3b6784)
    };
    const flangeMat = mat(0x4a5053);
    const valveMat = mat(0xb12b26);
    const pilingWood = mat(0x5d4934, T.wood);
    const pilingSteel = mat(0x6b5c50, T.corrugated);
    const fenderMat = mat(0x191a1b);
    const hoseMat = mat(0x17191b);
    const hawserMat = mat(0x3e4144);
    const asphaltLinesMat = mat(0xffffff, T.asphaltLines, { flat: false });
    const asphaltPlainMat = mat(0xffffff, T.asphaltPlain, { flat: false });
    const shoulderMat = mat(0x6f6c66, T.gravel);
    const roadGravelMat = mat(0xffffff, cloneTex(T.gravel, 2, 8), { flat: false });
    const signBoardMat = mat(0xffffff, T.sign, { side: THREE.DoubleSide, flat: false });

    // Concrete / steel geometry helpers.
    const geoCache = new Map();
    function boxGeo(w, h, d) {
      const k = 'b|' + w + '|' + h + '|' + d;
      let g = geoCache.get(k);
      if (!g) { g = new THREE.BoxGeometry(w, h, d); geoCache.set(k, g); }
      return g;
    }
    function cylGeo(rt, rb, h, seg) {
      const k = 'c|' + rt + '|' + rb + '|' + h + '|' + seg;
      let g = geoCache.get(k);
      if (!g) { g = new THREE.CylinderGeometry(rt, rb, h, seg); geoCache.set(k, g); }
      return g;
    }
    function addBox(parent, material, w, h, d, x, y, z, rx, ry, rz) {
      const m = new THREE.Mesh(boxGeo(w, h, d), material);
      m.position.set(x || 0, y || 0, z || 0);
      if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }
    function addCyl(parent, material, rt, rb, h, seg, x, y, z, rx, ry, rz) {
      const m = new THREE.Mesh(cylGeo(rt, rb, h, seg), material);
      m.position.set(x || 0, y || 0, z || 0);
      if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }
    function addPlane(parent, material, w, h, x, y, z, rx, ry, rz) {
      const g = new THREE.PlaneGeometry(w, h);
      const m = new THREE.Mesh(g, material);
      m.position.set(x || 0, y || 0, z || 0);
      if (rx != null || ry != null || rz != null) m.rotation.set(rx || 0, ry || 0, rz || 0);
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }
    const dummy = new THREE.Object3D();
    function makeInstanced(parent, geo, material, items, place) {
      if (!items || !items.length) return null;
      const mesh = new THREE.InstancedMesh(geo, material, items.length);
      for (let i = 0; i < items.length; i++) {
        dummy.position.set(0, 0, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.quaternion.identity();
        dummy.scale.set(1, 1, 1);
        if (place) place(dummy, items[i], i);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        if (items[i] && items[i].color != null) mesh.setColorAt(i, items[i].color);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.frustumCulled = false;
      parent.add(mesh);
      return mesh;
    }

    // Collider + terrain/paving registration helpers.
    const colliders = [];
    const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
    function addCollider(name, type, s, y, d, sx, sy, sz, opt) {
      opt = opt || {};
      const wc = localToWorld(s, d);
      const localYaw = opt.yaw || 0;
      const yaw = THETA + localYaw;
      const c = Math.cos(yaw), sn = Math.sin(yaw);
      const ax = { x: c, z: -sn }, az = { x: sn, z: c };
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let ix = -1; ix <= 1; ix += 2) {
        for (let iz = -1; iz <= 1; iz += 2) {
          const px = wc.x + ax.x * hx * ix + az.x * hz * iz;
          const pz = wc.z + ax.z * hx * ix + az.z * hz * iz;
          if (px < minX) minX = px; if (px > maxX) maxX = px;
          if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz;
        }
      }
      const box = new THREE.Box3(
        new THREE.Vector3(minX, y - hy, minZ),
        new THREE.Vector3(maxX, y + hy, maxZ)
      );
      const col = {
        id: colliders.length, name: name, type: type,
        center: { x: wc.x, y: y, z: wc.z },
        halfExtents: { x: hx, y: hy, z: hz },
        size: { x: sx, y: sy, z: sz },
        yaw: yaw,
        axes: { x: ax, z: az },
        box3: box
      };
      colliders.push(col);
      if (opt.obstacle && worldObstacles) {
        // Represent the footprint with 1..N circle obstacles for game collisions.
        const alongX = hx >= hz;
        const longH = alongX ? hx : hz;
        const rad = opt.obstacleRadius != null ? opt.obstacleRadius : Math.max(0.45, Math.min(hx, hz) + 0.15);
        const step = Math.max(0.7, rad * 1.4);
        const n = Math.max(1, Math.ceil((longH * 2 - rad) / step));
        for (let i = 0; i < n; i++) {
          const t = n === 1 ? 0 : (-longH + rad + (i / (n - 1)) * (longH * 2 - rad * 2));
          const ox = alongX ? ax.x * t : az.x * t;
          const oz = alongX ? ax.z * t : az.z * t;
          worldObstacles.push({ x: wc.x + ox, z: wc.z + oz, r: rad, y: y, type: 'refinery' });
        }
      }
      return col;
    }
    function gameObstacle(x, z, radius, y, type) {
      if (!worldObstacles) return;
      worldObstacles.push({ x: x, z: z, r: radius, y: y, type: type || 'refinery' });
    }
    function addPavedRect(x0, z0, x1, z1) {
      pavedRects.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1) });
    }
    const _customTerrainFn = typeof options.getTerrainHeight === 'function';
    function worldBaseHeight(x, z) {
      if (_customTerrainFn) return getH(x, z);
      let h = CC.heightAt ? CC.heightAt(x, z) : 0;
      if (CC.meshGroundHeightAt) {
        const mg = CC.meshGroundHeightAt(x, z);
        if (mg != null) h = mg;
      }
      if (CC.bridgeLiftAt) h += CC.bridgeLiftAt(x, z, h);
      return h;
    }

    // Sample terrain to find the level gravel pad elevation (no terrain poke).
    let maxTerrain = 0.5;
    for (let dd = 0; dd <= YARD_DEPTH; dd += 2.5) {
      for (let ss = -SPAN_HALF; ss <= SPAN_HALF; ss += 2.5) {
        const w = localToWorld(ss, dd);
        const h = getH(w.x, w.z);
        if (h > maxTerrain) maxTerrain = h;
      }
    }
    const PAD_Y = Math.max(2.75, maxTerrain + 0.15);
    const DECK_Y = 1.9;
    const yardDepth = YARD_DEPTH;

    // ---- Obstacle validation & access route adaptation ----
    const rawObstacles = Array.isArray(options.existingObstacles) ? options.existingObstacles : [];
    function normalizePoly(raw) {
      const src = Array.isArray(raw) ? raw : (raw.points || raw.polygon || raw.vertices || null);
      if (!Array.isArray(src) || src.length < 3) return null;
      const pts = [];
      for (let i = 0; i < src.length; i++) {
        const p = src[i];
        if (!p) continue;
        const px = Array.isArray(p) ? p[0] : p.x;
        const pz = Array.isArray(p) ? p[1] : (p.z != null ? p.z : p.y);
        if (isFinite(px) && isFinite(pz)) pts.push({ x: Number(px), z: Number(pz) });
      }
      if (pts.length < 3) return null;
      return { kind: 'poly', points: pts, name: raw.name || raw.type || 'polygon' };
    }
    const obstacles = rawObstacles.map(function (o) {
      if (!o) return null;
      if (Array.isArray(o)) return normalizePoly(o);
      if (o.points || o.polygon || o.vertices) return normalizePoly(o);
      if (o.kind === 'circle' || (o.r != null && o.w == null && o.l == null)) {
        return { kind: 'circle', x: Number(o.x) || 0, z: Number(o.z) || 0, r: Math.max(0.2, Number(o.r) || 1), name: o.name || o.type || '' };
      }
      if (o.kind === 'rect' || (o.w != null && o.l != null)) {
        return { kind: 'rect', x: Number(o.x) || 0, z: Number(o.z) || 0, w: Number(o.w) || 1, l: Number(o.l) || 1, rot: Number(o.rot) || 0, name: o.name || o.type || '' };
      }
      if (o.minX != null && o.maxX != null && o.minZ != null && o.maxZ != null) {
        return { kind: 'rect', x: (o.minX + o.maxX) * 0.5, z: (o.minZ + o.maxZ) * 0.5, w: o.maxX - o.minX, l: o.maxZ - o.minZ, rot: 0, name: o.name || o.type || '' };
      }
      if (o.min && o.max) {
        return { kind: 'rect', x: (o.min.x + o.max.x) * 0.5, z: (o.min.z + o.max.z) * 0.5, w: o.max.x - o.min.x, l: o.max.z - o.min.z, rot: 0, name: o.name || o.type || '' };
      }
      if (o.x != null && o.z != null) {
        return { kind: 'circle', x: Number(o.x) || 0, z: Number(o.z) || 0, r: Math.max(0.2, Number(o.r) || 1), name: o.name || o.type || '' };
      }
      return null;
    }).filter(Boolean);

    function obstacleHitCircle(ob, x, z, radius) {
      if (ob.kind === 'circle') return Math.hypot(x - ob.x, z - ob.z) < radius + ob.r;
      if (ob.kind === 'rect') {
        const dx = x - ob.x, dz = z - ob.z;
        const c = Math.cos(ob.rot), s = Math.sin(ob.rot);
        const lx = dx * c - dz * s, lz = dx * s + dz * c;
        const qx = Math.max(Math.abs(lx) - ob.w * 0.5, 0);
        const qz = Math.max(Math.abs(lz) - ob.l * 0.5, 0);
        return Math.hypot(qx, qz) < radius;
      }
      if (ob.kind === 'poly') {
        const pts = ob.points;
        let inside = false;
        let best = Infinity;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const a = pts[i], b = pts[j];
          // Point-in-polygon ray cast.
          if (((a.z > z) !== (b.z > z)) &&
              (x < (b.x - a.x) * (z - a.z) / ((b.z - a.z) || 1e-9) + a.x)) inside = !inside;
          // Distance to edge segment.
          const dx = b.x - a.x, dz = b.z - a.z;
          const l2 = dx * dx + dz * dz || 1e-9;
          let t = ((x - a.x) * dx + (z - a.z) * dz) / l2;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
          if (d < best) best = d;
        }
        return inside || best < radius;
      }
      return false;
    }
    function pointInLocalRect(s, d, s0, s1, d0, d1, pad) {
      return s > s0 - pad && s < s1 + pad && d > d0 - pad && d < d1 + pad;
    }
    function footprintBlocked(depth) {
      for (let i = 0; i < obstacles.length; i++) {
        const ob = obstacles[i];
        const samples = 12;
        // Sample perimeter + interior points.
        const pts = [];
        for (let a = 0; a <= samples; a++) {
          for (let b = 0; b <= samples; b++) {
            const s = -SPAN_HALF + (2 * SPAN_HALF) * a / samples;
            const d = depth * b / samples;
            const w = localToWorld(s, d);
            if (obstacleHitCircle(ob, w.x, w.z, 1.1)) return true;
          }
        }
      }
      return false;
    }
    let adaptedDepth = yardDepth;
    for (const cand of [50, 48, 46, 44, 42]) {
      if (!footprintBlocked(cand)) { adaptedDepth = cand; break; }
      adaptedDepth = cand;
    }
    // Keep the dock/bulkhead footprint fixed; only report/adjust inland depth
    // when a blocking map structure is inside the candidate yard.
    const actualDepth = adaptedDepth;

    function sampleRoutePolyline(ctrl, step) {
      const out = [];
      if (ctrl.length < 2) return out;
      // Catmull-Rom through the control points (duplicated endpoints).
      for (let i = 0; i < ctrl.length - 1; i++) {
        const p0 = ctrl[Math.max(0, i - 1)];
        const p1 = ctrl[i], p2 = ctrl[i + 1];
        const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
        const segLen = Math.hypot(p2.x - p1.x, p2.z - p1.z);
        const n = Math.max(2, Math.ceil(segLen / (step || 1.5)));
        for (let k = 0; k < n; k++) {
          const t = k / n, t2 = t * t, t3 = t2 * t;
          out.push({
            x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
            z: 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3)
          });
        }
      }
      out.push({ x: ctrl[ctrl.length - 1].x, z: ctrl[ctrl.length - 1].z });
      return out;
    }
    function routeBlocked(ctrl, clearance) {
      const samples = sampleRoutePolyline(ctrl, 2.0);
      for (let i = 0; i < samples.length; i++) {
        for (let j = 0; j < obstacles.length; j++) {
          if (obstacleHitCircle(obstacles[j], samples[i].x, samples[i].z, clearance)) return true;
        }
      }
      return false;
    }
    function pickAccessRoute() {
      const baseClearance = 5.9; // 4 m half-road + 1.9 m shoulder/clearance
      if (!routeBlocked(ACCESS_ROUTE, baseClearance)) return ACCESS_ROUTE.slice();
      // Try lateral offsets on the intermediate control points to route around
      // existing map structures while keeping the fixed junction and gate ends.
      const offsets = [
        [-2.5, 0], [2.5, 0], [-4.5, 0], [4.5, 0], [-3, 2], [3, -2],
        [-6, 0], [6, 0], [-8, 0], [8, 0], [-10, 0], [10, 0],
        [-12, 0], [12, 0], [-9, 3], [9, -3], [-6, 4], [6, -4]
      ];
      for (let oi = 0; oi < offsets.length; oi++) {
        const ox = offsets[oi][0], oz = offsets[oi][1];
        const cand = ACCESS_ROUTE.map(function (p, idx) {
          if (idx === 0 || idx >= ACCESS_ROUTE.length - 2) return p;
          const w = p.x + ox, z = p.z + oz;
          return { x: w, z: z };
        });
        if (!routeBlocked(cand, baseClearance)) return cand;
      }
      return ACCESS_ROUTE.slice();
    }
    const chosenRoute = pickAccessRoute();
    const routeSamples = sampleRoutePolyline(chosenRoute, 1.4);

    // Tree clearing (options.trees).
    const clearedTreeIds = [];
    const treeList = Array.isArray(options.trees) ? options.trees : [];
    for (let i = 0; i < treeList.length; i++) {
      const t = treeList[i];
      if (!t) continue;
      const tx = t.x != null ? t.x : (t.position ? t.position.x : (t.object3D && t.object3D.position ? t.object3D.position.x : NaN));
      const tz = t.z != null ? t.z : (t.position ? t.position.z : (t.object3D && t.object3D.position ? t.object3D.position.z : NaN));
      if (!isFinite(tx) || !isFinite(tz)) continue;
      if (!isOilRefineryClearZone(tx, tz, 0)) continue;
      const id = t.id != null ? t.id : ('tree-' + i);
      clearedTreeIds.push(id);
      if (typeof t.hide === 'function') t.hide();
      else if (typeof t.remove === 'function') t.remove();
      else if (t.object3D) t.object3D.visible = false;
      else if (t.visible != null) t.visible = false;
    }

    /* ================================================================ */
    /* ROAD GAP PATCH + ACCESS SPUR (world space)                        */
    /* ================================================================ */
    function ribbonMesh(parent, pts, halfWidth, lift, material, opts) {
      opts = opts || {};
      // Sample terrain heights along the centreline, then smooth them.
      const centerY = pts.map(function (p) { return worldBaseHeight(p.x, p.z); });
      // Extend endpoints heights when blending to a fixed gate pad.
      if (opts.endY != null) {
        const blend = opts.endBlend || 8;
        const total = pts.length;
        for (let i = 0; i < total; i++) {
          const distFromEnd = (total - 1 - i) * (opts.step || 1.5);
          if (distFromEnd < blend) {
            const t = 1 - distFromEnd / blend;
            centerY[i] = centerY[i] * (1 - t) + opts.endY * t;
          }
        }
      }
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 1; i < centerY.length - 1; i++) {
          centerY[i] = (centerY[i - 1] + centerY[i] * 2 + centerY[i + 1]) * 0.25;
        }
      }
      const cols = opts.cols || 3;
      const positions = [], normals = [], uvs = [], indices = [];
      let running = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
        let dx = next.x - prev.x, dz = next.z - prev.z;
        const len = Math.hypot(dx, dz) || 1;
        dx /= len; dz /= len;
        const nx = dz, nz = -dx;
        if (i > 0) running += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
        for (let c = 0; c < cols; c++) {
          const frac = cols === 1 ? 0 : (-1 + 2 * c / (cols - 1));
          const vx = p.x + nx * halfWidth * frac;
          const vz = p.z + nz * halfWidth * frac;
          let y = centerY[i];
          if (opts.conform !== false) {
            const hLat = worldBaseHeight(vx, vz);
            y = Math.max(y, hLat + 0.015);
          }
          positions.push(vx, y + lift, vz);
          normals.push(0, 1, 0);
          uvs.push((frac + 1) * 0.5, running / (opts.vScale || 8));
        }
        if (i < pts.length - 1) {
          const a = i * cols;
          for (let c = 0; c < cols - 1; c++) {
            // Columns run left -> right, rows forward along the path: wind
            // counter-clockwise from above so FrontSide faces up.
            indices.push(a + c, a + cols + c, a + c + 1,
              a + c + 1, a + cols + c, a + cols + c + 1);
          }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, material);
      mesh.receiveShadow = true;
      mesh.userData.centerY = centerY.slice();
      mesh.userData.lift = lift;
      mesh.userData.halfWidth = halfWidth;
      parent.add(mesh);
      return mesh;
    }

    // Gap bridge ribbon matching existing two road ends (overlaps underneath).
    const gapSamples = sampleRoutePolyline(GAP_ROUTE, 1.2);
    ribbonMesh(roadGroup, gapSamples, 8.8, 0.065, shoulderMat, { cols: 3, vScale: 8 });
    ribbonMesh(roadGroup, gapSamples, 7.0, 0.125, asphaltLinesMat, { cols: 5, vScale: 8 });

    // Access road: one continuous plain-asphalt ribbon starting on the
    // repaired map-road centreline so the two surfaces overlap cleanly with
    // no seam or gap. Painted lines are separate meshes that begin only once
    // the spur clears the main road corridor, so no stray white lines cut
    // across the junction.
    const routeStartIdx = (function () {
      for (let i = 0; i < routeSamples.length; i++) {
        const p = routeSamples[i];
        if (distToPolyline(p.x, p.z, gapSamples) > 8.7) return i;
      }
      return 0;
    })();
    const shoulderSamples = routeSamples.slice(Math.max(0, routeStartIdx - 1));
    if (shoulderSamples.length > 1) {
      ribbonMesh(roadGroup, shoulderSamples, 5.4, 0.07, roadGravelMat, { cols: 3, vScale: 6 });
    }
    const spurRibbon = ribbonMesh(roadGroup, routeSamples, 4.0, 0.134, asphaltPlainMat, {
      cols: 5, endY: PAD_Y - 0.13, endBlend: 7.5, step: 1.4, vScale: 8
    });

    // Painted road lines for the access spur (thin raised quads following the
    // terrain-draped ribbon) and local repaint strips restoring the main map
    // road's own centre dash / west edge line across the asphalt throat.
    {
      const paintWhiteMat = new THREE.MeshLambertMaterial({
        color: 0xe3e1d7, side: THREE.DoubleSide, polygonOffset: true,
        polygonOffsetFactor: -3, polygonOffsetUnits: -3
      });
      const paintYellowMat = new THREE.MeshLambertMaterial({
        color: 0xd4ba55, side: THREE.DoubleSide, polygonOffset: true,
        polygonOffsetFactor: -3, polygonOffsetUnits: -3
      });
      function pathFrames(pts) {
        return pts.map(function (p, i) {
          const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
          let dx = next.x - prev.x, dz = next.z - prev.z;
          const l = Math.hypot(dx, dz) || 1;
          dx /= l; dz /= l;
          return { dx: dx, dz: dz, nx: dz, nz: -dx };
        });
      }
      function buildPaintMesh(strips) {
        const pos = [], idx = [], nor = [];
        strips.forEach(function (st) {
          const base = pos.length / 3;
          st.points.forEach(function (p) {
            pos.push(p.x, p.y, p.z);
            nor.push(0, 1, 0);
          });
          for (let i = 0; i + 3 < st.points.length; i += 2) {
            idx.push(base + i, base + i + 1, base + i + 2,
              base + i + 1, base + i + 3, base + i + 2);
          }
        });
        if (!pos.length) return null;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setIndex(idx);
        return g;
      }
      function ribbonStrip(pts, centerY, lift, offset, width, i0, i1, paintLift, skipFn) {
        const frames = pathFrames(pts);
        const verts = [];
        let station = 0;
        const stations = [0];
        for (let i = 1; i < pts.length; i++) {
          station += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
          stations.push(station);
        }
        const out = [];
        for (let i = i0; i <= i1; i++) {
          const p = pts[i], f = frames[i];
          if (skipFn && skipFn(i, stations[i])) continue;
          const aOff = offset + width * 0.5, bOff = offset - width * 0.5;
          const ax = p.x + f.nx * aOff, az = p.z + f.nz * aOff;
          const bx = p.x + f.nx * bOff, bz = p.z + f.nz * bOff;
          let ay = centerY[i];
          let by = centerY[i];
          if (i0 !== 0 || true) {
            ay = Math.max(ay, worldBaseHeight(ax, az) + 0.015);
            by = Math.max(by, worldBaseHeight(bx, bz) + 0.015);
          }
          out.push({ x: ax, y: ay + lift + paintLift, z: az });
          out.push({ x: bx, y: by + lift + paintLift, z: bz });
        }
        // If samples were skipped (dashes), connect only consecutive pairs.
        if (skipFn) {
          // Build separate 2-point strips for each consecutive run of active samples.
          const result = [];
          let runPts = [];
          let lastIdx = -999;
          for (let i = i0; i <= i1; i++) {
            const active = !skipFn(i, stations[i]);
            if (active) {
              const p = pts[i], f = frames[i];
              const aOff = offset + width * 0.5, bOff = offset - width * 0.5;
              const ax = p.x + f.nx * aOff, az = p.z + f.nz * aOff;
              const bx = p.x + f.nx * bOff, bz = p.z + f.nz * bOff;
              const ay = Math.max(centerY[i], worldBaseHeight(ax, az) + 0.015) + lift + paintLift;
              const by = Math.max(centerY[i], worldBaseHeight(bx, bz) + 0.015) + lift + paintLift;
              const pair = [{ x: ax, y: ay, z: az }, { x: bx, y: by, z: bz }];
              if (i === lastIdx + 1 && runPts.length) runPts = runPts.concat(pair);
              else { if (runPts.length > 2) result.push({ points: runPts }); runPts = pair; }
              lastIdx = i;
            } else if (runPts.length > 2) {
              result.push({ points: runPts }); runPts = [];
            }
          }
          if (runPts.length > 2) result.push({ points: runPts });
          return result;
        }
        return out.length >= 4 ? [{ points: out }] : [];
      }

      const spurCY = spurRibbon.userData.centerY;
      const spurLift = spurRibbon.userData.lift;
      const paintStart = Math.min(routeSamples.length - 2, Math.max(1, routeStartIdx));
      const paintEnd = Math.max(paintStart + 1, routeSamples.length - 2);
      // Continuous white edge lines.
      const whiteStrips = [];
      [-3.66, 3.66].forEach(function (off) {
        const s = ribbonStrip(routeSamples, spurCY, spurLift, off, 0.16, paintStart, paintEnd, 0.026, null);
        if (s && s[0]) whiteStrips.push(s[0]);
      });
      // Dashed yellow centre line along the spur (3.1 m dash / 2.2 m gap).
      const yellowStrips = [];
      {
        let station = 0;
        const stations = [0];
        for (let i = 1; i < routeSamples.length; i++) {
          station += Math.hypot(routeSamples[i].x - routeSamples[i - 1].x, routeSamples[i].z - routeSamples[i - 1].z);
          stations.push(station);
        }
        const startStation = stations[paintStart] || 0;
        const dashSkip = function (i, st) {
          const u = (st - startStation) % 5.3;
          return !(u >= 0 && u <= 3.1);
        };
        const ys = ribbonStrip(routeSamples, spurCY, spurLift, 0, 0.34, paintStart, paintEnd, 0.028, dashSkip);
        ys.forEach(function (seg) { yellowStrips.push(seg); });
      }
      const whiteGeo = buildPaintMesh(whiteStrips);
      if (whiteGeo) {
        const whiteMesh = new THREE.Mesh(whiteGeo, paintWhiteMat);
        whiteMesh.name = 'OilRefineryAccessRoadEdgeLines';
        whiteMesh.receiveShadow = true;
        roadGroup.add(whiteMesh);
      }
      const yellowGeo = buildPaintMesh(yellowStrips.length ? yellowStrips : []);
      if (yellowGeo) {
        const yellowMesh = new THREE.Mesh(yellowGeo, paintYellowMat);
        yellowMesh.name = 'OilRefineryAccessRoadCenterLine';
        yellowMesh.receiveShadow = true;
        roadGroup.add(yellowMesh);
      }
      // Repair the main road's lines across the new asphalt throat.
      const gapCY = gapSamples.map(function (p) { return worldBaseHeight(p.x, p.z); });
      const gapWhiteStrips = [];
      const gapWest = ribbonStrip(gapSamples, gapCY, 0.125, -6.78, 0.22, 0, gapSamples.length - 1, 0.031, null);
      if (gapWest && gapWest[0]) gapWhiteStrips.push(gapWest[0]);
      // Restore a yellow centre dash across the throat only.
      const gapYellowStrips = [];
      {
        const stations = [0];
        for (let i = 1; i < gapSamples.length; i++) stations.push(stations[i - 1] + Math.hypot(gapSamples[i].x - gapSamples[i - 1].x, gapSamples[i].z - gapSamples[i - 1].z));
        const dashSkip = function (i, st) {
          const z = gapSamples[i].z;
          if (z < -337.2 || z > -331.4) return true;
          const u = (st % 5.0);
          return !(u >= 0 && u <= 3.1);
        };
        const dash = ribbonStrip(gapSamples, gapCY, 0.125, 0, 0.36, 0, gapSamples.length - 1, 0.032, dashSkip);
        dash.forEach(function (seg) { gapYellowStrips.push(seg); });
      }
      const gapWhiteGeo = buildPaintMesh(gapWhiteStrips);
      if (gapWhiteGeo) {
        const gapWhiteMesh = new THREE.Mesh(gapWhiteGeo, paintWhiteMat);
        gapWhiteMesh.receiveShadow = true;
        roadGroup.add(gapWhiteMesh);
      }
      const gapYellowGeo = buildPaintMesh(gapYellowStrips.length ? gapYellowStrips : []);
      if (gapYellowGeo) {
        const gapYellowMesh = new THREE.Mesh(gapYellowGeo, paintYellowMat);
        gapYellowMesh.receiveShadow = true;
        roadGroup.add(gapYellowMesh);
      }
    }

    // Register paved rectangles for grass masking / tree clearing.
    {
      const corners = [localToWorld(-SPAN_HALF, 0), localToWorld(SPAN_HALF, 0),
        localToWorld(-SPAN_HALF, actualDepth), localToWorld(SPAN_HALF, actualDepth)];
      const xs = corners.map(c => c.x), zs = corners.map(c => c.z);
      addPavedRect(Math.min.apply(null, xs) - 0.6, Math.min.apply(null, zs) - 0.6,
        Math.max.apply(null, xs) + 0.6, Math.max.apply(null, zs) + 0.6);
      for (let i = 0; i < routeSamples.length; i += 3) {
        const p = routeSamples[i];
        addPavedRect(p.x - 5.5, p.z - 5.5, p.x + 5.5, p.z + 5.5);
      }
      addPavedRect(276, -344, 292, -326);
    }

    // Register the gap patch and access spur in CC.roadDefs so the game's
    // road surface / clearance queries recognize the repaired connection.
    if (options.registerRoadDefs !== false && CC && window.CC && Array.isArray(CC.roadDefs)) {
      const gapDef = {
        name: 'Oil Refinery Gap Patch', type: 'paved', width: 14, closed: false,
        noTraffic: true, noNpcCars: true, noParkedCars: true, noPolice: true,
        points: GAP_ROUTE.map(p => [p.x, p.z])
      };
      const spurPts = [];
      for (let i = 0; i < routeSamples.length; i += 4) spurPts.push([routeSamples[i].x, routeSamples[i].z]);
      if (spurPts.length === 0 || spurPts[spurPts.length - 1][0] !== routeSamples[routeSamples.length - 1].x) {
        spurPts.push([routeSamples[routeSamples.length - 1].x, routeSamples[routeSamples.length - 1].z]);
      }
      const spurDef = {
        name: 'Oil Refinery Access Road', type: 'paved', width: 8, closed: false,
        noTraffic: true, noNpcCars: true, noParkedCars: true, noPolice: true,
        points: spurPts
      };
      let gapIdx = CC.roadDefs.findIndex(r => r && r.name === gapDef.name);
      if (gapIdx < 0) { CC.roadDefs.push(gapDef); gapIdx = CC.roadDefs.length - 1; }
      else CC.roadDefs[gapIdx] = gapDef;
      let spurIdx = CC.roadDefs.findIndex(r => r && r.name === spurDef.name);
      if (spurIdx < 0) { CC.roadDefs.push(spurDef); spurIdx = CC.roadDefs.length - 1; }
      else CC.roadDefs[spurIdx] = spurDef;
      if (typeof CC.buildRoadSegments === 'function') CC.buildRoadSegments();
    }

    // Roadside utility poles + reflectors along the access spur.
    {
      const polePts = [0.18, 0.5, 0.82].map(function (f) {
        const idx = Math.min(routeSamples.length - 2, Math.floor(f * (routeSamples.length - 1)));
        const p = routeSamples[idx], q = routeSamples[idx + 1];
        let dx = q.x - p.x, dz = q.z - p.z;
        const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const nx = dz, nz = -dx;
        const side = f < 0.4 ? 1 : -1;
        return { x: p.x + nx * side * 6.2, z: p.z + nz * side * 6.2 };
      });
      let prevTop = null;
      const wirePts = [];
      polePts.forEach(function (p, idx) {
        const h = workHeight(p.x, p.z);
        const base = worldBaseHeight(p.x, p.z);
        if (base < 0.2) return;
        addCyl(roadGroup, steelDark, 0.11, 0.15, 6.4, 6, p.x, base + 3.2, p.z);
        addBox(roadGroup, steelDark, 1.5, 0.11, 0.11, p.x, base + 5.9, p.z, 0, idx * 0.3, 0);
        const top = new THREE.Vector3(p.x, base + 5.8, p.z);
        if (prevTop) wirePts.push(prevTop.clone(), top.clone());
        prevTop = top;
      });
      if (wirePts.length) {
        const g = new THREE.BufferGeometry().setFromPoints(wirePts);
        roadGroup.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x1e2224 })));
      }
      // Reflector posts on alternating shoulders.
      const reflGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.9, 5);
      const reflMat = mat(0xd8c35a, null, { emissive: 0x5b4a12, emissiveIntensity: 0.4 });
      for (let i = 4; i < routeSamples.length - 3; i += 9) {
        const p = routeSamples[i], q = routeSamples[i + 1];
        const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1;
        const side = (i / 9 | 0) % 2 ? 1 : -1;
        const x = p.x + (dz / l) * side * 4.8, z = p.z - (dx / l) * side * 4.8;
        const h = worldBaseHeight(x, z);
        const m = new THREE.Mesh(reflGeo, reflMat);
        m.position.set(x, h + 0.45, z); roadGroup.add(m);
      }
      function workHeight(x, z) { return worldBaseHeight(x, z); }
    }

    /* ================================================================ */
    /* YARD PAD, BULKHEAD, CONTAINMENT                                    */
    /* ================================================================ */
    // Gravel yard slab with concrete retaining skirt.
    const padHalfW = SPAN_HALF;
    const padCenterD = actualDepth * 0.5;
    addBox(frame, concreteMat, padHalfW * 2, PAD_Y + 0.35, actualDepth, 0, (PAD_Y - 0.35) * 0.5 - 0.02, padCenterD);
    // Corrugated steel retaining-wall lagging around the landward sides.
    {
      const corrLongTex = cloneTex(T.concrete, 12, 1.0);
      const corrEndTex = cloneTex(T.concrete, 8, 1.0);
      const panelLong = mat(0xd7d3c5, corrLongTex);
      const panelEnd = mat(0xcfcbbf, corrEndTex);
      const wallBot = -0.35, wallH = PAD_Y + 0.36, wallCy = wallBot + wallH * 0.5;
      addBox(frame, panelLong, 0.14, wallH, actualDepth + 0.12, -padHalfW - 0.07, wallCy, padCenterD);
      addBox(frame, panelLong, 0.14, wallH, actualDepth + 0.12, padHalfW + 0.07, wallCy, padCenterD);
      addBox(frame, panelEnd, padHalfW * 2 + 0.28, wallH, 0.14, 0, wallCy, actualDepth + 0.07);
      const ribs = [];
      for (let d = 1.2; d < actualDepth; d += 4.6) {
        ribs.push({ s: -padHalfW - 0.18, d: d }, { s: padHalfW + 0.18, d: d });
      }
      for (let s = -padHalfW + 2.0; s <= padHalfW - 2.0; s += 4.6) ribs.push({ s: s, d: actualDepth + 0.18 });
      makeInstanced(frame, new THREE.BoxGeometry(0.18, wallH + 0.4, 0.18), steelDark, ribs, function (d, it) {
        d.position.set(it.s, wallCy, it.d);
      });
    }
    const yardTopGeo = new THREE.PlaneGeometry(padHalfW * 2, actualDepth, 1, 1);
    yardTopGeo.rotateX(-Math.PI / 2);
    const yardTop = new THREE.Mesh(yardTopGeo, gravelYardMat);
    yardTop.position.set(0, PAD_Y + 0.015, padCenterD);
    yardTop.receiveShadow = true;
    frame.add(yardTop);

    // Oil stains, tire tracks, concrete foundation pads.
    {
      const stainMat = basic(0xffffff, { transparent: true, opacity: 0.62, depthWrite: false, fog: true });
      stainMat.map = T.stain;
      const stainGeo = new THREE.PlaneGeometry(1, 1); stainGeo.rotateX(-Math.PI / 2);
      const stains = [
        [2.8, 0.0, 5.2, 3.6, 0.3], [-3.2, 20.0, 4.2, 5.4, 1.2], [-8.0, 25.5, 3.2, 2.6, 0.2],
        [10.8, 20.8, 4.8, 3.2, 0.8], [1.2, 36.5, 3.4, 2.4, 0.1], [8.6, 29.0, 2.6, 4.0, 0.5]
      ];
      stains.forEach(function (s) {
        const m = new THREE.Mesh(stainGeo, stainMat);
        m.position.set(s[0], PAD_Y + 0.035, s[1]);
        m.scale.set(s[2], 1, s[3]);
        m.rotation.y = s[4];
        frame.add(m);
      });
      const trackMat = basic(0x1b1a18, { transparent: true, opacity: 0.20, depthWrite: false, fog: true });
      [-8.8, -7.2].forEach(function (sx) {
        addPlane(frame, trackMat, 0.55, 22, sx, PAD_Y + 0.032, 29.0, -Math.PI / 2, 0, 0);
      });
      addPlane(frame, trackMat, 0.55, 14, -3.0, PAD_Y + 0.032, 37.2, -Math.PI / 2, 0.45, 0);
      addPlane(frame, trackMat, 0.55, 14, -1.4, PAD_Y + 0.033, 36.4, -Math.PI / 2, 0.45, 0);
    }
    // Concrete foundation pads.
    addBox(frame, concreteMat, 13.8, 0.13, 18.2, -8.15, PAD_Y + 0.075, 13.5);
    addBox(frame, concreteMat, 10.0, 0.14, 20.0, 10.3, PAD_Y + 0.08, 15.2);
    addBox(frame, concreteMat, 8.8, 0.13, 7.2, 2.4, PAD_Y + 0.075, 42.7);
    addBox(frame, concreteMat, 7.2, 0.12, 7.2, 11.0, PAD_Y + 0.07, 33.2);
    addBox(frame, concreteMat, 3.0, 0.12, 3.2, -14.15, PAD_Y + 0.07, 45.1);

    // ---- Corrugated steel seawall / bulkhead along AB ----
    {
      const wallTop = PAD_Y + 0.55;
      const wallH = wallTop + 2.1;
      // Gap for the dock trestle at s in [-1.75, 1.75].
      [[-SPAN_HALF, -1.75], [1.75, SPAN_HALF]].forEach(function (seg) {
        const len = seg[1] - seg[0], mid = (seg[0] + seg[1]) * 0.5;
        addBox(frame, corrugatedMat, len, wallH, 0.42, mid, wallTop - wallH * 0.5, -0.25);
        addBox(frame, concreteMat, len, 0.26, 0.68, mid, wallTop + 0.08, -0.18);
        addBox(frame, rustDark, len, 0.16, 0.55, mid, 0.28, -0.35);
        addCollider('seawall_' + seg[0], 'seawall', mid, wallTop - wallH * 0.5, -0.25, len, wallH, 0.5);
      });
      // Vertical H-pile ribs and tie rods.
      const ribItems = [];
      for (let s = -SPAN_HALF + 0.9; s < SPAN_HALF; s += 3.1) {
        if (Math.abs(s) < 2.1) continue;
        ribItems.push({ s: s });
      }
      makeInstanced(frame, new THREE.BoxGeometry(0.16, wallH + 0.2, 0.16), steelDark, ribItems, function (d, it) {
        d.position.set(it.s, wallTop - wallH * 0.5 + 0.05, -0.52);
      });
      // Rub rails/timber fenders on seaward face.
      for (let s = -SPAN_HALF + 1.2; s < SPAN_HALF; s += 4.2) {
        if (Math.abs(s) < 2.4) continue;
        addBox(frame, pilingWood, 0.24, 0.24, 0.5, s, 0.75, -0.72);
        addCyl(frame, woodDark, 0.17, 0.2, 2.2, 6, s, 0.15, -0.78);
      }
      // Bulkhead corner bollards.
      [-15.2, 15.2].forEach(function (s) {
        addCyl(frame, blackMat, 0.23, 0.3, 0.7, 8, s, PAD_Y + 0.35, 0.5);
        addCyl(frame, blackMat, 0.34, 0.34, 0.13, 8, s, PAD_Y + 0.72, 0.5);
      });
      // Dock-opening abutment cheeks.
      [-2.15, 2.15].forEach(function (s) {
        addBox(frame, concreteMat, 0.55, wallH + 0.1, 1.2, s, wallTop - wallH * 0.5, -0.25);
        addBox(frame, hazardMat, 0.6, 0.25, 1.25, s, wallTop + 0.2, -0.25);
      });
      // Paved rectangle along bulkhead top/walkway.
      addPavedRect(localToWorld(-SPAN_HALF, 0).x - 1, -432, localToWorld(SPAN_HALF, 0).x + 1, -374);
    }

    // ---- Secondary containment berm around tank farm ----
    {
      const s0 = -14.75, s1 = -1.55, d0 = 4.85, d1 = 22.15;
      const wallH = 0.78, t = 0.26;
      const y = PAD_Y + wallH * 0.5 + 0.06;
      // South / north / west / east walls (leave a stair gap in the inland wall).
      addBox(frame, concreteMat, s1 - s0, wallH, t, (s0 + s1) * 0.5, y, d0);
      addBox(frame, concreteMat, t, wallH, d1 - d0, s0, y, (d0 + d1) * 0.5);
      addBox(frame, concreteMat, t, wallH, d1 - d0, s1, y, (d0 + d1) * 0.5);
      // Inland wall split around the metal crossover stairs at s in [-4.3,-2.3].
      addBox(frame, concreteMat, (-4.3) - s0, wallH, t, (s0 - 4.3) * 0.5, y, d1);
      addBox(frame, concreteMat, s1 - (-2.3), wallH, t, (s1 - 2.3) * 0.5, y, d1);
      addCollider('containment_west', 'berm', s0, y, (d0 + d1) * 0.5, t, wallH, d1 - d0, { obstacle: true, obstacleRadius: 0.5 });
      addCollider('containment_east', 'berm', s1, y, (d0 + d1) * 0.5, t, wallH, d1 - d0, { obstacle: true, obstacleRadius: 0.5 });
      addCollider('containment_shore', 'berm', (s0 + s1) * 0.5, y, d0, s1 - s0, wallH, t, { obstacle: true, obstacleRadius: 0.5 });
      // Crossover stair with yellow handrails.
      const stS = -3.3;
      addBox(frame, steelMat, 2.0, 0.14, 0.65, stS, PAD_Y + 0.28, d1 + 0.55, 0, 0, 0);
      addBox(frame, steelMat, 2.0, 0.14, 0.55, stS, PAD_Y + 0.56, d1 + 0.08, 0, 0, 0);
      addBox(frame, steelMat, 2.0, 0.14, 0.55, stS, PAD_Y + 0.84, d1 - 0.36, 0, 0, 0);
      [-1, 1].forEach(function (side) {
        const sx = stS + side * 1.03;
        addCyl(frame, yellowMat, 0.045, 0.045, 1.75, 5, sx, PAD_Y + 0.95, d1 - 0.2);
        addCyl(frame, yellowMat, 0.045, 0.045, 1.75, 5, sx, PAD_Y + 0.95, d1 + 0.1);
        addBox(frame, yellowMat, 0.06, 0.06, 1.55, sx, PAD_Y + 1.72, d1 - 0.02);
        addBox(frame, yellowMat, 0.06, 0.06, 1.55, sx, PAD_Y + 1.1, d1 - 0.02);
      });
    }

    /* ================================================================ */
    /* PERIMETER FENCE, RAZOR WIRE, GATES                                 */
    /* ================================================================ */
    const fencePostItems = [];
    const armItems = [];
    const coilItems = [];
    const wirePoints = [];
    const razorMat = mat(0xaab3b8);
    const razorCoilMat = mat(0xc0c7ca);
    const postGeo = new THREE.CylinderGeometry(0.62, 0.62, 1, 6);
    const armGeo = new THREE.BoxGeometry(0.055, 1, 0.055);

    function addFenceRun(s0, d0, s1, d1, opt) {
      opt = opt || {};
      const x0 = s0, z0 = d0, x1 = s1, z1 = d1;
      const dx = x1 - x0, dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      if (len < 0.5) return;
      const tx = dx / len, tz = dz / len;
      const nx = tz, nz = -tx;
      const outward = opt.outward == null ? 1 : opt.outward;
      const baseY = opt.baseY != null ? opt.baseY : PAD_Y;
      const H = opt.height || 2.55;
      const spacing = 3.1;
      const n = Math.max(1, Math.ceil(len / spacing));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const px = x0 + dx * t, pz = z0 + dz * t;
        fencePostItems.push({ s: px, y: baseY + H * 0.5, d: pz, h: H, baseY: baseY });
        // Y-arm outriggers angled toward the outer side.
        for (let side = -1; side <= 1; side += 2) {
          const ax = nx * outward * 0.5 + tx * side * 0.42;
          const ay = 0.42;
          const az = nz * outward * 0.5 + tz * side * 0.42;
          const al = Math.hypot(ax, ay, az);
          armItems.push({
            sx: px + tx * side * 0.05, sy: baseY + H + ay * 0.5, sz: pz + tz * side * 0.05,
            q: new THREE.Quaternion().setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              new THREE.Vector3(ax / al, ay / al, az / al)
            ),
            len: Math.hypot(0.5, 0.42, 0.42) * 1.05
          });
        }
      }
      // Chain-link panel.
      const panelGeo = new THREE.BufferGeometry();
      const uMax = len / 0.9, vMax = H / 0.9;
      const py0 = baseY + 0.06, py1 = baseY + H - 0.04;
      const outN = 0.03 * outward;
      const pA = [x0 + nx * outN, py0, z0 + nz * outN];
      const pB = [x1 + nx * outN, py0, z1 + nz * outN];
      const pC = [x1 + nx * outN, py1, z1 + nz * outN];
      const pD = [x0 + nx * outN, py1, z0 + nz * outN];
      panelGeo.setAttribute('position', new THREE.Float32BufferAttribute([
        ...pA, ...pB, ...pC, ...pA, ...pC, ...pD
      ], 3));
      panelGeo.setAttribute('normal', new THREE.Float32BufferAttribute([
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
      ], 3));
      panelGeo.setAttribute('uv', new THREE.Float32BufferAttribute([
        0, 0, uMax, 0, uMax, vMax, 0, 0, uMax, vMax, 0, vMax
      ], 2));
      panelGeo.computeVertexNormals();
      const panel = new THREE.Mesh(panelGeo, chainLinkMat);
      frame.add(panel);
      // Top and bottom rail (two bars per run).
      [baseY + 0.22, baseY + H - 0.15].forEach(function (ry) {
        const rail = addBox(frame, galvanized, 0.075, 0.075, len + 0.15, (x0 + x1) * 0.5, ry, (z0 + z1) * 0.5);
        rail.rotation.y = Math.atan2(tx, tz);
      });
      // 3 barbed-wire strands along the Y-arm tips.
      const tipOut = 0.42 * outward;
      [0.18, 0.42, 0.66].forEach(function (hOff, wi) {
        const ox = nx * outward * (0.18 + wi * 0.24) * 0.9;
        const oz = nz * outward * (0.18 + wi * 0.24) * 0.9;
        const y = baseY + H + 0.35 + hOff * 0.55;
        wirePoints.push(
          new THREE.Vector3(x0 + ox, y, z0 + oz),
          new THREE.Vector3(x1 + ox, y, z1 + oz)
        );
      });
      // Razor wire helical coil along top.
      const pitch = 0.95;
      const turns = len / pitch;
      const segsPerTurn = 5;
      const totalSeg = Math.max(4, Math.ceil(turns * segsPerTurn));
      let prev = null;
      for (let i = 0; i <= totalSeg; i++) {
        const dist = (i / totalSeg) * len;
        const ang = (dist / pitch) * Math.PI * 2;
        const lat = 0.16 + Math.cos(ang) * 0.33;
        const px = x0 + tx * dist + nx * outward * lat;
        const pz = z0 + tz * dist + nz * outward * lat;
        const py = baseY + H + 0.46 + Math.sin(ang) * 0.33;
        const cur = new THREE.Vector3(px, py, pz);
        if (prev) {
          const dv = new THREE.Vector3().subVectors(cur, prev);
          const l = dv.length() || 0.01;
          coilItems.push({
            a: prev.clone(), b: cur.clone(),
            len: l,
            q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dv.normalize())
          });
        }
        prev = cur;
      }
      // Fence colliders every ~3 m.
      const cn = Math.max(1, Math.ceil(len / 3));
      for (let i = 0; i < cn; i++) {
        const t = (i + 0.5) / cn;
        const cwx = localToWorld(x0 + dx * t, z0 + dz * t);
        gameObstacle(cwx.x, cwx.z, 0.38, baseY + 0.5, 'refinery fence');
      }
      // Thin fence-segment collider for OBB output.
      addCollider('fence_' + (opt.name || 'run'), 'fence',
        (x0 + x1) * 0.5, baseY + H * 0.5, (z0 + z1) * 0.5,
        len, H, 0.25, { yaw: Math.atan2(-tz, tx) });
    }

    // Perimeter runs: side A-D, inland D-C with main gate opening, side C-B,
    // and shore edge B -> dock gate -> A.
    const gateHalf = 4.2;
    addFenceRun(-SPAN_HALF, 0.35, -SPAN_HALF, actualDepth, { name: 'left', outward: -1 });
    addFenceRun(-SPAN_HALF, actualDepth, GATE_S - gateHalf, actualDepth, { name: 'inland_left', outward: 1 });
    addFenceRun(GATE_S + gateHalf, actualDepth, SPAN_HALF, actualDepth, { name: 'inland_right', outward: 1 });
    addFenceRun(SPAN_HALF, actualDepth, SPAN_HALF, 0.35, { name: 'right', outward: 1 });
    addFenceRun(SPAN_HALF, 0.35, 2.35, 0.35, { name: 'shore_right', outward: -1, baseY: PAD_Y });
    addFenceRun(-2.35, 0.35, -SPAN_HALF, 0.35, { name: 'shore_left', outward: -1, baseY: PAD_Y });

    // Fence post, arm and razor coil instanced meshes.
    makeInstanced(frame, postGeo, galvanized, fencePostItems, function (d, it) {
      d.position.set(it.s, it.y, it.d);
      d.scale.set(0.095, it.h, 0.095);
    });
    makeInstanced(frame, armGeo, galvanized, armItems, function (d, it) {
      d.position.set(it.sx, it.sy, it.sz);
      d.quaternion.copy(it.q);
      d.scale.set(1.8, it.len, 1.8);
    });
    makeInstanced(frame, new THREE.CylinderGeometry(0.025, 0.025, 1, 4), razorCoilMat, coilItems, function (d, it) {
      d.position.copy(it.a).add(it.b).multiplyScalar(0.5);
      d.quaternion.copy(it.q);
      d.scale.set(1, it.len, 1);
    });
    // Three barbed-wire strands.
    if (wirePoints.length) {
      const wg = new THREE.BufferGeometry().setFromPoints(wirePoints);
      frame.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x9ba4a8 })));
    }

    // ---- Dock security gate at M=(231.5,-419) ----
    {
      const gateY0 = PAD_Y;
      [-2.15, 2.15].forEach(function (s) {
        addBox(frame, galvanized, 0.16, 2.75, 0.16, s, gateY0 + 1.37, 0.42);
        addBox(frame, concreteMat, 0.45, 0.25, 0.45, s, gateY0 + 0.12, 0.42);
      });
      // Chain-link double gate panel across the trestle entrance.
      const gateH = 2.15, gateW = 4.0;
      const gg = new THREE.PlaneGeometry(gateW, gateH);
      const uv = gg.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * gateW / 0.9, uv.getY(i) * gateH / 0.9);
      const gm = new THREE.Mesh(gg, chainLinkMat);
      gm.position.set(0, gateY0 + 0.15 + gateH * 0.5, 0.42);
      frame.add(gm);
      addBox(frame, galvanized, gateW, 0.08, 0.08, 0, gateY0 + 0.17, 0.42);
      addBox(frame, galvanized, gateW, 0.08, 0.08, 0, gateY0 + 0.15 + gateH, 0.42);
      addBox(frame, steelDark, 0.32, 0.42, 0.14, 0, gateY0 + 1.15, 0.49);
      addBox(frame, yellowMat, 0.22, 0.26, 0.17, 0, gateY0 + 1.15, 0.55);
      addBox(frame, redPaint, 0.34, 0.55, 0.10, 1.45, gateY0 + 1.7, 0.51);
      addCollider('dock_gate', 'gate', 0, gateY0 + 1.25, 0.42, 4.3, 2.5, 0.3, { obstacle: true, obstacleRadius: 0.65 });
      // Locked gate sign.
      const label = addPlane(frame, signBoardMat, 0.75, 0.75, 1.45, gateY0 + 1.7, 0.565, 0, 0, 0);
      const warningMat = mat(0xffffff, T.warningLabel, { flat: false });
      if (CC.blankBackSignMaterial) CC.blankBackSignMaterial(warningMat);
      label.material = warningMat;
    }

    // ---- Main vehicle gate (open double-swing leaves), posts, sign ----
    {
      const leafW = gateHalf, leafH = 2.45;
      // Heavy gate posts.
      [GATE_S - gateHalf, GATE_S + gateHalf].forEach(function (s) {
        addBox(frame, steelDark, 0.24, 3.25, 0.24, s, PAD_Y + 1.62, actualDepth);
        addBox(frame, hazardMat, 0.3, 0.5, 0.3, s, PAD_Y + 0.28, actualDepth);
        gameObstacle(localToWorld(s, actualDepth).x, localToWorld(s, actualDepth).z, 0.35, PAD_Y + 0.5, 'refinery gate');
      });
      // Two leaves swung inward (~68 deg).
      const leafAngle = 1.16;
      for (let side = -1; side <= 1; side += 2) {
        const hingeS = GATE_S + side * (gateHalf - 0.12);
        const hinge = new THREE.Group();
        hinge.position.set(hingeS, PAD_Y, actualDepth);
        hinge.rotation.y = side > 0 ? -leafAngle : leafAngle;
        frame.add(hinge);
        // Closed local leaf extends toward the opening center.
        const dir = side > 0 ? -1 : 1; // left leaf extends +s, right leaf -s
        // Build leaf around its hinge extending along local +s for left, -s for right.
        const mid = dir * leafW * 0.5;
        addBox(hinge, steelDark, leafW, 0.1, 0.1, mid, 0.25, 0);
        addBox(hinge, steelDark, leafW, 0.1, 0.1, mid, leafH, 0);
        addBox(hinge, steelDark, 0.12, leafH, 0.12, dir * leafW, leafH * 0.5, 0);
        addBox(hinge, steelDark, 0.12, leafH, 0.12, 0, leafH * 0.5, 0);
        const pg = new THREE.PlaneGeometry(leafW, leafH - 0.2);
        const uv = pg.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * leafW / 0.9, uv.getY(i) * (leafH - 0.2) / 0.9);
        const pm = new THREE.Mesh(pg, chainLinkMat);
        pm.position.set(mid, leafH * 0.5 + 0.18, 0);
        hinge.add(pm);
        // Diagonal brace + wheel.
        addBox(hinge, steelDark, Math.hypot(leafW, leafH * 0.7), 0.07, 0.07, mid, leafH * 0.52, 0.02, 0, 0, Math.atan2(leafH * 0.7, leafW) * dir);
        addCyl(hinge, steelDark, 0.18, 0.18, 0.09, 8, dir * (leafW - 0.35), 0.12, 0, Math.PI / 2, 0, 0);
        // Collider for the open leaf: approximate with 3 circles along leaf.
        hinge.updateMatrix();
        for (let k = 0.2; k < 1; k += 0.28) {
          _v1.set(dir * leafW * k, 0, 0).applyMatrix4(hinge.matrix);
          const ww = localToWorld(_v1.x, _v1.z);
          gameObstacle(ww.x, ww.z, 0.42, PAD_Y + 0.9, 'refinery gate');
        }
        const rot = side > 0 ? -leafAngle : leafAngle;
        const cS = hingeS + dir * leafW * 0.5 * Math.cos(rot);
        const cD = actualDepth - dir * leafW * 0.5 * Math.sin(rot);
        const localYaw = dir > 0 ? rot : rot + Math.PI;
        addCollider('main_gate_leaf_' + side, 'gate', cS, PAD_Y + leafH * 0.5, cD, leafW, leafH, 0.25, { yaw: localYaw });
      }
      // Gate overhead sign gantry.
      [-4.8, 4.8].forEach(function (off) {
        const s = GATE_S + off;
        // posts are the gate posts already; add uprights if needed
      });
      addBox(frame, steelDark, gateHalf * 2 + 0.5, 0.16, 0.16, GATE_S, PAD_Y + 4.65, actualDepth);
      // Gate sign: the outward (+z) face carries the DANGER board; its
      // back and edges are plain steel so no reversed lettering is visible.
      const gateSignFront = mat(0xffffff, T.sign, { flat: false });
      const gateSignBack = mat(0x8b9295, null, { flat: false });
      const gateSignMats = [gateSignBack, gateSignBack, gateSignBack,
        gateSignBack, gateSignFront, gateSignBack];
      const sign = addBox(frame, gateSignMats, 4.0, 1.35, 0.12, GATE_S, PAD_Y + 4.3, actualDepth + 0.12);
      sign.rotation.y = 0;
      // Hazard bollards at the gate entrance.
      const bollardItems = [];
      [[GATE_S - 4.9, actualDepth + 1.0], [GATE_S + 4.9, actualDepth + 1.0],
       [GATE_S - 3.3, actualDepth + 0.9], [GATE_S + 3.3, actualDepth + 0.9]].forEach(function (p) {
        bollardItems.push({ s: p[0], d: p[1] });
      });
      const bGeo = new THREE.CylinderGeometry(0.14, 0.17, 1.0, 8);
      makeInstanced(frame, bGeo, hazardMat, bollardItems, function (d, it) {
        d.position.set(it.s, PAD_Y + 0.5, it.d);
      });
    }

    // ---- Security guard shack beside main gate ----
    {
      const shS = -14.25, shD = 45.05;
      addBox(frame, concreteMat, 3.1, 0.25, 3.2, shS, PAD_Y + 0.125, shD);
      addBox(frame, corrugatedMat, 2.55, 2.45, 2.65, shS, PAD_Y + 1.47, shD);
      addBox(frame, corrugatedDark, 2.95, 0.18, 3.0, shS, PAD_Y + 2.78, shD);
      addBox(frame, steelDark, 3.05, 0.07, 3.1, shS, PAD_Y + 2.91, shD);
      // Glowing window facing the gate/yard (+s face) and door.
      addBox(frame, glassGlow, 0.05, 1.0, 1.25, shS + 1.3, PAD_Y + 1.7, shD - 0.1);
      addBox(frame, steelDark, 0.06, 1.1, 1.39, shS + 1.31, PAD_Y + 1.7, shD - 0.1);
      addBox(frame, glassGlow, 0.05, 0.85, 0.8, shS + 1.3, PAD_Y + 1.55, shD + 0.55);
      addBox(frame, steelDark, 1.0, 2.0, 0.08, shS - 0.2, PAD_Y + 1.25, shD + 1.36);
      addBox(frame, yellowMat, 0.14, 0.34, 0.06, shS + 0.65, PAD_Y + 1.38, shD + 1.42);
      addBox(frame, steelMat, 0.9, 0.1, 0.45, shS - 0.4, PAD_Y + 0.55, shD + 1.62);
      addCollider('security_shack', 'building', shS, PAD_Y + 1.5, shD, 2.9, 3.0, 3.0, { obstacle: true, obstacleRadius: 1.6 });
    }

    /* ================================================================ */
    /* STORAGE TANKS                                                      */
    /* ================================================================ */
    const tanksInfo = [];
    function buildTank(cfg) {
      const s = cfg.s, d = cfg.d, r = cfg.r, h = cfg.h, seg = cfg.seg || 12;
      const markerMat = cfg.mat || tankMatA;
      const y0 = PAD_Y + 0.22;
      // Concrete ring foundation.
      addCyl(frame, concreteMat, r + 0.42, r + 0.55, 0.28, seg, s, PAD_Y + 0.14, d);
      // Steel shell.
      addCyl(frame, markerMat, r, r, h, seg, s, y0 + h * 0.5, d);
      // Welded seam bands.
      for (let i = 1; i <= 2; i++) {
        addCyl(frame, steelMat, r + 0.035, r + 0.035, 0.10, seg, s, y0 + h * (i / 3), d);
      }
      // Conical roof + rim.
      addCyl(frame, steelLight, r + 0.08, r + 0.08, 0.13, seg, s, y0 + h + 0.05, d);
      addCyl(frame, steelMat, r * 0.15, r * 1.03, 0.95, seg, s, y0 + h + 0.62, d);
      addCyl(frame, steelDark, 0.16, 0.2, 0.55, 6, s + r * 0.25, y0 + h + 1.28, d);
      addCyl(frame, steelDark, 0.3, 0.3, 0.10, 6, s + r * 0.25, y0 + h + 1.56, d);
      // Top handrail ring and posts.
      const railY = y0 + h + 0.85;
      const railRing = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.6, r * 0.92), 0.035, 4, seg), galvanized);
      railRing.rotation.x = Math.PI / 2;
      railRing.position.set(s, railY, d);
      frame.add(railRing);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2;
        addCyl(frame, galvanized, 0.03, 0.03, 0.9, 4, s + Math.cos(a) * r * 0.92, y0 + h + 0.58, d + Math.sin(a) * r * 0.92);
      }
      // Exterior caged vertical ladder on the inland-facing side.
      const ladderAngle = cfg.ladderAngle != null ? cfg.ladderAngle : Math.PI * 0.5;
      const lx = Math.cos(ladderAngle), lz = Math.sin(ladderAngle);
      const railOffset = r + 0.09;
      const ldirX = -lz, ldirZ = lx;
      for (let side = -1; side <= 1; side += 2) {
        const px = s + lx * railOffset + ldirX * side * 0.24;
        const pz = d + lz * railOffset + ldirZ * side * 0.24;
        addBox(frame, steelDark, 0.06, h + 0.65, 0.06, px, y0 + (h + 0.65) * 0.5, pz);
      }
      for (let yy = 0.35; yy < h + 0.2; yy += 0.36) {
        const px = s + lx * railOffset, pz = d + lz * railOffset;
        addBox(frame, steelMat, 0.055, 0.045, 0.55, px, y0 + yy, pz, 0, Math.atan2(ldirX, ldirZ), 0);
      }
      for (let yy = 1.9; yy < h + 0.25; yy += 1.45) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.028, 4, 6, Math.PI), steelMat);
        hoop.position.set(s + lx * (r + 0.22), y0 + yy, d + lz * (r + 0.22));
        hoop.rotation.set(Math.PI / 2, 0, -ladderAngle + Math.PI / 2);
        frame.add(hoop);
      }
      addCollider(cfg.name || ('tank_' + s + '_' + d), 'tank', s, y0 + h * 0.5, d, r * 2.1, h + 0.6, r * 2.1, { obstacle: true, obstacleRadius: r + 0.2 });
      tanksInfo.push(cfg);
    }
    buildTank({ name: 'tank_1', s: -10.55, d: 10.4, r: 3.0, h: 9.0, seg: 14, mat: tankMatA, ladderAngle: Math.PI * 0.25 });
    buildTank({ name: 'tank_2', s: -4.35, d: 10.8, r: 2.25, h: 7.2, seg: 12, mat: tankMatB, ladderAngle: Math.PI * 0.5 });
    buildTank({ name: 'tank_3', s: -10.2, d: 17.75, r: 2.35, h: 6.4, seg: 12, mat: tankMatA, ladderAngle: Math.PI * 0.75 });
    buildTank({ name: 'tank_4', s: -4.0, d: 17.8, r: 1.75, h: 5.4, seg: 10, mat: tankMatB, ladderAngle: Math.PI * 0.5 });

    // ---- Horizontal bullet tanks near truck loading area ----
    function buildBulletTank(name, s, d, len, r) {
      const cy = PAD_Y + 0.95;
      // Concrete saddles.
      [-0.3, 0.3].forEach(function (f) {
        addBox(frame, concreteMat, 0.55, 0.85, r * 1.8, s + len * f, PAD_Y + 0.42, d);
        addBox(frame, concreteDark, 0.4, 0.34, r * 1.45, s + len * f, PAD_Y + 0.92, d);
      });
      const geo = new THREE.CylinderGeometry(r, r, len, 12, 1, false);
      const body = new THREE.Mesh(geo, tankMatA);
      body.rotation.z = Math.PI / 2;
      body.position.set(s, cy, d);
      frame.add(body);
      // Dished ends approximated by low-poly cap cylinders.
      [-1, 1].forEach(function (side) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), tankMatA);
        cap.scale.set(0.55, 1, 1);
        cap.position.set(s + side * len * 0.5, cy, d);
        frame.add(cap);
      });
      // Banding rings.
      [-0.25, 0.25].forEach(function (f) {
        addCyl(frame, steelMat, r + 0.02, r + 0.02, 0.10, 12, s + len * f, cy, d, 0, 0, Math.PI / 2);
      });
      addCyl(frame, steelDark, 0.11, 0.11, 0.35, 6, s, cy + r + 0.14, d);
      addBox(frame, redPaint, 0.32, 0.38, 0.08, s, cy, d + r + 0.04);
      addCollider(name, 'bullet_tank', s, cy, d, len + r * 0.7, r * 2.2, r * 2.2, { obstacle: true, obstacleRadius: r + 0.3 });
    }
    buildBulletTank('bullet_tank_1', 11.1, 31.4, 5.6, 1.08);
    buildBulletTank('bullet_tank_2', 11.1, 35.0, 5.6, 1.08);

    /* ================================================================ */
    /* REFINERY PROCESSING UNIT                                           */
    /* ================================================================ */
    const beacons = [];
    const puffs = [];
    {
      const U = PAD_Y;
      // Steel lattice frame around the distillation tower (multi-tier).
      const frameS0 = 7.25, frameS1 = 12.15, frameD0 = 8.25, frameD1 = 13.15;
      const tiers = [0, 3.3, 6.6, 9.8];
      tiers.forEach(function (yy) {
        [frameS0, frameS1].forEach(function (s) {
          [frameD0, frameD1].forEach(function (d) {
            addBox(frame, steelDark, 0.2, 10.2, 0.2, s, U + 5.1, d);
          });
        });
        addBox(frame, steelMat, frameS1 - frameS0 + 0.35, 0.16, 0.18, (frameS0 + frameS1) * 0.5, U + yy + 0.15, frameD0);
        addBox(frame, steelMat, frameS1 - frameS0 + 0.35, 0.16, 0.18, (frameS0 + frameS1) * 0.5, U + yy + 0.15, frameD1);
        addBox(frame, steelMat, 0.18, 0.16, frameD1 - frameD0 + 0.35, frameS0, U + yy + 0.15, (frameD0 + frameD1) * 0.5);
        addBox(frame, steelMat, 0.18, 0.16, frameD1 - frameD0 + 0.35, frameS1, U + yy + 0.15, (frameD0 + frameD1) * 0.5);
      });
      // Cross-bracing diagonals on the lattice faces.
      [frameD0, frameD1].forEach(function (d) {
        [0, 1, 2].forEach(function (tier) {
          const y0 = U + tiers[tier] + 0.15, y1 = U + tiers[tier + 1] + 0.15;
          const yc = (y0 + y1) * 0.5, len = Math.hypot(frameS1 - frameS0, y1 - y0);
          addBox(frame, steelDark, len, 0.09, 0.09, (frameS0 + frameS1) * 0.5, yc, d, 0, 0, Math.atan2(y1 - y0, frameS1 - frameS0));
          addBox(frame, steelDark, len, 0.09, 0.09, (frameS0 + frameS1) * 0.5, yc, d, 0, 0, -Math.atan2(y1 - y0, frameS1 - frameS0));
        });
      });
      [frameS0, frameS1].forEach(function (s) {
        [0, 1, 2].forEach(function (tier) {
          const y0 = U + tiers[tier] + 0.15, y1 = U + tiers[tier + 1] + 0.15;
          const yc = (y0 + y1) * 0.5, len = Math.hypot(frameD1 - frameD0, y1 - y0);
          addBox(frame, steelDark, 0.09, 0.09, len, s, yc, (frameD0 + frameD1) * 0.5, Math.atan2(y1 - y0, frameD1 - frameD0), 0, 0);
          addBox(frame, steelDark, 0.09, 0.09, len, s, yc, (frameD0 + frameD1) * 0.5, -Math.atan2(y1 - y0, frameD1 - frameD0), 0, 0);
        });
      });

      // Tall slender fractional distillation column (10-sided).
      const towerS = 9.65, towerD = 10.65, towerR = 1.22, towerH = 16.0;
      addCyl(frame, concreteMat, towerR + 0.35, towerR + 0.5, 0.34, 10, towerS, U + 0.17, towerD);
      addCyl(frame, tankMatB, towerR, towerR, towerH, 10, towerS, U + 0.3 + towerH * 0.5, towerD);
      // Tower weld bands and top cap.
      for (let i = 1; i <= 4; i++) addCyl(frame, steelMat, towerR + 0.035, towerR + 0.035, 0.11, 10, towerS, U + 0.3 + towerH * (i / 5), towerD);
      addCyl(frame, steelLight, towerR * 0.45, towerR, 0.65, 10, towerS, U + 0.3 + towerH + 0.3, towerD);
      addCyl(frame, steelDark, 0.18, 0.2, 0.65, 6, towerS, U + 0.3 + towerH + 0.85, towerD);
      // Catwalk platforms around the column at multiple tiers.
      [4.0, 8.2, 12.4].forEach(function (hgt) {
        const yy = U + hgt;
        const plat = new THREE.Mesh(new THREE.CylinderGeometry(towerR + 0.9, towerR + 0.9, 0.10, 10), grateMat);
        plat.position.set(towerS, yy, towerD);
        frame.add(plat);
        const rail = new THREE.Mesh(new THREE.TorusGeometry(towerR + 0.88, 0.032, 4, 10), galvanized);
        rail.rotation.x = Math.PI / 2;
        rail.position.set(towerS, yy + 0.95, towerD);
        frame.add(rail);
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2;
          addCyl(frame, galvanized, 0.024, 0.024, 0.95, 4, towerS + Math.cos(a) * (towerR + 0.86), yy + 0.5, towerD + Math.sin(a) * (towerR + 0.86));
        }
      });
      // Vertical ladder up the tower.
      const ladS = towerS + towerR + 0.12, ladD = towerD;
      [-0.22, 0.22].forEach(function (off) {
        addBox(frame, steelDark, 0.055, towerH + 0.7, 0.055, ladS, U + 0.35 + (towerH + 0.7) * 0.5, ladD + off);
      });
      for (let yy = 0.5; yy < towerH + 0.2; yy += 0.42) addBox(frame, steelMat, 0.055, 0.045, 0.48, ladS, U + 0.35 + yy, ladD);
      addCollider('distillation_tower', 'tower', towerS, U + 0.3 + towerH * 0.5, towerD, towerR * 2.1, towerH + 1.2, towerR * 2.1, { obstacle: true, obstacleRadius: towerR + 0.25 });

      // Fired heater / furnace box + tall exhaust stack + aviation beacon.
      const htrS = 13.2, htrD = 9.25, htrW = 3.1, htrDp = 3.2, htrH = 5.2;
      addBox(frame, concreteMat, htrW + 0.55, 0.26, htrDp + 0.55, htrS, U + 0.13, htrD);
      addBox(frame, redRust, htrW, htrH, htrDp, htrS, U + 0.26 + htrH * 0.5, htrD);
      addBox(frame, steelDark, htrW + 0.18, 0.22, htrDp + 0.18, htrS, U + 0.26 + htrH + 0.1, htrD);
      // Steel heater frame and burner doors.
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
        addBox(frame, steelDark, 0.16, htrH + 0.45, 0.16, htrS + c[0] * htrW * 0.48, U + 0.3 + htrH * 0.5, htrD + c[1] * htrDp * 0.48);
      });
      for (let i = -1; i <= 1; i++) {
        addBox(frame, steelDark, 0.7, 0.62, 0.10, htrS + i * 0.78, U + 1.45, htrD + htrDp * 0.5 + 0.06);
        addBox(frame, blackMat, 0.48, 0.36, 0.06, htrS + i * 0.78, U + 1.45, htrD + htrDp * 0.5 + 0.12);
      }
      // Exhaust stack.
      const stS = htrS + 0.35, stD = htrD + 0.2, stR = 0.46, stH = 12.6;
      addCyl(frame, rustMat, stR, stR * 1.12, stH, 8, stS, U + 0.26 + htrH + stH * 0.5, stD);
      for (let i = 1; i <= 3; i++) addCyl(frame, steelDark, stR + 0.04, stR + 0.04, 0.16, 8, stS, U + 0.26 + htrH + stH * (i / 3.6), stD);
      addCyl(frame, steelDark, stR + 0.13, stR + 0.13, 0.27, 8, stS, U + 0.26 + htrH + stH + 0.15, stD);
      // Aviation red beacon on stack top.
      const beaconMat = basic(0xff3b24);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), beaconMat);
      beacon.position.set(stS, U + 0.26 + htrH + stH + 0.52, stD);
      frame.add(beacon);
      beacons.push({ mat: beaconMat, base: { r: 1.0, g: 0.16, b: 0.08 }, mode: 'aviation', phase: 0.4 });
      // Faint heat / smoke particle puffs from the stack top.
      const puffMat = new THREE.MeshBasicMaterial({ color: 0x9a9d9a, transparent: true, opacity: 0.24, depthWrite: false, fog: true });
      for (let i = 0; i < 8; i++) {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), puffMat.clone());
        m.userData.dynamic = true;
        frame.add(m);
        puffs.push({ mesh: m, phase: i / 8, sx: stS, sy: U + 0.26 + htrH + stH + 0.6, sd: stD, op: 0.26 });
      }
      addCollider('fired_heater', 'heater', htrS, U + 0.26 + htrH * 0.5, htrD, htrW + 0.5, htrH + 0.5, htrDp + 0.5, { obstacle: true, obstacleRadius: 1.8 });
      addCollider('heater_stack', 'stack', stS, U + 0.26 + htrH + stH * 0.5, stD, stR * 2.3, stH, stR * 2.3, { obstacle: false });

      // Heat exchangers (2 horizontal shells on saddles).
      function addExchanger(name, s, d, len, r, alongS) {
        const cy = U + 0.28 + r + 0.42;
        [-0.3, 0.3].forEach(function (f) {
          if (alongS) addBox(frame, concreteMat, 0.42, 0.58, r * 1.65, s + len * f, U + 0.29, d);
          else addBox(frame, concreteMat, r * 1.65, 0.58, 0.42, s, U + 0.29, d + len * f);
        });
        const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), tankMatB);
        if (alongS) body.rotation.z = Math.PI / 2; else body.rotation.x = Math.PI / 2;
        body.position.set(s, cy, d);
        frame.add(body);
        for (let i = -1; i <= 1; i += 2) {
          const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 5), steelLight);
          cap.scale.set(alongS ? 0.45 : 1, 1, alongS ? 1 : 0.45);
          if (alongS) cap.position.set(s + i * len * 0.5, cy, d);
          else cap.position.set(s, cy, d + i * len * 0.5);
          frame.add(cap);
        }
        addCollider(name, 'heat_exchanger', s, cy, d, alongS ? len + r : r * 2.1, r * 2.3, alongS ? r * 2.1 : len + r, { obstacle: true, obstacleRadius: r + 0.25 });
      }
      addExchanger('exchanger_1', 12.3, 15.2, 3.2, 0.62, true);
      addExchanger('exchanger_2', 12.3, 18.1, 3.2, 0.62, true);

      // Condenser drum (vertical) + reflux drum (horizontal).
      addCyl(frame, tankMatA, 0.72, 0.72, 4.2, 10, 8.0, U + 2.55, 17.6);
      addCyl(frame, steelLight, 0.2, 0.72, 0.42, 10, 8.0, U + 4.86, 17.6);
      addCyl(frame, steelMat, 0.76, 0.76, 0.10, 10, 8.0, U + 1.2, 17.6);
      addCollider('condenser_drum', 'drum', 8.0, U + 2.5, 17.6, 1.55, 4.8, 1.55, { obstacle: true, obstacleRadius: 0.9 });
      const reflux = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 4.0, 10), tankMatB);
      reflux.rotation.z = Math.PI / 2;
      reflux.position.set(10.3, U + 1.9, 21.7);
      frame.add(reflux);
      addBox(frame, concreteMat, 0.5, 1.15, 1.6, 9.1, U + 0.59, 21.7);
      addBox(frame, concreteMat, 0.5, 1.15, 1.6, 11.5, U + 0.59, 21.7);
      addCollider('reflux_drum', 'drum', 10.3, U + 1.9, 21.7, 4.2, 1.5, 1.5, { obstacle: true, obstacleRadius: 1.1 });

      // Skid-mounted pump houses beside the unit.
      [[6.55, 22.2], [13.2, 22.6]].forEach(function (p, idx) {
        const s = p[0], d = p[1];
        addBox(frame, steelDark, 2.4, 0.2, 2.2, s, U + 0.1, d);
        addBox(frame, corrugatedDark, 2.05, 1.55, 1.75, s, U + 0.98, d);
        addBox(frame, steelDark, 2.25, 0.12, 1.95, s, U + 1.82, d);
        addBox(frame, hazardMat, 0.5, 0.45, 0.05, s + 0.45, U + 1.0, d + 0.89);
        addCyl(frame, steelMat, 0.16, 0.16, 0.62, 8, s - 0.55, U + 0.68, d + 0.95, Math.PI / 2, 0, 0);
        addCyl(frame, redPaint, 0.23, 0.23, 0.16, 8, s + 0.55, U + 1.1, d + 0.92, Math.PI / 2, 0, 0);
        addCollider('pump_house_' + idx, 'building', s, U + 0.95, d, 2.45, 2.0, 2.1, { obstacle: true, obstacleRadius: 1.35 });
      });
      // Small operator control cabin / electrical building on the north-east side.
      const cabS = 5.65, cabD = 5.3;
      addBox(frame, concreteMat, 2.7, 0.2, 2.2, cabS, U + 0.1, cabD);
      addBox(frame, corrugatedMat, 2.35, 2.15, 1.85, cabS, U + 1.28, cabD);
      addBox(frame, corrugatedDark, 2.65, 0.14, 2.1, cabS, U + 2.42, cabD);
      addBox(frame, glassGlow, 0.05, 0.7, 0.9, cabS + 1.2, U + 1.55, cabD);
      addCollider('control_cabin', 'building', cabS, U + 1.25, cabD, 2.5, 2.5, 2.0, { obstacle: true, obstacleRadius: 1.35 });
    }

    /* ================================================================ */
    /* PIPES, PIPE RACK, VALVES                                           */
    /* ================================================================ */
    const pipeBatches = { silver: [], red: [], yellow: [], dark: [], blue: [] };
    const flangeItems = [];
    const valveItems = [];
    // Dock-local pipe/flange/valve batches are rendered inside the shortened
    // dockFrame so their lengths and positions scale with the pier.
    const dockPipeBatches = { silver: [], red: [], yellow: [], dark: [], blue: [] };
    const dockFlangeItems = [];
    const dockValveItems = [];
    const VY = new THREE.Vector3(0, 1, 0);
    const VZ = new THREE.Vector3(0, 0, 1);
    function pipeSeg(key, a, b, radius, batches) {
      (batches || pipeBatches)[key].push({ a: new THREE.Vector3(a[0], a[1], a[2]), b: new THREE.Vector3(b[0], b[1], b[2]), r: radius || 0.11 });
    }
    function pipeRun(key, pts, radius, batches) {
      for (let i = 0; i < pts.length - 1; i++) pipeSeg(key, pts[i], pts[i + 1], radius, batches);
    }
    function addFlange(pos, dir, r, target) {
      const d = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
      (target || flangeItems).push({
        p: new THREE.Vector3(pos[0], pos[1], pos[2]),
        q: new THREE.Quaternion().setFromUnitVectors(VY, d),
        r: (r || 0.14) * 1.75, len: 0.14
      });
    }
    function addValve(pos, dir, target) {
      const d = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
      let axis = new THREE.Vector3(0, 1, 0);
      if (Math.abs(d.y) > 0.8) axis.set(1, 0, 0);
      else axis.crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize();
      // Handwheel lies perpendicular to stem axis; torus default normal is Z.
      const axis2 = new THREE.Vector3(0, 1, 0);
      if (Math.abs(d.y) > 0.8) axis2.set(1, 0, 0);
      (target || valveItems).push({
        p: new THREE.Vector3(pos[0], pos[1], pos[2]).addScaledVector(axis2, 0.23),
        q: new THREE.Quaternion().setFromUnitVectors(VZ, axis2),
        r: 1.0
      });
    }

    // Overhead pipe rack at s=0.8 from dock side to truck loading area.
    {
      const P = PAD_Y;
      const rackS = 0.85;
      const rackD0 = 1.4, rackD1 = 38.4;
      // Support frames (steel H-posts + cross beams) every ~5.5 m.
      for (let d = rackD0 + 1.0; d <= rackD1; d += 5.4) {
        [-0.72, 0.72].forEach(function (off) {
          addBox(frame, steelDark, 0.16, 3.35, 0.16, rackS + off, P + 1.67, d);
          addBox(frame, steelDark, 0.42, 0.12, 0.42, rackS + off, P + 0.06, d);
        });
        addBox(frame, steelDark, 1.9, 0.14, 0.16, rackS, P + 3.25, d);
        addBox(frame, steelMat, 1.55, 0.10, 0.10, rackS, P + 2.35, d);
        gameObstacle(localToWorld(rackS - 0.72, d).x, localToWorld(rackS - 0.72, d).z, 0.25, P + 1, 'refinery rack');
        gameObstacle(localToWorld(rackS + 0.72, d).x, localToWorld(rackS + 0.72, d).z, 0.25, P + 1, 'refinery rack');
      }
      // Main color-coded pipes along the rack.
      pipeRun('silver', [[rackS - 0.45, P + 3.42, rackD0], [rackS - 0.45, P + 3.42, rackD1]], 0.14);
      pipeRun('red', [[rackS - 0.10, P + 3.48, rackD0], [rackS - 0.10, P + 3.48, rackD1]], 0.12);
      pipeRun('yellow', [[rackS + 0.28, P + 3.40, rackD0], [rackS + 0.28, P + 3.40, rackD1]], 0.105);
      pipeRun('dark', [[rackS + 0.58, P + 2.52, rackD0], [rackS + 0.58, P + 2.52, rackD1]], 0.09);
      for (let d = rackD0 + 2.2; d < rackD1; d += 4.2) {
        addFlange([rackS - 0.45, P + 3.42, d], [0, 0, 1], 0.14);
        addFlange([rackS + 0.28, P + 3.40, d], [0, 0, 1], 0.11);
        if (Math.round(d) % 8 < 4) addValve([rackS + 0.28, P + 3.40, d + 1.1], [0, 0, 1]);
        if (Math.round(d) % 8 >= 4) addValve([rackS - 0.10, P + 3.48, d + 0.4], [0, 0, 1]);
      }
      // Branch into tank farm at d~12.2.
      const bD = 12.2;
      pipeRun('silver', [[rackS - 0.45, P + 3.42, bD], [-1.9, P + 3.42, bD], [-1.9, P + 2.85, bD], [-4.4, P + 2.85, 10.8], [-4.4, P + 1.2, 10.8]], 0.13);
      pipeRun('red', [[rackS - 0.10, P + 3.48, bD + 0.28], [-1.9, P + 3.48, bD + 0.28], [-1.9, P + 3.0, bD + 0.28], [-10.2, P + 3.0, 17.65], [-10.2, P + 1.0, 17.65]], 0.11);
      pipeRun('yellow', [[rackS + 0.28, P + 3.40, bD - 0.26], [-1.9, P + 3.40, bD - 0.26], [-1.9, P + 2.72, bD - 0.26], [-10.55, P + 2.72, 10.35], [-10.55, P + 1.2, 10.35]], 0.10);
      addFlange([-1.9, P + 3.42, bD], [-1, 0, 0], 0.13);
      addValve([-1.9, P + 2.85, bD + 1.25], [0, 0, 1]);
      addValve([-4.4, P + 2.85, 10.8 + 1.7], [1, 0, 0]);
      // Branch into the process unit at d~14.2.
      pipeRun('silver', [[rackS - 0.45, P + 3.42, 14.2], [5.6, P + 3.42, 14.2], [5.6, P + 4.3, 14.2], [8.0, P + 4.3, 16.7], [8.0, P + 4.6, 17.6]], 0.13);
      pipeRun('red', [[rackS - 0.10, P + 3.48, 14.5], [5.9, P + 3.48, 14.5], [5.9, P + 2.5, 16.0], [6.55, P + 2.5, 21.3], [6.55, P + 2.0, 22.2]], 0.11);
      pipeRun('yellow', [[rackS + 0.28, P + 3.40, 13.9], [5.6, P + 3.40, 13.9], [5.6, P + 2.2, 10.5], [9.65, P + 2.2, 10.65], [9.65, P + 4.5, 10.65]], 0.10);
      addValve([5.6, P + 4.3, 15.0], [0, 0, 1]);
      addValve([5.9, P + 2.5, 17.2], [0, 0, 1]);
      addFlange([5.6, P + 4.3, 14.2], [1, 0, 0], 0.13);
      // Branch to bullet tanks at d~31.0 & 34.6 from rack end.
      pipeRun('silver', [[rackS - 0.45, P + 3.42, 31.0], [6.0, P + 3.42, 31.0], [8.3, P + 3.42, 31.4], [8.3, P + 1.98, 31.4]], 0.11);
      pipeRun('yellow', [[rackS + 0.28, P + 3.40, 34.6], [6.0, P + 3.40, 34.6], [8.4, P + 3.40, 35.0], [8.4, P + 1.98, 35.0]], 0.09);
      addValve([6.0, P + 3.42, 31.6], [0, 0, 1]);
      addValve([6.0, P + 3.40, 35.2], [0, 0, 1]);
      // Branch to truck loading rack canopy (down from rack).
      pipeRun('silver', [[rackS - 0.45, P + 3.42, 38.1], [2.4, P + 3.42, 38.1], [2.4, P + 4.5, 41.0], [2.4, P + 4.5, 43.2]], 0.12);
      pipeRun('red', [[rackS - 0.10, P + 3.48, 38.2], [1.4, P + 3.48, 38.2], [1.4, P + 4.52, 41.0]], 0.10);
      addFlange([2.4, P + 4.5, 41.5], [0, 0, 1], 0.12);
      addValve([2.4, P + 4.5, 41.9], [0, 0, 1]);
      // Pipe rack collider strip.
      addCollider('pipe_rack_main', 'rack', rackS, P + 1.7, (rackD0 + rackD1) * 0.5, 1.6, 3.3, rackD1 - rackD0, { obstacle: true, obstacleRadius: 0.55 });
    }

    // Vapor / process overhead pipes linked to tower and exchangers.
    {
      const P = PAD_Y;
      pipeRun('silver', [[9.65, P + 0.3 + 16 + 0.75, 10.65], [9.65, P + 0.3 + 17.0, 10.65],
        [12.3, P + 0.3 + 17.0, 10.65], [12.3, P + 0.3 + 17.0, 15.2], [12.3, P + 1.3, 15.2]], 0.13);
      pipeRun('yellow', [[9.65, P + 2.5, 11.8], [9.65, P + 2.5, 15.0], [8.0, P + 2.5, 16.9], [8.0, P + 4.2, 17.6]], 0.10);
      pipeRun('dark', [[13.2, P + 4.9, 10.8], [12.7, P + 4.9, 13.4], [12.3, P + 4.9, 15.2]], 0.15);
      pipeRun('silver', [[10.3, P + 1.9, 22.0], [10.3, P + 3.4, 22.0], [9.65, P + 3.4, 22.0], [9.65, P + 3.4, 16.8]], 0.11);
      addValve([9.65, P + 17.05, 11.6], [0, 0, 1]);
      addValve([10.3, P + 3.4, 21.2], [0, 0, 1]);
      addFlange([12.3, P + 1.3, 15.2], [0, 1, 0], 0.13);
    }
    // Dock pipeline from shortened trestle to shore riser and into main rack.
    {
      const pipeY1 = DECK_Y + 0.75;
      const pipeS = -1.38;
      // Along trestle to head manifold (scaled with the dockFrame to 25% length).
      pipeRun('silver', [[pipeS, pipeY1, -43.5], [pipeS, pipeY1, -0.6]], 0.14, dockPipeBatches);
      pipeRun('red', [[pipeS - 0.28, pipeY1 + 0.05, -43.5], [pipeS - 0.28, pipeY1 + 0.05, -0.6]], 0.105, dockPipeBatches);
      pipeRun('yellow', [[pipeS - 0.54, pipeY1 - 0.02, -43.5], [pipeS - 0.54, pipeY1 - 0.02, -0.6]], 0.09, dockPipeBatches);
      // Riser starts at the new shoreline edge (scaled -0.6) and stays
      // anchored to the original yard rack connection points.
      const riserD0 = -0.6 * DOCK_K;
      pipeRun('silver', [[pipeS, pipeY1, riserD0], [pipeS, PAD_Y + 2.2, 0.4], [0.85 - 0.45, PAD_Y + 3.42, 2.2]], 0.14);
      pipeRun('red', [[pipeS - 0.28, pipeY1 + 0.05, riserD0], [pipeS - 0.28, PAD_Y + 2.3, 0.4], [0.85 - 0.10, PAD_Y + 3.48, 2.35]], 0.105);
      pipeRun('yellow', [[pipeS - 0.54, pipeY1 - 0.02, riserD0], [pipeS - 0.54, PAD_Y + 2.1, 0.4], [0.85 + 0.28, PAD_Y + 3.40, 2.5]], 0.09);
      addFlange([pipeS, pipeY1, -20.0], [0, 0, 1], 0.14, dockFlangeItems);
      addFlange([pipeS, pipeY1, -38.0], [0, 0, 1], 0.14, dockFlangeItems);
      addValve([pipeS, pipeY1, -24.0], [0, 0, 1], dockValveItems);
      addValve([pipeS, pipeY1, -41.2], [0, 0, 1], dockValveItems);
    }
    /* ================================================================ */
    /* TRUCK LOADING BAY & YARD PROPS                                     */
    /* ================================================================ */
    {
      const P = PAD_Y;
      const bayS = 2.4, bayD = 42.6;
      const roofY = P + 5.05;
      // Canopy roof (corrugated tin) on four steel columns.
      addBox(frame, steelDark, 8.1, 0.18, 5.9, bayS, roofY, bayD);
      addBox(frame, corrugatedMat, 8.3, 0.16, 6.1, bayS, roofY + 0.12, bayD);
      addBox(frame, mat(0xcfcbbd, null, { emissive: 0x2a2822, emissiveIntensity: 0.35 }), 7.6, 0.06, 5.4, bayS, roofY - 0.11, bayD);
      [-1.9, 1.9].forEach(function (off) {
        addBox(frame, steelDark, 0.22, 0.12, 0.55, bayS + off, roofY - 0.22, bayD);
        addBox(frame, basic(0xffdf9a), 0.18, 0.04, 0.42, bayS + off, roofY - 0.30, bayD);
      });
      [[-3.65, -2.5], [3.65, -2.5], [-3.65, 2.5], [3.65, 2.5]].forEach(function (c) {
        const s = bayS + c[0], d = bayD + c[1];
        addBox(frame, steelDark, 0.24, 5.0, 0.24, s, P + 2.56, d);
        addBox(frame, concreteMat, 0.62, 0.28, 0.62, s, P + 0.17, d);
        addBox(frame, hazardMat, 0.30, 0.55, 0.30, s, P + 0.55, d);
        gameObstacle(localToWorld(s, d).x, localToWorld(s, d).z, 0.42, P + 0.6, 'refinery canopy');
        addCollider('truck_bay_column', 'column', s, P + 2.5, d, 0.35, 5.0, 0.35, { obstacle: false });
      });
      // Overhead loading arms hanging from canopy.
      [-1.3, 0.3, 1.9].forEach(function (off, idx) {
        const s = bayS + off;
        addCyl(frame, steelMat, 0.075, 0.075, 1.6, 6, s, roofY - 0.95, bayD - 0.6);
        addCyl(frame, steelDark, 0.115, 0.115, 0.68, 8, s, roofY - 1.55, bayD - 0.25, Math.PI / 2, 0, 0);
        addBox(frame, redPaint, 0.18, 0.24, 0.18, s, roofY - 1.55, bayD + 0.08);
        addBox(frame, blackMat, 0.12, 0.46, 0.12, s, roofY - 1.92, bayD + 0.08);
        // Metering boxes on canopy face.
        addBox(frame, steelDark, 0.48, 0.62, 0.24, s, roofY - 1.18, bayD + 1.2);
        addBox(frame, whitePaint, 0.28, 0.22, 0.04, s, roofY - 1.14, bayD + 1.34);
        addCyl(frame, yellowMat, 0.05, 0.05, 0.42, 5, s + 0.16, roofY - 1.58, bayD + 1.34);
      });
      // Grounding cable reel and yellow pipe bollards protecting columns.
      addCyl(frame, steelDark, 0.26, 0.26, 0.36, 8, bayS - 2.9, P + 0.5, bayD + 2.15, 0, 0, Math.PI / 2);
      const bollardItems = [];
      [[-2.7, -2.7], [-0.1, -2.7], [2.6, -2.7], [4.9, -2.7],
       [-2.7, 2.7], [-0.1, 2.7], [2.6, 2.7], [4.9, 2.7]].forEach(function (p) {
        bollardItems.push({ s: bayS + p[0], d: bayD + p[1] });
      });
      makeInstanced(frame, new THREE.CylinderGeometry(0.13, 0.16, 0.95, 8), hazardMat, bollardItems, function (d, it) {
        d.position.set(it.s, P + 0.48, it.d);
      });
      // Fire extinguisher cabinet near truck bay.
      addBox(frame, redPaint, 0.55, 0.72, 0.28, bayS + 4.3, P + 1.25, bayD - 1.2);
      addBox(frame, glassDark, 0.36, 0.35, 0.05, bayS + 4.3, P + 1.32, bayD - 1.36);
    }

    // Drums on wooden pallets (instanced per paint colour).
    {
      const drumBase = PAD_Y + 0.16;
      const palletSpots = [
        { s: -13.0, d: 25.5, yaw: 0.2 }, { s: -13.4, d: 27.6, yaw: -0.1 },
        { s: 14.2, d: 26.9, yaw: 0.4 }, { s: 13.7, d: 38.6, yaw: 0.0 },
        { s: 2.8, d: 27.0, yaw: 0.1 }
      ];
      const drumGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.86, 8);
      const drumItems = { rust: [], blue: [], red: [] };
      palletSpots.forEach(function (p, pi) {
        addBox(frame, woodDark, 1.35, 0.12, 1.15, p.s, PAD_Y + 0.09, p.d, 0, p.yaw, 0);
        const offs = [[-0.34, -0.28], [0.34, -0.28], [-0.34, 0.28], [0.34, 0.28], [0, 0]];
        const n = 4 + (pi % 2);
        for (let i = 0; i < n; i++) {
          const ox = offs[i][0], oz = offs[i][1];
          const c = Math.cos(p.yaw), sn = Math.sin(p.yaw);
          const wx = p.s + ox * c + oz * sn, wz = p.d - ox * sn + oz * c;
          // Leave one slot empty on some pallets.
          if (pi === 2 && i === 1) continue;
          const key = (pi + i) % 3 === 0 ? 'rust' : (pi + i) % 3 === 1 ? 'blue' : 'red';
          drumItems[key].push({ s: wx, d: wz });
        }
      });
      const drumMats = {
        rust: mat(0xffffff, T.corrugated),
        blue: mat(0x315c7c),
        red: mat(0x8d3329)
      };
      Object.keys(drumItems).forEach(function (k) {
        makeInstanced(frame, drumGeo, drumMats[k], drumItems[k], function (d, it) {
          d.position.set(it.s, drumBase + 0.43, it.d);
        });
      });
    }

    // Jersey barriers around yard edges.
    {
      const prof = new THREE.Shape();
      prof.moveTo(-0.32, 0); prof.lineTo(0.32, 0); prof.lineTo(0.26, 0.34);
      prof.lineTo(0.13, 0.56); prof.lineTo(0.13, 0.86); prof.lineTo(-0.13, 0.86);
      prof.lineTo(-0.13, 0.56); prof.lineTo(-0.26, 0.34); prof.closePath();
      const jg = new THREE.ExtrudeGeometry(prof, { depth: 3.1, bevelEnabled: false });
      jg.translate(0, 0, -1.55);
      [[14.9, 28.0, 0.1], [-15.1, 31.5, -0.1], [8.2, 38.8, 1.2], [-2.5, 25.5, 0.8]].forEach(function (b) {
        const m = new THREE.Mesh(jg, concreteMat);
        m.position.set(b[0], PAD_Y + 0.02, b[1]);
        m.rotation.y = b[2];
        frame.add(m);
        gameObstacle(localToWorld(b[0], b[1]).x, localToWorld(b[0], b[1]).z, 0.75, PAD_Y + 0.5, 'refinery barrier');
        addCollider('jersey_barrier', 'barrier', b[0], PAD_Y + 0.45, b[1], 3.1, 0.9, 0.75, { yaw: b[2], obstacle: false });
      });
    }

    // Electrical transformer boxes.
    function addTransformer(s, d, yaw) {
      const P = PAD_Y;
      addBox(frame, concreteMat, 1.65, 0.15, 1.25, s, P + 0.08, d, 0, yaw, 0);
      addBox(frame, steelMat, 1.35, 1.25, 0.95, s, P + 0.78, d, 0, yaw, 0);
      addBox(frame, steelDark, 1.45, 0.12, 1.05, s, P + 1.45, d, 0, yaw, 0);
      for (let i = -1; i <= 1; i++) {
        addCyl(frame, glassDark, 0.075, 0.09, 0.36, 6, s + i * 0.36, P + 1.66, d, 0, yaw, 0);
      }
      addBox(frame, hazardMat, 0.42, 0.32, 0.05, s, P + 1.0, d + 0.51);
      addCollider('transformer_' + s + '_' + d, 'transformer', s, P + 0.85, d, 1.45, 1.7, 1.05, { yaw: yaw, obstacle: true, obstacleRadius: 0.9 });
    }
    addTransformer(15.0, 6.2, 0.05);
    addTransformer(-15.0, 23.5, -0.08);

    // Fire extinguisher cabinets / extinguishers at key spots.
    [[-1.5, 24.0], [14.6, 14.0], [-14.9, 39.0]].forEach(function (p) {
      addBox(frame, redPaint, 0.46, 0.9, 0.22, p[0], PAD_Y + 1.05, p[1]);
      addBox(frame, glassDark, 0.28, 0.30, 0.04, p[0], PAD_Y + 1.28, p[1] + 0.12);
      addBox(frame, whitePaint, 0.24, 0.18, 0.05, p[0], PAD_Y + 0.84, p[1] + 0.12);
    });

    // Gravel clumps / rubble instanced around edges and bases.
    {
      const clumpGeo = new THREE.IcosahedronGeometry(1, 0);
      const clumps = [];
      const spots = [
        [-15.3, 4.0], [-15.0, 9.0], [-15.2, 16.0], [-15.1, 29.0], [-14.8, 34.0], [-15.2, 42.0],
        [15.3, 4.2], [15.2, 10.0], [15.1, 18.0], [15.4, 24.0], [15.2, 31.0], [15.3, 39.0], [15.1, 47.0],
        [-4.2, 2.5], [4.2, 2.6], [-6.0, 4.0], [8.0, 3.2], [11.0, 5.0], [-12.0, 33.5], [-5.5, 35.5],
        [10.5, 46.0], [-1.2, 48.0], [14.0, 21.0], [-14.0, 30.0]
      ];
      spots.forEach(function (p, i) {
        for (let k = 0; k < 4; k++) {
          clumps.push({
            s: p[0] + (rng() - 0.5) * 1.2,
            d: p[1] + (rng() - 0.5) * 1.2,
            sc: 0.12 + rng() * 0.24,
            yaw: rng() * Math.PI * 2
          });
        }
      });
      const clumpMat = mat(0x817a6f);
      makeInstanced(frame, clumpGeo, clumpMat, clumps, function (d, it) {
        d.position.set(it.s, PAD_Y + it.sc * 0.35, it.d);
        d.rotation.set(0, it.yaw, 0);
        d.scale.set(it.sc * 1.3, it.sc * 0.65, it.sc);
      });
    }

    /* ================================================================ */
    /* 50 m DOCK: TRESTLE, T-HEAD, PILINGS, MANIFOLD                      */
    /* ================================================================ */
    const pilingItems = [];
    const braceItems = [];
    const dockRailPosts = [];
    const dockLightPoles = [];
    function addPiling(x, z, topY, bottomY, radius, materialKey, yaw) {
      pilingItems.push({
        s: x, d: z, y: (topY + bottomY) * 0.5, h: topY - bottomY,
        r: radius || 0.24, key: materialKey || 'wood', rot: yaw || 0
      });
    }
    function addBrace(a, b, thickness) {
      const va = new THREE.Vector3(a[0], a[1], a[2]);
      const vb = new THREE.Vector3(b[0], b[1], b[2]);
      const dir = vb.clone().sub(va);
      const len = dir.length() || 0.01;
      braceItems.push({
        mid: va.add(vb).multiplyScalar(0.5),
        q: new THREE.Quaternion().setFromUnitVectors(VY, dir.multiplyScalar(1 / len)),
        len: len, t: thickness || 0.10
      });
    }

    // Dock trestle deck (d=-4 to -43) and T-head deck (d=-43 to -50).
    {
      const deckMat = woodMat;
      // Main deck planks across the trestle (instanced).
      const plankItems = [];
      for (let d = -4.1; d > -43.2; d -= 0.46) {
        plankItems.push({ s: 0, d: d, w: 4.0, len: 0.40, y: DECK_Y - 0.07, h: 0.14 });
      }
      // T-head deck planks spanning wide platform.
      for (let d = -43.2; d > -49.95; d -= 0.46) {
        plankItems.push({ s: 0, d: d, w: 12.0, len: 0.40, y: DECK_Y - 0.07, h: 0.14 });
      }
      const plankGeo = new THREE.BoxGeometry(1, 1, 1);
      makeInstanced(dockFrame, plankGeo, deckMat, plankItems, function (d, it) {
        d.position.set(it.s, it.y, it.d);
        d.scale.set(it.w, it.h, it.len);
      });
      // Central steel-grating walkway strip over the trestle.
      addBox(dockFrame, grateMat, 1.35, 0.06, 39.0, 0, DECK_Y + 0.015, -23.5);
      // Steel stringers and cross-beams underneath.
      [-1.7, -0.55, 0.55, 1.7].forEach(function (s) {
        addBox(dockFrame, steelDark, 0.16, 0.24, 39.0, s, DECK_Y - 0.25, -23.5);
      });
      for (let d = -42; d <= -4; d += 4.4) {
        addBox(dockFrame, steelDark, 4.3, 0.2, 0.2, 0, DECK_Y - 0.36, d);
      }
      // T-head steel underframe.
      [-5.7, -2.8, 0, 2.8, 5.7].forEach(function (s) {
        addBox(dockFrame, steelDark, 0.2, 0.34, 7.1, s, DECK_Y - 0.28, -46.5);
      });
      [-49.5, -46.5, -43.6].forEach(function (d) {
        addBox(dockFrame, steelDark, 12.1, 0.24, 0.22, 0, DECK_Y - 0.36, d);
      });
      // Yellow safety curbs along edges (trestle and T-head).
      [-1.95, 1.95].forEach(function (s) {
        addBox(dockFrame, yellowMat, 0.16, 0.22, 39.1, s, DECK_Y + 0.09, -23.55);
      });
      addBox(dockFrame, yellowMat, 12.0, 0.22, 0.16, 0, DECK_Y + 0.09, -43.25);
      addBox(dockFrame, yellowMat, 11.8, 0.22, 0.16, 0, DECK_Y + 0.09, -49.9);
      [-5.95, 5.95].forEach(function (s) {
        addBox(dockFrame, yellowMat, 0.16, 0.22, 6.6, s, DECK_Y + 0.09, -46.55);
      });
      // Concrete / steel collars & ramp transition from yard.
      addBox(dockFrame, concreteMat, 3.8, 0.28, 1.6, 0, PAD_Y + 0.12, 0.25);
      // Sloped ramp from yard pad (y=PAD_Y at d=0) down to trestle (DECK_Y at d=-4).
      {
        const rampLen = Math.hypot(4.0, PAD_Y - DECK_Y);
        const ramp = addBox(dockFrame, woodMat, 3.8, 0.16, rampLen, 0, (PAD_Y + DECK_Y) * 0.5 - 0.02, -2.0);
        ramp.rotation.x = Math.atan2(PAD_Y - DECK_Y, 4.0);
        // Ramp side stringers.
        [-1.8, 1.8].forEach(function (s) {
          addBox(dockFrame, steelDark, 0.12, 0.24, rampLen, s, (PAD_Y + DECK_Y) * 0.5 - 0.16, -2.0).rotation.x = ramp.rotation.x;
        });
      }
      // Trestle and T-head railings.
      const railMat = steelLight;
      function addDockRailRun(s0, d0, s1, d1, baseY) {
        const len = Math.hypot(s1 - s0, d1 - d0);
        const n = Math.max(1, Math.round(len / 2.4));
        for (let i = 0; i <= n; i++) {
          const t = i / n, s = s0 + (s1 - s0) * t, d = d0 + (d1 - d0) * t;
          dockRailPosts.push({ s: s, d: d, y: baseY + 0.55, h: 1.1 });
        }
        const cx = (s0 + s1) * 0.5, cd = (d0 + d1) * 0.5;
        const yaw = Math.atan2(s1 - s0, d1 - d0) - Math.PI / 2;
        [baseY + 1.08, baseY + 0.58].forEach(function (yy) {
          addBox(dockFrame, railMat, len + 0.06, 0.055, 0.055, cx, yy, cd, 0, yaw, 0);
        });
      }
      // Trestle rails (both sides), leaving small gap at T-head junction.
      addDockRailRun(-1.92, -4.1, -1.92, -43.2, DECK_Y);
      addDockRailRun(1.92, -4.1, 1.92, -43.2, DECK_Y);
      // T-head perimeter rails (leave berth/fender face front partially open at corners).
      addDockRailRun(-5.9, -43.3, -5.9, -49.8, DECK_Y);
      addDockRailRun(5.9, -43.3, 5.9, -49.8, DECK_Y);
      addDockRailRun(-5.9, -49.8, 5.9, -49.8, DECK_Y);
      // Posts for rails (instanced).
      makeInstanced(dockFrame, new THREE.CylinderGeometry(0.055, 0.065, 1, 6), railMat, dockRailPosts, function (d, it) {
        d.position.set(it.s, it.y, it.d);
        d.scale.set(1, it.h, 1);
      });
      // Deck collider boxes: trestle and T-head.
      addCollider('dock_trestle_deck', 'dock_deck', 0, DECK_Y - 0.15, -23.6 * DOCK_K, 4.0, 0.35, 39.2 * DOCK_K, { obstacle: false });
      addCollider('dock_t_head_deck', 'dock_deck', 0, DECK_Y - 0.15, -46.6 * DOCK_K, 12.0, 0.35, 6.9 * DOCK_K, { obstacle: false });
    }

    // Pilings and cross bracing along trestle + T-head.
    {
      for (let d = -5.2; d >= -42.5; d -= 5.2) {
        [-1.65, 1.65].forEach(function (s) {
          addPiling(s, d, DECK_Y - 0.32, -5.4, 0.24, 'wood');
          addPiling(s, d + 0.45, DECK_Y - 0.32, -5.4, 0.18, 'steel');
        });
        // X bracing between piles under deck.
        addBrace([-1.65, DECK_Y - 0.5, d], [1.65, -1.8, d + 0.7], 0.09);
        addBrace([1.65, DECK_Y - 0.5, d], [-1.65, -1.8, d + 0.7], 0.09);
        addBrace([-1.65, -1.8, d], [-1.65, -1.8, d - 5.0], 0.08);
        addBrace([1.65, -1.8, d], [1.65, -1.8, d - 5.0], 0.08);
      }
      // T-head grid piles.
      [-5.5, -2.75, 0, 2.75, 5.5].forEach(function (s) {
        [-49.3, -46.4, -43.7].forEach(function (d) {
          addPiling(s, d, DECK_Y - 0.34, -5.4, 0.25, 'wood');
          addPiling(s + 0.32, d + 0.22, DECK_Y - 0.34, -5.4, 0.17, 'steel');
        });
      });
      [-5.5, 0, 5.5].forEach(function (s) {
        addBrace([s, DECK_Y - 0.5, -49.3], [s + 2.75, -2.0, -46.4], 0.10);
        addBrace([s + 2.75, DECK_Y - 0.5, -49.3], [s, -2.0, -46.4], 0.10);
      });
      makeInstanced(dockFrame, new THREE.CylinderGeometry(1, 1, 1, 7), pilingWood, pilingItems.filter(x => x.key === 'wood'), function (d, it) {
        d.position.set(it.s, it.y, it.d); d.rotation.set(0, it.rot, 0); d.scale.set(it.r, it.h, it.r);
      });
      makeInstanced(dockFrame, new THREE.CylinderGeometry(1, 1, 1, 6), pilingSteel, pilingItems.filter(x => x.key === 'steel'), function (d, it) {
        d.position.set(it.s, it.y, it.d); d.rotation.set(0, it.rot, 0); d.scale.set(it.r, it.h, it.r);
      });
      makeInstanced(dockFrame, new THREE.BoxGeometry(1, 1, 1), steelDark, braceItems, function (d, it) {
        d.position.copy(it.mid); d.quaternion.copy(it.q); d.scale.set(it.t, it.len, it.t);
      });
      // Piling colliders (grouped per bent).
      for (let d = -6; d >= -49; d -= 7) {
        addCollider('dock_piling_bent', 'pilings', 0, -1.8, d * DOCK_K, 4.2, 7.5, 0.9 * DOCK_K, { obstacle: false });
      }
    }

    // Mooring dolphins with catwalks, cables, bollards, navigation beacons.
    const navLights = [];
    [-7.65, 7.65].forEach(function (ds, idx) {
      const dd = -46.5;
      const topY = DECK_Y + 0.9;
      // 4-pile timber cluster braced with steel cable wraps.
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2 + 0.4;
        addPiling(ds + Math.cos(a) * 0.82, dd + Math.sin(a) * 0.82, topY + 0.12, -5.4, 0.34, 'wood');
      }
      addPiling(ds, dd, topY, -5.4, 0.34, 'steel');
      // Diagonal steel bracing under the cap.
      addBrace([ds - 0.82, DECK_Y - 0.1, dd - 0.82], [ds + 0.82, 0.1, dd + 0.82], 0.12);
      addBrace([ds + 0.82, DECK_Y - 0.1, dd - 0.82], [ds - 0.82, 0.1, dd + 0.82], 0.12);
      // Steel cable wraps.
      for (let k = 0; k < 4; k++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.055, 4, 10), steelLight);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(ds, DECK_Y - 0.55 + k * 0.38, dd);
        dockFrame.add(ring);
      }
      // Timber cap + cast-iron mooring bollard.
      addBox(dockFrame, woodMat, 2.25, 0.22, 2.25, ds, topY + 0.08, dd);
      addBox(dockFrame, woodMat, 2.45, 0.12, 0.32, ds, topY - 0.06, dd - 0.95);
      addBox(dockFrame, woodMat, 2.45, 0.12, 0.32, ds, topY - 0.06, dd + 0.95);
      addCyl(dockFrame, blackMat, 0.25, 0.34, 0.58, 8, ds, topY + 0.46, dd);
      addCyl(dockFrame, blackMat, 0.38, 0.38, 0.13, 8, ds, topY + 0.77, dd);
      addBox(dockFrame, rustMat, 0.34, 0.18, 0.34, ds, topY + 0.25, dd);
      // Flashing marine navigation beacon on a short staff.
      addCyl(dockFrame, steelDark, 0.045, 0.055, 1.3, 5, ds + (idx === 0 ? -0.55 : 0.55), topY + 0.65, dd + 0.4);
      const isRed = idx === 0;
      const lightColor = isRed ? 0xff3c2a : 0xffb537;
      const navMat = basic(lightColor);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), navMat);
      lamp.position.set(ds + (idx === 0 ? -0.55 : 0.55), topY + 1.35, dd + 0.4);
      dockFrame.add(lamp);
      const halo = new THREE.Mesh(new THREE.SphereGeometry(0.29, 8, 6), basic(lightColor, { transparent: true, opacity: 0.18, additive: true, depthWrite: false }));
      halo.position.copy(lamp.position);
      dockFrame.add(halo);
      navLights.push({ mat: navMat, haloMat: halo.material, color: isRed ? [1.0, 0.18, 0.10] : [1.0, 0.66, 0.17], phase: idx * 1.7 });
      // Narrow catwalk to T-head.
      const cwS0 = idx === 0 ? -6.0 : 6.0;
      const cwS1 = idx === 0 ? ds + 0.6 : ds - 0.6;
      const cwLen = Math.abs(cwS1 - cwS0) + 0.3;
      const cw = addBox(dockFrame, woodMat, Math.max(0.9, cwLen), 0.12, 1.1, (cwS0 + cwS1) * 0.5, DECK_Y - 0.1, dd);
      [-0.48, 0.48].forEach(function (off) {
        addBox(dockFrame, steelLight, Math.max(0.9, cwLen), 0.05, 0.05, (cwS0 + cwS1) * 0.5, DECK_Y + 0.85, dd + off);
        addCyl(dockFrame, steelLight, 0.04, 0.04, 0.95, 5, (cwS0 + cwS1) * 0.5, DECK_Y + 0.4, dd + off);
      });
      addCollider('mooring_dolphin_' + idx, 'piling', ds, 0.2, dd * DOCK_K, 2.1, 8.2, 2.1 * DOCK_K, { obstacle: false });
    });

    // T-head raised central manifold platform, loading arms, davits, valves.
    const dockAnchorPoints = {};
    {
      const platY = DECK_Y + 0.42;
      addBox(dockFrame, grateMat, 4.6, 0.14, 4.6, 0, platY, -46.5);
      addBox(dockFrame, steelDark, 4.7, 0.38, 0.12, 0, platY - 0.25, -44.25);
      [-2.1, 2.1].forEach(function (s) {
        addBox(dockFrame, steelDark, 0.12, 0.42, 4.4, s, platY - 0.25, -46.5);
      });
      // Small access steps on each side (low-poly).
      [-1, 1].forEach(function (side) {
        addBox(dockFrame, grateMat, 1.2, 0.12, 0.6, side * 2.8, DECK_Y + 0.25, -46.5);
      });
      // Raised manifold pipes + pressure gauge boxes + drip pans.
      pipeRun('silver', [[-1.4, platY + 0.45, -44.4], [-1.4, platY + 0.45, -48.1]], 0.17, dockPipeBatches);
      pipeRun('silver', [[-1.4, platY + 0.45, -45.8], [1.4, platY + 0.45, -45.8]], 0.16, dockPipeBatches);
      pipeRun('red', [[0.9, platY + 0.30, -44.5], [0.9, platY + 0.30, -47.9]], 0.11, dockPipeBatches);
      pipeRun('yellow', [[1.35, platY + 0.55, -44.5], [1.35, platY + 0.55, -47.7]], 0.09, dockPipeBatches);
      addFlange([-1.4, platY + 0.45, -45.8], [0, 0, 1], 0.16, dockFlangeItems);
      addValve([-1.4, platY + 0.45, -46.9], [0, 0, 1], dockValveItems);
      addValve([0.9, platY + 0.30, -45.0], [0, 0, 1], dockValveItems);
      addValve([1.35, platY + 0.55, -47.0], [0, 0, 1], dockValveItems);
    // Build instanced pipe segments, flanges and handwheel valves.
    {
      const tubeGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, false);
      Object.keys(pipeBatches).forEach(function (key) {
        const arr = pipeBatches[key];
        if (!arr.length) return;
        makeInstanced(frame, tubeGeo, pipeMats[key], arr, function (d, it) {
          const dir = _v1.subVectors(it.b, it.a);
          const len = dir.length() || 0.001;
          d.position.copy(it.a).addScaledVector(dir, 0.5);
          d.quaternion.setFromUnitVectors(VY, dir.multiplyScalar(1 / len));
          d.scale.set(it.r, len, it.r);
        });
      });
      const flangeGeo = new THREE.BoxGeometry(1, 1, 1);
      makeInstanced(frame, flangeGeo, flangeMat, flangeItems, function (d, it) {
        d.position.copy(it.p); d.quaternion.copy(it.q); d.scale.set(it.r * 2.2, it.len, it.r * 2.2);
      });
      const valveGeo = new THREE.TorusGeometry(0.21, 0.045, 4, 8);
      makeInstanced(frame, valveGeo, valveMat, valveItems, function (d, it) {
        d.position.copy(it.p); d.quaternion.copy(it.q); d.scale.setScalar(it.r);
      });
      // Dock manifold pipes/flanges/valves compressed with dockFrame.
      Object.keys(dockPipeBatches).forEach(function (key) {
        const arr = dockPipeBatches[key];
        if (!arr.length) return;
        makeInstanced(dockFrame, tubeGeo, pipeMats[key], arr, function (d, it) {
          const dir = _v1.subVectors(it.b, it.a);
          const len = dir.length() || 0.001;
          d.position.copy(it.a).addScaledVector(dir, 0.5);
          d.quaternion.setFromUnitVectors(VY, dir.multiplyScalar(1 / len));
          d.scale.set(it.r, len, it.r);
        });
      });
      makeInstanced(dockFrame, flangeGeo, flangeMat, dockFlangeItems, function (d, it) {
        d.position.copy(it.p); d.quaternion.copy(it.q); d.scale.set(it.r * 2.2, it.len, it.r * 2.2);
      });
      makeInstanced(dockFrame, valveGeo, valveMat, dockValveItems, function (d, it) {
        d.position.copy(it.p); d.quaternion.copy(it.q); d.scale.setScalar(it.r);
      });
    }

      // Drip pans beneath connections.
      addBox(dockFrame, steelDark, 3.6, 0.08, 1.8, -0.2, platY + 0.04, -45.7);
      addBox(dockFrame, steelDark, 1.8, 0.08, 1.2, -1.15, platY + 0.05, -49.0);
      // Pressure gauge boxes on posts.
      [[-1.9, -44.9], [1.9, -47.3]].forEach(function (p) {
        addBox(dockFrame, steelDark, 0.5, 0.65, 0.28, p[0], platY + 0.9, p[1]);
        addCyl(dockFrame, whitePaint, 0.16, 0.16, 0.05, 8, p[0], platY + 0.98, p[1] + 0.17, Math.PI / 2, 0, 0);
        addBox(dockFrame, redPaint, 0.04, 0.13, 0.05, p[0] + 0.02, platY + 1.0, p[1] + 0.21, 0, 0, 0.6);
      });
      // Articulated marine loading arms / cantilevered hose-handling davit cranes.
      const armTips = [];
      [-0.9, 0.7].forEach(function (as, idx) {
        const baseS = as, baseD = -48.2;
        addCyl(dockFrame, steelDark, 0.22, 0.26, 1.25, 8, baseS, platY + 0.62, baseD);
        addCyl(dockFrame, steelLight, 0.17, 0.17, 2.4, 8, baseS, platY + 1.95, baseD - 0.6, Math.PI / 2 - 0.45, 0, 0);
        addCyl(dockFrame, steelLight, 0.14, 0.14, 2.2, 8, baseS, platY + 2.35, baseD - 2.25, Math.PI / 2 - 0.16, 0, 0);
        addCyl(dockFrame, steelDark, 0.13, 0.13, 0.4, 8, baseS, platY + 2.45, baseD - 2.25);
        addCyl(dockFrame, blackMat, 0.11, 0.08, 0.65, 8, baseS, platY + 2.08, baseD - 2.25);
        addCyl(dockFrame, redPaint, 0.24, 0.24, 0.1, 8, baseS + 0.22, platY + 1.8, baseD - 1.1, 0, 0, Math.PI / 2);
        // Davit crane post & boom behind manifold.
        addCyl(dockFrame, yellowMat, 0.11, 0.13, 2.6, 8, baseS - 0.85, platY + 1.3, baseD + 0.2);
        addCyl(dockFrame, yellowMat, 0.09, 0.09, 2.3, 6, baseS - 0.85, platY + 2.65, baseD - 0.8, Math.PI / 2 - 0.34, 0, 0);
        addCyl(dockFrame, steelDark, 0.035, 0.035, 0.85, 4, baseS - 0.85, platY + 2.05, baseD - 1.85);
        dockAnchorPoints['arm' + idx] = { x: baseS, y: platY + 2.65, z: (baseD - 2.25) * DOCK_K };
        armTips.push(dockAnchorPoints['arm' + idx]);
      });
      // Manifold platform collider (deck).
      addCollider('manifold_platform', 'dock_deck', 0, platY - 0.12, -46.5 * DOCK_K, 4.8, 0.4, 4.8 * DOCK_K, { obstacle: false });
      // Hanging D-fenders and tire bumpers on west berthing face (z=-50).
      for (let s = -5.0; s <= 5.0; s += 2.0) {
        const f = addBox(dockFrame, fenderMat, 0.35, 0.7, 0.28, s, DECK_Y - 0.42, -50.14);
        f.rotation.x = 0.08;
        addCyl(dockFrame, steelDark, 0.10, 0.10, 1.6, 5, s, DECK_Y - 0.8, -50.08);
        if (Math.abs(s) < 4.5) {
          const tire = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.16, 5, 8), fenderMat);
          tire.position.set(s + 0.9, DECK_Y - 0.55, -50.24);
          tire.rotation.y = Math.PI / 2;
          dockFrame.add(tire);
        }
      }
      // Life rings (orange) on T-head rails.
      [[-5.9, -45.2, -5.8], [5.9, -45.2, 5.8], [5.9, -47.8, 5.8]].forEach(function (p) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.085, 5, 10), orangeMat);
        ring.position.set(p[0] + Math.sign(p[2]) * 0.08, DECK_Y + 0.85, p[1]);
        ring.rotation.y = Math.PI / 2;
        dockFrame.add(ring);
      });
      // Red fire-hose cabinet on T-head near platform.
      addBox(dockFrame, redPaint, 0.75, 0.9, 0.38, 5.0, DECK_Y + 0.65, -45.0);
      addBox(dockFrame, glassDark, 0.48, 0.38, 0.05, 5.0, DECK_Y + 0.82, -44.79);
      addBox(dockFrame, whitePaint, 0.5, 0.16, 0.06, 5.0, DECK_Y + 0.40, -44.78);
      // Dock ladder down to water.
      [1.55, 2.25].forEach(function (sx) {
        addBox(dockFrame, steelLight, 0.05, 2.6, 0.05, sx, 0.25, -43.45);
      });
      for (let yy = -0.8; yy < 1.5; yy += 0.42) addBox(dockFrame, steelLight, 0.7, 0.04, 0.04, 1.9, yy, -43.45);
      // Dock marine light stanchions.
      [[-1.8, -15], [1.8, -24], [-1.8, -34], [1.8, -42.5], [-5.6, -49.5], [5.6, -49.5]].forEach(function (p) {
        addCyl(dockFrame, steelDark, 0.075, 0.09, 3.4, 6, p[0], DECK_Y + 1.7, p[1]);
        addBox(dockFrame, basic(0xffdfa0), 0.32, 0.18, 0.32, p[0], DECK_Y + 3.48, p[1]);
        addCyl(dockFrame, steelDark, 0.24, 0.13, 0.24, 6, p[0], DECK_Y + 3.72, p[1]);
      });
    }
    dockAnchorPoints.bollards = [
      { x: -5.1, y: DECK_Y + 0.55, z: -49.4 * DOCK_K }, { x: 5.1, y: DECK_Y + 0.55, z: -49.4 * DOCK_K },
      { x: -5.5, y: DECK_Y + 0.55, z: -44.1 * DOCK_K }, { x: 5.5, y: DECK_Y + 0.55, z: -44.1 * DOCK_K }
    ];
    // T-head deck bollards.
    [-5.1, 5.1].forEach(function (s) {
      [-49.3, -44.0].forEach(function (d) {
        addCyl(dockFrame, blackMat, 0.19, 0.25, 0.46, 8, s, DECK_Y + 0.24, d);
        addCyl(dockFrame, blackMat, 0.28, 0.28, 0.11, 8, s, DECK_Y + 0.48, d);
      });
    });

    // Mooring dolphins and dock lighting pools also count as docked structures.

    /* ================================================================ */
    /* MOORED VESSELS, HAWSERS, HOSES                                     */
    /* ================================================================ */
    const vesselState = { tanker: null, barge: null, hawsers: [], hoseSegs: [], radar: null };

    // Helper: low-poly ship hull along local X (length), beam along Z.
    function buildTanker() {
      const g = new THREE.Group();
      g.name = 'OilTanker';
      // Hull ribs/stations: [x, halfBeamFactor]
      const stations = [
        [-18.0, 0.34], [-17.2, 0.62], [-15.8, 0.86], [-13.4, 1.0], [-8.0, 1.0],
        [-2.0, 1.0], [4.0, 1.0], [9.0, 1.0], [12.8, 0.94], [15.2, 0.80],
        [17.0, 0.55], [17.8, 0.27], [18.0, 0.06]
      ];
      const beamHalf = 3.65, deckY = 1.35, bottomY = -0.92, paintLineY = 0.98;
      // Build two hull meshes: weathered red lower hull, black upper strake.
      function hullGeometry(lower) {
        const positions = [], normals = [];
        function ring(x, wf) {
          const w = beamHalf * wf;
          if (lower) {
            return [
              [-w, paintLineY], [-w * 0.76, -0.24], [0, bottomY], [w * 0.76, -0.24], [w, paintLineY]
            ].map(function (p) { return [x, p[1], p[0]]; });
          }
          return [
            [-w, paintLineY], [-w, deckY], [w, deckY], [w, paintLineY]
          ].map(function (p) { return [x, p[1], p[0]]; });
        }
        function addQuad(a, b, c, d) {
          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
          const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
          // Ring winding is clockwise when viewed from outside; reverse it.
          [a, d, c, a, c, b].forEach(function (p) {
            positions.push(p[0], p[1], p[2]); normals.push(-nx, -ny, -nz);
          });
        }
        function addTri(a, b, c) {
          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
          const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
          let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
          [a, c, b].forEach(function (p) { positions.push(p[0], p[1], p[2]); normals.push(-nx, -ny, -nz); });
        }
        const rings = stations.map(function (st) { return ring(st[0], st[1]); });
        for (let i = 0; i < rings.length - 1; i++) {
          const r0 = rings[i], r1 = rings[i + 1];
          const n = r0.length;
          for (let k = 0; k < n; k++) {
            const k2 = (k + 1) % n;
            // Connect starboard/port sides; ring orientation is consistent around the section.
            addQuad(r0[k], r1[k], r1[k2], r0[k2]);
          }
        }
        // Bow tip closure and stern transom.
        const s0 = rings[0], sN = rings[rings.length - 1];
        const c0 = [stations[0][0], lower ? 0.1 : 0.9, 0];
        const cN = [stations[stations.length - 1][0], lower ? 0.1 : 0.9, 0];
        for (let k = 0; k < s0.length; k++) {
          const k2 = (k + 1) % s0.length;
          addTri(c0, s0[k], s0[k2]);
          addTri(cN, sN[k2], sN[k]);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        // Simple planar UV so nearest textures don't error.
        const uv = [];
        for (let i = 0; i < positions.length; i += 3) uv.push((positions[i] + 18) / 36, (positions[i + 1] + 1) / 2.4);
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.computeBoundingSphere();
        return geo;
      }
      const lower = new THREE.Mesh(hullGeometry(true), hullRedMat);
      const upper = new THREE.Mesh(hullGeometry(false), hullBlackMat);
      g.add(lower, upper);
      // Deck plate.
      const deckShape = new THREE.Shape();
      stations.forEach(function (st, i) {
        if (i === 0) deckShape.moveTo(st[0], beamHalf * st[1]);
        else deckShape.lineTo(st[0], beamHalf * st[1]);
      });
      for (let i = stations.length - 1; i >= 0; i--) {
        deckShape.lineTo(stations[i][0], -beamHalf * stations[i][1]);
      }
      const deckGeo = new THREE.ShapeGeometry(deckShape);
      deckGeo.rotateX(-Math.PI / 2);
      const deck = new THREE.Mesh(deckGeo, steelDark);
      deck.position.y = deckY + 0.005;
      g.add(deck);
      // Black bulwark cap strips along deck edge.
      stations.forEach(function (st, i) {
        if (i === stations.length - 1) return;
        const a = stations[i], b = stations[i + 1];
        const len = Math.hypot(b[0] - a[0], (b[1] - a[1]) * beamHalf);
        const yaw = Math.atan2((a[1] - b[1]) * beamHalf, b[0] - a[0]);
        [-1, 1].forEach(function (side) {
          const z = side * (beamHalf * a[1] + beamHalf * b[1]) * 0.5;
          const bar = addBox(g, blackMat, len + 0.05, 0.28, 0.16, (a[0] + b[0]) * 0.5, deckY + 0.14, z, 0, yaw, 0);
        });
      });
      // Deck hatches and tank manifold piping.
      for (let i = 0; i < 4; i++) {
        const x = -8.0 + i * 4.1;
        addCyl(g, steelDark, 1.15, 1.22, 0.28, 8, x, deckY + 0.2, 0);
        addCyl(g, steelMat, 1.24, 1.24, 0.10, 8, x, deckY + 0.38, 0);
        addBox(g, blackMat, 1.6, 0.07, 0.18, x, deckY + 0.47, 0);
      }
      // Longitudinal deck pipelines.
      [-1.75, 1.75].forEach(function (z) {
        addCyl(g, steelLight, 0.13, 0.13, 12.0, 6, -1.0, deckY + 0.36, z, 0, 0, Math.PI / 2);
        addCyl(g, steelDark, 0.18, 0.18, 0.4, 6, -6.8, deckY + 0.3, z, 0, 0, Math.PI / 2);
      });
      addCyl(g, redPaint, 0.12, 0.12, 5.0, 6, -1.0, deckY + 0.36, 0, 0, 0, Math.PI / 2);
      // Midship cargo manifold with vertical riser and valves.
      [-0.9, 0.7].forEach(function (x, idx) {
        addCyl(g, steelLight, 0.16, 0.16, 1.15, 8, x, deckY + 0.55, 1.55);
        addCyl(g, steelDark, 0.18, 0.18, 0.55, 8, x, deckY + 1.15, 2.1, Math.PI / 2, 0, 0);
        addCyl(g, redPaint, 0.26, 0.26, 0.12, 8, x, deckY + 0.78, 2.4, Math.PI / 2, 0, 0);
        addBox(g, steelDark, 0.32, 0.26, 0.45, x, deckY + 0.75, 2.28);
      });
      // Aft white superstructure (multi-deck) + wheelhouse + funnel + radar mast.
      const supX = -13.7, supY = deckY;
      addBox(g, whitePaint, 4.6, 3.25, 5.0, supX, supY + 1.625, 0);
      addBox(g, whitePaint, 3.0, 1.72, 4.15, supX - 0.35, supY + 4.12, 0);
      addBox(g, whitePaint, 3.35, 0.18, 4.55, supX - 0.35, supY + 5.02, 0);
      // Bridge wings.
      addBox(g, whitePaint, 1.25, 0.28, 6.15, supX + 0.9, supY + 4.05, 0);
      // Wheelhouse window bands (glowing warm slightly).
      [-1, 1].forEach(function (side) {
        addBox(g, glassDark, 2.35, 0.62, 0.06, supX - 0.35, supY + 4.25, side * 2.09);
        addBox(g, glassGlow, 0.06, 0.65, 0.8, supX + 1.18, supY + 4.2, side * 0.9);
        addBox(g, glassGlow, 0.06, 0.55, 0.7, supX - 1.88, supY + 2.0, side * 1.3);
        addBox(g, glassDark, 1.25, 0.5, 0.06, supX + 0.6, supY + 2.0, side * 2.52);
        // Railings around superstructure top.
        addBox(g, steelLight, 2.9, 0.05, 0.05, supX - 0.35, supY + 5.75, side * 1.95);
      });
      addBox(g, glassDark, 0.06, 0.65, 2.8, supX + 1.18, supY + 4.25, 0);
      // Funnel.
      addCyl(g, blackMat, 0.62, 0.7, 2.35, 8, supX + 1.5, supY + 6.05, 0);
      addCyl(g, redPaint, 0.64, 0.66, 0.42, 8, supX + 1.5, supY + 6.85, 0);
      addCyl(g, blackMat, 0.58, 0.6, 0.38, 8, supX + 1.5, supY + 7.3, 0);
      // Radar mast and crossbar.
      addCyl(g, steelLight, 0.07, 0.1, 3.3, 6, supX - 0.7, supY + 6.55, 0);
      addBox(g, steelLight, 0.07, 0.07, 2.5, supX - 0.7, supY + 7.35, 0);
      const radar = addBox(g, whitePaint, 0.34, 0.18, 1.5, supX - 0.7, supY + 7.85, 0);
      g.userData.radar = radar;
      addCyl(g, basic(0xff3c2a), 0.08, 0.08, 0.16, 6, supX - 0.7, supY + 8.32, 0);
      // Deck safety railings (posts + top rails along both sides).
      for (let x = -15; x <= 15.5; x += 4.2) {
        [-1, 1].forEach(function (side) {
          const wF = (function () {
            for (let i = 0; i < stations.length - 1; i++) {
              if (x >= stations[i][0] && x <= stations[i + 1][0]) {
                const t = (x - stations[i][0]) / (stations[i + 1][0] - stations[i][0]);
                return stations[i][1] + (stations[i + 1][1] - stations[i][1]) * t;
              }
            }
            return 0.2;
          })();
          addCyl(g, steelLight, 0.035, 0.035, 0.85, 4, x, deckY + 0.46, side * (beamHalf * wF - 0.1));
        });
      }
      [-1, 1].forEach(function (side) {
        addBox(g, steelLight, 33.4, 0.055, 0.055, -0.2, deckY + 0.9, side * (beamHalf - 0.1));
      });
      // Bow anchor windlass + bollards.
      addBox(g, steelDark, 1.3, 0.6, 1.0, 14.6, deckY + 0.35, 0);
      addCyl(g, steelDark, 0.32, 0.32, 0.75, 8, 15.1, deckY + 0.66, 0, 0, 0, Math.PI / 2);
      [[-16.8, -1.6], [-16.8, 1.6], [16.7, -0.9], [16.7, 0.9]].forEach(function (b) {
        addCyl(g, blackMat, 0.16, 0.2, 0.42, 6, b[0], deckY + 0.22, b[1]);
      });
      // Hatches/coamings for foreground silhouette.
      addBox(g, rustMat, 0.25, 0.65, 0.2, 12.0, deckY + 0.32, -1.8);
      return { group: g, radar: radar };
    }

    // Primary vessel: 36 m weathered red/black coastal tanker.
    {
      const tanker = buildTanker();
      const grp = tanker.group;
      grp.position.set(0, 0, TANKER_MOOR_D);
      frame.add(grp);
      vesselState.tanker = {
        group: grp,
        radar: tanker.radar,
        base: { x: 0, y: 0, z: TANKER_MOOR_D },
        phase: 0.4,
        anchors: {
          hoseA: new THREE.Vector3(-0.9, 2.45, 2.55),
          hoseB: new THREE.Vector3(0.7, 2.45, 2.55),
          bow: new THREE.Vector3(16.5, 1.85, 1.0),
          stern: new THREE.Vector3(-16.6, 1.85, 1.0),
          springFwd: new THREE.Vector3(7.2, 1.75, 3.55),
          springAft: new THREE.Vector3(-7.4, 1.75, 3.55)
        }
      };
      addCollider('moored_oil_tanker', 'vessel', 0, 0.6, TANKER_MOOR_D, 36.0, 3.6, 7.6, { obstacle: false });
    }

    // Dynamic anchored hawsers (thin cylinder segments updated each frame).
    const unitBeamGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, false);
    function makeHawser(dockS, dockY, dockD, vessel, anchorKey, radius) {
      const mesh = new THREE.Mesh(unitBeamGeo, hawserMat);
      mesh.userData.dynamic = true;
      frame.add(mesh);
      const h = {
        mesh: mesh,
        a: new THREE.Vector3(dockS, dockY, dockD), // frame local
        vessel: vessel,
        anchor: vessel.anchors[anchorKey],
        radius: radius || 0.045
      };
      vesselState.hawsers.push(h);
      return h;
    }
    makeHawser(-7.65, 2.85, -46.4 * DOCK_K, vesselState.tanker, 'bow', 0.052);
    makeHawser(7.65, 2.85, -46.4 * DOCK_K, vesselState.tanker, 'stern', 0.052);
    makeHawser(5.1, 2.42, -49.35 * DOCK_K, vesselState.tanker, 'springFwd', 0.048);
    makeHawser(-5.1, 2.42, -49.35 * DOCK_K, vesselState.tanker, 'springAft', 0.048);

    // Flexible black fuel hoses from the two dock loading arms to the tanker
    // midship manifold (each hose = 6 short cylinder segments updated each frame).
    function makeHose(dockPoint, vesselAnchor, radius) {
      const segs = [];
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(unitBeamGeo, hoseMat);
        m.userData.dynamic = true;
        frame.add(m);
        segs.push(m);
      }
      vesselState.hoseSegs.push({ segs: segs, a: new THREE.Vector3(dockPoint.x, dockPoint.y, dockPoint.z), vessel: vesselState.tanker, anchor: vesselAnchor, radius: radius || 0.075 });
    }
    makeHose(dockAnchorPoints.arm0, vesselState.tanker.anchors.hoseA, 0.105);
    makeHose(dockAnchorPoints.arm1, vesselState.tanker.anchors.hoseB, 0.105);

    // Ensure dynamic objects are marked before StaticBatcher runs.
    if (vesselState.tanker) vesselState.tanker.group.traverse(function (o) { o.userData.dynamic = true; });

    /* ================================================================ */
    /* FLOODLIGHTS & LIGHT POOLS                                          */
    /* ================================================================ */
    const poolMeshes = [];
    const lampGlowMats = [];
    {
      const poolMatBase = basic(0xffffff, { transparent: true, opacity: 0.22, additive: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
      poolMatBase.map = T.pool;
      const poolGeo = new THREE.PlaneGeometry(1, 1);
      poolGeo.rotateX(-Math.PI / 2);
      function addPool(s, y, d, sx, sz, rot) {
        const m = new THREE.Mesh(poolGeo, poolMatBase.clone());
        m.material.map = T.pool;
        m.material.depthWrite = false;
        m.position.set(s, y, d);
        m.scale.set(sx, 1, sz);
        m.rotation.y = rot || 0;
        m.renderOrder = 3;
        m.userData.dynamic = true;
        frame.add(m);
        poolMeshes.push(m);
      }
      // Pools across yard, tanks, tower, gate, truck bay and dock/tanker.
      addPool(-8.2, PAD_Y + 0.05, 12.8, 18, 19, 0.1);
      addPool(10.0, PAD_Y + 0.05, 14.0, 13, 16, -0.2);
      addPool(4.0, PAD_Y + 0.05, 40.5, 14, 12, 0.15);
      addPool(-11.8, PAD_Y + 0.05, 43.0, 12, 11, 0.0);
      addPool(0.0, PAD_Y + 0.05, 28.0, 10, 22, 0.0);
      addPool(0.0, DECK_Y + 0.05, -23.5 * DOCK_K, 5.5, 39 * DOCK_K, 0.0);
      addPool(0.0, DECK_Y + 0.05, -46.5 * DOCK_K, 11, 10 * DOCK_K, 0.0);
      addPool(0.0, DECK_Y + 0.08, TANKER_MOOR_D, 27, 11, 0.0);
      // Lamp head housings + poles.
      function addFloodlight(s, d, baseY, height, aimS, aimD, poolScale) {
        addCyl(frame, steelDark, 0.10, 0.14, height, 7, s, baseY + height * 0.5, d);
        addBox(frame, concreteMat, 0.55, 0.28, 0.55, s, baseY + 0.15, d);
        const armLen = 0.9;
        const dirS = aimS - s, dirD = aimD - d;
        const dl = Math.hypot(dirS, dirD) || 1;
        const ax = s + dirS / dl * armLen * 0.5, az = d + dirD / dl * armLen * 0.5;
        addBox(frame, steelDark, 0.10, 0.10, armLen, ax, baseY + height - 0.12, az, 0, Math.atan2(dirS, dirD) - Math.PI / 2, 0);
        const head = addBox(frame, steelDark, 0.62, 0.24, 0.42, s + dirS / dl * armLen, baseY + height - 0.6, d + dirD / dl * armLen);
        const lensMat = basic(0xffd58a);
        addBox(frame, lensMat, 0.46, 0.08, 0.30, s + dirS / dl * armLen, baseY + height - 0.74, d + dirD / dl * armLen);
        lampGlowMats.push({ mat: lensMat, phase: s * 0.7 + d * 0.31 });
        if (poolScale) {
          const halo = new THREE.Sprite(new THREE.SpriteMaterial({
            map: T.pool, color: 0xffc878, transparent: true, opacity: 0.35,
            blending: THREE.AdditiveBlending, depthWrite: false
          }));
          halo.scale.set(poolScale, poolScale, 1);
          halo.position.set(s + dirS / dl * armLen, baseY + height - 0.6, d + dirD / dl * armLen);
          halo.userData.dynamic = true;
          frame.add(halo);
          poolMeshes.push(halo); // opacity animated with same pool behavior (sprite scale okay)
          halo.userData.isSprite = true;
        }
      }
      addFloodlight(15.0, 3.2, PAD_Y, 9.4, 9.0, 13.0, 2.1);
      addFloodlight(-15.2, 29.4, PAD_Y, 8.8, -8.0, 17.0, 2.1);
      addFloodlight(-15.4, 49.2, PAD_Y, 8.2, -7.5, 44.0, 1.7);
      addFloodlight(15.2, 49.0, PAD_Y, 8.5, 5.0, 40.0, 1.7);
      addFloodlight(-1.9, -22.0 * DOCK_K, DECK_Y, 5.5, 0.2, -28.0 * DOCK_K, 1.1);
      addFloodlight(1.9, -42.2 * DOCK_K, DECK_Y, 5.5, 0.0, -47.0 * DOCK_K, 1.1);
      addFloodlight(-5.3, -49.3 * DOCK_K, DECK_Y, 5.2, 0.0, -54.0 * DOCK_K, 1.2);
      addFloodlight(5.3, -49.3 * DOCK_K, DECK_Y, 5.2, 0.0, -54.0 * DOCK_K, 1.2);
    }

    /* ================================================================ */
    /* UPDATE ANIMATION                                                   */
    /* ================================================================ */
    const tmpVec = new THREE.Vector3();
    const tmpVec2 = new THREE.Vector3();
    const tmpVec3 = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpFwd = new THREE.Vector3();
    const curvePts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    function placeSegment(mesh, a, b, radius) {
      tmpVec.subVectors(b, a);
      const len = tmpVec.length() || 0.001;
      mesh.position.copy(a).addScaledVector(tmpVec, 0.5);
      tmpVec.multiplyScalar(1 / len);
      mesh.quaternion.setFromUnitVectors(VY, tmpVec);
      mesh.scale.set(radius, len, radius);
    }
    let lastVesselTime = -1;
    function update(time) {
      const t = Number(time) || 0;
      const dt = lastVesselTime < 0 ? 0.016 : Math.min(0.12, Math.max(0.001, t - lastVesselTime));
      lastVesselTime = t;
      const storm = CC.StormSystem && CC.StormSystem.ready ? CC.StormSystem : null;
      // Vessels bob and roll gently; in a storm the full four-corner wave
      // sample pitches and lifts the moored tanker with the swell.
      const tanker = vesselState.tanker;
      if (tanker) {
        const g = tanker.group;
        if (storm && storm.sampleHullPose) {
          g.updateWorldMatrix(true, false);
          g.getWorldPosition(tmpVec);
          g.getWorldQuaternion(tmpQuat);
          tmpFwd.set(1, 0, 0).applyQuaternion(tmpQuat);
          tmpFwd.y = 0;
          if (tmpFwd.lengthSq() < 1e-6) tmpFwd.set(1, 0, 0);
          tmpFwd.normalize();
          const pose = storm.sampleHullPose(tmpVec.x, tmpVec.z, t,
            16.2, 3.3, tmpFwd.x, tmpFwd.z);
          const targetY = g.position.y + (pose.y - tmpVec.y) * 0.62;
          const k = 1 - Math.exp(-1.45 * dt), kr = 1 - Math.exp(-1.05 * dt);
          g.position.x = tanker.base.x;
          g.position.z = tanker.base.z;
          g.position.y += (targetY - g.position.y) * k;
          g.rotation.x += (-pose.roll * 0.72 - g.rotation.x) * kr;
          g.rotation.z += (-pose.pitch * 0.72 - g.rotation.z) * kr;
          g.rotation.y = Math.sin(t * 0.11 + 0.3) * 0.006;
        } else {
          g.position.set(tanker.base.x, Math.sin(t * 0.62 + tanker.phase) * 0.065, tanker.base.z);
          g.rotation.x = Math.sin(t * 0.5 + 0.7) * 0.013;
          g.rotation.z = Math.sin(t * 0.42 + 1.2) * 0.019;
          g.rotation.y = Math.sin(t * 0.11 + 0.3) * 0.006;
        }
        g.updateMatrix();
        if (tanker.radar) tanker.radar.rotation.y = t * 1.35;
      }
      const barge = vesselState.barge;
      if (barge) {
        const g = barge.group;
        if (storm && storm.sampleHullPose) {
          g.updateWorldMatrix(true, false);
          g.getWorldPosition(tmpVec);
          g.getWorldQuaternion(tmpQuat);
          tmpFwd.set(1, 0, 0).applyQuaternion(tmpQuat);
          tmpFwd.y = 0;
          if (tmpFwd.lengthSq() < 1e-6) tmpFwd.set(1, 0, 0);
          tmpFwd.normalize();
          const pose = storm.sampleHullPose(tmpVec.x, tmpVec.z, t,
            9.0, 2.8, tmpFwd.x, tmpFwd.z);
          const targetY = g.position.y + (pose.y - tmpVec.y) * 0.68;
          const k = 1 - Math.exp(-1.9 * dt), kr = 1 - Math.exp(-1.4 * dt);
          g.position.x = barge.base.x;
          g.position.z = barge.base.z;
          g.position.y += (targetY - g.position.y) * k;
          g.rotation.x += (-pose.roll * 0.8 - g.rotation.x) * kr;
          g.rotation.z += (-pose.pitch * 0.8 - g.rotation.z) * kr;
          g.rotation.y = Math.sin(t * 0.13 + 0.7) * 0.006;
        } else {
          g.position.set(barge.base.x + Math.sin(t * 0.31) * 0.04, Math.sin(t * 0.74 + barge.phase) * 0.05, barge.base.z);
          g.rotation.z = Math.sin(t * 0.58 + 0.4) * 0.016;
          g.rotation.x = Math.sin(t * 0.47 + 1.1) * 0.021;
          g.rotation.y = Math.sin(t * 0.13 + 0.7) * 0.006;
        }
        g.updateMatrix();
      }
      // Anchored hawsers.
      for (let i = 0; i < vesselState.hawsers.length; i++) {
        const h = vesselState.hawsers[i];
        tmpVec2.copy(h.anchor).applyMatrix4(h.vessel.group.matrix);
        placeSegment(h.mesh, h.a, tmpVec2, h.radius);
      }
      // Flexible hoses with sag between the dock arms and tanker manifold.
      for (let hi = 0; hi < vesselState.hoseSegs.length; hi++) {
        const h = vesselState.hoseSegs[hi];
        tmpVec2.copy(h.anchor).applyMatrix4(h.vessel.group.matrix);
        const a = h.a, b = tmpVec2;
        const sag = 0.88 + Math.sin(t * 0.7 + hi * 1.7) * 0.04;
        for (let k = 0; k < 7; k++) {
          const u = k / 6;
          const p = curvePts[k];
          p.copy(a).lerp(b, u);
          p.y -= Math.sin(u * Math.PI) * sag;
          p.x += Math.sin(u * Math.PI) * 0.20 * (hi === 0 ? -1 : 1);
        }
        for (let k = 0; k < 6; k++) placeSegment(h.segs[k], curvePts[k], curvePts[k + 1], h.radius);
      }
      // Stack smoke / heat puffs.
      for (let i = 0; i < puffs.length; i++) {
        const pf = puffs[i];
        const u = ((t * 0.085 + pf.phase) % 1);
        const drift = u * 1.25;
        pf.mesh.position.set(pf.sx + drift * 0.72, pf.sy + u * 5.2, pf.sd + drift * 0.45);
        const sc = 0.55 + u * 1.55;
        pf.mesh.scale.set(sc, sc * 0.85, sc);
        pf.mesh.rotation.y = u * 2.4 + i;
        pf.mesh.material.opacity = Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.24 + 0.02;
      }
      // Flashing marine beacons and stack aviation light.
      for (let i = 0; i < beacons.length; i++) {
        const b = beacons[i];
        const pulse = b.mode === 'aviation' ? (Math.sin(t * 2.7 + b.phase) > 0.25 ? 1 : 0.18) : (0.55 + 0.45 * Math.sin(t * 2.2 + b.phase));
        b.mat.color.setRGB(b.base.r * pulse, b.base.g * pulse, b.base.b * pulse);
      }
      for (let i = 0; i < navLights.length; i++) {
        const b = navLights[i];
        const blink = (Math.sin(t * 2.6 + b.phase) > 0.0 ? 1 : 0.12);
        b.mat.color.setRGB(b.color[0], b.color[1], b.color[2]);
        b.haloMat.opacity = 0.1 + 0.22 * blink;
        b.mat.color.multiplyScalar(0.55 + 0.45 * blink);
      }
      // Floodlight pools at night.
      const night = CC.Weather && typeof CC.Weather.night === 'number' ? CC.Weather.night : 0.2;
      const poolBase = 0.12 + night * 0.55;
      for (let i = 0; i < poolMeshes.length; i++) {
        const m = poolMeshes[i];
        if (m.userData.isSprite) {
          m.material.opacity = poolBase * 0.35 * (0.92 + 0.08 * Math.sin(t * 1.7 + i));
        } else {
          m.material.opacity = poolBase * (0.9 + 0.1 * Math.sin(t * 1.3 + i * 1.4));
        }
      }
      for (let i = 0; i < lampGlowMats.length; i++) {
        const l = lampGlowMats[i];
        const v = 0.62 + night * 0.38 + Math.sin(t * 2.1 + l.phase) * 0.03;
        l.mat.color.setRGB(v, v * 0.79, v * 0.44);
      }
      return api;
    }

    // Add to scene if requested.
    if (options.scene && options.scene.add) options.scene.add(root);

    const api = {
      group: root,
      colliders: colliders,
      clearedTreeIds: clearedTreeIds,
      update: update,
      site: SITE,
      padY: PAD_Y,
      yardDepth: actualDepth,
      accessRoute: chosenRoute,
      dockHead: { x: DOCK_HEAD.x, z: DOCK_HEAD.z },
      dockLength: DOCK_LENGTH,
      gate: { x: GATE_WORLD.x, z: GATE_WORLD.z },
      junction: { x: JUNCTION.x, z: JUNCTION.z },
      tanks: tanksInfo.map(t => ({ name: t.name, x: localToWorld(t.s, t.d).x, z: localToWorld(t.s, t.d).z, r: t.r, h: t.h })),
      setPSXStyle: function (snap, quantize) {
        if (snap != null) psxUniforms.uPSXSnap.value = snap ? 1 : 0;
        if (quantize != null) psxUniforms.uPSXQuant.value = quantize ? 1 : 0;
        return api;
      },
      dispose: function () {
        if (root.parent) root.parent.remove(root);
        root.traverse(function (o) {
          if (o.geometry && o.geometry.dispose) o.geometry.dispose();
          if (o.material && o.material.dispose && !(o.material.map && false)) {
            // Shared materials can be re-used by other systems; dispose maps safely.
            if (Array.isArray(o.material)) o.material.forEach(m => m.dispose && m.dispose());
            else o.material.dispose();
          }
        });
        Object.keys(T).forEach(function (k) { if (T[k] && T[k].dispose) T[k].dispose(); });
      }
    };
    update(0);
    return api;
  }

  /* ------------------------------------------------------------------ */
  /* Export & game integration                                          */
  /* ------------------------------------------------------------------ */
  window.createOilRefineryScene = createOilRefineryScene;
  CC.createOilRefineryScene = createOilRefineryScene;

  // Game bootstrap: builds the refinery after map edits and before PSX grass.
  CC.OilRefinery = null;
  CC.buildOilRefinery = function (scene) {
    if (CC.OilRefinery) return CC.OilRefinery;
    // Safety sweep: remove any existing telephone pole already standing in
    // the refinery service-road / compound clear corridor.
    if (scene && scene.traverse) {
      const polesToRemove = [];
      scene.traverse(function (o) {
        if (o && o.name === 'telephonePole' && o.position &&
            isOilRefineryClearZone(o.position.x, o.position.z, 1.0)) {
          polesToRemove.push(o);
        }
      });
      polesToRemove.forEach(function (o) {
        if (o.parent) o.parent.remove(o);
        if (CC.Details && CC.Details.telephonePoles > 0) CC.Details.telephonePoles--;
      });
    }
    const obstacleList = (CC.World && CC.World.obstacles) || [];
    // Collect trees/foliage with removable handles. Add removal callback that
    // flags the obstacle so the final filter below drops it.
    const treeRecords = [];
    obstacleList.forEach(function (o, idx) {
      if (!o || !/tree|palm/i.test(o.type || '')) return;
      treeRecords.push({
        id: o.id || (o.type + '-' + idx),
        x: o.x, z: o.z, r: o.r,
        remove: function () { o._clearedByRefinery = true; }
      });
    });
    // Existing man-made map assets passed to the alignment validator.
    const existingObstacles = [];
    obstacleList.forEach(function (o) {
      if (!o) return;
      const type = o.type || '';
      if (/tree|palm|rock|dune/i.test(type)) return;
      existingObstacles.push({ kind: 'circle', x: o.x, z: o.z, r: Math.max(0.4, Number(o.r) || 0.8), type: type, name: type });
    });
    (CC.World && CC.World.imageBuildings || []).forEach(function (b) {
      if (!b) return;
      existingObstacles.push({ kind: 'rect', x: b.x, z: b.z, w: b.w, l: b.l, rot: b.rot || 0, type: 'building', name: 'building' });
      // Approximate the fenced house property using the same front-yard
      // layout as Details.buildHomeDetails so the access road stays off lots.
      if (b.x > 230 && b.x < 340 && b.z > -380 && b.z < -280 && CC.nearestRoad) {
        const nr = CC.nearestRoad(b.x, b.z);
        if (nr) {
          let fx = nr.x - b.x, fz = nr.z - b.z;
          const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
          const sx = Math.abs(fx) >= Math.abs(fz) ? Math.sign(fx) : 0;
          const sz = sx === 0 ? Math.sign(fz) : 0;
          const alongX = sx === 0;
          const extent = sx ? b.w * 0.5 + 2 : b.l * 0.5 + 2;
          const rc = CC.roadClearance ? CC.roadClearance(b.x, b.z, extent) : 9.5;
          const yard = Math.max(0, Math.min(6.5, rc - 3));
          if (yard >= 0.8) {
            let x0, x1, z0, z1;
            if (alongX) {
              const half = b.w * 0.5 + 2;
              x0 = b.x - half; x1 = b.x + half;
              const fz0 = b.z + sz * (b.l * 0.5 + yard);
              z0 = Math.min(b.z - b.l * 0.5, fz0); z1 = Math.max(b.z + b.l * 0.5, fz0);
            } else {
              const half = b.l * 0.5 + 2;
              z0 = b.z - half; z1 = b.z + half;
              const fx0 = b.x + sx * (b.w * 0.5 + yard);
              x0 = Math.min(b.x - b.w * 0.5, fx0); x1 = Math.max(b.x + b.w * 0.5, fx0);
            }
            existingObstacles.push({
              kind: 'rect', x: (x0 + x1) * 0.5, z: (z0 + z1) * 0.5,
              w: Math.max(2, x1 - x0), l: Math.max(2, z1 - z0), rot: 0,
              type: 'house_property', name: 'house property'
            });
          }
        }
      }
    });
    const ref = createOilRefineryScene({
      THREE: window.THREE,
      scene: scene,
      getTerrainHeight: function (x, z) {
        let h = CC.heightAt ? CC.heightAt(x, z) : 0;
        if (CC.meshGroundHeightAt) {
          const mg = CC.meshGroundHeightAt(x, z);
          if (mg != null) h = mg;
        }
        if (CC.bridgeLiftAt) h += CC.bridgeLiftAt(x, z, h);
        return h;
      },
      existingObstacles: existingObstacles,
      trees: treeRecords,
      worldObstacles: obstacleList,
      pavedRects: (CC._pavedRects = CC._pavedRects || []),
      registerRoadDefs: true
    });
    // Drop cleared tree obstacles and natural rocks inside the prepared site.
    if (CC.World && Array.isArray(CC.World.obstacles)) {
      CC.World.obstacles = CC.World.obstacles.filter(function (o) {
        if (!o) return true;
        if (o._clearedByRefinery) return false;
        if (/tree|palm|rock|dune|map edit tree/i.test(o.type || '') && isOilRefineryClearZone(o.x, o.z, 0)) return false;
        return true;
      });
    }
    CC.OilRefinery = ref;
    return ref;
  };
})();
