/* tower-data.js — 模式A 角色与敌人配置（无 DOM，供 game.js 与测试共用）。 */
(function (root) {
  'use strict';
const TYPES = {
  egg: { name: '奶蛋', role: '奶黄生产', cost: 60, hp: 160, cooldown: 5, rate: 10, produce: 20, description: '每隔 10 秒生成 20 奶黄，需要更谨慎地规划阵容。' },
  rat: { name: '奶鼠', role: '远程投石', cost: 120, hp: 190, cooldown: 5, rate: 1.15, damage: 30, range: Infinity, projectile: 'rock', description: '向本行最近的敌人丢石头，稳定单体输出。' },
  snake: { name: '奶蛇', role: '毒液持续伤害', cardRole: '持续毒伤', cost: 90, hp: 160, cooldown: 7, rate: 1.7, damage: 16, range: Infinity, projectile: 'glob', description: '喷出毒液，命中后造成 4 秒持续毒伤。' },
  dragon: { name: '奶龙', role: '范围火焰', cost: 210, hp: 280, cooldown: 11, rate: 1.9, damage: 48, range: 330, projectile: 'fire', description: '喷出奶香火焰，对目标及附近敌人造成范围伤害，并让目标持续灼烧。' },
  rabbit: { name: '奶兔', role: '群体治疗', cost: 90, hp: 170, cooldown: 9, rate: 3, description: '每 3 秒治疗自身及周围八格的奶家人 24 点耐久。' },
  tiger: { name: '奶虎', role: '近战爆发', cost: 210, hp: 330, cooldown: 9, rate: .95, damage: 62, range: 100, description: '近距离猛击敌人，单次伤害高，但投入更高。' },
  ox: { name: '奶牛', role: '高耐久防线', cardRole: '肉盾防线', cost: 90, hp: 900, cooldown: 11, rate: 2.2, damage: 20, range: 90, description: '拥有 900 点耐久，能长时间挡住敌人并近身顶撞。' },
  monkey: { name: '奶猴', role: '双目标攻击', cardRole: '双发果核', cost: 150, hp: 200, cooldown: 8, rate: 1.4, damage: 24, range: Infinity, projectile: 'seed', description: '灵活投掷果核，本行有 2 个目标时同时各投 1 颗果核；本行只有 1 个目标时只投 1 颗。' },
  goat: { name: '奶羊', role: '击退控制', cost: 150, hp: 250, cooldown: 9, rate: 2.2, damage: 38, range: 135, description: '用头槌造成伤害并击退敌人，击退后敌人会获得短暂抗性。' },
  horse: { name: '奶马', role: '冲锋突击', cost: 180, hp: 250, cooldown: 10, rate: 3.4, damage: 65, range: 310, description: '向远处敌人发起冲锋，造成高伤害并将其撞退，击退后有抗性窗口。' },
  rooster: { name: '奶鸡', role: '攻速增益', cost: 90, hp: 180, cooldown: 10, rate: 0, description: '晨鸣助威，使本行其他奶家人的攻击速度提高 25%。' },
  pig: { name: '奶猪', role: '奶黄寻宝', cost: 110, hp: 320, cooldown: 9, rate: 10, produce: 30, description: '每 10 秒拱出 30 奶黄，耐久比奶蛋更高，回本更快。' },
  dog: { name: '奶狗', role: '减速守卫', cost: 120, hp: 260, cooldown: 8, rate: 4.5, damage: 30, range: 120, description: '吠叫使本行敌人减速；敌人靠近时撕咬并减速 3 秒。' }
};

const ZOMBIES = {
  basic: { name: '奶豆', image: 'assets/enemies/naidou.png', hp: 190, speed: 11, bite: 24, heal: { radius: 220, amount: 10, interval: 1 } },
  cone: { name: '肥嘟嘟', image: 'assets/enemies/feidudu.png', hp: 325, speed: 11, bite: 27, aura: { radius: 220, attackMul: 1.25 } },
  bucket: { name: '牛来', image: 'assets/enemies/niulai.png', hp: 525, speed: 9, bite: 31, shieldAura: { radius: 220, amount: 60, interval: 4 } },
  runner: { name: '豆脚', image: 'assets/enemies/doujiao.png', hp: 155, speed: 16, bite: 22, deathHaste: { mul: 1.6, seconds: 4 } },
  brute: { name: '唐包', image: 'assets/enemies/tangbao.png', hp: 1100, speed: 5.5, bite: 60, aura: { radius: 190, damage: 5, interval: .5 } },
  spitter: { name: '噜噜', image: 'assets/enemies/lulu.png', hp: 260, speed: 8, bite: 24, range: 340, rate: 2.8, damage: 35 },
  jumper: { name: '咕咕嘎嘎', image: 'assets/enemies/gugugaga.png', hp: 190, speed: 20, bite: 26, range: 300, rate: 2.2, damage: 22, phase2At: .5, phase2SpeedMul: 1.55 },
  boss: { name: '奶康', image: 'assets/enemies/naikang.png', hp: 4200, speed: 3.8, bite: 70,
    counter: '点红圈暖灯驱寒', maxSquads: 3, frostSeconds: 3.5 },
  bear: { name: '莓罐熊', image: 'assets/guardians/bear.webp', hp: 860, speed: 7, bite: 34,
    skill: '莓罐投掷', counter: '点红圈反弹莓罐', damage: 105 },
  frog: { name: '荷笠蛙', image: 'assets/guardians/frog.webp', hp: 1210, speed: 7.2, bite: 42,
    skill: '潮涌加速', counter: '点红圈荷花退潮', haste: 1.65 },
  fox: { name: '枫扇狐', image: 'assets/guardians/fox.webp', hp: 1470, speed: 7.5, bite: 48,
    skill: '枫叶护阵', counter: '点红圈引风破阵', shield: 135 }
};

const LAUGH_DAMAGE = { brute: 650, boss: 1400, bear: 380, frog: 535, fox: 650 };
const DEATH_DURATION = { basic: 850, cone: 850, bucket: 850, runner: 850, spitter: 850, jumper: 850, brute: 1050, boss: 1400 };
const UNIT_ORDER = ['egg', 'snake', 'ox', 'monkey', 'rat', 'rabbit', 'dog', 'tiger', 'goat', 'rooster', 'pig', 'horse', 'dragon'];
  const api = { TYPES, ZOMBIES, LAUGH_DAMAGE, DEATH_DURATION, UNIT_ORDER };
  root.TowerData = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
