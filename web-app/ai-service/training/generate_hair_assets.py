"""
Generates 32 textured, feathered transparent PNG Men's hairstyle assets
from data/hairstyles_catalog.json into assets/hairstyles/<id>.png.
"""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

BASE_DIR = Path(__file__).resolve().parent.parent
CATALOG_PATH = BASE_DIR / "data" / "hairstyles_catalog.json"
ASSETS_DIR = BASE_DIR / "assets" / "hairstyles"


def render_hairstyle_png(style: dict, out_path: Path, size: int = 512):
    rng = np.random.default_rng(abs(hash(style["id"])) % (2**32))
    params = style.get("styleParams", {})
    shape = params.get("shape", "classic")
    fade = params.get("fade", "mid")
    volume = float(params.get("volume", 0.5))
    fringe = float(params.get("fringe", 0.15))

    # Base RGBA canvas
    mask_img = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask_img)

    cx = size // 2
    crown_top = int(size * (0.34 - volume * 0.24))
    forehead_line = int(size * (0.44 + fringe * 0.20))
    side_top_y = int(size * 0.36)
    side_bot_y = int(size * (0.56 if fade == "high" else 0.68 if fade == "mid" else 0.78))
    half_w = int(size * (0.31 if shape in ("flow", "curtain", "mullet") else 0.27))

    # Crown silhouette
    if shape in ("pompadour", "quiff", "high_top"):
        pts = [
            (cx - half_w, side_top_y),
            (cx - int(half_w * 0.85), crown_top + 20),
            (cx, crown_top),
            (cx + int(half_w * 0.85), crown_top + 18),
            (cx + half_w, side_top_y),
            (cx + int(half_w * 0.92), forehead_line - 12),
            (cx, int(forehead_line - 22)),
            (cx - int(half_w * 0.92), forehead_line - 10),
        ]
        draw.polygon(pts, fill=245)
    elif shape in ("crop", "curly_top"):
        draw.pieslice(
            [cx - half_w, crown_top, cx + half_w, forehead_line + 30],
            start=180,
            end=360,
            fill=245,
        )
        # Textured fringe
        for i in range(14):
            fx = cx - half_w + int((2 * half_w) * (i / 13.0))
            drop = int(rng.integers(12, 34))
            draw.polygon(
                [(fx - 14, forehead_line - 16), (fx, forehead_line + drop), (fx + 14, forehead_line - 16)],
                fill=235,
            )
    elif shape == "spiky":
        draw.ellipse([cx - half_w, crown_top + 35, cx + half_w, forehead_line], fill=235)
        for i in range(9):
            sx = cx - int(half_w * 0.8) + int((1.6 * half_w) * (i / 8.0))
            tip_y = crown_top - int(rng.integers(0, 26))
            draw.polygon([(sx - 20, crown_top + 55), (sx, tip_y), (sx + 20, crown_top + 55)], fill=245)
    elif shape == "curtain":
        draw.pieslice([cx - half_w, crown_top, cx + half_w, forehead_line + 40], start=180, end=360, fill=245)
        draw.polygon([(cx - half_w, side_top_y), (cx - 12, forehead_line + 50), (cx - int(half_w * 0.95), side_bot_y)], fill=235)
        draw.polygon([(cx + half_w, side_top_y), (cx + 12, forehead_line + 50), (cx + int(half_w * 0.95), side_bot_y)], fill=235)
    elif shape == "buzz":
        draw.pieslice([cx - half_w, crown_top + 35, cx + half_w, forehead_line + 10], start=180, end=360, fill=215)
    else:
        draw.pieslice([cx - half_w, crown_top, cx + half_w, forehead_line + 18], start=180, end=360, fill=245)

    # Side temple tapering (fade gradient)
    side_alpha = 90 if fade == "high" else 155 if fade == "mid" else 210
    draw.polygon(
        [
            (cx - half_w, side_top_y),
            (cx - int(half_w * 0.85), forehead_line),
            (cx - int(half_w * 0.82), side_bot_y),
            (cx - int(half_w * 1.04), side_bot_y),
        ],
        fill=side_alpha,
    )
    draw.polygon(
        [
            (cx + half_w, side_top_y),
            (cx + int(half_w * 0.85), forehead_line),
            (cx + int(half_w * 0.82), side_bot_y),
            (cx + int(half_w * 1.04), side_bot_y),
        ],
        fill=side_alpha,
    )

    if shape == "side_part":
        part_x = cx - int(half_w * 0.42)
        draw.line([(part_x, crown_top + 18), (part_x - 10, forehead_line - 6)], fill=40, width=5)

    mask_img = mask_img.filter(ImageFilter.GaussianBlur(radius=3.5))
    alpha_np = np.array(mask_img, dtype=np.float32)

    # Vertical fade gradient on lower sideburns
    y_grid = np.linspace(0.0, 1.0, size)[:, None]
    fade_start = 0.48 if fade == "high" else 0.56 if fade == "mid" else 0.68
    fade_mult = np.clip(1.0 - (y_grid - fade_start) / 0.25, 0.0, 1.0)
    alpha_np = (alpha_np * fade_mult).astype(np.uint8)

    # Realistic hair strand texture (directional vertical streaks + highlights)
    base_rgb = np.zeros((size, size, 3), dtype=np.float32)
    base_rgb[:, :] = [34, 26, 22]  # Natural dark espresso brown/black

    streak_noise = rng.normal(0, 14, (1, size)).repeat(size, axis=0)
    fine_noise = rng.normal(0, 6, (size, size))
    crown_sheen = np.exp(-((y_grid - 0.30) ** 2) / 0.015) * 26.0

    for ch in range(3):
        base_rgb[:, :, ch] = np.clip(base_rgb[:, :, ch] + streak_noise + fine_noise + crown_sheen, 8, 95)

    rgba = np.dstack([base_rgb.astype(np.uint8), alpha_np])
    out_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgba, mode="RGBA").save(out_path)


def main():
    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        catalog = json.load(f)

    for style in catalog:
        out_file = ASSETS_DIR / f"{style['id']}.png"
        render_hairstyle_png(style, out_file)

    print(f"Generated {len(catalog)} transparent hairstyle PNG assets -> {ASSETS_DIR}")


if __name__ == "__main__":
    main()
