// 轿车剖面模型（单位约 0.5 m）：x 向前（画面右）、y 向上、z 朝向镜头。
// 车身是沿 x 放样出来的厚壳：有腰线、收窄的座舱和轮拱；近侧两扇门挖开，露出座椅、假人和气囊。
// 门槛、B 柱、车顶边都留着，开口一圈是往里收的斜边，看上去是一整块实心车身，而不是一层薄壳。
// 地板是有厚度的板，在轮拱处让开；车轮装在封闭的轮拱里。
// 车漆是金属漆加清漆层，反射一套“摄影棚”环境（渐变墙 + 灯带 + 顶部柔光箱），所以侧面有渐变、肩线上有高光。
import { THREE, V, newScene, keyLight, rimLight, canvasTex, RoundedBoxGeometry, haloSprite, rng, renderer, clamp, sm } from '../core.js';

export const CAR = { XF: 4.45, XR: -4.45, XS: 3.3, W: 3.6, WF: 2.5, WR: -2.75, RD: 0.62 };
const A = 0.7;      // 轮拱半径（以轮心为圆心）
const ZD = 0.6;     // 假人所在的 z
const TH = 0.1;     // 车身壳的厚度
const BEV = 0.1;    // 开口处斜边的宽度
const YB = 0.36;    // 门槛（车身下沿）高度
const YF = 0.5;     // 地板上表面
const ZW = 1.1;     // 轮拱内壁的 z（轮拱往车里鼓进来的位置）
const NJ = 31;      // 每个截面的点数：近侧 16 个（门槛 → 车顶中线）+ 远侧 15 个
const DOORS = [[-2.75, -1.1], [-0.96, 1.55]];   // 近侧后门、前门：后门的后缘在后轮拱顶上，B 柱在两扇门之间

// 过各控制点的平滑曲线（x 单调）
function curve(pts) {
  const n = pts.length, m = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); });
  return x => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

// 三根轮廓线：侧影中线高度（车顶、引擎盖、后备厢盖）、腰线高度、俯视半宽
const TOP = curve([[-4.45, 1.36], [-4.41, 1.7], [-4.2, 1.93], [-3.6, 2.03], [-3.15, 2.12], [-2.0, 2.86], [-0.8, 3.0], [0.45, 2.93], [1.9, 1.9], [3.3, 1.74], [4.1, 1.56], [4.45, 1.2]]);
const BELT = curve([[-4.45, 1.22], [-4.38, 1.56], [-4.1, 1.78], [-3.2, 1.9], [-1.5, 1.94], [0.5, 1.91], [1.9, 1.82], [3.3, 1.62], [4.1, 1.44], [4.45, 1.1]]);
const HALF = curve([[-4.45, 1.5], [-4.3, 1.68], [-3.8, 1.78], [-2.5, 1.8], [2.2, 1.8], [3.6, 1.77], [4.15, 1.66], [4.45, 1.42]]);
// 车身下沿：平时是门槛，轮拱处跟着轮拱走（轮心为圆心），车头车尾往上收
const bottom = x => {
  for (const xw of [CAR.WF, CAR.WR]) { const d = Math.abs(x - xw); if (d < A) return Math.max(YB, CAR.RD + Math.sqrt(A * A - d * d)); }
  return YB + 0.22 * sm(4.15, 4.45, Math.abs(x));
};

