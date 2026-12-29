/* MarinaFuelSystem.js
 * Boat proximity refueling system for the Harbor Marina fuel pier.
 * Standard "three" import only.
 */
import * as THREE from 'three';

export class MarinaFuelSystem {
  constructor(options = {}) {
    this.dockGroup = options.dockGroup || null;
    this.autoRefuel = options.autoRefuel === true;
    this.freeFuel = options.freeFuel === true;
    this.pricePerUnit = options.pricePerUnit != null ? Number(options.pricePerUnit) : 2;
    this.refuelRate = options.refuelRate != null ? Number(options.refuelRate) : 18;
    this.maxSpeed = options.maxSpeed != null ? Number(options.maxSpeed) : 2.5;
    this.margin = options.margin != null ? Number(options.margin) : 1.5;
    this.enabled = options.enabled !== false;

    this.onPromptChange = typeof options.onPromptChange === 'function' ? options.onPromptChange : null;
    this.onRefuel = typeof options.onRefuel === 'function' ? options.onRefuel : null;

    this.audioContext = options.audioContext || null;
    this._ownsAudioContext = !options.audioContext;
    this._humOsc = null;
    this._humGain = null;
    this._humFilter = null;
    this._audioActive = false;
    this._tickTimer = 0;
    this._audioBlocked = false;

    this.dockSpace = !!this.dockGroup;
    this.zones = [];
    this.worldZones = [];
    this._setZones(options.zones);
    this._tempPos = new THREE.Vector3();
    this.promptState = { visible: false, text: '', progress: 0, isRefueling: false };
    this._lastPromptKey = '';
    this._lastPlayerBoat = null;
    this._fullChimed = false;
    this._zoneActive = false;
    this._insufficient = false;
    this.cash = typeof options.playerCash === 'number' ? options.playerCash : null;
    this.cashGetter = typeof options.getCash === 'function' ? options.getCash : null;
  }

  _defaultZones() {
    const minY = -0.5, maxY = 4.0;
    return [
      // Off the end of the fuel pier (dock-local coordinates).
      new THREE.Box3(new THREE.Vector3(-5.5, minY, 58.0), new THREE.Vector3(5.5, maxY, 62.5)),
      // 2.5 m buffer band along the left edge of the fuel pier.
      new THREE.Box3(new THREE.Vector3(-8.0, minY, 46.0), new THREE.Vector3(-5.5, maxY, 62.5)),
      // 2.5 m buffer band along the right edge of the fuel pier.
      new THREE.Box3(new THREE.Vector3(5.5, minY, 46.0), new THREE.Vector3(8.0, maxY, 62.5))
    ];
  }

  _setZones(zones) {
    let list = zones;
    if (!Array.isArray(list) || !list.length) {
      const col = this.dockGroup && this.dockGroup.userData && this.dockGroup.userData.colliders;
      if (col && Array.isArray(col.fuelZones) && col.fuelZones.length) list = col.fuelZones;
    }
    if (!Array.isArray(list) || !list.length) list = this._defaultZones();
    this.zones = list.map(function (z) {
      if (z && z.isBox3) return z;
      if (z && z.min && z.max) {
        return new THREE.Box3(
          new THREE.Vector3(z.min.x, z.min.y, z.min.z),
          new THREE.Vector3(z.max.x, z.max.y, z.max.z)
        );
      }
      return new THREE.Box3();
    });
    // Expansion by 1.5 m proximity margin (use x/z/y so boats on the surface
    // always intersect the trigger volumes).
    const m = this.margin;
    this.expandedZones = this.zones.map(function (z) {
      return z.clone().expandByScalar(m);
    });
  }

  setPromptCallback(cb) {
    this.onPromptChange = typeof cb === 'function' ? cb : null;
    return this;
  }

  _emitPrompt(visible, text, progress, isRefueling) {
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    const key = (visible ? '1' : '0') + '|' + text + '|' + (isRefueling ? '1' : '0');
    const state = this.promptState;
    const changed = key !== this._lastPromptKey ||
      Math.abs(p - state.progress) > 0.001;
    state.visible = !!visible;
    state.text = text || '';
    state.progress = p;
    state.isRefueling = !!isRefueling;
    if (changed || visible) {
      this._lastPromptKey = key;
      if (this.onPromptChange) {
        try {
          this.onPromptChange({
            visible: state.visible, text: state.text,
            progress: state.progress, isRefueling: state.isRefueling
          });
        } catch (e) {}
      }
    }
  }

  _toCheckPos(playerBoat) {
    const p = playerBoat && playerBoat.position ? playerBoat.position : (playerBoat && playerBoat.pos);
    if (!p) return null;
    this._tempPos.set(p.x || 0, p.y || 0, p.z || 0);
    if (this.dockSpace && this.dockGroup) {
      this.dockGroup.updateWorldMatrix(true, false);
      this.dockGroup.worldToLocal(this._tempPos);
    }
    return this._tempPos;
  }

