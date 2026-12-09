# 柔性压力传感器原理 · 配乐 + 音效（全部用代码合成，120 拍/分，一拍 0.5 秒，一小节 2 秒）
# 运行：python3 tools/audio.py  → audio/mix.wav（成片渲染时会自动配上）
# 需要：numpy、scipy（见 requirements.txt），以及命令行里能用的 ffmpeg（做响度标准化：−14 LUFS，真峰值不超过 −1.5 dB）
# 画面里每个动作的时间点在 web/film.js；改了画面时间，记得在下面“音效”部分把对应的声音也挪过去。
# 和画面共用同一张时间表：每个看得见的动作都落在 0.5 秒的格子上，并配一个听得见的音。
import numpy as np, subprocess, json, os
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))   # 以项目根目录为工作目录
from scipy.signal import butter, sosfilt, sosfiltfilt

SR = 48000; DUR = 60.0; N = int(SR * DUR); BEAT = 0.5; BAR = 2.0
rs = np.random.default_rng(11)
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
def tap(g=1.0):   # 指尖按在薄膜上：闷闷的“哒”
    t = tt(0.16); x = np.sin(2 * np.pi * np.cumsum(180 + 260 * np.exp(-t * 60)) / SR) * np.exp(-t * 38)
    x += 0.5 * lp(rs.standard_normal(len(t)), 2200) * np.exp(-t * 90); return x * g
def balltap(g=1.0):
    t = tt(0.3)
    x = 0.55 * np.sin(2 * np.pi * np.cumsum(220 + 300 * np.exp(-t * 80)) / SR) * np.exp(-t * 45)
    x += 0.3 * (np.sin(2 * np.pi * 3150 * t) + 0.6 * np.sin(2 * np.pi * 4730 * t) + 0.4 * np.sin(2 * np.pi * 6890 * t)) * np.exp(-t * 30)
    x += 0.25 * hp(rs.standard_normal(len(t)), 3000) * np.exp(-t * 250)
    return x * g
def bounce_hits(t0, h0, tHit, T1, k=0.5):
    g = 2 * h0 / (tHit - t0) ** 2; hits = [(tHit, g * (tHit - t0))]; c, T = tHit, T1
    while T > 0.006: c += T; hits.append((c, g * T / 2)); T *= k
    return hits
def thud(g=1.0, f=62):
    t = tt(0.35); return (np.sin(2 * np.pi * np.cumsum(f + 50 * np.exp(-t * 30)) / SR) * np.exp(-t * 12) + 0.4 * lp(rs.standard_normal(len(t)), 500) * np.exp(-t * 30)) * g
def click(g=1.0, f=2400):
    t = tt(0.03); return (np.sin(2 * np.pi * f * t) * np.exp(-t * 220) + 0.5 * hp(rs.standard_normal(len(t)), 4000) * np.exp(-t * 400)) * g
def blip(m, g=1.0, d=0.11):
    t = tt(d); return (np.sin(2 * np.pi * mhz(m) * t) + 0.3 * np.sin(2 * np.pi * mhz(m) * 2 * t)) * env(d, 0.004, 0.06) * g
def squish(g=1.0, d=0.4, f0=1400):
    t = tt(d); x = rs.standard_normal(len(t)); out = np.zeros(len(t)); blk = 2048
    for i in range(0, len(t), blk): out[i:i + blk] = lp(x[i:i + blk], max(120, f0 * 0.25 ** (i / len(t))))
    return out * env(d, 0.01, d * 0.6) * g
def zap(g=1.0, up=True, d=0.45):
    t = tt(d); f = (320 * (4 ** (t / d))) if up else (1300 * (0.25 ** (t / d)))
    x = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 55 * t)))
    return bp(x, 400, 6000) * env(d, 0.005, 0.2) * np.exp(-t * 4) * g
