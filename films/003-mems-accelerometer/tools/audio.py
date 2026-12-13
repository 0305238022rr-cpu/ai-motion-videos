# MEMS 加速度计原理 · 配乐 + 音效（全部用代码合成，120 拍/分，一拍 0.5 秒，一小节 2 秒）
# 运行：python tools/audio.py  → audio/mix.wav（成片渲染时会自动配上）
# 需要：numpy、scipy（见 requirements.txt），以及命令行里能用的 ffmpeg（做响度标准化：−14 LUFS，真峰值不超过 −1.5 dB）
# 画面里每个动作的时间点在 web/src/shots/ 和 web/main.js；改了画面时间，记得在下面“音效”部分把对应的声音也挪过去。
# 和画面共用同一张时间表：每个看得见的动作都落在 0.5 秒的格子上，并配一个听得见的音。
import numpy as np, subprocess, json, os
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # 以项目根目录为工作目录
from scipy.signal import butter, sosfilt, sosfiltfilt

SR = 48000; DUR = 60.0; N = int(SR * DUR); BEAT = 0.5; BAR = 2.0
rs = np.random.default_rng(23)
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
def smooth(x, a, b): u = np.clip((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)

# ---------- 乐器 ----------
def kick(g=1.0):
    d = 0.34; t = tt(d); f = 44 + 95 * np.exp(-t * 36); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 10)
    x += 0.22 * hp(rs.standard_normal(len(t)), 2500) * np.exp(-t * 170); return x * g
def hat(g=1.0, d=0.05):
    t = tt(d); return hp(rs.standard_normal(len(t)), 7500, 4) * np.exp(-t / d * 5) * g
def clap(g=1.0):
    t = tt(0.18); x = bp(rs.standard_normal(len(t)), 1000, 3800) * (np.exp(-t * 24) + 0.5 * np.exp(-((t - 0.012) % 0.011) * 400) * (t < 0.035)); return x * g
def snare(g=1.0):
    t = tt(0.2); return (0.6 * np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) + bp(rs.standard_normal(len(t)), 1500, 7000) * np.exp(-t * 18)) * g
def pluck(m, d=0.5, bright=3200, g=1.0):
    t = tt(d); f = mhz(m); x = (2 * ((f * t) % 1) - 1) * 0.6 + np.sin(2 * np.pi * f * t) * 0.6
    x = lp(x, bright) * np.exp(-t * 7.5) * env(d, 0.003, 0.03); return x * g
def bell(m, d=1.2, g=1.0):
    t = tt(d); f = mhz(m); x = np.sin(2 * np.pi * f * t + 2.2 * np.exp(-t * 6) * np.sin(2 * np.pi * f * 3.01 * t))
    x += 0.4 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 5); return x * np.exp(-t * 3.2) * env(d, 0.002, 0.1) * g
def pad(notes, d, g=1.0, bright=1400, a=0.6, r=0.9):
    t = tt(d); x = np.zeros(len(t))
    for m in notes:
        f = mhz(m)
        for det in (-0.006, 0, 0.007): x += 2 * ((f * (1 + det) * t + rs.random()) % 1) - 1
    x = lp(x / (3 * len(notes)), bright, 2) * env(d, a, r); return x * g
def bass(m, d, g=1.0):
    t = tt(d); f = mhz(m); x = np.sin(2 * np.pi * f * t) + 0.35 * lp(2 * ((f * t) % 1) - 1, 420)
    return x * env(d, 0.008, 0.06) * np.exp(-t * 1.2) * g
def lead(m, d, g=1.0, bright=4200):
    t = tt(d); f = mhz(m) * (1 + 0.004 * np.sin(2 * np.pi * 5.5 * t) * smooth(t, 0.1, 0.3)); ph = np.cumsum(f) / SR
    x = sum(2 * ((ph * (1 + det) + k * 0.13) % 1) - 1 for k, det in enumerate((-0.007, 0, 0.006)))
    return lp(x / 3, bright) * env(d, 0.01, 0.12) * g
