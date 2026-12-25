#!/usr/bin/env node
/* Capture the registered in-engine mission cutscenes to browser-playable WebM.
 *
 * The normal game is loaded from file:// (no web server), then the cinematic
 * director is advanced at a fixed rate while the unrelated world simulation is
 * held still. Screenshots include the WebGL world, letterbox bars, title cards
 * and subtitles, and are piped straight to ffmpeg.
 *
 *   node tools/capture-mission-cutscenes.js --all
 *   node tools/capture-mission-cutscenes.js --id harbor-grill-hot-dash
 *   node tools/capture-mission-cutscenes.js --all --fps 24 --width 960 --height 540
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const FFMPEG = require('ffmpeg-static');
const DEFAULT_OUT = path.join(ROOT, 'src', 'cutscenes', 'webm');

function argValue(name, fallback) {
  const prefix = name + '=';
  const inline = process.argv.find((a) => a.indexOf(prefix) === 0);
  if (inline) return inline.slice(prefix.length);
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
function numberArg(name, fallback) {
  const n = Number(argValue(name, fallback));
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
function has(name) { return process.argv.includes(name); }

function cachedChromium() {
  const dir = path.join(process.env.HOME || '', '.cache', 'ms-playwright');
  try {
    const found = fs.readdirSync(dir)
      .filter((n) => /^chromium-\d+$/.test(n))
      .sort((a, b) => Number(a.slice(9)) - Number(b.slice(9)))
      .map((n) => path.join(dir, n, 'chrome-linux64', 'chrome'))
      .filter((p) => fs.existsSync(p));
    return found.length ? found[found.length - 1] : null;
  } catch (err) { return null; }
}

function encodeWebm(out, fps, width, height) {
  const args = [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(fps), '-vcodec', 'mjpeg', '-i', 'pipe:0',
    '-an', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuv420p',
    '-b:v', '0', '-crf', '33', '-deadline', 'good', '-cpu-used', '5', '-row-mt', '1',
    '-s', width + 'x' + height, out
  ];
  const proc = spawn(FFMPEG, args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  proc.stderr.on('data', (d) => {
    stderr += d.toString();
    if (stderr.length > 12000) stderr = stderr.slice(-12000);
  });
  const done = new Promise((resolve, reject) => {
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error('ffmpeg exited ' + code + ': ' + stderr));
    });
  });
  return { proc, done };
}

async function writeFrame(encoder, buffer) {
  if (!encoder.proc.stdin.write(buffer)) {
    await new Promise((resolve) => encoder.proc.stdin.once('drain', resolve));
  }
}

async function main() {
  if (has('--help')) {
    console.log('Usage: node tools/capture-mission-cutscenes.js [--all | --id ID] [--fps 24] [--width 960] [--height 540] [--out DIR] [--resume] [--frames N] [--swiftshader]');
    return;
  }
  const fps = Math.round(numberArg('--fps', 24));
  const width = Math.round(numberArg('--width', 960));
  const height = Math.round(numberArg('--height', 540));
  const outDir = path.resolve(process.cwd(), argValue('--out', DEFAULT_OUT));
  const requested = argValue('--id', '');
  const maxFrames = Math.round(numberArg('--frames', 0));
  const resume = has('--resume');
  fs.mkdirSync(outDir, { recursive: true });

  const launch = {
    headless: true,
    args: [
      // Use the machine's real GLES renderer when available. Software
      // SwiftShader is a useful smoke-test fallback but is far too slow for
      // thousands of full-world video frames.
      '--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-webgl',
      '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files'
    ]
  };
  if (has('--swiftshader')) {
    launch.args = [
      '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
      '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files'
    ];
  }
  const executablePath = cachedChromium();
  if (executablePath) launch.executablePath = executablePath;
  const browser = await chromium.launch(launch);
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  const browserErrors = [];
  page.on('pageerror', (e) => browserErrors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') browserErrors.push(m.text());
  });
  const results = [];

  try {
    const url = pathToFileURL(path.join(ROOT, 'index.html')).href + '?autostart=1&detail=high';
    console.log('Booting ' + url);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction(() => window.CC && CC.Game && CC.Game.started && CC.bootStage === 'ready', null, { timeout: 300000 });
    await page.waitForFunction(() => CC.ModelAdapter && CC.ModelAdapter.loaded, null, { timeout: 120000 });
    await page.evaluate(() => {
      CC.Game.manualFrame = true;
      CC.Game.detailQuality = 1;
      CC.perfQuality = 1;
    });

    const catalog = await page.evaluate(() => {
      const defs = CC.CutsceneManager.definitions || {};
      return (CC.MissionManager.missions || []).filter((m) => defs[m.id]).map((m) => ({
        id: m.id, title: m.title, duration: defs[m.id].duration,
        shots: defs[m.id].shots.length
      }));
    });
    const selected = requested ? catalog.filter((c) => c.id === requested) : catalog;
    if (!selected.length) throw new Error(requested ? 'No registered cutscene: ' + requested : 'No registered mission cutscenes');
    console.log('Registered scenes: ' + selected.map((c) => c.id + ' (' + c.duration + 's/' + c.shots + ' shots)').join(', '));

    for (const scene of selected) {
      const out = path.join(outDir, scene.id + '.webm');
      if (resume && fs.existsSync(out) && fs.statSync(out).size > 10000) {
        console.log('Skipping existing ' + out);
        results.push({ id: scene.id, file: path.relative(ROOT, out), bytes: fs.statSync(out).size, resumed: true });
        continue;
      }
      const frames = Math.max(1, Math.min(
        Math.ceil(scene.duration * fps) - 1,
        maxFrames > 0 ? maxFrames : Infinity
      ));
      const encoder = encodeWebm(out, fps, width, height);
      const started = Date.now();
      console.log('\n[' + scene.id + '] capturing ' + frames + ' frames -> ' + out);
      let failed = null;
      try {
        const ok = await page.evaluate((id) => {
          const G = CC.Game;
          if (CC.CutsceneManager.isPlaying()) CC.CutsceneManager.stop();
          G.time = 120;
          G.keys = {};
          if (CC.Weather) {
            CC.Weather.timeOfDay = 0.34;
            CC.Weather.rain = 0;
            CC.Weather.rainTarget = 0;
          }
          window.__captureCutsceneDone = false;
          return CC.CutsceneManager.play(id, {
            onComplete: function () { window.__captureCutsceneDone = true; }
          });
        }, scene.id);
        if (!ok) throw new Error('CutsceneManager.play returned false');

        for (let i = 0; i < frames; i++) {
          const state = await page.evaluate(({ dt, index }) => {
            const G = CC.Game, v = G.vehicles[G.activeKey];
            G.time += dt;
            // Only the director advances here. Running the complete traffic,
            // police, animal and physics simulation for every offline frame is
            // needlessly expensive and does not change the scripted staging.
            CC.CutsceneManager.update(dt, v);
            if (CC.Weather && CC.Weather.update) CC.Weather.update(dt, G.time, v);
            if (CC.LightingSystem && CC.LightingSystem.update) {
              CC.LightingSystem.update(dt, G.time, v, CC.Weather);
            }
            // Camera jumps still need the world batches around the new shot,
            // but refreshing them every sixth frame is ample for a smooth pan.
            if (index % 6 === 0) {
              if (CC.StaticBatcher && CC.StaticBatcher.update) {
                CC.StaticBatcher.update(G.camera.position, dt * 6, 2000);
              }
              if (CC.AssetLoader && CC.AssetLoader.updateBatches) {
                CC.AssetLoader.updateBatches(G.camera.position, dt * 6, 2000);
              }
            }
            G.scene.updateMatrixWorld(true);
            if (CC.PS2Pipeline && CC.PS2Pipeline.ready) {
              CC.PS2Pipeline.update(dt, G);
              CC.PS2Pipeline.render();
            } else {
              G.renderer.render(G.scene, G.camera);
            }
            return {
              time: CC.CutsceneManager.currentTime(),
              playing: CC.CutsceneManager.isPlaying(),
              done: !!window.__captureCutsceneDone
            };
          }, { dt: 1 / fps, index: i });
          if (!state.playing && i < frames - 1) {
            throw new Error('Cutscene ended early at frame ' + i + ' / ' + frames + ' (t=' + state.time + ')');
          }
          const jpeg = await page.screenshot({ type: 'jpeg', quality: 92 });
          await writeFrame(encoder, jpeg);
          if ((i + 1) % Math.max(1, fps * 5) === 0 || i + 1 === frames) {
            const pct = ((i + 1) / frames * 100).toFixed(0);
            console.log('  ' + (i + 1) + '/' + frames + ' frames (' + pct + '%), t=' + state.time.toFixed(2) + 's');
          }
        }
        encoder.proc.stdin.end();
        await encoder.done;
      } catch (err) {
        failed = err;
        try { encoder.proc.stdin.destroy(); } catch (e) {}
        try { encoder.proc.kill('SIGKILL'); } catch (e) {}
      } finally {
        await page.evaluate(() => {
          if (CC.CutsceneManager.isPlaying()) CC.CutsceneManager.stop();
        });
      }
      if (failed) throw failed;
      const bytes = fs.statSync(out).size;
      const elapsed = ((Date.now() - started) / 1000).toFixed(1);
      console.log('[' + scene.id + '] wrote ' + (bytes / 1048576).toFixed(2) + ' MiB in ' + elapsed + 's');
      results.push({
        id: scene.id, title: scene.title, file: path.relative(ROOT, out),
        duration: scene.duration, frames, fps, width, height, bytes
      });
    }

    const manifest = path.join(outDir, 'previews.json');
    fs.writeFileSync(manifest, JSON.stringify({ generatedBy: 'tools/capture-mission-cutscenes.js', scenes: results }, null, 2) + '\n');
    console.log('\nWrote ' + manifest);
    console.log(JSON.stringify(results, null, 2));
    if (browserErrors.length) {
      console.log('Browser errors (' + browserErrors.length + '):');
      console.log(browserErrors.slice(0, 20).join('\n'));
      throw new Error('Browser errors were recorded during capture');
    }
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
