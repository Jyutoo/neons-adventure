'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const sample = require('../tools/balance-sample');

test('抽样配置能从前面两种玩法的首通预算买到，且不会提前强化锁定角色', () => {
  for (const level of [1, 2, 3, 6, 7, 9, 10, 11, 12]) {
    const { cost, budget } = sample.build(level);
    assert.ok(cost <= budget);
  }
  assert.equal(sample.build(7).cost, 1450);
  assert.equal(sample.build(12).cost, 5950);
});

test('相同输入可复现完整对局的结算，未注入胜利', () => {
  for (const mode of ['tower', 'action']) {
    const first = sample.play(mode, 1, 1234);
    assert.deepEqual(sample.play(mode, 1, 1234), first);
    assert.ok(['won', 'lost'].includes(first.status));
    assert.ok(first.seconds > 5 && first.kills > 0);
    assert.equal(first.reward, first.status === 'won' ? 50 : 0);
  }
});

test('单模式路线不使用另一种玩法的货币和解锁，主动打法输入可复现', () => {
  const later = sample.build(12, 'tower');
  assert.equal(later.budget, 3575);
  assert.ok(later.cost <= later.budget);
  const actionOnly = sample.build(12, 'action');
  assert.equal(actionOnly.budget, 3575);
  assert.ok(actionOnly.cost < later.cost);
  const options = { solo: true, tactics: true };
  const a = sample.play('action', 3, 1234, options);
  assert.equal(a.cost, 100);
  assert.deepEqual(a, sample.play('action', 3, 1234, options));
  assert.ok(Number.isFinite(a.bossDamage) && a.status !== 'playing');
});

test('连战脚本用实际输入通过四场，分段用时与纪录相符，没有奶币或星级收益', () => {
  const run = sample.play('rush', 12, 1234, { tactics: true });
  assert.equal(run.status, 'won');
  assert.equal(run.reward, 0);
  assert.equal(run.stars, 0);
  assert.equal(run.cost, 0);
  assert.equal(run.splits.length, 4);
  assert.ok(run.splits.every(ms => ms > 1000));
  assert.equal(run.bestMs, run.splits.reduce((a, b) => a + b, 0));
});

test('延迟读招只改变横版主动反应时间，保留同一存档预算与输入策略', () => {
  const base = { tactics: true, solo: true };
  const fast = sample.play('action', 12, 1234, base);
  const slow = sample.play('action', 12, 1234, { ...base, late: true });
  assert.equal(slow.cost, fast.cost);
  assert.equal(slow.late, true);
  assert.ok(slow.bossDamage > fast.bossDamage);
});
