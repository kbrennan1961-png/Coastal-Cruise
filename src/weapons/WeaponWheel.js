/* Coastal Cruise - animated GTA-style radial weapon wheel.
 *
 * The wheel never pauses the simulation. CC.WeaponSystem owns weapon state;
 * this module owns only its dialog, system.wheelOpen, and wheel navigation.
 */
(function () {
  'use strict';

  const CC = window.CC = window.CC || {};
  const TAU = Math.PI * 2;

  function mod(value, length) {
    return ((value % length) + length) % length;
  }

  function rawPad() {
    if (CC.Gamepad && typeof CC.Gamepad.activePad === 'function') {
      const active = CC.Gamepad.activePad();
      if (active) return active;
    }
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    try {
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i];
        if (!p || p.connected === false) continue;
        if ((p.buttons && p.buttons.length) || (p.axes && p.axes.length)) return p;
      }
    } catch (err) { /* Gamepad access can be denied by the browser. */ }
    return null;
  }

  function button(pad, index) {
    const b = pad && pad.buttons && pad.buttons[index];
    return !!(b && (b.pressed || (typeof b.value === 'number' && b.value > 0.5)));
  }

  function finiteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  function clock() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  }

  class WeaponWheel {
    constructor() {
      this.system = null;
      this.openFlag = false;
      this.dom = null;
      this.slots = [];
      this.slotCount = 0;
      this.position = 0;
      this.wheelAccumulator = 0;
      this.lastWheelMove = 0;
      this.padButtons = { wheel: false, prev: false, next: false, confirm: false, cancel: false };
      this.padStick = { active: false, index: -1 };
    }

    init(system) {
      if (system) this.system = system;
      if (!this.system && CC.WeaponSystem) this.system = CC.WeaponSystem;
      if (this.dom) {
        this.render();
        return this;
      }

      const root = document.createElement('div');
      root.id = 'weaponWheel';
      root.className = 'weaponWheel hidden';
      root.tabIndex = -1;
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-modal', 'true');
      root.setAttribute('aria-labelledby', 'weaponWheelTitle');
      root.setAttribute('aria-describedby', 'weaponWheelInstructions');
      root.setAttribute('aria-hidden', 'true');
      root.innerHTML =
        '<div class="weaponWheelHeader" aria-hidden="true">' +
          '<div class="weaponWheelBrandBlock">' +
            '<span class="weaponWheelEyebrow">COASTAL CRUISE / FIELD KIT</span>' +
            '<span class="weaponWheelBrand">WEAPON <b>WHEEL</b></span>' +
          '</div>' +
          '<span id="weaponWheelCount" class="weaponWheelCount">00 / 00</span>' +
        '</div>' +
        '<div class="weaponWheelStage">' +
          '<div id="weaponWheelRing" class="weaponWheelRing">' +
            '<div class="weaponWheelWedge" aria-hidden="true"></div>' +
            '<div id="weaponWheelOrbit" class="weaponWheelOrbit">' +
              '<div class="weaponWheelDial" aria-hidden="true"></div>' +
            '</div>' +
            '<div class="weaponWheelCenter">' +
              '<span id="weaponWheelMode" class="weaponWheelMode">SINGLE FIRE</span>' +
              '<span id="weaponWheelImageWrap" class="weaponWheelImageWrap">' +
                '<img id="weaponWheelSelectedIcon" class="weaponWheelSelectedIcon" alt="" draggable="false" aria-hidden="true">' +
              '</span>' +
              '<h2 id="weaponWheelTitle" class="weaponWheelTitle">UNARMED</h2>' +
              '<span id="weaponWheelAmmo" class="weaponWheelAmmo">&infin;</span>' +
              '<span class="weaponWheelFireHint">F / LMB / RT <b>FIRE</b></span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="weaponWheelFooter">' +
          '<button id="weaponWheelConfirm" class="weaponWheelConfirm" type="button" aria-label="Equip selected weapon and close weapon wheel">' +
            'EQUIP <span>ENTER</span>' +
          '</button>' +
          '<div id="weaponWheelInstructions" class="weaponWheelInstructions">TAB / WHEEL / &larr; &rarr; SELECT &middot; ENTER EQUIP &middot; F / LMB / RT FIRE</div>' +
          '<div class="weaponWheelPadHint" aria-hidden="true">LB OPEN / CLOSE &nbsp;&middot;&nbsp; RB / D-PAD SELECT &nbsp;&middot;&nbsp; A EQUIP &nbsp;&middot;&nbsp; B CLOSE</div>' +
        '</div>';
      document.body.appendChild(root);

      this.dom = {
        root: root,
        ring: root.querySelector('#weaponWheelRing'),
        orbit: root.querySelector('#weaponWheelOrbit'),
        count: root.querySelector('#weaponWheelCount'),
        mode: root.querySelector('#weaponWheelMode'),
        imageWrap: root.querySelector('#weaponWheelImageWrap'),
        selectedIcon: root.querySelector('#weaponWheelSelectedIcon'),
        title: root.querySelector('#weaponWheelTitle'),
        ammo: root.querySelector('#weaponWheelAmmo'),
        confirm: root.querySelector('#weaponWheelConfirm')
      };

      root.addEventListener('click', (event) => {
        const target = event.target;
        const slot = target && target.closest ? target.closest('.weaponWheelSlot') : null;
        if (slot && root.contains(slot)) {
          this.selectSlot(Number(slot.dataset.index));
          return;
        }
        if (target && target.closest && target.closest('#weaponWheelConfirm')) this.confirm();
      });

      root.addEventListener('dblclick', (event) => {
        const target = event.target;
        const slot = target && target.closest ? target.closest('.weaponWheelSlot') : null;
        if (!slot || !root.contains(slot)) return;
        event.preventDefault();
        this.selectSlot(Number(slot.dataset.index));
        this.close();
      });

      // Listen at window level because the visual overlay deliberately has no
      // pointer hit box; only its real buttons accept pointer events.
      window.addEventListener('wheel', (event) => {
        if (!this.openFlag) return;
        event.preventDefault();
        const unit = event.deltaMode === 1 ? 16 : (event.deltaMode === 2 ? 100 : 1);
        this.wheelAccumulator += (Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX) * unit;
        const now = clock();
        if (Math.abs(this.wheelAccumulator) >= 18 && now - this.lastWheelMove >= 65) {
          this.move(this.wheelAccumulator > 0 ? 1 : -1);
          this.lastWheelMove = now;
          this.wheelAccumulator = 0;
        }
      }, { passive: false });

      window.addEventListener('blur', () => {
        if (this.openFlag) this.close();
      });

      this.ensureSlots();
      this.render();
      return this;
    }

    defs() {
      return this.system && Array.isArray(this.system.defs) ? this.system.defs : [];
    }

    selectedIndex() {
      const defs = this.defs();
      if (!defs.length) return 0;
      const selected = this.system ? Number(this.system.selected) : 0;
      return mod(Number.isFinite(selected) ? Math.trunc(selected) : 0, defs.length);
    }

    isOpen() {
      return !!this.openFlag;
    }

    open(fromGamepad) {
      if (this.openFlag) return true;
      if (!this.dom) this.init(this.system);
      const allowed = this.system && (this.system.canOpenWheel || this.system.canUseWeapons);
      if (!this.system || !this.defs().length || typeof allowed !== 'function' || !allowed.call(this.system)) return false;

      if (typeof this.system.endAim === 'function') this.system.endAim();
      this.position = this.selectedIndex();
      this.openFlag = true;
      this.system.wheelOpen = true;
      this.wheelAccumulator = 0;
      this.render();
      this.dom.root.classList.remove('hidden');
      this.dom.root.setAttribute('aria-hidden', 'false');
      document.body.classList.add('weaponWheelOpen');

      // If a keyboard/mouse action opened the wheel while a controller button
      // was already held, seed that held state so it cannot instantly close.
      if (!fromGamepad) this.seedRawPad();
      try { this.dom.root.focus({ preventScroll: true }); }
      catch (err) { this.dom.root.focus(); }
      return true;
    }

    close() {
      const wasOpen = this.openFlag;
      this.openFlag = false;
      if (this.system) this.system.wheelOpen = false;
      this.wheelAccumulator = 0;
      this.padStick.active = false;
      this.padStick.index = -1;
      if (this.dom) {
        this.dom.root.classList.add('hidden');
        this.dom.root.setAttribute('aria-hidden', 'true');
        const active = document.activeElement;
        if (active && this.dom.root.contains(active) && active.blur) active.blur();
      }
      if (document.body) document.body.classList.remove('weaponWheelOpen');
      return wasOpen;
    }

    toggle() {
      if (this.openFlag) {
        this.close();
        return false;
      }
      return this.open();
    }

    forceClose() {
      this.close();
      this.lastWheelMove = 0;
      this.seedRawPad();
    }

    seedRawPad() {
      const pad = rawPad();
      this.padButtons = {
        wheel: button(pad, 4),
        prev: button(pad, 14),
        next: button(pad, 5) || button(pad, 15),
        confirm: button(pad, 0),
        cancel: button(pad, 1)
      };
    }

    applySelection(index) {
      if (!this.system) return;
      if (typeof this.system.select === 'function') this.system.select(index);
      else this.system.selected = index;
      // select() normally calls render(); doing it here as well also supports
      // lightweight/system test doubles and keeps direct DOM input synchronous.
      this.render();
    }

    selectSlot(index) {
      const defs = this.defs();
      if (!defs.length || !Number.isFinite(index)) return;
      const selected = mod(Math.trunc(index), defs.length);
      const oldPosition = Number.isFinite(this.position) ? this.position : this.selectedIndex();
      // Direct choices take the shortest visual path around the dial.
      this.position = selected + Math.round((oldPosition - selected) / defs.length) * defs.length;
      this.applySelection(selected);
    }

    move(delta) {
      const defs = this.defs();
      const steps = Math.trunc(Number(delta));
      if (!defs.length || !Number.isFinite(steps) || !steps) return;
      if (!Number.isFinite(this.position)) this.position = this.selectedIndex();
      this.position += steps;
      this.applySelection(mod(this.position, defs.length));
    }

    confirm() {
      const defs = this.defs();
      if (this.system && defs.length) {
        const selected = this.selectedIndex();
        if (typeof this.system.select === 'function') this.system.select(selected);
        else this.system.selected = selected;
      }
      this.close();
    }

    handleKey(k, event) {
      if (!this.openFlag) return false;
      const key = String(k == null ? '' : k).toLowerCase();
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }

      if (key === 'arrowleft' || key === 'a' || key === 'arrowup') {
        this.move(-1);
        return true;
      }
      if (key === 'arrowright' || key === 'd' || key === 'arrowdown') {
        this.move(1);
        return true;
      }
      if (/^[1-8]$/.test(key)) {
        const index = Number(key) - 1;
        if (index < this.defs().length) this.selectSlot(index);
        return true;
      }
      if (key === 'enter' || key === ' ' || key === 'space' || key === 'spacebar') {
        this.confirm();
        return true;
      }
      if (key === 'escape' || key === 'esc' || key === 'tab') {
        this.close();
        return true;
      }
      // Modal input: gameplay must not receive fire, movement, or menu keys.
      return true;
    }

    tick(dt, padState) {
      void dt;
      // game.js already consumes Gamepad.read() once per frame. Reuse that
      // state so wheel navigation cannot steal edges from other controls.
      let state = padState || null;
      if (!state && CC.Gamepad && typeof CC.Gamepad.read === 'function') {
        try { state = CC.Gamepad.read(); }
        catch (err) { state = null; }
      }
      const raw = rawPad();
      state = state || {};

      // read() supplies consumed-once edges. Raw levels are ORed in as a
      // fallback for older Gamepad implementations, then edged locally so a
      // held button can never repeatedly open, close, or advance the wheel.
      const held = {
        wheel: !!state.weaponWheel || button(raw, 4),
        prev: !!state.weaponPrev || button(raw, 14),
        next: !!state.weaponNext || button(raw, 5) || button(raw, 15),
        confirm: !!state.confirm || button(raw, 0),
        cancel: !!state.cancel || button(raw, 1)
      };
      const previous = this.padButtons;
      const edge = {
        wheel: held.wheel && !previous.wheel,
        prev: held.prev && !previous.prev,
        next: held.next && !previous.next,
        confirm: held.confirm && !previous.confirm,
        cancel: held.cancel && !previous.cancel
      };
      this.padButtons = held;

      let x = finiteNumber(state.leftX);
      let y = finiteNumber(state.leftY);
      if (x == null && raw && raw.axes) x = finiteNumber(raw.axes[0]);
      if (y == null && raw && raw.axes) y = finiteNumber(raw.axes[1]);
      if (x == null) x = finiteNumber(state.steer);
      if (y == null) {
        const lift = finiteNumber(state.lift);
        if (lift != null) y = -lift;
      }
      x = x || 0;
      y = y || 0;

      const defs = this.defs();
      const magnitude = Math.sqrt(x * x + y * y);
      let stickIndex = -1;
      let stickActive = false;
      if (magnitude < 0.34) {
        this.padStick.active = false;
        this.padStick.index = -1;
      } else if (magnitude >= 0.62 && defs.length) {
        stickActive = true;
        const angle = Math.atan2(x, -y); // top = 0, right = +PI/2
        stickIndex = mod(Math.round(angle / (TAU / defs.length)), defs.length);
      }
      const stickChanged = stickActive && (!this.padStick.active || stickIndex !== this.padStick.index);
      if (stickActive) {
        this.padStick.active = true;
        this.padStick.index = stickIndex;
      }

      if (!this.openFlag) {
        if (edge.wheel) this.open(true);
        return;
      }
      if (edge.wheel || edge.cancel) {
        this.close();
        return;
      }
      if (edge.confirm) {
        this.confirm();
        return;
      }
      if (edge.prev || edge.next) {
        this.move(edge.next && !edge.prev ? 1 : -1);
        return;
      }
      if (stickChanged) this.selectSlot(stickIndex);
    }

    ensureSlots() {
      if (!this.dom) return;
      const defs = this.defs();
      if (this.slotCount === defs.length && this.slots.length === defs.length) return;

      this.slots.forEach((slot) => slot.button.remove());
      this.slots = [];
      this.slotCount = defs.length;
      const step = defs.length ? 360 / defs.length : 360;

      defs.forEach((def, index) => {
        const buttonEl = document.createElement('button');
        buttonEl.type = 'button';
        buttonEl.className = 'weaponWheelSlot';
        buttonEl.dataset.index = String(index);
        buttonEl.style.setProperty('--slot-angle', (index * step) + 'deg');
        buttonEl.setAttribute('aria-keyshortcuts', String(index + 1));

        const face = document.createElement('span');
        face.className = 'weaponWheelSlotFace';
        const fallback = document.createElement('span');
        fallback.className = 'weaponWheelSlotFallback';
        fallback.setAttribute('aria-hidden', 'true');
        const image = document.createElement('img');
        image.className = 'weaponWheelSlotIcon';
        image.alt = '';
        image.draggable = false;
        image.setAttribute('aria-hidden', 'true');
        const key = document.createElement('span');
        key.className = 'weaponWheelSlotKey';
        key.textContent = String(index + 1);
        key.setAttribute('aria-hidden', 'true');

        image.addEventListener('error', () => buttonEl.classList.add('iconMissing'));
        image.addEventListener('load', () => buttonEl.classList.remove('iconMissing'));
        face.appendChild(fallback);
        face.appendChild(image);
        face.appendChild(key);
        buttonEl.appendChild(face);
        this.dom.orbit.appendChild(buttonEl);
        this.slots.push({ button: buttonEl, face: face, image: image, fallback: fallback });
      });
      this.position = this.selectedIndex();
    }

    setImage(image, wrap, source) {
      const src = source ? String(source) : '';
      if (image.getAttribute('src') !== src) {
        wrap.classList.remove('iconMissing');
        if (src) image.setAttribute('src', src);
        else image.removeAttribute('src');
      }
      if (!src) wrap.classList.add('iconMissing');
    }

    render() {
      if (!this.dom) return;
      this.ensureSlots();
      const defs = this.defs();
      const count = defs.length;
      const selected = this.selectedIndex();
      const step = count ? 360 / count : 360;

      if (!count || mod(this.position, count) !== selected) {
        const oldPosition = Number.isFinite(this.position) ? this.position : selected;
        this.position = count ? selected + Math.round((oldPosition - selected) / count) * count : 0;
      }

      const rotation = -this.position * step;
      this.dom.orbit.style.transform = 'rotate(' + rotation + 'deg)';
      this.dom.ring.style.setProperty('--wedge-size', step + 'deg');
      this.dom.ring.style.setProperty('--slot-step', step + 'deg');
      this.dom.count.textContent = count ? String(selected + 1).padStart(2, '0') + ' / ' + String(count).padStart(2, '0') : '00 / 00';

      this.slots.forEach((slot, index) => {
        const def = defs[index] || {};
        const name = String(def.name || def.id || ('WEAPON ' + (index + 1)));
        const ammo = def.ammoText == null || def.ammoText === '' ? '∞' : String(def.ammoText);
        const isSelected = index === selected;
        slot.button.classList.toggle('selected', isSelected);
        slot.button.classList.toggle('automatic', !!def.automatic);
        slot.button.setAttribute('aria-label', (index + 1) + '. ' + name + ', ' + (def.automatic ? 'automatic' : 'single fire') + ', ammunition ' + ammo);
        slot.button.title = name + ' · ' + ammo;
        slot.button.tabIndex = isSelected ? 0 : -1;
        if (isSelected) slot.button.setAttribute('aria-current', 'true');
        else slot.button.removeAttribute('aria-current');
        slot.face.style.setProperty('--slot-counter', (this.position * step - index * step) + 'deg');
        slot.fallback.textContent = name.replace(/[^a-z0-9 ]/gi, '').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || '?';
        this.setImage(slot.image, slot.button, def.icon);
      });

      const def = defs[selected];
      if (!def) {
        this.dom.mode.textContent = 'FIELD KIT';
        this.dom.title.textContent = 'NO WEAPONS';
        this.dom.ammo.textContent = '—';
        this.dom.confirm.disabled = true;
        this.setImage(this.dom.selectedIcon, this.dom.imageWrap, '');
        return;
      }

      this.dom.confirm.disabled = false;
      this.dom.mode.textContent = def.automatic ? 'AUTOMATIC' : 'SINGLE FIRE';
      this.dom.title.textContent = String(def.name || def.id || 'UNNAMED');
      this.dom.ammo.textContent = def.ammoText == null || def.ammoText === '' ? '∞' : String(def.ammoText);
      this.dom.imageWrap.classList.toggle('automatic', !!def.automatic);
      this.setImage(this.dom.selectedIcon, this.dom.imageWrap, def.icon);
    }
  }

  const wheel = new WeaponWheel();
  CC.WeaponWheel = wheel;
  CC.WeaponWheelClass = WeaponWheel;
})();
