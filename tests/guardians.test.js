'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { boot, createStorage } = require('./helpers/browser-env');
const Store = require('../src/js/progress');
const Logic = require('../src/js/action-logic');

function fight(level, enter = true) {
  const env = boot({
    files: ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'],
    save: createStorage({ [Store.SAVE_KEY]: JSON.stringify({ endlessBest: { wave: 33 } }) }),
    search: '?mode=level&level=' + level
  });
  const api = env.global.__nailong;
  const s = api.state;
  s.sound = false;
  if (enter) api.startScreen(s.levelFlow.screens.length - 1);
  s.spawnQueue = [];
  s.player.x = s.screenIndex * 1280 + 430;
  const boss = enter ? api.spawnBoss() : null;
  function tick(seconds) {
    for (let i = 0; i < Math.round(seconds * 60); i++) api.update(1 / 60);
  }
  return { api, s, p: s.player, boss, tick, nodes: env.nodes };
}

test('教学保留奶康，四季实战名字、读条与技能一致', () => {
  for (const [level, name, kind] of [[1, '奶康'], [2, '莓罐熊', 'berry'], [6, '荷笠蛙', 'tide'], [7, '枫扇狐', 'maple'], [12, '奶康', 'ice']]) {
    const { boss, tick, nodes } = fight(level);
    assert.equal(boss.cfg.name, name);
    tick(.95);
    assert.equal(boss.plan?.kind, kind);
    assert.match(nodes.get('bossName').textContent, new RegExp(name));
    if (kind) assert.ok(nodes.get('bossCue').textContent.includes(boss.plan.title));
  }
});

test('莓罐落点只锁一次，离开后无伤，贪刀只吃一次伤害，收招期伤害提高', () => {
  for (const avoid of [false, true]) {
    const { api, boss, p, tick } = fight(3);
    const hp = p.hp;
    tick(1);
    const start = boss.hp;
    api.damageEnemy(boss, 10, 0, 1, true);
    assert.ok(start - boss.hp > 0 && start - boss.hp < 10);
    if (avoid) p.x += 250;
    tick(1.35);
    assert.equal(p.hp, hp - (avoid ? 0 : boss.plan.damage));
    const before = boss.hp;
    api.damageEnemy(boss, 10, 0, 1, true);
    assert.ok(before - boss.hp > 10);
    tick(.5);
    assert.equal(p.hp, hp - (avoid ? 0 : boss.plan.damage));
  }
});

test('荷笠蛙的水波实际沿地面传播，跳起可躲开', () => {
  for (const jump of [true, false]) {
    const { s, p, boss, tick, api } = fight(6);
    const hp = p.hp;
    tick(.95);
    p.x = boss.x - 220;
    tick(1.05);
    assert.equal(s.shockwaves.length, 2);
    if (jump) api.pressTouch('Jump', 1);
    tick(.42);
    assert.equal(p.hp === hp, jump);
  }
});

test('枫扇安全区从任意墙角都能走进，画出的空隙与实际判定一致', () => {
  for (const x of [70, 600, 1190]) {
    const plan = Logic.signaturePlan(9, true, 0, x, { min: 40, max: 1190 });
    const safe = plan.zones.find(z => z.safe);
    assert.ok(safe.left >= 40 && safe.right <= 1190);
    assert.ok(Math.abs(x - (safe.left + safe.right) / 2) < 300 * plan.windup);
    assert.ok(Logic.signatureHits(plan, x, 560));
    assert.ok(!Logic.signatureHits(plan, (safe.left + safe.right) / 2, 560));
  }
  const { boss, p, tick } = fight(9);
  tick(1);
  const safe = boss.plan.zones.find(z => z.safe);
  p.x = (safe.left + safe.right) / 2;
  const hp = p.hp;
  tick(1.6);
  assert.equal(p.hp, hp);
});