def crash(g=1.0, d=2.2):
    t = tt(d); return hp(rs.standard_normal(len(t)), 4500, 2) * np.exp(-t * 2.2) * env(d, 0.002, 0.3) * g
def noise_sweep(d, f0, f1, q=0.5, g=1.0, shape='up'):
    n = int(d * SR); blk = 2048; hop = 1024; x = rs.standard_normal(n + blk); out = np.zeros(n + blk); w = np.hanning(blk)
    for i in range(0, n, hop):
        fc = f0 * (f1 / f0) ** (i / n); lo = max(40, fc * (1 - q / 2)); hi = min(SR / 2 - 200, fc * (1 + q / 2))
        out[i:i + blk] += sosfiltfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x[i:i + blk]) * w
    out = out[:n]; u = np.linspace(0, 1, n)
    e = u ** 2 if shape == 'up' else (np.sin(np.pi * u) ** 1.5 if shape == 'arc' else (1 - u) ** 2)
    return out * e * g

# ---------- 音效 ----------
def thud(g=1.0, f=62):
    t = tt(0.35); return (np.sin(2 * np.pi * np.cumsum(f + 50 * np.exp(-t * 30)) / SR) * np.exp(-t * 12) + 0.4 * lp(rs.standard_normal(len(t)), 500) * np.exp(-t * 30)) * g
def click(g=1.0, f=2400):
    t = tt(0.03); return (np.sin(2 * np.pi * f * t) * np.exp(-t * 220) + 0.5 * hp(rs.standard_normal(len(t)), 4000) * np.exp(-t * 400)) * g
def blip(m, g=1.0, d=0.11):
    t = tt(d); return (np.sin(2 * np.pi * mhz(m) * t) + 0.3 * np.sin(2 * np.pi * mhz(m) * 2 * t)) * env(d, 0.004, 0.06) * g
def squish(g=1.0, d=0.4, f0=1400):   # 溶掉牺牲层：越来越闷的“嘶——”
    t = tt(d); x = rs.standard_normal(len(t)); out = np.zeros(len(t)); blk = 2048
    for i in range(0, len(t), blk): out[i:i + blk] = lp(x[i:i + blk], max(120, f0 * 0.25 ** (i / len(t))))
    return out * env(d, 0.01, d * 0.6) * g
def impact(g=1.0):
    t = tt(1.6); x = np.sin(2 * np.pi * np.cumsum(38 + 60 * np.exp(-t * 14)) / SR) * np.exp(-t * 3.5)
    x += 0.5 * lp(rs.standard_normal(len(t)), 900) * np.exp(-t * 9) + 0.25 * hp(rs.standard_normal(len(t)), 5000) * np.exp(-t * 5); return x * g
def servo(d, f0, f1, g=1.0):   # 机械移动：开盖、掩膜升降、转屏
    t = tt(d); f = f0 * (f1 / f0) ** (t / d); ph = 2 * np.pi * np.cumsum(f) / SR
    x = (np.sign(np.sin(ph)) * 0.4 + np.sin(ph * 2.01) * 0.3 + np.sin(ph * 7.3) * 0.12) * (1 + 0.25 * np.sin(2 * np.pi * 31 * t))
    x = bp(x, 180, 2600) + 0.12 * bp(rs.standard_normal(len(t)), 1500, 5000)
    return x * env(d, 0.08, 0.12) * g
def shimmer(notes, g=1.0, step=0.06, d=1.4):
    out = np.zeros(int((d + step * len(notes)) * SR))
    for k, m in enumerate(notes): b = bell(m, d, 1.0); i = int(k * step * SR); out[i:i + len(b)] += b
    return out * g
def ui_pop(g=1.0, m=88):
    b = blip(m, 0.8, 0.07); c = click(0.5, 3600); out = b.copy(); out[:len(c)] += c; return out * g
