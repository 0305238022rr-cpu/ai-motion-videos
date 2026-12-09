#!/usr/bin/env python3
"""Render the 4 pure-code 2D scientific animation clips for the optimized 63s pipeline.

Reads timeline dimensions/durations from:
  ../data/timeline_config.json

Outputs into ../build/2d_clips/:
  - s03_crystal_vs_glass.mp4 (4.0s =  96 frames @ 24fps, 1920x1080)
  - s06_pl_spectrum.mp4      (4.0s =  96 frames @ 24fps, 1920x1080)
  - s08_rtp_decay.mp4        (4.0s =  96 frames @ 24fps, 1920x1080)
  - s10_jablonski_hbond.mp4  (6.5s = 156 frames @ 24fps, 1920x1080)
"""

from __future__ import annotations

import json
import math
import multiprocessing as mp
import os
import subprocess
import sys
import time
from typing import Callable, List, Optional, Sequence, Tuple

import cairo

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
    SLATE_500,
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
    ease_out_quint,
    init_pango_and_bg,
    lerp,
    lerp_rgb,
    rounded_rect,
    smoothstep,
)

TIMELINE_CFG_PATH = os.path.join(ROOT_DIR, "data", "timeline_config.json")
OUT_DIR = os.path.join(ROOT_DIR, "build", "2d_clips")

# Exact scientific emission peak colors requested in storyboard
FLUO_CYAN_GREEN = (0.0, 245 / 255.0, 212 / 255.0)    # #00F5D4
RTP_EMERALD = (0.0, 230 / 255.0, 118 / 255.0)        # #00E676
RED_INTERCEPT = (239 / 255.0, 68 / 255.0, 68 / 255.0)  # #EF4444
RED_LIGHT = (254 / 255.0, 145 / 255.0, 145 / 255.0)


def _init_worker() -> None:
    init_pango_and_bg(seed=202612)


# ---------------------------------------------------------------------------
# Shared Vector Primitives
# ---------------------------------------------------------------------------
def draw_scene_header(
    ctx: cairo.Context,
    num_prefix: str,
    title: str,
    prefix_hex: str,
    dot_rgb: Tuple[float, float, float],
    badge_text: str,
    badge_rgb: Tuple[float, float, float],
    prog: float,
) -> None:
    hdr_y = 68.0 + (1.0 - prog) * 10.0
    draw_glow_particle(ctx, 84.0, hdr_y, 5.2, dot_rgb, alpha=0.95 * prog, halo_mult=3.8)
    draw_text(
        ctx,
        f'<span foreground="{prefix_hex}">{num_prefix}</span>'
        f'<span foreground="#F8FAFC">{title}</span>',
        106.0,
        hdr_y,
        font_px=33.0,
        alpha=prog,
        weight="bold",
        anchor="lc",
        markup=True,
    )
    draw_pill_badge(
        ctx,
        badge_text,
        1846.0,
        hdr_y,
        16.0,
        lerp_rgb(badge_rgb, WHITE, 0.45),
        (badge_rgb[0], badge_rgb[1], badge_rgb[2], 0.14),
        (badge_rgb[0], badge_rgb[1], badge_rgb[2], 0.42),
        weight="bold",
        pad_x=16.0,
        pad_y=7.0,
        alpha=prog,
        anchor="rc",
    )


def draw_glow_dashed_line(
    ctx: cairo.Context,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
    rgb: Tuple[float, float, float],
    alpha: float = 1.0,
    width: float = 2.4,
    dash: Sequence[float] = (8.0, 6.0),
    dash_offset: float = 0.0,
) -> None:
    if alpha <= 0.005:
        return
    ctx.save()
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.set_dash(list(dash), dash_offset)

    ctx.set_operator(cairo.OPERATOR_ADD)
    ctx.move_to(x0, y0)
    ctx.line_to(x1, y1)
    ctx.set_source_rgba(rgb[0], rgb[1], rgb[2], 0.24 * alpha)
    ctx.set_line_width(width * 3.0)
    ctx.stroke()

    ctx.set_operator(cairo.OPERATOR_OVER)
    core = lerp_rgb(rgb, WHITE, 0.38)
    ctx.move_to(x0, y0)
    ctx.line_to(x1, y1)
    ctx.set_source_rgba(core[0], core[1], core[2], 0.94 * alpha)
    ctx.set_line_width(width)
    ctx.stroke()
    ctx.restore()


def draw_glow_arrow(
    ctx: cairo.Context,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
    rgb: Tuple[float, float, float],
    alpha: float = 1.0,
    width: float = 3.0,
    head_size: float = 12.0,
    dash: Optional[Sequence[float]] = None,
    dash_offset: float = 0.0,
) -> None:
    if alpha <= 0.005:
        return
    dx, dy = x1 - x0, y1 - y0
    length = math.hypot(dx, dy)
    if length < 2.0:
        return
    ang = math.atan2(dy, dx)
    end_x = x1 - math.cos(ang) * (head_size * 0.65)
    end_y = y1 - math.sin(ang) * (head_size * 0.65)

    if dash is not None:
        draw_glow_dashed_line(ctx, x0, y0, end_x, end_y, rgb, alpha=alpha, width=width, dash=dash, dash_offset=dash_offset)
    else:
        def seg(c: cairo.Context) -> None:
            c.move_to(x0, y0)
            c.line_to(end_x, end_y)
        draw_glow_stroke(ctx, seg, rgb, width=width, alpha=alpha, glow_scale=3.4)

    draw_arrow_head(ctx, x1, y1, ang, head_size, rgb, alpha=alpha)


def _wavelength_to_rgb(wl_nm: float) -> Tuple[float, float, float]:
    """Approximate visible spectrum RGB (380..720 nm) for axis reference bar."""
    if wl_nm < 440:
        r = -(wl_nm - 440) / (440 - 380)
        g, b = 0.0, 1.0
    elif wl_nm < 490:
        r, g, b = 0.0, (wl_nm - 440) / (490 - 440), 1.0
    elif wl_nm < 510:
        r, g, b = 0.0, 1.0, -(wl_nm - 510) / (510 - 490)
    elif wl_nm < 580:
        r, g, b = (wl_nm - 510) / (580 - 510), 1.0, 0.0
    elif wl_nm < 645:
        r, g, b = 1.0, -(wl_nm - 645) / (645 - 580), 0.0
    else:
        r, g, b = 1.0, 0.0, 0.0

    if wl_nm < 420:
        factor = 0.35 + 0.65 * (wl_nm - 380) / 40.0
    elif wl_nm > 680:
        factor = 0.35 + 0.65 * (720 - wl_nm) / 40.0
    else:
        factor = 1.0
    return (clamp(r * factor), clamp(g * factor), clamp(b * factor))


# ---------------------------------------------------------------------------
# S03: Crystal Struggle vs 1:1:1 Hybrid Metal Halide Glass (4.0s = 96 frames)
# ---------------------------------------------------------------------------
def _draw_s03_crystal_struggle(ctx: cairo.Context, cx: float, cy: float, t: float, alpha: float) -> None:
    if alpha <= 0.01:
        return
    draw_radial_glow(ctx, cx, cy, 155.0, GOLD_WARN, 0.16 * alpha)

    # High-temp Czochralski crucible ring under crystal
    ctx.save()
    ctx.new_path()
    pat_heat = cairo.RadialGradient(cx, cy + 80.0, 4.0, cx, cy + 80.0, 110.0)
    pat_heat.add_color_stop_rgba(0.0, AMBER[0], AMBER[1], AMBER[2], 0.35 * alpha)
    pat_heat.add_color_stop_rgba(1.0, AMBER[0], AMBER[1], AMBER[2], 0.0)
    ctx.set_source(pat_heat)
    ctx.arc(cx, cy + 80.0, 110.0, 0, 2 * math.pi)
    ctx.fill()
    ctx.restore()

    # Rising thermal waves
    for i in range(4):
        hx = cx - 48.0 + i * 32.0
        pts = [
            (hx + 5.0 * math.sin(s * 0.45 - t * 6.0 + i * 1.1), cy + 102.0 - s * 1.9)
            for s in range(18)
        ]
        ctx.save()
        ctx.set_source_rgba(AMBER[0], AMBER[1], AMBER[2], 0.72 * alpha)
        ctx.set_line_width(2.0)
        ctx.move_to(*pts[0])
        for p in pts[1:]:
            ctx.line_to(*p)
        ctx.stroke()
        ctx.restore()

    # Brittle faceted crystal prism with visible stress cracks
    poly = [
        (cx - 64.0, cy - 38.0),
        (cx, cy - 78.0),
        (cx + 66.0, cy - 34.0),
        (cx + 72.0, cy + 38.0),
        (cx, cy + 68.0),
        (cx - 70.0, cy + 34.0),
    ]
    ctx.save()
    ctx.move_to(*poly[0])
    for px, py in poly[1:]:
        ctx.line_to(px, py)
    ctx.close_path()
    cpat = cairo.LinearGradient(cx - 70, cy - 78, cx + 72, cy + 68)
    cpat.add_color_stop_rgba(0.0, GOLD_WARN[0], GOLD_WARN[1], GOLD_WARN[2], 0.24 * alpha)
    cpat.add_color_stop_rgba(1.0, CORAL[0], CORAL[1], CORAL[2], 0.12 * alpha)
    ctx.set_source(cpat)
    ctx.fill_preserve()
    ctx.set_source_rgba(GOLD_LIGHT[0], GOLD_LIGHT[1], GOLD_LIGHT[2], 0.72 * alpha)
    ctx.set_line_width(1.9)
    ctx.stroke()

    # Facet lines
    ctx.set_source_rgba(SLATE_300[0], SLATE_300[1], SLATE_300[2], 0.28 * alpha)
    ctx.set_line_width(1.2)
    ctx.move_to(cx, cy - 78.0)
    ctx.line_to(cx + 4.0, cy + 4.0)
    ctx.line_to(cx, cy + 68.0)
    ctx.move_to(cx - 64.0, cy - 38.0)
    ctx.line_to(cx + 4.0, cy + 4.0)
    ctx.line_to(cx + 66.0, cy - 34.0)
    ctx.stroke()

    # Pulsing brittle fracture lines
    crack_pulse = 0.55 + 0.45 * math.sin(t * 4.5)
    ctx.set_source_rgba(CORAL_LIGHT[0], CORAL_LIGHT[1], CORAL_LIGHT[2], 0.85 * crack_pulse * alpha)
    ctx.set_line_width(1.9)
    ctx.move_to(cx - 56.0, cy + 12.0)
    ctx.line_to(cx - 32.0, cy + 2.0)
    ctx.line_to(cx - 20.0, cy + 16.0)
    ctx.line_to(cx + 4.0, cy + 4.0)
    ctx.move_to(cx - 32.0, cy + 2.0)
    ctx.line_to(cx - 38.0, cy - 16.0)
    ctx.stroke()
    ctx.restore()

    # Moisture droplets attacking right flank (deliquescence)
    for idx, (dx_m, dy_m) in enumerate([(cx + 98.0, cy - 40.0), (cx + 122.0, cy - 6.0), (cx + 102.0, cy + 32.0)]):
        bob = 5.0 * math.sin(t * 3.4 + idx * 1.3)
        my = dy_m + bob
        ctx.save()
        ctx.set_source_rgba(CYAN_LIGHT[0], CYAN_LIGHT[1], CYAN_LIGHT[2], 0.82 * alpha)
        ctx.move_to(dx_m, my - 9.0)
        ctx.curve_to(dx_m + 7.0, my + 2.0, dx_m + 6.0, my + 9.0, dx_m, my + 9.0)
        ctx.curve_to(dx_m - 6.0, my + 9.0, dx_m - 7.0, my + 2.0, dx_m, my - 9.0)
        ctx.fill()
        ctx.restore()

    draw_text(
        ctx,
        "高温熔晶 · 潮解 · 易碎",
        cx + 12.0,
        cy + 124.0,
        16.5,
        GOLD_LIGHT,
        alpha=0.88 * alpha,
        weight="semibold",
        anchor="tc",
    )


