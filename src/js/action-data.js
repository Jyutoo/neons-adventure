(function (root) {
  const ACTION_DATA = {
    arena: { width: 1280, height: 720, groundY: 560, minX: 60, maxX: 1220, endlessStartX: 240 },
    progression: { xpBase: 30, xpStep: 20, upgradeCount: 3 },
    level: {
      maxLevel: 12,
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
        runStride: 144,
        runBounce: 5.2,
        runSquash: 0.055,
        runStretch: 0.02,
        runLeanAmp: 2.2,
        runSkidLean: 10,
        runEnterTime: 0.08,
        runExitTime: 0.12,
        runTurnTime: 0.1,
        runSpeedMin: 0.6,
        runSpeedMax: 1.3,
        leanRun: 9,
        punchHold: 0.055,
        punchLunge: [6, 7, 10],
        punchLean: [6, 8, 12],
        punchSquash: [0.03, 0.035, 0.05],
        heavyHold: 0.09,
        heavyLunge: 13,
        heavyLean: 9,
        fireHold: 0.1,
        fireWindow: 0.35,
        hurtLean: -12,
        hurtRecoil: -5,
        diveLean: 16,
        dashLean: 18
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
        thirdHitDamageMul: 1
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
    boss: {
      name: '奶康',
      image: 'assets/enemies/naikang.png',
      hp: 1200,
      speed: 55,
      xp: 100,
      knockbackResist: 0.15,
      scale: 1.8,
      attackInterval: 2.2,
      phase2At: 0.5,
      phase2SpeedMul: 1.2,
      phase2IntervalMul: 0.8,
      phase2WindupReduce: 0.1,
      charge: { windup: 0.7, speed: 700, duration: 0.5, damage: 26, knockback: 220, stunOnWall: 0.8 },
      slam: { windup: 0.8, damage: 20, waveSpeed: 260, jumpHeight: 170, recover: 1 },
      summon: { thresholds: [0.6, 0.3], windup: 0.8, adds: ['basic', 'basic', 'cone'] },
      shoot: { interval: 2.6, phase2Interval: 1.8, windup: 0.45, recover: 0.35, damage: 12, speed: 430 }
    },
    upgrades: [
      { id: 'power', name: '奶香重拳', desc: '所有直接攻击伤害 +20%', apply: { attackDamageMul: 1.2 } },
      { id: 'ironhead', name: '铁头功', desc: '重击伤害 +30%，击退 +25%', apply: { heavyDamageMul: 1.3, heavyKnockbackMul: 1.25 } },
      { id: 'breath', name: '音波强化', desc: '音波伤害 +30%', apply: { fireDamageMul: 1.3 } },
      { id: 'deepbreath', name: '深呼吸', desc: '音波冷却 -20%', apply: { fireCooldownMul: 0.8 } },
      { id: 'agility', name: '灵活走位', desc: '移动速度 +10%', apply: { moveSpeedMul: 1.1 } },
      { id: 'milk', name: '奶量充足', desc: '最大生命 +20 并回满', apply: { maxHpAdd: 20 } },
      { id: 'vamp', name: '越战越勇', desc: '每次击杀回复 2 生命', apply: { lifestealAdd: 2 } },
      { id: 'doublejump', name: '二段跳', desc: '解锁二段跳', unique: true, apply: { doubleJump: true } },
      { id: 'airdive', name: '空中霸主', desc: '跳劈伤害 +40%，范围 +20%', apply: { diveDamageMul: 1.4, diveRangeMul: 1.2 } },
      { id: 'dashmaster', name: '冲刺大师', desc: '冲刺冷却 -25%，无敌 +0.1s', apply: { dashCooldownMul: 0.75, dashIframesBonus: 0.1 } },
      { id: 'combomaster', name: '连击大师', desc: '第三段范围 +30%，伤害 +15%', apply: { thirdHitRangeMul: 1.3, thirdHitDamageMul: 1.15 } }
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
