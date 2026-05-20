from __future__ import annotations

from pathlib import Path
from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
SRC_DIR = ROOT / "dostavka_foto"
OUT_DIR = ROOT / "formfix.kz" / "served_assets" / "delivery"

FILES = {
    "CDEK.jpg": "cdek.png",
    "dpd.jpg": "dpd.png",
    "feedex.jpg": "fedex.png",
}


def trim_white_background(img: Image.Image, white_threshold: int = 245) -> Image.Image:
    rgba = img.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size

    min_x, min_y = w, h
    max_x, max_y = -1, -1

    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if r >= white_threshold and g >= white_threshold and b >= white_threshold:
                px[x, y] = (r, g, b, 0)
            else:
                if x < min_x:
                    min_x = x
                if y < min_y:
                    min_y = y
                if x > max_x:
                    max_x = x
                if y > max_y:
                    max_y = y

    if max_x < min_x or max_y < min_y:
        return rgba
    return rgba.crop((min_x, min_y, max_x + 1, max_y + 1))


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for src_name, out_name in FILES.items():
        src = SRC_DIR / src_name
        if not src.exists():
            print(f"skip (not found): {src_name}")
            continue
        with Image.open(src) as im:
            out = trim_white_background(im)
            out.save(OUT_DIR / out_name, "PNG", optimize=True)
            print(f"ok: {src_name} -> {out_name} ({out.width}x{out.height})")


if __name__ == "__main__":
    main()

