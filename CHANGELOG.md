# 优化记录

## 2026-12-27 横版接入轻击三连与音波 v2 关键帧并修复音波 idle 驻留

**更新类型：** 美术素材接入 / 动作姿态优化 / 测试与文档同步

**改动内容：** 将 `attack-sonic-6f-v2.jpg` 切出的 `punchPrep / punch1 / punch2 / punch3 / fireCharge / firePush` 6 张 352×304 RGBA 亮黄色关键帧正式放入 `src/assets/baby/poses/`，`ActionPose.frames` 扩为 20 键；移除被替换的旧重复出拳 `poses/punch.png` 与 `poses/punchB.png`、临时目录 `poses-attack-v2/` 及不再适用的 `tools/calibrate-punch-poses.js`（原始源图保留在 `source-baby-poses/`）。`punchPose` 蓄力统一用 `punchPrep` 抱架，命中在 `windup` 同帧依次切 `punch1/punch2/punch3`，收招分母修正为 `recover - punchHold` 精确归零，`recover` 前段保拳、后段第 1/2 段回 `punchPrep` 衔接下一拳、第 3 段回 `idle`；`firePose` 修复全程停 `idle` 的问题，改为 `fireCharge` 聚气 → `windup` 同帧 `firePush` 推掌 → 收招 `t < 0.65` 保持推掌后回 `idle`。`DATA.player.pose` 仅调小纯视觉 `punchLunge/punchLean/punchSquash`，减小 `firePose` 的旋转/缩放叠加；音波波纹视觉起点移至双掌前缘（`p.x + facing*64, p.y - 88`），新增朝左 `.sound-wave.reverse` 镜像亮端并优化不透明度前段保持曲线，拳风位置按各段真实拳峰对齐；命中盒、伤害、冷却、`p.x/p.y`、碰撞与奖励均未改动。减动效保留全部离散切帧且无前冲位移与夸张缩放。同步更新 `tests/action-pose.test.js`、`tools/browser-smoke.js`、`AGENTS.md`、`README.md` 与 `src/assets/baby/README.md`，并重新生成快乐体字体子集覆盖新增注释汉字。未触碰 `baby.png`、`baby-glance.png` 与模式 A。

**影响范围与实际验证方式：** 模式 B 轻击、音波视觉关键帧与纯视觉特效挂点；执行 `node --check src/js/*.js`、全量 `node --test tests/*.test.js`、`node tools/browser-smoke.js`，并用无头 Chrome 在真实舞台按当帧解码实拍轻击三连衔接、左右向音波聚气/推掌波纹与减动效离散切帧（无头截图验证不等同于真机手感验收）。


## 2026-12-26 横版接入 v2 奶娃关键帧与动作流畅度优化

**更新类型：** 美术素材接入 / 动作视觉优化 / 测试与文档同步

**改动内容：** 将 v2 跑步（`run_01/run_02/run_04/run_05`）、跳跃三段（`jump/apex/fall`）、`land` 落地缓冲、`dash`/`dive`/`skid`/`doubleJump` 共 12 张新关键帧正式接入 `src/assets/baby/poses/`，清理退役旧 `run/runA–D` 与临时 `poses-v2/`（备选 `run_03/run_06` 归入 `source-baby-poses/v2/` 保留）。`ActionPose.frames` 与 `poseFor` 更新为新四相循环、按 `vy` 三段空中选帧、二段跳 `airJumpTimer` 团身帧、`runTurn` 比例急停 `skid` 与可被打断的纯视觉 `landTimer`（0.09s）落地缓冲；`action.js` 仅记录/递减视觉计时字段（顿帧时随 `updatePlayer` 冻结），不改位移、速度、碰撞盒、`p.x/p.y/vy`、命中帧、冷却与奖励；`DATA.player.pose` 调小 `runBounce/runSquash/runStretch/runLeanAmp/leanRun` 并调 `runStride` 120 避免与帧内重心叠加过猛。冲刺残影 `url` 同步改指 `dash.png`。旧 `punch.png`/`punchB.png` 用纯 Node 零依赖脚本 `tools/calibrate-punch-poses.js` 做 HSV 毛发色温校准靠近 `idle.png` 亮黄色（alpha 与轮廓不变、左右手交替不变）。同步更新单测、浏览器冒烟断言、`AGENTS.md`、`README.md`、`src/assets/baby/README.md`，并重新生成快乐体子集覆盖新增注释汉字。未触碰 `baby.png`、`baby-glance.png` 或模式 A。

**影响范围与实际验证方式：** 模式 B 视觉关键帧与姿态映射；执行 `node --check src/js/*.js`、全量 `node --test tests/*.test.js`、`node tools/browser-smoke.js`，并用无头 Chrome 在桌面与横屏视口实拍跑动折返/急停、跳跃三段与落地缓冲、二段跳与气流、冲刺残影与俯冲帧、减动效固定帧，核对脚底基准线对齐、无白边与轮廓异常（无头截图验证不等同于真机手感验收）。


## 2026-12-23 补全站酷快乐体子集，消除标题内汉字混用字体

**更新类型：** 字体资源修复 / 防回归测试 / 开发工具

**改动内容：**
- 根因：原 `zcool-kuaile.woff2` 是较小字符子集，缺少「振、易」等后加卡牌名/文案汉字；CSS 回退到微软雅黑，导致「共振易伤」中「共、伤」是快乐体、「振、易」是黑体（以及描述、首领名、按钮等其他使用 `var(--display)` 的位置同样存在一字两体）。
- 从 `google/fonts` 官方仓库 `ZCOOLKuaiLe-Regular.ttf`（SIL OFL 1.1）重新生成 `src/assets/ui/zcool-kuaile.woff2`：收录 `src/*.html` 与 `src/js/*.js` 出现的全部字符与原旧子集的并集，汉字 0 缺失，体积仅由约 107KB 增至约 114KB。
- 新增 `tools/update-display-font.py`（一键从官方 TTF 重建子集）与 `tests/helpers/woff2.js`（零依赖 Node WOFF2/cmap 解析器）；`tests/ui-polish.test.js` 新增断言：字体子集必须覆盖 HTML/JS 中所有汉字，后续新增文案漏字会直接被测试拦截。

**影响范围：** 所有使用 `var(--display)` 的标题、卡牌名、按钮、公告等文字外观统一为同一款快乐体，不改动任何布局尺寸逻辑与玩法数值。

**实际验证方式：** 无头 Chrome 逐字测量「共、振、易、伤、二、段、跳、空」在 `var(--display)` 下的渲染宽度，全部为 92px（与纯快乐体一致，微软雅黑为 100px），截图确认字形统一；`node --test tests/*.test.js` 与 `node tools/browser-smoke.js` 全量通过。

## 2026-12-23 修复玩法选择弹窗「闯关模式」悬停变空白

**更新类型：** 缺陷修复 / 悬停反馈优化 / 回归测试

**改动内容：**
- 根因：`menu.css` 中 `.mode-option:hover { background:#e8f1d9 }` 的 `background` 简写把 `background-image` 重置为 `none`、`background-size` 重置为 `auto`；后面的 `:hover` 只写回了 `background-color`，只有 `:last-child` 靠同权重后定义救回了「无尽模式」图，导致第一张「闯关模式」悬停变空白、第二张悬停丢失 `cover` 尺寸。
- 修复：去掉 `.mode-option` 过渡与悬停规则里的 `background` 简写（改为 `background-color`）；两张风景卡的背景图与底部奶油渐变分别移入 `::before` / `::after` 伪元素层（`.mode-option` 设置 `isolation: isolate` 与 `overflow: hidden`），悬停时背景图独立平滑放大 `scale(1.08)`、卡片轻微上浮加深阴影，文字保持清晰不动；`prefers-reduced-motion` 下关闭放大位移。
- 影响范围：仅首页「选择玩法」弹窗（`src/css/menu.css`）与 `tests/ui-polish.test.js` 新增一条防回归断言，不涉及任何玩法逻辑。

**实际验证方式：** 无头 Chrome 真实派发 `mouseMoved` 到两张玩法卡中心，读取 `::before` 计算样式确认 `meadow.webp` / `moon.webp` 均保留 `cover` 且 `transform: matrix(1.08, 0, 0, 1.08, 0, 0)`，截图确认第一张卡画面与文字清晰；`node --check`、`node --test tests/*.test.js`、`node tools/browser-smoke.js` 全量通过。

## 2026-12-23 四季贴纸视觉统一美化与弹窗/横屏可读性修复

**更新类型：** 界面美化 / 交互与可读性修复 / 素材补充 / 测试

**改动内容：**
- **统一贴纸设计层（`theme.css`）**：收敛为奶油纸面、焦糖棕描边与蜂蜜金主按钮体系；移除标题 `text-stroke` 假描边；主/次/危险三档按钮统一为实体贴纸按钮，暂停/结算弹窗里原来的下划线文字按钮改为浅绿描边次按钮；`.primary-button` 基础规则改用 `:where(:not(.ghost))` 避免 `:not()` 抬高权重压过页面紧凑媒体查询。奶币余额数字（首页/强化/选关/塔防钱包）单独使用无衬线粗体与等宽数字，避开快乐体斜杠 `0` 显示成 `Ø` 的问题。
- **横版玩法说明弹窗修复与纯触屏闭环**：`action.js` 将原纯文字墙重排为“表头 + 双列要点滚动区 + 常驻底部按钮”，顶部与底部各设独立关闭按钮（`helpCloseTop` / `helpClose`），并支持在帮助态点击遮罩空白处退回暂停菜单；`action.css` 补齐 `.result-card.help-card` 弹性最大高度、`overflow: hidden` 与 `.help-scroll` 纵向滚动，不再依赖 `menu.css`，修复桌面标题被裁、底部按钮出屏及触屏无 Esc 卡死的问题。
- **新增 5 张构筑专属图标**：新素材 `src/assets/ui/skills-extra.webp`（3×2 贴纸图集：护体奶泡、星芒暴击、裂盾破甲、皇冠靶心、声波共振），替换原先复用奶瓶/拳套/木槌的临时坐标；同时修正原 `dashmaster` 的 `32% 100%` 串格坐标为精确的 `33.33% 100%`，同步更新 `tests/season-mechanics.test.js` 图标断言。
- **横屏可读性与遮挡修复**：塔防横屏选关修复奖励数字与“开始守护”重叠；toast 位置避开第 5 行棋盘；冷却倒计时改为左上角头像区圆润胶囊角标（数字不用斜杠零字体），不再压住卡名；横屏字号与次级文字颜色对比度在 `theme.css` 统一托底（消灭 8–9px 关键标签，对比度向 4.5:1 收敛）；关卡进度条数字与首领护盾条分层显示。
- **选关、导航与图标细节统一**：两模式选关统一“暖金底 + 琥珀描边”选中态与圆形居中翻页箭头；横版选关修复 `trackNext` 翻页重叠（页序由 1–5 → 6–10 → 8–12 改为 1–5 → 6–10 → 11–12），选关卡保留章节名、独立显示金色星级与内联 SVG 锁（去掉 emoji `🔒` 与 `✓` 伪元素）；塔防敌人图例由彩色圆点换为真实小立绘；塔防 `leaveToHome()` 去掉先 `showHome()` 再跳转的 300ms 大厅闪烁，暂停/结算/离开确认导航文案统一为“返回主菜单”；塔防 rAF `dt` 增加非负钳制，避免 `startLevel` 在两帧之间重置 `lastFrame` 导致 `game.time` 变负、首领技能计时延迟触发。
- **结算、场景与购买反馈**：结算星级改为金色立体大星（未点亮为暖灰），波次横幅改为奶油金贴纸横幅；季节地块弱化方框感更贴近草地地表；强化页展示横幅去掉草地模糊底图，购买按钮统一启用/禁用几何避免跳动，购买成功增加当前卡片金色高亮动效与暖色贴纸提示条；横版弹窗增加轻量入场过渡并保留 `prefers-reduced-motion` 兜底。

**影响范围：** `src/css/theme.css`、`styles.css`、`action.css`、`action-levels.css`、`upgrade.css`、`src/game.html`、`src/action-levels.html`、`src/upgrade.html`、`src/js/action.js`、`game.js`、`action-levels.js`、`upgrade.js`、新增素材 `src/assets/ui/skills-extra.webp` 与测试 `tests/season-mechanics.test.js`、`tests/ui-polish.test.js`；不涉及存档结构、货币规则、解锁数值与关卡战斗逻辑。

**验证：** `node --check src/js/*.js` 全部通过；`node --test tests/*.test.js` 全部通过；`node tools/browser-smoke.js` 全部场景通过。另用无头 Chrome 在 1440×900 桌面与 844×390 触屏横屏实际截图检查了首页/选关/塔防大厅/战斗/暂停/胜利/强化页/横版三选一与帮助弹窗，实测纯触屏点击底部关闭、遮罩点击关闭路径均退回暂停菜单，弹窗完全落在舞台内；复核塔防横屏奖励与按钮无重叠、toast 不压第 5 行、冷却角标与卡名不相交、选关翻页无重叠。

## 2026-12-23 四季分支小补丁：强化图标网格、持续伤害刷新余数与积寒文案

**更新类型：** 界面修复 / 战斗数值修正 / 帮助文案同步 / 测试

**改动内容：**
- **强化卡图标对齐 4×3 图集**：`src/css/action.css` 将新增 5 张卡的 `background-position` 全部改为 `skills.webp` 合法网格坐标并复用视觉匹配格子：`bubble`（奶瓶 `33.33% 50%`）、`crit`（带星红拳套 `0 0`）、`pierce`（木槌 `33.33% 0`）、`bossbane`（流星 `0 100%`）、`resonance`（扩音喇叭 `66.67% 0`）；修正原 `crit` 的 `75% 0`、`pierce` 的 `50% 0` 偏格及 `bossbane`/`resonance` 图标语义不匹配。
- **持续伤害刷新不再丢失余数**：`src/js/game.js` `updateProjectiles` 移除刷新时的 `poisonRem = 0` / `burnRem = 0`；仅当 `poisonUntil <= game.time` / `burnUntil <= game.time`（已断档）才重设 `poisonTick = game.time + 0.5` / `burnTick = game.time + DRAGON_BURN.interval`，持续期内刷新只延长 `poisonUntil` / `burnUntil`，保留原跳伤节奏与小数余数，双蛇/双龙/奶鸡加速下不再吞掉 Lv.1 强化增伤。
- **积寒倍率文案与过期说明**：`src/js/action.js` `showHelp()` 将第 10～12 关积寒增伤改为 `15% / 35% / 25%`；`README.md` 同步为 `15%、35%、25%`；顺手把 `src/js/menu.js` 敌人手册和 `README.md` 敌人表中仍写着“清完三批援军后灯格射手才能跨行合围”的旧说明改为“本行无敌人时即可跨行支援”。
- **测试**：`tests/season-mechanics.test.js` 新增 3 条回归：5 张新卡坐标必须落在合法 4×3 网格并匹配预期格子；`dotMul=1.2` 时毒/灼烧在中途 0.7s、1.1s 被重新命中后保留余数与原 tick，4 跳累计分别等于 `floor(4.8×4)=19`、`floor(2.4×4)=9`；帮助弹窗、README 与敌人手册的积寒倍率/合围说明同步且无旧值。

**影响范围：** 仅修改 `src/css/action.css`、`src/js/game.js`、`src/js/action.js`、`src/js/menu.js`、`README.md`、`tests/season-mechanics.test.js`、`CHANGELOG.md`；不涉及存档结构、经济、关卡配置与其他玩法数值。

**验证：** `node --check src/js/*.js` 全部通过；`node --test tests/*.test.js` 全部通过；`node tools/browser-smoke.js` 完整场景通过。另用无头 Chrome 在 1280×900 与 844×390（触屏模拟）下实际打开强化三选一弹窗检查 5 张新卡图标完整对齐，并核对 `upgradeChips` 5 个短标签（护盾/克星/暴击/破盾/共振）与暂停菜单「本局搭配」8 组搭配：桌面与手机横屏均无横向溢出，搭配卡片可滚动到底（手机横屏 `scrollHeight 1101 / clientHeight 641`，滚动范围 460px，最后一项可见）。

## 2026-12-23 四季分支体验修复、动作手感、构筑扩展与模块拆分（R 批次）

**更新类型：** 缺陷修复 / 平衡调整 / 操作手感 / 构筑扩展 / 可维护性 / 测试与文档

**改动内容：**
- **P0 缺陷修复**：`src/js/action.js` 的 `spawnEnemyShot` 改为普通/精英从敌人胸口 `enemy.y - enemyBodyHeight(enemy) * 0.55` 发弹，奶康降维子弹固定在 `DATA.arena.groundY - PLAYER_BODY_HEIGHT * 0.55`，不再跟随玩家当前高度（玩家起跳瞬间不再贴脸命中）。`src/js/game.js` 僵尸倒地计时 `deathAt` 改用 `game.time + DEATH_DURATION / 1000` 秒并随模拟时间移除，暂停时不流逝、2× 与结算节奏一致；咕咕嘎嘎一阶段补上 `!blocker`，贴到前排改为啃咬。`src/game.html` 静态进度改为 `0 / 0`，`src/action.html` 静态生命改为 `120 / 120`。
- **P0 持续伤害取整**：`src/js/tower-logic.js` 的 `tickDamage(mul)` 改为返回未取整的 `poison = 4*mul` / `burn = 2*mul`，新增 `applyTick(remainder, amount)`；`game.js` 每只僵尸以 `poisonRem` / `burnRem` 累计小数余数并在重新挂毒/灼烧时清零，1 级蛇/龙强化下一跳即可体现。`src/js/upgrade.js` 预览显示一位小数，`src/upgrade.html` 移除“有时需升多级才会变化”的说明。
- **P0 敌人蓄力预警**：`syncEnemyElements` 给普通敌人从起手到出手全程加 `.windup` 并写入 `--windup` 0→1，`.enemy.windup .enemy-figure::after` 绘制渐强蓄力环；首领仍只在剩余不足 0.3s 时亮起。
- **P1 共享音效模块**：新增 `src/js/audio.js`（`window.GameAudio`，`tone/noiseBurst/pop/play/has/names`），整合两模式原有音效名并重做 `swing/hit/hit-heavy/heavy/fire/dash/shield/ice/landing` 等分层打击音（噪声 + 音高层 + 轻微音高抖动）。`game.js` 与 `action.js` 删除各自合成器，统一经 `GameAudio.play`；`game.html` / `action.html` 在业务脚本前加载 `audio.js`。破盾、闪避破冰、首领落地/撞墙与重击命中接入对应新音效。
- **P1 横版动作手感**：`tryDash()` 允许在 `attack/heavy/fire` 的 `hitResolved` 后取消后摇进入冲刺；`tryAttack()` 在空中下落（`vy > 0`）或按住 `ArrowDown/KeyS` 时才进入跳劈，上升段改为短前冲轻拳（`airAttack`，伤害 ×0.75、范围 ×0.85、windup 前以 150px/s 前冲并钳制边界，结束清零连招，不强制下坠）。直接伤害加入连击阶梯：`combo.count >= 10` 时 ×1.1、`>= 25` 时 ×1.2，持续伤害不吃该倍率；`GAME_KEYS` 增加下方向键。
- **P2 构筑扩展**：`DATA.upgrades` 由 11 张扩到 16 张，新增 `bubble`（护体奶泡，+35 当前与上限护盾，可叠加）、`crit`（会心一击，20% 概率 160% 暴击）、`pierce`（破盾专精，对有盾目标 +60%）、`bossbane`（首领克星，对精英/首领 +25%）、`resonance`（共振易伤，共振期间承受伤害 +15%）；「奶香重拳」回调为所有直接攻击 +15%。`DATA.player.baseStats` 增加 `shieldBonus/critChance/critMul/shieldBreakMul/bossDamageMul/resonanceVuln`，`ActionLogic.MULTIPLIER_KEYS` 与 `applyUpgrade` 同步；`damageEnemy` 消费新倍率，`rollDirectDamage` 处理暴击，`resolveAttackHit/resolveSoundWave` 接入连击与暴击反馈。`DATA.synergies` 新增 3 组共 8 组：`bulwark`（奶泡壁垒：护盾上限 +40）、`executioner`（破阵合击：破盾/首领增伤倍率额外 ×1.2）、`echoing`（余音绕梁：共振持续时间 +1.5 秒）。顶部 `upgradeChips` 增加短名 `up.short` 与层数显示；升级弹窗改为 `scheduleUpgrade()` 延迟：空闲立即弹出，出招中等待收招或最多 0.6 秒，不再硬断挥拳/跳劈。`action.css` 为新卡补齐复用图集图标与短标签样式。
- **P1 四季终关与庭院平衡微调**：`DATA.boss.finalHpMul = 1.2`，`ActionLogic.levelConfig` 仅对第 12 关乘到 `bossHp`（3,024）；`DATA.boss.chill` 改为 `{10:.15, 11:.35, 12:.25, cap:2}`，玩家积寒时 `.player` 加 `chilled` 冰蓝光环；新增 `src/js/action-boss.js` 承载 `pickNextAction/chillDamage/wardChip` 纯规则并被 `action.js` 使用。庭院终关灯格远程改为“本行无存活敌人 + 射程内”即可 `guided` 支援奶康（不再等清完援军，仍受距离/冰冻/弹道限制），同步状态与帮助。庭院单位：奶鸡成本 120→90；奶狗撕咬附加 3 秒减速；奶羊/奶马可击退啃咬中的非 Boss 并打断 `eating`（仍共享 4 秒抗性）；奶豆治疗同目标 1 秒内前两只全额、第 3 只起按 50% 结算（`round`）；小铲子移除返还 50% 奶黄（仅手动铲除，`removePlant` 本身不返还）。
- **P2 无尽展示与文档**：新增 `ActionLogic.endlessMilestone(wave)`，无尽结算显示第 10/20/30/40/50 波称号（庭院常客/四季行者/无尽好手/雪夜传说/百战奶娃），仅展示、不产出奶币、不改结算规则。
- **P3 零构建模块拆分**：新增 `src/js/tower-data.js`（`TYPES/ZOMBIES/LAUGH_DAMAGE/DEATH_DURATION/UNIT_ORDER`）、`src/js/baby-video.js`（`BABY_VIDEO_CROP`、画布尺寸、背景键控与 `drawFrame`）、`src/js/action-touch.js`（触控设置默认值、v1→v2 迁移、边界求解、显隐与合并）、`src/js/action-boss.js`。`game.js` 改用 `TowerData` / `BabyVideo`，`action.js` 改用 `ActionTouch` / `ActionBoss`；`action.html` 与 `game.html` 按依赖顺序加载，`tests/helpers/browser-env.js` 自动补齐模块依赖。`AGENTS.md` 文件职责与 R 批次契约、`README.md` 操作/搭配/平衡说明、`docs/season-balance.md` R 批次复测记录同步更新。

**影响范围：** 修改 `src/js/action.js`、`src/js/game.js`、`src/js/action-data.js`、`src/js/action-logic.js`、`src/js/tower-logic.js`、`src/js/upgrade.js`、`src/js/progress.js`（无新存档字段）、新增 `src/js/audio.js`、`src/js/tower-data.js`、`src/js/baby-video.js`、`src/js/action-touch.js`、`src/js/action-boss.js`、`src/action.html`、`src/game.html`、`src/upgrade.html`、`src/css/action.css`、`tests/helpers/browser-env.js`、新增 `tests/season-polish.test.js` / `tests/season-mechanics.test.js` / `tests/module-split.test.js`、既有相关测试与 `tools/browser-smoke.js`、`README.md`、`AGENTS.md`、`docs/season-balance.md`。不改存档结构与既有经济/解锁规则；真机 iOS/Android 触控、帧率与听感仍未验收，本次只完成无头 Chrome 与固定输入样本验证。

