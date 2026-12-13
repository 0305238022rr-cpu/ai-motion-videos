# MEMS 陀螺仪原理 · 配乐 + 音效（全部用代码合成，120 拍/分，一拍 0.5 秒，一小节 2 秒）
# 运行：python tools/audio.py  → audio/mix.wav（成片渲染时自动配上）+ audio/events.json（声画核对）
# 需要：numpy、scipy（见 requirements.txt），以及命令行里能用的 ffmpeg（响度标准化：−14 LUFS，真峰值不超过 −1.5 dB）
# 画面动作落在 0.5 秒格子上；下面的音效时间点和画面时间表一一对应，改了画面时间记得同步改这里。
import numpy as np, subprocess, json, os
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # 以项目根目录为工作目录
from scipy.signal import butter, sosfilt, sosfiltfilt

SR = 48000; DUR = 60.0; N = int(SR * DUR); BEAT = 0.5; BAR = 2.0
rs = np.random.default_rng(71)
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

# ---------- 乐器（金属 / 玻璃质感）----------
def mbar(m, d=1.2, g=1.0, bright=5600):   # 金属拨弦：非谐泛音，像敲一根金属条
    t = tt(d); f = mhz(m); x = 0.0
    for r, a, dec in ((1.0, 1.0, 2.0), (2.756, 0.50, 3.2), (5.404, 0.26, 4.6), (8.933, 0.13, 6.4)):
        x = x + a * np.sin(2 * np.pi * f * r * t + 0.4 * r) * np.exp(-t * dec)
    x += 0.30 * hp(rs.standard_normal(len(t)), 3200) * np.exp(-t * 170)   # 拨片瞬态
    x = lp(x, bright, 2) * env(d, 0.002, 0.05)
    return x * g
def glass(m, d=2.0, g=1.0, ratio=3.51, idx=5.5, dec=4.2):   # FM 玻璃钟
    t = tt(d); f = mhz(m)
    I = idx * np.exp(-t * dec)
    x = np.sin(2 * np.pi * f * t + I * np.sin(2 * np.pi * f * ratio * t))
    x += 0.22 * np.sin(2 * np.pi * f * 2.01 * t) * np.exp(-t * 2.8)
    x += 0.10 * hp(rs.standard_normal(len(t)), 5000) * np.exp(-t * 30)
    return x * np.exp(-t * 2.2) * env(d, 0.002, 0.08) * g
def pad2(notes, d, g=1.0, bright=1200, a=0.6, r=0.9):   # 柔和垫底
    t = tt(d); x = np.zeros(len(t))
    for m in notes:
        f = mhz(m)
        x += np.sin(2 * np.pi * f * t + rs.uniform(0, 6.283))
        x += np.sin(2 * np.pi * f * 1.0035 * t + rs.uniform(0, 6.283))
        x += 0.22 * np.sin(2 * np.pi * f * 2 * t)
    x = lp(x / (3 * len(notes)), bright, 2)
    x *= 1 + 0.14 * np.sin(2 * np.pi * 0.11 * t + rs.uniform(0, 6.283))
    return x * env(d, a, r) * g
def subhold(m, d, g=1.0):   # 低音：正弦 + 少量谐波
    t = tt(d); f = mhz(m)
    x = np.sin(2 * np.pi * f * t + 0.25 * np.sin(2 * np.pi * 1.3 * t))
    x += 0.22 * np.sin(2 * np.pi * f * 2 * t) + 0.08 * np.sin(2 * np.pi * f * 3 * t)
    return x * env(d, 0.05, 0.25) * g
def tick(g=1.0, f=5400, d=0.055):   # 金属小敲击（节拍骨架）
    t = tt(d)
    x = 0.55 * np.sin(2 * np.pi * f * t) * np.exp(-t * 95)
    x += 0.40 * np.sin(2 * np.pi * f * 1.51 * t) * np.exp(-t * 130)
    x += 0.30 * hp(rs.standard_normal(len(t)), 6500) * np.exp(-t * 220)
    return x * g
def glass_run(notes, g=1.0, step=0.07, d=1.6):   # 一串玻璃钟（上/下行）
    out = np.zeros(int((step * (len(notes) - 1) + d) * SR))
    for k, m in enumerate(notes):
        b = glass(m, d, 1.0); i = int(k * step * SR); out[i:i + len(b)] += b
    return out * g

