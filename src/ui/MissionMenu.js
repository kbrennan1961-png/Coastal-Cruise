/* Coastal Cruise - retro GTA III style Mission Selection Menu.
 *
 * Keyboard: Up/Down or W/S highlight, Enter/Space start, Esc/M close.
 * Gamepad: D-pad Up/Down or left stick Y (debounced, with deadzone) highlight,
 *          A/Cross start, B/Circle or Start close. Y/Triangle opens the menu in
 *          free roam and also closes it while open.
 *
 * The menu belongs to CC.MissionMenu and is driven by CC.MissionManager.
 * While open it freezes the simulation through Game.paused; game.js calls
 * tick(dt) from its paused branch so gamepad navigation keeps working.
 */
(function () {
  'use strict';

  const CC = window.CC = window.CC || {};

  function rawPads() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
    try {
      return Array.prototype.slice.call(navigator.getGamepads()).filter(function (pad) {
        if (!pad || pad.connected === false) return false;
        return !!((pad.buttons && pad.buttons.length) || (pad.axes && pad.axes.length));
      });
    } catch (err) { return []; }
  }
  function activePad() {
    if (CC.Gamepad && typeof CC.Gamepad.activePad === 'function') {
      const p = CC.Gamepad.activePad();
      if (p) return p;
    }
    return rawPads()[0] || null;
  }
  function btn(pad, i) {
    return !!(pad && pad.buttons && pad.buttons[i] && pad.buttons[i].pressed);
  }
  function axis(v, dead) {
    const d = dead == null ? 0.42 : dead;
    if (v == null || Math.abs(v) < d) return 0;
    return Math.max(-1, Math.min(1, (v - Math.sign(v) * d) / (1 - d)));
  }
  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function fmtTime(sec) {
    const s = Math.max(0, Math.ceil(Number(sec) || 0));
    const m = Math.floor(s / 60);
    return m + ':' + String(s % 60).padStart(2, '0');
  }

  class MissionMenu {
    constructor() {
      this.manager = null;
      this.openFlag = false;
      this.selected = 0;
      this.lastSelected = 0;
      this.status = '';
      this.dom = null;
      this._pad = { up: false, down: false, confirm: false, cancel: false, menu: false, lastMove: 0 };
    }

    init(manager) {
      if (manager) this.manager = manager;
      if (!this.manager && CC.MissionManager) this.manager = CC.MissionManager;
      if (this.dom) return this;
      const root = document.createElement('div');
      root.id = 'missionMenu';
      root.className = 'missionMenu hidden';
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-modal', 'true');
      root.setAttribute('aria-label', 'Mission Menu');
      root.innerHTML =
        '<div class="missionMenuCard">' +
          '<div class="missionMenuTop">' +
            '<div class="missionMenuBrand"><span class="missionMenuBrandMain">MISSIONS</span>' +
              '<span class="missionMenuBrandSub">COASTAL CRUISE JOB BOARD</span></div>' +
            '<div class="missionMenuTopRight"><span>SELECT A JOB</span><b id="missionMenuCount">8 JOBS</b></div>' +
          '</div>' +
          '<div class="missionMenuBody">' +
            '<div class="missionMenuListWrap"><div id="missionMenuList" class="missionMenuList"></div></div>' +
            '<div id="missionMenuDetail" class="missionMenuDetail"></div>' +
          '</div>' +
          '<div class="missionMenuFoot">' +
            '<span><b>&uarr;/&darr; W/S</b> SELECT</span>' +
            '<span><b>ENTER / SPACE</b> START JOB</span>' +
            '<span><b>C</b> VIEW CUTSCENE</span>' +
            '<span><b>ESC / M</b> CLOSE</span>' +
            '<span class="mmPadHint"><b>D-PAD / L-STICK</b> SELECT &nbsp;·&nbsp; <b>A / CROSS</b> START &nbsp;·&nbsp; <b>B / CIRCLE / START / Y</b> CLOSE</span>' +
          '</div>' +
        '</div>';
      document.body.appendChild(root);
      this.dom = {
        root: root,
        list: root.querySelector('#missionMenuList'),
        detail: root.querySelector('#missionMenuDetail'),
        count: root.querySelector('#missionMenuCount'),
        card: root.querySelector('.missionMenuCard')
      };
      this.dom.root.addEventListener('click', (ev) => {
        const actionEl = ev.target && ev.target.closest ? ev.target.closest('[data-mm-action]') : null;
        if (actionEl) {
          const action = actionEl.dataset.mmAction;
          if (action === 'close') { this.close(); return; }
          if (action === 'cutscene') { this.playCutscene(this.selected); return; }
          if (action === 'start') { this.activate(); return; }
        }
        const row = ev.target && ev.target.closest ? ev.target.closest('.mmRow') : null;
        if (row) {
          const idx = Number(row.dataset.index);
          if (Number.isFinite(idx)) {
            // Single click selects and shows the job detail; use the explicit
            // START MISSION / VIEW CUTSCENE buttons (or Enter/Space/C) to act.
            this.selected = idx;
            this.lastSelected = Math.min(idx, Math.max(0, this.manager.missions.length - 1));
            this.status = '';
            this.render();
            if (ev.detail >= 2) this.activate();
          }
          return;
        }
        if (ev.target && ev.target.closest && ev.target.closest('#missionMenuCloseBtn')) {
          this.close();
        }
      });
      return this;
    }

    isOpen() { return !!this.openFlag; }

    canOpen() {
      const G = CC.Game;
      if (!G || !G.started) return false;
      if (G.mapOpen || G.paused) return false;
      if (CC.GTA3UI && CC.GTA3UI.pause && CC.GTA3UI.pause.open) return false;
      if (CC.InteriorSystem && CC.InteriorSystem.current) return false;
      return true;
    }

    items() {
      const mgr = this.manager || CC.MissionManager;
      const list = (mgr && mgr.missions) || [];
      const out = list.map((m, i) => {
        const lock = mgr && mgr.lockRequirement ? mgr.lockRequirement(m) : null;
        return { index: i, mission: m, abort: false, locked: !!lock, lock: lock };
      });
      if (mgr && mgr.active && mgr.active.cfg) {
        out.push({ index: list.length, abort: true, mission: mgr.active.cfg, locked: false, lock: null });
      }
      return out;
    }

    open() {
      if (this.openFlag) return true;
      if (!this.init().manager) return false;
      if (!this.canOpen()) return false;
      const G = CC.Game;
      const items = this.items();
      const active = this.manager.active;
      if (active && active.cfg) {
        const ai = this.manager.missions.indexOf(active.cfg);
        if (ai >= 0) this.selected = ai;
      } else {
        this.selected = Math.max(0, Math.min(this.lastSelected, Math.max(0, items.length - 1)));
      }
      if (CC.WeaponWheel && CC.WeaponWheel.forceClose) CC.WeaponWheel.forceClose();
      if (CC.WeaponSystem && CC.WeaponSystem.endAim) CC.WeaponSystem.endAim();
      this.openFlag = true;
      this.status = '';
      G.paused = true;
      G.keys = {};
      ['settings', 'help', 'volumePopup', 'vehiclePanel'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
      });
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      this.render();
      this.dom.root.classList.remove('hidden');
      // Seed held-button state from the pad that (possibly) just opened the
      // menu so the opening press cannot immediately activate or close it.
      const p = activePad();
      const ay = p && p.axes ? axis(p.axes[1], 0.48) : 0;
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      const upHeld = btn(p, 12) || ay < -0.55;
      const downHeld = btn(p, 13) || ay > 0.55;
      this._pad = {
        up: upHeld,
        down: downHeld,
        confirm: btn(p, 0),
        cancel: btn(p, 1),
        menu: btn(p, 9) || btn(p, 3),
        lastMove: 0, nextMove: (upHeld || downHeld) ? now + 0.30 : 0
      };
      return true;
    }

    close(silent) {
      if (!this.openFlag) return;
      this.openFlag = false;
      if (this.dom && this.dom.root) this.dom.root.classList.add('hidden');
      const G = CC.Game;
      if (G) {
        G.paused = false;
        G.keys = {};
      }
      if (!silent && CC.Audio && CC.Audio.uiClick) { try { CC.Audio.uiClick(); } catch (e) {} }
    }

    forceClose() {
      this.openFlag = false;
      if (this.dom && this.dom.root) this.dom.root.classList.add('hidden');
      const G = CC.Game;
      if (G) { G.paused = false; G.keys = {}; }
    }

    toggle() {
      if (this.openFlag) { this.close(); return false; }
      return this.open();
    }

    move(delta) {
      const items = this.items();
      if (!items.length) return;
      this.selected = (this.selected + delta + items.length) % items.length;
      this.lastSelected = Math.min(this.selected, Math.max(0, this.manager.missions.length - 1));
      this.status = '';
      this.render();
    }

    activate() {
      const items = this.items();
      const item = items[this.selected];
      if (!item) return;
      if (item.abort) {
        this.close(true);
        this.manager.abort('ABORTED');
        return;
      }
      if (item.locked) {
        const lockTitles = item.lock && item.lock.titles && item.lock.titles.length
          ? item.lock.titles : [];
        // Sequential progression: the next job is always the immediate
        // predecessor, so show that title rather than the whole backlog.
        const names = lockTitles.length
          ? lockTitles[lockTitles.length - 1] : 'the previous mission';
        const G = CC.Game;
        if (CC.Audio && CC.Audio.uiClick) { try { CC.Audio.uiClick(); } catch (e) {} }
        this.status = 'LOCKED — complete ' + names + ' first. You can still watch this briefing with VIEW CUTSCENE.';
        this.render();
        if (G && G.showMessage) G.showMessage('LOCKED — complete ' + names + ' first', 2.6);
        return;
      }
      // Close first so the manager starts from a clean unpaused state.
      this.close(true);
      this.manager.start(item.index, { fromMenu: true });
    }

    playCutscene(index) {
      const mgr = this.manager || CC.MissionManager;
      if (!mgr || !CC.CutsceneManager) return false;
      const items = this.items();
      const idx = index != null ? index : this.selected;
      const item = items[idx];
      if (!item || item.abort) return false;
      const id = item.mission && item.mission.id;
      const hasDef = !!(id && CC.CutsceneManager.definitions && CC.CutsceneManager.definitions[id]);
      if (!hasDef) {
        this.status = 'NO CUTSCENE — this job has no briefing.';
        this.render();
        return false;
      }
      const G = CC.Game;
      const self = this;
      this.lastSelected = Math.min(idx, Math.max(0, mgr.missions.length - 1));
      this.status = '';
      // Unpause and close the menu so the live cutscene director can run.
      this.close(true);
      if (G && G.mapOpen && G.toggleFullMap) G.toggleFullMap(false);
      if (CC.InteriorSystem && CC.InteriorSystem.current) {
        try { CC.InteriorSystem.leave(); } catch (e) {}
      }
      const played = typeof mgr.playBriefing === 'function'
        ? mgr.playBriefing(idx, { onComplete: function () {
          if (G && G.started && self.canOpen()) {
            if (self.open()) {
              const list = self.items();
              self.selected = Math.min(idx, Math.max(0, list.length - 1));
              self.render();
            }
          }
        } })
        : false;
      if (!played && G && G.started && self.canOpen()) {
        if (self.open()) {
          self.selected = Math.min(idx, Math.max(0, self.items().length - 1));
          self.status = 'CUTSCENE COULD NOT START';
          self.render();
        }
      }
      return played;
    }

    handleKey(k, e) {
      if (!this.openFlag) return false;
      if (k === 'arrowup' || k === 'w') {
        this.move(-1);
        return true;
      }
      if (k === 'arrowdown' || k === 's') {
        this.move(1);
        return true;
      }
      if (k === 'enter' || k === ' ') {
        this.activate();
        return true;
      }
      if (k === 'c' || k === 'v' || k === 'b') {
        this.playCutscene(this.selected);
        return true;
      }
      if (k === 'escape' || k === 'm') {
        this.close();
        return true;
      }
      // Swallow every key while modal so the simulation never sees them.
      return true;
    }

    tick(dt) {
      if (!this.openFlag) return;
      const step = Math.min(0.05, Math.max(0, Number(dt) || 0));
      const pad = activePad();
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
      if (!pad) { this._pad = { up: false, down: false, confirm: false, cancel: false, menu: false, lastMove: 0, nextMove: 0 }; return; }

      const upBtn = btn(pad, 12);
      const downBtn = btn(pad, 13);
      const ay = axis(pad.axes && pad.axes[1], 0.48); // browser up = -1
      const up = upBtn || ay < -0.55;
      const down = downBtn || ay > 0.55;
      const confirm = btn(pad, 0); // A / Cross
      const cancel = btn(pad, 1);  // B / Circle
      const menuBtn = btn(pad, 9) || btn(pad, 3); // Start / Y / Triangle

      if (confirm && !this._pad.confirm) {
        this._pad.confirm = true;
        this.activate();
        return;
      }
      if (cancel && !this._pad.cancel) {
        this._pad.cancel = true;
        this.close();
        return;
      }
      if (menuBtn && !this._pad.menu) {
        this._pad.menu = true;
        this.close();
        return;
      }
      this._pad.confirm = confirm;
      this._pad.cancel = cancel;
      this._pad.menu = menuBtn;

      // D-pad fires once per press; held direction repeats after a delay.
      let delta = 0;
      if (up && !this._pad.up) { this._pad.up = true; delta = -1; this._pad.nextMove = now + 0.30; }
      else if (down && !this._pad.down) { this._pad.down = true; delta = 1; this._pad.nextMove = now + 0.30; }
      else if (!up && !down) { this._pad.up = false; this._pad.down = false; }
      else if (now >= (this._pad.nextMove || 0)) {
        delta = up ? -1 : 1;
        this._pad.nextMove = now + 0.15;
      }
      if (delta) {
        this.move(delta);
        this._pad.lastMove = now;
      }
      void step;
    }

    render() {
      if (!this.dom) return;
      const items = this.items();
      if (this.selected >= items.length) this.selected = Math.max(0, items.length - 1);
      const mgr = this.manager;
      this.dom.count.textContent = items.length + (items.length === 1 ? ' JOB' : ' JOBS');
      let html = '';
      items.forEach((item, i) => {
        const m = item.mission;
        const sel = i === this.selected;
        if (item.abort) {
          html += '<button class="mmRow mmAbort' + (sel ? ' selected' : '') + '" data-index="' + i + '" type="button">' +
            '<span class="mmIndex">X</span>' +
            '<span class="mmItemMain"><b class="mmItemTitle">Abort Active Mission</b>' +
            '<span class="mmItemTag">END CURRENT JOB</span></span>' +
            '<span class="mmItemPay mmNoPay">NO PAYOUT</span></button>';
        } else {
          const active = mgr && mgr.active && mgr.active.cfg === m;
          const locked = !!item.locked;
          const payText = locked ? 'LOCKED' : (m.cinematic ? 'INTRO' : '+$' + escHtml(m.payout));
          html += '<button class="mmRow' + (sel ? ' selected' : '') + (active ? ' activeJob' : '') +
            (locked ? ' mmLocked' : '') + '" data-index="' + i + '" type="button">' +
            '<span class="mmIndex">' + String(i + 1).padStart(2, '0') + '</span>' +
            '<span class="mmItemMain"><b class="mmItemTitle">' + escHtml(m.title) + (active ? ' <em>ACTIVE</em>' : '') + '</b>' +
            '<span class="mmItemTag">' + escHtml(m.category) + ' &nbsp;·&nbsp; ' +
              escHtml(m.tag || m.location || '') + (locked ? ' &nbsp;·&nbsp; LOCKED' : '') + '</span></span>' +
            '<span class="mmItemPay' + (locked ? ' mmNoPay' : '') + '">' + payText + '</span></button>';
        }
      });
      this.dom.list.innerHTML = html;

      const item = items[this.selected];
      if (!item) {
        this.dom.detail.innerHTML = '<div class="mmDetailEmpty">NO MISSIONS AVAILABLE</div>';
        return;
      }
      const m = item.mission;
      if (item.abort) {
        this.dom.detail.innerHTML =
          '<div class="mmDetailTag mmDanger">ACTIVE JOB</div>' +
          '<h2 class="mmDetailTitle">ABORT ACTIVE MISSION</h2>' +
          '<div class="mmDetailPayout mmDanger">NO PAYOUT</div>' +
          '<div class="mmDetailGrid">' +
            '<span class="mmK">CURRENT JOB</span><span class="mmV">' + escHtml(m.title) + '</span>' +
            '<span class="mmK">START LOCATION</span><span class="mmV">' + escHtml(m.startLocation) + '</span>' +
            '<span class="mmK">CATEGORY</span><span class="mmV">' + escHtml(m.category) + '</span>' +
          '</div>' +
          '<p class="mmDetailObjective">Cancel the current mission and return to free roam. Any mission vehicles, targets, markers and overlays will be cleaned up.</p>' +
          '<div class="mmDetailWarn">Press <b>ENTER / SPACE / A</b> to abort the active job.</div>' +
          (this.status ? '<div class="mmActionStatus">' + escHtml(this.status) + '</div>' : '') +
          '<div class="mmActionRow">' +
            '<button id="missionMenuAbortBtn" class="mmActionBtn mmAbortBtn" data-mm-action="start" type="button">ABORT MISSION</button>' +
            '<button id="missionMenuCloseBtn" class="mmCloseBtn" data-mm-action="close" type="button">CLOSE MENU</button>' +
          '</div>';
      } else {
        const locked = !!item.locked;
        const timed = m.timeLimit ? fmtTime(m.timeLimit) + ' TIME LIMIT' : 'NO TIME LIMIT';
        const payRow = m.cinematic
          ? '<div class="mmDetailPayout">BRIEFING <b>INTRO CUTSCENE</b></div>'
          : '<div class="mmDetailPayout">PAYOUT <b>+$' + escHtml(m.payout) + '</b></div>';
        const typeLine = m.cinematic
          ? escHtml(m.tag || m.category) + ' &nbsp;·&nbsp; SKIPPABLE'
          : escHtml(m.tag || m.category) + ' &nbsp;·&nbsp; ' + escHtml(timed);
        const reqTitles = locked && item.lock && item.lock.titles ? item.lock.titles : [];
        const lockWarn = locked
          ? '<div class="mmDetailWarn">LOCKED — complete <b>' +
            escHtml(reqTitles.length ? reqTitles[reqTitles.length - 1] : 'the previous mission') +
            '</b> first to unlock this job. Missions must be completed in order.</div>'
          : '';
        const hasBriefing = !!(CC.CutsceneManager && CC.CutsceneManager.definitions &&
          CC.CutsceneManager.definitions[m.id]);
        const note = m.menuNote
          ? '<div class="mmDetailNote">' + escHtml(m.menuNote) + '</div>'
          : (hasBriefing
            ? '<div class="mmDetailNote">Cinematic briefing plays before the job. SPACE / ENTER / ESC skips; gameplay begins at the final shot.</div>'
            : '');
        this.dom.detail.innerHTML =
          '<div class="mmDetailTag' + (locked ? ' mmDanger' : '') + '">' +
            (locked ? 'LOCKED · ' : '') + escHtml(m.category) + '</div>' +
          '<h2 class="mmDetailTitle">' + escHtml(m.title) + '</h2>' +
          payRow +
          '<div class="mmDetailGrid">' +
            '<span class="mmK">START LOCATION</span><span class="mmV">' + escHtml(m.startLocation) + '</span>' +
            '<span class="mmK">JOB TYPE</span><span class="mmV">' + typeLine + '</span>' +
          '</div>' +
          '<p class="mmDetailObjective">' + escHtml(m.objective) + '</p>' +
          lockWarn +
          note +
          (m.fpv ? '<div class="mmDetailNote">FPV mission — launches directly from your current position. No teleport.</div>' : '') +
          (this.status ? '<div class="mmActionStatus">' + escHtml(this.status) + '</div>' : '') +
          '<div class="mmActionRow">' +
            '<button id="missionMenuCutsceneBtn" class="mmActionBtn mmCutsceneBtn" data-mm-action="cutscene" type="button"' + (hasBriefing ? '' : ' disabled') + '>' +
              (hasBriefing ? '&#9654; VIEW CUTSCENE' : 'NO CUTSCENE') + '</button>' +
            '<button id="missionMenuStartBtn" class="mmActionBtn mmStartBtn" data-mm-action="start" type="button"' + (locked ? ' disabled' : '') + '>' +
              (locked ? 'LOCKED' : '&#9654; START MISSION') + '</button>' +
            '<button id="missionMenuCloseBtn" class="mmCloseBtn" data-mm-action="close" type="button">CLOSE</button>' +
          '</div>' +
          (hasBriefing ? '<div class="mmActionHint">VIEW CUTSCENE plays this briefing immediately without starting the job or affecting progression.</div>' : '');
      }
    }
  }

  const Menu = new MissionMenu();
  CC.MissionMenu = Menu;
  CC.MissionMenuClass = MissionMenu;
})();
