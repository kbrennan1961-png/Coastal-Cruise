/* Coastal Cruise - standard-mapping gamepad input.
   Works with Xbox / PlayStation / generic controllers that expose the browser's
   standard gamepad layout. Keyboard controls stay active at the same time. */
(function () {
  'use strict';

  const CC = window.CC;
  const U = CC.util;

  const Gamepad = (CC.Gamepad = {
    connected: false,
    name: '',
    _prev: {},

    init() {
      window.addEventListener('gamepadconnected', function (e) {
        Gamepad.connected = true;
        Gamepad.name = e.gamepad.id || 'Controller';
      });
      window.addEventListener('gamepaddisconnected', function () {
        Gamepad.connected = false;
        Gamepad.name = '';
        Gamepad._prev = {};
      });
    },

    pressed(pad, i) { return !!(pad && pad.buttons[i] && pad.buttons[i].pressed); },
    value(pad, i) {
      if (!pad || !pad.buttons[i]) return 0;
      const b = pad.buttons[i];
      return typeof b.value === 'number' ? b.value : (b.pressed ? 1 : 0);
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
      const out = {
        throttle: 0, steer: 0, yaw: 0, lift: 0, roll: 0, pitch: 0,
        flightYaw: 0, flightRoll: 0, flightPitch: 0,
        lookX: 0, lookY: 0, handbrake: false, boost: false,
        camera: false, reset: false, prevVehicle: false, nextVehicle: false,
        help: false, map: false, music: false, radio: false, exit: false, start: false, horn: false,
        spawn: false, menuLeft: false, menuRight: false, menuUp: false, menuDown: false,
        confirm: false, cancel: false, menuOpen: false,
        weaponWheel: false, weaponPrev: false, weaponNext: false,
        leftTrigger: 0, rightTrigger: 0, jump: false
      };
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let pad = null;
      for (let i = 0; i < pads.length; i++) {
        if (pads[i]) { pad = pads[i]; break; } // some browsers report connected inconsistently
      }
      Gamepad.connected = !!(pad && (pad.connected || pad.buttons.length || pad.axes.length));
      Gamepad.name = pad ? (pad.id || 'Controller') : '';
      if (!pad) { Gamepad._prev = {}; return out; }

      // Compute edges once per button to avoid double-consumption.
      const edge = (i) => Gamepad.edge(pad, i);
      const pressed = (i) => Gamepad.pressed(pad, i);

      // Left stick: steering on X, lift (aircraft) or drive throttle on Y.
      const stickX = Gamepad.axis(pad.axes[0], 0.13);
      const stickY = Gamepad.axis(pad.axes[1], 0.14); // browsers report up as -1
      out.steer = stickX;
      // Aircraft yaw uses the opposite sign to driving so pushing the stick
      // right turns the nose right instead of mirroring the on-screen world.
      out.yaw = -stickX;
      out.lift = -stickY; // pushing up is positive climb / forward throttle

      // Right stick: roll/pitch for every aircraft, camera free-look on the ground.
      // Keep dedicated flight aliases so the camera look path can never consume
      // or dilute the analog axes while flying.
      out.roll = Gamepad.axis(pad.axes[2], 0.14);
      out.pitch = -Gamepad.axis(pad.axes[3], 0.14); // pushing forward pitches forward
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

      const cameraEdge = edge(2);  // X / Square
      const yEdge = edge(3);       // Y / Triangle
      const startEdge = edge(9);   // Start / Options
      const cancelEdge = edge(1);  // B / Circle
      out.camera = cameraEdge;
      out.reset = yEdge;
      out.prevVehicle = lb || dLeft;
      out.nextVehicle = rb || dRight;
      out.weaponWheel = lb;
      out.weaponPrev = dLeft;
      out.weaponNext = rb || dRight;
      out.menuLeft = dLeft || Gamepad.axis(pad.axes[0], 0.45) < -0.5;
      out.menuRight = dRight || Gamepad.axis(pad.axes[0], 0.45) > 0.5;
      out.menuUp = dUp || Gamepad.axis(pad.axes[1], 0.45) < -0.5;
      out.menuDown = dDown || Gamepad.axis(pad.axes[1], 0.45) > 0.5;
      out.help = startEdge;
      out.confirm = edge(0); // A / Cross
      out.cancel = cancelEdge;
      // Start, Y and Triangle open/close the Mission Menu (and Start keeps its
      // secondary waypoint/help duties when the menu cannot open).
      out.menuOpen = startEdge || yEdge;
      out.spawn = out.help;               // Start also confirms a waypoint spawn
      out.start = out.confirm || out.help; // A / Start begins the game
      out.map = edge(8);     // Back / Select
      out.music = edge(10);  // L3 - toggle music
      out.radio = dUp;       // D-pad up - next radio station
      out.exit = edge(11);   // R3 - get out / get in
      out.horn = dDown;      // D-pad down - horn / pick up
      return out;
    }
  });
})();