def impact(g=1.0):
    t = tt(1.6); x = np.sin(2 * np.pi * np.cumsum(38 + 60 * np.exp(-t * 14)) / SR) * np.exp(-t * 3.5)
    x += 0.5 * lp(rs.standard_normal(len(t)), 900) * np.exp(-t * 9) + 0.25 * hp(rs.standard_normal(len(t)), 5000) * np.exp(-t * 5); return x * g
def servo(d, f0, f1, g=1.0):
    t = tt(d); f = f0 * (f1 / f0) ** (t / d); ph = 2 * np.pi * np.cumsum(f) / SR
    x = (np.sign(np.sin(ph)) * 0.4 + np.sin(ph * 2.01) * 0.3 + np.sin(ph * 7.3) * 0.12) * (1 + 0.25 * np.sin(2 * np.pi * 31 * t))
    x = bp(x, 180, 2600) + 0.12 * bp(rs.standard_normal(len(t)), 1500, 5000)
    return x * env(d, 0.08, 0.12) * g
def crackle(d, rate, g=1.0):   # 颗粒接触时的细碎“噼啪”
    n = int(d * SR); out = np.zeros(n + 2000); k = rs.poisson(rate * d)
    for _ in range(k):
        i = rs.integers(0, n); L0 = rs.integers(80, 400); amp = rs.uniform(0.3, 1.0) * (1 - i / n) ** 0.6
        out[i:i + L0] += hp(rs.standard_normal(L0), 3000) * np.exp(-np.arange(L0) / L0 * 6) * amp
    return out[:n] * g
def heartbeat(g=1.0):
    a = thud(1.0, 48); b = thud(0.55, 54); out = np.zeros(int(0.6 * SR)); out[:len(a)] += a; i = int(0.14 * SR); out[i:i + len(b)] += b[:len(out) - i]
    return lp(out, 380) * g
def shimmer(notes, g=1.0, step=0.06, d=1.4):
    out = np.zeros(int((d + step * len(notes)) * SR))
    for k, m in enumerate(notes): b = bell(m, d, 1.0); i = int(k * step * SR); out[i:i + len(b)] += b
    return out * g
def ui_pop(g=1.0, m=88):
    b = blip(m, 0.8, 0.07); c = click(0.5, 3600); out = b.copy(); out[:len(c)] += c; return out * g

# ---------- 和声与编曲（30 小节）----------
Dm9 = ([50, 53, 57, 60, 64], 38); Bb = ([46, 50, 53, 57, 62], 34); Fm = ([53, 57, 60, 64, 67], 41); Cc = ([48, 52, 55, 62, 64], 36)
PROG = [[Dm9, Bb, Fm, Cc][b % 4] for b in range(28)] + [Fm, Fm]
def section(b):
    t0 = b * BAR
    if t0 < 2: return 'intro'
    if t0 < 5: return 'lite'
    if t0 < 14: return 'build'
    if t0 < 30: return 'main'
    if t0 < 40: return 'break'
    if t0 < 50: return 'main2'
    if t0 < 56: return 'climax'
    return 'outro'