def _draw_s03_hybrid_glass(ctx: cairo.Context, cx: float, cy: float, t: float, melt_to_glass: float, alpha: float) -> None:
    if alpha <= 0.01:
        return
    # Glow transitions from warm amber melt -> crystal-clear cyan-green glass
    glow_rgb = lerp_rgb(AMBER, FLUO_CYAN_GREEN, melt_to_glass)
    draw_radial_glow(ctx, cx, cy, 195.0, glow_rgb, (0.18 + 0.08 * melt_to_glass) * alpha)

    bw, bh = 310.0, 178.0
    bx, by = cx - bw * 0.5 - 12.0, cy - bh * 0.5 + 8.0
    dx, dy = 34.0, -24.0

    front_top = (
        lerp(245 / 255.0, 0.0, melt_to_glass),
        lerp(158 / 255.0, 245 / 255.0, melt_to_glass),
        lerp(11 / 255.0, 212 / 255.0, melt_to_glass),
        lerp(0.24, 0.22, melt_to_glass) * alpha,
    )
    front_bot = (
        lerp(239 / 255.0, 45 / 255.0, melt_to_glass),
        lerp(68 / 255.0, 212 / 255.0, melt_to_glass),
        lerp(68 / 255.0, 191 / 255.0, melt_to_glass),
        lerp(0.16, 0.14, melt_to_glass) * alpha,
    )
    edge_col = lerp_rgb(AMBER_SOFT, TEAL_LIGHT, melt_to_glass)

    def glass_internals(c: cairo.Context) -> None:
        # 1:1:1 amorphous disordered H-bond network dots inside slab
        nodes = [
            (bx + 48, by + 48, CORAL_LIGHT, "-COOH"),
            (bx + 128, by + 116, CYAN_LIGHT, "-OH"),
            (bx + 206, by + 56, VIOLET_LIGHT, "ZnCl₂"),
            (bx + 266, by + 126, CORAL_LIGHT, "-COOH"),
            (bx + 94, by + 42, CYAN_LIGHT, "-OH"),
            (bx + 168, by + 132, VIOLET_LIGHT, "ZnCl₂"),
        ]
        # Viscous swirl dampens as melt quenches into rigid glass
        swirl_amp = 10.0 * (1.0 - melt_to_glass)
        pts = [
            (
                nx + swirl_amp * math.sin(t * 3.5 + i * 1.4),
                ny + swirl_amp * math.cos(t * 3.1 + i * 1.7),
                ncol,
            )
            for i, (nx, ny, ncol, _) in enumerate(nodes)
        ]

        if melt_to_glass > 0.15:
            link_a = smoothstep(0.15, 0.75, melt_to_glass) * alpha
            c.save()
            c.set_source_rgba(FLUO_CYAN_GREEN[0], FLUO_CYAN_GREEN[1], FLUO_CYAN_GREEN[2], 0.58 * link_a)
            c.set_line_width(1.6)
            c.set_dash([5.0, 4.0], -t * 10.0)
            for a, b in [(0, 4), (4, 2), (2, 3), (0, 1), (1, 2), (1, 5), (5, 3)]:
                c.move_to(pts[a][0], pts[a][1])
                c.line_to(pts[b][0], pts[b][1])
            c.stroke()
            c.restore()

        for px, py, ncol in pts:
            draw_glow_particle(c, px, py, 4.6, lerp_rgb(ncol, FLUO_CYAN_GREEN, 0.4 * melt_to_glass), alpha=0.92 * alpha, halo_mult=3.8)

        # Crisp optical sheen sweeping across transparent slab
        sweep = clamp((t - 1.6) / 1.8)
        if 0.0 < sweep < 1.0:
            sx = lerp(bx - 80.0, bx + bw + 80.0, ease_in_out_cubic(sweep))
            spat = cairo.LinearGradient(sx - 60, by, sx + 60, by + bh)
            spat.add_color_stop_rgba(0.0, 1.0, 1.0, 1.0, 0.0)
            spat.add_color_stop_rgba(0.5, 1.0, 1.0, 1.0, 0.22 * alpha)
            spat.add_color_stop_rgba(1.0, 1.0, 1.0, 1.0, 0.0)
            c.set_source(spat)
            c.rectangle(bx, by, bw, bh)
            c.fill()

    draw_25d_block(
        ctx,
        bx,
        by,
        bw,
        bh,
        dx,
        dy,
        front_top_rgba=front_top,
        front_bot_rgba=front_bot,
        edge_rgb=edge_col,
        edge_alpha=0.86 * alpha,
        internal_fn=glass_internals,
    )

    state_txt = "低温共熔混合 (Melt)" if melt_to_glass < 0.45 else "淬冷透明玻璃块 (Amorphous Glass)"
    state_col = AMBER_SOFT if melt_to_glass < 0.45 else EMERALD_PALE
    draw_text(
        ctx,
        state_txt,
        cx + 4.0,
        by + bh + 28.0,
        16.5,
        state_col,
        alpha=0.92 * alpha,
        weight="semibold",
        anchor="tc",
    )


def render_s03_frame(frame_idx: int) -> bytes:
    _init_worker()
    t = frame_idx / FPS

    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, WIDTH, HEIGHT)
    ctx = cairo.Context(surf)

    melt_to_glass = smoothstep(0.65, 2.35, t)
    hdr_prog = ease_out_cubic(clamp((t + 0.14) / 0.45))
    left_prog = ease_out_cubic(clamp((t + 0.08) / 0.50))
    mid_prog = ease_out_cubic(clamp((t - 0.35) / 0.70))
    right_prog = ease_out_cubic(clamp((t - 0.25) / 0.65))

    draw_scientific_bg(
        ctx,
        t,
        glows=[
            (430, 520, 480, GOLD_WARN, 0.10),
            (910, 520, 320, TEAL, 0.10 * mid_prog),
            (1430, 520, 540, lerp_rgb(AMBER, FLUO_CYAN_GREEN, melt_to_glass), 0.16),
        ],
    )

    draw_scene_header(
        ctx,
        "02 · ",
        "破局方向：有机-无机金属卤化物闪烁体玻璃",
        "#5EEAD4",
        TEAL_LIGHT,
        "单晶瓶颈  →  1:1:1 熔融成玻",
        TEAL_LIGHT,
        hdr_prog,
    )

    # -----------------------------------------------------------------------
    # LEFT PANEL: Traditional Inorganic Single Crystal Bottlenecks
    # -----------------------------------------------------------------------
    lx, ly, lw, lh = 72.0, 128.0 + (1.0 - left_prog) * 16.0, 680.0, 882.0
    if left_prog > 0.01:
        ctx.save()
        if left_prog < 0.995:
            ctx.push_group()

        # Gently recede emphasis slightly as glass solution takes center stage
        left_dim = 1.0 - 0.12 * smoothstep(2.4, 3.6, t)
        draw_glass_card(
            ctx, lx, ly, lw, lh, r=22.0, bg_alpha=0.88 * left_dim,
            border_rgb=GOLD_WARN, border_alpha=0.34 * left_dim, top_accent_rgb=GOLD_WARN,
        )
        draw_pill_badge(
            ctx, "传统体系瓶颈 · Inorganic Single Crystal", lx + 30.0, ly + 26.0, 15.5,
            GOLD_LIGHT, (GOLD_WARN[0], GOLD_WARN[1], GOLD_WARN[2], 0.16),
            (GOLD_WARN[0], GOLD_WARN[1], GOLD_WARN[2], 0.45),
            weight="bold", pad_x=13, pad_y=5, anchor="tl",
        )
        draw_text(ctx, "传统无机单晶（如 NaI:Tl / CsI）", lx + 30.0, ly + 70.0, 29.0, WHITE, weight="bold", anchor="tl")

        _draw_s03_crystal_struggle(ctx, lx + lw * 0.5 - 12.0, ly + 244.0, t, alpha=left_dim)

        pain_items = [
            ("高温 Czochralski 生长 (>1000°C)", "熔点高、提拉生长周期长、设备与能耗高昂", AMBER, AMBER_SOFT, 0.25),
            ("极易吸湿潮解 (H₂O 敏感)", "暴露空气迅速雾化失效，需严苛防潮封装", CORAL, CORAL_LIGHT, 0.55),
            ("晶格脆性 · 难以大尺寸异形加工", "机械切割易崩裂，限制大面积柔性/曲面阵列", RED_INTERCEPT, RED_LIGHT, 0.85),
        ]
        for idx, (pt_title, pt_sub, b_col, t_col, delay) in enumerate(pain_items):
            ip = ease_out_cubic(clamp((t - delay) / 0.45))
            if ip <= 0.01:
                continue
            iy = ly + 448.0 + idx * 136.0 + (1.0 - ip) * 14.0
            ix, iw, ih = lx + 30.0, lw - 60.0, 118.0
            draw_glass_card(
                ctx, ix, iy, iw, ih, r=15.0, bg_alpha=0.66 * ip * left_dim,
                border_rgb=b_col, border_alpha=0.38 * ip * left_dim, border_width=1.3,
            )
            draw_pill_badge(
                ctx, "! 痛点", ix + 18.0, iy + 18.0, 14.5, t_col,
                (b_col[0], b_col[1], b_col[2], 0.18), (b_col[0], b_col[1], b_col[2], 0.45),
                weight="bold", pad_x=10, pad_y=3, alpha=ip * left_dim, anchor="tl",
            )
            draw_text(ctx, pt_title, ix + 104.0, iy + 17.0, 21.5, WHITE, alpha=ip * left_dim, weight="bold", anchor="tl")
            draw_text(ctx, pt_sub, ix + 20.0, iy + 64.0, 17.5, SLATE_300, alpha=ip * left_dim, weight="regular", anchor="tl")

        if left_prog < 0.995:
            ctx.pop_group_to_source()
            ctx.paint_with_alpha(left_prog)
        ctx.restore()

    # -----------------------------------------------------------------------
    # CENTER CONVERGENCE BRIDGE (x = 752 .. 1018)
    # -----------------------------------------------------------------------
    cx_mid = 885.0
    if mid_prog > 0.01:
        # Precursor pills on left side of bridge with clean outgoing curved streams
        stream_pts = [
            (754.0, 422.0, 822.0, 422.0, 895.0, 422.0, 945.0, 520.0, 1014.0, 524.0, CORAL_LIGHT, "-COOH"),
            (754.0, 540.0, 822.0, 540.0, 895.0, 540.0, 945.0, 540.0, 1014.0, 540.0, CYAN_LIGHT,  "-OH"),
            (754.0, 658.0, 822.0, 658.0, 895.0, 658.0, 945.0, 560.0, 1014.0, 556.0, VIOLET_LIGHT, "ZnCl₂"),
        ]
        for idx, (in_x, in_y, pill_x, pill_y, x1, y1, x2, y2, x3, y3, col, lbl) in enumerate(stream_pts):
            # Input feeder from left border into pill center (drawn beneath opaque pill)
            def in_path(c: cairo.Context, p=(in_x, in_y, pill_x, pill_y)) -> None:
                c.move_to(p[0], p[1])
                c.line_to(p[2], p[3])
            draw_glow_stroke(ctx, in_path, col, width=1.8, alpha=0.45 * mid_prog, glow_scale=2.4)

            # Outgoing curved convergence stream from pill center to right glass panel
            def stream_path(c: cairo.Context, p=(pill_x, pill_y, x1, y1, x2, y2, x3, y3)) -> None:
                c.move_to(p[0], p[1])
                c.curve_to(p[2], p[3], p[4], p[5], p[6], p[7])
            draw_glow_stroke(ctx, stream_path, col, width=2.2, alpha=0.72 * mid_prog, glow_scale=3.0)
            u = (t * 0.68 + idx * 0.28) % 1.0
            px, py = cubic_bezier((pill_x, pill_y), (x1, y1), (x2, y2), (x3, y3), u)
            draw_glow_particle(ctx, px, py, 4.4, col, alpha=0.95 * mid_prog, halo_mult=4.2)

            draw_pill_badge(
                ctx, lbl, pill_x, pill_y, 16.0, col,
                (10 / 255.0, 16 / 255.0, 30 / 255.0, 1.0),
                (col[0], col[1], col[2], 0.68),
                weight="bold", pad_x=13, pad_y=5, alpha=mid_prog, anchor="cc",
            )

        draw_arrow_head(ctx, 1016.0, 540.0, 0.0, 13.0, FLUO_CYAN_GREEN, alpha=0.95 * mid_prog)

        # Central 1:1:1 badge above convergence point
        draw_pill_badge(
            ctx, "1 : 1 : 1 摩尔共熔", cx_mid, 304.0, 16.5, EMERALD_PALE,
            (12 / 255.0, 32 / 255.0, 42 / 255.0, 0.94),
            (FLUO_CYAN_GREEN[0], FLUO_CYAN_GREEN[1], FLUO_CYAN_GREEN[2], 0.62),
            weight="bold", pad_x=15, pad_y=7, alpha=mid_prog, anchor="cc",
            dot_rgb=FLUO_CYAN_GREEN,
        )
        draw_text(
            ctx, "熔融淬冷破局", cx_mid, 756.0, 17.5, TEAL_LIGHT, alpha=0.92 * mid_prog, weight="bold", anchor="cc"
        )

    # -----------------------------------------------------------------------
    # RIGHT PANEL: 1:1:1 Hybrid Metal Halide Glass Solution
    # -----------------------------------------------------------------------
    rx, ry, rw, rh = 1018.0, 128.0 + (1.0 - right_prog) * 16.0, 830.0, 882.0
    if right_prog > 0.01:
        ctx.save()
        if right_prog < 0.995:
            ctx.push_group()

        draw_glass_card(
            ctx, rx, ry, rw, rh, r=22.0, bg_alpha=0.90,
            border_rgb=FLUO_CYAN_GREEN, border_alpha=0.50, border_width=1.8,
            top_accent_rgb=FLUO_CYAN_GREEN,
            fill_top_rgb=(14 / 255.0, 30 / 255.0, 44 / 255.0),
            fill_bot_rgb=(9 / 255.0, 16 / 255.0, 28 / 255.0),
        )
        draw_pill_badge(
            ctx, "破局方案 · Hybrid Metal Halide Glass", rx + 32.0, ry + 26.0, 15.5,
            EMERALD_PALE, (EMERALD[0], EMERALD[1], EMERALD[2], 0.20),
            (FLUO_CYAN_GREEN[0], FLUO_CYAN_GREEN[1], FLUO_CYAN_GREEN[2], 0.55),
            weight="bold", pad_x=13, pad_y=5, anchor="tl",
        )
        draw_text(
            ctx,
            "有机-无机金属卤化物闪烁体玻璃",
            rx + 32.0,
            ry + 70.0,
            30.0,
            WHITE,
            weight="bold",
            anchor="tl",
        )
        # Stoichiometry pill strip
        draw_pill_badge(
            ctx,
            "-COOH  +  -OH  +  ZnCl₂  （1 : 1 : 1 精准摩尔比）",
            rx + 32.0,
            ry + 118.0,
            17.5,
            FLUO_CYAN_GREEN,
            (0.0, 245 / 255.0, 212 / 255.0, 0.10),
            (0.0, 245 / 255.0, 212 / 255.0, 0.42),
            weight="bold",
            pad_x=16,
            pad_y=6,
            anchor="tl",
        )

        # Animated Melt-Quench -> Transparent 2.5D Glass Slab
        _draw_s03_hybrid_glass(ctx, rx + rw * 0.5, ry + 296.0, t, melt_to_glass, alpha=1.0)

        # Three key breakthrough advantages
        adv_items = [
            ("低温熔融淬冷 (Melt-Quench)", "温和温度共熔并快速冷却直接成玻，工艺简洁低耗", FLUO_CYAN_GREEN, 0.85),
            ("大面积任意成型 (Large-Area Shapeable)", "无晶界束缚，可浇铸/压制大尺寸平板与异形光学件", CYAN_LIGHT, 1.15),
            ("高透明性与高环境稳定性", "致密三维氢键网络抑制析晶与潮解，光学透过率优异", RTP_EMERALD, 1.45),
        ]
        for idx, (ad_title, ad_sub, col, delay) in enumerate(adv_items):
            ip = ease_out_cubic(clamp((t - delay) / 0.50))
            if ip <= 0.01:
                continue
            iy = ry + 478.0 + idx * 128.0 + (1.0 - ip) * 14.0
            ix, iw, ih = rx + 32.0, rw - 64.0, 112.0
            draw_glass_card(
                ctx, ix, iy, iw, ih, r=15.0, bg_alpha=0.68 * ip,
                border_rgb=col, border_alpha=0.40 * ip, border_width=1.3,
            )
            draw_pill_badge(
                ctx, "✓ 突破", ix + 18.0, iy + 18.0, 14.5, lerp_rgb(col, WHITE, 0.35),
                (col[0], col[1], col[2], 0.18), (col[0], col[1], col[2], 0.52),
                weight="bold", pad_x=10, pad_y=3, alpha=ip, anchor="tl",
            )
            draw_text(ctx, ad_title, ix + 106.0, iy + 17.0, 22.0, WHITE, alpha=ip, weight="bold", anchor="tl")
            draw_text(ctx, ad_sub, ix + 20.0, iy + 62.0, 17.5, SLATE_200, alpha=ip, weight="regular", anchor="tl")

        if right_prog < 0.995:
            ctx.pop_group_to_source()
            ctx.paint_with_alpha(right_prog)
        ctx.restore()

    surf.flush()
    return bytes(surf.get_data())