// x 处的截面：31 个 [z, y] 点，从近侧门槛往上到车顶中线，再沿远侧回到门槛
function section(x) {
  const w = HALF(x), ys = BELT(x), yb = bottom(x), yt = TOP(x), gh = Math.max(0, yt - 0.1 - ys), yte = ys + gh, k = clamp(gh / 0.35);
  const wr = w - 0.2 * (1 - k) - 0.12 * k - 0.44 * gh;   // 车顶边（引擎盖处是翼子板顶）的半宽：座舱比车身窄
  const lip = 0.3 - 0.16 * clamp((yb - YB) / 0.4);       // 门槛高 0.3；轮拱上方收成一条 0.14 的轮眉
  // 关键点 [z, y]：门槛下沿、门槛上沿、侧面中段、肩线、车顶边、车顶中线
  const K = [[w - 0.08, yb], [w + 0.02, yb + lip], [w + 0.03, yb + (ys - yb) * 0.62], [w, ys - 0.05 - 0.1 * (1 - k)], [wr, yte], [0, yt]];
  // 肩线、车顶边两处倒圆（二次贝塞尔），半径不超过相邻线段的一半
  const round = (a, b, c, r) => {
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), ra = Math.min(r, la * 0.45), rc = Math.min(r, lc * 0.45);
    const p0 = [b[0] + (a[0] - b[0]) * ra / la, b[1] + (a[1] - b[1]) * ra / la], p2 = [b[0] + (c[0] - b[0]) * rc / lc, b[1] + (c[1] - b[1]) * rc / lc], out = [];
    for (let q = 0; q < 4; q++) { const t = q / 3, u = 1 - t; out.push([u * u * p0[0] + 2 * u * t * b[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * b[1] + t * t * p2[1]]); }
    return out;
  };
  const r3 = round(K[2], K[3], K[4], 0.1 + 0.05 * (1 - k)), r4 = round(K[3], K[4], K[5], 0.13), e3 = r3[3], s4 = r4[0];
  const mid = t => [e3[0] + (s4[0] - e3[0]) * t, e3[1] + (s4[1] - e3[1]) * t];
  const crown = z => [z, yte + (yt - yte) * (1 - (z / wr) * (z / wr))];
  // 车窗上沿在侧面的 82% 处：上面留一条厚实的车顶边
  const half = [K[0], K[1], K[2], ...r3, mid(1 / 3), mid(0.82), ...r4, crown(0.62 * wr), crown(0.3 * wr), crown(0)];
  const full = half.slice(); for (let j = 14; j >= 0; j--) full.push([-half[j][0], half[j][1]]);
  return full;
}

// 站位：材质分界处必须有的 + 轮拱处加密 + 均匀的
const xs = (() => {
  const out = [CAR.XR, -4.41, -4.2, -4.15, -3.15, -2.75, -1.1, -0.96, 0.5, 1.55, 1.85, 3.3, 4.0, 4.15, 4.3, CAR.XF];
  const add = (list, eps) => { for (const x of list) if (out.every(y => Math.abs(x - y) > eps)) out.push(x); };
  const arch = []; for (const xw of [CAR.WF, CAR.WR]) for (let q = 0; q <= 20; q++) arch.push(xw - A * Math.cos(Math.PI * q / 20));
  const uni = []; for (let x = CAR.XR + 0.1; x < CAR.XF; x += 0.115) uni.push(x);
  add(arch.sort((a, b) => a - b), 0.008); add(uni, 0.02);
  return out.sort((a, b) => a - b);
})();

// 每一格车身用什么材质（null = 挖掉）。x 是这一格的中点，j 是截面上的第几格（0–29）
const inDoor = x => DOORS.some(([a, b]) => x > a && x < b);
const cellMat = (x, j) => {
  if (j >= 1 && j <= 7 && inDoor(x)) return null;                                                                // 近侧两扇门挖开：门槛（j=0）和车顶边（j≥8）留着
  if (j >= 13 && j <= 16 && ((x > 0.5 && x < 1.85) || (x > -3.15 && x < -2.05))) return 'glass';                  // 前、后挡风玻璃
  if (j >= 21 && j <= 23 && x > -2.75 && x < 1.55 && !(x > -1.1 && x < -0.96)) return 'glass';                    // 远侧车窗（B 柱留车身色）
  if (((j >= 3 && j <= 8) || (j >= 21 && j <= 26)) && x > 4.0) return 'lamp';                                     // 前灯
  if (((j >= 3 && j <= 6) || (j >= 23 && j <= 26)) && x < -4.15) return 'tail';                                    // 尾灯
  return 'paint';
};