**验证：** `node --check src/js/*.js` 全部通过；`node --test tests/*.test.js` 全部通过；`node tools/browser-smoke.js` 完整场景通过；`node tools/balance-sample.js --tactics 3 6 7 9 10 11 12`、`--solo --tactics 10 11 12`、`--rush --tactics` 均可完成并记录于 `docs/season-balance.md`。

## 2026-12-20 记录四季玩法、实战截图与后期平衡复测方法

- README 增加双模式章节对照、章末反制、擂台解锁与结算规则。附 Chrome 受控场景截图及单线、双线、反应延迟对照记录，说明样本与局限。
- 验证：检查两张实战截图、图片路径、素材预算与冒烟脚本护栏。当前游戏版本通过 Node 全套及 Chrome 完整冒烟，离线包在 Chrome 临时配置验证首页、选关、庭院与擂台共用进度。

## 2026-12-20 让冬章灯格射手在清完援军后跨行合围

- 末关第三批援军被击退且场上只剩奶康时，灯格射手可以转向支援。保留射程限制、冻结、弹道飞行与命中效果。合围弹带金色轮廓，状态栏和手册注明触发条件。
- 验证：新增灯格、非灯格、射程、冻结、清场及伤害用例，Node 全套与 JS 语法检查通过。Chrome 桌面和横屏查看合围弹道与状态栏。相同八组双线基础输入中，七组胜局的平均时长由约 460 秒降至 415 秒。

## 2026-12-20 冬章连续受击积寒，败北后给出具体对策

- 冬章落冰及终章红区连续命中加伤，最多两层，躲开一次清除并削甲。补充冰甲条、积寒提示和末浪预告。保留护盾、持续回复与单线永久强化。
- 败北显示致命攻击与建议，章末可直接练习对应首领。庭院标出失守行和突破的敌人。闯关首领倒地后不再弹出无效升级，收尾期间不会被余弹和光环翻盘。
- 验证：Node 全套与新增延迟反应用例通过，Chrome 横屏检查冰甲条、红区提示、两种败北页。固定输入复测单线、双线和延迟读招；仅代表相应脚本的结果。

## 2026-12-20 补齐首领手册与擂台入口，支持持牌反击和连战复测

- 首页可直接进四季擂台，敌人手册逐个列出庭院与横版的应对方法。备份预览显示连战纪录，更新显示字体子集。退出中的弹窗不再挡住下一个入口。
- 点击首领红圈可优先反击，保留选中的卡牌或铲子。模拟器增加 `--rush`，按同一套操作与休整规则完整打完连战。
- 验证：新增失败用例后通过 Node 全套与脚本语法检查。Chrome 检查桌面与小屏手册切换、肖像加载、擂台入口、焦点和旋转布局。固定输入连战在第三场落败，主动躲避后通过并只写入计时纪录。

## 2026-12-20 新增固定能力的首领练习和一命四战计时擂台

- 选关页可单练已开放的章末首领。四座章末关全部通过后开启一命四战，四场共享剩余生命与护盾，中途选择追击或休整。统一能力，不继承局外强化，不结算关卡奖励。
- v3 新增最佳连战用时，保留旧备份导入和落盘重试。界面显示分段用时与个人最佳。
- 验证访问限制、冷却与弹体清理、重开、失利、跨场切换、保存、旧备份兼容。用固定输入逐帧跑过连战，Chrome 验证入口、选择与受控结算。

## 2026-12-20 四季地块、庭院首领与冬日寒潮反制

- 春季莓垄加速生产，荷塘可选行退敌，秋季引风加速一列，冬季守灯补盾。章末三名新首领各替换末波一只普通敌人，红圈可反制。首领血条移到棋盘外。
- 奶康援军最多三队，部分双发回合和后续召唤改为可驱散的寒潮。新增单模式首通预算和主动应对样本用于判断后期压力。
- 通过 Node 测试、脚本语法和 Chrome 桌面及窄屏检查。使用固定种子比较常规、主动与单模式路线，实测竖屏旋转后的红圈落点可点击。

## 2026-12-20 让横版四季各有场景互动与首领招式

- 新增莓罐熊、荷笠蛙、枫扇狐的三组动作和四枚场景道具。选关、实战、暂停共用章节资料，首关教程与无尽保留奶康。
- 分别用走位、跳跃、冲刺、音波触发春莓、夏荷、秋枫、冬灯。首领技能统一预警与判定，防守后有反击期。冬章半血触发冰甲，终章串联四季招式。
- 用生产循环验证技能、闪避、重开与边界，用 Chrome 检查桌面和移动视口的图片、预警与选关入口，运行 Node 测试及浏览器冒烟。

## 2026-12-20 增加按真实首通预算逐帧运行的双模式对照样本

- `tools/balance-sample.js` 走实际强化购买、对局输入与结算，每关使用相同的八组种子。输出仅供版本间比较，不推断玩家胜率。
- 用 `node --test tests/balance-sample.test.js` 检查预算和可复现性，完成双模式十二关改动前抽样。

## 2026-12-20 收紧小屏入口和选关页布局并明确重置影响

- 首页按钮保留原有触控高度，在更小的横屏中可按可用宽度收缩。选关和强化页修正顶栏挤压，补齐展示字体新字形。重置提示列出双模式影响及备份入口。
- 验证：JS 语法、Node 全套、Chrome 冒烟通过；加测 568×320 和 320×568 两种入口可点击和选关标题不折行。

## 2026-12-20 提供本地存档导出、预览和确认恢复

- 在首页帮助中导出当前浏览器进度，导入先检查来源、版本和结构，核对本机与备份后才能覆盖。恢复时检测预览后的进度变化，不合并钱包。
- 验证：JS 语法、Node 全套与 Chrome 冒烟通过。临时浏览器配置实际下载并回读备份，检查取消、进度冲突、恢复和余额刷新。

## 2026-12-20 把首页帮助改为双模式敌人手册

- 选中敌人可翻看立绘、核心技能和两种玩法的应对方法。首次打开手册时才加载敌人图。
- 验证：JS 语法、Node 全套与 Chrome 冒烟通过，新增八个角色逐一选择与立绘解码检查，模拟横屏检查首领说明。

## 2026-12-20 按实战数值预览强化效果并让远程敌人入场后再蓄力

- 强化页读取两种玩法的纯逻辑，显示当前与下级实际效果及取整结果。强化声音遵循总静音开关。
- 贴边时远程敌人必须走进战斗屏再蓄力，避免在屏外持续射击。
- 验证：JS 语法、Node 全套与 Chrome 冒烟通过。模拟手机检查商店；固定输入模拟横版首关，复现并消除第二段精英停在屏外的僵局。

## 2026-12-20 加入四季主题配乐、首领战段落和无尽换季

- 使用 Web Audio 合成，复用对局音频上下文。总声音和配乐偏好独立保存；暂停、切后台和奶娃演出时淡出。无尽每五波更新场景和配乐。
- 验证：逐个 JS 语法、Node 全套、Chrome 冒烟通过。浏览器离线合成测试非静音和峰值，检查横屏暂停界面；未进行真机听感验收。

## 2026-12-20 庭院出兵行预报和首局布防引导

- 开局确定来敌行号，战斗侧栏显示下一名敌人的特性和抵达时间，临近时在栅栏显示倒计时。只展示可用手牌，首局提示随实际收集和放置推进。
- 验证：JS 语法、Node 全套与 Chrome 冒烟通过，另检查桌面和 844×390、667×320 模拟触屏的倒计时与卡牌布局。

## 2026-12-20 奶康出招预警、触控避让和战斗界面减负

- 冲锋路线、重砸落点及四种读条跟随战斗时间；手机遮挡奶娃时按键自动变淡，舞台外延展当季背景。
- 两种战斗只更新变化的文字。Chrome 空闲开局各采 60 帧，庭院和横版计数节点的子项变更分别从 180、120 降至 0，未测真机帧率。
- 验证：逐个 JS 语法检查、Node 全套与浏览器冒烟通过。桌面、模拟触屏截图检查受控冲锋、重砸和角色遮挡。

## 2026-12-20 加入双线三星挑战和四季徽章图鉴

- 双模式结算记录单局最高星级，旧档只给实际通关关卡补星。图鉴从现有进度计算点亮与金章，无额外奖励。
- 验证：逐个 JS 语法检查、Node 全套测试、Chrome 冒烟通过。桌面与模拟手机检查图鉴、选关和受控结算。

## 2026-12-20 重绘入口和战斗界面，加入强化搭配与波次预报

- 美术与交互。加入标题、双入口、四种奶娃表情和技能图标。本地加载站酷快乐体子集并附 OFL。各页面区分主行动、辅助按钮和返回导航。强化页优先展示已解锁角色并反馈花费，手机技能显示冷却。
- 玩法。横版每局一次重新抽取和五组双强化搭配，暂停可查搭配。庭院每季三关，支持锁定关预览和暂停时查看真实出兵计划。
- 测试。补充实际战斗效果、重抽、跨页和波次测试。浏览器冒烟等待溢出检查返回，分别验证视频资源读取与故障注入回收。Node 与浏览器冒烟均通过。无头浏览器检查了桌面和触控模拟截图。

## 2026-12-20 四季庭院与横版章节

- 美术与关卡。新增四张横版场景和一张四季棋盘图集。道路与远景分层滚动，飘落效果跟随减弱动态设置。横版选关展示章节、关名和开场对手。
- 关卡编排。横版每关首批三位敌人各不相同，与后续批次交换出场位置。保留每关敌人构成、经验、Boss、战斗段数和奖励。塔防沿用五行九列几何。
- 验证。Node 测试检查所有关卡的编排和总血量。无头浏览器检查桌面、窄屏选关及战斗截图。

## 2026-12-20 保存失败重试与连续闯关

- 修复与交互：两模式结算保存失败时可重试，强化与重置失败不再提示成功。重试重新读取最新余额。塔防切出暂停，两模式页面隐藏时暂停进行中的对局。
- 横版通关后仅在下一关已解锁时提供直达入口。跳关后选关提示指出需要补齐的关卡。
- 验证：Node 测试与浏览器冒烟通过，含写入异常、受控结算重试、跨页跳转、桌面和窄屏按钮命中检查。

## 2026-12-18 经济成长重做、横版通关集合、难度阶梯平滑、单位与强化口径修正、无尽出怪稳定（Q 批次）

**更新类型：** 平衡调整 / 经济系统 / 存档字段 / 交互修正 / 测试与文档

**改动内容：**
- **Q-1 奶币—强化曲线重做（方案 1）**：`src/js/economy.js` 将 `UPGRADE_COSTS` 压平为 `[50, 100, 200, 350, 550, 800, 1100]`（单线满级 3,150）；首通奖励改为 `50 + 20(n-1) + 5(n-1)²`（第 1 关 50 → 第 12 关 875，单模式合计 4,450、两模式 8,900），重复通关仍为 30%（最低 10）。鼠 / 兔 / 鸡三线冷却强化改为共享一条 7 级阶梯：新增 `COOLDOWN_KEYS`、`isCooldownUpgrade(key)`、`cooldownUpgradeTotal(progress)`，`buyUpgrade()` 按三线合计等级计价，合计 ≥ 7 返回 `{ ok: false, reason: 'capped' }` 且零扣费，`upgradeCost()` / 模式内 `min(0.7, 合计×0.1)` 效果不变。`src/js/upgrade.js` 冷却卡显示“冷却缩减合计 X%（三线共享 y/7 级）”与统一下一级价格，封顶后显示“冷却缩减已达上限”并禁用；`src/css/upgrade.css` 新增 `.effect-shared`；`src/upgrade.html` 补充共享规则说明。全角色含共享冷却合计 34,650，两模式全首通覆盖约 25.7%。
- **Q-2 模式 B 真实通关集合与双轨解锁（方案 2）**：`src/js/progress.js` 新增 v3 字段 `actionCleared`（1–12 去重升序，`defaultProgress` / `FIELDS` / `normalize()` 同步维护；旧档缺失时按 `1..actionHighestCleared` 回填，存在时不再回填，v1 为空、v2 经 `normalize` 回填）；`actionLevelsUnlocked(endlessWave, cleared?)` 改为“无尽每 3 波一关”与“从第 1 关起连续通关数 +1”取更远者（单参保持旧结果），`normalize()`、`action-levels.js`、`action.js` 入口校验都传入 `actionCleared`。`GameEconomy.settleActionLevel()` 按关卡是否在集合中判首通并维护集合与最高记录（低关通关不覆盖最高记录）。选关页按集合显示已通关状态与计数、解锁指引同时列出“通关上一关 / 无尽达到 X 波”两条路径、初始化时 `trackStart` 定位到 `actionSelectedLevel` 所在页；`src/action-levels.html` 规则文案同步。
- **Q-3 两模式逐关难度阶梯平滑（方案 3）**：`src/js/tower-logic.js` 的 `levelWaveCount()` 改为每 3 关 +1（5/5/5/6/6/6/7/7/7/8/8/8，12 关封顶并沿用越界上限）、`levelScaling().hp` 改为每关 ×1.12，`levelWaves()` 每波唐包最多 1 只（重复抽到替换为 `cone`）；`src/js/action-data.js` 的 `level.progression` 改为 `hpPerLevel: 0.08`、`bossHpPerLevel: 0.10`、`extraScreenEvery: 5`、`extraEnemyEvery: 3`。塔防逐关总血量 5,695 → 69,206（L12 较原约 129.5k 下降约 46%），最大单关增幅 92% → 60%（L7）；横版 L12 总血量 18,729，除第 2 关教学转常规（+81%）外最大单关增幅 52% → 36%（L4），段数为第 1 关 2 段、第 2–5 关 3 段、第 6–10 关 4 段、第 11–12 关 5 段。
- **Q-4 过强/过弱单位与强化口径修正（方案 4）**：`src/js/game.js` 中 `TYPES.pig` 改为 `cost: 110, hp: 320, rate: 10, produce: 30`（3 奶黄/秒、约 37 秒回本），`TYPES.tiger` 改为 `cost: 210, rate: 0.95, damage: 62`（约 65 DPS）；`TYPES` 说明文案同步。`tower-logic.js` 的 `modeAUpgrades().babyUses = 1 + ceil(egg/2)`（0→1、1→2、3→3、5→4、7→5，满级每行 5 次、全场 25 次）；`triggerBaby()` 对唐包 / 奶康的伤害改为 `floor(LAUGH_DAMAGE[type] × game.scaling.hp)` 且不再乘 `babyDamageMul`（恒定占最大生命 59% / 33%），普通敌人仍直接笑倒。`src/js/action-data.js` 的「奶香重拳」文案改为“所有直接攻击伤害 +20%”；`src/js/upgrade.js` 中蛇 / 龙模式 B 文案改为“音波与持续伤害 +20%/级”，虎 / 牛 / 猴模式 B 改为“所有直接攻击伤害 +15%/级”，奶蛋模式 A 显示“+1次/2级”；帮助文本同步修正大笑比例、波数（5–8 波）与手机横屏两列卡牌栏描述（`src/js/game.js`、`src/index.html`）。
- **Q-5 无尽出怪稳定与唐包光环限频（方案 5）**：`src/js/action-data.js` 的 `endless` 新增 `spawnWeights: { basic: 5, cone: 3, bucket: 2, runner: 3, spitter: 2, brute: 1 }` 与 `maxBrutePerWave: 2`；`src/js/action.js` 的 `startWave()` 改为 `pickWeightedType()` 按权重抽类型，同波唐包超限时从非唐包类型按权重重抽；`updateEnemySupport()` 的唐包降智光环改为共享跳：以 `player.auraLockUntil`（比较加 1e-4 容差）限制每 `aura.interval`（0.5 秒）至多结算一次，取范围内存活唐包 `enemyDamage()` 最大值调用 `drainPlayer()`，仍无视受击无敌帧、先扣护盾并跳过 `dying`；`createPlayer()` 初始化 `auraLockUntil: 0`。
- **Q-6 测试与文档**：更新既有契约测试（`tests/level-config.test.js`、`tests/tower-logic.test.js`、`tests/integration.test.js`、`tests/currency-split.test.js`、`tests/upgrade-effects.test.js`、`tests/balance-tuning.test.js`、`tests/enemy-skills.test.js`、`tests/action-levels-ui.test.js`、`tests/progress-store.test.js`、`tests/save-migration.test.js`、`tests/combat-upgrade.test.js`、`tests/mobile-layout.test.js`），并新增回归：冷却共享阶梯同价/封顶零扣费/旧档超 7 级、模式 B 跳关按真实关卡判首通与旧档回填、双轨解锁与选关页翻到选中页、塔防与横版逐关总血量增幅上限、奶猪/奶虎数值与产出、大笑次数阶梯与唐包/奶康 59%/33% 占比及不吃攻击强化、无尽权重出怪与同波唐包 ≤2、多只唐包光环共享 0.5 秒只结算最高伤害。`tools/browser-smoke.js` 强化页增加“三线共享”提示断言；同步 `README.md`、`AGENTS.md` 与 `src/action-levels.html` 解锁规则文案。

**影响范围：** 修改 `src/js/economy.js`、`src/js/progress.js`、`src/js/upgrade.js`、`src/js/tower-logic.js`、`src/js/game.js`、`src/js/action-data.js`、`src/js/action.js`、`src/js/action-levels.js`、`src/css/upgrade.css`、`src/upgrade.html`、`src/index.html`、`src/action-levels.html`、`tools/browser-smoke.js`、相关测试、`README.md`、`AGENTS.md`。存档新增 `actionCleared` 字段（旧档读取时自动回填并落盘），强化价格与首通奖励表变更会对所有玩家生效，已购等级不回溯；模式 A `ZOMBIES` 数值未动。验证：全部 JS/测试/冒烟脚本 `node --check` 通过；`node --test tests/*.test.js` 341 项全部通过；`node tools/browser-smoke.js` 9/9 场景通过。

## 2026-12-17 审查修复（一）：奶娃演出失败回收、存档只读不写与迁移安全、帮助 Esc 逐层返回（P 批次）

**更新类型：** 缺陷修复 / 健壮性 / 测试

**改动内容：**
- **P-1 模式A 奶娃演出失败兜底**：`src/js/game.js` 的 `startBabyPerformance()` 改为单一 `finish()` 收尾，统一处理 `ended`、`error`、`play()` 两次被拒（自动播放拦截）、视频卡死兜底超时（默认 8s，`loadedmetadata` 到达后按 `min(8s, max(2.5s, duration + 1.5s))` 收紧）与 `stopBabyPerformances()`；收尾时移除演出容器、调用 `video.pause()`、取消 rAF、清除兜底定时器并清理 `activeBabyVideos`/`activeBabyRenderers`/新增的 `activeBabyCleanups`。`playBabyVideo()` 改为返回 `Promise<boolean>`（静音重试成功才提示“本次以静音播放”，两次均失败返回 false），`resumeBabyPerformances()` 恢复播放失败时同样触发收尾；`watchBabyPerformance()` 每帧先确认 `activeBabyVideos.has(video)` 再续排 rAF，避免残留循环。玩法数值与演出命中伤害不变。
- **P-2 存档读取只读不写与迁移安全**：`src/js/progress.js` 的 `save()` 返回是否写入成功；`load()` 增加 `readRaw`/`parseJson`/`hasKey`，当 `store.getItem(v3)` 与规范化后的 `JSON.stringify(progress)` 完全一致时不再写回（普通页面读取零 `setItem`），仅首次建档、存在 v1/v2 旧键、损坏档或 v3 需要规范化补全（如陈旧 `unlocked`、负数 `endlessBest.wave`）时落盘；写盘失败时直接返回合并结果且不删除 v1/v2，旧键只在 v3 写入成功或已与合并结果等价后删除（含损坏旧键清理）。
- **P-3 模式B 帮助弹窗 Esc 逐层返回**：`src/js/action.js` 移除 `state.helpReturn`，新增模块内 `dismissHelp` 收尾回调：`showHelp()` 打开帮助时登记，暂停菜单的“知道了”(`#helpClose`) 与 `Esc`/`P` 都只退回暂停菜单（`openPauseOverlay()`），不再直接恢复对局；`openOverlay()`/`closeOverlay()` 重置该回调，暂停菜单上再按 `Esc`/`P` 仍恢复游戏。
- **P-4 测试与文档**：新增 `tests/baby-performance.test.js`（`error`、`ended`、`play()` 被拒、兜底超时、重开清理五条用例）；`tests/save-migration.test.js` 新增“v3 已完整时只读不写”“写盘失败保留旧键并可重试迁移”；`tests/accessibility.test.js` 新增帮助弹窗 `Esc`/`P` 返回暂停菜单；`tests/helpers/browser-env.js` 的 DOM 桩补齐 `parentNode`、`remove()` 与 `dispatch()`；`tools/browser-smoke.js` 塔防桌面场景增加播放被拒与 `error` 回收断言，横版桌面场景增加“暂停→玩法说明→Esc 回暂停菜单→Esc 恢复”断言；同步 `AGENTS.md`。验证：`node --check` 全部通过，`node --test tests/*.test.js` 全部通过，`node tools/browser-smoke.js` 全部场景通过。

**影响范围：** 修改 `src/js/game.js`、`src/js/progress.js`、`src/js/action.js`、`tests/baby-performance.test.js`（新增）、`tests/save-migration.test.js`、`tests/accessibility.test.js`、`tests/helpers/browser-env.js`、`tools/browser-smoke.js`、`AGENTS.md`、`CHANGELOG.md`。不改变玩法数值、关卡配置、存档结构、界面布局与既有正常路径行为。

## 2026-12-16 模式二二段跳气流特效 + 强度平衡调整（O 批次）

**更新类型：** 表现增强 / 平衡调整 / 测试与文档

**改动内容：**
- **O-1 二段跳气流特效**：`src/js/action.js` 的 `startJump()` 在自增前记录 `const airJump = p.jumps > 0`，只有真正的二段跳（已消耗一次跳跃后空中再跳）在起跳同一更新帧调用 `spawnJumpJet(p)`；土狼时间/首次跳不会触发，跳跃次数用尽后不重复触发。新函数在 `effectLayer` 追加 `.jump-jet`（`left=p.x`、`top=p.y+2`，内含 `.jet-ring`、`.jet-ring.r2` 两层空气环与 `.jet-streak.s1–s4` 四道短气流，520ms 后移除）。`src/css/action.css` 新增 `jetRing`（0.46s 向外扩散并保持中段可见）与 `jetStreak`（0.42s 向下扇形展开）关键帧，`.jump-jet { z-index:1; pointer-events:none }` 位于敌人(2)/角色(3)之下，特效只出现在脚底及下方，不遮挡人物、血条、敌人与触控操作；`prefers-reduced-motion` 下不生成并在 CSS 中隐藏。玩法数值、跳跃速度、重力、碰撞与 `p.x/p.y` 均未改动。
- **O-2 测试**：`tests/action-pose.test.js` 新增真实 `action.js` 集成测试（一段跳不触发、未解锁不触发、解锁后二段跳同帧生成且位于脚底、包含 2 环 + 4 气流、次数用尽不重复、落地重置后可再次触发、减动效不生成且玩法正常）；资源契约补充 `.jump-jet/.jet-ring/.jet-streak/jetRing/jetStreak` 与 `spawnJumpJet` 断言；`tools/browser-smoke.js` 横版桌面场景通过真实页面验证气流同帧生成、位置对齐触发脚底、6 个子节点、`z-index:1/pointer-events:none` 与动画名、次数用尽不重复。验证：`node --check` 通过，`node --test tests/*.test.js` 313 项全部通过，`node tools/browser-smoke.js` 9/9 通过，无头 Chrome 截取 40/120/240/360ms 画面确认位于脚底、不遮挡角色。
- **O-3 模式二强度平衡：按方案一削弱辅助续航与精英远程（已实施）**：根因是辅助单位叠加：旧值下奶豆 10 点/1s、半径 220 且多只叠加，牛来 60 护盾/4s、半径 220 且多只错峰刷新；2 奶豆 + 1 牛来给咕咕嘎嘎提供约 20 HP/s 治疗 + 15 盾/s（3 奶豆约 30 + 15），把基础三连约 61.9 DPS 压到净 17–27 DPS，拖长其远程阶段；旧光环虚线圈半径仅约 119px，小于实际 220px。调整：`src/js/action-data.js` 中 `basic.heal` 改为 `{ radius: 180, amount: 6, interval: 1.5 }`，`bucket.shieldAura` 改为 `{ radius: 180, amount: 40, interval: 6, breakDelay: 2 }`，`elite.ranged` 改为 `damageMul: 0.55`、`interval: 2.0`（基础单发 18×0.55=9.9→10，受肥嘟嘟光环 12；半血近战阶段不变）。`src/js/action.js`：`updateEnemySupport` 用 `healLockUntil` 限制同一目标 1.5 秒内只接受一个奶豆治疗（多只不叠加，比较含 1e-4 容差）；用 `shieldLockUntil` 限制同一目标每 6 秒最多获得一次牛来护盾（多只牛来不能错峰补盾），`damageEnemy` 破盾时把该目标锁抬到 `max(原锁, 当前时间 + 2)` 保证破盾后至少 2 秒不可补盾；`spawnEnemy` 初始化两个锁字段。`src/css/action.css` 按实际半径重算模式 B 光环虚线圈：basic/bucket 500%×290%（180px）、cone 611%×355%（仍 220px）、brute 307%×178%（160px）。保留 L 音波为定向中程技能，不改为全图；模式 A 的 `ZOMBIES` 数值未动。
- **O-4 测试与文档**：`tests/enemy-skills.test.js` 更新为模式 B 新数值并新增“多只牛来不接力补盾 / 破盾后 2 秒保护期”“180px 半径边界”“治疗 1.5 秒锁定不叠加”断言，`tests/balance-tuning.test.js` 模式 B 平衡 C 用例改为验证只结算一次 6 点治疗且不叠加（塔防用例保持旧值不变）；同步 `README.md` 敌人表与平衡说明、`AGENTS.md` 模式 B 平衡契约。验证：`node --check` 全部通过，`node --test tests/*.test.js` 314 项全部通过，`node tools/browser-smoke.js` 9/9 通过。

