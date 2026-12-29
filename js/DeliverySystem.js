/* Coastal Cruise - food delivery gigs. Stop at a restaurant to pick up an
   order, follow the GPS marker to a numbered home, then stop at the porch to
   hand it to the resident and get paid. No new keys or fetch calls: it reuses
   the existing waypoint router, the cash HUD and the ordinary pedestrian NPC. */
(function () {
  'use strict';

  const CC = window.CC;
  const U = CC.util;

  const FIRST_NAMES = [
    'Alex', 'Bailey', 'Casey', 'Dana', 'Emery', 'Frankie', 'Harper', 'Indigo',
    'Jamie', 'Kai', 'Logan', 'Morgan', 'Noel', 'Parker', 'Quinn', 'Riley',
    'Sam', 'Taylor', 'Unity', 'Val', 'Wren', 'Yara'
  ];

  function markerTexture(text, color) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(8, 24, 30, 0.88)';
    g.fillRect(8, 18, 240, 92);
    g.strokeStyle = color;
    g.lineWidth = 5;
    g.strokeRect(8, 18, 240, 92);
    g.fillStyle = color;
    g.font = 'bold 46px Arial';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 64, 224);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const System = (CC.DeliverySystem = {
    ready: false,
    restaurants: [],
    addresses: [],
    active: null,
    resident: null,
    marker: null,
    pickupSprite: null,
    deliverySprite: null,
    cooldowns: {},
    pickupCandidate: null,
    pickupDwell: 0,
    deliveryDwell: 0,
    lastAddressKey: null,
    deliveriesStarted: 0,
    deliveries: 0,
    earnings: 0,
    productDeliveries: 0,
    productEarnings: 0,

    init: function (scene) {
      this.scene = scene || (CC.Game && CC.Game.scene) || null;
      this.restaurants = this.buildRestaurants();
      this.addresses = ((CC.Details && CC.Details.deliveryAddresses) || []).filter(function (a) {
        return a && isFinite(a.x) && isFinite(a.z) && a.label;
      });
      this.buildMarker();
      this.ready = !!(this.scene && this.restaurants.length && this.addresses.length);
      return this;
    },

    buildRestaurants: function () {
      const list = [];
      const seen = {};
      function add(r) {
        if (!r || !isFinite(r.x) || !isFinite(r.z) || seen[r.key]) return;
        seen[r.key] = true;
        list.push(r);
      }
      const venues = (CC.InteriorSystem && CC.InteriorSystem.venues) || [];
      venues.forEach(function (v) {
        if (v.type !== 'restaurant') return;
        add({ key: 'venue-' + v.key, name: v.name, x: v.doorX, z: v.doorZ });
      });
      ((CC.Details && CC.Details.foodPickupSites) || []).forEach(function (r) {
        add({ key: 'boardwalk-' + r.key, name: r.name, x: r.x, z: r.z });
      });
      const fast = CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.fastfood;
      if (fast) {
        // The drag-bay pickup window sits just east of the Burger Bay kitchen.
        add({ key: 'fastfood', name: 'BURGER BAY', x: fast.x + 11, z: fast.z - 3 });
      }
      return list;
    },

    buildMarker: function () {
      if (!this.scene || this.marker) return;
      const group = new THREE.Group();
      // GTA-style inverted translucent yellow cones. Rotate the geometry so
      // the apex points straight down; the mesh local origin is centered on
      // the cone's height, so the base Y positions set the tip height.
      function makeCone(name, height, radius, opacity, tipHeight) {
        const geo = new THREE.ConeGeometry(radius, height, 10, 1, false);
        geo.rotateX(Math.PI);
        const mat = new THREE.MeshBasicMaterial({
          color: 0xffd500, transparent: true, opacity: opacity,
          depthWrite: false, side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = name;
        mesh.position.y = height * 0.5 + tipHeight;
        mesh.renderOrder = 4;
        mesh.visible = false;
        return mesh;
      }
      const pickupCone = makeCone('DeliveryPickupCone', 3.2, 1.15, 0.55, 1.0);
      const deliveryCone = makeCone('DeliveryDestinationCone', 4.8, 1.7, 0.62, 1.1);
      group.add(pickupCone, deliveryCone);
      group.visible = false;
      this.scene.add(group);
      this.marker = group;
      this.pickupSprite = null;
      this.deliverySprite = null;
      this.markerBeam = null;
      this.markerRing = null;
      this.pickupCone = pickupCone;
      this.pickupConeBaseY = pickupCone.position.y;
      this.deliveryCone = deliveryCone;
      this.deliveryConeBaseY = deliveryCone.position.y;
    },

    canUse: function (v) {
      return !!(v && v.pos && !v.isFpv && !v.isAircraft &&
        !(v.spec && v.spec.water));
    },

    nearestRestaurant: function (pos, radius, ignoreCooldown) {
      if (!pos) return null;
      let best = null, bestD = radius || 10;
      const now = (CC.Game && CC.Game.time) || 0;
      for (let i = 0; i < this.restaurants.length; i++) {
        const r = this.restaurants[i];
        if (!ignoreCooldown && now < (this.cooldowns[r.key] || 0)) continue;
        const d = U.distance2D(pos.x, pos.z, r.x, r.z);
        if (d < bestD) { bestD = d; best = r; }
      }
      return best;
    },

    startOrder: function (restaurant) {
      if (!restaurant || this.active) return false;
      let pool = this.addresses.filter(function (a) {
        return a.key !== this.lastAddressKey &&
          U.distance2D(restaurant.x, restaurant.z, a.x, a.z) > 55;
      }, this);
      if (!pool.length) pool = this.addresses;
      const address = U.pick(Math.random, pool);
      if (!address) return false;
      const route = U.distance2D(restaurant.x, restaurant.z, address.x, address.z);
      const payout = Math.round(20 + route * 0.14 + Math.random() * 14);
      // Every third food delivery doubles as a front for a Pine Market
      // Dispensary product packet, adding a contraband distribution bonus.
      const orderNumber = this.deliveriesStarted + 1;
      const front = (orderNumber % 3 === 0);
      const productBonus = front ? Math.round(95 + route * 0.05 + Math.random() * 45) : 0;
      this.active = {
        restaurant: restaurant,
        address: address,
        payout: payout,
        route: route,
        front: front,
        productBonus: productBonus,
        startedAt: (CC.Game && CC.Game.time) || 0
      };
      this.lastAddressKey = address.key;
      this.cooldowns[restaurant.key] = ((CC.Game && CC.Game.time) || 0) + 25;
      this.deliveriesStarted++;
      this.pickupCandidate = null;
      this.pickupDwell = 0;
      this.deliveryDwell = 0;
      this.spawnResident(address);
      if (CC.Game && CC.Game.setWaypoint) CC.Game.setWaypoint(address.x, address.z);
      if (CC.Game && CC.Game.showMessage) {
        if (front) {
          CC.Game.showMessage('Order + product packet loaded — deliver to ' + address.label +
            ' · food $' + payout + ' + product $' + productBonus, 4.6);
        } else {
          CC.Game.showMessage('Order picked up — deliver to ' + address.label +
            ' · $' + payout, 4);
        }
      }
      return true;
    },

    spawnResident: function (address) {
      this.removeResident();
      if (!this.scene || !CC.Pedestrian || !CC.NPCSystem) return;
      const p = new CC.Pedestrian(this.scene, address.residentX, address.residentZ,
        'resident', { x: address.homeX, z: address.homeZ, spread: 1.2 });
      p.isDeliveryResident = true;
      p.residentName = U.pick(Math.random, FIRST_NAMES) + ' ' + address.residentName;
      p.speed = 0;
      p.idleTimer = 9999;
      p.homeRadius = 1.2;
      p.target.set(address.residentX, address.residentZ);
      p.heading = Math.random() * Math.PI * 2;
      CC.NPCSystem.pedestrians.push(p);
      this.resident = p;
    },

    removeResident: function () {
      const p = this.resident;
      this.resident = null;
      if (!p) return;
      const list = (CC.NPCSystem && CC.NPCSystem.pedestrians) || [];
      const i = list.indexOf(p);
      if (i >= 0) list.splice(i, 1);
      if (typeof p.dispose === 'function') {
        p.dispose();
      } else {
        if (p.modelAdapter) {
          try { p.modelAdapter.detach(false); } catch (e) {}
          p.modelAdapter = null;
        }
        if (p.group && p.group.parent) p.group.parent.remove(p.group);
      }
    },

    completeOrder: function () {
      const order = this.active;
      if (!order) return;
      const productBonus = order.front ? Math.max(0, Number(order.productBonus) || 0) : 0;
      const total = order.payout + productBonus;
      if (CC.CrimeSystem && CC.CrimeSystem.addMoney) CC.CrimeSystem.addMoney(total);
      this.deliveries++;
      this.earnings += total;
      if (order.front) {
        this.productDeliveries++;
        this.productEarnings += productBonus;
      }
      this.removeResident();
      this.active = null;
      this.deliveryDwell = 0;
      // Remove the delivery beacon immediately on hand-off.
      if (this.deliveryCone) this.deliveryCone.visible = false;
      if (this.pickupCone) this.pickupCone.visible = false;
      if (this.marker) this.marker.visible = false;
      if (CC.Game && CC.Game.clearWaypoint) CC.Game.clearWaypoint(true);
      // Classic GTA III "mission passed" banner + chime, payout stacked below.
      const showBanner = CC.showGTA3Banner || (CC.Game && CC.Game.showGTA3Banner);
      if (showBanner) {
        showBanner('DELIVERY PASSED!', '+$' + total +
          (order.front ? ' · PRODUCT PACKET MOVED' : ''));
      }
      if (CC.Game && CC.Game.showMessage) {
        const cash = CC.CrimeSystem ? CC.CrimeSystem.money : this.earnings;
        if (order.front) {
          CC.Game.showMessage('Delivered to ' + order.address.label + ' — food +$' +
            order.payout + ', Pine Market product packet +$' + productBonus +
            ' · cash $' + cash, 3.8);
        } else {
          CC.Game.showMessage('Delivered to ' + order.address.label + ' — +$' +
            order.payout + ' · cash $' + cash, 3.2);
        }
      }
    },

    updateMarker: function (x, z, kind, time) {
      if (!this.marker) return;
      this.marker.visible = true;
      const ground = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(x, z, { mode: 'pedestrian' })
        : (CC.heightAt ? CC.heightAt(x, z) : 0);
      this.marker.position.set(x, ground, z);
      const pickup = kind === 'pickup';
      if (this.pickupCone) {
        this.pickupCone.visible = pickup;
        if (pickup) this.pickupCone.position.y = this.pickupConeBaseY + Math.sin(time * 3) * 0.25;
      }
      if (this.deliveryCone) {
        this.deliveryCone.visible = !pickup;
        if (!pickup) {
          this.deliveryCone.position.y = this.deliveryConeBaseY + Math.sin(time * 3) * 0.32;
          this.deliveryCone.rotation.y += 0.08;
        }
      }
    },

    update: function (dt, v) {
      if (!this.ready || !v || !v.pos) return;
      const Game = CC.Game;
      const time = (Game && Game.time) || 0;
      const delta = Number(dt) || 0;
      // GTA-style beacon cones animate every frame in the main loop.
      if (this.pickupCone) {
        this.pickupCone.position.y = this.pickupConeBaseY + Math.sin(time * 3) * 0.25;
        this.pickupCone.rotation.y += delta * 1.5;
      }
      if (this.deliveryCone && this.deliveryCone.visible) {
        this.deliveryCone.position.y = this.deliveryConeBaseY + Math.sin(time * 3) * 0.32;
        this.deliveryCone.rotation.y += delta * 1.1;
      }
      const pos = v.pos;
      const speed = Math.abs(v.speed || 0);
      const paused = !!(Game && (Game.mapOpen || Game.safeHouse ||
        (CC.InteriorSystem && CC.InteriorSystem.current)));
      if (!this.canUse(v) || paused) {
        if (this.marker) this.marker.visible = false;
        return;
      }

      if (this.active) {
        const address = this.active.address;
        const d = U.distance2D(pos.x, pos.z, address.x, address.z);
        this.updateMarker(address.x, address.z, 'delivery', time);
        if (d < 9 && speed < 4.2) {
          this.deliveryDwell += dt;
          if (this.deliveryDwell >= 0.9) this.completeOrder();
        } else {
          this.deliveryDwell = Math.max(0, this.deliveryDwell - dt * 0.6);
        }
        return;
      }

      const nearby = this.nearestRestaurant(pos, 10, false);
      if (nearby && speed < 3.6) {
        if (this.pickupCandidate !== nearby.key) {
          this.pickupCandidate = nearby.key;
          this.pickupDwell = 0;
        }
        this.pickupDwell += dt;
        if (this.pickupDwell >= 1.1) this.startOrder(nearby);
      } else {
        this.pickupCandidate = null;
        this.pickupDwell = 0;
      }
      const sign = this.nearestRestaurant(pos, 130, true);
      if (sign) this.updateMarker(sign.x, sign.z, 'pickup', time);
      else if (this.marker) this.marker.visible = false;
    },

    currentHint: function (pos, v) {
      if (!this.ready || !pos) return '';
      const Game = CC.Game;
      if (Game && (Game.mapOpen || Game.safeHouse ||
        (CC.InteriorSystem && CC.InteriorSystem.current))) return '';
      const speed = Math.abs((v && v.speed) || 0);
      if (this.active) {
        const d = U.distance2D(pos.x, pos.z, this.active.address.x, this.active.address.z);
        if (d < 12) {
          return speed < 4.2
            ? 'AT THE PORCH &nbsp;•&nbsp; HANDING OVER THE ORDER'
            : 'SLOW DOWN TO DELIVER &nbsp;•&nbsp; ' + this.active.address.label;
        }
        return (this.active.front ? 'FOOD FRONT + PRODUCT PACKET &nbsp;•&nbsp; ' : 'FOOD DELIVERY &nbsp;•&nbsp; ') +
          this.active.address.label + ' &nbsp;·&nbsp; ' + Math.round(d) + 'm';
      }
      const r = this.nearestRestaurant(pos, 10, false);
      if (!r) return '';
      return speed < 3.6
        ? 'STOP TO PICK UP A FOOD DELIVERY'
        : 'SLOW DOWN FOR FOOD DELIVERY';
    }
  });
})();