for b, (ch, root) in enumerate(PROG):
    t0 = b * BAR; sec = section(b)
    if sec == 'outro':
        if b == 28:
            add(pad(ch[:5], 4.6, 0.62, 2400, 0.05, 1.8), t0, 1.0, -0.1); add(pad([m + 12 for m in ch[1:4]], 4.6, 0.25, 3200, 0.05, 1.8), t0, 1.0, 0.25)
            add(bass(root - 12, 3.8, 0.9), t0)
        continue
    bright = {'intro': 1000, 'lite': 1500, 'build': 1700, 'main': 1900, 'break': 1300, 'main2': 2100, 'climax': 2600}[sec]
    pg = 0.5 if sec in ('intro', 'break') else 0.4
    add(pad(ch[:4], BAR + 0.9, pg, bright, 0.25 if sec != 'intro' else 0.8), t0 - 0.2, 1.0, -0.15)
    add(pad([m + 12 for m in ch[1:4]], BAR + 0.9, 0.2, bright * 1.6), t0 - 0.2, 1.0, 0.25)
    # 低音
    if sec in ('lite', 'build'):
        for k in (0, 1.5, 2.5): add(bass(root, 0.45, 0.72), t0 + k * BEAT)
    elif sec in ('main', 'main2', 'climax'):
        for k in (0, 1.5, 2, 3, 3.5): add(bass(root, 0.42, 0.78), t0 + k * BEAT)
    elif sec == 'break':
        add(bass(root - 12 if root > 36 else root, BAR + 0.1, 0.55), t0)
    # 鼓
    if sec == 'lite' and t0 >= 2:
        for k in range(4):
            tk = t0 + k * BEAT
            if tk >= 2.0 and tk < 5.0: add(kick(0.8), tk)
        for k in range(8):
            th = t0 + k * BEAT / 2
            if 2.0 < th < 5.0: add(hat(0.08 + 0.04 * (k % 2)), th, 1, 0.3)
    if sec == 'build':
        for k in (0, 2):
            if t0 + k * BEAT >= 5.0: add(kick(0.8), t0 + k * BEAT)
        if t0 + 2 * BEAT >= 5.0: add(clap(0.26), t0 + 2 * BEAT, 1, -0.1)
        for k in range(8):
            if t0 + k * BEAT / 2 >= 5.0: add(hat(0.08 + 0.05 * (k % 2)), t0 + k * BEAT / 2, 1, 0.3)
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
    elif sec == 'break':
        for k, idx in enumerate([0, 2, 3, 4]): add(bell(ch[idx] + 24, 1.4, 0.13), t0 + k * BEAT, 1, 0.45 * (-1) ** k)
# 高潮段主旋律（50–56 秒）
MEL = [(50.0, 81, 0.9), (51.0, 79, 0.45), (51.5, 77, 0.45), (52.0, 76, 0.9), (53.0, 77, 0.45), (53.5, 79, 0.45), (54.0, 81, 0.9), (55.0, 84, 0.45), (55.5, 83, 0.45)]
for t0, m, d in MEL: add(lead(m, d, 0.16), t0, 1, 0.1)
add(lead(81, 3.6, 0.15, 3200) * np.linspace(1, 0, int(3.6 * SR)) ** 1.5, 56.0, 1, 0.1)
# 片尾：大调和弦 + 铃
add(shimmer([65, 69, 72, 76, 79, 84], 0.13, 0.08, 2.6), 56.0, 1, 0.2)
add(kick(0.8), 56.0); add(crash(0.12, 3.0), 56.0, 1, 0.1)
# 打击加花：几个大转场前的军鼓滚奏
for tend, n in ((14.0, 8), (40.0, 16), (50.0, 8)):
    for k in range(n): add(snare(0.05 + 0.12 * k / n), tend - (n - k) * BEAT / 4, 1, -0.1)
MUS_L, MUS_R = L.copy(), R.copy(); L[:] = 0; R[:] = 0

EV = []   # (时间, 名称) —— 供声画核对
def sfx(buf, t, g=1.0, pan=0.0, name=None):
    add(buf, t, g, pan)
    if name: EV.append((round(t, 3), name))
