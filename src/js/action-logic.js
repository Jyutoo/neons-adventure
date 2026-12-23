(function (root) {
  function createLogic(DATA) {
    const MULTIPLIER_KEYS = [
      'attackDamageMul', 'heavyDamageMul', 'heavyKnockbackMul',
      'fireDamageMul', 'fireCooldownMul', 'moveSpeedMul', 'diveDamageMul', 'diveRangeMul',
      'dashCooldownMul', 'thirdHitRangeMul', 'thirdHitDamageMul',
      'shieldBreakMul', 'bossDamageMul'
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

    const ENDLESS_MILESTONES = [
      { wave: 10, name: '庭院常客' },
      { wave: 20, name: '四季行者' },
      { wave: 30, name: '无尽好手' },
      { wave: 40, name: '雪夜传说' },
      { wave: 50, name: '百战奶娃' }
    ];

    // 无尽里程碑只展示称号，不产出奶币、不改变进度规则。
    function endlessMilestone(wave) {
      const reached = Math.floor(Number(wave) || 0);
      for (let i = ENDLESS_MILESTONES.length - 1; i >= 0; i--) {
        if (reached >= ENDLESS_MILESTONES[i].wave) return ENDLESS_MILESTONES[i];
      }
      return null;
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
      const chapter = L.chapters[Math.floor(step / 3)];
      const guardian = isFirst ? DATA.boss : DATA.guardians[chapter.season];
      return {
        index,
        encounter,
        chapter,
        guardian: {
          ...guardian,
          image: guardian.art ? 'assets/guardians/' + guardian.art + '.webp' : DATA.boss.image,
          tip: index === 12 ? '半血后四季连招，躲开红区清除积寒、震碎冰甲。' : guardian.tip || '跳过降维子弹，留意冲锋路线。'
        },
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
          : Math.round(DATA.boss.hp * (1 + P.bossHpPerLevel * step)
              * (index === L.maxLevel ? (DATA.boss.finalHpMul || 1) : 1))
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
      if (apply.shieldAdd) next.shieldBonus = (next.shieldBonus || 0) + apply.shieldAdd;
      if (apply.critChance) next.critChance = (next.critChance || 0) + apply.critChance;
      if (apply.resonanceVuln) next.resonanceVuln = (next.resonanceVuln || 0) + apply.resonanceVuln;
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

    function trialAccess(unlocked, cleared) {
      const levels = DATA.trial.levels;
      return {
        practice: levels.filter(level => level <= unlocked || cleared.includes(level)),
        rush: levels.every(level => cleared.includes(level))
      };
    }

    function trialFight(level) {
      const flow = levelConfig(level);
      return { ...flow, screens: [{ boss: true }], worldWidth: DATA.level.screenWidth,
        pacing: { ...flow.pacing, batchDelay: DATA.trial.entryDelay } };
    }

    function trialTime(ms) {
      const two = n => String(n).padStart(2, '0');
      return Math.floor(ms / 60000) + ':' + two(Math.floor(ms / 1000) % 60) + '.' + two(Math.floor(ms / 10) % 100);
    }

    function chapterFeature(flow, index) {
      if (flow.screens[index].boss) return null;
      const { season, feature } = flow.chapter;
      return {
        ...feature, season, used: false,
        x: index * DATA.level.screenWidth + (index % 2 === 0 ? 810 : 640),
        y: DATA.arena.groundY
      };
    }

    function featureContact(f, player, trigger, boxes) {
      if (!f || f.used || f.trigger !== trigger) return false;
      if (trigger === 'fire') {
        const lantern = { x: f.x - 30, y: f.y - 110, w: 60, h: 75 };
        return boxes.some(box => box && rectsOverlap(box, lantern));
      }
      return Math.abs(f.x - player.x) <= f.radius && (player.onGround ||
        (trigger === 'dash' && verticalOverlap(player.y, 128, f.y, 100)));
    }

    // Lock the footprint at cast start. Rendering and impact read the same zones.
    function signaturePlan(level, phase2, turn, targetX, bounds) {
      const guardian = DATA.guardians[DATA.level.chapters[Math.floor((level - 1) / 3)].season];
      const kind = level === 12 && phase2
        ? DATA.boss.echoes[turn % DATA.boss.echoes.length] : guardian.signature;
      const skill = DATA.signatures[kind];
      const { min, max } = bounds;
      const zones = [];
      const hard = phase2 || level % 3 === 0;
      const radius = skill.radius;
      const mark = x => zones.push({ left: x - radius, right: x + radius, x });
      let count = 1;
      if (kind === 'maple') {
        const width = phase2 ? 92 : radius;
        const x = targetX + (targetX < (min + max) / 2 ? 198 : -198);
        zones.push({ left: min, right: x - width }, { left: x - width, right: x + width, safe: true },
          { left: x + width, right: max });
      } else if (kind === 'tide') {
        count = hard ? (phase2 && level === 6 ? 3 : 2) : 1;
      } else {
        mark(targetX);
        if (kind === 'ice' || (kind === 'berry' && phase2)) {
          const spacing = kind === 'berry' ? 360 : (hard ? 305 : 365);
          for (const dir of [-1, 1]) {
            const x = targetX + dir * spacing;
            if (x >= min && x <= max) mark(x);
          }
        }
      }
      return {
        ...skill, kind, zones, count,
        damage: Math.round(skill.damage * (level === 12 ? 1.25 : 1)),
        windup: skill.windup - (phase2 ? .1 : 0)
      };
    }

    function signatureHits(plan, x, y) {
      return plan.zones.some(z => !z.safe && x >= z.left && x <= z.right)
        && verticalOverlap(y, 128, DATA.arena.groundY, plan.height);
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

    return { getUpgradeMultiplier, modeBUpgrades, trialAccess, trialFight, trialTime, endlessMilestone, chapterFeature, featureContact, signaturePlan, signatureHits, bossWarning, victoryStars, xpToNext, waveConfig, levelConfig, applyUpgrade, synergyFor, rollUpgrades, scaleEnemy, rectsOverlap, verticalOverlap, clampCamera };
  }

  if (typeof module === 'object' && module.exports) module.exports = createLogic(require('./action-data.js'));
  else root.ActionLogic = createLogic(root.ACTION_DATA);
})(typeof window !== 'undefined' ? window : globalThis);
