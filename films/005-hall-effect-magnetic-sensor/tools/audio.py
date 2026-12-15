# 霍尔效应磁传感器 · 配乐 + 音效（全部用代码合成，120 拍/分，一拍 0.5 秒，一小节 2 秒）
# 运行：python tools/audio.py  → audio/mix.wav（成片渲染时自动配上）+ audio/events.json（声画核对）
# 需要：numpy、scipy（见 requirements.txt），以及命令行里能用的 ffmpeg（响度标准化：−14 LUFS，真峰值不超过 −1.5 dB）
# 音色：柔和的合成器铺底、正弦琶音、低音脉冲（和前两部的金属拨弦、玻璃钟区分开）。和弦 Em → C → G → D 循环，结尾落在 G 大调。
# 画面动作落在 0.5 秒格子上；下面的音效时间点和 web/src/sim.js、web/main.js 的时间表一一对应，改了画面时间记得同步改这里。
# 读数滑音、电流嗡鸣、电机转速、角度滴答这些“跟着画面走”的声音，用的是 sim.js 里同一条曲线（下面照抄了一份）。
import numpy as np, subprocess, json, os
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # 以项目根目录为工作目录
from scipy.signal import butter, sosfilt, sosfiltfilt

SR = 48000; DUR = 60.0; N = int(SR * DUR); BEAT = 0.5; BAR = 2.0
rs = np.random.default_rng(2026)
L = np.zeros(N); R = np.zeros(N)
def add(buf, t, gain=1.0, pan=0.0):
    i = int(round(t * SR))
    if i >= N or i + len(buf) <= 0: return
    if i < 0: buf = buf[-i:]; i = 0
    n = min(len(buf), N - i); gl = gain * np.cos((pan + 1) * np.pi / 4); gr = gain * np.sin((pan + 1) * np.pi / 4)
    L[i:i + n] += buf[:n] * gl * 1.414; R[i:i + n] += buf[:n] * gr * 1.414
tt = lambda d: np.arange(int(d * SR)) / SR
mhz = lambda m: 440 * 2 ** ((m - 69) / 12)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, f1, f2, o=2): return sosfilt(butter(o, [f1, f2], 'band', fs=SR, output='sos'), x)
def env(d, a=0.005, r=0.05):
    n = int(d * SR); e = np.ones(n); na = max(1, int(a * SR)); nr = max(1, int(r * SR))
    e[:na] = np.linspace(0, 1, na); e[-nr:] *= np.linspace(1, 0, nr); return e
def sweep(f0, f1, d, curve=1.0):
    t = tt(d); u = (t / d) ** curve; f = f0 * (f1 / f0) ** u; return np.sin(2 * np.pi * np.cumsum(f) / SR)
