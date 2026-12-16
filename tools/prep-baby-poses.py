#!/usr/bin/env python3
"""从四张动作参考图生成模式 B 奶娃关键帧（固定画布 352×304，脚底基准点 (176, 288)）。

来源（src/assets/source-baby-poses/）：
- idle.jpg  3/4 正面战斗站姿（手机截图取景框）
- punch.jpg 三视图设定稿的侧视出拳（中格）
- run.jpg   三视图设定稿的侧视跑步（中格）
- kick.jpg  手机截图上半幅的高踢腿
- run-cycle.png 侧视跑步循环 2×2 图（A/B/D 格）
- run-alt.png 对侧跨步（以 run-cycle.png 左上格为基准图编辑生成：同一模型、同一比例、
  同一深棕脚型；前腿伸直落地、后腿屈膝后踢，C 帧）
- punch-alt.png 另一只手冲拳（以 punch.png 为基准图编辑生成：另一只手前伸、
  原出拳手收回到身侧，punchB 帧）

流程：饱和度 + 连通域分离背景 → 清理腿间白底与脚底棚拍阴影 → 边缘去白边 →
按身高等比缩放到 256px（导出 2x，游戏内 128px）→ 放到统一透明画布：
脚底贴 y=288、髋部中线贴 x=176。runC 额外做一次脚部比例校正（见
harmonize_run_c_feet：前脚略收短、后脚略放大，使两脚大小与透视关系统一）。

说明：跑步循环使用 runA–runD 四相序列帧（A 跨步 → B 通过 → C 对侧跨步 → D 对侧通过），
全部来自同一角色模型，不做下半身镜像（镜像会让脚尖朝向与上半身相反）；run.png 仅作
冲刺、跳跃/下落与素材缺失回退帧。普攻三连使用 punch/punchB 两帧左右手交替。

输出：src/assets/baby/poses/{idle,punch,punchB,run,kick,runA,runB,runC,runD}.png
运行：python tools/prep-baby-poses.py
"""

from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "src" / "assets" / "source-baby-poses"
OUT = ROOT / "src" / "assets" / "baby" / "poses"

CANVAS_W, CANVAS_H = 352, 304  # 2x 导出：CSS 176×152
GROUND_Y = 288  # 脚底基准线（CSS 144）
ANCHOR_X = 176  # 髋部中线（CSS 88）
TARGET_H = 256  # 游戏内角色高 128 CSS px

# crop=(left, top, right, bottom) 为取景框；sat 为背景饱和度上限；shadow_zone 为脚底清理带宽（占身高比例）
SPECS = {
    "idle": {"crop": (0, 450, 1080, 1808), "sat": 0.16, "shadow_zone": 0.075},
    "punch": {"crop": (530, 130, 1020, 1130), "sat": 0.12, "shadow_zone": 0.075},
    "punchB": {"source": "punch-alt.png", "crop": (0, 0, 512, 512), "sat": 0.12, "shadow_zone": 0.03},
    "run": {"crop": (530, 130, 1020, 1130), "sat": 0.12, "shadow_zone": 0.075},
    "kick": {"crop": (0, 440, 1042, 1085), "sat": 0.14, "shadow_zone": 0.065},
}

# 跑步四相序列：A/B/D 取自 run-cycle.png 2×2 图（角色均面朝右），C 为对侧跨步补画
RUN_SHEET = SOURCE / "run-cycle.png"
RUN_FRAMES = {
    "runA": {"source": "run-cycle.png", "crop": (0, 0, 512, 512), "sat": 0.12, "shadow_zone": 0.02},
    "runB": {"source": "run-cycle.png", "crop": (512, 0, 1024, 512), "sat": 0.12, "shadow_zone": 0.02},
    "runC": {"source": "run-alt.png", "crop": (0, 0, 512, 512), "sat": 0.12, "shadow_zone": 0.03},
    "runD": {"source": "run-cycle.png", "crop": (512, 512, 1024, 1024), "sat": 0.12, "shadow_zone": 0.02},
}


