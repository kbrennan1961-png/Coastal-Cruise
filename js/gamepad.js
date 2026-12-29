/* Coastal Cruise - standard-mapping gamepad input.
   Works with Xbox / PlayStation / generic controllers that expose the browser's
   standard gamepad layout. Keyboard controls stay active at the same time.

   Connection state is refreshed by polling (not only connect/disconnect events)
   so controllers that are already attached before boot work immediately.
   The game loop wraps each frame in beginFrame()/endFrame(): within a frame
   every reader (splash, gameplay, pause menu, weapon wheel) gets the same
   latched snapshot, so button edges are consumed exactly once per frame. */
(function () {
  'use strict';

  const CC = window.CC;
  const U = CC.util;

  function usablePad(pad) {
    if (!pad) return false;
    if (pad.connected === false) return false;
    const buttons = pad.buttons && pad.buttons.length;
    const axes = pad.axes && pad.axes.length;
    return !!(buttons || axes || pad.id);
  }

  const Gamepad = (CC.Gamepad = {
    connected: false,
    name: '',
    _prev: {},
    _padIndex: -1,
    _activePad: null,
    _eventPads: new Map(),
    _inited: false,
    _frameDepth: 0,
    _frameOut: null,

    init() {
      if (Gamepad._inited) return;
      Gamepad._inited = true;
      window.addEventListener('gamepadconnected', function (e) {
        if (e && e.gamepad) {
          const idx = e.gamepad.index != null ? e.gamepad.index : 0;
          Gamepad._eventPads.set(idx, e.gamepad);
          Gamepad.connected = true;
          Gamepad.name = e.gamepad.id || 'Controller';
        }
        Gamepad.refreshConnection();
      });
      window.addEventListener('gamepaddisconnected', function (e) {
        if (e && e.gamepad && e.gamepad.index != null) Gamepad._eventPads.delete(e.gamepad.index);
        else Gamepad._eventPads.clear();
        Gamepad.refreshConnection();
      });
    },

    /** Scan every slot and pick one connected pad (preferring the active slot). */
    scanPads() {
      const out = [];
      const seen = new Set();
      if (typeof navigator !== 'undefined' && navigator.getGamepads) {
        try {
          const raw = navigator.getGamepads();
          if (raw) {
            const len = raw.length != null ? raw.length : (typeof raw.item === 'function' ? 4 : 0);
            for (let i = 0; i < len; i++) {
              const pad = raw[i] != null ? raw[i] : (typeof raw.item === 'function' ? raw.item(i) : null);
              if (!usablePad(pad)) continue;
              out.push(pad);
              if (pad.index != null) seen.add(pad.index);
              else seen.add(i);
            }
          }
        } catch (err) { /* keep event fallback */ }
      }
      // Some browsers lag behind the gamepadconnected event (or return an
      // empty list until the first poll after it). Keep the event's pad as a
      // fallback for connection/input until the live list catches up.
      if (Gamepad._eventPads && Gamepad._eventPads.size) {
        Gamepad._eventPads.forEach(function (pad, idx) {
          if (seen.has(idx)) return;
          if (pad && (pad.buttons || pad.axes || pad.id)) out.push(pad);
        });
      }
      return out;
    },

    _clearPadState() {
      const hadPad = Gamepad.connected || !!Gamepad._activePad || Gamepad._padIndex >= 0;
      Gamepad.connected = false;
      Gamepad.name = '';
      Gamepad._prev = {};
      Gamepad._activePad = null;
      Gamepad._padIndex = -1;
      return hadPad;
    },

    /** Poll connection state and select the active controller. */
    refreshConnection() {
      const pads = Gamepad.scanPads();
      if (!pads.length) {
        Gamepad._clearPadState();
        return null;
      }
      let pad = null;
      let index = -1;
      // Keep using the same pad while it remains connected; otherwise pick the
      // first available one.
      if (Gamepad._activePad && Gamepad._padIndex >= 0) {
        for (let i = 0; i < pads.length; i++) {
          if (pads[i].index === Gamepad._padIndex || pads[i] === Gamepad._activePad) {
            pad = pads[i];
            index = pads[i].index != null ? pads[i].index : Gamepad._padIndex;
            break;
          }
        }
      }
      if (!pad) {
        pad = pads[0];
        index = pad.index != null ? pad.index : 0;
      }
      const id = pad.id || 'Controller';
      const changed = !!(Gamepad._activePad && (
        (Gamepad._activePad.id || 'Controller') !== id || Gamepad._padIndex !== index));
      if (changed || (!Gamepad.connected && Object.keys(Gamepad._prev).length)) Gamepad._prev = {};
      Gamepad._activePad = pad;
      Gamepad._padIndex = index;
      Gamepad.connected = true;
      Gamepad.name = id;
      return pad;
    },

    /** Current active pad (scanning if read() has not run yet). */
    activePad() {
      if (Gamepad._activePad && usablePad(Gamepad._activePad)) return Gamepad._activePad;
      return Gamepad.refreshConnection();
    },

    /** Latch one input snapshot for the current game frame. */
    beginFrame() {
      Gamepad._frameDepth++;
      if (Gamepad._frameDepth === 1) Gamepad._frameOut = null;
    },

    endFrame() {
      if (Gamepad._frameDepth <= 0) return;
      Gamepad._frameDepth--;
      if (Gamepad._frameDepth === 0) Gamepad._frameOut = null;
    },

    pressed(pad, i) {
      const b = pad && pad.buttons && pad.buttons[i];
      if (!b) return false;
      return !!(b.pressed || (typeof b.value === 'number' && b.value > 0.5));
    },
    value(pad, i) {
      if (!pad || !pad.buttons || !pad.buttons[i]) return 0;
      const b = pad.buttons[i];
      const v = typeof b.value === 'number' ? b.value : 0;
      // Some controllers/browsers report only a pressed boolean with value 0.
      if (b.pressed && v < 0.01) return 1;
      return v;
    },
    axis(v, dead) {
      if (v == null || Math.abs(v) < (dead || 0.12)) return 0;
      return U.clamp((v - Math.sign(v) * (dead || 0.12)) / (1 - (dead || 0.12)), -1, 1);
    },
    edge(pad, i) {
      const now = Gamepad.pressed(pad, i);
      const was = !!Gamepad._prev[i];
      Gamepad._prev[i] = now;
      return now && !was;
    },

    read() {
      // Inside a beginFrame()/endFrame() window every caller shares the same
      // snapshot, so one physical press cannot be consumed twice (or missed by
      // a second reader after the first consumed its edge).
      if (Gamepad._frameDepth > 0 && Gamepad._frameOut) return Gamepad._frameOut;

      const out = {
        throttle: 0, steer: 0, yaw: 0, lift: 0, roll: 0, pitch: 0,
        flightYaw: 0, flightRoll: 0, flightPitch: 0,
        lookX: 0, lookY: 0, handbrake: false, boost: false,
        camera: false, reset: false, prevVehicle: false, nextVehicle: false,
        help: false, map: false, music: false, radio: false, exit: false, start: false, horn: false,
        dpadRight: false,
        spawn: false, menuLeft: false, menuRight: false, menuUp: false, menuDown: false,
        confirm: false, cancel: false, menuOpen: false, pause: false,
        weaponWheel: false, weaponPrev: false, weaponNext: false,
        leftX: 0, leftY: 0, rightX: 0, rightY: 0,
        leftTrigger: 0, rightTrigger: 0, jump: false,
        bothBumpers: false
      };

      const pad = Gamepad.refreshConnection();
      if (!pad) {
        if (Gamepad._frameDepth > 0) Gamepad._frameOut = out;
        return out;
      }

      // Compute each button edge at most once per frame.
      const edgeCache = {};
      const edge = (i) => {
        if (!(i in edgeCache)) edgeCache[i] = Gamepad.edge(pad, i);
        return edgeCache[i];
      };
      const pressed = (i) => Gamepad.pressed(pad, i);
      const axes = pad.axes || [];

      // Left stick: steering on X, lift (aircraft) or drive throttle on Y.
      const rawX = Number(axes[0]) || 0;
      const rawY = Number(axes[1]) || 0;
      const stickX = Gamepad.axis(rawX, 0.13);
      const stickY = Gamepad.axis(rawY, 0.14); // browsers report up as -1
      out.leftX = rawX;
      out.leftY = rawY;
      out.steer = stickX;
      // Aircraft yaw uses the opposite sign to driving so pushing the stick
      // right turns the nose right instead of mirroring the on-screen world.
      out.yaw = -stickX;
      out.lift = -stickY; // pushing up is positive climb / forward throttle

      // Right stick: roll/pitch for every aircraft, camera free-look on the ground.
      // Keep dedicated flight aliases so the camera look path can never consume
      // or dilute the analog axes while flying.
      const rightRawX = Number(axes[2]) || 0;
      const rightRawY = Number(axes[3]) || 0;
      out.rightX = Gamepad.axis(rightRawX, 0.14);
      out.rightY = Gamepad.axis(rightRawY, 0.14);
      out.roll = out.rightX;
      out.pitch = -out.rightY; // pushing forward pitches forward
      out.flightYaw = out.yaw;
      out.flightRoll = out.roll;
      out.flightPitch = out.pitch;
      out.lookX = out.roll;
      out.lookY = -out.pitch; // raw browser Y for the ground camera

      out.leftTrigger = Gamepad.value(pad, 6);
      out.rightTrigger = Gamepad.value(pad, 7);
      let throttle = out.rightTrigger - out.leftTrigger; // RT - LT
      if (Math.abs(throttle) < 0.06 && out.lift !== 0) throttle = out.lift;
      // On foot RT belongs to the equipped firearm, not walking throttle.
      // Left-stick Y remains analog movement and LT remains reverse.
      if (CC.Game && CC.Game.activeKey === 'pedestrian' && CC.WeaponSystem) {
        // LT aims rather than reversing while it is held; RT fires.
        throttle = out.leftTrigger > 0.35 ? out.lift : out.lift - out.leftTrigger;
      }
      out.throttle = U.clamp(throttle, -1, 1);

      const dUp = edge(12);
      const dDown = edge(13);
      const dLeft = edge(14);
      const dRight = edge(15);
      const lb = edge(4);
      const rb = edge(5);

      out.handbrake = pressed(0) || pressed(13) || pressed(2); // A / D-down / X as fallback
      out.jump = pressed(0);                                   // A / Cross (land only)
      out.boost = pressed(1) || pressed(5);                     // B / RB as fallback
      // Both bumpers together toggles HUD quick-control focus (menus/game JS).
      out.bothBumpers = pressed(4) && pressed(5);

      const cameraEdge = edge(2);  // X / Square
      const yEdge = edge(3);       // Y / Triangle
      const startEdge = edge(9);   // Start / Options
      const cancelEdge = edge(1);  // B / Circle
      out.camera = cameraEdge;
      out.reset = yEdge;
      out.prevVehicle = lb || dLeft;
      out.nextVehicle = rb || dRight;
      out.dpadRight = dRight;
      out.weaponWheel = lb;
      out.weaponPrev = dLeft;
      out.weaponNext = rb || dRight;
      // Menu/map/planner navigation uses held levels so D-pad and stick repeat;
      // confirm/cancel remain single-frame edges.
      out.menuLeft = pressed(14) || rawX < -0.55;
      out.menuRight = pressed(15) || rawX > 0.55;
      out.menuUp = pressed(12) || rawY < -0.55;
      out.menuDown = pressed(13) || rawY > 0.55;
      // Start / Options pauses in gameplay (and closes the pause menu). Keep
      // help/spawn aliases for older callers; in the map planner Start still
      // drops the player on foot at the crosshair.
      out.pause = startEdge;
      out.help = startEdge;
      out.spawn = startEdge;
      out.confirm = edge(0); // A / Cross
      out.cancel = cancelEdge;
      // Y / Triangle opens the Mission Menu (and Start closes it while open).
      out.menuOpen = yEdge;
      out.map = edge(8);     // Back / Select
      out.music = edge(10);  // L3 - toggle music
      out.radio = dUp;       // D-pad up - next radio station
      out.exit = edge(11);   // R3 - get out / get in
      out.horn = dDown;      // D-pad down - horn / pick up
      out.start = out.confirm || out.pause || out.cancel || out.camera || out.menuOpen ||
        out.reset || out.map || out.radio || out.horn || out.music || out.exit ||
        out.rightTrigger > 0.4 || out.leftTrigger > 0.4;
      if (Gamepad._frameDepth > 0) Gamepad._frameOut = out;
      return out;
    }
  });
})();