// 车身厚壳：外表面 + 沿法线往里偏移一个壁厚的内表面 + 开口处往里收的斜边
function buildShell() {
  const NX = xs.length, N = NX * NJ, P = xs.map(section), pos = [];
  for (let i = 0; i < NX; i++) for (let j = 0; j < NJ; j++) pos.push(xs[i], P[i][j][1], P[i][j][0]);
  const full = [], keep = [];
  for (let i = 0; i < NX - 1; i++) for (let j = 0; j < NJ - 1; j++) {
    const a = i * NJ + j, b = a + NJ, c = a + 1, d = b + 1, m = cellMat((xs[i] + xs[i + 1]) / 2, j);
    full.push(a, b, c, b, d, c); if (m) keep.push([m, i, j]);
  }
  // 法线按完整的网格算（挖掉的部分也算），内壳才不会在开口处翘边
  const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); ng.setIndex(full); ng.computeVertexNormals();
  const n0 = ng.attributes.normal.array;
  const inGrid = (i, j) => i >= 0 && i < NX - 1 && j >= 0 && j < NJ - 1;
  const has = (i, j) => inGrid(i, j) && cellMat((xs[i] + xs[i + 1]) / 2, j) !== null;
  const cellC = (i, j) => { const a = P[i][j], b = P[i + 1][j], c = P[i][j + 1], d = P[i + 1][j + 1]; return [(xs[i] + xs[i + 1]) / 2, (a[1] + b[1] + c[1] + d[1]) / 4, (a[0] + b[0] + c[0] + d[0]) / 4]; };
  // 内壳：整体往里偏移一个壁厚；贴着开口的那一圈顶点，再朝开口方向让出一个斜边
  for (let i = 0; i < NX; i++) for (let j = 0; j < NJ; j++) {
    const v = i * NJ + j; let sx = 0, sy = 0;
    for (const [ci, cj] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) if (inGrid(ci, cj) && !has(ci, cj)) { sx += ci - i + 0.5; sy += cj - j + 0.5; }
    let dy = 0, dz = 0;
    if (sy) { const j0 = Math.max(0, j - 1), j1 = Math.min(NJ - 1, j + 1), tz = P[i][j1][0] - P[i][j0][0], ty = P[i][j1][1] - P[i][j0][1], L = Math.hypot(tz, ty) || 1; dy = Math.sign(sy) * BEV * ty / L; dz = Math.sign(sy) * BEV * tz / L; }
    pos.push(pos[v * 3] - TH * n0[v * 3] + (sx ? Math.sign(sx) * BEV : 0), pos[v * 3 + 1] - TH * n0[v * 3 + 1] + dy, pos[v * 3 + 2] - TH * n0[v * 3 + 2] + dz);
  }
  // 车头车尾封口（中心点放在下沿的高度，封口才是完整的一片）
  for (const i of [0, NX - 1]) {
    let cy = Infinity; for (let j = 0; j < NJ; j++) cy = Math.min(cy, pos[(i * NJ + j) * 3 + 1]);
    pos.push(xs[i], cy, 0);
  }
  const idx = { paint: [], glass: [], lamp: [], tail: [], inner: [], inglass: [] }, quads = [];
  // 斜边：用自己的顶点（自己的法线），正面朝向被挖掉的那一格 d
  const rim = (p, q, d) => {
    const o = pos.length / 3, px = pos[p * 3], py = pos[p * 3 + 1], pz = pos[p * 3 + 2];
    const ux = pos[q * 3] - px, uy = pos[q * 3 + 1] - py, uz = pos[q * 3 + 2] - pz, vx = pos[(p + N) * 3] - px, vy = pos[(p + N) * 3 + 1] - py, vz = pos[(p + N) * 3 + 2] - pz;
    if ((uy * vz - uz * vy) * d[0] + (uz * vx - ux * vz) * d[1] + (ux * vy - uy * vx) * d[2] < 0) { const t = p; p = q; q = t; }
    for (const v of [p, q, p + N, q + N]) pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
    quads.push(o); idx.paint.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  // 车身下沿那一圈：朝下；轮拱处朝向轮心
  const down = (i, j) => { const c = cellC(i, j), xw = Math.abs(c[0] - CAR.WF) < A ? CAR.WF : Math.abs(c[0] - CAR.WR) < A ? CAR.WR : null; return xw === null ? [0, -1, 0] : [xw - c[0], CAR.RD - c[1], 0]; };
  for (const [m, i, j] of keep) {
    const a = i * NJ + j, b = a + NJ, c = a + 1, d = b + 1, cc = cellC(i, j);
    idx[m].push(a, b, c, b, d, c);
    idx[m === 'glass' ? 'inglass' : 'inner'].push(a + N, c + N, b + N, b + N, c + N, d + N);
    if (!has(i, j - 1)) rim(a, b, down(i, j)); if (!has(i, j + 1)) rim(c, d, inGrid(i, j + 1) ? sub(cellC(i, j + 1), cc) : down(i, j));
    if (!has(i - 1, j)) rim(a, c, inGrid(i - 1, j) ? sub(cellC(i - 1, j), cc) : [-1, 0, 0]);
    if (!has(i + 1, j)) rim(b, d, inGrid(i + 1, j) ? sub(cellC(i + 1, j), cc) : [1, 0, 0]);
  }
  for (let j = 0; j < NJ - 1; j++) { idx.paint.push(N * 2, j, j + 1); idx.paint.push(N * 2 + 1, (NX - 1) * NJ + j + 1, (NX - 1) * NJ + j); }
  const geo = new THREE.BufferGeometry(), index = [], nor = new Float32Array(pos.length);
  ['paint', 'glass', 'lamp', 'tail', 'inner', 'inglass'].forEach((key, mi) => { geo.addGroup(index.length, idx[key].length, mi); for (const v of idx[key]) index.push(v); });
  for (let q = 0; q < N * 3; q++) { nor[q] = n0[q]; nor[N * 3 + q] = -n0[q]; }
  nor[N * 6] = -1; nor[N * 6 + 3] = 1;
  const quadNormals = (pa, na) => {
    for (const o of quads) {
      const x0 = pa[o * 3], y0 = pa[o * 3 + 1], z0 = pa[o * 3 + 2], ux = pa[o * 3 + 3] - x0, uy = pa[o * 3 + 4] - y0, uz = pa[o * 3 + 5] - z0, vx = pa[o * 3 + 6] - x0, vy = pa[o * 3 + 7] - y0, vz = pa[o * 3 + 8] - z0;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz) || 1;
      for (let q = 0; q < 4; q++) { na[(o + q) * 3] = nx / L; na[(o + q) * 3 + 1] = ny / L; na[(o + q) * 3 + 2] = nz / L; }
    }
  };
  quadNormals(pos, nor);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(index);
  return { geo, ng, nor: geo.attributes.normal, N, quads, quadNormals };
}

