#!/usr/bin/env python3
"""Assemble the 123.79 s voiceover version: slice voiceover into 14 shot-aligned clips,
cut the picture to the voiceover, mix 3 tracks (Voiceover + ducked BGM + SFX), burn ASS subtitles.

NOTE: this script needs intermediates that are not in this repository. Put them under
build/ (see README「需要自备的中间产物」):
  build/2d_clips/            2D clips from 04_render_2d_animations.py + render_phase1_2d.py
  build/3d_clips_v5/         Blender-rendered 3D shots
  build/foley_sfx/           foley / SFX hits
  build/uploaded/            bgm.mp3 + vo_block_1..4.wav (the raw voiceover blocks)
  build/final_scintillator_noaudio_v12.mp4   picture track without audio
"""

import os
import wave
import subprocess
import numpy as np

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)

SR = 48000
BASE = os.path.join(ROOT_DIR, "build")
UP_DIR = os.path.join(BASE, "uploaded")
VO_OUT_DIR = os.path.join(BASE, "vo_v12_clips")
os.makedirs(VO_OUT_DIR, exist_ok=True)

CLIPS_2D = os.path.join(BASE, "2d_clips")
CLIPS_3D = os.path.join(BASE, "3d_clips_v5")
CLIPS_3D_V9 = os.path.join(BASE, "3d_clips_v9")
FOLEY_DIR = os.path.join(BASE, "foley_sfx")
V2A_DIR = os.path.join(BASE, "v2a_sfx_v2")

P1_SHOT1 = os.path.join(BASE, "part1_shot1_3d_clean.mp4")
P1_SHOT2 = os.path.join(CLIPS_2D, "shot2_principle.mp4")
P1_SHOT3A = os.path.join(CLIPS_2D, "shot3a_comparison.mp4")

BGM_PATH = os.path.join(UP_DIR, "bgm.mp3")
B1_WAV = os.path.join(UP_DIR, "vo_block_1.wav")
B2_WAV = os.path.join(UP_DIR, "vo_block_2.wav")
B3_WAV = os.path.join(UP_DIR, "vo_block_3.wav")
B4_WAV = os.path.join(UP_DIR, "vo_block_4.wav")

SUBTITLES = os.path.join(ROOT_DIR, "subtitles", "subtitles_v12.ass")
VIDEO_NOAUDIO = os.path.join(BASE, "final_scintillator_noaudio_v12.mp4")
VO_MASTER_WAV = os.path.join(BASE, "v12_vo_master.wav")
SFX_MASTER_WAV = os.path.join(BASE, "v12_sfx_master.wav")
FINAL_MASTER = os.path.join(BASE, "final_scintillator_v12_full.mp4")


def probe_dur(p: str) -> float:
    return float(subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", p],
        text=True,
    ).strip())


