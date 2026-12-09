#!/usr/bin/env python3
"""Generate animated Opening Title Card and Ending Summary/Reference Card using uploaded AI backgrounds."""

import os
import sys
import subprocess
import numpy as np
from PIL import Image
import cairo

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import gfx_common as g

W, H, FPS = 1920, 1080, 24
OUT_DIR = os.path.join(ROOT_DIR, "build", "2d_clips")
os.makedirs(OUT_DIR, exist_ok=True)

OPENING_BG = os.path.join(ROOT_DIR, "assets", "bg_opening.jpg")
ENDING_BG = os.path.join(ROOT_DIR, "assets", "bg_ending.jpg")


def pil_to_cairo_surface(pil_img: Image.Image) -> cairo.ImageSurface:
    rgba = pil_img.convert("RGBA")
    arr = np.asarray(rgba, dtype=np.uint8)
    # Cairo FORMAT_ARGB32 on little-endian expects BGRA bytes
    bgra = np.empty_like(arr)
    bgra[..., 0] = arr[..., 2]
    bgra[..., 1] = arr[..., 1]
    bgra[..., 2] = arr[..., 0]
    bgra[..., 3] = arr[..., 3]
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, rgba.width, rgba.height)
    buf = surf.get_data()
    np.frombuffer(buf, dtype=np.uint8).reshape(rgba.height, rgba.width, 4)[:] = bgra
    surf.mark_dirty()
    return surf


def load_bg_surface(path: str) -> cairo.ImageSurface:
    img = Image.open(path).convert("RGB")
    if img.size != (W, H):
        img = img.resize((W, H), Image.Resampling.LANCZOS)
    return pil_to_cairo_surface(img)


def cairo_surface_to_rgb24_bytes(surf: cairo.ImageSurface) -> bytes:
    buf = np.frombuffer(surf.get_data(), dtype=np.uint8).reshape(H, W, 4)
    # BGRA -> RGB
    rgb = buf[..., [2, 1, 0]].copy()
    return rgb.tobytes()


def draw_zoomed_bg(ctx: cairo.Context, bg_surf: cairo.ImageSurface, scale: float, dark_overlay: float = 0.20) -> None:
    ctx.save()
    ctx.translate(W * 0.5, H * 0.5)
    ctx.scale(scale, scale)
    ctx.translate(-W * 0.5, -H * 0.5)
    ctx.set_source_surface(bg_surf, 0, 0)
    ctx.paint()
    ctx.restore()
    if dark_overlay > 0.0:
        ctx.set_source_rgba(0.02, 0.04, 0.08, dark_overlay)
        ctx.rectangle(0, 0, W, H)
        ctx.fill()


