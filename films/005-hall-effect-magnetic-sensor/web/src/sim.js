// 物理模型（示意）：读数、曲线和画面动作都从这里来。片中读数是示意值，不是某个真实器件的测量结果。
import { clamp, sm, eio, lerp } from './core.js';

export const DEG = Math.PI / 180, DT = 1 / 240, Q = 1.602e-19;

// ---------- 霍尔电压 V_H = I·B / (n·q·t)（单种载流子）----------
// 硅霍尔片：n = 2×10^16 cm^-3，t = 1 µm；铜片：n = 8.5×10^28 m^-3，t = 0.1 mm；工作电流都是 1 mA
export const SI = { n: 2e22, t: 1e-6, I: 1e-3 }, CU = { n: 8.5e28, t: 1e-4, I: 1e-3 };
export const hallVolt = (m, B) => m.I * B / (m.n * Q * m.t);                 // 伏
export const K_SI = hallVolt(SI, 1) * 1000, K_CU = hallVolt(CU, 1) * 1e9;    // 灵敏度：mV/T、nV/T（312、0.734）
export const VH_100 = K_SI * 0.1, VH_CU_100 = K_CU * 0.1;                    // B = 100 mT 时：硅 31.2 mV，铜 0.073 nV

// ---------- 原理段（5–24 秒）：磁场时间线（mT）----------
// 10.0–10.6 秒 0 → 100；20.5–21.3 秒 100 → 200；22.0–22.6 秒 200 → −200；24.0–24.6 秒 −200 → 0（磁铁翻回并升到远处）；
// 25.0–25.8 秒 0 → 100（对比段：两块磁铁一起降到工作高度）
export const B = t => 100 * sm(10.0, 10.6, t) + 100 * sm(20.5, 21.3, t) - 400 * sm(22.0, 22.6, t) + 200 * sm(24.0, 24.6, t) + 100 * sm(25.0, 25.8, t);
// 电荷堆积：真实的堆积不到一皮秒，画面上按 0.5 秒量级画成“逐渐堆积”（14.5–18.0 秒）
export const build = t => sm(14.5, 18.0, t);
// 霍尔电压（mV）：先随电荷堆积从 0 升到 31 mV，之后跟着磁场变（加倍、变号），带一阶滞后（时间常数 0.12 秒）
const T0 = 5, T1 = 27.5, VH = [0];
for (let i = 1; i <= Math.round((T1 - T0) / DT); i++) { const v = K_SI * B(T0 + i * DT) * build(T0 + i * DT) * 1e-3; VH.push(VH[i - 1] + (v - VH[i - 1]) * (1 - Math.exp(-DT / 0.12))); }
export const hallV = t => { const x = clamp((t - T0) / DT, 0, VH.length - 1), i = Math.min(VH.length - 2, Math.floor(x)); return VH[i] + (VH[i + 1] - VH[i]) * (x - i); };
// 霍尔角：tan θ_H = µ_H·B。硅 µ_H ≈ 1350 cm²/(V·s)，100 mT 时 0.77°；画面画成约 15°（放大约 20 倍），随磁场变号
export const TAN15 = Math.tan(15 * DEG);
export const tanH = t => TAN15 * B(t) / 100;
// 电子路径的弯曲程度：磁场刚加上时路径是弯的（指数 2），电荷堆起来以后拉直成略微倾斜的直线（指数 1）
export const pathPow = t => 2 - sm(14.5, 18.0, t);

// ---------- 钩子（0–5 秒）：磁铁离芯片的距离（mm，示意）和芯片输出电压 ----------
// 距离从磁铁 N 极面量到霍尔片（裸片中心）。0–2.0 秒 7.2 → 2.2（压下来）；2.0–2.5 秒停在最近；2.5–3.0 秒退到 5.2；3.0–3.5 秒再靠近；之后慢慢退到 3.0
export const hookDist = t => t < 2.0 ? lerp(7.2, 2.2, eio(t / 2.0)) : t < 2.5 ? 2.2 : t < 3.0 ? lerp(2.2, 5.2, eio((t - 2.5) / 0.5)) : t < 3.5 ? lerp(5.2, 2.2, eio((t - 3.0) / 0.5)) : 2.2 + 0.8 * sm(3.8, 4.9, t);
export const hookOutD = d => 2.4 * clamp((8 - d) / 5.8) ** 2;   // 距离 d 时的输出电压（V，示意）：最近（2.2）时 2.4 V，开场（7.2）时约 0 V
export const hookOut = t => hookOutD(hookDist(t));

// ---------- 芯片里（30.5–34.5 秒）：旋转电流 ----------
// 30.5 秒起每 0.5 秒换一个相位，电流方向转 90°。读数 = 霍尔信号（随电流方向变号）+ 零点误差（同号）；
// 把第 2、4 次读数整体反号后相加：信号留下，误差抵消。S、E 是画图用的示意幅度。
export const SPIN = { T0: 30.5, DT: 0.5, S: 1, E: 0.35, FLIP: 32.5, MERGE: 33.2 };
export const spinRead = i => (i % 2 ? -SPIN.S : SPIN.S) + SPIN.E;
// 电流方向角（弧度）：每个相位的最后 0.12 秒转过去
export const spinAngle = t => { const k = clamp((t - SPIN.T0) / SPIN.DT, 0, 3.999), p = Math.floor(k), f = k - p; return (p + eio((f - 0.76) / 0.24)) * 90 * DEG; };