// 摄影棚环境：四周是下暗上灰、地平线附近最亮的渐变墙；顶部一块柔光箱；相机一侧和远侧各一条灯带
function carEnv() {
  const s = new THREE.Scene(), C = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
  const quad = (w, h, p, rot, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(...p); m.rotation.set(...rot); s.add(m); };
  const lit = (c, k) => new THREE.MeshBasicMaterial({ color: C(c, k), side: THREE.DoubleSide });
  const grad = canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#101010'); gr.addColorStop(0.42, '#b0b0b0'); gr.addColorStop(0.6, '#707070'); gr.addColorStop(1, '#404040'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
  const wall = (k, p, rot) => quad(140, 64, p, rot, new THREE.MeshBasicMaterial({ map: grad, color: C(0x9fbcff, k), side: THREE.DoubleSide }));
  quad(140, 140, [0, -8, 0], [-Math.PI / 2, 0, 0], lit(0x2a3038, 0.25));                 // 地面
  wall(1.0, [0, 10, 44], [0, Math.PI, 0]);                                               // 相机一侧的墙：车身侧面反射它
  wall(0.5, [0, 10, -44], [0, 0, 0]);                                                    // 远侧墙：车顶、引擎盖反射它
  wall(0.35, [-44, 10, 0], [0, Math.PI / 2, 0]); wall(0.35, [44, 10, 0], [0, -Math.PI / 2, 0]);
  quad(120, 1.6, [0, 12, 43.5], [0, Math.PI, 0], lit(0xffffff, 3.2));                        // 相机一侧的灯带：落在肩线上
  quad(120, 6, [0, 3, -43.5], [0, 0, 0], lit(0xcfe0ff, 0.45));                            // 远侧地平线灯带：顶面发亮
  const soft = canvasTex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(0.6, '#aaa'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
  quad(70, 50, [0, 40, 4], [Math.PI / 2, 0, 0], new THREE.MeshBasicMaterial({ map: soft, color: C(0xffffff, 0.8), side: THREE.DoubleSide }));   // 顶部柔光箱
  return new THREE.PMREMGenerator(renderer).fromScene(s, 0.02).texture;
}

export function buildCar() {
  const S = newScene(0.45), P = { S, group: new THREE.Group() }, g = P.group; S.add(g);
  S.fog = new THREE.Fog(0x101318, 30, 70);
  const env = carEnv();
  const mPaint = new THREE.MeshPhysicalMaterial({ color: 0x2c66ad, metalness: 0.85, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.06, envMap: env, envMapIntensity: 1.25 });
  const mGlass = new THREE.MeshPhysicalMaterial({ color: 0x060a11, metalness: 0.3, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, envMap: env, envMapIntensity: 1.4 });
  const mInner = new THREE.MeshStandardMaterial({ color: 0x1e3a5c, roughness: 0.6, metalness: 0.1 });        // 车身内侧：比车漆暗的蓝，车里看起来是实心车身掏出来的
  const mInGlass = new THREE.MeshStandardMaterial({ color: 0x090c12, roughness: 0.3, metalness: 0.4 });      // 从车里看到的远侧车窗
  const mLamp = new THREE.MeshStandardMaterial({ color: 0xe8f0ff, emissive: 0xcfe0ff, emissiveIntensity: 1.5, roughness: 0.25, metalness: 0.2 });
  const mTail = new THREE.MeshStandardMaterial({ color: 0x4a0808, emissive: 0xff2414, emissiveIntensity: 1.3, roughness: 0.3 });
  const shell = buildShell(), body = new THREE.Mesh(shell.geo, [mPaint, mGlass, mLamp, mTail, mInner, mInGlass]);
  body.castShadow = body.receiveShadow = true; g.add(body);
  const f0 = Float32Array.from(shell.geo.attributes.position.array); P.crush = 0;

  // 车轮：轮胎是车削出来的圆环截面，轮辋是五组双辐条，里面有刹车盘和红色卡钳
  // 轮拱是封闭的：上半圈内衬 + 里侧内壁（一直挡到门槛高度），从轮子缝里看不到车里
  const mTire = new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.88, metalness: 0.05, side: THREE.DoubleSide });
  const mRim = new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.26, metalness: 0.95, envMap: env, envMapIntensity: 1.1, side: THREE.DoubleSide });
  const mBrake = new THREE.MeshStandardMaterial({ color: 0x4b5058, roughness: 0.5, metalness: 0.8 }), mCali = new THREE.MeshStandardMaterial({ color: 0xc22a1e, roughness: 0.4, metalness: 0.3 });
  const mWell = new THREE.MeshStandardMaterial({ color: 0x101317, roughness: 0.9, side: THREE.DoubleSide });
  const mHump = new THREE.MeshStandardMaterial({ color: 0x243a57, roughness: 0.7, metalness: 0.05, side: THREE.DoubleSide });   // 轮拱鼓进车里的那一块，和车身内侧同色
  const tireGeo = new THREE.LatheGeometry([[0.36, -0.2], [0.5, -0.23], [0.58, -0.21], [0.62, -0.13], [0.62, 0.13], [0.58, 0.21], [0.5, 0.23], [0.36, 0.2]].map(([r, y]) => new THREE.Vector2(r, y)), 48);
  const RL = A - 0.012, ZO = 1.7;
  P.wheels = [];
  for (const [x, front] of [[CAR.WF, 1], [CAR.WR, 0]]) for (const sz of [1, -1]) {
    const w = new THREE.Group(); w.position.set(x, CAR.RD, sz * (CAR.W / 2 - 0.3)); g.add(w);
    const spin = new THREE.Group(); w.add(spin);
    const tire = new THREE.Mesh(tireGeo, mTire); tire.rotation.x = Math.PI / 2; tire.castShadow = true; spin.add(tire);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.38, 40, 1, true), mRim); barrel.rotation.x = Math.PI / 2; spin.add(barrel);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.31, 40), mBrake); disc.position.z = sz * 0.05; if (sz < 0) disc.rotation.y = Math.PI; spin.add(disc);
    for (let q = 0; q < 5; q++) for (const o of [-0.12, 0.12]) { const a = q * Math.PI * 2 / 5 + o, sp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.04), mRim); sp.position.set(Math.sin(a) * 0.2, Math.cos(a) * 0.2, sz * 0.17); sp.rotation.z = -a; spin.add(sp); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.06, 24), mRim); hub.rotation.x = Math.PI / 2; hub.position.z = sz * 0.18; spin.add(hub);
    const cali = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.09), mCali); cali.position.set(-0.2, 0.16, sz * 0.09); w.add(cali);
    P.wheels.push({ w, spin, x0: x, front, sz });
    const well = new THREE.Mesh(new THREE.CylinderGeometry(RL, RL, ZO - ZW, 32, 1, true, Math.PI / 2, Math.PI), mWell); well.rotation.x = Math.PI / 2; well.position.set(x, CAR.RD, sz * (ZW + ZO) / 2); g.add(well);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(RL, 32, 0, Math.PI), mWell); cap.position.set(x, CAR.RD, sz * ZW); g.add(cap);
    const low = new THREE.Mesh(new THREE.PlaneGeometry(RL * 2, CAR.RD - YB), mWell); low.position.set(x, (CAR.RD + YB) / 2, sz * ZW); g.add(low);
    const hump = new THREE.Mesh(new THREE.CylinderGeometry(RL + 0.05, RL + 0.05, 1.62 - ZW, 32, 1, true, Math.PI / 2, Math.PI), mHump); hump.rotation.x = Math.PI / 2; hump.position.set(x, CAR.RD, sz * (ZW + 1.62) / 2); g.add(hump);
    const hcap = new THREE.Mesh(new THREE.CircleGeometry(RL + 0.05, 32, 0, Math.PI), mHump); hcap.position.set(x, CAR.RD, sz * (ZW - 0.01)); g.add(hcap);
  }

  // 车内：地板（有厚度，轮拱处让开）、远侧门内板、仪表台、中控台、座椅、方向盘
  const mSeat = new THREE.MeshStandardMaterial({ color: 0x3b4350, roughness: 0.6, metalness: 0.05 }), mDark = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.7 }), mDash = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.5, metalness: 0.1 });
  const mTrim = new THREE.MeshStandardMaterial({ color: 0x2a4263, roughness: 0.65, metalness: 0.1 });
  const rbox = (mat, w, h, d, x, y, z, r = 0.06, parent = g, rz = 0) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002)), mat); m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const box = (mat, x0, x1, y0, y1, z0, z1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, Math.abs(z1 - z0)), mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  box(mDark, -3.45, 1.75, YF - 0.12, YF, -ZW, ZW);                                    // 地板中段（两个轮拱之间）
  for (const s of [1, -1]) box(mDark, -2.0, 1.75, YF - 0.12, YF, s * ZW, s * 1.62);    // 地板两侧：只铺到轮拱前面，不碰车轮
  for (const [x0, x1] of [[-2.7, -1.16], [-0.9, 1.5]]) { rbox(mTrim, x1 - x0, 0.95, 0.05, (x0 + x1) / 2, 1.2, -1.64, 0.02); rbox(mDark, (x1 - x0) * 0.55, 0.09, 0.13, (x0 + x1) / 2, 1.3, -1.58, 0.03); }   // 远侧门内板 + 扶手
  rbox(mDash, 0.66, 0.56, 3.3, 1.4, 1.46, 0, 0.14);                                    // 仪表台
  rbox(mDash, 0.34, 0.16, 0.56, 1.12, 1.78, ZD, 0.07);                                 // 仪表罩
  rbox(mDark, 1.3, 0.34, 0.36, 0.35, 0.7, 0, 0.06);                                    // 中控台
  for (const z of [ZD, -0.75]) { rbox(mDark, 0.74, 0.26, 0.9, -0.1, 0.64, z, 0.04); rbox(mSeat, 0.86, 0.2, 1.04, -0.08, 0.86, z, 0.08); rbox(mSeat, 0.2, 1.14, 1.0, -0.62, 1.42, z, 0.09, g, 0.2); rbox(mSeat, 0.14, 0.28, 0.46, -0.8, 2.13, z, 0.06, g, 0.2); }
  rbox(mSeat, 0.72, 0.2, 2.16, -2.2, 0.86, 0, 0.08); rbox(mSeat, 0.2, 1.05, 2.16, -2.78, 1.4, 0, 0.09, g, 0.25);   // 后排
  for (const z of [-0.62, 0.62]) rbox(mSeat, 0.13, 0.24, 0.42, -2.94, 2.05, z, 0.05, g, 0.25);
  const sw = new THREE.Group(); sw.position.set(0.8, 1.7, ZD); sw.rotation.z = -0.35; g.add(sw);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.032, 12, 48), mDash); wheel.rotation.y = Math.PI / 2; sw.add(wheel);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.46, 12), mDash); col.rotation.z = Math.PI / 2; col.position.x = 0.23; sw.add(col);
  for (const a of [0, 2.2, -2.2]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.27, 0.045), mDash); sp.position.set(0, Math.cos(a) * 0.135, Math.sin(a) * 0.135); sp.rotation.x = a; sw.add(sp); }
  const cab = new THREE.PointLight(0xfff0d8, 4, 7, 2); cab.position.set(0.3, 2.3, 1.7); g.add(cab);

  // 假人：腿不动，上身绕髋部转
  const mDum = new THREE.MeshPhysicalMaterial({ color: 0xe08a3c, roughness: 0.55, metalness: 0.05, clearcoat: 0.3, emissive: 0x3a1c08, emissiveIntensity: 0.6 }), mHead = new THREE.MeshPhysicalMaterial({ color: 0xd8ccb4, roughness: 0.55, metalness: 0.05, clearcoat: 0.2, emissive: 0x2a251c, emissiveIntensity: 0.6 });
  const limb = (parent, mat, a, b, r) => { const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CapsuleGeometry(r, d.length(), 6, 14), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize()); m.castShadow = true; parent.add(m); return m; };
  limb(g, mDum, V(-0.18, 1.12, ZD), V(0.52, 1.26, ZD), 0.12); limb(g, mDum, V(0.52, 1.26, ZD), V(0.98, 0.86, ZD), 0.09); rbox(mDum, 0.3, 0.1, 0.16, 1.08, 0.8, ZD, 0.04);
  const piv = new THREE.Group(); piv.position.set(-0.22, 1.12, ZD); g.add(piv); P.piv = piv;
  rbox(mDum, 0.3, 0.86, 0.44, 0, 0.45, 0, 0.09, piv);
  const head = new THREE.Group(); head.position.set(0, 0.95, 0); piv.add(head); P.head = head;
  limb(head, mDum, V(0, -0.05, 0), V(0, 0.1, 0), 0.07);
  const hm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 28, 20), mHead); hm.position.set(0.02, 0.26, 0); hm.castShadow = true; head.add(hm);
  P.arms = [];
  for (const s of [-1, 1]) {   // 手臂绕肩转：气囊弹出时手从方向盘上滑下来
    const a = new THREE.Group(); a.position.set(0.02, 0.78, s * 0.25); piv.add(a);
    limb(a, mDum, V(0, 0, 0), V(0.5, -0.36, s * 0.02), 0.07); limb(a, mDum, V(0.5, -0.36, s * 0.02), V(1.06, -0.42, -s * 0.05), 0.06); P.arms.push(a);
  }
  // 气囊
  const mBag = new THREE.MeshPhysicalMaterial({ color: 0xf1eee6, roughness: 0.8, metalness: 0, clearcoat: 0, emissive: 0x6a665c, emissiveIntensity: 0.45 });
  P.bag = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), mBag); P.bag.position.set(0.36, 1.93, ZD); P.bag.scale.setScalar(0.001); P.bag.castShadow = true; g.add(P.bag);
  // 芯片标记 + 触发信号线（从芯片到气囊）
  P.chip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.12), new THREE.MeshBasicMaterial({ color: 0x8fe6ff, toneMapped: false })); P.chip.position.set(1.4, 1.12, 1.0); g.add(P.chip);
  P.glow = haloSprite(0x5fd0ff, 0.3); P.glow.scale.setScalar(0.9); P.glow.position.copy(P.chip.position); P.glow.material.depthTest = false; P.glow.renderOrder = 10; g.add(P.glow);
  P.curve = new THREE.CatmullRomCurve3([V(1.4, 1.12, 1.0), V(1.52, 1.3, 0.95), V(1.46, 1.62, 0.85), V(1.15, 1.7, 0.7), V(0.86, 1.7, ZD)]);
  P.wire = new THREE.Mesh(new THREE.TubeGeometry(P.curve, 60, 0.018, 8), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, toneMapped: false, depthTest: false })); P.wire.renderOrder = 9; g.add(P.wire);
  P.pulse = haloSprite(0xffe2a0, 0); P.pulse.scale.setScalar(0.55); P.pulse.material.depthTest = false; P.pulse.renderOrder = 11; g.add(P.pulse);
  // 碎片（世界坐标里飞，不跟着车走）
  const r = rng(77); P.deb = [];
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.05 + r() * 0.1, 0.03 + r() * 0.05, 0.05 + r() * 0.1), i % 3 ? mPaint : mGlass); m.visible = false; m.castShadow = true; S.add(m);
    const p = V(CAR.XF - 0.1 - r() * 0.5, 0.7 + r() * 0.9, (r() < 0.5 ? -1 : 1) * (1.2 + r() * 0.6)), v = V(-0.5 - r() * 3.2, 1 + r() * 4, (r() - 0.5) * 5);
    P.deb.push({ m, p, v, w: V(r() * 14 - 7, r() * 14 - 7, r() * 14 - 7), tl: (v.y + Math.sqrt(v.y * v.y + 24 * (p.y - 0.03))) / 12 });
  }
  P.spark = haloSprite(0xffd9a0, 0); P.spark.material.depthTest = false; P.spark.renderOrder = 12; S.add(P.spark);
  // 障碍物（混凝土墩 + 黄黑警示条）和路面
  const Xb = 6.0;
  const conc = canvasTex(512, 512, (c, w, h) => { c.fillStyle = '#7d828b'; c.fillRect(0, 0, w, h); const q = rng(5); for (let i = 0; i < 5000; i++) { c.fillStyle = q() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)'; c.fillRect(q() * w, q() * h, 2 + q() * 4, 2 + q() * 4); } });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.4, 5), new THREE.MeshStandardMaterial({ map: conc, roughness: 0.92, metalness: 0.05 })); bar.position.set(Xb + 0.5, 1.2, 0); bar.castShadow = bar.receiveShadow = true; S.add(bar);
  const stripes = canvasTex(512, 512, (c, w, h) => { c.fillStyle = '#e8b530'; c.fillRect(0, 0, w, h); c.fillStyle = '#17181b'; for (let i = -h; i < w; i += 128) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 0); c.lineTo(i + 64 + h, h); c.lineTo(i + h, h); c.closePath(); c.fill(); } });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.4), new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.7 })); face.rotation.y = -Math.PI / 2; face.position.set(Xb - 0.006, 1.2, 0); S.add(face);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(160, 90), new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.95, metalness: 0.05 })); road.rotation.x = -Math.PI / 2; road.position.set(-10, 0, -15); road.receiveShadow = true; S.add(road);
  for (let i = 0; i < 16; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.012, 0.14), new THREE.MeshBasicMaterial({ color: 0x7c8696 })); d.position.set(-30 + i * 2.6, 0.008, 3.1); S.add(d); }
  keyLight(S, V(-4, 12, 16), 2.4, 16); rimLight(S, V(10, 6, -12), 0x8fb4ff, 1.4); S.add(new THREE.HemisphereLight(0x9aa6bc, 0x15120f, 0.4));

  // crush：前部溃缩 0–1；lean / nod：假人上身和头的转角；bag：气囊大小；sig / pu：触发信号亮度与脉冲位置；tau：撞击后经过的时间
  P.set = ({ x, y, pitch, crush, spin, lean, nod, arm, bag, press, sig, pu, glow, tau, x0 }) => {
    g.position.set(x, y, 0); g.rotation.z = pitch;
    if (crush !== P.crush) {
      const p = shell.geo.attributes.position, a = p.array, N = shell.N;
      for (let i = 0; i < p.count; i++) {
        const ox = f0[i * 3], oy = f0[i * 3 + 1], oz = f0[i * 3 + 2]; if (ox <= CAR.XS) continue;
        const u = clamp((ox - CAR.XS) / (CAR.XF - CAR.XS)), top = oy > 1.0 ? 1 : 0.2;
        a[i * 3] = CAR.XS + (ox - CAR.XS) * (1 - 0.5 * crush); a[i * 3 + 1] = oy + crush * (0.36 * Math.sin(Math.PI * Math.min(1, u * 1.1)) + 0.05 * Math.sin(oz * 5 + ox * 9)) * top;
      }
      p.needsUpdate = true;
      const np = shell.ng.attributes.position; np.array.set(a.subarray(0, N * 3)); np.needsUpdate = true; shell.ng.computeVertexNormals();
      const nn = shell.ng.attributes.normal.array, na = shell.nor.array;
      for (let q = 0; q < N * 3; q++) { na[q] = nn[q]; na[N * 3 + q] = -nn[q]; }
      shell.quadNormals(a, na); shell.nor.needsUpdate = true; P.crush = crush;
    }
    for (const wh of P.wheels) { wh.spin.rotation.z = -spin / CAR.RD; if (wh.front) { wh.w.position.x = wh.x0 - 0.08 * crush; wh.w.rotation.x = wh.sz * 0.2 * crush; } }
    P.piv.rotation.z = lean; P.head.rotation.z = nod; for (const a of P.arms) a.rotation.z = -arm;
    const b = Math.max(0.001, bag); P.bag.scale.set(0.44 * b * (1 - 0.2 * press), 0.5 * b * (1 - 0.06 * press), 0.55 * b); P.bag.position.set(0.36 - 0.02 * press, 1.93 - 0.1 * press, ZD);
    P.wire.material.opacity = sig; P.glow.material.opacity = glow;
    P.pulse.position.copy(P.curve.getPointAt(pu)); P.pulse.material.opacity = tau > 0 ? Math.sin(Math.PI * pu) : 0;
    for (const d of P.deb) {
      if (tau < 0) { d.m.visible = false; continue; }
      const tt = Math.min(tau, d.tl), e = tau > d.tl ? 1 - Math.exp(-(tau - d.tl) * 5) : 0;
      d.m.visible = true; d.m.position.set(x0 + d.p.x + d.v.x * (tt + 0.12 * e), Math.max(0.03, d.p.y + d.v.y * tt - 6 * tt * tt), d.p.z + d.v.z * tt * (1 - 0.5 * e)); d.m.rotation.set(d.w.x * tt, d.w.y * tt, d.w.z * tt);
    }
    P.spark.position.set(x0 + CAR.XF, 1.0, 1.7); P.spark.material.opacity = tau >= 0 ? Math.exp(-tau * 10) : 0; P.spark.scale.setScalar(2.5 + 3 * Math.max(0, tau));
  };
  P.set({ x: 0, y: 0, pitch: 0, crush: 0, spin: 0, lean: 0.2, nod: 0, arm: 0, bag: 0, press: 0, sig: 0, pu: 0, glow: 0.3, tau: -1, x0: 0 });
  return P;
}
