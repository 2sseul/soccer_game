"""앱 아이콘 생성: python3 scripts/make_icons.py → public/icons/*.png"""
from PIL import Image, ImageDraw, ImageFont

FONT = "/System/Library/Fonts/Avenir Next.ttc"


def make(size, path, maskable=False):
    img = Image.new("RGB", (size, size), (8, 17, 42))
    d = ImageDraw.Draw(img)
    # 배경 그라데이션
    for y in range(size):
        t = y / size
        c = (int(29 * (1 - t) + 8 * t), int(58 * (1 - t) + 17 * t), int(138 * (1 - t) + 42 * t))
        d.line([(0, y), (size, y)], fill=c)
    pad = size * (0.2 if maskable else 0.1)  # maskable 은 안전영역(가운데 80%) 안에 그림
    r = size / 2 - pad
    cx = cy = size / 2
    # 금색 원 + 테두리
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 201, 40))
    d.ellipse([cx - r * 0.86, cy - r * 0.86, cx + r * 0.86, cy + r * 0.86], fill=(16, 32, 74))
    font = ImageFont.truetype(FONT, int(r * 1.0), index=8)  # Avenir Next Heavy
    text = "SS"
    bbox = d.textbbox((0, 0), text, font=font)
    w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    d.text((cx - w / 2 - bbox[0], cy - h / 2 - bbox[1] - r * 0.05), text, font=font, fill=(255, 201, 40))
    img.save(path)


make(512, "public/icons/icon-512.png")
make(192, "public/icons/icon-192.png")
make(512, "public/icons/maskable-512.png", maskable=True)
make(180, "public/icons/apple-touch-icon.png")