def uvhum(d, g=1.0):   # 紫外曝光：带高频颤动的嗡声
    t = tt(d); x = np.sign(np.sin(2 * np.pi * 118 * t)) * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 2360 * t)))
    return bp(x, 700, 6500) * env(d, 0.03, 0.08) * g
def plasma(d, g=1.0):   # 等离子体刻蚀：嘶嘶声 + 低频抖动
    t = tt(d); x = hp(rs.standard_normal(len(t)), 1800) * (0.55 + 0.45 * np.sign(np.sin(2 * np.pi * 97 * t))) + 0.5 * bp(rs.standard_normal(len(t)), 300, 1200)
    return x * env(d, 0.04, 0.2) * g
def boing(d=1.3, g=1.0):   # 质量块悬空后晃几下
    t = tt(d); f = 196 * (1 + 0.12 * np.exp(-t * 3) * np.sin(2 * np.pi * 1.5 * t)); ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.4 * np.sin(2 * ph) + 0.15 * np.sin(3 * ph)
    return x * np.exp(-t * 2.6) * env(d, 0.004, 0.2) * g
def rotor(t, f, g=1.0):   # 无人机旋翼：f 是随时间变化的转速（Hz）
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(ph * k) / k for k in (1, 2, 3, 4, 5)) * (1 + 0.12 * np.sin(2 * np.pi * 23 * t))
    x = bp(x, 120, 3200) + 0.25 * bp(rs.standard_normal(len(t)), 1500, 6000) * (0.6 + 0.4 * np.sin(ph))
    return x * env(len(t) / SR, 0.25, 0.35) * g
def engine(d, g=1.0):   # 汽车行驶：低频轰鸣 + 路噪
    t = tt(d); ph = 2 * np.pi * np.cumsum(74 + 10 * np.sin(2 * np.pi * 0.7 * t)) / SR
    x = np.sign(np.sin(ph)) * 0.5 + np.sin(ph * 2) * 0.3 + lp(rs.standard_normal(len(t)), 420) * 0.8
    return lp(x, 900) * env(d, 0.2, 0.03) * g
def crunch(g=1.0):   # 车身溃缩
    t = tt(0.7); x = bp(rs.standard_normal(len(t)), 500, 4500) * (np.exp(-t * 9) + 0.6 * np.exp(-((t - 0.05) % 0.045) * 90) * (t < 0.3))
    return x * g
def tinkle(g=1.0):   # 碎玻璃
    out = np.zeros(int(0.9 * SR))
    for k in range(14):
        i = int(rs.uniform(0.02, 0.6) * SR); d = rs.uniform(0.03, 0.09); t = tt(d); f = rs.uniform(3500, 9000)
        b = np.sin(2 * np.pi * f * t) * np.exp(-t * 60) * rs.uniform(0.3, 1.0); out[i:i + len(b)] += b
    return out * g
def airbag(g=1.0):   # 气囊弹出：“噗” + 低频一顶
    t = tt(0.5); x = bp(rs.standard_normal(len(t)), 250, 3200) * (1 - np.exp(-t * 400)) * np.exp(-t * 11)
    x += 0.8 * np.sin(2 * np.pi * np.cumsum(70 + 90 * np.exp(-t * 40)) / SR) * np.exp(-t * 16)
    return x * g

# ---------- 和声与编曲（30 小节）----------
# Dm9 → B♭ → Gm9 → C 循环；最后两小节落在 F 大调
Dm9 = ([50, 53, 57, 60, 64], 38); Bb = ([46, 50, 53, 57, 62], 34); Gm9 = ([55, 58, 62, 65, 69], 43); Cc = ([48, 52, 55, 62, 64], 36); Fmaj9 = ([53, 57, 60, 64, 67], 41)
PROG = [[Dm9, Bb, Gm9, Cc][b % 4] for b in range(28)] + [Fmaj9, Fmaj9]
def section(b):
    t0 = b * BAR
    if t0 < 2: return 'intro'      # 0–2    手机倾斜
    if t0 < 6: return 'lite'       # 2–6    片名
    if t0 < 14: return 'build'     # 6–14   开盖、结构
    if t0 < 30: return 'main'      # 14–30  原理
    if t0 < 40: return 'break'     # 30–40  制造
    if t0 < 44: return 'main2'     # 40–44  三轴
    if t0 < 54: return 'climax'    # 44–54  三个应用
    if t0 < 56: return 'pre'       # 54–56  悬念
    return 'outro'                 # 56–60  收尾
