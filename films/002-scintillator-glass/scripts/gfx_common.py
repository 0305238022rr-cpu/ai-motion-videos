#!/usr/bin/env python3
"""Shared PangoCairo + optical glow graphics utilities for Phase 1 Opening."""

from __future__ import annotations

import math
from typing import Callable, Optional, Tuple

import cairo
import numpy as np

# ---------------------------------------------------------------------------
# Video Specification & Scientific Dark-Mode Palette
# ---------------------------------------------------------------------------
WIDTH = 1920
HEIGHT = 1080
FPS = 24

FONT_FAMILY = "MiSans, Noto Sans CJK SC"

BG_DEEP = (6 / 255.0, 10 / 255.0, 20 / 255.0)       # #060A14
BG_NAVY = (9 / 255.0, 13 / 255.0, 22 / 255.0)       # #090D16
SURFACE_DARK = (15 / 255.0, 23 / 255.0, 42 / 255.0) # #0F172A

WHITE = (248 / 255.0, 250 / 255.0, 252 / 255.0)     # #F8FAFC
SLATE_200 = (226 / 255.0, 232 / 255.0, 240 / 255.0) # #E2E8F0
SLATE_300 = (203 / 255.0, 213 / 255.0, 225 / 255.0) # #CBD5E1
SLATE_400 = (148 / 255.0, 163 / 255.0, 184 / 255.0) # #94A3B8
SLATE_500 = (100 / 255.0, 116 / 255.0, 139 / 255.0) # #64748B

VIOLET = (168 / 255.0, 85 / 255.0, 247 / 255.0)     # #A855F7
VIOLET_LIGHT = (216 / 255.0, 180 / 255.0, 254 / 255.0)  # #D8B4FE
MAGENTA_GLOW = (232 / 255.0, 121 / 255.0, 249 / 255.0)  # #E879F9

CYAN = (56 / 255.0, 189 / 255.0, 248 / 255.0)       # #38BDF8
CYAN_LIGHT = (125 / 255.0, 211 / 255.0, 252 / 255.0)    # #7DD3FC

AMBER = (251 / 255.0, 146 / 255.0, 60 / 255.0)      # #FB923C
AMBER_SOFT = (253 / 255.0, 186 / 255.0, 116 / 255.0)    # #FDBA74
GOLD_WARN = (245 / 255.0, 158 / 255.0, 11 / 255.0)  # #F59E0B
GOLD_LIGHT = (253 / 255.0, 230 / 255.0, 138 / 255.0)    # #FDE68A
CORAL = (248 / 255.0, 113 / 255.0, 113 / 255.0)     # #F87171
CORAL_LIGHT = (252 / 255.0, 165 / 255.0, 165 / 255.0)   # #FCA5A5

EMERALD = (16 / 255.0, 185 / 255.0, 129 / 255.0)    # #10B981
EMERALD_BRIGHT = (52 / 255.0, 211 / 255.0, 153 / 255.0) # #34D399
EMERALD_PALE = (167 / 255.0, 243 / 255.0, 208 / 255.0)  # #A7F3D0
TEAL = (45 / 255.0, 212 / 255.0, 191 / 255.0)       # #2DD4BF
TEAL_LIGHT = (94 / 255.0, 234 / 255.0, 212 / 255.0) # #5EEAD4


# ---------------------------------------------------------------------------
# Math & Easing Utilities
# ---------------------------------------------------------------------------
def clamp(x: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if x < lo else (hi if x > hi else x)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def lerp_rgb(
    c1: Tuple[float, float, float], c2: Tuple[float, float, float], t: float
) -> Tuple[float, float, float]:
    return (lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t))


def ease_out_cubic(t: float) -> float:
    t = clamp(t)
    return 1.0 - (1.0 - t) ** 3


def ease_in_out_cubic(t: float) -> float:
    t = clamp(t)
    if t < 0.5:
        return 4.0 * t * t * t
    return 1.0 - ((-2.0 * t + 2.0) ** 3) / 2.0


def ease_out_quint(t: float) -> float:
    t = clamp(t)
    return 1.0 - (1.0 - t) ** 5


def smoothstep(e0: float, e1: float, x: float) -> float:
    t = clamp((x - e0) / (e1 - e0)) if e1 != e0 else 0.0
    return t * t * (3.0 - 2.0 * t)


