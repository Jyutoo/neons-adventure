# 模式 B 奶娃动作关键帧

`poses/` 下是「亲自上阵」主角奶娃的固定画布关键帧，全部由 `tools/prep-baby-poses.py` 从
`src/assets/source-baby-poses/` 的动作参考图与跑步循环图生成，可重复运行：

```bash
python tools/prep-baby-poses.py
```

## 文件

| 文件 | 来源 | 用途 |
| --- | --- | --- |
| `poses/idle.png` | `source-baby-poses/idle.jpg`（3/4 正面战斗站姿） | 待机浮动、战斗待机、蓄力/收招过渡、受击、音波、倒地 |
| `poses/run.png` | `source-baby-poses/run.jpg`（三视图侧视跑步） | 冲刺残影、跳跃/下落与素材缺失回退帧 |
| `poses/runA.png`–`runD.png` | A/B/D 取自 `run-cycle.png` 四格图，C 取自 `run-alt.png`（以 A 帧为基准编辑的对侧跨步，加工时做脚部比例校正） | 跑步循环四相：A 跨步（前膝抬起/后腿后蹬）→ B 通过收腿 → C 对侧跨步（前腿伸直落地/后腿屈膝后踢）→ D 对侧通过；按实际位移相位循环，左右腿交替 |
| `poses/punch.png` | `source-baby-poses/punch.jpg`（三视图侧视出拳） | 普攻第 1/3 段冲拳（近侧手臂前伸）、空中跳劈 |
| `poses/punchB.png` | `source-baby-poses/punch-alt.png`（以 `punch.png` 为基准编辑的另一只手冲拳） | 普攻第 2 段冲拳（远侧手臂前伸、原出拳手收回到身侧），与 `punch.png` 左右手交替 |
| `poses/kick.png` | `source-baby-poses/kick.jpg`（上半幅高踢腿） | 重击（K）命中帧 |

## 画布约定

- 导出尺寸 **352×304**（2x），游戏内按 **176×152 CSS px** 显示，角色高 128 CSS px。
- 所有帧朝向一致：**角色面朝画面右侧**，向左时由 `.player.flip` 整体 `scaleX(-1)` 镜像。
- 脚底基准点固定在画布 **(176, 288)**（CSS `(88, 144)`，距画布底 8 CSS px），
  髋部中线对齐 x=176；游戏里 `.player` 的脚底锚点 `(p.x, p.y)` 与基准点重合，因此切换帧时不会左右漂移或跳脚。
- 背景透明（RGBA），已去除白底、腿间空洞、脚底棚拍阴影与白边。
- 跑步循环使用四相序列帧 `runA–runD.png`（A/B/D 来自 `run-cycle.png` 2×2 图，C 来自以 A 帧为基准编辑的 `run-alt.png` 对侧跨步；同一角色模型、同一深棕脚型，帧高统一 255–256px），按实际位移驱动的相位等分取帧，形成左右腿交替；**不使用下半身镜像**（镜像会让脚尖朝向与上半身相反、髋部出现接缝，曾做原型并弃用）；`run.png` 仅保留给冲刺残影、跳跃/下落与素材回退。
- `runC` 在 `prep-baby-poses.py` 的 `harmonize_run_c_feet` 中做脚部比例校正：以前脚左下触地点为轴把前脚长度收到 88%、厚度增到 105%，以后脚右上脚踝为轴把后脚等比放大 7%。校正前暗棕脚掌包围盒后脚 52×50 / 前脚 71×34（前/后长比 1.37）；校正后约后脚 55×53 / 前脚 62×35（比值 1.13），与 `runA`（后脚 49×55 / 前脚 54×58）和 `punch`（50×45 / 49×37）一致。曾使用的旧版 `run-alt.png`（另一模型、脚色偏浅带爪、前脚 106×65 而另一脚仅 71×30）与未能换手的旧版 `punch-alt.png` 已废弃覆盖。
- 跑动时 `.rig-lean` 绕髋部前倾（`--hip-rot`），`.rig-body-wrap` 做触地挤压/腾空伸展（`--body-sx/sy`），`.player-rig` 做触地/腾空起伏（`--rig-y`，不再叠加横向 `--rig-x`），独立 `.player-shadow` 随起伏缩放变淡，跨过触地相位时生成 `run-dust` 尘土。
- 普攻三连左右手交替：第 1/3 段用 `punch.png`（近侧手臂前伸），第 2 段用 `punchB.png`（另一只手前伸、原出拳手收回到身侧可见拳头），由 `action-pose.js` 按 `comboIndex % 2` 选帧；两帧站姿与双脚一致（暗棕脚掌 49×37 / 50×46），减动效下同样切帧但无前冲位移。
- 原始参考图保存在 `src/assets/source-baby-poses/`，仅作加工来源，不直接被页面引用；
  `assets/baby.png`、`assets/baby-glance.png` 保持原样（模式 A、首页、强化页、HUD 头像仍使用 `baby-glance.png`）。

## 重新取材

需要换动作或补帧时，把新参考图放进 `src/assets/source-baby-poses/`，在 `tools/prep-baby-poses.py`
的 `SPECS` 或 `RUN_FRAMES` 中登记取景框与背景阈值后重新生成；若改了画布尺寸或基准点，需同步 `action-pose.js` 的
`frameCanvas`、`action.css` 中 `.player-sprite` 的尺寸与偏移，以及相关测试。