for b, (ch, root) in enumerate(PROG):
    t0 = b * BAR; sec = section(b)
    if sec == 'outro':
        if b == 28:
            add(pad(ch[:5], 4.6, 0.62, 2400, 0.05, 1.8), t0, 1.0, -0.1); add(pad([m + 12 for m in ch[1:4]], 4.6, 0.25, 3200, 0.05, 1.8), t0, 1.0, 0.25)
            add(bass(root - 12, 3.8, 0.9), t0)
        continue
    bright = {'intro': 1000, 'lite': 1500, 'build': 1700, 'main': 1900, 'break': 1300, 'main2': 2100, 'climax': 2600, 'pre': 1500}[sec]
    pg = 0.5 if sec in ('intro', 'break', 'pre') else 0.4
    add(pad(ch[:4], BAR + 0.9, pg, bright, 0.25 if sec != 'intro' else 0.8), t0 - 0.2, 1.0, -0.15)
    add(pad([m + 12 for m in ch[1:4]], BAR + 0.9, 0.2, bright * 1.6), t0 - 0.2, 1.0, 0.25)
    # 低音
    if sec in ('lite', 'build'):
        for k in (0, 1.5, 2.5): add(bass(root, 0.45, 0.72), t0 + k * BEAT)
    elif sec in ('main', 'main2', 'climax'):
        for k in (0, 1.5, 2, 3, 3.5): add(bass(root, 0.42, 0.78), t0 + k * BEAT)
    elif sec in ('break', 'pre'):
        add(bass(root - 12 if root > 36 else root, BAR + 0.1, 0.55), t0)
    # 鼓
    if sec == 'lite':
        for k in range(4):
            tk = t0 + k * BEAT
            if tk >= 2.5: add(kick(0.8), tk)
        for k in range(8):
            th = t0 + k * BEAT / 2
            if th > 2.5: add(hat(0.08 + 0.04 * (k % 2)), th, 1, 0.3)
    if sec == 'build':
        for k in (0, 2): add(kick(0.8), t0 + k * BEAT)
        add(clap(0.26), t0 + 2 * BEAT, 1, -0.1)
        for k in range(8): add(hat(0.08 + 0.05 * (k % 2)), t0 + k * BEAT / 2, 1, 0.3)
    if sec in ('main', 'main2', 'climax'):
        for k in range(4): add(kick(0.95), t0 + k * BEAT)
        for k in (1, 3): add(clap(0.28), t0 + k * BEAT, 1, -0.1)
        for k in range(16): add(hat(0.06 + 0.07 * (k % 4 == 2) + 0.03 * (k % 2), 0.04 + (0.09 if (sec != 'main' and k % 8 == 6) else 0.0)), t0 + k * BEAT / 4, 1, 0.35 if k % 2 else -0.2)
    # 琶音
    if sec == 'intro':
        for k, idx in enumerate([0, 2, 4, 3]):
            if k >= 2: add(pluck(ch[idx] + 12, 0.8, 2000, 0.26), t0 + k * BEAT, 1, 0.4 * (-1) ** k)
    elif sec in ('lite', 'build'):
        for k in range(8):
            if t0 + k * BEAT / 2 >= 2.0: add(pluck(ch[[0, 2, 3, 4, 2, 3, 1, 3][k]] + 12, 0.45, 2600, 0.27), t0 + k * BEAT / 2, 1, 0.5 * (-1) ** k)
    elif sec in ('main', 'main2', 'climax'):
        seq = [0, 2, 4, 2, 3, 2, 4, 3, 0, 2, 4, 2, 3, 4, 3, 1]
        for k in range(16): add(pluck(ch[seq[k]] + (24 if sec != 'main' and k % 4 == 2 else 12), 0.3, 3700 if sec != 'main' else 3100, 0.22), t0 + k * BEAT / 4, 1, 0.55 * (-1) ** k)
    elif sec in ('break', 'pre'):
        for k, idx in enumerate([0, 2, 3, 4]): add(bell(ch[idx] + 24, 1.4, 0.13), t0 + k * BEAT, 1, 0.45 * (-1) ** k)