# ---------- 音效 ----------
def gyro(d=3.0, g=1.0, f0=62.0):   # 陀螺旋转：低沉嗡鸣 + 转速不匀 + 减速下滑
    t = tt(d); dec = smooth(t, 2.5, 3.0)
    spd = 1.0 - 0.62 * dec
    spd = spd * (1 + 0.035 * np.sin(2 * np.pi * 2.7 * t) + 0.020 * np.sin(2 * np.pi * 6.3 * t + 1.1))
    f = f0 * spd ** 0.6
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.30 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph)
    x *= 0.62 + 0.38 * np.abs(np.sin(2 * np.pi * 1.35 * t))
    x += 0.06 * bp(rs.standard_normal(len(t)), 320, 2400) * (1 + 2.2 * dec) * (0.7 + 0.3 * np.sin(2 * np.pi * 5.3 * t))
    return lp(x, 2400, 2) * env(d, 0.05, 0.05) * g
def soft_hit(d=1.3, g=1.0):   # 柔和冲击（片名 / 闪白切镜）
    t = tt(d)
    x = np.sin(2 * np.pi * np.cumsum(74 + 58 * np.exp(-t * 20)) / SR) * np.exp(-t * 6.5)
    x += 0.45 * lp(rs.standard_normal(len(t)), 700) * np.exp(-t * 9)
    x += 0.18 * hp(rs.standard_normal(len(t)), 3800) * np.exp(-t * 24)
    return x * g
def sw_click(g=1.0):   # 开关“咔”
    t = tt(0.04)
    x = 0.80 * np.sin(2 * np.pi * 3100 * t) * np.exp(-t * 240)
    x += 0.60 * hp(rs.standard_normal(len(t)), 5200) * np.exp(-t * 400)
    return x * g
def low_thud(d=0.55, f=68, g=1.0):   # 低沉一响
    t = tt(d)
    x = np.sin(2 * np.pi * np.cumsum(f + 85 * np.exp(-t * 24)) / SR) * np.exp(-t * 7.5)
    x += 0.40 * lp(rs.standard_normal(len(t)), 400) * np.exp(-t * 20)
    return x * g
def chip_drop(g=1.0):   # 芯片落在光里
    t = tt(0.5)
    x = np.sin(2 * np.pi * np.cumsum(98 + 130 * np.exp(-t * 28)) / SR) * np.exp(-t * 13)
    x += 0.45 * bp(rs.standard_normal(len(t)), 900, 5200) * np.exp(-t * 26)
    x += 0.22 * np.sin(2 * np.pi * 2600 * t) * np.exp(-t * 42)
    return x * g
def cue(m=84, g=1.0, d=0.26):   # 标注提示音（短促）
    t = tt(d); f = mhz(m)
    x = np.sin(2 * np.pi * f * t) + 0.40 * np.sin(2 * np.pi * f * 2.01 * t) + 0.16 * np.sin(2 * np.pi * f * 3.03 * t)
    return x * np.exp(-t * 12) * env(d, 0.002, 0.04) * g
def mech_slide(d=1.0, g=1.0, f0=200, f1=520):   # 机械滑动（分层 / 盖板）
    t = tt(d); f = f0 * (f1 / f0) ** (t / d)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = 0.32 * np.sign(np.sin(ph)) + 0.22 * np.sin(ph * 2.03) + 0.08 * np.sin(ph * 5.7)
    x = bp(x, 140, 2400)
    stick = 0.55 + 0.45 * np.sin(ph * 0.5 + 0.6 * np.sin(ph * 0.25))
    x = x * stick + 0.30 * bp(rs.standard_normal(len(t)), 1400, 5600) * stick
    return x * env(d, 0.10, 0.16) * g
def air_dive(d=1.0, g=1.0):   # 镜头俯冲的气流
    x = noise_sweep(d, 3200, 320, 0.8, 0.9, 'arc') + 0.12 * sweep(1900, 420, d, 0.8)
    return x * env(d, 0.12, 0.20) * g
def power_on(d=1.3, g=1.0):   # 通电起振
    t = tt(d); f = 110 * (860 / 110) ** (t / d)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.35 * np.sin(2 * np.pi * np.cumsum(f * 2) / SR)
    x = lp(x, 4200, 2) * env(d, 0.18, 0.35)
    x += 0.22 * hp(rs.standard_normal(len(t)), 2200) * np.linspace(0, 1, len(t)) * np.exp(-t * 1.2)
    return x * g
def vib_hum(d=21.5, g=1.0):   # 随振动起伏的低鸣（11.5–33 秒；音量每秒起伏两次）
    t = tt(d); f = 86 + 5 * np.sin(2 * np.pi * 0.21 * t)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.42 * np.sin(2 * ph) + 0.16 * np.sin(3 * ph)
    am = 0.42 + 0.58 * np.abs(np.sin(2 * np.pi * 1.0 * t)) ** 1.3
    x = lp(x * am, 950, 2)
    lvl = np.where(t < 5.5, 0.55, 1.0)   # 13–17 秒较轻，17 秒后略强
    x = x * lvl * np.clip(t / 1.0, 0, 1)
    return x * env(d, 0.60, 1.30) * g