**影响范围：** 修改 `src/js/action-data.js`、`src/js/action.js`、`src/css/action.css`、`tests/action-pose.test.js`、`tests/enemy-skills.test.js`、`tests/balance-tuning.test.js`、`tools/browser-smoke.js`、`README.md`、`AGENTS.md`、`CHANGELOG.md`。模式 A 数值、玩家属性/技能数值、关卡波次、碰撞、素材与桌面/移动端交互不变。

## 2026-12-16 手机端塔防横屏布局修复 + 横版操控设置自由拖动/按按钮调参（N 批次）

**更新类型：** 移动端布局修复 / 交互重构 / 测试与文档

**改动内容：**
- **N-1 塔防手机横屏五条行完整可见**：`src/css/styles.css` 移除旧的 `@media (max-width:900px) and (orientation:landscape)` 与 `html.force-landscape` 两套右 326px 卡牌栏规则，改为统一的 `html.landscape-mode` 塔防对局布局：顶栏固定单行 34px、字号与按钮紧凑（覆盖 `max-width:560px` 泄漏到 CSS 旋转回退里的顶栏换行/全宽规则），`.game-layout` 为 `clamp(156px,20vw,210px) minmax(0,1fr)`，`.deck-panel` 置左（`order:1`）且 `.card-grid` 固定两列、卡牌区可纵向滚动，`.play-column` 置右（`order:2`）；`#app` 高度锁定 `var(--vl-height, 100dvh)` 并保留 `overflow-y:auto` 纵向滚动兜底。`src/js/game.js` 新增 `fitTowerBoard()`：按右侧剩余高度与 1080:550 比例计算并在 150px–列宽内约束 `.board-frame` 宽度，横向居中；在 `hideHome()`、`resize/orientationchange/load/DOMContentLoaded` 与 `syncOrientation()` 时重新计算，暴露 `__nailongTower.fitTowerBoard`。390×844 旋转回退（逻辑 844×390）下顶栏由 129px 恢复单行，棋盘底边 355/390，第五行完整可见且可点选种植；真实横屏 844×390、568×320、667×375、915×412 等尺寸均验证五条行同屏。
- **N-2 横版触控按键改为每按钮独立自由布局**：`src/action.html` 的 `#touchControls` 去掉 `.touch-cluster` 网格，7 个 `[data-touch]` 按钮与 `#touchJoystick` 平铺；`src/css/action.css` 以 `left/top: var(--ctrl-x/y)` + `translate(-50%,-50%)` 绝对定位，每按钮尺寸/字号/透明度由 `--ctrl-w/h/font/opacity` 独立控制，默认布局与旧版 844×390 完全一致（80px 普通键、96px 普攻、170×88 摇杆）。`src/js/action.js` 将触控设置升级为 v2：`{ dirMode, buttons: { 8 个控件: { x, y, size, opacity } } }`，`x/y` 存逻辑视口比例（`null`=默认布局），每个控件尺寸 80%–160%、透明度 30%–100%；`applyTouchSettings` 写入 `:root` 的 `--touch-<控件>-x/y/scale/opacity` 与元素 `--ctrl-*` 变量，`resize()` 时按新视口重算与钳制；持久化键 `nailong-action-touch-settings-v2`，读取旧 v1 时自动迁移方向模式与全局大小/透明度并写入 v2（旧位移偏移弃用），`setTouchSettings` 兼容旧顶层 `size/opacity` 并让 `buttons` 内 patch 覆盖。
- **N-3 操控设置改为全屏拖动编辑 + 选中后调该按钮参数**：`#touchSettings` 改为全屏编辑层（遮罩 + 顶部 `#touchBars` 浮动工具栏，`.touch-controls` 在编辑时显示于遮罩上方、工具栏 `z-index:90` 高于按钮）：直接按住任意按钮拖动即可自由摆放，落点按 `Orientation.point` 换算局部坐标并钳制在工具栏下方与视口内，写回比例并保存；点按/拖动即选中该按钮（`.layout-selected` 高亮），工具栏显示 `当前按钮：xx`，`#tsSizeInput` / `#tsOpacityInput`（`data-ts="size|opacity"`）仅在选中后启用并只修改该按钮，显示 `#tsSizeOut` / `#tsOpacityOut`；移除旧的位置偏移滑杆（`leftX/leftY/rightX/rightY`）与 `data-ts-out` 四键。支持方向键/摇杆切换（隐藏的选中控件自动取消）、`#touchSettingsReset` 恢复默认、`#touchSettingsDone` 关闭并恢复对局；摇杆同样可选中拖动并单独调大小/透明度。编辑模式不触发 `pressTouch`，关闭后布局保留且输入正常；新增导出 `selectTouchControl/getSelectedTouchControl/beginTouchDrag/moveTouchDrag/endTouchDrag/getTouchControlLayout/resetTouchSettings`。
- **N-4 测试与文档**：`tests/mobile-controls.test.js` 重写 N-1 测试（默认布局、每按钮独立变量与持久化、范围收敛、v1→v2 迁移、选中/拖动/边界钳制/只改选中按钮/隐藏控件取消选中/关闭保留/恢复默认）；`tests/mobile-layout.test.js`、`tests/orientation.test.js` 同步新样式契约；`tools/browser-smoke.js` 塔防手机场景改为验证五条行完整可见、左两列卡牌可滚动、第五行 `elementFromPoint` 可点种植（旋转回退与真实横屏），横版手机场景以真实指针事件验证拖动、点选、滑杆只改所选按钮、摇杆拖动与调参、刷新持久化与恢复默认；同步 `README.md`、`AGENTS.md`。验证：`node --check` 全部通过，`node --test tests/*.test.js` 312 项全部通过，`node tools/browser-smoke.js` 9/9 通过，无头 Chrome 截图目检塔防旋转回退与横版设置编辑界面。

**影响范围：** 修改 `src/css/styles.css`、`src/js/game.js`、`src/action.html`、`src/css/action.css`、`src/js/action.js`、`tests/mobile-controls.test.js`、`tests/mobile-layout.test.js`、`tests/orientation.test.js`、`tools/browser-smoke.js`、`README.md`、`AGENTS.md`、`CHANGELOG.md`。不改玩法数值、碰撞、关卡、素材与桌面端布局；旧版触控设置 v1 本机数据自动迁移。

## 2026-12-16 修复桌面端被误判为手机横屏/触控版（设备识别）

**更新类型：** 设备兼容修复 / 测试

**改动内容：**
- `src/js/orientation.js`：重写 `isTouchDevice()` 与 `isMobileViewport()`。优先用 `(pointer: coarse/fine)`、`(any-pointer: fine)`、`(hover: hover)` 判定主输入方式：主指针为鼠标/触控板时即使 `navigator.maxTouchPoints > 0`（带触摸屏的 Windows 笔记本）或存在 `ontouchstart` 也按桌面处理，不再给整站加 `landscape-mode` / `force-landscape`；仅当没有精细指针/悬停能力的窄窗口才回退移动布局。手机/平板（主指针 coarse）逻辑保持不变。
- `src/js/action.js` `syncTouchUi()`：不再仅凭 `viewport.width <= 900` 显示虚拟按键，改为 `Orientation.isTouchDevice() || (pointer: coarse) || viewport.rotated`，桌面窄窗口不再退化成手机触控界面。
- 测试：`tests/orientation.test.js` 新增"触屏笔记本（maxTouchPoints>0 但主指针 fine）与桌面窄窗口按桌面处理"断言（含 `touch-ui` 不出现）；`tests/mobile-layout.test.js` G-3 改为窄窗口无触摸不显示虚拟按键、触摸设备横屏才显示；`tools/browser-smoke.js` 两处模拟手机窄视口的场景显式启用触摸模拟以贴合真机。
- 验证：`node --test tests/*.test.js` 310 项全部通过；`node tools/browser-smoke.js` 9/9 通过。

**影响范围：** `src/js/orientation.js`、`src/js/action.js`、`tests/orientation.test.js`、`tests/mobile-layout.test.js`、`tools/browser-smoke.js`、`CHANGELOG.md`。不改玩法、数值、素材与移动端真机逻辑。

## 2026-12-16 横版奶娃动作素材一致性修复（同源脚型 / 双脚比例校正 / 另一只手冲拳）（M 批次）

**更新类型：** 素材一致性修复 / 动画缺陷修复 / 测试与文档

**改动内容：**
- **M-1 定位问题**：跑步四相中 `runA/runB/runD` 来自 `run-cycle.png`（角色高 256、深棕脚型，前/后脚掌约 54×58 / 49×55），而 `runC` 来自另一张独立生成的 `run-alt.png`：角色整体偏宽（包围盒 190px vs 154–162px，躯干 +22%）、脚色偏浅（均值 RGB 174/111/34 vs 140–157/86–97/23–27）、带爪且前脚明显偏大（前脚 106×65 vs 后脚 71×30，面积比 1.77:1），因此混用素材导致 C 帧像"脚变胖"并帧间跳变；`runA/runC` 的跨步也来自不同模型，左右腿未真正交替。普攻 `punchB.png` 来自旧 `punch-alt.png`，仍是同一只手前伸，没有换手。
- **M-2 统一跑步与冲拳素材来源**：以 `run-cycle.png` 左上格（A 帧）为基准图重新编辑生成 `source-baby-poses/run-alt.png`（同一角色模型/比例/深棕无爪脚型，仅把步态改为对侧跨步：原后蹬腿变为前伸落地、原抬膝前腿变为屈膝后踢）；以 `punch.png` 白底图为基准重新编辑生成 `source-baby-poses/punch-alt.png`（另一只手前伸、原出拳手收回到身侧且拳头可见）。旧版两张素材已覆盖废弃。`prep-baby-poses.py` 的 `RUN_FRAMES`/`SPECS` 来源不变，重新生成后 `runA–runD` 角色高 255–256、躯干宽 113/124/115/138、暗棕脚掌配色一致；`punch`/`punchB` 身高 256、站姿与双脚包围盒一致（前脚 49×37 / 后脚 50×46 与 50×45 / 49×37）。
- **M-3 runC 双脚比例与透视校正**：`tools/prep-baby-poses.py` 新增 `_foot_components`、`_scale_masked`、`harmonize_run_c_feet`（`runC` 生成后自动执行，预乘 alpha 采样避免边缘发黑/重影）：后脚（左侧抬起）以右上脚踝为轴等比放大 7% → 52×50→55×53；前脚（右侧着地，离镜头更近可略大）以左下触地点为轴长度收到 88%、厚度增到 105% → 71×34→62×35；前/后脚长比 1.37→1.13，脚掌面积 1421 / 862，与 `runA`（1335 / 1075）同量级，消除"前脚偏大偏胖、后脚偏小"的不协调。`python tools/prep-baby-poses.py` 可重复生成且 `runC.png` 哈希稳定（`5a4c8637…`）。
- **M-4 左右手冲拳与左右腿交替确认**：`action-pose.js` 既有 `comboIndex % 2` 选帧（第 1/3 段 `punch`、第 2 段 `punchB`）与四相等分取帧无需改逻辑；新素材下第 1 段近侧手前伸、第 2 段远侧手前伸且原出拳手收回到身侧，左右手动作完整且站姿/脚部一致；跑步循环 A（前膝抬起/后腿后蹬）→ B 通过 → C（前腿伸直落地/后腿屈膝后踢）→ D 通过，左右腿真实交替。不改任何战斗数值、命中判定、移动速度与碰撞。
- **M-5 测试与文档**：`tests/action-pose.test.js` 资源契约补充 `run-alt.png`/`punch-alt.png` 尺寸与"`runC` 与 `runA` 不同、`punchB` 与 `punch` 不同、镜像 `run-b.png` 不存在、`harmonize_run_c_feet` 存在"断言；同步 `README.md`、`AGENTS.md`、`src/assets/baby/README.md`。验证：`python tools/prep-baby-poses.py` 可重复生成 9 帧，`node --check` 全部通过，`node --test tests/*.test.js` 全部通过，`node tools/browser-smoke.js` 9/9 通过，无头 Chrome 截图目检四个跑步帧与两帧冲拳。

**影响范围：** 修改 `src/assets/source-baby-poses/run-alt.png`、`punch-alt.png`（覆盖更新），`src/assets/baby/poses/{runC,punchB}.png`（重新生成），`tools/prep-baby-poses.py`、`tests/action-pose.test.js`、`README.md`、`AGENTS.md`、`src/assets/baby/README.md`、`CHANGELOG.md`。不改 JS 逻辑、数值与样式。

## 2026-12-16 横版奶娃跑步循环优化（位移同步步频 / 四相序列帧 / 髋轴与过渡）（L 批次）

**更新类型：** 动作动画优化 / 素材补充 / 测试与文档

**改动内容：**
- **L-1 四相跑步序列帧与交替冲拳帧**：新增 `src/assets/source-baby-poses/run-cycle.png`（侧视跑步循环 2×2 图）、`run-alt.png`（对侧跨步补画：前腿伸直落地/后腿屈膝后踢）、`punch-alt.png`（另一只手冲拳）；`tools/prep-baby-poses.py` 增加 `RUN_FRAMES` 与 `punchB` 规格，输出 `poses/runA.png`–`runD.png`（A/B/D 取自循环图，C 用对侧跨步补画）与 `poses/punchB.png`（统一 352×304、脚底基准 `(88,144)`、面朝右）；`run.png` 保留给冲刺残影、跳跃/下落与回退。`poses/` 现共 9 帧。曾试验把下半身镜像生成对侧跑步帧，但脚掌朝向反转、髋部出现接缝，已弃用并改为补画，特此记录避免回退。
- **L-2 步频按实际位移驱动**：`action.js` 玩家新增纯视觉字段 `runPhase/runBlend/runTurn/runFacing/runSpeedNorm`，`updatePlayer` 在 `clampPlayerX()` 后调用 `updateRunVisual`，用 `runPhase += |dx| / runStride × 2π` 推进相位，减速 `slowMul` 与移速强化自动同步，顶墙无位移不推进、顿帧后不空转；跨过触地节点生成 `run-dust` 尘土（生命周期 340ms）。移动方向、速度计算、边界钳制、碰撞与命中逻辑完全不变。
- **L-3 跑步姿态重构**：`action-pose.js` 新增 `hipRot` 通道与参数 `runStride/runSquash/runStretch/runLeanAmp/runSkidLean/runEnterTime/runExitTime/runTurnTime/runSpeedMin/runSpeedMax`（`action-data.js` 同步，`leanRun` 8→9）；`run` 分支按相位输出触地挤压/腾空伸展、触地/腾空起伏 5.2px、髋轴前倾与转向刹车、四相等分取帧（A 跨步 → B 通过 → C 对侧跨步 → D 对侧通过，左右腿交替），`rigX` 归零；普攻 `punchPose` 按 `comboIndex % 2` 在 `punch`（第 1/3 段）与 `punchB`（第 2 段，另一只手冲拳）间交替，减动效下同样切帧但无前冲位移；减动效跑步固定 `runA` 帧与前倾、无起伏/挤压。
- **L-4 分层样式与过渡**：`action.js` 角色 DOM 改为 `.player-shadow` + `.player-rig > .rig-lean > .rig-body-wrap > .player-sprite`；`render()` 写入 `--hip-rot` 与阴影缩放/透明度（`--shadow-s/--shadow-o`）；`action.css` 新增 `.player-shadow`、`.rig-lean`（绕 58% 髋部轴前倾）、`.run-dust` 与 `runDust` 关键帧，减动效隐藏尘土；起步/停下/转向用混合值缓动，攻击/受击/倒地优先级不变。
- **L-5 测试与文档**：`tests/action-pose.test.js` 更新跑步纯函数断言与三连左右手交替断言（第 2 段 `punchB`），新增真实 `action.js` 集成测试（位移同步：减速/加速同比、顶墙与顿帧冻结、尘土、停下淡出、转向刹车；三连交替切帧且伤害不变）；`tools/browser-smoke.js` 更新跑步四相帧、髋轴前倾与 `--shadow-s` 断言；同步 `README.md`、`AGENTS.md`、`src/assets/baby/README.md`。验证：`node --test tests/*.test.js` 309 项通过、`node tools/browser-smoke.js` 9/9 通过，`python tools/prep-baby-poses.py` 可重复生成 9 帧。

**影响范围：** 修改 `src/js/action-pose.js`、`src/js/action-data.js`、`src/js/action.js`、`src/css/action.css`、`tools/prep-baby-poses.py`、`tools/browser-smoke.js`、`tests/action-pose.test.js`、`README.md`、`AGENTS.md`、`src/assets/baby/README.md`、`CHANGELOG.md`；新增 `src/assets/source-baby-poses/{run-cycle,run-alt,punch-alt}.png`、`src/assets/baby/poses/{runA,runB,runC,runD,punchB}.png`。不改任何战斗数值、移动速度、输入方向、碰撞与结算逻辑，模式 A、首页、强化页、移动端布局逻辑不受影响。

## 2026-12-16 横版奶娃改用固定画布关键帧（待机/战斗待机/跑步/挥拳/踢腿）（K 批次）

**更新类型：** 动作动画重构 / 素材管线 / 缺陷修复

**改动内容：**
- **K-1 关键帧素材与加工脚本**：新增 `src/assets/source-baby-poses/{idle,run,punch,kick}.jpg` 保存四张动作参考图；新增 `tools/prep-baby-poses.py`，按饱和度 + 连通域抠出主体、剔除腿间白底空洞与脚底棚拍阴影、去白边，再按身高等比缩放到 256px（2x）并放入统一 **352×304** 透明画布（游戏内 176×152，脚底基准点 `(88,144)`、髋部中线对齐 x=88、角色统一面朝右）。生成 `src/assets/baby/poses/{idle,run,punch,kick}.png`。移除已废弃的两件式骨架素材 `body.png`、`arm.png` 与 `tools/prep-baby-rig.py`，重写 `src/assets/baby/README.md`。曾尝试把跑步帧下半身镜像生成交替步态 `run-b.png`，但脚尖朝向与上半身相反、上下半身像接反，已弃用并由单帧跑步循环替代。
- **K-2 姿态纯函数改为帧驱动**：重写 `src/js/action-pose.js`：`poseFor(input)` 输出 `pose / stage / frame / rigX / rigY / bodyRot / bodySX / bodySY`，新增 `frames`（`idle/run/punch/kick` 路径表）与 `frameCanvas`；新增 `combat` 输入。待机为 `idle.png` 上下浮动 ±2.2px + 轻微呼吸约 2.6 秒循环；战斗待机（待机且 300px 内有存活敌人，`action.js` 计算）压低重心 0.97、前倾 4°、加快弹跳与摆动；跑动只用 `run.png` 单帧，以 3.4px 起伏、±2.4° 前倾摆动与落地挤压表现步频；普攻三连蓄力后拉（待机帧）→ `windup` 边界切到 `punch.png` 并前冲 6/7/10px → 收拳前段保留挥拳帧、后段回待机；重击蓄力 → `windup` 边界切到 `kick.png` 并前冲 13px → 收腿回待机；音波、跳劈、冲刺、跳跃/下落、受击与倒地继续复用对应帧 + 根节点变换。`DATA.player.pose` 同步为帧姿态视觉参数（`idleFloat/combat*/runSpeed/punchLunge/punchLean/punchSquash/heavyLunge/heavyLean/...`），不改变任何战斗数值。
- **K-3 页面接入与表现**：`action.js` 的 `.player` 改为程序化创建 `.player-rig > .rig-body-wrap > img.player-sprite`，启动时预加载全部关键帧，`render()` 按 `pose.frame` 切换 `src` 并写 `data-frame` 与 `--rig-x/--rig-y/--body-rot/--body-sx/--body-sy`；`updatePlayerAction` 仍在 `actionTimer >= windup` 同帧结算伤害并生成拳风，顿帧时帧停在 `punch`/`kick`；重击改用落点踢腿弧光 `kick-arc`（不再用 `punch-arc heavy`），第三段仍为重型拳风；冲刺残影改用 `poses/run.png` 并按朝向加 `.flip`；导出 `getPlayerSpriteSrc()` 供测试/冒烟检查。`action.css` 按新画布更新 `.player-sprite`（176×152、`bottom:-8px`）、`.rig-body-wrap` 挤压/旋转、`.kick-arc` 与 `@keyframes kickArc`、`.dash-ghost` 与 `ghostFade` 的翻转变量；删除旧 `.rig-body` / `.rig-arm` 规则。
- **K-4 测试与文档**：重写 `tests/action-pose.test.js` 覆盖待机浮动、战斗待机优先级、三连/重击 windup 帧边界、跑步单帧起伏、减动效静态规则、受击/倒地、真实 `action.js` 切帧与踢腿特效、素材尺寸/锚点/旧文件移除契约；更新 `tools/browser-smoke.js` 横版桌面场景为关键帧加载与脚底对齐、待机浮动、战斗待机、跑动起伏、挥拳/踢腿同帧命中与敌人受击反馈；同步 `README.md`、`AGENTS.md` 的素材与动作契约。

**影响范围：** 新增 `src/assets/source-baby-poses/*`、`src/assets/baby/poses/*`、`tools/prep-baby-poses.py`；修改 `src/js/action-pose.js`、`src/js/action-data.js`、`src/js/action.js`、`src/css/action.css`、`tests/action-pose.test.js`、`tools/browser-smoke.js`、`README.md`、`AGENTS.md`、`CHANGELOG.md`；删除 `src/assets/baby/body.png`、`src/assets/baby/arm.png`、`tools/prep-baby-rig.py`；重写 `src/assets/baby/README.md`。不改 `game.js` / `game.html` / `styles.css` / `tower-logic.js` / `progress.js` / `economy.js` / `action-logic.js` 的规则与数值，`baby-glance.png` 与 `baby.png` 保持原样。

