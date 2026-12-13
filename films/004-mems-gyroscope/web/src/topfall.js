// 陀螺减速、歪倒、侧躺滚停的刚体仿真（收尾镜头用）
// 单位：陀螺模型单位（最大半径 1，尖端在原点，+y 是对称轴）、秒。纯 JS，不依赖 three.js：build() 时算一遍，draw(t) 时按时间取样
//
// 模型：轴对称刚体，质量、质心、转动惯量由回转轮廓数值积分得到
//   接触：尖端小球、轮缘最低点、柄顶小球、横柄两端小球；法向力是弹簧 + 阻尼（只推不拉），摩擦力是正则化的库仑摩擦
//   耗散：自转按指数衰减（空气阻力 + 轴尖摩擦）；有接触时有滚动阻力矩
//   积分：半隐式欧拉（先更新速度、再更新位置和角动量），dt = 1/5000 秒
// 画出来的结果：自转越慢，进动越快、轴歪得越厉害；过了临界转速就倒，轮缘着地后绕着柄顶滚一小段，停下

// 机身轮廓：[半径, 高度]，从尖端到穹顶（models/top.js 用它建回转体）
export function topProfile() {
  const R = 1, H1 = 1.0, H2 = 0.6, P = 0.62, d = 0.06, dd = 0.05, pts = [];
  const ya = H1 - d, ra = R * Math.pow(ya / H1, P), phib = Math.asin(dd / H2), rb = R * Math.cos(phib), yb = H1 + dd;
  const ma = P * R / H1 * Math.pow(ya / H1, P - 1), mb = -Math.tan(phib) * R / H2;        // 两段曲线在接缝处的 dr/dy
  const yc = (rb - ra + ma * ya - mb * yb) / (ma - mb), rc = ra + ma * (yc - ya);           // 两条切线的交点 = 圆角的控制点
  for (let i = 0; i <= 70; i++) { const y = ya * Math.pow(i / 70, 1.6); pts.push([R * Math.pow(y / H1, P), y]); }
  for (let i = 1; i < 8; i++) { const u = i / 8, q = (1 - u) * (1 - u); pts.push([q * ra + 2 * u * (1 - u) * rc + u * u * rb, q * ya + 2 * u * (1 - u) * yc + u * u * yb]); }
  const phiEnd = Math.acos(0.13 / R);
  for (let i = 0; i <= 60; i++) { const ph = phib + (phiEnd - phib) * i / 60; pts.push([R * Math.cos(ph), H1 + H2 * Math.sin(ph)]); }
  return pts;
}

// 质量 m、质心高度 l（离尖端）、转动惯量 I1（过质心、垂直于对称轴）和 I3（绕对称轴）。密度取 1
export function topMass() {
  let m = 0, my = 0, I3 = 0, I1t = 0;   // I1t：过尖端、垂直于对称轴的转动惯量
  const add = (dm, y, i3, i1) => { m += dm; my += dm * y; I3 += i3; I1t += i1 + dm * y * y; };
  const pts = topProfile();
  for (let i = 1; i < pts.length; i++) {
    const [r0, y0] = pts[i - 1], [r1, y1] = pts[i], h = y1 - y0;
    if (h <= 0) continue;
    for (let k = 0; k < 8; k++) { const u = (k + 0.5) / 8, r = r0 + (r1 - r0) * u; add(Math.PI * r * r * h / 8, y0 + h * u, 0.5 * Math.PI * r ** 4 * h / 8, 0.25 * Math.PI * r ** 4 * h / 8); }
  }
  const cyl = (r, y0, y1) => add(Math.PI * r * r * (y1 - y0), (y0 + y1) / 2, 0.5 * Math.PI * r ** 4 * (y1 - y0), Math.PI * r ** 4 * (y1 - y0) / 4 + Math.PI * r * r * (y1 - y0) ** 3 / 12);
  const ball = (r, y) => add(4 / 3 * Math.PI * r ** 3, y, 0.4 * 4 / 3 * Math.PI * r ** 5, 0.4 * 4 / 3 * Math.PI * r ** 5);
  cyl(0.13, 1.56, 2.54); ball(0.15, 2.55); ball(0.175, 2.3); ball(0.085, 2.3);
  const mr = Math.PI * 0.042 ** 2 * 1.5; add(mr, 2.3, mr * 1.5 ** 2 / 12, mr * 1.5 ** 2 / 12);   // 横柄
  const l = my / m;
  return { m, l, I1: I1t - m * l * l, I3 };
}

