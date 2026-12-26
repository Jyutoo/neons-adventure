(function (root) {
  const ACTION_DATA = {
    arena: { width: 1280, height: 720, groundY: 560, minX: 60, maxX: 1220, endlessStartX: 240 },
    progression: { xpBase: 30, xpStep: 20, upgradeCount: 3 },
    level: {
      starGoals: { combo: 8, healthRatio: 0.6 },
      maxLevel: 12,
      chapters: [
        { name: '草莓牧场', image: 'assets/chapters/meadow.webp', season: 'spring',
          feature: { trigger: 'walk', label: '拾莓回血', hint: '受伤后靠近草莓，回复 24 生命。', heal: 24, radius: 62 } },
        { name: '水车茶坊', image: 'assets/chapters/canal.webp', season: 'summer',
          feature: { trigger: 'jump', label: '踏荷起跳', hint: '站在荷花上跳起，清除飞弹并震伤周围敌人。', range: 390, damage: 88, radius: 98 } },
        { name: '红枫廊桥', image: 'assets/chapters/maple.webp', season: 'autumn',
          feature: { trigger: 'dash', label: '冲刺穿叶', hint: '冲过枫叶，横扫前方并立即恢复冲刺。', range: 510, damage: 160, radius: 78 } },
        { name: '雪夜云宫', image: 'assets/chapters/moon.webp', season: 'winter',
          feature: { trigger: 'fire', label: '音波点灯', hint: '用音波击中灯笼，清弹并冻住场上敌人 2.6 秒。', seconds: 2.6 } }
      ],
      encounters: [
        { title: '牧场初遇', lead: ['basic', 'basic', 'basic'], tip: '奶豆会互相治疗，集中攻击一只。' },
        { title: '疾风穿田', lead: ['runner', 'runner', 'basic'], tip: '豆脚冲得快，试试用音波收尾。' },
        { title: '飞橘来袭', lead: ['spitter', 'basic', 'cone'], tip: '跳过噜噜的橘子，落地后贴身打。' },
        { title: '桥头铁壁', lead: ['bucket', 'basic', 'basic'], tip: '牛来会给同伴套盾，先破盾再追击。' },
        { title: '急流追兵', lead: ['cone', 'runner', 'runner'], tip: '引豆脚离开肥嘟嘟的加攻圈。' },
        { title: '茶坊怪客', lead: ['brute', 'basic', 'basic'], tip: '唐包身边会持续掉血，拉远用音波。' },
        { title: '廊桥伏击', lead: ['spitter', 'runner', 'runner'], tip: '先拉开快慢敌人的距离，再跳过飞橘。' },
        { title: '枫林狂客', lead: ['elite', 'basic', 'runner'], tip: '咕咕嘎嘎半血后会猛冲，留好冲刺。' },
        { title: '落日重围', lead: ['bucket', 'cone', 'spitter'], tip: '绕过牛来的护盾，先打远处的噜噜。' },
        { title: '雪关压境', lead: ['brute', 'runner', 'runner'], tip: '不要被豆脚减速困在唐包的光环里。' },
        { title: '灯下双影', lead: ['elite', 'spitter', 'basic'], tip: '两路投掷交错，跳起后再冲刺接近。' },
        { title: '云宫决战', lead: ['brute', 'bucket', 'cone'], tip: '先分开护盾和光环，给自己留条退路。' }
      ],
      screenWidth: 1280,
      startX: 200,
      edgeMargin: 70,
      spawnOffset: 40,
      spawnSpacing: 50,
      rightMargin: 80,
      batchDelay: 1.2,
      spawnInterval: 0.6,
      // 第 1 关专用轻量模板：2 屏 15 只杂兵、1 只精英，牛来只在最后一屏出现 1 只；
      // 第 2 关起使用下面的完整三屏模板。
      firstScreens: [
        { batches: [['basic', 'basic', 'basic'], ['basic', 'cone', 'cone']] },
        { batches: [['cone', 'cone', 'runner', 'runner'], ['basic', 'basic', 'elite'], ['bucket', 'cone']] }
      ],
      firstPacing: { batchDelay: 2, spawnInterval: 0.9 },
      firstBossHp: 900,
      firstBossMods: { summonThresholds: [0.5], summonAdds: ['basic', 'basic'], shootDamage: 10 },
      clearHealRatio: 0.2,
      // Combat screens for levels 2+. levelConfig() grows them and appends the
      // boss screen, so each level fights differently.
      screens: [
        { batches: [['basic', 'basic', 'basic'], ['basic', 'cone', 'cone']] },
        { batches: [['cone', 'cone', 'runner', 'runner'], ['basic', 'bucket'], ['elite', 'basic', 'basic']] },
        { batches: [['cone', 'cone', 'bucket', 'bucket'], ['runner', 'runner', 'basic', 'basic'], ['elite', 'cone', 'cone']] }
      ],
      progression: {
        hpPerLevel: 0.08,
        dmgPerLevel: 0.05,
        speedPerLevel: 0.02,
        maxSpeedMul: 1.35,
        bossHpPerLevel: 0.1,
        extraScreenEvery: 5,
        extraEnemyEvery: 3
      }
    },
    player: {
      maxHp: 120,
      speed: 300,
      jumpVelocity: -780,
      gravity: 2200,
      coyoteTime: 0.1,
      jumpBuffer: 0.12,
      hurtIframes: 0.7,
      dashSpeed: 700,
      dashDuration: 0.16,
      dashIframes: 0.25,
      dashCooldown: 2,
      comboWindow: 0.55,
      combo: [
        { damage: 14, windup: 0.08, recover: 0.16, range: 85, knockback: 40 },
        { damage: 14, windup: 0.08, recover: 0.16, range: 85, knockback: 40 },
        { damage: 24, windup: 0.12, recover: 0.24, range: 100, knockback: 110 }
      ],
      heavy: { damage: 32, range: 100, windup: 0.18, recover: 0.3, knockback: 150, cooldown: 0.9 },
      dive: { damage: 30, range: 90, knockback: 80 },
      fire: { damage: 45, range: 240, halfAngleDeg: 22, resonanceDps: 3, resonanceSeconds: 4, cooldown: 6, windup: 0.2 },
      // 纯视觉参数：驱动 action-pose.js 的关键帧姿态与根节点位移，不参与伤害/碰撞/冷却计算。
      // 出拳/踢腿/音波的命中帧仍由 combo[].windup、heavy.windup、fire.windup 决定。
      pose: {
        hurtTime: 0.28,
        idleSpeed: 2.4,
        idleFloat: 2.2,
        idleScale: 0.012,
        combatSpeed: 4.6,
        combatFloat: 1.6,
        combatCrouch: 0.97,
        combatLean: 4,
        combatSway: 1.8,
        combatRange: 300,
        runSpeed: 16,
        runStride: 120,
        runBounce: 2.2,
        runSquash: 0.022,
        runStretch: 0.008,
        runLeanAmp: 1.0,
        runSkidLean: 4,
        runEnterTime: 0.08,
        runExitTime: 0.12,
        runTurnTime: 0.1,
        runSpeedMin: 0.6,
        runSpeedMax: 1.3,
        leanRun: 3.5,
        landTime: 0.09,
        airJumpTime: 0.18,
        punchHold: 0.055,
        punchLunge: [3, 4, 5],
        punchLean: [3, 4, -2],
        punchSquash: [0.015, 0.02, 0.02],
        heavyHold: 0.09,
        heavyLunge: 13,
        heavyLean: 9,
        fireHold: 0.1,
        fireWindow: 0.35,
        hurtLean: -12,
        hurtRecoil: -5,
        diveLean: 4,
        dashLean: 4
      },
      baseStats: {
        maxHp: 120,
        speed: 300,
        attackDamageMul: 1,
        heavyDamageMul: 1,
        heavyKnockbackMul: 1,
        fireDamageMul: 1,
        fireCooldownMul: 1,
        skillCooldownMul: 1,
        moveSpeedMul: 1,
        lifesteal: 0,
        doubleJump: false,
        diveDamageMul: 1,
        diveRangeMul: 1,
        dashCooldownMul: 1,
        dashIframesBonus: 0,
        thirdHitRangeMul: 1,
        thirdHitDamageMul: 1,
        shieldBonus: 0,
        critChance: 0,
        critMul: 1.6,
        shieldBreakMul: 1,
        bossDamageMul: 1,
        resonanceVuln: 0
      }
    },
    enemies: {
      basic: { name: '奶豆', image: 'assets/enemies/naidou.png', hp: 60, speed: 62, damage: 8, range: 58, interval: 1.2, windup: 0.35, xp: 8, knockbackResist: 1, scale: 1, heal: { radius: 180, amount: 6, interval: 1.5 } },
      cone: { name: '肥嘟嘟', image: 'assets/enemies/feidudu.png', hp: 100, speed: 58, damage: 10, range: 62, interval: 1.3, windup: 0.4, xp: 12, knockbackResist: 0.9, scale: 1, aura: { radius: 220, attackMul: 1.25 } },
      bucket: { name: '牛来', image: 'assets/enemies/niulai.png', hp: 180, speed: 48, damage: 14, range: 66, interval: 1.5, windup: 0.5, xp: 18, knockbackResist: 0.55, scale: 1, shieldAura: { radius: 180, amount: 40, interval: 6, breakDelay: 2 } },
      runner: { name: '豆脚', image: 'assets/enemies/doujiao.png', hp: 45, speed: 105, damage: 6, range: 54, interval: 0.9, windup: 0.25, xp: 6, knockbackResist: 1.2, scale: 0.92 },
      brute: { name: '唐包', image: 'assets/enemies/tangbao.png', hp: 260, speed: 38, damage: 16, range: 78, interval: 1.8, windup: 0.6, xp: 26, knockbackResist: 0.35, scale: 1.45, aura: { radius: 160, damage: 4, interval: 0.5 } },
      spitter: { name: '噜噜', image: 'assets/enemies/lulu.png', hp: 72, speed: 52, damage: 10, range: 280, interval: 2.2, windup: 0.45, xp: 14, knockbackResist: 1, scale: 1, ranged: { range: 280, interval: 2.2, windup: 0.45, shotSpeed: 330 } },
      elite: { name: '咕咕嘎嘎', image: 'assets/enemies/gugugaga.png', hp: 340, speed: 52, damage: 18, range: 70, interval: 1.4, windup: 0.5, xp: 35, knockbackResist: 0.35, scale: 1.3, ranged: { range: 300, interval: 2.0, windup: 0.45, shotSpeed: 350, damageMul: 0.55 }, phase2At: 0.5, phase2SpeedMul: 1.55, phase2IntervalMul: 0.75 }
    },
    trial: {
      levels: [3, 6, 9, 12],
      startHp: 160, rest: 60, power: 1.2, entryDelay: 1,
      // Same kit for first attempts and fully upgraded saves.
      kit: { attackDamageMul: 2.4, dotDamageMul: 1.6, skillCooldownMul: .7,
        shieldHp: 30, autoHealPerSec: 0, healOnKill: 0 }
    },
    guardians: {
      spring: { name: '莓罐熊', art: 'bear', signature: 'berry', tip: '离开莓酱落点，等它收罐再打。' },
      summer: { name: '荷笠蛙', art: 'frog', signature: 'tide', tip: '水波逼近再跳，落地准备下一跳。' },
      autumn: { name: '枫扇狐', art: 'fox', signature: 'maple', tip: '扇风会扫过全场，躲进标有叶子的空隙。' },
      winter: { name: '奶康', signature: 'ice', tip: '冰柱锁定后走到缝隙里，别只靠跳跃。' }
    },
    signatures: {
      berry: { title: '莓酱飞罐', cue: '走出红圈', windup: 1.2, damage: 24, radius: 112, height: 96 },
      tide: { title: '叠浪掌', cue: '逐浪起跳', windup: 1.1, damage: 21, interval: 1.12, speed: 450 },
      maple: { title: '千叶扇', cue: '进入绿叶区', windup: 1.35, damage: 34, radius: 130, height: 560 },
      ice: { title: '落冰阵', cue: '避开冰柱', windup: 1.25, damage: 38, radius: 94, height: 560 }
    },
    boss: {
      name: '奶康',
      image: 'assets/enemies/naikang.png',
      hp: 1200,
      speed: 55,
      xp: 100,
      knockbackResist: 0.15,
      scale: 1.8,
      attackInterval: 2.2,
      // A breakable second bar, only in the winter campaign.
      frostWard: { 10: .32, 11: .5, 12: .85 },
      // 终章双线成型后首领存活时间偏短，只对第 12 关提高基础生命，不拉长前中期。
      finalHpMul: 1.2,
      wardBreak: .32,
      // Only marked attacks in the winter chapter. Hitstun and stray shots do not stack chill.
      chill: { 10: .15, 11: .35, 12: .25, cap: 2 },
      echoes: ['maple', 'berry', 'tide', 'ice'],
      guardMul: .38,
      counterMul: 1.35,
      counterDuration: 1.55,
      phase2At: 0.5,
      phase2SpeedMul: 1.2,
      phase2IntervalMul: 0.8,
      phase2WindupReduce: 0.1,
      charge: { windup: 0.7, speed: 700, duration: 0.5, damage: 26, knockback: 220, stunOnWall: 0.8 },
      slam: { windup: 0.8, damage: 20, waveSpeed: 260, jumpHeight: 170, recover: 1 },
      summon: { thresholds: [0.6, 0.3], windup: 0.8, adds: ['basic', 'basic', 'cone'] },
      shoot: { interval: 2.6, phase2Interval: 1.8, windup: 0.45, recover: 0.35, damage: 12, speed: 430 }
    },
    synergies: [
      { id: 'echo', name: '山谷回声', pair: ['breath', 'deepbreath'], desc: '背后同时发出一道 60% 伤害的音波', ratio: 0.6 },
      { id: 'guard', name: '奶泡护盾', pair: ['milk', 'vamp'], desc: '击杀溢出的治疗转为护盾，上限增加 30', shield: 30 },
      { id: 'finisher', name: '连冲带打', pair: ['power', 'combomaster'], desc: '第三拳命中时重击立即可用' },
      { id: 'landing', name: '踏云追击', pair: ['doublejump', 'airdive'], desc: '跳劈命中时冲刺立即可用' },
      { id: 'breeze', name: '顺风传声', pair: ['agility', 'dashmaster'], desc: '每次冲刺让音波冷却缩短 1 秒', seconds: 1 },
      { id: 'bulwark', name: '奶泡壁垒', pair: ['bubble', 'milk'], desc: '护盾上限额外 +40', shield: 40 },
      { id: 'executioner', name: '破阵合击', pair: ['pierce', 'bossbane'], desc: '破盾与首领增伤倍率额外 ×1.2', multiply: { shieldBreakMul: 1.2, bossDamageMul: 1.2 } },
      { id: 'echoing', name: '余音绕梁', pair: ['resonance', 'breath'], desc: '音波共振易伤持续时间 +1.5 秒', seconds: 1.5 }
    ],
    upgrades: [
      { id: 'power', name: '奶香重拳', short: '重拳', desc: '所有直接攻击伤害 +15%', apply: { attackDamageMul: 1.15 } },
      { id: 'ironhead', name: '铁头功', short: '铁头', desc: '重击伤害 +30%，击退 +25%', apply: { heavyDamageMul: 1.3, heavyKnockbackMul: 1.25 } },
      { id: 'breath', name: '音波强化', short: '音波', desc: '音波伤害 +30%', apply: { fireDamageMul: 1.3 } },
      { id: 'deepbreath', name: '深呼吸', short: '深呼', desc: '音波冷却 -20%', apply: { fireCooldownMul: 0.8 } },
      { id: 'agility', name: '灵活走位', short: '走位', desc: '移动速度 +10%', apply: { moveSpeedMul: 1.1 } },
      { id: 'milk', name: '奶量充足', short: '生命', desc: '最大生命 +20 并回满', apply: { maxHpAdd: 20 } },
      { id: 'vamp', name: '越战越勇', short: '吸血', desc: '每次击杀回复 2 生命', apply: { lifestealAdd: 2 } },
      { id: 'doublejump', name: '二段跳', short: '二段', desc: '解锁二段跳', unique: true, apply: { doubleJump: true } },
      { id: 'airdive', name: '空中霸主', short: '空霸', desc: '跳劈伤害 +40%，范围 +20%', apply: { diveDamageMul: 1.4, diveRangeMul: 1.2 } },
      { id: 'dashmaster', name: '冲刺大师', short: '冲刺', desc: '冲刺冷却 -25%，无敌 +0.1s', apply: { dashCooldownMul: 0.75, dashIframesBonus: 0.1 } },
      { id: 'combomaster', name: '连击大师', short: '连击', desc: '第三段范围 +30%，伤害 +15%', apply: { thirdHitRangeMul: 1.3, thirdHitDamageMul: 1.15 } },
      { id: 'bubble', name: '护体奶泡', short: '护盾', desc: '立即获得 35 点护盾（可叠加）', apply: { shieldAdd: 35 } },
      { id: 'crit', name: '会心一击', short: '暴击', desc: '直接攻击 20% 几率造成 160% 暴击', apply: { critChance: 0.2 } },
      { id: 'pierce', name: '破盾专精', short: '破盾', desc: '对有护盾的敌人伤害 +60%', apply: { shieldBreakMul: 1.6 } },
      { id: 'bossbane', name: '首领克星', short: '克星', desc: '对精英与首领伤害 +25%', apply: { bossDamageMul: 1.25 } },
      { id: 'resonance', name: '共振易伤', short: '共振', desc: '被音波共振的敌人受到的伤害 +15%', apply: { resonanceVuln: 0.15 } }
    ],
    endless: {
      baseCount: 3,
      countPerWave: 1.2,
      maxCount: 12,
      rest: 3,
      eliteEvery: 5,
      bossEvery: 10,
      healRatio: 0.15,
      bossHpGrowth: 0.3,
      // 无尽每波按权重抽敌人类型，并限制同波唐包数量，避免随机刷出超过两只导致光环叠加失控。
      spawnWeights: { basic: 5, cone: 3, bucket: 2, runner: 3, spitter: 2, brute: 1 },
      maxBrutePerWave: 2,
      scaling: { hp: 0.08, dmg: 0.05, speed: 0.02, maxSpeedMul: 1.4 }
    }
  };

  if (typeof module === 'object' && module.exports) module.exports = ACTION_DATA;
  else root.ACTION_DATA = ACTION_DATA;
})(typeof window !== 'undefined' ? window : globalThis);
