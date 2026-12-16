#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""开发期素材加工：把正面立绘拆成模式 B 奶娃骨架（body + 可挥动的手臂）。

不进游戏运行时。只依赖 Pillow。
用法：python tools/prep-baby-rig.py

- 源图 src/assets/baby.png（正面全身、透明底、脚底贴画布下边缘，218×360）。
- arm.png：从源图右侧裁出手臂与拳头（含肩到拳的完整长度），只保留最大
  透明连通块，裁到包围盒并留 1px 透明边。
- body.png：从源图里扣掉手臂像素，再只保留最大的身体连通块（清掉原图边缘
  零散的杂像素），得到无右臂的躯干。静止时把 arm.png 按原位叠回 body.png
  与源图一致；出拳时旋转/前伸 arm.png，不会出现“两只右臂”。
- 原始素材 baby-glance.png 继续供模式 A / 首页 / 强化页使用，不在这里改写。
- 锚点：两张图都保留源图画布坐标。arm 的肩部轴心在 body.png 的 (177, 107)，
  由下方 ARM_SHOULDER 记录，并写入 src/assets/baby/README.md。
"""
from collections import deque
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src" / "assets"
OUT = SRC / "baby"

# 源图 218x360：右侧手臂（含拳头）的裁切框与裁剪后的肩部轴心（源图坐标）。
ARM_CROP = (170, 90, 214, 254)
ARM_SHOULDER = (177, 107)


def components(image: Image.Image) -> list[list[tuple[int, int]]]:
    """按 4 邻域返回所有 alpha > 0 的连通块。"""
    width, height = image.size
    pixels = image.load()
    seen = [[False] * width for _ in range(height)]
    found = []
    for y in range(height):
        for x in range(width):
            if seen[y][x] or pixels[x, y][3] == 0:
                continue
            queue = deque([(x, y)])
            seen[y][x] = True
            comp = []
            while queue:
                cx, cy = queue.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < width and 0 <= ny < height and not seen[ny][nx] and pixels[nx, ny][3] > 0:
                        seen[ny][nx] = True
                        queue.append((nx, ny))
            found.append(comp)
    return found


def defringe(image: Image.Image, radius: int = 5, bright: int = 222) -> Image.Image:
    """去掉抠图残留的白色毛边：半透明高亮像素改用邻近不透明像素的颜色。"""
    out = image.copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0 or a == 255 or max(r, g, b) < bright:
                continue
            totals = [0, 0, 0]
            found = 0
            for rad in range(1, radius + 1):
                for ny in range(max(0, y - rad), min(h, y + rad + 1)):
                    for nx in range(max(0, x - rad), min(w, x + rad + 1)):
                        if max(abs(nx - x), abs(ny - y)) != rad:
                            continue
                        nr, ng, nb, na = px[nx, ny]
                        if na < 240:
                            continue
                        totals[0] += nr
                        totals[1] += ng
                        totals[2] += nb
                        found += 1
                if found:
                    break
            if found:
                px[x, y] = (totals[0] // found, totals[1] // found, totals[2] // found, a)
    return out


def clean_floor_shadow(image: Image.Image) -> Image.Image:
    """清掉源图脚底残留的白色棚拍阴影（鞋底/浅色高光不受影响）。"""
    out = image.copy()
    px = out.load()
    w, h = out.size
    for y in range(int(h * 0.86), h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 0 and min(r, g, b) > 205 and max(r, g, b) - min(r, g, b) < 45:
                px[x, y] = (0, 0, 0, 0)
    return out


def trim_with_pad(image: Image.Image, pad: int = 1) -> Image.Image:
    bbox = image.getbbox()
    if not bbox:
        raise ValueError("图像完全透明，无法裁切")
    left, top, right, bottom = bbox
    w, h = image.size
    box = (max(0, left - pad), max(0, top - pad), min(w, right + pad), min(h, bottom + pad))
    return image.crop(box)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    source = Image.open(SRC / "baby.png").convert("RGBA")

    # 1. 手臂：裁切框内的最大连通块
    crop = source.crop(ARM_CROP)
    arm_components = components(crop)
    arm_pixels = set(max(arm_components, key=len))
    arm = Image.new("RGBA", crop.size, (0, 0, 0, 0))
    crop_px = crop.load()
    arm_px = arm.load()
    for x, y in arm_pixels:
        arm_px[x, y] = crop_px[x, y]
    arm = trim_with_pad(defringe(arm), pad=1)
    arm.save(OUT / "arm.png", optimize=True)

    # 2. 身体：从源图扣掉手臂连通块，再保留最大的身体连通块
    body = source.copy()
    body_px = body.load()
    for x, y in arm_pixels:
        body_px[x + ARM_CROP[0], y + ARM_CROP[1]] = (0, 0, 0, 0)
    body_components = components(body)
    if not body_components:
        raise RuntimeError("扣除手臂后没有身体像素")
    keep = max(body_components, key=len)
    cleaned = Image.new("RGBA", body.size, (0, 0, 0, 0))
    cleaned_px = cleaned.load()
    for x, y in keep:
        cleaned_px[x, y] = body_px[x, y]
    cleaned = clean_floor_shadow(defringe(cleaned))
    cleaned.save(OUT / "body.png", optimize=True)

    print(f"body.png {cleaned.size[0]}x{cleaned.size[1]}  alpha bbox={cleaned.getbbox()}")
    print(f"arm.png  {arm.size[0]}x{arm.size[1]}  alpha bbox={arm.getbbox()}")
    print(f"arm shoulder in body coords: {ARM_SHOULDER}")


if __name__ == "__main__":
    main()