def cubic_bezier(
    p0: Tuple[float, float],
    p1: Tuple[float, float],
    p2: Tuple[float, float],
    p3: Tuple[float, float],
    t: float,
) -> Tuple[float, float]:
    u = 1.0 - t
    tt = t * t
    uu = u * u
    uuu = uu * u
    ttt = tt * t
    x = uuu * p0[0] + 3 * uu * t * p1[0] + 3 * u * tt * p2[0] + ttt * p3[0]
    y = uuu * p0[1] + 3 * uu * t * p1[1] + 3 * u * tt * p2[1] + ttt * p3[1]
    return x, y


# ---------------------------------------------------------------------------
# Process-Local PangoCairo & Background Layer Cache
# ---------------------------------------------------------------------------
_PANGO_INITIALIZED = False
_Pango = None
_PangoCairo = None
_STATIC_GRID_SURFACE = None
_AMBIENT_PARTICLES = None


def init_pango_and_bg(seed: int = 202612) -> None:
    """Initialize PangoCairo and deterministic background layers once per worker."""
    global _PANGO_INITIALIZED, _Pango, _PangoCairo
    global _STATIC_GRID_SURFACE, _AMBIENT_PARTICLES

    if _PANGO_INITIALIZED:
        return

    import gi

    gi.require_version("Pango", "1.0")
    gi.require_version("PangoCairo", "1.0")
    from gi.repository import Pango, PangoCairo

    _Pango = Pango
    _PangoCairo = PangoCairo

    # Pre-render micro-dot scientific grid
    grid_surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, WIDTH, HEIGHT)
    gctx = cairo.Context(grid_surf)
    gctx.set_source_rgba(0, 0, 0, 0)
    gctx.set_operator(cairo.OPERATOR_SOURCE)
    gctx.paint()
    gctx.set_operator(cairo.OPERATOR_OVER)

    cx0, cy0 = WIDTH * 0.5, HEIGHT * 0.5
    max_r = math.hypot(cx0, cy0)
    step = 48
    for gx in range(step // 2, WIDTH, step):
        for gy in range(step // 2, HEIGHT, step):
            dist = math.hypot(gx - cx0, gy - cy0) / max_r
            fade = max(0.0, 1.0 - dist * 1.15)
            alpha = 0.085 * (fade ** 1.4)
            if alpha > 0.005:
                gctx.set_source_rgba(CYAN[0], CYAN[1], CYAN[2], alpha)
                gctx.arc(gx, gy, 1.1, 0, 2 * math.pi)
                gctx.fill()

    for gx in range(step * 2, WIDTH, step * 4):
        for gy in range(step * 2, HEIGHT, step * 4):
            dist = math.hypot(gx - cx0, gy - cy0) / max_r
            fade = max(0.0, 1.0 - dist * 1.1)
            alpha = 0.09 * fade
            if alpha > 0.008:
                gctx.set_source_rgba(SLATE_400[0], SLATE_400[1], SLATE_400[2], alpha)
                gctx.set_line_width(1.0)
                gctx.move_to(gx - 4, gy)
                gctx.line_to(gx + 4, gy)
                gctx.move_to(gx, gy - 4)
                gctx.line_to(gx, gy + 4)
                gctx.stroke()

    _STATIC_GRID_SURFACE = grid_surf

    rng = np.random.default_rng(seed)
    _AMBIENT_PARTICLES = [
        {
            "x": float(rng.uniform(40, WIDTH - 40)),
            "y": float(rng.uniform(40, HEIGHT - 40)),
            "vx": float(rng.uniform(-6.0, 8.0)),
            "vy": float(rng.uniform(-16.0, -5.0)),
            "r": float(rng.uniform(1.2, 2.7)),
            "phase": float(rng.uniform(0, 2 * math.pi)),
            "freq": float(rng.uniform(0.7, 1.8)),
            "kind": int(rng.integers(0, 3)),
        }
        for _ in range(42)
    ]

    _PANGO_INITIALIZED = True


# ---------------------------------------------------------------------------
# Vector & Optical Glow Drawing Primitives
# ---------------------------------------------------------------------------
def rounded_rect(ctx: cairo.Context, x: float, y: float, w: float, h: float, r: float) -> None:
    r = min(r, w * 0.5, h * 0.5)
    ctx.new_sub_path()
    ctx.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    ctx.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    ctx.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    ctx.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    ctx.close_path()


def draw_radial_glow(
    ctx: cairo.Context,
    cx: float,
    cy: float,
    radius: float,
    rgb: Tuple[float, float, float],
    alpha: float,
    additive: bool = True,
) -> None:
    if alpha <= 0.002 or radius <= 0.5:
        return
    ctx.save()
    if additive:
        ctx.set_operator(cairo.OPERATOR_ADD)
    pat = cairo.RadialGradient(cx, cy, 0.0, cx, cy, radius)
    pat.add_color_stop_rgba(0.0, rgb[0], rgb[1], rgb[2], alpha)
    pat.add_color_stop_rgba(0.35, rgb[0], rgb[1], rgb[2], alpha * 0.45)
    pat.add_color_stop_rgba(0.75, rgb[0], rgb[1], rgb[2], alpha * 0.10)
    pat.add_color_stop_rgba(1.0, rgb[0], rgb[1], rgb[2], 0.0)
    ctx.set_source(pat)
    ctx.arc(cx, cy, radius, 0, 2 * math.pi)
    ctx.fill()
    ctx.restore()


def draw_glow_particle(
    ctx: cairo.Context,
    x: float,
    y: float,
    core_r: float,
    rgb: Tuple[float, float, float],
    alpha: float = 1.0,
    halo_mult: float = 5.5,
    white_core: float = 0.72,
) -> None:
    if alpha <= 0.005:
        return
    ctx.save()
    ctx.set_operator(cairo.OPERATOR_ADD)

    halo_r = core_r * halo_mult
    pat = cairo.RadialGradient(x, y, 0.0, x, y, halo_r)
    pat.add_color_stop_rgba(0.0, rgb[0], rgb[1], rgb[2], 0.65 * alpha)
    pat.add_color_stop_rgba(0.28, rgb[0], rgb[1], rgb[2], 0.28 * alpha)
    pat.add_color_stop_rgba(0.65, rgb[0], rgb[1], rgb[2], 0.07 * alpha)
    pat.add_color_stop_rgba(1.0, rgb[0], rgb[1], rgb[2], 0.0)
    ctx.set_source(pat)
    ctx.arc(x, y, halo_r, 0, 2 * math.pi)
    ctx.fill()

    core_col = lerp_rgb(rgb, (1.0, 1.0, 1.0), white_core)
    pat2 = cairo.RadialGradient(x, y, 0.0, x, y, core_r * 1.45)
    pat2.add_color_stop_rgba(0.0, 1.0, 1.0, 1.0, 0.95 * alpha)
    pat2.add_color_stop_rgba(0.55, core_col[0], core_col[1], core_col[2], 0.85 * alpha)
    pat2.add_color_stop_rgba(1.0, rgb[0], rgb[1], rgb[2], 0.0)
    ctx.set_source(pat2)
    ctx.arc(x, y, core_r * 1.45, 0, 2 * math.pi)
    ctx.fill()
    ctx.restore()


def draw_glow_stroke(
    ctx: cairo.Context,
    path_fn: Callable[[cairo.Context], None],
    rgb: Tuple[float, float, float],
    width: float = 2.6,
    alpha: float = 1.0,
    glow_scale: float = 3.8,
) -> None:
    if alpha <= 0.005:
        return
    ctx.save()
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)

    ctx.set_operator(cairo.OPERATOR_ADD)
    path_fn(ctx)
    ctx.set_source_rgba(rgb[0], rgb[1], rgb[2], 0.16 * alpha)
    ctx.set_line_width(width * glow_scale)
    ctx.stroke()

    path_fn(ctx)
    ctx.set_source_rgba(rgb[0], rgb[1], rgb[2], 0.34 * alpha)
    ctx.set_line_width(width * 2.0)
    ctx.stroke()

    ctx.set_operator(cairo.OPERATOR_OVER)
    core = lerp_rgb(rgb, (1.0, 1.0, 1.0), 0.35)
    path_fn(ctx)
    ctx.set_source_rgba(core[0], core[1], core[2], 0.95 * alpha)
    ctx.set_line_width(width)
    ctx.stroke()
    ctx.restore()


def draw_arrow_head(
    ctx: cairo.Context,
    tip_x: float,
    tip_y: float,
    angle: float,
    size: float,
    rgb: Tuple[float, float, float],
    alpha: float = 1.0,
) -> None:
    if alpha <= 0.005:
        return
    wing = 0.45
    x1 = tip_x - size * math.cos(angle - wing)
    y1 = tip_y - size * math.sin(angle - wing)
    x2 = tip_x - size * math.cos(angle + wing)
    y2 = tip_y - size * math.sin(angle + wing)
    ctx.save()
    core = lerp_rgb(rgb, (1.0, 1.0, 1.0), 0.3)
    ctx.set_source_rgba(core[0], core[1], core[2], alpha)
    ctx.move_to(tip_x, tip_y)
    ctx.line_to(x1, y1)
    ctx.line_to(x2, y2)
    ctx.close_path()
    ctx.fill()
    ctx.restore()


def draw_wave_packet(
    ctx: cairo.Context,
    x0: float,
    x1: float,
    y_center: float,
    wavelength: float,
    amplitude: float,
    phase: float,
    rgb: Tuple[float, float, float],
    alpha: float = 1.0,
    packet_center: Optional[float] = None,
    packet_sigma: Optional[float] = None,
    line_width: float = 2.6,
    samples: int = 120,
) -> None:
    """Draw a glowing sinusoidal wave (optionally Gaussian-windowed)."""
    if alpha <= 0.005 or x1 <= x0:
        return

    pts = []
    for i in range(samples + 1):
        u = i / samples
        x = lerp(x0, x1, u)
        edge_env = smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.88, u)
        if packet_center is not None and packet_sigma is not None:
            d = (x - packet_center) / packet_sigma
            gauss = math.exp(-0.5 * d * d)
        else:
            gauss = 1.0
        env = edge_env * gauss
        y = y_center + amplitude * env * math.sin(2.0 * math.pi * (x - x0) / wavelength - phase)
        pts.append((x, y))

    def trace(c: cairo.Context) -> None:
        c.move_to(pts[0][0], pts[0][1])
        for px, py in pts[1:]:
            c.line_to(px, py)

    draw_glow_stroke(ctx, trace, rgb, width=line_width, alpha=alpha, glow_scale=3.6)