# ---------------------------------------------------------------------------
# S06: Steady-State PL Spectrum under 365nm UV (4.0s = 96 frames)
# ---------------------------------------------------------------------------
def _pl_intensity(wl_nm: float) -> float:
    """Realistic cyan-green PL band peaking ~502 nm with smooth apex and red vibronic shoulder."""
    main_band = 0.84 * math.exp(-0.5 * ((wl_nm - 500.0) / 26.0) ** 2)
    red_shoulder = 0.22 * math.exp(-0.5 * ((wl_nm - 548.0) / 42.0) ** 2)
    blue_tail = 0.05 * math.exp(-0.5 * ((wl_nm - 462.0) / 18.0) ** 2)
    val = (main_band + red_shoulder + blue_tail) / 0.962 * 0.95
    # Smooth baseline zeroing near edges
    edge = smoothstep(395.0, 425.0, wl_nm) * smoothstep(715.0, 675.0, wl_nm)
    return clamp(val * edge, 0.0, 0.98)


def render_s06_frame(frame_idx: int) -> bytes:
    _init_worker()
    t = frame_idx / FPS

    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, WIDTH, HEIGHT)
    ctx = cairo.Context(surf)

    hdr_prog = ease_out_cubic(clamp((t + 0.14) / 0.45))
    panel_prog = ease_out_cubic(clamp((t + 0.08) / 0.50))

    draw_scientific_bg(
        ctx,
        t,
        glows=[
            (580, 540, 560, FLUO_CYAN_GREEN, 0.16),
            (220, 420, 320, VIOLET, 0.12),
            (1520, 540, 520, TEAL, 0.11),
        ],
    )

    draw_scene_header(
        ctx,
        "03 · ",
        "365nm 紫外激发下的稳态荧光特征",
        "#00F5D4",
        FLUO_CYAN_GREEN,
        "365 nm UV-A 激发  ·  S₁ → S₀ 稳态发射",
        FLUO_CYAN_GREEN,
        hdr_prog,
    )

    # -----------------------------------------------------------------------
    # LEFT SPECTRUM CARD
    # -----------------------------------------------------------------------
    lx, ly, lw, lh = 72.0, 128.0 + (1.0 - panel_prog) * 14.0, 1144.0, 882.0
    draw_glass_card(
        ctx, lx, ly, lw, lh, r=22.0, bg_alpha=0.88 * panel_prog,
        border_rgb=FLUO_CYAN_GREEN, border_alpha=0.38 * panel_prog, top_accent_rgb=FLUO_CYAN_GREEN,
    )

    draw_glow_particle(ctx, lx + 36.0, ly + 40.0, 4.8, FLUO_CYAN_GREEN, alpha=0.95 * panel_prog, halo_mult=3.6)
    draw_text(ctx, "稳态光致发光发射光谱 (PL Emission Spectrum)", lx + 56.0, ly + 40.0, 24.0, WHITE, alpha=panel_prog, weight="bold", anchor="lc")
    draw_pill_badge(
        ctx, "365 nm UV-A 稳态激发", lx + lw - 32.0, ly + 40.0, 15.5, VIOLET_LIGHT,
        (VIOLET[0], VIOLET[1], VIOLET[2], 0.18), (VIOLET_LIGHT[0], VIOLET_LIGHT[1], VIOLET_LIGHT[2], 0.50),
        weight="bold", pad_x=14, pad_y=5, alpha=panel_prog, anchor="rc", dot_rgb=VIOLET_LIGHT,
    )

    # Plot coordinates
    px0, py0 = lx + 124.0, ly + 114.0
    pw, ph = 964.0, 628.0
    px1, py1 = px0 + pw, py0 + ph
    wl_min, wl_max = 380.0, 720.0

    def wl_to_x(wl: float) -> float:
        return px0 + ((wl - wl_min) / (wl_max - wl_min)) * pw

    def inten_to_y(val: float) -> float:
        return py1 - val * ph

    # Grid lines & ticks
    ctx.save()
    for inten in [0.2, 0.4, 0.6, 0.8, 1.0]:
        gy = inten_to_y(inten)
        ctx.set_source_rgba(SLATE_400[0], SLATE_400[1], SLATE_400[2], 0.14 * panel_prog)
        ctx.set_line_width(1.0)
        ctx.move_to(px0, gy)
        ctx.line_to(px1, gy)
        ctx.stroke()
        draw_text(ctx, f"{inten:.1f}", px0 - 14.0, gy, 15.0, SLATE_400, alpha=0.88 * panel_prog, weight="medium", anchor="rc")
    draw_text(ctx, "0.0", px0 - 14.0, py1, 15.0, SLATE_400, alpha=0.88 * panel_prog, weight="medium", anchor="rc")

    for wl in range(400, 721, 50):
        gx = wl_to_x(float(wl))
        ctx.set_source_rgba(SLATE_400[0], SLATE_400[1], SLATE_400[2], 0.13 * panel_prog)
        ctx.set_line_width(1.0)
        ctx.move_to(gx, py0)
        ctx.line_to(gx, py1)
        ctx.stroke()
        draw_text(ctx, str(wl), gx, py1 + 26.0, 15.5, SLATE_300, alpha=0.92 * panel_prog, weight="medium", anchor="cc")

    # Subtle spectrum color reference strip directly below X-axis
    strip_y, strip_h = py1 + 2.0, 8.0
    n_seg = 120
    for i in range(n_seg):
        u0, u1 = i / n_seg, (i + 1) / n_seg
        wl_c = lerp(wl_min, wl_max, (u0 + u1) * 0.5)
        rc, gc, bc = _wavelength_to_rgb(wl_c)
        ctx.set_source_rgba(rc, gc, bc, 0.52 * panel_prog)
        ctx.rectangle(lerp(px0, px1, u0), strip_y, (px1 - px0) / n_seg + 0.8, strip_h)
        ctx.fill()

    # Axes frame
    ctx.set_source_rgba(SLATE_300[0], SLATE_300[1], SLATE_300[2], 0.55 * panel_prog)
    ctx.set_line_width(1.8)
    ctx.move_to(px0, py0 - 10.0)
    ctx.line_to(px0, py1)
    ctx.line_to(px1 + 10.0, py1)
    ctx.stroke()
    ctx.restore()

    draw_text(ctx, "归一化发光强度 (a.u.)", px0 + 12.0, py0 - 16.0, 15.5, SLATE_300, alpha=0.92 * panel_prog, weight="semibold", anchor="lc")
    draw_text(ctx, "波长 Wavelength (nm)", px0 + pw * 0.5, py1 + 58.0, 17.5, SLATE_200, alpha=0.95 * panel_prog, weight="semibold", anchor="tc")

    # 365 nm UV excitation indicator band near left edge
    uv_band_x = px0 + 12.0
    uv_pulse = 0.72 + 0.28 * math.sin(t * 5.0)
    draw_glow_dashed_line(ctx, uv_band_x, py0 + 28.0, uv_band_x, py1, VIOLET_LIGHT, alpha=0.72 * uv_pulse * panel_prog, width=2.0, dash=(6, 5))
    draw_pill_badge(
        ctx, "365 nm 激发带", uv_band_x + 12.0, py0 + 46.0, 14.5, VIOLET_LIGHT,
        (VIOLET[0], VIOLET[1], VIOLET[2], 0.22), (VIOLET_LIGHT[0], VIOLET_LIGHT[1], VIOLET_LIGHT[2], 0.55),
        weight="bold", pad_x=10, pad_y=4, alpha=panel_prog, anchor="lc",
    )

    # Animated left-to-right growth of PL spectrum (peaks around t=1.45s, completes by t=2.70s)
    sweep_prog = ease_out_cubic(clamp((t - 0.22) / 2.48))
    wl_curr = lerp(wl_min, wl_max, sweep_prog)

    samples = 220
    curve_pts: List[Tuple[float, float]] = []
    for i in range(samples + 1):
        wl = lerp(wl_min, wl_curr, i / samples)
        curve_pts.append((wl_to_x(wl), inten_to_y(_pl_intensity(wl))))

    if len(curve_pts) >= 2 and sweep_prog > 0.01:
        # Glowing area fill under curve
        ctx.save()
        ctx.move_to(curve_pts[0][0], py1)
        for cx_pt, cy_pt in curve_pts:
            ctx.line_to(cx_pt, cy_pt)
        ctx.line_to(curve_pts[-1][0], py1)
        ctx.close_path()
        fill_pat = cairo.LinearGradient(0, py0 + 30.0, 0, py1)
        fill_pat.add_color_stop_rgba(0.0, FLUO_CYAN_GREEN[0], FLUO_CYAN_GREEN[1], FLUO_CYAN_GREEN[2], 0.44)
        fill_pat.add_color_stop_rgba(0.55, TEAL[0], TEAL[1], TEAL[2], 0.16)
        fill_pat.add_color_stop_rgba(1.0, FLUO_CYAN_GREEN[0], FLUO_CYAN_GREEN[1], FLUO_CYAN_GREEN[2], 0.01)
        ctx.set_source(fill_pat)
        ctx.fill()
        ctx.restore()

        # Glowing spectrum stroke
        def pl_path(c: cairo.Context) -> None:
            c.move_to(*curve_pts[0])
            for pt in curve_pts[1:]:
                c.line_to(*pt)

        draw_glow_stroke(ctx, pl_path, FLUO_CYAN_GREEN, width=3.6, alpha=0.98, glow_scale=3.8)

        # Moving tracer dot while curve grows
        if sweep_prog < 0.995:
            tip_x, tip_y = curve_pts[-1]
            draw_glow_particle(ctx, tip_x, tip_y, 6.0, FLUO_CYAN_GREEN, alpha=1.0, halo_mult=5.0)

    # Peak highlight once curve passes 502 nm (around wl_curr >= 502)
    peak_wl = 502.0
    peak_val = _pl_intensity(peak_wl)
    peak_x = wl_to_x(peak_wl)
    peak_y = inten_to_y(peak_val)
    peak_reveal = ease_out_cubic(clamp((wl_curr - 498.0) / 36.0))
    if peak_reveal > 0.01:
        draw_glow_dashed_line(ctx, peak_x, peak_y + 8.0, peak_x, py1, FLUO_CYAN_GREEN, alpha=0.65 * peak_reveal, width=1.8, dash=(5, 5))
        pulse = 0.78 + 0.22 * math.sin(t * 5.2)
        draw_glow_particle(ctx, peak_x, peak_y, 7.2, FLUO_CYAN_GREEN, alpha=peak_reveal * pulse, halo_mult=5.2)

        # Callout card anchored cleanly to the upper right of the peak
        tag_x = peak_x + 150.0
        tag_y = peak_y - 6.0
        ctx.save()
        ctx.set_source_rgba(FLUO_CYAN_GREEN[0], FLUO_CYAN_GREEN[1], FLUO_CYAN_GREEN[2], 0.75 * peak_reveal)
        ctx.set_line_width(1.6)
        ctx.move_to(peak_x + 10.0, peak_y)
        ctx.line_to(tag_x - 8.0, tag_y + 18.0)
        ctx.stroke()
        ctx.restore()

        draw_glass_card(
            ctx, tag_x - 8.0, tag_y - 18.0, 296.0, 74.0, r=14.0,
            bg_alpha=0.90 * peak_reveal, border_rgb=FLUO_CYAN_GREEN, border_alpha=0.58 * peak_reveal,
        )
        draw_text(ctx, "青绿色荧光峰值 · S₁ → S₀", tag_x + 12.0, tag_y - 4.0, 18.5, FLUO_CYAN_GREEN, alpha=peak_reveal, weight="bold", anchor="tl")
        draw_text(ctx, "主峰 ~502 nm · 强辐射复合发射", tag_x + 12.0, tag_y + 24.0, 15.5, SLATE_200, alpha=peak_reveal, weight="medium", anchor="tl")

    # -----------------------------------------------------------------------
    # RIGHT SIDE CALLOUT CARDS (3 stacked scientific cards)
    # -----------------------------------------------------------------------
    rx, rw = 1246.0, 602.0
    cards_spec = [
        (
            "EXCITATION · 光源激励",
            "365nm UV-A 稳态激发",
            "高纯石英准直紫外光持续泵浦，驱动基态电子高效跃迁至激发单重态 (S₀ → S₁)",
            VIOLET,
            VIOLET_LIGHT,
            0.12,
        ),
        (
            "STEADY EMISSION · 发光特征",
            "高量子产率 · 青绿色稳态荧光",
            "激发态激子通过 S₁ → S₀ 辐射通道快速复合，输出通透稳定的青绿色强荧光",
            FLUO_CYAN_GREEN,
            FLUO_CYAN_GREEN,
            0.65,
        ),
        (
            "RIGID MATRIX · 结构支撑",
            "刚性玻璃基质抑制非辐射损耗",
            "致密三维氢键玻璃网络有效锁定分子构象，大幅削减振动热耗散并避免自吸收淬灭",
            TEAL,
            TEAL_LIGHT,
            1.20,
        ),
    ]

    for idx, (pill, heading, body, b_col, t_col, delay) in enumerate(cards_spec):
        cp = ease_out_cubic(clamp((t - delay) / 0.55))
        if cp <= 0.01:
            continue
        cy_top = 128.0 + idx * 304.0 + (1.0 - cp) * 18.0
        ch = 274.0
        ctx.save()
        if cp < 0.995:
            ctx.push_group()

        draw_glass_card(
            ctx, rx, cy_top, rw, ch, r=20.0, bg_alpha=0.88,
            border_rgb=b_col, border_alpha=0.38, top_accent_rgb=b_col,
        )
        draw_pill_badge(
            ctx, pill, rx + 28.0, cy_top + 26.0, 15.0, lerp_rgb(t_col, WHITE, 0.35),
            (b_col[0], b_col[1], b_col[2], 0.16), (b_col[0], b_col[1], b_col[2], 0.45),
            weight="bold", pad_x=13, pad_y=5, anchor="tl",
        )
        draw_text(ctx, heading, rx + 28.0, cy_top + 74.0, 27.5, WHITE, weight="bold", anchor="tl")
        draw_text(
            ctx, body, rx + 28.0, cy_top + 124.0, 18.5, SLATE_300,
            weight="regular", anchor="tl", max_width=rw - 56.0, line_spacing=1.35,
        )

        # Mini animated indicator at bottom of each callout card
        bar_y = cy_top + ch - 36.0
        if idx == 0:
            draw_wave_packet(ctx, rx + 28.0, rx + 260.0, bar_y, 18.0, 7.0, t * 10.0, VIOLET_LIGHT, alpha=0.85, line_width=2.2)
            draw_arrow_head(ctx, rx + 268.0, bar_y, 0.0, 9.0, VIOLET_LIGHT, alpha=0.90)
            draw_text(ctx, "持续泵浦激发中", rx + 288.0, bar_y, 15.5, VIOLET_LIGHT, weight="semibold", anchor="lc")
        elif idx == 1:
            # Animated glowing quantum yield meter
            bar_w = 340.0
            rounded_rect(ctx, rx + 28.0, bar_y - 6.0, bar_w, 12.0, 6.0)
            ctx.set_source_rgba(SLATE_500[0], SLATE_500[1], SLATE_500[2], 0.25)
            ctx.fill()
            fill_w = bar_w * clamp(0.86 * sweep_prog + 0.14)
            rounded_rect(ctx, rx + 28.0, bar_y - 6.0, fill_w, 12.0, 6.0)
            ctx.set_source_rgba(FLUO_CYAN_GREEN[0], FLUO_CYAN_GREEN[1], FLUO_CYAN_GREEN[2], 0.90)
            ctx.fill()
            draw_glow_particle(ctx, rx + 28.0 + fill_w, bar_y, 4.5, FLUO_CYAN_GREEN, alpha=0.95, halo_mult=3.8)
            draw_text(ctx, "辐射复合效率占主导", rx + 384.0, bar_y, 15.5, FLUO_CYAN_GREEN, weight="semibold", anchor="lc")
        else:
            draw_glow_dashed_line(ctx, rx + 28.0, bar_y, rx + 190.0, bar_y, TEAL_LIGHT, alpha=0.85, width=2.2, dash=(6, 5), dash_offset=-t * 10.0)
            draw_glow_particle(ctx, rx + 28.0, bar_y, 4.2, TEAL_LIGHT, alpha=0.95, halo_mult=3.5)
            draw_glow_particle(ctx, rx + 190.0, bar_y, 4.2, FLUO_CYAN_GREEN, alpha=0.95, halo_mult=3.5)
            draw_text(ctx, "构象锁定 · 抑制非辐射热耗散", rx + 210.0, bar_y, 15.5, TEAL_LIGHT, weight="semibold", anchor="lc")

        if cp < 0.995:
            ctx.pop_group_to_source()
            ctx.paint_with_alpha(cp)
        ctx.restore()

    surf.flush()
    return bytes(surf.get_data())


