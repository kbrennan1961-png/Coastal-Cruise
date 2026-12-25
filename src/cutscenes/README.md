# Cutscenes

- `CutsceneManager.js` — generic in-engine director: timeline, camera shots,
  letterbox/title cards/captions, actor staging/restore and skip API.
- `scenes/` — **one JavaScript file per cutscene**. Each classic script calls
  `CC.CutsceneManager.register(id, definition)` as it loads.
- `webm/` — browser-playable WebM capture of every registered mission scene.
- `../../cutscenes.html` — offline video index; double-click it and use the
  browser's normal video controls.

## Watch a scene

### During gameplay

Press **M** (or the **Missions** button), select an unlocked mission and start
it. A registered scene with the same ID as the mission plays automatically
**before the mission handler setup**. While it plays, the mission timer and HUD
are frozen. Press **Space, Enter, Esc, E or X** (or the gamepad confirm/cancel
button) to skip; watching and skipping use exactly the same setup path.

Every scene ends at the mission's gameplay-start pose. Vehicle missions end in
the mission vehicle at its configured spawn; on-foot missions end at the
configured pedestrian pose; FPV briefings return to the player's current drone
launch position. The final camera settles toward the normal gameplay chase
camera, and `fadeOut:false` avoids a closing black frame.

### As a WebM video

Open `cutscenes.html` in the project root. It contains all nine previews and
links to the corresponding source files. Individual files are at
`src/cutscenes/webm/<mission-id>.webm` and also play directly in a browser.
These are real engine captures, including the cinematic overlay—not separate
animations—and work over both `file://` and HTTP.

## Current scenes

| Mission ID | Scene source | WebM preview |
| --- | --- | --- |
| `nwo-airbase-intro` | `scenes/nwo-airbase-intro.js` | `webm/nwo-airbase-intro.webm` |
| `harbor-grill-hot-dash` | `scenes/harbor-grill-hot-dash.js` | `webm/harbor-grill-hot-dash.webm` |
| `refinery-tanker-run` | `scenes/refinery-tanker-run.js` | `webm/refinery-tanker-run.webm` |
| `trailer-park-contraband` | `scenes/trailer-park-contraband.js` | `webm/trailer-park-contraband.webm` |
| `drawbridge-getaway` | `scenes/drawbridge-getaway.js` | `webm/drawbridge-getaway.webm` |
| `marina-buoy-channel` | `scenes/marina-buoy-channel.js` | `webm/marina-buoy-channel.webm` |
| `airport-bush-pilot` | `scenes/airport-bush-pilot.js` | `webm/airport-bush-pilot.webm` |
| `channel-freighter-tug` | `scenes/channel-freighter-tug.js` | `webm/channel-freighter-tug.webm` |
| `coastal-comms-blackout` | `scenes/coastal-comms-blackout.js` | `webm/coastal-comms-blackout.webm` |

## Add or edit a scene

1. Create `src/cutscenes/scenes/<mission-id>.js`.
2. Use helpers from `CC.CutsceneKit` (`groundAt`, `posePed`, `hidePed`,
   `stageGuard`, `stageGuardSet`, `clamp`, `lerp`, `smooth`) and, where useful,
   the shared `CC.MissionSceneKit` helpers.
3. Define `shots` as `{ id, start, end, enter?, update?, camera(t, shot, ctx) }`
   plus optional `titleCards` and `captions`. Keep per-frame motion deterministic
   so the capture is reproducible.
4. Add an `init(api)` hook for staged props/actors. Use `api.saveGuard` for
   guards and `api.onRestore(fn)` to remove every staged object and restore any
   changed spawn. `api.ctx` is passed to all shot callbacks.
5. Set `gameplayStart` metadata and make the final shot match that exact pose.
   Set `fadeOut:false` for mission briefings.
6. Add the script tag to `index.html` after `CutsceneManager.js` (and after the
   shared helper when used), then run the smoke tests.

## Rebuild WebM previews

The capture uses Playwright, the local `ffmpeg-static` binary and the cinematic
director's fixed-step update. It boots `index.html` from `file://`, advances
each scene deterministically (holding unrelated traffic/physics still) and
pipes JPEG frames directly into VP9 WebM—no server, temporary frame folder or
external encoder is needed.

```bash
# All registered mission scenes
node tools/capture-mission-cutscenes.js --all

# One scene, or regenerate only missing outputs
node tools/capture-mission-cutscenes.js --id harbor-grill-hot-dash
node tools/capture-mission-cutscenes.js --all --resume

# Optional capture settings (defaults shown)
node tools/capture-mission-cutscenes.js --all --fps 24 --width 960 --height 540

# Force the much slower software renderer on a machine without GLES support
node tools/capture-mission-cutscenes.js --all --swiftshader
```

The command writes `webm/previews.json` alongside the videos. After changing a
scene, rerun its capture so the WebM does not become stale.