**验证：** `python tools/prep-baby-poses.py` 可重复生成四张关键帧；修改的 JS 全部通过 `node --check`；`node --test tests/*.test.js` 全量通过；`node tools/browser-smoke.js` 9 个场景全部通过（含 1280×900 横版：四帧加载为 352×304、待机显示 176×152 且脚底基准点与 `.player` 锚点对齐 `dx≈0 / bottomGap=8`、待机变换随时间变化、战斗待机压低重心、跑动前倾起伏、蓄力帧不扣血、挥拳命中同帧切到 `punch.png` 并扣 14 血、玩家坐标不变、重击命中同帧切到 `kick.png` 并扣 32 血及 `kick-arc`/重型冲击/重型伤害数字、受击与倒地姿态切换）；无头 Chrome 截图目视检查游戏内待机、战斗待机、跑动、蓄力、向右/向左挥拳命中、踢腿命中、受击、倒地与冲刺残影。**尚未在 iOS / Android 真机逐帧验收动作手感与帧率**。

---

## 2026-12-16 横版奶娃骨架动画、挥拳攻击与敌人受击反馈（J 批次）

**更新类型：** 动作动画 / 战斗反馈增强 / 视觉重构

**改动内容：**
- **J-1 正面分件骨架**：新增 `src/assets/baby/body.png`（从 `baby.png` 裁掉右臂连通块并清理杂像素/白边/脚底棚拍阴影）与 `src/assets/baby/arm.png`（右臂含拳连通块，肩部轴心 `(177,107)`），附 `assets/baby/README.md` 锚点说明；`tools/prep-baby-rig.py` 负责可重复生成。`action.js` 的 `.player` 改为 `.player-rig > .rig-body-wrap > .rig-body + .rig-arm`，保持 104×132 脚底锚点与 `.flip` 整体翻转；`baby-glance.png` 原样保留给模式 A、首页、强化页与 HUD。初版手臂轴心偏外导致出拳脱肩，已按截图校准到上臂截面中心并同步文档与工具常量。
- **J-2 姿态纯函数与动作状态**：新增 `src/js/action-pose.js`（`ActionPose.poseFor` / `hitRecoil`），按 `p.action / actionTimer / combo[i].windup|recover / heavy / fire / onGround / vy / moving / hurt / dead / reducedMotion` 输出 pose、stage 与骨架关节变量；`DATA.player.pose` 只新增视觉幅度与时长参数，不改伤害、范围、冷却、击退、速度或生命。状态优先级：死亡 > 受击 > 攻击/技能 > 空中 > 移动 > 待机；覆盖待机呼吸、跑动前倾、普攻三连蓄力/出拳/收拳、重击、音波、跳劈、冲刺、跳跃/下落、受击后仰与失败倒地。
- **J-3 出拳与命中同帧**：`render()` 每帧用 `actionTimer` 写 `.player` 的 `data-pose/data-stage` 与 `--rig-x/y`、`--arm-rot/x/y/scale`、`--body-rot/x/y/sx/sy`；命中仍只由 `updatePlayerAction` 在 `actionTimer >= windup` 调 `resolveAttackHit` 结算，姿态同一边界切到 `stage='impact'`，顿帧期间 `actionTimer` 不前进、姿态停在出拳帧。`action-data.js` 的 `fire` 动作窗口改为读取 `pose.fireWindow`（值仍为 0.35s），避免多处硬编码。姿态位移只作用于视觉层，玩家 `p.x`、`playerHitbox`、命中判定完全不变。
- **J-4 命中特效与敌人受击反馈**：普攻/重击出拳帧生成 `punch-arc` 拳风（第三段/重击为重型），`resolveAttackHit` 命中后生成落点 `impact-burst`；`damageEnemy` 记录 `hitAt/hitDir/hitPower`，`syncEnemyElements` 用 `ActionPose.hitRecoil` 向 `.enemy` 写入 `--hit-dx/rot/sx/sy` 并切换 `.hit/.hit-heavy`，敌人 DOM 增加 `.enemy-figure` 包装承接方向后仰、挤压回弹，配合既有 `.hurt` 闪白、血条高亮、重击/第三段更大顿帧震屏与重型伤害数字（`damage-number heavy`）；`dying` 改为倒地动画（0.4 秒节奏不变）。DoT 不写入回弹，精英与奶康的蓄力/技能不被打断，实际位移仍只由 `enemy.x` 决定。
- **J-5 冲刺残影与减动效**：冲刺期间生成 `dash-ghost` 残影（0.055 秒间隔、0.3 秒淡出）；受击新增 `hurtUntil` 姿态计时；`prefers-reduced-motion` 下待机/跑动为静止姿态、出拳保留离散 `windup/impact/recover` 帧但无前冲位移，且跳过拳风、冲击环与冲刺残影，受击/重击保留静态高亮。
- **J-6 接入、测试与文档**：`action.html` 按 `action-data.js → action-logic.js → action-pose.js → action.js` 加载，帮助与提示文案改为「J 挥拳 / 挥拳三连」；`tests/` 中 17 个含 `action.js` 的启动列表同步补入 `action-pose.js`；新增 `tests/action-pose.test.js` 覆盖三连/重击/音波 windup 边界与出拳帧、状态优先级、减动效、受击回弹衰减、真实 `action.js` 同帧命中且不移动玩家、受击/倒地姿态以及素材与结构契约；扩展 `tools/browser-smoke.js` 至 9 个场景（新增横版桌面分件加载、出拳/扣血同帧、手臂贴肩前伸、敌人受击变量与倒地姿态）；同步 `README.md`、`AGENTS.md`。

**影响范围：** `src/js/action-pose.js`、`src/assets/baby/body.png`、`src/assets/baby/arm.png`、`src/assets/baby/README.md`、`tools/prep-baby-rig.py`、`tests/action-pose.test.js`（以上新增）；`src/js/action.js`、`src/js/action-data.js`、`src/action.html`、`src/css/action.css`、`src/index.html`、`tools/browser-smoke.js`、`tests/*.test.js`（启动列表）、`README.md`、`AGENTS.md`、`CHANGELOG.md`。不改 `game.js` / `game.html` / `styles.css` / `tower-logic.js` / `progress.js` / `economy.js` / `action-logic.js` 的规则与数值，也不改 `baby-glance.png`。

**验证：** 先写 `tests/action-pose.test.js` 失败用例再实现；修改的 JS 均通过 `node --check`；全量 `node --test tests/*.test.js` 通过；`node tools/browser-smoke.js` 全部 9 个场景通过（含 1280×900 横版：骨架分件加载成功、蓄力帧 `punch1/windup` 不扣血、命中同帧扣 14 血且 `stage=impact`、`--arm-rot=-92.00deg` / `--rig-x=5.00px`、玩家坐标不变、手臂矩形贴肩并向前伸出、敌人 `.hit` 与正向后仰回弹、冲击环/拳风/伤害数字生成、受击与失败倒地姿态）；无头 Chrome 截图目视检查待机、跑动、跳跃、蓄力、一段/三段出拳、重击、音波、冲刺、受击、倒地及命中场景（据此修正过手臂轴心与脚底白影）；`python tools/prep-baby-rig.py` 可重复生成素材。**尚未在 iOS / Android 真机逐帧验收动作手感与帧率**。

---

## 2026-12-16 移动端全站强制横屏、触控设置/摇杆与滚动点击修复（I 批次）

**更新类型：** 移动端适配 / 新功能 / 缺陷修复

**改动内容：**
- **I-1 全站强制横屏与横屏适配**：`index.html`、`upgrade.html` 补齐 `viewport-fit=cover`、`screen-orientation` / `x5-orientation` / `x5-fullscreen` / `full-screen` / `browsermode` / `x5-page-mode` 声明并加载 `css/orientation.css` + `js/orientation.js`，`game.html`、`action.html`、`action-levels.html` 同步补齐 X5 全屏声明；`orientation.js` 输出 `landscape-mode` 与实测视口变量 `--ol-width/--ol-height`（旋转后 body 宽高）和 `--vl-width/--vl-height`（逻辑视口），监听 `resize` / `orientationchange` / `pageshow` / `visibilitychange` / `fullscreenchange` / `visualViewport.resize` 与屏幕方向变化；`orientation.css` 改用变量定位旋转后的 `body`（`left/width/height` 不再只靠 `100vh/100vw`），补 `overflow-y:auto`、`-webkit-overflow-scrolling:touch`、`touch-action:pan-y`。`menu.css` 新增 `html.landscape-mode` 首页单屏紧凑布局与可滚动弹窗；`styles.css` 新增塔防选关主页双列紧凑布局（左关卡/预览/开始按钮、右图鉴，开始按钮首屏可见可点）与横屏弹窗限高；`action-levels.css`、`upgrade.css` 新增横屏紧凑布局；`game.js` 的关卡轨道定位改为只横向 `scrollLeft/scrollTo`，不再用 `scrollIntoView` 把选关主页纵向滚走、裁掉顶栏或开始按钮。
- **I-2 触控按键设置**：`action.html` 的 HUD 新增仅在触控界面显示的「设置」按钮（`#touchSettingsButton`），新增独立于缩放舞台的 `#touchSettings` 设置面板（`data-dir-mode` 分段按钮 + `data-ts` 滑杆与读数 + 恢复默认/完成）；`action.js` 新增 `getTouchSettings/setTouchSettings` 与 `nailong-action-touch-settings-v1` 本机持久化：默认按钮大小 125%（原 58/74px → 80/96px）、透明度 90%、位置偏移 0，可调大小 80%–160%、透明度 30%–100%、左右按键水平内移与上移 0–160px，`input` 事件即时写入 `--touch-scale`、`--touch-opacity`、`--touch-left-x/y`、`--touch-right-x/y` 并保存；面板经 `DialogA11y` 管理焦点与 Esc，打开时暂停并释放触控输入/隐藏触控层，关闭恢复；桌面端不显示设置按钮，玩法数值与键盘操作不变。
- **I-3 方向键 / 虚拟摇杆切换**：`action.html` 新增 `#touchJoystick` 横向摇杆与滑块；`action.css` 定义 `body.joystick-mode` 显示摇杆并隐藏左右方向键的互斥规则；`action.js` 处理摇杆 Pointer 事件，经 `GameOrientation.rect/point` 兼容横屏旋转回退的坐标，按死区 0.28 驱动 `ArrowLeft/ArrowRight`，松手/取消/弹窗/设置打开时归零，支持与跳跃、冲刺、普攻、重击、音波多指并用。
- **I-4 滚动与点击可用性**：旋转回退下 `body`、`.home-screen`、弹窗与设置面板均成为可滚动容器；首页模式卡、塔防选关主页「开始守护」、横版选关「开始闯关」在横屏首屏可见且通过 `elementFromPoint` 点击测试；矮视口下塔防选关主页可滚动后点击开始按钮进入对局。
- **测试与文档**：新增 `tests/mobile-controls.test.js`；更新 `tests/helpers/browser-env.js` 记录 `style.setProperty`；扩展 `tools/browser-smoke.js` 至 8 个场景（首页/塔防/选关/强化强制横屏与可点击性、矮视口滚动、设置面板暂停与即时生效、摇杆拖动移动）；同步更新 `README.md`、`AGENTS.md` 移动端契约。

**影响范围：** `src/js/orientation.js`、`src/css/orientation.css`、`src/js/action.js`、`src/css/action.css`、`src/js/game.js`、`src/css/styles.css`、`src/css/menu.css`、`src/css/upgrade.css`、`src/css/action-levels.css`、`src/index.html`、`src/upgrade.html`、`src/game.html`、`src/action.html`、`src/action-levels.html`、`tests/mobile-controls.test.js`（新增）、`tests/helpers/browser-env.js`、`tools/browser-smoke.js`、`README.md`、`AGENTS.md`、`CHANGELOG.md`。

**验证：** 先写 `tests/mobile-controls.test.js` 失败用例再实现；所有修改的 JS 均通过 `node --check`，全量 `node --test tests/*.test.js` 通过；`node tools/browser-smoke.js` 全部场景通过（首页 390×844 旋转回退后模式卡首屏 `elementFromPoint` 命中并可点；塔防 390×844 主页开始按钮命中并进入对局；矮横屏 844×200 主页可滚动且滚动后按钮可点；横版 390×844 竖屏旋转下面板/设置适配并在 844×390 下实测滑杆 150% / 透明度 60% / 左移 25px 即时写入 CSS 变量、localStorage 持久化、摇杆拖动左移与松手停止；选关 390×844 开始按钮首屏命中；强化页可滚动；桌面 1280×900 场景保持通过）；无头 Chrome 截图目视检查首页、塔防选关、横版（方向键/摇杆/设置面板）、选关与强化页。**尚未在 iOS / Android 真机或微信内置浏览器实机验收**；iOS / 微信不支持网页脚本锁定系统方向时仍以 CSS 旋转回退呈现横屏布局。

---

## 2026-12-16 手机端双模式自动横屏与方向保持（orientation）

**更新类型：** 移动端适配 / 缺陷修复

**改动内容：**
- 新增共享方向模块 `src/js/orientation.js` 与回退样式 `src/css/orientation.css`：触摸设备在首次手势（`pointerup`/`click`/`keydown`）后请求 `document.documentElement` 全屏并调用 `screen.orientation.lock('landscape')`（兼容旧版 `lockOrientation/mozLockOrientation/msLockOrientation` 前缀），锁定期间保持横屏；不支持或被拒时在竖屏视口给 `html`/`body` 加 `force-landscape`，用 `left:100vw; width:100vh; height:100vw; transform:rotate(90deg); transform-origin:0 0` 将整页顺时针旋转 90° 呈现横屏，真实横屏或原生锁定旋转视口后自动移除。模块在 `resize`/`orientationchange`/`pageshow`/`visibilitychange`/`fullscreenchange` 后重新同步，退出全屏后重新进入 CSS 横屏并等待下一次手势重新全屏锁定。
- 接入范围：`game.html`、`action.html`、`action-levels.html` 增加横屏方向 meta（`screen-orientation`、`x5-orientation`）、`orientation.css` 与 `orientation.js`；`action-levels.html` 补齐 `viewport-fit=cover`。`action.html` 移除阻塞式 `#rotateHint` 提示层，`action.css` 删除 `rotate-blocked` 规则并新增 `html.force-landscape` 横屏 HUD / 弹窗放大副本（`vw` 限制换算为 `vh`）；`styles.css` 新增 `html.force-landscape` 塔防左棋盘 + 右 326px 卡牌栏与卡牌网格副本；`action-levels.css` 新增横屏单屏压缩布局及回退副本。
- 逻辑接入：`action.js` 移除 `portraitBlocked` 冻结与竖屏释放逻辑，改用 `GameOrientation.viewport()` 的互换宽高计算舞台缩放与触控 UI（竖屏旋转后直接可玩，不暂停）；`game.js` 新增 `effectiveViewport/localPoint/localRect`，窄屏判断改用逻辑视口宽度，`cellFromPoint` 与拖动幽灵位置经 `GameOrientation.point/rect` 做逆旋转坐标换算，并导出 `cellFromPoint/isCompactViewport/syncOrientation` 供测试。
- 文案与文档：`index.html` 与 `action.js` 帮助文案、`README.md` 手机亮点 / 操作表 / 移动端说明 / 项目结构 / 冒烟说明、`AGENTS.md` 移动端适配契约同步为「进入即横屏、保持横屏」；新增 `tests/orientation.test.js` 6 项，更新 `tests/mobile-layout.test.js` 与 `tools/browser-smoke.js` 场景，并为既有测试的启动文件列表补入 `orientation.js` 以保持与 HTML 加载顺序一致。

**影响范围：** `src/js/orientation.js`、`src/css/orientation.css`（新增），`src/action.html`、`src/game.html`、`src/action-levels.html`、`src/index.html`，`src/js/action.js`、`src/js/game.js`，`src/css/action.css`、`styles.css`、`action-levels.css`，`tests/orientation.test.js`（新增）及其余测试启动列表、`tools/browser-smoke.js`、`README.md`、`AGENTS.md`、`CHANGELOG.md`。

**验证：** `node --check` 检查 `orientation.js`/`action.js`/`game.js`/`browser-smoke.js` 通过；`node --test tests/*.test.js` 全量 287 项通过；`node tools/browser-smoke.js` 7/7 通过：塔防手机 390×844 自动 `force-landscape` 并切为左棋盘右 326px 卡牌栏、可点选种植且文字不裁切；横版手机 390×844 自动旋转回退、舞台按横屏缩放 `scale(0.541667)` 且时间继续推进不冻结、切 844×390 后移除回退类并可触控右移；横版选关 390×844 自动横屏双列无溢出。原生 `screen.orientation.lock` 全屏/拒绝/退出全屏分支由 `tests/orientation.test.js` 桩验证；**尚未在 iOS / Android 真机或微信内置浏览器逐项实机验收**。

---

## 2026-12-16 重写 README 并合入 main 发布

**更新类型：** 文档 / 发布

**改动内容：** 按当前版本重写 `README.md`：新增「当前版本亮点」，重排玩法、双端操作对照、开局节奏与首关减负、奶黄 / 奶币 / 解锁 / 强化 / 存档规则、8 名敌人技能表、移动端与无障碍、项目结构、开发与测试（含零依赖浏览器冒烟脚本）及素材与已知限制；同步核对奖励公式（首通 50 + (关卡-1)×15、重复 30% 最低 10）、角色解锁关卡、无尽精英 / Boss 节奏与强化价格。将 `dev` 合并到 `main` 并推送，使 GitHub Pages 更新为最新版本。

**影响范围：** `README.md`、`CHANGELOG.md`；分支 `dev` → `main`。

**验证：** `node --test tests/*.test.js` 全量通过（含 `tests/smoke-tool.test.js` 对 README 中冒烟命令与 `CHROME_PATH` 的断言）；合并后 `main` 与 `dev` 指向同一提交。

---


## 2026-12-16 新手开局节奏、第一关减负与横版飘字修复

**更新类型：** 平衡调整 / 缺陷修复（两模式）

**改动内容：**
- **模式A 开局节奏**：`tower-logic.js` 新增 `PACING`（首份自然掉落 2 秒、之后每 6 秒、下落 75px/s），`game.js` 的自然掉落计时/下落与 `resetGame()` 改为读取该常量；`levelWaveConfig(1)` 首波 16 秒开始、首波出兵间隔放宽到 10 秒，第 2 关起保持原节奏；奶蛋 `rate` 12→10 秒（仍产 20），说明文案同步。14 秒可凑够 60 奶黄种下奶蛋，早于 16 秒第一只敌人。
- **模式B 第一关轻量模板**：`action-data.js` 新增 `firstScreens`（2 段战斗共 15 只杂兵、1 只咕咕嘎嘎精英、牛来只在末段出现 1 只）、`firstPacing`（批次延迟 2.0 秒、出兵间隔 0.9 秒）、`firstBossHp`（900）、`firstBossMods`（半血一次召唤 2 只奶豆援军、降维子弹 10 伤害）与 `clearHealRatio`（0.2）。`action-logic.js` 的 `levelConfig(1)` 选用轻量模板并输出 `pacing` / `bossMods`，第 2 关起仍用 `DATA.level.screens` 三屏模板与常规 Boss；`action.js` 的 `startScreen` 按关卡节奏排队，Boss 召唤阈值/援军数量/子弹伤害读取 `bossMods`（无尽与第 2 关起保持原值）。
- **模式B 容错与经济**：`DATA.player.maxHp` / `baseStats.maxHp` 100→120；`updateLevelFlow()` 从 `combat` 清场进入 `advance` 时按 20% 最大生命回血一次且重复调用不叠加；`economy.js` 首次强化价格 100→50 奶币，与首关首通 50 奶币衔接，其后 200–6400 阶梯不变。
- **横版飘字缺陷修复**：`action.css` 补齐 `.combat-text` 基础绝对定位、居中、字号、描边、`floatText` 动画、`pointer-events:none` 与 `z-index:5`（低于 HUD 10），新增 `.combat-text.damage` 与 `.combat-text.heal`；`action.js` / `game.js` 的奶豆治疗数值与叠加不变，但同一目标每秒最多弹出一条 `+N` 治疗飘字，避免扎堆时刷屏。
- **测试与文档**：新增 `tests/balance-tuning.test.js`（12 项：模式A 掉落/首波/奶蛋、模式B 模板/节奏/Boss/回血/生命、首次强化价格、飘字样式与降噪），更新受预期变更影响的旧断言（波次时间、第一关段数预览、强化价格阶梯与并发存档、基础生命与升级生命、横版关卡流）；README、AGENTS 同步。

**影响范围：** `src/js/tower-logic.js`、`src/js/game.js`、`src/js/action-data.js`、`src/js/action-logic.js`、`src/js/action.js`、`src/js/economy.js`、`src/css/action.css`、`tests/balance-tuning.test.js`（新增）、`tests/tower-logic.test.js`、`tests/level-config.test.js`、`tests/action-levels-ui.test.js`、`tests/currency-split.test.js`、`tests/integration.test.js`、`tests/combat-upgrade.test.js`、`tests/action-logic.test.js`、`tests/tower-save-concurrency.test.js`、`README.md`、`AGENTS.md`。

**验证：** 先写 12 项失败测试再逐项实现；`node --test tests/balance-tuning.test.js` 12 项通过，全量 `node --test tests/*.test.js` 通过，全部 `src/js/*.js` 的 `node --check` 通过。无头 Chrome（1280×900）实测：强化页首级显示「强化：50 奶币」；塔防第 1 关卡片详情显示「每隔 10 秒生成 20 奶黄」，开局 `naturalTimer=2`、`waves[0]` 为 16 秒/10 秒间隔，约 2.7 秒时可见一份从上方下落的 25 奶黄且尚无敌人；横版第 1 关 `screens=3`（2 段战斗+Boss）、`maxHp=120`、HUD「120 / 120」、段标「第 1 / 2 段」、`pacing={2,0.9}`、`bossHp=900`；两只奶豆治疗同一目标时只出现 1 条 `+10` 治疗飘字，计算样式为 `position:absolute`、`animation floatText`、`pointer-events:none`、`z-index:5`，位置在受疗目标头顶（x≈859 对应目标 x≈871）而非画面左侧；截图目视确认三处显示正常；全程无控制台错误、无失败请求与页面异常。`node tools/browser-smoke.js` 7/7 项通过。真机未验收。

---


## 2026-12-16 零依赖浏览器冒烟脚本（H-6）

**更新类型：** 工程 / 验证工具

**改动内容：** 新增 `tools/browser-smoke.js`：只用 Node 内置模块（Node 22+ 的 `http`/`fetch`/`WebSocket`）在随机本地端口起只服务 `src/` 的静态服务器，自动探测并启动无头 Chrome / Edge（支持 `CHROME_PATH` 覆盖），通过 CDP 跑完整冒烟并在 `finally` 中关闭浏览器、服务器与临时配置目录。覆盖 7 组场景：① 首页桌面（模式入口、帮助弹窗语义/焦点移入/Tab 圈定/Esc 关闭并归还焦点、WebP 背景、无横向溢出）；② 首页窄屏与 `prefers-reduced-motion` 过渡归零；③ 塔防桌面（选关主页渲染、开局种植、帮助弹窗语义与 Esc 回到运行态、`TowerLogic` 加载）；④ 塔防窄屏（选关面板不撑宽、点选卡牌再点格子种植、卡牌文字不裁切）；⑤ 横版桌面（升级弹窗 Tab+空格选择、暂停弹窗语义与 Esc 恢复）；⑥ 横版手机（390×844 竖屏冻结并显示旋转提示 → 844×390 横屏触控层显示、触控右移生效）；⑦ 选关与强化页窄屏渲染、卡片数量与无横向溢出。全程汇总失败请求、控制台错误与页面异常（仅过滤已知的音频自动播放提示），失败时退出码为 1。新增 `tests/smoke-tool.test.js` 守卫脚本语法、零第三方依赖、页面/视口/交互覆盖与文档命令；`README.md` 与 `AGENTS.md` 记录运行方式、`CHROME_PATH` 及自清理约定。