# ---------------------------------------------------------------------------
# S08: UV OFF -> Semi-Log Bi-Exponential RTP Decay Curve (4.0s = 96 frames)
# ---------------------------------------------------------------------------
def _rtp_decay_intensity(tau_s: float) -> float:
    """Bi-exponential semi-log decay: prompt FL drop at t=0 followed by long RTP tail."""
    if tau_s <= 0.0:
        return 1.0
    # Fast fluorescence component (tau1 = 0.018 s visual equivalent of ns drop)
    # Slow emerald RTP component (tau2 = 0.62 s -> drops ~2.1 decades across 3.0s)
    i_fl = 0.915 * math.exp(-tau_s / 0.016)
    i_rtp = 0.085 * math.exp(-tau_s / 0.62)
    return clamp(i_fl + i_rtp, 1e-4, 1.0)


def render_s08_frame(frame_idx: int) -> bytes:
    _init_worker()
    t = frame_idx / FPS

    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, WIDTH, HEIGHT)
    ctx = cairo.Context(surf)

    hdr_prog = ease_out_cubic(clamp((t + 0.14) / 0.45))
    panel_prog = ease_out_cubic(clamp((t + 0.08) / 0.50))

    # UV OFF snaps at t = 0.55s; fast drop 0.60..1.05s; RTP tail 1.05..3.60s
    uv_off_done = smoothstep(0.50, 0.72, t)
    glow_col = lerp_rgb(FLUO_CYAN_GREEN, RTP_EMERALD, uv_off_done)

    draw_scientific_bg(
        ctx,
        t,
        glows=[
            (640, 540, 580, glow_col, 0.15),
            (1560, 320, 380, RTP_EMERALD, 0.14 * (0.4 + 0.6 * uv_off_done)),
        ],
    )

    draw_scene_header(
        ctx,
        "04 · ",
        "关掉紫外光：室温磷光（RTP）长余晖衰减",
        "#00E676",
        RTP_EMERALD,
        "半对数双指数衰减  ·  T₁ → S₀ 长寿命余晖",
        RTP_EMERALD,
        hdr_prog,
    )

    # -----------------------------------------------------------------------
    # LEFT SEMI-LOG DECAY PLOT CARD
    # -----------------------------------------------------------------------
    lx, ly, lw, lh = 72.0, 128.0 + (1.0 - panel_prog) * 14.0, 1200.0, 882.0
    draw_glass_card(
        ctx, lx, ly, lw, lh, r=22.0, bg_alpha=0.88 * panel_prog,
        border_rgb=RTP_EMERALD, border_alpha=0.38 * panel_prog, top_accent_rgb=RTP_EMERALD,
    )

    draw_glow_particle(ctx, lx + 36.0, ly + 40.0, 4.8, RTP_EMERALD, alpha=0.95 * panel_prog, halo_mult=3.6)
    draw_text(ctx, "半对数余晖衰减曲线 I(t) (Semi-Log RTP Decay)", lx + 56.0, ly + 40.0, 24.0, WHITE, alpha=panel_prog, weight="bold", anchor="lc")
    draw_pill_badge(
        ctx, "I(t) = A₁ exp(−t/τ₁) + A₂ exp(−t/τ₂)", lx + lw - 30.0, ly + 40.0, 15.0, EMERALD_PALE,
        (EMERALD[0], EMERALD[1], EMERALD[2], 0.16), (RTP_EMERALD[0], RTP_EMERALD[1], RTP_EMERALD[2], 0.45),
        weight="semibold", pad_x=13, pad_y=5, alpha=panel_prog, anchor="rc",
    )

    px0, py0 = lx + 132.0, ly + 114.0
    pw, ph = 1018.0, 628.0
    px1, py1 = px0 + pw, py0 + ph
    t_axis_min, t_axis_max = -0.40, 3.00  # seconds

    def tax_to_x(tau: float) -> float:
        return px0 + ((tau - t_axis_min) / (t_axis_max - t_axis_min)) * pw

    def val_to_y(val: float) -> float:
        # Log10 range: 10^-4 (bottom) to 10^0 (top)
        logv = clamp(math.log10(max(val, 1e-4)), -4.0, 0.0)
        u = (logv - (-4.0)) / 4.0
        return py1 - u * ph

    uv_off_x = tax_to_x(0.0)

    # Shaded UV ON pre-trigger zone (-0.4s .. 0.0s)
    ctx.save()
    uv_zone_alpha = lerp(0.16, 0.06, uv_off_done) * panel_prog
    ctx.set_source_rgba(VIOLET[0], VIOLET[1], VIOLET[2], uv_zone_alpha)
    ctx.rectangle(px0, py0, uv_off_x - px0, ph)
    ctx.fill()
    ctx.restore()

    # Semi-log Y grid & labels
    y_ticks = [(1.0, "10⁰"), (0.1, "10⁻¹"), (0.01, "10⁻²"), (0.001, "10⁻³"), (0.0001, "10⁻⁴")]
    ctx.save()
    for decade_val, lbl in y_ticks:
        gy = val_to_y(decade_val)
        ctx.set_source_rgba(SLATE_400[0], SLATE_400[1], SLATE_400[2], 0.18 * panel_prog)
        ctx.set_line_width(1.1)
        ctx.move_to(px0, gy)
        ctx.line_to(px1, gy)
        ctx.stroke()
        draw_text(ctx, lbl, px0 - 16.0, gy, 16.5, SLATE_300, alpha=0.92 * panel_prog, weight="semibold", anchor="rc")
        # Minor log sub-ticks (2, 5)
        if decade_val > 0.0001:
            for mult in (0.5, 0.2):
                mgy = val_to_y(decade_val * mult)
                ctx.set_source_rgba(SLATE_400[0], SLATE_400[1], SLATE_400[2], 0.06 * panel_prog)
                ctx.set_line_width(0.8)
                ctx.move_to(px0, mgy)
                ctx.line_to(px1, mgy)
                ctx.stroke()

    # X grid & labels
    for tx_val in [0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0]:
        gx = tax_to_x(tx_val)
        ctx.set_source_rgba(SLATE_400[0], SLATE_400[1], SLATE_400[2], 0.13 * panel_prog)
        ctx.set_line_width(1.0)
        ctx.move_to(gx, py0)
        ctx.line_to(gx, py1)
        ctx.stroke()
        lbl = "0 s" if abs(tx_val) < 1e-6 else f"{tx_val:.1f} s"
        draw_text(ctx, lbl, gx, py1 + 24.0, 15.5, SLATE_300, alpha=0.92 * panel_prog, weight="medium", anchor="cc")

    # Axes lines
    ctx.set_source_rgba(SLATE_300[0], SLATE_300[1], SLATE_300[2], 0.55 * panel_prog)
    ctx.set_line_width(1.8)
    ctx.move_to(px0, py0 - 10.0)
    ctx.line_to(px0, py1)
    ctx.line_to(px1 + 10.0, py1)
    ctx.stroke()
    ctx.restore()

    draw_text(ctx, "归一化光强 I(t)（对数坐标）", px0 + 12.0, py0 - 16.0, 15.5, SLATE_300, alpha=0.92 * panel_prog, weight="semibold", anchor="lc")
    draw_text(ctx, "关灯后衰减时间 Afterglow Time (s)", px0 + pw * 0.5, py1 + 56.0, 17.5, SLATE_200, alpha=0.95 * panel_prog, weight="semibold", anchor="tc")

    # Compute current simulated decay time tau_curr across animation phases
    # 0.05..0.55s -> -0.40 .. 0.00s (UV ON steady state)
    # 0.55..1.05s -> 0.00 .. 0.12s (rapid FL quench drop!)
    # 1.05..3.55s -> 0.12 .. 3.00s (long emerald RTP tail!)
    if t < 0.55:
        tau_curr = lerp(-0.40, 0.0, clamp((t - 0.05) / 0.50))
    elif t < 1.05:
        tau_curr = lerp(0.0, 0.12, ease_in_out_cubic(clamp((t - 0.55) / 0.50)))
    else:
        tau_curr = lerp(0.12, 3.00, ease_out_cubic(clamp((t - 1.05) / 2.50)))

    # UV OFF vertical marker
    uv_marker_prog = ease_out_cubic(clamp((t - 0.42) / 0.30))
    if uv_marker_prog > 0.01:
        draw_glow_dashed_line(
            ctx, uv_off_x, py0 + 8.0, uv_off_x, py1, VIOLET_LIGHT,
            alpha=0.82 * uv_marker_prog, width=2.2, dash=(7, 5),
        )
        draw_pill_badge(
            ctx, "UV OFF (t = 0)", uv_off_x + 12.0, py0 + 28.0, 15.0, VIOLET_LIGHT,
            (VIOLET[0], VIOLET[1], VIOLET[2], 0.24), (VIOLET_LIGHT[0], VIOLET_LIGHT[1], VIOLET_LIGHT[2], 0.60),
            weight="bold", pad_x=11, pad_y=4, alpha=uv_marker_prog, anchor="lc",
        )

    # Build curve segments: UV ON plateau, Fast FL quench (0..0.08s), Long RTP tail (0.08..3.0s)
    def sample_segment(t0: float, t1: float, n: int) -> List[Tuple[float, float]]:
        return [(tax_to_x(lerp(t0, t1, i / n)), val_to_y(_rtp_decay_intensity(lerp(t0, t1, i / n)))) for i in range(n + 1)]

    # 1) Plateau (-0.40 .. min(0.0, tau_curr))
    if tau_curr > -0.39:
        t_end_p = min(0.0, tau_curr)
        pts_p = sample_segment(-0.40, t_end_p, 24)
        def p_path(c: cairo.Context) -> None:
            c.move_to(*pts_p[0])
            for pt in pts_p[1:]:
                c.line_to(*pt)
        draw_glow_stroke(ctx, p_path, FLUO_CYAN_GREEN, width=3.4, alpha=0.92)
        draw_text(ctx, "UV ON", (px0 + uv_off_x) * 0.5, py0 + 38.0, 14.5, FLUO_CYAN_GREEN, alpha=0.90 * panel_prog, weight="bold", anchor="cc")

    # 2) Fast fluorescence quench (0.0 .. min(0.085, tau_curr))
    if tau_curr > 0.002:
        t_end_f = min(0.085, tau_curr)
        pts_f = sample_segment(0.0, t_end_f, 40)
        def f_path(c: cairo.Context) -> None:
            c.move_to(*pts_f[0])
            for pt in pts_f[1:]:
                c.line_to(*pt)
        draw_glow_stroke(ctx, f_path, CYAN_LIGHT, width=3.4, alpha=0.95)

        quench_lbl_a = ease_out_cubic(clamp((tau_curr - 0.04) / 0.14))
        if quench_lbl_a > 0.01:
            qx, qy = tax_to_x(0.06), val_to_y(0.22)
            draw_text(ctx, "瞬时荧光淬灭", qx + 28.0, qy - 10.0, 17.5, CYAN_LIGHT, alpha=quench_lbl_a, weight="bold", anchor="lc")
            draw_text(ctx, "S₁ → S₀ (ns 级迅速衰减)", qx + 28.0, qy + 16.0, 15.0, SLATE_300, alpha=quench_lbl_a, weight="medium", anchor="lc")

    # 3) Long-lived Emerald RTP tail (0.085 .. tau_curr)
    if tau_curr > 0.086:
        pts_r = sample_segment(0.085, tau_curr, 150)

        # Glowing emerald area fill under RTP tail
        ctx.save()
        ctx.move_to(pts_r[0][0], py1)
        for rx_pt, ry_pt in pts_r:
            ctx.line_to(rx_pt, ry_pt)
        ctx.line_to(pts_r[-1][0], py1)
        ctx.close_path()
        r_pat = cairo.LinearGradient(0, val_to_y(0.1), 0, py1)
        r_pat.add_color_stop_rgba(0.0, RTP_EMERALD[0], RTP_EMERALD[1], RTP_EMERALD[2], 0.38)
        r_pat.add_color_stop_rgba(1.0, RTP_EMERALD[0], RTP_EMERALD[1], RTP_EMERALD[2], 0.02)
        ctx.set_source(r_pat)
        ctx.fill()
        ctx.restore()

        def r_path(c: cairo.Context) -> None:
            c.move_to(*pts_r[0])
            for pt in pts_r[1:]:
                c.line_to(*pt)
        draw_glow_stroke(ctx, r_path, RTP_EMERALD, width=3.8, alpha=0.98, glow_scale=3.8)

        # Callout along emerald tail with clean leader line above curve
        rtp_lbl_a = ease_out_cubic(clamp((tau_curr - 0.55) / 0.55))
        if rtp_lbl_a > 0.01:
            anchor_x = tax_to_x(1.35)
            anchor_y = val_to_y(_rtp_decay_intensity(1.35))
            rx_tag, ry_tag = anchor_x + 12.0, anchor_y - 122.0
            ctx.save()
            ctx.set_source_rgba(RTP_EMERALD[0], RTP_EMERALD[1], RTP_EMERALD[2], 0.72 * rtp_lbl_a)
            ctx.set_line_width(1.6)
            ctx.move_to(anchor_x, anchor_y)
            ctx.line_to(rx_tag + 24.0, ry_tag + 74.0)
            ctx.stroke()
            ctx.restore()
            draw_glass_card(
                ctx, rx_tag, ry_tag, 336.0, 74.0, r=14.0,
                bg_alpha=0.90 * rtp_lbl_a, border_rgb=RTP_EMERALD, border_alpha=0.58 * rtp_lbl_a,
            )
            draw_text(ctx, "室温磷光长余晖 (T₁ → S₀)", rx_tag + 18.0, ry_tag + 14.0, 18.5, RTP_EMERALD, alpha=rtp_lbl_a, weight="bold", anchor="tl")
            draw_text(ctx, "三重态辐射跃迁 · 持续数秒肉眼可见", rx_tag + 18.0, ry_tag + 42.0, 15.0, SLATE_200, alpha=rtp_lbl_a, weight="medium", anchor="tl")

    # Live glowing leading photon on curve
    tip_px = tax_to_x(tau_curr)
    tip_py = val_to_y(_rtp_decay_intensity(tau_curr))
    tip_col = FLUO_CYAN_GREEN if tau_curr <= 0.06 else RTP_EMERALD
    draw_glow_particle(ctx, tip_px, tip_py, 6.2, tip_col, alpha=0.98, halo_mult=5.0)

    # -----------------------------------------------------------------------
    # RIGHT COLUMN: Synchronized Glowing Afterglow Timer Badge & Stages
    # -----------------------------------------------------------------------
    rx, rw = 1304.0, 544.0
    timer_y, timer_h = 128.0 + (1.0 - panel_prog) * 14.0, 294.0

    draw_glass_card(
        ctx, rx, timer_y, rw, timer_h, r=22.0, bg_alpha=0.92 * panel_prog,
        border_rgb=glow_col, border_alpha=0.55 * panel_prog, border_width=1.8,
        top_accent_rgb=glow_col,
    )

    is_uv_off = tau_curr >= 0.0
    status_txt = "UV OFF · 暗场长余晖监测" if is_uv_off else "UV ON · 稳态紫外激发"
    status_col = RTP_EMERALD if is_uv_off else VIOLET_LIGHT
    draw_pill_badge(
        ctx, status_txt, rx + 28.0, timer_y + 28.0, 15.5, lerp_rgb(status_col, WHITE, 0.35),
        (status_col[0], status_col[1], status_col[2], 0.18),
        (status_col[0], status_col[1], status_col[2], 0.55),
        weight="bold", pad_x=14, pad_y=6, alpha=panel_prog, anchor="tl",
        dot_rgb=status_col,
    )

    display_s = max(0.0, tau_curr)
    draw_radial_glow(ctx, rx + 185.0, timer_y + 158.0, 130.0, RTP_EMERALD if is_uv_off else FLUO_CYAN_GREEN, 0.24 * panel_prog)
    draw_text(
        ctx,
        f"{display_s:04.2f} s",
        rx + 32.0,
        timer_y + 148.0,
        74.0,
        RTP_EMERALD if is_uv_off else FLUO_CYAN_GREEN,
        alpha=panel_prog,
        weight="bold",
        anchor="lc",
    )
    draw_text(
        ctx,
        "关灯后余晖持续计时 (Afterglow Timer)",
        rx + 32.0,
        timer_y + 216.0,
        17.0,
        SLATE_300,
        alpha=0.92 * panel_prog,
        weight="medium",
        anchor="tl",
    )

    # Mini glowing glass block indicator showing real-time emerald afterglow brightness
    orb_cx, orb_cy = rx + rw - 94.0, timer_y + 154.0
    rel_glow = 0.45 + 0.55 * math.exp(-display_s / 2.2)
    draw_radial_glow(ctx, orb_cx, orb_cy, 72.0, glow_col, 0.42 * rel_glow * panel_prog)
    draw_25d_block(
        ctx, orb_cx - 38.0, orb_cy - 34.0, 68.0, 62.0, 12.0, -9.0,
        front_top_rgba=(glow_col[0], glow_col[1], glow_col[2], 0.34 * rel_glow * panel_prog),
        front_bot_rgba=(glow_col[0], glow_col[1], glow_col[2], 0.16 * rel_glow * panel_prog),
        edge_rgb=lerp_rgb(glow_col, WHITE, 0.35),
        edge_alpha=0.88 * panel_prog,
    )

    # Two explanatory mechanism cards below timer
    stage_cards = [
        (
            "STAGE 1 · 关灯瞬态过程",
            "单重态荧光迅速淬灭",
            "紫外光源关闭后，短寿命荧光 (S₁ → S₀) 在纳秒级迅速衰落，不再主导发光信号。",
            CYAN,
            0.65,
        ),
        (
            "STAGE 2 · 室温长余晖",
            "三重态室温磷光持续释放",
            "刚性氢键玻璃微环境有效稳定三重态激子 (T₁)，使 T₁ → S₀ 辐射缓慢释放出持久翠绿余晖。",
            RTP_EMERALD,
            1.15,
        ),
    ]
    for idx, (pill, title, desc, col, delay) in enumerate(stage_cards):
        cp = ease_out_cubic(clamp((t - delay) / 0.50))
        if cp <= 0.01:
            continue
        cy_top = 452.0 + idx * 288.0 + (1.0 - cp) * 16.0
        ch = 266.0
        draw_glass_card(
            ctx, rx, cy_top, rw, ch, r=20.0, bg_alpha=0.88 * cp,
            border_rgb=col, border_alpha=0.40 * cp, top_accent_rgb=col,
        )
        draw_pill_badge(
            ctx, pill, rx + 28.0, cy_top + 26.0, 15.0, lerp_rgb(col, WHITE, 0.38),
            (col[0], col[1], col[2], 0.16), (col[0], col[1], col[2], 0.45),
            weight="bold", pad_x=13, pad_y=5, alpha=cp, anchor="tl",
        )
        draw_text(ctx, title, rx + 28.0, cy_top + 74.0, 26.5, WHITE, alpha=cp, weight="bold", anchor="tl")
        draw_text(
            ctx, desc, rx + 28.0, cy_top + 124.0, 18.0, SLATE_300,
            alpha=cp, weight="regular", anchor="tl", max_width=rw - 56.0, line_spacing=1.38,
        )

    surf.flush()
    return bytes(surf.get_data())


