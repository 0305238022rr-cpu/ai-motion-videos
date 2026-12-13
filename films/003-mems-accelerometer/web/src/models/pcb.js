// 电路板（单位 cm）。板面坐标：原点在板中心，x 向右、y 向上，z 朝向观众；放进手机模型时整体绕 y 轴转 180°。
// 走线、焊盘、过孔、丝印用代码画在贴图上：先在 0.1 mm 的网格上用 A* 布线，再画成带 45° 拐角的折线；
// 贴片阻容、芯片、电感、晶振、排线座、屏蔽罩是立体模型。
import { THREE, canvasTex, RoundedBoxGeometry, rng, MONO } from '../core.js';

const W = 6.3, H = 4.4, CELL = 0.01, GW = 630, GH = 440, N = GW * GH;
const S = 650, S2 = 325;                                   // 颜色贴图 4096×2860；粗糙度 / 凹凸贴图 2048×1430
const COL = { pour: '#0f3b2c', gap: '#082a1f', trace: '#1d5c45', pad: '#c9a65e', hole: '#04080a', silk: 'rgba(224,232,228,0.9)' };
const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];           // 0 上 1 右 2 下 3 左
const snap = v => (Math.round(v / CELL - 0.5) + 0.5) * CELL;                                   // 吸附到格心
const ci = x => Math.max(0, Math.min(GW - 1, Math.floor((x + W / 2) / CELL))), cj = y => Math.max(0, Math.min(GH - 1, Math.floor((H / 2 - y) / CELL)));
const cx = i => -W / 2 + (i + 0.5) * CELL, cy = j => H / 2 - (j + 0.5) * CELL, idx = (i, j) => j * GW + i, cellOf = p => ({ i: ci(p.x), j: cj(p.y) });
// 去掉折线里的共线点
const simplify = pts => pts.filter((p, i) => { if (i === 0 || i === pts.length - 1) return true; const a = pts[i - 1], b = pts[i + 1]; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-7; });
// 阻焊层不是均匀的一块：叠一层大尺度的明暗和一层细颗粒
function noiseTile(n, amp, seed) {
  const r = rng(seed), c = document.createElement('canvas'); c.width = c.height = n; const q = c.getContext('2d'), id = q.createImageData(n, n);
  for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (r() - 0.5) * amp; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  q.putImageData(id, 0, 0); return c;
}
function uneven(g, w, h) {
  g.save(); g.globalCompositeOperation = 'overlay';
  g.globalAlpha = 0.22; g.imageSmoothingQuality = 'high'; g.drawImage(noiseTile(96, 120, 7), 0, 0, w, h);
  g.globalAlpha = 0.1; g.fillStyle = g.createPattern(noiseTile(256, 90, 99), 'repeat'); g.fillRect(0, 0, w, h);
  g.restore();
}