def smooth(x, a, b):
    u = np.clip((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
def noise_sweep(d, f0, f1, q=0.5, g=1.0, shape='up'):
    n = int(d * SR); blk = 2048; hop = 1024; x = rs.standard_normal(n + blk); out = np.zeros(n + blk); w = np.hanning(blk)
    for i in range(0, n, hop):
        fc = f0 * (f1 / f0) ** (i / n); lo = max(40, fc * (1 - q / 2)); hi = min(SR / 2 - 200, fc * (1 + q / 2))
        out[i:i + blk] += sosfiltfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x[i:i + blk]) * w
    out = out[:n]; u = np.linspace(0, 1, n)
    e = u ** 2 if shape == 'up' else (np.sin(np.pi * u) ** 1.5 if shape == 'arc' else (1 - u) ** 2)
    return out * e * g

# ---------- 画面模型（照抄 web/src/sim.js，用来算“跟着画面走”的声音）----------
def sm(a, b, x):
    u = np.clip((np.asarray(x, dtype=float) - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
def eio(u):
    u = np.clip(np.asarray(u, dtype=float), 0, 1); return np.where(u < 0.5, 4 * u ** 3, 1 - (-2 * u + 2) ** 3 / 2)
DT = 1 / 240
def hook_dist(t):   # 磁铁 N 极面到霍尔片的距离：0–2.0 秒 7.2 → 2.2；2.0–2.5 停在最近；2.5–3.0 退到 5.2；3.0–3.5 再靠近；之后慢慢退到 3.0
    t = np.asarray(t, dtype=float)
    return np.where(t < 2.0, 7.2 + (2.2 - 7.2) * eio(t / 2.0), np.where(t < 2.5, 2.2,
           np.where(t < 3.0, 2.2 + (5.2 - 2.2) * eio((t - 2.5) / 0.5), np.where(t < 3.5, 5.2 + (2.2 - 5.2) * eio((t - 3.0) / 0.5), 2.2 + 0.8 * sm(3.8, 4.9, t)))))
def hook_out(t): return 2.4 * np.clip((8 - hook_dist(t)) / 5.8, 0, 1) ** 2
def B_field(t): return 100 * sm(10.0, 10.6, t) + 100 * sm(20.5, 21.3, t) - 400 * sm(22.0, 22.6, t) + 200 * sm(24.0, 24.6, t) + 100 * sm(25.0, 25.8, t)   # 24.0–24.6 磁铁翻回并升走（回到 0），25.0–25.8 两块磁铁一起降到工作高度
_PT = np.arange(5, 27.5 + DT / 2, DT); _PV = np.zeros_like(_PT); _v = 0.0
for _i, _x in enumerate(_PT):   # 霍尔电压（mV）：先随电荷堆积升到 31，再跟着磁场变，带一阶滞后
    _tg = 0.312 * B_field(_x) * sm(14.5, 18.0, _x)
    if _i: _v += (_tg - _v) * (1 - np.exp(-DT / 0.12))
    _PV[_i] = _v
def hall_v(t): return np.interp(t, _PT, _PV)
def cur_i(t): return 100 * sm(42.0, 43.5, t) + 100 * sm(44.0, 45.0, t) - 200 * sm(46.0, 47.5, t)
def ang_theta(t): return 450 * eio((np.asarray(t, dtype=float) - 49.0) / 5.0)   # 度
def solve(f, y, a, b):
    for _ in range(40):
        m = 0.5 * (a + b)
        if f(m) < y: a = m
        else: b = m
    return 0.5 * (a + b)
ANG_T = [solve(ang_theta, 30 * k, 49.0, 54.0) for k in range(1, 16)]   # 磁铁每转过 30° 响一下
_MT = np.arange(34.5, 41.5 + DT / 2, DT)
_om = 2 * np.pi * 2.4 * eio((_MT - 36.0) / 3.5)
_TH = 225 * np.pi / 180 + np.concatenate([[0], np.cumsum(0.5 * (_om[1:] + _om[:-1]) * DT)])
_step = np.floor(((_TH / np.pi * 180 - 210) % 360) / 60).astype(int)
STEP_T = _MT[1:][_step[1:] != _step[:-1]]   # 电机每换一步的时刻

# ---------- 乐器（柔和合成器）----------
def softpad(notes, d, g=1.0, bright=1300, a=0.5, r=0.8):   # 柔和的合成器铺底：三个略微失谐的声部，谐波按 1/n^1.7 衰减，再低通
    t = tt(d); x = np.zeros(len(t))
    for m in notes:
        f = mhz(m)
        for det in (-0.0035, 0.0, 0.0035):
            ff = f * (1 + det); ph = rs.uniform(0, 6.283)
            for h in range(1, 7):
                if ff * h > bright * 2.5: break
                x += np.sin(2 * np.pi * ff * h * t + ph * h) / h ** 1.7
    x = lp(x / (3 * len(notes)), bright, 2)
    x *= 1 + 0.10 * np.sin(2 * np.pi * 0.17 * t + rs.uniform(0, 6.283))
    return x * env(d, a, r) * g
def pluck(m, d=0.5, g=1.0, dec=7.0):   # 正弦琶音：短起音、指数衰减，起音处带一点二、三次谐波
    t = tt(d); f = mhz(m)
    x = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 12) + 0.08 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t * 20)
    return x * np.exp(-t * dec) * env(d, 0.004, 0.05) * g
def basspulse(m, d=0.42, g=1.0):   # 低音脉冲
    t = tt(d); f = mhz(m)
    x = np.sin(2 * np.pi * f * t + 0.6 * np.sin(2 * np.pi * f * t) * np.exp(-t * 10)) + 0.18 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 6)
    return x * np.exp(-t * 5.0) * env(d, 0.006, 0.06) * g
def subhold(m, d, g=1.0):   # 低音长音
    t = tt(d); f = mhz(m)
    x = np.sin(2 * np.pi * f * t + 0.25 * np.sin(2 * np.pi * 1.3 * t)) + 0.22 * np.sin(2 * np.pi * f * 2 * t) + 0.08 * np.sin(2 * np.pi * f * 3 * t)
    return x * env(d, 0.05, 0.25) * g
def lead(m, d=1.2, g=1.0):   # 旋律：带颤音的正弦
    t = tt(d); f = mhz(m) * (1 + 0.004 * np.sin(2 * np.pi * 5.2 * t) * np.clip(t / 0.4, 0, 1)); ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.3 * np.sin(2 * ph) + 0.1 * np.sin(3 * ph)
    return lp(x, 3000, 2) * env(d, 0.06, 0.5) * np.exp(-t * 0.8) * g
def shaker(g=1.0, d=0.07):   # 很轻的沙锤（反拍）
    t = tt(d); return hp(rs.standard_normal(len(t)), 6000) * np.exp(-t * 60) * g