# ---------------------------------------------------------------------------
# S10: Dynamic Jablonski Diagram + 3D H-Bond Rigidity Locking (6.5s = 156f)
# ---------------------------------------------------------------------------
def _draw_tetrahedral_zncl4(
    ctx: cairo.Context,
    cx: float,
    cy: float,
    vib_x: float,
    vib_y: float,
    thermal_a: float,
    alpha: float,
) -> None:
    x, y = cx + vib_x, cy + vib_y
    if thermal_a > 0.02:
        for r_ring in (50.0, 68.0):
            ctx.save()
            ctx.new_path()
            ctx.set_source_rgba(RED_INTERCEPT[0], RED_INTERCEPT[1], RED_INTERCEPT[2], 0.36 * thermal_a * alpha)
            ctx.set_line_width(1.6)
            ctx.arc(x, y, r_ring, 0, 2 * math.pi)
            ctx.stroke()
            ctx.restore()

    draw_radial_glow(ctx, x, y, 72.0, VIOLET, 0.20 * alpha)
    # 4 Cl- ligand vertices projected in 2.5D tetrahedral geometry
    ligands = [(-38.0, -30.0), (40.0, -22.0), (-30.0, 34.0), (35.0, 32.0)]
    ctx.save()
    ctx.new_path()
    ctx.set_source_rgba(VIOLET_LIGHT[0], VIOLET_LIGHT[1], VIOLET_LIGHT[2], 0.55 * alpha)
    ctx.set_line_width(2.0)
    for lx, ly in ligands:
        ctx.move_to(x, y)
        ctx.line_to(x + lx, y + ly)
    ctx.stroke()
    ctx.restore()

    for lx, ly in ligands:
        draw_glow_particle(ctx, x + lx, y + ly, 5.2, TEAL_LIGHT, alpha=0.90 * alpha, halo_mult=2.8)

    # Central Zn core (generous radius so [ZnCl4]2- sits comfortably inside)
    ctx.save()
    ctx.new_path()
    ctx.set_source_rgba(22 / 255.0, 28 / 255.0, 56 / 255.0, 0.96 * alpha)
    ctx.arc(x, y, 29.0, 0, 2 * math.pi)
    ctx.fill_preserve()
    ctx.set_source_rgba(VIOLET_LIGHT[0], VIOLET_LIGHT[1], VIOLET_LIGHT[2], 0.85 * alpha)
    ctx.set_line_width(2.0)
    ctx.stroke()
    ctx.restore()
    draw_text(ctx, "[ZnCl₄]²⁻", x, y, 13.5, WHITE, alpha=alpha, weight="bold", anchor="cc")


