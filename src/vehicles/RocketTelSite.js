/* Coastal Cruise - interactive Shadow Fleet TEL site at (342.20, 284.19).
 * RocketLauncherTEL.js supplies the detailed vehicle and launch mechanics;
 * this small adapter owns terrain placement, per-frame updates and T controls.
 */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};

  const Site = CC.RocketTelSite = {
    tel: null,
    stage: 0,

    init(scene) {
      if (this.tel || !CC.RocketLauncherTEL) return this;
      const x = 342.20, z = 284.19;
      let ground = CC.getSurfaceHeight
        ? CC.getSurfaceHeight(x, z, { mode: 'vehicle' })
        : (CC.heightAt ? CC.heightAt(x, z) : 1.2);
      if (!isFinite(ground) || ground < 0.6) ground = 0.6;
      this.tel = CC.RocketLauncherTEL.create({
        scene: scene,
        position: [x, ground, z],
        rotationY: -0.32,
        scale: 0.72,
        name: 'Shadow Fleet 8x8 Rocket TEL'
      });
      scene.add(this.tel.group);
      this.tel.group.traverse(function (o) { o.userData.dynamic = true; });
      this.tel.attachRocket(CC.AssetLoader.buildModel('v2_rocket'));
      if (CC.PS2Pipeline && CC.PS2Pipeline.applyTextures) CC.PS2Pipeline.applyTextures();
      return this;
    },

    near(v, radius) {
      if (!this.tel || !v || !v.pos) return false;
      const p = this.tel.group.position;
      return Math.hypot(v.pos.x - p.x, v.pos.z - p.z) <= (radius || 24);
    },

    activate() {
      if (!this.tel || !this.near(CC.Game && CC.Game.vehicles[CC.Game.activeKey])) return false;
      const G = CC.Game;
      if (this.stage === 0) {
        this.tel.deployOutriggers(true);
        this.tel.setElevation(85);
        this.stage = 1;
        if (G.showMessage) G.showMessage('TEL deployed — erector rising to launch position', 2.8);
      } else if (this.stage === 1) {
        if (this.tel.state.elevation < 78) {
          if (G.showMessage) G.showMessage('Wait for the erector to reach launch elevation', 1.8);
        } else {
          const rocket = this.tel.fireRocket();
          if (rocket) {
            this.stage = 2;
            if (G.showMessage) G.showMessage('Shadow Fleet rocket away!', 3.0);
          }
        }
      } else {
        this.tel.reloadRocket(CC.AssetLoader.buildModel('v2_rocket'));
        this.tel.setElevation(0);
        this.tel.deployOutriggers(false);
        this.stage = 0;
        if (G.showMessage) G.showMessage('Fresh rocket loaded — TEL back in transport mode', 2.8);
      }
      return true;
    },

    currentHint(v) {
      if (!this.near(v)) return '';
      if (this.stage === 0) return 'T / X &nbsp;•&nbsp; DEPLOY TEL OUTRIGGERS + ERECTOR';
      if (this.stage === 1) return 'T / X &nbsp;•&nbsp; FIRE ROCKET WHEN ELEVATED';
      return 'T / X &nbsp;•&nbsp; RELOAD TEL + LOWER BOOM';
    },

    update(dt) {
      if (this.tel) this.tel.update(dt);
    }
  };
})();
