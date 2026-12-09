#!/usr/bin/env python3
"""Render Phase 1 Opening pure-code 2D scientific explainer animations (1920x1080 @ 24fps).

Outputs in ../build/2d_clips/:
  - shot2_principle.mp4  (192 frames = 8.0s)
  - shot3a_comparison.mp4 (72 frames = 3.0s)
  - shot2_preview.png     (at 4.0s)
  - shot3a_preview.png    (at 2.0s)
"""

from __future__ import annotations

import multiprocessing as mp
import os
import subprocess
import sys
import time
from typing import Tuple

import cairo
import math

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from gfx_common import (  # noqa: E402
    AMBER,
    AMBER_SOFT,
    CORAL,
    CORAL_LIGHT,
    CYAN,
    CYAN_LIGHT,
    EMERALD,
    EMERALD_BRIGHT,
    EMERALD_PALE,
    FPS,
    GOLD_LIGHT,
    GOLD_WARN,
    HEIGHT,
    MAGENTA_GLOW,
    SLATE_200,
    SLATE_300,
    SLATE_400,
    TEAL,
    TEAL_LIGHT,
    VIOLET,
    VIOLET_LIGHT,
    WHITE,
    WIDTH,
    clamp,
    cubic_bezier,
    draw_25d_block,
    draw_arrow_head,
    draw_glass_card,
    draw_glow_particle,
    draw_glow_stroke,
    draw_pill_badge,
    draw_radial_glow,
    draw_scientific_bg,
    draw_text,
    draw_wave_packet,
    ease_in_out_cubic,
    ease_out_cubic,
    init_pango_and_bg,
    lerp,
    rounded_rect,
    smoothstep,
)

OUT_DIR = os.path.join(ROOT_DIR, "build", "2d_clips")

SHOT2_MP4 = os.path.join(OUT_DIR, "shot2_principle.mp4")
SHOT3A_MP4 = os.path.join(OUT_DIR, "shot3a_comparison.mp4")
SHOT2_PREVIEW = os.path.join(OUT_DIR, "shot2_preview.png")
SHOT3A_PREVIEW = os.path.join(OUT_DIR, "shot3a_preview.png")

SHOT2_FRAMES = 192  # 8.0s @ 24fps
SHOT3A_FRAMES = 72  # 3.0s @ 24fps


def _init_worker() -> None:
    init_pango_and_bg(seed=202612)


