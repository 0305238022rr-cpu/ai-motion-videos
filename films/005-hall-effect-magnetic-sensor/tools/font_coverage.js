// 检查片中用到的每个字符，打包的字体里有没有：node tools/font_coverage.js
// 字体是按常用汉字裁剪过的，片中出现字体里没有的字符时会悄悄换成别的字体或方块。
// 做法：读出每个字体文件的 cmap（字符 → 字形），再把 web/ 下源码里（去掉注释后）出现的所有非 ASCII 字符逐个对照。
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');

function cmap(file) {
  const b = fs.readFileSync(file), n = b.readUInt16BE(4); let off = 0;
  for (let i = 0; i < n; i++) { const p = 12 + i * 16; if (b.toString('latin1', p, p + 4) === 'cmap') { off = b.readUInt32BE(p + 8); break; } }
  if (!off) throw new Error('没有 cmap 表：' + file);
  const nt = b.readUInt16BE(off + 2); let best = null;
  for (let i = 0; i < nt; i++) { const p = off + 4 + i * 8, o = off + b.readUInt32BE(p + 4), fmt = b.readUInt16BE(o), score = fmt === 12 ? 3 : fmt === 4 ? 2 : 0; if (score && (!best || score > best.score)) best = { o, fmt, score }; }
  const set = new Set();
  if (best.fmt === 12) { const ng = b.readUInt32BE(best.o + 12); for (let i = 0; i < ng; i++) { const p = best.o + 16 + i * 12, a = b.readUInt32BE(p), z = b.readUInt32BE(p + 4); for (let c = a; c <= z; c++) set.add(c); } }
  else {
    const seg = b.readUInt16BE(best.o + 6) / 2, endO = best.o + 14, startO = endO + seg * 2 + 2, deltaO = startO + seg * 2, rangeO = deltaO + seg * 2;
    for (let i = 0; i < seg; i++) {
      const e = b.readUInt16BE(endO + i * 2), s = b.readUInt16BE(startO + i * 2), d = b.readInt16BE(deltaO + i * 2), r = b.readUInt16BE(rangeO + i * 2);
      for (let c = s; c <= e && c !== 0xFFFF; c++) { const g = r ? b.readUInt16BE(rangeO + i * 2 + r + (c - s) * 2) : (c + d) & 0xFFFF; if (g) set.add(c); }
    }
  }
  return set;
}

function sources(dir) {
  const out = [];
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, f.name); if (f.isDirectory()) out.push(...sources(p)); else if (f.name.endsWith('.js')) out.push(p); }
  return out;
}

const FONTS = { 'Noto Sans CJK SC Medium': 'NotoSansCJKsc-Medium.otf', 'Noto Sans CJK SC Bold': 'NotoSansCJKsc-Bold.otf', 'Noto Sans CJK SC Black': 'NotoSansCJKsc-Black.otf', 'Noto Serif CJK SC Bold': 'NotoSerifCJKsc-Bold.otf', 'DejaVu Sans Mono': 'DejaVuSansMono.ttf', 'DejaVu Sans Mono Bold': 'DejaVuSansMono-Bold.ttf' };
const sets = {}; for (const [k, f] of Object.entries(FONTS)) sets[k] = cmap(path.join(ROOT, 'web', 'fonts', f));
const files = sources(path.join(ROOT, 'web', 'src')).concat([path.join(ROOT, 'web', 'main.js')]);
const chars = new Map();   // 字符 → 出现在哪个文件
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');   // 去掉注释
  for (const ch of src) { const c = ch.codePointAt(0); if (c > 0x7f && !chars.has(ch)) chars.set(ch, path.relative(ROOT, f)); }
}
const show = ch => ch + '（U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + '）';
let bad = 0;
for (const [k, set] of Object.entries(sets)) console.log(k + '：' + set.size + ' 个字符');
console.log('源码里出现的非 ASCII 字符：' + chars.size + ' 个');
// 中文和符号：正文（黑体）和片名 / 公式（宋体）都要有
for (const [k, set] of Object.entries(sets)) {
  if (k.startsWith('DejaVu')) continue;
  const miss = [...chars.keys()].filter(ch => !set.has(ch.codePointAt(0)));
  if (miss.length) { bad++; console.log('✗ ' + k + ' 缺少：' + miss.map(ch => show(ch) + '（' + chars.get(ch) + '）').join('、')); }
  else console.log('✓ ' + k + ' 覆盖了全部字符');
}
// 等宽字体：数字、字母、标点和片中等宽文字用到的符号
const MONO = ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_' + 'abcdefghijklmnopqrstuvwxyz{|}~°µ×·−→≈₁₂₀';
for (const k of ['DejaVu Sans Mono', 'DejaVu Sans Mono Bold']) {
  const miss = [...MONO].filter(ch => !sets[k].has(ch.codePointAt(0)));
  if (miss.length) { bad++; console.log('✗ ' + k + ' 缺少：' + miss.map(show).join('、')); } else console.log('✓ ' + k + ' 覆盖了数字、字母和等宽文字用到的符号');
}
if (bad) { console.log('\n有字体缺字符。换了新文字的话：到 https://github.com/notofonts/noto-cjk 下载完整的 Noto Sans CJK SC / Noto Serif CJK SC，用同样的文件名替换 web/fonts 里的文件。'); process.exit(1); }
console.log('\n字体覆盖检查通过。');
