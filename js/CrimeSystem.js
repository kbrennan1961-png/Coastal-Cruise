/* Coastal Cruise - pedestrian crime and cash. Kept separate from the vehicle
   and pedestrian physics; it only reads positions and calls the existing
   wanted-system hooks. */
(function () {
  'use strict';

  const CC = window.CC;
  const U = CC.util;

  const System = (CC.CrimeSystem = {
    money: 500,
    inventory: [],
    assaults: 0,
    robberies: 0,
    lastVictim: null,
    hud: null,
    fpsHud: null,
    _fpsTimer: 0,

    init: function () {
      this.ensureHud();
      this.updateHud();
      return this;
    },

    ensureHud: function () {
      this.hud = document.getElementById('moneyHud');
      if (!this.hud) {
        this.hud = document.createElement('div');
        this.hud.id = 'moneyHud';
        this.hud.className = 'moneyHud';
        const hudRoot = document.getElementById('hud');
        (hudRoot || document.body).appendChild(this.hud);
      }
      this.updateHud();
      // FPS counter directly under the balance.
      this.fpsHud = document.getElementById('fpsHud');
      if (!this.fpsHud) {
        this.fpsHud = document.createElement('div');
        this.fpsHud.id = 'fpsHud';
        this.fpsHud.className = 'fpsHud';
        this.fpsHud.textContent = '— FPS';
        if (this.hud.parentNode) this.hud.parentNode.insertBefore(this.fpsHud, this.hud.nextSibling);
        else document.body.appendChild(this.fpsHud);
      }
      this.updateFpsHud();
    },

    updateHud: function () {
      if (!this.hud) this.ensureHud();
      const value = Math.max(0, Math.round(this.money));
      const padded = String(value).padStart(8, '0');
      if (this.hud) this.hud.textContent = '$' + padded;
    },

    updateFpsHud: function () {
      if (!this.fpsHud) this.fpsHud = document.getElementById('fpsHud');
      if (!this.fpsHud) return;
      // Game.frameAvg is the smoothed real frame time (also correct under
      // the trailer harness's deterministic stepping).
      const avg = CC.Game && CC.Game.frameAvg;
      const fps = avg > 0 ? Math.max(1, Math.round(1 / avg)) : 0;
      this.fpsHud.textContent = fps > 0 ? fps + ' FPS' : '— FPS';
      this.fpsHud.style.color = fps >= 50 || fps === 0 ? '' : (fps >= 25 ? '#ffb020' : '#ff4545');
    },

    addMoney: function (amount) {
      this.money = Math.max(0, this.money + Math.round(amount));
      this.updateHud();
    },

    spendMoney: function (amount) {
      if (this.money < amount) return false;
      this.money -= amount;
      this.updateHud();
      return true;
    },

    // Involuntary fine (busted/wasted): deducts up to the amount on hand
    // and returns what was actually taken, so a broke player bottoms out
    // at $0 instead of going negative or dodging the fine entirely.
    chargeFine: function (amount) {
      const taken = Math.min(Math.max(0, Math.round(this.money)), Math.max(0, Math.round(amount)));
      if (taken <= 0) return 0;
      this.money -= taken;
      this.updateHud();
      return taken;
    },

    message: function (text) {
      if (CC.Game && CC.Game.showMessage) CC.Game.showMessage(text, 3);
    },

    isVictim: function (p) {
      return !!p && !!p.position && !p.isPlayer && p.role !== 'cop' &&
        !p.inVehicle && p._crimeRobbed !== true;
    },

    nearestVictim: function (pos, radius, predicate) {
      const people = (CC.NPCSystem && CC.NPCSystem.pedestrians) || [];
      let best = null, bestD = radius || 3.6;
      for (let i = 0; i < people.length; i++) {
        const p = people[i];
        if (!this.isVictim(p)) continue;
        if (predicate && !predicate(p)) continue;
        const d = U.distance2D(pos.x, pos.z, p.position.x, p.position.z);
        if (d < bestD) { bestD = d; best = p; }
      }
      return best;
    },

    canRob: function (pos) {
      return !!this.nearestVictim(pos, 3.6, function (p) {
        return p._crimeHealth <= 0;
      });
    },

    // Shared melee / firearm damage entry point. Keeping the health and crime
    // reporting here means every weapon uses the same robbery and wanted rules.
    damagePedestrian: function (victim, amount, opts) {
      opts = opts || {};
      if (!victim || !victim.position || victim.isPlayer || victim.inVehicle ||
          victim._crimeRobbed || victim._crimeDown) return false;
      const damage = Math.max(0.01, Number(amount) || 1);
      victim._crimeHealth = (victim._crimeHealth == null ? 2 : victim._crimeHealth) - damage;
      victim._crimeHitAt = (CC.Game && CC.Game.time) || 0;
      const down = victim._crimeHealth <= 0;
      if (down) {
        victim._crimeHealth = 0;
        victim._crimeDown = true;
        victim.fleeTimer = 0;
        victim.speed = 0;
      }
      if (victim.downloaded) {
        if (down && victim.downloaded.setClip) victim.downloaded.setClip('Death', false);
        else if (victim.downloaded.trigger) victim.downloaded.trigger(down ? 'Death' : 'Hit');
      }
      this.lastVictim = victim;
      this.assaults++;
      const cop = victim.role === 'cop';
      if (CC.NPCSystem && CC.NPCSystem.reportCrime && !victim._crimeReported) {
        victim._crimeReported = true;
        CC.NPCSystem.reportCrime(opts.reason || (cop ? 'Attack police officer' : 'Attack pedestrian'),
          cop ? { instant: true } : { delay: opts.delay == null ? 20 : opts.delay });
      }
      if (!opts.silent) {
        if (down) this.message(cop ? 'The officer is down.' : 'The pedestrian is down — press E to steal their cash');
        else this.message(opts.hitMessage || 'You beat up a pedestrian. Hit them again.');
      }
      return true;
    },

    attack: function (pos) {
      if (!pos) return false;
      const victim = this.nearestVictim(pos, 3.6, function (p) { return !p._crimeDown; });
      if (!victim) return false;
      return this.damagePedestrian(victim, 1, { reason: 'Beat up pedestrian', delay: 20 });
    },

    rob: function (pos) {
      if (!pos) return false;
      const victim = this.nearestVictim(pos, 3.6, function (p) {
        return p._crimeHealth <= 0;
      });
      if (!victim) return false;
      const cash = 24 + Math.floor(Math.random() * 71);
      victim._crimeRobbed = true;
      victim._crimeHealth = 0;
      this.lastVictim = victim;
      this.robberies++;
      this.addMoney(cash);
      if (CC.NPCSystem && CC.NPCSystem.reportCrime) {
        CC.NPCSystem.reportCrime('Steal money from pedestrian', { delay: 35 });
      }
      this.message('Stole $' + cash + ' — cash on hand $' + this.money);
      return true;
    },

    currentHint: function (pos) {
      if (this.canRob(pos)) return 'E / R3 &nbsp;•&nbsp; STEAL CASH';
      if (this.nearestVictim(pos, 3.6)) return 'F / LMB / RT &nbsp;•&nbsp; FIRE';
      return '';
    },

    update: function (dt) {
      // Refresh the FPS counter 4x/sec from sim time (cheap DOM write).
      this._fpsTimer = (this._fpsTimer || 0) + (dt || 0);
      if (this._fpsTimer >= 0.25) {
        this._fpsTimer = 0;
        this.updateFpsHud();
      }
      const people = (CC.NPCSystem && CC.NPCSystem.pedestrians) || [];
      const now = (CC.Game && CC.Game.time) || 0;
      for (let i = 0; i < people.length; i++) {
        const p = people[i];
        if (p._crimeHealth > 0 && p._crimeHitAt != null &&
            now - p._crimeHitAt > 30) {
          p._crimeHealth = 2;
          p._crimeReported = false;
          p._crimeHitAt = null;
        }
      }
    }
  });
})();
