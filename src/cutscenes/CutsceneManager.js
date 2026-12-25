/* Coastal Cruise - reusable in-engine cutscene director.
 *
 * Cutscenes run inside the live Three.js world: scripted cameras, staged
 * characters/aircraft/props, DOM letterbox bars, title cards, subtitles and a
 * skippable timeline. They intentionally keep the world simulation running
 * underneath so ambient traffic, guards and weather stay alive; the director
 * overrides the camera and any actors it stages after the normal world update.
 *
 * Individual cutscene definitions live in src/cutscenes/scenes/*.js and
 * register themselves through CC.CutsceneManager.register(id, definition).
 * Shared helpers for scene files are exposed on CC.CutsceneKit.
 */
(function () {
  'use strict';

  const CC = window.CC = window.CC || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => {
    const c = clamp(Number(t) || 0, 0, 1);
    return c * c * (3 - 2 * c);
  };
  const wrap = (v, a, b) => {
    let x = v;
    while (x < a) x += (b - a);
    while (x > b) x -= (b - a);
    return x;
  };

  function groundAt(x, z) {
    if (CC.getSurfaceHeight) {
      try {
        const y = CC.getSurfaceHeight(x, z, { mode: 'pedestrian' });
        if (isFinite(y)) return y;
      } catch (e) {}
    }
    if (CC.heightAt) {
      const y = CC.heightAt(x, z);
      if (isFinite(y)) return y;
    }
    return 1.3;
  }

  function posePed(ped, x, z, heading, speed, dt) {
    if (!ped) return;
    const gy = groundAt(x, z) + (ped.footOffset || 0);
    ped.pos.set(x, gy, z);
    ped.heading = heading;
    ped.speed = speed || 0;
    ped.isSwimming = false;
    ped.swimDepth = 0;
    ped.setVisible(true);
    ped.syncMesh(dt || 0, false);
  }

  function guardUsesRig(guard) {
    return !!(guard && (guard.rig || guard.useWehrmacht));
  }
  function stageGuardSaved(guard) {
    if (!guard || !guard.group) return null;
    const g = guard.group;
    const rigged = guardUsesRig(guard);
    return {
      guard: guard,
      rigged: rigged,
      px: g.position.x, py: g.position.y, pz: g.position.z,
      ry: g.rotation.y,
      visible: g.visible,
      legL: !rigged && guard.legL ? guard.legL.rotation.x : 0,
      legR: !rigged && guard.legR ? guard.legR.rotation.x : 0,
      armL: !rigged && guard.armL ? guard.armL.rotation.x : 0,
      armR: !rigged && guard.armR ? guard.armR.rotation.x : 0,
      rifleRx: !rigged && guard.rifle ? guard.rifle.rotation.x : 0,
      riflePx: !rigged && guard.rifle ? guard.rifle.position.x : 0
    };
  }
  function restoreGuard(saved) {
    if (!saved || !saved.guard || !saved.guard.group) return;
    const g = saved.guard.group;
    g.position.set(saved.px, saved.py, saved.pz);
    g.rotation.y = saved.ry;
    g.visible = saved.visible !== false;
    if (!saved.rigged) {
      if (saved.guard.legL) saved.guard.legL.rotation.x = saved.legL;
      if (saved.guard.legR) saved.guard.legR.rotation.x = saved.legR;
      if (saved.guard.armL) saved.guard.armL.rotation.x = saved.armL;
      if (saved.guard.armR) saved.guard.armR.rotation.x = saved.armR;
      if (saved.guard.rifle) {
        saved.guard.rifle.rotation.x = saved.rifleRx;
        saved.guard.rifle.position.x = saved.riflePx;
      }
    }
    if (saved.guard.setStaged) saved.guard.setStaged(false);
  }
  function stageGuard(guard, x, z, heading) {
    if (!guard || !guard.group) return;
    guard.group.visible = true;
    guard.group.position.set(x, groundAt(x, z) + (guard.footOffset || 0), z);
    guard.group.rotation.y = heading;
    if (guard.setStaged) guard.setStaged(true);
    if (guardUsesRig(guard)) return;
    if (guard.legL) guard.legL.rotation.x = 0;
    if (guard.legR) guard.legR.rotation.x = 0;
    if (guard.armL) guard.armL.rotation.x = -0.72;
    if (guard.armR) guard.armR.rotation.x = -0.95;
    if (guard.rifle) {
      guard.rifle.rotation.x = -0.18;
      guard.rifle.position.x = 0.12;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Overlay DOM                                                         */
  /* ------------------------------------------------------------------ */
  const S = {
    active: false,
    id: null,
    def: null,
    time: 0,
    duration: 0,
    shotIndex: -1,
    ctx: null,
    saved: null,
    savedGuards: [],
    cleanups: [],
    onComplete: null,
    overlay: null,
    dom: null,
    cardIndex: -99,
    captionIndex: -99,
    lastFade: -1
  };

  function ensureDom() {
    if (S.overlay) return S.dom;
    const root = document.createElement('div');
    root.id = 'cutsceneOverlay';
    root.className = 'cutsceneOverlay hidden';
    root.setAttribute('aria-live', 'polite');
    root.innerHTML =
      '<div class="cutsceneBar top"></div>' +
      '<div class="cutsceneBar bottom"></div>' +
      '<div class="cutsceneTitleCard">' +
        '<div class="cutsceneKicker"></div>' +
        '<div class="cutsceneTitle"></div>' +
        '<div class="cutsceneTitleSub"></div>' +
      '</div>' +
      '<div class="cutsceneCaption">' +
        '<span class="cutsceneSpeaker"></span><span class="cutsceneLine"></span>' +
      '</div>' +
      '<div class="cutsceneSkip">SPACE / ENTER / ESC &nbsp;—&nbsp; SKIP INTRO</div>' +
      '<div class="cutsceneFade"></div>';
    document.body.appendChild(root);
    S.overlay = root;
    S.dom = {
      root: root,
      card: root.querySelector('.cutsceneTitleCard'),
      kicker: root.querySelector('.cutsceneKicker'),
      title: root.querySelector('.cutsceneTitle'),
      titleSub: root.querySelector('.cutsceneTitleSub'),
      caption: root.querySelector('.cutsceneCaption'),
      speaker: root.querySelector('.cutsceneSpeaker'),
      line: root.querySelector('.cutsceneLine'),
      fade: root.querySelector('.cutsceneFade')
    };
    root.addEventListener('click', function () {
      if (S.active) skip();
    });
    return S.dom;
  }

  function updateOverlay(t, def) {
    const dom = S.dom;
    if (!dom) return;
    // Title cards.
    const cards = def.titleCards || [];
    let ci = -1;
    for (let i = 0; i < cards.length; i++) {
      if (t >= cards[i].start && t <= cards[i].end) { ci = i; break; }
    }
    if (ci !== S.cardIndex) {
      S.cardIndex = ci;
      const c = ci >= 0 ? cards[ci] : null;
      if (c) {
        dom.kicker.textContent = c.kicker || '';
        dom.title.textContent = c.title || '';
        dom.titleSub.textContent = c.sub || '';
      }
    }
    if (ci >= 0) {
      const c = cards[ci];
      const a = Math.min(
        smooth((t - c.start) / 0.55),
        smooth((c.end - t) / 0.5)
      );
      dom.card.style.opacity = String(a);
      dom.card.style.transform = 'translateY(' + ((1 - a) * 10).toFixed(2) + 'px)';
    } else {
      dom.card.style.opacity = '0';
    }
    // Subtitles.
    const caps = def.captions || [];
    let si = -1;
    for (let i = 0; i < caps.length; i++) {
      if (t >= caps[i].start && t <= caps[i].end) { si = i; break; }
    }
    if (si !== S.captionIndex) {
      S.captionIndex = si;
      const c = si >= 0 ? caps[si] : null;
      if (c) {
        dom.speaker.textContent = c.speaker ? c.speaker.toUpperCase() : '';
        dom.line.textContent = c.text || '';
      }
    }
    if (si >= 0) {
      const c = caps[si];
      const a = Math.min(
        smooth((t - c.start) / 0.16),
        smooth((c.end - t) / 0.22)
      );
      dom.caption.style.opacity = String(a);
    } else {
      dom.caption.style.opacity = '0';
    }
    // Opening/closing fade from/to black.
    let fade = 0;
    if (t < 0.9) fade = 1 - smooth(t / 0.9);
    // Mission briefings can opt out of the closing black frame so the final
    // visible gameplay-start composition flows straight into player control.
    if (def.fadeOut !== false && t > S.duration - 0.85) {
      fade = Math.max(fade, smooth((t - (S.duration - 0.85)) / 0.85));
    }
    if (Math.abs(fade - S.lastFade) > 0.001) {
      S.lastFade = fade;
      dom.fade.style.opacity = String(fade);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Shot helpers                                                        */
  /* ------------------------------------------------------------------ */
  function stageGuardSet(ctx, placements) {
    const guards = (ctx && ctx.guards) || [];
    for (let i = 0; i < guards.length; i++) {
      const g = guards[i];
      if (!g || !g.group) continue;
      const p = placements && placements[i];
      if (p) {
        stageGuard(g, p[0], p[1], p[2]);
      } else {
        g.group.visible = false;
        if (g.setStaged) g.setStaged(true);
      }
    }
  }
  function hidePed(ctx) {
    if (!ctx || !ctx.ped) return;
    if (ctx.ped.setVisible) ctx.ped.setVisible(false);
    else if (ctx.ped.group) ctx.ped.group.visible = false;
  }

  function cameraAt(shot, t) {
    return shot.camera(clamp(t, 0, shot.end - shot.start), shot, S.ctx);
  }

  // Cutscene definitions live under src/cutscenes/scenes/*.js and call
  // CC.CutsceneManager.register(id, definition) as they load.
  const DEFS = Object.create(null);

  function startCutscene(id, opts) {
    if (S.active) endCutscene(false, true);
    const def = DEFS[id];
    if (!def) return false;
    const G = CC.Game;
    if (!G || !G.started || !G.scene) return false;
    ensureDom();
    const ped = G.vehicles.pedestrian;
    if (!ped) return false;

    // Close any competing modal panels.
    if (CC.WeaponWheel && CC.WeaponWheel.forceClose) CC.WeaponWheel.forceClose();
    if (CC.WeaponSystem && CC.WeaponSystem.endAim) CC.WeaponSystem.endAim();
    if (CC.MissionMenu && CC.MissionMenu.isOpen && CC.MissionMenu.isOpen()) CC.MissionMenu.close(true);
    if (CC.GTA3UI && CC.GTA3UI.pause && CC.GTA3UI.pause.open) CC.GTA3UI.closePause();
    if (G.mapOpen && G.toggleFullMap) G.toggleFullMap(false);
    ['settings', 'help', 'volumePopup', 'vehiclePanel'].forEach(function (id2) {
      const el = document.getElementById(id2);
      if (el) el.classList.add('hidden');
    });
    if (CC.NPCSystem && CC.NPCSystem.clearWanted) CC.NPCSystem.clearWanted();

    S.active = true;
    S.id = id;
    S.def = def;
    S.time = 0;
    S.duration = def.duration;
    S.shotIndex = 0;
    S.onComplete = (opts && opts.onComplete) || null;
    S.cardIndex = -99;
    S.captionIndex = -99;
    S.lastFade = -1;
    S.savedGuards = [];
    S.cleanups = [];
    S.saved = {
      ped: { x: ped.pos.x, z: ped.pos.z, h: ped.heading },
      activeKey: G.activeKey,
      pedVisible: ped.group ? ped.group.visible !== false : true
    };

    // Base context shared with the scene module's shots and init hook.
    const ctx = {
      G: G,
      ped: ped,
      time: 0,
      shots: {}
    };
    if (def.shots) def.shots.forEach(function (sh) { ctx.shots[sh.id] = sh; });
    S.ctx = ctx;

    if (typeof def.init === 'function') {
      const api = {
        G: G,
        ped: ped,
        ctx: ctx,
        scene: G.scene,
        saveGuard: function (guard) {
          const rec = stageGuardSaved(guard);
          if (rec) S.savedGuards.push(rec);
          return rec;
        },
        onRestore: function (fn) {
          if (typeof fn === 'function') S.cleanups.push(fn);
        }
      };
      try { def.init(api); } catch (err) {
        if (window.console && console.error) console.error('[CutsceneManager] init failed for ' + id, err);
      }
    }

    G.camera.up.set(0, 1, 0);
    S.saved.camFov = G.camera.fov;

    document.body.classList.add('cutsceneActive');
    S.overlay.classList.remove('hidden');
    S.overlay.style.display = '';
    S.dom.card.style.opacity = '0';
    S.dom.caption.style.opacity = '0';
    S.dom.fade.style.opacity = '1';
    S.dom.kicker.textContent = '';
    S.dom.title.textContent = '';
    S.dom.titleSub.textContent = '';
    S.dom.speaker.textContent = '';
    S.dom.line.textContent = '';

    if (def.shots[0].enter) def.shots[0].enter(ctx, 0);
    updateCutscene(0, ped);
    return true;
  }

  function restorePedAndWorld() {
    const ctx = S.ctx;
    const G = CC.Game;
    if (S.savedGuards) {
      S.savedGuards.forEach(restoreGuard);
      S.savedGuards = [];
    }
    if (S.cleanups) {
      for (let i = 0; i < S.cleanups.length; i++) {
        try { S.cleanups[i](); } catch (err) {}
      }
      S.cleanups = [];
    }
    if (ctx && ctx.ped) {
      const saved = S.saved && S.saved.ped;
      if (saved) ctx.ped.setPose(saved.x, saved.z, saved.h, 0);
      // A mission whose briefing ends in a vehicle must not briefly flash the
      // pedestrian beside that vehicle when the real mission setup takes over.
      // On-foot missions restore the pedestrian; vehicle/FPV starts keep the
      // on-foot rig hidden just as normal gameplay does.
      const onFoot = !G || !G.activeKey || G.activeKey === 'pedestrian';
      ctx.ped.setVisible(onFoot && (!S.saved || S.saved.pedVisible !== false));
      if (G && G.resetCameraLook) G.resetCameraLook();
      if (G && G.camera) {
        G.camera.up.set(0, 1, 0);
        if (S.saved && isFinite(S.saved.camFov)) G.camera.fov = S.saved.camFov;
        if (G.updateCamera) {
          try { G.updateCamera(0, ctx.ped, {}, true); } catch (e) {}
        }
      }
    }
    if (S.overlay) {
      S.overlay.classList.add('hidden');
      S.overlay.style.display = 'none';
    }
    document.body.classList.remove('cutsceneActive');
    S.ctx = null;
    S.saved = null;
    S.shotIndex = -1;
    S.cardIndex = -99;
    S.captionIndex = -99;
    S.lastFade = -1;
  }

  function endCutscene(runCallback, skipped) {
    if (!S.active) return;
    S.active = false;
    const cb = S.onComplete;
    S.onComplete = null;
    restorePedAndWorld();
    if (runCallback && cb) {
      try { cb({ skipped: !!skipped }); } catch (err) {
        if (window.console && console.error) console.error('[CutsceneManager] onComplete failed', err);
      }
    }
  }

  function updateCutscene(dt, v) {
    if (!S.active) return;
    const def = S.def;
    const ctx = S.ctx;
    if (!def || !ctx) return;
    S.time = Math.min(S.duration, S.time + Math.max(0, Math.min(Number(dt) || 0, 0.1)));
    ctx.time = S.time;
    const t = S.time;
    let idx = def.shots.length - 1;
    for (let i = 0; i < def.shots.length; i++) {
      if (t < def.shots[i].end) { idx = i; break; }
    }
    if (idx !== S.shotIndex) {
      const old = def.shots[S.shotIndex];
      if (old && old.exit) old.exit(ctx);
      S.shotIndex = idx;
      const next = def.shots[idx];
      if (next && next.enter) next.enter(ctx, t - next.start);
    }
    const shot = def.shots[idx];
    const st = t - shot.start;
    if (shot.update) shot.update(st, dt, ctx, shot);
    const cam = cameraAt(shot, st);
    const G = ctx.G;
    if (G && G.camera) {
      G.camera.far = 1400;
      G.camera.position.set(cam.x, cam.y, cam.z);
      G.camera.up.set(0, 1, 0);
      G.camera.lookAt(cam.lx, cam.ly, cam.lz);
      if (cam.roll) G.camera.rotateZ(cam.roll);
      G.camera.fov = cam.fov || 55;
      G.camera.updateProjectionMatrix();
      if (G.camTarget && G.camTarget.set) G.camTarget.set(cam.lx, cam.ly, cam.lz);
    }
    updateOverlay(t, def);
    if (t >= S.duration) endCutscene(true, false);
  }

  function skip() {
    if (!S.active) return false;
    endCutscene(true, true);
    return true;
  }

  function stop() {
    if (!S.active) return false;
    endCutscene(false, true);
    return true;
  }

  // Shared helpers available to scene modules in src/cutscenes/scenes/.
  CC.CutsceneKit = {
    clamp: clamp,
    lerp: lerp,
    smooth: smooth,
    wrap: wrap,
    groundAt: groundAt,
    posePed: posePed,
    hidePed: hidePed,
    stageGuard: stageGuard,
    stageGuardSet: stageGuardSet
  };

  // Public API. update(dt, v) is called from game.js after the normal camera +
  // mission update so the director has the final say on the frame.
  CC.CutsceneManager = {
    play: startCutscene,
    skip: skip,
    stop: stop,
    update: updateCutscene,
    register: function (id, def) {
      if (id && def) DEFS[id] = def;
      return def;
    },
    isPlaying: function () { return !!S.active; },
    currentId: function () { return S.active ? S.id : null; },
    currentTime: function () { return S.active ? S.time : 0; },
    duration: function (id) { return id ? (DEFS[id] && DEFS[id].duration) || 0 : (S.active ? S.duration : 0); },
    definitions: DEFS
  };
})();
