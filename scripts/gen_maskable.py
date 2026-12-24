import os

from PIL import Image, ImageDraw

OUT = os.path.normpath(os.path.join(os.path.dirname(__file__), "..", "public", "icons"))
os.makedirs(OUT, exist_ok=True)

SIZE = 512
BLUE = (37, 99, 235, 255)
WHITE = (255, 255, 255, 255)


def glyph(draw: ImageDraw.ImageDraw, box):
    x0, y0, x1, y1 = box
    w = x1 - x0
    margin = int(w * 0.10)
    bubble_h = int(w * 0.34)
    # 白色气泡
    draw.rounded_rectangle(
        [x0 + margin, y0 + margin, x1 - margin, y0 + margin + bubble_h],
        radius=int(w * 0.08),
        fill=WHITE,
    )
    # 气泡尾巴
    bx = x0 + margin + int(w * 0.16)
    tail = int(w * 0.14)
    draw.polygon(
        [(bx, y0 + margin + bubble_h), (bx + tail, y0 + margin + bubble_h), (bx, y0 + margin + bubble_h + tail)],
        fill=WHITE,
    )
    # 三条“声波”竖线
    cx = (x0 + x1) // 2
    cy = y0 + margin + bubble_h + int(w * 0.30)
    gap = int(w * 0.06)
    h = int(w * 0.16)
    lw = max(2, w // 40)
    draw.line([(cx - 2 * gap, cy - h), (cx - 2 * gap, cy + h)], fill=WHITE, width=lw)
    draw.line([(cx, cy - h - gap), (cx, cy + h + gap)], fill=WHITE, width=lw)
    draw.line([(cx + 2 * gap, cy - h), (cx + 2 * gap, cy + h)], fill=WHITE, width=lw)


# maskable：整张画布铺满背景（无透明边缘），图形收缩到中心安全区（约 66%）
img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rectangle([0, 0, SIZE - 1, SIZE - 1], fill=BLUE)
safe = int(SIZE * 0.66)
box = ((SIZE - safe) // 2, (SIZE - safe) // 2, (SIZE + safe) // 2, (SIZE + safe) // 2)
glyph(d, box)
img.save(os.path.join(OUT, "icon-maskable-512.png"))
print("maskable icon generated at", os.path.join(OUT, "icon-maskable-512.png"))