**影响范围：** `tools/browser-smoke.js`（新增）、`tests/smoke-tool.test.js`（新增）、`README.md`、`AGENTS.md`。

**验证：** `node --check tools/browser-smoke.js` 通过；在本机无头 Chrome 实际运行 `node tools/browser-smoke.js`，7/7 项通过、退出码 0，结束后无遗留调试端口与临时配置；`CHROME_PATH` 指向不存在路径时返回中文报错与退出码 1；`node --test tests/smoke-tool.test.js` 3 项通过；全量 `node --test tests/*.test.js` 与全部 `src/js/*.js` 的 `node --check` 通过。

---


## 2026-12-16 重素材转 WebP 压缩（H-5）

**更新类型：** 性能 / 素材体积

**改动内容：** 将占用最大的两张不透明图片转为同分辨率 WebP（Pillow，quality 86，method 6）：`src/assets/menu-courtyard.png` 2,039,416 → `src/assets/menu-courtyard.webp` 150,232 字节（1536×1024，-92.6%）；`docs/images/readme-banner.png` 2,507,817 → `docs/images/readme-banner.webp` 176,328 字节（1942×809，-93.0%）；合计减少 4.22MB，旧 PNG 从工作树移除（Git 历史可取回）。`menu.css`、`styles.css`（两处）、`upgrade.css`、`action-levels.css` 的 `url()` 与 README 顶部宣传图全部改指 WebP；透明底角色/敌人立绘保持 PNG 无损不降质。README 素材说明与 AGENTS 增加体积预算和旧引用清理约定，新增 `tests/asset-budget.test.js` 解析 WebP 头校验 RIFF/WEBP、分辨率、体积区间及旧文件/旧引用不残留。

**影响范围：** `src/assets/menu-courtyard.webp`（新增、旧 PNG 删除）、`docs/images/readme-banner.webp`（新增、旧 PNG 删除）、`src/css/menu.css`、`src/css/styles.css`、`src/css/upgrade.css`、`src/css/action-levels.css`、`README.md`、`AGENTS.md`、`tests/asset-budget.test.js`（新增）。

**验证：** `node --test tests/asset-budget.test.js` 3 项通过；全量 266 项测试通过。无头 Chrome 实测四个页面：`menu-courtyard.webp` 以 `200 image/webp` 加载（首次 150,232 字节），首页 `.menu-bg`、塔防主页 `.home-screen`、选关页与强化页 `body` 计算样式背景均命中 WebP，不再请求旧 PNG；截图确认背景画面、清晰度与排版正常，无失败请求、无控制台错误与页面异常；README 宣传图已指向 `readme-banner.webp`。

---


## 2026-12-16 塔防纯逻辑抽取为 tower-logic.js（H-4）

**更新类型：** 工程重构（无玩法变化）

**改动内容：** 新增无 DOM 纯逻辑模块 `src/js/tower-logic.js`（`TowerLogic`，与 `economy.js` 相同的 UMD 导出），集中模式A 的以下逻辑：棋盘常量与坐标换算（`BOARD`、`xForCol/yForRow/pctX/pctY`）、Boss 双行占位 helper（`zombieOccupiesRow/zombieLaneRows`）、关卡波数/波次配置/固定种子出兵生成与兵种池（`levelWaveCount/levelWaveConfig/levelWaves/enemyTypesForLevel`）、难度缩放与标签（`levelScaling/difficultyLabel`）、强化倍率（`getUpgradeMultiplier/modeAUpgrades`）以及出兵队列展开（`buildQueue`）。`game.html` 在 `economy.js` 后、`game.js` 前加载 `tower-logic.js`；`game.js` 改为解构引用 `TowerLogic`，仅保留 `applyModeAUpgrades()` 读取最新存档的一行包装、角色/敌人配置与战斗、渲染、存档编排。同步更新 README、AGENTS 模块职责与 `game.js` 加载顺序约束。

**影响范围：** `src/js/tower-logic.js`（新增）、`src/js/game.js`、`src/game.html`、各塔防测试脚本加载清单、`tests/tower-logic.test.js`（新增）、`README.md`、`AGENTS.md`。

**验证：** 新增 `tests/tower-logic.test.js` 8 项：直接 `require` 纯模块（无 DOM 桩）校验波次分段、固定种子可复现、Boss 仅第 12 关末波、缩放封顶、13 角色强化倍率与 70% 冷却封顶、`buildQueue` 排序、棋盘几何与 Boss 占行；并断言 `game.html` 加载顺序及 `game.js` 不再重复定义被抽出的函数。全量 `node --test tests/*.test.js` 263 项通过，全部 `src/js/*.js` `node --check` 通过。无头 Chrome 实测塔防页：`TowerLogic` 已加载，页面 `game.waves` 与纯模块 `levelWaves(1)` 完全一致，第 12 关含 Boss、难度标签与强化倍率正常，开局、种植、暂停帮助弹窗与焦点语义正常；无失败请求、无控制台错误与页面异常。

---


## 2026-12-16 关键字号下限与卡牌/图鉴可读性（H-3）

**更新类型：** 可访问性（字号与文字可读性）

**改动内容：** `styles.css` 追加 H-3 字号下限覆盖：塔防卡牌名/职责/费用 13/11/12px、角色详情说明 12px 与属性 11px、状态栏 13px；帮助正文 13px、弹窗正文 14px、弹窗脚注/奖励说明/结果统计标签 11px；选关主页标题副文、钱包统计、节点状态、奖励、预览标签、图鉴职责与解锁条件提升到 10–12px，最小的 7–9px 装饰/徽标提升到 9–10px；窄屏媒体查询内保留 10–12px 的紧凑档位。`action.css` 血条/护盾/经验条文字 12px、强化词条 12px；`action-levels.css` 关卡编号/首领标记/预览徽标 11–12px；`upgrade.css` 模式徽标 11px；`menu.css` 窄屏玩法简介 13px、页脚/工具入口 12–13px。同步修正复核中发现的排版问题：窄屏选关主页网格列被内部最小内容撑到 1106px（`.home-main, .home-main > * { min-width: 0 }`）；图鉴锁定卡解锁条件改为整行换行不再挤掉职责；长职责卡牌（奶蛇/奶牛/奶猴）卡面改用四字短语（持续毒伤/肉盾防线/双发果核），详情与图鉴仍显示完整职责；锁定卡遮罩改为不透明避免底层文字重影；窄屏顶栏「暂停」按钮不再换行。横版选关 `boss-tag` 等同步放大。

**影响范围：** `src/css/styles.css`、`src/css/action.css`、`src/css/menu.css`、`src/css/upgrade.css`、`src/css/action-levels.css`、`src/js/game.js`（卡面简短职责 `cardRole`）、`tests/accessibility.test.js`。

**验证：** 新增 H-3 测试断言（各关键选择器字号下限、窄屏档位、简短职责与免裁切约束），`node --test tests/accessibility.test.js` 9 项通过。无头 Chrome 实测 1280×900 与 1440×900、390×844、844×390：桌面卡牌 13/11/12px、状态 13px、帮助正文 13px，全部 13 张卡牌文字横向/纵向均不被裁切；390px 选关主页面板宽 374px（修复前 1106px）、开始守护按钮 320×46 可见、图鉴卡职责完整、卡牌 11/10/11px 无裁切；390px 塔防帮助 12px 可滚动且完整位于视口内；选关/强化/首页关键小字 10–13px；横屏塔防棋盘 484×246 与右卡栏仍同屏；全程无失败请求、无控制台错误与页面异常。

---


## 2026-12-16 全站减少动态效果适配（H-2）

**更新类型：** 可访问性（`prefers-reduced-motion`）

**改动内容：** 五个样式表统一补齐 `prefers-reduced-motion: reduce`：`menu.css`、`upgrade.css`、`action-levels.css`、`styles.css` 与 `action.css` 全局关闭过渡与动画（含无限循环的植物/僵尸摆动、光环脉冲、金币闪光、横版预警抖动与阶段泛光），并取消悬停/按压位移；横版蓄力预警改为静态高亮（`.enemy.windup img`、`.enemy.boss.windup img`），受击改为静态变色，避免只靠闪烁传达信息。`action.js` 新增 `prefersReducedMotion()`：减动效下命中不触发顿帧和震屏，`render()` 的镜头震动位移归零，伤害、连击等玩法数值保持不变；`game.js` 选关滚动在减动效下改为 `auto`。正常偏好下动画与命中反馈不变。

**影响范围：** `src/css/styles.css`、`src/css/action.css`、`src/css/menu.css`、`src/css/upgrade.css`、`src/css/action-levels.css`、`src/js/action.js`、`src/js/game.js`（选关滚动减动效判断）、`tests/accessibility.test.js`。

**验证：** 新增 2 项测试（五个样式表降级规则与静态预警断言；横版减动效命中不顿帧/震屏、正常偏好保持反馈），`node --test tests/accessibility.test.js` 8 项通过。无头 Chrome 以 `Emulation.setEmulatedMedia` 模拟 `prefers-reduced-motion: reduce` 实测：首页/塔防/横版过渡均为 `0s`、植物与光环动画为 `none`、横版命中 `hitstop=0`/`shake=0` 且伤害仍为 12；切换回 `no-preference` 后 `waveIn`/`auraPulse` 动画恢复、命中重新产生顿帧与震屏；无失败请求、无控制台错误与页面异常。

---


## 2026-12-16 弹窗语义、焦点圈定与键盘可达性（H-1）

**更新类型：** 可访问性（全站弹窗与键盘操作）

**改动内容：** 新增共享 `src/js/dialog.js`（`DialogA11y`），由 `index.html`、`game.html`、`action.html` 在业务脚本前加载：打开弹窗时写入 `role="dialog"`、`aria-modal="true"`、`aria-labelledby`（指向标题 `h2`），面板补 `tabindex="-1"` 并接收焦点；`Tab` / `Shift+Tab` 在弹窗内可见可聚焦元素间循环（含 document 级兜底），关闭时还原 `aria-hidden="true"`、解除监听并把焦点归还触发元素；再次打开（如帮助→暂停）保留最初触发元素。`index.html` 两个静态弹窗补齐语义与标题 id；`menu.js` 改走 `DialogA11y`；`game.js` 的 `showModal/hideModal` 接入并支持 `onEscape`（重置取消、暂停/离开确认恢复游戏、帮助返回上一层），弹窗打开时全局数字键不再切换倍速、空格仅在不聚焦按钮/链接时继续暂停；`action.js` 的 `openOverlay/closeOverlay` 接入，遮罩内按钮/链接聚焦时空格与回车不再被全局按键拦截，保证可用键盘确认强化/结算；修正 `menu.css` 与 `styles.css` 的 `visibility` 过渡时机，使弹窗打开当帧可聚焦，同时保留关闭淡出。卡片、格子与升级选项增加不被裁切的 `:focus-visible` 焦点圈，面板本身不画外圈。

**影响范围：** `src/js/dialog.js`（新增）、`src/js/menu.js`、`src/js/game.js`、`src/js/action.js`、`src/css/menu.css`、`src/css/styles.css`、`src/css/action.css`、`src/index.html`、`src/game.html`、`src/action.html`、各测试脚本加载清单、`tests/accessibility.test.js`（新增）、`tests/helpers/browser-env.js`。

**验证：** `node --test tests/accessibility.test.js` 新增 6 项通过（语义写入、焦点移入、Tab/Shift+Tab 圈定、关闭归还、Esc 回调、静态接入与焦点圈样式），全量 252 项测试通过，相关 JS `node --check` 通过。无头 Chrome（1280×900）实测：首页帮助弹窗聚焦面板、连续 12 次 Tab 始终在弹窗内、Esc 关闭后焦点回到「玩法说明」且显示焦点圈；塔防帮助/暂停弹窗 Tab 圈定，空格可激活「知道了」「继续游戏」，暂停与 Esc 恢复通过，焦点归还触发按钮；横版升级弹窗 Tab 到强化选项后空格成功选择并关闭，暂停弹窗 Tab + Esc 恢复并归还焦点；三页无失败请求、无控制台错误与页面异常。

---


## 2026-12-16 移动端 HUD/弹窗可读性与触控说明收尾（G-4）

**更新类型：** 移动端适配打磨与文案同步

**改动内容：** `action.css` 在 `@media (max-width: 900px) and (orientation: landscape)` 放大横屏 HUD 与弹窗以补偿舞台缩放：头像 68px、血条/护盾 26px、条内文字 18px、Lv 20px、音效/暂停/主菜单按钮高 64px 字号 20px、提示条 18px、Boss 条宽 520px；升级卡标题 36px、选项标题 26px/说明 19px；结算与帮助卡宽至 800px、标题 42px、正文 22px、按钮高 72px，`result-card` 限高 `calc(100% - 12px)` 并可内部纵向滚动（帮助由溢出裁切改为卡内滚动，实测 10–381px 完整落在 390px 视口内）。`styles.css` 增加 `@media (max-width: 560px)` 弹窗适配：`.modal` 边距 10px、`.modal-card` 宽 96vw 高限 `100svh - 20px`、`.start-rules` 改单列、`.help-list`/统计/奖励区收缩可滚动。`action.js` 帮助补充手机横屏虚拟键与按住普攻连招说明；`game.js` 帮助、`index.html` 首页帮助与操作提示补充塔防窄屏点选种植与横版横屏触控说明；`README.md` 操作表与限制、`AGENTS.md` 移动端适配契约同步（明确仅无头 Chrome 设备模拟 + 合成触摸事件验证，真机未验收）。

**影响范围：** `src/css/action.css`、`src/css/styles.css`、`src/js/action.js`、`src/js/game.js`、`src/index.html`、`README.md`、`AGENTS.md`、`tests/mobile-layout.test.js`。

**验证：** 新增 G-4 文案与样式断言，`node --test tests/*.test.js` 246 项通过，全部 JS `node --check` 通过。无头 Chrome 844×390 实测：HUD 按钮 49×35、头像 37×37、升级卡 590×167 居中且弹窗打开时触控层隐藏、帮助卡 433×371 可视且内容 794/682 可滚动；390×844 塔防帮助弹窗 374×824 位于视口内可滚动（内容 1122/822）；1280×900 桌面横版舞台 `[0,90,1280,720]`、HUD 原尺寸、无 `touch-ui`、无触控层；全程无失败请求、无控制台错误与页面异常。

---


## 2026-12-16 横版手机虚拟触控按键（G-3）

**更新类型：** 移动端适配（横版触控输入）

**改动内容：** `action.html` 新增 `#touchControls` 触控层：左下移动（◀/▶）、跳跃、冲刺，右下普攻、重击、音波七枚按钮（`data-touch` 对应内部动作码，带 `aria-label`）。`action.css` 新增固定定位、不随 1280×720 舞台缩放的圆形按键样式（方向/跳跃/冲刺 58px、普攻 74px、技能 58px，带按压态；预留安全区 padding；`touch-action:none`）；仅在 `body.touch-ui` 显示，竖屏提示、暂停/帮助/升级/结算遮罩时隐藏。`action.js` 新增多指触控状态 `touchPointers/touchHeld` 与 `pressTouch/releaseTouch`：左右方向键共用 `keys` 集合、跳跃复用 `jumpBuffer`、重击/音波/冲刺复用原函数，按住普攻在 `update()` 内持续调用 `tryAttack()` 自动连招；`openOverlay()` 自动释放所有触控按压并加 `overlay-open`，切换触控/键鼠提示文案并隐藏键位提示行，导出 `pressTouch/releaseTouch/syncTouchUi` 供测试。

**影响范围：** `src/action.html`、`src/css/action.css`、`src/js/action.js`、`tests/mobile-layout.test.js`。

**验证：** 新增 G-3 两道测试（七键与样式护栏、触控提示切换；移动/多指抵消/松开停止/跳跃/重击/音波/冲刺/按住普攻自动连招/竖屏释放/暂停弹窗释放），`node --test tests/mobile-layout.test.js` 5 项通过，全量 245 项通过。无头 Chrome 844×390 + 真实触摸事件实测：触控层 `display:flex`、按压态高亮、按住右键 0.45 秒玩家 x 由 240→445 松手停稳、点跳跃起跳（`onGround=false`、vy<0）、点普攻进入攻击动作；竖屏时触控层被旋转提示覆盖；无失败请求与控制台错误。

---


## 2026-12-16 横版竖屏旋转提示与舞台居中缩放（G-2）

**更新类型：** 移动端适配（横版屏幕方向）

**改动内容：** `action.css` 取消 `body` 的 1024px 最小宽度；`action.html` viewport 增加 `viewport-fit=cover` 并新增 `#rotateHint` 提示层（手机图标 + 「请旋转手机横屏」+ 旋转后自动继续）。`action.js` 新增 `syncOrientationLock()`：当 `innerWidth ≤ 900` 且高度大于宽度时给 `body` 加 `rotate-blocked`、清空按键并释放触控按压，`frame()` 在竖屏期间跳过 `update(dt)`（不修改 `state.status`，不打开暂停弹窗），横屏后自动继续；`resize` 导出供测试，监听 `orientationchange` 并在 160ms 后补一次 `resize`。同时修复既有舞台定位缺陷：`.stage-wrap` 改为纯 `fixed` 容器，`.stage` 绝对定位到 `left/top:50%`，缩放改为 `translate(-50%, -50%) scale(s)`，窄窗口/横屏下舞台真正居中不再被网格轨道挤到右下裁剪。

**影响范围：** `src/action.html`、`src/css/action.css`、`src/js/action.js`、`tests/mobile-layout.test.js`。

**验证：** 新增 G-2 断言（无 1024px 最小宽、提示样式、竖屏 `isPortraitBlocked()`/`rotate-blocked` 状态与状态机保持 `playing`），`node --test tests/mobile-layout.test.js` 3 项通过。无头 Chrome 实测 `action.html?mode=level&level=1`：390×844 竖屏 `rotateHint` 显示、0.5 秒内 `state.time` 保持 0 且 `status=playing`；切到 844×390 后 `rotateHint` 隐藏、`time` 从 0.6 正常推进到 1.1、玩家位置正常，舞台矩形 `[75,0,693,390]` 居中；无失败请求与控制台错误。

---


## 2026-12-16 塔防页与选关主页窄屏单列布局（G-1）

**更新类型：** 移动端适配（塔防）

**改动内容：** `styles.css` 在 ≤900px 取消 `body` 的 1024px 最小宽度并新增两档规则：① 竖向/窄屏顶栏紧凑、≤560px 时品牌独占一行、奶黄胶囊独占一行、六枚操作按钮等分一行（高度 38px）；玩法区由左右两栏改为单列，棋盘全宽在上（保持 1080:550 几何），卡牌改为棋盘下方横向滑动条（每张 92×56px、`touch-action: pan-x` 可横滑），隐藏大图鉴详情与桌面拖拽提示、保留铲子与状态栏；② 手机横屏（≤900px 且 landscape、高度很短）采用左棋盘 + 右 326px 卡牌网格（3 列纵向滚动），顶栏与关卡进度条再压缩，使棋盘与选卡同屏可见。选关主页在窄屏下依次紧凑排列品牌、奶币卡、按钮、关卡轨道与图鉴（双列、锁定卡解锁条件换行）。`game.html` viewport 增加 `viewport-fit=cover`。`game.js` 在窄屏选中卡牌与无效点击时把状态提示改为「已选择/点击空草地种植」；卡牌点选→点格子种植沿用既有逻辑，触控滑动不会误触种植。

**影响范围：** `src/css/styles.css`、`src/game.html`、`src/js/game.js`、`tests/mobile-layout.test.js`（新增，覆盖断点与提示）。

**验证：** 无头 Chrome（mobile 模拟、DPR 2）在 390×844 与 844×390 实测选关主页与开战界面：纵向无横向溢出（scrollWidth=390/844），竖屏棋盘 362×184、卡牌条横向可滚（scrollWidth 1270 > 354）；横屏棋盘 484×246 与右侧卡牌栏同屏；执行「点选可用卡牌 → 点击空草地」后植物数 4→5、选中态清空；无失败请求、无控制台错误与页面异常。桌面宽屏规则未改动。

---


## 2026-12-16 咕咕嘎嘎正式立绘替换占位剪影（F-1）

**更新类型：** 素材替换

**改动内容：** 将 `src/assets/enemies/gugugaga.png` 从纯色剪影占位图（157×324 旧占位 2.6KB）替换为参考 `source-enemies/gugugaga-child.jpg`（白衣举水枪幼儿）生成的 3D 卡通立绘：经图像生成得到立绘再用 AI 抠图导出 1300×1776 透明底图，缩至 648 高作为透明源图 `src/assets/source-enemies/gugugaga.png`；`tools/prep-enemy-art.py` 新增 `segment="alpha"` 分支（直接按 alpha 通道取最大连通块、保留软边），`gugugaga` 的 `Spec` 改走该分支并删除占位剪影函数，导出 157×324 透明 PNG，脚底贴画布底边，与其他 7 名敌人同规格。`tests/enemy-art.test.js` 新增 RGBA 颜色类型与体积守卫，防止退回纯色占位。同步更新敌方素材 README、根 README 素材说明与 AGENTS 素材约定。D 批次的毒液/技能特效与首页主角图（`baby-glance.png`）此前已完成，本批只余此占位素材。

**影响范围：** `src/assets/enemies/gugugaga.png`（替换内容，尺寸不变）、`src/assets/source-enemies/gugugaga.png`（新增透明源图，`gugugaga-child.jpg` 保留）、`tools/prep-enemy-art.py`、`tests/enemy-art.test.js`、`src/assets/enemies/README.md`、`README.md`、`AGENTS.md`。

**验证：** `node --test tests/enemy-art.test.js` 10 项通过；全量 `node --test tests/*.test.js` 240 项通过，全部 JS `node --check` 通过。无头 Chrome 实测模式A（第 1 关暂停态摆出全部杂兵）与模式B（第 1 关）中 `gugugaga.png` 均 `complete=true`、naturalWidth×naturalHeight 157×324，立绘脚底与同一排/同一地面线其他敌人对齐，白色连体衣与浅色背景无残留底块，无失败请求、无页面异常、无非音频控制台告警。

---

## 2026-12-16 敌方技能图例与帮助说明同步

**更新类型：** 界面文案与文档同步（E-9）

**改动内容：** 塔防图例补齐 8 名敌人并加悬停技能提示（新增豆脚图例与绿色圆点）；塔防帮助新增「敌方技能」段落并导出 `showHelp` 供测试；横版帮助补全敌方机制、修正旧「三段清怪」说法并导出 `showHelp`；首页帮助新增敌方技能条目；README 新增两模式敌方技能对照表；AGENTS 增加敌方技能配置、伤害/护盾/弹体与测试约定。

**影响范围：** `src/game.html`、`src/js/game.js`、`src/js/action.js`、`src/index.html`、`src/css/styles.css`、`README.md`、`AGENTS.md`、`tests/enemy-skills.test.js`。

**验证：** 先新增两条文案测试（塔防/首页帮助与图例关键字、横版帮助关键字且无旧「三段清怪」），再实现；全量 `node --test tests/*.test.js` 通过。

---

## 2026-12-16 奶康降维打击与持续远程弹幕

**更新类型：** 敌方技能实现（E-8）

**改动内容：** 模式A 奶康登场播报「奶康来了！降维打击！」，技能循环改为每三次技能一次召唤援军、两次对最多两株植物双发 `boss-rock` 降维子弹（间隔 5.5 秒，暴怒 3.6 秒），伤害与命中提示同步为「降维打击！」，Boss HUD 改为「降维打击 · 召唤援军」；模式B 奶康登场播报「奶康登场 · 降维打击！」，新增周期射击 `shoot` 动作（`DATA.boss.shoot`：2.6 秒 / 暴怒 1.8 秒、0.45 秒前摇、12 伤害、430 速），发射可起跳躲避的 `boss-shot` 弹体，冲锋与跳砸冲击波同步肥嘟嘟攻击光环倍率。两模式新增 `lastAnnouncement` 记录，模式B 补红色拖尾 Boss 弹体样式。