test('终局奶康半血串起四季招式，冰柱用冲刺可避，击退不会推出战场', () => {
  const kinds = [0, 1, 2, 3].map(turn => Logic.signaturePlan(12, true, turn, 700, { min: 40, max: 1190 }).kind);
  assert.deepEqual(kinds.sort(), ['berry', 'ice', 'maple', 'tide']);
  for (const dodge of [true, false]) {
    const { api, s, boss, p, tick } = fight(12);
    api.damageEnemy(boss, 1, 1000, 1);
    assert.ok(boss.x <= s.worldWidth - 90);
    tick(1);
    const hp = p.hp;
    tick(boss.plan.windup - boss.actionTimer - .1);
    if (dodge) api.tryDash();
    tick(.23);
    assert.equal(hp === p.hp, dodge);
  }
});

test('半血时不取消正在预告的落点，重开清掉首领与预警', () => {
  const { api, boss, tick, s, nodes } = fight(3);
  tick(1);
  const before = boss.plan;
  boss.hp = boss.maxHp * .4;
  tick(.1);
  assert.ok(boss.phase2 && before && before === boss.plan);
  api.resetActionGame();
  tick(.1);
  assert.equal(s.boss, null);
  assert.ok(nodes.get('bossZones').hidden);
});

test('冰甲在半血只出现一次，主动走进叶隙能震碎部分冰甲，强攻也能破甲', () => {
  for (const avoid of [true, false]) {
    const { api, boss, p, tick, nodes } = fight(12);
    boss.hp = boss.maxHp * .48;
    tick(.5);
    assert.equal(boss.plan.kind, 'maple');
    const ward = boss.shield;
    assert.ok(ward > 0 && nodes.get('bossName').textContent.includes('冰甲'));
    if (avoid) {
      const safe = boss.plan.zones.find(z => z.safe);
      p.x = (safe.left + safe.right) / 2;
    }
    tick(1.25);
    assert.equal(boss.shield < ward, avoid);
    const hp = boss.hp;
    api.damageEnemy(boss, boss.shield + 5, 0, 1, true);
    assert.equal(boss.shield, 0);
    assert.ok(boss.hp < hp);
    tick(.1);
    assert.equal(boss.shield, 0);
    tick(2);
    assert.equal(boss.plan.kind, 'berry');
  }
});

test('不出手时，终章半血组合完整演出，其余章节不套用冰甲', () => {
  const { boss, p, api } = fight(12);
  boss.hp = boss.maxHp / 2;
  p.invulnUntil = 100;
  const sequence = new Set();
  for (let i = 0; i < 1200 && sequence.size < 4; i++) {
    api.update(1 / 60);
    if (boss.plan) sequence.add(boss.plan.kind);
  }
  assert.deepEqual([...sequence], ['maple', 'berry', 'tide', 'ice']);
  const early = fight(6);
  early.boss.hp /= 2;
  early.tick(.5);
  assert.ok(!early.boss.shield);
});

test('春莓仅在缺血时采摘，每段一次，下一段换位置，首领房不残留', () => {
  const { s, p, api, tick, nodes } = fight(2, false);
  const berry = s.feature;
  p.x = berry.x;
  s.spawnQueue = [{ at: 100, type: 'basic', x: 1080 }];
  tick(.1);
  assert.equal(berry.used, false);
  p.hp -= 40;
  const hp = p.hp;
  tick(.5);
  assert.equal(p.hp, hp + 24);
  assert.equal(berry.used, true);
  assert.equal(nodes.get('seasonFeature').hidden, true);
  api.startScreen(1);
  assert.ok(s.feature.x > 1280 && !s.feature.used);
  api.startScreen(s.levelFlow.screens.length - 1);
  assert.equal(s.feature, null);
  assert.ok(nodes.get('seasonFeature').hidden);
});

test('夏荷只响应地面起跳，水浪在范围内命中且清除弹体', () => {
  const { s, p, api, tick } = fight(4, false);
  p.x = s.feature.x;
  const near = api.spawnEnemy('basic', p.x + 150);
  const far = api.spawnEnemy('basic', p.x + 605);
  tick(.1);
  assert.equal(near.hp, near.maxHp);
  s.enemyShots.push({ el: { remove() {} } });
  api.pressTouch('Jump', 1);
  tick(.1);
  assert.ok(near.hp < near.maxHp && far.hp === far.maxHp);
  assert.ok(s.feature.used && p.y < 560);
  assert.equal(s.enemyShots.length, 0);
});

