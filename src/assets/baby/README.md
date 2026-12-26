# 模式 B 奶娃动作关键帧

`poses/` 下是「亲自上阵」（模式 B）主角奶娃的正式固定画布关键帧，共 **20 张 PNG**，与 `src/js/action-pose.js` 中
`ActionPose.frames` 的键一一对应（目录内不保留未注册或退役的旧跑步、旧冲拳帧）。模式 A、首页、强化页与 HUD 头像继续使用
`assets/baby.png` 与 `assets/baby-glance.png`，不受本目录更新影响。

## 正式文件清单（20 张）

| `ActionPose.frames` 键 | 文件 | 来源 | 用途 |
| --- | --- | --- | --- |
| `idle` | `poses/idle.png` | v1 `source-baby-poses/idle.jpg` | 待机浮动、战斗待机、重击蓄力与收招后段、受击、音波收招后段、第 3 段收招后段、倒地 |
| `run01` | `poses/run_01.png` | v2 `run-cycle-6f-v2.jpg`（第 1 格） | 主跑步四相第 1 相：跨步 R |
| `run02` | `poses/run_02.png` | v2 `run-cycle-6f-v2.jpg`（第 2 格） | 主跑步四相第 2 相：缓冲/通过 R |
| `run04` | `poses/run_04.png` | v2 `run-cycle-6f-v2.jpg`（第 4 格） | 主跑步四相第 3 相：跨步 L（与 `run_01` 左右异侧交替） |
| `run05` | `poses/run_05.png` | v2 `run-cycle-6f-v2.jpg`（第 5 格） | 主跑步四相第 4 相：缓冲/通过 L |
| `jump` | `poses/jump.png` | v2 `jump-air-4f-v2.jpg` | 一段/二段跳上升段（`vy < -160` 且非二段跳团身窗口） |
| `doubleJump` | `poses/doubleJump.png` | v2 `action-move-4f-v2.jpg` | 二段跳上升前段（`0 <= airJumpTimer < airJumpTime` 且 `vy < -160`）；画面无自带气流，二段跳气流仍由 `.jump-jet` 生成 |
| `apex` | `poses/apex.png` | v2 `jump-air-4f-v2.jpg` | 跳跃顶点浮空过渡（`\|vy\| <= 160`） |
| `fall` | `poses/fall.png` | v2 `jump-air-4f-v2.jpg` | 下落段（`vy > 160`） |
| `land` | `poses/land.png` | v2 `jump-air-4f-v2.jpg` | 落地缓冲蹲（纯视觉 `landTimer` 约 0.09s，移动/攻击/离地立即打断；俯冲落地亦衔接此帧） |
| `dash` | `poses/dash.png` | v2 `action-move-4f-v2.jpg` | 冲刺动作与冲刺残影（`.dash-ghost` 背景同步指向 `dash.png`） |
| `dive` | `poses/dive.png` | v2 `action-move-4f-v2.jpg` | 空中俯冲下砸（`action === 'dive'`） |
| `skid` | `poses/skid.png` | v2 `action-move-4f-v2.jpg` | 地面转向急停刹车（`runTurn / runTurnTime > 0.35`） |
| `punchPrep` | `poses/punchPrep.png` | v2 `attack-sonic-6f-v2.jpg` | 轻击三连格斗抱架：`windup` 蓄力，以及第 1/2 段 `recover` 后半段（`t >= 0.55`）衔接下一拳 |
| `punch1` | `poses/punch1.png` | v2 `attack-sonic-6f-v2.jpg` | 第 1 段轻刺拳（`comboIndex = 0` 命中段与 `recover` `t < 0.55`） |
| `punch2` | `poses/punch2.png` | v2 `attack-sonic-6f-v2.jpg` | 第 2 段右手强力摆/直拳（`comboIndex = 1` 命中段与 `recover` `t < 0.55`） |
| `punch3` | `poses/punch3.png` | v2 `attack-sonic-6f-v2.jpg` | 第 3 段上勾终结拳（`comboIndex = 2` 命中段与 `recover` `t < 0.55`） |
| `fireCharge` | `poses/fireCharge.png` | v2 `attack-sonic-6f-v2.jpg` | 音波 `fire` 蓄力聚气（`timer < fire.windup`；无自带光球，波纹不提前生成） |
| `firePush` | `poses/firePush.png` | v2 `attack-sonic-6f-v2.jpg` | 音波双掌平推喊出（`windup` 到达同帧切出并发射波纹，`recover` `t < 0.65` 继续保持） |
| `kick` | `poses/kick.png` | v1 `kick.jpg` | 重击（K）命中帧 |

## 画布与坐标约定

- 导出尺寸 **352×304**（2x RGBA 透明底），游戏内按 **176×152 CSS px** 显示，角色高约 128 CSS px，全部单张 < 100 KB。
- 所有帧朝向一致：**角色面朝画面右侧**；向左时由 `.player.flip .player-rig` 整体 `scaleX(-1)` 镜像。
- 脚底基准点固定在画布 **(176, 288)**（CSS `(88, 144)`，距画布底 8 CSS px），水平锚点 `x = 176`。
  游戏里 `.player` 的脚底锚点 `(p.x, p.y)` 与基准点重合；贴地帧（`idle`、`run_01/02/04/05`、`land`、`skid`、`punchPrep`、`punch1/2/3`、`fireCharge/firePush`、`kick`）
  最低不透明像素均在 `y = 287`（即 CSS `143.5`），脚底贴地不悬空；`jump/apex/fall/dash/dive/doubleJump` 为腾空帧，肢体收在基准线上方属正常表现。