// ---------- 应用 1：无刷电机（34.5–41.5 秒）----------
// 两极转子；三个霍尔芯片互隔 120°，输出 = N 极是否朝向它；六步换相表见 STEPS。
// 齿的方位：通电的两相里，“+”齿是 N 极（推转子的 N 极）、“−”齿是 S 极（拉转子的 N 极），定子磁场领先转子 60°–120°，转子被推着走。
export const MOT = { T0: 34.5, T1: 41.5, SPIN: 36.0, FULL: 39.5, HZ: 2.4, TH0: 225 * DEG };
export const STEPS = [[1, 0, 1, 'A+ B−'], [1, 0, 0, 'A+ C−'], [1, 1, 0, 'B+ C−'], [0, 1, 0, 'B+ A−'], [0, 1, 1, 'C+ A−'], [0, 0, 1, 'C+ B−']];   // [H1, H2, H3, 通电的两相]；转子每转 60° 走一步
export const TOOTH = { 'A+': 0, 'C−': 60, 'B+': 120, 'A−': 180, 'C+': 240, 'B−': 300 };   // 六个齿的方位（度）
export const HALL = [300, 60, 180];   // 三个霍尔芯片的方位（度）：H1、H2、H3
export const STEP0 = 210;             // 第 0 步（101）从转子角 210° 开始，每步 60°
const omega = t => 2 * Math.PI * MOT.HZ * eio((t - MOT.SPIN) / (MOT.FULL - MOT.SPIN));
const TH = [MOT.TH0];
for (let i = 1; i <= Math.round((MOT.T1 - MOT.T0) / DT); i++) TH.push(TH[i - 1] + 0.5 * (omega(MOT.T0 + (i - 1) * DT) + omega(MOT.T0 + i * DT)) * DT);
export const rotor = t => { const x = clamp((t - MOT.T0) / DT, 0, TH.length - 1), i = Math.min(TH.length - 2, Math.floor(x)); return TH[i] + (TH[i + 1] - TH[i]) * (x - i); };
export const stepIndex = th => Math.floor(((((th / DEG - STEP0) % 360) + 360) % 360) / 60);
// 某个霍尔芯片处的径向磁场（示意，±1）：转子 N 极正对时为 +1
export const hallField = (i, th) => Math.cos(th - HALL[i] * DEG);
export const hallOut = (i, th) => (hallField(i, th) > 0 ? 1 : 0);
// 每一步开始的时刻（成片里的秒），画六步竖带用
export const STEP_T = [];
for (let i = 1; i < TH.length; i++) if (stepIndex(TH[i]) !== stepIndex(TH[i - 1])) STEP_T.push(MOT.T0 + i * DT);
export const STEP_SPANS = [];   // 每一步：[开始秒, 结束秒, 第几步]
{ let a = MOT.T0; const bs = [...STEP_T, MOT.T1]; for (let j = 0; j < bs.length; j++) { STEP_SPANS.push([a, bs[j], stepIndex(rotor((a + bs[j]) / 2))]); a = bs[j]; } }

// ---------- 应用 2：电流测量 · 隔离（41.5–48 秒）----------
// 开环式：芯片输出电压与被测电流成正比，两行曲线用同一个电流波形。
// 被测电流（A，示意）：42.0–43.5 秒 0 → 100；44.0–45.0 秒 100 → 200；46.0–47.5 秒 200 → 0
export const CUR = { T0: 41.5, T1: 48.0, K: 0.01, DRIFT: 0.016 };   // K：芯片输出（V/A，示意）；DRIFT：母排上电子漂移速度的示意系数（单位/秒 每安）
export const curI = t => 100 * sm(42.0, 43.5, t) + 100 * sm(44.0, 45.0, t) - 200 * sm(46.0, 47.5, t);
export const curOut = t => CUR.K * curI(t);
// 电子漂移走过的路程：速度 ∝ 电流（母排上的电子光点用）
const CD = [0];
for (let i = 1; i <= Math.round((CUR.T1 - CUR.T0) / DT); i++) CD.push(CD[i - 1] + curI(CUR.T0 + i * DT) * DT);
export const curDrift = t => { const x = clamp((t - CUR.T0) / DT, 0, CD.length - 1), i = Math.min(CD.length - 2, Math.floor(x)); return CD[i] + (CD[i + 1] - CD[i]) * (x - i); };

// ---------- 应用 3：位置检测 · 角度（48–54.5 秒）----------
// 磁铁在 49.0–54.0 秒转过 450°（先慢后快再慢）。读数 = 磁铁转角（理想，无滞后）。
// 芯片平面内的两个磁场分量：B_{x} = B_{0}·cos θ，B_{y} = B_{0}·sin θ（B_{0} 归一化成 1）
export const ANG = { T0: 48.0, T1: 54.5, S: 49.0, E: 54.0, TOTAL: 450 * DEG };
export const angTheta = t => ANG.TOTAL * eio((t - ANG.S) / (ANG.E - ANG.S));
export const angBx = t => Math.cos(angTheta(t)), angBy = t => Math.sin(angTheta(t));
