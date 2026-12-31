/* Coastal Cruise — GTA3UI.js
 *
 * Grand Theft Auto III (2001) style HUD/screen runtime.
 *
 *   - 2-decimal live coordinate readout + mode-aware telemetry (car / boat / plane)
 *   - PULL UP — TERRAIN low-altitude warning with a PS2-style dual-tone beep
 *   - WASTED / BUSTED / DELIVERY PASSED! centre-screen banners + Web Audio chime
 *   - numeric health / armor model (armor absorbs damage first, health regens)
 *   - vehicle + zone popups (Harbor Grill / Refinery / Lighthouse Point)
 *   - sharp-cornered GTA III pause menu (Esc / P) with live sub-panes
 *
 * Public helpers (also attached to window + CC.Game):
 *   showGTA3Banner(title, subtitle, opts)
 *   showWastedBanner(subtitle) / showBustedBanner(subtitle)
 *   CC.GTA3UI.togglePause() / openPause() / closePause()
 *   CC.GTA3UI.damage(amount) / refillVitals()
 */
(function () {
  'use strict';

  const CC = window.CC = window.CC || {};
  const clamp = (CC.util && CC.util.clamp) || function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const PULL_UP_SPEED = 24;      // m/s — below this the plane is in a takeoff/landing roll
  const PULL_UP_AGL = 18;        // metres (~59 ft) above ground / water
  const PULL_UP_BEEP_EVERY = 0.44;

  const ICONS = {
    car: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.4 15.6 L4.1 10.6 L6.9 8.1 H15.3 L18.5 10.9 L21.6 12.4 V16.2 H2.4 Z"/><circle cx="7.3" cy="16.4" r="2.2"/><circle cx="16.6" cy="16.4" r="2.2"/></svg>',
    bike: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.6" cy="16.6" r="3.2"/><circle cx="18.4" cy="16.6" r="3.2"/><path d="M5.6 16.6 L9.2 9.8 H14.6 L18.4 16.6 H13.4 L11.2 9.8 H8.2 L11.6 15.4 H15.4 L13.2 11.2 H15.8 L12.3 18.2 H9.8 Z"/></svg>',
    boat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1.6 14.2 H22.4 L18.8 19.2 H5.4 Z"/><path d="M7.8 13 V8.6 H15 L17.2 13 Z"/><path d="M10.8 8 V2.4 L15.2 7.2 H10.8 Z"/><path d="M1.6 20.6 Q4.4 19.2 7.2 20.6 Q10 22 12.8 20.6 Q15.6 19.2 18.4 20.6 Q20.4 21.6 22.4 20.6 V22.4 H1.6 Z"/></svg>',
    plane: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.4 L13.6 8.8 L22.2 13.5 V15.7 L13.6 13.4 L13.2 19.2 L16.5 21.6 V23.2 L12 21.9 L7.5 23.2 V21.6 L10.8 19.2 L10.4 13.4 L1.8 15.7 V13.5 L10.4 8.8 Z"/></svg>',
    heli: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.4 4.6 H21.6 V6.4 H2.4 Z"/><path d="M11.1 6.4 H12.9 V9.4 H11.1 Z"/><path d="M6 10 H16.2 Q19.8 10 19.8 13.2 Q19.8 15.7 16.6 15.7 H14.4 L16.4 19.4 H13.6 L11.4 15.4 H9.8 L9.4 19.4 H7 L7.4 15.4 H5.6 Q4.1 14.4 4.1 12.6 Q4.1 10 6 10 Z"/><path d="M18.2 15.4 L21.8 14 V15.6 L18.2 17 Z"/></svg>',
    foot: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="4.6" r="2.6"/><path d="M9.5 8.2 H14.5 L16.8 13.8 L14.9 14.6 L13.5 11.6 L14.3 17.2 L16.9 22 H14.2 L12.1 18 L10 22 H7.3 L9.9 17.2 L10.7 11.6 L9.3 14.6 L7.4 13.8 Z"/></svg>',
    fpv: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7.4 L14.7 12 L12 16.6 L9.3 12 Z"/><path d="M2.4 5.6 L5.2 3.9 L8.4 7.2 L7 9.3 Z"/><path d="M21.6 5.6 L18.8 3.9 L15.6 7.2 L17 9.3 Z"/><path d="M2.6 18.8 L5.9 16.3 L7.6 18.1 L4.3 20.6 Z"/><path d="M21.4 18.8 L18.1 16.3 L16.4 18.1 L19.7 20.6 Z"/></svg>',
    jet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 6.2 H14.8 V15.2 H9.2 Z"/><path d="M10.2 3.2 H13.8 V6.2 H10.2 Z"/><path d="M6.4 8 H8.8 V16.2 H6.4 Z"/><path d="M15.2 8 H17.6 V16.2 H15.2 Z"/><path d="M9.5 15.4 H11.3 L11 21.6 H9.9 Z"/><path d="M12.7 15.4 H14.5 L14.1 21.6 H13 Z"/></svg>'
  };

  const ITEM_LABELS = {
    pedestrian: 'ON FOOT', fpv: 'FPV QUAD', jetpack: 'JETPACK', plane: 'PLANE',
    helicopter: 'HELI', boat: 'BOAT', motorcycle: 'MOTO', atv: 'ATV', cart: 'CART',
    truck: 'TRUCK', bus: 'BUS', taxi: 'TAXI', limo: 'LIMO', offroad: '4X4',
    compact: 'MINI', coupe: 'COUPE', muscleCar: 'MUSCLE', car: 'CAR', c10: 'C10'
  };

  const PAUSE_ROWS = [
    { id: 'resume', label: 'RESUME' },
    { id: 'missions', label: 'MISSIONS' },
    { id: 'map', label: 'MAP' },
    { id: 'controls', label: 'CONTROLS' },
    { id: 'weather', label: 'WEATHER / TIME' },
    { id: 'display', label: 'DISPLAY / RESOLUTION' },
    { id: 'audio', label: 'AUDIO' },
    { id: 'stats', label: 'STATS' },
    { id: 'menu', label: 'MAIN MENU' }
  ];

  const WEATHER_PRESETS = [
    ['clear', 'CLEAR'], ['breezy', 'BREEZY'], ['squall', 'SQUALL'],
    ['noreaster', "NOR'EASTER"], ['hurricane', 'SEVERE']
  ];

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function seaLevel() {
    return (CC.C && Number(CC.C.SEA_LEVEL)) || 0;
  }
  function padFixed(value, intDigits) {
    const v = Number(value) || 0;
    const neg = v < -0.005;
    const s = Math.abs(v).toFixed(2);
    const dot = s.indexOf('.');
    return (neg ? '-' : '') + s.slice(0, dot).padStart(intDigits, '0') + s.slice(dot);
  }
  function bearingDeg(heading) {
    const h = Number(heading) || 0;
    const rad = Math.atan2(Math.sin(h), -Math.cos(h));
    return ((Math.round(rad * 57.29577951) % 360) + 360) % 360;
  }
  function clockText(tod) {
    const total = Math.floor((((tod % 1) + 1) % 1) * 24 * 60);
    const hh = Math.floor(total / 60), mm = total % 60;
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  const UI = CC.GTA3UI = {
    ready: false,
    health: 100,
    armor: 100,
    pause: { open: false, index: 0, focus: 'nav', paneIndex: 0 },

    init() {
      if (this.ready) return this;
      const byId = (id) => document.getElementById(id);
      this.el = {
        itemBox: byId('gta3ItemBox'), itemIcon: byId('gta3ItemIcon'), itemLabel: byId('gta3ItemLabel'),
        coords: byId('playerCoords'), telemetry: byId('gta3Telemetry'),
        popup: byId('gta3Popup'),
        pullUp: byId('gta3PullUp'), pullAlt: byId('gta3PullUpAlt'),
        banner: byId('bigMessage'), vignette: byId('gta3Vignette'),
        healthVal: byId('gta3HealthVal'), armorVal: byId('gta3ArmorVal'),
        stamina: byId('gta3Stamina'), staminaFill: byId('gta3StaminaFill'),
        pause: byId('pauseMenu'), pauseNav: byId('pauseNav'), pausePane: byId('pausePane')
      };

      this._coordHtml = '';
      this._teleHtml = '';
      this._vitalsKey = '';
      this._pullActive = false;
      this._beepTimer = 0;
      this._beeps = [];
      this._popupTimer = 0;
      this._zoneId = null;
      this._liveTimer = 0;
      this._padAt = 0;
      this._lastV = null;
      this._itemCat = null;
      this._lastDamage = -999;

      this.buildPauseNav();
      this.setVitals(100, 100);
      // First paint of coordinates/pull-up hidden state.
      if (this.el.pullUp) this.el.pullUp.classList.remove('show');
      if (this.el.telemetry) this.el.telemetry.innerHTML = '';
      const G = CC.Game;
      if (G) {
        G.gta3Hud = true;   // hides the legacy speedometer in the frame loop
        G.showGTA3Banner = CC.showGTA3Banner;
        G.showWastedBanner = CC.showWastedBanner;
        G.showBustedBanner = CC.showBustedBanner;
      }
      this.ready = true;
      return this;
    },

    /* ================================================================ */
    /* Vitals: numeric health + armor                                    */
    /* ================================================================ */
    setVitals(health, armor) {
      this.health = clamp(Number(health), 0, 100);
      this.armor = clamp(Number(armor), 0, 100);
      const key = Math.round(this.health) + '|' + Math.round(this.armor);
      if (key === this._vitalsKey) return;
      this._vitalsKey = key;
      if (this.el.healthVal) this.el.healthVal.textContent = String(Math.round(this.health));
      if (this.el.armorVal) this.el.armorVal.textContent = String(Math.round(this.armor));
    },
    damage(amount) {
      const n = Math.max(0, Number(amount) || 0);
      if (!n) return;
      const now = (CC.Game && CC.Game.time) || 0;
      this._lastDamage = now;
      let left = n;
      if (this.armor > 0) {
        const absorbed = Math.min(this.armor, left);
        this.armor -= absorbed;
        left -= absorbed;
      }
      // Ordinary gunfire never outright kills in Coastal Cruise; health floors at 1.
      this.health = Math.max(1, this.health - left);
      this.setVitals(this.health, this.armor);
    },
    refillVitals() {
      this._lastDamage = -999;
      this.setVitals(100, 100);
    },
    updateVitals(dt, time) {
      const now = typeof time === 'number' ? time : ((CC.Game && CC.Game.time) || 0);
      if (this.health < 100 && this.health > 0 && now - this._lastDamage > 6) {
        this.health = Math.min(100, this.health + dt * 5);
        this.setVitals(this.health, this.armor);
      }
    },

    /* ================================================================ */
    /* Top-right item box                                                */
    /* ================================================================ */
    itemCategory(v) {
      if (!v) return 'foot';
      if (v.isPedestrian) return 'foot';
      const s = v.spec || {};
      if (s.fpv) return 'fpv';
      if (s.jetpack) return 'jet';
      if (v.key === 'plane') return 'plane';
      if (v.key === 'helicopter') return 'heli';
      if (s.water) return 'boat';
      if (v.key === 'motorcycle' || v.key === 'atv') return 'bike';
      return 'car';
    },
    setItemBox(v) {
      if (!this.el.itemIcon || !v) return;
      const cat = this.itemCategory(v);
      if (cat !== this._itemCat) {
        this._itemCat = cat;
        this.el.itemIcon.innerHTML = ICONS[cat] || ICONS.car;
      }
      const label = ITEM_LABELS[v.key] || String((v.spec && v.spec.label) || 'CAR').toUpperCase();
      if (this.el.itemLabel && this.el.itemLabel.textContent !== label) this.el.itemLabel.textContent = label;
    },

    /* ================================================================ */
    /* Live coordinates + vehicle telemetry (lower right)                */
    /* ================================================================ */
    updateReadout(v) {
      if (!v || !v.pos) return;
      const p = v.pos;
      const coordHtml =
        '<span class="k">X:</span> <span class="n">' + padFixed(p.x, 3) + '</span>&nbsp;&nbsp;' +
        '<span class="k">Y:</span> <span class="n">' + padFixed(p.y, 2) + '</span>&nbsp;&nbsp;' +
        '<span class="k">Z:</span> <span class="n">' + padFixed(p.z, 3) + '</span>';
      if (coordHtml !== this._coordHtml) {
        this._coordHtml = coordHtml;
        if (this.el.coords) this.el.coords.innerHTML = coordHtml;
      }
      let html = '';
      const spec = v.spec || {};
      if (!v.isPedestrian && !spec.fpv) {
        const spd = Math.abs(Number(v.speed) || 0);
        const hdg = bearingDeg(v.heading);
        const dir = CARDINALS[Math.round(hdg / 45) % 8];
        const hdgHtml = '<span class="g3sep">|</span> <span class="k">HDG:</span> <span class="n">' +
          String(hdg).padStart(3, '0') + '°</span> <span class="u">' + dir + '</span>';
        if (v.isAircraft || spec.flying) {
          const kts = Math.round(spd * 1.94384);
          const altFt = Math.max(0, p.y - seaLevel()) * 3.28084;
          html = '<span class="k">SPD:</span> <span class="n">' + String(kts).padStart(3, '0') + '</span> <span class="u">KTS</span> ' +
            '<span class="g3sep">|</span> <span class="k">ALT:</span> <span class="n">' + String(Math.round(altFt)).padStart(4, '0') + '</span> <span class="u">FT</span> ' +
            hdgHtml;
        } else if (spec.water) {
          html = '<span class="k">SPD:</span> <span class="n">' + String(Math.round(spd * 1.94384)).padStart(2, '0') + '</span> <span class="u">KTS</span> ' + hdgHtml;
        } else {
          html = '<span class="k">SPD:</span> <span class="n">' + String(Math.round(spd * 2.23694)).padStart(2, '0') + '</span> <span class="u">MPH</span> ' + hdgHtml;
        }
      }
      if (html !== this._teleHtml) {
        this._teleHtml = html;
        const el = this.el.telemetry;
        if (el) {
          el.innerHTML = html;
          el.classList.toggle('hidden', !html);
        }
      }
    },

    /* ================================================================ */
    /* Stamina bar under the radar (on foot)                             */
    /* ================================================================ */
    updateStamina(v) {
      const bar = this.el.stamina;
      if (!bar) return;
      const ped = !!(v && v.isPedestrian);
      bar.classList.toggle('show', ped);
      if (!ped) return;
      const st = clamp(v.stamina == null ? 1 : v.stamina, 0, 1);
      if (this.el.staminaFill) this.el.staminaFill.style.width = Math.round(st * 100) + '%';
      bar.classList.toggle('low', st < 0.35);
      bar.classList.toggle('empty', !!v.exhausted || st <= 0.01);
    },

    /* ================================================================ */
    /* Lower-right vehicle & zone popups                                 */
    /* ================================================================ */
    showPopup(text, sub) {
      const el = this.el.popup;
      if (!el || !text) return;
      el.innerHTML = (sub ? '<small>' + esc(sub) + '</small>' : '') + esc(text);
      el.classList.remove('show');
      void el.offsetWidth;
      el.classList.add('show');
      this._popupTimer = 2.6;
    },
    updatePopup(dt) {
      if (this._popupTimer > 0) {
        this._popupTimer -= dt;
        if (this._popupTimer <= 0 && this.el.popup) this.el.popup.classList.remove('show');
      }
    },
    notifyVehicle(v) {
      if (!v) return;
      this.setItemBox(v);
      const Game = CC.Game;
      if (!Game || !Game.started) return;
      if (v.isPedestrian || (v.spec && v.spec.fpv)) return;
      const label = (v.spec && v.spec.label) || ITEM_LABELS[v.key] || 'VEHICLE';
      this.showPopup(String(label).toUpperCase(), 'VEHICLE');
    },
    zones() {
      if (this._zones) return this._zones;
      const list = [];
      let grill = { x: -118, z: -296 };
      if (CC.Details && CC.Details.businessSites) {
        for (const b of CC.Details.businessSites) {
          if (b && /harbor\s*grill/i.test(String(b.name || ''))) { grill = { x: b.x, z: b.z }; break; }
        }
      }
      list.push({ id: 'harbor-grill', name: 'HARBOR GRILL', x: grill.x, z: grill.z, r: 34 });
      if (CC.OilRefinerySite) {
        const o = CC.OilRefinerySite.ORIGIN || CC.OilRefinerySite.midpoint || { x: 231.5, z: -419 };
        list.push({ id: 'refinery', name: 'REFINERY', x: o.x, z: o.z, r: 108 });
      }
      if (CC.LighthouseComplex && CC.LighthouseComplex.site && CC.LighthouseComplex.site.lighthouse) {
        const lh = CC.LighthouseComplex.site.lighthouse;
        list.push({ id: 'lighthouse', name: 'LIGHTHOUSE POINT', x: lh.x, z: lh.z, r: 64 });
      }
      this._zones = list;
      return list;
    },
    updateZone(v) {
      if (!v || !v.pos) return;
      const list = this.zones();
      let current = null;
      for (let i = 0; i < list.length; i++) {
        const z = list[i];
        const d = Math.hypot(v.pos.x - z.x, v.pos.z - z.z);
        const limit = z.id === this._zoneId ? z.r + 14 : z.r;
        if (d < limit) { current = z; break; }
      }
      const id = current ? current.id : null;
      if (id && id !== this._zoneId) this.showPopup(current.name, 'NOW ENTERING');
      this._zoneId = id;
    },

    /* ================================================================ */
    /* PULL UP — TERRAIN low-altitude warning + dual-tone beep           */
    /* ================================================================ */
    runwayRect() {
      let q = (CC.ImageMap && CC.ImageMap.zones && CC.ImageMap.zones.airport) || null;
      if (!q && CC.serviceZones) q = CC.serviceZones().airport;
      if (q) return { minX: q.x - 95, maxX: q.x + 95, minZ: q.z - 28, maxZ: q.z + 18 };
      return { minX: -75, maxX: 115, minZ: -348, maxZ: -302 };
    },
    updatePullUp(dt, v, enabled) {
      const el = this.el.pullUp;
      let active = false, altFt = 0;
      if (enabled && v && v.key === 'plane' && v.isAircraft && !(v.spec && (v.spec.hover || v.spec.jetpack || v.spec.fpv))) {
        const p = v.pos, spd = Math.abs(Number(v.speed) || 0);
        const sea = seaLevel();
        let ground = sea;
        if (CC.groundHeightAt) {
          const g = CC.groundHeightAt(p.x, p.z);
          if (isFinite(g)) ground = Math.max(ground, g);
        } else if (CC.heightAt) {
          const g = CC.heightAt(p.x, p.z);
          if (isFinite(g)) ground = Math.max(ground, g);
        }
        if (CC.getSurfaceHeight) {
          const s = CC.getSurfaceHeight(p.x, p.z, { y: p.y, mode: 'vehicle' });
          if (isFinite(s)) ground = Math.max(ground, s);
        }
        const agl = p.y - ground;
        altFt = Math.max(0, p.y - sea) * 3.28084;
        const r = this._runway || (this._runway = this.runwayRect());
        const overRunway = p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ;
        // Low-speed takeoff/landing roll (or a low pass along the strip) is
        // intentional — only forward flight away from the runway triggers it.
        const rolling = overRunway && (spd < PULL_UP_SPEED || agl < 6.5);
        active = spd >= PULL_UP_SPEED && agl < PULL_UP_AGL && !rolling;
      }
      if (active) {
        if (el && !el.classList.contains('show')) el.classList.add('show');
        const altStr = String(Math.max(0, Math.round(altFt))).padStart(4, '0') + ' FT';
        if (altStr !== this._pullAlt) {
          this._pullAlt = altStr;
          if (this.el.pullAlt) this.el.pullAlt.textContent = altStr;
        }
        this._beepTimer -= dt;
        if (this._beepTimer <= 0) {
          this._beepTimer = PULL_UP_BEEP_EVERY;
          this.playPullUpBeep();
        }
      } else if (this._pullActive) {
        if (el) el.classList.remove('show');
        this.stopPullUpBeep();
        this._beepTimer = 0;
      }
      this._pullActive = active;
    },

    /* ================================================================ */
    /* Web Audio: banner chime + cockpit warning beep                    */
    /* ================================================================ */
    audioReady() {
      const A = CC.Audio;
      if (!A || !A.ready || !A.ctx || A.ctx.state !== 'running' || !A.sfxGain) return null;
      const vol = A.volumes || {};
      if (Number(vol.master) <= 0 || Number(vol.sfx) <= 0) return null;
      return A;
    },
    // Classic GTA III "mission passed" style two-tone synth arpeggio.
    playChime() {
      const A = this.audioReady();
      if (!A) return false;
      const ctx = A.ctx, t0 = ctx.currentTime + 0.02;
      const notes = [659.25, 987.77, 783.99, 987.77, 1318.51];   // E5 B5 G5 B5 E6
      const steps = [0, 0.075, 0.15, 0.23, 0.33];
      for (let i = 0; i < notes.length; i++) {
        const f = notes[i], t = t0 + steps[i];
        const last = i === notes.length - 1;
        const dur = last ? 1.15 : 0.36;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        const bell = ctx.createOscillator();
        bell.type = 'square';
        bell.frequency.setValueAtTime(f * 2, t);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(last ? 0.15 : 0.115, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        const bellGain = ctx.createGain();
        bellGain.gain.value = 0.2;
        osc.connect(gain);
        bell.connect(bellGain); bellGain.connect(gain);
        gain.connect(A.sfxGain);
        osc.start(t); osc.stop(t + dur + 0.05);
        bell.start(t); bell.stop(t + dur + 0.05);
      }
      return true;
    },
    playPullUpBeep() {
      const A = this.audioReady();
      if (!A) return;
      const ctx = A.ctx, base = ctx.currentTime + 0.01;
      const tones = [[880, 0], [660, 0.095]];   // high-low dual-tone chirp
      for (let i = 0; i < tones.length; i++) {
        const f = tones[i][0], t = base + tones[i][1];
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(f, t);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 2400;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.05, t + 0.012);
        g.gain.setValueAtTime(0.05, t + 0.07);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
        osc.connect(lp); lp.connect(g); g.connect(A.sfxGain);
        osc.start(t); osc.stop(t + 0.16);
        this._beeps.push(osc);
      }
      if (this._beeps.length > 16) this._beeps.splice(0, this._beeps.length - 16);
    },
    stopPullUpBeep() {
      const list = this._beeps || [];
      for (let i = 0; i < list.length; i++) {
        try { list[i].stop(); } catch (e) {}
      }
      list.length = 0;
    },

    /* ================================================================ */
    /* Centre-screen banners (WASTED / BUSTED / DELIVERY PASSED!)        */
    /* ================================================================ */
    showBanner(title, subtitle, opts) {
      opts = opts || {};
      const el = this.el.banner;
      if (!el) return;
      const kind = opts.kind || 'passed';
      const titleClass = opts.titleClass || (kind === 'passed' ? 'gold' : '');
      const sub = subtitle ? '<span class="gta3BannerSub">' + esc(subtitle) + '</span>' : '';
      el.innerHTML = '<div class="gta3BannerStack"><span class="gta3BannerTitle ' + titleClass + '">' +
        esc(title) + '</span>' + sub + '</div>';
      el.className = 'bigMessage show ' + (kind === 'passed' ? 'gta3banner' : kind);
      const dur = opts.duration || (kind === 'wasted' ? 3.9 : kind === 'busted' ? 3.6 : 3.4);
      if (CC.Game) CC.Game.bigMessageTimer = dur;
      const vg = this.el.vignette;
      if (vg) vg.className = 'gta3Vignette' + (kind === 'wasted' || kind === 'busted' || kind === 'passed' ? ' ' + kind : '');
      window.clearTimeout(this._vignetteTimer);
      this._vignetteTimer = window.setTimeout(function () {
        if (vg) vg.className = 'gta3Vignette';
      }, Math.max(400, (dur - 0.5) * 1000));
      if (kind === 'passed' && /DELIVERY PASSED/i.test(String(title || ''))) this.playChime();
    },
    clearVignette() {
      if (this.el.vignette) this.el.vignette.className = 'gta3Vignette';
    },
    showWastedBanner(subtitle) {
      this.showBanner('WASTED', subtitle || '', { kind: 'wasted', duration: 4.0 });
      const Game = CC.Game;
      if (Game) Game.outcomeFx = { kind: 'wasted', time: 0, slowEnd: 1.35, duration: 2.1 };
    },
    showBustedBanner(subtitle) {
      this.showBanner('BUSTED', subtitle || '', { kind: 'busted', duration: 3.7 });
    },

    /* ================================================================ */
    /* Pause menu                                                        */
    /* ================================================================ */
    buildPauseNav() {
      const nav = this.el.pauseNav;
      if (!nav) return;
      nav.innerHTML = '';
      const self = this;
      PAUSE_ROWS.forEach(function (row, i) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pauseRow' + (i === 0 ? ' selected' : '');
        b.dataset.id = row.id;
        b.tabIndex = -1;
        b.textContent = row.label;
        b.addEventListener('mouseenter', function () {
          if (self.pause.index !== i) { self.pause.index = i; self.applyPauseSelection(); }
        });
        b.addEventListener('click', function () {
          self.pause.index = i;
          self.applyPauseSelection();
          self.activateRow();
          if (b.blur) b.blur();
        });
        nav.appendChild(b);
      });
    },
    applyPauseSelection() {
      const nav = this.el.pauseNav;
      if (nav) {
        const rows = nav.querySelectorAll('.pauseRow');
        for (let i = 0; i < rows.length; i++) rows[i].classList.toggle('selected', i === this.pause.index);
      }
      this.pause.focus = 'nav';
      this.pause.paneIndex = 0;
      this.renderPane();
    },
    movePause(delta) {
      const n = PAUSE_ROWS.length;
      this.pause.index = ((this.pause.index + delta) % n + n) % n;
      this.applyPauseSelection();
    },
    activateRow() {
      const row = PAUSE_ROWS[this.pause.index];
      if (!row) return;
      if (row.id === 'resume') this.closePause();
      else if (row.id === 'missions') this._paneAction('open-missions');
      else if (row.id === 'map') this._paneAction('open-map');
      else if (row.id === 'controls') this._paneAction('open-help');
      else if (row.id === 'menu') this._paneAction('main-menu');
      else if (row.id === 'weather' || row.id === 'display' || row.id === 'audio') this.enterPane();
      // STATS is a read-only live pane.
    },
    paneControls() {
      const pane = this.el.pausePane;
      if (!pane) return [];
      return Array.prototype.slice.call(
        pane.querySelectorAll('.paneBtn:not([disabled]), .paneSliderRow input[type="range"]:not([disabled])')
      );
    },
    updatePaneFocus() {
      const pane = this.el.pausePane;
      if (!pane) return;
      const controls = this.paneControls();
      pane.querySelectorAll('.padFocus').forEach(function (el) { el.classList.remove('padFocus'); });
      if (this.pause.focus !== 'pane' || !controls.length) return;
      this.pause.paneIndex = ((this.pause.paneIndex || 0) % controls.length + controls.length) % controls.length;
      const active = controls[this.pause.paneIndex];
      if (!active) return;
      active.classList.add('padFocus');
      const row = active.closest ? active.closest('.paneSliderRow') : null;
      if (row) row.classList.add('padFocus');
      if (active.scrollIntoView) {
        try { active.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
      }
    },
    enterPane() {
      const controls = this.paneControls();
      if (!controls.length) return false;
      this.pause.focus = 'pane';
      this.pause.paneIndex = ((this.pause.paneIndex || 0) % controls.length + controls.length) % controls.length;
      this.updatePaneFocus();
      return true;
    },
    backToNav() {
      this.pause.focus = 'nav';
      this.updatePaneFocus();
    },
    movePane(delta) {
      const controls = this.paneControls();
      if (!controls.length) return;
      this.pause.focus = 'pane';
      this.pause.paneIndex = ((this.pause.paneIndex + delta) % controls.length + controls.length) % controls.length;
      this.updatePaneFocus();
    },
    adjustFocusedSlider(dir) {
      const controls = this.paneControls();
      const active = controls[this.pause.paneIndex];
      if (!active || !active.matches || !active.matches('input[type="range"]')) return false;
      const min = isFinite(Number(active.min)) ? Number(active.min) : 0;
      const max = isFinite(Number(active.max)) ? Number(active.max) : 100;
      const step = Number(active.dataset && active.dataset.padStep) ||
        (active.id === 'pauseTimeSlider' ? 1 : 5);
      const old = Number(active.value) || 0;
      const next = clamp(old + dir * step, min, max);
      if (next === old) return false;
      active.value = next;
      active.dispatchEvent(new Event('input', { bubbles: true }));
      this.updatePaneFocus();
      return true;
    },
    activatePaneControl() {
      const controls = this.paneControls();
      const active = controls[this.pause.paneIndex];
      if (!active) return;
      if (active.matches && active.matches('input[type="range"]')) {
        // Sliders are adjusted with left/right; A just keeps them focused.
        this.updatePaneFocus();
        return;
      }
      active.click();
      if (this.pause.open) {
        this.refreshPauseLive();
        this.updatePaneFocus();
      }
    },
    _paneAction(act) {
      const Game = CC.Game;
      if (act === 'open-map') {
        this.closePause();
        if (Game && Game.toggleFullMap) Game.toggleFullMap(true);
      } else if (act === 'open-missions') {
        this.closePause();
        if (CC.MissionMenu && CC.MissionMenu.open) {
          if (!CC.MissionMenu.open() && Game && Game.showMessage) {
            Game.showMessage('Mission Menu unavailable right now', 1.8);
          }
        }
      } else if (act === 'open-help') {
        // #hud is a fixed stacking context, so its help sheet cannot sit above
        // the pause overlay: leave the pause menu and open the control sheet.
        const help = document.getElementById('help');
        this.closePause();
        if (help) {
          help.classList.remove('hidden');
          if (help.scrollTop != null) help.scrollTop = 0;
        }
      } else if (act === 'main-menu') {
        this.closePause();
        if (Game && Game.returnToMenu) Game.returnToMenu();
      }
    },
    togglePause(force) {
      const want = force == null ? !this.pause.open : !!force;
      if (want) { this.openPause(); return this.pause.open; }
      this.closePause();
      return false;
    },
    openPause() {
      const Game = CC.Game;
      if (!Game || !Game.started || this.pause.open) return false;
      if (Game.mapOpen || Game.fpvActive) return false;
      if (CC.WeaponWheel && CC.WeaponWheel.forceClose) CC.WeaponWheel.forceClose();
      if (CC.WeaponSystem && CC.WeaponSystem.endAim) CC.WeaponSystem.endAim();
      this.pause.open = true;
      Game.paused = true;
      Game.keys = {};
      const hide = ['settings', 'help', 'volumePopup', 'vehiclePanel'];
      hide.forEach(function (id) { const el = document.getElementById(id); if (el) el.classList.add('hidden'); });
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      if (this.el.pause) this.el.pause.classList.remove('hidden');
      this.pause.index = 0;
      this.pause.focus = 'nav';
      this.pause.paneIndex = 0;
      this._padRepeat = {};
      this.applyPauseSelection();
      this.refreshPauseLive();
      return true;
    },
    closePause() {
      if (!this.pause.open) return;
      this.pause.open = false;
      this.pause.focus = 'nav';
      if (this.el.pause) this.el.pause.classList.add('hidden');
      const Game = CC.Game;
      if (Game) { Game.paused = false; Game.keys = {}; }
    },
    pauseKey(action) {
      if (!this.pause.open) return;
      if (this.pause.focus === 'pane') {
        if (action === 'up') this.movePane(-1);
        else if (action === 'down') this.movePane(1);
        else if (action === 'left' || action === 'right') {
          const controls = this.paneControls();
          const active = controls[this.pause.paneIndex];
          const dir = action === 'left' ? -1 : 1;
          if (active && active.matches && active.matches('input[type="range"]')) this.adjustFocusedSlider(dir);
          else this.movePane(dir);
        } else if (action === 'enter') this.activatePaneControl();
        else if (action === 'back') this.backToNav();
        return;
      }
      if (action === 'up') this.movePause(-1);
      else if (action === 'down') this.movePause(1);
      else if (action === 'enter') this.activateRow();
      else if (action === 'right') this.enterPane();
      else if (action === 'back') this.closePause();
    },
    _padDir(key, dir, now, firstDelay, repeatDelay) {
      if (!this._padRepeat) this._padRepeat = {};
      let st = this._padRepeat[key];
      if (!st) st = this._padRepeat[key] = { dir: 0, next: 0 };
      if (!dir) { st.dir = 0; return 0; }
      if (st.dir !== dir) {
        st.dir = dir;
        st.next = now + (firstDelay == null ? 180 : firstDelay);
        return dir;
      }
      if (now >= st.next) {
        st.next = now + (repeatDelay == null ? 95 : repeatDelay);
        return dir;
      }
      return 0;
    },
    pauseTick(dt) {
      // Called from the game loop while paused: gamepad navigation + live panes.
      // Gamepad.read() is latched once per frame by the main loop, so edges here
      // are reliable and never double-consumed by gameplay.
      const pad = CC.Gamepad && CC.Gamepad.read ? CC.Gamepad.read() : null;
      if (pad) {
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        // Start / Options and Back / Share close the pause menu. B steps back
        // from the pane controls to the section list, then closes from the list.
        if (pad.pause || pad.map) {
          this.togglePause(false);
          return;
        }
        if (pad.cancel) {
          if (this.pause.focus === 'pane') this.backToNav();
          else this.togglePause(false);
          return;
        }
        if (pad.confirm) {
          this.pauseKey('enter');
          if (!this.pause.open) return;
        }
        const vdir = this._padDir('v', pad.menuUp ? -1 : (pad.menuDown ? 1 : 0), now, 210, 95);
        if (vdir) {
          this.pauseKey(vdir < 0 ? 'up' : 'down');
          if (!this.pause.open) return;
        }
        const hdir = this._padDir('h', pad.menuLeft ? -1 : (pad.menuRight ? 1 : 0), now, 210, 85);
        if (hdir) {
          this.pauseKey(hdir < 0 ? 'left' : 'right');
          if (!this.pause.open) return;
        }
      }
      this._liveTimer -= dt || 0;
      if (this._liveTimer <= 0) {
        this._liveTimer = 0.2;
        this.refreshPauseLive();
      }
    },
    renderPane() {
      const pane = this.el.pausePane;
      if (!pane) return;
      const row = PAUSE_ROWS[this.pause.index] || PAUSE_ROWS[0];
      this._paneKind = row.id;
      const self = this;
      let html = '';
      if (row.id === 'resume') {
        html = '<h3 class="paneTitle">PAUSED</h3>' +
          '<p class="paneText">The streets of Coastal Cruise are on hold. Pick a section on the left, or press <b>ESC</b> / <b>ENTER</b> (gamepad <b>A</b> to select, <b>right</b> to open a pane\'s buttons/sliders, <b>left/right</b> to adjust, <b>B</b> to go back or close) to get straight back behind the wheel.</p>' +
          '<p class="paneText"><span class="cy">MISSIONS</span> — Open the job board from the <b>MISSIONS</b> row, press <b>M</b> in free roam, gamepad <b>Y / Triangle</b>, or tap <b>★ MISSIONS</b> beside the radar.</p>' +
          '<p class="paneText"><span class="cy">TIP</span> — Press <b>V</b> to cycle weather, <b>K</b> to summon a nor\'easter, <b>H</b> for the full control sheet.</p>';
      } else if (row.id === 'missions') {
        html = '<h3 class="paneTitle">MISSIONS</h3>' +
          '<p class="paneText">Open the Coastal Cruise job board to start a mission — or abort the active one. The same menu is always available in free roam with <b>M</b>, gamepad <b>Y / Triangle</b>, or the <b>★ MISSIONS</b> button beside the radar.</p>' +
          '<div class="paneRow"><button class="paneBtn" data-act="open-missions" type="button">Open Mission Menu (M)</button></div>';
      } else if (row.id === 'map') {
        html = '<h3 class="paneTitle">MAP</h3>' +
          '<p class="paneText">Open the full-screen, north-up planner for the whole coast. Set a road or straight-line waypoint, then follow the GPS line on the radar.</p>' +
          '<div class="paneRow"><button class="paneBtn" data-act="open-map" type="button">Open Full Map</button></div>';
      } else if (row.id === 'controls') {
        html = '<h3 class="paneTitle">CONTROLS</h3>' +
          '<div class="paneControlsGrid">' +
          '<span>W / S</span><span>Accelerate / brake &amp; reverse</span>' +
          '<span>A / D</span><span>Steer</span>' +
          '<span>Shift</span><span>Boost / sprint / aircraft climb</span>' +
          '<span>Space</span><span>Handbrake / swim down / descend</span>' +
          '<span>E</span><span>Exit / enter vehicles, venues, safe houses</span>' +
          '<span>1–9 · 0 · J</span><span>Swap vehicle, boat, plane, heli, FPV quad, jetpack</span>' +
          '<span>C / R</span><span>Camera / reset vehicle</span>' +
          '<span>H / M</span><span>Full controls / Mission Menu</span>' +
          '<span>V / K</span><span>Cycle weather / storm cycle</span>' +
          '<span>Shift+F2 / F3 / F4</span><span>480p / 240p / 720p / HD mode · RGB565 dither · sunset / day / original lighting</span>' +
          '<span>B / N</span><span>Next station / radio on-off</span>' +
          '<span>ESC / P / Start</span><span>Pause menu (gamepad Start opens/closes; D-pad or stick navigates; A selects; left/right adjusts sliders and chooses buttons)</span>' +
          '<span>Q</span><span>Return to title</span>' +
          '</div>' +
          '<div class="paneRow"><button class="paneBtn" data-act="open-help" type="button">Open Control Sheet (H)</button></div>';
      } else if (row.id === 'weather') {
        html = '<h3 class="paneTitle">WEATHER / TIME</h3>' +
          '<p class="paneText">Conditions: <b id="pauseWeatherLabel">—</b></p>' +
          '<div class="paneRow" id="pauseWeatherBtns">' +
          WEATHER_PRESETS.map(function (w) {
            return '<button class="paneBtn" type="button" data-weather="' + w[0] + '">' + esc(w[1]) + '</button>';
          }).join('') +
          '</div>' +
          '<div class="paneSliderRow"><span>Time of day</span><input id="pauseTimeSlider" type="range" min="0" max="100" step="1" data-pad-step="1" value="34" /><output id="pauseTimeVal">08:09</output></div>' +
          '<p class="paneText">Natural storms build and clear over 20–40 seconds; clicking a preset changes the weather immediately. Heavy weather pulls the fog in, darkens the sky and whips up big surf along the beach.</p>';
      } else if (row.id === 'display') {
        const RES = [['ps1', '240p'], ['ps2', '480p'], ['720', '720p'], ['hd', 'HD / NATIVE']];
        html = '<h3 class="paneTitle">DISPLAY / RESOLUTION</h3>' +
          '<p class="paneText">Internal 3D buffer: <b id="pauseResLabel">—</b></p>' +
          '<div class="paneRow" id="pauseResBtns">' +
          RES.map(function (r) {
            return '<button class="paneBtn" type="button" data-res="' + r[0] + '">' + r[1] + '</button>';
          }).join('') +
          '</div>' +
          '<div class="paneRow"><button class="paneBtn" type="button" data-act="toggle-dither" id="pauseDitherBtn">Dither: Off</button></div>' +
          '<p class="paneText">720p and HD use more pixels and need more GPU/CPU time. Resolution can also be cycled in-game with Shift+F2 (480p / 240p / 720p / Native HD).</p>';
      } else if (row.id === 'audio') {
        html = '<h3 class="paneTitle">AUDIO</h3>' +
          '<div class="paneSliderRow"><span>Master sound</span><input id="pauseMasterVol" type="range" min="0" max="100" data-pad-step="5" /><output id="pauseMasterVal">85%</output></div>' +
          '<div class="paneSliderRow"><span>Music level</span><input id="pauseMusicVol" type="range" min="0" max="100" data-pad-step="5" /><output id="pauseMusicVal">70%</output></div>' +
          '<div class="paneSliderRow"><span>Game sounds</span><input id="pauseSfxVol" type="range" min="0" max="100" data-pad-step="5" /><output id="pauseSfxVal">85%</output></div>' +
          '<div class="paneRow"><button class="paneBtn" data-act="toggle-music" type="button" id="pauseMusicBtn">Music On / Off</button>' +
          '<button class="paneBtn" data-act="next-station" type="button">Next Station</button></div>' +
          '<p class="paneText">Mission-passed chimes, the PULL UP cockpit warning and all other effects follow the <b>Game sounds</b> and <b>Master</b> levels.</p>';
      } else if (row.id === 'stats') {
        html = '<h3 class="paneTitle">STATS</h3>' +
          '<div class="paneStatGrid">' +
          '<span class="k">Cash</span><span class="v green" id="pauseStatCash">$00000500</span>' +
          '<span class="k">Deliveries</span><span class="v" id="pauseStatDeliveries">0</span>' +
          '<span class="k">Delivery earnings</span><span class="v green" id="pauseStatEarnings">$0</span>' +
          '<span class="k">Wanted level</span><span class="v amber" id="pauseStatWanted">Clean</span>' +
          '<span class="k">Health / Armor</span><span class="v" id="pauseStatVitals">100 / 100</span>' +
          '<span class="k">Vehicle</span><span class="v" id="pauseStatVehicle">—</span>' +
          '<span class="k">Weather</span><span class="v" id="pauseStatWeather">—</span>' +
          '<span class="k">Time</span><span class="v" id="pauseStatTime">—</span>' +
          '<span class="k">Position</span><span class="v" id="pauseStatPos">—</span>' +
          '<span class="k">Frame rate</span><span class="v" id="pauseStatFps">— FPS</span>' +
          '</div>';
      } else if (row.id === 'menu') {
        html = '<h3 class="paneTitle">MAIN MENU</h3>' +
          '<p class="paneText">Leave the town and return to the title screen. Free-roam progress is not saved.</p>' +
          '<div class="paneRow"><button class="paneBtn" data-act="main-menu" type="button">Return to Title</button></div>';
      }
      pane.innerHTML = html;

      pane.querySelectorAll('[data-act]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const act = btn.dataset.act;
          if (act === 'toggle-music') { if (CC.Audio && CC.Audio.toggleMusic) CC.Audio.toggleMusic(); self.refreshPauseLive(); }
          else if (act === 'next-station') { if (CC.Audio && CC.Audio.cycleStation) CC.Audio.cycleStation(1); }
          else if (act === 'toggle-dither') { if (CC.PS2Pipeline && CC.PS2Pipeline.toggleDither) CC.PS2Pipeline.toggleDither(); self.refreshPauseLive(); }
          else self._paneAction(act);
          if (btn.blur) btn.blur();
        });
      });
      if (row.id === 'display') {
        pane.querySelectorAll('[data-res]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            self.setResolution(btn.dataset.res);
            if (btn.blur) btn.blur();
          });
        });
      }
      if (row.id === 'weather') {
        pane.querySelectorAll('[data-weather]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            self.setWeather(btn.dataset.weather);
            if (btn.blur) btn.blur();
          });
        });
        const ts = document.getElementById('pauseTimeSlider');
        if (ts) ts.addEventListener('input', function () { self.setTimePct(Number(ts.value)); });
        if (ts) ts.addEventListener('change', function () { if (ts.blur) ts.blur(); });
      }
      if (row.id === 'audio') {
        [['pauseMasterVol', 'setMasterVolume', 'pauseMasterVal'],
          ['pauseMusicVol', 'setMusicVolume', 'pauseMusicVal'],
          ['pauseSfxVol', 'setSfxVolume', 'pauseSfxVal']].forEach(function (rowDef) {
          const slider = document.getElementById(rowDef[0]);
          if (!slider) return;
          slider.addEventListener('input', function () {
            const pct = clamp(Number(slider.value) || 0, 0, 100);
            if (CC.Audio) {
              if (CC.Audio.init) CC.Audio.init();
              if (CC.Audio[rowDef[1]]) CC.Audio[rowDef[1]](pct / 100);
            }
            const out = document.getElementById(rowDef[2]);
            if (out) out.textContent = Math.round(pct) + '%';
          });
          slider.addEventListener('change', function () { if (slider.blur) slider.blur(); });
        });
      }
      this.updatePaneFocus();
      this.refreshPauseLive();
    },
    setResolution(id) {
      const Game = CC.Game;
      if (Game && Game.setRenderMode) Game.setRenderMode(id);
      else if (CC.PS2Pipeline && CC.PS2Pipeline.setMode) CC.PS2Pipeline.setMode(id);
      this.refreshPauseLive();
    },
    setWeather(key) {
      const Game = CC.Game;
      if (CC.StormSystem && CC.StormSystem.setState) {
        // The pause menu freezes the simulation, so a normal 20-40 s storm
        // transition would never advance while the pane is open. Apply the
        // clicked preset immediately and sync the shared weather fields so
        // it is already active the moment the player resumes.
        CC.StormSystem.setState(key, key === 'clear'
          ? { duration: 0, intensity: 0 }
          : { duration: 0 });
        if (CC.StormSystem.update) {
          const v = Game && Game.vehicles ? Game.vehicles[Game.activeKey] : null;
          CC.StormSystem.update(0, Game ? Game.time : 0, v, Game && Game.camera);
        }
      } else if (CC.Weather && CC.Weather.setWeather) {
        CC.Weather.setWeather(key === 'clear' ? 'clear' : key === 'breezy' ? 'cloudy' : 'rain');
      }
      if (Game && Game.refreshWeatherPreview) Game.refreshWeatherPreview();
      else if (Game && Game.refreshWorldUI) Game.refreshWorldUI();
      this.refreshPauseLive();
    },
    setTimePct(pct) {
      const tod = clamp((Number(pct) || 0) / 100, 0, 0.9999);
      if (CC.Weather) CC.Weather.timeOfDay = tod;
      const Game = CC.Game;
      if (Game && Game.refreshWeatherPreview) Game.refreshWeatherPreview();
      else if (Game && Game.refreshWorldUI) Game.refreshWorldUI();
      this.refreshPauseLive();
    },
    refreshPauseLive() {
      if (!this.pause.open) return;
      const kind = this._paneKind;
      const byId = (id) => document.getElementById(id);
      const Game = CC.Game;
      if (kind === 'weather') {
        const w = CC.Weather, S = CC.StormSystem;
        const label = byId('pauseWeatherLabel');
        if (label) {
          const name = S && S.ready ? S.stateLabel + ' · ' + Math.round(clamp(S.intensity, 0, 1) * 100) + '%' : (w ? String(w.weather).toUpperCase() : '—');
          const clock = w ? clockText(w.timeOfDay) : '—';
          label.textContent = name + ' · ' + clock;
        }
        const ts = byId('pauseTimeSlider');
        if (ts && w) {
          const pct = Math.round(w.timeOfDay * 100);
          if (document.activeElement !== ts) ts.value = pct;
          const out = byId('pauseTimeVal');
          if (out) out.textContent = clockText(w.timeOfDay);
        }
        const activeKey = S && S.ready ? S.state : (w && w.weather === 'rain' ? 'squall' : w && w.weather === 'cloudy' ? 'breezy' : 'clear');
        const btns = byId('pauseWeatherBtns');
        if (btns) {
          btns.querySelectorAll('[data-weather]').forEach(function (b) {
            b.classList.toggle('active', b.dataset.weather === activeKey);
          });
        }
      } else if (kind === 'display') {
        const P = CC.PS2Pipeline;
        const cur = P && P.mode ? P.mode().id : '';
        const label = byId('pauseResLabel');
        if (label) label.textContent = P && P.mode ? P.mode().label + ' (' + P.bufferW + '×' + P.bufferH + ')' : '—';
        const rb = byId('pauseResBtns');
        if (rb) rb.querySelectorAll('[data-res]').forEach(function (b) { b.classList.toggle('active', b.dataset.res === cur); });
        const db = byId('pauseDitherBtn');
        if (db) {
          db.textContent = 'Dither: ' + (P && P.dither ? 'On' : 'Off');
          db.classList.toggle('active', !!(P && P.dither));
        }
      } else if (kind === 'audio') {
        const A = CC.Audio;
        if (A && A.volumes) {
          const rows = [['pauseMasterVol', 'pauseMasterVal', A.volumes.master],
            ['pauseMusicVol', 'pauseMusicVal', A.volumes.music],
            ['pauseSfxVol', 'pauseSfxVal', A.volumes.sfx]];
          rows.forEach(function (r) {
            const s = byId(r[0]), o = byId(r[1]);
            const pct = Math.round(clamp(Number(r[2]) || 0, 0, 1) * 100);
            if (s && document.activeElement !== s) s.value = pct;
            if (o) o.textContent = pct + '%';
          });
          const mb = byId('pauseMusicBtn');
          if (mb) {
            mb.classList.toggle('active', !!A.musicOn);
            mb.textContent = A.musicOn ? 'Music: On' : 'Music: Off';
          }
        }
      } else if (kind === 'stats') {
        const money = CC.CrimeSystem ? CC.CrimeSystem.money : 0;
        const D = CC.DeliverySystem;
        const N = CC.NPCSystem;
        const v = Game && Game.vehicles ? Game.vehicles[Game.activeKey] : null;
        const w = CC.Weather, S = CC.StormSystem;
        const set = function (id, text) { const el = byId(id); if (el && el.textContent !== text) el.textContent = text; };
        set('pauseStatCash', '$' + String(Math.max(0, Math.round(money))).padStart(8, '0'));
        set('pauseStatDeliveries', String((D && D.deliveries) || 0));
        set('pauseStatEarnings', '$' + Math.round((D && D.earnings) || 0));
        const stars = Math.max(0, Math.min(6, (N && N.wantedStars) || 0));
        set('pauseStatWanted', stars > 0 ? '★'.repeat(stars) : 'CLEAN');
        set('pauseStatVitals', Math.round(this.health) + ' / ' + Math.round(this.armor));
        set('pauseStatVehicle', v && v.spec ? String(v.spec.label).toUpperCase() : '—');
        const weatherName = S && S.ready ? (S.stateLabel + ' ' + Math.round(clamp(S.intensity, 0, 1) * 100) + '%') : (w ? String(w.weather).toUpperCase() : '—');
        set('pauseStatWeather', weatherName);
        set('pauseStatTime', w ? clockText(w.timeOfDay) : '—');
        set('pauseStatPos', v && v.pos ? 'X ' + padFixed(v.pos.x, 1) + ' · Z ' + padFixed(v.pos.z, 1) : '—');
        const avg = Game && Game.frameAvg;
        set('pauseStatFps', avg > 0 ? Math.max(1, Math.round(1 / avg)) + ' FPS' : '— FPS');
      }
    },

    /* ================================================================ */
    /* Per-frame update (called from the game loop)                      */
    /* ================================================================ */
    update(dt, time, v, hudActive) {
      if (!this.ready || !v) return;
      if (v !== this._lastV) { this._lastV = v; this.setItemBox(v); }
      this.updateReadout(v);
      this.updateVitals(dt, time);
      this.updateStamina(v);
      this.updatePopup(dt);
      if (hudActive) {
        this.updatePullUp(dt, v, true);
        this.updateZone(v);
      } else {
        this.updatePullUp(dt, v, false);
      }
    },

    /** Reset transient state when returning to the title screen. */
    reset() {
      this.stopPullUpBeep();
      this._pullActive = false;
      this._beepTimer = 0;
      this._popupTimer = 0;
      this._zoneId = null;
      this._lastV = null;
      this._itemCat = null;
      if (this.el.pullUp) this.el.pullUp.classList.remove('show');
      if (this.el.popup) this.el.popup.classList.remove('show');
      this.clearVignette();
      this.closePause();
      this.refillVitals();
      const vg = this.el.vignette; if (vg) vg.className = 'gta3Vignette';
    }
  };

  // Global banner helpers (used by DeliverySystem and future missions).
  function bindGlobals() {
    const show = function (title, subtitle, opts) { return UI.showBanner(title, subtitle, opts); };
    const wasted = function (subtitle) { return UI.showWastedBanner(subtitle); };
    const busted = function (subtitle) { return UI.showBustedBanner(subtitle); };
    CC.showGTA3Banner = show; CC.showWastedBanner = wasted; CC.showBustedBanner = busted;
    window.showGTA3Banner = show; window.showWastedBanner = wasted; window.showBustedBanner = busted;
  }
  bindGlobals();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      UI.init();
      const G = CC.Game;
      if (G) {
        G.showGTA3Banner = CC.showGTA3Banner;
        G.showWastedBanner = CC.showWastedBanner;
        G.showBustedBanner = CC.showBustedBanner;
      }
    });
  } else {
    UI.init();
  }
})();