- 背景透明 RGBA，v2 素材已去白边、无白洞；v2 攻击 6 帧毛发色相/饱和度已与 `idle.png`、`run_01.png` 的亮黄色统一，无需二次校色。

## 轻击三连与音波时序说明

- **轻击三连（`action-pose.js` `punchPose`）**：
  - `windup`（`timer < combo[i].windup`）：固定 `punchPrep` 帧，轻微后拉蓄力（`rigX` -2px / `bodyRot` -3° 平滑进入）。
  - `impact`（`timer >= windup` 至 `windup + punchHold`）：同一帧切到 `['punch1','punch2','punch3'][comboIndex]`，与 `resolveAttackHit` 扣血严格同帧；视觉前冲 `punchLunge` 收窄为 `[3, 4, 5]`、`punchLean` 为 `[3, 4, -2]`（第 3 段微后仰烘托上勾），避免与新帧自带的转腰弓步叠加过猛。
  - `recover`：分母按真实剩余收招跨度 `recover - punchHold` 计算，保证在 `actionTimer = windup + recover` 处精确归零。`t < 0.55` 保留当前段出拳帧，`t >= 0.55` 第 1/2 段回 `punchPrep` 直接衔接下一拳蓄力（段间不闪正面 `idle`），第 3 段回 `idle` 收势。
  - 拳风特效（`punch-arc`）生成位置跟随各段实际拳峰偏移（第 1/2/3 段分别在锚点前 78/70/62px、距地 87/83/114px），第 3 段沿用 `punch-arc heavy` 大号弧光；均为纯视觉挂点，不改命中框。
- **音波（`action-pose.js` `firePose` 与 `action.js` `resolveSoundWave`）**：
  - `windup` 切 `fireCharge`（轻微聚气后收），蓄力期间不生成波纹。
  - `timer` 到达 `fire.windup` 同一帧切 `firePush`，与 `resolveSoundWave()` 伤害结算和 `.sound-wave` 特效生成严格同步。
  - `recover` 前段（`t < 0.65`）保持 `firePush` 让推掌动作完整展示，后段（`t >= 0.65`）回 `idle`；叠加的 `bodyRot` / 缩放压到 2° / 1% 以内，剪影干净。
  - 波纹视觉起点放在双掌前缘（`p.x + facing * 64`、中心高度 `p.y - 88`），从掌前向外扩散至原射程 `fire.range` 末端；朝左时加 `.reverse`（亮端渐变在右侧、`soundFadeReverse` 从右侧贴掌向左展开）。`resolveSoundWave` 的命中盒 `box` / `back` 仍使用原 `FIRE_MOUTH_OFFSET` 与 `fire.range`，**不因视觉波纹挂点改变**。
- 减动效（`prefers-reduced-motion: reduce`）下：跑步固定 `run01`；轻击与音波保留全部离散切帧（`punchPrep` 蓄力/衔接、`punch1/2/3` 命中、`fireCharge` 蓄力、`firePush` 发射），不做 `rigX` 前冲位移与夸张缩放；重击仍在 `windup` 切 `kick`；不生成拳风/踢腿弧光/冲刺残影/二段跳气流。

## 旧帧退役与脚本说明

- 旧版偏橙色 `run.png` 与 `runA–runD.png` 已退役移除；旧重复出拳 `punch.png` 与 `punchB.png`（含临时 HSV 校准版）也已被 `punch1 / punch2 / punch3` 独立关键帧取代并从 `poses/` 移除（Git 历史与 v1 源图 `source-baby-poses/punch.jpg`、`punch-alt.png` 仍可追溯）。旧校准脚本 `tools/calibrate-punch-poses.js` 已随之清理。
- `tools/prep-baby-poses.py` 是**旧版 v1** 加工脚本（依赖 numpy/PIL/scipy，本地当前未安装），保留仅用于追溯 v1 `idle/kick` 来源规格与历史测试契约。**不要直接重跑后把它的产物覆盖到正式 `poses/`**：它会写出已退役的旧跑步与 `punch/punchB` 文件。

## 原始参考素材

- v1 参考图：`src/assets/source-baby-poses/`（`idle.jpg`、`punch.jpg`、`punch-alt.png`、`kick.jpg` 等）。
- v2 原始高清图集：`src/assets/source-baby-poses/v2/`：
  - `run-cycle-6f-v2.jpg`、`jump-air-4f-v2.jpg`、`action-move-4f-v2.jpg`（另保留备选未接入帧 `run_03.png`、`run_06.png`）；
  - `attack-sonic-6f-v2.jpg`（1248×832，3×2 图集，切出 `punchPrep / punch1 / punch2 / punch3 / fireCharge / firePush` 六帧）。
  原始图集与备选帧仅作加工追溯，页面不直接引用。