**影响范围：** `src/js/game.js`、`src/js/action.js`、`src/js/action-data.js`、`src/css/action.css`、`tests/enemy-skills.test.js`、`CHANGELOG.md`。

**验证：** 先新增两模式失败用例（登场播报含降维打击、模式A 双发分别锁定两植株 / 连续远程回合 / 第三回合召唤、模式B 射击动作/12 伤害/周期续射/起跳躲避不扣血、样式存在），再实现；全量 `node --test tests/*.test.js` 通过，语法检查通过。

---

## 2026-12-16 唐包降智光环（两模式）

**更新类型：** 敌方技能实现（E-7）

**改动内容：** 模式A 唐包每 0.5 秒以自身为中心对半径 190px 内植物扣 5 生命（先扣护盾，可被肥嘟嘟光环放大，无目标不触发，被击倒立即停止）；模式B 新增唐包配置（`brute`，`tangbao.png`，260 生命 / 38 移速 / 16 近战 / 1.8 秒啃咬间隔）与 `drainPlayer()` 光环伤害：每 0.5 秒对半径 160px 内奶娃扣 4 生命，无视受击无敌帧但先扣独立护盾，被击倒立即停止。唐包在模式B 第 6 关起与无尽第 3 波起编入，同步敌人素材契约测试；两模式加入紫色降智光环范围圈与跳字样式。

**影响范围：** `src/js/game.js`、`src/js/action.js`、`src/js/action-data.js`、`src/js/action-logic.js`、`src/css/styles.css`、`src/css/action.css`、`tests/enemy-skills.test.js`、`tests/enemy-art.test.js`。

**验证：** 先新增两模式失败用例（每跳 5/4 扣血、范围外不受伤、0.5 秒间隔、唐包倒下停止、无视无敌帧、先扣护盾、第 6 关起编入、样式存在），再实现；全量 `node --test tests/*.test.js` 通过，语法检查通过。

---

## 2026-12-16 咕咕嘎嘎双阶段（远程转加速近战）

**更新类型：** 敌方技能实现（E-6）

**改动内容：** 模式A 咕咕嘎嘎移除旧「跳过植物」行为，改为 300 射程一阶段远程射击（22 伤害 / 2.2 秒），生命 ≤50% 转入二阶段：速度 ×1.55、停止远程、近身啃咬；模式B 精英加入一阶段远程弹体（18×0.65≈12 伤害 / 300 射程 / 1.8 秒）、半血转阶段（移速 ×1.55、近战间隔 ×0.75、停止射击），转阶段显示「近战狂暴！」跳字与红色 `phase2` 光效。两模式新增青蓝色 `elite-shot` 弹体样式。

**影响范围：** `src/js/game.js`、`src/js/action.js`、`src/js/action-data.js`、`src/css/styles.css`、`src/css/action.css`、`tests/enemy-skills.test.js`。

**验证：** 先新增两模式失败用例（一阶段弹体 22/12 伤害与命中扣血、半血转阶段、速度 1.55 倍、二阶段不再发弹、近战 26/18 与间隔 0.75、样式存在），再实现；全量 `node --test tests/*.test.js` 通过，语法检查通过。

---

## 2026-12-16 噜噜投掷橘子（两模式）

**更新类型：** 敌方技能实现（E-5）

**改动内容：** 模式A 噜噜弹体由绿色「腐蚀液」改为橙色「橘子」(`kind: 'orange'`)，命中显示 `橘子！`，投掷后 0.55 秒内头顶橘子隐藏（`throwingUntil` / `throwing`）；模式B 新增噜噜配置（`spitter`，`lulu.png`，72 生命 / 10 伤害 / 2.2 秒间隔 / 280 射程）并建立通用敌方弹体系统 `enemyShots`（水平飞行、矩形命中、3 秒后消失、可跳跃躲避、切屏/重开清理）；噜噜在模式B 第 3 关起与无尽第 2 波起编入，同步更新敌人素材契约测试。

**影响范围：** `src/js/game.js`、`src/js/action.js`、`src/js/action-data.js`、`src/js/action-logic.js`、`src/css/styles.css`、`src/css/action.css`、`tests/enemy-skills.test.js`、`tests/enemy-art.test.js`。

**验证：** 先新增两模式失败用例（模式A 橘子弹体 35 伤害与样式、模式B 第 3 关起编入/起手发射/弹体伤害 10 命中扣血 90、样式存在），再实现；全量 `node --test tests/*.test.js` 通过，语法检查通过。

---

## 2026-12-16 牛来范围护盾

**更新类型：** 敌方技能实现（E-4）

**改动内容：** 两模式牛来每 4 秒（首次 1.5 秒）为半径 220px 内其他存活友军补至 60 点护盾，上限固定、重复施放不叠加、牛来不给自己套盾；模式A `damageZombie()` 与模式B `damageEnemy()` 均先扣护盾、溢出再扣生命，并有破盾提示。敌人渲染新增独立护盾条与 `shielded` 蓝色光效，牛来带蓝色虚线光环提示。

**影响范围：** `src/js/game.js`、`src/js/action.js`、`src/js/action-data.js`、`src/css/styles.css`、`src/css/action.css`、`tests/enemy-skills.test.js`。

**验证：** 先新增两模式失败用例（到点 60 护盾、重复仍为 60、牛来自身无盾、45/40 吸收与溢出扣血、破盾后下次补满、样式存在），再实现；全量 `node --test tests/*.test.js` 通过，语法检查通过。

---

## 2026-12-16 肥嘟嘟攻击光环

**更新类型：** 敌方技能实现（E-3）

**改动内容：** 两模式肥嘟嘟新增半径 220px、攻击 +25% 的光环：模式A 通过 `isZombieBuffed()` / `zombieDamage()` 动态作用于附近敌人的啃咬、重击与远程弹体；模式B 通过 `isEnemyBuffed()` / `enemyDamage()` 动态作用于近战与后续远程弹体。光环实时判定、多个不叠加，肥嘟嘟被击倒后立即失效；友军带 `buffed` 橙色光效，肥嘟嘟带虚线范围光环提示。

**影响范围：** `src/js/game.js`、`src/js/action.js`、`src/js/action-data.js`、`src/css/styles.css`、`src/css/action.css`、`tests/enemy-skills.test.js`。

**验证：** 先新增两模式失败用例（无光环 24/8 伤害、有光环 30/10、击倒肥嘟嘟后恢复 24/8；光效与光环样式存在），再实现；全量 `node --test tests/*.test.js` 通过，语法检查通过。

---

## 2026-12-16 奶豆持续治疗附近友军

**更新类型：** 敌方技能实现（E-2）

**改动内容：** 模式A 与模式B 的奶豆新增治疗光环：每 1 秒（首次 0.5 秒）为半径 220px 内其他存活且受损的敌方回复 10 点生命，不治疗自身、已倒地敌人，不溢出上限；大时间步按间隔补偿多次治疗。两模式加入 `healTimer/healedUntil` 状态与 `healed` 绿色光效、治疗跳字，以及奶豆治疗范围虚线光环提示。

**影响范围：** `src/js/game.js`、`src/js/action.js`、`src/js/action-data.js`、`src/css/styles.css`、`src/css/action.css`、`tests/enemy-skills.test.js`。

**验证：** 先新增两模式失败用例（到点 +10、范围外不受影响、自身不回血、上限截断、奶豆倒地后停止治疗、样式存在），再实现；全量 `node --test tests/*.test.js` 通过。

---

## 2026-12-16 豆脚亡语：同行加速与近战击杀减速

**更新类型：** 敌方技能实现（E-1）

**改动内容：** 模式A 豆脚被击倒时，给同一行仍存活的敌方施加 4 秒 ×1.6 移速的加速（`hasteUntil/hasteMul`，可刷新但不重复叠乘），`damageZombie()` 导出供结算测试；模式B 豆脚仅在被近战攻击击杀时给奶娃施加 2.5 秒 ×0.55 减速，音波与持续伤害击杀不触发；`damageEnemy()` 新增攻击来源参数，音波改为 `ranged`。两种模式补上加速/减速的可见状态样式与跳字。

**影响范围：** `src/js/game.js`、`src/js/action.js`、`src/css/styles.css`、`src/css/action.css`、`tests/enemy-skills.test.js`。

**验证：** 先新增失败用例（塔防同行加速/他行不变/窗口到期恢复；模式B 近战、远程、DoT、音波击杀分支），再实现；全量 `node --test tests/*.test.js` 通过，JS 语法检查通过。

---

## 2026-12-16 首页亲自上阵入口改用奶娃形象

**更新类型：** 首页主视觉与主角一致性

**改动内容：** 首页「亲自上阵」模式卡由奶龙立绘 `assets/dragon.png` 改为横版主角奶娃的 `assets/baby-glance.png`（`alt="奶娃"`），避免玩家误以为模式B 主角是奶龙；塔防页面的品牌徽章保留奶龙不变。

**影响范围：** `src/index.html`。

**验证：** 静态核对首页仅该处引用切换；稍后随 C/D 批次做浏览器截图与控制台实测。

---

## 2026-12-16 音波改为声波视觉与震荡状态

**更新类型：** 技能视觉/状态语义统一（模式B）

**改动内容：** 保留「音波」名称，L 技能不再使用橙色火焰椭圆与灼烧：`resolveFireBreath()` 更名为 `resolveSoundWave()`，特效类 `.fire-breath` 改为青绿色声波 `.sound-wave`（新 `soundFade` 动画）；命中附加「震荡」状态（`resonanceUntil/resonanceTick`，每 1 秒 3 点持续伤害，仍吃 `+持续伤害` 倍率），首次命中弹出「震荡」提示，持续期间敌人带 `.resonating` 提示光效；`action-data` 配置字段改为 `resonanceDps/resonanceSeconds`。同步移除模式B 内旧 `burn*` 字段与火焰特效残留。

**影响范围：** `src/js/action.js`、`src/js/action-data.js`、`src/css/action.css`、`tests/combat-upgrade.test.js`。

**验证：** 先新增失败用例（音波直伤 45、命中挂震荡、每秒 3 点跳伤、CSS/JS/数据不再含火焰类并包含 `sound-wave`/`resonating`/`resonanceDps`），再实现；全量 `node --test tests/*.test.js` 220 项通过，`node --check` 通过。

---

## 2026-12-16 奶猴果核视觉与双目标说明

**更新类型：** 角色表现与文案修正

**改动内容：** `.projectile.seed` 由奶黄色发光球改为棕色果核（带投影、不规则外形），与金色奶黄资源区分；图鉴描述明确「本行有 2 个目标时同时各投 1 颗果核，只有 1 个目标时只投 1 颗」，保持按行内目标数发弹的行为并新增双目标/单目标结算测试。

**影响范围：** `src/css/styles.css`、`src/js/game.js`、`tests/combat-upgrade.test.js`。

**验证：** 先新增失败用例（同行两敌各中 1 颗 24 伤害且目标不同、同行单敌只发 1 颗、果核为棕色系且不再使用 `#fff0a5`），再实现；全量 `node --test tests/*.test.js` 219 项通过，`node --check src/js/game.js` 通过。

---

## 2026-12-16 奶蛇毒液视觉与中毒状态

**更新类型：** 角色表现与视觉语义修复

**改动内容：** 奶蛇弹体 `.projectile.glob` 由黄绿色光球改为紫色毒液球（含高光与不规则轮廓），与其他绿色治疗/毒圈语义区分；命中时生成 `.poison-burst` 紫色毒爆特效；中毒敌人通过 `render()` 带 `poisoned` 类显示紫色光晕，持续至 `poisonUntil` 到期。

**影响范围：** `src/css/styles.css`、`src/js/game.js`、`tests/combat-upgrade.test.js`。

**验证：** 先新增失败用例（毒液直伤 16、挂 4 秒中毒、每 0.5 秒跳 4 点；CSS 弹体为紫色系并移除旧绿色、存在 `.zombie.poisoned` 与 `.poison-burst`、渲染切换 `poisoned` 类），再实现；全量 `node --test tests/*.test.js` 218 项通过，`node --check src/js/game.js` 通过。

---

## 2026-12-16 强化页与帮助文案同步真实效果

**更新类型：** 界面文案与角色说明一致性

**改动内容：** 强化页 13 张角色卡改为准确描述已接线效果：奶娃大笑次数/冷却、全队攻击力（模式B 为攻击力）、蛇毒伤害/灼烧伤害（模式B 为持续伤害）、同行回血（+10HP/5秒）、同行护盾与模式B 独立护盾、技能冷却（重击/音波/冲刺）；强化页副标题与首页帮助说明同步触发方式。塔防帮助补充「普通敌人会被直接笑倒，大块头与奶康只承受固定伤害」、强化效果总览；提示与首页文案写清 5 秒周期回血、独立护盾与冷却覆盖范围；奶龙图鉴描述补充持续灼烧。

**影响范围：** `src/js/upgrade.js`、`src/upgrade.html`、`src/js/game.js`、`src/index.html`、`tests/combat-upgrade.test.js`。

**验证：** 先新增文案断言失败用例（强化卡包含全队攻击力/蛇毒/灼烧/5秒回血/独立护盾/技能冷却；塔防帮助包含直接笑倒、固定伤害、5 秒、护盾），再实现；全量 `node --test tests/*.test.js` 217 项通过，全部 JS `node --check` 通过。

---

## 2026-12-16 模式B 盾牌改为独立吸收护盾条

**更新类型：** 强化效果与 HUD 改造（模式B）

**改动内容：** 奶狗/奶猪升级不再把 `shieldHp` 加到最大生命：奶娃基础生命固定 100，开局获得独立护盾 `（奶狗+奶猪等级）×30`；`hurtPlayer()` 先扣护盾、溢出部分再扣生命，并显示护盾受击跳字；HUD 在血条下新增独立护盾条与「护盾 x / y」数值（无护盾升级时隐藏）。同步更新强化效果测试与集成测试对旧“加血上限”语义的断言。

**影响范围：** `src/js/action.js`、`src/action.html`、`src/css/action.css`、`tests/combat-upgrade.test.js`、`tests/upgrade-effects.test.js`、`tests/integration.test.js`。

**验证：** 先新增失败用例（满级护盾 420、生命 100、受击 100 护盾剩 320 且生命不变、再受 350 破盾后生命 70），再实现；全量 `node --test tests/*.test.js` 216 项通过，`node --check src/js/action.js` 通过。

---

## 2026-12-16 模式A 护盾设上限并修正显示比例

**更新类型：** 强化效果规则修复（模式A）

**改动内容：** 奶狗/奶猪升级提供的同行护盾不再随每次奶娃大笑无限叠加：护盾上限 = `（奶狗+奶猪等级）×20`，每次大笑只把同行植物护盾补至上限并只为实际新增部分显示跳字；护盾条宽度改为相对该上限计算（旧实现固定按 100 计算导致高等级下长期满条失真），并补充护盾悬停数值提示。

**影响范围：** `src/js/game.js`、`tests/combat-upgrade.test.js`。

**验证：** 先新增失败用例（两次大笑后护盾停在 40 而不是叠加到 80），再实现；全量 `node --test tests/*.test.js` 215 项通过，`node --check src/js/game.js` 通过。

---

## 2026-12-16 模式A 同行回血改为周期回复

**更新类型：** 强化效果与触发方式调整（模式A）

**改动内容：** 奶羊/奶马的回血从「奶娃大笑时触发」改为独立周期：模式A 每 5 秒触发一次，为所有受损植物回复 `（奶羊+奶马等级）×10` 耐久并显示治疗跳字；无升级时不回血。`applyModeAUpgrades()` 字段由 `babyHealPerUse` 改名为 `babyHealPerPulse`，塔防状态新增 `healTimer`，角色攻击/治疗逻辑继续按同行归组；同步更新集成与强化测试中的字段引用。

**影响范围：** `src/js/game.js`、`tests/combat-upgrade.test.js`、`tests/integration.test.js`、`tests/upgrade-effects.test.js`。

**验证：** 先新增失败用例（5 秒前不回血、到点回 20、未到下一周期不连续回、下一周期再回 20、无升级不回血），再实现；全量 `node --test tests/*.test.js` 214 项通过。

---

## 2026-12-16 模式A 植物攻击与奶龙灼烧接入强化

**更新类型：** 强化系统接线（模式A）

**改动内容：** 持久攻击倍率 `babyDamageMul` 现在作用于模式A 全部植物直接攻击：奶鼠/奶蛇/奶猴投射物与奶虎、奶牛、奶羊、奶马近战、奶狗撕咬、奶龙火球与溅射（溅射按基础 24 的同等倍率随火球保存）。奶龙火球命中附加 3 秒灼烧（每 0.5 秒 2 点、基础 4 DPS），灼烧 tick 吃 `babyDotMul`，使「奶龙 +持续伤害」不再空转；毒伤升级不改动直伤与溅射。

**影响范围：** `src/js/game.js`、`tests/combat-upgrade.test.js`；调试句柄导出 `updateProjectiles`、`updateZombies`。

**验证：** 先新增 2 项失败用例（满级攻击强化下奶虎单次 75→311.25；奶龙直伤 48、基础灼烧 2、满级持续伤害强化后单跳 7），再实现；全量 `node --test tests/*.test.js` 213 项通过，`node --check src/js/game.js` 通过。

---

## 2026-12-16 横版强化攻击与冷却覆盖全部技能

**更新类型：** 强化系统接线（模式B）

**改动内容：** 按「强化文案真实生效」口径，持久 `attackDamageMul` 除 J 普攻外也乘入 K 重击、跳劈与 L 音波直伤；`baseStats` 新增 `skillCooldownMul` 并叠加持久冷却倍率，K 重击冷却与技能 HUD 同步缩短（与 L 音波、Shift 冲刺一致）。调试句柄补导出 `tryHeavy`、`tryFire`、`tryDash` 方便结算级测试。

**影响范围：** `src/js/action.js`、`src/js/action-data.js`、新增 `tests/combat-upgrade.test.js`。

**验证：** 先新增 2 项结算级失败用例（重击/跳劈/音波实际扣血随攻击强化放大到 4.15 倍；满级冷却强化把重击冷却压到 0.27s），再实现；全量 `node --test tests/*.test.js` 211 项通过，`node --check` 通过。

---

## 2026-12-16 补全 Boss 蓄力预警与冲锋视觉

**更新类型：** 横版 Boss 可读性修复

**改动内容：** 修复 `syncEnemyElements()` 的蓄力预警条件：Boss 的 `windup` 是技能总前摇（0.7/0.8s），旧判断 `enemy.windup < 0.3` 恒不成立；改为用剩余时间 `windup - actionTimer` 判定，最后 0.3 秒正确出现 `windup` 类。`action.css` 为 Boss 蓄力增加红橙脉冲滤镜动画，并为原本没有样式的 `charging` 状态补充冲锋高亮。

**影响范围：** `src/js/action.js`、`src/css/action.css`、`tests/boss-settlement.test.js`。

**验证：** 先新增失败用例（Boss 剩余前摇 0.15s 时带 `windup` 类且未冲锋），再实现；全量 `node --test tests/*.test.js` 209 项通过，`node --check src/js/action.js` 通过。

---

## 2026-12-16 横版受击硬直与 DoT 规则修复

**更新类型：** 横版战斗手感与数值公平性修复

**改动内容：** `damageEnemy()` 增加 `isDot` 参数，灼烧跳伤不再设置 `hurt`、不累计连击、不触发 `hitstop` 与震屏；Boss 受击只保留闪白并继续推进动作计时（不再在整个 `hurt` 期间提前 return 冻结冲锋 / 跳砸 / 召唤），精英怪在 `hurt` 期间也继续蓄力计时，普通杂兵保留原有受击硬直。Boss 与杂兵的灼烧调用显式传入 DoT 标记。

**影响范围：** `src/js/action.js`、`tests/boss-settlement.test.js`。

**验证：** 先新增 3 项失败用例（灼烧不触发硬直/连击/顿帧、Boss 受击时 `actionTimer` 继续增长、精英 `windup` 在受击期间继续减少），再实现；全量 `node --test tests/*.test.js` 208 项通过，`node --check src/js/action.js` 通过。

---

## 2026-12-16 击退抗性按时间窗口失效

**更新类型：** 塔防战斗规则修复

**改动内容：** 奶羊 / 奶马的击退抗性不再依赖 `knockbackProtected` 布尔锁（旧实现只有该敌人吃掉一株植物才清零，4 秒 `knockbackGraceUntil` 到期后仍会永久免击退）。现在只以 `knockbackGraceUntil` 时间戳判定：击退后 4 秒内不可再被击退，到期自动恢复；移除 `knockbackProtected` 字段与相关重置。调试句柄补导出 `updatePlants` 供规则验证。

**影响范围：** `src/js/game.js`、`tests/integration.test.js`。

**验证：** 先新增失败用例（首次击退 65px → 窗口内不再击退 → 4 秒后可再次击退），再实现；全量 `node --test tests/*.test.js` 205 项通过。

---

## 2026-12-16 修正玩法页命名

**更新类型：** 界面文案一致性

**改动内容：** 横版选关页浏览器标题由「邪恶家人 - 闯关模式」改为「亲自上阵 - 闯关选关」；首页「选择玩法」弹窗顶部标签由敌方阵营「邪恶家人」改为模式名「亲自上阵」，与首页入口和帮助说明一致。

**影响范围：** `src/action-levels.html`、`src/index.html`。

**验证：** 全量 `node --test tests/*.test.js` 通过；`grep` 确认页面与脚本中不再把「邪恶家人」用作玩法标签。

---

## 2026-12-16 清理公开文档中的个人本地路径

**更新类型：** 文档维护

**改动内容：** `src/assets/enemies/README.md` 的重新生成命令改为在仓库根目录执行的通用写法（`python tools/prep-enemy-art.py src/assets/source-enemies`），移除写死的 `D:/奶龙大战僵尸` 与个人 Python 路径；4 份 2026-10-25 历史计划 / 设计文档顶部加「历史文档」说明，并将个人绝对路径替换为 `python`、仓库相对路径与 `<temp>` 占位，保留原有方案内容供追溯。

**影响范围：** `src/assets/enemies/README.md`、`docs/superpowers/plans/*.md`、`docs/superpowers/specs/*.md`；不改运行时代码。

**验证：** `grep` 确认 `docs/`、`src/assets/enemies/README.md`、`README.md`、`AGENTS.md` 不再包含 `C:/`、`D:/`、`Lenovo`、`miniconda` 等个人路径；文档无代码行为变化，未重复运行游戏测试。

---

## 2026-12-16 补全页面 favicon

**更新类型：** 静态资源与页面元信息

**改动内容：** 为 `index.html`、`game.html`、`action.html`、`action-levels.html`、`upgrade.html` 统一加入内联 SVG favicon（绿色圆角底 + 奶黄滴），不新增文件、不依赖仓库子路径，消除浏览器默认请求 `/favicon.ico` 的 404。

**影响范围：** 5 个 `src/*.html` 的 `<head>`。

**验证：** 脚本校验 5 个页面均恰好声明一次 `rel="icon"` 且为同一 data URI；稍后浏览器实测核对网络无 favicon 404。

---

## 2026-12-16 移除奶娃冷却轮询定时器

**更新类型：** 塔防状态同步与资源泄漏修复

**改动内容：** 删除 `triggerBaby()` 中每次大笑创建的 200ms `setInterval` 轮询（暂停时 `game.time` 不前进会导致清理条件永不满足，旧按钮持续被轮询）。改为 `render()` 每帧通过 `syncBabyButtons()` 按 `game.time` 与 `cooldownUntil` 同步按钮禁用与 `cooling` 状态，冷却结束后按钮与样式照常自动恢复。测试 DOM 桩补齐 `append`、`getContext`、`play`、`pause` 以支持触发真实奶娃表演路径。