// 四元数 [x, y, z, w] → 3×3 旋转矩阵（行主序）
function rotM(q, R) {
  const [x, y, z, w] = q;
  R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w);
  R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w);
  R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y);
}
const mul = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// 仿真。返回 { dt, X, Q, diag, tHit, tRest }：
//   X / Q：按采样间隔存的质心位置和姿态四元数（Q 已含自转）；diag：每 0.05 秒一条 [倾角°, 自转 rad/s, 轮缘是否着地, 柄顶是否着地]
//   tHit：轮缘第一次着地的时刻；tRest：此后角速度第一次降到阈值以下的时刻（都是仿真时间，秒）
// o：g 重力；w0 初始自转；tilt0 初始倾角；Ts 自转衰减的时间常数；mu / muRim 尖端 / 轮缘的摩擦系数；cr / cR 滚动阻力的粘性 / 库仑系数
export function simulate(o = {}) {
  const { g = 2.6, w0 = 10, tilt0 = 0.09, Ts = 2.2, mu = 0.05, muRim = 0.3, kN = 2e4, cN = 250, vEps = 0.03, cr = 0.03, cR = 0.06, dur = 5, dt = 2e-4, every = 8, floorY = 0, probe = null } = o;
  const { m, l, I1, I3 } = topMass();
  // 初始姿态：轴朝 +x 方向歪 tilt0，自转角 psi0
  const psi0 = 0.6, ct = Math.cos(tilt0 / 2), st = Math.sin(tilt0 / 2);
  const qa = [st, 0, 0, ct], qb = [0, Math.sin(psi0 / 2), 0, Math.cos(psi0 / 2)];
  let q = [qa[3] * qb[0] + qa[0] * qb[3] + qa[1] * qb[2] - qa[2] * qb[1], qa[3] * qb[1] - qa[0] * qb[2] + qa[1] * qb[3] + qa[2] * qb[0], qa[3] * qb[2] + qa[0] * qb[1] - qa[1] * qb[0] + qa[2] * qb[3], qa[3] * qb[3] - qa[0] * qb[0] - qa[1] * qb[1] - qa[2] * qb[2]];
  const R = new Array(9);
  rotM(q, R);
  const ax0 = [R[1], R[4], R[7]], prec = m * g * l / (I3 * w0);   // 初始进动角速度：慢进动近似
  let X = mul(R, [0, l, 0]), V = [0, 0, 0], w = [ax0[0] * w0, ax0[1] * w0 + prec, ax0[2] * w0];
  const J = (v, k) => { const b = [R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]]; return mul(R, [b[0] * k[0], b[1] * k[1], b[2] * k[2]]); };
  let L = J(w, [I1, I3, I1]);
  const n = Math.round(dur / dt), Xs = [], Qs = [], diag = [];
  let tHit = -1, tRest = -1;
  const RT = 0.02, RR = 0.03;   // 尖端小球、轮缘小球的半径
  for (let i = 0; i <= n; i++) {
    const t = i * dt;
    rotM(q, R);
    const a = [R[1], R[4], R[7]];
    // 接触点（相对质心的位置、球半径、摩擦系数）
    const cs = [[mul(R, [0, RT - l, 0]), RT, mu], [mul(R, [0, 2.55 - l, 0]), 0.15, muRim], [mul(R, [0.75, 2.3 - l, 0]), 0.085, muRim], [mul(R, [-0.75, 2.3 - l, 0]), 0.085, muRim]];
    const dl = Math.hypot(a[0], a[2]);
    if (dl > 1e-6) { const d = [a[0] * a[1] / dl, -dl, a[2] * a[1] / dl], c = mul(R, [0, 1 - l, 0]); cs.push([[c[0] + 0.98 * d[0], c[1] + 0.98 * d[1], c[2] + 0.98 * d[2]], RR, muRim]); }
    let F = [0, -m * g, 0], T = [0, 0, 0], Nt = 0, rim = 0, knob = 0;
    for (const [r, rad, mub] of cs) {
      const pen = rad - (X[1] + r[1] - floorY);
      if (pen <= 0) continue;
      const p = [r[0], r[1] - rad, r[2]], v = [V[0] + w[1] * p[2] - w[2] * p[1], V[1] + w[2] * p[0] - w[0] * p[2], V[2] + w[0] * p[1] - w[1] * p[0]];
      const N = Math.max(0, kN * pen - cN * v[1]);
      if (N <= 0) continue;
      const vt = Math.hypot(v[0], v[2]), f = mub * N / Math.hypot(vt, vEps), fv = [-f * v[0], N, -f * v[2]];
      F[0] += fv[0]; F[1] += fv[1]; F[2] += fv[2];
      const tq = cross(p, fv); T[0] += tq[0]; T[1] += tq[1]; T[2] += tq[2];
      Nt += N;
      if (rad === RR) rim = 1; else if (rad === 0.15) knob = 1;
    }
    const w3 = w[0] * a[0] + w[1] * a[1] + w[2] * a[2], ks = I3 / Ts * w3;   // 自转衰减
    T[0] -= ks * a[0]; T[1] -= ks * a[1]; T[2] -= ks * a[2];
    // 滚动阻力：只在轮缘着地（倒下以后）才有，库仑型 + 一点粘性；立着转的时候不作用，不影响进动和歪倒
    if (rim) { const kr = Nt * (cr + cR / Math.hypot(w[0], w[1], w[2], 0.05)); T[0] -= kr * w[0]; T[1] -= kr * w[1]; T[2] -= kr * w[2]; }
    if (i % every === 0) { Xs.push(X[0], X[1], X[2]); Qs.push(q[0], q[1], q[2], q[3]); }
    if (i % Math.round(0.05 / dt) === 0) diag.push([Math.acos(Math.max(-1, Math.min(1, a[1]))) * 180 / Math.PI, w3, rim, knob]);
    if (probe && i % Math.round(0.1 / dt) === 0) probe.push({ t, Ly: L[1], La: L[0] * a[0] + L[1] * a[1] + L[2] * a[2], N: Nt, X: [X[0], X[1], X[2]], w: [w[0], w[1], w[2]] });
    if (tHit < 0 && rim) tHit = t;
    if (tHit >= 0 && tRest < 0 && Math.hypot(w[0], w[1], w[2]) < 0.06) tRest = t;
    // 积分
    V[0] += F[0] / m * dt; V[1] += F[1] / m * dt; V[2] += F[2] / m * dt;
    X[0] += V[0] * dt; X[1] += V[1] * dt; X[2] += V[2] * dt;
    L[0] += T[0] * dt; L[1] += T[1] * dt; L[2] += T[2] * dt;
    w = J(L, [1 / I1, 1 / I3, 1 / I1]);
    const hx = w[0] * dt / 2, hy = w[1] * dt / 2, hz = w[2] * dt / 2;
    // q̇ = ½·ω⊗q：矢量部 = ω·q_w + ω×q_v（叉积的顺序不能反，反了轴会慢慢漂走）
    q = [q[3] * hx + q[0] + q[2] * hy - q[1] * hz, q[3] * hy + q[1] + q[0] * hz - q[2] * hx, q[3] * hz + q[2] + q[1] * hx - q[0] * hy, q[3] - q[0] * hx - q[1] * hy - q[2] * hz];
    const nq = Math.hypot(q[0], q[1], q[2], q[3]); q = [q[0] / nq, q[1] / nq, q[2] / nq, q[3] / nq];
  }
  return { dt: dt * every, X: Xs, Q: Qs, diag, tHit, tRest, mass: { m, l, I1, I3 }, probe };
}