def slide_tone(f0, f1, d, g=1.0, curve=0.65, bright=3800):   # 上下滑音（Ω 跳变）
    t = tt(d); f = f0 * (f1 / f0) ** ((t / d) ** curve)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.30 * np.sin(2 * np.pi * np.cumsum(f * 2) / SR)
    return lp(x, bright, 2) * env(d, 0.008, 0.09) * g
def uv_hum(d=0.8, g=1.0):   # 紫外扫描：带高频颤动的嗡声
    t = tt(d)
    x = np.sign(np.sin(2 * np.pi * 126 * t)) * (0.55 + 0.45 * np.sign(np.sin(2 * np.pi * 2430 * t)))
    x = bp(x, 800, 6800)
    x += 0.30 * bp(rs.standard_normal(len(t)), 2500, 8000) * (0.5 + 0.5 * np.sin(2 * np.pi * 37 * t))
    return x * env(d, 0.03, 0.07) * g
def plasma_hiss(d=0.8, g=1.0):   # 等离子体刻蚀
    t = tt(d)
    x = hp(rs.standard_normal(len(t)), 2000) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 103 * t)))
    x += 0.55 * bp(rs.standard_normal(len(t)), 400, 1600)
    x += 0.25 * np.sin(2 * np.pi * 3100 * t) * (0.5 + 0.5 * np.sin(2 * np.pi * 41 * t))
    return x * env(d, 0.035, 0.16) * g
def muffled_hiss(d=0.6, g=1.0):   # 释放：越来越闷的“嘶——”
    n = int(d * SR); x = rs.standard_normal(n); out = np.zeros(n)
    for i in range(0, n, 1024):
        seg = x[i:i + 1024]; u = (i + len(seg) / 2) / n
        out[i:i + len(seg)] = lp(seg, max(160, 3200 * (0.18 ** u)))
    return out * env(d, 0.01, d * 0.5) * g