def _draw_organic_motif(
    ctx: cairo.Context,
    cx: float,
    cy: float,
    label: str,
    rgb: Tuple[float, float, float],
    vib_x: float,
    vib_y: float,
    thermal_a: float,
    alpha: float,
) -> None:
    x, y = cx + vib_x, cy + vib_y
    if thermal_a > 0.02:
        for r_ring in (38.0, 52.0):
            ctx.save()
            ctx.new_path()
            ctx.set_source_rgba(RED_INTERCEPT[0], RED_INTERCEPT[1], RED_INTERCEPT[2], 0.40 * thermal_a * alpha)
            ctx.set_line_width(1.6)
            ctx.arc(x, y, r_ring, 0, 2 * math.pi)
            ctx.stroke()
            ctx.restore()

    draw_radial_glow(ctx, x, y, 56.0, rgb, 0.20 * alpha)
    ctx.save()
    ctx.new_path()
    ctx.set_source_rgba(16 / 255.0, 26 / 255.0, 48 / 255.0, 0.96 * alpha)
    ctx.arc(x, y, 27.0, 0, 2 * math.pi)
    ctx.fill_preserve()
    ctx.set_source_rgba(rgb[0], rgb[1], rgb[2], 0.88 * alpha)
    ctx.set_line_width(2.2)
    ctx.stroke()
    ctx.restore()
    draw_text(ctx, label, x, y, 15.0, WHITE, alpha=alpha, weight="bold", anchor="cc")


