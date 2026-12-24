# Cutscenes

- `CutsceneManager.js` — generic in-engine director: timeline, camera shots,
  letterbox/title cards/captions, actor staging/restore, skip API.
- `scenes/` — **one file per cutscene**. Each file is a classic script that calls
  `CC.CutsceneManager.register(id, definition)` at the end.

## Current scenes

| ID | File | Used by |
| --- | --- | --- |
| `nwo-airbase-intro` | `scenes/nwo-airbase-intro.js` | Mission 1 — NWO Airbase: First Shipment |

## Adding a scene

1. Create `src/cutscenes/scenes/<name>.js`.
2. Use helpers from `CC.CutsceneKit` (`groundAt`, `posePed`, `hidePed`,
   `stageGuard`, `stageGuardSet`, `clamp`, `lerp`, `smooth`).
3. Define `shots` as `{ id, start, end, enter?, update?, camera(t, shot, ctx) }`
   plus optional `titleCards` and `captions`.
4. Add an `init(api)` hook if the scene needs props/actors. Use `api.saveGuard`
   for staged guards and `api.onRestore(fn)` for cleanup (remove props, restore
   spawns). `api.ctx` is passed to shot `enter`/`update`/`camera` callbacks.
5. Add the script tag to `index.html` after `CutsceneManager.js`.
