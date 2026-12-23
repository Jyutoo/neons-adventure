// 零依赖 WOFF2 cmap 读取器（用于测试字体子集是否覆盖界面文案字符）
'use strict';
const fs = require('node:fs');
const zlib = require('node:zlib');

const KNOWN_TAGS = [
  'cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm',
  'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern',
  'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC',
  'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar',
  'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty',
  'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat',
  'Gloc', 'Feat', 'Sill'
];

function readWoff2Codepoints(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.toString('ascii', 0, 4) !== 'wOF2') throw new Error('不是 WOFF2 字体文件');
  const numTables = buf.readUInt16BE(12);
  const totalComp = buf.readUInt32BE(20);
  let off = 48;
  const tables = [];
  const readU128 = () => {
    let value = 0;
    let byte = 0;
    do {
      byte = buf[off++];
      value = (value << 7) | (byte & 0x7f);
    } while (byte & 0x80);
    return value;
  };
  for (let i = 0; i < numTables; i++) {
    const flags = buf[off++];
    const tagIndex = flags & 0x3f;
    let name = KNOWN_TAGS[tagIndex] || '';
    if (tagIndex === 63) {
      name = buf.toString('ascii', off, off + 4);
      off += 4;
    }
    const tv = (flags >> 6) & 3;
    const origLen = readU128();
    const transformed = (name === 'glyf' || name === 'loca') ? tv !== 3 : tv !== 0;
    const transLen = transformed ? readU128() : origLen;
    tables.push({ name, transLen });
  }
  const decomp = zlib.brotliDecompressSync(buf.subarray(off, off + totalComp));
  let pos = 0;
  let cmap = null;
  for (const t of tables) {
    if (t.name === 'cmap') cmap = decomp.subarray(pos, pos + t.transLen);
    pos += t.transLen;
  }
  if (!cmap) throw new Error('WOFF2 中缺少 cmap 表');

  const codepoints = new Set();
  const numSubtables = cmap.readUInt16BE(2);
  for (let i = 0; i < numSubtables; i++) {
    const sub = cmap.readUInt32BE(8 + i * 8);
    const format = cmap.readUInt16BE(sub);
    if (format === 12) {
      const groups = cmap.readUInt32BE(sub + 12);
      for (let g = 0; g < groups; g++) {
        const start = cmap.readUInt32BE(sub + 16 + g * 12);
        const end = cmap.readUInt32BE(sub + 20 + g * 12);
        for (let c = start; c <= end; c++) codepoints.add(c);
      }
    } else if (format === 4) {
      const segCount = cmap.readUInt16BE(sub + 6) / 2;
      const endOff = sub + 14;
      const startOff = endOff + segCount * 2 + 2;
      const deltaOff = startOff + segCount * 2;
      const rangeOff = deltaOff + segCount * 2;
      for (let s = 0; s < segCount; s++) {
        const end = cmap.readUInt16BE(endOff + s * 2);
        const start = cmap.readUInt16BE(startOff + s * 2);
        const delta = cmap.readUInt16BE(deltaOff + s * 2);
        const ro = cmap.readUInt16BE(rangeOff + s * 2);
        if (start === 0xffff && end === 0xffff) continue;
        for (let c = start; c <= end; c++) {
          let glyph = 0;
          if (ro === 0) {
            glyph = (c + delta) & 0xffff;
          } else {
            glyph = cmap.readUInt16BE(rangeOff + s * 2 + ro + (c - start) * 2);
            if (glyph) glyph = (glyph + delta) & 0xffff;
          }
          if (glyph) codepoints.add(c);
        }
      }
    }
  }
  return codepoints;
}

module.exports = { readWoff2Codepoints };
