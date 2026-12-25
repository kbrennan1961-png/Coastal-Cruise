/* Coastal Cruise - Shadow Fleet submarine berths and strait patrols.
 * Two enterable docked boats (Neon City oil terminal + mainland refinery),
 * plus two independent patrols. All use the same downloaded CC0 submarine.
 */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};
  const THREE = window.THREE;
  if (!THREE) return;

  const BERTHS = [
    {
      id: 'neon-oil-terminal', x: 490, z: -1890, heading: Math.PI / 2,
      pedPose: { x: 490, z: -1875.4, h: 0 }, pedY: 4.02,
      label: 'Shadow Fleet — Neon Oil Terminal'
    },
    {
      id: 'mainland-refinery', x: 212.92865569136606, z: -432.5685360511062,
      heading: 0.9398163166621014,
      pedPose: { x: 221.4068780931337, z: -426.3742043756012, h: 0.94 }, pedY: 2.9,
      label: 'Shadow Fleet — Mainland Refinery'
    }
  ];
  const PATROL_ROUTES = [
    {
      speed: 3.0, depth: 2.4, start: 0,
      points: [[250, -560], [360, -920], [480, -1280], [540, -1580], [500, -1760], [390, -1450], [280, -1000]]
    },
    {
      speed: 2.55, depth: 4.2, start: 0.46,
      points: [[500, -1760], [560, -1430], [470, -1060], [340, -700], [250, -560], [330, -960], [430, -1380]]
    }
  ];

  function waterY(x, z, time, offset) {
    return CC.RetroWater && CC.RetroWater.waterYFor
      ? CC.RetroWater.waterYFor(x, z, time || 0, offset == null ? 0.12 : offset)
      : ((CC.C && CC.C.SEA_LEVEL) || 0) + (offset == null ? 0.12 : offset);
  }
  function routeData(points) {
    const pts = points.map((p) => ({ x: p[0], z: p[1] }));
    const cum = [0];
    for (let i = 1; i <= pts.length; i++) {
      const a = pts[i - 1], b = pts[i % pts.length];
      cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
    }
    return { points: pts, cum: cum, total: cum[cum.length - 1] };
  }
  function sampleRoute(route, s) {
    let d = ((s % route.total) + route.total) % route.total;
    for (let i = 0; i < route.points.length; i++) {
      const a = route.points[i], b = route.points[(i + 1) % route.points.length];
      const len = route.cum[i + 1] - route.cum[i];
      if (d <= len || i === route.points.length - 1) {
        const t = len > 0.001 ? d / len : 0;
        return {
          x: a.x + (b.x - a.x) * t,
          z: a.z + (b.z - a.z) * t,
          heading: Math.atan2(b.x - a.x, b.z - a.z)
        };
      }
      d -= len;
    }
    const last = route.points[route.points.length - 1];
    return { x: last.x, z: last.z, heading: 0 };
  }

  const Fleet = CC.SubmarineFleet = {
    berths: [],
    patrols: [],
    initialized: false,

    init(scene) {
      if (this.initialized || !scene || !CC.VehicleFactory) return this;
      this.scene = scene;
      CC.submarineSpawns = this.berths;
      BERTHS.forEach((def, index) => {
        const visual = CC.VehicleFactory.build('submarine');
        const group = visual.group;
        group.name = 'SHADOW_FLEET_BERTH_' + def.id.toUpperCase().replace(/-/g, '_');
        group.position.set(def.x, waterY(def.x, def.z, 0, 0.25), def.z);
        group.rotation.y = def.heading;
        scene.add(group);
        const spawn = {
          key: 'submarine', kind: 'submarine', isSubmarine: true,
          id: def.id, label: def.label,
          x: def.x, z: def.z, heading: def.heading, altitude: 0,
          model: group, group: group, visual: visual,
          pedPose: def.pedPose, pedY: def.pedY,
          stolen: false, disabled: false, index: index,
          setStolen: function (value) {
            this.stolen = !!value;
            this.disabled = !!value;
            if (this.model) this.model.visible = !value;
          }
        };
        this.berths.push(spawn);
        CC.aircraftSpawns = CC.aircraftSpawns || [];
        CC.aircraftSpawns.push(spawn);
      });
      // Direct vehicle-menu selection uses the Neon City berth by default.
      CC.submarineSpawn = this.berths[0] || null;

      PATROL_ROUTES.forEach((def, index) => {
        const visual = CC.VehicleFactory.build('submarine');
        const group = visual.group;
        group.name = 'SHADOW_FLEET_STRAIT_PATROL_' + (index + 1);
        scene.add(group);
        const route = routeData(def.points);
        const patrol = {
          kind: 'submarine', label: 'Shadow Fleet patrol',
          group: group, visual: visual, route: route,
          s: route.total * def.start, speed: def.speed, depth: def.depth,
          phase: index * 1.9, pos: { x: 0, z: 0 }, heading: 0,
          disabled: false, stolen: false,
          update: function (dt) {
            this.s += this.speed * Math.min(0.05, Math.max(0, dt || 0));
            const pose = sampleRoute(this.route, this.s);
            const t = (CC.Game && CC.Game.time) || 0;
            this.pos.x = pose.x; this.pos.z = pose.z;
            this.heading = pose.heading;
            this.group.position.set(pose.x,
              waterY(pose.x, pose.z, t, 0.12) - this.depth + Math.sin(t * 0.45 + this.phase) * 0.05,
              pose.z);
            this.group.rotation.order = 'YXZ';
            this.group.rotation.y = pose.heading;
            this.group.rotation.x = Math.sin(t * 0.55 + this.phase) * 0.018;
            if (visual.spin && visual.spin.prop) visual.spin.prop.rotation.z += dt * 16;
          }
        };
        patrol.update(0);
        this.patrols.push(patrol);
        if (CC.NPCSystem && CC.NPCSystem.watercraft) CC.NPCSystem.watercraft.push(patrol);
      });
      this.initialized = true;
      return this;
    }
  };
})();
