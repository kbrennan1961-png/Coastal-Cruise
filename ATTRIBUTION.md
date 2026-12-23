# Asset attributions

## Airport aircraft

Baked for offline use in `js/AircraftAssets.js`. CC BY 4.0 models are credited here as required by their licences.

- **Israeli F-15I Ra'am** — [42manako](https://sketchfab.com/42manako), [Sketchfab model](https://sketchfab.com/3d-models/israeli-f-15i-raam-a2822730dd31496187d87f76e9fac9e7), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/).
- **Messerschmitt Me 163B Komet** — [mgg8](https://sketchfab.com/mgg8), [Sketchfab model](https://sketchfab.com/3d-models/messerschmitt-me-163b-komet-317309ba0cff42508f15d6ab51624109), licensed [CC0 1.0](http://creativecommons.org/publicdomain/zero/1.0/).
- **Russian Su-25** — [42manako](https://sketchfab.com/42manako), [Sketchfab model](https://sketchfab.com/3d-models/russian-su-25-947ef770b49742c3aa439177daabcf51), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/).
- **PS1/Low Poly F-16 Fighter Jet (w/ animations)** — [Jellypack](https://sketchfab.com/jellypack), [Sketchfab model](https://sketchfab.com/3d-models/ps1low-poly-f-16-fighter-jet-w-animations-7c53d284e1c34329bb75d0f20ef52bea), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/).
- **Sukhoi Su-27P1M — 58 blue** — [mgg8](https://sketchfab.com/mgg8), [Sketchfab model](https://sketchfab.com/3d-models/sukhoi-su-27p1m-58-blue-50ced2045d794dd394f7982983ffdb73), licensed [CC0 1.0](http://creativecommons.org/publicdomain/zero/1.0/).
- **Westland WAH-64D Apache AH Mk.1** — [mgg8](https://sketchfab.com/mgg8), [Sketchfab model](https://sketchfab.com/3d-models/westland-wah-64d-apache-ah-mk1-d52dfce9eed74c14b602fca5869fea56), licensed [CC0 1.0](http://creativecommons.org/publicdomain/zero/1.0/).

## Airport buildings

Baked for offline use in `js/AirportAssets.js` with `tools/prep-airport-glbs.py` and `tools/import-aircraft-assets.js`. CC BY 4.0 models are credited here as required by their licences.

- **AirCraft Hanger** — [Victor Rodríguez](https://sketchfab.com/Victor.Rodriguez3D), [Sketchfab model](https://sketchfab.com/3d-models/aircraft-hanger-0bb811830a1b4b9a89c27f83fe7f1128), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Used for the two hangars flanking the airport control tower.
- **Airport Tower** — [hosein hajipour](https://sketchfab.com/hoseinhajipour), [Sketchfab model](https://sketchfab.com/3d-models/airport-tower-c5fa752238a54a2dbe8ac6f768a785e5), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Used for the airport control tower; the high-poly interior furniture was stripped and the exterior normalized to game scale locally.

## Animated characters

- **WW2 German Wehrmacht Soldier** — [Tactical_Gamer](https://sketchfab.com/Tactical_Beard), [Sketchfab model](https://sketchfab.com/3d-models/ww2-german-wehrmacht-soldier-8f519608b01247fbb9d7bc119ce961ff), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Decimated, rigged and animated locally with `tools/author-wehrmacht-rig.py`; baked into `js/WehrmachtAssets.js` for the airport guards and marching platoons.
- **Robo-soldier** — [efforya](https://sketchfab.com/efforya), [Sketchfab model](https://sketchfab.com/3d-models/robo-soldier-e5ce9b92325d45d6b75799716a28844e), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Decimated, re-rigged to a low-poly game skeleton and animated locally with `tools/prep-robo-gltf.py` and `tools/author-robo-rig.py`; baked into `js/SoldierRigsAssets.js` for Neon City Island soldiers and patrols.
- **Rus soldier** — [Chernov-Egor](https://sketchfab.com/Chernov-Egor), [Sketchfab model](https://sketchfab.com/3d-models/rus-soldier-141a9aabccff45a7b4caf5031effa3ac), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Decimated, rigged and animated locally with `tools/prep-rus-gltf.py` and `tools/author-rus-rig.py`; baked into `js/SoldierRigsAssets.js` for the oil refinery gate/dock sentries and yard patrols.
- **RE7 Umbrella Soldier SFM** — [Someone](https://sketchfab.com/phamnguyenduyhieu9680), [Sketchfab model](https://sketchfab.com/3d-models/re7-umbrella-soldier-sfm-3434b1bf35d549058475cb7499d67c3a), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Decimated, re-textured into a compact atlas, re-rigged and animated locally with `tools/prep-umbrella-gltf.py` and `tools/author-umbrella-rig.py`; baked into `js/SoldierRigsAssets.js` for the marching platoons.
- **PoliceMan** — [klrxyz](https://sketchfab.com/klrxyz), [Sketchfab model](https://sketchfab.com/3d-models/policeman-72110130b83544b2bb60d97ca345e2bf), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Decimated, atlased, rigged and animated locally with `tools/prep-police-gltf.py` and `tools/author-police-rig.py`; baked into `js/SoldierRigsAssets.js` for the beat policemen.
- **Downloaded public NPC / animal pack** — `js/NpcModelAssets.js` embeds the Sketchfab and itch.io NPC/animal models listed in `assets/models/manifest.json` (with each entry's author, source URL and licence) so they load offline from `file://`; built with `tools/build-npc-model-pack.py`.
- **Major Sergey Nechaev (P-3) Demake** — [Jim Wing](https://sketchfab.com/JimWing), [Sketchfab model](https://sketchfab.com/3d-models/major-sergey-nechaev-p-3-demake-e3c35f9bc4db4841a8199f5642f257d9), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Used as the player's on-foot pedestrian character. The supplied static T-pose model was rigged and given Idle/Walk/Run/Attack/Hit/Death clips locally with `tools/author-nechaev-rig.py`; the baked GLB is embedded in `js/NechaevAssets.js` so it loads from `file://` without network access.
- **Redneck Character PSX Style** — [vinrax](https://sketchfab.com/vinrax), [Sketchfab model](https://sketchfab.com/3d-models/redneck-character-psx-style-7b02de568d7c491b8be7bc50246789ad), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). The supplied GLB had no clips; `tools/author-redneck-animations.py` adds locally authored Idle, Walk, Run, Attack, Hit and Death actions in Blender 3.6 and keeps the original 26-joint skin.
- **Giant cockroach** — [Drillimpact](https://sketchfab.com/Drillimpact), [Sketchfab model](https://sketchfab.com/3d-models/giant-cockroach-4b19ed8851f74c278eef835250a82896), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Its six supplied clips (`idle`, `Attack`, `death_start`, `flying_kidnapping`, `flying_straight`, `walking`) are preserved in the baked asset.

Both models are embedded in `js/DownloadedAssets.js` as data URIs and load from `file://` without network access. This attribution satisfies their CC BY 4.0 credit requirement.

## Harbor Amusement Park models

Source assets staged for the Harbor Amusement Park area. Every model below is
**CC BY 4.0** (attribution required); the credit is given here per the licence.

- **Modern Soldier** — [Blue Spirit](https://sketchfab.com/Blue-Spirit), [Sketchfab model](https://sketchfab.com/3d-models/modern-soldier-358b4fb07f0146cb9b9063342db5897a), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Shipped as `assets/amusement_park/modern-tactical-soldier/source/TacticalSoldier.glb` with its source textures.
- **Lenco Bearcat (Valkyrie/Wakamo's SWAT Van)** — [Aeroux](https://sketchfab.com/aeroux), [Sketchfab model](https://sketchfab.com/3d-models/lenco-bearcat-valkyriewakamos-swat-van-7bdbd0c9cdee45f7abbff2094d9049e6), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Shipped as `assets/amusement_park/lenco_bearcat_valkyriewakamos_swat_van.glb`.
- **PSX WWII Jeep** — [corymdx](https://sketchfab.com/corymdx), [Sketchfab model](https://sketchfab.com/3d-models/psx-wwii-jeep-befea268431e4aeeac7da5d265798f5d), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Shipped as `assets/amusement_park/psx_wwii_jeep.glb`.
- **PS1/Low Poly Night Vision Special Forces Soldier** — [Jellypack](https://sketchfab.com/jellypack), [Sketchfab model](https://sketchfab.com/3d-models/ps1low-poly-night-vision-special-forces-soldier-afb42573fa5f4fd2af09c9929d9ccd93), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Shipped as `assets/amusement_park/night-vision-special-forces-soldier/NVoperatorsoldier.glb`.
- **PS1/Low Poly AH-64D Apache Longbow helicopter** — [Jellypack](https://sketchfab.com/jellypack), [Sketchfab model](https://sketchfab.com/3d-models/ps1low-poly-ah-64d-apache-longbow-helicopter-0dd72327977d405eb8777065e7245361), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Shipped as `assets/amusement_park/apache-longbow-helicopter/ahfixed.glb`.
- **Dark Fantasy Monk | PSX Style Low-Poly** — [Jim Wing](https://sketchfab.com/JimWing), [Sketchfab model](https://sketchfab.com/3d-models/dark-fantasy-monk-psx-style-low-poly-37019a9217804568b6f244968cd999f3), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Shipped as `assets/amusement_park/dark_fantasy_monk__psx_style_low-poly.glb`.
