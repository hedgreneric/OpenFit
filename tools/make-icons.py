#!/usr/bin/env python3
"""Generate OpenFit's PNG app icons (no dependencies). Run: python3 tools/make-icons.py"""
import math, struct, zlib, os

def png(path, size):
    S = size
    bg1, bg2 = (79, 140, 255), (106, 79, 216)
    rows = []
    for y in range(S):
        row = bytearray([0])
        for x in range(S):
            t = (x + y) / (2 * S)
            r, g, b = (int(bg1[i] + (bg2[i] - bg1[i]) * t) for i in range(3))
            # dumbbell, in units of the icon size
            u, v = x / S, y / S
            white = False
            if 0.28 <= u <= 0.72 and 0.47 <= v <= 0.53: white = True          # bar
            for cx in (0.30, 0.70):                                            # inner plates
                if abs(u - cx) <= 0.045 and 0.30 <= v <= 0.70: white = True
            for cx in (0.215, 0.785):                                          # outer plates
                if abs(u - cx) <= 0.035 and 0.36 <= v <= 0.64: white = True
            if white: r, g, b = 255, 255, 255
            row += bytes((r, g, b))
        rows.append(bytes(row))
    raw = b''.join(rows)
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    data = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', S, S, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
    with open(path, 'wb') as f: f.write(data)

here = os.path.join(os.path.dirname(__file__), '..', 'icons')
for name, size in [('icon-192.png', 192), ('icon-512.png', 512), ('apple-touch-icon.png', 180)]:
    png(os.path.join(here, name), size)
print('icons written')