test('秋枫必须冲刺触发，只伤前方，碰到叶子即返还冲刺', () => {
  const { s, p, api, tick } = fight(8, false);
  p.x = s.feature.x - 110;
  const front = api.spawnEnemy('basic', p.x + 300);
  const back = api.spawnEnemy('basic', p.x - 150);
  tick(.05);
  assert.equal(s.feature.used, false);
  api.tryDash();
  tick(.25);
  assert.ok(s.feature.used && p.dashReadyAt <= s.time);
  assert.ok(front.hp < front.maxHp && back.hp === back.maxHp);
});

test('冬灯在音波真正命中时点亮，灯外敌人暂停行动，随后正常恢复', () => {
  const { s, p, api, tick } = fight(11, false);
  p.x = s.feature.x - 130;
  const enemy = api.spawnEnemy('basic', p.x + 575);
  api.tryFire();
  tick(.1);
  assert.equal(s.feature.used, false);
  tick(.15);
  const x = enemy.x;
  assert.ok(s.feature.used);
  tick(1);
  assert.equal(enemy.x, x);
  tick(3);
  assert.ok(enemy.x < x);
});

test('冬章红区命中护盾也会积寒，连中增伤封顶，成功躲避清空，其他章节不积寒', () => {
  for (const level of [3, 11]) {
    const { p, boss, tick, nodes } = fight(level);
    p.shield = p.maxShield = 2000;
    const amounts = [];
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 900 && (!boss.plan || boss.actionResolved); j++) tick(1 / 60);
      assert.ok(boss.plan && !boss.actionResolved);
      const before = p.shield;
      if (i === 4) p.x += 180;
      tick(boss.plan.windup - boss.actionTimer + .04);
      amounts.push(before - p.shield);
      if (level === 11 && i === 1) assert.match(nodes.get('bossName').textContent, /积寒/);
    }
    assert.equal(amounts[4], 0);
    assert.equal(boss.chill, 0);
    if (level === 11) {
      assert.ok(amounts[0] < amounts[1] && amounts[1] < amounts[2]);
      assert.equal(amounts[2], amounts[3]);
    } else assert.equal(new Set(amounts.slice(0, 4)).size, 1);
  }
});

test('闭幕前受击无敌不叠寒，重新挑战不继承标记，冬季冰甲有独立读条', () => {
  const { s, api, p, boss, nodes, tick } = fight(12);
  boss.hp /= 2;
  p.invulnUntil = 50;
  tick(1.9);
  assert.equal(boss.chill, 0);
  assert.equal(nodes.get('wardFill').style.width, '100%');
  api.damageEnemy(boss, 250, 0, 1);
  tick(.1);
  assert.ok(parseFloat(nodes.get('wardFill').style.width) < 100);
  api.resetActionGame();
  api.startScreen(s.levelFlow.screens.length - 1);
  const next = api.spawnBoss();
  tick(.1);
  assert.equal(next.chill, 0);
  assert.equal(nodes.get('wardFill').style.width, '0%');
});

test('章末败北标明致命招式、实际应对与练习入口，非章末不引向锁定练习', () => {
  for (const level of [2, 3, 6, 9, 12]) {
    const { p, boss, tick, nodes } = fight(level);
    p.hp = 1;
    tick(.85);
    const plan = boss.plan;
    if (plan.kind === 'tide') p.x = boss.x - 140;
    tick(1.85);
    const html = nodes.get('overlay').innerHTML;
    assert.ok(html.includes(plan.title) && html.includes(plan.cue), html);
    assert.ok(html.includes(boss.cfg.name), html);
    assert.equal(html.includes('action.html?mode=duel&level=' + level), level !== 2);
  }
});

test('普通攻击和光环的致命一击不误报为首领招式，重新开局不带入上局提示', () => {
  const { api, p, tick, nodes } = fight(9, false);
  p.hp = 1;
  api.spawnEnemy('brute', p.x);
  tick(.6);
  assert.match(nodes.get('overlay').innerHTML, /唐包.*降智光环/);
  assert.doesNotMatch(nodes.get('overlay').innerHTML, /首领练习/);
  api.resetActionGame();
  api.hurtPlayer(9999);
  assert.doesNotMatch(nodes.get('overlay').innerHTML, /降智光环/);
});
