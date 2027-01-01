/* Coastal Cruise - shared staging helpers for mission briefing cutscenes.
 * Classic script: load after CutsceneManager.js and before scenes/*.js.
 */
(function () {
  'use strict';

  const CC = window.CC = window.CC || {};
  const K = CC.CutsceneKit;
  if (!K || CC.MissionSceneKit) return;

  const clamp = K.clamp;
  const lerp = K.lerp;
  const smooth = K.smooth;

  function mission(id) {
    const list = (CC.MissionManager && CC.MissionManager.missions) || [];
    for (let i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
    return null;
  }

  function rootOf(obj) { return obj && (obj.group || obj); }

  function stage(api, name) {
    const root = new THREE.Group();
    root.name = name || 'MissionCutsceneStage';
    root.userData.missionSceneStage = true;
    root._missionAdopted = [];
    api.scene.add(root);
    api.onRestore(function () {
      // Factory builds can register live ModelAdapter mixers and global blob /
      // headlight proxies. Release those before orphaning the staged hierarchy.
      for (let i = root._missionAdopted.length - 1; i >= 0; i--) {
        const obj = root._missionAdopted[i];
        if (!obj) continue;
        if (obj.modelAdapter && typeof obj.modelAdapter.detach === 'function') {
          try { obj.modelAdapter.detach(false); } catch (e) {}
          obj.modelAdapter = null;
        }
        if (obj.group && CC.EnvironmentManager && CC.EnvironmentManager.detachVehicleFx) {
          try { CC.EnvironmentManager.detachVehicleFx(obj.group); } catch (e) {}
        }
      }
      root._missionAdopted.length = 0;
      if (root.parent) root.parent.remove(root);
    });
    return root;
  }

  function adopt(parent, obj, name) {
    if (!obj) return null;
    const root = rootOf(obj);
    if (!root) return null;
    if (name) root.name = name;
    parent.add(root);
    let owner = parent;
    while (owner && !(owner.userData && owner.userData.missionSceneStage)) owner = owner.parent;
    if (owner && owner._missionAdopted) owner._missionAdopted.push(obj);
    root.traverse(function (o) { o.userData.dynamic = true; });
    return obj;
  }

  function vehicle(parent, key, color, name, variant) {
    if (!CC.VehicleFactory || !CC.VehicleFactory.build) return null;
    const v = CC.VehicleFactory.build(key, color, variant);
    return adopt(parent, v, name || ('CutsceneVehicle_' + key));
  }

  function plane(parent, name) {
    const loader = CC.AssetLoader;
    if (loader && loader.buildModel && loader.models && loader.models.me163_komet) {
      // FlyingVehicle.setupPlaneVisual uses this same model and -1.3 m offset.
      const model = loader.buildModel('me163_komet', { scale: 1 });
      if (model) {
        model.position.y -= 1.3;
        const root = new THREE.Group();
        root.add(model);
        const v = {
          group: root, tilt: root, wheels: [], spin: {}, groundOffset: 0,
          spec: CC.vehicleSpecs.plane, key: 'plane', assetPlane: true
        };
        return adopt(parent, v, name || 'CutsceneMissionPlane');
      }
    }
    return vehicle(parent, 'plane', null, name || 'CutsceneMissionPlane');
  }

  function model(parent, builder, args, name) {
    const debug = CC.MissionManager && CC.MissionManager._debug;
    const built = (debug && typeof debug[builder] === 'function')
      ? debug[builder].apply(null, args || []) : new THREE.Group();
    return adopt(parent, built, name || ('Cutscene_' + builder));
  }

  // Staged downloaded-character NPC for cutscenes. The rig loads
  // asynchronously from the embedded asset pack; callers can place/update the
  // returned actor's group immediately.
  function character(parent, key, name, opts) {
    opts = opts || {};
    const group = new THREE.Group();
    group.name = name || ('Cutscene_' + key);
    adopt(parent, group, group.name);
    const actor = {
      group: group,
      rig: null,
      ready: false,
      _moving: false,
      setMoving: function (moving) {
        actor._moving = !!moving;
        if (actor.rig) actor.rig.setMoving(!!moving);
      },
      setClip: function (clip, loop) {
        if (actor.rig) return actor.rig.setClip(clip, loop !== false);
        return false;
      },
      update: function (dt) {
        if (actor.rig) actor.rig.update(dt || 0);
      }
    };
    const DL = CC.DownloadedCharacterLoader;
    if (DL && typeof DL.build === 'function') {
      Promise.resolve(DL.build(key, { clip: opts.clip || 'Idle', moving: false })).then(function (rig) {
        if (!rig || !rig.group) return;
        actor.rig = rig;
        actor.ready = true;
        rig.group.name = group.name + '_Rig';
        rig.group.traverse(function (o) {
          o.userData = o.userData || {};
          o.userData.dynamic = true;
          if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
        });
        group.add(rig.group);
        if (actor._moving) rig.setMoving(true);
      }).catch(function (err) {
        if (CC.DownloadedCharacterLoader) {
          CC.DownloadedCharacterLoader.lastError = String((err && (err.stack || err)) || err);
        }
      });
    }
    return actor;
  }
  function redneck(parent, name, opts) {
    return character(parent, 'redneck', name || 'CutsceneRedneck', opts);
  }
  function nechaev(parent, name, opts) {
    return character(parent, 'nechaev', name || 'CutsceneMajorNechaev', opts);
  }

  function surfaceAt(x, z) {
    if (CC.getSurfaceHeight) {
      try {
        const y = CC.getSurfaceHeight(x, z, {
          surface: CC.surfaceAt ? CC.surfaceAt(x, z) : 'paved', mode: 'vehicle'
        });
        if (isFinite(y)) return y;
      } catch (e) {}
    }
    return K.groundAt(x, z);
  }

  function waterAt(x, z, time, offset) {
    const off = offset == null ? 0.12 : offset;
    if (CC.RetroWater && CC.RetroWater.waterYFor) {
      try { return CC.RetroWater.waterYFor(x, z, time || 0, off); } catch (e) {}
    }
    const sea = (CC.C && Number(CC.C.SEA_LEVEL)) || 0;
    return sea + off;
  }

  function groundOrWaterAt(x, z) {
    const th = CC.heightAt ? CC.heightAt(x, z) : 0;
    const sea = (CC.C && Number(CC.C.SEA_LEVEL)) || 0;
    return (CC.coast && CC.coast.isWater && CC.coast.isWater(x, z)) ? Math.max(th, sea) : th;
  }

  function remember(obj, x, y, z, h) {
    obj._scenePose = { x: x, y: y, z: z, h: h || 0 };
    return obj;
  }

  function free(obj, pose, pitch, roll) {
    if (!obj || !pose) return obj;
    const root = rootOf(obj);
    root.position.set(pose.x, pose.y, pose.z);
    root.rotation.order = 'YXZ';
    root.rotation.set(pitch || 0, pose.h || 0, roll || 0);
    root.visible = true;
    if (obj.tilt && obj.tilt !== root) obj.tilt.rotation.set(0, 0, 0);
    return remember(obj, pose.x, pose.y, pose.z, pose.h || 0);
  }

  function place(obj, pose, time, opts) {
    if (!obj || !pose) return obj;
    opts = opts || {};
    const spec = obj.spec || {};
    let y;
    if (opts.y != null) y = opts.y;
    else if (spec.water) y = waterAt(pose.x, pose.z, time || 0, -0.05) + (opts.bob || 0);
    else if (spec.flying) {
      const alt = pose.altitude == null ? (spec.defaultAltitude || 3) : pose.altitude;
      y = surfaceAt(pose.x, pose.z) + alt + (opts.bob || 0);
    } else y = surfaceAt(pose.x, pose.z) + (obj.groundOffset || 0) + (opts.bob || 0);
    free(obj, { x: pose.x, y: y, z: pose.z, h: pose.h || 0 }, opts.pitch, opts.roll);
    if (obj.tilt && obj.tilt !== rootOf(obj)) {
      obj.tilt.rotation.set(opts.tiltPitch || 0, 0, opts.tiltRoll || 0);
    }
    return obj;
  }

  function placeWater(obj, pose, time, offset, bob, pitch, roll) {
    if (!obj || !pose) return obj;
    return free(obj, {
      x: pose.x, y: waterAt(pose.x, pose.z, time || 0, offset) + (bob || 0),
      z: pose.z, h: pose.h || 0
    }, pitch, roll);
  }

  function placeGround(obj, x, z, h, lift) {
    if (!obj) return obj;
    return free(obj, { x: x, y: surfaceAt(x, z) + (lift || 0), z: z, h: h || 0 });
  }

  function animateVehicle(obj, time, speed) {
    if (!obj) return;
    const spin = obj.spin || (obj.visual && obj.visual.spin) || {};
    const s = speed || 0;
    if (spin.prop) spin.prop.rotation.z = time * (18 + s * 0.8);
    if (spin.rotor) spin.rotor.rotation.y = time * (24 + s * 0.35);
    if (spin.tailRotor) spin.tailRotor.rotation.x = time * (30 + s * 0.4);
    (spin.rotors || []).forEach(function (r, i) {
      r.rotation.y = time * (44 + s) * (i % 2 ? -1 : 1);
    });
    const radius = (obj.spec && obj.spec.wheelRadius) || 0.42;
    (obj.wheels || []).forEach(function (w) { w.rotation.y = time * s / radius; });
  }

  function pathPoints(points) {
    return (points || []).map(function (p) {
      return Array.isArray(p) ? { x: p[0], z: p[1] } : { x: p.x, z: p.z };
    });
  }

  /* ---------- road-following cutscene driving ---------- */
  const ROAD_TYPE_WEIGHT = { paved: 1.0, gravel: 1.12, dirt: 1.2, boardwalk: 1.65 };
  function typeWeight(type) { return ROAD_TYPE_WEIGHT[type] || 1.08; }

  function nearestSegmentTo(x, z) {
    const segs = CC.roadSegments || [];
    let best = null;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (s.type === 'boardwalk') continue;
      const sx = s.bx - s.ax, sz = s.bz - s.az;
      const l2 = sx * sx + sz * sz;
      const t = l2 > 1e-6 ? clamp(((x - s.ax) * sx + (z - s.az) * sz) / l2, 0, 1) : 0;
      const px = s.ax + sx * t, pz = s.az + sz * t;
      const dist = Math.hypot(x - px, z - pz);
      const cost = dist * typeWeight(s.type);
      if (!best || cost < best.cost) {
        best = { seg: s, segIndex: i, t: t, x: px, z: pz, dist: dist, cost: cost };
      }
    }
    return best;
  }

  // Build a split-node road graph from CC.roadSegments. Segment endpoints are
  // merged at junctions, anchor points split their host segment so a route
  // never doubles back to a segment end, and T-junctions connect where a node
  // sits just off another street's centreline.
  function buildRouteGraph(anchors, mergeDistance) {
    const segs = CC.roadSegments || [];
    const mergeDist = mergeDistance || 12;
    const nodes = [];
    const adj = [];
    const grid = new Map();
    const cell = mergeDist;
    function keyOf(gx, gz) { return gx + ',' + gz; }
    function addNode(x, z, radius) {
      const r = radius == null ? mergeDist : radius;
      const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
      let best = -1, bestD = r;
      for (let ix = gx - 1; ix <= gx + 1; ix++) {
        for (let iz = gz - 1; iz <= gz + 1; iz++) {
          const bucket = grid.get(keyOf(ix, iz));
          if (!bucket) continue;
          for (let k = 0; k < bucket.length; k++) {
            const ni = bucket[k], n = nodes[ni];
            const d = Math.hypot(n.x - x, n.z - z);
            if (d < bestD) { bestD = d; best = ni; }
          }
        }
      }
      if (best >= 0) return best;
      const id = nodes.length;
      nodes.push({ x: x, z: z });
      adj.push([]);
      const bkey = keyOf(gx, gz);
      let bucket = grid.get(bkey);
      if (!bucket) { bucket = []; grid.set(bkey, bucket); }
      bucket.push(id);
      return id;
    }
    function addEdge(a, b, cost) {
      if (a === b || !isFinite(cost) || cost < 0) return;
      adj[a].push({ to: b, cost: cost });
      adj[b].push({ to: a, cost: cost });
    }
    function projectToSeg(seg, x, z) {
      const sx = seg.bx - seg.ax, sz = seg.bz - seg.az;
      const l2 = sx * sx + sz * sz;
      const t = l2 > 1e-6 ? clamp(((x - seg.ax) * sx + (z - seg.az) * sz) / l2, 0, 1) : 0;
      const px = seg.ax + sx * t, pz = seg.az + sz * t;
      return { t: t, x: px, z: pz, dist: Math.hypot(x - px, z - pz) };
    }

    // Keep every segment's endpoints in the graph and remember which node each
    // endpoint maps to.
    const segEnds = segs.map(function (s) {
      return [addNode(s.ax, s.az), addNode(s.bx, s.bz)];
    });
    const baseNodeCount = nodes.length;

    const splits = segs.map(function (s, si) {
      const e = segEnds[si];
      return [
        { t: 0, node: e[0] },
        { t: 1, node: e[1] }
      ];
    });

    // Split streets at T-junctions where another street's endpoint lies on or
    // just beside this centreline.
    for (let ni = 0; ni < baseNodeCount; ni++) {
      const n = nodes[ni];
      for (let si = 0; si < segs.length; si++) {
        const s = segs[si];
        const pr = projectToSeg(s, n.x, n.z);
        if (pr.dist > 10 || pr.t < 0.025 || pr.t > 0.975) continue;
        // Skip the node's own segment endpoints / collinear duplicates.
        const e = segEnds[si];
        if (Math.hypot(n.x - s.ax, n.z - s.az) < 2 ||
            Math.hypot(n.x - s.bx, n.z - s.bz) < 2) continue;
        const splitNode = addNode(pr.x, pr.z, 3.5);
        splits[si].push({ t: pr.t, node: splitNode });
        if (splitNode !== ni && pr.dist > 0.15) {
          addEdge(ni, splitNode, pr.dist);
        }
        // Also connect the original endpoint node directly in case addNode
        // reused a nearby intersection node.
        if (splitNode !== ni) addEdge(ni, splitNode, Math.min(pr.dist + 0.4, 2.5));
      }
    }

    // Project each requested anchor onto its closest street and split there.
    const anchorNodes = [];
    anchors.forEach(function (a) {
      const hit = nearestSegmentTo(a.x, a.z);
      if (!hit) { anchorNodes.push(-1); return; }
      const si = hit.segIndex;
      const node = addNode(hit.x, hit.z, 3.5);
      splits[si].push({ t: hit.t, node: node });
      anchorNodes.push(node);
    });

    // Build a chain of edges along each segment between consecutive split
    // points, weighted by surface type so routes favour paved streets.
    segs.forEach(function (s, si) {
      const parts = splits[si].sort(function (a, b) { return a.t - b.t; });
      const w = typeWeight(s.type);
      const len = s.len || Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
      for (let i = 1; i < parts.length; i++) {
        const prev = parts[i - 1], cur = parts[i];
        const dt = cur.t - prev.t;
        if (dt <= 0.0005) continue;
        addEdge(prev.node, cur.node, dt * len * w);
      }
    });

    return { nodes: nodes, adj: adj, anchorNodes: anchorNodes };
  }

  function roadRoute(anchors, opts) {
    const pts = pathPoints(anchors);
    if (pts.length < 2 || !(CC.roadSegments && CC.roadSegments.length)) return pts;
    const graph = buildRouteGraph(pts, opts && opts.mergeDistance);
    const { nodes, adj, anchorNodes } = graph;
    const n = nodes.length;
    const dist = new Array(n), prev = new Array(n), used = new Array(n);
    function leg(fromNode, toNode) {
      if (fromNode < 0 || toNode < 0) return null;
      if (fromNode === toNode) return [{ x: nodes[fromNode].x, z: nodes[fromNode].z }];
      dist.fill(Infinity); prev.fill(-1); used.fill(false);
      dist[fromNode] = 0;
      for (let k = 0; k < n; k++) {
        let u = -1;
        for (let i = 0; i < n; i++) {
          if (!used[i] && (u < 0 || dist[i] < dist[u])) u = i;
        }
        if (u < 0 || u === toNode || dist[u] === Infinity) break;
        used[u] = true;
        const edges = adj[u];
        for (let j = 0; j < edges.length; j++) {
          const e = edges[j];
          const nd = dist[u] + e.cost;
          if (nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = u; }
        }
      }
      if (dist[toNode] === Infinity) return null;
      const out = [];
      for (let at = toNode; at >= 0; at = prev[at]) out.push({ x: nodes[at].x, z: nodes[at].z });
      out.reverse();
      return out;
    }
    const route = [];
    function push(p) {
      const last = route[route.length - 1];
      if (!last || Math.hypot(last.x - p.x, last.z - p.z) > 0.35) route.push({ x: p.x, z: p.z });
    }
    for (let i = 0; i < anchorNodes.length - 1; i++) {
      const path = leg(anchorNodes[i], anchorNodes[i + 1]);
      if (path) path.forEach(push);
      else {
        // Fallback between anchor projections if the graph is disconnected.
        const hitA = nearestSegmentTo(pts[i].x, pts[i].z);
        const hitB = nearestSegmentTo(pts[i + 1].x, pts[i + 1].z);
        if (hitA) push({ x: hitA.x, z: hitA.z });
        if (hitB) push({ x: hitB.x, z: hitB.z });
      }
    }
    return route.length >= 2 ? route : pts;
  }

  function routeMetrics(route) {
    if (!route || !route.length) return { cum: [0], total: 0 };
    if (route._cum && route._cum.length === route.length) {
      return { cum: route._cum, total: route._total || 0 };
    }
    const cum = [0];
    let total = 0;
    for (let i = 1; i < route.length; i++) {
      total += Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z);
      cum.push(total);
    }
    route._cum = cum;
    route._total = total;
    return { cum: cum, total: total };
  }

  function routeLength(route) {
    return routeMetrics(route).total;
  }

  // Sample a road route by metres and shift into the right-hand travel lane so
  // oncoming traffic and road edges stay clear.
  function roadDrive(route, distance, opts) {
    if (!route || !route.length) return { x: 0, z: 0, h: 0 };
    if (route.length === 1) return { x: route[0].x, z: route[0].z, h: 0 };
    const m = routeMetrics(route);
    const cum = m.cum;
    const d = clamp(Number(distance) || 0, 0, m.total);
    let i = 1;
    while (i < cum.length - 1 && cum[i] < d) i++;
    const a = route[i - 1], b = route[i];
    const segLen = Math.max(0.0001, cum[i] - cum[i - 1]);
    const t = clamp((d - cum[i - 1]) / segLen, 0, 1);
    const cx = lerp(a.x, b.x, t), cz = lerp(a.z, b.z, t);
    const h = Math.atan2(b.x - a.x, b.z - a.z);
    let lane = opts && opts.lane != null ? opts.lane : 2.0;
    if (opts && opts.lane === 'auto') lane = null;
    if (lane == null) {
      const nr = CC.nearestRoad ? CC.nearestRoad(cx, cz) : null;
      const width = (nr && nr.width) || 10;
      lane = clamp(width * 0.22, 1.1, 2.5);
    }
    if (opts && opts.lane === false) lane = 0;
    // Right-hand travel lane: for +Z forward (h = 0), right is -X. The old
    // +X offset put cutscene traffic on the oncoming side of the centreline.
    return {
      x: cx - Math.cos(h) * lane,
      z: cz + Math.sin(h) * lane,
      h: h,
      lane: lane,
      cx: cx,
      cz: cz
    };
  }

  // Stateful road driver for cutscene couriers. It advances along a roadRoute
  // using roadDrive (right-hand lane) and brakes for red/amber traffic signals
  // using the same signal table as NPC traffic, so briefing cars stay on the
  // road and never run a light.
  let _cutsceneCarCache = null;
  function cutsceneSolidCars() {
    if (_cutsceneCarCache) return _cutsceneCarCache;
    const cars = [];
    const v = new THREE.Vector3(), q = new THREE.Quaternion(), f = new THREE.Vector3();
    function addCar(x, z, heading, hw, hl) {
      if (!isFinite(x) || !isFinite(z) || !(hw > 0) || !(hl > 0)) return;
      cars.push({ x: x, z: z, c: Math.cos(heading || 0), s: Math.sin(heading || 0), hw: hw, hl: hl });
    }
    (CC.staticParkedCars || []).forEach(function (g) {
      if (!g || !g.parent) return;
      const col = g.userData && g.userData.vehicleCollision;
      if (!col) return;
      g.updateWorldMatrix(true, false);
      g.getWorldPosition(v);
      g.getWorldQuaternion(q);
      f.set(0, 0, 1).applyQuaternion(q);
      addCar(v.x, v.z, Math.atan2(f.x, f.z), col.halfWidth, col.halfLength);
    });
    const N = CC.NPCSystem;
    if (N && N.parkedCars) {
      for (let i = 0; i < N.parkedCars.length; i++) {
        const a = N.parkedCars[i];
        if (!a || a.disabled || a.stolen || !a.group || a.group.visible === false) continue;
        const col = a.visual && a.visual.collision;
        if (!col) continue;
        addCar(a.group.position.x, a.group.position.z, a.group.rotation.y, col.halfWidth, col.halfLength);
      }
    }
    _cutsceneCarCache = cars;
    return cars;
  }
  function cutsceneBlocked(pose, radius) {
    if (!pose) return false;
    let hit = false;
    if (typeof CC.forEachNearbyObstacle === 'function') {
      CC.forEachNearbyObstacle(pose.x, pose.z, radius + 4, function (o) {
        if (hit || !o || o.disabled) return;
        if (o.box && o.hx > 0 && o.hz > 0) {
          const cx = clamp(pose.x, o.x - o.hx, o.x + o.hx);
          const cz = clamp(pose.z, o.z - o.hz, o.z + o.hz);
          if (Math.hypot(pose.x - cx, pose.z - cz) < radius) hit = true;
        } else if (Math.hypot(pose.x - o.x, pose.z - o.z) < (o.r || 0.5) + radius) {
          hit = true;
        }
      });
    }
    if (hit) return true;
    const cars = cutsceneSolidCars();
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      const dx = pose.x - car.x, dz = pose.z - car.z;
      const lx = dx * car.c - dz * car.s;
      const lz = dx * car.s + dz * car.c;
      const ex = Math.max(Math.abs(lx) - car.hw, 0);
      const ez = Math.max(Math.abs(lz) - car.hl, 0);
      if (Math.hypot(ex, ez) < radius) return true;
    }
    const N = CC.NPCSystem;
    if (N) {
      const peds = N.pedestrians || [];
      for (let i = 0; i < peds.length; i++) {
        const p = peds[i];
        if (!p || p.inVehicle || p.disposed || !p.position || !p.group || p.group.visible === false) continue;
        if (Math.hypot(pose.x - p.position.x, pose.z - p.position.z) < radius + 0.42) return true;
      }
      const dogs = N.dogs || [], critters = N.critters || [];
      for (let i = 0; i < dogs.length; i++) {
        const d = dogs[i];
        if (!d || !d.position || !d.group || d.group.visible === false) continue;
        if (Math.hypot(pose.x - d.position.x, pose.z - d.position.z) < radius + 0.32) return true;
      }
      for (let i = 0; i < critters.length; i++) {
        const c = critters[i];
        if (!c || !c.position || !c.group || c.group.visible === false) continue;
        if (Math.hypot(pose.x - c.position.x, pose.z - c.position.z) < radius + 0.24) return true;
      }
    }
    return false;
  }

  function routeDriver(route, opts) {
    const o = opts || {};
    const driveOpts = o.drive || o;
    const carRadius = o.radius == null ? 1.15 : Number(o.radius);
    const state = {
      route: route, d: 0, speed: 0, holding: false, blocked: false,
      pose: roadDrive(route, 0, driveOpts)
    };
    function signalAhead(pose, maxDist) {
      const sigs = (CC.Details && CC.Details.signals) || [];
      if (!sigs.length) return 0;
      const fx = Math.sin(pose.h || 0), fz = Math.cos(pose.h || 0);
      let nearest = 0;
      for (let i = 0; i < sigs.length; i++) {
        const s = sigs[i];
        if (!s || (s.state !== 'red' && s.state !== 'yellow')) continue;
        const dx = s.x - pose.x, dz = s.z - pose.z;
        const along = dx * fx + dz * fz;
        if (along <= 0.5 || along > maxDist) continue;
        const lateral = Math.abs(dx * fz - dz * fx);
        if (lateral > 8.5) continue;
        if (!nearest || along < nearest) nearest = along;
      }
      return nearest;
    }
    state.reset = function (d) {
      state.d = clamp(Number(d) || 0, 0, routeLength(route));
      state.speed = 0;
      state.holding = false;
      state.blocked = false;
      state.pose = roadDrive(route, state.d, driveOpts);
      return state.pose;
    };
    state.update = function (dt, speed, drive) {
      const step = clamp(Number(dt) || 0, 0, 0.1);
      const target = speed == null ? (o.speed == null ? 12 : o.speed) : speed;
      const dOpts = drive || driveOpts;
      const pose = state.pose || roadDrive(route, state.d, dOpts);
      const stopDist = signalAhead(pose, Math.max(6, state.speed * 0.8 + 4));
      state.holding = stopDist > 0;
      if (state.holding) {
        state.speed = Math.max(0, state.speed - 18 * step);
        if (state.speed < 0.35) state.speed = 0;
      } else {
        const accel = o.accel == null ? 8 : o.accel;
        if (state.speed < target) state.speed = Math.min(target, state.speed + accel * step);
        else state.speed = Math.max(target, state.speed - 14 * step);
      }
      const total = routeLength(route);
      const nextD = Math.min(total, state.d + state.speed * step);
      if (nextD > state.d) {
        const nextPose = roadDrive(route, nextD, dOpts);
        if (!state.holding && cutsceneBlocked(nextPose, carRadius)) {
          // Solid courier: stop before fences, buildings, parked cars, people
          // or trees instead of clipping through them.
          state.speed = 0;
          state.blocked = true;
          state.pose = roadDrive(route, state.d, dOpts);
          return state.pose;
        }
        state.blocked = false;
        state.d = nextD;
        state.pose = nextPose;
      } else {
        state.pose = roadDrive(route, state.d, dOpts);
      }
      return state.pose;
    };
    return state;
  }

  // Cutscenes drive through the live world, so move ambient traffic out of the
  // shot temporarily and restore every car when the briefing ends.
  function suppressTraffic(api) {
    const N = CC.NPCSystem;
    if (!N) return;
    const lists = [N.traffic, N.buses, N.policeCars, N.gangCars];
    const hidden = [];
    lists.forEach(function (list) {
      if (!Array.isArray(list)) return;
      for (let i = 0; i < list.length; i++) {
        const car = list[i];
        const g = car && (car.group || (car.visual && car.visual.group));
        if (g && g.visible !== false) {
          g.visible = false;
          hidden.push(g);
        }
      }
    });
    if (api && typeof api.onRestore === 'function') {
      api.onRestore(function () {
        for (let i = 0; i < hidden.length; i++) hidden[i].visible = true;
      });
    }
  }

  function sample(points, fraction) {
    const pts = pathPoints(points);
    if (!pts.length) return { x: 0, z: 0, h: 0 };
    if (pts.length === 1) return { x: pts[0].x, z: pts[0].z, h: 0 };
    const lengths = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const len = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      lengths.push(len); total += len;
    }
    let d = clamp(fraction, 0, 1) * total;
    for (let i = 0; i < lengths.length; i++) {
      if (d <= lengths[i] || i === lengths.length - 1) {
        const p = lengths[i] > 0.0001 ? clamp(d / lengths[i], 0, 1) : 0;
        const a = pts[i], b = pts[i + 1];
        return {
          x: lerp(a.x, b.x, p), z: lerp(a.z, b.z, p),
          h: Math.atan2(b.x - a.x, b.z - a.z)
        };
      }
      d -= lengths[i];
    }
    return { x: pts[pts.length - 1].x, z: pts[pts.length - 1].z, h: 0 };
  }

  function cam(x, y, z, lx, ly, lz, fov, roll) {
    return { x: x, y: y, z: z, lx: lx, ly: ly, lz: lz, fov: fov || 55, roll: roll || 0 };
  }

  function orbit(target, radius, angle, height, lookHeight, fov) {
    const p = target._scenePose || target;
    const y = p.y || 0;
    return cam(
      p.x + Math.sin(angle) * radius, y + height, p.z + Math.cos(angle) * radius,
      p.x, y + (lookHeight || 0), p.z, fov || 50
    );
  }

  function tracking(obj, back, up, side, ahead, fov) {
    const p = obj._scenePose || obj;
    const fx = Math.sin(p.h || 0), fz = Math.cos(p.h || 0);
    const rx = Math.cos(p.h || 0), rz = -Math.sin(p.h || 0);
    return cam(
      p.x - fx * back + rx * (side || 0), p.y + up, p.z - fz * back + rz * (side || 0),
      p.x + fx * (ahead || 0), p.y + 1.1, p.z + fz * (ahead || 0), fov || 55
    );
  }

  function blendCam(a, b, p) {
    const e = smooth(p);
    return cam(
      lerp(a.x, b.x, e), lerp(a.y, b.y, e), lerp(a.z, b.z, e),
      lerp(a.lx, b.lx, e), lerp(a.ly, b.ly, e), lerp(a.lz, b.lz, e),
      lerp(a.fov, b.fov, e)
    );
  }

  function normalChase(p, kind) {
    const fx = Math.sin(p.h || 0), fz = Math.cos(p.h || 0);
    if (kind === 'pedestrian') {
      return cam(p.x - fx * 4.8, p.y + 2.5, p.z - fz * 4.8,
        p.x + fx * 3.2, p.y + 1.45, p.z + fz * 3.2, 62);
    }
    if (kind === 'aircraft') {
      return cam(p.x - fx * 18, p.y + 7.5, p.z - fz * 18,
        p.x + fx * 18, p.y + 2, p.z + fz * 18, 66);
    }
    return cam(p.x - fx * 9.5, p.y + 4.8, p.z - fz * 9.5,
      p.x + fx * 5.5, p.y + 1.55, p.z + fz * 5.5, 64);
  }

  function settleCamera(p, kind, t, duration) {
    const fx = Math.sin(p.h || 0), fz = Math.cos(p.h || 0);
    const rx = Math.cos(p.h || 0), rz = -Math.sin(p.h || 0);
    const wide = cam(p.x + fx * 6 + rx * 7, p.y + (kind === 'aircraft' ? 6 : 3.1),
      p.z + fz * 6 + rz * 7, p.x, p.y + 1.25, p.z, kind === 'pedestrian' ? 48 : 50);
    return blendCam(wide, normalChase(p, kind), clamp(t / Math.max(0.001, duration), 0, 1));
  }

  function vehicleCamera(obj, t, duration) {
    return settleCamera(obj._scenePose, 'vehicle', t, duration);
  }

  function pedCamera(ped, t, duration) {
    return settleCamera({ x: ped.pos.x, y: ped.pos.y, z: ped.pos.z, h: ped.heading || 0 },
      'pedestrian', t, duration);
  }

  function captureCurrent(api) {
    const G = api.G;
    const actor = G.vehicles[G.activeKey] || api.ped;
    const p = actor.pos || api.ped.pos;
    const group = rootOf(actor);
    const isPed = actor === api.ped || !!actor.isPedestrian;
    const launchY = Math.max(groundOrWaterAt(p.x, p.z) + 2.2,
      (p.y || 0) + (actor.isAircraft ? 0.8 : 0));
    return {
      actor: actor, isPed: isPed,
      pose: { x: p.x, y: p.y, z: p.z, h: actor.heading || 0 },
      swimming: !!actor.isSwimming, swimDepth: actor.swimDepth || 0,
      rx: group.rotation.x || 0, rz: group.rotation.z || 0,
      launch: { x: p.x, y: launchY + 0.35, z: p.z, h: actor.heading || 0 }
    };
  }

  function holdCurrent(current) {
    if (!current || !current.actor) return;
    const a = current.actor, p = current.pose, root = rootOf(a);
    if (a.pos && a.pos.set) a.pos.set(p.x, p.y, p.z);
    a.heading = p.h;
    a.speed = 0;
    if (current.isPed) {
      a.isSwimming = current.swimming;
      a.swimDepth = current.swimDepth;
    }
    if (a.setVisible) a.setVisible(true);
    root.position.set(p.x, p.y, p.z);
    root.rotation.order = 'YXZ';
    root.rotation.set(current.rx, p.h, current.rz);
  }

  function currentCamera(current, t, duration) {
    const kind = current.isPed ? 'pedestrian' : (current.actor.isAircraft ? 'aircraft' : 'vehicle');
    return settleCamera(current.pose, kind, t, duration);
  }

  function box(parent, w, h, d, color, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color: color, flatShading: true }));
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function cylinder(parent, rt, rb, h, color, x, y, z, segments) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segments || 10),
      new THREE.MeshLambertMaterial({ color: color, flatShading: true }));
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function beacon(parent, x, z, color, radius, water) {
    const root = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: color, transparent: true, opacity: 0.58,
      side: THREE.DoubleSide, depthWrite: false
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry((radius || 2) * 0.72, radius || 2, 28), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    root.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.5, 7, 8, 1, true), mat.clone());
    beam.material.opacity = 0.22;
    beam.position.y = 3.5;
    root.add(beam);
    adopt(parent, root, 'CutsceneBeacon');
    if (water) placeWater(root, { x: x, z: z, h: 0 }, 0, 0.12);
    else placeGround(root, x, z, 0, 0.04);
    return root;
  }

  function finish(root) {
    if (root) root.traverse(function (o) { o.userData.dynamic = true; });
    if (CC.PS2Pipeline && CC.PS2Pipeline.applyTextures) CC.PS2Pipeline.applyTextures();
  }

  CC.MissionSceneKit = {
    mission: mission, stage: stage, adopt: adopt, vehicle: vehicle, plane: plane, model: model,
    character: character, redneck: redneck, nechaev: nechaev,
    surfaceAt: surfaceAt, waterAt: waterAt, groundOrWaterAt: groundOrWaterAt,
    free: free, place: place, placeWater: placeWater, placeGround: placeGround,
    animateVehicle: animateVehicle, sample: sample, cam: cam, orbit: orbit, tracking: tracking,
    roadRoute: roadRoute, roadDrive: roadDrive, routeLength: routeLength,
    routeDriver: routeDriver, suppressTraffic: suppressTraffic,
    blendCam: blendCam, normalChase: normalChase, vehicleCamera: vehicleCamera, pedCamera: pedCamera,
    captureCurrent: captureCurrent, holdCurrent: holdCurrent, currentCamera: currentCamera,
    box: box, cylinder: cylinder, beacon: beacon, finish: finish,
    clamp: clamp, lerp: lerp, smooth: smooth
  };
})();
