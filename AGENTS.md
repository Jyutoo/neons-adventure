# AGENTS.md — 奶家人的奇妙冒险

## 项目与文件职责

纯原生 HTML / CSS / JavaScript，无构建步骤、无运行时依赖。未经用户要求，不引入框架、打包器或 npm 包。

| 功能 | 文件 |
| --- | --- |
| 首页 | `src/index.html`、`src/css/menu.css`、`src/js/menu.js` |
| 模式A：庭院守护，五行九列塔防 | `src/game.html`、`src/css/styles.css`、`src/js/game.js` |
| 模式B：操控奶娃横版闯关 / 无尽 | `src/action.html`、`src/css/action.css`、`src/js/action.js` |
| 横版选关 | `src/action-levels.html`、`src/css/action-levels.css`、`src/js/action-levels.js` |
| 永久强化 | `src/upgrade.html`、`src/css/upgrade.css`、`src/js/upgrade.js` |
| 共用存档 | `src/js/progress.js` |
| 奶币规则 / 强化定价 | `src/js/economy.js` |
| 横版数值 / 纯逻辑 | `src/js/action-data.js` / `src/js/action-logic.js` |
| 横版奶娃关键帧姿态 / 受击回弹纯函数 | `src/js/action-pose.js` |
| 横版奶娃关键帧素材与画布约定 | `src/assets/baby/poses/`（`tools/prep-baby-poses.py` 从 `src/assets/source-baby-poses/` 生成） |
| 塔防纯逻辑 | `src/js/tower-logic.js` |
| 测试 / 真实脚本加载器 | `tests/*.test.js` / `tests/helpers/browser-env.js` |

素材在 `src/assets/`，开发期加工工具在 `tools/`。页面引用使用相对路径 `css/…`、`js/…`、`assets/…`；CSS 中素材路径为 `../assets/…`，保持兼容 GitHub Pages 的仓库子路径。

## 开发与验证

在仓库根目录执行：

```bash
python -m http.server 4173 --bind 127.0.0.1 --directory src
node --test tests/*.test.js
node --check src/js/game.js
node tools/browser-smoke.js
```

- 本地入口为 `http://127.0.0.1:4173/`。端口占用时换空闲端口，不终止其他进程；验证结束关闭自己启动的服务，用户明确要求保留预览时除外。
- 逻辑改动先写失败用例，再实现并验证。测试不得复制被测函数；纯逻辑直接加载生产模块，跨页面 / 存档测试用 `boot({ files, search, save })` 加载真实脚本。脚本依赖顺序应与对应 HTML 一致。
- 修改 JS 后逐个做语法检查；UI 改动必须在浏览器实际检查目标操作、窄屏布局和控制台。按改动范围选择验证，不能用 DOM 桩测试代替视觉检查，也不能将受控结算称为人工通关。
- `tools/browser-smoke.js` 是零依赖浏览器冒烟脚本：Node 22+ 内置模块起随机本地端口静态服务（只服务 `src/`）并启动无头 Chrome / Edge（`CHROME_PATH` 可覆盖），覆盖五个页面与 1280×900 / 390×844 / 844×390 视口的关键交互（弹窗焦点、种植、升级、旋转提示、触控）。脚本须自行清理浏览器、临时配置与服务器，不要求先手动起 4173 服务、不写个人本地路径；页面路由、调试接口或关键交互变化时同步更新脚本与 `tests/smoke-tool.test.js`。
- 每次更新在 `CHANGELOG.md` 倒序置顶记录更新类型、内容、影响范围与实际验证方式；不要写死测试数量或声称未执行的验证。
- 日常开发用 `dev`，默认发布分支为 `main`；仓库为 <https://github.com/Jyutoo/neons-adventure>。提交用中文 conventional 前缀，如 `fix:`、`feat:`、`docs:`。是否提交、推送或使用 PR 按用户要求，不默认创建 PR。
- 保留无关的用户改动和未跟踪素材；公共文档、issue 与提交说明不写个人本地路径。

## 界面与命名