# ---------------------------------------------------------------------------
# Shot 2: Scintillator Core Principle (8.0s, 192 frames @ 24fps)
# ---------------------------------------------------------------------------
def render_shot2_frame(frame_idx: int) -> bytes:
    _init_worker()
    t = frame_idx / FPS

    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, WIDTH, HEIGHT)
    ctx = cairo.Context(surf)

    draw_scientific_bg(
        ctx,
        t,
        glows=[
            (480, 540, 560, TEAL, 0.14),
            (220, 480, 350, VIOLET, 0.10),
            (1440, 540, 560, CYAN, 0.11),
            (1680, 520, 360, EMERALD_BRIGHT, 0.08),
        ],
    )

    # Smooth entrance of structural framing (starts visible enough for 0.35s xfade)
    hdr_prog = ease_out_cubic(clamp((t + 0.15) / 0.65))
    panel_prog = ease_out_cubic(clamp((t + 0.10) / 0.65))

    # Top Section Header (y = 72)
    hdr_y = 72.0 + (1.0 - hdr_prog) * 10.0
    draw_glow_particle(ctx, 84.0, hdr_y, 5.2, TEAL_LIGHT, alpha=0.95 * hdr_prog, halo_mult=3.8)
    draw_text(
        ctx,
        '<span foreground="#5EEAD4">01 · </span>'
        '<span foreground="#F8FAFC">闪烁体核心原理：从高能射线到可见光</span>',
        106.0,
        hdr_y,
        font_px=35.0,
        alpha=hdr_prog,
        weight="bold",
        anchor="lc",
        markup=True,
    )
    draw_pill_badge(
        ctx,
        "X-ray / γ-ray  →  e⁻ / h⁺  →  hν",
        1844.0,
        hdr_y,
        16.5,
        CYAN_LIGHT,
        (CYAN[0], CYAN[1], CYAN[2], 0.12),
        (CYAN[0], CYAN[1], CYAN[2], 0.38),
        weight="bold",
        pad_x=16,
        pad_y=7,
        alpha=hdr_prog,
        anchor="rc",
    )

    # Two balanced dark-glass cards
    left_x, left_y, left_w, left_h = 72.0, 128.0 + (1.0 - panel_prog) * 14.0, 864.0, 880.0
    right_x, right_y, right_w, right_h = 984.0, 128.0 + (1.0 - panel_prog) * 14.0, 864.0, 880.0

    draw_glass_card(
        ctx,
        left_x,
        left_y,
        left_w,
        left_h,
        r=22.0,
        bg_alpha=0.86 * panel_prog,
        border_rgb=TEAL,
        border_alpha=0.28 * panel_prog,
        top_accent_rgb=TEAL,
    )
    draw_glass_card(
        ctx,
        right_x,
        right_y,
        right_w,
        right_h,
        r=22.0,
        bg_alpha=0.86 * panel_prog,
        border_rgb=CYAN,
        border_alpha=0.28 * panel_prog,
        top_accent_rgb=CYAN,
    )

    # Synchronized Physics Cycle (T = 2.6s)
    cycle_period = 2.6
    master_ph = ((t + 2.35) / cycle_period) % 1.0
    # Active stage pulses across the 3 steps smoothly
    w_s1 = smoothstep(0.0, 0.10, master_ph) * (1.0 - smoothstep(0.28, 0.42, master_ph))
    if master_ph > 0.88:
        w_s1 = max(w_s1, smoothstep(0.88, 1.0, master_ph))
    w_s2 = smoothstep(0.26, 0.40, master_ph) * (1.0 - smoothstep(0.60, 0.74, master_ph))
    w_s3 = smoothstep(0.56, 0.70, master_ph) * (1.0 - smoothstep(0.90, 1.0, master_ph))

    # -----------------------------------------------------------------------
    # LEFT PANEL: 2.5D Translucent Scintillator Block & Ionization/Emission
    # -----------------------------------------------------------------------
    draw_glow_particle(ctx, left_x + 38.0, left_y + 40.0, 4.8, TEAL_LIGHT, alpha=0.9 * panel_prog, halo_mult=3.5)
    draw_text(
        ctx,
        "微观物理过程 · 闪烁体内部电离、传递与发光",
        left_x + 58.0,
        left_y + 40.0,
        font_px=23.0,
        rgb=SLATE_200,
        alpha=panel_prog,
        weight="semibold",
        anchor="lc",
    )

    # Zone labels above incoming / outgoing beams
    draw_pill_badge(
        ctx,
        "高能射线激发",
        212.0,
        left_y + 132.0,
        19.0,
        VIOLET_LIGHT,
        (VIOLET[0], VIOLET[1], VIOLET[2], 0.18),
        (VIOLET_LIGHT[0], VIOLET_LIGHT[1], VIOLET_LIGHT[2], 0.50),
        weight="bold",
        pad_x=16,
        pad_y=7,
        alpha=panel_prog,
    )
    draw_text(
        ctx,
        "X-ray / γ-ray 脉冲入射",
        212.0,
        left_y + 170.0,
        font_px=16.5,
        rgb=VIOLET_LIGHT,
        alpha=0.90 * panel_prog,
        weight="medium",
        anchor="tc",
    )

    draw_pill_badge(
        ctx,
        "辐射复合发光",
        792.0,
        left_y + 132.0,
        19.0,
        EMERALD_PALE,
        (EMERALD[0], EMERALD[1], EMERALD[2], 0.18),
        (EMERALD_BRIGHT[0], EMERALD_BRIGHT[1], EMERALD_BRIGHT[2], 0.50),
        weight="bold",
        pad_x=16,
        pad_y=7,
        alpha=panel_prog,
    )
    draw_text(
        ctx,
        "发射可见光光子 (hν)",
        792.0,
        left_y + 170.0,
        font_px=16.5,
        rgb=EMERALD_BRIGHT,
        alpha=0.92 * panel_prog,
        weight="medium",
        anchor="tc",
    )

    # 2.5D Scintillator block
    bx, by, bw, bh = 344.0, left_y + 230.0, 274.0, 376.0
    bdx, bdy = 34.0, -26.0

    draw_radial_glow(ctx, bx + bw * 0.55, by + bh * 0.5, 220.0, TEAL, 0.17 * panel_prog)

    def crystal_internals(c: cairo.Context) -> None:
        c.set_source_rgba(TEAL_LIGHT[0], TEAL_LIGHT[1], TEAL_LIGHT[2], 0.08)
        c.set_line_width(1.0)
        for lx in range(int(bx + 38), int(bx + bw), 42):
            c.move_to(lx, by + 10)
            c.line_to(lx, by + bh - 10)
        for ly in range(int(by + 38), int(by + bh), 42):
            c.move_to(bx + 10, ly)
            c.line_to(bx + bw - 10, ly)
        c.stroke()

    draw_25d_block(
        ctx,
        bx,
        by,
        bw,
        bh,
        bdx,
        bdy,
        front_top_rgba=(20 / 255.0, 184 / 255.0, 166 / 255.0, 0.15 * panel_prog),
        front_bot_rgba=(56 / 255.0, 189 / 255.0, 248 / 255.0, 0.08 * panel_prog),
        edge_rgb=TEAL_LIGHT,
        edge_alpha=0.74 * panel_prog,
        internal_fn=crystal_internals,
    )

    draw_text(
        ctx,
        "闪烁体介质（吸收高能粒子并传输光信号）",
        bx + bw * 0.5 + 10.0,
        by + bh + 22.0,
        font_px=17.5,
        rgb=SLATE_400,
        alpha=panel_prog,
        weight="medium",
        anchor="tc",
    )

    centers = [
        (548.0, by + 86.0),
        (522.0, by + 190.0),
        (552.0, by + 294.0),
    ]
    # Center track (idx=1) is synchronized directly with master_ph
    track_phases = [
        (master_ph + 0.66) % 1.0,
        master_ph,
        (master_ph + 0.33) % 1.0,
    ]

    # Luminescent centers inside block
    for idx, (cx_l, cy_l) in enumerate(centers):
        ph = track_phases[idx]
        excite_glow = smoothstep(0.45, 0.58, ph) * smoothstep(0.88, 0.68, ph)
        base_r = 12.0 + 3.5 * excite_glow
        draw_radial_glow(ctx, cx_l, cy_l, 28.0 + 28.0 * excite_glow, EMERALD_BRIGHT, (0.24 + 0.48 * excite_glow) * panel_prog)
        ctx.save()
        ctx.set_source_rgba(TEAL_LIGHT[0], TEAL_LIGHT[1], TEAL_LIGHT[2], (0.50 + 0.45 * excite_glow) * panel_prog)
        ctx.set_line_width(1.6)
        ctx.arc(cx_l, cy_l, base_r, 0, 2 * math.pi)
        ctx.stroke()
        ctx.set_source_rgba(EMERALD_PALE[0], EMERALD_PALE[1], EMERALD_PALE[2], 0.30 * panel_prog)
        ctx.set_line_width(1.1)
        ctx.set_dash([3, 3])
        ctx.arc(cx_l, cy_l, base_r + 6.0, 0, 2 * math.pi)
        ctx.stroke()
        ctx.restore()
        draw_glow_particle(ctx, cx_l, cy_l, 4.3 + 1.8 * excite_glow, EMERALD_BRIGHT, alpha=0.88 * panel_prog, halo_mult=4.6)

    draw_text(
        ctx,
        "发光中心",
        548.0,
        by + 34.0,
        font_px=16.5,
        rgb=TEAL_LIGHT,
        alpha=0.94 * panel_prog,
        weight="medium",
        anchor="tc",
    )

    # Choose the single track closest to mid-migration (ph ~ 0.44) to display e- / h+ labels cleanly
    best_mig_idx = None
    best_mig_dist = 999.0
    for idx, ph in enumerate(track_phases):
        if 0.34 <= ph <= 0.53:
            d = abs(ph - 0.44)
            if d < best_mig_dist:
                best_mig_dist = d
                best_mig_idx = idx

    for idx in range(3):
        ph = track_phases[idx]
        lc_x, lc_y = centers[idx]
        ty = lc_y

        # Incoming high-energy X-ray / gamma-ray pulse
        if ph < 0.38:
            u_in = clamp(ph / 0.34)
            pulse_x = lerp(108.0, bx + 4.0, u_in)
            fade_in = smoothstep(0.0, 0.08, ph) * smoothstep(0.38, 0.29, ph)
            draw_wave_packet(
                ctx,
                x0=102.0,
                x1=bx - 2.0,
                y_center=ty,
                wavelength=16.0,
                amplitude=15.0,
                phase=t * 11.5 + idx * 2.0,
                rgb=VIOLET,
                alpha=0.92 * fade_in * panel_prog,
                packet_center=pulse_x,
                packet_sigma=48.0,
                line_width=2.6,
            )
            draw_glow_particle(ctx, pulse_x, ty, 4.4, MAGENTA_GLOW, alpha=0.95 * fade_in * panel_prog, halo_mult=5.0)

        # Ionization impact flash
        if 0.26 <= ph <= 0.46:
            imp_u = (ph - 0.26) / 0.20
            imp_alpha = math.sin(math.pi * imp_u) * panel_prog
            imp_r = 6.0 + 26.0 * ease_out_cubic(imp_u)
            draw_radial_glow(ctx, bx + 6.0, ty, 46.0, VIOLET, 0.55 * imp_alpha)
            ctx.save()
            ctx.set_source_rgba(VIOLET_LIGHT[0], VIOLET_LIGHT[1], VIOLET_LIGHT[2], 0.78 * imp_alpha)
            ctx.set_line_width(1.8)
            ctx.arc(bx + 6.0, ty, imp_r, 0, 2 * math.pi)
            ctx.stroke()
            ctx.restore()

        # e- / h+ pair migration inside crystal
        if 0.30 <= ph <= 0.66:
            u_mig = clamp((ph - 0.30) / 0.34)
            e_alpha = smoothstep(0.30, 0.36, ph) * smoothstep(0.66, 0.58, ph) * panel_prog
            m_ease = ease_in_out_cubic(u_mig)
            ex, ey = cubic_bezier(
                (bx + 18.0, ty),
                (bx + 68.0, ty - 28.0),
                (bx + 135.0, ty - 18.0),
                (lc_x, lc_y),
                m_ease,
            )
            hx, hy = cubic_bezier(
                (bx + 18.0, ty),
                (bx + 68.0, ty + 28.0),
                (bx + 135.0, ty + 18.0),
                (lc_x, lc_y),
                m_ease,
            )

            ctx.save()
            ctx.set_source_rgba(CYAN[0], CYAN[1], CYAN[2], 0.32 * e_alpha)
            ctx.set_line_width(1.4)
            ctx.set_dash([4, 4])
            ctx.move_to(bx + 18.0, ty)
            ctx.curve_to(bx + 68.0, ty - 28.0, bx + 135.0, ty - 18.0, lc_x, lc_y)
            ctx.stroke()
            ctx.set_source_rgba(AMBER[0], AMBER[1], AMBER[2], 0.32 * e_alpha)
            ctx.move_to(bx + 18.0, ty)
            ctx.curve_to(bx + 68.0, ty + 28.0, bx + 135.0, ty + 18.0, lc_x, lc_y)
            ctx.stroke()
            ctx.restore()

            draw_glow_particle(ctx, ex, ey, 4.8, CYAN, alpha=e_alpha, halo_mult=4.8)
            draw_glow_particle(ctx, hx, hy, 4.8, AMBER, alpha=e_alpha, halo_mult=4.8)

            if idx == best_mig_idx:
                draw_text(ctx, "e⁻", ex, ey - 30.0, 18.0, CYAN_LIGHT, alpha=e_alpha, weight="bold", anchor="tc")
                draw_text(ctx, "h⁺", hx, hy + 12.0, 18.0, AMBER_SOFT, alpha=e_alpha, weight="bold", anchor="tc")

        # Emitted visible cyan-green photons (hv)
        if ph >= 0.52:
            u_out = clamp((ph - 0.52) / 0.46)
            out_alpha = smoothstep(0.52, 0.60, ph) * smoothstep(1.0, 0.88, ph) * panel_prog
            fan_dy = (idx - 1) * 28.0
            sx = lc_x + 12.0
            ex_out = 900.0
            out_ease = ease_out_cubic(u_out)
            px = lerp(sx, ex_out, out_ease)
            py_line = lerp(lc_y, lc_y + fan_dy, out_ease)
            py = py_line + 10.0 * math.sin(u_out * 14.0 - t * 6.0)

            trail_x0 = max(sx, px - 135.0)
            trail_y0 = lerp(lc_y, lc_y + fan_dy, clamp((trail_x0 - sx) / (ex_out - sx)))
            ctx.save()
            pat = cairo.LinearGradient(trail_x0, trail_y0, px, py_line)
            pat.add_color_stop_rgba(0.0, EMERALD_BRIGHT[0], EMERALD_BRIGHT[1], EMERALD_BRIGHT[2], 0.0)
            pat.add_color_stop_rgba(1.0, EMERALD_BRIGHT[0], EMERALD_BRIGHT[1], EMERALD_BRIGHT[2], 0.88 * out_alpha)
            ctx.set_source(pat)
            ctx.set_line_width(2.8)
            ctx.move_to(trail_x0, trail_y0)
            ctx.line_to(px, py)
            ctx.stroke()
            ctx.restore()

            draw_glow_particle(ctx, px, py, 5.5, EMERALD_BRIGHT, alpha=out_alpha, halo_mult=5.8)

            if idx == 1:
                draw_wave_packet(
                    ctx,
                    x0=bx + bw + 10.0,
                    x1=900.0,
                    y_center=lc_y,
                    wavelength=56.0,
                    amplitude=14.0,
                    phase=t * 7.5,
                    rgb=EMERALD_BRIGHT,
                    alpha=0.62 * out_alpha,
                    packet_center=px,
                    packet_sigma=68.0,
                    line_width=2.2,
                )

    # Bottom Legend inside Left Card
    leg_y = left_y + left_h - 62.0
    draw_wave_packet(ctx, 122.0, 178.0, leg_y, 14.0, 7.0, t * 8.0, VIOLET, alpha=0.95 * panel_prog, line_width=2.2)
    draw_text(ctx, "高能射线 (X / γ)", 190.0, leg_y, 17.5, SLATE_300, alpha=panel_prog, weight="medium", anchor="lc")

    draw_glow_particle(ctx, 372.0, leg_y - 4.0, 4.2, CYAN, alpha=0.95 * panel_prog, halo_mult=3.6)
    draw_glow_particle(ctx, 392.0, leg_y + 4.0, 4.2, AMBER, alpha=0.95 * panel_prog, halo_mult=3.6)
    draw_text(ctx, "电子-空穴对 (e⁻ / h⁺)", 412.0, leg_y, 17.5, SLATE_300, alpha=panel_prog, weight="medium", anchor="lc")

    draw_glow_particle(ctx, 678.0, leg_y, 4.8, EMERALD_BRIGHT, alpha=0.95 * panel_prog, halo_mult=4.0)
    draw_text(ctx, "可见光光子 (hν)", 696.0, leg_y, 17.5, SLATE_300, alpha=panel_prog, weight="medium", anchor="lc")

    # -----------------------------------------------------------------------
    # RIGHT PANEL: Synchronized Energy-Band / Jablonski Schematic
    # -----------------------------------------------------------------------
    draw_glow_particle(ctx, right_x + 38.0, right_y + 40.0, 4.8, CYAN_LIGHT, alpha=0.9 * panel_prog, halo_mult=3.5)
    draw_text(
        ctx,
        "能带跃迁机制 · 价带 / 导带与 Jablonski 能级示意",
        right_x + 58.0,
        right_y + 40.0,
        font_px=23.0,
        rgb=SLATE_200,
        alpha=panel_prog,
        weight="semibold",
        anchor="lc",
    )

    band_x0, band_x1 = 1026.0, 1316.0
    cb_top, cb_bot = right_y + 118.0, right_y + 194.0
    vb_top, vb_bot = right_y + 616.0, right_y + 692.0

    # Conduction Band (CB)
    ctx.save()
    cb_pat = cairo.LinearGradient(band_x0, cb_top, band_x0, cb_bot)
    cb_pat.add_color_stop_rgba(0.0, CYAN[0], CYAN[1], CYAN[2], 0.05 * panel_prog)
    cb_pat.add_color_stop_rgba(1.0, CYAN[0], CYAN[1], CYAN[2], 0.22 * panel_prog)
    ctx.set_source(cb_pat)
    rounded_rect(ctx, band_x0, cb_top, band_x1 - band_x0, cb_bot - cb_top, 8.0)
    ctx.fill()
    ctx.restore()
    draw_glow_stroke(
        ctx,
        lambda c: (c.move_to(band_x0, cb_bot), c.line_to(band_x1, cb_bot)),
        CYAN,
        width=2.6,
        alpha=0.92 * panel_prog,
    )
    draw_text(
        ctx,
        "导带 CB",
        (band_x0 + band_x1) * 0.5,
        (cb_top + cb_bot) * 0.5,
        font_px=21.0,
        rgb=CYAN_LIGHT,
        alpha=panel_prog,
        weight="bold",
        anchor="cc",
    )

    # Valence Band (VB)
    ctx.save()
    vb_pat = cairo.LinearGradient(band_x0, vb_top, band_x0, vb_bot)
    vb_pat.add_color_stop_rgba(0.0, VIOLET[0], VIOLET[1], VIOLET[2], 0.22 * panel_prog)
    vb_pat.add_color_stop_rgba(1.0, VIOLET[0], VIOLET[1], VIOLET[2], 0.06 * panel_prog)
    ctx.set_source(vb_pat)
    rounded_rect(ctx, band_x0, vb_top, band_x1 - band_x0, vb_bot - vb_top, 8.0)
    ctx.fill()
    ctx.restore()
    draw_glow_stroke(
        ctx,
        lambda c: (c.move_to(band_x0, vb_top), c.line_to(band_x1, vb_top)),
        VIOLET,
        width=2.6,
        alpha=0.92 * panel_prog,
    )
    draw_text(
        ctx,
        "价带 VB",
        (band_x0 + band_x1) * 0.5,
        (vb_top + vb_bot) * 0.5,
        font_px=21.0,
        rgb=VIOLET_LIGHT,
        alpha=panel_prog,
        weight="bold",
        anchor="cc",
    )

    # Luminescent Center Energy Levels
    lc_x0, lc_x1 = 1544.0, 1806.0
    ex_y = right_y + 306.0
    gs_y = right_y + 554.0

    draw_text(
        ctx,
        "发光中心能级 (Jablonski)",
        (lc_x0 + lc_x1) * 0.5,
        right_y + 206.0,
        font_px=18.0,
        rgb=SLATE_400,
        alpha=panel_prog,
        weight="medium",
        anchor="tc",
    )

    draw_glow_stroke(
        ctx,
        lambda c: (c.move_to(lc_x0, ex_y), c.line_to(lc_x1, ex_y)),
        EMERALD_BRIGHT,
        width=3.2,
        alpha=(0.82 + 0.18 * w_s3) * panel_prog,
    )
    draw_text(
        ctx,
        "发光中心激发态",
        (lc_x0 + lc_x1) * 0.5,
        ex_y - 26.0,
        font_px=20.0,
        rgb=EMERALD_PALE,
        alpha=panel_prog,
        weight="bold",
        anchor="cc",
    )

    draw_glow_stroke(
        ctx,
        lambda c: (c.move_to(lc_x0, gs_y), c.line_to(lc_x1, gs_y)),
        SLATE_300,
        width=3.0,
        alpha=0.86 * panel_prog,
        glow_scale=2.6,
    )
    draw_text(
        ctx,
        "基态",
        (lc_x0 + lc_x1) * 0.5,
        gs_y + 26.0,
        font_px=20.0,
        rgb=SLATE_200,
        alpha=panel_prog,
        weight="bold",
        anchor="cc",
    )

    # Sequential reveal timings for Steps 1, 2, 3 (all visible by t=2.45s!)
    s1_vis = ease_out_cubic((t - 0.35) / 0.65)
    s2_vis = ease_out_cubic((t - 1.05) / 0.65)
    s3_vis = ease_out_cubic((t - 1.75) / 0.65)

    # --- STEP 1: 1. 高能电离激发 ---
    if s1_vis > 0.01:
        ax_x = 1248.0
        y_start = vb_top - 8.0
        y_end = lerp(y_start, cb_bot + 14.0, s1_vis)
        glow_boost = 0.72 + 0.28 * w_s1
        draw_glow_stroke(
            ctx,
            lambda c: (c.move_to(ax_x, y_start), c.line_to(ax_x, y_end)),
            VIOLET,
            width=3.0 + 0.8 * w_s1,
            alpha=s1_vis * glow_boost,
        )
        if s1_vis > 0.75:
            draw_arrow_head(ctx, ax_x, y_end - 4.0, -math.pi / 2, 13.0, VIOLET_LIGHT, alpha=s1_vis)

        u1 = clamp(master_ph / 0.36) if master_ph < 0.36 else ((master_ph * 2.0) % 1.0)
        dot_y = lerp(y_start, cb_bot + 12.0, ease_out_cubic(u1))
        draw_glow_particle(ctx, ax_x, dot_y, 5.0 + 1.4 * w_s1, MAGENTA_GLOW, alpha=s1_vis, halo_mult=5.0)

        draw_glow_particle(ctx, 1292.0, cb_bot, 5.0, CYAN, alpha=s1_vis, halo_mult=4.0)
        draw_text(ctx, "e⁻", 1306.0, cb_bot - 16.0, 18.0, CYAN_LIGHT, alpha=s1_vis, weight="bold", anchor="lc")

        draw_glow_particle(ctx, 1292.0, vb_top, 5.0, AMBER, alpha=s1_vis, halo_mult=4.0)
        draw_text(ctx, "h⁺", 1306.0, vb_top + 16.0, 18.0, AMBER_SOFT, alpha=s1_vis, weight="bold", anchor="lc")

        if w_s1 > 0.05:
            draw_radial_glow(ctx, 1124.0, right_y + 406.0, 110.0, VIOLET, 0.22 * w_s1 * s1_vis)
        draw_pill_badge(
            ctx,
            "1. 高能电离激发",
            1124.0,
            right_y + 406.0,
            18.0,
            VIOLET_LIGHT,
            (22 / 255.0, 26 / 255.0, 48 / 255.0, 0.94),
            (VIOLET_LIGHT[0], VIOLET_LIGHT[1], VIOLET_LIGHT[2], 0.45 + 0.50 * w_s1),
            weight="bold",
            pad_x=14,
            pad_y=7,
            alpha=s1_vis,
            border_width=1.4 + 0.9 * w_s1,
        )

    # --- STEP 2: 2. 电子-空穴能量传递 ---
    if s2_vis > 0.01:
        p0_top = (1306.0, cb_bot + 4.0)
        p1_top = (1395.0, cb_bot + 10.0)
        p2_top = (1460.0, ex_y - 12.0)
        p3_top = (lc_x0 - 8.0, ex_y)

        p0_bot = (1306.0, vb_top - 4.0)
        p1_bot = (1395.0, vb_top - 12.0)
        p2_bot = (1460.0, gs_y + 10.0)
        p3_bot = (lc_x0 - 8.0, gs_y)

        def trace_top(c: cairo.Context) -> None:
            c.move_to(*p0_top)
            c.curve_to(*p1_top, *p2_top, *p3_top)

        def trace_bot(c: cairo.Context) -> None:
            c.move_to(*p0_bot)
            c.curve_to(*p1_bot, *p2_bot, *p3_bot)

        ctx.save()
        ctx.set_dash([7, 6], -t * 28.0)
        draw_glow_stroke(ctx, trace_top, CYAN, width=2.4 + 0.6 * w_s2, alpha=(0.80 + 0.20 * w_s2) * s2_vis, glow_scale=3.2)
        draw_glow_stroke(ctx, trace_bot, AMBER, width=2.2 + 0.5 * w_s2, alpha=(0.74 + 0.20 * w_s2) * s2_vis, glow_scale=3.0)
        ctx.restore()

        draw_arrow_head(ctx, p3_top[0] + 4.0, p3_top[1], 0.12, 11.0, CYAN_LIGHT, alpha=s2_vis)
        draw_arrow_head(ctx, p3_bot[0] + 4.0, p3_bot[1], -0.12, 11.0, AMBER_SOFT, alpha=s2_vis)

        u2 = clamp((master_ph - 0.30) / 0.36) if 0.30 <= master_ph <= 0.66 else ((master_ph * 2.0 + 0.4) % 1.0)
        tx_top, ty_top = cubic_bezier(p0_top, p1_top, p2_top, p3_top, ease_in_out_cubic(u2))
        tx_bot, ty_bot = cubic_bezier(p0_bot, p1_bot, p2_bot, p3_bot, ease_in_out_cubic(u2))
        draw_glow_particle(ctx, tx_top, ty_top, 4.8 + 1.2 * w_s2, CYAN_LIGHT, alpha=s2_vis, halo_mult=4.6)
        draw_glow_particle(ctx, tx_bot, ty_bot, 4.4 + 1.0 * w_s2, AMBER_SOFT, alpha=0.88 * s2_vis, halo_mult=4.2)

        if w_s2 > 0.05:
            draw_radial_glow(ctx, 1430.0, right_y + 430.0, 120.0, CYAN, 0.20 * w_s2 * s2_vis)
        draw_pill_badge(
            ctx,
            "2. 电子-空穴能量传递",
            1430.0,
            right_y + 430.0,
            17.5,
            CYAN_LIGHT,
            (14 / 255.0, 22 / 255.0, 40 / 255.0, 0.95),
            (CYAN[0], CYAN[1], CYAN[2], 0.45 + 0.50 * w_s2),
            weight="bold",
            pad_x=14,
            pad_y=7,
            alpha=s2_vis,
            border_width=1.4 + 0.9 * w_s2,
        )

    # --- STEP 3: 3. 辐射复合发光 ---
    if s3_vis > 0.01:
        rx = 1606.0
        ry_start = ex_y + 8.0
        ry_end = lerp(ry_start, gs_y - 14.0, s3_vis)
        draw_glow_stroke(
            ctx,
            lambda c: (c.move_to(rx, ry_start), c.line_to(rx, ry_end)),
            EMERALD_BRIGHT,
            width=3.1 + 0.8 * w_s3,
            alpha=(0.82 + 0.18 * w_s3) * s3_vis,
        )
        if s3_vis > 0.75:
            draw_arrow_head(ctx, rx, ry_end + 5.0, math.pi / 2, 13.0, EMERALD_PALE, alpha=s3_vis)

        u3 = clamp((master_ph - 0.56) / 0.40) if master_ph >= 0.56 else ((master_ph * 2.0 + 0.7) % 1.0)
        drop_y = lerp(ry_start, gs_y - 12.0, ease_in_out_cubic(u3))
        draw_glow_particle(ctx, rx, drop_y, 5.2 + 1.4 * w_s3, EMERALD_BRIGHT, alpha=s3_vis, halo_mult=5.2)

        wave_y = right_y + 432.0
        draw_wave_packet(
            ctx,
            x0=rx + 18.0,
            x1=1814.0,
            y_center=wave_y,
            wavelength=36.0,
            amplitude=12.0,
            phase=t * 8.5,
            rgb=EMERALD_BRIGHT,
            alpha=0.95 * s3_vis,
            line_width=2.6,
        )
        draw_arrow_head(ctx, 1822.0, wave_y, 0.0, 12.0, EMERALD_PALE, alpha=s3_vis)

        ph_x = lerp(rx + 26.0, 1806.0, u3)
        ph_y = wave_y + 10.0 * math.sin(2.0 * math.pi * (ph_x - (rx + 18.0)) / 36.0 - t * 8.5)
        draw_glow_particle(ctx, ph_x, ph_y, 4.6, EMERALD_PALE, alpha=s3_vis, halo_mult=4.8)

        if w_s3 > 0.05:
            draw_radial_glow(ctx, 1722.0, wave_y - 66.0, 110.0, EMERALD_BRIGHT, 0.22 * w_s3 * s3_vis)
        draw_pill_badge(
            ctx,
            "3. 辐射复合发光",
            1722.0,
            wave_y - 66.0,
            18.0,
            EMERALD_PALE,
            (14 / 255.0, 24 / 255.0, 40 / 255.0, 0.95),
            (EMERALD_BRIGHT[0], EMERALD_BRIGHT[1], EMERALD_BRIGHT[2], 0.48 + 0.48 * w_s3),
            weight="bold",
            pad_x=14,
            pad_y=7,
            alpha=s3_vis,
            border_width=1.4 + 0.9 * w_s3,
        )
        draw_text(
            ctx,
            "可见光子 hν",
            1722.0,
            wave_y + 32.0,
            font_px=17.5,
            rgb=EMERALD_BRIGHT,
            alpha=0.92 * s3_vis,
            weight="medium",
            anchor="tc",
        )

    # Bottom Synchronized Step Summary Strip inside Right Card
    sum_y = right_y + right_h - 62.0
    strip_w = 780.0
    strip_x = right_x + (right_w - strip_w) * 0.5
    draw_glass_card(
        ctx,
        strip_x,
        sum_y - 24.0,
        strip_w,
        48.0,
        r=24.0,
        bg_alpha=0.72 * panel_prog,
        border_rgb=CYAN,
        border_alpha=0.25 * panel_prog,
        border_width=1.2,
    )
    steps_meta = [
        ("1. 高能电离激发", VIOLET_LIGHT, w_s1 * s1_vis, s1_vis, strip_x + 128.0),
        ("2. 电子-空穴能量传递", CYAN_LIGHT, w_s2 * s2_vis, s2_vis, strip_x + 392.0),
        ("3. 辐射复合发光", EMERALD_PALE, w_s3 * s3_vis, s3_vis, strip_x + 656.0),
    ]
    for s_txt, s_col, s_w, s_vis, s_cx in steps_meta:
        a_txt = (0.48 + 0.52 * s_w) * clamp(0.45 + 0.55 * s_vis) * panel_prog
        draw_text(ctx, s_txt, s_cx, sum_y, 17.5, s_col if s_w > 0.25 else SLATE_300, alpha=a_txt, weight="semibold", anchor="cc")
    draw_text(ctx, "→", strip_x + 248.0, sum_y, 18.0, SLATE_400, alpha=0.75 * panel_prog, weight="bold", anchor="cc")
    draw_text(ctx, "→", strip_x + 534.0, sum_y, 18.0, SLATE_400, alpha=0.75 * panel_prog, weight="bold", anchor="cc")

    surf.flush()
    return bytes(surf.get_data())


