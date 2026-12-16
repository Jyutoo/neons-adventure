'use strict';
/**
 * 奶娃骨架动画：纯姿态函数、出拳与命中同帧、敌人受击反馈与模式 A 隔离。
 * 纯逻辑直接加载生产模块；页面集成用 boot 加载真实 action.js。
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { boot } = require('./helpers/browser-env');
const DATA = require('../src/js/action-data.js');
const ActionPose = require('../src/js/action-pose.js');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const ACTION_FILES = ['progress.js', 'economy.js', 'dialog.js', 'orientation.js', 'action-data.js', 'action-logic.js', 'action-pose.js', 'action.js'];

function bootAction({ reduced = false, search = '?mode=endless' } = {}) {
  const env = boot({
    files: ACTION_FILES,
    search,
    globals: {
      matchMedia: query => ({
        matches: query.includes('prefers-reduced-motion') ? reduced : false,
        addEventListener() {},
        removeEventListener() {}
      })
    }
  });
  const api = env.global.__nailong;
  api.state.sound = false;
  api.resetActionGame();
  api.state.sound = false;
  api.state.spawnQueue = [];
  api.state.enemies = [];
  api.state.intermission = 9999;
  return { env, api, playerEl: env.document.getElementById('playerLayer').children[0] };
}

function finitePose(pose) {
  for (const key of ['progress', 'armRot', 'armX', 'armY', 'armScale', 'bodyRot', 'bodyX', 'bodyY', 'bodySX', 'bodySY', 'rigX', 'rigY']) {
    assert.ok(Number.isFinite(pose[key]), `${pose.pose}/${pose.stage} 的 ${key} 不是有限数：${pose[key]}`);
  }
}

test('出拳三连/重击/音波：windup 边界与 stage 对应，命中帧角度为出拳姿态', () => {
  const cfg = ActionPose.config;
  DATA.player.combo.forEach((step, index) => {
    const angle = cfg.punchAngles[index];
    const atStart = ActionPose.poseFor({ action: 'attack', actionTimer: 0, comboIndex: index, onGround: true });
    assert.equal(atStart.pose, `punch${index + 1}`);
    assert.equal(atStart.stage, 'windup');
    finitePose(atStart);

    const beforeHit = ActionPose.poseFor({ action: 'attack', actionTimer: step.windup - 0.0005, comboIndex: index, onGround: true });
    assert.equal(beforeHit.stage, 'windup', 'windup 之前不能提前进入出拳帧');

    const hitFrame = ActionPose.poseFor({ action: 'attack', actionTimer: step.windup, comboIndex: index, onGround: true });
    assert.equal(hitFrame.stage, 'impact', '到达 windup 的同一帧进入出拳姿态');
    assert.equal(hitFrame.armRot, angle, '出拳帧手臂角度应为该段设定值');
    assert.equal(hitFrame.armX, cfg.punchReach[index]);
    assert.ok(hitFrame.rigX > 0, '出拳应有前冲视觉偏移');

    const holdEnd = ActionPose.poseFor({ action: 'attack', actionTimer: step.windup + cfg.punchHold, comboIndex: index, onGround: true });
    assert.equal(holdEnd.stage, 'recover');
    const done = ActionPose.poseFor({ action: 'attack', actionTimer: step.windup + cfg.punchHold + step.recover, comboIndex: index, onGround: true });
    assert.equal(done.stage, 'recover');
    assert.ok(Math.abs(done.armRot) < 1e-6 && Math.abs(done.rigX) < 1e-6, '收拳结束应回到静止姿态');
  });

  const heavyBefore = ActionPose.poseFor({ action: 'heavy', actionTimer: DATA.player.heavy.windup - 0.001, onGround: true });
  assert.equal(heavyBefore.pose, 'heavy');
  assert.equal(heavyBefore.stage, 'windup');
  const heavyHit = ActionPose.poseFor({ action: 'heavy', actionTimer: DATA.player.heavy.windup, onGround: true });
  assert.equal(heavyHit.stage, 'impact');
  assert.equal(heavyHit.armRot, cfg.heavyAngle);
  assert.ok(heavyHit.rigX > 0);

  const fireBefore = ActionPose.poseFor({ action: 'fire', actionTimer: DATA.player.fire.windup - 0.001, onGround: true });
  assert.equal(fireBefore.pose, 'fire');
  assert.equal(fireBefore.stage, 'windup');
  const fireHit = ActionPose.poseFor({ action: 'fire', actionTimer: DATA.player.fire.windup, onGround: true });
  assert.equal(fireHit.stage, 'impact');
  const fireDone = ActionPose.poseFor({ action: 'fire', actionTimer: DATA.player.fire.windup + cfg.fireWindow, onGround: true });
  assert.equal(fireDone.stage, 'recover');
  assert.ok(Math.abs(fireDone.bodyRot) < 1e-6);
});

test('状态优先级与各动作姿态：死亡 > 受击 > 攻击/技能 > 空中/移动/待机', () => {
  const dead = ActionPose.poseFor({ action: 'attack', actionTimer: 0.09, poseKind: 'dead', hurt: true, time: 1 });
  assert.equal(dead.pose, 'dead');
  assert.equal(dead.stage, 'hold');
  const hurt = ActionPose.poseFor({ action: 'attack', actionTimer: 0.09, hurt: true, hurtRemaining: 0.28, time: 1 });
  assert.equal(hurt.pose, 'hurt');
  assert.ok(hurt.bodyRot < 0, '受击应后仰（负向）');
  const hurtDone = ActionPose.poseFor({ hurt: false, action: null, time: 1, onGround: true, moving: false });
  assert.equal(hurtDone.pose, 'idle');

  assert.equal(ActionPose.poseFor({ onGround: false, vy: -100 }).pose, 'jump');
  assert.equal(ActionPose.poseFor({ onGround: false, vy: 100 }).pose, 'fall');
  assert.equal(ActionPose.poseFor({ action: 'dive', actionTimer: 0.05 }).pose, 'dive');
  assert.equal(ActionPose.poseFor({ action: 'dash', actionTimer: 0.04 }).pose, 'dash');
  const run = ActionPose.poseFor({ moving: true, onGround: true, time: 0.3 });
  assert.equal(run.pose, 'run');
  assert.ok(run.bodyRot > 0, '跑动应前倾');
  const idle1 = ActionPose.poseFor({ time: 0.3 });
  const idle2 = ActionPose.poseFor({ time: 0.9 });
  assert.equal(idle1.pose, 'idle');
  assert.ok(Math.abs(idle1.bodyY - idle2.bodyY) > 0.1, '待机呼吸应随时间变化');
});

test('减动效：待机/跑动保持静止姿态，出拳仍保留离散且可辨识的出拳帧', () => {
  const idle = ActionPose.poseFor({ time: 1.7, reducedMotion: true });
  assert.equal(idle.pose, 'idle');
  assert.equal(idle.bodyY, 0);
  assert.equal(idle.armRot, 0);
  const run = ActionPose.poseFor({ moving: true, time: 1.7, reducedMotion: true });
  assert.equal(run.pose, 'run');
  assert.equal(run.rigY, 0);
  assert.equal(run.armRot, -12);
  const step = DATA.player.combo[0];
  const windup = ActionPose.poseFor({ action: 'attack', actionTimer: step.windup * 0.5, comboIndex: 0, reducedMotion: true });
  assert.equal(windup.stage, 'windup');
  const hit = ActionPose.poseFor({ action: 'attack', actionTimer: step.windup, comboIndex: 0, reducedMotion: true });
  assert.equal(hit.stage, 'impact');
  assert.equal(hit.armRot, ActionPose.config.punchAngles[0], '减动效命中帧仍是明确出拳');
  assert.equal(hit.rigX, 0, '减动效不做前冲位移');
});

test('hitRecoil：按方向产生瞬时回弹并衰减到零，减动效返回中性值', () => {
  const right = ActionPose.hitRecoil(0, 1, 1, { resist: 1 });
  assert.equal(right.active, true);
  assert.ok(right.dx > 0 && right.rot > 0, '向右击退应向右后仰');
  assert.ok(right.sx > 1 && right.sy < 1, '受击应有挤压回弹');
  const left = ActionPose.hitRecoil(0, 1, -1, { resist: 1 });
  assert.ok(left.dx < 0 && left.rot < 0);
  const later = ActionPose.hitRecoil(right.duration * 0.6, 1, 1, { resist: 1 });
  assert.ok(Math.abs(later.dx) < Math.abs(right.dx), '回弹应随时间衰减');
  const done = ActionPose.hitRecoil(right.duration, 1, 1, { resist: 1 });
  assert.equal(done.active, false);
  assert.equal(done.dx, 0);
  const reduced = ActionPose.hitRecoil(0, 1, 1, { resist: 1, reducedMotion: true });
  assert.equal(reduced.active, false);
  assert.equal(reduced.dx, 0);
  const boss = ActionPose.hitRecoil(0, 0.5, 1, { resist: DATA.boss.knockbackResist });
  const mob = ActionPose.hitRecoil(0, 0.5, 1, { resist: 1 });
  assert.ok(Math.abs(boss.dx) < Math.abs(mob.dx), '高抗性 Boss 的回弹幅度应更小');
});

test('真实 action.js：普攻在 windup 帧命中，姿态同帧进入出拳且不改玩家坐标/伤害数值', () => {
  const { env, api, playerEl } = bootAction();
  const p = api.state.player;
  const x0 = p.x;
  const enemy = api.spawnEnemy('basic', p.x + 62, { speed: 0, range: -100 });
  enemy.hp = 500;
  enemy.maxHp = 500;
  const windup = DATA.player.combo[0].windup;

  api.tryAttack();
  assert.equal(p.action, 'attack');
  api.update(windup - 0.02);
  api.renderFrame();
  assert.equal(enemy.hp, 500, 'windup 之前不结算伤害');
  assert.equal(playerEl.dataset.pose, 'punch1');
  assert.equal(playerEl.dataset.stage, 'windup');
  assert.equal(p.x, x0, '出拳蓄力不应移动玩家坐标');

  api.update(0.03);
  api.renderFrame();
  assert.equal(enemy.hp, 500 - DATA.player.combo[0].damage, '到达 windup 时结算第一段伤害');
  assert.equal(playerEl.dataset.pose, 'punch1');
  assert.equal(playerEl.dataset.stage, 'impact', '命中的同一帧姿态应为出拳帧');
  assert.equal(playerEl.style.getPropertyValue('--arm-rot'), `${ActionPose.config.punchAngles[0].toFixed(2)}deg`);
  assert.equal(playerEl.style.getPropertyValue('--rig-x'), `${ActionPose.config.punchLunge[0].toFixed(2)}px`);
  assert.equal(p.x, x0, '出拳前冲只是视觉偏移，不写回 p.x');
  assert.equal(p.hp, DATA.player.maxHp, '数值与生命不变');

  // 顿帧期间 updatePlayerAction 不前进，姿态保持出拳帧
  api.update(0.01);
  api.renderFrame();
  assert.equal(playerEl.dataset.stage, 'impact', '命中顿帧期间姿态应停在出拳帧');
  assert.equal(playerEl.style.getPropertyValue('--arm-rot'), `${ActionPose.config.punchAngles[0].toFixed(2)}deg`);

  // 敌人受击反馈变量
  assert.ok(enemy.el.classList.contains('hit'), '命中后敌人应带受击类');
  const dx = parseFloat(enemy.el.style.getPropertyValue('--hit-dx'));
  assert.ok(Number.isFinite(dx) && dx > 0, `向右击退应写入正回弹位移：${dx}`);
  assert.ok(env.document.getElementById('effectLayer').children.some(el => el.className.includes('impact-burst')), '命中应生成冲击特效');

  // 回弹衰减完成后变量归零
  for (let i = 0; i < 12; i++) api.update(0.05);
  api.renderFrame();
  assert.equal(enemy.el.style.getPropertyValue('--hit-dx'), '0.00px');
  assert.equal(enemy.el.classList.contains('hit'), false);
  assert.equal(p.x, x0, '整段普攻后玩家坐标仍保持原值');
});

test('重击命中：伤害数字与冲击特效使用重型样式，姿态进入 heavy 出拳帧', () => {
  const { env, api, playerEl } = bootAction();
  const p = api.state.player;
  const enemy = api.spawnEnemy('basic', p.x + 64, { speed: 0, range: -100 });
  enemy.hp = 600;
  enemy.maxHp = 600;
  api.tryHeavy();
  api.update(DATA.player.heavy.windup);
  api.renderFrame();
  assert.equal(enemy.hp, 600 - DATA.player.heavy.damage);
  assert.equal(playerEl.dataset.pose, 'heavy');
  assert.equal(playerEl.dataset.stage, 'impact');
  const effects = env.document.getElementById('effectLayer').children.map(el => el.className);
  assert.ok(effects.some(name => name.includes('punch-arc') && name.includes('heavy')), '重击应生成重型拳风');
  assert.ok(effects.some(name => name.includes('impact-burst') && name.includes('heavy')), '重击应生成重型冲击');
  assert.ok(effects.some(name => name === 'damage-number heavy'), '重击伤害数字应使用重型样式');
});

test('受击姿态：hurtPlayer 触发受击后仰，结束后回到待机，不改位置与动作判定', () => {
  const { api, playerEl } = bootAction();
  const p = api.state.player;
  const x0 = p.x;
  api.hurtPlayer(5);
  api.renderFrame();
  assert.equal(p.hp, DATA.player.maxHp - 5);
  assert.equal(playerEl.dataset.pose, 'hurt');
  assert.equal(playerEl.dataset.stage, 'hold');
  assert.ok(parseFloat(playerEl.style.getPropertyValue('--body-rot')) < 0);
  assert.equal(p.x, x0);
  api.update(DATA.player.pose.hurtTime + 0.05);
  api.renderFrame();
  assert.ok(!['hurt', 'dead'].includes(playerEl.dataset.pose), '受击时间结束后应恢复常规姿态');
  assert.equal(playerEl.dataset.pose, 'idle');

  api.state.status = 'lost';
  api.renderFrame();
  assert.equal(playerEl.dataset.pose, 'dead', '结算失败时渲染死亡倒地姿态');
  assert.ok(parseFloat(playerEl.style.getPropertyValue('--body-rot')) < -30);
});

test('减动效集成：待机静态、普攻命中仍给离散出拳姿态且不生成额外冲击/残影', () => {
  const { env, api, playerEl } = bootAction({ reduced: true });
  const p = api.state.player;
  api.update(0.2);
  api.renderFrame();
  assert.equal(playerEl.dataset.pose, 'idle');
  assert.equal(playerEl.style.getPropertyValue('--arm-rot'), '0.00deg');
  assert.equal(playerEl.style.getPropertyValue('--body-y'), '0.00px');

  api.tryDash();
  for (let i = 0; i < 4; i++) api.update(0.03);
  api.renderFrame();
  const effects = env.document.getElementById('effectLayer').children.map(el => el.className);
  assert.ok(!effects.some(name => name.includes('dash-ghost')), '减动效不应生成冲刺残影');

  const enemy = api.spawnEnemy('basic', p.x + 60, { speed: 0, range: -100 });
  enemy.hp = 500;
  enemy.maxHp = 500;
  api.state.player.action = null;
  api.state.player.x = 240;
  const target = api.spawnEnemy('basic', 240 + 60, { speed: 0, range: -100 });
  target.hp = 500;
  target.maxHp = 500;
  api.tryAttack();
  api.update(DATA.player.combo[0].windup);
  api.renderFrame();
  assert.equal(playerEl.dataset.stage, 'impact');
  assert.equal(playerEl.style.getPropertyValue('--rig-x'), '0.00px', '减动效不出拳前冲');
  assert.equal(playerEl.style.getPropertyValue('--arm-rot'), `${ActionPose.config.punchAngles[0].toFixed(2)}deg`, '减动效命中帧仍有明确出拳姿态');
  const after = env.document.getElementById('effectLayer').children.map(el => el.className);
  assert.ok(!after.some(name => name.includes('punch-arc') || name.includes('impact-burst')), '减动效不生成位移类命中特效');
});

test('资源与结构契约：动作脚本顺序、骨架 DOM、分件素材与样式，模式 A 仍用原图', () => {
  const html = fs.readFileSync(path.join(SRC, 'action.html'), 'utf8');
  const dataAt = html.indexOf('js/action-data.js');
  const logicAt = html.indexOf('js/action-logic.js');
  const poseAt = html.indexOf('js/action-pose.js');
  const actionAt = html.indexOf('js/action.js');
  assert.ok(dataAt > 0 && logicAt > dataAt && poseAt > logicAt && actionAt > poseAt, 'action-pose.js 必须晚于 action-data/logic 且早于 action.js');

  const js = fs.readFileSync(path.join(SRC, 'js', 'action.js'), 'utf8');
  assert.ok(js.includes('assets/baby/body.png'));
  assert.ok(js.includes('assets/baby/arm.png'));
  assert.ok(js.includes('class="player-rig"') && js.includes('class="rig-arm"'));
  assert.ok(!js.includes("playerEl.innerHTML = '<img src=\"assets/baby-glance.png\""), '模式 B 主角不再使用背侧静态图');
  assert.ok(fs.readFileSync(path.join(SRC, 'js', 'game.js'), 'utf8').includes('baby-glance.png'), '模式 A 仍引用原图');
  assert.ok(fs.existsSync(path.join(SRC, 'assets', 'baby-glance.png')));

  for (const [name, width, height] of [['body.png', 218, 360], ['arm.png', 39, 151]]) {
    const file = path.join(SRC, 'assets', 'baby', name);
    assert.ok(fs.existsSync(file), `缺少 src/assets/baby/${name}`);
    const buf = fs.readFileSync(file);
    assert.equal(buf.subarray(1, 4).toString('latin1'), 'PNG');
    assert.equal(buf.readUInt32BE(16), width, `${name} 宽度应为 ${width}`);
    assert.equal(buf.readUInt32BE(20), height, `${name} 高度应为 ${height}`);
    assert.equal(buf[25], 6, `${name} 应为 RGBA 透明底`);
    assert.ok(buf.length < 120 * 1024, `${name} 体积应 < 120KB`);
  }
  assert.ok(fs.existsSync(path.join(ROOT, 'tools', 'prep-baby-rig.py')));
  assert.ok(fs.existsSync(path.join(SRC, 'assets', 'baby', 'README.md')));

  const css = fs.readFileSync(path.join(SRC, 'css', 'action.css'), 'utf8');
  for (const token of ['.player-rig', '.rig-body-wrap', '.rig-arm', '.enemy-figure', '@keyframes punchArc', '@keyframes impactPop', '@keyframes enemyDown', '.damage-number.heavy']) {
    assert.ok(css.includes(token), `action.css 缺少 ${token}`);
  }
  const reduceStart = css.search(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
  assert.ok(reduceStart > 0);
  const reduceBlock = css.slice(reduceStart);
  assert.match(reduceBlock, /\.enemy\.hit-heavy img \{[^}]*filter:/, '减动效下重击受击保留静态高亮');
  assert.match(reduceBlock, /\.player\.hurt img \{[^}]*filter:/, '减动效下主角受击保留静态高亮');
});
