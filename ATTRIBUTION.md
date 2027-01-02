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
- **AERODROME** — [ririnhasra88](https://sketchfab.com/ririnhasra88), [Sketchfab model](https://sketchfab.com/3d-models/aerodrome-ec5a7b76380448f38a39e45f2e848d16), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Processed with `tools/prep-aerodrome-glb.py` (animated airborne plane, baked showcase jets and backdrop slab stripped, centered and scaled to game proportions) and baked into `js/AirportAssets.js` as `neon_aerodrome`; placed on the flat shelf south of Neon City Island at `(25, -1669)` with the apron facing the island and the runway toward the ocean.
- **Barracks** — [Oakioats](https://sketchfab.com/Oakioats), [Sketchfab model](https://sketchfab.com/3d-models/barracks-eab5bdb2d4784118834e72b25404632a), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Processed with `tools/prep-barracks-glb.py` (joined, scaled from centimetres to metres, centered with floor at ground level) and baked into `js/AirportAssets.js` as `barracks`; four are placed south of the aerodrome runway, perpendicular to it.
- **Jeep Willys 1944** — [uchronia](https://sketchfab.com/forge-world-40k-3d), [Sketchfab model](https://sketchfab.com/3d-models/jeep-willys-1944-9381020aa34144ed9cfa528e4aae2997), licensed [CC BY-NC-ND 4.0](http://creativecommons.org/licenses/by-nc-nd/4.0/). This work is based on "Jeep Willys 1944" (https://sketchfab.com/3d-models/jeep-willys-1944-9381020aa34144ed9cfa528e4aae2997) by uchronia (https://sketchfab.com/forge-world-40k-3d) licensed under CC-BY-NC-ND-4.0. Processed with `tools/prep-jeep-glb.py` (orientation/scale normalization, diffuse and glass textures retained) and baked into `js/AirportAssets.js` as `jeep_willys` for the island military jeeps. Non-commercial use only; no derivative distribution.

## Submarine

- **Low Poly Submarine** — [Mint](https://mint.gg/free-3d-models/low-poly-submarine), licensed [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). Downloaded from <https://mint.gg/free-3d-models/download/low-poly-submarine.glb>, baked into `js/SubmarineAssets.js`, normalized to the Shadow Fleet hull and used for the two enterable refinery berths and two strait patrols. Russian flags and `SHADOW FLEET` lettering are generated locally at runtime.

## Rocket TEL

- **V2 Rocket** — [Diccbudd](https://sketchfab.com/Diccbudd), [Sketchfab model](https://sketchfab.com/3d-models/v2-rocket-c12726a34e534e53af7134e22b1f9cca), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). The supplied glTF is retained in `assets/downloaded_src/v2_rocket/` and baked into `js/RocketAssets.js`. `RocketLauncherTEL.js` builds the procedural heavy 8x8 launcher and generates the offline `RocketLauncherTEL.global.js` wrapper. The launch site at `(342.20,284.19)` adds deployment/elevation/fire/reload controls without changing the rocket mesh.

## Air-defense vehicles

- **UAV Strike Drone (War Thunder) Line Of Contact** — [KojfDiscord](https://sketchfab.com/KojfDiscord), [Sketchfab model](https://sketchfab.com/3d-models/uav-strike-drone-war-thunder-line-of-contact-5856657e53474cc98d5575f2d3b3eafe), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). This work is based on "UAV Strike Drone (War Thunder) Line Of Contact" by KojfDiscord. The supplied source and licence are retained in `assets/downloaded_src/strike_drone/`; diffuse textures and geometry are baked into `js/StrikeDroneAssets.js` for the stock FPV, mission controller and both FPV mission cinematics.
- **Ukrainian BM-27 Uragan** — [42manako](https://sketchfab.com/42manako), [Sketchfab model](https://sketchfab.com/3d-models/ukrainian-bm-27-uragan-e1fb1bc150aa4697b513d8f3a33ff554), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). This work is based on "Ukrainian BM-27 Uragan" by 42manako. The supplied source and licence are retained in `assets/downloaded_src/uragan/`; textures and geometry are baked into `js/UraganAssets.js` for the air-defense site's launcher on the opposite side of the compound from the V2 TEL.

## Police station

- **Low poly police station** — [assetfactory](https://sketchfab.com/assetfactory), [Sketchfab model](https://sketchfab.com/3d-models/low-poly-police-station-b0966e9eceb948a6925967170a6a6e52), licensed under the [Sketchfab Standard License](https://sketchfab.com/licenses). Packaged with `tools/prep-police-station-glb.py` and baked into `js/PoliceStationAssets.js`; replaces the procedural Coastal Police station and its rooftop text while preserving the parking apron and connecting-road gate.

## Water tower

- **Water Tower Water Tanker_14_MB** — [Mehdi Shahsavan](https://sketchfab.com/ahmagh2e), [Sketchfab model](https://sketchfab.com/3d-models/water-tower-water-tanker-14-mb-69811beb5b2d4c31901b3c99e1fcf219), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Packaged with `tools/prep-water-tower-glb.py` and baked into `js/WaterTowerAssets.js`; replaces the tower at the existing Harbor service site while preserving its pad and collider. Black italic `The Harbor`, `Incorporated 2034`, and right-offset `Mayor K. Johnson` text is generated locally on two opposing tank faces.

## Offshore structures

- **Small Oil Rig | Low-Poly** — [Splash5737](https://sketchfab.com/Splash5737), [Sketchfab model](https://sketchfab.com/3d-models/small-oil-rig-low-poly-a7abdb8297254a0aa17a2b50530c2515), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Packaged with `tools/prep-oil-rig-glb.py` and baked into `js/OilRigAssets.js`; three normalized rigs stand offshore at `(1011,-1394)`, `(803,-1188)` and `(903,-998)`. The original licence is retained in `assets/downloaded_src/small_oil_rig/license.txt`.

## Animated characters

- **WW2 German Wehrmacht Soldier** — [Tactical_Gamer](https://sketchfab.com/Tactical_Beard), [Sketchfab model](https://sketchfab.com/3d-models/ww2-german-wehrmacht-soldier-8f519608b01247fbb9d7bc119ce961ff), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Decimated, rigged and animated locally with `tools/author-wehrmacht-rig.py`; baked into `js/WehrmachtAssets.js` for the airport guards, air-defense sentries/patrols and marching platoons.
- **Robo-soldier** — [efforya](https://sketchfab.com/efforya), [Sketchfab model](https://sketchfab.com/3d-models/robo-soldier-e5ce9b92325d45d6b75799716a28844e), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Decimated, re-rigged to a low-poly game skeleton and animated locally with `tools/prep-robo-gltf.py` and `tools/author-robo-rig.py`; baked into `js/SoldierRigsAssets.js` for Neon City Island soldiers and patrols.
- **Rus soldier** — [Chernov-Egor](https://sketchfab.com/Chernov-Egor), [Sketchfab model](https://sketchfab.com/3d-models/rus-soldier-141a9aabccff45a7b4caf5031effa3ac), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Decimated, rigged and animated locally with `tools/prep-rus-gltf.py` and `tools/author-rus-rig.py`; baked into `js/SoldierRigsAssets.js` for the oil refinery gate/dock sentries and yard patrols.
- **RE7 Umbrella Soldier SFM** — [Someone](https://sketchfab.com/phamnguyenduyhieu9680), [Sketchfab model](https://sketchfab.com/3d-models/re7-umbrella-soldier-sfm-3434b1bf35d549058475cb7499d67c3a), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Decimated, re-textured into a compact atlas, re-rigged and animated locally with `tools/prep-umbrella-gltf.py` and `tools/author-umbrella-rig.py`; baked into `js/SoldierRigsAssets.js` for the marching platoons.
- **PoliceMan** — [klrxyz](https://sketchfab.com/klrxyz), [Sketchfab model](https://sketchfab.com/3d-models/policeman-72110130b83544b2bb60d97ca345e2bf), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Decimated, atlased, rigged and animated locally with `tools/prep-police-gltf.py` and `tools/author-police-rig.py`; baked into `js/SoldierRigsAssets.js` for the beat policemen.
- **Downloaded public NPC / animal pack** — `js/NpcModelAssets.js` embeds the Sketchfab and itch.io NPC/animal models listed in `assets/models/manifest.json` (with each entry's author, source URL and licence) so they load offline from `file://`; built with `tools/build-npc-model-pack.py`.
- **Downloaded public vehicle pack** — `js/CarModelAssets.js` embeds every car, cart and motorcycle entry in `assets/models/manifest.json` (including each entry's author, source URL and licence) for offline use; built with `tools/build-car-model-pack.py`.
- **Major Sergey Nechaev (P-3) Demake** — [Jim Wing](https://sketchfab.com/JimWing), [Sketchfab model](https://sketchfab.com/3d-models/major-sergey-nechaev-p-3-demake-e3c35f9bc4db4841a8199f5642f257d9), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Used as the player's on-foot pedestrian character. The supplied static T-pose model was rigged and given Idle/Walk/Run/Attack/Hit/Death clips locally with `tools/author-nechaev-rig.py`; the baked GLB is embedded in `js/NechaevAssets.js` so it loads from `file://` without network access.
- **Redneck Character PSX Style** — [vinrax](https://sketchfab.com/vinrax), [Sketchfab model](https://sketchfab.com/3d-models/redneck-character-psx-style-7b02de568d7c491b8be7bc50246789ad), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). The supplied GLB had no clips; `tools/author-redneck-animations.py` adds locally authored Idle, Walk, Run, Attack, Hit and Death actions in Blender 3.6 and keeps the original 26-joint skin.
- **Giant cockroach** — [Drillimpact](https://sketchfab.com/Drillimpact), [Sketchfab model](https://sketchfab.com/3d-models/giant-cockroach-4b19ed8851f74c278eef835250a82896), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Its six supplied clips (`idle`, `Attack`, `death_start`, `flying_kidnapping`, `flying_straight`, `walking`) are preserved in the baked asset.

Both models are embedded in `js/DownloadedAssets.js` as data URIs and load from `file://` without network access. This attribution satisfies their CC BY 4.0 credit requirement.

## Curated motel / nightlife / bus-stop women

The three supplied Sketchfab women are baked offline into `js/WomenAssets.js` with `tools/prep-women-glbs.py` (Blender) and `tools/import-women-assets.js`. Each source is a static mesh with no clips, so the prep script decimates and normalizes it to 1.75 m, builds a skeleton with hand-authored weights, and authors Idle/Walk/Run clips. Extracted sources with their `license.txt` files are retained in `assets/downloaded_src/women_src/`; the rigged GLBs are in `assets/downloaded_src/women_animated/`.

- **Parkour Girl** — [indik](https://sketchfab.com/indiedevelopper), [Sketchfab model](https://sketchfab.com/3d-models/parkour-girl-590120fb96284d3f94436504ed647859), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/).
- **sexy dress woman** — [VerdantTakin7521](https://sketchfab.com/VerdantTakin7521), [Sketchfab model](https://sketchfab.com/3d-models/sexy-dress-woman-6392315735004150a1f21a2eb05b27ec), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/).
- **Sexy woman in stockings** — [vsevideovalera](https://sketchfab.com/White3d), [Sketchfab model](https://sketchfab.com/3d-models/sexy-woman-in-stockings-84827b19717a45848693c7c85156f2cd), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/).

## Harbor Amusement Park go-karts

The six circuit karts are baked into `js/GoKartAssets.js` with `tools/prep-go-kart-glbs.py` and `tools/import-gokart-assets.py`; every model is decimated and normalized to the same 2.40 m × 1.65 m × 1.10 m footprint (forward +Z). All four sources are CC BY 4.0 and their extracted glTF sources with `license.txt` are retained in `assets/downloaded_src/go_karts/`.

- **Fnaf SB Go Karts** — [RISE OF PHOENIX](https://sketchfab.com/RisePhoenix), [Sketchfab model](https://sketchfab.com/3d-models/fnaf-sb-go-karts-db8a1e200ca249b4a690d5e29a50b94b), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Three colorways (`gokart_fnaf_0`, `gokart_fnaf_2`, `gokart_fnaf_4`) are used on the circuit.
- **Modular Go-kart** — [Jungle Jim](https://sketchfab.com/jungle_jim), [Sketchfab model](https://sketchfab.com/3d-models/modular-go-kart-35ed6acb8016410d9b2a32d41ef2ca54), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Used as the player's go-kart (`gokart_modular`).
- **Copy Of Go Kart** — [natha_vergara](https://sketchfab.com/natha_vergara), [Sketchfab model](https://sketchfab.com/3d-models/copy-of-go-kart-a567199cff424d5ea440f25100a115b8), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Used as an AI kart (`gokart_copy`).
- **Go kart from Poly by Google** — [IronEqual](https://sketchfab.com/ie-niels), [Sketchfab model](https://sketchfab.com/3d-models/go-kart-from-poly-by-google-b2ba89f4c1ab4062b94eb1ec61731ac8), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Used as an AI kart (`gokart_poly`).

## Cartel Del Sol ballroom rooftop rainbow

- **Rainbow from Poly by Google** — [IronEqual](https://sketchfab.com/ie-niels), [Sketchfab model](https://sketchfab.com/3d-models/rainbow-from-poly-by-google-4b305c8aff3f4f70b5ceb88d8bd84608), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). This work is based on "Rainbow from Poly by Google" by IronEqual. The supplied glTF, binary and `license.txt` are retained in `assets/downloaded_src/rainbow_from_poly_by_google/`; `tools/import-rainbow-asset.py` bakes its seven colored bands into `js/RainbowAssets.js` for the Big Beautiful Ballroom rooftop beside the White House.

## Harbor Amusement Park models

Source assets staged for the Harbor Amusement Park area. Every model below is
**CC BY 4.0** (attribution required); the credit is given here per the licence.

- **Modern Soldier** — [Blue Spirit](https://sketchfab.com/Blue-Spirit), [Sketchfab model](https://sketchfab.com/3d-models/modern-soldier-358b4fb07f0146cb9b9063342db5897a), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Shipped as `assets/amusement_park/modern-tactical-soldier/source/TacticalSoldier.glb` with its source textures.
- **Lenco Bearcat (Valkyrie/Wakamo's SWAT Van)** — [Aeroux](https://sketchfab.com/aeroux), [Sketchfab model](https://sketchfab.com/3d-models/lenco-bearcat-valkyriewakamos-swat-van-7bdbd0c9cdee45f7abbff2094d9049e6), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Shipped as `assets/amusement_park/lenco_bearcat_valkyriewakamos_swat_van.glb`.
- **PSX WWII Jeep** — [corymdx](https://sketchfab.com/corymdx), [Sketchfab model](https://sketchfab.com/3d-models/psx-wwii-jeep-befea268431e4aeeac7da5d265798f5d), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Shipped as `assets/amusement_park/psx_wwii_jeep.glb`.
- **PS1/Low Poly Night Vision Special Forces Soldier** — [Jellypack](https://sketchfab.com/jellypack), [Sketchfab model](https://sketchfab.com/3d-models/ps1low-poly-night-vision-special-forces-soldier-afb42573fa5f4fd2af09c9929d9ccd93), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Shipped as `assets/amusement_park/night-vision-special-forces-soldier/NVoperatorsoldier.glb`.
- **PS1/Low Poly AH-64D Apache Longbow helicopter** — [Jellypack](https://sketchfab.com/jellypack), [Sketchfab model](https://sketchfab.com/3d-models/ps1low-poly-ah-64d-apache-longbow-helicopter-0dd72327977d405eb8777065e7245361), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Shipped as `assets/amusement_park/apache-longbow-helicopter/ahfixed.glb`.
- **Dark Fantasy Monk | PSX Style Low-Poly** — [Jim Wing](https://sketchfab.com/JimWing), [Sketchfab model](https://sketchfab.com/3d-models/dark-fantasy-monk-psx-style-low-poly-37019a9217804568b6f244968cd999f3), licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Shipped as `assets/amusement_park/dark_fantasy_monk__psx_style_low-poly.glb`.

## Weapon wheel — Weapons Pack Lowpoly Pro (00amza)

This work is based on "Weapons Pack Lowpoly Pro" (https://sketchfab.com/3d-models/weapons-pack-lowpoly-pro-094a428a5dc54bb1a7a06eabae6b7f87) by 00amza (https://sketchfab.com/00amza) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).

- **Source and licence:** [Weapons Pack Lowpoly Pro](https://sketchfab.com/3d-models/weapons-pack-lowpoly-pro-094a428a5dc54bb1a7a06eabae6b7f87) — [00amza](https://sketchfab.com/00amza), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The supplied glTF, binary, all 30 PNG textures and original `license.txt` are retained in `assets/downloaded_src/weapons_pack_lowpoly_pro/`.
- **Selected meshes:** `ThirdPersonM9` (M9 Pistol), `ThirdPersonDesertEagle` (Desert Eagle), `ThirdPersonMiniUzi` (Mini Uzi), `ThirdPersonM1014` (M1014 Shotgun), `ThirdPersonAK47` (AK-47), `ThirdPersonM4A1` (M4A1), and `ThirdPersonAWP` (AWP Sniper Rifle). The source pack supplies no animation clips.
- **Local changes:** `tools/prepare-weapon-assets.py` separates the seven meshes, removes their showcase-scene placement, centers their bounds, retains their metre scale and baseColor materials, and rotates them so the barrels point along local +X. `tools/import-weapon-assets.js` bakes indexed geometry and optimized embedded textures into `js/WeaponAssets.js`; no decimation or retexturing is applied. Normalized source-derived GLBs and provenance/dimension manifests are in `assets/models/weapons/`.
- **Icons:** `tools/render-weapon-icons.py` renders the seven actual prepared models to transparent 320×160 PNGs in `assets/ui/weapons/` (`m9.png`, `desert_eagle.png`, `mini_uzi.png`, `m1014.png`, `ak47.png`, `m4a1.png`, and `awp.png`). `contact-sheet.png` is a local verification sheet. These renders and the baked/normalized meshes are adaptations of the same CC BY 4.0 work credited above.

## River port shipping containers

- **Shipping Containers Low Poly Assets** — **Dark Ruin Games**,
  user-supplied `shipping-containers-clean.zip`. Nine 20 ft / 40 ft container
  meshes converted to `assets/models/props/port_container_*.glb` for the river
  port yard and cargo ship. License: free for personal and commercial use;
  credit appreciated; raw model files may not be resold or redistributed.
