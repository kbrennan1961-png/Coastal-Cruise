# Third-party art

The models embedded in `js/GeneratedAssets.js` come from six CC0 packs. The
originals are not required at runtime; the generated file keeps the game
double-click friendly from `file://`.

- **Free Low Poly Vehicles Pack** by Raphael Gonçalves (Rgsdev) — CC0 1.0.
  Used for the sedan, hatchback, muscle, sports, roadster, pickup, box truck,
  SUV, van and police car meshes, plus the ambulance, bus, firetruck, limo,
  monster truck, second muscle car, taxi and trailer truck. Converted from FBX
  with `tools/export-vehicles.py` and `tools/export-extra-vehicles.py`.
- **Low Poly Car Pack** by Designersoup — CC0 1.0. Used for the Beatall compact,
  Landyroamer, Toyoyo Highlight off-road pickup, Tristar Racer and docLorean
  meshes. Converted from FBX with `tools/export-extra-vehicles.py`.
- **Avramania Asset Library — Nature & Terrain, Free edition** by Avramania —
  CC0 1.0. Used for pine, oak, birch, dead tree, bush, fern, grass, flowers,
  rocks, boulder, stump and lily pad meshes.
- **Retro House Pack** by Elegant Crow — CC0 1.0. Five low-poly houses are used
  for a quarter of the baked homes. Their geometry is embedded directly; the
  archive's external textures were not required.
- **Trailer Park** by Elbolilloduro — CC0 1.0. Six mobile-home bodies and their
  reduced 256px texture sets are used for the remaining baked homes. Blender was
  used to isolate each home from the full scene FBX before baking.
- **Bus stop** by Elbolilloduro — CC0 1.0. The compact shelter, concrete pad,
  glass and sign meshes from `Stop_01.fbx` are used at each transit stop. The
  full diorama was not baked; `tools/export-bus-stop.py` isolates only the
  useful pieces and its 256px sign texture is embedded for `file://` use.

All six packs explicitly allow use in any project, including commercial games,
with no credit required. Their license notices were included in the source
archives.

## Additional user-supplied packs

These were added from the user's `Downloads` folder after the CC0 bake. Their
geometry, animations and textures are embedded in `js/DownloadedAssets.js` by
`tools/import-downloaded-assets.js`; the animated characters are parsed at
runtime with Three.js `GLTFLoader` and keep their original animations.

- **`rocks.rar`** (user-supplied) — the five rock meshes and two 128×128 PNGs
  are scattered across dry land. The archive contained no license or credit
  file.