  isInsideZone(playerBoat) {
    if (!playerBoat) return false;
    const p = this._toCheckPos(playerBoat);
    if (!p) return false;
    for (let i = 0; i < this.expandedZones.length; i++) {
      if (this.expandedZones[i].containsPoint(p)) return true;
    }
    return false;
  }

  isEligible(playerBoat) {
    if (!playerBoat || !playerBoat.isWaterVehicle) return false;
    if (Math.abs(Number(playerBoat.speed) || 0) > this.maxSpeed) return false;
    return this.isInsideZone(playerBoat);
  }

  isInZone(playerBoat) {
    return this.isEligible(playerBoat);
  }

  _getCash() {
    if (this.freeFuel) return Infinity;
    if (this.cashGetter) {
      const v = Number(this.cashGetter());
      if (isFinite(v)) return Math.max(0, v);
    }
    if (this.cash != null && isFinite(this.cash)) return Math.max(0, this.cash);
    const CS = (typeof CC !== 'undefined' && CC.CrimeSystem) ||
      (typeof globalThis !== 'undefined' && globalThis.CC && globalThis.CC.CrimeSystem);
    if (CS && typeof CS.money === 'number') return Math.max(0, CS.money);
    return Infinity;
  }

  _deductCash(amount) {
    if (!(amount > 0) || this.freeFuel) return true;
    if (this.cash != null && isFinite(this.cash)) {
      if (this.cash < amount) return false;
      this.cash -= amount;
      return true;
    }
    const CS = (typeof CC !== 'undefined' && CC && CC.CrimeSystem) ||
      (typeof globalThis !== 'undefined' && globalThis.CC && globalThis.CC.CrimeSystem);
    if (CS && typeof CS.money === 'number') {
      if (CS.money < amount) return false;
      if (typeof CS.spendMoney === 'function') return CS.spendMoney(amount) !== false;
      CS.money -= amount;
      if (typeof CS.updateHud === 'function') CS.updateHud();
      return true;
    }
    return true;
  }

  _holdKey(inputState) {
    if (!inputState) {
      const G = (typeof CC !== 'undefined' && CC.Game) ||
        (typeof globalThis !== 'undefined' && globalThis.CC && globalThis.CC.Game);
      return !!(G && G.keys && G.keys.e);
    }
    if (inputState.holdE === true || inputState.interact === true ||
        inputState.interactHold === true || inputState.refuel === true) return true;
    if (inputState.keys) {
      return !!(inputState.keys.e || inputState.keys.E || inputState.keys.holdE);
    }
    if (inputState.e === true) return true;
    if (typeof inputState.interactHold === 'number') return inputState.interactHold > 0.5;
    return false;
  }

  /* ---------- Web Audio API retro PSX pump / tick / chime ---------- */
  _ensureAudio() {
    if (this.audioContext) return this.audioContext;
    if (this._audioBlocked) return null;
    const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
    if (!AC) { this._audioBlocked = true; return null; }
    try {
      this.audioContext = new AC();
    } catch (e) {
      this._audioBlocked = true;
      return null;
    }
    return this.audioContext;
  }

  playFuelAudio(active) {
    const on = !!active;
    if (on === this._audioActive) return;
    const ctx = this._ensureAudio();
    if (!ctx) return;
    if (ctx.state === 'suspended' && ctx.resume) {
      try { ctx.resume(); } catch (e) {}
    }
    this._audioActive = on;
    if (on) {
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        osc.type = 'square';
        osc.frequency.setValueAtTime(85, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(220, now);
        filter.Q.setValueAtTime(0.8, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.035, now + 0.04);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        this._humOsc = osc;
        this._humGain = gain;
        this._humFilter = filter;
        this._tickTimer = 0.15;
      } catch (e) {}
    } else {
      try {
        const now = ctx.currentTime;
        if (this._humGain) {
          this._humGain.gain.cancelScheduledValues(now);
          this._humGain.gain.setValueAtTime(Math.max(0.0001, this._humGain.gain.value), now);
          this._humGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
        }
        if (this._humOsc) {
          this._humOsc.stop(now + 0.09);
        }
      } catch (e) {}
      this._humOsc = null;
      this._humGain = null;
      this._humFilter = null;
    }
  }

  stopFuelAudio() {
    this.playFuelAudio(false);
  }