def draw_glass_card(
    ctx: cairo.Context,
    x: float,
    y: float,
    w: float,
    h: float,
    r: float = 22.0,
    bg_alpha: float = 0.84,
    border_rgb: Tuple[float, float, float] = SLATE_400,
    border_alpha: float = 0.22,
    border_width: float = 1.5,
    top_accent_rgb: Optional[Tuple[float, float, float]] = None,
    fill_top_rgb: Tuple[float, float, float] = (18 / 255.0, 28 / 255.0, 46 / 255.0),
    fill_bot_rgb: Tuple[float, float, float] = (10 / 255.0, 15 / 255.0, 28 / 255.0),
) -> None:
    ctx.save()
    rounded_rect(ctx, x, y, w, h, r)
    pat = cairo.LinearGradient(x, y, x, y + h)
    pat.add_color_stop_rgba(0.0, fill_top_rgb[0], fill_top_rgb[1], fill_top_rgb[2], bg_alpha)
    pat.add_color_stop_rgba(1.0, fill_bot_rgb[0], fill_bot_rgb[1], fill_bot_rgb[2], min(1.0, bg_alpha * 0.98))
    ctx.set_source(pat)
    ctx.fill_preserve()

    ctx.set_source_rgba(border_rgb[0], border_rgb[1], border_rgb[2], border_alpha)
    ctx.set_line_width(border_width)
    ctx.stroke()

    if top_accent_rgb is not None:
        rounded_rect(ctx, x, y, w, h, r)
        ctx.clip()
        top_pat = cairo.LinearGradient(x + 36, y, x + w - 36, y)
        top_pat.add_color_stop_rgba(0.0, top_accent_rgb[0], top_accent_rgb[1], top_accent_rgb[2], 0.0)
        top_pat.add_color_stop_rgba(0.32, top_accent_rgb[0], top_accent_rgb[1], top_accent_rgb[2], 0.72)
        top_pat.add_color_stop_rgba(0.68, top_accent_rgb[0], top_accent_rgb[1], top_accent_rgb[2], 0.72)
        top_pat.add_color_stop_rgba(1.0, top_accent_rgb[0], top_accent_rgb[1], top_accent_rgb[2], 0.0)
        ctx.set_source(top_pat)
        ctx.rectangle(x, y, w, 3.0)
        ctx.fill()
    ctx.restore()


