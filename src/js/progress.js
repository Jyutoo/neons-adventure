/* progress.js — the single owner of the persistent save.

   Every page (tower defence, action mode, level select, upgrade shop, main
   menu) must read and write progress through this module. A partial save is
   always completed from the defaults and, when present, the legacy v1/v2
   saves, so no page can silently zero out another page's fields.

   Persisted currencies: only `milkCoin` (奶币), earned from level clears and
   spent on upgrades. Mode A's in-run 奶黄 is not persisted here. */

(function (root) {
  'use strict';

  const SAVE_KEY = 'nailong-vs-zombies-progress-v3';
  const V2_SAVE_KEY = 'nailong-vs-zombies-progress-v2';
  const V1_SAVE_KEY = 'nailong-vs-zombies-progress-v1';
  const MAX_LEVEL = 12;
  const MAX_UPGRADE_LEVEL = 7;
  const STARTING_UNITS = ['egg', 'snake', 'ox', 'monkey'];
  const ALL_UNITS = [
    'egg', 'rat', 'snake', 'dragon', 'rabbit', 'tiger', 'ox', 'monkey',
    'goat', 'rooster', 'pig', 'horse', 'dog'
  ];
  const CHARACTER_UNLOCK_LEVELS = {
    rat: 2, rabbit: 3, dog: 4, tiger: 5,
    goat: 6, rooster: 7, pig: 8, horse: 9, dragon: 10
  };
  const FIELDS = ['milkCoin', 'highestCleared', 'actionHighestCleared',
    'actionCleared', 'endlessBest', 'selectedLevel', 'actionSelectedLevel',
    'unlocked', 'upgrades', 'stars', 'rushBestMs'];

  function intOf(value, fallback) {
    const num = Math.floor(Number(value));
    return Number.isFinite(num) ? num : fallback;
  }

  function has(object, key) {
    return object && typeof object === 'object' &&
      Object.prototype.hasOwnProperty.call(object, key);
  }

  function defaultUpgrades() {
    const upgrades = {};
    ALL_UNITS.forEach(key => { upgrades[key] = 0; });
    return upgrades;
  }

  function defaultProgress() {
    return {
      milkCoin: 0,
      highestCleared: 0,
      actionHighestCleared: 0,
      actionCleared: [],
      endlessBest: { wave: 0, kills: 0, date: null },
      selectedLevel: 1,
      actionSelectedLevel: 1,
      unlocked: [...STARTING_UNITS],
      upgrades: defaultUpgrades(), stars: { tower: {}, action: {} }, rushBestMs: 0
    };
  }

  // 模式B 已通关关卡集合：只记录真实通关的关卡，升序去重并限制在 1–12。
  // 旧存档没有该字段时，沿用旧语义把 1..actionHighestCleared 视为已通关。
  function normalizeActionCleared(raw, actionHighestCleared = 0) {
    if (raw !== undefined && raw !== null) {
      if (!Array.isArray(raw)) return [];
      const set = new Set();
      raw.forEach(value => {
        const level = intOf(value, 0);
        if (level >= 1 && level <= MAX_LEVEL) set.add(level);
      });
      return [...set].sort((a, b) => a - b);
    }
    const highest = Math.max(0, Math.min(MAX_LEVEL, intOf(actionHighestCleared, 0)));
    const list = [];
    for (let level = 1; level <= highest; level++) list.push(level);
    return list;
  }

  // `unlocked` is the authoritative owned list: keep migrated ownership and
  // fill every character whose level gate has been cleared, so isCharacterUnlocked
  // and UI counts never disagree.
  function normalizeUnlocked(rawUnlocked, highestCleared = 0) {
    const list = Array.isArray(rawUnlocked)
      ? rawUnlocked.filter(key => ALL_UNITS.includes(key))
      : [];
    STARTING_UNITS.forEach(key => { if (!list.includes(key)) list.push(key); });
    for (const [key, level] of Object.entries(CHARACTER_UNLOCK_LEVELS)) {
      if (highestCleared >= level && !list.includes(key)) list.push(key);
    }
    return [...new Set(list)];
  }

  function normalizeUpgrades(rawUpgrades) {
    const upgrades = defaultUpgrades();
    if (!rawUpgrades || typeof rawUpgrades !== 'object') return upgrades;
    for (const key of ALL_UNITS) {
      if (!has(rawUpgrades, key)) continue;
      upgrades[key] = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, intOf(rawUpgrades[key], 0)));
    }
    return upgrades;
  }

  function normalizeEndlessBest(rawBest) {
    if (!rawBest || typeof rawBest !== 'object') return { wave: 0, kills: 0, date: null };
    return {
      wave: Math.max(0, intOf(rawBest.wave, 0)),
      kills: Math.max(0, intOf(rawBest.kills, 0)),
      date: rawBest.date || null
    };
  }

  function normalizeStars(raw, highestCleared, actionCleared) {
    const stars = { tower: {}, action: {} };
    const score = value => Math.max(1, Math.min(3, intOf(value, 1)));
    for (let level = 1; level <= highestCleared; level++) {
      stars.tower[level] = score(raw?.tower?.[level]);
    }
    for (const level of actionCleared) stars.action[level] = score(raw?.action?.[level]);
    return stars;
  }

  // Turns any object into a complete, in-range save.
  function normalize(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const highestCleared = Math.max(0, Math.min(MAX_LEVEL, intOf(source.highestCleared, 0)));
    const actionHighestCleared = Math.max(0, Math.min(MAX_LEVEL, intOf(source.actionHighestCleared, 0)));
    const endlessBest = normalizeEndlessBest(source.endlessBest);
    const actionCleared = normalizeActionCleared(source.actionCleared, actionHighestCleared);
    return {
      milkCoin: Math.max(0, intOf(source.milkCoin, 0)),
      highestCleared,
      actionHighestCleared,
      actionCleared,
      endlessBest,
      selectedLevel: Math.max(1, Math.min(MAX_LEVEL, Math.min(highestCleared + 1,
        intOf(source.selectedLevel, 1)))),
      actionSelectedLevel: Math.max(1, Math.min(actionLevelsUnlocked(endlessBest.wave, actionCleared),
        intOf(source.actionSelectedLevel, 1))),
      unlocked: normalizeUnlocked(source.unlocked, highestCleared),
      upgrades: normalizeUpgrades(source.upgrades),
      stars: normalizeStars(source.stars, highestCleared, actionCleared),
      rushBestMs: Number.isSafeInteger(source.rushBestMs) ? Math.max(0, source.rushBestMs) : 0
    };
  }

  function migrateV1(v1Data) {
    const source = v1Data && typeof v1Data === 'object' ? v1Data : {};
    const highestCleared = Math.max(0, Math.min(MAX_LEVEL, intOf(source.highestCleared, 0)));
    return {
      milkCoin: Math.max(0, intOf(source.coins, 0)),
      highestCleared,
      actionHighestCleared: 0,
      actionCleared: [],
      endlessBest: { wave: 0, kills: 0, date: null },
      selectedLevel: Math.max(1, Math.min(MAX_LEVEL, Math.min(highestCleared + 1,
        intOf(source.selectedLevel, 1)))),
      actionSelectedLevel: 1,
      unlocked: normalizeUnlocked(source.unlocked, highestCleared),
      upgrades: defaultUpgrades(),
      stars: normalizeStars(null, highestCleared, []),
      rushBestMs: 0
    };
  }

  // v2 的全局钱包字段是 custard；拆分后全额转为奶币，其他记录原样保留。
  // 旧 v2 没有 actionCleared，normalize() 会按 actionHighestCleared 补全 1..最高关。
  function migrateV2(v2Data) {
    const source = v2Data && typeof v2Data === 'object' ? v2Data : {};
    return normalize({
      milkCoin: source.custard,
      highestCleared: source.highestCleared,
      actionHighestCleared: source.actionHighestCleared,
      endlessBest: source.endlessBest,
      selectedLevel: source.selectedLevel,
      unlocked: source.unlocked,
      upgrades: source.upgrades
    });
  }

  // Layered so a save written by one page cannot erase fields owned by another:
  // defaults, then the legacy v1 save, then only fields v2 actually carries,
  // then only fields v3 actually carries.
  function mergeProgress(rawV1, rawV2, rawV3) {
    let merged = defaultProgress();
    let carriedCleared = false;
    if (rawV1 && typeof rawV1 === 'object') merged = migrateV1(rawV1);
    if (rawV2 && typeof rawV2 === 'object') {
      const cleanedV2 = migrateV2(rawV2);
      if (has(rawV2, 'actionCleared')) carriedCleared = true;
      for (const field of FIELDS) {
        const legacyField = field === 'milkCoin' ? 'custard' : field;
        if (has(rawV2, legacyField)) merged[field] = cleanedV2[field];
      }
    }
    if (rawV3 && typeof rawV3 === 'object') {
      const cleanedV3 = normalize(rawV3);
      if (has(rawV3, 'actionCleared')) carriedCleared = true;
      for (const field of FIELDS) {
        if (has(rawV3, field)) merged[field] = cleanedV3[field];
      }
    }
    if (!carriedCleared) {
      merged.actionCleared = normalizeActionCleared(undefined, merged.actionHighestCleared);
    }
    merged.stars = normalizeStars(rawV3?.stars, merged.highestCleared, merged.actionCleared);
    return merged;
  }

  function readRaw(storage, key) {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  }

  function parseJson(raw) {
    if (raw === null || raw === undefined) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function readJson(storage, key) {
    return parseJson(readRaw(storage, key));
  }

  function hasKey(storage, key) {
    try {
      return storage.getItem(key) !== null;
    } catch {
      return false;
    }
  }

  // 返回是否真正写入成功，供迁移逻辑决定能否安全删除旧键。
  function save(progress, storage) {
    try {
      (storage || localStorage).setItem(SAVE_KEY, JSON.stringify(progress));
      return true;
    } catch {
      return false;
    }
  }

  function load(storage) {
    const store = storage || localStorage;
    const rawV1 = readJson(store, V1_SAVE_KEY);
    const rawV2 = readJson(store, V2_SAVE_KEY);
    const rawV3Text = readRaw(store, SAVE_KEY);
    const rawV3 = parseJson(rawV3Text);
    const progress = normalize(mergeProgress(rawV1, rawV2, rawV3));
    const serialized = JSON.stringify(progress);
    const validV3 = Boolean(rawV3 && typeof rawV3 === 'object');
    const upToDate = validV3 && rawV3Text === serialized;
    // 普通读取不产生写入；仅在首次建档、旧档迁移或 v3 需要规范化补全时才落盘，
    // 且旧键只在 v3 写入成功（或已与合并结果一致）后才删除，避免落盘失败时丢失数据。
    if (!upToDate && !save(progress, store)) return progress;
    try {
      if (hasKey(store, V1_SAVE_KEY)) store.removeItem(V1_SAVE_KEY);
      if (hasKey(store, V2_SAVE_KEY)) store.removeItem(V2_SAVE_KEY);
    } catch {}
    return progress;
  }

  // Return null on failure so callers never present an uncommitted balance.
  function update(mutator, storage) {
    const store = storage || localStorage;
    const progress = load(store);
    mutator(progress);
    const normalized = normalize(progress);
    return save(normalized, store) ? normalized : null;
  }

  const BACKUP_LIMIT = 64 * 1024;

  function exportBackup(storage) {
    return JSON.stringify({ game: SAVE_KEY, version: 1, progress: load(storage) });
  }

  function parseBackup(text) {
    if (typeof text !== 'string' || text.length > BACKUP_LIMIT) return null;
    const file = parseJson(text);
    if (file?.game !== SAVE_KEY || file.version !== 1 || !file.progress) return null;
    const raw = file.progress;
    const date = raw.endlessBest?.date;
    if (date !== null && typeof date !== 'string') return null;
    // Backups exported before the arena have no time record.
    if (!has(raw, 'rushBestMs')) raw.rushBestMs = 0;
    // Accept only complete snapshots in the canonical format produced above.
    // Never silently turn a partial, damaged or newer backup into defaults.
    try {
      const progress = normalize(raw);
      return JSON.stringify(progress) === JSON.stringify(raw) ? progress : null;
    } catch {
      return null;
    }
  }

  // Explicit replacement, never a balance merge. Re-check the preview before writing.
  function restoreBackup(text, expected, storage) {
    const progress = parseBackup(text);
    if (!progress) return 'invalid';
    if (JSON.stringify(load(storage)) !== JSON.stringify(expected)) return 'changed';
    return save(progress, storage) ? 'ok' : 'storage';
  }

  // Mode B level track: endless waves open a level every 3 waves, and clearing a
  // level in order opens the next one (both routes apply, whichever is further).
  function actionLevelsUnlocked(endlessWave, cleared) {
    const waveUnlocked = Math.floor(Math.max(0, intOf(endlessWave, 0)) / 3) + 1;
    let streak = 0;
    if (Array.isArray(cleared)) {
      const clearedSet = new Set();
      cleared.forEach(value => {
        const level = intOf(value, 0);
        if (level >= 1 && level <= MAX_LEVEL) clearedSet.add(level);
      });
      while (streak < MAX_LEVEL && clearedSet.has(streak + 1)) streak += 1;
    }
    return Math.min(MAX_LEVEL, Math.max(waveUnlocked, streak + 1));
  }

  // Owning a character and reaching its level gate are both sufficient, so a
  // character bought in the old save stays usable and upgradeable.
  function isCharacterUnlocked(key, progress) {
    if (STARTING_UNITS.includes(key)) return true;
    if (progress.unlocked && progress.unlocked.includes(key)) return true;
    const requiredLevel = CHARACTER_UNLOCK_LEVELS[key];
    return Boolean(requiredLevel) && progress.highestCleared >= requiredLevel;
  }

  function upgradeLevel(progress, key) {
    return (progress.upgrades && progress.upgrades[key]) || 0;
  }

  const api = {
    SAVE_KEY,
    BACKUP_LIMIT,
    exportBackup,
    parseBackup,
    restoreBackup,
    V2_SAVE_KEY,
    V1_SAVE_KEY,
    MAX_LEVEL,
    MAX_UPGRADE_LEVEL,
    STARTING_UNITS,
    ALL_UNITS,
    CHARACTER_UNLOCK_LEVELS,
    defaultProgress,
    normalize,
    normalizeActionCleared,
    migrateV1,
    migrateV2,
    mergeProgress,
    load,
    save,
    update,
    actionLevelsUnlocked,
    isCharacterUnlocked,
    upgradeLevel
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ProgressStore = api;
})(typeof window !== 'undefined' ? window : globalThis);