# ---------- A：0–5 秒 手指按薄膜 ----------
sfx(noise_sweep(0.95, 900, 2600, 0.6, 0.06, 'up'), 0.05, 1, 0.2, '钢球下落')
H_A = bounce_hits(0.0, 2.2, 1.0, 1.0)
for k, (th_, v) in enumerate(H_A): sfx(balltap(0.95 * (v / H_A[0][1]) ** 0.7), th_, 1, 0.05, f'弹跳{k + 1}' if k < 3 else None)
sfx(blip(81, 0.22, 0.09), 1.02, 1, -0.5)
sfx(impact(0.9), 2.0, 1, 0, '片名'); sfx(crash(0.22), 2.0, 1, 0.1)
th = tt(2.0); hum = (np.sin(2 * np.pi * 110 * th) * 0.5 + np.sin(2 * np.pi * 220 * th) * 0.3 + bp(rs.standard_normal(len(th)), 600, 2500) * 0.25) * (1 + 0.2 * np.sin(2 * np.pi * 8 * th))
sfx(lp(hum, 2500) * env(2.0, 0.15, 0.4) * 0.06, 3.0, 1, -0.3, '停稳·电流')
sfx(noise_sweep(0.5, 500, 7000, 0.8, 0.35, 'up'), 4.5); sfx(impact(0.5), 5.0, 1, 0, '切·爆炸图')
# ---------- B：5–14 秒 爆炸图 ----------
sfx(shimmer([74, 81, 86], 0.12, 0.07, 1.6), 5.0, 1, 0.3)
for k, tb in enumerate([7.0, 7.5, 8.0, 8.5]):
    sfx(noise_sweep(0.42, 900 + 300 * k, 4500 + 700 * k, 0.9, 0.3, 'arc'), tb - 0.12, 1, -0.5 + 0.33 * k)
    sfx(bell([74, 77, 81, 84][k], 1.2, 0.3), tb, 1, -0.5 + 0.33 * k, f'分层{k + 1}')
for k, tl in enumerate([7.1, 7.6, 8.1, 8.6, 9.1]): sfx(click(0.3, 3000 + 200 * k), tl, 1, 0.6, f'标签{k + 1}')
sfx(bell(86, 1.4, 0.3), 9.0, 1, 0.5)
sfx(shimmer([62, 69, 74, 77, 81], 0.12, 0.06, 1.8), 11.0, 1, -0.2, '高亮敏感层'); sfx(sweep(500, 1500, 0.6, 0.8) * env(0.6, 0.02, 0.3) * 0.08, 11.0, 1, 0.2)
sfx(blip(86, 0.24, 0.16), 13.0, 1, 0.2, '放大镜圈'); sfx(bell(93, 1.0, 0.12), 13.0, 1, 0.3)
sfx(noise_sweep(1.4, 300, 7000, 0.7, 0.36, 'up'), 13.0, 1, 0, '镜圈扩开')
zz = sweep(300, 2400, 1.5, 0.6) * env(1.5, 0.05, 0.3) * 0.05; sfx(zz, 13.0, 1, -0.3, '放大计数')
sfx(thud(0.6, 46), 14.35, 1, 0, '进入微观'); sfx(shimmer([69, 74, 81, 86], 0.11, 0.07, 1.8), 14.35, 1, 0.2)
# ---------- C：14–30 秒 压阻原理 ----------
sfx(ui_pop(0.5, 86), 15.0, 1, 0.4, '标注'); sfx(ui_pop(0.4, 81), 16.0, 1, 0.6, '曲线面板')
sfx(noise_sweep(1.0, 700, 3500, 0.9, 0.16, 'arc'), 16.8, 1, 0.2, '平滑运镜')
for tc in (21.0, 25.0): sfx(noise_sweep(0.4, 1500, 6000, 0.9, 0.18, 'arc'), tc - 0.2, 1, 0.3)
contacts = [19, 52, 82, 99]; flows = [0, 1, 6, 10]
for k, tc in enumerate([18.0, 20.0, 22.0, 24.0]):
    sfx(thud(0.9, 58), tc, 1, 0, f'按压{k + 1}'); sfx(squish(0.45), tc, 1, 0)
    sfx(crackle(0.7, 25 + 1.6 * contacts[k], 0.28), tc + 0.03, 1, 0.25)
    for j in range(4): sfx(blip(84 - 2 * k - 2 * j, 0.15, 0.07), tc + 0.12 + j * 0.07, 1, 0.6)
    if flows[k]: sfx(zap(0.12 + 0.012 * flows[k], True, 0.35), tc + 0.08, 1, -0.3)