def draw_25d_block(
    ctx: cairo.Context,
    x: float,
    y: float,
    w: float,
    h: float,
    dx: float,
    dy: float,
    front_top_rgba: Tuple[float, float, float, float],
    front_bot_rgba: Tuple[float, float, float, float],
    edge_rgb: Tuple[float, float, float],
    edge_alpha: float = 0.72,
    internal_fn: Optional[Callable[[cairo.Context], None]] = None,
) -> None:
    """Draw a 2.5D isometric-beveled translucent crystal/glass block."""
    ctx.save()
    ctx.set_source_rgba(edge_rgb[0], edge_rgb[1], edge_rgb[2], edge_alpha * 0.16)
    ctx.set_line_width(1.1)
    ctx.set_dash([5, 5])
    ctx.move_to(x + dx, y + dy)
    ctx.line_to(x + dx, y + h + dy)
    ctx.line_to(x + w + dx, y + h + dy)
    ctx.move_to(x, y + h)
    ctx.line_to(x + dx, y + h + dy)
    ctx.stroke()
    ctx.restore()

    ctx.save()
    pat = cairo.LinearGradient(x, y, x + w, y + h)
    pat.add_color_stop_rgba(0.0, *front_top_rgba)
    pat.add_color_stop_rgba(1.0, *front_bot_rgba)
    ctx.set_source(pat)
    ctx.rectangle(x, y, w, h)
    ctx.fill()

    ctx.save()
    ctx.rectangle(x, y, w, h)
    ctx.clip()
    sheen = cairo.LinearGradient(x, y, x + w * 0.85, y + h * 0.65)
    sheen.add_color_stop_rgba(0.0, 1.0, 1.0, 1.0, 0.0)
    sheen.add_color_stop_rgba(0.28, 1.0, 1.0, 1.0, 0.075)
    sheen.add_color_stop_rgba(0.36, 1.0, 1.0, 1.0, 0.0)
    sheen.add_color_stop_rgba(0.62, 1.0, 1.0, 1.0, 0.038)
    sheen.add_color_stop_rgba(1.0, 1.0, 1.0, 1.0, 0.0)
    ctx.set_source(sheen)
    ctx.rectangle(x, y, w, h)
    ctx.fill()
    if internal_fn is not None:
        internal_fn(ctx)
    ctx.restore()

    ctx.move_to(x, y)
    ctx.line_to(x + dx, y + dy)
    ctx.line_to(x + w + dx, y + dy)
    ctx.line_to(x + w, y)
    ctx.close_path()
    top_pat = cairo.LinearGradient(x, y + dy, x + w + dx, y)
    top_pat.add_color_stop_rgba(0.0, front_top_rgba[0], front_top_rgba[1], front_top_rgba[2], front_top_rgba[3] * 1.45)
    top_pat.add_color_stop_rgba(1.0, front_bot_rgba[0], front_bot_rgba[1], front_bot_rgba[2], front_bot_rgba[3] * 0.95)
    ctx.set_source(top_pat)
    ctx.fill()

    ctx.move_to(x + w, y)
    ctx.line_to(x + w + dx, y + dy)
    ctx.line_to(x + w + dx, y + h + dy)
    ctx.line_to(x + w, y + h)
    ctx.close_path()
    side_pat = cairo.LinearGradient(x + w, y, x + w + dx, y + h)
    side_pat.add_color_stop_rgba(0.0, front_top_rgba[0], front_top_rgba[1], front_top_rgba[2], front_top_rgba[3] * 0.75)
    side_pat.add_color_stop_rgba(1.0, front_bot_rgba[0], front_bot_rgba[1], front_bot_rgba[2], front_bot_rgba[3] * 0.55)
    ctx.set_source(side_pat)
    ctx.fill()

    def outline(c: cairo.Context) -> None:
        c.rectangle(x, y, w, h)
        c.move_to(x, y)
        c.line_to(x + dx, y + dy)
        c.line_to(x + w + dx, y + dy)
        c.line_to(x + w + dx, y + h + dy)
        c.line_to(x + w, y + h)
        c.move_to(x + w, y)
        c.line_to(x + w + dx, y + dy)

    draw_glow_stroke(ctx, outline, edge_rgb, width=1.6, alpha=edge_alpha, glow_scale=3.0)
    ctx.restore()