def extract(path: Path, crop, sat_thr: float, shadow_zone: float, gap_zone: float = 0.40, min_gap_area: int = 40):
    """抠出最大角色连通域，返回 (RGBA 裁剪图, 髋部中线 x, 原始尺寸)。"""
    im = Image.open(path).convert("RGB").crop(crop)
    rgb = np.asarray(im).astype(np.float32)
    mx = rgb.max(2) / 255.0
    mn = rgb.min(2) / 255.0
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0.0)

    # 1) 背景候选项：低饱和（白墙/灰地/米色棚拍阴影）；从四边洪泛得到外部背景
    bg_like = sat < sat_thr
    labels, count = ndi.label(bg_like)
    border = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    border = border[border != 0]
    border_set = set(border.tolist())
    fg = ~np.isin(labels, border)

    # 2) 主体：最大前景连通域，并填掉眼睛等内部空洞
    body_labels, body_count = ndi.label(fg)
    sizes = ndi.sum(fg, body_labels, range(1, body_count + 1))
    main = body_labels == (int(np.argmax(sizes)) + 1)
    main = ndi.binary_fill_holes(main)

    ys, xs = np.where(main)
    y0, y1 = int(ys.min()), int(ys.max())
    height = y1 - y0 + 1
    width = int(xs.max()) + 1 - int(xs.min())

    # 3) 下半身被四肢围住的背景空洞（腿间白底等）不是眼睛，按面积与位置剔除
    gaps = np.zeros_like(main)
    for comp_id in range(1, count + 1):
        if comp_id in border_set:
            continue
        comp = labels == comp_id
        area = int(comp.sum())
        cy = ndi.center_of_mass(comp)[0]
        if area >= min_gap_area and (cy - y0) / height > gap_zone:
            gaps |= comp
    main &= ~gaps

    # 4) 脚底中性色阴影/棚拍反光（棕色脚掌饱和度更高，不受影响）
    zone = np.zeros_like(main)
    zone[int(y1 - height * shadow_zone): y1 + 1] = True
    main &= ~(zone & (sat < 0.28))

    # 5) 丢弃零星噪点，保留主体
    comp_labels, comp_count = ndi.label(main)
    comp_sizes = ndi.sum(main, comp_labels, range(1, comp_count + 1))
    keep = [i + 1 for i, size in enumerate(comp_sizes) if size >= 80]
    main = np.isin(comp_labels, keep)

    # 6) 边缘柔化，并用内部像素颜色替换白边/亮边
    alpha = ndi.gaussian_filter(main.astype(np.float32), 0.8)
    alpha = np.clip((alpha - 0.12) / 0.78, 0.0, 1.0)
    inner = ndi.binary_erosion(main, iterations=2)
    _, indices = ndi.distance_transform_edt(~inner, return_indices=True)
    nearest = rgb[indices[0], indices[1]]
    edge = (alpha > 0) & ~inner
    halo = edge & (sat < 0.50) & (mx > 0.62)
    replace = edge & (((rgb.mean(2) - nearest.mean(2)) > 14) | halo)
    out_rgb = rgb.copy()
    out_rgb[replace] = nearest[replace]

    rgba = np.dstack([
        np.clip(out_rgb, 0, 255).astype(np.uint8),
        (alpha * 255).astype(np.uint8),
    ])

    # 7) 裁到 alpha 包围盒
    ys, xs = np.where(alpha > 0.04)
    x0, x1, ty, by = int(xs.min()), int(xs.max()) + 1, int(ys.min()), int(ys.max()) + 1
    cut = rgba[ty:by, x0:x1]

    # 8) 髋部中线：身高 56%–74% 区段轮廓的水平中点，作为对齐 p.x 的锚点
    solid = cut[:, :, 3] > 40
    h = solid.shape[0]
    band = solid[int(h * 0.56): int(h * 0.74)]
    cols = np.where(band.any(axis=0))[0]
    anchor = (float(cols.min()) + float(cols.max())) / 2.0
    return Image.fromarray(cut, "RGBA"), anchor, (width, height)


def resize_rgba(img: Image.Image, size) -> Image.Image:
    """预乘 alpha 的 LANCZOS 缩放，避免边缘出现背景色/白边。"""
    arr = np.asarray(img).astype(np.float32)
    alpha = arr[:, :, 3:4] / 255.0
    premul = np.dstack([arr[:, :, :3] * alpha, arr[:, :, 3]])
    channels = []
    for i in range(4):
        ch = Image.fromarray(np.clip(premul[:, :, i], 0, 255).astype(np.uint8), "L")
        channels.append(np.asarray(ch.resize(size, Image.LANCZOS)).astype(np.float32))
    out_a = channels[3]
    out_rgb = np.zeros((size[1], size[0], 3), np.float32)
    mask = out_a > 0.5
    for i in range(3):
        out_rgb[:, :, i] = np.where(mask, channels[i] * 255.0 / np.maximum(out_a, 1e-6), 0)
    out = np.dstack([np.clip(out_rgb, 0, 255), np.clip(out_a, 0, 255)]).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def place_on_canvas(img: Image.Image, anchor_x: float) -> Image.Image:
    scale = TARGET_H / img.height
    new_w = int(round(img.width * scale))
    resized = resize_rgba(img, (new_w, TARGET_H))
    left = int(round(ANCHOR_X - anchor_x * scale))
    top = GROUND_Y - TARGET_H
    canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    canvas.alpha_composite(resized, (left, top))
    return canvas


def _foot_components(a):
    """定位脚掌（暗棕色）连通域，按 x 从左到右排序：后脚、前脚。"""
    al = a[:, :, 3] > 0.3
    ys, _ = np.where(al)
    y0, y1 = int(ys.min()), int(ys.max())
    height = y1 - y0 + 1
    rgb = a[:, :, :3]
    r, g, b = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    lum = 0.30 * r + 0.59 * g + 0.11 * b
    mask = al & (lum < 0.50) & ((r - b) > 0.12) & (r >= g - 0.02)
    mask[: y0 + int(height * 0.70)] = False
    mask = ndi.binary_opening(mask, iterations=1)
    labels, count = ndi.label(mask)
    comps = []
    for comp_id in range(1, count + 1):
        comp = labels == comp_id
        if int(comp.sum()) < 150:
            continue
        comps.append((int(np.where(comp)[1].min()), comp))
    comps.sort(key=lambda item: item[0])
    if len(comps) != 2:
        raise RuntimeError(f"runC 期望检测到 2 只脚掌，实际 {len(comps)} 个")
    return comps[0][1], comps[1][1]


