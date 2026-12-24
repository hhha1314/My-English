import os

from PIL import Image, ImageDraw

OUT = os.path.normpath(os.path.join(os.path.dirname(__file__), "..", "public", "icons"))
os.makedirs(OUT, exist_ok=True)


def make(size, path):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    radius = int(size * 0.22)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=(37, 99, 235, 255))
    margin = int(size * 0.16)
    bubble_h = int(size * 0.34)
    d.rounded_rectangle(
        [margin, margin, size - margin, margin + bubble_h],
        radius=int(size * 0.08),
        fill=(255, 255, 255, 255),
    )
    tail = int(size * 0.14)
    bx = margin + int(size * 0.16)
    d.polygon(
        [(bx, margin + bubble_h), (bx + tail, margin + bubble_h), (bx, margin + bubble_h + tail)],
        fill=(255, 255, 255, 255),
    )
    cx = size // 2
    cy = int(size * 0.64)
    gap = int(size * 0.06)
    h = int(size * 0.16)
    w = max(2, size // 40)
    d.line([(cx - 2 * gap, cy - h), (cx - 2 * gap, cy + h)], fill=(255, 255, 255, 255), width=w)
    d.line([(cx, cy - h - gap), (cx, cy + h + gap)], fill=(255, 255, 255, 255), width=w)
    d.line([(cx + 2 * gap, cy - h), (cx + 2 * gap, cy + h)], fill=(255, 255, 255, 255), width=w)
    img.save(path)


make(192, os.path.join(OUT, "icon-192.png"))
make(512, os.path.join(OUT, "icon-512.png"))
print("icons generated at", OUT)
