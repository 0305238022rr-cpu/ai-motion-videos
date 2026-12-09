#!/usr/bin/env python3
"""环境自检：跑一遍就知道缺什么。只读，不改任何文件。

用法：python scripts/check_env.py
"""

from __future__ import annotations

import importlib
import os
import shutil
import subprocess
import sys

OK, WARN, BAD = "[OK]  ", "[WARN]", "[FAIL]"
fails: list[str] = []


def line(status: str, what: str, detail: str = "") -> None:
    print(f"{status} {what:<26} {detail}")
    if status is BAD:
        fails.append(what)


def check_python() -> None:
    v = f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}"
    line(OK if sys.version_info >= (3, 9) else BAD, "Python >= 3.9", v)


def check_module(name: str, label: str) -> None:
    try:
        mod = importlib.import_module(name)
        ver = getattr(mod, "__version__", "")
        line(OK, label, str(ver))
    except Exception as exc:  # noqa: BLE001
        line(BAD, label, f"{type(exc).__name__}: {exc}")


def check_bin(prog: str, label: str, args: list[str] | None = None) -> None:
    path = shutil.which(prog)
    if not path:
        line(BAD, label, "不在 PATH 里")
        return
    try:
        out = subprocess.run(
            [prog, *(args or ["-version"])],
            capture_output=True, text=True, timeout=20,
        ).stdout.strip().splitlines()
        line(OK, label, out[0][:60] if out else path)
    except Exception as exc:  # noqa: BLE001
        line(WARN, label, f"能启动但读版本失败：{exc}")


def check_font(family: str) -> bool:
    fc = shutil.which("fc-match")
    if not fc:
        line(WARN, f"字体 {family}", "没有 fc-match，无法确认（Linux/macOS 装 fontconfig 后可查）")
        return True
    res = subprocess.run([fc, "-f", "%{family}", family], capture_output=True, text=True)
    matched = res.stdout.strip()
    hit = family.split(",")[0].strip().lower() in matched.lower()
    line(OK if hit else WARN, f"字体 {family}", matched or "未匹配")
    return hit


def check_layout() -> None:
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    need = [
        "data/timeline_config.json",
        "subtitles/subtitles_v12.ass",
        "assets/bg_opening.jpg",
        "assets/bg_ending.jpg",
        "scripts/gfx_common.py",
    ]
    for rel in need:
        p = os.path.join(root, rel)
        line(OK if os.path.exists(p) else BAD, rel)
    build = os.path.join(root, "build")
    if not os.path.isdir(build):
        print(f"{WARN} build/ 还没建（第一次跑脚本会自动创建）")


def main() -> int:
    print("=== 002 闪烁体玻璃 · 环境自检 ===\n")
    check_python()
    check_module("cairo", "pycairo")
    check_module("gi", "PyGObject")
    check_module("PIL", "Pillow")
    check_module("numpy", "numpy")
    print()
    check_bin("ffmpeg", "ffmpeg")
    check_bin("ffprobe", "ffprobe")
    check_bin("blender", "Blender（3D 建场用）", ["--version"])
    print()
    for fam in ("MiSans", "Noto Sans CJK SC"):
        check_font(fam)
    print()
    check_layout()

    print()
    if fails:
        print(f"有 {len(fails)} 项必需项没通过：{'、'.join(fails)}")
        return 1
    print("必需项全部通过。下一步：python scripts/render_phase1_2d.py")
    return 0


if __name__ == "__main__":
    sys.exit(main())
