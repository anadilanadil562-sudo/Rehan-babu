#!/usr/bin/env python3
"""
Generate crisp PNG PWA icons for REHAN AI using pure Python stdlib (no Pillow needed).
Creates:
  - frontend/public/icons/icon-192.png
  - frontend/public/icons/icon-512.png
  - frontend/public/icons/icon-maskable-512.png
"""
import math
import os
import struct
import zlib

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "frontend", "public", "icons")
os.makedirs(OUT_DIR, exist_ok=True)


def write_png(path: str, width: int, height: int, rgba_bytes: bytes) -> None:
    def chunk(ctype: bytes, data: bytes) -> bytes:
        c = ctype + data
        return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xFFFFFFFF)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)  # filter type None
        raw.extend(rgba_bytes[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    compressed = zlib.compress(bytes(raw), level=6)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", compressed) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def clamp01(x: float) -> float:
    return 0.0 if x < 0.0 else (1.0 if x > 1.0 else x)


def sd_rounded_box(px: float, py: float, bx: float, by: float, r: float) -> float:
    qx = abs(px) - bx + r
    qy = abs(py) - by + r
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def sd_segment(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    pax, pay = px - ax, py - ay
    bax, bay = bx - ax, by - ay
    h = clamp01((pax * bax + pay * bay) / (bax * bax + bay * bay))
    return math.hypot(pax - bax * h, pay - bay * h)


def sd_ring_arc_right(px: float, py: float, cx: float, cy: float, r: float) -> float:
    # Semicircle arc for the loop of letter 'R'
    dx, dy = px - cx, py - cy
    if dx >= 0:
        return abs(math.hypot(dx, dy) - r)
    return min(math.hypot(dx, dy - r), math.hypot(dx, dy + r))


def sd_sparkle(px: float, py: float, cx: float, cy: float, size: float) -> float:
    # 4-point star (astroid-like)
    dx, dy = abs(px - cx), abs(py - cy)
    # Use distance to two crossing sharp diamonds
    d1 = (dx / size) + (dy / (size * 0.24)) - 1.0
    d2 = (dy / size) + (dx / (size * 0.24)) - 1.0
    return min(d1, d2) * size * 0.24


def render_icon(size: int, maskable: bool) -> bytes:
    buf = bytearray(size * size * 4)
    scale = 1.0 if not maskable else 0.72
    corner = size * (0.23 if not maskable else 0.0)
    half = size * 0.5
    aa = 1.5

    for y in range(size):
        ny = (y + 0.5 - half) / (half * scale)
        for x in range(size):
            nx = (x + 0.5 - half) / (half * scale)

            # Background shape alpha
            if maskable:
                bg_alpha = 1.0
            else:
                d_box = sd_rounded_box(x + 0.5 - half, y + 0.5 - half, half, half, corner)
                bg_alpha = clamp01(0.5 - d_box / aa)

            idx = (y * size + x) * 4
            if bg_alpha <= 0.0:
                buf[idx : idx + 4] = b"\x00\x00\x00\x00"
                continue

            # Rich purple -> indigo -> blue diagonal gradient
            u = clamp01((x + y) / (2.0 * size))
            r = lerp(124.0, 37.0, u)   # #7c3aed -> #2563eb
            g = lerp(58.0, 99.0, u)
            b = lerp(237.0, 235.0, u)

            # Subtle dark obsidian vignette at edges
            rad = math.hypot((x + 0.5 - half) / half, (y + 0.5 - half) / half)
            glow = clamp01(1.0 - max(0.0, rad - 0.15) * 0.55)
            r = lerp(22.0, r, 0.72 + 0.28 * glow)
            g = lerp(18.0, g, 0.72 + 0.28 * glow)
            b = lerp(48.0, b, 0.72 + 0.28 * glow)

            # Inner soft radial aura top-left
            aura = math.exp(-((nx + 0.35) ** 2 + (ny + 0.38) ** 2) * 2.2)
            r = min(255.0, r + aura * 55.0)
            g = min(255.0, g + aura * 35.0)
            b = min(255.0, b + aura * 70.0)

            # Subtle glass ring
            d_ring = abs(math.hypot(nx, ny) - 0.74) - 0.015
            ring_alpha = clamp01(0.5 - d_ring * half * scale / aa) * 0.22

            # Stylized bold 'R' letter using crisp SDF segments + semicircle
            stroke = 0.105
            d_stem = sd_segment(nx, ny, -0.32, -0.42, -0.32, 0.42)
            d_top = sd_segment(nx, ny, -0.32, -0.42, 0.02, -0.42)
            d_mid = sd_segment(nx, ny, -0.32, 0.02, 0.02, 0.02)
            d_loop = sd_ring_arc_right(nx, ny, 0.02, -0.20, 0.22)
            d_leg = sd_segment(nx, ny, -0.02, 0.02, 0.30, 0.42)
            d_r = min(d_stem, d_top, d_mid, d_loop, d_leg) - stroke
            r_alpha = clamp01(0.5 - d_r * half * scale / aa)

            # 4-point AI Sparkle top-right
            d_sp = sd_sparkle(nx, ny, 0.44, -0.44, 0.22)
            sp_alpha = clamp01(0.5 - d_sp * half * scale / aa)

            # Composite glass ring
            r = lerp(r, 255.0, ring_alpha)
            g = lerp(g, 255.0, ring_alpha)
            b = lerp(b, 255.0, ring_alpha)

            # Composite 'R' (crisp white with tiny cyan tint at bottom)
            tr = lerp(255.0, 224.0, clamp01(ny + 0.5))
            tg = lerp(255.0, 242.0, clamp01(ny + 0.5))
            tb = 255.0
            r = lerp(r, tr, r_alpha)
            g = lerp(g, tg, r_alpha)
            b = lerp(b, tb, r_alpha)

            # Composite sparkle (bright cyan/gold glow)
            r = lerp(r, 186.0, sp_alpha)
            g = lerp(g, 230.0, sp_alpha)
            b = lerp(b, 255.0, sp_alpha)

            buf[idx] = int(round(clamp01(r / 255.0) * 255))
            buf[idx + 1] = int(round(clamp01(g / 255.0) * 255))
            buf[idx + 2] = int(round(clamp01(b / 255.0) * 255))
            buf[idx + 3] = int(round(bg_alpha * 255))

    return bytes(buf)


def main() -> None:
    targets = [
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("icon-maskable-512.png", 512, True),
    ]
    for filename, size, maskable in targets:
        path = os.path.join(OUT_DIR, filename)
        data = render_icon(size, maskable)
        write_png(path, size, size, data)
        print(f"Generated {path} ({size}x{size}, maskable={maskable}, {os.path.getsize(path)} bytes)")


if __name__ == "__main__":
    main()