# ---------- 音效 ----------
def whoosh(d=1.0, g=1.0, f0=300, f1=2600):   # 气流：压黑、镜头运动、磁铁移动
    return noise_sweep(d, f0, f1, 0.75, 0.9, 'arc') * env(d, 0.08, 0.25) * g
def low_whoosh(d=1.5, g=1.0):   # 磁铁滑入：低频呼啸，带一条下滑的低音
    x = noise_sweep(d, 900, 140, 0.7, 1.0, 'arc') + 0.5 * sweep(150, 62, d, 0.8)
    return lp(x, 1800, 2) * env(d, 0.25, 0.35) * g
def thud(d=0.55, f=62, g=1.0):   # 低沉一响（磁铁到位）
    t = tt(d)
    x = np.sin(2 * np.pi * np.cumsum(f + 70 * np.exp(-t * 24)) / SR) * np.exp(-t * 7.5)
    x += 0.35 * lp(rs.standard_normal(len(t)), 400) * np.exp(-t * 20)
    return x * g
def soft_hit(d=1.3, g=1.0):   # 切镜的柔和冲击
    t = tt(d)
    x = np.sin(2 * np.pi * np.cumsum(74 + 58 * np.exp(-t * 20)) / SR) * np.exp(-t * 6.5)
    x += 0.45 * lp(rs.standard_normal(len(t)), 700) * np.exp(-t * 9)
    x += 0.18 * hp(rs.standard_normal(len(t)), 3800) * np.exp(-t * 24)
    return x * g
def cue(m=84, g=1.0, d=0.26):   # 标注提示音（短促）
    t = tt(d); f = mhz(m)
    x = np.sin(2 * np.pi * f * t) + 0.40 * np.sin(2 * np.pi * f * 2.01 * t) + 0.16 * np.sin(2 * np.pi * f * 3.03 * t)
    return x * np.exp(-t * 12) * env(d, 0.002, 0.04) * g
def follow_tone(level, t0, t1, f, harm=(1.0, 0.42, 0.16), g=1.0, a=0.05, r=0.15, trem=0.0):   # 音量跟着 level（0–1 的函数）走的嗡鸣
    t = tt(t1 - t0); lv = level(t0 + t)
    ph = 2 * np.pi * f * t
    x = sum(h * np.sin((k + 1) * ph + 0.7 * k) for k, h in enumerate(harm))
    if trem: x *= 1 - trem * 0.5 * (1 + np.sin(2 * np.pi * 4.0 * t))
    return lp(x, 1400, 2) * lv * env(t1 - t0, a, r) * g
def glide_tone(freq, t0, t1, g=1.0, bright=3200, a=0.03, r=0.12, harm=0.3):   # 音高跟着 freq（Hz 的函数）走的滑音
    t = tt(t1 - t0); f = freq(t0 + t); ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + harm * np.sin(2 * ph)
    return lp(x, bright, 2) * env(t1 - t0, a, r) * g
def grains(t0, t1, rate=30.0, g=1.0, f_lo=2200, f_hi=6500):   # 电子流动：细碎的颗粒声
    out = np.zeros(int((t1 - t0) * SR)); d = 0.007; w = np.hanning(int(d * SR)); tg = tt(d)
    for _ in range(int((t1 - t0) * rate)):
        i = int(rs.uniform(0, len(out) - len(w))); f = np.exp(rs.uniform(np.log(f_lo), np.log(f_hi)))
        out[i:i + len(w)] += np.sin(2 * np.pi * f * tg) * w * rs.uniform(0.3, 1.0)
    return out * g
def tick_one(f=2600, d=0.05):
    t = tt(d)
    return 0.6 * np.sin(2 * np.pi * f * t) * np.exp(-t * 90) + 0.35 * np.sin(2 * np.pi * f * 1.51 * t) * np.exp(-t * 130) + 0.25 * hp(rs.standard_normal(len(t)), 5000) * np.exp(-t * 220)
def ticks(times, g=1.0, f=2600, d=0.05):   # 滴答：按给定的成片时间点摆（从 0 秒算起，用的时候 add 在 0 秒）
    out = np.zeros(int((max(times) + d + 0.02) * SR)); b = tick_one(f, d)
    for k, x in enumerate(times):
        i = int(x * SR); out[i:i + len(b)] += b * (1.0 if k % 2 == 0 else 0.8)
    return out * g
def click(g=1.0, f=1800):   # 咔哒（旋转电流换相、电机换相）
    t = tt(0.05)
    return (0.8 * np.sin(2 * np.pi * f * t) * np.exp(-t * 160) + 0.5 * hp(rs.standard_normal(len(t)), 4000) * np.exp(-t * 320)) * g
def chime(m, d=1.6, g=1.0):   # 轻响（抵消完成、总结句、结束和弦）
    t = tt(d); f = mhz(m)
    x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t * 5) + 0.15 * np.sin(2 * np.pi * f * 3.01 * t) * np.exp(-t * 9)
    return x * np.exp(-t * 3.2) * env(d, 0.003, 0.1) * g