# 应用段主旋律（44–56 秒）
MEL = [(44.0, 86, 0.9), (45.0, 82, 0.45), (45.5, 79, 0.45), (46.0, 88, 0.9), (47.0, 84, 0.45), (47.5, 79, 0.45), (48.0, 81, 0.9), (49.0, 84, 0.45), (49.5, 88, 0.45),
       (50.0, 86, 0.9), (51.0, 84, 0.45), (51.5, 81, 0.45), (52.0, 82, 1.4), (53.5, 86, 0.45), (54.0, 79, 0.9), (55.0, 76, 0.9)]
for t0, m, d in MEL: add(lead(m, d, 0.16), t0, 1, 0.1)
add(lead(81, 3.6, 0.15, 3200) * np.linspace(1, 0, int(3.6 * SR)) ** 1.5, 56.0, 1, 0.1)
# 片尾：大调和弦 + 铃
add(shimmer([65, 69, 72, 76, 79, 84], 0.13, 0.08, 2.6), 56.0, 1, 0.2)
add(kick(0.8), 56.0); add(crash(0.12, 3.0), 56.0, 1, 0.1)
# 悬念段：一条往上推的噪声，把最后的大和弦“托”出来
add(noise_sweep(1.6, 400, 7000, 0.7, 0.16, 'up'), 54.4, 1, 0)
# 打击加花：几个大转场前的军鼓滚奏
for tend, n in ((14.0, 8), (40.0, 12), (44.0, 8)):
    for k in range(n): add(snare(0.05 + 0.12 * k / n), tend - (n - k) * BEAT / 4, 1, -0.1)
MUS_L, MUS_R = L.copy(), R.copy(); L[:] = 0; R[:] = 0

EV = []   # (时间, 名称) —— 供声画核对
def sfx(buf, t, g=1.0, pan=0.0, name=None):
    add(buf, t, g, pan)
    if name: EV.append((round(t, 3), name))
# ---------- A：0–5 秒 手机倾斜 ----------
for k, tk in enumerate([0.5, 1.0, 1.5, 2.0]):
    sfx(noise_sweep(0.22, 500 + 80 * k, 1800 + 250 * k, 0.9, 0.2, 'arc'), tk - 0.11, 1, [-0.5, 0.5, 0.0, 0.3][k], f'倾斜{k + 1}')
    sfx(blip([74, 76, 77, 81][k], 0.16, 0.09), tk, 1, [-0.5, 0.5, 0.0, 0.3][k])