def render_s10_frame(frame_idx: int) -> bytes:
    _init_worker()
    t = frame_idx / FPS  # 0.0 .. 6.5s (156 frames)

    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, WIDTH, HEIGHT)
    ctx = cairo.Context(surf)

    hdr_prog = ease_out_cubic(clamp((t + 0.14) / 0.45))
    panel_prog = ease_out_cubic(clamp((t + 0.08) / 0.50))

    # 4 Phase progress drivers
    # Phase 1 (0.0-1.5s): UV S0->S1 excitation + ISC to T1
    uv_prog = ease_out_cubic(clamp((t - 0.12) / 0.72))
    vr_prog = ease_out_cubic(clamp((t - 0.70) / 0.35))
    isc_prog = ease_out_cubic(clamp((t - 0.88) / 0.62))

    # Phase 2 (1.5-3.3s): Right half thermal vibration -> H-bond snap-in & lock
    hbond_snap = ease_out_cubic(clamp((t - 1.85) / 1.25))
    vib_damp = 1.0 - smoothstep(2.05, 3.25, t)
    thermal_alpha = 1.0 - smoothstep(2.00, 3.15, t)

    # Phase 3 (3.3-4.8s): k_nr intercepted by bold red X + callouts
    knr_show = ease_out_cubic(clamp((t - 2.40) / 0.70))
    x_slash1 = ease_out_cubic(clamp((t - 3.32) / 0.40))
    x_slash2 = ease_out_cubic(clamp((t - 3.60) / 0.40))
    suppress_badges = ease_out_cubic(clamp((t - 3.85) / 0.65))

    # Phase 4 (4.8-6.5s): Sustained cyan-green FL & emerald RTP photon emission
    emit_prog = ease_out_cubic(clamp((t - 4.78) / 0.75))

    draw_scientific_bg(
        ctx,
        t,
        glows=[
            (480, 520, 560, FLUO_CYAN_GREEN, 0.13),
            (1420, 480, 540, lerp_rgb(RED_INTERCEPT, TEAL_LIGHT, hbond_snap), 0.15),
        ],
    )

    draw_scene_header(
        ctx,
        "05 · ",
        "核心机理：玻璃内三维氢键网络锁振与抑制非辐射复合",
        "#5EEAD4",
        TEAL_LIGHT,
        "Jablonski 动力学 × 三维氢键刚性锁振",
        TEAL_LIGHT,
        hdr_prog,
    )

    # -----------------------------------------------------------------------
    # LEFT HALF: Dynamic Jablonski Energy Diagram
    # -----------------------------------------------------------------------
    lx, ly, lw, lh = 72.0, 128.0 + (1.0 - panel_prog) * 14.0, 868.0, 882.0
    draw_glass_card(
        ctx, lx, ly, lw, lh, r=22.0, bg_alpha=0.88 * panel_prog,
        border_rgb=CYAN, border_alpha=0.34 * panel_prog, top_accent_rgb=CYAN,
    )
    draw_glow_particle(ctx, lx + 36.0, ly + 38.0, 4.8, CYAN_LIGHT, alpha=0.95 * panel_prog, halo_mult=3.6)
    draw_text(ctx, "Jablonski 能级跃迁图：荧光与长余晖室温磷光", lx + 56.0, ly + 38.0, 23.0, WHITE, alpha=panel_prog, weight="bold", anchor="lc")

    # Energy axis (E ↑)
    ex_x, ex_bot, ex_top = lx + 56.0, ly + 748.0, ly + 132.0
    draw_glow_arrow(ctx, ex_x, ex_bot, ex_x, ex_top, SLATE_300, alpha=0.72 * panel_prog, width=2.0, head_size=10.0)
    draw_text(ctx, "能量 E", ex_x, ex_top - 22.0, 15.5, SLATE_300, alpha=0.90 * panel_prog, weight="semibold", anchor="cc")

    # Energy level bars
    y_s0 = ly + 728.0
    y_s1 = ly + 228.0
    y_t1 = ly + 386.0

    # S0 ground state + vibrational ladder
    def s0_bar(c: cairo.Context) -> None:
        c.move_to(lx + 108.0, y_s0)
        c.line_to(lx + 812.0, y_s0)
    draw_glow_stroke(ctx, s0_bar, SLATE_200, width=3.2, alpha=0.90 * panel_prog, glow_scale=2.4)
    for v in (1, 2):
        ctx.save()
        ctx.set_source_rgba(SLATE_400[0], SLATE_400[1], SLATE_400[2], 0.32 * panel_prog)
        ctx.set_line_width(1.2)
        ctx.move_to(lx + 108.0, y_s0 - v * 16.0)
        ctx.line_to(lx + 812.0, y_s0 - v * 16.0)
        ctx.stroke()
        ctx.restore()
    draw_text(ctx, "基态 S₀ (v = 0, 1, 2)", lx + 114.0, y_s0 + 18.0, 17.5, SLATE_200, alpha=0.95 * panel_prog, weight="bold", anchor="tl")

    # S1 excited singlet state
    def s1_bar(c: cairo.Context) -> None:
        c.move_to(lx + 145.0, y_s1)
        c.line_to(lx + 475.0, y_s1)
    draw_glow_stroke(ctx, s1_bar, FLUO_CYAN_GREEN, width=3.2, alpha=0.95 * panel_prog, glow_scale=2.8)
    for v in (1, 2):
        ctx.save()
        ctx.set_source_rgba(FLUO_CYAN_GREEN[0], FLUO_CYAN_GREEN[1], FLUO_CYAN_GREEN[2], 0.35 * panel_prog)
        ctx.set_line_width(1.2)
        ctx.move_to(lx + 145.0, y_s1 - v * 16.0)
        ctx.line_to(lx + 475.0, y_s1 - v * 16.0)
        ctx.stroke()
        ctx.restore()
    draw_text(ctx, "激发单重态 S₁", lx + 148.0, y_s1 - 58.0, 19.5, FLUO_CYAN_GREEN, alpha=panel_prog, weight="bold", anchor="tl")

    # T1 excited triplet state
    def t1_bar(c: cairo.Context) -> None:
        c.move_to(lx + 535.0, y_t1)
        c.line_to(lx + 812.0, y_t1)
    draw_glow_stroke(ctx, t1_bar, RTP_EMERALD, width=3.2, alpha=(0.55 + 0.45 * isc_prog) * panel_prog, glow_scale=2.8)
    for v in (1, 2):
        ctx.save()
        ctx.set_source_rgba(RTP_EMERALD[0], RTP_EMERALD[1], RTP_EMERALD[2], 0.30 * panel_prog)
        ctx.set_line_width(1.2)
        ctx.move_to(lx + 535.0, y_t1 - v * 15.0)
        ctx.line_to(lx + 812.0, y_t1 - v * 15.0)
        ctx.stroke()
        ctx.restore()
    draw_text(ctx, "激发三重态 T₁", lx + 538.0, y_t1 - 56.0, 19.5, RTP_EMERALD, alpha=panel_prog, weight="bold", anchor="tl")

    # PHASE 1: S0 -> S1 UV Excitation + VR + ISC (S1 -> T1)
    if uv_prog > 0.01:
        uv_x = lx + 190.0
        uv_y1 = lerp(y_s0 - 4.0, y_s1 - 30.0, uv_prog)
        draw_glow_arrow(ctx, uv_x, y_s0 - 4.0, uv_x, uv_y1, VIOLET_LIGHT, alpha=0.95, width=3.4, head_size=12.0)
        if uv_prog < 0.96:
            draw_glow_particle(ctx, uv_x, uv_y1, 5.5, MAGENTA_GLOW, alpha=0.95, halo_mult=4.4)
        draw_text(ctx, "365 nm UV", uv_x - 14.0, (y_s0 + y_s1) * 0.5 - 12.0, 16.0, VIOLET_LIGHT, alpha=uv_prog, weight="bold", anchor="rc")
        draw_text(ctx, "S₀ → S₁ 激发", uv_x - 14.0, (y_s0 + y_s1) * 0.5 + 14.0, 14.0, SLATE_300, alpha=uv_prog, weight="medium", anchor="rc")

    if vr_prog > 0.01:
        vr_x = lx + 222.0
        draw_glow_arrow(ctx, vr_x, y_s1 - 30.0, vr_x, lerp(y_s1 - 30.0, y_s1 - 2.0, vr_prog), CYAN_LIGHT, alpha=0.85 * vr_prog, width=2.0, head_size=8.0)
        draw_text(ctx, "VR", vr_x + 10.0, y_s1 - 18.0, 13.5, CYAN_LIGHT, alpha=vr_prog, weight="bold", anchor="lc")

    if isc_prog > 0.01:
        ix0, iy0 = lx + 464.0, y_s1 + 4.0
        ix1, iy1 = lx + 544.0, y_t1 - 4.0
        icx, icy = lerp(ix0, ix1, isc_prog), lerp(iy0, iy1, isc_prog)
        draw_glow_arrow(ctx, ix0, iy0, icx, icy, AMBER_SOFT, alpha=0.95, width=2.8, head_size=11.0, dash=(7, 5), dash_offset=-t * 14.0)
        if isc_prog < 0.96:
            draw_glow_particle(ctx, icx, icy, 5.0, AMBER, alpha=0.95, halo_mult=4.0)
        draw_text(ctx, "ISC 系间窜越", lx + 510.0, y_s1 + 44.0, 16.0, AMBER_SOFT, alpha=isc_prog, weight="bold", anchor="lc")
        draw_text(ctx, "Zn/Cl 重原子耦合", lx + 510.0, y_s1 + 66.0, 13.5, SLATE_400, alpha=isc_prog, weight="medium", anchor="lc")

    # PHASE 3: Jagged k_nr Non-radiative Decay Arrow + Animated Red Intercept "X"
    if knr_show > 0.01:
        kx = lx + 728.0
        ky_start, ky_end = y_t1 + 8.0, y_s0 - 8.0
        n_zig = 11
        zig_pts = []
        for i in range(n_zig + 1):
            u = i / n_zig
            zy = lerp(ky_start, ky_end, u)
            zx = kx + (0.0 if i in (0, n_zig) else (10.0 if i % 2 == 1 else -10.0))
            zig_pts.append((zx, zy))

        # Dim the lower half once red X intercepts
        cut_progress = clamp(max(x_slash1, x_slash2))
        ctx.save()
        ctx.set_line_cap(cairo.LINE_CAP_ROUND)
        ctx.set_line_join(cairo.LINE_JOIN_ROUND)
        # Upper segment above X
        ctx.set_source_rgba(SLATE_400[0], SLATE_400[1], SLATE_400[2], 0.85 * knr_show * (1.0 - 0.35 * cut_progress))
        ctx.set_line_width(2.6)
        ctx.move_to(*zig_pts[0])
        for zpt in zig_pts[1:5]:
            ctx.line_to(*zpt)
        ctx.stroke()
        # Lower segment severed & dimmed after X
        ctx.set_source_rgba(SLATE_400[0], SLATE_400[1], SLATE_400[2], 0.85 * knr_show * (1.0 - 0.74 * cut_progress))
        ctx.move_to(*zig_pts[4])
        for zpt in zig_pts[5:]:
            ctx.line_to(*zpt)
        ctx.stroke()
        ctx.restore()
        draw_arrow_head(ctx, kx, ky_end, math.pi / 2, 10.0, SLATE_400, alpha=0.80 * knr_show * (1.0 - 0.74 * cut_progress))

        draw_text(ctx, "k<sub><small>nr</small></sub>", kx + 18.0, ky_start + 26.0, 18.5, SLATE_300, alpha=knr_show * (1.0 - 0.25 * cut_progress), weight="bold", anchor="lc", markup=True)
        draw_text(ctx, "振动弛豫", kx + 18.0, ky_start + 50.0, 14.0, SLATE_400, alpha=knr_show * (1.0 - 0.30 * cut_progress), weight="medium", anchor="lc")

        # Bold animated red X intersecting the k_nr arrow cleanly above S0 vibrational levels
        x_cx, x_cy = kx, ky_start + 132.0
        if x_slash1 > 0.01:
            r_x = 26.0
            draw_radial_glow(ctx, x_cx, x_cy, 62.0, RED_INTERCEPT, 0.32 * x_slash1)
            def slash1(c: cairo.Context) -> None:
                c.move_to(x_cx - r_x, x_cy - r_x)
                c.line_to(lerp(x_cx - r_x, x_cx + r_x, x_slash1), lerp(x_cy - r_x, x_cy + r_x, x_slash1))
            draw_glow_stroke(ctx, slash1, RED_INTERCEPT, width=5.6, alpha=0.98, glow_scale=3.2)
        if x_slash2 > 0.01:
            r_x = 26.0
            def slash2(c: cairo.Context) -> None:
                c.move_to(x_cx + r_x, x_cy - r_x)
                c.line_to(lerp(x_cx + r_x, x_cx - r_x, x_slash2), lerp(x_cy - r_x, x_cy + r_x, x_slash2))
            draw_glow_stroke(ctx, slash2, RED_INTERCEPT, width=5.6, alpha=0.98, glow_scale=3.2)

        if suppress_badges > 0.01:
            draw_pill_badge(
                ctx, "非辐射复合 ↓ 抑制", x_cx + 6.0, x_cy + 56.0, 15.5, RED_LIGHT,
                (RED_INTERCEPT[0], RED_INTERCEPT[1], RED_INTERCEPT[2], 0.22),
                (RED_INTERCEPT[0], RED_INTERCEPT[1], RED_INTERCEPT[2], 0.65),
                weight="bold", pad_x=12, pad_y=5, alpha=suppress_badges, anchor="cc",
            )
            draw_pill_badge(
                ctx, "有效抑制析晶", x_cx + 6.0, x_cy + 100.0, 15.5, EMERALD_PALE,
                (EMERALD[0], EMERALD[1], EMERALD[2], 0.20),
                (RTP_EMERALD[0], RTP_EMERALD[1], RTP_EMERALD[2], 0.60),
                weight="bold", pad_x=12, pad_y=5, alpha=suppress_badges, anchor="cc",
            )

    # PHASE 4: Sustained Cyan-Green Fluorescence & Emerald RTP Radiative Emission!
    if emit_prog > 0.01:
        # S1 -> S0 Fluorescence
        fl_x = lx + 382.0
        fl_y_end = lerp(y_s1 + 4.0, y_s0 - 4.0, emit_prog)
        draw_glow_arrow(ctx, fl_x, y_s1 + 4.0, fl_x, fl_y_end, FLUO_CYAN_GREEN, alpha=0.98, width=3.8, head_size=13.0)
        # Streaming photon along S1 -> S0
        ph_u1 = ((t - 4.78) * 1.15) % 1.0
        draw_glow_particle(ctx, fl_x, lerp(y_s1 + 10.0, y_s0 - 10.0, ph_u1), 5.6, FLUO_CYAN_GREEN, alpha=0.96 * emit_prog, halo_mult=4.5)
        # Radiating horizontal photon packet
        draw_wave_packet(ctx, fl_x - 82.0, fl_x - 16.0, y_s1 + 185.0, 14.0, 7.0, t * 12.0, FLUO_CYAN_GREEN, alpha=0.88 * emit_prog, line_width=2.2)
        draw_text(ctx, "稳态荧光 (FL)", fl_x - 16.0, y_s1 + 132.0, 17.0, FLUO_CYAN_GREEN, alpha=emit_prog, weight="bold", anchor="rc")
        draw_text(ctx, "S₁ → S₀ 青绿光", fl_x - 16.0, y_s1 + 156.0, 14.5, SLATE_200, alpha=emit_prog, weight="medium", anchor="rc")

        # T1 -> S0 Room-Temperature Phosphorescence
        rtp_x = lx + 586.0
        rtp_y_end = lerp(y_t1 + 4.0, y_s0 - 4.0, emit_prog)
        draw_glow_arrow(ctx, rtp_x, y_t1 + 4.0, rtp_x, rtp_y_end, RTP_EMERALD, alpha=0.98, width=3.8, head_size=13.0)
        ph_u2 = ((t - 4.78) * 0.72 + 0.35) % 1.0
        draw_glow_particle(ctx, rtp_x, lerp(y_t1 + 10.0, y_s0 - 10.0, ph_u2), 5.6, RTP_EMERALD, alpha=0.96 * emit_prog, halo_mult=4.5)
        draw_wave_packet(ctx, rtp_x - 74.0, rtp_x - 16.0, y_t1 + 182.0, 14.0, 7.0, t * 9.0, RTP_EMERALD, alpha=0.88 * emit_prog, line_width=2.2)
        draw_text(ctx, "室温磷光 (RTP)", rtp_x - 16.0, y_t1 + 128.0, 17.0, RTP_EMERALD, alpha=emit_prog, weight="bold", anchor="rc")
        draw_text(ctx, "T₁ → S₀ 长余晖", rtp_x - 16.0, y_t1 + 152.0, 14.5, SLATE_200, alpha=emit_prog, weight="medium", anchor="rc")

    # Bottom takeaway strip in Left card
    bot_l_a = ease_out_cubic(clamp((t - 3.6) / 0.65))
    draw_glass_card(
        ctx, lx + 34.0, ly + 792.0, lw - 68.0, 60.0, r=14.0,
        bg_alpha=0.72 * max(0.35, bot_l_a) * panel_prog,
        border_rgb=TEAL_LIGHT, border_alpha=0.35 * panel_prog,
    )
    draw_text(
        ctx,
        "阻断 T₁ 非辐射耗散 (k<sub><small>nr</small></sub> ↓)，让高效荧光与长寿命室温磷光协同释放",
        lx + lw * 0.5,
        ly + 822.0,
        18.0,
        EMERALD_PALE if bot_l_a > 0.3 else SLATE_300,
        alpha=panel_prog,
        weight="semibold",
        anchor="cc",
        markup=True,
    )

    # -----------------------------------------------------------------------
    # RIGHT HALF: 3D H-Bond Network Rigidity Locking Mechanism
    # -----------------------------------------------------------------------
    rx, ry, rw, rh = 980.0, 128.0 + (1.0 - panel_prog) * 14.0, 868.0, 882.0
    draw_glass_card(
        ctx, rx, ry, rw, rh, r=22.0, bg_alpha=0.88 * panel_prog,
        border_rgb=lerp_rgb(RED_INTERCEPT, TEAL_LIGHT, hbond_snap),
        border_alpha=0.42 * panel_prog,
        top_accent_rgb=lerp_rgb(RED_INTERCEPT, TEAL_LIGHT, hbond_snap),
    )
    draw_glow_particle(ctx, rx + 36.0, ry + 38.0, 4.8, lerp_rgb(RED_LIGHT, TEAL_LIGHT, hbond_snap), alpha=0.95 * panel_prog, halo_mult=3.6)
    draw_text(ctx, "三维氢键网络构筑与锁振机理 (Molecular Locking)", rx + 56.0, ry + 38.0, 23.0, WHITE, alpha=panel_prog, weight="bold", anchor="lc")

    # Molecular network viewport
    vx, vy, vw, vh = rx + 28.0, ry + 82.0, rw - 56.0, 504.0
    draw_glass_card(
        ctx, vx, vy, vw, vh, r=18.0, bg_alpha=0.72 * panel_prog,
        border_rgb=lerp_rgb(RED_INTERCEPT, FLUO_CYAN_GREEN, hbond_snap),
        border_alpha=0.38 * panel_prog,
    )

    # Status pill in molecular viewport
    is_locked = hbond_snap >= 0.55
    vp_status = "三维氢键网络锁定 · 分子振动静止" if is_locked else "缺乏氢键约束 · 分子剧烈热振动"
    vp_col = FLUO_CYAN_GREEN if is_locked else RED_LIGHT
    draw_pill_badge(
        ctx, vp_status, vx + 22.0, vy + 22.0, 15.5, vp_col,
        (vp_col[0], vp_col[1], vp_col[2], 0.16), (vp_col[0], vp_col[1], vp_col[2], 0.52),
        weight="bold", pad_x=13, pad_y=5, alpha=panel_prog, anchor="tl",
        dot_rgb=vp_col,
    )

    # Molecular cluster node layout inside viewport (generous spacing, zero text overlap)
    # 0: -COOH (upper-left), 1: -OH (upper-right), 2: [ZnCl4]2- (center),
    # 3: -OH (lower-left), 4: -COOH (lower-right), 5: [ZnCl4]2- (far-right)
    base_nodes = [
        (vx + 165.0, vy + 148.0, "-COOH", CORAL_LIGHT, "org", 0.0),
        (vx + 430.0, vy + 126.0, "-OH",   CYAN_LIGHT,  "org", 1.7),
        (vx + 365.0, vy + 286.0, "ZnCl",  VIOLET_LIGHT,"zn",  3.1),
        (vx + 152.0, vy + 388.0, "-OH",   CYAN_LIGHT,  "org", 4.3),
        (vx + 528.0, vy + 408.0, "-COOH", CORAL_LIGHT, "org", 2.2),
        (vx + 670.0, vy + 244.0, "ZnCl",  VIOLET_LIGHT,"zn",  5.2),
    ]

    # Compute real-time vibrational displacement (damped cleanly to 0 by Phase 2 end!)
    vib_amp = 9.5 * vib_damp
    pos_list: List[Tuple[float, float]] = []
    for bx_n, by_n, _, _, _, ph in base_nodes:
        vx_off = vib_amp * math.sin(t * 26.0 + ph)
        vy_off = vib_amp * math.cos(t * 22.5 + ph * 1.3)
        pos_list.append((bx_n + vx_off, by_n + vy_off))

    # Draw H-bond dashed bridges snapping in sequentially (1.85s .. 3.10s)
    hbonds = [
        (0, 1, "O-H···O",  0.00),
        (0, 2, "O-H···Cl", 0.14),
        (1, 2, "O-H···Cl", 0.28),
        (3, 2, "O-H···Cl", 0.42),
        (4, 2, "O-H···Cl", 0.56),
        (1, 5, "O-H···Cl", 0.70),
        (4, 5, "O-H···Cl", 0.84),
        (3, 4, "O-H···O",  0.92),
    ]
    for idx_b, (ia, ib, b_lbl, st_off) in enumerate(hbonds):
        bp = ease_out_cubic(clamp((t - (1.85 + st_off * 0.85)) / 0.42))
        if bp <= 0.01:
            continue
        ax, ay = pos_list[ia]
        bx_t, by_t = pos_list[ib]
        mx, my = lerp(ax, bx_t, bp), lerp(ay, by_t, bp)
        draw_glow_dashed_line(
            ctx, ax, ay, mx, my, FLUO_CYAN_GREEN,
            alpha=0.92 * bp, width=2.8, dash=(7.0, 5.0), dash_offset=-t * 10.0,
        )
        # Snap flash particle when bond completes
        if 0.85 < bp < 1.0:
            draw_glow_particle(ctx, bx_t, by_t, 7.0, FLUO_CYAN_GREEN, alpha=0.9, halo_mult=4.5)

        # Label key representative bridges cleanly at midpoints
        if idx_b in (0, 1, 5, 7) and bp > 0.6:
            lbl_a = smoothstep(0.6, 1.0, bp)
            mid_x, mid_y = (ax + bx_t) * 0.5, (ay + by_t) * 0.5
            off_y = -18.0 if idx_b in (0, 5) else 22.0
            draw_pill_badge(
                ctx, b_lbl, mid_x, mid_y + off_y, 13.5, FLUO_CYAN_GREEN,
                (10 / 255.0, 20 / 255.0, 36 / 255.0, 0.90),
                (FLUO_CYAN_GREEN[0], FLUO_CYAN_GREEN[1], FLUO_CYAN_GREEN[2], 0.50),
                weight="bold", pad_x=8, pad_y=2, alpha=lbl_a, anchor="cc",
            )

    # Draw molecular motifs on top of bridges
    for (px_n, py_n), (_, _, lbl, col, kind, _) in zip(pos_list, base_nodes):
        if kind == "zn":
            _draw_tetrahedral_zncl4(ctx, px_n, py_n, 0.0, 0.0, thermal_alpha, panel_prog)
        else:
            _draw_organic_motif(ctx, px_n, py_n, lbl, col, 0.0, 0.0, thermal_alpha, panel_prog)

    # Bottom 2x2 Summary Cards inside Right Half
    sum_items = [
        ("三维氢键交联", "O-H···Cl / O-H···O 形成致密网络", FLUO_CYAN_GREEN, 2.2),
        ("非辐射复合 ↓ 抑制", "锁振阻断分子热运动与驰豫损耗", RED_LIGHT, 3.4),
        ("有效抑制析晶", "阻碍规整晶格堆积，保持高透玻璃态", TEAL_LIGHT, 3.8),
        ("双模式高效发光", "兼顾高产率荧光与长寿命室温磷光", RTP_EMERALD, 4.6),
    ]
    cell_w = (vw - 18.0) * 0.5
    cell_h = 114.0
    for idx, (s_title, s_desc, s_col, delay) in enumerate(sum_items):
        col_i = idx % 2
        row_i = idx // 2
        sp = ease_out_cubic(clamp((t - delay) / 0.50))
        sp_vis = max(0.35 * panel_prog, sp)
        cx_card = vx + col_i * (cell_w + 18.0)
        cy_card = vy + vh + 20.0 + row_i * (cell_h + 16.0)
        draw_glass_card(
            ctx, cx_card, cy_card, cell_w, cell_h, r=14.0,
            bg_alpha=0.72 * sp_vis, border_rgb=s_col, border_alpha=0.40 * sp_vis,
        )
        draw_glow_particle(ctx, cx_card + 24.0, cy_card + 34.0, 4.2, s_col, alpha=0.92 * sp_vis, halo_mult=3.2)
        draw_text(ctx, s_title, cx_card + 42.0, cy_card + 34.0, 20.0, WHITE, alpha=sp_vis, weight="bold", anchor="lc")
        draw_text(ctx, s_desc, cx_card + 22.0, cy_card + 68.0, 15.5, SLATE_300, alpha=sp_vis, weight="regular", anchor="tl", max_width=cell_w - 44.0)

    surf.flush()
    return bytes(surf.get_data())


