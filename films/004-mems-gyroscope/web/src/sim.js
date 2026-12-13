// 物理模型（示意值）：音叉式振动陀螺仪
// 片中原理段的位移、力、电容、曲线都由这里算出来，读数之间自洽。
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const eo = u => 1 - Math.pow(1 - clamp(u), 3);
const sm = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };

// 器件参数（示意）：每个臂 0.2 µg；驱动振幅 5 µm、20 kHz；检测模态 20.2 kHz（失谐 1%）、Q = 2000；
// 检测电容 100 对梳齿，间隙 2 µm，重叠 114 µm，厚 5 µm；侧向位移在画面上放大 500 倍
export const DEV = { m: 0.2e-9, A: 5e-6, fd: 20e3, fs: 20.2e3, Q: 2000, N: 100, gap: 2e-6, L: 114e-6, h: 5e-6, ZVIS: 500 };
const EPS0 = 8.854e-12, WD = 2 * Math.PI * DEV.fd, R = DEV.fd / DEV.fs, OMEGA100 = 100 * Math.PI / 180;

// 检测模态的频率响应 H = 1 / (1 − r² + i·r/Q)，r = fd / fs
export const H = 1 / Math.hypot(1 - R * R, R / DEV.Q);
export const LAG = Math.atan2(R / DEV.Q, 1 - R * R);          // 侧向位移比科里奥利力滞后约 1.44°
export const VPEAK = DEV.A * WD;                              // 驱动峰值速度 ≈ 0.628 m/s
export const F100 = 2 * DEV.m * OMEGA100 * VPEAK;             // Ω = 100 °/s 时的科里奥利力峰值 ≈ 4.39×10⁻¹⁰ N
export const Z100 = 2 * OMEGA100 * DEV.A / WD * H;            // Ω = 100 °/s 时的侧向位移幅值 ≈ 7.05 nm
export const C0 = 2 * DEV.N * EPS0 * DEV.h * DEV.L / DEV.gap; // 静止时单侧电容 ≈ 504.68 fF
// 画面上的相位滞后：真实只有约 1.44°（轨迹是极扁的椭圆，几乎是一条斜线），为了看得出“轨迹变成椭圆”，画面上放大到 40°（示意）
export const LAGVIS = 40 * Math.PI / 180;

// 片中给芯片施加的角速度（°/s）：17 秒 +100，19 秒 −100，21 秒回到 0，23 秒 +100 并保持（0.2 秒平滑）
export function omega(t) { return t < 13 ? 0 : 100 * (eo((t - 17) / 0.2) - 2 * eo((t - 19) / 0.2) + eo((t - 21) / 0.2) + eo((t - 23) / 0.2)); }
// 驱动振幅：11.5 秒通电，1 秒内升到满幅
export function driveAmp(t) { return sm(11.5, 12.5, t); }
// 画面上的振动相位：20 kHz 慢放到 1 Hz（一拍一个来回），折返点落在每一拍上（13.0、13.5、…）
export function phase(t) { return 2 * Math.PI * (t - 13); }

// 右臂的驱动位移（米）、速度（米/秒）、科里奥利力（牛）、侧向位移（米）；左臂与右臂反相
export function xd(t) { return DEV.A * driveAmp(t) * Math.cos(phase(t)); }
export function vel(t) { return -DEV.A * WD * driveAmp(t) * Math.sin(phase(t)); }
// 科里奥利力 F = 2m·(v × Ω)：Ω 沿 +y、v 沿 +x 时，力沿 +z
export function fcor(t) { return 2 * DEV.m * omega(t) * Math.PI / 180 * vel(t); }
export function zd(t, lag = LAG) { return -Z100 * omega(t) / 100 * driveAmp(t) * Math.sin(phase(t) - lag); }
// 画面上的位移（µm）：驱动按比例画，侧向放大 500 倍（约 ±3.5 µm）
export function xvis(t) { return xd(t) * 1e6; }
export function zvis(t, lag = LAG) { return zd(t, lag) * 1e6 * DEV.ZVIS; }
// 两侧电容：侧向位移让一侧梳齿重叠变长、电容变大，另一侧相反
export function cap(z) { const C1 = C0 * (1 - z / DEV.L), C2 = C0 * (1 + z / DEV.L); return { C1, C2, dC: C1 - C2 }; }
// 芯片在画面上的偏转角（弧度，只是示意）：17–19 秒 +10°/s，19–21 秒 −10°/s，21–23 秒停住，23–33 秒 +4°/s（比方案建议的 5°/s 慢一点，33 秒时共转 60°，音叉始终在画面左侧）
const integ = (t, t0, d = 0.2) => { const u = (t - t0) / d; return u <= 0 ? 0 : u >= 1 ? d * 0.75 + (t - t0 - d) : d * (u - (1 - Math.pow(1 - u, 4)) / 4); };
export function yaw(t) { return (10 * (integ(t, 17) - integ(t, 19)) + 4 * integ(t, 23)) * Math.PI / 180; }