def slide(d=1.0, g=1.0, f0=220, f1=560):   # 铜片滑入：机械滑动
    t = tt(d); f = f0 * (f1 / f0) ** (t / d); ph = 2 * np.pi * np.cumsum(f) / SR
    x = 0.32 * np.sign(np.sin(ph)) + 0.22 * np.sin(ph * 2.03) + 0.08 * np.sin(ph * 5.7)
    x = bp(x, 140, 2400) * (0.55 + 0.45 * np.sin(ph * 0.5 + 0.6 * np.sin(ph * 0.25))) + 0.30 * bp(rs.standard_normal(len(t)), 1400, 5600)
    return x * env(d, 0.10, 0.16) * g
def xray(d=0.8, g=1.0):   # 封装透视：上行的扫频
    return (noise_sweep(d, 500, 7000, 0.6, 0.6, 'up') + 0.35 * sweep(300, 2400, d, 1.2)) * env(d, 0.05, 0.12) * g
def motor(d=5.5, g=1.0):   # 电机：转速从 0 升到匀速，音高和沙沙声跟着转速走（和 sim.js 的 omega 同一条曲线）
    t = tt(d); sp = eio(t / 3.5); f = 58 + 150 * sp; ph = 2 * np.pi * np.cumsum(f) / SR
    x = 0.55 * np.sin(ph) + 0.30 * np.sin(2 * ph + 1.1) + 0.16 * np.sin(3 * ph + 2.3) + 0.08 * np.sin(5 * ph)
    x = bp(x, 45, 2200) * (0.25 + 0.75 * sp)
    x += 0.25 * bp(rs.standard_normal(len(t)), 600, 4200) * sp * (0.6 + 0.4 * np.abs(np.sin(ph * 0.5)))
    return x * env(d, 0.1, 0.3) * g