export function buildPcb(o = {}) {
  const t0 = performance.now(), chip = o.chip || [-1.5, -0.4], R = rng(8612);
  const parts = [], pads = [], ops = [], nets = [], keep = [], block = [];
  let nid = 0, bid = 0;
  const part = (k, x, y, w, h, t, e = {}) => { const p = { k, x: snap(x), y: snap(y), w, h, t, ...e }; parts.push(p); return p; };
  const pad = (x, y, w, h, p = null) => { const q = { x, y, w, h, net: 0, p }; pads.push(q); return q; };
  const poly = (pts, w = 0.007) => ops.push({ t: 'sl', pts, w });
  const outline = (x, y, w, h, lw = 0.007) => ops.push({ t: 'sr', x, y, w, h, lw });
  // 丝印文字（rot = 0 横排，π/2 竖排）；同时记下占位，贴片元件不会压在字上
  const text = (s, x, y, size = 0.045, rot = 0) => { ops.push({ t: 'st', s, x, y, size, rot }); const L = s.length * size * 0.62; if (rot) keep.push([x - size * 0.3, y - L, x + size, y + size * 0.1]); else keep.push([x - 0.01, y - size * 0.3, x + L, y + size]); };

  // ---------- 元件 ----------
  // 芯片 U1（3 × 3 mm，LGA）：四周各 7 个焊盘；芯片本体在 phone.js 里
  const U1 = { x: chip[0], y: chip[1], rows: [[], [], [], []] };
  for (let k = 0; k < 4; k++) for (let i = 0; i < 7; i++) {
    const u = (i - 3) * 0.04, hx = k === 1 || k === 3, off = 0.162, px = hx ? U1.x + DIRS[k][0] * off : U1.x + u, py = hx ? U1.y + DIRS[k][1] * off : U1.y - u;
    const q = pad(px, py, hx ? 0.04 : 0.022, hx ? 0.022 : 0.04); q.pin = { x: px + DIRS[k][0] * 0.02, y: py + DIRS[k][1] * 0.02 }; q.dir = k; U1.rows[k].push(q);
  }
  // 四边有脚的芯片（QFN）：每边 n 个焊盘，脚距 0.4 mm
  const qfn = (name, x, y, s, n, mark) => {
    const p = part('ic', x, y, s, s, 0.075, { name, mark }), off = s / 2 + 0.012; p.rows = [[], [], [], []];
    for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * 0.04, hx = k === 1 || k === 3, px = hx ? p.x + DIRS[k][0] * off : p.x + u, py = hx ? p.y + DIRS[k][1] * off : p.y - u;
      const q = pad(px, py, hx ? 0.04 : 0.022, hx ? 0.022 : 0.04, p); q.pin = { x: px + DIRS[k][0] * 0.02, y: py + DIRS[k][1] * 0.02 }; q.dir = k; p.rows[k].push(q);
    }
    return p;
  };
  // 排线座（FPC）：一侧露出一排金手指。rot 0 横放 / 1 竖放；dir 0 右 1 上 2 左 3 下
  const fpc = (name, x, y, n, rot, dir) => {
    const len = n * 0.05 + 0.1, p = part('fpc', x, y, rot ? 0.2 : len, rot ? len : 0.2, 0.09, { name, n, rot, dir }); p.pins = [];
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * 0.05, q = pad(p.x + (rot ? DIRS[dir][0] * 0.13 : u), p.y + (rot ? u : DIRS[dir][1] * 0.13), rot ? 0.09 : 0.028, rot ? 0.028 : 0.09, p);
      q.pin = { x: q.x + DIRS[dir][0] * 0.04, y: q.y + DIRS[dir][1] * 0.04 }; q.dir = dir; p.pins.push(q);
    }
    return p;
  };
  // 电感：两头各一个大焊盘
  const ind = (name, x, y, s, mark) => { const p = part('ind', x, y, s, s, 0.1, { name, mark }); p.pads = [-1, 1].map(d => { const q = pad(p.x + d * s * 0.38, p.y, s * 0.42, s * 0.8, p); q.pin = { x: q.x + d * s * 0.21, y: q.y }; return q; }); return p; };
  // 贴片阻容：两头是金属端帽，中间是本体（电容是棕黄色陶瓷，电阻是黑色）
  const passive = (x, y, len, rot, kind) => {
    const wid = len * 0.5, p = part(kind, x, y, rot ? wid : len, rot ? len : wid, len * 0.35, { len, wid, rot });
    for (const d of [-1, 1]) {
      const q = pad(p.x + (rot ? 0 : d * len * 0.4), p.y + (rot ? d * len * 0.4 : 0), rot ? wid * 1.1 : len * 0.3, rot ? len * 0.3 : wid * 1.1, p);
      q.pin = { x: q.x + (rot ? 0 : d * len * 0.15), y: q.y + (rot ? d * len * 0.15 : 0) }; q.dir = rot ? (d > 0 ? 1 : 3) : (d > 0 ? 0 : 2);
    }
    return p;
  };
  const free = (x, y, w, h) => {
    if (x - w / 2 < -W / 2 + 0.1 || x + w / 2 > W / 2 - 0.1 || y - h / 2 < -H / 2 + 0.1 || y + h / 2 > H / 2 - 0.1) return false;
    for (const p of parts) if (Math.abs(x - p.x) < (w + p.w) / 2 + 0.035 && Math.abs(y - p.y) < (h + p.h) / 2 + 0.035) return false;
    if (Math.abs(x - U1.x) < (w + 0.3) / 2 + 0.035 && Math.abs(y - U1.y) < (h + 0.3) / 2 + 0.035) return false;   // 不压在芯片下面
    for (const k of keep) if (x + w / 2 > k[0] && x - w / 2 < k[2] && y + h / 2 > k[1] && y - h / 2 < k[3]) return false;
    return true;
  };
  const addPassive = (x, y, len, rot, kind) => free(x, y, rot ? len * 0.5 : len, rot ? len : len * 0.5) ? passive(x, y, len, rot, kind) : null;

  const U2 = qfn('U2', -2.45, 0.5, 0.5, 12, ['MX3041', '2612']), U3 = qfn('U3', -2.5, -1.3, 0.4, 9, ['K7L2A', '2611']), U4 = qfn('U4', -0.8, 0.45, 0.3, 6, ['RF120B', '2609']), U5 = qfn('U5', -0.05, -1.6, 0.35, 8, ['DSP9X', '2612']);
  const U6 = qfn('U6', 1.9, -1.45, 0.5, 12, ['M2X44', '2610']), U7 = qfn('U7', 2.55, -0.9, 0.4, 9, ['VX0712', '2608']);
  const L1 = ind('L1', -1.95, 0.85, 0.3, '2R2'), L2 = ind('L2', -1.25, 0.75, 0.25, '1R0'), L3 = ind('L3', 0.45, -1.5, 0.3, '4R7'), L4 = ind('L4', 0.8, -1.75, 0.3, '2R2');
  const Y1 = part('xtal', -0.5, -1.2, 0.32, 0.25, 0.075, { name: 'Y1', mark: '32.000' });
  const J1 = fpc('J1', -2.9, -0.4, 16, 1, 0), J2 = fpc('J2', -0.1, -0.3, 12, 0, 1), J3 = fpc('J3', 1.3, -2.0, 10, 0, 1), J4 = fpc('J4', 2.9, -1.7, 8, 1, 3);
  const SH = part('shield', 0.5, 0.85, 1.7, 1.5, 0.14);

  // ---------- 丝印：先画，贴片元件会避开 ----------
  outline(U1.x, U1.y, 0.37, 0.37, 0.008); text('U1', U1.x - 0.2, U1.y + 0.19);
  poly([[U1.x - 0.2, U1.y - 0.185], [U1.x - 0.2, U1.y - 0.2], [U1.x - 0.185, U1.y - 0.2]], 0.008);   // 1 脚标记
  for (const p of parts) {
    if (p.k === 'ic' || p.k === 'ind') { const a = p.w / 2 + 0.05, l = 0.05; for (const sx of [-1, 1]) for (const sy of [-1, 1]) poly([[p.x + sx * a, p.y + sy * (a - l)], [p.x + sx * a, p.y + sy * a], [p.x + sx * (a - l), p.y + sy * a]]); text(p.name, p.x - a - 0.012, p.y + a + 0.012, 0.04); }
    else if (p.k === 'fpc' || p.k === 'xtal') { outline(p.x, p.y, p.w + 0.03, p.h + 0.03); text(p.name, p.x - p.w / 2, p.y + p.h / 2 + 0.045, 0.04); }
  }
  text('MB-A2S-01 REV 1.0', -3.02, 1.0, 0.045, Math.PI / 2); keep.push([-3.14, 0.15, -2.76, 1.05]);
  ops.push({ t: 'dm', x: -3.02, y: -1.66, n: 12, c: 0.018, bits: Array.from({ length: 144 }, (_, n) => n % 12 === 0 || Math.floor(n / 12) === 11 || R() < 0.5) }); keep.push([-3.06, -1.7, -2.78, -1.42]);
  for (let i = 0; i < 5; i++) { ops.push({ t: 'tp', x: -2.0 + i * 0.11, y: 0.06 }); text('TP' + (i + 1), -2.03 + i * 0.11, 0.13, 0.028); }
  keep.push([-2.1, -0.02, -1.45, 0.2]); block.push([-2.07, -0.01, -1.49, 0.13]);
  for (const [x, y] of [[-2.9, 1.95], [-2.9, -1.95], [2.9, -1.95]]) { ops.push({ t: 'mh', x, y }); keep.push([x - 0.25, y - 0.25, x + 0.25, y + 0.25]); block.push([x - 0.2, y - 0.2, x + 0.2, y + 0.2]); }
  keep.push([-1.3, -1.0, 0.25, -0.55]);                              // 标注文字「MEMS 加速度计」下面不放高元件
  keep.push([0.3, -0.65, 3.2, 2.25]); block.push([0.35, -0.6, 3.2, 2.25]);   // 摄像头模组盖住的地方

  // ---------- 贴片阻容 ----------
  for (const [dx, dy, rot] of [[-0.1, 0.28, 0], [0.1, 0.28, 0], [-0.1, -0.28, 0], [0.1, -0.28, 0], [-0.28, -0.08, 1], [-0.28, 0.1, 1], [0.28, -0.08, 1], [0.28, 0.1, 1]]) addPassive(U1.x + dx, U1.y + dy, 0.1, rot, 'cap');   // 芯片周围一圈去耦电容
  for (const p of parts.filter(p => p.k === 'ic')) {
    const d = p.w / 2 + 0.092, n = Math.floor(p.w / 0.14);
    for (const [sx, sy, rot] of [[0, 1, 0], [1, 0, 1], [0, -1, 0], [-1, 0, 1]]) for (let i = -n; i <= n; i++) if (R() < 0.7) addPassive(p.x + (rot ? sx * d : i * 0.14), p.y + (rot ? i * 0.14 : sy * d), R() < 0.2 ? 0.06 : 0.1, rot, R() < 0.62 ? 'cap' : 'res');
  }
  for (let n = 0, tries = 0; n < 120 && tries < 5000; tries++) { const len = R() < 0.25 ? 0.06 : R() < 0.8 ? 0.1 : 0.16, rot = R() < 0.5 ? 1 : 0; if (addPassive(snap((R() - 0.5) * (W - 0.3)), snap((R() - 0.5) * (H - 0.3)), len, rot, R() < 0.62 ? 'cap' : 'res')) n++; }
  for (const p of parts) if (p.len >= 0.1) outline(p.x, p.y, p.w + 0.02, p.h + 0.02, 0.005);

  // ---------- 总线：哪些引脚连在一起 ----------
  const rev = a => a.slice().reverse(), vp = (x, y) => { const q = pad(x, y, 0.03, 0.03); q.pin = { x, y }; return q; };
  const bus = (A, B, e = {}) => { const b = ++bid; for (let k = 0; k < Math.min(A.length, B.length); k++) { const n = ++nid; A[k].net = B[k].net = n; nets.push({ a: A[k].pin, b: B[k].pin, net: n, bus: b, w: e.w || 0.0065, va: e.va, vb: e.vb }); } };
  bus(U1.rows[0].slice(0, 4), U2.rows[2].slice(8, 12));              // 芯片上排 → U2 下排
  bus(U1.rows[1].slice(0, 4), J2.pins.slice(0, 4));                  // 芯片右排 → 排线座 J2
  bus(U1.rows[3].slice(1, 5), rev(J1.pins.slice(7, 11)));            // 芯片左排 → 排线座 J1
  bus(U1.rows[2].slice(0, 3), rev(U3.rows[0].slice(6, 9)));          // 芯片下排 → U3 上排
  bus(rev(J1.pins.slice(10, 16)), U2.rows[3].slice(6, 12));          // J1 → U2 左排
  bus(rev(J1.pins.slice(2, 7)), U3.rows[3].slice(0, 5));             // J1 → U3 左排
  bus(U2.rows[1].slice(3, 9), U4.rows[3]);                           // U2 右排 → U4 左排
  bus(U4.rows[1], rev(J2.pins.slice(4, 10)));                        // U4 右排 → J2
  bus(U3.rows[1].slice(2, 8), U5.rows[3].slice(1, 7));               // U3 右排 → U5 左排
  bus(U5.rows[1].slice(2, 6), U6.rows[3].slice(4, 8));               // U5 右排 → U6 左排
  bus(U6.rows[0].slice(2, 8), J3.pins.slice(0, 6));                  // U6 上排 → 电池座 J3
  bus(U7.rows[2].slice(2, 6), rev(J4.pins.slice(0, 4)));             // U7 下排 → J4
  bus(U2.rows[0].slice(4, 8), [0, 1, 2, 3].map(k => vp(-2.57 + k * 0.08, 1.2)), { vb: true });   // U2 上排 → 过孔
  bus([L1.pads[1]], [L2.pads[0]], { w: 0.02 });                      // 电感之间的电源线
  bus([L1.pads[0]], [U2.rows[1][0]], { w: 0.014 });
  bus([L3.pads[0]], [U5.rows[1][6]], { w: 0.014 });
  bus([L4.pads[1]], [J3.pins[0]], { w: 0.014 });

  // ---------- 网格占用 ----------
  const own = new Int16Array(N), trc = new Int16Array(N);
  const mark = (x0, y0, x1, y1, v) => { for (let j = cj(y1); j <= cj(y0); j++) for (let i = ci(x0); i <= ci(x1); i++) own[idx(i, j)] = v; };
  for (const k of block) mark(k[0], k[1], k[2], k[3], -1);
  mark(U1.x - 0.17, U1.y - 0.17, U1.x + 0.17, U1.y + 0.17, -1);
  for (const p of parts) mark(p.x - p.w / 2 - 0.02, p.y - p.h / 2 - 0.02, p.x + p.w / 2 + 0.02, p.y + p.h / 2 + 0.02, -1);
  for (const q of pads) mark(q.x - q.w / 2 - 0.006, q.y - q.h / 2 - 0.006, q.x + q.w / 2 + 0.006, q.y + q.h / 2 + 0.006, q.net || -1);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) if (i < 4 || j < 4 || i >= GW - 4 || j >= GH - 4) own[idx(i, j)] = -1;

  // ---------- 布线：A*（8 方向；转弯有代价，贴着同组走线便宜，贴着别的网络贵）----------
  const gS = new Float32Array(N), stamp = new Int32Array(N), from = new Int32Array(N), din = new Int8Array(N);
  const DI = [1, 1, 0, -1, -1, -1, 0, 1], DJ = [0, 1, 1, 1, 0, -1, -1, -1], DL = [1, 1.4142, 1, 1.4142, 1, 1.4142, 1, 1.4142];
  const HI = new Int32Array(1 << 19), HF = new Float32Array(1 << 19); let hn = 0, sid = 0;
  const push = (i, f) => { let n = hn++; while (n > 0) { const p = (n - 1) >> 1; if (HF[p] <= f) break; HI[n] = HI[p]; HF[n] = HF[p]; n = p; } HI[n] = i; HF[n] = f; };
  const pop = () => { const top = HI[0]; hn--; if (hn > 0) { const i = HI[hn], f = HF[hn]; let n = 0; for (;;) { let c = 2 * n + 1; if (c >= hn) break; if (c + 1 < hn && HF[c + 1] < HF[c]) c++; if (HF[c] >= f) break; HI[n] = HI[c]; HF[n] = HF[c]; n = c; } HI[n] = i; HF[n] = f; } return top; };
  const ok = (i, j, net) => { const o = own[idx(i, j)]; return (o === 0 || o === net) && trc[idx(i, j)] === 0; };
  const clear = (i, j, r) => { for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (trc[idx(i + di, j + dj)] !== 0) return false; return true; };
  const nearest = (c, net) => { if (ok(c.i, c.j, net)) return c; for (let r = 1; r <= 3; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const i = c.i + di, j = c.j + dj; if (i > 0 && j > 0 && i < GW - 1 && j < GH - 1 && ok(i, j, net)) return { i, j }; } return null; };
  function route(A, B, net, busId, wide) {
    sid++; hn = 0; const t = idx(B.i, B.j), s = idx(A.i, A.j);
    gS[s] = 0; stamp[s] = sid; from[s] = -1; din[s] = -1; push(s, 0);
    let found = false;
    for (let guard = 0; hn > 0 && guard < 300000; guard++) {
      const c = pop(); if (c === t) { found = true; break; }
      const i0 = c % GW, j0 = (c / GW) | 0, g = gS[c], d0 = din[c];
      for (let d = 0; d < 8; d++) {
        const i = i0 + DI[d], j = j0 + DJ[d]; if (i < 1 || j < 1 || i >= GW - 1 || j >= GH - 1 || !ok(i, j, net)) continue;
        if (d & 1 && (own[idx(i, j0)] === -1 || own[idx(i0, j)] === -1)) continue;      // 不从两个障碍之间斜着挤过去
        let m = 1;
        for (let e = 0; e < 8; e++) { const q = trc[idx(i + DI[e], j + DJ[e])]; if (q !== 0) { if (q === busId) m = 0.55; else m += (e & 1) ? 2 : 30; } }
        if (wide) for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const q = trc[idx(i + di, j + dj)]; if (q !== 0 && q !== busId) m += 30; }
        let turn = 0; if (d0 >= 0) { const t = Math.abs(d - d0), u = t > 4 ? 8 - t : t; turn = u === 0 ? 0 : u === 1 ? 0.35 : u === 2 ? 0.95 : 5; }
        const ng = g + DL[d] * m + turn, n = idx(i, j);
        if (stamp[n] === sid && gS[n] <= ng) continue;
        gS[n] = ng; stamp[n] = sid; from[n] = c; din[n] = d;
        const dx = Math.abs(i - B.i), dy = Math.abs(j - B.j);
        if (hn < HI.length - 1) push(n, ng + (Math.max(dx, dy) + 0.4142 * Math.min(dx, dy)) * 0.55);
      }
    }
    if (!found) return null;
    const path = []; for (let c = t; c !== -1; c = from[c]) path.push(c); return path.reverse();
  }
  const commit = (path, busId, w, a, b, va, vb) => {
    for (const c of path) trc[c] = busId;
    const pts = path.map(c => [cx(c % GW), cy((c / GW) | 0)]), e = pts[pts.length - 1]; if (a) pts.unshift([a.x, a.y]); if (b) pts.push([b.x, b.y]);
    ops.push({ t: 'tr', pts: simplify(pts), w });
    if (va) ops.push({ t: 'via', x: pts[0][0], y: pts[0][1], r: 0.021 }); if (vb) ops.push({ t: 'via', x: e[0], y: e[1], r: 0.021 });
  };
  // 没接到总线的引脚：顺着引脚方向引出一小段，打个过孔
  const escape = (q, k) => { const d = DIRS[q.dir], c = cellOf(q.pin), path = []; let i = c.i, j = c.j; for (let n = 0; n < k; n++) { i += d[0]; j += d[1]; if (!ok(i, j, -2)) break; path.push(idx(i, j)); } if (path.length) commit(path, ++bid, 0.0065, q.pin, null, false, clear(i - d[0], j - d[1], 3)); };
  for (const q of pads) if (!q.net && q.dir !== undefined) escape(q, q.p ? 1 + Math.floor(R() * 3) : 3 + Math.floor(R() * 5));
  let routed = 0, failed = 0;
  for (const n of nets) {
    const A = nearest(cellOf(n.a), n.net), B = nearest(cellOf(n.b), n.net); if (!A || !B) { failed++; continue; }
    const path = route(A, B, n.net, n.bus, n.w > 0.01); if (!path) { failed++; continue; }
    commit(path, n.bus, n.w, n.a, n.b, n.va && clear(A.i, A.j, 3), n.vb && clear(B.i, B.j, 3)); routed++;
  }
  // 再补一些零散的走线（两端都是过孔），把空的地方填满
  let extra = 0;
  for (let tries = 0; extra < 90 && tries < 6000; tries++) {
    const a = { i: 6 + Math.floor(R() * (GW - 12)), j: 6 + Math.floor(R() * (GH - 12)) }, b = { i: 6 + Math.floor(R() * (GW - 12)), j: 6 + Math.floor(R() * (GH - 12)) };
    if (Math.hypot(a.i - b.i, a.j - b.j) < 45 || !ok(a.i, a.j, -2) || !ok(b.i, b.j, -2) || !clear(a.i, a.j, 3) || !clear(b.i, b.j, 3)) continue;
    const path = route(a, b, -2, ++bid, false); if (path) { commit(path, bid, 0.0065, null, null, true, true); extra++; }
  }
  for (const p of parts) ops.push({ t: 'sh', x: p.x, y: p.y, w: p.w, h: p.h });
  ops.push({ t: 'sh', x: U1.x, y: U1.y, w: 0.3, h: 0.3 });

  // ---------- 贴图 ----------
  const pen = (g, w, h, k) => ({ g, w, h, k, X: x => (x + W / 2) * k, Y: y => (H / 2 - y) * k });
  const paint = (P, layer) => {
    const { g, k } = P; g.lineCap = 'round'; g.lineJoin = 'round';
    const each = (t, fn) => { for (const o of ops) if (o.t === t) fn(o); };
    const circ = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(P.X(x), P.Y(y), r * k, 0, 7); g.fill(); };
    const rect = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(P.X(x - w / 2), P.Y(y + h / 2), w * k, h * k); };
    const stroke = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(P.X(x), P.Y(y)) : g.moveTo(P.X(x), P.Y(y))); g.stroke(); };
    const silkscreen = col => {
      each('sl', o => stroke(o.pts, o.w, col)); each('sr', o => { g.strokeStyle = col; g.lineWidth = o.lw * k; g.strokeRect(P.X(o.x - o.w / 2), P.Y(o.y + o.h / 2), o.w * k, o.h * k); });
      each('st', o => { g.save(); g.translate(P.X(o.x), P.Y(o.y)); g.rotate(o.rot); g.fillStyle = col; g.font = '700 ' + Math.round(o.size * k) + 'px ' + MONO; g.textAlign = 'left'; g.fillText(o.s, 0, 0); g.restore(); });
      each('dm', o => { g.fillStyle = col; o.bits.forEach((b, n) => { if (b) g.fillRect(P.X(o.x + (n % o.n) * o.c), P.Y(o.y + (Math.floor(n / o.n) + 1) * o.c), o.c * k + 0.6, o.c * k + 0.6); }); });
    };
    if (layer === 'c') {
      g.fillStyle = COL.pour; g.fillRect(0, 0, P.w, P.h); uneven(g, P.w, P.h);
      g.fillStyle = COL.gap; g.fillRect(0, 0, P.w, 5 * k); g.fillRect(0, P.h - 5 * k, P.w, 5 * k); g.fillRect(0, 0, 5 * k, P.h); g.fillRect(P.w - 5 * k, 0, 5 * k, P.h);   // 板边
      each('tr', o => stroke(o.pts, o.w + 0.022, COL.gap));                    // 走线两侧的隔离带
      each('via', o => circ(o.x, o.y, o.r + 0.012, COL.gap));
      each('pad', o => rect(o.x, o.y, o.w + 0.02, o.h + 0.02, COL.gap));
      each('tp', o => circ(o.x, o.y, 0.047, COL.gap));
      for (const p of parts) if (p.k === 'ic' || p.k === 'shield' || p.k === 'ind') rect(p.x, p.y, p.w + 0.012, p.h + 0.012, COL.gap);   // 元件底下没有覆铜
      rect(U1.x, U1.y, 0.312, 0.312, COL.gap);
      each('tr', o => stroke(o.pts, o.w, COL.trace));
      each('via', o => { circ(o.x, o.y, o.r, COL.trace); circ(o.x, o.y, o.r * 0.45, COL.hole); });
      each('pad', o => rect(o.x, o.y, o.w, o.h, COL.pad));
      each('tp', o => circ(o.x, o.y, 0.035, COL.pad));
      each('mh', o => { circ(o.x, o.y, 0.2, COL.gap); circ(o.x, o.y, 0.16, COL.pad); circ(o.x, o.y, 0.09, COL.hole); });
      silkscreen(COL.silk);
      each('sh', o => { g.save(); g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 0.03 * k; g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(P.X(o.x - o.w / 2), P.Y(o.y + o.h / 2), o.w * k, o.h * k); g.restore(); });   // 元件贴地的接触阴影
    } else if (layer === 'o') {                                               // 粗糙度（G 通道）/ 金属度（B 通道）
      g.fillStyle = 'rgb(0,112,0)'; g.fillRect(0, 0, P.w, P.h);
      each('tr', o => stroke(o.pts, o.w, 'rgb(0,104,0)'));
      each('via', o => { circ(o.x, o.y, o.r, 'rgb(0,96,0)'); circ(o.x, o.y, o.r * 0.45, 'rgb(0,230,0)'); });
      each('pad', o => rect(o.x, o.y, o.w, o.h, 'rgb(0,72,255)'));
      each('tp', o => circ(o.x, o.y, 0.035, 'rgb(0,72,255)'));
      each('mh', o => circ(o.x, o.y, 0.16, 'rgb(0,72,255)'));
      each('sl', o => stroke(o.pts, o.w, 'rgb(0,190,0)')); each('sr', o => { g.strokeStyle = 'rgb(0,190,0)'; g.lineWidth = o.lw * k; g.strokeRect(P.X(o.x - o.w / 2), P.Y(o.y + o.h / 2), o.w * k, o.h * k); });
    } else {                                                                  // 凹凸：铜箔比基材高一点
      g.fillStyle = 'rgb(118,118,118)'; g.fillRect(0, 0, P.w, P.h);
      each('tr', o => stroke(o.pts, o.w, 'rgb(150,150,150)'));
      each('via', o => { circ(o.x, o.y, o.r, 'rgb(150,150,150)'); circ(o.x, o.y, o.r * 0.45, 'rgb(60,60,60)'); });
      each('pad', o => rect(o.x, o.y, o.w, o.h, 'rgb(178,178,178)'));
      each('tp', o => circ(o.x, o.y, 0.035, 'rgb(178,178,178)'));
      each('sl', o => stroke(o.pts, o.w, 'rgb(150,150,150)'));
    }
  };

  // ---------- 立体元件 ----------
  const G = new THREE.Group();
  const edge = new THREE.MeshStandardMaterial({ color: 0x0a261c, roughness: 0.7 }), none = new THREE.MeshBasicMaterial({ visible: false });
  const board = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.1), [edge, edge, edge, edge, none, edge]); board.position.z = -0.05; board.receiveShadow = true; G.add(board);
  const orm = canvasTex(2048, 1430, (g, w, h) => paint(pen(g, w, h, S2), 'o'), false), bmp = canvasTex(2048, 1430, (g, w, h) => paint(pen(g, w, h, S2), 'b'), false);
  const colTex = canvasTex(4096, 2860, (g, w, h) => paint(pen(g, w, h, S), 'c'));
  const top = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshPhysicalMaterial({ map: colTex, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, bumpMap: bmp, bumpScale: 1.2 })); top.receiveShadow = true; G.add(top);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V3 = new THREE.Vector3(), SC = new THREE.Vector3(), col = new THREE.Color();
  const put = (mesh, i, x, y, z, sx, sy, sz) => mesh.setMatrixAt(i, M.compose(V3.set(x, y, z), Q, SC.set(sx, sy, sz)));
  const add = m => { m.castShadow = m.receiveShadow = true; G.add(m); return m; };
  const box = new THREE.BoxGeometry(1, 1, 1), caps = parts.filter(p => p.k === 'cap' || p.k === 'res');
  const bodies = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 }), caps.length), ends = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: 0xc9ccd2, roughness: 0.32, metalness: 1 }), caps.length * 2);
  caps.forEach((p, i) => {
    const L = p.len, Wd = p.wid, T = p.t;
    put(bodies, i, p.x, p.y, T / 2, p.rot ? Wd * 0.96 : L * 0.58, p.rot ? L * 0.58 : Wd * 0.96, T); bodies.setColorAt(i, col.set(p.k === 'cap' ? (R() < 0.5 ? 0xb38f6b : 0x9a8266) : 0x15161a));
    for (const s of [-1, 1]) put(ends, i * 2 + (s > 0 ? 1 : 0), p.x + (p.rot ? 0 : s * L * 0.39), p.y + (p.rot ? s * L * 0.39 : 0), T / 2, p.rot ? Wd : L * 0.22, p.rot ? L * 0.22 : Wd, T * 1.05);
  });
  add(bodies); add(ends);
  // 芯片和电感顶面的激光打标：一张图集，每个元件占一格
  const marks = parts.filter(p => p.mark && p.mark.length), cellIdx = new Map(marks.map((p, i) => [p, i]));
  const atlas = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#1b1c20'; g.fillRect(0, 0, w, h); g.textAlign = 'center';
    marks.forEach((p, i) => {
      const x = (i % 4) * 256, y = Math.floor(i / 4) * 256; g.fillStyle = 'rgba(170,174,182,0.92)';
      if (p.mark.length > 1) { g.font = '700 46px ' + MONO; g.fillText(p.mark[0], x + 128, y + 112); g.font = '700 30px ' + MONO; g.fillText(p.mark[1], x + 128, y + 162); g.beginPath(); g.arc(x + 42, y + 214, 9, 0, 7); g.fill(); }
      else { g.font = '700 64px ' + MONO; g.fillText(p.mark[0], x + 128, y + 150); }
    });
  });
  const icMat = new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.55, metalness: 0.05 }), icTop = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.55, metalness: 0.05 });
  const withMark = (geo, p) => { const c = cellIdx.get(p), u0 = (c % 4) / 4, v0 = 1 - (Math.floor(c / 4) + 1) / 4, uv = geo.attributes.uv; for (let v = 0; v < uv.count; v++) uv.setXY(v, u0 + uv.getX(v) * 0.25, v0 + uv.getY(v) * 0.25); return geo; };
  const contacts = [];
  for (const p of parts) {
    if (p.k === 'ic' || p.k === 'ind') add(new THREE.Mesh(withMark(new RoundedBoxGeometry(p.w, p.h, p.t, 2, p.k === 'ic' ? 0.008 : 0.02), p), [icMat, icMat, icMat, icMat, icTop, icMat])).position.set(p.x, p.y, p.t / 2);
    else if (p.k === 'xtal') {
      add(new THREE.Mesh(new RoundedBoxGeometry(p.w, p.h, 0.03, 2, 0.006), new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: 0.6 }))).position.set(p.x, p.y, 0.015);
      const lidTex = canvasTex(256, 200, (g, w, h) => { g.fillStyle = '#c4c8ce'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(60,64,72,0.85)'; g.textAlign = 'center'; g.font = '700 44px ' + MONO; g.fillText(p.mark, w / 2, h / 2 + 16); });
      const lid = new THREE.MeshStandardMaterial({ map: lidTex, roughness: 0.3, metalness: 1 }), tin = new THREE.MeshStandardMaterial({ color: 0xc4c8ce, roughness: 0.3, metalness: 1 });
      add(new THREE.Mesh(new RoundedBoxGeometry(p.w - 0.02, p.h - 0.02, 0.045, 2, 0.012), [tin, tin, tin, tin, lid, tin])).position.set(p.x, p.y, 0.0525);
    } else if (p.k === 'fpc') {
      const len = p.rot ? p.h : p.w, hm = new THREE.MeshStandardMaterial({ color: 0x1a1b1e, roughness: 0.5 });
      for (const s of [-1, 1]) add(new THREE.Mesh(new RoundedBoxGeometry(p.rot ? 0.07 : len, p.rot ? len : 0.07, p.t, 2, 0.008), hm)).position.set(p.x + (p.rot ? s * 0.062 : 0), p.y + (p.rot ? 0 : s * 0.062), p.t / 2);
      add(new THREE.Mesh(new THREE.BoxGeometry(p.rot ? 0.07 : len - 0.04, p.rot ? len - 0.04 : 0.07, 0.03), new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.6 }))).position.set(p.x, p.y, 0.015);
      for (let i = 0; i < p.n; i++) contacts.push([p.x + (p.rot ? 0 : (i - (p.n - 1) / 2) * 0.05), p.y + (p.rot ? (i - (p.n - 1) / 2) * 0.05 : 0)]);
    } else if (p.k === 'shield') {
      // 屏蔽罩：冲压金属盖，顶面有拉丝、压边、散热孔和激光刻字
      const k = 1024 / p.w, lid = canvasTex(1024, Math.round(p.h * k), (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#c4c9d0'); gr.addColorStop(1, '#a8aeb6'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 2400; i++) { const x = R() * w, y = R() * h, L = 30 + R() * 240; g.strokeStyle = R() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + L, y); g.stroke(); }
        const m = 0.07 * k; g.lineWidth = 5; g.strokeStyle = 'rgba(20,24,30,0.45)'; g.beginPath(); g.roundRect(m, m, w - 2 * m, h - 2 * m, 22); g.stroke();
        g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.roundRect(m + 5, m + 5, w - 2 * m - 10, h - 2 * m - 10, 18); g.stroke();
        for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const x = w * (0.2 + i * 0.15), y = h * (0.22 + j * 0.19); g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.arc(x, y, 0.03 * k, 0, 7); g.fill(); g.fillStyle = '#1b1f25'; g.beginPath(); g.arc(x, y, 0.021 * k, 0, 7); g.fill(); }
        g.fillStyle = 'rgba(52,58,68,0.6)'; g.font = '700 ' + Math.round(0.075 * k) + 'px ' + MONO; g.textAlign = 'left'; g.fillText('S4 2612', 0.17 * k, h - 0.13 * k);
      });
      const sm = new THREE.MeshStandardMaterial({ color: 0xaab0b8, metalness: 1, roughness: 0.35 }), tm = new THREE.MeshStandardMaterial({ map: lid, metalness: 1, roughness: 0.3 });
      add(new THREE.Mesh(new RoundedBoxGeometry(p.w, p.h, p.t, 2, 0.03), [sm, sm, sm, sm, tm, sm])).position.set(p.x, p.y, p.t / 2);
    }
  }
  const pins = add(new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: 0xd8b060, roughness: 0.3, metalness: 1 }), contacts.length));
  contacts.forEach(([x, y], i) => put(pins, i, x, y, 0.045, 0.022, 0.05, 0.03));
  return { group: G, info: { parts: parts.length, routed, failed, extra, ms: Math.round(performance.now() - t0) } };
}