**影响范围：** `src/js/game.js`、`tests/integration.test.js`、`tests/helpers/browser-env.js`。

**验证：** 先新增失败用例（点击奶娃大笑不创建任何定时器，冷却到点后 `render()` 恢复按钮），再实现；全量 `node --test tests/*.test.js` 204 项通过，`node --check src/js/game.js` 通过。

---

## 2026-12-16 横版选关记住上次选择

**更新类型：** 选关交互与存档字段补充

**改动内容：** 共享存档新增 `actionSelectedLevel`（默认 1；读取 / 写入时按当前无尽波次可解锁的关卡数夹紧）。横版选关页进入时恢复上次选中的关卡，点击可选关卡或通过 `selectLevel()` 切换时都会写入存档，不再每次回到第 1 关；`migrateV1` 与 v3 旧档缺省该字段时归一化为 1。

**影响范围：** `src/js/progress.js`、`src/js/action-levels.js`、`tests/action-levels-ui.test.js`、`tests/progress-store.test.js`、`tests/save-migration.test.js`。

**验证：** 先新增失败用例（重新进入恢复第 3 关、越界选择夹紧到已解锁关卡），再实现；全量 `node --test tests/*.test.js` 203 项通过。

---

## 2026-12-16 修正全通与重置文案

**更新类型：** 界面文案与状态显示修复

**改动内容：** 塔防首页在 12 关全部通关后，关卡进度标签由「下一关 12」改为「已通关全部 12 关」；重置确认弹窗明确列出会清空奶币、强化等级、两个模式的通关与选关记录、无尽最佳与已解锁角色（回到初始四人），与 `defaultProgress()` 实际清空范围一致。

**影响范围：** `src/game.html`、`src/js/game.js`、`tests/integration.test.js`。

**验证：** 先新增失败用例（全通首页标签、重置弹窗文案），再实现；全量 `node --test tests/*.test.js` 201 项通过，`node --check src/js/game.js` 通过。

---

## 2026-12-16 统一角色解锁状态与计数

**更新类型：** 解锁逻辑修复

**改动内容：** `ProgressStore.normalize()` 在读取 / 迁移 / 写入存档时，按 `highestCleared` 与角色门槛补全 `unlocked` 列表（保留旧档已拥有的角色），使 `isCharacterUnlocked()`、首页「已解锁 / 可用」计数、角色图鉴与强化页使用同一份结果，修复旧存档或迁移后「图鉴全亮但计数仍是 4/13」的矛盾。`checkCharacterUnlocks()` 改为对比结算前的解锁快照只负责弹出新解锁提示，不再重复写档。

**影响范围：** `src/js/progress.js`、`src/js/game.js`、`tests/unlock-logic.test.js`、`tests/progress-store.test.js`、`tests/integration.test.js`。

**验证：** 先更新并新增失败用例（陈旧 `unlocked` 读取时补全并落盘、关卡门槛解锁、已达门槛角色 toast），再实现；全量 `node --test tests/*.test.js` 200 项通过，全部 JS `node --check` 通过。

---

## 2026-12-16 拆分局内奶黄与局外奶币

**更新类型：** 货币体系重构与界面文案同步

**改动内容：** 将原「奶黄」拆为两套互不通用的货币。局内奶黄保留图标 `#i-custard`，模式A 每次进入 / 开始关卡都从 0 开始，仅靠局内收集与奶蛋、奶猪产出，放置消耗，不再跨关卡累计、不结转也不写档；删除开局的 150 保底写档与退出 / 结算的差额回写。局外持久货币改名「奶币」（存档字段 `milkCoin`，新玩家默认 0），只能通过模式A 或模式B 通关关卡获得：两模式共用奖励表，首通全额、重复通关 30%，失败、中途退出、无尽模式与其它途径均不产出；模式B 闯关首次接入通关奖励与结算显示，横版选关页显示奶币余额与关卡奖励。强化页「强化奶娃」改为只消耗奶币，改用 `ProgressStore.update()` + 纯逻辑 `buyUpgrade()` 并校验角色解锁、满级与余额，同时复用单个 AudioContext。新增无 DOM 模块 `economy.js` 集中奖励表、通关结算与强化定价；`progress.js` 存档升为 v3，读取时把 v1 `coins` / v2 `custard` 全额迁移为奶币并删除旧键，残留 `custard` 字段不再被读取。首页、塔防大厅、强化页、横版选关与结算、帮助说明、README 与 AGENTS 的命名与来源说明同步更新；模式A 局内 HUD、奶黄产出与消耗文案保持「奶黄」。

**影响范围：** `src/js/economy.js`（新增）、`src/js/progress.js`、`src/js/game.js`、`src/js/upgrade.js`、`src/js/action.js`、`src/js/action-levels.js`、`src/js/menu.js`、`src/index.html`、`src/game.html`、`src/upgrade.html`、`src/action.html`、`src/action-levels.html`、`src/css/menu.css`、`src/css/upgrade.css`、`src/css/action.css`、`src/css/action-levels.css`、`tests/*.test.js`、`README.md`、`AGENTS.md`；存档键由 v2 升为 `nailong-vs-zombies-progress-v3`，旧余额转为奶币，已购强化与通关记录保留。

**验证：** 先新增货币拆分失败用例再实现；全量 `node --test tests/*.test.js` 通过（覆盖默认 0 奶币、v1/v2→v3 迁移与层级合并、模式A 固定 0 开局与退出 / 失败 / 通关不结转、模式B 首通 / 重复 / 无尽不产出、强化只扣奶币与拒绝未解锁 / 满级 / 余额不足），全部 JS `node --check` 通过。用本地服务与无头 Chrome 实测 1280×900 与 390×844：首页与强化页奶币余额与文案、帮助弹窗、v2 旧档 321 迁移为奶币并清理旧键、强化扣款 150→50 与余额不足拒绝、塔防大厅奶币 1000 而开局 HUD 奶黄 0（奶滴图标不变）、点击自然掉落奶黄收集 25、离开确认文案、受控结算（调用 `finishGame(true)`，非人工通关）首通 +50 奶币且局内剩余不结转、横版受控结算（调用 `winLevel()`）首通 +50 与重复 +15、无尽结算不发奶币、横版选关预览奖励；首页 / 强化页 / 选关页窄屏无横向溢出。控制台无 JS 异常，仅保留既有 favicon 404 与无用户手势合成点击触发的 AudioContext 自动播放提示。

---

## 2026-10-26 发布 v1.2

**更新类型：** 版本发布与文档调整

**改动内容：** README 在线试玩行改为直接显示仓库 URL，移除首页截图及更新记录链接，删除首页截图文件；将 dev 合并到 main，使用 v1.2 标签发布包含绿色庭院 UI、关卡解锁检查和存档修复的版本。

**影响范围：** `README.md`、删除 `docs/images/home-preview.png`；版本包由标签对应的已跟踪文件生成，未采用的本地候选素材不纳入。

**验证：** 发布前运行全量 Node 测试、检查文档差异及版本包入口；发布后核对 main / dev / 标签提交、Release 附件和对应 issue 状态。

---

## 2026-10-26 精简开发约定与玩家说明

**更新类型：** 文档整理

**改动内容：** README 精简为试玩、操作、解锁存档、开发与限制，补充当前首页截图链接；移除过时的三卡首页、测试数量和累计获得字段描述。AGENTS 按职责、验证、视觉、存档与战斗约束重排，修正仓库地址和文件路径，改用通用启动命令，允许按用户要求保留预览服务；保留关键回归约束与原始素材保护规则。

**影响范围：** `README.md`、`AGENTS.md`、新增 `docs/images/home-preview.png`（既有首页实机截图）；不修改游戏源码。

**验证：** 检查两份文档的本地链接、引用路径、代码围栏与过时信息，全部通过；`git diff --check` 通过。仅文档与截图更新，未重复运行游戏测试。

---

## 2026-10-25 Issue #10：修复塔防退出与多标签页存档覆盖

**更新类型：** 问题修复与验收

**改动内容：** 暂停退出和确认退出均保存未结算局；塔防写入基于最新存档仅更新对应字段，开局读取最新余额和强化。战斗退出/结算把本局奶黄增减量加入最新钱包，最低为 0，保留其他标签页消费；首通奖励按最新记录判断，已结算返回不重复入账；退出不再初始化新局触发保底。

**影响范围：** src/js/game.js、tests/tower-save-concurrency.test.js、AGENTS.md 的存档约定；无存档格式变更。

**验证：** 针对原问题的 12 项断言先失败后通过，18 项退出/多页面/结算测试与全量 180 项测试通过，JS 语法检查及差异检查通过。浏览器双标签页实际验证先强化后开局与战斗期间再强化：500-100-60-200=140，退出后奶蛋仍 Lv.2；直访锁定关卡返回选关页，控制台 error/warn 为 0。

---

## 2026-10-25 Issue #8：战斗入口校验关卡解锁

**更新类型：** 问题修复与验收

**改动内容：** 战斗初始化前检查无尽最佳波数，未解锁关卡返回选关页；已解锁关卡和无尽模式正常启动。原高关战斗测试补充合法解锁存档。

**影响范围：** src/js/action.js、入口测试与相关战斗/存档测试夹具。

**验证：** 3 项锁定入口测试先失败后通过；7 项入口测试与全量 162 项测试通过；浏览器新存档直访第 12 关实际返回选关页。

---

## 2026-10-25 Issue #9：统一塔防模式为庭院守护

**更新类型：** 问题修复与验收

**改动内容：** 将塔防页、战斗顶栏、关卡预览与重置弹窗中的「无尽守护」统一改为「庭院守护」，英文副标题改为 COURTYARD DEFENSE；单独提交此前 UI 工作中已有的文案修正。

**影响范围：** src/game.html、src/js/game.js，仅显示文案；保留模式 B 的无尽玩法。

**验证：** 搜索 src 无旧「无尽守护 / ENDLESS GARDEN」命名；浏览器核对选关标题、关卡预览与重置弹窗后取消，未执行重置；控制台 error/warn 为 0，JS 语法检查通过。

---

## 2026-10-25 Issue #6：确认新首页已消除固定首关提示

**更新类型：** 问题修复与验收

**改动内容：** 核对现有首页已将「进入第 1 关」替换为玩法说明「守住 12 关庭院」，入口指向塔防选关页，因此原问题不再适用；本项仅记录验收，不重复修改已发布的首页。

**影响范围：** 仅 CHANGELOG.md；实际首页改动已包含在 07738ca 及其历史中。

**验证：** 检查 HEAD 首页内容及浏览器可见入口，均不再声称进入第 1 关；链接目标为 game.html。未改动玩法逻辑。

---

## 2026-10-25 Issue #5：说明闯关解锁规则并反馈锁定原因

**更新类型：** 问题修复与验收

**改动内容：** 显示无尽波数解锁规则与下一目标，提供无尽入口；锁定卡片改为可键盘操作的按钮，点击显示所需波数且不启动关卡；保留现有解锁规则。

**影响范围：** 横版选关 HTML、脚本与提示样式，新增解锁边界及点击测试，DOM helper 支持实际派发 click 监听。

**验证：** 新增缺失提示测试先失败后通过，11 项选关测试与全量 155 项测试通过；浏览器真实点击锁定关卡后显示目标且保持原预览，控制台 error/warn 为 0。

---

## 2026-10-25 Issue #4：关卡预览显示实际战斗段数

**更新类型：** 问题修复与验收

**改动内容：** 复用 ActionLogic.levelConfig 计算战斗段数，预览同时显示奶康 Boss 战；已通关关卡保留段数信息。

**影响范围：** src/action-levels.html、src/js/action-levels.js、tests/action-levels-ui.test.js。

**验证：** 5 个新增生产脚本测试先失败后通过；连同关卡配置测试共 30/30 通过，JS 语法检查通过；浏览器确认第 1 关显示 3 段战斗与 Boss。

---

## 2026-10-25 首页强化入口使用购物车图标

**更新类型：** 界面图标

**改动内容：** 将首页「强化奶娃」旁的五角星替换为随文字颜色显示的单色购物车。

**影响范围：** 仅 `src/index.html` 的装饰 SVG，不改变按钮链接与交互。

**验证：** 检查 SVG 使用 `currentColor` 且保留 `aria-hidden`；执行 `git diff --check`。

---

## 2026-10-25 庭院风格延伸至游戏内页

**更新类型：** 界面视觉统一

**改动内容：**
- 塔防选关、角色图鉴、战斗外框与弹窗沿用首页的绿色庭院、奶油白面板和黄色主操作；塔防入口文案统一为「庭院守护」。
- 横版选关与战斗信息栏、暂停/结算/升级面板统一深绿文字、浅色面板与按钮层级。
- 强化页调整为轻量角色展示与响应式卡片，区分已解锁、未解锁和奶黄不足状态。

**影响范围：** `src/css/styles.css`、`src/css/action-levels.css`、`src/css/action.css`、`src/css/upgrade.css`、`src/game.html`、`src/upgrade.html`、`src/js/game.js`（仅显示文案）；不修改战斗规则和存档逻辑。

**验证：** 浏览器实测塔防开局、放置角色与暂停，横版选关翻页、进入关卡与暂停，强化购买与余额不足禁用；390×844 检查强化页和横版选关页，无页面横向溢出；所检查页面控制台 error/warn 为 0。执行 `node --check src/js/game.js` 与 `git diff --check`。本次没有进行完整通关测试，战斗舞台保持既有固定尺寸。

---

## 2026-10-25 首页采用绿色庭院主舞台

**更新类型：** 首页视觉与入口布局

**改动内容：**
- 从确认的庭院主舞台概念中生成无文字、无控件的庭院背景，保留草坪棋盘和奶家人角色。
- 庭院守护与亲自上阵使用同等大小、相同样式的并列主入口；强化奶娃移至右上角小型次要按钮，奶黄余额与玩法说明同置顶栏。
- 标题与控件仍由 HTML 呈现，统一绿色与奶油白配色，并适配窄屏。

**影响范围：** `src/index.html`、`src/css/menu.css`、新增 `src/assets/menu-courtyard.png`；保留原菜单脚本、存档和两种模式逻辑。

**验证：** 浏览器检查 1280×720、1536×1024 与 390×844 首页；两个主入口等宽等高，无横向溢出，图片加载正常；真实点击验证玩法说明开关、强化页、塔防选关页及横版选关跳转；首页控制台 error/warn 为 0。执行 `git diff --check` 检查差异。

---

## 2026-10-25 新增 README 宣传横幅

**更新类型：** 宣传素材与文档

**改动内容：** 将用户确认并上传的横版闯关宣传图放置于 README 顶部，展示新标题与塔防、格斗、无尽三种玩法。

**影响范围：** 新增 `docs/images/readme-banner.png`，更新 README 图片引用，不影响游戏运行；其余候选图不纳入本次提交。

**验证：** 已目检生成图片的标题、角色与构图，确认引用文件存在；执行 `git diff --check` 检查文档差异。

---

## 2026-10-25 README 添加在线试玩入口

**更新类型：** 文档

**改动内容：** 在 README 版本信息下方新增指向 GitHub Pages 在线地址 <https://jyutoo.github.io/neons-adventure/> 的链接。

**影响范围：** 仅修改 README，不涉及代码、素材、数值与存档。

**验证：** 确认链接与当前 Pages 地址一致，页面可正常访问。

---

## 2026-10-25 合并敌方形象更新与奶康登场音频

**更新类型：** 分支集成与文档同步

**改动内容：** 将 main 的敌方独立立绘、可见文案和阴影更新合入 dev，保留 dev 的奶康登场音频；合并 README 与本更新记录的双方内容，并将 README、AGENTS 的测试统计同步为 12 个文件、144 项。

**影响范围：** 两种模式的敌方形象与登场音频共同保留；冲突解决仅涉及文档，未额外调整玩法、数值或存档逻辑。

**验证：** 合并后的 `node --test tests/*.test.js` 144/144 通过、0 失败；`node --check src/js/game.js` 与 `node --check src/js/action.js` 通过；`git diff --check` 无差异错误。本次集成未新增浏览器实测。

---

## 2026-10-25 奶康登场播放指定音频

**更新类型：** 功能

**改动内容：**
1. 新增 `src/assets/naikang-entrance.mp3`，使用用户提供的约 8.23 秒奶康登场音频。
2. 模式A在 `spawnZombie('boss')`、模式B在 `spawnBoss()` 时播放；再次上场从头播放，普通敌人不触发，原有波次与 Boss 合成音效保留。
3. 登场音频遵循两个页面的静音开关，关闭声音时不触发播放，播放中静音也会立即静音。

**影响范围：**
- 修改 `src/js/game.js`、`src/js/action.js`，新增音频素材与 `tests/naikang-entrance-audio.test.js`。
- 只影响奶康 Boss 登场声音，不改变角色、关卡、数值、存档和其他音效。

**验证：** 新增 3 项测试先红后绿；`node --test tests/*.test.js` 135 项全部通过；两个生产脚本及新增测试通过 `node --check`。真实浏览器分别进入模式A与模式B并调用实际上场入口，MP3 均加载到 `readyState = 4`、播放至约 8.2 秒、`play()` 成功且无媒体错误；静音关闭/恢复正常，控制台 error / warn 为 0。

---

## 2026-10-25 敌方角色换皮：8 名邪恶家人接入双模式

**更新类型：** 素材替换、可见文案更新与观感调整（不改玩法数值）

**改动内容：**
1. **新增 8 名敌方角色立绘与素材加工流水线** — 奶豆、肥嘟嘟、牛来、豆脚、唐包、噜噜、咕咕嘎嘎、奶康分别导出到 `src/assets/enemies/`；原始三视图保留在 `src/assets/source-enemies/`，`tools/prep-enemy-art.py` 负责开发期抠图。咕咕嘎嘎暂用占位剪影，后续可用同名同规格图片替换
2. **模式A / 模式B 均按内部类型读取独立形象** — `ZOMBIES[type].image` 与 `DATA.enemies[type].image` 成为素材契约；删除 armorMarkup、护甲节点及敌人调色滤镜，保留原有实体尺寸、碰撞几何、攻击状态与死亡动画
3. **玩家可见称呼与标题同步** — 标题改为「奶家人的奇妙冒险」，敌方阵营改为「邪恶家人」，Boss 改为「奶康」；主菜单 hero、模式卡、图鉴、播报和说明文档一并更新。内部标识符、存档键和仓库名保持不变
4. **敌我落地阴影拆分** — 敌人使用暗红调阴影，我方奶家人保持原绿调，避免同为奶黄色系时难以分辨
5. **文档与契约测试同步** — README、AGENTS.md 与素材 README 记录角色表、素材职责和替换方式；新增 `tests/enemy-art.test.js` 守住图片齐备、配置引用、无假护甲和可见文案契约

**影响范围：**
- 模式A、模式B、主菜单和关卡选择页的敌人形象与玩家可见文案；敌我阴影；README、AGENTS.md、素材 README 与本记录
- 不改变敌人血量、伤害、速度、波次、关卡配置、升级、碰撞与存档结构；旧存档继续由原存档层读取
- `assets/source-*`、`assets/source-enemies/` 均为有意保留的原始素材，代码不直接引用

**验证：** `node --test tests/*.test.js` 实跑 **141 项通过 / 0 失败**。本机 Edge 完整回归：
- 主菜单新标题、奶康 hero 与三张模式卡显示正常；写入奶黄 777、模式A 已通关 11 关、模式B 已通关 4 关后真实刷新，余额与进度均保留
- 模式A 第 12 关 8 种形象全部加载、无假护甲节点；图片布局高度差与 `offsetTop` 均为 0，普通敌人与奶康死亡动画分别为 `zombieFall 0.85s / 1.4s`
- 模式B 第 1 关三个战斗屏按真实清场入口推进，镜头依次为 0 / 1280 / 2560；无尽第 1 波正常；`windup` / `hurt` / `dying` 与奶康左右 `flip` 均有真实计算样式证据
- 65 个游戏资源请求无失败，HTTP ≥400 为 0，旧 `assets/zombie.png` 未被请求，控制台 error / warn 均为 0；8 张回归截图已逐张目检
- 探针结束后已清空浏览器 localStorage、关闭 Edge 和本地服务

---

## 2026-10-25 替换奶娃大笑视频为微信原片，并重算模式A 裁切框

**更新类型：** 素材替换（含一处必要的数值调整）

**改动内容：**
1. **`src/assets/baby-laugh.mp4` 换成用户提供的微信原片** — 旧文件 348 KB / 296×460 / 10.2 s，新文件 211 KB / 592×1280 / 3.878 s。新文件是**手机整屏录屏**，画面里带着顶部状态栏、录屏胶囊和底部「停止」按钮，所以不能直接替换了事
2. **`BABY_VIDEO_CROP` 由 `{x:24,y:82,width:252,height:348}` 改为 `{x:48,y:304,width:504,height:696}`** — 模式A 不是直接播 `<video>`，而是 `drawBabyFrame()` 按这个矩形把视频帧画到 176×243 的 canvas 上再抠底（`game.js:1261`），所以换视频必须重算裁切框，否则奶娃会跑偏、还会把录屏 UI 一起画进来。新矩形是量出来的：对整片取 9 帧求人物并集包围盒得 `x[116,534] y[308,974]`（419×667），并避开左边缘那条 1px 黑边（第 0 列 800 行全是暗像素）
3. **新旧素材做过等价性交叉验证** — 旧文件的并集包围盒是 211×333，恰好是新文件 419×667 的 0.5 倍（比例 2.003），说明旧文件就是这段录屏裁掉上下黑边后 0.5 倍缩放的产物。因此新裁切框直接按 2 倍映射旧矩形（x 24→48、y 82→304 含 140px 纵向偏移、252→504、348→696），保持宽高比 0.7241 与画布 176/243=0.7243 一致，**画布尺寸一个字没改**，所以奶娃在棋盘上的视觉大小与位置不变
4. **README 素材来源段同步** — 原文写「视频已裁掉手机界面并转为 H.264 / AAC」，现在改成说明裁切是在播放时由 `BABY_VIDEO_CROP` 完成的

**影响范围：**
- `src/assets/baby-laugh.mp4`（二进制替换，旧版本仍可从 git 历史 `9e32005` 取回）；`src/js/game.js:203` 的 `BABY_VIDEO_CROP`；README 素材来源段
- 只有模式A 用到这个视频（`game.js:1302`），模式B 与强化页不引用，未受影响
- **可观察到的行为差异**：大笑时长从 10.2 秒缩到 3.878 秒，即奶娃表演时间变短、`ended` 更早回收容器；分辨率提高一倍，但输出仍被画到 176×243 画布，屏幕观感不变

**验证：** `node --check src/js/game.js` 通过；`node --test tests/*.test.js` 132 项全绿（视频帧内容不在单测覆盖范围内，故以浏览器实测为准）。浏览器实测：
- 两个视频 `readyState` 都能到 4、无 `error`，即微信原片的编码浏览器可直接解码，不需要转码
- 新文件有音轨（`webkitAudioDecodedByteCount = 103089`），模式A 的原声播放不受影响
- 把新旧两个视频都过一遍生产渲染管线（同样的抠底算法 + 各自裁切框）导出图片对照，构图、留白、抠底边缘一致
- 真实播放路径：`startLevel(1)` → 等僵尸进场 → 点第 0 行 `.baby-button` → `.baby-performance` 出现，canvas 176×243 有 40.1% 不透明暖色像素（奶娃本体），`video.currentTime` 正常推进、`error` 为 null；导出该帧查看确认奶娃完整居中、无状态栏与「停止」按钮、无左边缘黑边
- 表演结束后容器自行回收（`#babyPerformanceLayer` 为空）、`game.state` 仍为 `running`，控制台 error / warn 为 0

---

## 2026-10-25 项目结构调整：全部代码收进 `src/`

**更新类型：** 重构（无功能变更）