# ---------------------------------------------------------------------------
# Shot 3A: Common Scintillator Systems Comparison (3.0s, 72 frames @ 24fps)
# ---------------------------------------------------------------------------
def _draw_crystal_card_graphic(ctx: cairo.Context, cx: float, cy: float, t: float) -> None:
    """Schematic crystal + high-temp heat ripples + moisture droplets."""
    draw_radial_glow(ctx, cx, cy, 140.0, GOLD_WARN, 0.14)

    poly = [
        (cx - 56.0, cy - 42.0),
        (cx, cy - 72.0),
        (cx + 58.0, cy - 38.0),
        (cx + 68.0, cy + 32.0),
        (cx, cy + 62.0),
        (cx - 66.0, cy + 30.0),
    ]
    ctx.save()
    ctx.move_to(*poly[0])
    for px, py in poly[1:]:
        ctx.line_to(px, py)
    ctx.close_path()
    cpat = cairo.LinearGradient(cx - 66, cy - 66, cx + 66, cy + 66)
    cpat.add_color_stop_rgba(0.0, 148 / 255.0, 163 / 255.0, 184 / 255.0, 0.24)
    cpat.add_color_stop_rgba(1.0, 245 / 255.0, 158 / 255.0, 11 / 255.0, 0.12)
    ctx.set_source(cpat)
    ctx.fill_preserve()
    ctx.set_source_rgba(GOLD_LIGHT[0], GOLD_LIGHT[1], GOLD_LIGHT[2], 0.65)
    ctx.set_line_width(1.8)
    ctx.stroke()

    ctx.set_source_rgba(SLATE_300[0], SLATE_300[1], SLATE_300[2], 0.28)
    ctx.set_line_width(1.2)
    ctx.move_to(cx, cy - 72.0)
    ctx.line_to(cx + 4.0, cy + 2.0)
    ctx.line_to(cx, cy + 62.0)
    ctx.move_to(cx - 56.0, cy - 42.0)
    ctx.line_to(cx + 4.0, cy + 2.0)
    ctx.line_to(cx + 58.0, cy - 38.0)
    ctx.stroke()
    ctx.restore()

    # Animated rising heat waves below crystal
    for w_i in range(3):
        hx = cx - 28.0 + w_i * 28.0
        pts = []
        for s in range(20):
            u = s / 19.0
            hy_pt = cy + 92.0 - u * 24.0
            hx_pt = hx + 4.5 * math.sin(u * 7.5 - t * 5.0 + w_i)
            pts.append((hx_pt, hy_pt))
        ctx.save()
        ctx.set_source_rgba(AMBER[0], AMBER[1], AMBER[2], 0.72)
        ctx.set_line_width(2.0)
        ctx.move_to(*pts[0])
        for hp in pts[1:]:
            ctx.line_to(*hp)
        ctx.stroke()
        ctx.restore()

    # Moisture droplets near right edge of crystal (hygroscopicity)
    for d_i, (dx_m, dy_m) in enumerate([(cx + 96.0, cy - 34.0), (cx + 120.0, cy - 6.0)]):
        bob = 4.0 * math.sin(t * 3.0 + d_i * 1.4)
        my = dy_m + bob
        ctx.save()
        ctx.set_source_rgba(CYAN_LIGHT[0], CYAN_LIGHT[1], CYAN_LIGHT[2], 0.75)
        ctx.move_to(dx_m, my - 9.0)
        ctx.curve_to(dx_m + 7.5, my + 2.0, dx_m + 6.5, my + 9.0, dx_m, my + 9.0)
        ctx.curve_to(dx_m - 6.5, my + 9.0, dx_m - 7.5, my + 2.0, dx_m, my - 9.0)
        ctx.fill()
        ctx.restore()