def _scale_masked(a, mask, anchor, sx, sy, feather=0.9, gain=1.2):
    """以 anchor 为不动点缩放 mask 区域（预乘 alpha 双线性采样，避免边缘发黑/白边）。"""
    ax, ay = anchor
    matrix = np.array([[1.0 / sy, 0.0], [0.0, 1.0 / sx]])
    offset = np.array([ay - ay / sy, ax - ax / sx])
    alpha = a[:, :, 3:4]
    soft = ndi.gaussian_filter(mask.astype(np.float32), feather)
    soft = np.clip(soft * gain, 0.0, 1.0)[:, :, None] * (alpha > 0.02)
    premul = np.dstack([a[:, :, :3] * alpha * soft, alpha * soft])
    warped = np.zeros_like(premul)
    for ch in range(4):
        warped[:, :, ch] = ndi.affine_transform(
            premul[:, :, ch], matrix, offset=offset, order=1, mode="constant", cval=0.0
        )
    out_alpha = alpha * (1 - soft) + warped[:, :, 3:4]
    out_premul = a[:, :, :3] * alpha * (1 - soft) + warped[:, :, :3]
    out_rgb = np.where(out_alpha > 1e-5, out_premul / np.maximum(out_alpha, 1e-5), 0.0)
    return np.dstack([out_rgb, out_alpha])


def harmonize_run_c_feet(canvas: Image.Image) -> Image.Image:
    """统一 runC 两脚比例与透视：前脚（右侧着地）略收短、后脚（左侧抬起）略放大。

    校正前暗棕脚掌包围盒：后脚 52×50、前脚 71×34（前/后长比 1.37）；校正后约
    后脚 55×53、前脚 62×35（比值 1.13），与 runA 的 49×55 / 54×58（自然前大后小）
    以及 punch 双脚 50×45 / 49×37 处于同一范围，避免某帧脚明显变胖、帧间跳变。
    """
    a = np.asarray(canvas.convert("RGBA")).astype(np.float32) / 255.0
    al = a[:, :, 3] > 0.05
    rear, front = _foot_components(a)
    ry, rx = np.where(rear)
    fy, fx = np.where(front)
    # 掩码扩到轮廓边缘（含较亮的脚尖/脚踝过渡），避免缩放后残留旧脚尖重影
    rear_mask = ndi.binary_dilation(rear, iterations=3) & al
    front_mask = ndi.binary_dilation(front, iterations=3) & al
    rear_mask[: int(ry.min()) - 3] = False
    front_mask[: int(fy.min()) - 3] = False
    # 后脚：以右上脚踝为不动点等比放大 7%
    a = _scale_masked(a, rear_mask, (float(rx.max()) - 1, float(ry.min()) + 1), 1.07, 1.07)
    # 前脚：以左下脚跟/触地点为不动点，纵向收短到 88%、厚度增到 105%
    a = _scale_masked(a, front_mask, (float(fx.min()) - 2, float(fy.max())), 0.88, 1.05)
    return Image.fromarray((np.clip(a, 0.0, 1.0) * 255 + 0.5).astype(np.uint8), "RGBA")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, spec in SPECS.items():
        src_path = SOURCE / spec.get("source", f"{name}.jpg")
        cut, anchor, src_size = extract(src_path, spec["crop"], spec["sat"], spec["shadow_zone"])
        print(f"{name}: source bbox {src_size[0]}×{src_size[1]}, anchor x={anchor:.1f}")
        canvas = place_on_canvas(cut, anchor)
        path = OUT / f"{name}.png"
        canvas.save(path, optimize=True)
        print(f"wrote {path.relative_to(ROOT)} ({path.stat().st_size // 1024} KB)")
    # 跑步循环：A/B/D 来自 run-cycle.png，C 来自 run-alt.png（以 A 帧为基准编辑的对侧跨步）；旧单帧 run.png 保留作冲刺/空中回退
    for name, spec in RUN_FRAMES.items():
        cut, anchor, src_size = extract(SOURCE / spec["source"], spec["crop"], spec["sat"], spec["shadow_zone"])
        print(f"{name}: source bbox {src_size[0]}×{src_size[1]}, anchor x={anchor:.1f}")
        canvas = place_on_canvas(cut, anchor)
        if name == "runC":
            canvas = harmonize_run_c_feet(canvas)
        path = OUT / f"{name}.png"
        canvas.save(path, optimize=True)
        print(f"wrote {path.relative_to(ROOT)} ({path.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