# ---------------------------------------------------------------------------
# Typography Helpers (PangoCairo with MiSans / Noto Sans CJK SC)
# ---------------------------------------------------------------------------
def _weight_enum(name: str):
    mapping = {
        "light": _Pango.Weight.LIGHT,
        "regular": _Pango.Weight.NORMAL,
        "normal": _Pango.Weight.NORMAL,
        "medium": _Pango.Weight.MEDIUM,
        "demibold": _Pango.Weight.SEMIBOLD,
        "semibold": _Pango.Weight.SEMIBOLD,
        "bold": _Pango.Weight.BOLD,
        "heavy": _Pango.Weight.HEAVY,
    }
    return mapping.get(name.lower(), _Pango.Weight.NORMAL)


def create_text_layout(
    ctx: cairo.Context,
    text: str,
    font_px: float,
    weight: str = "regular",
    max_width: Optional[float] = None,
    align: str = "left",
    markup: bool = False,
    line_spacing: float = 1.25,
) -> Tuple[object, int, int]:
    init_pango_and_bg()
    layout = _PangoCairo.create_layout(ctx)
    desc = _Pango.FontDescription(FONT_FAMILY)
    desc.set_weight(_weight_enum(weight))
    desc.set_absolute_size(int(round(font_px * _Pango.SCALE)))
    layout.set_font_description(desc)

    if max_width is not None:
        layout.set_width(int(round(max_width * _Pango.SCALE)))
        layout.set_wrap(_Pango.WrapMode.WORD_CHAR)

    align_map = {
        "left": _Pango.Alignment.LEFT,
        "center": _Pango.Alignment.CENTER,
        "right": _Pango.Alignment.RIGHT,
    }
    layout.set_alignment(align_map.get(align, _Pango.Alignment.LEFT))
    layout.set_line_spacing(line_spacing)

    if markup:
        layout.set_markup(text, -1)
    else:
        layout.set_text(text, -1)

    unk = layout.get_unknown_glyphs_count()
    if unk > 0:
        raise RuntimeError(f"Missing {unk} glyphs in font for text: {text!r}")

    ext = layout.get_pixel_extents()[1]
    return layout, ext.width, ext.height