# 电流声：通路越多越响
th = tt(10.0); tA = 20.0 + th
flow_t = 1 * smooth(tA, 20.0, 20.45) + 5 * smooth(tA, 22.0, 22.45) + 4 * smooth(tA, 24.0, 24.45)
humC = (np.sign(np.sin(2 * np.pi * 110 * th)) * 0.3 + np.sin(2 * np.pi * 220 * th) * 0.4 + np.sin(2 * np.pi * 330 * th) * 0.2) * (1 + 0.25 * np.sin(2 * np.pi * 7 * th))
sfx(bp(humC, 150, 2600) * (0.006 * flow_t) * env(10.0, 0.2, 0.6), 20.0, 1, -0.2)
for k, tl in enumerate([26.0, 26.5, 27.0, 27.5, 28.0]): sfx(blip([74, 77, 79, 81, 86][k], 0.28, 0.12), tl, 1, -0.4 + 0.2 * k, f'因果链{k + 1}')
sfx(bell(86, 1.6, 0.34), 28.4, 1, 0.3, '压阻效应')
sfx(noise_sweep(0.5, 500, 7000, 0.8, 0.35, 'up'), 29.5); sfx(impact(0.75), 30.0, 1, 0, '切·微结构')
# ---------- D：30–40 秒 平面 vs 金字塔 ----------
for k, td in enumerate([31.5, 33.0, 34.5, 36.0]):
    sfx(thud(0.7, 60), td, 1, -0.35, f'同力按压{k + 1}'); sfx(thud(0.5, 66), td, 1, 0.35)
    sfx(blip(62, 0.18, 0.12), td + 0.06, 1, -0.6)                                   # 平面：几乎不变
    sfx(sweep(500 + 120 * k, 1300 + 260 * k, 0.45, 0.7) * env(0.45, 0.02, 0.2) * 0.16, td + 0.06, 1, 0.6)   # 金字塔：一级比一级高
for tc in (33.0, 36.5): sfx(noise_sweep(0.4, 1500, 6000, 0.9, 0.18, 'arc'), tc - 0.2, 1, 0.3)
for k, tl in enumerate([35.0, 36.0, 37.5]): sfx(blip([74, 79, 86][k], 0.3, 0.14), tl, 1, -0.3 + 0.3 * k, f'微结构链{k + 1}')
sfx(bell(86, 1.4, 0.26), 37.5, 1, 0.3, '更灵敏')
sfx(noise_sweep(1.4, 300, 8000, 0.7, 0.4, 'up'), 38.6); sfx(impact(0.8), 40.0, 1, 0, '切·分屏')
# ---------- E：40–50 秒 电容 | 压电 ----------
sfx(noise_sweep(0.5, 800, 5000, 0.9, 0.25, 'arc'), 39.95, 1, -0.7); sfx(noise_sweep(0.5, 800, 5000, 0.9, 0.25, 'arc'), 39.95, 1, 0.7)
def ePress(t): return np.clip(smooth(t, 42.0, 42.25) - smooth(t, 45.0, 45.25) + smooth(t, 46.5, 46.75) - smooth(t, 48.5, 48.75), 0, 1)
te = tt(9.0); tE = 41.0 + te; pr = ePress(tE); fC = 330 * (1 + 0.5 * pr)
capt = (np.sin(2 * np.pi * np.cumsum(fC) / SR) + 0.25 * np.sin(4 * np.pi * np.cumsum(fC) / SR)) * (0.012 + 0.05 * pr) * env(9.0, 0.3, 0.6)
sfx(capt, 41.0, 1, -0.75)
for te_, up, nm in ((42.0, True, '按下'), (45.0, False, '松开'), (46.5, True, '再按'), (48.5, False, '再松开')):
    sfx(thud(0.75 if up else 0.4, 62 if up else 70), te_, 1, 0, nm)
    sfx(zap(0.34, up, 0.5), te_ + 0.02, 1, 0.8)                 # 压电：只在变化的一瞬间出信号
    sfx(blip(81 if up else 74, 0.16, 0.1), te_ + 0.04, 1, -0.7)
