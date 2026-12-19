(function (root) {
  function createLogic(DATA) {
    const MULTIPLIER_KEYS = [
      'attackDamageMul', 'heavyDamageMul', 'heavyKnockbackMul',
      'fireDamageMul', 'fireCooldownMul', 'moveSpeedMul', 'diveDamageMul', 'diveRangeMul',
      'dashCooldownMul', 'thirdHitRangeMul', 'thirdHitDamageMul'
    ];

    function getUpgradeMultiplier(totalLevels, percentPerLevel) {
      return 1 + (totalLevels * percentPerLevel / 100);
    }

    function modeBUpgrades(upgrades = {}) {
      return {
        autoHealPerSec: (upgrades.egg || 0) * 1,
        skillCooldownMul: 1 - Math.min(0.7,
          ((upgrades.rat || 0) + (upgrades.rabbit || 0) + (upgrades.rooster || 0)) * 0.1
        ),
        attackDamageMul: getUpgradeMultiplier(
          (upgrades.ox || 0) + (upgrades.tiger || 0) + (upgrades.monkey || 0), 15
        ),
        dotDamageMul: getUpgradeMultiplier(
          (upgrades.snake || 0) + (upgrades.dragon || 0), 20
        ),
        healOnKill: ((upgrades.horse || 0) + (upgrades.goat || 0)) * 2,
        shieldHp: ((upgrades.dog || 0) + (upgrades.pig || 0)) * 30
      };
    }

    function xpToNext(level) {
      const P = DATA.progression;
      return P.xpBase + P.xpStep * (level - 1);
    }

    function waveConfig(wave, bossCount = 0) {
      const E = DATA.endless;
      return {
        count: Math.min(E.maxCount, E.baseCount + Math.floor(wave * E.countPerWave)),
        hpMul: 1 + E.scaling.hp * (wave - 1),
        dmgMul: 1 + E.scaling.dmg * (wave - 1),
        speedMul: Math.min(E.scaling.maxSpeedMul, 1 + E.scaling.speed * (wave - 1)),
        hasElite: wave % E.eliteEvery === 0,
        hasBoss: wave % E.bossEvery === 0,
        bossHp: Math.round(DATA.boss.hp * (1 + E.bossHpGrowth * bossCount))
      };
    }

    // Each of the twelve levels gets its own fight: more screens, bigger batches,
    // tougher zombies and a beefier zombie king.
    function growBatch(batch, extra) {
      const grown = batch.slice();
      for (let i = 0; i < extra; i++) grown.push(batch[i % batch.length]);
      return grown;
    }

    function levelConfig(level) {
      const L = DATA.level;
      const P = L.progression;
      const index = Math.max(1, Math.min(L.maxLevel, Math.floor(Number(level)) || 1));
      const step = index - 1;
      const extraScreens = Math.floor(step / P.extraScreenEvery);
      const extraEnemies = Math.floor(step / P.extraEnemyEvery);
      const isFirst = index === 1;
      const baseScreens = isFirst && Array.isArray(L.firstScreens) ? L.firstScreens : L.screens;
      const combat = baseScreens.map(screen => ({
        batches: screen.batches.map(batch => growBatch(batch, extraEnemies))
      }));
      for (let i = 0; i < extraScreens; i++) {
        const source = L.screens[i % L.screens.length];
        combat.push({ batches: source.batches.map(batch => growBatch(batch, extraEnemies)) });
      }
      if (index >= 3) combat[combat.length - 1].batches.push(['spitter', 'basic']);
      if (index >= 6) combat[combat.length - 1].batches.push(['brute', 'cone']);
      // Exchange the opening milk beans with existing enemies. Batch sizes,
      // spawn times, enemy counts and total XP stay identical.
      const encounter = L.encounters[step];
      const opening = combat[0].batches[0];
      const later = combat.slice(1).flatMap(screen => screen.batches);
      encounter.lead.forEach((type, slot) => {
        if (opening[slot] === type) return;
        const batch = later.find(group => group.includes(type));
        batch[batch.indexOf(type)] = opening[slot];
        opening[slot] = type;
      });
      const screens = combat.concat([{ boss: true }]);
      const pacing = isFirst && L.firstPacing
        ? { batchDelay: L.firstPacing.batchDelay, spawnInterval: L.firstPacing.spawnInterval }
        : { batchDelay: L.batchDelay, spawnInterval: L.spawnInterval };
      const firstMods = L.firstBossMods;
      const bossMods = isFirst && firstMods
        ? {
            summonThresholds: [...firstMods.summonThresholds],
            summonAdds: [...firstMods.summonAdds],
            shootDamage: firstMods.shootDamage
          }
        : {
            summonThresholds: [...DATA.boss.summon.thresholds],
            summonAdds: [...DATA.boss.summon.adds],
            shootDamage: DATA.boss.shoot.damage
          };
      return {
        index,
        encounter,
        chapter: L.chapters[Math.floor(step / 3)],
        screens,
        pacing,
        bossMods,
        worldWidth: screens.length * L.screenWidth,
        scaling: {
          hpMul: 1 + P.hpPerLevel * step,
          dmgMul: 1 + P.dmgPerLevel * step,
          speedMul: Math.min(P.maxSpeedMul, 1 + P.speedPerLevel * step)
        },
        bossHp: isFirst && L.firstBossHp != null
          ? L.firstBossHp
          : Math.round(DATA.boss.hp * (1 + P.bossHpPerLevel * step))
      };
    }

    function applyUpgrade(stats, upgrade) {
      const next = { ...stats };
      const apply = upgrade.apply || {};
      for (const key of MULTIPLIER_KEYS) {
        if (apply[key]) next[key] *= apply[key];
      }
      if (apply.maxHpAdd) next.maxHp += apply.maxHpAdd;
      if (apply.lifestealAdd) next.lifesteal += apply.lifestealAdd;
      if (apply.dashIframesBonus) next.dashIframesBonus += apply.dashIframesBonus;
      if (apply.doubleJump) next.doubleJump = true;
      return next;
    }

    function synergyFor(id, owned) {
      return DATA.synergies.find(link => link.pair.includes(id) &&
        link.pair.every(key => key === id || owned.includes(key)));
    }

    function rollUpgrades(pool, ownedIds, count = DATA.progression.upgradeCount, rng = Math.random) {
      const bag = pool.filter(upgrade => !(upgrade.unique && ownedIds.includes(upgrade.id)));
      const picked = [];
      while (picked.length < count && bag.length) {
        const index = Math.floor(rng() * bag.length);
        picked.push(bag.splice(index, 1)[0].id);
      }
      return picked.length ? picked : ['recover'];
    }

    function scaleEnemy(base, cfg) {
      return {
        ...base,
        hp: Math.round(base.hp * cfg.hpMul),
        damage: base.damage * cfg.dmgMul,
        speed: base.speed * cfg.speedMul
      };
    }

    function rectsOverlap(a, b) {
      return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    }

    // Foot-based Y: a body spans [footY - height, footY].
    function verticalOverlap(aFootY, aHeight, bFootY, bHeight) {
      return aFootY > bFootY - bHeight && aFootY - aHeight < bFootY;
    }

    function clampCamera(targetX, worldWidth, viewWidth) {
      return Math.max(0, Math.min(targetX, worldWidth - viewWidth));
    }

    function victoryStars({ combo, player, stats }) {
      const chain = combo.max >= DATA.level.starGoals.combo;
      const healthy = player.hp >= stats.maxHp * DATA.level.starGoals.healthRatio;
      return { chain, healthy, stars: 1 + Number(chain) + Number(healthy) };
    }

    // Mark the path of the boss centre, not a second damage hitbox.
    function bossWarning(boss, bounds) {
      if (!boss.action || boss.hp <= 0 || boss.actionResolved || boss.actionTimer >= boss.windup) return null;
      const warning = { action: boss.action, ratio: boss.actionTimer / boss.windup };
      if (boss.action === 'charge') {
        const { speed, duration } = DATA.boss.charge;
        const end = Math.max(bounds.min, Math.min(bounds.max, boss.x + boss.facing * speed * duration));
        warning.left = Math.min(end, boss.x);
        warning.width = Math.abs(end - boss.x);
      } else if (boss.action === 'slam') {
        warning.left = boss.targetX - 60;
        warning.width = 120;
      }
      return warning;
    }

    return { getUpgradeMultiplier, modeBUpgrades, bossWarning, victoryStars, xpToNext, waveConfig, levelConfig, applyUpgrade, synergyFor, rollUpgrades, scaleEnemy, rectsOverlap, verticalOverlap, clampCamera };
  }

  if (typeof module === 'object' && module.exports) module.exports = createLogic(require('./action-data.js'));
  else root.ActionLogic = createLogic(root.ACTION_DATA);
})(typeof window !== 'undefined' ? window : globalThis);