def draw_text(
    ctx: cairo.Context,
    text: str,
    x: float,
    y: float,
    font_px: float,
    rgb: Tuple[float, float, float] = WHITE,
    alpha: float = 1.0,
    weight: str = "regular",
    anchor: str = "tl",
    max_width: Optional[float] = None,
    align: str = "left",
    markup: bool = False,
    line_spacing: float = 1.25,
) -> Tuple[int, int]:
    if alpha <= 0.004:
        return 0, 0
    layout, w, h = create_text_layout(
        ctx, text, font_px, weight=weight, max_width=max_width, align=align, markup=markup, line_spacing=line_spacing
    )

    if anchor == "tl":
        dx, dy = x, y
    elif anchor == "tc":
        dx, dy = x - w * 0.5, y
    elif anchor == "tr":
        dx, dy = x - w, y
    elif anchor == "lc":
        dx, dy = x, y - h * 0.5
    elif anchor == "cc":
        dx, dy = x - w * 0.5, y - h * 0.5
    elif anchor == "rc":
        dx, dy = x - w, y - h * 0.5
    else:
        dx, dy = x, y

    ctx.save()
    if markup and alpha < 0.995:
        ctx.push_group()
        ctx.set_source_rgba(rgb[0], rgb[1], rgb[2], 1.0)
        ctx.move_to(dx, dy)
        _PangoCairo.show_layout(ctx, layout)
        ctx.pop_group_to_source()
        ctx.paint_with_alpha(alpha)
    else:
        ctx.set_source_rgba(rgb[0], rgb[1], rgb[2], alpha)
        ctx.move_to(dx, dy)
        _PangoCairo.show_layout(ctx, layout)
    ctx.restore()
    return w, h


