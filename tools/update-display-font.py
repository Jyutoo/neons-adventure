#!/usr/bin/env python3
"""重新生成标题展示字体 zcool-kuaile.woff2 的字符子集。

背景：快乐体原包自带的是较小字符子集，新增卡牌名/文案里未收录的汉字会退回
微软雅黑，出现同一标题两种字体的混杂（例如「共振易伤」中的「振、易」）。

用法（仓库根目录）：
  python -m pip install fonttools brotli
  python tools/update-display-font.py /path/to/ZCOOLKuaiLe-Regular.ttf

字符来源：src/*.html 与 src/js/*.js 中所有出现的字符 ∪ 常用中英文符号，
保证界面里所有汉字、字母与数字都能用同一款快乐体显示。
"""
import glob
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src', 'assets', 'ui', 'zcool-kuaile.woff2')
EXTRA_CHARS = (
    '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
    '，。！？、；：「」『』（）《》【】—…·％＋－×÷✓✔✕✖★☆♫♪♬›‹◀▶▲▼△▽↑↓←→○●◎◆◇'
    '一二三四五六七八九十百千万零第波次关卡星级春夏秋冬'
)


def main():
    if len(sys.argv) < 2 or not os.path.isfile(sys.argv[1]):
        raise SystemExit('请提供官方 ZCOOLKuaiLe-Regular.ttf 的本地路径作为第一个参数')
    chars = set(EXTRA_CHARS)
    for pattern in ('src/*.html', 'src/js/*.js'):
        for path in glob.glob(os.path.join(ROOT, pattern)):
            with open(path, 'r', encoding='utf-8') as handle:
                chars.update(handle.read())
    # 与旧子集取并集，避免回归丢失原有字形
    if os.path.isfile(OUT):
        old = TTFont(OUT)
        chars.update(chr(cp) for cp in old.getBestCmap().keys())
        old.close()

    codepoints = sorted(
        ord(c) for c in chars
        if 32 <= ord(c) and not 0xD800 <= ord(c) <= 0xDFFF
    )
    font = TTFont(sys.argv[1])
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = ['*']
    opts.name_IDs = ['*']
    opts.name_legacy = True
    opts.name_languages = ['*']
    sub = subset.Subsetter(options=opts)
    sub.populate(unicodes=codepoints)
    sub.subset(font)
    font.flavor = 'woff2'
    font.save(OUT)

    check = TTFont(OUT)
    cmap = check.getBestCmap()
    missing = [chr(cp) for cp in codepoints if 0x4E00 <= cp <= 0x9FFF and cp not in cmap]
    print(f'生成完成：{OUT}（{os.path.getsize(OUT)} 字节，覆盖汉字缺失 {len(missing)} 个）')
    if missing:
        raise SystemExit(f'存在缺失汉字：{"".join(missing[:30])}')


if __name__ == '__main__':
    main()