- 延续绿色庭院背景、奶油白面板、深绿文字；黄色用于主要操作与局内奶黄。维持清晰层级，避免重新引入深色科技风。
- 首页「庭院守护」「亲自上阵」是同等主入口；「强化奶娃」为右上角小型次要入口，使用单色购物车图标，不喧宾夺主。
- 命名边界：局外（首页、强化页、塔防大厅、横版选关 / 结算）只显示「奶币」并使用硬币图标；战斗内只显示局内资源「奶黄」。`#i-custard` 与 `.custard-icon` 仅属于局内奶黄，保持不变；帮助与说明可同时解释两者关系。
- 模式A 固定 12 关，不称为「无尽守护」；无尽仅属于模式B。模式B 主角为奶娃，技能名称为「音波」，不要写回奶龙或喷火。
- 保留锁定、选中、余额不足等状态的可辨识性；调整 HUD 时保护战斗区域和既有实体几何。

## 存档、货币与解锁

- `progress.js` 是唯一存档入口，页面先加载它（再加载 `economy.js`）后加载业务脚本。当前存档键为 `nailong-vs-zombies-progress-v3`；读取时按层合并 v1（`coins`）→ v2（`custard`）→ v3（`milkCoin`），旧余额全额转为奶币后删除旧键。新增字段同步维护默认值、`FIELDS`、`normalize()` 与迁移测试；旧层未携带的字段不能覆盖下层迁移值。v3 存档不得再写入 `custard` 字段。`load()` 对已规范化的 v3 只读不写（不再每次读取都 `setItem`），仅当首次建档、存在旧键或 v3 需要规范化补全时才写回；`save()` 返回是否写入成功，旧键只在 v3 写入成功（或已与合并结果等价）后才删除，落盘失败必须保留 v1/v2 以便下次重试。
- 页面修改前读取最新存档，只改本次操作负责的字段，禁止回写陈旧整档缓存。普通更新使用 `ProgressStore.update()`，塔防用 `saveProgress(mutator)`；强化页也必须走 `ProgressStore.update()` + `GameEconomy.buyUpgrade()`；仅明确的重置操作可以清空进度。
- 货币边界：`progress.milkCoin` 是唯一持久货币「奶币」，新玩家默认 0。奶币只能通过模式A / 模式B 通关关卡结算发放（`GameEconomy.settleTowerLevel()` / `settleActionLevel()`：首通全额、重复 30%）；失败、中途退出、无尽模式不发放，也没有开局保底、余额带入或与奶黄兑换。奶币只能在强化页经 `GameEconomy.buyUpgrade()` 消耗，并校验角色解锁、满级与余额。
- `game.custard` 是模式A 局内资源「奶黄」，每局固定从 `GameEconomy.START_CUSTARD`（0）开始，只由局内收集 / 奶蛋 / 奶猪产出、放置角色消耗；仅当局有效，不跨关卡累计、不写回存档。`leaveToHome()` 与失败结算不改存档货币；通关只按奖励表入账奶币，局内剩余奶黄不结转。
- 首通奖励按结算时最新记录判断，防止重复奖励：模式A 以 `highestCleared + 1` 判首通并推进选关；模式B 以 `level > actionHighestCleared` 判首通并只抬升最高记录。两模式通关奖励共用 `economy.js` 的同一奖励表。
- 两模式上限均为 `ProgressStore.MAX_LEVEL`（12）。塔防拒绝越界，最终关不提供下一关；角色按塔防通关解锁，已拥有即保持解锁。
- 横版关卡按 `ProgressStore.actionLevelsUnlocked(endlessWave)` 解锁，每 3 波增加一关。选关页显示解锁目标，战斗入口独立校验，不能只在 UI 上加锁。
- 永久强化上限为 `MAX_UPGRADE_LEVEL`（7），两模式分别通过 `applyModeAUpgrades()` / `applyModeBUpgrades()` 注入。修改效果时验证其确实被战斗读取，而非只改变显示值。

## 战斗与素材约束

