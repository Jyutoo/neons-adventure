'use strict';
/**
 * 横版奶娃关键帧动作：待机浮动/战斗待机、跑步循环、挥拳与踢腿命中同帧、
 * 敌人受击反馈、减动效与模式 A 隔离。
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
  for (const key of ['progress', 'rigX', 'rigY', 'bodyRot', 'hipRot', 'bodySX', 'bodySY']) {
    assert.ok(Number.isFinite(pose[key]), `${pose.pose}/${pose.stage} 的 ${key} 不是有限数：${pose[key]}`);
  }
  assert.ok(Object.prototype.hasOwnProperty.call(ActionPose.frames, pose.frame), `${pose.pose}/${pose.stage} 的 frame 未登记：${pose.frame}`);
}

test('待机轻微上下浮动循环；战斗待机压低重心、前倾摆动，且优先级低于移动/攻击', () => {
  const cfg = ActionPose.config;
  const idleA = ActionPose.poseFor({ time: 0.2, onGround: true });
  const idleB = ActionPose.poseFor({ time: 0.9, onGround: true });
  assert.equal(idleA.pose, 'idle');
  assert.equal(idleA.stage, 'loop');
  assert.equal(idleA.frame, 'idle');
  finitePose(idleA);
  finitePose(idleB);
  assert.ok(Math.abs(idleA.rigY) <= cfg.idleFloat + 1e-9, `待机浮动幅度不应超过 ${cfg.idleFloat}px`);
  assert.ok(Math.abs(idleB.rigY - idleA.rigY) > 0.5, `待机应随时间上下浮动：${idleA.rigY} → ${idleB.rigY}`);
  assert.ok(idleA.rigX === 0 && idleB.rigX === 0, '待机不做横向位移');
  const idleZero = ActionPose.poseFor({ time: 0, onGround: true });
  assert.ok(Math.abs(idleZero.rigY) < 1e-9, '浮动过零点回到脚底基准');

  const combatA = ActionPose.poseFor({ time: 0.2, onGround: true, combat: true });
  const combatB = ActionPose.poseFor({ time: 0.75, onGround: true, combat: true });
  assert.equal(combatA.pose, 'combat');
  assert.equal(combatA.stage, 'loop');
  assert.equal(combatA.frame, 'idle', '战斗待机复用待机关键帧，只改姿态与重心');
  finitePose(combatA);
  assert.ok(combatA.bodySY < 1 && combatA.bodyRot > 0, '战斗待机应压低重心并前倾');
  assert.ok(combatA.rigY !== idleA.rigY || combatA.bodyRot !== idleA.bodyRot, '战斗待机姿态应与普通待机不同');
  assert.ok(
    Math.abs(combatA.rigY - combatB.rigY) > 0.1 || Math.abs(combatA.rigX - combatB.rigX) > 0.1 || Math.abs(combatA.bodyRot - combatB.bodyRot) > 0.1,
    '战斗待机应有循环律动'
  );
  assert.equal(ActionPose.poseFor({ time: 0.2, moving: true, combat: true }).pose, 'run', '移动优先于战斗待机');
  assert.equal(ActionPose.poseFor({ time: 0.2, action: 'attack', actionTimer: 0.01, combat: true }).pose, 'punch1', '攻击优先于战斗待机');
});

test('普攻三连：windup 前用待机帧后拉蓄力，windup 边界切到挥拳帧并前冲', () => {
  const cfg = ActionPose.config;
  DATA.player.combo.forEach((step, index) => {
    const lunge = cfg.punchLunge[index];
    const lean = cfg.punchLean[index];
    const squash = cfg.punchSquash[index];
    const atStart = ActionPose.poseFor({ action: 'attack', actionTimer: 0, comboIndex: index, onGround: true });
    assert.equal(atStart.pose, `punch${index + 1}`);
    assert.equal(atStart.stage, 'windup');
    assert.equal(atStart.frame, 'idle');
    finitePose(atStart);

    const mid = ActionPose.poseFor({ action: 'attack', actionTimer: step.windup * 0.5, comboIndex: index, onGround: true });
    assert.ok(mid.rigX < 0 && mid.bodyRot < 0, '蓄力应后拉后仰');

    const beforeHit = ActionPose.poseFor({ action: 'attack', actionTimer: step.windup - 0.0005, comboIndex: index, onGround: true });
    assert.equal(beforeHit.stage, 'windup', 'windup 之前不能提前切到出拳帧');
    assert.equal(beforeHit.frame, 'idle');

    const hitFrame = ActionPose.poseFor({ action: 'attack', actionTimer: step.windup, comboIndex: index, onGround: true });
    assert.equal(hitFrame.stage, 'impact', '到达 windup 的同一帧进入出拳阶段');
    const expectedPunch = index % 2 === 0 ? 'punch' : 'punchB';
    assert.equal(hitFrame.frame, expectedPunch, index === 1 ? '第二段应换另一只手冲拳（punchB 帧）' : '出拳阶段切到侧视挥拳关键帧');
    assert.equal(hitFrame.rigX, lunge);
    assert.equal(hitFrame.bodyRot, lean);
    assert.equal(hitFrame.bodySX, 1 + squash);
    assert.ok(hitFrame.rigX > 0, '出拳应有前冲视觉偏移');
    finitePose(hitFrame);

    const holdEnd = ActionPose.poseFor({ action: 'attack', actionTimer: step.windup + cfg.punchHold, comboIndex: index, onGround: true });
    assert.equal(holdEnd.stage, 'recover');
    assert.equal(holdEnd.frame, expectedPunch, '收拳前半段保留当前挥拳帧');
    const recoverMid = ActionPose.poseFor({ action: 'attack', actionTimer: step.windup + cfg.punchHold + step.recover * 0.6, comboIndex: index, onGround: true });
    assert.equal(recoverMid.frame, 'idle', '收拳后段回到待机帧');
    const done = ActionPose.poseFor({ action: 'attack', actionTimer: step.windup + cfg.punchHold + step.recover, comboIndex: index, onGround: true });
    assert.equal(done.stage, 'recover');
    assert.ok(Math.abs(done.rigX) < 1e-6 && Math.abs(done.bodyRot) < 1e-6, '收拳结束应回到静止姿态');
    assert.equal(done.frame, 'idle');
  });
});

test('重击踢腿：windup 边界切到踢腿帧并前冲，收腿后回到待机帧', () => {
  const cfg = ActionPose.config;
  const heavy = DATA.player.heavy;
  const before = ActionPose.poseFor({ action: 'heavy', actionTimer: heavy.windup - 0.001, onGround: true });
  assert.equal(before.pose, 'heavy');
  assert.equal(before.stage, 'windup');
  assert.equal(before.frame, 'idle');

  const hit = ActionPose.poseFor({ action: 'heavy', actionTimer: heavy.windup, onGround: true });
  assert.equal(hit.stage, 'impact');
  assert.equal(hit.frame, 'kick', '重击命中帧应为踢腿关键帧');
  assert.equal(hit.rigX, cfg.heavyLunge);
  assert.equal(hit.bodyRot, cfg.heavyLean);
  assert.equal(heavy.damage, 32, '视觉改造不改重击数值');
  finitePose(hit);

  const holdEnd = ActionPose.poseFor({ action: 'heavy', actionTimer: heavy.windup + cfg.heavyHold, onGround: true });
  assert.equal(holdEnd.stage, 'recover');
  assert.equal(holdEnd.frame, 'kick');
  const late = ActionPose.poseFor({ action: 'heavy', actionTimer: heavy.windup + cfg.heavyHold + heavy.recover * 0.6, onGround: true });
  assert.equal(late.frame, 'idle');
  const done = ActionPose.poseFor({ action: 'heavy', actionTimer: heavy.windup + cfg.heavyHold + heavy.recover, onGround: true });
  assert.ok(Math.abs(done.rigX) < 1e-6 && Math.abs(done.bodyRot) < 1e-6);
});

test('跑步循环：相位驱动触地挤压/腾空伸展、髋轴前倾、四相取帧，冲刺与空中仍用回退帧', () => {
  const cfg = ActionPose.config;
  const contact = ActionPose.poseFor({ moving: true, onGround: true, runPhase: 0, runBlend: 1, runSpeedNorm: 1 });
  const apex = ActionPose.poseFor({ moving: true, onGround: true, runPhase: Math.PI / 2, runBlend: 1, runSpeedNorm: 1 });
  assert.equal(contact.pose, 'run');
  assert.equal(contact.stage, 'loop');
  assert.equal(contact.frame, 'runA');
  finitePose(contact);
  finitePose(apex);
  assert.equal(contact.rigX, 0, '跑步循环不再叠加根节点横向位移');
  assert.ok(Math.abs(contact.rigY) < 1e-9, '触地相位应贴地');
  assert.ok(Math.abs(apex.rigY + cfg.runBounce) < 1e-6, `腾空顶点应达到 -runBounce：${apex.rigY}`);
  assert.ok(contact.bodySY < 1 && contact.bodySX > 1, '触地应有挤压（压扁拉宽）');
  assert.ok(apex.bodySY > 1 && apex.bodySX < 1, '腾空应有伸展（拉高压窄）');
  assert.ok(contact.hipRot > 0 && contact.bodyRot === 0, '跑步应绕髋部前倾，而不是脚底旋转');
  assert.notEqual(contact.frame, apex.frame, '四相序列帧应随相位切换');
  const frames = [0, Math.PI / 2, Math.PI, Math.PI * 1.5].map(runPhase =>
    ActionPose.poseFor({ moving: true, onGround: true, runPhase, runBlend: 1 }).frame
  );
  assert.deepEqual(frames, ['runA', 'runB', 'runC', 'runD'], '一个完整循环应按四相等分取帧');
  const skid = ActionPose.poseFor({ moving: true, onGround: true, runPhase: 0, runTurn: 1 });
  assert.ok(skid.hipRot < contact.hipRot, '转向刹车应产生反向倾角');
  const idleBlend = ActionPose.poseFor({ moving: true, onGround: true, runPhase: 0, runBlend: 0 });
  assert.equal(idleBlend.rigY, 0);
  assert.equal(idleBlend.bodySX, 1);
  assert.equal(idleBlend.bodySY, 1);
  assert.ok(Math.abs(idleBlend.hipRot) < 1e-9, '过渡淡入前不应残留跑步姿态');
  const legacy = ActionPose.poseFor({ moving: true, onGround: true, time: 0.02 });
  assert.equal(legacy.pose, 'run');
  finitePose(legacy);

  const jump = ActionPose.poseFor({ onGround: false, vy: -100 });
  assert.equal(jump.pose, 'jump');
  assert.equal(jump.stage, 'air');
  assert.equal(jump.frame, 'run');
  const fall = ActionPose.poseFor({ onGround: false, vy: 100 });
  assert.equal(fall.pose, 'fall');
  assert.equal(fall.frame, 'run');

  const dive = ActionPose.poseFor({ action: 'dive', actionTimer: 0.05, onGround: false });
  assert.equal(dive.pose, 'dive');
  assert.equal(dive.frame, 'punch');
  const dash = ActionPose.poseFor({ action: 'dash', actionTimer: 0.04 });
  assert.equal(dash.pose, 'dash');
  assert.equal(dash.frame, 'run');
  const fireBefore = ActionPose.poseFor({ action: 'fire', actionTimer: DATA.player.fire.windup - 0.001, onGround: true });
  assert.equal(fireBefore.pose, 'fire');
  assert.equal(fireBefore.stage, 'windup');
  assert.equal(fireBefore.frame, 'idle');
  const fireHit = ActionPose.poseFor({ action: 'fire', actionTimer: DATA.player.fire.windup, onGround: true });
  assert.equal(fireHit.stage, 'impact');
  const fireDone = ActionPose.poseFor({ action: 'fire', actionTimer: DATA.player.fire.windup + cfg.fireWindow, onGround: true });
  assert.equal(fireDone.stage, 'recover');
  assert.ok(Math.abs(fireDone.bodyRot) < 1e-6);
});

test('状态优先级（死亡 > 受击 > 攻击/技能）与减动效静止规则', () => {
  const dead = ActionPose.poseFor({ action: 'attack', actionTimer: 0.09, poseKind: 'dead', hurt: true, time: 1 });
  assert.equal(dead.pose, 'dead');
  assert.equal(dead.stage, 'hold');
  assert.equal(dead.frame, 'idle');
  assert.ok(dead.bodyRot < -30, '失败应倒地');
  const hurt = ActionPose.poseFor({ action: 'attack', actionTimer: 0.09, hurt: true, hurtRemaining: 0.28, time: 1 });
  assert.equal(hurt.pose, 'hurt');
  assert.equal(hurt.frame, 'idle');
  assert.ok(hurt.bodyRot < 0, '受击应后仰（负向）');
  const hurtDone = ActionPose.poseFor({ hurt: false, action: null, time: 1, onGround: true, moving: false });
  assert.equal(hurtDone.pose, 'idle');

  const idle = ActionPose.poseFor({ time: 1.7, reducedMotion: true });
  assert.equal(idle.pose, 'idle');
  assert.equal(idle.frame, 'idle');
  assert.equal(idle.rigY, 0);
  assert.equal(idle.bodyRot, 0);
  const combat = ActionPose.poseFor({ time: 1.7, combat: true, reducedMotion: true });
  assert.equal(combat.pose, 'combat');
  assert.equal(combat.rigY, 0);
  assert.equal(combat.bodyRot, ActionPose.config.combatLean);
  assert.equal(combat.bodySY, ActionPose.config.combatCrouch);
  const run = ActionPose.poseFor({ moving: true, time: 1.7, reducedMotion: true });
  assert.equal(run.pose, 'run');
  assert.equal(run.frame, 'runA');
  assert.equal(run.rigY, 0);
  assert.equal(run.bodyRot, 0);
  assert.equal(run.hipRot, ActionPose.config.leanRun);
  assert.equal(run.bodySX, 1);
  assert.equal(run.bodySY, 1);
  const step = DATA.player.combo[0];
  const windup = ActionPose.poseFor({ action: 'attack', actionTimer: step.windup * 0.5, comboIndex: 0, reducedMotion: true });
  assert.equal(windup.stage, 'windup');
  assert.equal(windup.frame, 'idle');
  assert.equal(windup.rigX, 0);
  const hit = ActionPose.poseFor({ action: 'attack', actionTimer: step.windup, comboIndex: 0, reducedMotion: true });
  assert.equal(hit.stage, 'impact');
  assert.equal(hit.frame, 'punch', '减动效命中帧仍是明确出拳帧');
  assert.equal(hit.rigX, 0, '减动效不做前冲位移');
  const hitSecond = ActionPose.poseFor({ action: 'attack', actionTimer: DATA.player.combo[1].windup, comboIndex: 1, reducedMotion: true });
  assert.equal(hitSecond.frame, 'punchB', '减动效第二段同样切到另一只手冲拳帧');
  const heavyHit = ActionPose.poseFor({ action: 'heavy', actionTimer: DATA.player.heavy.windup, reducedMotion: true });
  assert.equal(heavyHit.frame, 'kick', '减动效重击命中帧仍是踢腿帧');
  assert.equal(heavyHit.rigX, 0);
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

test('真实 action.js：待机浮动、敌人接近切战斗待机、远离/死亡敌人回到普通待机', () => {
  const { api, playerEl } = bootAction();
  const p = api.state.player;
  api.renderFrame();
  assert.equal(playerEl.dataset.pose, 'idle');
  assert.equal(playerEl.dataset.stage, 'loop');
  assert.equal(playerEl.dataset.frame, 'idle');
  assert.ok(api.getPlayerSpriteSrc().endsWith('/assets/baby/poses/idle.png') || api.getPlayerSpriteSrc() === ActionPose.frames.idle);

  api.state.time = 0.2;
  api.renderFrame();
  const y1 = parseFloat(playerEl.style.getPropertyValue('--rig-y'));
  api.state.time = 0.9;
  api.renderFrame();
  const y2 = parseFloat(playerEl.style.getPropertyValue('--rig-y'));
  assert.ok(Number.isFinite(y1) && Number.isFinite(y2) && Math.abs(y2 - y1) > 0.2, `待机上下浮动未写入 CSS 变量：${y1} → ${y2}`);

  const range = DATA.player.pose.combatRange;
  const far = api.spawnEnemy('basic', p.x + range + 40, { speed: 0, range: -100 });
  far.hp = 500;
  api.renderFrame();
  assert.equal(playerEl.dataset.pose, 'idle', '范围外敌人不应触发战斗待机');
  far.hp = 0;
  api.renderFrame();
  const near = api.spawnEnemy('basic', p.x + 110, { speed: 0, range: -100 });
  near.hp = 500;
  near.maxHp = 500;
  api.state.time = 0.3;
  api.renderFrame();
  assert.equal(playerEl.dataset.pose, 'combat');
  assert.equal(playerEl.dataset.frame, 'idle');
  assert.ok(parseFloat(playerEl.style.getPropertyValue('--body-sy')) < 1, '战斗待机应压低重心');
});

test('真实 action.js：普攻在 windup 帧命中，同帧切成挥拳帧且不改玩家坐标/伤害数值', () => {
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
  assert.equal(playerEl.dataset.frame, 'idle', '蓄力阶段仍显示待机帧');
  assert.ok(api.getPlayerSpriteSrc().endsWith('assets/baby/poses/idle.png'));
  assert.equal(p.x, x0, '出拳蓄力不应移动玩家坐标');

  api.update(0.03);
  api.renderFrame();
  assert.equal(enemy.hp, 500 - DATA.player.combo[0].damage, '到达 windup 时结算第一段伤害');
  assert.equal(playerEl.dataset.pose, 'punch1');
  assert.equal(playerEl.dataset.stage, 'impact', '命中的同一帧姿态应为出拳阶段');
  assert.equal(playerEl.dataset.frame, 'punch', '命中的同一帧切到侧视挥拳帧');
  assert.ok(api.getPlayerSpriteSrc().endsWith('assets/baby/poses/punch.png'), `挥拳帧素材未切换：${api.getPlayerSpriteSrc()}`);
  assert.equal(playerEl.style.getPropertyValue('--rig-x'), `${ActionPose.config.punchLunge[0].toFixed(2)}px`);
  assert.equal(playerEl.style.getPropertyValue('--body-rot'), `${ActionPose.config.punchLean[0].toFixed(2)}deg`);
  assert.equal(p.x, x0, '出拳前冲只是视觉偏移，不写回 p.x');
  assert.equal(p.hp, DATA.player.maxHp, '数值与生命不变');

  // 顿帧期间 updatePlayerAction 不前进，姿态保持出拳帧
  api.update(0.01);
  api.renderFrame();
  assert.equal(playerEl.dataset.stage, 'impact', '命中顿帧期间姿态应停在出拳帧');
  assert.equal(playerEl.dataset.frame, 'punch');

  // 敌人受击反馈变量与特效
  assert.ok(enemy.el.classList.contains('hit'), '命中后敌人应带受击类');
  const dx = parseFloat(enemy.el.style.getPropertyValue('--hit-dx'));
  assert.ok(Number.isFinite(dx) && dx > 0, `向右击退应写入正回弹位移：${dx}`);
  const effects = env.document.getElementById('effectLayer').children.map(el => el.className);
  assert.ok(effects.some(name => name.includes('impact-burst')), '命中应生成冲击特效');
  assert.ok(effects.some(name => name === 'punch-arc'), '普攻应生成拳风');
  assert.ok(effects.some(name => name === 'damage-number'), '命中应生成伤害数字');

  // 回弹衰减完成后变量归零
  for (let i = 0; i < 12; i++) api.update(0.05);
  api.renderFrame();
  assert.equal(enemy.el.style.getPropertyValue('--hit-dx'), '0.00px');
  assert.equal(enemy.el.classList.contains('hit'), false);
  assert.equal(p.x, x0, '整段普攻后玩家坐标仍保持原值');
});

test('真实 action.js：重击命中切到踢腿帧，生成踢腿弧光与重型伤害数字', () => {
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
  assert.equal(playerEl.dataset.frame, 'kick');
  assert.ok(api.getPlayerSpriteSrc().endsWith('assets/baby/poses/kick.png'));
  assert.equal(playerEl.style.getPropertyValue('--rig-x'), `${ActionPose.config.heavyLunge.toFixed(2)}px`);
  const effects = env.document.getElementById('effectLayer').children.map(el => el.className);
  assert.ok(effects.some(name => name === 'kick-arc'), '重击应生成踢腿弧光');
  assert.ok(effects.some(name => name.includes('impact-burst') && name.includes('heavy')), '重击应生成重型冲击');
  assert.ok(effects.some(name => name === 'damage-number heavy'), '重击伤害数字应使用重型样式');
  assert.ok(!effects.some(name => name.includes('punch-arc')), '重击不应再使用拳风');
});

test('真实 action.js：受击后仰、失败倒地，不改位置与伤害判定', () => {
  const { api, playerEl } = bootAction();
  const p = api.state.player;
  const x0 = p.x;
  api.hurtPlayer(5);
  api.renderFrame();
  assert.equal(p.hp, DATA.player.maxHp - 5);
  assert.equal(playerEl.dataset.pose, 'hurt');
  assert.equal(playerEl.dataset.stage, 'hold');
  assert.equal(playerEl.dataset.frame, 'idle');
  assert.ok(parseFloat(playerEl.style.getPropertyValue('--body-rot')) < 0);
  assert.equal(p.x, x0);
  api.update(DATA.player.pose.hurtTime + 0.05);
  api.renderFrame();
  assert.ok(!['hurt', 'dead'].includes(playerEl.dataset.pose), '受击时间结束后应恢复常规姿态');
  assert.equal(playerEl.dataset.pose, 'idle');

  api.state.status = 'lost';
  api.renderFrame();
  assert.equal(playerEl.dataset.pose, 'dead', '结算失败时渲染死亡倒地姿态');
  assert.equal(playerEl.dataset.frame, 'idle');
  assert.ok(parseFloat(playerEl.style.getPropertyValue('--body-rot')) < -30);
});

test('减动效集成：待机/战斗待机静态，普攻命中仍切到出拳帧但不前冲、不生成位移类特效', () => {
  const { env, api, playerEl } = bootAction({ reduced: true });
  const p = api.state.player;
  api.update(0.2);
  api.renderFrame();
  assert.equal(playerEl.dataset.pose, 'idle');
  assert.equal(playerEl.dataset.frame, 'idle');
  assert.equal(playerEl.style.getPropertyValue('--rig-y'), '0.00px');
  assert.equal(playerEl.style.getPropertyValue('--body-rot'), '0.00deg');

  const enemy = api.spawnEnemy('basic', p.x + 60, { speed: 0, range: -100 });
  enemy.hp = 500;
  enemy.maxHp = 500;
  api.tryAttack();
  api.update(DATA.player.combo[0].windup);
  api.renderFrame();
  assert.equal(playerEl.dataset.stage, 'impact');
  assert.equal(playerEl.dataset.frame, 'punch', '减动效命中帧仍有明确出拳帧');
  assert.equal(playerEl.style.getPropertyValue('--rig-x'), '0.00px', '减动效不出拳前冲');
  const after = env.document.getElementById('effectLayer').children.map(el => el.className);
  assert.ok(!after.some(name => name.includes('punch-arc') || name.includes('impact-burst')), '减动效不生成位移类命中特效');

  for (let i = 0; i < 20 && api.state.player.action; i++) api.update(0.05);
  assert.equal(api.state.player.action, null);
  api.tryDash();
  for (let i = 0; i < 4; i++) api.update(0.03);
  api.renderFrame();
  const effects = env.document.getElementById('effectLayer').children.map(el => el.className);
  assert.ok(!effects.some(name => name.includes('dash-ghost')), '减动效不应生成冲刺残影');
});

test('真实 action.js：跑步相位按实际位移推进，减速/加速同步，顶墙与顿帧不空转，切换过渡与尘土生效', () => {
  const { env, api, playerEl } = bootAction();
  const p = api.state.player;
  const cfg = ActionPose.config;
  const TAU = Math.PI * 2;
  p.x = 360;
  const startX = p.x;
  api.pressTouch('ArrowRight', 7);
  api.update(0.05);
  api.renderFrame();
  const dx1 = p.x - startX;
  assert.ok(dx1 > 0, '玩家应正常向右移动');
  assert.ok(Math.abs(p.runPhase - (dx1 / cfg.runStride) * TAU) < 1e-6, `步频相位应与实际位移同步：${p.runPhase}`);
  assert.ok(p.runBlend > 0 && p.runBlend <= 1, '起步阶段应有淡入混合值');
  assert.equal(playerEl.dataset.pose, 'run');
  assert.equal(playerEl.dataset.stage, 'loop');
  assert.match(playerEl.dataset.frame, /^run[A-D]$/);
  assert.ok(parseFloat(playerEl.style.getPropertyValue('--hip-rot')) > 0, '跑步前倾应写入髋轴变量');
  assert.ok(parseFloat(playerEl.style.getPropertyValue('--rig-y')) <= 0);
  assert.match(api.getPlayerSpriteSrc(), /run[A-D]\.png$/);

  // 减速 debuff：位移与步频同比变慢，相位仍严格等于 位移/步幅
  const xBeforeSlow = p.x;
  const phaseBeforeSlow = p.runPhase;
  p.slowUntil = api.state.time + 5;
  p.slowMul = 0.55;
  api.update(0.05);
  const slowDx = p.x - xBeforeSlow;
  const slowPhase = (((p.runPhase - phaseBeforeSlow) % TAU) + TAU) % TAU;
  assert.ok(slowDx < dx1 * 0.7, '减速状态位移应变慢');
  assert.ok(Math.abs(slowPhase - (slowDx / cfg.runStride) * TAU) < 1e-6, '减速时步频相位仍与实际位移同步');
  p.slowUntil = 0;

  // 移速强化 +10%：步频同比加快
  api.state.stats.moveSpeedMul = 1.1;
  const xBeforeFast = p.x;
  const phaseBeforeFast = p.runPhase;
  api.update(0.05);
  const fastDx = p.x - xBeforeFast;
  const fastPhase = (((p.runPhase - phaseBeforeFast) % TAU) + TAU) % TAU;
  assert.ok(fastDx > dx1 * 1.05, '移速强化应提高位移');
  assert.ok(Math.abs(fastPhase - (fastDx / cfg.runStride) * TAU) < 1e-6, '加速时步频相位仍与实际位移同步');
  api.state.stats.moveSpeedMul = 1;

  // 顿帧期间 updatePlayer 不执行，相位冻结
  const phaseBeforeStop = p.runPhase;
  const xBeforeStop = p.x;
  api.state.hitstop = 0.1;
  api.update(0.04);
  assert.ok(Math.abs(p.runPhase - phaseBeforeStop) < 1e-9, '顿帧期间跑步相位应冻结');
  assert.equal(p.x, xBeforeStop);
  api.state.hitstop = 0;

  // 顶到边界没有实际位移时不再原地踏步
  p.x = DATA.arena.maxX;
  p.runBlend = 1;
  const wallPhase = p.runPhase;
  api.update(0.05);
  assert.equal(p.x, DATA.arena.maxX);
  assert.ok(Math.abs(p.runPhase - wallPhase) < 1e-9, '顶墙无位移时步频相位不应推进');

  // 跨过触地相位点生成尘土特效
  p.x = 700;
  p.runPhase = Math.PI - 0.08;
  p.runBlend = 1;
  const effects = env.document.getElementById('effectLayer');
  const dustBefore = effects.children.filter(el => String(el.className).includes('run-dust')).length;
  api.update(0.02);
  const dustAfter = effects.children.filter(el => String(el.className).includes('run-dust')).length;
  assert.ok(dustAfter > dustBefore, '跨过触地步点应生成跑步尘土');

  // 松开方向后混合值平滑回落，最后回到待机
  api.releaseTouch(7);
  api.update(0.02);
  assert.ok(p.runBlend < 1 && p.runBlend > 0, '停下后跑步混合值应平滑衰减而非瞬切');
  api.update(0.2);
  assert.equal(p.runBlend, 0);
  api.renderFrame();
  assert.equal(playerEl.dataset.pose, 'idle');

  // 反向输入触发转向刹车，且不会写回坐标逻辑
  api.pressTouch('ArrowRight', 9);
  api.update(0.1);
  api.releaseTouch(9);
  api.pressTouch('ArrowLeft', 10);
  api.update(0.01);
  assert.equal(p.facing, -1);
  assert.ok(p.runTurn > 0, '转向应触发刹车倾角计时');
  api.update(0.2);
  assert.equal(p.runTurn, 0, '刹车倾角应随时间衰减');
  api.releaseTouch(10);
});

test('真实 action.js：二段跳在起跳同帧于脚下生成气流特效，普通跳/未解锁/次数用尽/减动效不触发', () => {
  const { env, api } = bootAction();
  const p = api.state.player;
  const effects = env.document.getElementById('effectLayer');
  const jets = () => effects.children.filter(el => String(el.className).split(' ').includes('jump-jet'));

  // 一段跳：不触发气流
  api.pressTouch('Jump', 1);
  api.update(0.016);
  api.releaseTouch(1);
  assert.equal(p.jumps, 1);
  assert.equal(jets().length, 0, '一段跳不应生成二段跳气流');

  // 未解锁二段跳：空中再按跳不能起跳，也不生成气流
  api.pressTouch('Jump', 2);
  api.update(0.016);
  api.releaseTouch(2);
  assert.equal(p.jumps, 1, '未解锁二段跳时空中不能再次起跳');
  assert.equal(jets().length, 0, '未解锁二段跳不应生成气流');

  // 落地并解锁二段跳
  p.y = DATA.arena.groundY;
  p.vy = 0;
  p.onGround = true;
  p.jumps = 0;
  p.jumpBuffer = 0;
  api.update(0.016);
  api.state.stats.doubleJump = true;
  api.pressTouch('Jump', 3);
  api.update(0.016);
  api.releaseTouch(3);
  assert.equal(p.jumps, 1);
  assert.equal(jets().length, 0, '解锁后的一段跳仍不应误播二段跳气流');

  // 二段跳：起跳同一帧生成一次，位于触发时的脚底
  const before = { x: p.x, y: p.y };
  api.pressTouch('Jump', 4);
  api.update(0.016);
  api.releaseTouch(4);
  assert.equal(p.jumps, 2, '二段跳应消耗第二次跳跃');
  assert.equal(p.jumpBuffer, 0);
  const spawned = jets();
  assert.equal(spawned.length, 1, '二段跳应在起跳同一帧生成一次气流特效');
  const jet = spawned[0];
  assert.equal(jet.style.left, `${before.x}px`, '气流应生成在角色脚下 x');
  assert.equal(jet.style.top, `${before.y + 2}px`, '气流应生成在角色脚底');
  const parts = jet.children.map(el => String(el.className));
  assert.equal(parts.filter(name => name === 'jet-ring').length, 1, '应包含内层空气环');
  assert.equal(parts.filter(name => name === 'jet-ring r2').length, 1, '应包含外层空气环');
  assert.equal(parts.filter(name => name.startsWith('jet-streak')).length, 4, '应包含四道气流');

  // 两次跳跃用尽后空中再按跳不触发
  api.pressTouch('Jump', 5);
  api.update(0.016);
  api.releaseTouch(5);
  assert.equal(p.jumps, 2);
  assert.equal(jets().length, 1, '跳跃次数用尽后不应重复生成气流');

  // 落地重置后新一轮二段跳再次生成
  p.y = DATA.arena.groundY;
  p.vy = 0;
  p.onGround = true;
  p.jumps = 0;
  p.jumpBuffer = 0;
  api.update(0.016);
  api.pressTouch('Jump', 6);
  api.update(0.016);
  api.releaseTouch(6);
  api.pressTouch('Jump', 7);
  api.update(0.016);
  api.releaseTouch(7);
  assert.equal(p.jumps, 2);
  assert.equal(jets().length, 2, '落地后新一轮二段跳应再次生成气流');

  // 减少动态效果：不生成气流
  const calm = bootAction({ reduced: true });
  calm.api.state.stats.doubleJump = true;
  calm.api.pressTouch('Jump', 11);
  calm.api.update(0.016);
  calm.api.releaseTouch(11);
  calm.api.pressTouch('Jump', 12);
  calm.api.update(0.016);
  calm.api.releaseTouch(12);
  assert.equal(calm.api.state.player.jumps, 2, '减动效下二段跳玩法本身不受影响');
  const calmJets = calm.env.document.getElementById('effectLayer').children.filter(el => String(el.className).includes('jump-jet'));
  assert.equal(calmJets.length, 0, '减动效下不生成二段跳气流');
});

test('真实 action.js：普攻三连左右手交替，第 1/3 段 punch、第 2 段 punchB，伤害不变', () => {
  const { api, playerEl } = bootAction();
  const p = api.state.player;
  p.x = 360;
  const enemy = api.spawnEnemy('basic', p.x + 62, { speed: 0, range: -100 });
  enemy.hp = 500;
  enemy.maxHp = 500;
  api.state.time = 0.4;
  api.tryAttack();
  api.update(DATA.player.combo[0].windup);
  api.renderFrame();
  assert.equal(playerEl.dataset.pose, 'punch1');
  assert.equal(playerEl.dataset.frame, 'punch');
  assert.ok(api.getPlayerSpriteSrc().endsWith('assets/baby/poses/punch.png'));
  const hpAfterFirst = enemy.hp;

  api.state.hitstop = 0;
  api.tryAttack();
  assert.equal(p.queuedCombo, true);
  api.update(DATA.player.combo[0].recover + 0.005);
  assert.equal(p.action, 'attack');
  assert.equal(p.comboIndex, 1, '收拳后应接上第二段');
  api.update(DATA.player.combo[1].windup);
  api.renderFrame();
  assert.equal(playerEl.dataset.pose, 'punch2');
  assert.equal(playerEl.dataset.frame, 'punchB', '第二段应切到另一只手冲拳帧');
  assert.ok(api.getPlayerSpriteSrc().endsWith('assets/baby/poses/punchB.png'), `第二段素材异常：${api.getPlayerSpriteSrc()}`);
  assert.equal(enemy.hp, hpAfterFirst - DATA.player.combo[1].damage);

  api.state.hitstop = 0;
  enemy.x = p.x + 60;
  api.tryAttack();
  api.update(DATA.player.combo[1].recover + 0.005);
  assert.equal(p.comboIndex, 2, '收拳后应接上第三段');
  api.update(DATA.player.combo[2].windup);
  api.renderFrame();
  assert.equal(playerEl.dataset.pose, 'punch3');
  assert.equal(playerEl.dataset.frame, 'punch', '第三段回到第一只手（左-右-左交替）');
  assert.equal(enemy.hp, hpAfterFirst - DATA.player.combo[1].damage - DATA.player.combo[2].damage);
});

test('资源与结构契约：固定画布关键帧、脚本顺序、素材尺寸与模式 A 隔离', () => {
  const html = fs.readFileSync(path.join(SRC, 'action.html'), 'utf8');
  const dataAt = html.indexOf('js/action-data.js');
  const logicAt = html.indexOf('js/action-logic.js');
  const poseAt = html.indexOf('js/action-pose.js');
  const actionAt = html.indexOf('js/action.js');
  assert.ok(dataAt > 0 && logicAt > dataAt && poseAt > logicAt && actionAt > poseAt, 'action-pose.js 必须晚于 action-data/logic 且早于 action.js');

  assert.deepEqual(Object.keys(ActionPose.frames).sort(), ['idle', 'kick', 'punch', 'punchB', 'run', 'runA', 'runB', 'runC', 'runD']);
  assert.deepEqual([...ActionPose.runFrames], ['runA', 'runB', 'runC', 'runD']);
  assert.deepEqual({ ...ActionPose.frameCanvas }, { width: 176, height: 152, anchorX: 88, groundY: 144, figureHeight: 128, exportScale: 2 });
  for (const [key, rel] of Object.entries(ActionPose.frames)) {
    assert.ok(rel.startsWith('assets/baby/poses/'), `${key} 路径应在 assets/baby/poses/ 下`);
    const file = path.join(SRC, rel);
    assert.ok(fs.existsSync(file), `缺少 ${rel}`);
    const buf = fs.readFileSync(file);
    assert.equal(buf.subarray(1, 4).toString('latin1'), 'PNG');
    assert.equal(buf.readUInt32BE(16), 352, `${rel} 宽度应为 352（2x）`);
    assert.equal(buf.readUInt32BE(20), 304, `${rel} 高度应为 304（2x）`);
    assert.equal(buf[25], 6, `${rel} 应为 RGBA 透明底`);
    assert.ok(buf.length < 100 * 1024, `${rel} 体积应 < 100KB`);
  }
  assert.ok(!fs.existsSync(path.join(SRC, 'assets', 'baby', 'poses', 'run-b.png')), '不得保留镜像下半身的跑步帧');
  assert.ok(!fs.existsSync(path.join(SRC, 'assets', 'baby', 'body.png')), '旧分件躯干素材已移除');
  assert.ok(!fs.existsSync(path.join(SRC, 'assets', 'baby', 'arm.png')), '旧分件手臂素材已移除');
  assert.ok(!fs.existsSync(path.join(ROOT, 'tools', 'prep-baby-rig.py')), '旧分件脚本已移除');
  assert.ok(fs.existsSync(path.join(ROOT, 'tools', 'prep-baby-poses.py')), '缺少关键帧加工脚本 prep-baby-poses.py');
  assert.ok(fs.existsSync(path.join(SRC, 'assets', 'baby', 'README.md')));
  for (const name of ['idle.jpg', 'run.jpg', 'punch.jpg', 'kick.jpg', 'run-cycle.png', 'run-alt.png', 'punch-alt.png']) {
    assert.ok(fs.existsSync(path.join(SRC, 'assets', 'source-baby-poses', name)), `缺少参考图 source-baby-poses/${name}`);
  }
  for (const name of ['run-alt.png', 'punch-alt.png']) {
    const buf = fs.readFileSync(path.join(SRC, 'assets', 'source-baby-poses', name));
    assert.equal(buf.readUInt32BE(16), 512, `${name} 应为 512 宽基准编辑图`);
    assert.equal(buf.readUInt32BE(20), 512, `${name} 应为 512 高基准编辑图`);
  }
  const poseFile = rel => fs.readFileSync(path.join(SRC, 'assets', 'baby', 'poses', rel));
  assert.notDeepEqual(poseFile('runC.png'), poseFile('runA.png'), 'runC 对侧跨步帧不得与 runA 相同');
  assert.notDeepEqual(poseFile('punchB.png'), poseFile('punch.png'), 'punchB 另一只手冲拳帧不得与 punch 相同');
  const prep = fs.readFileSync(path.join(ROOT, 'tools', 'prep-baby-poses.py'), 'utf8');
  assert.ok(prep.includes('harmonize_run_c_feet') && prep.includes('_scale_masked'), 'prep-baby-poses.py 应包含 runC 双脚比例校正');
  assert.ok(prep.includes('"runC": {"source": "run-alt.png"') && prep.includes('"punchB": {"source": "punch-alt.png"'), 'runC/punchB 来源规格应保持');

  const js = fs.readFileSync(path.join(SRC, 'js', 'action.js'), 'utf8');
  assert.ok(js.includes("className = 'player-rig'") && js.includes("className = 'rig-body-wrap'") && js.includes("className = 'player-sprite'"));
  assert.ok(js.includes("className = 'rig-lean'") && js.includes("className = 'player-shadow'"), 'action.js 应包含髋轴与独立地面阴影节点');
  assert.ok(js.includes("'run-dust'"), 'action.js 应生成跑步尘土特效');
  assert.ok(js.includes('spawnJumpJet') && js.includes("'jump-jet'") && js.includes('const airJump = p.jumps > 0'), 'action.js 应在二段跳时生成气流特效');
  assert.ok(js.includes('updateRunVisual') && js.includes('runPhase'), '跑步相位应基于实际位移的视觉状态');
  assert.ok(js.includes("'kick-arc'"), 'action.js 应生成踢腿弧光');
  assert.ok(js.includes('getPlayerSpriteSrc'));
  assert.ok(!js.includes('assets/baby/body.png') && !js.includes('assets/baby/arm.png'), 'action.js 不应再引用旧分件素材');
  assert.ok(!js.includes("rig-arm"), 'action.js 不应再包含旧手臂骨架');
  assert.ok(!js.includes("playerEl.innerHTML = '<img src=\"assets/baby-glance.png\""), '模式 B 主角不再使用背侧静态图');
  assert.ok(fs.readFileSync(path.join(SRC, 'js', 'game.js'), 'utf8').includes('baby-glance.png'), '模式 A 仍引用原图');
  assert.ok(fs.existsSync(path.join(SRC, 'assets', 'baby-glance.png')));
  assert.ok(fs.existsSync(path.join(SRC, 'assets', 'baby.png')), '原始 baby.png 保留作为加工源');

  const css = fs.readFileSync(path.join(SRC, 'css', 'action.css'), 'utf8');
  for (const token of ['.player-rig', '.rig-lean', '.player-shadow', '.rig-body-wrap', '.player-sprite', '.run-dust', '.jump-jet', '.jet-ring', '.jet-streak', '@keyframes jetRing', '@keyframes jetStreak', '.kick-arc', '.enemy-figure', '@keyframes punchArc', '@keyframes kickArc', '@keyframes impactPop', '@keyframes enemyDown', '@keyframes ghostFade', '@keyframes runDust', '--hip-rot', '.damage-number.heavy', 'url(../assets/baby/poses/run.png)']) {
    assert.ok(css.includes(token), `action.css 缺少 ${token}`);
  }
  const spriteRule = css.match(/\.player \.player-sprite \{([^}]*)\}/);
  assert.ok(spriteRule, 'action.css 缺少 .player .player-sprite 规则');
  assert.match(spriteRule[1], /width:\s*176px;/, '关键帧显示宽度应为 176px');
  assert.match(spriteRule[1], /height:\s*152px;/, '关键帧显示高度应为 152px');
  assert.match(spriteRule[1], /bottom:\s*-8px;/, '关键帧需下移 8px 使脚底基准点对齐 p.y');
  assert.ok(!css.includes('body.png') && !css.includes('rig-arm') && !css.includes('--arm-rot'), 'action.css 不应残留旧骨架引用');
  const reduceStart = css.search(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
  assert.ok(reduceStart > 0);
  const reduceBlock = css.slice(reduceStart);
  assert.match(reduceBlock, /\.enemy\.hit-heavy img \{[^}]*filter:/, '减动效下重击受击保留静态高亮');
  assert.match(reduceBlock, /\.player\.hurt img \{[^}]*filter:/, '减动效下主角受击保留静态高亮');
  assert.match(reduceBlock, /\.jump-jet \{ display: none; \}/, '减动效下应隐藏二段跳气流');
});
