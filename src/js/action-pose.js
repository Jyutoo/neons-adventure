(function (root) {
  /**
   * 模式 B 奶娃关键帧姿态纯函数：把 p.action / actionTimer 与现有战斗时间轴换算成
   * 固定画布关键帧（frame）和根节点视觉量，供 action.js 的 render() 写入 DOM/CSS 变量。
   *
   * 约定：
   * - 不读写 DOM，不修改任何战斗状态；只输出视觉量（帧名/像素/角度/缩放）。
   * - 出拳命中帧沿用 DATA.player.combo[i].windup，重击/音波同理；stage 在
   *   actionTimer >= windup 的同一帧进入 'impact'（frame 同时切到 punch/kick），与 resolveAttackHit 同步。
   * - rigX 沿角色朝向为正，所有位移只作用在 .player-rig / .rig-body-wrap 视觉层，
   *   不回写 p.x / 命中框。
   * - frame 为 ActionPose.frames 的键：idle / run（冲刺与空中回退）/ runA–runD（跑步循环）/
   *   punch / punchB（普攻左右手交替冲拳）/ kick；关键帧 PNG 统一 176×152 CSS 画布，
   *   脚底基准点 (88, 144)、角色面朝右。
   */
  const FRAMES = Object.freeze({
    idle: 'assets/baby/poses/idle.png',
    run: 'assets/baby/poses/run.png',
    runA: 'assets/baby/poses/runA.png',
    runB: 'assets/baby/poses/runB.png',
    runC: 'assets/baby/poses/runC.png',
    runD: 'assets/baby/poses/runD.png',
    punch: 'assets/baby/poses/punch.png',
    punchB: 'assets/baby/poses/punchB.png',
    kick: 'assets/baby/poses/kick.png'
  });

  const RUN_FRAMES = Object.freeze(['runA', 'runB', 'runC', 'runD']);
  const TAU = Math.PI * 2;

  const FRAME_CANVAS = Object.freeze({
    width: 176,
    height: 152,
    anchorX: 88,
    groundY: 144,
    figureHeight: 128,
    exportScale: 2
  });

  const DEFAULT_POSE = Object.freeze({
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

    function finish(pose, stage, progress, values = {}) {
      return {
        pose,
        stage,
        progress: clamp01(progress),
        frame: 'idle',
        rigX: 0,
        rigY: 0,
        bodyRot: 0,
        hipRot: 0,
        bodySX: 1,
        bodySY: 1,
        ...values
      };
    }

    function punchPose(timer, index, reduced) {
      const step = combo[Math.max(0, Math.min(combo.length - 1, index))];
      const windup = Math.max(0.001, step.windup);
      const recover = Math.max(0.001, step.recover);
      const hold = Math.max(0.001, cfg.punchHold);
      const lunge = cfg.punchLunge[index] ?? cfg.punchLunge[0];
      const lean = cfg.punchLean[index] ?? cfg.punchLean[0];
      const squash = cfg.punchSquash[index] ?? cfg.punchSquash[0];
      const pose = `punch${index + 1}`;
      const hitFrame = index % 2 === 0 ? 'punch' : 'punchB';

      if (timer < windup) {
        const t = clamp01(timer / windup);
        const w = reduced ? 1 : smooth(t);
        return finish(pose, 'windup', t, {
          frame: 'idle',
          bodyRot: reduced ? 0 : -5 * w,
          rigX: reduced ? 0 : -3 * w,
          bodySX: 1 + 0.02 * w,
          bodySY: 1 - 0.03 * w
        });
      }
      if (timer < windup + hold) {
        const t = clamp01((timer - windup) / hold);
        return finish(pose, 'impact', t, {
          frame: hitFrame,
          bodyRot: lean,
          rigX: reduced ? 0 : lunge,
          bodySX: 1 + squash,
          bodySY: 1 - squash
        });
      }
      const t = clamp01((timer - windup - hold) / recover);
      const k = reduced ? 0 : 1 - smooth(t);
      return finish(pose, 'recover', t, {
        frame: t < 0.55 ? hitFrame : 'idle',
        bodyRot: lean * k,
        rigX: lunge * k,
        bodySX: 1 + squash * k,
        bodySY: 1 - squash * k
      });
    }

    function heavyPose(timer, reduced) {
      const windup = Math.max(0.001, heavy.windup);
      const recover = Math.max(0.001, heavy.recover);
      const hold = Math.max(0.001, cfg.heavyHold);
      const pose = 'heavy';
      if (timer < windup) {
        const t = clamp01(timer / windup);
        const w = reduced ? 1 : smooth(t);
        return finish(pose, 'windup', t, {
          frame: 'idle',
          bodyRot: reduced ? 0 : -7 * w,
          rigX: reduced ? 0 : -4 * w,
          bodySX: 1 + 0.02 * w,
          bodySY: 1 - 0.04 * w
        });
      }
      if (timer < windup + hold) {
        const t = clamp01((timer - windup) / hold);
        return finish(pose, 'impact', t, {
          frame: 'kick',
          bodyRot: cfg.heavyLean,
          rigX: reduced ? 0 : cfg.heavyLunge,
          bodySX: 1.03,
          bodySY: 0.96
        });
      }
      const t = clamp01((timer - windup - hold) / recover);
      const k = reduced ? 0 : 1 - smooth(t);
      return finish(pose, 'recover', t, {
        frame: t < 0.55 ? 'kick' : 'idle',
        bodyRot: cfg.heavyLean * k,
        rigX: cfg.heavyLunge * k,
        bodySX: 1 + 0.03 * k,
        bodySY: 1 - 0.04 * k
      });
    }

    function firePose(timer, reduced) {
      const windup = Math.max(0.001, fire.windup);
      const hold = Math.max(0.001, cfg.fireHold);
      const recover = Math.max(0.001, cfg.fireWindow - hold);
      const pose = 'fire';
      if (timer < windup) {
        const t = clamp01(timer / windup);
        const w = reduced ? 1 : smooth(t);
        return finish(pose, 'windup', t, {
          frame: 'idle',
          bodyRot: reduced ? 0 : -8 * w,
          bodySX: 1 + 0.07 * w,
          bodySY: 1 - 0.04 * w
        });
      }
      if (timer < windup + hold) {
        const t = clamp01((timer - windup) / hold);
        return finish(pose, 'impact', t, {
          frame: 'idle',
          bodyRot: reduced ? 4 : 10,
          rigX: reduced ? 0 : 4,
          bodySX: 0.94,
          bodySY: 1.05
        });
      }
      const t = clamp01((timer - windup - hold) / recover);
      const k = reduced ? 0 : 1 - smooth(t);
      return finish(pose, 'recover', t, {
        frame: 'idle',
        bodyRot: 10 * k,
        rigX: 4 * k,
        bodySX: 1 - 0.06 * k,
        bodySY: 1 + 0.05 * k
      });
    }

    function poseFor(input = {}) {
      const action = input.action || null;
      const timer = Math.max(0, Number(input.actionTimer) || 0);
      const time = Math.max(0, Number(input.time) || 0);
      const reduced = Boolean(input.reducedMotion);
      const kind = input.poseKind || null;

      // 结算/死亡优先于一切；受击次之（只改视觉，不打断 actionTimer）。
      if (input.dead || kind === 'dead') {
        return finish('dead', 'hold', 1, {
          frame: 'idle',
          bodyRot: -68,
          rigX: reduced ? 0 : -6,
          rigY: 2,
          bodySX: 1.03,
          bodySY: 0.86
        });
      }
      if (input.hurt) {
        const remaining = Number.isFinite(input.hurtRemaining) ? Math.max(0, input.hurtRemaining) : cfg.hurtTime;
        const k = reduced ? 1 : clamp01(remaining / Math.max(0.001, cfg.hurtTime));
        return finish('hurt', 'hold', k, {
          frame: 'idle',
          bodyRot: cfg.hurtLean * k,
          rigX: reduced ? 0 : cfg.hurtRecoil * k,
          bodySX: 1 + 0.03 * k,
          bodySY: 1 - 0.05 * k
        });
      }

      if (action === 'attack') {
        const index = Math.max(0, Math.min(2, Math.floor(Number(input.comboIndex) || 0)));
        return punchPose(timer, index, reduced);
      }
      if (action === 'heavy') return heavyPose(timer, reduced);
      if (action === 'fire') return firePose(timer, reduced);
      if (action === 'dive') {
        const t = clamp01(timer / 0.25);
        return finish('dive', 'active', t, {
          frame: 'punch',
          bodyRot: reduced ? 8 : cfg.diveLean,
          rigX: reduced ? 0 : 4,
          bodySX: 0.98,
          bodySY: 1.05
        });
      }
      if (action === 'dash') {
        const duration = Math.max(0.001, Number(player.dashDuration) || 0.16);
        const t = clamp01(timer / duration);
        return finish('dash', 'active', t, reduced
          ? { frame: 'run', bodyRot: 12 }
          : { frame: 'run', bodyRot: cfg.dashLean, bodySX: 1.06, bodySY: 0.94 });
      }

      if (input.onGround === false) {
        if (Number(input.vy) < 0) {
          return finish('jump', 'air', 1, {
            frame: 'run',
            bodyRot: reduced ? 0 : -3,
            bodySX: 0.97,
            bodySY: 1.04
          });
        }
        return finish('fall', 'air', 1, {
          frame: 'run',
          bodyRot: reduced ? 0 : 3,
          bodySX: 1.02,
          bodySY: 0.98
        });
      }

      if (input.moving) {
        if (reduced) {
          return finish('run', 'loop', 0, { frame: RUN_FRAMES[0], hipRot: cfg.leanRun });
        }
        // 跑步相位由 action.js 按实际位移推进（runPhase），缺省时回退到全局时间仅用于纯函数测试。
        const phaseInput = Number(input.runPhase);
        const rawPhase = Number.isFinite(phaseInput) ? phaseInput : time * cfg.runSpeed;
        const phase = ((rawPhase % TAU) + TAU) % TAU;
        const blend = input.runBlend === undefined ? 1 : clamp01(input.runBlend);
        const speedNormRaw = input.runSpeedNorm === undefined ? 1 : Number(input.runSpeedNorm);
        const speedNorm = Math.max(cfg.runSpeedMin, Math.min(cfg.runSpeedMax, Number.isFinite(speedNormRaw) ? speedNormRaw : 1));
        const turn = clamp01(input.runTurn);
        const hop = Math.abs(Math.sin(phase));
        const land = Math.pow(1 - hop, 3);
        const pitch = Math.sin(phase * 2 + 0.6);
        const frameIndex = Math.floor(phase / (TAU / RUN_FRAMES.length)) % RUN_FRAMES.length;
        const bounce = hop * cfg.runBounce * speedNorm * blend;
        return finish('run', 'loop', phase / TAU, {
          frame: RUN_FRAMES[frameIndex],
          rigX: 0,
          rigY: bounce > 0.0001 ? -bounce : 0,
          hipRot: (cfg.leanRun + pitch * cfg.runLeanAmp * speedNorm) * blend - cfg.runSkidLean * turn * blend,
          bodyRot: 0,
          bodySX: 1 + blend * (land * cfg.runSquash * 0.6 - hop * cfg.runStretch * 0.5),
          bodySY: 1 + blend * (hop * cfg.runStretch - land * cfg.runSquash)
        });
      }

      if (input.combat) {
        if (reduced) {
          return finish('combat', 'loop', 0, {
            frame: 'idle',
            bodyRot: cfg.combatLean,
            bodySY: cfg.combatCrouch
          });
        }
        const phase = time * cfg.combatSpeed;
        const bounce = Math.sin(phase);
        const up = Math.max(0, bounce);
        return finish('combat', 'loop', (bounce + 1) / 2, {
          frame: 'idle',
          bodyRot: cfg.combatLean + bounce * 1.5,
          rigX: Math.sin(phase + 1.1) * cfg.combatSway,
          rigY: -up * cfg.combatFloat,
          bodySX: 1 + up * 0.012,
          bodySY: cfg.combatCrouch + bounce * 0.012
        });
      }

      if (reduced) return finish('idle', 'loop', 0, { frame: 'idle' });
      const phase = time * cfg.idleSpeed;
      const breath = Math.sin(phase);
      return finish('idle', 'loop', (breath + 1) / 2, {
        frame: 'idle',
        rigY: -breath * cfg.idleFloat,
        bodyRot: breath * 0.8,
        bodySX: 1 - breath * cfg.idleScale * 0.7,
        bodySY: 1 + breath * cfg.idleScale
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

    return {
      poseFor,
      hitRecoil,
      frames: FRAMES,
      runFrames: RUN_FRAMES,
      frameCanvas: FRAME_CANVAS,
      config: cfg
    };
  }

  if (typeof module === 'object' && module.exports) module.exports = createPose(require('./action-data.js'));
  else root.ActionPose = createPose(root.ACTION_DATA);
})(typeof window !== 'undefined' ? window : globalThis);