- 可独立计算的规则放无 DOM 纯逻辑模块，页面负责渲染与编排。模式B 数值集中在 `action-data.js`，纯逻辑在 `action-logic.js`；模式A 无 DOM 纯逻辑（关卡波次、缩放、强化倍率、出兵队列、棋盘几何）集中在 `tower-logic.js`，`game.html` 必须在 `game.js` 前加载，`game.js` 只保留角色/敌人配置与 DOM 战斗编排，不要在页面里重新复制这些函数。
- 几何统一用脚底坐标：身体区间 `[y - height, y]`。命中检查水平与纵向重叠；横版震荡波检查 `onGround`。跳跃闪避是玩法，不要改成只比水平距离。
- `Logic.levelConfig(level)` 生成横版战斗段并追加 Boss 段，段数预览复用该配置；Boss 下标取实际 `levelFlow.screens.length - 1`。`updateLevelFlow()` 仅在 `combat` 清场推进，不能跳过 Boss 结算。
- 肉鸽乘法升级键须进入 `MULTIPLIER_KEYS` 并有消费点。`DATA.player.fire.halfAngleDeg` 当前未使用，音波按矩形命中框实现，不是锥形。
- `BABY_VIDEO_CROP` 绑定 `assets/baby-laugh.mp4` 原片（592×1280）；更换视频须重新标定裁切矩形并检查 canvas 帧，避免录屏界面混入角色。奶娃演出必须经 `startBabyPerformance()` 内的单一收尾函数释放：`ended`、`error`、`play()` 两次被拒、元数据/播放卡死兜底超时（8s 上限，metadata 到达后按 `duration + 1.5s` 收紧）以及 `stopBabyPerformances()` 都要移除容器、取消 rAF 循环、清除兜底定时器并从 `activeBabyVideos` / `activeBabyRenderers` / `activeBabyCleanups` 删除；`watchBabyPerformance` 每帧先检查 `activeBabyVideos.has(video)` 再续排。
- 敌人素材由 `ZOMBIES[type].image` / `DATA.enemies[type].image` 读取，新增类型必须提供图片。`src/assets/enemies/` 文件名是契约；`source-*` 与 `source-enemies/` 是有意保留的原始素材，不能按未引用文件删除。8 张立绘须保持透明底 RGBA 且不能退回纯色占位（`tests/enemy-art.test.js` 校验 RGBA 与体积）；`tools/prep-enemy-art.py` 的 `gugugaga` 源图是透明底，走 `segment="alpha"` 分支。
- 体积预算：首页庭院背景统一用 `src/assets/menu-courtyard.webp`（1536×1024，≤250KB），README 宣传图用 `docs/images/readme-banner.webp`（1942×809，≤300KB），四个样式表的 `url()` 必须指向 WebP，旧 PNG 不再保留；改动这两张图或样式引用时同步 `tests/asset-budget.test.js`。
- 平衡与开局节奏：模式A `tower-logic.js` 的 `PACING` 是自然掉落/下落速度单一来源（首掉 2s、间隔 6s、75px/s），`levelWaveConfig(1)` 首波 16s 且首波出兵间隔 10s，奶蛋 `TYPES.egg.rate` 为 10；不要只改页面里一份。模式B 第 1 关使用 `DATA.level.firstScreens / firstPacing / firstBossHp / firstBossMods` 轻量模板（2 段战斗 + Boss，15 只杂兵、1 精英、末段 1 牛来），`levelConfig` 返回 `pacing` 与 `bossMods` 供 `startScreen` / Boss 技能读取；第 2 关起必须保留 `DATA.level.screens` 三屏模板与常规 Boss。`DATA.player.maxHp` 为 120；`updateLevelFlow()` 离开 `combat` 进入 `advance` 时按 `clearHealRatio` 回血一次，不得在 `advance` 重复结算；首次强化价格 50 与首关首通 50 对应（`economy.js`）。奶豆回血飘字按目标每秒节流（不影响多只叠加的治疗数值），`action.css` 的 `.combat-text` 基础定位/动画样式不可删除（横版仅加载 `action.css`，缺样式会退化成文档流堆在画面左侧）。相关护栏见 `tests/balance-tuning.test.js`。
- 敌方技能以 `ZOMBIES` / `DATA.enemies` 中的配置字段为准：`heal`（奶豆）、`aura`（肥嘟嘟加攻 / 唐包降智）、`shieldAura`（牛来）、`deathHaste`（豆脚）、`ranged` / `phase2At`（噜噜、咕咕嘎嘎）、`DATA.boss.shoot`（奶康降维子弹）。模式B 平衡契约（O 批次起）：`DATA.enemies.basic.heal = { radius: 180, amount: 6, interval: 1.5 }`，`updateEnemySupport` 用敌人上的 `healLockUntil` 让同一目标在 `interval` 内只结算一次治疗（多只奶豆不叠加，检查加 1e-4 容差）；`DATA.enemies.bucket.shieldAura = { radius: 180, amount: 40, interval: 6, breakDelay: 2 }`，`shieldLockUntil` 既限制同一目标每 6 秒最多获得一次护盾（多只牛来不能错峰补盾），又在 `damageEnemy` 破盾时抬到 `max(原锁, 当前时间 + breakDelay)` 保证破盾后至少 2 秒不能再套盾；`DATA.enemies.elite.ranged.damageMul = 0.55`、`interval = 2.0`，半血近战阶段（`phase2At`/`phase2SpeedMul`/`phase2IntervalMul`）不变。模式 A 的 `ZOMBIES` 数值不得随模式 B 调整；模式B 敌方光环 CSS 虚线圈须匹配实际半径（basic/bucket 500%×290%、cone 611%×355%、brute 307%×178%）；`tests/enemy-skills.test.js` 与 `tests/balance-tuning.test.js` 是这些数值与叠加规则的护栏。敌人输出必须经 `zombieDamage()` / `enemyDamage()` 计算肥嘟嘟光环；护盾吸收统一放在 `damageZombie()` / `damageEnemy()`；治疗、光环和护盾都要跳过 `dying` 敌人，击倒辅助角色后加成立即失效。模式B 敌方弹体统一走 `state.enemyShots`（`spawnEnemyShot` / `updateEnemyShots` / `clearEnemyShots`），保持可起跳躲避；`damageEnemy(..., source)` 的 `source='ranged'` 不得触发豆脚近战减速。两模式敌方键均含 `basic/cone/bucket/runner/brute/spitter/elite(或 jumper)/boss`，新增类型须同步 `tests/enemy-art.test.js`。
- 横版奶娃关键帧与动作契约：`action.html` 必须按 `action-data.js` → `action-logic.js` → `action-pose.js` → `action.js` 加载（测试启动列表同步），`window.ActionPose` 为无 DOM 纯函数：`poseFor(input)` 按 `p.action / actionTimer / combo[i].windup|recover / heavy / fire / onGround / vy / moving / runPhase / runBlend / runSpeedNorm / runTurn / hurt / dead / reducedMotion / combat` 输出 `pose`、`stage`、`frame`（`ActionPose.frames` 的键：`idle/run/runA/runB/runC/runD/punch/punchB/kick`，`ActionPose.runFrames = ['runA','runB','runC','runD']`）与根节点视觉量（`rigX/rigY/bodyRot/hipRot/bodySX/bodySY`），`hitRecoil(age,power,direction,{resist,reducedMotion})` 输出敌人视觉回弹，`frameCanvas` 固定 `{width:176,height:152,anchorX:88,groundY:144,figureHeight:128,exportScale:2}`。`DATA.player.pose` 只允许视觉参数（`hurtTime`、`idleSpeed/idleFloat/idleScale`、`combatSpeed/combatFloat/combatCrouch/combatLean/combatSway/combatRange`、`runSpeed/runStride/runBounce/runSquash/runStretch/runLeanAmp/runSkidLean/runEnterTime/runExitTime/runTurnTime/runSpeedMin/runSpeedMax/leanRun`、`punchHold/punchLunge/punchLean/punchSquash`、`heavyHold/heavyLunge/heavyLean`、`fireHold/fireWindow`、`hurtLean/hurtRecoil`、`diveLean/dashLean`），不得改战斗数值。`updatePlayerAction` 仍是命中结算唯一入口（`actionTimer >= windup` 时调用 `resolveAttackHit`），`updatePlayer` 在原有位移/边界逻辑后调用 `updateRunVisual`：跑步相位必须由实际位移 `|dx| / runStride × 2π` 推进（不得用全局 `state.time` 直接当步频），顶墙无位移与顿帧时相位冻结，跨过触地相位才生成 `run-dust`；`runPhase/runBlend/runTurn/runFacing/runSpeedNorm` 只是玩家对象上的视觉字段，不得影响 `p.x/p.facing`、速度、碰撞、命中框、冷却或奖励。`render()` 用同一时刻切换 `.player-sprite` 的 `src`（按 `ActionPose.frames` 预加载缓存），并写 `.player` 的 `data-pose/data-stage/data-frame` 与 CSS 变量（`--rig-x/y`、`--body-rot`、`--hip-rot`、`--body-sx/sy`、`--shadow-s/--shadow-o`）；顿帧期间 `actionTimer` 不前进，姿态须停在 `impact` 帧。位移/旋转/挤压只存在于 `.player-rig` / `.rig-lean` / `.rig-body-wrap`，不得回写 `p.x / p.vy / p.action`、`playerHitbox`、`resolveAttackHit` 判定、冷却或奖励；`.player` 104×132 脚底锚点、`.player.flip .player-rig` 翻转与 `.player-sprite` 的 `176×152`、`bottom:-8px` 保持（脚底基准点 `(88,144)` 与 `p.x/p.y` 重合）。素材固定 `src/assets/baby/poses/{idle,run,runA,runB,runC,runD,punch,punchB,kick}.png`（352×304 2x RGBA，角色面朝右，待机/踢腿源自 3/4 视角参考图），由 `tools/prep-baby-poses.py` 从 `src/assets/source-baby-poses/{idle,run,punch,kick}.jpg` 与 `run-cycle.png`（2×2 图的 A/B/D 格）、`run-alt.png`（以 A 帧为基准编辑的对侧跨步，C 帧，加工时由 `harmonize_run_c_feet` 校正双脚比例：前脚长 71→62、后脚 52→55，前/后长比约 1.13）、`punch-alt.png`（以 `punch.png` 为基准编辑的另一只手冲拳 punchB：远侧手臂前伸、原出拳手收回到身侧，两帧站姿与脚一致）抠底、清腿间空洞与脚底阴影、去白边并统一画布；禁止使用下半身镜像得到的跑步帧（脚尖与上半身反向、髋部有接缝），禁止恢复旧版混用素材的 `run-alt.png`（脚色偏浅带爪、前脚过大 106×65 / 另一脚仅 71×30）与旧版 `punch-alt.png`（仍是同一只手前伸），所有跑步帧须保持同一角色比例与深棕脚型（帧高 255–256px、暗棕脚掌约 50–65px 长），`run` 帧仅用于冲刺/跳跃/下落与素材回退，跑步循环按相位四等分使用 `runA–runD`（A 跨步 → B 通过 → C 对侧跨步 → D 对侧通过，形成左右腿交替）；普攻三连按 `comboIndex % 2` 在 `punch`（第 1/3 段）与 `punchB`（第 2 段，另一只手冲拳）间交替；旧的 `body.png` / `arm.png` / `prep-baby-rig.py` 已移除。`baby.png` 与 `baby-glance.png` 不得替换/删除（`baby-glance.png` 供模式 A、首页、强化页、HUD 头像）。敌人 DOM 须保留 `.enemy-figure` 包装以承接 `--hit-dx/rot/sx/sy` 与 `.hit/.hit-heavy/.dying` 视觉状态；DoT 不写 `hitAt` 回弹，精英/Boss 受击不打断蓄力/技能，实际位移仍只由 `enemy.x` 决定；重击命中生成 `kick-arc` 而非 `punch-arc`，冲刺残影使用 `poses/run.png` 且按朝向加 `.flip`。二段跳气流特效只在 `startJump()` 内判定：自增前的 `p.jumps > 0` 表示二段跳（普通一段跳、土狼时间与未解锁二段跳都不得触发），同帧调用 `spawnJumpJet(p)` 把 `.jump-jet` 追加到 `effectLayer`（`left=p.x`、`top=p.y+2`，包含 `.jet-ring`/`.jet-ring.r2` 与四道 `.jet-streak.s1–s4`，用 `jetRing`/`jetStreak` 关键帧在约 0.46s 内消散，`setTimeout` 520ms 移除）；`.jump-jet` 必须 `z-index:1`、`pointer-events:none` 且只分布在脚底及下方，位于敌人(2)/角色(3)之下、不能遮挡人物与操作；不得改动 `jumpVelocity`、跳跃次数、重力、碰撞或 `p.x/p.y`。`prefers-reduced-motion` 下 `spawnJumpJet` 直接返回且 CSS 隐藏 `.jump-jet`；`prefers-reduced-motion` 下待机/战斗待机/跑步静止（跑步固定 `runA` 帧与 `hipRot=leanRun`、无起伏/挤压/尘土）、不生成拳风/踢腿弧光/冲击环/冲刺残影/二段跳气流，但普攻与重击在 `windup` 帧仍切到离散的 `punch`/`punchB`/`kick` 帧且不做前冲位移；验证以 `tests/action-pose.test.js`、`tests/mobile-layout.test.js`、`tools/browser-smoke.js`（横版桌面关键帧加载与脚底对齐、待机浮动/战斗待机、跑步四相帧/髋轴前倾/位移同步、二段跳气流同帧生成位置/层级/次数用尽不重复、挥拳/踢腿与扣血同帧、敌人受击变量）及无头 Chrome 截图为据，真机手感/帧率未验收前不要写“实机通过”。
- 移动端适配契约：五个页面（`index.html`、`upgrade.html`、`game.html`、`action.html`、`action-levels.html`）统一声明 `viewport-fit=cover` 与 `screen-orientation` / `x5-orientation` / `x5-fullscreen` 等横屏 meta，并加载 `css/orientation.css` + `js/orientation.js`（方向脚本早于业务脚本）。`orientation.js` 的 `sync()` 必须同步 `force-landscape`（竖屏旋转回退）、`landscape-mode`（移动端逻辑横屏，含真实横屏）与 CSS 变量 `--ol-width/--ol-height`（旋转后 body 宽高，px）和 `--vl-width/--vl-height`（逻辑视口，px）；`orientation.css` 的 body 必须用 `var(--ol-width/height)` 定位、`rotate(90deg)`、`overflow-y:auto`、`-webkit-overflow-scrolling:touch`、`touch-action:pan-y`，不得改回只靠 `100vh/100vw`。桌面 1280×720 不得出现 `force-landscape` / `landscape-mode` 或全屏请求。
- `landscape-mode` 紧凑布局由四种页面各自负责：`menu.css`（首页单屏：顶栏 + 标题 + 双模式卡，模式卡首屏可点）、`styles.css`（塔防选关主页左关卡/预览/开始按钮 + 右图鉴双列，`.home-screen` 在 `force-landscape` 下 `position:absolute; inset:0` 且可纵向滚动；游戏内顶栏/选关不能用 `scrollIntoView` 让 `.home-screen` 纵向滚动，关卡轨道只横向滚动 `scrollLeft/scrollTo`；塔防对局在 `html.landscape-mode` 下统一为左 `clamp(156px,20vw,210px)` 两列卡牌栏 + 右棋盘，必须覆盖 `@media (max-width:560px)` 的顶栏换行/全宽泄漏规则，棋盘宽度由 `game.js` 的 `fitTowerBoard()` 按剩余高度等比约束，五条行在视口内完整可见，`#app` 保留 `overflow-y:auto` 兜底）、`action-levels.css`（选关头图/预览紧凑、开始按钮首屏可点）、`upgrade.css`（三列紧凑卡片，列表可纵向滚动）。横屏弹窗 `max-height` 用 `var(--vl-height)`，不得把开始按钮挤出首屏或让滚动容器失效。
- 触控按键：`action.html` 的 `.touch-controls` 只含平铺的 `[data-touch]` 按钮与 `#touchJoystick`（无集群网格），每个控件按中心点绝对定位；`action.js` 按每按钮设置写入 `:root` 的 `--touch-<控件小写>-x/y/scale/opacity` 与元素 `--ctrl-x/y/w/h/font/opacity`。设置模型为 `{ dirMode, buttons: { ArrowLeft, ArrowRight, Jump, Dash, KeyJ, KeyK, KeyL, Joystick: { x, y, size, opacity } } }`：`x/y` 为逻辑视口比例（`null` 表示默认位置，默认布局与旧版 844×390 一致：左列 x=54/144、右列 KeyK/KeyL x=684、KeyJ x=782/y=330），`size` 80–160（默认 125）、`opacity` 30–100（默认 90）；持久化键固定 `nailong-action-touch-settings-v2`，读取 v1 时自动迁移 `dirMode` 与全局 size/opacity 并写入 v2（旧偏移不再使用），独立本机设置，不写入 `ProgressStore` 存档，不改变玩法数值。`DEFAULT_TOUCH_SETTINGS`/`getTouchSettings()` 返回深拷贝，`setTouchSettings(patch)` 合并 patch（兼容顶层 `size/opacity` 统改全部按钮，`buttons` 内 patch 覆盖其上并钳制范围），`resetTouchSettings()` 恢复默认。`body.joystick-mode` 隐藏左右方向键并显示摇杆；摇杆轴驱动 `ArrowLeft/ArrowRight`，死区 0.28，必须兼容 `force-landscape` 逆旋转坐标（`Orientation.rect/point`），`releaseTouchInputs()` 与设置面板打开时都要归零。设置面板 `#touchSettings` 为全屏编辑层（`body.touch-ui.touch-settings-open .touch-controls { display:block; z-index:85 }`，`.ts-bars` 浮动工具栏 z-index 90）：打开即暂停并显示真实按键，`pointerdown` 命中编辑态时走 `beginTouchDrag/moveTouchDrag/endTouchDrag`（按 `Orientation.point` 转局部坐标、钳制在工具栏下方与视口内、写回 x/y 比例并持久化），不再触发 `pressTouch`；点按/拖动即选中该按钮（`selectTouchControl`，隐藏控件不可选中，切换方向模式若选中被隐藏会自动取消），`#tsSizeInput/#tsOpacityInput`（`data-ts="size|opacity"`）只修改选中按钮并同步 `#tsSelectedName/#tsSizeOut/#tsOpacityOut`，无选中时禁用；`data-dir-mode` 切换方向控制，`#touchSettingsReset/#touchSettingsDone` 恢复默认/完成；通过 `DialogA11y` 管理焦点与 Esc，关闭后恢复原对局状态并清除选中；桌面端不显示 `#touchSettingsButton`，键盘/鼠标体验不变。
- 布局细节：`action.css` 禁止恢复 `body min-width:1024px`；`.stage` 用绝对定位 `left/top:50%` + `translate(-50%,-50%) scale()` 居中；`action.js` 用 `GameOrientation.viewport()` 的互换宽高缩放，`html.force-landscape` 规则复现横屏 HUD/弹窗放大，不得冻结或暂停竖屏对局。塔防手机横屏统一由 `html.landscape-mode` 负责（不得恢复旧 `@media (orientation: landscape)` 或 `html.force-landscape` 的 326px 右卡牌栏规则；桌面端保持 `@media (max-width:1240px)` 的 220px + 1fr 窄屏布局与 1280×900 的三段桌面布局），`game.js` 窄屏状态文案按逻辑视口宽度，点选种植不得退回桌面拖拽依赖，`cellFromPoint` 必须经 `GameOrientation.point/rect` 做旋转坐标换算。触控键 `[data-touch]` 复用 `pressTouch/releaseTouch`，遮罩或设置面板打开时必须 `releaseTouchInputs()` 防粘键；`body.touch-ui` 由 `syncTouchUi()` 维护。
- 验证：移动端改动以无头 Chrome 设备模拟 + 合成触摸 / Pointer 事件与 `tests/orientation.test.js`、`tests/mobile-layout.test.js`、`tests/mobile-controls.test.js`、`tools/browser-smoke.js` 验证（覆盖首页/塔防/选关/强化强制横屏、模式卡与开始按钮 `elementFromPoint` 可点、矮视口滚动、塔防手机横屏五条行可见与左两列卡牌、触控按钮自由拖动/边界钳制/选中后单独调大小透明度/持久化/恢复默认、摇杆移动）；真机/iOS/微信 webview 未验收前不要写“真机已通过”。含中文路径遇到工具兼容问题时，再考虑 ASCII 临时目录。