// 取仿真时间 tau 的姿态：返回 { tip: [x, y, z], q: [x, y, z, w] }（尖端位置 = 质心 − 姿态·(0, l, 0)）
export function sampleAt(sim, tau, out = {}) {
  const { dt, X, Q, mass } = sim, f = Math.max(0, Math.min(X.length / 3 - 1.001, tau / dt)), i = Math.floor(f), u = f - i;
  const a = i * 3, b = a + 3, c = i * 4, d = c + 4;
  const x = [X[a] + (X[b] - X[a]) * u, X[a + 1] + (X[b + 1] - X[a + 1]) * u, X[a + 2] + (X[b + 2] - X[a + 2]) * u];
  let q = [0, 1, 2, 3].map(k => Q[c + k] + (Q[d + k] - Q[c + k]) * u);
  const s = Q[c] * Q[d] + Q[c + 1] * Q[d + 1] + Q[c + 2] * Q[d + 2] + Q[c + 3] * Q[d + 3] < 0 ? -1 : 1;
  q = [0, 1, 2, 3].map(k => Q[c + k] + (s * Q[d + k] - Q[c + k]) * u);
  const nq = Math.hypot(q[0], q[1], q[2], q[3]); q = q.map(v => v / nq);
  const R = new Array(9); rotM(q, R);
  out.tip = [x[0] - R[1] * mass.l, x[1] - R[4] * mass.l, x[2] - R[7] * mass.l];
  out.q = q;
  return out;
}