# ---------- 和声与编曲（30 小节）----------
CH = {
    'Em': dict(notes=[52, 59, 64, 67, 71], bass=40),
    'C':  dict(notes=[48, 55, 60, 64, 67], bass=36),
    'G':  dict(notes=[55, 59, 62, 67, 71], bass=43),
    'D':  dict(notes=[54, 57, 62, 66, 69], bass=38),
}
PLAN = ['Em', 'C', 'G', 'D'] * 7 + ['G', 'G']   # 每小节一个和弦；最后两小节落在 G 大调
def ch_at(t): return CH[PLAN[min(29, int(t // BAR))]]
ARP = [0, 2, 4, 3, 4, 2, 1, 3]                  # 和弦内音级的琶音走向
def emit_pad(t, dur, g, bright=1200, a=None, r=None, pan=0.0):
    a = min(0.80, dur * 0.28) if a is None else a; r = min(0.90, dur * 0.38) if r is None else r
    add(softpad(ch_at(t)['notes'], dur, g, bright, a, r), t, 1.0, pan)
def arp_run(t0, t1, step, g=0.10, dur=0.5, seed=0, octv=12, dec=7.0):
    k = 0; t = t0
    while t < t1 - 1e-6:
        add(pluck(ch_at(t)['notes'][ARP[(k + seed) % len(ARP)]] + octv, dur, g(t) if callable(g) else g, dec), t, 1.0, 0.5 * (-1) ** k)
        t += step; k += 1
def bass_run(t0, t1, step, g=0.38, dur=0.42):
    t = t0
    while t < t1 - 1e-6:
        add(basspulse(ch_at(t)['bass'], dur, g), t, 1.0, 0.0); t += step

# 引子 0–5 秒：只有铺底和低音长音，磁铁滑入
emit_pad(0.0, 2.0, 0.20, 800, a=1.00, r=0.90)
emit_pad(2.0, 2.0, 0.20, 800, a=0.70, r=0.90)
emit_pad(4.0, 2.0, 0.22, 850, a=0.50, r=0.90)   # 5 秒切镜落在这一小节中间
add(subhold(40, 4.6, 0.26), 0.0, 1.0, 0.0)
for t, m, g in ((1.0, 71, 0.12), (2.0, 79, 0.15), (4.0, 74, 0.10)):
    add(pluck(m, 1.4, g, dec=3.0), t, 1.0, 0.3 * (-1) ** int(t))

# 铺垫 5–10 秒：电子开始流动，琶音一层层进来
emit_pad(6.0, 2.0, 0.24, 900); emit_pad(8.0, 2.0, 0.24, 900)
for t in (5.0, 6.0, 8.0):
    add(subhold(ch_at(t)['bass'], 0.90, 0.36), t, 1.0, 0.0)
arp_run(6.0, 10.0, 0.5, g=0.10, dur=0.55, seed=0)

# 主段 10–24 秒：原理。磁场加上以后琶音变密；公式出现后加几句旋律
for t in range(10, 24, 2):
    emit_pad(t, 2.0, 0.28, 1100)
bass_run(10.0, 24.0, 0.5)
arp_run(10.0, 14.5, 0.5, g=0.10, dur=0.50, seed=1)
arp_run(14.5, 24.0, 0.25, g=0.085, dur=0.40, seed=1)
for t, m, d in ((19.5, 76, 1.4), (21.0, 79, 1.2), (22.5, 74, 1.0), (23.5, 71, 0.9)):
    add(lead(m, d, 0.10), t, 1.0, 0.15)

# 对比 24–27.5 秒：撤掉琶音，只留铺底和低音，让两个读数的音做主角
emit_pad(24.0, 2.0, 0.24, 900); emit_pad(26.0, 1.5, 0.22, 900, a=0.50, r=0.60)
for t in (24.0, 26.0):
    add(subhold(ch_at(t)['bass'], 1.20, 0.36), t, 1.0, 0.0)

# 芯片里 27.5–34.5 秒：重新起句，琶音抬高
emit_pad(28.0, 2.0, 0.26, 1200); emit_pad(30.0, 2.0, 0.26, 1200); emit_pad(32.0, 2.0, 0.26, 1200); emit_pad(34.0, 0.5, 0.22, 1200, a=0.30, r=0.30)
bass_run(27.5, 34.5, 0.5, g=0.36)
arp_run(28.0, 30.5, 0.25, g=0.085, dur=0.40, seed=2, octv=12)
arp_run(30.5, 34.5, 0.25, g=0.075, dur=0.35, seed=2, octv=24)

# 三个应用 34.5–54.5 秒：最密的一层。低音脉冲变八分音符，反拍加一层很轻的沙锤
for t in range(34, 54, 2):
    emit_pad(t, 2.0, 0.30, 1400)
emit_pad(54.0, 1.6, 0.26, 1100, a=0.50, r=0.90)
bass_run(34.5, 54.5, 0.25, g=0.36, dur=0.30)
arp_run(34.5, 54.5, 0.25, g=lambda t: 0.070 if 41.5 <= t < 48.0 else 0.085, dur=0.36, seed=3)
for k, t in enumerate(np.arange(35.0, 54.5, 0.5)):
    add(shaker(0.035 if k % 2 else 0.020), t + 0.25, 1.0, 0.3 * (-1) ** k)
for t, m, d in ((35.0, 71, 1.0), (36.0, 74, 1.0), (37.0, 79, 1.6), (39.5, 78, 0.9), (40.5, 74, 0.9),
                (42.0, 71, 1.2), (43.5, 67, 1.2), (45.0, 71, 1.2), (46.5, 74, 1.4),
                (48.5, 79, 1.0), (49.5, 83, 1.0), (50.5, 79, 1.2), (52.0, 74, 1.0), (53.0, 71, 1.2)):
    add(lead(m, d, 0.11), t, 1.0, 0.12)

# 收尾 54.5–60 秒：撤掉节奏，铺底落在 G 大调，慢慢收掉
emit_pad(56.0, 4.0, 0.30, 1100, a=0.60, r=2.40)
add(subhold(43, 3.60, 0.42), 56.0, 1.0, 0.0)
for k, (t, m) in enumerate(((56.0, 67), (56.5, 71), (57.0, 74), (57.5, 79), (58.5, 83))):
    add(pluck(m + 12, 1.8, 0.11, dec=2.5), t, 1.0, 0.2 * (-1) ** k)
MUS_L, MUS_R = L.copy(), R.copy(); L[:] = 0; R[:] = 0

EV = []   # (时间, 名称) —— 供声画核对
def sfx(buf, t, g=1.0, pan=0.0, name=None):
    add(buf, t, g, pan)
    if name: EV.append((round(t, 3), name))

# ---------- S1 钩子 0–5 秒 ----------
sfx(low_whoosh(2.0, 0.80), 0.0, 1.0, 0.25, '磁铁压下来（0–2.0 秒）')
sfx(follow_tone(lambda t: hook_out(t) / 2.4, 0.3, 5.0, 55, g=0.55, a=0.30, r=0.20, trem=0.25), 0.3, 1.0, 0.0, '磁场嗡鸣（随距离起伏）')
sfx(glide_tone(lambda t: 330 * 2 ** (hook_out(t) / 2.4), 0.4, 4.9, 0.20, a=0.08, r=0.30), 0.4, 1.0, 0.40, '读数滑音（随输出电压）')
sfx(soft_hit(1.2, 0.50), 2.0, 1.0, 0.0, '片名入'); sfx(chime(79, 2.2, 0.20), 2.02, 1.0, 0.20)
sfx(cue(84, 0.45), 4.0, 1.0, -0.40, '标注·霍尔效应磁传感器')
sfx(whoosh(0.5, 0.50, 2600, 300), 4.6, 1.0, 0.0, '压黑')

# ---------- S2 原理 5–24 秒 ----------
sfx(grains(5.0, 27.5, 30, 0.10), 5.0, 1.0, 0.0, '电子流动颗粒声')
sfx(cue(79, 0.40), 6.0, 1.0, -0.40, '标注·半导体薄片'); sfx(cue(84, 0.40), 6.5, 1.0, 0.40, '标注·电子')
sfx(whoosh(0.6, 0.60, 1800, 220), 9.95, 1.0, 0.0, '磁铁下降'); sfx(thud(0.5, 60, 0.60), 10.5, 1.0, 0.0)
sfx(cue(86, 0.40), 10.0, 1.0, 0.30, '标注·磁场 B')
sfx(glide_tone(lambda t: 180 * 2 ** sm(10.5, 14.5, t), 10.5, 14.5, 0.16, a=0.30, r=0.40, harm=0.2), 10.5, 1.0, -0.20, '偏转上滑音')
sfx(cue(81, 0.40), 11.5, 1.0, -0.30, '箭头·洛伦兹力')
# 电荷堆积：9 个电荷符号从 14.5 秒起每 0.3 秒出现一个（hud.js），每个符号出现的那一刻响一下滴答；
# 16.9 秒最后一个符号出现后不再滴答，换成一条柔和的上扬音，到 18.0 秒两种力平衡
BUILD_T = [14.5 + 0.3 * k for k in range(9)]
sfx(ticks(BUILD_T, 0.26, 2400), 0.0, 1.0, 0.0)
for k, x in enumerate(BUILD_T): EV.append((round(x, 3), f'电荷符号滴答 {k + 1}/9'))
sfx(glide_tone(lambda t: 392 * 2 ** (0.75 * sm(16.9, 18.0, t)), 16.9, 18.0, 0.10, a=0.25, r=0.25, harm=0.15), 16.9, 1.0, 0.0, '电荷堆积·柔和上扬音')
sfx(cue(86, 0.40), 15.5, 1.0, 0.30, '箭头·电场力')
sfx(chime(76, 1.4, 0.22), 18.0, 1.0, 0.0, '两种力平衡·滴答停')
sfx(cue(88, 0.42), 19.5, 1.0, 0.30, '读数·霍尔电压'); sfx(chime(83, 2.0, 0.20), 19.8, 1.0, -0.30, '公式出现')
sfx(glide_tone(lambda t: 440 * 2 ** (hall_v(t) / 62.4), 19.5, 24.4, 0.15, a=0.20, r=0.30, harm=0.15), 19.5, 1.0, 0.35, '读数正弦音（加倍升八度、翻面先降后升）')
sfx(whoosh(0.8, 0.45, 500, 2200), 20.5, 1.0, 0.0, '磁场加倍'); sfx(cue(86, 0.40), 20.5, 1.0, 0.30, '标注·磁场加倍')
sfx(whoosh(0.7, 0.50, 2200, 400), 22.0, 1.0, 0.0, '磁铁翻面'); sfx(cue(84, 0.40), 22.0, 1.0, 0.30, '标注·方向一反')

# ---------- S3 为什么用半导体 24–27.5 秒 ----------
sfx(slide(1.0, 0.50), 24.0, 1.0, -0.40, '铜片滑入')
# 25.0–25.8 秒两块磁铁一起降到工作高度：一条下滑音，落地时轻轻一响
sfx(whoosh(0.8, 0.40, 1800, 260), 25.0, 1.0, 0.0, '两块磁铁降下')
sfx(glide_tone(lambda t: 300 * 2 ** (-0.9 * sm(25.0, 25.8, t)), 25.0, 25.9, 0.11, a=0.10, r=0.20, harm=0.2), 25.0, 1.0, 0.0, '磁铁下降滑音')
sfx(thud(0.5, 60, 0.40), 25.8, 1.0, 0.0)
sfx(chime(55, 1.0, 0.34), 25.6, 1.0, -0.45, '读数·铜（低）')
sfx(chime(91, 1.4, 0.26), 25.8, 1.0, 0.45, '读数·硅（亮）')
sfx(cue(88, 0.42), 26.0, 1.0, 0.0, '文字·相差约 4 亿倍')

# ---------- S4 芯片里 27.5–34.5 秒 ----------
sfx(soft_hit(1.0, 0.60), 27.5, 1.0, 0.0, '切·芯片里')
sfx(xray(0.9, 0.50), 28.5, 1.0, 0.0, '封装透视')
for k, (tl, nm) in enumerate(((28.5, '霍尔片'), (29.0, '放大器'), (29.5, '模数转换'), (30.0, '校准·输出'))):
    sfx(cue([79, 81, 84, 86][k], 0.38), tl, 1.0, 0.40 - 0.25 * k, f'标注·{nm}')
sfx(glide_tone(lambda t: 900 + 1500 * np.clip((t - 29.0) / 1.4, 0, 1), 29.0, 30.4, 0.08, a=0.10, r=0.10), 29.0, 1.0, 0.30, '信号光点')
sfx(cue(88, 0.40), 30.9, 1.0, 0.40, '标注·输出')
for k, tl in enumerate((30.5, 31.0, 31.5, 32.0)):
    sfx(click(0.60, 1500 if k % 2 == 0 else 950), tl, 1.0, 0.25 * (-1) ** k, f'旋转电流·相位 {k + 1}')
sfx(glide_tone(lambda t: 500 + 500 * sm(32.5, 33.2, t), 32.5, 33.2, 0.10, a=0.05, r=0.10), 32.5, 1.0, 0.30, '第 2、4 级翻正')
sfx(chime(88, 1.8, 0.24), 33.2, 1.0, 0.35, '误差抵消')

# ---------- S5 应用 1：无刷电机 34.5–41.5 秒 ----------
sfx(soft_hit(1.0, 0.60), 34.5, 1.0, 0.0, '切·电机')
sfx(cue(84, 0.40), 35.5, 1.0, 0.40, '标注·霍尔锁存器')
sfx(motor(5.5, 0.80), 36.0, 1.0, -0.20, '电机起转（音高随转速）')
for k, tl in enumerate(STEP_T):
    add(click(0.26 + 0.14 * min(1.0, (tl - 36.0) / 3.0), 1300), tl, 1.0, 0.0)
    if k < 4: EV.append((round(float(tl), 3), f'电机换相 {k + 1}'))
EV.append((round(float(STEP_T[-1]), 3), f'电机换相 … 共 {len(STEP_T)} 次，最后一次'))
sfx(cue(86, 0.40), 37.0, 1.0, -0.40, '标注·线圈')

# ---------- S6 应用 2：电流测量 41.5–48 秒 ----------
sfx(soft_hit(1.0, 0.60), 41.5, 1.0, 0.0, '切·电流')
sfx(follow_tone(lambda t: cur_i(t) / 200, 42.0, 47.7, 50, harm=(1.0, 0.55, 0.30, 0.18, 0.10), g=0.60, a=0.10, r=0.30), 42.0, 1.0, -0.15, '电流嗡鸣（随电流变强）')
sfx(cue(79, 0.40), 42.5, 1.0, 0.40, '标注·导线'); sfx(cue(81, 0.40), 43.0, 1.0, -0.40, '标注·磁芯'); sfx(cue(86, 0.40), 44.0, 1.0, 0.30, '标注·霍尔片')

# ---------- S7 应用 3：位置检测 48–54.5 秒 ----------
sfx(soft_hit(1.0, 0.60), 48.0, 1.0, 0.0, '切·角度')
sfx(ticks(ANG_T, 0.34, 3000), 0.0, 1.0, 0.0, '角度刻度滴答（每 30°）')
sfx(cue(79, 0.40), 49.5, 1.0, -0.40, '标注·磁铁'); sfx(cue(84, 0.40), 50.5, 1.0, 0.40, '标注·3D 霍尔')

# ---------- S8 收尾 54.5–60 秒 ----------
sfx(whoosh(0.6, 0.50, 2600, 300), 54.35, 1.0, 0.0, '压黑')
sfx(follow_tone(lambda t: 0.8 + 0.2 * np.sin(2 * np.pi * (t - 55) / 4.5), 54.8, 59.6, 55, g=0.50, a=0.50, r=1.20, trem=0.20), 54.8, 1.0, 0.0, '磁场嗡鸣')
sfx(chime(79, 2.6, 0.26), 55.0, 1.0, 0.0, '总结句')
sfx(chime(86, 3.0, 0.20), 56.0, 1.0, 0.0, '结束和弦')
EV.append((59.55, '片尾渐黑'))
SFX_L, SFX_R = L.copy(), R.copy()

# ---------- 混音 ----------
# 关键事件处把配乐压一下，音效不被盖住
DUCK = [(2.0, 0.60, 0.30), (5.0, 0.50, 0.25), (10.5, 0.50, 0.30), (18.0, 0.50, 0.30), (19.5, 0.80, 0.30),
        (25.5, 1.50, 0.45), (27.5, 0.60, 0.40), (30.5, 0.50, 0.30), (34.5, 0.60, 0.40), (41.5, 0.60, 0.40),
        (48.0, 0.60, 0.40), (55.0, 0.80, 0.40), (56.0, 0.80, 0.40)]
def duck_curve(events):
    d = np.ones(N)
    for t0, dur, amt in events:
        i = int(t0 * SR); j = min(N, i + int(dur * SR))
        if j <= i: continue
        w = np.hanning(j - i)
        d[i:j] = np.minimum(d[i:j], 1.0 - amt * (1.0 - w))
    return d
DUCKC = duck_curve(DUCK)
MUS_L = MUS_L * DUCKC; MUS_R = MUS_R * DUCKC
def softcap(x, thr=0.85, ceil_=0.97):   # 软限幅：总线不过满刻度，也不硬削
    a = np.abs(x); s = np.sign(x)
    y = np.where(a <= thr, a, thr + (ceil_ - thr) * np.tanh((a - thr) / (ceil_ - thr)))
    return s * y
MUS_L = softcap(MUS_L); MUS_R = softcap(MUS_R)
SFX_L = softcap(SFX_L); SFX_R = softcap(SFX_R)
GM, GS = 0.42, 0.80
def rms(x, a, b): return 20 * np.log10(np.sqrt(np.mean(x[int(a * SR):int(b * SR)] ** 2)) + 1e-9)
print('配乐 / 音效 RMS 对比（dBFS，窗口 0.35 秒）')
for nm, a, b in [('2.0 片名入', 2.0, 2.35), ('10.5 磁铁到位', 10.5, 10.85), ('18.0 平衡', 18.0, 18.35), ('25.8 硅读数', 25.8, 26.15),
                 ('30.5 相位 1', 30.5, 30.85), ('36.0 电机起转', 36.0, 36.35), ('45.0 电流 200A', 45.0, 45.35), ('50.0 角度', 50.0, 50.35), ('56.0 结束和弦', 56.0, 56.35)]:
    print(f'  {nm}: 配乐 {rms(MUS_L * GM, a, b):6.1f}   音效 {rms(SFX_L * GS, a, b):6.1f}')
print(f'最大绝对值：配乐 {np.abs(MUS_L).max():.3f} / {np.abs(MUS_R).max():.3f}   音效 {np.abs(SFX_L).max():.3f} / {np.abs(SFX_R).max():.3f}')
def fade(x, t0=59.5, t1=60.0, p=1.6):
    e = np.ones(N); i = int(t0 * SR); j = min(N, int(t1 * SR))
    e[i:j] = np.linspace(1, 0, j - i) ** p; e[j:] = 0.0
    return x * e
def fade_mus(x, t0=59.2, t1=59.8, p=1.4):
    e = np.ones(N); i = int(t0 * SR); j = min(N, int(t1 * SR))
    e[i:j] = np.linspace(1, 0, j - i) ** p; e[j:] = 0.0
    return x * e
mix = np.stack([fade_mus(MUS_L * GM) + fade(SFX_L * GS), fade_mus(MUS_R * GM) + fade(SFX_R * GS)], 1)
mix = hp(mix.T, 28).T
os.makedirs('audio', exist_ok=True)
np.clip(mix / (np.abs(mix).max() + 1e-9) * 0.9, -1, 1).astype(np.float32).tofile('audio/raw.f32')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', 'audio/raw.f32', 'audio/raw.wav'], check=True)
def meas(p):
    m = subprocess.run(['ffmpeg', '-nostats', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(m.split('I:')[-1].split('LUFS')[0]), float(m.split('Peak:')[-1].split('dBFS')[0])
I, TP = meas('audio/raw.wav'); g = -14.0 - I
for it in range(6):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', 'audio/raw.wav', '-af', f'volume={g:.2f}dB,aresample=192000,alimiter=limit=0.75:attack=3:release=50:level=false,aresample={SR}', 'audio/mix.wav'], check=True)
    I, TP = meas('audio/mix.wav'); print('pass', it, 'I=%.2f LUFS  TP=%.2f dBFS' % (I, TP))
    if abs(I + 14) < 0.05: break
    g += -14 - I
for it in range(3):   # 真峰值兜底：不超过 −1.5 dBFS
    if TP <= -1.5: break
    g -= (abs(TP) - 1.5) * 0.5
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', 'audio/raw.wav', '-af', f'volume={g:.2f}dB,aresample=192000,alimiter=limit=0.75:attack=3:release=50:level=false,aresample={SR}', 'audio/mix.wav'], check=True)
    I, TP = meas('audio/mix.wav'); print('tp pass', it, 'I=%.2f LUFS  TP=%.2f dBFS' % (I, TP))
_chk = subprocess.run(['ffmpeg', '-v', 'error', '-i', 'audio/mix.wav', '-f', 'f32le', '-ac', '2', '-ar', '48000', '-'], capture_output=True)
_fin = np.frombuffer(_chk.stdout, dtype=np.float32)
print('成片音频：最大绝对值 %.3f   RMS %.1f dBFS   |x|>=0.99 的样本 %d' % (
    np.abs(_fin).max(), 20 * np.log10(np.sqrt(np.mean(_fin ** 2)) + 1e-9), int((np.abs(_fin) >= 0.99).sum())))
json.dump(sorted(EV), open('audio/events.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
for f in ('audio/raw.f32', 'audio/raw.wav'):
    if os.path.exists(f): os.remove(f)
print('已生成 audio/mix.wav  事件数 %d' % len(EV))