def _draw_organic_card_graphic(ctx: cairo.Context, cx: float, cy: float, t: float) -> None:
    """Schematic flexible polymer sheet + penetrating X-ray beam showing weak absorption."""
    draw_radial_glow(ctx, cx, cy, 130.0, CYAN, 0.12)

    # Translucent flexible polymer slab
    w, h = 156.0, 94.0
    x0, y0 = cx - w * 0.5, cy - h * 0.5
    ctx.save()
    rounded_rect(ctx, x0, y0, w, h, 18.0)
    ppat = cairo.LinearGradient(x0, y0, x0 + w, y0 + h)
    ppat.add_color_stop_rgba(0.0, CYAN[0], CYAN[1], CYAN[2], 0.16)
    ppat.add_color_stop_rgba(1.0, SLATE_400[0], SLATE_400[1], SLATE_400[2], 0.08)
    ctx.set_source(ppat)
    ctx.fill_preserve()
    ctx.set_source_rgba(CYAN_LIGHT[0], CYAN_LIGHT[1], CYAN_LIGHT[2], 0.48)
    ctx.set_line_width(1.6)
    ctx.stroke()

    # Sparse polymer chain dots inside
    for idx in range(5):
        px = x0 + 26.0 + idx * 26.0
        py = cy + 16.0 * math.sin(idx * 1.4 + t * 1.5)
        ctx.set_source_rgba(CYAN_LIGHT[0], CYAN_LIGHT[1], CYAN_LIGHT[2], 0.42)
        ctx.arc(px, py, 3.2, 0, 2 * math.pi)
        ctx.fill()
    ctx.restore()

    # High-energy X-ray passing straight through with minimal attenuation
    u_ray = (t * 0.95) % 1.0
    ray_x = lerp(cx - 165.0, cx + 165.0, u_ray)
    draw_wave_packet(
        ctx,
        x0=cx - 165.0,
        x1=cx + 165.0,
        y_center=cy,
        wavelength=16.0,
        amplitude=12.0,
        phase=t * 11.0,
        rgb=VIOLET,
        alpha=0.80,
        line_width=2.2,
    )
    draw_arrow_head(ctx, cx + 174.0, cy, 0.0, 11.0, VIOLET_LIGHT, alpha=0.88)
    draw_glow_particle(ctx, ray_x, cy, 4.6, MAGENTA_GLOW, alpha=0.92, halo_mult=4.8)