def render_opening_card(out_mp4: str, dur: float = 4.5) -> None:
    bg_surf = load_bg_surface(OPENING_BG)
    n_frames = int(round(dur * FPS))

    cmd = [
        "ffmpeg", "-y",
        "-f", "rawvideo", "-vcodec", "rawvideo",
        "-s", f"{W}x{H}", "-pix_fmt", "rgb24", "-r", str(FPS),
        "-i", "-",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "15", "-preset", "medium",
        out_mp4,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)

    for fi in range(n_frames):
        t = fi / FPS
        p = fi / max(1, n_frames - 1)
        surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
        ctx = cairo.Context(surf)

        # Gentle Ken Burns zoom
        scale = 1.0 + 0.035 * g.ease_in_out_cubic(p)
        draw_zoomed_bg(ctx, bg_surf, scale, dark_overlay=0.18)

        # Top badge
        a_badge = g.ease_out_cubic(g.clamp((t - 0.15) / 0.55))
        y_badge = 310 + 14 * (1.0 - a_badge)
        g.draw_pill_badge(
            ctx,
            "有机-无机杂化闪烁体 · 科研机理可视化",
            W * 0.5,
            y_badge,
            font_px=24,
            text_rgb=g.CYAN_LIGHT,
            bg_rgba=(15 / 255.0, 23 / 255.0, 42 / 255.0, 0.78),
            border_rgba=(56 / 255.0, 189 / 255.0, 248 / 255.0, 0.45),
            alpha=a_badge,
            dot_rgb=g.EMERALD_BRIGHT,
        )

        # Main Title
        a_title = g.ease_out_cubic(g.clamp((t - 0.35) / 0.70))
        y_title = 435 + 20 * (1.0 - a_title)
        g.draw_text(
            ctx,
            "把晶体做成玻璃，关灯后它为什么还亮着？",
            W * 0.5,
            y_title,
            font_px=54,
            rgb=g.WHITE,
            alpha=a_title,
            weight="bold",
            anchor="cc",
        )

        # Glowing accent divider
        a_line = g.ease_out_cubic(g.clamp((t - 0.65) / 0.65))
        if a_line > 0.01:
            half_w = 360.0 * a_line
            pat = cairo.LinearGradient(W * 0.5 - half_w, 515, W * 0.5 + half_w, 515)
            pat.add_color_stop_rgba(0.0, g.CYAN[0], g.CYAN[1], g.CYAN[2], 0.0)
            pat.add_color_stop_rgba(0.5, g.EMERALD_BRIGHT[0], g.EMERALD_BRIGHT[1], g.EMERALD_BRIGHT[2], 0.95 * a_line)
            pat.add_color_stop_rgba(1.0, g.VIOLET_LIGHT[0], g.VIOLET_LIGHT[1], g.VIOLET_LIGHT[2], 0.0)
            ctx.set_source(pat)
            ctx.set_line_width(3.0)
            ctx.move_to(W * 0.5 - half_w, 515)
            ctx.line_to(W * 0.5 + half_w, 515)
            ctx.stroke()

        # Subtitle
        a_sub = g.ease_out_cubic(g.clamp((t - 0.85) / 0.70))
        y_sub = 578 + 16 * (1.0 - a_sub)
        g.draw_text(
            ctx,
            "有机-无机金属卤化物闪烁体玻璃的设计与长余晖机理",
            W * 0.5,
            y_sub,
            font_px=32,
            rgb=g.SLATE_200,
            alpha=a_sub,
            weight="medium",
            anchor="cc",
        )

        # Bottom 3 feature pills
        tags = [
            ("X/γ 射线探测", g.CYAN_LIGHT, g.CYAN),
            ("熔融淬火成玻", g.EMERALD_PALE, g.EMERALD_BRIGHT),
            ("室温磷光 RTP", g.VIOLET_LIGHT, g.VIOLET),
        ]
        a_tags = g.ease_out_cubic(g.clamp((t - 1.15) / 0.70))
        xs = [W * 0.5 - 380, W * 0.5, W * 0.5 + 380]
        for (label, txt_rgb, dot_rgb), cx in zip(tags, xs):
            g.draw_pill_badge(
                ctx,
                label,
                cx,
                690 + 12 * (1.0 - a_tags),
                font_px=22,
                text_rgb=txt_rgb,
                bg_rgba=(15 / 255.0, 23 / 255.0, 42 / 255.0, 0.72),
                border_rgba=(dot_rgb[0], dot_rgb[1], dot_rgb[2], 0.40),
                alpha=a_tags,
                dot_rgb=dot_rgb,
            )

        # Smooth fade-in from black over first 0.30s
        if t < 0.30:
            black_a = 1.0 - g.ease_out_cubic(t / 0.30)
            ctx.set_source_rgba(0, 0, 0, black_a)
            ctx.rectangle(0, 0, W, H)
            ctx.fill()

        proc.stdin.write(cairo_surface_to_rgb24_bytes(surf))

    proc.stdin.close()
    err = proc.stderr.read()
    proc.wait()
    if proc.returncode != 0:
        raise RuntimeError(f"Opening card ffmpeg failed: {err.decode()}")
    print(f"Generated Opening Title Card: {out_mp4} ({dur}s, {n_frames} frames)")


