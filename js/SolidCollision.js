/* SolidCollision.js
   Shared spatial collision layer for aircraft and watercraft.
   Static solids (buildings, trees, fences, bridges, moored vessels) are
   indexed once into a uniform grid; moving actors query only their local
   cells and resolve against each other in a small pairwise pass. */
(function () {
  'use strict';

  var CC = window.CC;
  if (!CC || CC.Solid) return;

  var CELL = 16;
  var INV_CELL = 1 / CELL;
  var KEY_OFFSET = 1024;
  var KEY_STRIDE = 4096;

  var grid = Object.create(null);
  var builtKey = '';
  var listRefs = null;
  var queryStamp = 0;

  function cellKey(cx, cz) {
    return (cx + KEY_OFFSET) * KEY_STRIDE + (cz + KEY_OFFSET);
  }

  function addToGrid(col) {
    var minX, maxX, minZ, maxZ;
    if (col.kind === 0) {
      minX = col.x - col.r; maxX = col.x + col.r;
      minZ = col.z - col.r; maxZ = col.z + col.r;
    } else {
      var ex = Math.abs(col.cos) * col.hx + Math.abs(col.sin) * col.hz;
      var ez = Math.abs(col.sin) * col.hx + Math.abs(col.cos) * col.hz;
      minX = col.x - ex; maxX = col.x + ex;
      minZ = col.z - ez; maxZ = col.z + ez;
    }
    var cx0 = Math.floor(minX * INV_CELL);
    var cx1 = Math.floor(maxX * INV_CELL);
    var cz0 = Math.floor(minZ * INV_CELL);
    var cz1 = Math.floor(maxZ * INV_CELL);
    for (var cx = cx0; cx <= cx1; cx++) {
      for (var cz = cz0; cz <= cz1; cz++) {
        var key = cellKey(cx, cz);
        var bucket = grid[key];
        if (!bucket) bucket = grid[key] = [];
        bucket.push(col);
      }
    }
  }

  function addCircle(x, z, r, y0, y1, meta) {
    if (!isFinite(x) || !isFinite(z) || !(r > 0)) return;
    if (!(y1 > y0)) return;
    var col = {
      kind: 0, x: x, z: z, r: r, y0: y0, y1: y1,
      stamp: 0, ref: meta && meta.ref || null,
      bridge: !!(meta && meta.bridge), span: meta && meta.span || null,
      bridgeWeight: meta && meta.bridgeWeight || 0
    };
    addToGrid(col);
  }

  function addBox(x, z, hx, hz, rot, y0, y1, meta) {
    if (!isFinite(x) || !isFinite(z) || !(hx > 0) || !(hz > 0)) return;
    if (!(y1 > y0)) return;
    var col = {
      kind: 1, x: x, z: z, hx: hx, hz: hz,
      cos: Math.cos(rot || 0), sin: Math.sin(rot || 0),
      y0: y0, y1: y1,
      stamp: 0, ref: meta && meta.ref || null,
      bridge: !!(meta && meta.bridge), span: meta && meta.span || null,
      bridgeWeight: meta && meta.bridgeWeight || 0
    };
    addToGrid(col);
  }

  var OBSTACLE_HEIGHTS = {
    tree: 12, 'map edit tree': 12, palm: 9,
    home: 10, landmark: 11, lighthouse: 17,
    fence: 2.2, water_treatment_fence: 2.2, fuel_storage_fence: 2.2,
    airport_fence: 2.6, police_fence: 2.2, dogpark_fence: 2.0,
    power_station_fence: 2.2, satellite_fence: 2.2, air_defense_fence: 2.2,
    dewk_fence: 2.2, lighthouse_fence: 2.1, 'refinery fence': 2.4,
    port_fence: 3.2, port_guardhouse: 4.0,
    sign: 4.2, sign_post: 3.2, harbor_sign: 4.2, 'harbor sign': 4.2,
    marina_sign_post: 3.2, motel_sign_post: 3.2, billboard_post: 7.0,
    busstop: 3.0, psxBusShelter: 3.0, gate: 3.0,
    rock: 2.4, dune: 1.4, umbrella: 2.4,
    seafood_crate: 1.25, trashcan: 1.2, trash: 1.0, hydrant: 0.9,
    wheel_stop: 0.3, coastalBarrier: 0.9, psxJerseyBarrier: 1.1,
    lamp: 6.5, streetlamp: 6.5,
    'aircraft hangar': 9, barracks: 6, 'oil rig': 5,
    'massive_data_center_1': 18, 'massive_data_center_2': 18,
    'massive_data_center_3': 18, 'massive_data_center_4': 18,
    tank: 3.0, 'military jeep': 2.0, 'russian jet': 4.0,
    'refinery rack': 6, 'refinery canopy': 5,
    'tanker pier': 3.0, 'marina_shack': 4.0,
    'marina_bulkhead': 2.2, 'lighthouse_bollard': 0.9
  };

  function obstacleHeight(o) {
    if (isFinite(o.solidHeight) && o.solidHeight > 0) return o.solidHeight;
    var t = o.type || '';
    if (OBSTACLE_HEIGHTS[t] != null) return OBSTACLE_HEIGHTS[t];
    if (t.indexOf('fence') >= 0) return 2.2;
    if (t.indexOf('sign') >= 0) return 4.5;
    if (t.indexOf('building') >= 0) return 9;
    return 4.5;
  }

  function addBridgeColliders() {
    var spans = CC.bridgeSegments || [];
    var draw = CC.Drawbridges;
    for (var i = 0; i < spans.length; i++) {
      var s = spans[i];
      if (!s) continue;
      var dx = s.bx - s.ax, dz = s.bz - s.az;
      var len = Math.hypot(dx, dz);
      if (!(len > 1)) continue;
      var ux = dx / len, uz = dz / len;
      var rx = uz, rz = -ux;
      var yaw = Math.atan2(dx, dz);
      var halfW = (s.width || 8) * 0.5 + 0.7;
      var slices = Math.max(2, Math.round(len / 8));
      var sliceLen = len / slices;
      for (var k = 0; k < slices; k++) {
        var tm = (k + 0.5) / slices;
        var cx = s.ax + dx * tm, cz = s.az + dz * tm;
        var t0 = k / slices, t1 = (k + 1) / slices;
        function deckH(t) {
          var x = s.ax + dx * t, z = s.az + dz * t;
          var h = CC.heightAt ? CC.heightAt(x, z) : 0;
          return isFinite(h) ? h : 0;
        }
        var ha = deckH(t0), hm = deckH(tm), hb = deckH(t1);
        var lo = Math.min(ha, hm, hb) - 1.0;
        var hi = Math.max(ha, hm, hb) + 2.2;
        var weight = draw && s.drawbridge ? draw.weightAt(tm, s) : 1;
        addBox(cx, cz, halfW, sliceLen * 0.55, yaw, lo, hi, {
          bridge: true, span: s, bridgeWeight: weight
        });
      }
      // Solid piers / pylons reaching down into the water.
      if (s.pylonTs && s.pylonTs.length) {
        for (var p = 0; p < s.pylonTs.length; p++) {
          var t = s.pylonTs[p];
          var px = s.ax + dx * t, pz = s.az + dz * t;
          var deckY = CC.heightAt ? CC.heightAt(px, pz) : 0;
          for (var side = -1; side <= 1; side += 2) {
            var off = side * ((s.width || 8) * 0.5 - 0.4);
            var wx = px + rx * off, wz = pz + rz * off;
            var base = CC.groundHeightAt ? CC.groundHeightAt(wx, wz) : -4;
            if (!isFinite(base)) base = -4;
            addBox(wx, wz, 0.62, 0.62, 0, Math.min(base, -6), deckY - 0.2, {
              bridge: true, span: s, bridgeWeight: 0
            });
          }
        }
      }
    }
  }

  function tempBox() {
    if (window.THREE && !tempBox._b) tempBox._b = new window.THREE.Box3();
    return tempBox._b || null;
  }

  function addFloatingBodies() {
    var bodies = (CC.StormSystem && CC.StormSystem._floatingBodies) || [];
    var box = tempBox();
    var T = window.THREE;
    if (box && T) {
      for (var i = 0; i < bodies.length; i++) {
        var body = bodies[i];
        var obj = body && body.object;
        if (!obj) continue;
        obj.updateWorldMatrix(true, true);
        box.setFromObject(obj);
        if (box.isEmpty()) continue;
        var cx = (box.min.x + box.max.x) * 0.5;
        var cz = (box.min.z + box.max.z) * 0.5;
        var hx = Math.max(0.4, (box.max.x - box.min.x) * 0.5);
        var hz = Math.max(0.4, (box.max.z - box.min.z) * 0.5);
        addBox(cx, cz, hx, hz, 0, box.min.y - 0.15, box.max.y + 0.15);
      }
    }
    // Marina moored boats keep live world-space hull boxes.
    var dock = CC.Details && CC.Details.marinaDock;
    var hulls = dock && dock.userData && dock.userData.boatColliders;
    if (hulls && hulls.length) {
      if (dock.userData.recomputeBoatColliders) {
        try { dock.userData.recomputeBoatColliders(); } catch (e) { /* ignore */ }
      }
      for (var h = 0; h < hulls.length; h++) {
        var hb = hulls[h];
        if (!hb || hb.isEmpty || hb.isEmpty()) continue;
        var mx = (hb.min.x + hb.max.x) * 0.5;
        var mz = (hb.min.z + hb.max.z) * 0.5;
        var mhx = Math.max(0.3, (hb.max.x - hb.min.x) * 0.5);
        var mhz = Math.max(0.3, (hb.max.z - hb.min.z) * 0.5);
        addBox(mx, mz, mhx, mhz, 0, hb.min.y - 0.1, hb.max.y + 0.1);
      }
    }
  }

  function ensureBuilt() {
    var obstacles = (CC.World && CC.World.obstacles) || [];
    var buildings = (CC.World && CC.World.imageBuildings) || [];
    var spans = CC.bridgeSegments || [];
    var bodies = (CC.StormSystem && CC.StormSystem._floatingBodies) || [];
    var dock = CC.Details && CC.Details.marinaDock;
    var hulls = (dock && dock.userData && dock.userData.boatColliders) || [];
    if (listRefs &&
        listRefs.obstacles === obstacles && listRefs.obstaclesLen === obstacles.length &&
        listRefs.buildings === buildings && listRefs.buildingsLen === buildings.length &&
        listRefs.spans === spans && listRefs.spansLen === spans.length &&
        listRefs.bodiesLen === bodies.length && listRefs.hullsLen === hulls.length &&
        listRefs.colliderCount === (CC.World && CC.World.obstacles ? CC.World.obstacles.length : 0)) {
      return;
    }
    grid = Object.create(null);
    listRefs = {
      obstacles: obstacles, obstaclesLen: obstacles.length,
      buildings: buildings, buildingsLen: buildings.length,
      spans: spans, spansLen: spans.length,
      bodiesLen: bodies.length, hullsLen: hulls.length,
      colliderCount: obstacles.length
    };

    var i, o;
    for (i = 0; i < obstacles.length; i++) {
      o = obstacles[i];
      if (!o || o.disabled || !isFinite(o.x) || !isFinite(o.z)) continue;
      var baseY = isFinite(o.y) ? o.y : (CC.heightAt ? CC.heightAt(o.x, o.z) : 0);
      if (!isFinite(baseY)) baseY = 0;
      var topY = baseY + obstacleHeight(o);
      if (o.box && o.hx > 0 && o.hz > 0) {
        addBox(o.x, o.z, o.hx, o.hz, o.rot || 0, baseY, topY, { ref: o });
      } else if (o.r > 0) {
        addCircle(o.x, o.z, o.r, baseY, topY, { ref: o });
      }
    }
    for (i = 0; i < buildings.length; i++) {
      var b = buildings[i];
      if (!b || b.islandExport) continue;
      var by = CC.heightAt ? CC.heightAt(b.x, b.z) : 0;
      if (!isFinite(by)) by = 0;
      var bh = b.h || 5;
      addBox(b.x, b.z, (b.w || 6) * 0.5, (b.l || 6) * 0.5,
        b.rot || 0, Math.max(0, by) - 0.3, by + bh + 0.9);
    }
    addBridgeColliders();
    addFloatingBodies();
  }

  function reset() {
    grid = Object.create(null);
    listRefs = null;
  }

  // ---- 2D SAT between two yaw-oriented boxes ----------------------------
  // Returns true + pushes A away from B in out {nx, nz, overlap}.
  var satOut = { nx: 0, nz: 0, overlap: 0 };
  function turnToward(current, target, amount) {
    var d = target - current;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return current + d * amount;
  }
  function obbHit(ax, az, ahw, ahl, aCos, aSin,
                  bx, bz, bhw, bhl, bCos, bSin) {
    var dx = bx - ax, dz = bz - az;
    var bestO = Infinity, bestNx = 0, bestNz = 0;
    // Four unit axes: A right/forward, B right/forward.
    var axes = [
      aCos, -aSin,  aSin, aCos,
      bCos, -bSin,  bSin, bCos
    ];
    for (var k = 0; k < 8; k += 2) {
      var nx = axes[k], nz = axes[k + 1];
      var dist = dx * nx + dz * nz;
      var ra = ahw * Math.abs(aCos * nx - aSin * nz) +
               ahl * Math.abs(aSin * nx + aCos * nz);
      var rb = bhw * Math.abs(bCos * nx - bSin * nz) +
               bhl * Math.abs(bSin * nx + bCos * nz);
      var ov = ra + rb - Math.abs(dist);
      if (ov <= 0) return false;
      if (ov < bestO) {
        bestO = ov;
        if (dist > 0) { bestNx = -nx; bestNz = -nz; }
        else { bestNx = nx; bestNz = nz; }
      }
    }
    satOut.nx = bestNx; satOut.nz = bestNz; satOut.overlap = bestO;
    return true;
  }

  // Circle static collider vs yaw-oriented actor box.
  // Returns true + push A away from circle in satOut.
  function circleHit(ax, az, ahw, ahl, aCos, aSin, cx, cz, r) {
    var dx = cx - ax, dz = cz - az;
    var lx = dx * aCos - dz * aSin;
    var lz = dx * aSin + dz * aCos;
    var nlx, nlz, overlap;
    if (Math.abs(lx) <= ahw && Math.abs(lz) <= ahl) {
      var dRight = ahw - lx, dLeft = ahw + lx;
      var dFront = ahl - lz, dBack = ahl + lz;
      var m = Math.min(dRight, dLeft, dFront, dBack);
      if (m === dRight) { nlx = -1; nlz = 0; overlap = r + dRight; }
      else if (m === dLeft) { nlx = 1; nlz = 0; overlap = r + dLeft; }
      else if (m === dFront) { nlx = 0; nlz = -1; overlap = r + dFront; }
      else { nlx = 0; nlz = 1; overlap = r + dBack; }
    } else {
      var px = Math.max(-ahw, Math.min(lx, ahw));
      var pz = Math.max(-ahl, Math.min(lz, ahl));
      var ex = lx - px, ez = lz - pz;
      var d = Math.hypot(ex, ez);
      if (d >= r || d < 1e-6) return false;
      nlx = -ex / d; nlz = -ez / d;
      overlap = r - d;
    }
    satOut.nx = nlx * aCos + nlz * aSin;
    satOut.nz = -nlx * aSin + nlz * aCos;
    satOut.overlap = overlap;
    return true;
  }

  function colliderActive(col, tag) {
    if (col.ref && col.ref.disabled) return false;
    if (tag === 'water' && col.span && col.bridgeWeight > 0.04 &&
        CC.Drawbridges && CC.Drawbridges.spanOpenAmount(col.span) > 0.55) {
      return false;
    }
    return true;
  }

  function resolveAt(pos, heading, hw, hl, yMin, yMax, tag) {
    var c = Math.cos(heading), s = Math.sin(heading);
    var ex = Math.abs(c) * hw + Math.abs(s) * hl;
    var ez = Math.abs(s) * hw + Math.abs(c) * hl;
    var x = pos.x, z = pos.z;
    var y0 = pos.y + yMin, y1 = pos.y + yMax;
    var cx0 = Math.floor((x - ex) * INV_CELL);
    var cx1 = Math.floor((x + ex) * INV_CELL);
    var cz0 = Math.floor((z - ez) * INV_CELL);
    var cz1 = Math.floor((z + ez) * INV_CELL);
    var hitAny = null;
    for (var pass = 0; pass < 3; pass++) {
      queryStamp = (queryStamp + 1) | 0;
      if (queryStamp >= 2147483000) queryStamp = 1;
      var stamp = queryStamp;
      var bestCol = null, bestNx = 0, bestNz = 0, bestO = 0;
      for (var gx = cx0; gx <= cx1; gx++) {
        for (var gz = cz0; gz <= cz1; gz++) {
          var bucket = grid[cellKey(gx, gz)];
          if (!bucket) continue;
          for (var i = 0; i < bucket.length; i++) {
            var col = bucket[i];
            if (col.stamp === stamp) continue;
            col.stamp = stamp;
            if (y1 <= col.y0 || y0 >= col.y1) continue;
            // Submerged structures (riverbed crane footings etc.) never block
            // surface vessels.
            if (tag === 'water' && col.y1 <= 0.15) continue;
            if (!colliderActive(col, tag)) continue;
            var ok;
            if (col.kind === 0) {
              ok = circleHit(x, z, hw, hl, c, s, col.x, col.z, col.r);
            } else {
              ok = obbHit(x, z, hw, hl, c, s, col.x, col.z, col.hx, col.hz, col.cos, col.sin);
            }
            if (ok && satOut.overlap > bestO) {
              bestO = satOut.overlap;
              bestNx = satOut.nx; bestNz = satOut.nz;
              bestCol = col;
            }
          }
        }
      }
      if (!bestCol) break;
      // Push out along the collision normal; a tiny epsilon prevents re-contact.
      x += bestNx * (bestO + 0.004);
      z += bestNz * (bestO + 0.004);
      pos.x = x; pos.z = z;
      hitAny = hitAny || { nx: bestNx, nz: bestNz, overlap: bestO, collider: bestCol };
      hitAny.nx = bestNx; hitAny.nz = bestNz; hitAny.overlap = bestO; hitAny.collider = bestCol;
    }
    if (hitAny) {
      // Push may have moved into a neighbouring cell; caller loops should be
      // safe because this is re-run per substep.
      return hitAny;
    }
    return null;
  }

  function resolveBox(pos, heading, hw, hl, yMin, yMax, tag, prev, dt) {
    ensureBuilt();
    hw = Math.max(0.18, hw); hl = Math.max(0.18, hl);
    var endX = pos.x, endY = pos.y, endZ = pos.z;
    if (prev && isFinite(prev.x) && isFinite(prev.z)) {
      var dx = endX - prev.x, dy = endY - (isFinite(prev.y) ? prev.y : endY), dz = endZ - prev.z;
      var dist = Math.hypot(dx, dz);
      var maxStep = Math.max(0.45, Math.min(1.0, Math.min(hw, hl) * 0.6));
      var steps = dist > maxStep ? Math.min(20, Math.ceil(dist / maxStep)) : 1;
      if (steps > 1) {
        var wx = prev.x, wy = isFinite(prev.y) ? prev.y : endY, wz = prev.z;
        var stepX = dx / steps, stepY = dy / steps, stepZ = dz / steps;
        var any = null;
        var temp = resolveBox._tmp || (resolveBox._tmp = { x: 0, y: 0, z: 0 });
        for (var i = 0; i < steps; i++) {
          temp.x = wx + stepX; temp.y = wy + stepY; temp.z = wz + stepZ;
          var hit = resolveAt(temp, heading, hw, hl, yMin, yMax, tag);
          wx = temp.x; wy = temp.y; wz = temp.z;
          if (hit) any = hit;
        }
        pos.x = wx; pos.z = wz;
        // Vertical motion is owned by the caller's flight/buoyancy code.
        pos.y = endY;
        return any;
      }
    }
    return resolveAt(pos, heading, hw, hl, yMin, yMax, tag);
  }

  // ---- moving actor collection & pairwise resolution ---------------------
  function actorYExtents(kind) {
    switch (kind) {
      case 'plane': return [-1.5, 5.6];
      case 'helicopter': return [-1.2, 5.2];
      case 'jetpack': return [-0.9, 1.5];
      case 'policeHeli': return [-0.5, 3.4];
      case 'npcPlane': return [-1.0, 1.8];
      case 'npcHeli': return [-1.2, 2.4];
      case 'boat': return [-0.6, 3.2];
      case 'submarine': return [-1.2, 3.0];
      case 'policeBoat': return [-0.4, 3.0];
      case 'ship': return [-1.0, 6.0];
      case 'tanker': return [-1.2, 6.5];
      case 'warship': return [-1.2, 10.6];
      default: return [-0.6, 3.2];
    }
  }

  function dimsFor(group, fallbackW, fallbackL) {
    var c = group && group.userData && group.userData.collider;
    if (c && c.min && c.max) {
      // ColliderBox3 is captured at construction with identity transform.
      return {
        hw: Math.max(Math.abs(c.min.x), Math.abs(c.max.x), fallbackW * 0.5),
        hl: Math.max(Math.abs(c.min.z), Math.abs(c.max.z), fallbackL * 0.5)
      };
    }
    return { hw: fallbackW * 0.5, hl: fallbackL * 0.5 };
  }

  function flowActor(list, ref, group, pos, heading, hw, hl, kind, tag, mass, onPush) {
    var ext = actorYExtents(kind);
    list.push({
      ref: ref, group: group, pos: pos,
      x: pos.x, y: pos.y, z: pos.z,
      heading: heading || 0,
      hw: hw, hl: hl,
      y0: pos.y + ext[0], y1: pos.y + ext[1],
      rad: Math.hypot(hw, hl),
      invMass: mass > 0 ? 1 / mass : 0,
      _hit: false, onPush: onPush || null
    });
  }

  function resolveDynamic(dt) {
    if (!CC.Game || !CC.Game.vehicles) return;
    var N = CC.NPCSystem;
    if (!N) return;
    var actors = [];
    var v = CC.Game.vehicles[CC.Game.activeKey];
    var playerActor = null;
    if (v && !v.exploded && v.group && v.group.visible && v.pos) {
      var col = v.visual && v.visual.collision;
      if (v.isAircraft && !v.isFpv) {
        var kind = v.spec && v.spec.jetpack ? 'jetpack' :
          (v.spec && v.spec.hover ? 'helicopter' : 'plane');
        var hw = col ? col.halfWidth : (v.spec.radius || 3);
        var hl = col ? col.halfLength : (v.spec.radius || 3);
        flowActor(actors, v, v.group, v.pos, v.heading, hw, hl, kind, 'air', 1400, function (act) {
          var r = act.ref;
          if (r._solidDampCd > 0) return;
          r._solidDampCd = 0.35;
          if (r.spec && r.spec.hover) { r.vx *= 0.35; r.vz *= 0.35; }
          else if (r.speed != null) r.speed *= 0.55;
        });
        playerActor = v;
      } else if (v.spec && (v.spec.water || v.spec.submarine)) {
        var wcol = v.visual && v.visual.collision;
        var whw = wcol ? wcol.halfWidth : (v.spec.radius || 1.5);
        var whl = wcol ? wcol.halfLength : (v.spec.radius || 2.2);
        flowActor(actors, v, v.group, v.pos, v.heading, whw, whl,
          v.spec.submarine ? 'submarine' : 'boat', 'water', 1100, function (act) {
            var r = act.ref;
            if (r._solidDampCd > 0) return;
            r._solidDampCd = 0.35;
            r.speed *= 0.45;
            if (r.latVel != null) r.latVel *= 0.4;
          });
        playerActor = v;
      }
    }

    // NPC aircraft
    var aircraft = N.aircraft || [];
    for (var i = 0; i < aircraft.length; i++) {
      var a = aircraft[i];
      if (!a || a.disabled || !a.group || !a.group.visible) continue;
      var ak = a.kind === 'plane' ? 'npcPlane' : 'npcHeli';
      flowActor(actors, a, a.group, a.group.position, a.group.rotation.y,
        a.kind === 'plane' ? 4.9 : 3.8, a.kind === 'plane' ? 3.9 : 4.5,
        ak, 'air', a.kind === 'plane' ? 900 : 700, function () {});
    }
    // Police helicopters
    var helis = N.policeHelicopters || [];
    for (var hi = 0; hi < helis.length; hi++) {
      var ph = helis[hi];
      if (!ph || ph.disabled || !ph.active || !ph.group || !ph.group.visible) continue;
      var pd = dimsFor(ph.group, 4.4, 9.8);
      flowActor(actors, ph, ph.group, ph.group.position, ph.group.rotation.y,
        pd.hw, pd.hl, 'policeHeli', 'air', 1000, function () {});
    }
    // NPC watercraft
    var watercraft = N.watercraft || [];
    for (var wi = 0; wi < watercraft.length; wi++) {
      var w = watercraft[wi];
      if (!w || w.disabled || w.stolen || !w.group || !w.group.visible) continue;
      // Commercial liners follow their own fixed timetable; NPC/player
      // traffic must not shove them off schedule.
      if (w.scheduledCommercial) continue;
      var wk = w.kind === 'boat' ? 'boat' :
        w.kind === 'warship' ? 'warship' :
        w.kind === 'tanker' ? 'tanker' :
        w.kind === 'submarine' ? 'submarine' : 'ship';
      var anchored = w.shipState === 'docked' ||
        (w.transit && w.transit.dwell > 0);
      var mass = anchored ? 0 :
        (wk === 'boat' ? 420 : wk === 'submarine' ? 700 :
        wk === 'warship' ? 4800 : wk === 'tanker' ? 4200 : 3600);
      flowActor(actors, w, w.group, w.group.position, w.group.rotation.y,
        w.halfBeam || 1.5, w.halfLen || 3.6, wk, 'water', mass, function (act, nx, nz) {
          var r = act.ref;
          if (wk === 'boat' || wk === 'warship') {
            r.heading = turnToward(r.heading, Math.atan2(nx, nz), 0.28);
          }
          // Watercraft keep their cruise speed; the push-out keeps them solid
          // and steering peels them away instead of dying in place.
        });
    }
    // Police patrol boats
    var pboats = N.policeBoats || [];
    for (var pi = 0; pi < pboats.length; pi++) {
      var pb = pboats[pi];
      if (!pb || pb.disabled || !pb.group) continue;
      var bd = dimsFor(pb.group, 2.6, 7.6);
      flowActor(actors, pb, pb.group, pb.group.position, pb.group.rotation.y,
        bd.hw, bd.hl, 'policeBoat', 'water', 480, function (act, nx, nz) {
          var r = act.ref;
          r.heading = turnToward(r.heading, Math.atan2(nx, nz), 0.22);
          if (r._solidDampCd > 0) return;
          r._solidDampCd = 0.35;
          r.speed *= 0.6;
        });
    }
    if (actors.length < 2) return;

    var now = CC.Game && CC.Game.time != null ? CC.Game.time : 0;
    for (var pass = 0; pass < 4; pass++) {
      var moved = false;
      for (var ai = 0; ai < actors.length; ai++) {
        var A = actors[ai];
        for (var bi = ai + 1; bi < actors.length; bi++) {
          var B = actors[bi];
          var dx = B.x - A.x, dz = B.z - A.z;
          var rr = A.rad + B.rad + 0.05;
          if (dx * dx + dz * dz > rr * rr) continue;
          if (A.y1 <= B.y0 || A.y0 >= B.y1) continue;
          var cA = Math.cos(A.heading), sA = Math.sin(A.heading);
          var cB = Math.cos(B.heading), sB = Math.sin(B.heading);
          if (!obbHit(A.x, A.z, A.hw, A.hl, cA, sA,
                      B.x, B.z, B.hw, B.hl, cB, sB)) continue;
          moved = true;
          var invSum = A.invMass + B.invMass;
          if (invSum <= 0) continue;
          var shareA = A.invMass / invSum;
          var shareB = B.invMass / invSum;
          var ox = satOut.nx * (satOut.overlap + 0.004);
          var oz = satOut.nz * (satOut.overlap + 0.004);
          A.x += ox * shareA; A.z += oz * shareA;
          B.x -= ox * shareB; B.z -= oz * shareB;
          if (!A._hit) { A._hit = true; if (A.onPush) A.onPush(A, satOut.nx, satOut.nz); }
          if (!B._hit) { B._hit = true; if (B.onPush) B.onPush(B, -satOut.nx, -satOut.nz); }
        }
      }
      if (!moved) break;
    }

    // Write resolved positions back to owning entities.
    for (var fi = 0; fi < actors.length; fi++) {
      var act = actors[fi];
      if (!act._hit) continue;
      if (act.pos && act.pos.set) {
        act.pos.x = act.x; act.pos.z = act.z;
      } else if (act.pos) {
        act.pos.x = act.x; act.pos.z = act.z;
      }
      if (act.group && act.group !== act.pos) {
        act.group.position.x = act.x;
        act.group.position.z = act.z;
      }
      // Player aircraft group tracks pos.y as well; push only x/z.
      if (act.ref && act.ref.pos && act.ref.pos !== act.pos) {
        act.ref.pos.x = act.x; act.ref.pos.z = act.z;
      }
    }
  }

  // ---- convenience wrappers used by vehicles.js / npcs.js ----------------
  CC.Solid = {
    reset: reset,
    resolveBox: resolveBox,
    resolveDynamic: resolveDynamic,
    ensureBuilt: ensureBuilt,
    dimsForGroup: function (group, fallbackW, fallbackL) {
      return dimsFor(group, fallbackW, fallbackL);
    },
    _debugCounts: function () {
      ensureBuilt();
      var keys = Object.keys(grid);
      var total = 0;
      for (var i = 0; i < keys.length; i++) total += grid[keys[i]].length;
      return { cells: keys.length, entries: total };
    }
  };
})();
