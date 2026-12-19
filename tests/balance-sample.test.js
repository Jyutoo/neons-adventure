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