def fmt_ass_time(sec: float) -> str:
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = sec % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def extract_clean_vo(src_wav: str, t_start: float, t_end: float, out_wav: str, tempo: float = 1.15) -> float:
    """Slice segment, trim outer silence, tighten internal pauses, apply gentle natural tempo, normalize."""
    af = (
        f"atrim=start={t_start:.3f}:end={t_end:.3f},asetpts=PTS-STARTPTS,"
        f"silenceremove=start_periods=1:start_silence=0.05:start_threshold=-42dB,"
        f"areverse,silenceremove=start_periods=1:start_silence=0.05:start_threshold=-42dB,areverse,"
        f"silenceremove=stop_periods=-1:stop_duration=0.22:stop_threshold=-38dB,"
        f"atempo={tempo:.3f},highpass=f=85,afade=t=in:st=0:d=0.035,aresample={SR}"
    )
    subprocess.run([
        "ffmpeg", "-y", "-i", src_wav, "-af", af,
        "-ac", "1", "-ar", str(SR), "-sample_fmt", "s16", out_wav,
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return probe_dur(out_wav)


def decode_audio(path: str, max_dur: float = None, fade_in: float = 0.01, fade_out: float = 0.18, highpass_hz: float = 0.0, target_rms: float = None, stereo: bool = True) -> np.ndarray:
    af = []
    if highpass_hz > 0:
        af.append(f"highpass=f={highpass_hz:.0f}")
    cmd = ["ffmpeg", "-v", "error", "-i", path]
    if af:
        cmd += ["-af", ",".join(af)]
    ch = 2 if stereo else 1
    cmd += ["-ar", str(SR), "-ac", str(ch), "-f", "f32le", "pipe:1"]
    raw = subprocess.check_output(cmd)
    arr = np.frombuffer(raw, dtype=np.float32)
    if stereo:
        arr = arr.reshape(-1, 2).astype(np.float64)
    else:
        arr = arr.astype(np.float64)

    if target_rms is not None:
        rms = float(np.sqrt(np.mean(arr ** 2)))
        if rms > 1e-6:
            arr = arr * (target_rms / rms)
            peak = np.max(np.abs(arr))
            if peak > 0.95:
                arr = arr * (0.95 / peak)
    if max_dur is not None:
        max_n = int(max_dur * SR)
        if len(arr) > max_n:
            arr = arr[:max_n].copy()

    fi_n = min(len(arr) // 3, int(fade_in * SR))
    fo_n = min(len(arr) // 3, int(fade_out * SR))
    if fi_n > 1:
        ramp = np.linspace(0.0, 1.0, fi_n)
        arr[:fi_n] *= ramp[:, None] if stereo else ramp
    if fo_n > 1:
        ramp = np.linspace(1.0, 0.0, fo_n)
        arr[-fo_n:] *= ramp[:, None] if stereo else ramp
    return arr


def place(buf: np.ndarray, t0: float, clip: np.ndarray, gain: float = 1.0) -> None:
    idx0 = int(round(t0 * SR))
    if idx0 >= buf.shape[0]:
        return
    idx1 = min(buf.shape[0], idx0 + len(clip))
    if idx1 <= idx0:
        return
    seg = clip[: idx1 - idx0] * gain
    if buf.ndim == 2 and seg.ndim == 1:
        buf[idx0:idx1, 0] += seg
        buf[idx0:idx1, 1] += seg
    else:
        buf[idx0:idx1] += seg


def main():
    # 1. Slice all 14 voiceover clips from the 4 uploaded blocks
    slices = [
        ("01_opening", B1_WAV, 0.00, 4.90, 1.15),
        ("02_p1_s1",   B1_WAV, 4.90, 15.50, 1.18),
        ("03_p1_s2",   B1_WAV, 15.50, 26.90, 1.18),
        ("04_p1_s3",   B1_WAV, 26.90, 40.04, 1.22),
        ("05_s03",     B2_WAV, 0.00, 12.70, 1.22),
        ("06_s04",     B2_WAV, 13.85, 27.95, 1.22),
        ("07_s05",     B2_WAV, 29.10, 34.55, 1.16),
        ("08_s06",     B2_WAV, 35.75, 45.70, 1.20),
        ("09_s07",     B3_WAV, 0.00, 9.30, 1.18),
        ("10_s08",     B3_WAV, 9.30, 20.70, 1.20),
        ("11_s09",     B3_WAV, 20.70, 34.04, 1.22),
        ("12_s10",     B4_WAV, 0.00, 15.25, 1.22),
        ("13_s11",     B4_WAV, 15.25, 23.35, 1.18),
        ("14_ending",  B4_WAV, 23.35, 32.88, 1.20),
    ]

    vo_paths = {}
    vo_durs = {}
    for key, wav_p, t0, t1, tempo in slices:
        out_w = os.path.join(VO_OUT_DIR, f"{key}.wav")
        d = extract_clean_vo(wav_p, t0, t1, out_w, tempo=tempo)
        vo_paths[key] = out_w
        vo_durs[key] = d
        print(f"VO {key:10s}: {d:.2f}s")

    # 2. Define 14 video segments so every voiceover clip fits with clean entry/exit margins (total < 120s)
    # (key, video_path, min_pts_scale, trans_from_prev, trans_dur, lead_in, tail_pad, subtitle_lines)
    seg_specs = [
        ("01_opening", os.path.join(CLIPS_2D, "s00_opening_title.mp4"), 1.0, "fade", 0.0, 0.70, 0.55,
         ["做 X 光探测的材料大多是晶体，但如果把它做成玻璃呢？"]),
        ("02_p1_s1",   P1_SHOT1, 0.95, "fade", 0.35, 0.45, 0.50,
         ["平时拍 X 光片，靠的就是闪烁体——把看不见的射线，转化成看得见的光。",
          "左边是常用的传统单晶，右边是我们做的闪烁体玻璃。"]),
        ("03_p1_s2",   P1_SHOT2, 1.05, "fadeblack", 0.45, 0.65, 0.70,
         ["射线打进材料，会把电子撞到高能级，留下带正电的“空穴”。",
          "等电子落回发光中心、跟空穴重新复合，多出来的能量就变成光子放出来。"]),
        ("04_p1_s3",   P1_SHOT3A, 1.30, "fade", 0.35, 0.45, 0.65,
         ["传统无机单晶挡射线很强，但要在上千度高温里慢慢生长，很难做大，还又脆又怕潮。",
          "塑料闪烁体倒是好加工，可里面都是轻元素，高能射线一穿就过去了。"]),
        ("05_s03",     os.path.join(CLIPS_2D, "s03_crystal_vs_glass.mp4"), 1.25, "fade", 0.35, 0.45, 0.65,
         ["那能不能把两边的优点凑一块？我们做了一种有机-无机杂化玻璃。",
          "重金属节点负责拦住射线，玻璃态则能像倒模具一样，直接做成大块高透。"]),
        ("06_s04",     os.path.join(CLIPS_3D, "s04_melt_quench.mp4"), 1.25, "fadeblack", 0.45, 0.60, 0.55,
         ["做法很直接：两种带羧基、羟基的有机磷盐，和氯化锌按 1:1:1 混匀。",
          "一起加热熔化，再快速冷却淬火，不用经历漫长的晶体生长，直接得到这块透明玻璃。"]),
        ("07_s05",     os.path.join(CLIPS_3D, "s05_uv_on_fluo.mp4"), 1.15, "fade", 0.30, 0.45, 0.55,
         ["拿 365 纳米的紫外灯一照，能看到很亮的青绿色稳态荧光。"]),
        ("08_s06",     os.path.join(CLIPS_2D, "s06_pl_spectrum.mp4"), 1.25, "fadeblack", 0.45, 0.60, 0.65,
         ["测出来的 PL 光谱在青绿波段有个很尖的主峰，量子产率也很高。",
          "这说明吃进去的激发能量，绝大多数都实打实变成了光。"]),
        ("09_s07",     os.path.join(CLIPS_3D, "s07_uv_off_rtp.mp4"), 1.35, "fadeblack", 0.45, 0.60, 0.60,
         ["更有意思的是，关掉紫外灯，它并没有立刻黑掉。",
          "在暗处还能接着亮好几秒翠绿色的光——这就是室温磷光（RTP）。"]),
        ("10_s08",     os.path.join(CLIPS_2D, "s08_rtp_decay.mp4"), 1.25, "fadeblack", 0.45, 0.60, 0.65,
         ["看这条半对数衰减曲线：关灯瞬间，普通荧光（S₁ → S₀）在纳秒级立刻熄灭；",
          "后面拖出来的这条长达几秒的尾巴，就是三重态（T₁ → S₀）的慢速磷光。"]),
        ("11_s09",     os.path.join(CLIPS_3D_V9, "s09_hbond_macro_v9.mp4"), 1.0, "fadeblack", 0.50, 0.65, 0.60,
         ["一般室温下分子都在热振动，磷光能量很容易变成热散掉，为什么它能亮这么久？",
          "放大看玻璃内部：羧基和羟基之间交联出了一张致密的三维氢键网络。"]),
        ("12_s10",     os.path.join(CLIPS_2D, "s10_jablonski_hbond.mp4"), 1.15, "fadeblack", 0.45, 0.60, 0.65,
         ["这些氢键把分子骨架拉得更紧、刚性更高，既不让它乱排析晶，也压住了热振动。",
          "能量变成热浪费掉的非辐射复合（kₙᵣ）少了，三重态激子就能留下来慢慢发光。"]),
        ("13_s11",     os.path.join(CLIPS_3D, "s11_finale_rtp.mp4"), 1.35, "fadeblack", 0.45, 0.60, 0.60,
         ["能浇铸做大、不易析晶、关灯还带几秒余晖，这让它在辐射成像探测上很有潜力。"]),
        ("14_ending",  os.path.join(CLIPS_2D, "s12_ending_refs.mp4"), 1.0, "fadeblack", 0.50, 0.65, 0.90,
         ["1:1:1 熔融淬火成玻 · 三维氢键抑制析晶与非辐射复合 · 荧光/磷光双模式发射。感谢观看。"]),
    ]

    inputs = []
    norm_parts = []
    durs = []
    seg_starts = []
    cur_t = 0.0
    ass_events = []

    for i, (key, seg, min_scale, trans_t, trans_d, lead_in, tail_pad, sub_lines) in enumerate(seg_specs):
        inputs += ["-i", seg]
        raw_d = probe_dur(seg)
        vo_d = vo_durs[key]
        next_trans_d = seg_specs[i + 1][4] if i + 1 < len(seg_specs) else 0.0
        needed_d = lead_in + vo_d + max(tail_pad, next_trans_d + 0.15)
        base_d = raw_d * min_scale

        if key in ("01_opening", "14_ending", "03_p1_s2", "04_p1_s3", "05_s03", "08_s06", "10_s08", "12_s10"):
            # For 2D cards/charts: hold completed frame if needed rather than stretching animation too far
            pts_scale = min_scale
            hold_sec = max(0.0, needed_d - base_d)
            d = base_d + hold_sec
        else:
            # For 3D scenes: smoothly stretch motion to fit voiceover (no frozen end frame)
            pts_scale = max(min_scale, needed_d / raw_d)
            hold_sec = 0.0
            d = raw_d * pts_scale

        durs.append(d)
        if i == 0:
            seg_starts.append(0.0)
            cur_t = d
        else:
            start_i = cur_t - trans_d
            seg_starts.append(start_i)
            cur_t = start_i + d

        st0 = seg_starts[i]
        # Distribute subtitle lines proportionally across vo_d
        total_chars = sum(len(s) for s in sub_lines)
        sub_cursor = st0 + lead_in
        for idx, line in enumerate(sub_lines):
            frac = len(line) / max(1, total_chars)
            line_d = vo_d * frac
            ass_events.append(
                f"Dialogue: 0,{fmt_ass_time(sub_cursor)},{fmt_ass_time(sub_cursor + line_d)},Default,,0,0,0,,{line}"
            )
            sub_cursor += line_d

        chain = []
        if abs(pts_scale - 1.0) > 1e-3:
            chain.append(f"setpts=PTS*{pts_scale:.4f}")
        chain.append("fps=24,scale=1920:1080,setsar=1,format=yuv420p")
        if hold_sec > 0.01:
            chain.append(f"tpad=stop_mode=clone:stop_duration={hold_sec:.3f}")
        norm_parts.append(f"[{i}:v]" + ",".join(chain) + f"[v{i}];")

    print(f"V12 TOTAL TIMELINE DURATION: {cur_t:.2f}s")

    ass_header = """[Script Info]
Title: Scintillator Glass Video Subtitles V12
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 1

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Noto Sans CJK SC,36,&H00FFFFFF,&H000000FF,&H80090D16,&H80090D16,0,0,0,0,100,100,1.0,0,3,12,0,2,80,80,30,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    with open(SUBTITLES, "w", encoding="utf-8") as f:
        f.write(ass_header + "\n".join(ass_events) + "\n")

    xfade_parts = []
    cur_label = "v0"
    cur_len = durs[0]
    for i in range(1, len(seg_specs)):
        trans_type = seg_specs[i][3]
        trans_d = seg_specs[i][4]
        offset = max(0.0, cur_len - trans_d)
        nxt = f"xf{i}"
        xfade_parts.append(f"[{cur_label}][v{i}]xfade=transition={trans_type}:duration={trans_d:.2f}:offset={offset:.3f}[{nxt}];")
        cur_label = nxt
        cur_len = offset + durs[i]

    sub_esc = SUBTITLES.replace(":", "\\:")
    fc = "".join(norm_parts) + "".join(xfade_parts) + f"[{cur_label}]ass='{sub_esc}',format=yuv420p[vout]"

    subprocess.run(
        ["ffmpeg", "-y"] + inputs + [
            "-filter_complex", fc, "-map", "[vout]", "-an",
            "-c:v", "libx264", "-crf", "16", "-preset", "medium", "-movflags", "+faststart",
            VIDEO_NOAUDIO,
        ],
        check=True,
    )

    # 3. Build Voiceover Master WAV aligned to seg_starts[i] + lead_in
    n_total = int(np.ceil(cur_len * SR))
    vo_buf = np.zeros(n_total, dtype=np.float64)
    for i, (key, _, _, _, _, lead_in, _, _) in enumerate(seg_specs):
        clip = decode_audio(vo_paths[key], fade_in=0.015, fade_out=0.04, target_rms=0.14, stereo=False)
        place(vo_buf, seg_starts[i] + lead_in, clip, gain=1.0)

    vo_pcm = np.clip(vo_buf * 32767.0, -32768, 32767).astype(np.int16)
    with wave.open(VO_MASTER_WAV, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(vo_pcm.tobytes())

    # 4. Build Restrained Version D SFX WAV aligned to exact V12 seg_starts
    sfx_buf = np.zeros((n_total, 2), dtype=np.float64)
    switch = decode_audio(os.path.join(FOLEY_DIR, "switch.mp3"), max_dur=0.35, fade_in=0.003, fade_out=0.08)
    glass = decode_audio(os.path.join(FOLEY_DIR, "glass.mp3"), max_dur=0.95, fade_in=0.005, fade_out=0.20)
    whoosh_fast = decode_audio(os.path.join(FOLEY_DIR, "whoosh_fast.mp3"), max_dur=0.40, fade_in=0.03, fade_out=0.14)
    whoosh_air = decode_audio(os.path.join(FOLEY_DIR, "whoosh_air.mp3"), max_dur=0.55, fade_in=0.05, fade_out=0.20)
    select = decode_audio(os.path.join(FOLEY_DIR, "select.mp3"), max_dur=0.30, fade_in=0.003, fade_out=0.10)

    v2a_p1 = decode_audio(os.path.join(V2A_DIR, "part1_shot1_3d_clean.flac"), max_dur=durs[1], fade_in=0.25, fade_out=0.35, highpass_hz=110, target_rms=0.04)
    v2a_s04 = decode_audio(os.path.join(V2A_DIR, "s04_melt_quench.flac"), max_dur=durs[5], fade_in=0.25, fade_out=0.35, highpass_hz=120, target_rms=0.04)
    v2a_s05 = decode_audio(os.path.join(V2A_DIR, "s05_uv_on_fluo.flac"), max_dur=durs[6], fade_in=0.15, fade_out=0.35, highpass_hz=120, target_rms=0.035)
    v2a_s07 = decode_audio(os.path.join(V2A_DIR, "s07_uv_off_rtp.flac"), max_dur=durs[8], fade_in=0.15, fade_out=0.40, highpass_hz=120, target_rms=0.035)
    v2a_s09 = decode_audio(os.path.join(V2A_DIR, "s09_hbond_macro_v9.flac"), max_dur=durs[10], fade_in=0.25, fade_out=0.40, highpass_hz=140, target_rms=0.035)

    place(sfx_buf, 0.35, glass, gain=0.13)
    for i in range(1, len(seg_specs)):
        trans_t = seg_specs[i][3]
        st = seg_starts[i]
        place(sfx_buf, st, whoosh_air if trans_t == "fadeblack" else whoosh_fast, gain=0.12)

    place(sfx_buf, seg_starts[1] + 0.15, v2a_p1, gain=0.75)
    place(sfx_buf, seg_starts[2] + 4.00, glass, gain=0.09)
    place(sfx_buf, seg_starts[3] + 0.60, select, gain=0.09)
    place(sfx_buf, seg_starts[4] + 2.20, glass, gain=0.11)
    place(sfx_buf, seg_starts[5] + 0.20, v2a_s04, gain=0.75)
    place(sfx_buf, seg_starts[6] + 0.20, switch, gain=0.18)
    place(sfx_buf, seg_starts[6] + 0.25, v2a_s05, gain=0.70)
    place(sfx_buf, seg_starts[7] + 2.00, glass, gain=0.10)
    place(sfx_buf, seg_starts[8] + 0.35, switch, gain=0.22)
    place(sfx_buf, seg_starts[8] + 0.40, v2a_s07, gain=0.70)
    place(sfx_buf, seg_starts[9] + 1.40, select, gain=0.10)
    place(sfx_buf, seg_starts[10] + 0.20, v2a_s09, gain=0.75)
    place(sfx_buf, seg_starts[11] + 4.20, select, gain=0.10)
    place(sfx_buf, seg_starts[12] + 0.70, glass, gain=0.12)
    place(sfx_buf, seg_starts[13] + 0.70, glass, gain=0.12)

    sfx_pcm = np.clip(sfx_buf * 32767.0, -32768, 32767).astype(np.int16)
    with wave.open(SFX_MASTER_WAV, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(sfx_pcm.tobytes())

    # 5. Final 3-Track Mix: Voiceover + Ducked BGM (sidechaincompress) + Restrained SFX
    fade_out_st = max(0.0, cur_len - 2.0)
    fc_mix = (
        f"[1:a]aformat=channel_layouts=stereo,volume=1.0,asplit=2[vo_mix][vo_sc];"
        f"[2:a]aformat=sample_rates={SR}:channel_layouts=stereo,atrim=0:{cur_len:.3f},"
        f"afade=t=in:st=0:d=0.6,afade=t=out:st={fade_out_st:.3f}:d=2.0,volume=0.22[bgm_raw];"
        f"[bgm_raw][vo_sc]sidechaincompress=threshold=0.025:ratio=4.5:attack=40:release=350:makeup=1.0[bgm_duck];"
        f"[3:a]aformat=channel_layouts=stereo,volume=0.85[sfx];"
        f"[vo_mix][bgm_duck][sfx]amix=inputs=3:duration=first:normalize=0,alimiter=limit=0.92[aout]"
    )
    subprocess.run([
        "ffmpeg", "-y",
        "-i", VIDEO_NOAUDIO,
        "-i", VO_MASTER_WAV,
        "-stream_loop", "-1", "-i", BGM_PATH,
        "-i", SFX_MASTER_WAV,
        "-filter_complex", fc_mix,
        "-map", "0:v", "-map", "[aout]",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
        "-shortest", "-movflags", "+faststart",
        FINAL_MASTER,
    ], check=True)
    print(f"V12 3-TRACK MASTER COMPLETE ({cur_len:.2f}s): {FINAL_MASTER}")


if __name__ == "__main__":
    main()