def render_shot3a_frame(frame_idx: int) -> bytes:
    _init_worker()
    t = frame_idx / FPS

    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, WIDTH, HEIGHT)
    ctx = cairo.Context(surf)

    draw_scientific_bg(
        ctx,
        t,
        glows=[
            (490, 420, 480, GOLD_WARN, 0.09),
            (1430, 420, 480, CYAN, 0.10),
            (960, 890, 680, EMERALD_BRIGHT, 0.15),
            (960, 890, 380, TEAL, 0.11),
        ],
    )

    hdr_prog = ease_out_cubic(clamp((t + 0.12) / 0.45))
    c1_prog = ease_out_cubic(clamp((t + 0.05) / 0.50))
    c2_prog = ease_out_cubic(clamp((t - 0.18) / 0.50))
    bot_prog = ease_out_cubic(clamp((t - 0.65) / 0.60))

    # Top Section Header (y = 72)
    hdr_y = 72.0 + (1.0 - hdr_prog) * 10.0
    draw_glow_particle(ctx, 84.0, hdr_y, 5.2, EMERALD_BRIGHT, alpha=0.95 * hdr_prog, halo_mult=3.8)
    draw_text(
        ctx,
        '<span foreground="#5EEAD4">02 · </span>'
        '<span foreground="#F8FAFC">常见闪烁体体系对比</span>',
        106.0,
        hdr_y,
        font_px=35.0,
        alpha=hdr_prog,
        weight="bold",
        anchor="lc",
        markup=True,
    )
    draw_pill_badge(
        ctx,
        "性能指标 vs 加工成型工艺",
        1844.0,
        hdr_y,
        16.5,
        SLATE_200,
        (SLATE_400[0], SLATE_400[1], SLATE_400[2], 0.12),
        (SLATE_400[0], SLATE_400[1], SLATE_400[2], 0.35),
        weight="medium",
        pad_x=16,
        pad_y=7,
        alpha=hdr_prog,
        anchor="rc",
    )

    # -----------------------------------------------------------------------
    # CARD 1 (LEFT): 传统无机单晶
    # -----------------------------------------------------------------------
    lx, ly, lw, lh = 76.0, 128.0 + (1.0 - c1_prog) * 20.0, 842.0, 616.0
    if c1_prog > 0.01:
        ctx.save()
        if c1_prog < 0.995:
            ctx.push_group()

        draw_glass_card(
            ctx, lx, ly, lw, lh, r=22.0, bg_alpha=0.88,
            border_rgb=GOLD_WARN, border_alpha=0.34, top_accent_rgb=GOLD_WARN,
        )
        draw_pill_badge(
            ctx, "无机晶体体系 · Inorganic Crystal", lx + 34.0, ly + 28.0, 16.0,
            GOLD_LIGHT, (GOLD_WARN[0], GOLD_WARN[1], GOLD_WARN[2], 0.15),
            (GOLD_WARN[0], GOLD_WARN[1], GOLD_WARN[2], 0.45),
            weight="bold", pad_x=14, pad_y=5, anchor="tl",
        )
        draw_text(ctx, "传统无机单晶", lx + 34.0, ly + 72.0, 34.0, WHITE, weight="bold", anchor="tl")
        draw_pill_badge(
            ctx, "如 NaI:Tl / CsI", lx + 262.0, ly + 78.0, 16.5,
            SLATE_200, (SLATE_400[0], SLATE_400[1], SLATE_400[2], 0.14),
            (GOLD_LIGHT[0], GOLD_LIGHT[1], GOLD_LIGHT[2], 0.36),
            weight="semibold", pad_x=13, pad_y=5, anchor="tl",
        )

        # Graphic + side micro-tags
        _draw_crystal_card_graphic(ctx, lx + 252.0, ly + 224.0, t)

        tags_left = [
            ("高温生长 (>1000°C)", GOLD_LIGHT, GOLD_WARN, ly + 168.0),
            ("极易吸湿潮解 (H₂O)", CORAL_LIGHT, CORAL, ly + 224.0),
            ("晶格脆性 · 成本高昂", AMBER_SOFT, AMBER, ly + 280.0),
        ]
        for tag_txt, t_col, b_col, tag_y in tags_left:
            draw_pill_badge(
                ctx, tag_txt, lx + 590.0, tag_y, 16.5, t_col,
                (b_col[0], b_col[1], b_col[2], 0.14), (b_col[0], b_col[1], b_col[2], 0.42),
                weight="semibold", pad_x=14, pad_y=6, anchor="cc",
            )

        # Advantage & Pain-point sub-cards
        sub_x, sub_w = lx + 34.0, lw - 68.0
        # Advantage row
        adv_y = ly + 344.0
        draw_glass_card(ctx, sub_x, adv_y, sub_w, 96.0, r=14.0, bg_alpha=0.58, border_rgb=EMERALD_BRIGHT, border_alpha=0.28, border_width=1.2)
        draw_pill_badge(ctx, "✓ 核心优势", sub_x + 20.0, adv_y + 18.0, 15.5, EMERALD_PALE, (EMERALD[0], EMERALD[1], EMERALD[2], 0.18), (EMERALD_BRIGHT[0], EMERALD_BRIGHT[1], EMERALD_BRIGHT[2], 0.45), weight="bold", pad_x=11, pad_y=4, anchor="tl")
        draw_text(ctx, "光产额高", sub_x + 148.0, adv_y + 18.0, 23.0, WHITE, weight="bold", anchor="tl")
        draw_text(ctx, "高密度与高有效原子序数，高能射线阻止与光转换效率优异", sub_x + 22.0, adv_y + 55.0, 18.0, SLATE_300, weight="regular", anchor="tl")

        # Limitation row
        lim_y = ly + 456.0
        draw_glass_card(ctx, sub_x, lim_y, sub_w, 126.0, r=14.0, bg_alpha=0.64, border_rgb=CORAL, border_alpha=0.35, border_width=1.3)
        draw_pill_badge(ctx, "! 突出短板", sub_x + 20.0, lim_y + 18.0, 15.5, CORAL_LIGHT, (CORAL[0], CORAL[1], CORAL[2], 0.18), (CORAL[0], CORAL[1], CORAL[2], 0.48), weight="bold", pad_x=11, pad_y=4, anchor="tl")
        draw_text(ctx, "高温生长难、成本高、易潮解、难以大尺寸成型", sub_x + 22.0, lim_y + 58.0, 22.0, GOLD_LIGHT, weight="bold", anchor="tl")
        draw_text(ctx, "单晶制备周期长、严苛防潮封装限制工程化应用", sub_x + 22.0, lim_y + 92.0, 16.5, SLATE_400, weight="regular", anchor="tl")

        if c1_prog < 0.995:
            ctx.pop_group_to_source()
            ctx.paint_with_alpha(c1_prog)
        ctx.restore()

    # -----------------------------------------------------------------------
    # CARD 2 (RIGHT): 有机 / 塑料闪烁体
    # -----------------------------------------------------------------------
    rx, ry, rw, rh = 1002.0, 128.0 + (1.0 - c2_prog) * 20.0, 842.0, 616.0
    if c2_prog > 0.01:
        ctx.save()
        if c2_prog < 0.995:
            ctx.push_group()

        draw_glass_card(
            ctx, rx, ry, rw, rh, r=22.0, bg_alpha=0.88,
            border_rgb=CYAN, border_alpha=0.34, top_accent_rgb=CYAN,
        )
        draw_pill_badge(
            ctx, "有机聚合物体系 · Organic / Plastic", rx + 34.0, ry + 28.0, 16.0,
            CYAN_LIGHT, (CYAN[0], CYAN[1], CYAN[2], 0.15),
            (CYAN[0], CYAN[1], CYAN[2], 0.45),
            weight="bold", pad_x=14, pad_y=5, anchor="tl",
        )
        draw_text(ctx, "有机 / 塑料闪烁体", rx + 34.0, ry + 72.0, 34.0, WHITE, weight="bold", anchor="tl")
        draw_pill_badge(
            ctx, "聚合物基质", rx + 338.0, ry + 78.0, 16.5,
            SLATE_200, (SLATE_400[0], SLATE_400[1], SLATE_400[2], 0.14),
            (CYAN_LIGHT[0], CYAN_LIGHT[1], CYAN_LIGHT[2], 0.36),
            weight="semibold", pad_x=13, pad_y=5, anchor="tl",
        )

        # Graphic + side micro-tags
        _draw_organic_card_graphic(ctx, rx + 266.0, ry + 224.0, t)

        tags_right = [
            ("低温快速成型", CYAN_LIGHT, CYAN, ry + 168.0),
            ("轻元素低原子序数", AMBER_SOFT, AMBER, ry + 224.0),
            ("高能射线穿透率高", CORAL_LIGHT, CORAL, ry + 280.0),
        ]
        for tag_txt, t_col, b_col, tag_y in tags_right:
            draw_pill_badge(
                ctx, tag_txt, rx + 622.0, tag_y, 16.5, t_col,
                (b_col[0], b_col[1], b_col[2], 0.14), (b_col[0], b_col[1], b_col[2], 0.42),
                weight="semibold", pad_x=14, pad_y=6, anchor="cc",
            )

        sub_x, sub_w = rx + 34.0, rw - 68.0
        adv_y = ry + 344.0
        draw_glass_card(ctx, sub_x, adv_y, sub_w, 96.0, r=14.0, bg_alpha=0.58, border_rgb=EMERALD_BRIGHT, border_alpha=0.28, border_width=1.2)
        draw_pill_badge(ctx, "✓ 核心优势", sub_x + 20.0, adv_y + 18.0, 15.5, EMERALD_PALE, (EMERALD[0], EMERALD[1], EMERALD[2], 0.18), (EMERALD_BRIGHT[0], EMERALD_BRIGHT[1], EMERALD_BRIGHT[2], 0.45), weight="bold", pad_x=11, pad_y=4, anchor="tl")
        draw_text(ctx, "易加工、成本低", sub_x + 148.0, adv_y + 18.0, 23.0, WHITE, weight="bold", anchor="tl")
        draw_text(ctx, "机械加工性与柔韧度优异，易于低成本制备大面积组件", sub_x + 22.0, adv_y + 55.0, 18.0, SLATE_300, weight="regular", anchor="tl")

        lim_y = ry + 456.0
        draw_glass_card(ctx, sub_x, lim_y, sub_w, 126.0, r=14.0, bg_alpha=0.64, border_rgb=CORAL, border_alpha=0.35, border_width=1.3)
        draw_pill_badge(ctx, "! 突出短板", sub_x + 20.0, lim_y + 18.0, 15.5, CORAL_LIGHT, (CORAL[0], CORAL[1], CORAL[2], 0.18), (CORAL[0], CORAL[1], CORAL[2], 0.48), weight="bold", pad_x=11, pad_y=4, anchor="tl")
        draw_text(ctx, "密度与有效原子序数低、对高能射线吸收弱", sub_x + 22.0, lim_y + 58.0, 22.0, GOLD_LIGHT, weight="bold", anchor="tl")
        draw_text(ctx, "缺乏重金属中心，X/γ射线能量沉积不足、探测灵敏度受限", sub_x + 22.0, lim_y + 92.0, 16.5, SLATE_400, weight="regular", anchor="tl")

        if c2_prog < 0.995:
            ctx.pop_group_to_source()
            ctx.paint_with_alpha(c2_prog)
        ctx.restore()

    # Center VS Badge
    vs_prog = min(c1_prog, c2_prog)
    if vs_prog > 0.01:
        vs_cx, vs_cy = 960.0, 420.0
        draw_radial_glow(ctx, vs_cx, vs_cy, 58.0, CYAN, 0.22 * vs_prog)
        ctx.save()
        ctx.set_source_rgba(14 / 255.0, 22 / 255.0, 40 / 255.0, 0.96 * vs_prog)
        ctx.arc(vs_cx, vs_cy, 31.0, 0, 2 * math.pi)
        ctx.fill_preserve()
        ctx.set_source_rgba(TEAL_LIGHT[0], TEAL_LIGHT[1], TEAL_LIGHT[2], 0.65 * vs_prog)
        ctx.set_line_width(2.0)
        ctx.stroke()
        ctx.restore()
        draw_text(ctx, "VS", vs_cx, vs_cy, 20.0, WHITE, alpha=vs_prog, weight="bold", anchor="cc")

    # -----------------------------------------------------------------------
    # BOTTOM HIGHLIGHT BANNER / TRANSITION (3rd Card: Scintillator Glass)
    # -----------------------------------------------------------------------
    if bot_prog > 0.01:
        bx, by, bw, bh = 76.0, 790.0 + (1.0 - bot_prog) * 24.0, 1768.0, 214.0
        ctx.save()
        if bot_prog < 0.995:
            ctx.push_group()

        # Converging transition lines from both cards into the bottom glass banner
        def conv_left(c: cairo.Context) -> None:
            c.move_to(497.0, 744.0)
            c.curve_to(497.0, 766.0, 960.0, 756.0, 960.0, by - 4.0)

        def conv_right(c: cairo.Context) -> None:
            c.move_to(1423.0, 744.0)
            c.curve_to(1423.0, 766.0, 960.0, 756.0, 960.0, by - 4.0)

        draw_glow_stroke(ctx, conv_left, GOLD_WARN, width=2.0, alpha=0.65 * bot_prog, glow_scale=3.0)
        draw_glow_stroke(ctx, conv_right, CYAN, width=2.0, alpha=0.65 * bot_prog, glow_scale=3.0)
        draw_arrow_head(ctx, 960.0, by - 2.0, math.pi / 2, 12.0, EMERALD_PALE, alpha=0.95 * bot_prog)

        draw_radial_glow(ctx, 960.0, by + bh * 0.5, 420.0, EMERALD_BRIGHT, 0.16)
        draw_glass_card(
            ctx, bx, by, bw, bh, r=24.0, bg_alpha=0.92,
            border_rgb=EMERALD_BRIGHT, border_alpha=0.58, border_width=2.0,
            top_accent_rgb=EMERALD_BRIGHT,
            fill_top_rgb=(14 / 255.0, 32 / 255.0, 42 / 255.0),
            fill_bot_rgb=(9 / 255.0, 18 / 255.0, 28 / 255.0),
        )

        # Animated subtle luminous sheen sweeping across the bottom banner
        sweep_u = clamp((t - 1.0) / 1.4)
        if 0.0 < sweep_u < 1.0:
            ctx.save()
            rounded_rect(ctx, bx, by, bw, bh, 24.0)
            ctx.clip()
            sx = lerp(bx - 240.0, bx + bw + 240.0, ease_in_out_cubic(sweep_u))
            spat = cairo.LinearGradient(sx - 180.0, by, sx + 180.0, by + bh)
            spat.add_color_stop_rgba(0.0, EMERALD_PALE[0], EMERALD_PALE[1], EMERALD_PALE[2], 0.0)
            spat.add_color_stop_rgba(0.5, EMERALD_PALE[0], EMERALD_PALE[1], EMERALD_PALE[2], 0.14)
            spat.add_color_stop_rgba(1.0, EMERALD_PALE[0], EMERALD_PALE[1], EMERALD_PALE[2], 0.0)
            ctx.set_source(spat)
            ctx.rectangle(bx, by, bw, bh)
            ctx.fill()
            ctx.restore()

        # Exact highlight question & answer text
        draw_pill_badge(
            ctx, "破局方向 · Next-Gen", bx + 44.0, by + 26.0, 15.5,
            EMERALD_PALE, (EMERALD[0], EMERALD[1], EMERALD[2], 0.20),
            (EMERALD_BRIGHT[0], EMERALD_BRIGHT[1], EMERALD_BRIGHT[2], 0.55),
            weight="bold", pad_x=13, pad_y=4, anchor="tl",
        )
        draw_text(
            ctx,
            "能否兼顾高发光性能与易加工成型？",
            bx + 268.0,
            by + 25.0,
            font_px=25.0,
            rgb=GOLD_LIGHT,
            weight="bold",
            anchor="tl",
        )

        # Glowing animated arrow + Highlighted Solution
        pulse = 0.5 + 0.5 * math.sin(t * 5.0)
        arrow_shift = 6.0 * math.sin(t * 4.5)
        draw_text(
            ctx,
            "→",
            bx + 44.0 + arrow_shift,
            by + 84.0,
            font_px=40.0,
            rgb=EMERALD_BRIGHT,
            alpha=0.85 + 0.15 * pulse,
            weight="bold",
            anchor="tl",
        )
        draw_text(
            ctx,
            '<span foreground="#F8FAFC">闪烁体玻璃</span>'
            '<span foreground="#5EEAD4">（Scintillator Glass）</span>',
            bx + 104.0,
            by + 84.0,
            font_px=40.0,
            weight="bold",
            anchor="tl",
            markup=True,
        )
        draw_text(
            ctx,
            "兼具高重金属有效原子序数（高发光响应）与低温熔融非晶玻璃易加工特性",
            bx + 104.0,
            by + 152.0,
            font_px=19.5,
            rgb=EMERALD_PALE,
            alpha=0.92,
            weight="medium",
            anchor="tl",
        )

        # Right-side mini glowing 2.5D Scintillator Glass preview block
        gx, gy, gw, gh = bx + bw - 268.0, by + 54.0, 194.0, 114.0
        draw_radial_glow(ctx, gx + gw * 0.5, gy + gh * 0.5, 130.0 + 18.0 * pulse, EMERALD_BRIGHT, 0.25)

        def mini_net(c: cairo.Context) -> None:
            pts = [
                (gx + 34, gy + 36), (gx + 84, gy + 74), (gx + 132, gy + 34), (gx + 162, gy + 76),
                (gx + 54, gy + 82), (gx + 114, gy + 78),
            ]
            c.save()
            c.set_source_rgba(TEAL_LIGHT[0], TEAL_LIGHT[1], TEAL_LIGHT[2], 0.55)
            c.set_line_width(1.4)
            c.set_dash([4, 4], -t * 14.0)
            for a, b in [(0, 1), (1, 2), (2, 3), (0, 4), (4, 5), (5, 3), (1, 5)]:
                c.move_to(*pts[a])
                c.line_to(*pts[b])
            c.stroke()
            c.restore()
            for px, py in pts:
                draw_glow_particle(c, px, py, 3.8, EMERALD_PALE, alpha=0.92, halo_mult=3.8)

        draw_25d_block(
            ctx, gx, gy, gw, gh, 22.0, -16.0,
            front_top_rgba=(16 / 255.0, 185 / 255.0, 129 / 255.0, 0.24),
            front_bot_rgba=(45 / 255.0, 212 / 255.0, 191 / 255.0, 0.14),
            edge_rgb=TEAL_LIGHT, edge_alpha=0.88, internal_fn=mini_net,
        )

        if bot_prog < 0.995:
            ctx.pop_group_to_source()
            ctx.paint_with_alpha(bot_prog)
        ctx.restore()

    surf.flush()
    return bytes(surf.get_data())