sfx(impact(0.9), 2.5, 1, 0, '片名'); sfx(crash(0.22), 2.5, 1, 0.1)
sfx(bell(86, 1.6, 0.22), 2.75, 1, 0.2, '片名后半句')
sfx(noise_sweep(1.1, 300, 6000, 0.7, 0.3, 'up'), 3.9, 1, 0, '推近芯片'); sfx(ui_pop(0.4, 86), 4.2, 1, 0.4, '标注芯片')
sfx(noise_sweep(0.5, 500, 7000, 0.8, 0.35, 'up'), 4.5); sfx(impact(0.55), 5.0, 1, 0, '切·芯片')
# ---------- B：5–15 秒 封装 → 结构 → 推入俯视 ----------
sfx(shimmer([74, 81, 86], 0.12, 0.07, 1.6), 5.0, 1, 0.3)
sfx(thud(0.5, 60), 6.0, 1, 0, '开盖'); sfx(servo(0.9, 180, 300, 0.16), 6.0, 1, 0)
sfx(ui_pop(0.4, 84), 6.5, 1, -0.3, '标注 MEMS / ASIC')
sfx(noise_sweep(1.8, 500, 2600, 0.9, 0.12, 'arc'), 7.0, 1, 0.1, '推近结构')
for k, tl in enumerate([7.5, 8.0, 8.5, 9.0]):
    sfx(click(0.3, 3000 + 200 * k), tl, 1, 0.5, f'标签{k + 1}'); sfx(bell([74, 77, 81, 84][k], 1.2, 0.28), tl, 1, 0.5)
sfx(noise_sweep(2.4, 250, 2400, 0.8, 0.14, 'arc'), 10.2, 1, -0.1, '推入俯视')
sfx(thud(0.6, 46), 15.0, 1, 0, '进入原理'); sfx(shimmer([69, 74, 81, 86], 0.11, 0.07, 1.8), 15.0, 1, 0.2)
# ---------- C：15–31 秒 原理 ----------
sfx(ui_pop(0.4, 81), 15.5, 1, -0.4, 'C1 C2 标注')
sfx(ui_pop(0.36, 77), 16.0, 1, 0.6, '曲线面板')
sfx(blip(88, 0.2, 0.12), 17.0, 1, 0.5, '局部放大镜'); sfx(bell(93, 1.0, 0.1), 17.0, 1, 0.5)
for k, ta in enumerate([19.0, 21.0]):
    sfx(thud(0.85, 58), ta, 1, 0, f'加速度{k + 1}'); sfx(sweep(420 - 60 * k, 250, 0.3, 0.8) * env(0.3, 0.01, 0.2) * 0.2, ta, 1, 0.2)
    for j in range(3): sfx(blip(84 - 2 * k - 2 * j, 0.13, 0.07), ta + 0.1 + j * 0.07, 1, 0.6)