- **PSX South Asian Villagers — FREE Sample v1.0** by **LowPoly Lanka**
  (<https://lowpolylanka.itch.io>) — six rigged, animated tuk-tuk driver and
  grandmother models. License: personal/commercial use and modification are
  allowed; credit is appreciated but not required. The assets may not be
  resold, shared or redistributed on their own or as part of another asset
  pack, and may not be used to train AI/ML models. The full notice is in
  `assets/villagers_src/LowPolyLanka_PSX_Villagers_FREE_Sample_v1.0/LICENSE.txt`.
- **`Characters_psx.rar`** (user-supplied) — six skinned characters and their
  512×512 PNG texture atlases are used for the higher-resolution citizens
  (residents, beach visitors, ranger, firefighter and doctor). The archive
  contained no license, credit or redistribution notice; these are included
  only because they were supplied for this project and are not offered as a
  standalone asset pack.
- **`craftpix-net-558275-free-sky-with-clouds-background-pixel-art-set.zip`**
  (user-supplied) — CraftPix freebie license. Three day/golden-hour/night
  backgrounds were composited from the pack's sky gradients and cloud layers by
  `tools/bake-craftpix-sky.py`, then embedded in `js/GeneratedAssets.js` as
  in-game sky textures. The license permits unlimited personal and commercial
  projects with no attribution required; the source PNGs are not resold or
  redistributed, and the art is not offered for separate download.
- **`Retro_video_game_harbor_intro_8cf96d7b.mp4`** (user-supplied) — 3-second
  1280×720 intro clip installed as `media/intro.mp4` and transcoded to
  `media/intro.webm`. No license or credit notice was included with the file;
  it is used only as this project's optional loading intro and is not offered
  as a standalone asset.

## Local itch.io archive imports

A curated subset of the user's local `/home/kb/games/assets/itchio/` archive
was imported to replace simple procedural placeholders while keeping the
PSX/PS2 low-poly look. Each asset's author, pack, license and source are
recorded in `assets/models/manifest.json` and `assets/models/ATTRIBUTION.md`.

- **Major Sergey Nechaev (P-3) Demake** by **Jim Wing**
  (<https://sketchfab.com/JimWing>) — CC BY 4.0
  (<https://creativecommons.org/licenses/by/4.0/>), supplied in
  `major_sergey_nechaev_p-3_demake.zip`. Rigged and animated locally with
  `tools/author-nechaev-rig.py`, then embedded in `js/NechaevAssets.js` as the
  player's on-foot pedestrian character. Source model:
  <https://sketchfab.com/3d-models/major-sergey-nechaev-p-3-demake-e3c35f9bc4db4841a8199f5642f257d9>.

- **Cars** by **Elbolilloduro** (<https://elbolilloduro.itch.io/cars>) — CC0
  1.0. `Cars.zip` exterior `Models/Car_01..05.glb` (with their embedded 512 px
  textures) are used as `cars/itch_elbo_car_01..05.glb`; interior models are
  not used.
- **PSX Style Cars** by **GGBotNet** (<https://ggbot.itch.io/psx-style-cars>)
  — CC0 1.0, as stated on the itch.io asset page (the archive itself has no
  license file). Selected exterior OBJ bodies (wagon, saloon, hatchback,
  minivan, sedan, police, taxi, vintage, step van) were converted to GLB with
  their native 128 px texture atlases; sound effects and colour/snow variants
  are not used.
- **Farm Animals Animated by Quaternius**
  (<https://quaternius.com/packs/farmanimal.html>) — CC0 1.0. Cow, Horse,
  Llama, Pig, Pug and Sheep FBX models were converted to GLB with their
  authored flat-colour materials and Idle animations (plus Walk/Run for Cow
  and Horse). They are visual scenery inside the existing farm pen; no
  collisions or gameplay spawns changed.
- **PSX Street Pack Free** by **Goutrial**
  (<https://near201.itch.io/psx-street-pack>) — free to use in commercial and
  non-commercial games; may not be redistributed/resold as assets, used for
  NFT/crypto products, or used for AI training; attribution appreciated.
  `mdl_barrel_metal.fbx` and `mdl_Rubbish_A..F.fbx` were converted to GLB with
  the pack's 128 px PNG textures. `mdl_StreetSign.fbx` is not used.
- **PSX style modular walls & fences** by **valsekamerplant**
  (<https://valsekamerplant.itch.io/psx-style-walls-fences>) — CC0 1.0.
  `low_wooden_fence/wooden_fence_closed.glb` and
  `white_picket_fence/white_picket_fence_closed_left.glb` from `all_fences.zip`
  are used directly as instanced farm/dog-park/trailhead fences.
- **Utility Infrastructure** update for **FREE - 3D Retro World** by
  **Mutum Studios** (<https://mutum-studios.itch.io/3d-retroworld>) — the
  pack links an external license document and the author states the assets may
  be edited and used in commercial projects freely without attribution, but
  may not be resold as a final product/standalone asset. Only
  `Electric Utilities/Poles/pole_wood_b_lod_2.glb` (LOD2 wood pole, 497 tris,
  512 px textures) is used as the roadside utility-pole visual; all other
  models in the archive are unused.
- **`tree_pack_1.1.zip`** (user-supplied archive) — billboard trees and bushes
  with 128×128 RGBA textures. The archive contained no license, author or
  credit file; ten tree FBX and four bush FBX models were converted to
  alpha-cutout GLB for the background/dense/home vegetation layers. They are
  included only because they were supplied for this project and are not
  offered as a standalone asset pack.

Other local archives (Pizzeria, DINER, Abandoned House, House, Gas station,
Laundry, Trailer Park, CityMix1, Industrial exterior, suburban house sample,
VoxelGraveyard, PSX Tech sample, PSX Large Terrain Rock Pack 2, 3D Retro
World base pack) were reviewed and left unused: their scale, poly/texture
budget, voxel/sci-fi style, or building-pack look did not fit the existing
procedural town and low-poly coastal palette consistently.

- **Characters_Extras_01** by **Elbolillo** (<https://sketchfab.com/Elbolilloduro>) — CC BY 4.0
  (<https://creativecommons.org/licenses/by/4.0/>), supplied as
  `characters_extras_01.zip`. The 24 static low-poly characters were split,
  rigged and animated locally with `tools/prep-character-extras-glbs.py` and
  added as public NPCs (`extras_*.glb`); the 22 casual models (excluding the two
  exotic-dancer variants) also staff the boardwalk walker pool. Attribution:
  "Characters_Extras_01" (https://sketchfab.com/3d-models/characters-extras-01-1811cbd6cdb744a2beecf9f3ce7a0ded)
  by Elbolillo, licensed under CC BY 4.0. The pack is also credited in
  `assets/models/ATTRIBUTION.md` and in `assets/downloaded_src/characters_extras_01/license.txt`.

- **Citizen NPC Pack 1 Character Lowpoly Mobile** by **00amza**
  (<https://sketchfab.com/00amza>) — CC BY 4.0
  (<https://creativecommons.org/licenses/by/4.0/>), supplied as
  `citizen_npc_pack_1_character_lowpoly_mobile.zip`. The 14 static low-poly
  citizen characters (8 men, 6 women in smart-casual / office clothing) were
  split, rigged and animated locally with `tools/prep-citizen-pack-glbs.py`
  and added as public NPCs (`citizen_*.glb`); the six women also fill the
  public `woman` model category. Attribution: "Citizen NPC Pack 1 Character
  Lowpoly Mobile" (https://sketchfab.com/3d-models/citizen-npc-pack-1-character-lowpoly-mobile-711ee48bcf80426bbf98ad01e1b9da1c)
  by 00amza, licensed under CC BY 4.0. The pack is also credited in
  `assets/models/ATTRIBUTION.md` and in
  `assets/downloaded_src/citizen_npc_pack_1/license.txt`.

- **Fast Assault Boat (Low Poly)** by **michael-dg**
  (<https://sketchfab.com/michael-dg>) — CC BY 4.0
  (<https://creativecommons.org/licenses/by/4.0/>), supplied as
  `fast_assault_boat_low_poly.zip`. The untextured low-poly boat was packed
  unchanged into `assets/models/vehicles/fast_assault_boat.glb` with
  `tools/pack-fast-assault-boat.py` and replaces the Marina Boat vehicle
  visual. Attribution: "Fast Assault Boat (Low Poly)"
  (https://sketchfab.com/3d-models/fast-assault-boat-low-poly-02235e2c848e43b788d175be435232cf)
  by michael-dg, licensed under CC BY 4.0. The pack is also credited in
  `assets/models/ATTRIBUTION.md` and in
  `assets/downloaded_src/fast_assault_boat/license.txt`.

- **20 NPC Characters Pack - Lowpoly** by **ANTISEMITIC**
  (<https://sketchfab.com/antisemitic>) — CC BY 4.0
  (<https://creativecommons.org/licenses/by/4.0/>), supplied as
  `20_npc_characters_pack_-_lowpoly.zip`. The 20 static low-poly characters
  were split, rigged and animated locally with `tools/prep-npc20-glbs.py` and
  added as public NPCs (`npc20_*.glb`); the six women fill the public `woman`
  role, the leopard-jacket woman is also in the VIP roster, and the casual
  models (excluding suits and police uniforms) join the boardwalk pool.
  Attribution: "20 NPC Characters Pack - Lowpoly"
  (https://sketchfab.com/3d-models/20-npc-characters-pack-lowpoly-be953ba983844586895ef8caf303e3f4)
  by ANTISEMITIC, licensed under CC BY 4.0. The pack is also credited in
  `assets/models/ATTRIBUTION.md` and in
  `assets/downloaded_src/npc_characters_pack_20/license.txt`.

- **chevrolet c10 c/k** by **amogusstrikesback2**
  (<https://sketchfab.com/amogusstrikesback2>) — CC BY 4.0
  (<https://creativecommons.org/licenses/by/4.0/>), supplied as
  `chevrolet_c10_ck.zip`. The pickup was cleaned of its black billboard
  light-glow cards, its textures capped at 512 px and exported as
  `assets/models/cars/chevrolet_c10.glb` with
  `tools/prep-chevrolet-c10-glb.py`; it is a selectable C10 vehicle and
  replaces the blue coupe in the Trailer Park Contraband mission and
  cutscene. Attribution: "chevrolet c10 c/k"
  (https://sketchfab.com/3d-models/chevrolet-c10-ck-6bbf06100db8426386eeaf3eab9df06f)
  by amogusstrikesback2, licensed under CC BY 4.0. The pack is also credited
  in `assets/models/ATTRIBUTION.md` and in
  `assets/downloaded_src/chevrolet_c10_ck/license.txt`.

## Runtime Sketchfab low-poly assets

The optional GLB pack in `assets/models/` (cars, NPCs, props, foliage, street
furniture, building details, golf cart and motorcycle) is downloaded from
Sketchfab and credited per asset in `assets/models/ATTRIBUTION.md`. The newly
imported foliage/street-furniture/building-detail/vehicle assets plus the
coastal `boats/psx_motorboat.glb` model are CC BY 4.0 (CC Attribution); their
author, source URL, UID and license are recorded in `assets/models/manifest.json`.
Their base-colour textures were downscaled and unused PBR maps removed when
repacking to GLB (street-lamp textures capped at 512 px); no original model is
offered as a standalone download from this repo.

## Locally imported GTA-era / community assets

`js/CommunityAssets.js` is shipped as an empty placeholder registry. Running
`node tools/import-gta-assets.js` overwrites that file locally with converted
assets and writes `assets/gta/asset-index.generated.json` (git-ignored). Do not
commit the populated `CommunityAssets.js`; GTA-derived or community-licensed
files are meant to stay local build artifacts. Manually downloaded files from
GTAinside and <https://libertycity.net/> can be
used this way without an account or stored credentials. Per-asset author,
source link and license must be checked and added here before any generated
data is published to the live site.

The conversion helper vendors the open-source DragonFF Blender addon under
`tools/vendor/DragonFF` (GPL-3.0). It is a build-time tool only and is not
loaded by the game or editor at runtime. The Node helper uses `rw-parser`
(GPL-3.0) and `pngjs` (MIT) the same way.

## Shipping Containers Low Poly Assets (user-supplied pack)

`shipping-containers-clean.zip` — 9 shipping containers by **Dark Ruin Games**
(20 ft blue/green/grey/maroon/orange/yellow-open; 40 ft blue/red/teal).
Converted with Blender to normalized GLB prop files in
`assets/models/props/port_container_*.glb` and used for the river port yard
stacks and the berthed cargo ship.

License (from the pack's `LICENSE.txt`): free for personal and commercial
games; credit appreciated; do not resell or redistribute the raw model files.
The pack's readme/license text was retained in the local working extraction
only; the converted GLBs are not offered as a standalone download.