def arm_sway(d=1.2, g=1.0):   # 硅臂悬空后轻晃两下
    t = tt(d); f = 300 * (1 + 0.10 * np.exp(-t * 1.6) * np.sin(2 * np.pi * 1.6 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.30 * np.sin(2 * ph)
    return x * np.exp(-t * 2.4) * env(d, 0.005, 0.20) * g
def vacuum_pull(d=0.55, g=1.0):   # 抽真空：下行气流
    return noise_sweep(d, 4200, 260, 0.75, 0.9, 'arc') * env(d, 0.05, 0.18) * g
def shutter(g=1.0):   # 相机快门
    t = tt(0.13)
    return (0.9 * hp(rs.standard_normal(len(t)), 2500) * np.exp(-t * 200)
            + 0.8 * np.sin(2 * np.pi * 1900 * t) * np.exp(-t * 160)) * g
def rotor(d=4.0, g=1.0, f0=62.0):   # 无人机旋翼（48.5 秒阵风时变调、变响）
    t = tt(d); bump = smooth(t, 1.45, 1.75) * (1 - smooth(t, 2.30, 3.10))
    f = f0 * (1 + 0.13 * bump); ph = 2 * np.pi * np.cumsum(f) / SR
    x = 0.55 * np.sin(ph) + 0.28 * np.sin(ph * 2 + 1.1) + 0.16 * np.sin(ph * 3 + 2.3) + 0.09 * np.sin(ph * 5 + 0.7)
    x = bp(x, 45, 2600) * (0.70 + 0.30 * np.abs(np.sin(ph * 0.5)))
    x += 0.42 * bp(rs.standard_normal(len(t)), 700, 5200) * (0.55 + 0.45 * np.abs(np.sin(ph * 0.5)))
    x += 0.14 * np.sin(2 * np.pi * 520 * t) * (0.5 + 0.5 * np.sin(ph * 0.5))
    x = x * (1 + 0.30 * bump)
    return x * env(d, 0.20, 0.35) * g
def gust(d=0.9, g=1.0):   # 阵风
    x = noise_sweep(d, 2600, 380, 0.7, 1.0, 'arc') + 0.10 * sweep(900, 260, d, 0.7)
    return x * env(d, 0.10, 0.28) * g
def fc_correct(d=0.8, g=1.0):   # 飞控修正：升调的机械声
    t = tt(d); f = 320 * (980 / 320) ** (t / d); ph = 2 * np.pi * np.cumsum(f) / SR
    x = 0.50 * np.sign(np.sin(ph)) + 0.35 * np.sin(ph * 2.02) + 0.15 * np.sin(ph * 3.10)
    x = bp(x, 200, 3200) + 0.20 * bp(rs.standard_normal(len(t)), 2000, 6000)
    return x * env(d, 0.06, 0.16) * g
def wheel_spin(d=2.0, g=1.0):   # 反作用轮升速：上行啸声，升到高位后保持
    t = tt(d); u = np.clip(t / (d * 0.6), 0, 1); f = 420 * (1750 / 420) ** u
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.32 * np.sin(ph * 2.01) + 0.12 * np.sin(ph * 3.02)
    x += 0.18 * bp(rs.standard_normal(len(t)), 1500, 7000) * (0.5 + 0.5 * np.sin(ph * 0.25))
    return lp(x, 5200, 2) * env(d, 0.15, 0.30) * g
def fade_black(d=0.6, g=1.0):   # 压黑：下行气流
    x = noise_sweep(d, 3800, 200, 0.75, 0.95, 'arc') + 0.12 * sweep(1400, 180, d, 0.7)
    return x * env(d, 0.06, 0.22) * g

def top_die(d=1.25, g=1.0, f0=58.0, ratio=0.76):   # 收尾：陀螺转速掉下来，音高跟着自转下滑，抖动越来越大
    t = tt(d); u = t / d
    spd = ratio ** u * (1 + 0.05 * np.sin(2 * np.pi * 3.1 * t) + 0.03 * np.sin(2 * np.pi * 7.3 * t + 1.1))
    ph = 2 * np.pi * np.cumsum(f0 * spd ** 0.6) / SR
    x = np.sin(ph) + 0.30 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph)
    x *= 0.62 + 0.38 * np.abs(np.sin(2 * np.pi * 1.35 * t))
    x += 0.10 * bp(rs.standard_normal(len(t)), 320, 2400) * (0.4 + 1.6 * u)
    return lp(x, 2400, 2) * env(d, 0.30, 0.12) * g
def rim_roll(d=1.5, g=1.0):   # 轮缘着地后绕尖端滚：越来越慢、越来越轻的金属摩擦声
    x = noise_sweep(d, 2600, 800, 0.6, 0.9, 'down')
    t = tt(d); x = x * (0.55 + 0.45 * np.abs(np.sin(2 * np.pi * np.cumsum(9.0 * (1 - 0.8 * t / d)) / SR)))
    return x * env(d, 0.02, 0.25) * g

# ---------- 和声与编曲（30 小节）----------
# 和弦循环 Am → F → C → G，每小节一个；开头停在 Am，结尾两小节落在 C 大调
CH = {
    'Am': dict(notes=[45, 52, 57, 60, 64], bass=33, bright=1000),
    'F':  dict(notes=[41, 48, 53, 57, 64], bass=29, bright=1150),
    'C':  dict(notes=[48, 52, 55, 59, 64], bass=36, bright=1250),
    'G':  dict(notes=[43, 50, 55, 59, 62], bass=31, bright=1100),
}
PLAN = ['Am', 'Am', 'Am', 'F', 'C', 'G'] + ['Am', 'F', 'C', 'G'] * 5 + ['Am', 'G'] + ['C', 'C']
def ch_at(t): return CH[PLAN[min(29, int(t // BAR))]]
ARP = [0, 2, 4, 3, 4, 2, 1, 3]        # 和弦内音级的琶音走向
# 段落（按画面分镜）：引子 / 铺垫 / 主段 / 间奏 / 主段二 / 高潮 / 悬念 / 收尾
SECT = [('intro', 0.0, 5.0), ('build', 5.0, 13.0), ('main', 13.0, 33.0), ('inter', 33.0, 39.0),
        ('main2', 39.0, 43.0), ('climax', 43.0, 55.0), ('susp', 55.0, 56.0), ('outro', 56.0, 60.0)]
def emit_pad(t, dur, ch, g, bright=None, a=None, r=None, pan=0.0):
    bright = ch['bright'] if bright is None else bright
    a = min(0.80, dur * 0.28) if a is None else a
    r = min(0.90, dur * 0.38) if r is None else r
    add(pad2(ch['notes'], dur, g, bright, a, r), t, 1.0, pan)
def arp_run(t0, t1, step, g=0.11, dur=0.40, seed=0, bright=5600):
    k = 0; t = t0
    while t < t1 - 1e-6:
        ch = ch_at(t); m = ch['notes'][ARP[(k + seed) % len(ARP)]] + 12
        add(mbar(m, dur, g(t) if callable(g) else g, bright), t, 1.0, 0.5 * (-1) ** k)
        t += step; k += 1
def tick_run(t0, t1, step, g=0.05):
    k = 0; t = t0
    while t < t1 - 1e-6:
        add(tick(g * (1.0 if k % 2 == 0 else 0.75)), t, 1.0, 0.45 * (-1) ** k)
        t += step; k += 1

# 引子 0–5 秒：陀螺在转，只有低音和几声金属点
emit_pad(0.0, 2.0, ch_at(0.0), 0.20, 700, a=1.00, r=0.90)
emit_pad(2.0, 2.0, ch_at(2.0), 0.20, 700, a=0.70, r=0.90)
emit_pad(4.0, 1.0, ch_at(4.0), 0.20, 700, a=0.50, r=0.38)      # 5 秒不切镜：垫底收一下再起句
add(subhold(33, 4.6, 0.26), 0.0, 1.0, 0.0)
for t, m, g in ((1.0, 76, 0.16), (2.0, 72, 0.13), (4.0, 79, 0.11)):
    add(mbar(m, 1.6, g, 4200), t, 1.0, 0.3 * (-1) ** int(t))

# 铺垫 5–13 秒：拆开看，垫底重新起句，金属琶音逐层进来
emit_pad(5.0, 1.0, ch_at(5.0), 0.26, 850, a=0.35, r=0.38)
emit_pad(6.0, 2.0, ch_at(6.0), 0.26, 850)
emit_pad(8.0, 2.0, ch_at(8.0), 0.26, 850)
emit_pad(10.0, 2.0, ch_at(10.0), 0.26, 850)
emit_pad(12.0, 1.0, ch_at(12.0), 0.26, 850, a=0.50, r=0.38)
for t in (5.0, 6.0, 8.0, 10.0, 12.0):
    add(subhold(ch_at(t)['bass'], 0.90, 0.40), t, 1.0, 0.0)
arp_run(6.5, 12.8, 0.5, g=0.115, dur=0.50, seed=0, bright=5200)
tick_run(9.0, 12.5, 0.5, g=0.035)

# 主段 13–33 秒：原理，骨架换成八分金属敲击 + 玻璃旋律
emit_pad(13.0, 1.0, ch_at(13.0), 0.30, 1050, a=0.30, r=0.38)
for t in (14.0, 16.0, 18.0, 20.0, 22.0, 24.0, 26.0, 28.0, 30.0):
    emit_pad(t, 2.0, ch_at(t), 0.30, 1050)
emit_pad(32.0, 1.0, ch_at(32.0), 0.30, 1050, a=0.40, r=0.38)
for b in range(7, 16):
    t0 = b * BAR
    for off in (0.0, 1.0):
        add(subhold(ch_at(t0)['bass'], 0.55, 0.45), t0 + off, 1.0, 0.0)
    if b % 2 == 0:
        add(subhold(ch_at(t0)['bass'] + 12, 0.30, 0.18), t0 + 1.75, 1.0, 0.2)
tick_run(13.5, 32.5, 0.5, g=0.055)
arp_run(14.0, 32.5, 0.5, g=0.115, dur=0.42, seed=1, bright=5600)
MEL_MAIN = [(13.5, 76, 1.2), (14.7, 72, 0.8), (15.5, 71, 1.2), (17.0, 76, 1.2), (18.5, 79, 1.2),
            (19.5, 76, 1.2), (21.0, 72, 1.4), (22.5, 74, 1.0), (23.0, 76, 2.0), (25.5, 74, 1.0),
            (27.0, 72, 1.4), (29.0, 69, 2.6)]
for t, m, d in MEL_MAIN:
    add(glass(m, d + 1.0, 0.15), t, 1.0, 0.12)

# 间奏 33–39 秒：制造，琶音撤掉，只剩机械骨架和一层暗垫
emit_pad(33.0, 1.0, ch_at(33.0), 0.24, 700, a=0.30, r=0.38)
emit_pad(34.0, 2.0, ch_at(34.0), 0.24, 700)
emit_pad(36.0, 2.0, ch_at(36.0), 0.24, 700)
emit_pad(38.0, 1.0, ch_at(38.0), 0.24, 700, a=0.50, r=0.38)
for t in (33.0, 34.0, 36.0, 38.0):
    add(subhold(ch_at(t)['bass'], 0.80, 0.36), t, 1.0, 0.0)
tick_run(33.5, 38.5, 0.5, g=0.030)
add(noise_sweep(1.2, 300, 5200, 0.7, 0.10, 'up'), 37.8, 1.0, 0.0)

# 主段二 39–43 秒：三轴，重新起句，音区抬高
emit_pad(39.0, 1.0, ch_at(39.0), 0.30, 1200, a=0.30, r=0.38)
emit_pad(40.0, 2.0, ch_at(40.0), 0.30, 1200)
emit_pad(42.0, 1.0, ch_at(42.0), 0.30, 1200, a=0.40, r=0.38)
for t in (39.0, 40.0, 42.0):
    add(subhold(ch_at(t)['bass'], 0.55, 0.42), t, 1.0, 0.0)
arp_run(39.5, 42.8, 0.5, g=0.120, dur=0.42, seed=3, bright=5800)
for t, m in ((39.4, 72), (40.4, 76), (41.4, 79)):
    add(glass(m, 1.4, 0.10), t, 1.0, 0.15)

# 高潮 43–55 秒：三个应用，最密的一层
emit_pad(43.0, 1.0, ch_at(43.0), 0.32, 1500, a=0.25, r=0.38)
for t in (44.0, 46.0, 48.0, 50.0, 52.0):
    emit_pad(t, 2.0, ch_at(t), 0.32, 1500)
emit_pad(54.0, 1.0, ch_at(54.0), 0.32, 1500, a=0.45, r=0.38)
for b in range(21, 27):
    t0 = b * BAR
    for off in (0.0, 1.0, 1.5):
        if t0 + off < 43.0 or t0 + off > 54.8: continue
        add(subhold(ch_at(t0)['bass'], 0.45, 0.42), t0 + off, 1.0, 0.0)
arp_run(43.0, 54.9, 0.25, g=lambda t: 0.075 if 47.0 <= t <= 51.0 else 0.105, dur=0.32, seed=2, bright=6000)
MEL_CLIMAX = [(43.5, 76, 0.9), (44.5, 79, 0.9), (45.5, 81, 1.3), (47.0, 79, 0.9), (48.0, 76, 0.9),
              (49.0, 77, 1.3), (50.5, 81, 0.9), (51.5, 79, 0.9), (52.5, 76, 1.8), (54.5, 74, 0.5)]
for t, m, d in MEL_CLIMAX:
    add(glass(m, d + 1.2, 0.12 if 47.0 <= t <= 51.0 else 0.15), t, 1.0, 0.12)

# 悬念 55–56 秒：全部撤掉，只留一条上推的气声和一层涨起来的 G
emit_pad(55.0, 1.0, ch_at(55.0), 0.26, 900, a=0.75, r=0.30)
add(noise_sweep(1.0, 260, 6000, 0.7, 0.11, 'up'), 55.0, 1.0, 0.0)

# 收尾 56–60 秒：C 大调，渐弱到 59.2 秒后收掉
add(pad2([48, 55, 59, 64, 67], 4.0, 0.34, 2200, 0.35, 2.00), 56.0, 1.0, -0.10)
add(pad2([60, 67, 71], 4.0, 0.16, 3200, 0.35, 2.00), 56.0, 1.0, 0.25)
add(subhold(36, 3.60, 0.50), 56.0, 1.0, 0.0)
for k, m in enumerate((72, 76, 79, 83, 79, 76)):
    add(glass(m, 2.60, 0.10), 56.0 + k * 0.6, 1.0, 0.20 * (-1) ** k)
add(glass_run([84, 88], 0.07, 0.12, 1.80), 58.2, 1.0, 0.20)
MUS_L, MUS_R = L.copy(), R.copy(); L[:] = 0; R[:] = 0

EV = []   # (时间, 名称) —— 供声画核对
def sfx(buf, t, g=1.0, pan=0.0, name=None):
    add(buf, t, g, pan)
    if name: EV.append((round(t, 3), name))

# ---------- S1 钩子 0–5 秒 ----------
sfx(gyro(3.0, 0.70), 0.0, 1.0, 0.0, '陀螺旋转')
sfx(soft_hit(1.2, 0.55), 2.5, 1.0, 0.0, '片名入'); sfx(glass(84, 2.4, 0.24), 2.52, 1.0, 0.22)
sfx(sw_click(0.50), 3.0, 1.0, 0.0, '熄灯'); sfx(low_thud(0.60, 66, 0.70), 3.0, 1.0, 0.0)
sfx(noise_sweep(0.30, 600, 6500, 0.8, 0.55, 'up'), 3.3, 1.0, 0.0, '亮灯'); sfx(sweep(180, 520, 0.30), 3.3, 0.30, 1.0, 0.0)
sfx(chip_drop(0.90), 3.8, 1.0, 0.0, '芯片落光')
sfx(cue(84, 0.50), 4.2, 1.0, 0.45, '标注·MEMS陀螺仪')

# ---------- S2 拆开看 5–13 秒 ----------
sfx(glass_run([72, 76, 79, 84], 0.13, 0.06, 1.40), 5.0, 1.0, 0.25, '起句·拆开看')   # 5 秒不切镜、不闪白：只留一串轻的玻璃钟
sfx(mech_slide(1.0, 0.55), 5.5, 1.0, 0.0, '三层竖向分开')
for k, tl in enumerate((6.5, 7.0, 7.5)):
    sfx(cue([76, 79, 81][k], 0.42), tl, 1.0, 0.40 - 0.15 * k, f'标注·{["盖板", "音叉结构", "基板"][k]}')
sfx(air_dive(1.0, 0.50), 8.0, 1.0, 0.0, '镜头俯冲')
for k, tl in enumerate((9.0, 9.5, 10.0, 10.5)):
    sfx(cue([74, 76, 79, 81][k], 0.42), tl, 1.0, 0.40 - 0.20 * k, f'标注·{["音叉臂", "驱动梳齿", "检测梳齿", "弹簧梁"][k]}')
    sfx(glass([88, 90, 92, 95][k], 1.0, 0.14), tl + 0.03, 1.0, 0.40 - 0.20 * k)
sfx(power_on(1.3, 0.50), 11.5, 1.0, 0.0, '通电起振')
sfx(vib_hum(21.5, 0.50), 11.5, 1.0, 0.05, '振动低鸣')

# ---------- S3 原理 13–33 秒 ----------
sfx(cue(81, 0.40), 13.0, 1.0, -0.40, 'HUD出现')
sfx(cue(84, 0.42), 13.3, 1.0, 0.40, '标注·驱动')
sfx(slide_tone(260, 920, 0.9, 0.42), 17.0, 1.0, 0.15, '角速度+100')
sfx(slide_tone(920, 250, 0.9, 0.42), 19.0, 1.0, 0.15, '角速度-100')
sfx(slide_tone(700, 190, 1.0, 0.42), 21.0, 1.0, 0.15, '角速度归零'); sfx(low_thud(0.40, 60, 0.40), 21.9, 1.0, 0.0)
sfx(slide_tone(260, 920, 0.9, 0.42), 23.0, 1.0, 0.15, '角速度+100')
sfx(glass(84, 2.4, 0.24), 23.0, 1.0, -0.25, '公式出现')
sfx(cue(84, 0.42), 24.0, 1.0, -0.40, '文字·侧向位移约7nm')
sfx(cue(88, 0.42), 25.0, 1.0, -0.40, '文字·比驱动振幅小700倍')
sfx(cue(86, 0.44), 27.0, 1.0, 0.40, '标注·检测梳齿')
sfx(glass_run([72, 76, 79], 0.20, 0.05, 2.20), 29.0, 1.0, 0.20, '结论')

# ---------- S4 制造 33–39 秒 ----------
sfx(soft_hit(1.1, 0.70), 33.0, 1.0, 0.0, '闪白·制造'); sfx(glass_run([72, 76, 79, 84], 0.16, 0.06, 1.40), 33.02, 1.0, -0.25)
sfx(low_thud(0.50, 74, 0.75), 34.0, 1.0, 0.0, '①光刻'); sfx(uv_hum(0.80, 0.40), 34.0, 1.0, 0.10)
sfx(low_thud(0.50, 70, 0.75), 35.0, 1.0, 0.0, '②刻蚀'); sfx(plasma_hiss(0.80, 0.42), 35.0, 1.0, 0.10)
sfx(low_thud(0.50, 78, 0.75), 36.0, 1.0, 0.0, '③释放'); sfx(muffled_hiss(0.60, 0.45), 36.0, 1.0, 0.10); sfx(arm_sway(1.2, 0.40), 36.15, 1.0, -0.20)
sfx(low_thud(0.55, 64, 0.80), 37.0, 1.0, 0.0, '④真空封装'); sfx(mech_slide(0.50, 0.60, 500, 180), 37.0, 1.0, 0.15); sfx(vacuum_pull(0.55, 0.50), 37.15, 1.0, 0.0)
sfx(glass(88, 1.8, 0.26), 37.5, 1.0, 0.35, '密封圈亮起+标注'); sfx(cue(88, 0.42), 37.5, 1.0, 0.35)

# ---------- S5 三轴 39–43 秒 ----------
sfx(soft_hit(1.0, 0.75), 39.0, 1.0, 0.0, '闪白·三轴')
for k, (ta, m) in enumerate(((40.0, 76), (41.0, 79), (42.0, 83))):
    pn = -0.40 + 0.40 * k
    sfx(low_thud(0.45, 78, 0.70), ta, 1.0, pn, f'{"XYZ"[k]}轴')
    sfx(glass(m, 1.6, 0.22), ta, 1.0, pn); sfx(glass(m + 12, 1.1, 0.10), ta + 0.02, 1.0, pn)

# ---------- S6 三个应用 43–55 秒（不放字幕）----------
sfx(soft_hit(1.0, 0.70), 43.0, 1.0, 0.0, '切·相机')
sfx(shutter(0.50), 44.0, 1.0, 0.0, '快门1')
sfx(cue(86, 0.42), 45.5, 1.0, 0.45, '标注·光学防抖')
sfx(shutter(0.50), 46.0, 1.0, 0.0, '快门2')
sfx(soft_hit(1.0, 0.70), 47.0, 1.0, 0.0, '切·无人机')
sfx(rotor(4.0, 0.90), 47.0, 1.0, -0.25, '旋翼')
sfx(mech_slide(0.9, 0.40, 380, 700), 47.5, 1.0, 0.20, '开始转向')
sfx(gust(0.9, 0.70), 48.5, 1.0, -0.20, '阵风')
sfx(fc_correct(0.8, 0.42), 49.0, 1.0, 0.20, '飞控修正')
sfx(cue(88, 0.42), 49.5, 1.0, 0.45, '标注·姿态稳定')
sfx(glass(91, 1.6, 0.20), 50.0, 1.0, 0.30, '稳在目标航向')
sfx(soft_hit(1.0, 0.70), 51.0, 1.0, 0.0, '切·卫星')
sfx(wheel_spin(2.0, 0.42), 52.0, 1.0, 0.10, '反作用轮升速')
sfx(cue(84, 0.42), 53.0, 1.0, -0.40, '标注·测角速度')
sfx(cue(88, 0.42), 53.5, 1.0, -0.40, '标注·反作用轮')

# ---------- S7 收尾 55–60 秒 ----------
sfx(fade_black(0.6, 0.60), 54.65, 1.0, 0.0, '压黑')
sfx(glass(72, 1.6, 0.22), 55.25, 1.0, 0.0, '切亮面地板')
sfx(top_die(1.25, 0.55), 55.25, 1.0, 0.25, '陀螺减速')   # 55.25–56.5 秒：转速从 5 掉到 3 rad/s
sfx(glass(84, 3.0, 0.45), 56.0, 1.0, 0.0, '总结句')
sfx(mbar(52, 1.3, 0.40, 4200), 56.5, 1.0, 0.25, '轮缘着地'); sfx(low_thud(0.45, 64, 0.50), 56.5, 1.0, 0.20)
sfx(rim_roll(1.5, 0.22), 56.5, 1.0, 0.25, '轮缘滚动')   # 56.5–58.0 秒：绕尖端滚半圈，每滚 12° 响一下，越来越疏、越来越轻
for k, (tl, g) in enumerate(((56.64, 0.26), (56.79, 0.21), (56.95, 0.16), (57.16, 0.11), (57.46, 0.07), (58.0, 0.05))):
    sfx(tick(g, 2100 + 180 * k, 0.08), tl, 1.0, 0.25)
sfx(glass(88, 3.0, 0.32), 56.5, 1.0, 0.0, '副句')   # 和轮缘着地同一拍：钟声压低一点，让金属声在前
EV.append((59.55, '片尾渐弱'))
SFX_L, SFX_R = L.copy(), R.copy()

# ---------- 混音 ----------
# 关键事件处把配乐压一下，音效不被盖住
DUCK = [(2.5, 0.50, 0.35), (5.0, 0.50, 0.25), (11.5, 0.50, 0.30), (13.0, 0.40, 0.25), (17.0, 0.50, 0.35),
        (23.0, 0.50, 0.30), (29.0, 0.60, 0.35), (33.0, 0.60, 0.45), (34.0, 0.45, 0.30), (35.0, 0.45, 0.30),
        (36.0, 0.45, 0.30), (37.0, 0.50, 0.30), (39.0, 0.60, 0.45), (40.0, 0.40, 0.25), (41.0, 0.40, 0.25),
        (42.0, 0.40, 0.25), (43.0, 0.60, 0.45), (47.0, 0.60, 0.40), (51.0, 0.60, 0.45), (52.0, 0.60, 0.40),
        (56.0, 0.80, 0.55), (56.5, 0.70, 0.45)]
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
for nm, a, b in [('5.0 起句', 5.0, 5.35), ('17.0 Ω+100', 17.0, 17.35), ('34.0 光刻', 34.0, 34.35),
                 ('43.0 切·相机', 43.0, 43.35), ('52.0 反作用轮', 52.0, 52.35), ('56.0 总结句', 56.0, 56.35)]:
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
