/* Coastal Cruise - public NPC model casting.
 *
 * Picks downloaded human / dog / animal models for public NPCs, pedestrians
 * and static townsfolk. Selection uses a private deterministic hash/counter
 * (never the shared world rng) so spawn coordinates stay stable, mixes all
 * available models, and suppresses duplicate models inside a small radius so
 * identical 3D characters do not cluster together in public.
 */
(function () {
  'use strict';
  const CC = window.CC = window.CC || {};

  // DownloadedCharacterLoader embedded rigs (13 human models).
  const DL_HUMANS = [
    { id: 'dl:achchiA', source: 'dl', key: 'achchiA' },
    { id: 'dl:achchiB', source: 'dl', key: 'achchiB' },
    { id: 'dl:achchiC', source: 'dl', key: 'achchiC' },
    { id: 'dl:driverA', source: 'dl', key: 'driverA' },
    { id: 'dl:driverB', source: 'dl', key: 'driverB' },
    { id: 'dl:driverC', source: 'dl', key: 'driverC' },
    { id: 'dl:citizenA', source: 'dl', key: 'citizenA' },
    { id: 'dl:citizenB', source: 'dl', key: 'citizenB' },
    { id: 'dl:citizenC', source: 'dl', key: 'citizenC' },
    { id: 'dl:police', source: 'dl', key: 'police' },
    { id: 'dl:firefighter', source: 'dl', key: 'firefighter' },
    { id: 'dl:doctor', source: 'dl', key: 'doctor' },
    { id: 'dl:redneck', source: 'dl', key: 'redneck' }
  ];

  // ModelAdapter NPC pack human models (Sketchfab / itch.io).
  // Anim-test, scout girl and schoolboy were removed from the NPC crowd pool.
  const MA_HUMANS = [
    { id: 'psx_character_walkcycle', source: 'ma', entryId: 'psx_character_walkcycle' },
    { id: 'psx_character_idle', source: 'ma', entryId: 'psx_character_idle' },
    { id: 'psx_woman_secretary', source: 'ma', entryId: 'psx_woman_secretary', modelRole: 'woman' }
  ];

  // Characters_Extras_01 by Elbolillo (CC-BY-4.0): 24 rigged static-mesh
  // conversions added for public crowds. The two exotic-dancer variants stay
  // in the general public pool but are held out of the boardwalk walker pool.
  const EXTRAS_HUMANS = [
    { id: 'extras_woman_47', source: 'ma', entryId: 'extras_woman_47', modelRole: 'woman', boardwalk: true },
    { id: 'extras_man_46', source: 'ma', entryId: 'extras_man_46', boardwalk: true },
    { id: 'extras_man_47', source: 'ma', entryId: 'extras_man_47', boardwalk: true },
    { id: 'extras_man_48', source: 'ma', entryId: 'extras_man_48', boardwalk: true },
    { id: 'extras_man_49', source: 'ma', entryId: 'extras_man_49', boardwalk: true },
    { id: 'extras_man_50', source: 'ma', entryId: 'extras_man_50', boardwalk: true },
    { id: 'extras_man_51', source: 'ma', entryId: 'extras_man_51', boardwalk: true },
    { id: 'extras_woman_48', source: 'ma', entryId: 'extras_woman_48', modelRole: 'woman', boardwalk: true },
    { id: 'extras_woman_49', source: 'ma', entryId: 'extras_woman_49', modelRole: 'woman', boardwalk: true },
    { id: 'extras_man_52', source: 'ma', entryId: 'extras_man_52', boardwalk: true },
    { id: 'extras_man_53', source: 'ma', entryId: 'extras_man_53', boardwalk: true },
    { id: 'extras_woman_50', source: 'ma', entryId: 'extras_woman_50', modelRole: 'woman', boardwalk: true },
    { id: 'extras_woman_51', source: 'ma', entryId: 'extras_woman_51', modelRole: 'woman', boardwalk: true },
    { id: 'extras_man_54', source: 'ma', entryId: 'extras_man_54', boardwalk: true },
    { id: 'extras_man_55', source: 'ma', entryId: 'extras_man_55', boardwalk: true },
    { id: 'extras_woman_52', source: 'ma', entryId: 'extras_woman_52', modelRole: 'woman', boardwalk: true },
    { id: 'extras_woman_53', source: 'ma', entryId: 'extras_woman_53', modelRole: 'woman', boardwalk: true },
    { id: 'extras_woman_54', source: 'ma', entryId: 'extras_woman_54', modelRole: 'woman', boardwalk: true },
    { id: 'extras_woman_55', source: 'ma', entryId: 'extras_woman_55', modelRole: 'woman', boardwalk: true },
    { id: 'extras_dancer_56a', source: 'ma', entryId: 'extras_dancer_56a', modelRole: 'woman' },
    { id: 'extras_dancer_56b', source: 'ma', entryId: 'extras_dancer_56b', modelRole: 'woman' },
    { id: 'extras_man_56', source: 'ma', entryId: 'extras_man_56', boardwalk: true },
    { id: 'extras_woman_57', source: 'ma', entryId: 'extras_woman_57', modelRole: 'woman', boardwalk: true },
    { id: 'extras_man_57', source: 'ma', entryId: 'extras_man_57', boardwalk: true }
  ];

  // Citizen NPC Pack 1 by 00amza (CC-BY-4.0): 14 rigged static-mesh
  // conversions (8 men, 6 women) added for public crowds and woman slots.
  const CITIZEN_HUMANS = [
    { id: 'citizen_001', source: 'ma', entryId: 'citizen_001' },
    { id: 'citizen_002', source: 'ma', entryId: 'citizen_002', modelRole: 'woman' },
    { id: 'citizen_003', source: 'ma', entryId: 'citizen_003' },
    { id: 'citizen_004', source: 'ma', entryId: 'citizen_004' },
    { id: 'citizen_005', source: 'ma', entryId: 'citizen_005', modelRole: 'woman' },
    { id: 'citizen_006', source: 'ma', entryId: 'citizen_006' },
    { id: 'citizen_007', source: 'ma', entryId: 'citizen_007', modelRole: 'woman' },
    { id: 'citizen_008', source: 'ma', entryId: 'citizen_008' },
    { id: 'citizen_009', source: 'ma', entryId: 'citizen_009', modelRole: 'woman' },
    { id: 'citizen_010', source: 'ma', entryId: 'citizen_010' },
    { id: 'citizen_011', source: 'ma', entryId: 'citizen_011' },
    { id: 'citizen_012', source: 'ma', entryId: 'citizen_012' },
    { id: 'citizen_013', source: 'ma', entryId: 'citizen_013', modelRole: 'woman' },
    { id: 'citizen_014', source: 'ma', entryId: 'citizen_014', modelRole: 'woman' }
  ];

  // 20 NPC Characters Pack by ANTISEMITIC (CC-BY-4.0): 20 rigged static-mesh
  // conversions (14 men, 6 women, including three police officers) added for
  // public crowds, woman roles, VIP escorts and casual boardwalk walkers.
  const NPC20_HUMANS = [
    { id: 'npc20_01', source: 'ma', entryId: 'npc20_01', boardwalk: true },
    { id: 'npc20_02', source: 'ma', entryId: 'npc20_02', boardwalk: true },
    { id: 'npc20_03', source: 'ma', entryId: 'npc20_03' },
    { id: 'npc20_04', source: 'ma', entryId: 'npc20_04' },
    { id: 'npc20_05', source: 'ma', entryId: 'npc20_05' },
    { id: 'npc20_06', source: 'ma', entryId: 'npc20_06', modelRole: 'woman', boardwalk: true },
    { id: 'npc20_07', source: 'ma', entryId: 'npc20_07', modelRole: 'woman', boardwalk: true },
    { id: 'npc20_08', source: 'ma', entryId: 'npc20_08', modelRole: 'woman', boardwalk: true },
    { id: 'npc20_09', source: 'ma', entryId: 'npc20_09' },
    { id: 'npc20_10', source: 'ma', entryId: 'npc20_10', boardwalk: true },
    { id: 'npc20_11', source: 'ma', entryId: 'npc20_11', boardwalk: true },
    { id: 'npc20_12', source: 'ma', entryId: 'npc20_12', boardwalk: true },
    { id: 'npc20_13', source: 'ma', entryId: 'npc20_13' },
    { id: 'npc20_14', source: 'ma', entryId: 'npc20_14', modelRole: 'woman', boardwalk: true },
    { id: 'npc20_15', source: 'ma', entryId: 'npc20_15', boardwalk: true },
    { id: 'npc20_16', source: 'ma', entryId: 'npc20_16', boardwalk: true },
    { id: 'npc20_17', source: 'ma', entryId: 'npc20_17', modelRole: 'woman', boardwalk: true },
    { id: 'npc20_18', source: 'ma', entryId: 'npc20_18' },
    { id: 'npc20_19', source: 'ma', entryId: 'npc20_19' },
    { id: 'npc20_20', source: 'ma', entryId: 'npc20_20', modelRole: 'woman' },
  ];

  const HUMANS = DL_HUMANS.concat(MA_HUMANS, EXTRAS_HUMANS, CITIZEN_HUMANS, NPC20_HUMANS);

  // Curated women placed at the motel/hotel lots, Coral Club lot, liquor
  // store lot and bus stops. The secretary also remains in the general crowd
  // pool above; the separate vip id lets VIP slots place her at a fair share
  // without crowd duplicates suppressing her there.
  const VIP_WOMEN = [
    { id: 'dl:parkour_girl', source: 'dl', key: 'parkour_girl', modelRole: 'vip_woman' },
    { id: 'dl:sexy_dress_woman', source: 'dl', key: 'sexy_dress_woman', modelRole: 'vip_woman' },
    { id: 'dl:sexy_woman_in_stockings', source: 'dl', key: 'sexy_woman_in_stockings', modelRole: 'vip_woman' },
    { id: 'vip:psx_woman_secretary', source: 'ma', entryId: 'psx_woman_secretary', modelRole: 'vip_woman' },
    { id: 'vip:npc20_14', source: 'ma', entryId: 'npc20_14', modelRole: 'vip_woman' }
  ];

  const DOGS = [
    { id: 'psx_dog_shepherd', source: 'ma', entryId: 'psx_dog_shepherd', modelRole: 'dog' },
    { id: 'psx_dog_black', source: 'ma', entryId: 'psx_dog_black', modelRole: 'dog' },
    { id: 'itch_farm_pug', source: 'ma', entryId: 'itch_farm_pug', modelRole: 'farm_animal', small: true }
  ];

  const ANIMALS = {
    rabbit: { id: 'psx_rabbit', source: 'ma', entryId: 'psx_rabbit', modelRole: 'rabbit' },
    fox: { id: 'psx_fox', source: 'ma', entryId: 'psx_fox', modelRole: 'fox' },
    gull: { id: 'psx_gull', source: 'ma', entryId: 'psx_gull', modelRole: 'gull' },
    duck: { id: 'psx_duck', source: 'ma', entryId: 'psx_duck', modelRole: 'duck' },
    alligator: { id: 'psx_alligator', source: 'ma', entryId: 'psx_alligator', modelRole: 'alligator' },
    farm_animal: { id: 'itch_farm_cow', source: 'ma', entryId: 'itch_farm_cow', modelRole: 'farm_animal' }
  };

  // Roles that may use an optional child model if one is added; gang members
  // and escorts stay adult.
  const CHILD_FRIENDLY_ROLES = {
    walk: true, idle: true, patron: true, fish: true,
    boardwalk: true, pierwalk: true, pierfish: true
  };

  const state = {
    placements: [],
    usage: Object.create(null),
    seq: 0,
    staticRigs: []
  };

  function hashString(str) {
    let h = 2166136261 >>> 0;
    const s = String(str == null ? '' : str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function hashUnit(str) {
    return hashString(str) / 4294967296;
  }

  function dlAvailable(key) {
    const data = CC.DownloadedAssets || {};
    return !!((data.villagers && data.villagers[key]) ||
      (data.characters && data.characters[key]) ||
      (data.creatures && data.creatures[key]));
  }

  function maAvailable(id) {
    const MA = CC.ModelAdapter;
    return !!(MA && MA.templates && MA.templates[id]);
  }

  function available(desc) {
    if (!desc) return false;
    if (desc.source === 'dl') return dlAvailable(desc.key);
    return maAvailable(desc.entryId || desc.id);
  }

  function register(id, x, z, pool) {
    state.seq++;
    const rec = {
      id: id, pool: pool || '',
      x: (x != null && isFinite(x)) ? x : null,
      z: (z != null && isFinite(z)) ? z : null,
      seq: state.seq
    };
    state.placements.push(rec);
    state.usage[id] = (state.usage[id] || 0) + 1;
    return rec;
  }

  function localCount(id, x, z, radius) {
    if (x == null || z == null || !isFinite(x) || !isFinite(z)) return 0;
    const r2 = radius * radius;
    let count = 0;
    const list = state.placements;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.id !== id || p.x == null || p.z == null) continue;
      const dx = p.x - x, dz = p.z - z;
      if (dx * dx + dz * dz < r2) count++;
    }
    return count;
  }

  function nearestSameDistance(id, x, z) {
    if (x == null || z == null || !isFinite(x) || !isFinite(z)) return 1e9;
    let best = Infinity;
    const list = state.placements;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.id !== id || p.x == null || p.z == null) continue;
      const dx = p.x - x, dz = p.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < best) best = d2;
    }
    return best === Infinity ? 1e9 : Math.sqrt(best);
  }

  function pickFrom(catalog, pool, x, z, opts) {
    opts = opts || {};
    const list = catalog.filter(available);
    if (!list.length) return null;
    let candidates = list;
    if (opts.adultOnly) {
      candidates = list.filter(function (d) { return !d.child; });
      if (!candidates.length) candidates = list;
    }
    if (opts.exclude) {
      const filtered = candidates.filter(function (d) { return !opts.exclude[d.id]; });
      if (filtered.length) candidates = filtered;
    }
    const radius = opts.radius != null ? opts.radius : 14;
    const hasPos = x != null && z != null && isFinite(x) && isFinite(z);
    const strict = hasPos
      ? candidates.filter(function (d) { return localCount(d.id, x, z, radius) === 0; })
      : candidates;
    const forced = strict.length === 0;
    const poolUsed = forced ? candidates : strict;
    // Prefer a model that also has the fewest copies in the wider area, then
    // globally least-used (so every model gets mixed in), then a stable hash.
    // If a very dense crowd exhausts every model inside `radius`, maximise the
    // nearest same-model distance so duplicates still end up far apart.
    const wide = radius * 1.75;
    let best = null, bestScore = Infinity;
    for (let i = 0; i < poolUsed.length; i++) {
      const d = poolUsed[i];
      const near = localCount(d.id, x, z, wide);
      const use = state.usage[d.id] || 0;
      const h = hashUnit(pool + '|' + state.seq + '|' + d.id + '|' +
        (x == null ? '' : Math.round(x * 10)) + '|' + (z == null ? '' : Math.round(z * 10)));
      const score = forced
        ? -Math.min(80, nearestSameDistance(d.id, x, z)) * 1000 + near * 20 + use * 4 + h * 2
        : near * 1000 + use * 4 + h * 2;
      if (score < bestScore) {
        bestScore = score;
        best = d;
      }
    }
    if (!best) return null;
    register(best.id, x, z, pool);
    return best;
  }

  function pickHuman(role, x, z, opts) {
    opts = Object.assign({}, opts || {});
    // Child model only in civilian social roles.
    opts.adultOnly = opts.adultOnly != null ? opts.adultOnly : !CHILD_FRIENDLY_ROLES[role];
    let catalog = HUMANS;
    let pool = 'human';
    if (opts.modelRole === 'vip_woman') {
      catalog = VIP_WOMEN;
      pool = 'vip_woman';
    } else if (opts.modelRole === 'boardwalk_extra') {
      const boardwalk = HUMANS.filter(function (d) { return d.boardwalk === true; });
      if (boardwalk.length) catalog = boardwalk;
      pool = 'boardwalk_extra';
    } else if (opts.modelRole) {
      const byRole = HUMANS.filter(function (d) { return d.modelRole === opts.modelRole; });
      if (byRole.length) catalog = byRole;
    }
    return pickFrom(catalog, pool, x, z, opts);
  }

  function pickDog(x, z, opts) {
    opts = opts || {};
    const cfg = Object.assign({ radius: 11 }, opts);
    return pickFrom(DOGS, 'dog', x, z, cfg);
  }

  function pickAnimal(kind, x, z, opts) {
    const desc = ANIMALS[kind];
    if (!desc || !available(desc)) return null;
    register(desc.id, x, z, 'animal:' + kind);
    return desc;
  }

  function attachModelAdapterHuman(group, desc, opts) {
    opts = opts || {};
    const MA = CC.ModelAdapter;
    if (!MA || typeof MA.attachNormalizedModel !== 'function') return null;
    const handle = MA.attachNormalizedModel(group, 'npc', {
      modelId: desc.entryId,
      modelRole: opts.modelRole || undefined,
      role: opts.role || undefined,
      entity: opts.entity || null,
      bottomY: opts.bottomY != null ? opts.bottomY : 0,
      speed: opts.speed != null ? opts.speed : 0
    });
    return handle && handle.attached ? handle : null;
  }

  // Create a standalone downloaded-model human figure (rides, beach, pier,
  // bikers). Returns the wrapper group immediately; downloaded rigs attach
  // asynchronously and are advanced by NpcCasting.update(dt).
  function makeFigure(opts) {
    opts = opts || {};
    const group = new THREE.Group();
    if (opts.name) group.name = opts.name;
    group.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    if (opts.rotationY != null) group.rotation.y = opts.rotationY;
    if (opts.scale != null) group.scale.setScalar(opts.scale);

    let wx = opts.worldX, wz = opts.worldZ;
    if ((wx == null || wz == null) && opts.parent) {
      try {
        if (opts.parent.updateWorldMatrix) opts.parent.updateWorldMatrix(true, false);
        else if (opts.parent.updateMatrixWorld) opts.parent.updateMatrixWorld(true);
        const v = new THREE.Vector3(opts.x || 0, opts.y || 0, opts.z || 0)
          .applyMatrix4(opts.parent.matrixWorld);
        if (wx == null) wx = v.x;
        if (wz == null) wz = v.z;
      } catch (err) {}
    }
    const desc = opts.desc || pickHuman(opts.role || 'patron', wx, wz, {
      adultOnly: opts.adultOnly != null ? opts.adultOnly : true
    });
    if (!desc) return group;
    group.userData.publicModelId = desc.id;
    if (desc.source === 'ma') {
      const handle = attachModelAdapterHuman(group, desc, {
        role: opts.role || 'patron',
        modelRole: opts.modelRole,
        entity: { position: group.position },
        bottomY: opts.bottomY != null ? opts.bottomY : 0,
        speed: opts.speed != null ? opts.speed : 0
      });
      if (handle) group.userData.modelAdapter = handle;
    } else if (desc.source === 'dl') {
      const DL = CC.DownloadedCharacterLoader;
      if (DL && DL.build) {
        const existing = group.children.slice();
        const scale = (opts.figureScale != null ? opts.figureScale : (desc.scale || 1));
        Promise.resolve(DL.build(desc.key, {
          clip: opts.clip || 'Idle', moving: false, scale: scale
        })).then(function (rig) {
          if (!rig || !group) return;
          existing.forEach(function (child) { child.visible = false; });
          rig.group.traverse(function (o) {
            o.userData = o.userData || {};
            o.userData.dynamic = true;
          });
          group.add(rig.group);
          group.userData.downloadedRig = rig;
          state.staticRigs.push(rig);
          rig.setClip('Idle', true);
        }).catch(function (err) {
          if (CC.DownloadedCharacterLoader) {
            CC.DownloadedCharacterLoader.lastError = String((err && (err.stack || err)) || err);
          }
        });
      }
    }
    group.traverse(function (o) {
      o.userData = o.userData || {};
      o.userData.dynamic = true;
    });
    return group;
  }

  function update(dt) {
    const list = state.staticRigs;
    for (let i = 0; i < list.length; i++) {
      const rig = list[i];
      if (rig && typeof rig.update === 'function') rig.update(dt);
    }
  }

  CC.NpcCasting = {
    HUMANS: HUMANS,
    VIP_WOMEN: VIP_WOMEN,
    DOGS: DOGS,
    ANIMALS: ANIMALS,
    pickHuman: pickHuman,
    pickDog: pickDog,
    pickAnimal: pickAnimal,
    makeFigure: makeFigure,
    attachModelAdapterHuman: attachModelAdapterHuman,
    register: register,
    localCount: localCount,
    update: update,
    assignments: function () { return state.placements.slice(); },
    stats: function () {
      const out = {};
      for (let i = 0; i < state.placements.length; i++) {
        const p = state.placements[i];
        out[p.id] = (out[p.id] || 0) + 1;
      }
      return out;
    },
    reset: function () {
      state.placements.length = 0;
      state.usage = Object.create(null);
      state.seq = 0;
      state.staticRigs.length = 0;
    }
  };
})();