# ---------------------------------------------------------------------------
# Parallel Rendering & Verification Runner
# ---------------------------------------------------------------------------
def encode_sequence(render_fn: Callable[[int], bytes], total_frames: int, out_mp4: str, label: str) -> None:
    t0 = time.time()
    dur = total_frames / FPS
    print(f"[{label}] Rendering {total_frames} frames ({WIDTH}x{HEIGHT} @ {FPS}fps, {dur:.2f}s) -> {out_mp4}")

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
    print(f"[{label}] Completed in {time.time() - t0:.2f}s ({size_mb:.2f} MB)")


def extract_preview_png(mp4_path: str, time_sec: float, out_png: str) -> None:
    cmd = [
        "ffmpeg", "-y",
        "-ss", f"{time_sec:.3f}",
        "-i", mp4_path,
        "-frames:v", "1",
        out_png,
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    print(f"Extracted mid-frame PNG: {out_png} (@ {time_sec:.2f}s)")


def load_timeline_shots() -> dict:
    with open(TIMELINE_CFG_PATH, "r", encoding="utf-8") as f:
        cfg = json.load(f)
    assert cfg["fps"] == FPS, f"Expected fps={FPS}, got {cfg['fps']}"
    assert cfg["width"] == WIDTH and cfg["height"] == HEIGHT
    return {s["id"]: s for s in cfg["shots"]}


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    shots = load_timeline_shots()

    specs = [
        ("S03", render_s03_frame, "s03_crystal_vs_glass.mp4", "s03_mid.png"),
        ("S06", render_s06_frame, "s06_pl_spectrum.mp4",      "s06_mid.png"),
        ("S08", render_s08_frame, "s08_rtp_decay.mp4",        "s08_mid.png"),
        ("S10", render_s10_frame, "s10_jablonski_hbond.mp4",  "s10_mid.png"),
    ]

    for shot_id, fn, mp4_name, png_name in specs:
        n_frames = int(shots[shot_id]["frames_24"])
        mp4_path = os.path.join(OUT_DIR, mp4_name)
        png_path = os.path.join(OUT_DIR, png_name)
        encode_sequence(fn, n_frames, mp4_path, shot_id)
        extract_preview_png(mp4_path, (n_frames / FPS) * 0.5, png_path)


if __name__ == "__main__":
    main()
