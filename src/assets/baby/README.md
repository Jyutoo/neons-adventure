# 奶娃战斗骨架素材（模式 B）

正面立绘拆成的两件式剪纸骨架，供 `src/js/action.js` 的 `.player-rig` 使用。
模式 A 的庭院守护、首页、强化页与 HUD 头像仍使用 `src/assets/baby-glance.png`，
这里不替换、不改写那张图。

| 文件 | 来源 | 尺寸 | 说明 |
| --- | --- | --- | --- |
| `body.png` | `src/assets/baby.png` 去掉右臂连通块后保留最大身体连通块 | 218×360 | 正面全身，已清掉边缘杂像素；脚底仍贴画布下边缘（alpha 底边 y=356，与源图一致） |
| `arm.png` | `src/assets/baby.png` 右侧手臂（含拳头）最大连通块 | 39×151 | 叠在 `body.png` 上方，绕肩部轴心旋转 / 前伸出拳；静止时按原位叠回与源图一致 |

## 锚点与坐标

两张图都保留源图画布坐标：

- 舞台展示框：`.player` 104×132，脚底锚点 = 画布底边中心；`body.png` 以高度 132px 等比显示（宽约 79.93px，水平居中，左边距约 12.03px）。
- `arm.png` 在 104×132 框内的 CSS 定位（约）：`left: 74.37px; top: 33px; width: 14.3px; height: 55.37px`。
- 肩部轴心（旋转原点）：源图坐标 `(177, 107)`，即 `arm.png` 左上角起 `(7px, 17px)`，CSS 约 `transform-origin: 2.57px 6.23px`（约 18% 11%）；取上臂截面中心，旋转时臂根留在躯干边缘内。
- 所有位移/旋转由 `src/js/action-pose.js` 写入 CSS 变量（`--arm-rot`、`--arm-x`、`--body-rot` 等），只影响视觉层，不参与坐标与命中判定。

## 重新生成

```bash
# 在仓库根目录执行，只依赖 Pillow
python tools/prep-baby-rig.py
```

加工脚本会重新从 `src/assets/baby.png` 裁手臂、扣手臂并清理身体杂像素；若要换造型，
保持正面透明底、脚底贴边，并同步核对上面的轴心与 CSS 定位。