def draw_pill_badge(
    ctx: cairo.Context,
    text: str,
    cx: float,
    cy: float,
    font_px: float,
    text_rgb: Tuple[float, float, float],
    bg_rgba: Tuple[float, float, float, float],
    border_rgba: Tuple[float, float, float, float],
    weight: str = "bold",
    pad_x: float = 18.0,
    pad_y: float = 8.0,
    alpha: float = 1.0,
    anchor: str = "cc",
    border_width: float = 1.3,
    dot_rgb: Optional[Tuple[float, float, float]] = None,
) -> Tuple[float, float]:
    if alpha <= 0.005:
        return 0.0, 0.0
    layout, tw, th = create_text_layout(ctx, text, font_px, weight=weight)
    dot_space = 18.0 if dot_rgb is not None else 0.0
    pw = tw + pad_x * 2.0 + dot_space
    ph = th + pad_y * 2.0

    if anchor == "tl":
        bx, by = cx, cy
    elif anchor == "tc":
        bx, by = cx - pw * 0.5, cy
    elif anchor == "tr":
        bx, by = cx - pw, cy
    elif anchor == "rc":
        bx, by = cx - pw, cy - ph * 0.5
    elif anchor == "lc":
        bx, by = cx, cy - ph * 0.5
    else:
        bx, by = cx - pw * 0.5, cy - ph * 0.5

    ctx.save()
    rounded_rect(ctx, bx, by, pw, ph, ph * 0.5)
    ctx.set_source_rgba(bg_rgba[0], bg_rgba[1], bg_rgba[2], bg_rgba[3] * alpha)
    ctx.fill_preserve()
    ctx.set_source_rgba(border_rgba[0], border_rgba[1], border_rgba[2], border_rgba[3] * alpha)
    ctx.set_line_width(border_width)
    ctx.stroke()

    if dot_rgb is not None:
        dot_cx = bx + pad_x + 4.0
        dot_cy = by + ph * 0.5
        draw_glow_particle(ctx, dot_cx, dot_cy, 4.2, dot_rgb, alpha=alpha, halo_mult=3.6, white_core=0.55)

    ctx.set_source_rgba(text_rgb[0], text_rgb[1], text_rgb[2], alpha)
    ctx.move_to(bx + pad_x + dot_space, by + pad_y)
    _PangoCairo.show_layout(ctx, layout)
    ctx.restore()
    return pw, ph


def draw_scientific_bg(
    ctx: cairo.Context,
    t: float,
    glows: Optional[list] = None,
) -> None:
    """Paint deep #060A14-#090D16 scientific backdrop, micro-dot grid, and motes."""
    init_pango_and_bg()
    pat = cairo.LinearGradient(0, 0, WIDTH, HEIGHT)
    pat.add_color_stop_rgb(0.0, *BG_DEEP)
    pat.add_color_stop_rgb(0.55, *BG_NAVY)
    pat.add_color_stop_rgb(1.0, *BG_DEEP)
    ctx.set_source(pat)
    ctx.paint()

    if glows:
        for gx, gy, gr, gcol, galpha in glows:
            draw_radial_glow(ctx, gx, gy, gr, gcol, galpha)

    ctx.save()
    ctx.set_source_surface(_STATIC_GRID_SURFACE, 0, 0)
    ctx.paint()
    ctx.restore()

    palette = [CYAN, EMERALD_BRIGHT, VIOLET_LIGHT]
    for p in _AMBIENT_PARTICLES:
        px = (p["x"] + p["vx"] * t) % WIDTH
        py = (p["y"] + p["vy"] * t) % HEIGHT
        twinkle = 0.45 + 0.55 * math.sin(t * p["freq"] + p["phase"])
        draw_glow_particle(
            ctx,
            px,
            py,
            p["r"],
            palette[p["kind"]],
            alpha=0.22 * twinkle,
            halo_mult=4.0,
            white_core=0.35,
        )