def render_ending_card(out_mp4: str, dur: float = 5.5) -> None:
    bg_surf = load_bg_surface(ENDING_BG)
    n_frames = int(round(dur * FPS))

    cmd = [
        "ffmpeg", "-y",
        "-f", "rawvideo", "-vcodec", "rawvideo",
        "-s", f"{W}x{H}", "-pix_fmt", "rgb24", "-r", str(FPS),
        "-i", "-",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "15", "-preset", "medium",
        out_mp4,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)

    for fi in range(n_frames):
        t = fi / FPS
        p = fi / max(1, n_frames - 1)
        surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
        ctx = cairo.Context(surf)

        scale = 1.03 - 0.03 * g.ease_in_out_cubic(p)
        draw_zoomed_bg(ctx, bg_surf, scale, dark_overlay=0.22)

        # Top pill
        a_top = g.ease_out_cubic(g.clamp((t - 0.15) / 0.55))
        g.draw_pill_badge(
            ctx,
            "SUMMARY & REFERENCES · 核心结论与参考说明",
            W * 0.5,
            135 + 10 * (1.0 - a_top),
            font_px=22,
            text_rgb=g.EMERALD_PALE,
            bg_rgba=(15 / 255.0, 23 / 255.0, 42 / 255.0, 0.80),
            border_rgba=(52 / 255.0, 211 / 255.0, 153 / 255.0, 0.45),
            alpha=a_top,
            dot_rgb=g.EMERALD_BRIGHT,
        )

        # Card 1: Core Conclusion
        a_c1 = g.ease_out_cubic(g.clamp((t - 0.35) / 0.65))
        if a_c1 > 0.01:
            g.draw_glass_card(
                ctx, 210, 200 + 16 * (1.0 - a_c1), 1500, 355, r=20,
                bg_alpha=0.78 * a_c1,
                border_rgb=g.EMERALD_BRIGHT,
                border_alpha=0.45 * a_c1,
                top_accent_rgb=g.EMERALD_BRIGHT,
            )
            g.draw_text(
                ctx, "研究结论 · Conclusion", 265, 236 + 16 * (1.0 - a_c1),
                font_px=34, rgb=g.EMERALD_BRIGHT, alpha=a_c1, weight="bold", anchor="tl",
            )
            bullets_c1 = [
                "1. 体系构筑：以 1:1:1 羧基/羟基膦盐与 ZnCl₂ 熔融淬火，形成三维氢键交联网络。",
                "2. 成玻与稳定性：三维氢键提高网络刚性、抑制析晶与热振动，实现高透无定形稳定成玻。",
                "3. 双模式闪烁：365 nm 激发呈青绿稳态荧光（S₁ → S₀），关灯后持续数秒翠绿室温磷光（T₁ → S₀）。",
            ]
            for idx, line in enumerate(bullets_c1):
                a_line = g.ease_out_cubic(g.clamp((t - (0.55 + idx * 0.25)) / 0.55))
                g.draw_text(
                    ctx, line, 265, 305 + idx * 72 + 10 * (1.0 - a_line),
                    font_px=25, rgb=g.SLATE_200, alpha=a_line, weight="regular", anchor="tl", max_width=1390,
                )

        # Card 2: References & Notes
        a_c2 = g.ease_out_cubic(g.clamp((t - 1.15) / 0.65))
        if a_c2 > 0.01:
            g.draw_glass_card(
                ctx, 210, 590 + 16 * (1.0 - a_c2), 1500, 310, r=20,
                bg_alpha=0.76 * a_c2,
                border_rgb=g.CYAN_LIGHT,
                border_alpha=0.38 * a_c2,
                top_accent_rgb=g.CYAN,
            )
            g.draw_text(
                ctx, "实验参数与说明 · Parameters", 265, 624 + 16 * (1.0 - a_c2),
                font_px=30, rgb=g.CYAN_LIGHT, alpha=a_c2, weight="bold", anchor="tl",
            )
            refs = [
                "• 配比：羧乙基三苯基氯化膦 : 羟基乙基三苯基氯化膦 : ZnCl₂ = 1 : 1 : 1",
                "• 工艺：熔融淬火（Melt-Quenching）直接成型  |  适用：X 射线延时成像与大面积探测器件",
                "• 光物理：365 nm 激发青绿荧光（S₁ → S₀）+ 翠绿室温磷光 RTP（T₁ → S₀）",
            ]
            for idx, line in enumerate(refs):
                a_line = g.ease_out_cubic(g.clamp((t - (1.35 + idx * 0.22)) / 0.55))
                g.draw_text(
                    ctx, line, 265, 686 + idx * 62 + 10 * (1.0 - a_line),
                    font_px=22, rgb=g.SLATE_300, alpha=a_line, weight="regular", anchor="tl", max_width=1390,
                )

        # Smooth fade-out to black on the last 0.45s
        if t > dur - 0.45:
            black_a = g.ease_in_out_cubic((t - (dur - 0.45)) / 0.45)
            ctx.set_source_rgba(0, 0, 0, black_a)
            ctx.rectangle(0, 0, W, H)
            ctx.fill()

        proc.stdin.write(cairo_surface_to_rgb24_bytes(surf))

    proc.stdin.close()
    err = proc.stderr.read()
    proc.wait()
    if proc.returncode != 0:
        raise RuntimeError(f"Ending card ffmpeg failed: {err.decode()}")
    print(f"Generated Ending Reference Card: {out_mp4} ({dur}s, {n_frames} frames)")


def main():
    g.init_pango_and_bg()
    render_opening_card(os.path.join(OUT_DIR, "s00_opening_title.mp4"), dur=5.5)
    render_ending_card(os.path.join(OUT_DIR, "s12_ending_refs.mp4"), dur=6.5)


if __name__ == "__main__":
    main()