  playFuelTick() {
    const ctx = this._ensureAudio();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.022);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.045);
    } catch (e) {}
  }

  playFullChime() {
    const ctx = this._ensureAudio();
    if (!ctx) return;
    if (ctx.state === 'suspended' && ctx.resume) {
      try { ctx.resume(); } catch (e) {}
    }
    try {
      const now = ctx.currentTime;
      [523.25, 783.99].forEach(function (hz, i) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t0 = now + i * 0.12;
        osc.type = 'square';
        osc.frequency.setValueAtTime(hz, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.075, t0 + 0.012);
        gain.gain.setValueAtTime(0.075, t0 + 0.095);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.13);
      });
    } catch (e) {}
  }

  _tickAudio(dt) {
    if (!this._audioActive) return;
    this._tickTimer -= dt;
    if (this._tickTimer <= 0) {
      this._tickTimer += 0.15;
      this.playFuelTick();
    }
  }

  update(dt, playerBoat, inputState) {
    const delta = Math.max(0, Math.min(0.25, Number(dt) || 0));
    if (!this.enabled) return this.promptState;
    this._lastPlayerBoat = playerBoat || null;

    const boat = playerBoat;
    const validBoat = !!(boat && boat.isWaterVehicle === true);
    const speed = validBoat ? Math.abs(Number(boat.speed) || 0) : Infinity;
    const inZone = validBoat && speed <= this.maxSpeed && this.isInsideZone(boat);
    this._zoneActive = !!inZone;

    if (!inZone) {
      if (this._audioActive) this.playFuelAudio(false);
      if (this._insufficient) this._insufficient = false;
      this._fullChimed = false;
      this._emitPrompt(false, '', 0, false);
      return this.promptState;
    }

    const maxFuel = Number(boat.maxFuel);
    const fuel = Math.max(0, Number(boat.fuel) || 0);
    if (!(maxFuel > 0)) {
      this._emitPrompt(false, '', 0, false);
      return this.promptState;
    }
    const progress = Math.max(0, Math.min(1, fuel / maxFuel));

    if (fuel >= maxFuel) {
      if (this._audioActive) this.playFuelAudio(false);
      this._insufficient = false;
      this._emitPrompt(true, 'TANK FULL', 1, false);
      return this.promptState;
    }

    this._fullChimed = false;
    const hold = this._holdKey(inputState);
    const shouldPump = this.autoRefuel || hold;

    if (!shouldPump) {
      if (this._audioActive) this.playFuelAudio(false);
      this._insufficient = false;
      this._emitPrompt(true, 'HOLD [E] TO REFUEL ($' + this.pricePerUnit + '/UNIT)', progress, false);
      return this.promptState;
    }

    // Refueling is active.
    let add = this.refuelRate * delta;
    const room = maxFuel - fuel;
    add = Math.min(add, room);
    const price = this.pricePerUnit;
    if (!this.freeFuel && price > 0 && add > 0) {
      const cash = this._getCash();
      if (isFinite(cash)) {
        if (cash <= 0.0001) {
          if (this._audioActive) this.playFuelAudio(false);
          if (!this._insufficient) {
            this._insufficient = true;
            if (typeof CC !== 'undefined' && CC.Game && CC.Game.showMessage) {
              CC.Game.showMessage('Not enough cash for marina fuel', 2.2);
            }
          }
          this._emitPrompt(true, 'NEED CASH — $' + price + '/UNIT', progress, false);
          return this.promptState;
        }
        const affordable = cash / price;
        if (add > affordable) add = affordable;
      }
    }
    if (this._insufficient) this._insufficient = false;

    if (add > 0) {
      const cost = this.freeFuel ? 0 : add * price;
      if (cost > 0 && !this._deductCash(cost)) {
        this._emitPrompt(true, 'NEED CASH — $' + price + '/UNIT', progress, false);
        this.playFuelAudio(false);
        return this.promptState;
      }
      boat.fuel = Math.min(maxFuel, fuel + add);
      if (typeof this.onRefuel === 'function') {
        try { this.onRefuel(boat, add, cost, playerBoat); } catch (e) {}
      }
    }
    if (!this._audioActive) this.playFuelAudio(true);
    this._tickAudio(delta);

    const newProgress = Math.max(0, Math.min(1, Number(boat.fuel) / maxFuel));
    if (boat.fuel >= maxFuel - 0.0001) {
      boat.fuel = maxFuel;
      this.playFuelAudio(false);
      if (!this._fullChimed) {
        this._fullChimed = true;
        this.playFullChime();
      }
      this._emitPrompt(true, 'TANK FULL', 1, false);
    } else {
      this._emitPrompt(true, 'REFUELING… $' + price + '/UNIT', newProgress, true);
    }
    return this.promptState;
  }

  dispose() {
    this.playFuelAudio(false);
    if (this._ownsAudioContext && this.audioContext) {
      try { this.audioContext.close(); } catch (e) {}
      this.audioContext = null;
    }
    this.onPromptChange = null;
    this.onRefuel = null;
  }
}

export default MarinaFuelSystem;