sfx(noise_sweep(0.5, 500, 8000, 0.8, 0.38, 'up'), 49.5); sfx(impact(0.95), 50.0, 1, 0, '切·应用1')
# ---------- F：50–56 秒 三个应用 ----------
sfx(ui_pop(0.32, 86), 50.35, 1, -0.5, '三种常见应用'); sfx(servo(0.45, 520, 700, 0.18), 50.12, 1, 0.1, '夹爪合拢'); sfx(thud(0.45, 90), 50.55, 1, 0, '夹住'); sfx(squish(0.25, 0.3, 900), 50.55)
for k in range(4): sfx(blip(79 + 3 * k, 0.14, 0.07), 50.65 + k * 0.08, 1, 0.5)
sfx(servo(1.0, 160, 210, 0.14), 50.95, 1, -0.1, '抬起')
sfx(noise_sweep(0.35, 800, 6000, 0.9, 0.3, 'up'), 51.7); sfx(impact(0.6), 52.0, 1, 0, '切·应用2')
sfx(click(0.22, 3400), 52.35, 1, -0.5); sfx(servo(0.5, 300, 420, 0.15), 52.0, 1, -0.2, '指尖下压'); sfx(tap(0.7), 52.5, 1, 0, '触到草莓'); sfx(squish(0.22, 0.3, 700), 52.5)
for k in range(3): sfx(blip(84 + 2 * k, 0.13, 0.07), 52.6 + k * 0.08, 1, 0.5)
sfx(noise_sweep(0.35, 800, 6000, 0.9, 0.3, 'up'), 53.7); sfx(impact(0.6), 54.0, 1, 0, '切·应用3')
sfx(click(0.22, 3600), 54.35, 1, -0.5)
for k, thb in enumerate([54.175, 55.008, 55.842]): sfx(heartbeat(0.72), thb - 0.06, 1, 0, f'脉搏{k + 1}'); sfx(blip(88, 0.1, 0.06), thb, 1, 0.5)
# ---------- G：56–60 秒 收尾 ----------
H_G = bounce_hits(56.05, 0.75, 56.5, 0.2)
for k, (th_, v) in enumerate(H_G): sfx(balltap(0.8 * (v / H_G[0][1]) ** 0.7), th_, 1, 0.05, '收尾落下' if k == 0 else None)
sfx(blip(81, 0.18, 0.1), 56.52, 1, -0.5)
sfx(bell(81, 2.0, 0.18), 57.0, 1, 0.0, '总结'); sfx(bell(88, 1.8, 0.24), 57.6, 1, -0.3, '挑战1'); sfx(bell(91, 1.8, 0.24), 58.1, 1, 0.3, '挑战2')
SFX_L, SFX_R = L.copy(), R.copy()

# ---------- 混音 ----------
def fade(x):
    e = np.ones(N); n0 = int(59.2 * SR); e[n0:] = np.linspace(1, 0, N - n0) ** 1.6; return x * e
def rms(x, a, b): return 20 * np.log10(np.sqrt(np.mean(x[int(a * SR):int(b * SR)] ** 2)) + 1e-9)
GM, GS = 0.42, 1.2
for nm, a, b in [('第一下', 1.0, 1.2), ('片名', 2.0, 2.4), ('分层1', 7.0, 7.3), ('按压1', 18.0, 18.3), ('按压4', 24.0, 24.3), ('同力1', 31.5, 31.8), ('按下', 42.0, 42.3), ('夹住', 50.55, 50.8), ('脉搏', 54.1, 54.4), ('收尾', 56.5, 56.8)]:
    print(f'{nm}: 配乐 {rms(MUS_L * GM, a, b):.1f} dB  音效 {rms(SFX_L * GS, a, b):.1f} dB')
mix = np.stack([fade(MUS_L * GM + SFX_L * GS), fade(MUS_R * GM + SFX_R * GS)], 1)
mix = hp(mix.T, 28).T
import os; os.makedirs('audio', exist_ok=True)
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
