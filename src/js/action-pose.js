(function (root) {
  /**
   * 模式 B 奶娃姿态纯函数：把 p.action / actionTimer 与现有战斗时间轴换算成
   * 骨架关节变量，供 action.js 的 render() 写入 CSS 变量。
   *
   * 约定：
   * - 不读写 DOM，不修改任何战斗状态；只输出视觉量（角度/像素/缩放）。
   * - 出拳命中帧沿用 DATA.player.combo[i].windup，重击/音波同理；stage 在
   *   actionTimer >= windup 的同一帧进入 'impact'，与 resolveAttackHit 同步。
   * - 所有位移只作用在 .player-rig / .rig-* 视觉层，不回写 p.x / 命中框。
   */
  const DEFAULT_POSE = Object.freeze({
    hurtTime: 0.28,
    idleSpeed: 2.4,
    runSpeed: 11,
    runBounce: 3,
    leanRun: 7,
    punchHold: 0.055,
    heavyHold: 0.09,
    fireHold: 0.1,
    fireWindow: 0.35,
    punchAngles: [-92, -102, -116],
    punchReach: [14, 16, 22],
    punchLunge: [5, 7, 10],
    punchLean: [7, 9, 13],
    heavyAngle: -114,
    heavyReach: 24,
    heavyLunge: 12,
    heavyLean: 14,
    hurtLean: -11,
    hurtRecoil: -5
  });

  function clamp01(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(1, n));
  }

  function smooth(t) {
    const v = clamp01(t);
    return v * v * (3 - 2 * v);
  }

  function createPose(DATA) {
    const player = DATA.player;
    const cfg = { ...DEFAULT_POSE, ...(player.pose || {}) };
    const combo = player.combo;
    const heavy = player.heavy;
    const fire = player.fire;

    function rest(overrides = {}) {
      return {
        armRot: 0, armX: 0, armY: 0, armScale: 1,
        bodyRot: 0, bodyX: 0, bodyY: 0, bodySX: 1, bodySY: 1,
        rigX: 0, rigY: 0,
        ...overrides
      };
    }

    function finish(pose, stage, progress, values) {
      return {
        pose, stage, progress: clamp01(progress),
        ...rest(values)
      };
    }

    function punchPose(actionTimer, index, reducedMotion) {
      const step = combo[Math.max(0, Math.min(combo.length - 1, index))];
      const windup = Math.max(0.001, step.windup);
      const recover = Math.max(0.001, step.recover);
      const hold = Math.max(0.001, cfg.punchHold);
      const angle = cfg.punchAngles[index] ?? cfg.punchAngles[0];
      const reach = cfg.punchReach[index] ?? cfg.punchReach[0];
      const lunge = cfg.punchLunge[index] ?? cfg.punchLunge[0];
      const lean = cfg.punchLean[index] ?? cfg.punchLean[0];
      const pose = `punch${index + 1}`;
      const strike = { armRot: angle, armX: reach, armScale: 1.12, bodyRot: lean, rigX: lunge, bodySX: 1.03, bodySY: 0.97 };

      if (actionTimer < windup) {
        const t = clamp01(actionTimer / windup);
        const w = reducedMotion ? 1 : smooth(t);
        return finish(pose, 'windup', t, {
          armRot: 16 * w, armX: reducedMotion ? 0 : -5 * w, armScale: 0.96,
          bodyRot: reducedMotion ? 0 : -4 * w, rigX: reducedMotion ? 0 : -2 * w,
          bodySY: reducedMotion ? 1 : 1 - 0.02 * w
        });
      }
      if (actionTimer < windup + hold) {
        const t = clamp01((actionTimer - windup) / hold);
        return finish(pose, 'impact', t, reducedMotion
          ? { armRot: angle, armX: 0, armScale: 1.08, bodyRot: lean }
          : strike);
      }
      const t = clamp01((actionTimer - windup - hold) / recover);
      const k = reducedMotion ? 0 : 1 - smooth(t);
      return finish(pose, 'recover', t, {
        armRot: angle * k, armX: reach * k, armScale: 1 + 0.12 * k,
        bodyRot: lean * k, rigX: lunge * k,
        bodySX: 1 + 0.03 * k, bodySY: 1 - 0.03 * k
      });
    }

    function heavyPose(actionTimer, reducedMotion) {
      const windup = Math.max(0.001, heavy.windup);
      const recover = Math.max(0.001, heavy.recover);
      const hold = Math.max(0.001, cfg.heavyHold);
      const pose = 'heavy';
      const strike = {
        armRot: cfg.heavyAngle, armX: cfg.heavyReach, armScale: 1.16,
        bodyRot: cfg.heavyLean, rigX: cfg.heavyLunge, bodySX: 1.04, bodySY: 0.94
      };
      if (actionTimer < windup) {
        const t = clamp01(actionTimer / windup);
        const w = reducedMotion ? 1 : smooth(t);
        return finish(pose, 'windup', t, {
          armRot: 22 * w, armX: reducedMotion ? 0 : -6 * w, armScale: 0.94,
          bodyRot: reducedMotion ? 0 : -7 * w, rigX: reducedMotion ? 0 : -3 * w,
          bodySX: 1 + 0.02 * w, bodySY: 1 - 0.05 * w
        });
      }
      if (actionTimer < windup + hold) {
        const t = clamp01((actionTimer - windup) / hold);
        return finish(pose, 'impact', t, reducedMotion
          ? { armRot: cfg.heavyAngle, armX: 0, armScale: 1.1, bodyRot: cfg.heavyLean }
          : strike);
      }
      const t = clamp01((actionTimer - windup - hold) / recover);
      const k = reducedMotion ? 0 : 1 - smooth(t);
      return finish(pose, 'recover', t, {
        armRot: cfg.heavyAngle * k, armX: cfg.heavyReach * k, armScale: 1 + 0.16 * k,
        bodyRot: cfg.heavyLean * k, rigX: cfg.heavyLunge * k,
        bodySX: 1 + 0.04 * k, bodySY: 1 - 0.06 * k
      });
    }

    function firePose(actionTimer, reducedMotion) {
      const windup = Math.max(0.001, fire.windup);
      const hold = Math.max(0.001, cfg.fireHold);
      const recover = Math.max(0.001, cfg.fireWindow - hold);
      const pose = 'fire';
      if (actionTimer < windup) {
        const t = clamp01(actionTimer / windup);
        const w = reducedMotion ? 1 : smooth(t);
        return finish(pose, 'windup', t, {
          armRot: 18 * w, armX: reducedMotion ? 0 : -4 * w,
          bodyRot: reducedMotion ? 0 : -8 * w,
          bodySX: 1 + 0.07 * w, bodySY: 1 - 0.04 * w
        });
      }
      if (actionTimer < windup + hold) {
        const t = clamp01((actionTimer - windup) / hold);
        return finish(pose, 'impact', t, {
          armRot: -26, armX: reducedMotion ? 0 : -4,
          bodyRot: reducedMotion ? 4 : 10, rigX: reducedMotion ? 0 : 4,
          bodySX: 0.94, bodySY: 1.05
        });
      }
      const t = clamp01((actionTimer - windup - hold) / recover);
      const k = reducedMotion ? 0 : 1 - smooth(t);
      return finish(pose, 'recover', t, {
        armRot: -26 * k, bodyRot: 10 * k, rigX: 4 * k,
        bodySX: 1 - 0.06 * k, bodySY: 1 + 0.05 * k
      });
    }

    function poseFor(input = {}) {
      const action = input.action || null;
      const timer = Math.max(0, Number(input.actionTimer) || 0);
      const time = Math.max(0, Number(input.time) || 0);
      const reducedMotion = Boolean(input.reducedMotion);
      const kind = input.poseKind || null;

      // 结算/死亡优先于一切；受击次之（只改视觉，不打断 actionTimer）。
      if (input.dead || kind === 'dead') {
        return finish('dead', 'hold', 1, {
          armRot: 26, armScale: 0.95, bodyRot: -62, bodyY: 2,
          bodySX: 1.04, bodySY: 0.78
        });
      }
      if (input.hurt) {
        const remaining = Number.isFinite(input.hurtRemaining) ? Math.max(0, input.hurtRemaining) : cfg.hurtTime;
        const k = reducedMotion ? 1 : clamp01(remaining / Math.max(0.001, cfg.hurtTime));
        return finish('hurt', 'hold', k, {
          armRot: 22 * k, armX: reducedMotion ? 0 : -4 * k,
          bodyRot: cfg.hurtLean * k, rigX: reducedMotion ? 0 : cfg.hurtRecoil * k,
          bodySX: 1 + 0.04 * k, bodySY: 1 - 0.07 * k
        });
      }

      if (action === 'attack') {
        const index = Math.max(0, Math.min(2, Math.floor(Number(input.comboIndex) || 0)));
        return punchPose(timer, index, reducedMotion);
      }
      if (action === 'heavy') return heavyPose(timer, reducedMotion);
      if (action === 'fire') return firePose(timer, reducedMotion);
      if (action === 'dive') {
        const t = clamp01(timer / 0.25);
        return finish('dive', 'active', t, reducedMotion
          ? { armRot: -120, bodyRot: 8 }
          : {
              armRot: -146, armX: 4, armScale: 1.1,
              bodyRot: 12, bodySX: 0.97, bodySY: 1.05, rigX: 3
            });
      }
      if (action === 'dash') {
        const duration = Math.max(0.001, Number(player.dashDuration) || 0.16);
        const t = clamp01(timer / duration);
        return finish('dash', 'active', t, reducedMotion
          ? { armRot: -18, bodyRot: 12 }
          : { armRot: -34, armX: -2, bodyRot: 18, bodySX: 1.07, bodySY: 0.93 });
      }

      if (input.onGround === false) {
        if (Number(input.vy) < 0) {
          return finish('jump', 'air', 1, { armRot: -42, bodyRot: -4, bodySX: 0.97, bodySY: 1.04 });
        }
        return finish('fall', 'air', 1, { armRot: -18, bodyRot: 3, bodySX: 1.02, bodySY: 0.98 });
      }

      if (input.moving) {
        if (reducedMotion) {
          return finish('run', 'loop', 0, { armRot: -12, bodyRot: cfg.leanRun, bodySX: 1.02 });
        }
        const phase = time * cfg.runSpeed;
        const stride = Math.sin(phase);
        const lift = Math.abs(stride);
        return finish('run', 'loop', (stride + 1) / 2, {
          armRot: -stride * 24 - 4,
          bodyRot: cfg.leanRun,
          bodySX: 1 + lift * 0.02,
          bodySY: 1 + lift * 0.025,
          rigY: -lift * cfg.runBounce
        });
      }

      if (reducedMotion) return finish('idle', 'loop', 0, {});
      const phase = time * cfg.idleSpeed;
      const breath = Math.sin(phase);
      return finish('idle', 'loop', (breath + 1) / 2, {
        armRot: Math.sin(phase + 0.5) * 3,
        bodyY: breath * 1.2,
        bodySX: 1 + breath * 0.008,
        bodySY: 1 - breath * 0.012
      });
    }

    /**
     * 敌人受击视觉回弹：age 为命中后经过的秒数，power 0..1 由击退强度归一化。
     * 只输出给 .enemy-figure 的 CSS 变量；方向为世界方向（+1 向右）。
     */
    function hitRecoil(age, power = 0.3, direction = 1, options = {}) {
      const p = clamp01(power);
      const dir = Number(direction) < 0 ? -1 : 1;
      const duration = 0.16 + 0.08 * p;
      const neutral = { active: false, dx: 0, rot: 0, sx: 1, sy: 1, duration };
      if (options.reducedMotion) return neutral;
      const a = Number(age);
      if (!Number.isFinite(a) || a < 0 || a >= duration) return neutral;
      const t = a / duration;
      const k = (1 - t) * (1 - t);
      const resist = clamp01(options.resist);
      const weight = 0.35 + 0.65 * (options.resist === undefined ? 1 : resist);
      return {
        active: true,
        duration,
        dx: dir * (6 + 12 * p) * weight * k,
        rot: dir * (4 + 7 * p) * k,
        sx: 1 + 0.07 * p * k,
        sy: 1 - 0.10 * p * k
      };
    }

    return { poseFor, hitRecoil, config: cfg };
  }

  if (typeof module === 'object' && module.exports) module.exports = createPose(require('./action-data.js'));
  else root.ActionPose = createPose(root.ACTION_DATA);
})(typeof window !== 'undefined' ? window : globalThis);