# ---------------------------------------------------------------------------
# Parallel Rendering & Preview Extraction Helpers
# ---------------------------------------------------------------------------
def encode_sequence(render_fn, total_frames: int, out_mp4: str, label: str) -> None:
    t0 = time.time()
    dur = total_frames / FPS
    print(f"[{label}] Rendering {total_frames} frames ({WIDTH}x{HEIGHT} @ {FPS}fps, {dur:.1f}s) -> {out_mp4}")

    ffmpeg_cmd = [
        "ffmpeg", "-y",
        "-f", "rawvideo",
        "-pix_fmt", "bgra",
        "-s", f"{WIDTH}x{HEIGHT}",
        "-r", str(FPS),
        "-i", "-",
        "-c:v", "libx264",
        "-preset", "medium",
        "-crf", "16",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        out_mp4,
    ]
    proc = subprocess.Popen(ffmpeg_cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    n_workers = min(8, os.cpu_count() or 4)
    mp_ctx = mp.get_context("spawn")

    try:
        with mp_ctx.Pool(processes=n_workers, initializer=_init_worker) as pool:
            for idx, frame_bytes in enumerate(pool.imap(render_fn, range(total_frames), chunksize=4)):
                assert proc.stdin is not None
                proc.stdin.write(frame_bytes)
                if (idx + 1) % 48 == 0 or idx + 1 == total_frames:
                    print(f"  [{label}] {idx + 1}/{total_frames} frames ({time.time() - t0:.1f}s)")
    finally:
        if proc.stdin and not proc.stdin.closed:
            proc.stdin.close()

    stderr = proc.stderr.read() if proc.stderr else b""
    proc.wait()
    if proc.returncode != 0:
        sys.stderr.write(stderr.decode("utf-8", errors="replace"))
        raise RuntimeError(f"ffmpeg failed for {out_mp4} (code {proc.returncode})")

    size_mb = os.path.getsize(out_mp4) / (1024.0 * 1024.0)
    print(f"[{label}] Done in {time.time() - t0:.2f}s ({size_mb:.2f} MB)")


def extract_preview_png(mp4_path: str, time_sec: float, out_png: str) -> None:
    cmd = [
        "ffmpeg", "-y",
        "-ss", f"{time_sec:.3f}",
        "-i", mp4_path,
        "-frames:v", "1",
        out_png,
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    print(f"Extracted preview: {out_png} (@ {time_sec:.1f}s)")


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    encode_sequence(render_shot2_frame, SHOT2_FRAMES, SHOT2_MP4, "Shot2")
    encode_sequence(render_shot3a_frame, SHOT3A_FRAMES, SHOT3A_MP4, "Shot3A")

    extract_preview_png(SHOT2_MP4, 4.0, SHOT2_PREVIEW)
    extract_preview_png(SHOT3A_MP4, 2.0, SHOT3A_PREVIEW)


if __name__ == "__main__":
    main()