tv = tt(2.0); sfx(thud(0.7, 58), 23.0, 1, 0, '振动'); sfx(np.sin(2 * np.pi * 150 * tv) * np.sin(2 * np.pi * 2 * tv) * env(2.0, 0.08, 0.12) * 0.22, 23.0, 1, 0.1)
sfx(thud(0.8, 58), 25.0, 1, 0, '公式'); sfx(bell(86, 1.6, 0.26), 25.0, 1, -0.3)
sfx(blip(81, 0.2, 0.12), 26.0, 1, -0.4, '1 g → 3 nm'); sfx(blip(84, 0.2, 0.12), 27.0, 1, -0.4, '头发丝')
for k, tl in enumerate([28.0, 28.5, 29.0, 29.5]): sfx(blip([74, 77, 79, 81][k], 0.28, 0.12), tl, 1, -0.4 + 0.2 * k, f'因果链{k + 1}')
sfx(bell(86, 1.6, 0.3), 29.5, 1, 0.3, '总结')
sfx(noise_sweep(0.5, 500, 7000, 0.8, 0.35, 'up'), 30.5); sfx(impact(0.75), 31.0, 1, 0, '切·制造')
# ---------- D：31–39 秒 制造 ----------
sfx(shimmer([69, 74, 81], 0.12, 0.06, 1.6), 31.0, 1, -0.2)
sfx(noise_sweep(1.3, 300, 1800, 0.9, 0.12, 'arc'), 31.1, 1, 0, '降到剖面')
sfx(noise_sweep(0.45, 2500, 9000, 0.7, 0.3, 'arc'), 32.28, 1, 0, '切开'); sfx(click(0.4, 4200), 32.5, 1, 0)
for k in range(4): sfx(click(0.22, 2600 + 300 * k), 32.6 + 0.1 * k, 1, 0.6, f'层名{k + 1}')
sfx(thud(0.75, 62), 33.0, 1, 0, '①光刻'); sfx(servo(0.35, 420, 300, 0.14), 33.0, 1, 0)
sfx(uvhum(0.45, 0.13), 33.3, 1, 0, '紫外曝光')
sfx(servo(0.3, 300, 420, 0.1), 33.65, 1, 0)
sfx(noise_sweep(0.25, 3000, 1200, 0.8, 0.14, 'arc'), 33.75, 1, 0.2)
sfx(thud(0.75, 62), 34.0, 1, 0, '②刻蚀'); sfx(plasma(0.78, 0.13), 34.0, 1, 0)
sfx(click(0.25, 3200), 34.8, 1, 0.2)
sfx(thud(0.75, 62), 35.0, 1, 0, '③释放'); sfx(squish(0.5, 0.8, 2600), 35.0, 1, 0, '溶掉牺牲层')
sfx(thud(0.6, 70), 36.0, 1, 0, '质量块晃动'); sfx(boing(1.3, 0.22), 36.0, 1, 0)
for k, tl in enumerate([36.5, 37.0, 37.5]): sfx(blip([74, 79, 86][k], 0.26, 0.13), tl, 1, -0.3 + 0.3 * k, f'结果标注{k + 1}')
sfx(bell(86, 1.4, 0.22), 37.5, 1, 0.3)
sfx(noise_sweep(0.4, 500, 8000, 0.7, 0.36, 'up'), 38.6); sfx(impact(0.8), 39.0, 1, 0, '切·三轴')
# ---------- E：39–43 秒 三轴 ----------
for k, (ta, m) in enumerate([(40.0, 74), (41.0, 77), (42.0, 81)]):
    pn = -0.5 + 0.5 * k
    sfx(thud(0.8, 60), ta, 1, pn, f'{"XYZ"[k]} 轴'); sfx(bell(m, 1.3, 0.32), ta, 1, pn); sfx(bell(m + 12, 1.0, 0.14), ta, 1, pn)
    sfx(sweep(260, 520, 0.5, 0.7) * env(0.5, 0.02, 0.3) * 0.12, ta, 1, pn)
sfx(noise_sweep(0.5, 500, 8000, 0.7, 0.36, 'up'), 42.5); sfx(impact(0.85), 43.0, 1, 0, '切·应用1')
# ---------- F：43–55 秒 三个应用 ----------
sfx(ui_pop(0.3, 84), 43.3, 1, -0.5, '面板')
td = tt(4.0); tm = 43.0 + td   # 旋翼：阵风时变调，纠正时转速升高
fd = 185 * (1 + 0.07 * smooth(tm, 44.0, 44.4) * (1 - smooth(tm, 44.9, 45.6)) + 0.08 * smooth(tm, 44.45, 44.9) * (1 - smooth(tm, 45.0, 45.7)))
sfx(rotor(td, fd, 0.05), 43.0, 1, -0.3, '旋翼')
sfx(noise_sweep(0.9, 350, 2600, 0.7, 1.1, 'arc'), 43.92, 1, -0.2, '阵风')
sfx(blip(88, 0.2, 0.1), 44.5, 1, 0.3, '飞控纠正'); sfx(servo(0.5, 380, 620, 0.12), 44.5, 1, 0.3)
sfx(ui_pop(0.36, 86), 45.5, 1, 0.2, '标注 加速度计')
sfx(noise_sweep(0.4, 500, 8000, 0.7, 0.34, 'up'), 46.6); sfx(impact(0.7), 47.0, 1, 0, '切·应用2')
sfx(servo(0.6, 480, 760, 0.15), 47.5, 1, -0.2, '转屏'); sfx(click(0.3, 3600), 48.1, 1, -0.2)
for k, ts in enumerate([48.5, 49.0, 49.5, 50.0, 50.5]):
    sfx(thud(0.55, 74), ts, 1, -0.25, f'第{k + 1}步'); sfx(blip(79 + 2 * k, 0.15, 0.08), ts + 0.04, 1, 0.5)
