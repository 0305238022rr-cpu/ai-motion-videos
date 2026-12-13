// 物理模型（示意值）：弹簧-质量-阻尼 + 梳齿重叠面积式差分电容
// 片中原理段的位移、电容、曲线都由这里算出来，读数之间自洽。
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const eo = u => 1 - Math.pow(1 - clamp(u), 3);
const win = (t, a, b, fi = .25, fo = .25) => Math.min(clamp((t - a) / fi), 1 - clamp((t - (b - fo)) / fo));

// 器件参数（示意）：质量块 0.1 µg，弹簧总刚度 0.32 N/m（固有频率约 9 kHz），临界阻尼
export const DEV = { m: 1e-10, k: 0.32, zeta: 1, g: 9.81, gap: 2e-6, N: 100, t: 5e-6, L: 114e-6 };
const EPS0 = 8.854e-12;
export const C0 = 2 * DEV.N * EPS0 * DEV.t * DEV.L / DEV.gap;   // 静止时单侧电容 ≈ 0.505 pF（100 对梳齿，间隙 2 µm，重叠 114 µm）
export const X1 = DEV.m * DEV.g / DEV.k;                          // 1 g 时的稳态位移 ≈ 3.07 nm
export const XVIS = 1e9;                                          // 画面位移（µm）= 真实位移（米）× 1e9，即放大 1000 倍（1 nm → 1 µm）

// 片中给芯片施加的加速度（单位 g）：19 秒 +1 g，21 秒 −1 g，23–25 秒 2 Hz 振动，25 秒起保持 +1 g
export const A_STEPS = [19.0, 21.0, 23.0, 25.0];
export function accel(t) {
  if (t < 15) return 0;
  const s = eo((t - 19.0) / 0.25) - 2 * eo((t - 21.0) / 0.25) + eo((t - 23.0) / 0.25) + eo((t - 25.0) / 0.25);
  return s + Math.sin(2 * Math.PI * 2 * (t - 23.0)) * win(t, 23.0, 25.0, 0.1, 0.1);
}

// 积分 m·ẍ + c·ẋ + k·x = −m·a(t)，每 1 毫秒存一个值
const T0 = 15, T1 = 31, DT = 2e-6, SUB = 500;
const TAB = (() => {
  const n = Math.round((T1 - T0) * 1000) + 1, tab = new Float64Array(n), w0 = Math.sqrt(DEV.k / DEV.m);
  let x = 0, v = 0;
  for (let i = 0; i < n; i++) {
    tab[i] = x;
    for (let s = 0; s < SUB; s++) { const a = accel(T0 + (i * SUB + s) * DT) * DEV.g; v += (-2 * DEV.zeta * w0 * v - w0 * w0 * x - a) * DT; x += v * DT; }
  }
  return tab;
})();
// 质量块相对芯片的位移（米）。加速度为正时质量块向负方向滞后
export function disp(t) { const u = (clamp(t, T0, T1) - T0) * 1000, i = Math.min(Math.floor(u), TAB.length - 2), f = u - i; return TAB[i] * (1 - f) + TAB[i + 1] * f; }
// 两侧电容：质量块向一侧移动时，那一侧梳齿重叠变长、电容变大；另一侧相反
export function cap(x) { const C1 = C0 * (1 - x / DEV.L), C2 = C0 * (1 + x / DEV.L); return { C1, C2, dC: C1 - C2 }; }
