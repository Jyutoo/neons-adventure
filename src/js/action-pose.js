(function (root) {
  /**
   * 模式 B 奶娃关键帧姿态纯函数：把 p.action / actionTimer 与现有战斗时间轴换算成
   * 固定画布关键帧（frame）和根节点视觉量，供 action.js 的 render() 写入 DOM/CSS 变量。
   *
   * 约定：
   * - 不读写 DOM，不修改任何战斗状态；只输出视觉量（帧名/像素/角度/缩放）。
   * - 出拳命中帧沿用 DATA.player.combo[i].windup，重击/音波同理；stage 在
   *   actionTimer >= windup 的同一帧进入 'impact'（frame 同时切到 punch1/2/3、kick 或 firePush），与 resolveAttackHit / resolveSoundWave 同步。
   * - rigX 沿角色朝向为正，所有位移只作用在 .player-rig / .rig-body-wrap 视觉层，
   *   不回写 p.x / 命中框。
   * - frame 为 ActionPose.frames 的键：idle / run01、run02、run04、run05（主跑步四相循环）/
   *   jump / doubleJump / apex / fall / land（空中与落地）/ dash / dive / skid（机动）/
   *   punchPrep / punch1 / punch2 / punch3（轻击格斗抱架与三段独立出拳）/
   *   fireCharge / firePush（音波聚气与推掌）/ kick（重击）；关键帧 PNG 统一 176×152 CSS 画布，
   *   脚底基准点 (88, 144)、角色面朝右。
   */
  const FRAMES = Object.freeze({
    idle: 'assets/baby/poses/idle.png',
    run01: 'assets/baby/poses/run_01.png',
    run02: 'assets/baby/poses/run_02.png',
    run04: 'assets/baby/poses/run_04.png',
    run05: 'assets/baby/poses/run_05.png',
    jump: 'assets/baby/poses/jump.png',
    apex: 'assets/baby/poses/apex.png',
    fall: 'assets/baby/poses/fall.png',
    land: 'assets/baby/poses/land.png',
    dash: 'assets/baby/poses/dash.png',
    dive: 'assets/baby/poses/dive.png',
    skid: 'assets/baby/poses/skid.png',
    doubleJump: 'assets/baby/poses/doubleJump.png',
    punchPrep: 'assets/baby/poses/punchPrep.png',
    punch1: 'assets/baby/poses/punch1.png',
    punch2: 'assets/baby/poses/punch2.png',
    punch3: 'assets/baby/poses/punch3.png',
    fireCharge: 'assets/baby/poses/fireCharge.png',
    firePush: 'assets/baby/poses/firePush.png',
    kick: 'assets/baby/poses/kick.png'
  });

  const RUN_FRAMES = Object.freeze(['run01', 'run02', 'run04', 'run05']);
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
      const recoverSpan = Math.max(0.001, recover - hold);
      const lunge = cfg.punchLunge[index] ?? cfg.punchLunge[0];
      const lean = cfg.punchLean[index] ?? cfg.punchLean[0];
      const squash = cfg.punchSquash[index] ?? cfg.punchSquash[0];
      const pose = `punch${index + 1}`;
      const hitFrame = ['punch1', 'punch2', 'punch3'][index] || 'punch1';
      // 第 1/2 段收招后段回到格斗抱架 punchPrep 直接衔接下一拳，第 3 段终结拳收回 idle。
      const restFrame = index < 2 ? 'punchPrep' : 'idle';

      if (timer < windup) {
        const t = clamp01(timer / windup);
        const w = reduced ? 1 : smooth(t);
        return finish(pose, 'windup', t, {
          frame: 'punchPrep',
          bodyRot: reduced ? 0 : -3 * w,
          rigX: reduced ? 0 : -2 * w,
          bodySX: reduced ? 1 : 1 + 0.01 * w,
          bodySY: reduced ? 1 : 1 - 0.015 * w
        });
      }
      if (timer < windup + hold) {
        const t = clamp01((timer - windup) / hold);
        return finish(pose, 'impact', t, {
          frame: hitFrame,
          bodyRot: reduced ? 0 : lean,
          rigX: reduced ? 0 : lunge,
          bodySX: reduced ? 1 : 1 + squash,
          bodySY: reduced ? 1 : 1 - squash
        });
      }
      const t = clamp01((timer - windup - hold) / recoverSpan);
      const k = reduced ? 0 : 1 - smooth(t);
      return finish(pose, 'recover', t, {
        frame: t < 0.55 ? hitFrame : restFrame,
        bodyRot: reduced ? 0 : lean * k,
        rigX: reduced ? 0 : lunge * k,
        bodySX: reduced ? 1 : 1 + squash * k,
        bodySY: reduced ? 1 : 1 - squash * k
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
      const recoverSpan = Math.max(0.001, cfg.fireWindow - hold);
      const pose = 'fire';
      if (timer < windup) {
        const t = clamp01(timer / windup);
        const w = reduced ? 1 : smooth(t);
        return finish(pose, 'windup', t, {
          frame: 'fireCharge',
          bodyRot: reduced ? 0 : -2 * w,
          rigX: reduced ? 0 : -2 * w,
          bodySX: reduced ? 1 : 1 + 0.015 * w,
          bodySY: reduced ? 1 : 1 - 0.015 * w
        });
      }
      if (timer < windup + hold) {
        const t = clamp01((timer - windup) / hold);
        return finish(pose, 'impact', t, {
          frame: 'firePush',
          bodyRot: reduced ? 0 : 2,
          rigX: reduced ? 0 : 3,
          bodySX: reduced ? 1 : 1.01,
          bodySY: reduced ? 1 : 0.99
        });
      }
      const t = clamp01((timer - windup - hold) / recoverSpan);
      const k = reduced ? 0 : 1 - smooth(t);
      return finish(pose, 'recover', t, {
        frame: t < 0.65 ? 'firePush' : 'idle',
        bodyRot: reduced ? 0 : 2 * k,
        rigX: reduced ? 0 : 3 * k,
        bodySX: reduced ? 1 : 1 + 0.01 * k,
        bodySY: reduced ? 1 : 1 - 0.01 * k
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
          frame: 'dive',
          bodyRot: reduced ? 0 : cfg.diveLean,
          rigX: 0,
          bodySX: 1,
          bodySY: 1
        });
      }
      if (action === 'dash') {
        const duration = Math.max(0.001, Number(player.dashDuration) || 0.16);
        const t = clamp01(timer / duration);
        return finish('dash', 'active', t, reduced
          ? { frame: 'dash', bodyRot: 0 }
          : { frame: 'dash', bodyRot: cfg.dashLean, bodySX: 1.02, bodySY: 0.98 });
      }

      if (input.onGround === false) {
        // 空中三段：上升（vy < -160，二段跳前段用团身帧）→ 顶点（|vy| <= 160）→ 下落（vy > 160）。
        // 帧内已自带身体姿态，只做极轻微或零角度/缩放叠加，减动效下纯离散切帧。
        const vy = Number(input.vy) || 0;
        const airJumpTimer = Number(input.airJumpTimer);
        const doubleAir = Number.isFinite(airJumpTimer) && airJumpTimer >= 0 && airJumpTimer < cfg.airJumpTime;
        if (vy < -160) {
          return finish('jump', 'air', clamp01(1 + vy / 800), {
            frame: doubleAir ? 'doubleJump' : 'jump',
            bodyRot: reduced || doubleAir ? 0 : -2,
            bodySX: 1,
            bodySY: 1
          });
        }
        if (Math.abs(vy) <= 160) {
          return finish('apex', 'air', clamp01((vy + 160) / 320), {
            frame: 'apex',
            bodyRot: 0,
            bodySX: 1,
            bodySY: 1
          });
        }
        return finish('fall', 'air', clamp01((vy - 160) / 640), {
          frame: 'fall',
          bodyRot: reduced ? 0 : 2,
          bodySX: 1,
          bodySY: 1
        });
      }

      // 转向急停（runTurn 为剩余秒数，占 runTurnTime 比例 > 0.35）与地面落地缓冲：
      // 两者都是纯离散关键帧；移动或攻击会立即打断落地缓冲。
      const turnRatio = clamp01((Number(input.runTurn) || 0) / Math.max(0.001, cfg.runTurnTime));
      if (turnRatio > 0.35) {
        return finish('skid', 'hold', turnRatio, { frame: 'skid' });
      }
      const landTimer = Number(input.landTimer) || 0;
      if (landTimer > 0 && !input.moving) {
        return finish('land', 'hold', clamp01(1 - landTimer / Math.max(0.001, cfg.landTime)), { frame: 'land' });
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