sfx(noise_sweep(0.4, 500, 8000, 0.7, 0.34, 'up'), 50.6); sfx(impact(0.7), 51.0, 1, 0, '切·应用3')
sfx(engine(1.0, 0.16), 51.0, 1, -0.4, '行驶')
sfx(impact(1.0), 52.0, 1, 0, '撞击'); sfx(crunch(0.5), 52.0, 1, 0.2); sfx(tinkle(0.12), 52.05, 1, 0.3); sfx(crash(0.2, 1.2), 52.0, 1, 0)
sfx(airbag(0.6), 52.25, 1, -0.2, '气囊弹出')
sfx(ui_pop(0.36, 84), 53.0, 1, -0.1, '标注 加速度计'); sfx(ui_pop(0.36, 88), 53.5, 1, -0.2, '标注 气囊')
sfx(noise_sweep(0.9, 3000, 200, 0.8, 0.3, 'down'), 54.1, 1, 0); sfx(thud(0.7, 44), 55.0, 1, 0, '闪黑')
# ---------- G：55–60 秒 收尾 ----------
sfx(bell(81, 2.2, 0.2), 56.0, 1, 0, '总结'); sfx(blip(86, 0.16, 0.1), 56.0, 1, 0.4)
sfx(bell(88, 1.8, 0.22), 56.5, 1, -0.3, '挑战1'); sfx(bell(91, 1.8, 0.22), 57.0, 1, 0.3, '挑战2')
SFX_L, SFX_R = L.copy(), R.copy()

# ---------- 混音 ----------
def fade(x):
    e = np.ones(N); n0 = int(59.2 * SR); e[n0:] = np.linspace(1, 0, N - n0) ** 1.6; return x * e
def rms(x, a, b): return 20 * np.log10(np.sqrt(np.mean(x[int(a * SR):int(b * SR)] ** 2)) + 1e-9)
GM, GS = 0.42, 1.2
for nm, a, b in [('片名', 2.5, 2.9), ('开盖', 6.0, 6.3), ('加速度1', 19.0, 19.3), ('①光刻', 33.0, 33.3), ('X 轴', 40.0, 40.3), ('阵风', 44.0, 44.4), ('撞击', 52.0, 52.4), ('总结', 56.0, 56.4)]:
    print(f'{nm}: 配乐 {rms(MUS_L * GM, a, b):.1f} dB  音效 {rms(SFX_L * GS, a, b):.1f} dB')
mix = np.stack([fade(MUS_L * GM + SFX_L * GS), fade(MUS_R * GM + SFX_R * GS)], 1)
mix = hp(mix.T, 28).T
os.makedirs('audio', exist_ok=True)
np.clip(mix / (np.abs(mix).max() + 1e-9) * 0.9, -1, 1).astype(np.float32).tofile('audio/raw.f32')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', 'audio/raw.f32', 'audio/raw.wav'], check=True)
def meas(p):
    m = subprocess.run(['ffmpeg', '-nostats', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(m.split('I:')[-1].split('LUFS')[0]), float(m.split('Peak:')[-1].split('dBFS')[0])
I, TP = meas('audio/raw.wav'); g = -14.0 - I
for it in range(4):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', 'audio/raw.wav', '-af', f'volume={g:.2f}dB,aresample=192000,alimiter=limit=0.77:attack=3:release=50:level=false,aresample={SR}', 'audio/mix.wav'], check=True)
    I, TP = meas('audio/mix.wav'); print('pass', it, I, TP)
    if abs(I + 14) < 0.2: break
    g += -14 - I
json.dump(sorted(EV), open('audio/events.json', 'w'), ensure_ascii=False, indent=0)
for f in ('audio/raw.f32', 'audio/raw.wav'):
    if os.path.exists(f): os.remove(f)
print('已生成 audio/mix.wav')