**改动内容：**
1. **建立 `src/` 目录树** — 5 个页面移到 `src/`，5 个样式移到 `src/css/`，8 个脚本移到 `src/js/`，`assets/` 整目录移到 `src/assets/`（含 `source-*` 抠图源文件，按约定保留）。全部用 `git mv` 完成，`git status` 里 40 项都是 `R`（重命名），历史未断
2. **素材引用零改动** — 之所以让 `assets/` 跟着进 `src/`，是因为 `game.js` / `action.js` / `upgrade.js` 里有 14 处动态拼的 `assets/${key}.png`（还有 `assets/baby-laugh.mp4`），另有 2 处测试断言按 `assets/${key}.png` 字符串匹配卡片。页面与素材同在 `src/` 下，这些字符串一个字都不用改；若把 assets 留在根目录，这 16 处都要改成 `../assets/` 且极易漏
3. **页面引用加目录前缀** — 17 处 `<link>` / `<script>` 改为 `css/xxx.css` 与 `js/xxx.js`；跨页链接（`index.html`、`game.html`、`action.html?mode=endless` 等）因页面仍在同一目录而不受影响；5 个 CSS 文件内 **没有任何 `url()`**，所以移动 css 不牵动素材
4. **启动器改指新入口** — `启动游戏.bat` 由 `start "" "%~dp0index.html"` 改为 `start "" "%~dp0src/index.html"`
5. **测试层跟进** — `tests/helpers/browser-env.js` 的 `readFile()` 改为在 `src/js` 下解析裸文件名，因此 6 处 `boot({ files: [...] })` 不必逐个改；9 个测试文件里 12 处 `require('../x.js')` 统一改为 `require('../src/js/x.js')`。`action-logic.js` UMD 尾巴里的 `require('./action-data.js')` 是同目录相对路径，随两个文件一起移动仍然成立
6. **文档同步** — AGENTS.md 的文件职责树、模式A/B 入口、常用命令（`node --check src/js/action.js`）、本地服务入口 URL 全部更新，并新增「页面引用必须带 `css/` `js/` 前缀、`assets/` 与页面同级」的约定；README 的启动说明、入口表、项目结构树（顺带把过期的「6 个文件 80 项」修正为「10 个文件 132 项」并补上 4 个新测试文件与 `progress.js`）、开发与测试命令一并更新

**影响范围：**
- 移动：`src/*.html`（5）、`src/css/*`（5）、`src/js/*`（8）、`src/assets/*`（22）；仓库根现在只剩 `启动游戏.bat`、`AGENTS.md`、`CHANGELOG.md`、`README.md`、`src/`、`tests/`、`docs/`
- 修改：5 个 HTML 的资源引用、`启动游戏.bat`、`tests/helpers/browser-env.js`、9 个测试文件的 `require` 路径、`README.md`、`AGENTS.md`
- **未改动任何生产 JS/CSS 的内容**（除路径无关的部分为零）：`src/js/*.js` 与 `src/css/*.css` 的文件内容一字未变
- 用户侧影响：入口从仓库根的 `index.html` 变为 `src/index.html`。若曾在浏览器里收藏过 `file:///D:/奶龙大战僵尸/index.html`，需要重新收藏新地址；`localStorage` 不会因移动丢档 —— 实测 `file://` 页面的 `location.origin` 就是 `file://`（不是按目录切分的 opaque origin），从 `src/upgrade.html` 写入的键在 `src/index.html` 里直接读得到，所以旧存档按新路径照样能读

**验证：** `node --test tests/*.test.js` → 132 项 / 0 失败（移动前后各跑一次，数字一致）；`node --check` 对 `src/js/` 下 8 个脚本全部通过。另在真实浏览器（`file:///D:/奶龙大战僵尸/src/...`）逐页复核：
- `src/index.html` — `css/menu.css` 载入 64 条规则，5 张图全部解码成功，`ProgressStore` 存在，余额横幅由 `menu.js` 填成 500
- `src/game.html` — `css/styles.css` 383 条规则，33 张带 `src` 的图 0 失败，`__nailongTower` 就绪，`startLevel(1)` 后 `state = running`、`custard = 500`、90 个格子渲染
- `src/action.html?mode=level&level=12` — `css/action.css` 99 条规则，12 张图 0 失败，第 12 关配置正确（`screens 6`、`worldWidth 7680`、僵尸王 3180 血），舞台宽 1280，`status = playing`
- `src/action-levels.html` — 45 条规则，渲染 5 张关卡卡片、全新玩家 4 张锁定
- `src/upgrade.html` — 40 条规则，14 张图 0 失败，13 张强化卡片中 9 张显示解锁条件
- 网络面板 17 个资源请求全部 200、无 404；控制台 error / warn 为 0；测试结束后已清空该浏览器的 `localStorage`

---

## 2026-10-25 重写 `tests/integration.test.js`：改用真实入口（Issue #2 测试缺口收尾）

**更新类型：** 测试

**改动内容：**
1. **删除 14 份生产函数副本** — 文件顶部原本抄了 `migrateSaveV1ToV2` / `defaultProgress` / `createMockStorage` / `loadProgressWithMigration` / `levelWaveCount` / `firstClearReward` / `repeatReward` / `checkCharacterUnlocks` / `modeBUnlockedLevel` / `getUpgradeMultiplier` / `computeModeAEffects` / `computeModeBEffects` / `finishModeALevel` / `performUpgrade`，然后对着自己的副本断言；其中存档相关的几份在 `progress.js` 收口后已不存在于生产代码，等于永久绿灯。现在 29 个用例全部经 `tests/helpers/browser-env.js` 载入未修改的生产脚本来驱动：`window.__nailongTower`、`window.__nailong`、`upgradeCharacter`、`unlockedLevel` 与 `ProgressStore.*`
2. **场景改为跨页面串联** — 打关用 `startLevel()` + `finishGame(true/false)` 并断言落盘存档；解锁用真实结算路径（顺带校验 `toast` 文案与 `isUnlocked()`）；强化走商店真实购买路径，价格从卡片 `innerHTML` 里读来而不是写死（含「全阵容升满花 165,100」）；模式B 解锁走 `finishEndless()` / `winLevel()` → 关卡选择页渲染出的卡片 class
3. **按生产实现校正断言**（副本与真实行为不一致的地方一律保留生产行为）：结算写回是 `progress.custard = game.custard + reward`（含 150 保底与局内消费），重玩旧关卡会把 `selectedLevel` 移到该关，`highestCleared` 在迁移时钳到 12，`totalEarned` 已不是 v2 字段，`finishGame` 有 `state !== 'running'` 守卫（重复结算不再二次发钱），越界的波次记录经 `actionLevelsUnlocked` 归到 1
4. **去掉与 `tests/save-paths.test.js` / `tests/progress-store.test.js` 重复的用例** — 五个纯 `modeBUnlockedLevel` 公式用例、以及「模式B 结算不会抹掉钱包」「第 12 关通关不给第十三关」两类场景不再重复添加

**影响范围：** 仅 `tests/integration.test.js`（824 行 → 749 行，33 个用例 → 29 个）；未改动任何生产文件与其他测试文件。测试文件内只剩驱动型辅助（boot / 播种存档 / 读取渲染结果 / 跨 realm 复制值）
- 注意：VM 上下文里造出的对象带的是那个 realm 的原型，跨 realm 的 `deepEqual` 会只因原型不同而失败，故加了 `plain()` 再比较
- 注意：DOM 桩不会因 `innerHTML = ''` 清空 `children`，页面重渲染是追加，取卡片必须取最后一个匹配项

**验证：** `node --check tests/integration.test.js` 通过；`node --test tests/integration.test.js` → 29/29 通过；`node --test tests/*.test.js` 全绿。另在仓库外的临时副本上做过变异测试（仅改副本，未动生产文件）：`firstClearReward` 斜率 15→14、`actionLevelsUnlocked` 除 3→除 4、`UPGRADE_COSTS` 800→900、`healOnKill` ×2→×3、`levelWaveCount` 5→6、结算改回 `progress.custard + reward` 均导致对应用例失败，改回后重新全绿。

---

## 2026-10-25 修复 Issue #2：存档遮蔽、强化空卡片与关卡边界（6 项）

**更新类型：** 修复

**改动内容：**
1. **新增 `progress.js` 统一存档层**（对应 Issue #2 第 1、2、6 项） — 此前 `game.js` / `action.js` / `upgrade.js` / `action-levels.js` / `menu.js` 各自实现一份读写逻辑，字段还不一样。新模块把「读档 → v1 迁移 → 归一化 → 落盘」收成一个入口，并按字段是否存在分层合并：无尽模式只写 `endlessBest` 时不会把 v1 迁移来的 `custard`/`highestCleared`/`unlocked` 覆盖成默认值，塔防页面不再显示 0 奶黄、0 通关、4 个角色
2. **强化页面不再依赖存档存在**（第 2 项） — 删除 `renderUpgradeCards()` 里 `if (!progress) return;` 的提前返回，全新玩家直接进入「强化奶娃」也能看到 13 张卡片与 500 奶黄余额，而不是空白网格
3. **拥有即解锁**（第 6 项） — `isCharacterUnlocked()` 同时接受「存档里已拥有」与「通关等级达标」两个条件，v1 迁移保留下来的角色（如奶龙）在强化页保持可用，不会被重新锁回
4. **模式B 12 关独立战斗配置**（第 4 项） — 新增 `Logic.levelConfig(level)`，按关卡生成屏幕数、每屏批次、怪物成长与世界宽度；`action-data.js` 的 `level.screens` 退化为「基础战斗模板」，Boss 屏改由 `levelConfig` 追加。第 1 关 3 段 / 僵尸王 1200 血，第 12 关 5 段 / 僵尸王 3180 血，怪物血量与伤害按关卡倍率缩放
5. **塔防关卡硬上限 12**（第 5 项） — `startLevel()` 拒绝越界请求并提示「第 12 关就是最终关」；通关第 12 关时 `selectedLevel` 钳制在 12，结算弹窗不再出现「下一关」，改为全通关庆祝文案
6. **Boss 作为最后一名敌人时正常结算**（旧缺陷回归 P1） — `updateLevelFlow()` 的清场推进只作用于 `levelPhase === 'combat'`，避免 Boss 屏在 Boss 尚存活时被切成 `advance` 而绕过胜利判定
7. **补齐真实入口测试**（Issue #2 的测试覆盖缺口） — 新增 `tests/helpers/browser-env.js`（在不修改源码的前提下把生产脚本载入 Node VM，含 DOM/localStorage 桩），配套 `progress-store`、`save-paths`、`action-level-flow`、`boss-settlement` 四个新测试文件，全部调用页面真实入口而非复制逻辑；`game.js`/`action.js` 的调试句柄相应扩充导出面
8. **同步失效文案与文档** — 关卡结构调整后，`index.html` 的"击退五波僵尸""三段关卡"与 `game.html` 的"每关五波…每 5 关迎战僵尸王"都已与实现不符，改为"守住 12 关庭院""逐段清怪决战僵尸王""每关 5–10 波…第 12 关迎战僵尸王"；README 的模式B 闯关段补上逐关成长公式；AGENTS.md 明确 `progress.js` 是唯一存档入口，并新增"测试不许复制被测函数"的流程约定与两条已知坑（Boss 屏下标、清场推进只作用于 combat 阶段）
9. **改造 5 份复制逻辑的旧测试** — `tests/save-migration.test.js`、`unlock-logic.test.js`、`level-config.test.js`、`upgrade-effects.test.js`、`integration.test.js` 原先各自抄一份被测函数再对副本断言（`progress.js` 收口后，抄存档的那几份等于永久绿灯）。现全部改为经 `browser-env.js` 驱动生产入口，用例总数从 80 增至 132；`integration.test.js` 的重写细节见本文顶部那条独立记录

**影响范围：**
- 新增 `progress.js`；`index.html`、`game.html`、`action.html`、`action-levels.html`、`upgrade.html` 均在其页面脚本之前加载该文件
- `game.js`：删除 `defaultProgress` / `migrateSaveV1ToV2` / `loadProgress`，改由 `ProgressStore` 提供；新增关卡上限与最终关结算
- `action.js`：`levelFlow` 进入 state，敌人/Boss 按关卡缩放，`winLevel` / `finishEndless` 改走 `ProgressStore.update`，删除废弃的 `nailong.action.endlessBest` 独立键
- `action-logic.js` / `action-data.js`：新增 `levelConfig` 与 `level.progression` / `level.maxLevel`，删除死配置 `storageKeys`
- `upgrade.js`、`action-levels.js`、`menu.js`：改为调用 `ProgressStore`
- 测试：新增 4 个文件共 26 个用例；另把 5 份复制被测函数的旧文件改为驱动生产入口，套件规模 80 → 132 项

**验证：** `node --test tests/*.test.js` 全部通过（132 项 / 0 失败），8 个 JS 文件 `node --check` 无语法错误。另在真实浏览器（file:// 打开各页面）逐项复核 Issue #2：先玩无尽再进塔防仍读到 350 奶黄 / 5 关 / 6 个角色且 v1 键被正常退役；全新玩家进入强化页得到 13 张卡片与 500 余额；第 12 关实测 6 段（5 段战斗 + 僵尸王）、`worldWidth 7680`、僵尸王 3180 血、小怪 126 血 / 12.4 伤害 / 75.6 速度（对第 1 关的 60 / 8 / 62），舞台标签为「第 1 / 5 段」；清空第 12 关最后一名敌人（僵尸王）后 `status = won`、`levelPhase = cleared` 并弹出「闯关成功 第 12 关通过」，存档写入 `actionHighestCleared: 12`；通关第 12 关后 `selectedLevel` 停在 12、结算无「下一关」按钮、`startLevel(13)` 被提示拒绝；v1 迁移来的奶龙在强化页可升级而小马显示「通关第 9 关解锁」；关卡选择页在 `endlessBest.wave = 9` 时放出 4 关、第 5 关锁定。全过程控制台无 error / warn。

---

## 2026-10-25 新增 AGENTS.md、重写 README、清理失效文档

**更新类型：** 文档

**改动内容：**
1. **新增 `AGENTS.md`** — 为 AI 编码代理沉淀项目约定：模式A/模式B 术语、文件职责、测试与语法检查命令、纯逻辑与 DOM 分离、脚底坐标几何约定、奶黄双概念与存档生命周期、必须写 CHANGELOG 的流程，以及中文路径、舞台缩放、`fire.halfAngleDeg` 死配置等已知坑
2. **重写 `README.md`** — 旧版仍停留在"无限关卡 + 奶币解锁 + v1 存档键 + 6 项测试"，与重构后的实现严重不符；按现状改写为 12 关塔防、12 关格斗、全局奶黄经济、奶娃强化系统、解锁公式与完整项目结构树
3. **删除 7 份失效文档** — `OPTIMIZATION_PLAN.md`、`ROUND2~5_OPTIMIZATION_PLAN.md`（第 1~5 轮历史计划，已被本 CHANGELOG 与 `docs/superpowers/` 取代）、`docs/superpowers/` 下 2026-10-24 的 spec 与 plan（对应功能已完成上线）

**影响范围：**
- 新增 AGENTS.md；README.md 全文重写
- 删除 5 份根目录优化计划文档与 2 份 2026-10-24 设计文档
- 保留 `.superpowers/` 本地暂存与 `assets/source-*` 原始素材（用户确认不删）

**验证：** 无代码改动；`node --test tests/*.test.js` 仍为 80/80 通过。

---

## 2026-10-25 修复模式B攻速选项与空中命中判定

**更新类型：** 修复

**改动内容：**
1. **删除攻速肉鸽强化** — 移除"疾风连击"（普攻攻速 +12%）升级项；同时清掉从未被读取的 `attackSpeedMul` 属性，避免留下无效数值
2. **空中命中判定改为立体判定** — 此前僵尸普攻、僵尸王冲撞、音波吐息只比较水平距离，导致玩家跳起后仍被地面攻击命中
3. **音波吐息改用矩形碰撞** — 命中框与 `.fire-breath` 的 92px 视觉高度对齐，并跟随玩家实际高度上下移动

**影响范围：**
- action-data.js：删除 `swift` 升级项与 `baseStats.attackSpeedMul`
- action-logic.js：新增 `verticalOverlap(aFootY, aHeight, bFootY, bHeight)`（脚底坐标约定：身体占据 `[footY - height, footY]`）；`MULTIPLIER_KEYS` 去掉 `attackSpeedMul`
- action.js：新增 `PLAYER_BODY_HEIGHT` / `ENEMY_BODY_HEIGHT` / `FIRE_*` 常量；僵尸普攻（`updateEnemy`）与僵尸王冲撞（`updateBoss`）在水平距离之外增加纵向重叠检查；`resolveFireBreath` 重写为 AABB 碰撞
- tests/action-logic.test.js：新增 3 个用例（升级池无攻速项、跳跃最高点可躲过僵尸普攻、空中僵尸王打不到地面玩家）

**验证：** `node --test tests/*.test.js` 80/80 通过；浏览器实测原地站立掉血、连续跳跃 4 秒零伤害。

---

## 2026-10-25 修复奶黄经济系统与主菜单导航

**更新类型：** 修复

**改动内容：**
1. **奶黄作为全局资源入场** — 模式A开局使用 `progress.custard` 作为初始奶黄（最低保底150），不再硬编码150
2. **奶黄余额持久化** — 通关/失败后剩余奶黄自动写回 `progress.custard`，中途退出同样保留
3. **模式A关卡选择页添加"返回主菜单"按钮** — 在 homeScreen 头部新增跳转 index.html 的链接
4. **结算文案更新** — 结果弹窗和提示文字反映新的奶黄经济模型

**影响范围：**
- game.js：`resetGame()` 使用 `Math.max(150, progress.custard)` 开局；`finishGame()` 保存剩余奶黄；`leaveToHome()` 中途退出时保存
- game.html：homeScreen header 新增 `.home-actions` 容器和"返回主菜单"链接；更新 home-tips 文案
- styles.css：新增 `.home-actions` 和 `.back-to-menu` 样式

---

## 2026-10-25 修复主菜单、返回按钮与奶黄持久化

**更新类型：** 修复

**改动内容：**
1. **主菜单强化奶娃按钮放大** — 将 footer 小链接改为与模式卡同等大小的第三张卡片
2. **模式A返回主菜单按钮可见性** — 修复 CSS 规则 `body.home-open #app { visibility: hidden }` 导致 header 也被隐藏的问题，改为只隐藏 `.game-layout`
3. **奶黄持久化修复** — 局内收集的奶黄（`game.collected`）现在会正确转入全局货币（`progress.custard`），无论通关还是中途返回主菜单
4. **主菜单奶黄余额显示** — 在模式卡片下方新增奶黄余额横幅

**影响范围：**
- index.html：新增第三张模式卡片（强化奶娃），新增奶黄余额横幅，移除 footer 小链接
- menu.css：mode-grid 改为 3 列，新增 `.mode-card.upgrade` 和 `.custard-banner` 样式
- styles.css：修改 `body.home-open` 规则，仅隐藏游戏区域而非整个 #app
- game.js：`finishGame()` 和 `leaveToHome()` 现在将 `game.collected` 转入 `progress.custard`

---

## 2026-10-25 大型重构：经济系统、关卡扩展、强化系统

**更新类型：** 大型重构

**改动内容：**

### Phase 1: 核心系统
1. **存档系统升级 v2** (`f67f68f`)
   - 奶黄成为唯一全局持久货币，移除奶币
   - 存档键名升级为 `nailong-vs-zombies-progress-v2`
   - 支持 v1→v2 自动迁移（奶币 1:1 转换为奶黄）
   - 新增 upgrades 字段存储强化等级

2. **模式A扩展到12关** (`39419b6`)
   - 关卡从5关扩展到12关，难度递增
   - 波数配置：1-3关5波，4-6关6波，7-9关7波，10-11关8波，12关10波
   - Boss仅出现在第12关
   - 首通奖励 50-215 奶黄，重复通关 30%

3. **模式B关卡选择界面** (`ae7c013`)
   - 新增 action-levels.html 关卡选择页面
   - 12关显示，类似模式A的关卡轨道
   - 解锁逻辑：无尽模式每3波解锁一关

4. **解锁逻辑重构** (`6da7bb4`)
   - 角色解锁改为通关模式A关卡解锁
   - 移除奶币解锁机制
   - 通关第2-10关逐步解锁9个角色

### Phase 2: 角色替换
5. **奶娃角色替换** (`cf45e63`)
   - 模式B主角从奶龙替换为奶娃
   - 喷火攻击改为音波攻击
   - 更新所有UI文本和图标

### Phase 3: 强化系统
6. **强化系统界面** (`84cadcf`)
   - 新增 upgrade.html 强化界面
   - 13个强化方向（对应13个角色）
   - 每个方向最多7级，消耗递增（100→6400）
   - 主菜单新增"强化奶娃"入口

7. **强化效果实现** (`5eb4c60` + `30b5700`)
   - 模式A：奶娃使用次数、伤害、回血、盾牌、冷却
   - 模式B：自动回复、攻击力、杀敌回血、盾牌、技能冷却
   - 强化效果跨模式持久化生效

### Phase 4: 测试验证
8. **完整测试与平衡性调整** (`c96a3f3`)
   - 新增集成测试覆盖全部8个任务
   - 175个测试全部通过（6个测试套件）
   - 所有JS文件语法验证通过

**测试覆盖：**
- tests/save-migration.test.js: 13 tests
- tests/level-config.test.js: 23 tests
- tests/unlock-logic.test.js: 37 tests
- tests/upgrade-effects.test.js: 63 tests
- tests/integration.test.js: 33 tests
- tests/action-logic.test.js: 6 tests

**影响范围：**
- 存档系统：v1→v2 迁移，奶黄持久化
- 模式A：12关，通关解锁角色，奶娃多次数使用
- 模式B：12关选择界面，奶娃主角，音波攻击
- 强化系统：13方向×7级，跨模式生效
- 主菜单：新增强化入口，显示奶黄余额

**文件清单：**
- 修改：game.js, action.js, action-data.js, action.html, index.html, menu.js, menu.css, styles.css, game.html
- 新增：action-levels.html, action-levels.css, action-levels.js, upgrade.html, upgrade.css, upgrade.js, tests/integration.test.js

---

## 2026-10-24 修复模式B闯关 Boss 战后不结束

**更新类型：** 修复

**改动内容：**
- 修复模式B闯关模式击败僵尸王后不触发胜利结算的问题
- 增强胜利检测逻辑，同时检查 `boss.dead` 和 `boss.hp <= 0 && boss.dying <= 0`

**影响范围：**
- action.js：胜利检测逻辑（第 1098-1104 行）

---

## 2026-10-24 修复返回主菜单按钮

**更新类型：** 修复

**改动内容：**
- 修复模式A（塔防）返回主菜单按钮无效的问题
- `leaveToHome()` 函数现在会正确跳转到 index.html

**影响范围：**
- game.js：`leaveToHome()` 函数添加 `window.location.href = 'index.html'` 跳转

---

## 2026-10-24 合并 feature-round5-progression + 主菜单与模式B

**更新类型：** 功能合并

**改动内容：**
1. 合并 feature-round5-progression 分支（无限关卡、奶币经济、角色解锁、拖拽种植）
2. 新增主菜单系统（index.html、menu.css、menu.js）
3. 新增模式B横版格斗（action.html、action.css、action.js、action-data.js、action-logic.js）
4. 页面结构调整：原 index.html → game.html（模式A塔防页面）
5. 新增单元测试（tests/action-logic.test.js）
6. 新增设计文档（docs/superpowers/）

**影响范围：**
- 主菜单：新增入口页面，可选择模式A或模式B
- 模式A（game.html）：集成第五轮优化内容（无限关卡、奶币、解锁）
- 模式B（action.html）：全新横版格斗玩法（闯关+无尽）
- README：更新项目结构与验证结果

**文件清单：**
- 修改：README.md、index.html、styles.css
- 新增：game.html、action.html、action.css、action.js、action-data.js、action-logic.js、menu.css、menu.js、tests/action-logic.test.js
