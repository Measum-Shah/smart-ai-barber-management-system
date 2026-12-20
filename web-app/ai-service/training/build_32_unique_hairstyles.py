"""
Download/load real front-facing men's portraits, de-rotate to 0 degrees,
extract photographic hair RGBA, and sculpt 32 unique normalized hairstyle PNGs
anchored at SRC_LT=(128,220), SRC_RT=(384,220), SRC_FT=(256,195).
"""
import json
import urllib.request
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
import mediapipe as mp
from mediapipe.tasks import python as mp_tasks
from mediapipe.tasks.python import vision as mp_vision

BASE_DIR = Path(__file__).resolve().parent.parent
HAIR_MODEL_PATH = BASE_DIR / "models" / "hair_segmenter.tflite"
CATALOG_PATH = BASE_DIR / "data" / "hairstyles_catalog.json"
ASSETS_DIR = BASE_DIR / "assets" / "hairstyles"
SOURCE_CACHE = BASE_DIR / "datasets" / "source_portraits"

SRC_SIZE = 512
SRC_LT = np.array([128.0, 300.0], dtype=np.float32)
SRC_RT = np.array([384.0, 300.0], dtype=np.float32)
# Orthogonal crown point with generous headroom (y=184.8) so tall styles never clip at y=0
SRC_CROWN = np.array([256.0, 300.0 - 256.0 * 0.45], dtype=np.float32)

UNSPLASH_URLS = {
    "u_fade": "https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=600&q=80",
    "u_pomp": "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=600&q=80",
    "u_side": "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80",
    "u_curly": "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=600&q=80",
    "u_drop": "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=600&q=80",
    "u_taper": "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=600&q=80",
    "u_slick": "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=600&q=80",
    "u_buzz": "https://images.unsplash.com/photo-1522529599102-193c0d76b5b6?auto=format&fit=crop&w=600&q=80",
    "u_ivy": "https://images.unsplash.com/photo-1480455624313-e29b44bbfde1?auto=format&fit=crop&w=600&q=80",
    "u_curtain": "https://images.unsplash.com/photo-1519345182560-3f2917c472ef?auto=format&fit=crop&w=600&q=80",
}

LOCAL_SOURCES = {
    "l_crop": Path(r"E:\Babar AI\web-app\client\public\images\hairstyles\textured-french-crop.jpg"),
    "l_side": Path(r"E:\Babar AI\web-app\client\public\images\hairstyles\classic-side-part.jpg"),
    "l_quiff": Path(r"E:\Babar AI\web-app\client\public\images\hairstyles\messy-textured-quiff.jpg"),
}


def download_sources():
    SOURCE_CACHE.mkdir(parents=True, exist_ok=True)
    paths = dict(LOCAL_SOURCES)
    for key, url in UNSPLASH_URLS.items():
        out = SOURCE_CACHE / f"{key}.jpg"
        if not out.exists():
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                out.write_bytes(urllib.request.urlopen(req, timeout=12).read())
            except Exception as e:
                print(f"Skip {key}: {e}")
                continue
        paths[key] = out
    return paths


def extract_normalized_hair(img_path: Path, seg, fm):
    if not img_path.exists():
        return None
    rgb = np.array(Image.open(img_path).convert("RGB"))
    h, w = rgb.shape[:2]

    mesh = fm.process(rgb)
    if not mesh.multi_face_landmarks:
        return None
    lm = mesh.multi_face_landmarks[0].landmark

    lt = np.array([lm[127].x * w, lm[127].y * h], dtype=np.float32)
    rt = np.array([lm[356].x * w, lm[356].y * h], dtype=np.float32)
    ft = np.array([lm[10].x * w, lm[10].y * h], dtype=np.float32)
    nose_x = lm[1].x * w
    mid_x = (lt[0] + rt[0]) / 2.0
    temple_dist = float(np.linalg.norm(rt - lt))
    if temple_dist < 30 or abs(nose_x - mid_x) > 0.14 * temple_dist:
        # Reject extreme side profiles
        return None

    mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
    res = seg.segment(mp_img)
    hair_prob = res.confidence_masks[1].numpy_view()

    alpha = np.clip((hair_prob - 0.54) / 0.32, 0.0, 1.0)
    chin_y = int(lm[152].y * h)
    alpha[chin_y:, :] = 0.0
    alpha = cv2.erode(alpha.astype(np.float32), np.ones((3, 3), np.uint8), iterations=1)
    alpha = cv2.GaussianBlur(alpha, (5, 5), 0)

    rgb_clean = rgb.astype(np.float32)
    edge = (alpha > 0.05) & (alpha < 0.85)
    rgb_clean[edge] *= 0.72
    rgba = np.dstack([np.clip(rgb_clean, 0, 255).astype(np.uint8), (alpha * 255).astype(np.uint8)])

    # Orthogonal 3-point affine warp directly into normalized 512x512 skull frame
    t_vec = rt - lt
    t_dist = float(np.linalg.norm(t_vec))
    u_x = t_vec / max(t_dist, 1.0)
    u_y = np.array([u_x[1], -u_x[0]], dtype=np.float32)  # points straight up toward crown
    if u_y[1] > 0:
        u_y = -u_y
    src_crown = ((lt + rt) / 2.0) + u_y * (t_dist * 0.45)

    src_pts = np.float32([lt, rt, src_crown])
    dst_pts = np.float32([SRC_LT, SRC_RT, SRC_CROWN])
    M = cv2.getAffineTransform(src_pts, dst_pts)
    warped = cv2.warpAffine(rgba, M, (SRC_SIZE, SRC_SIZE), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    return warped


def sculpt_unique_style(base_rgba: np.ndarray, style: dict, idx: int) -> np.ndarray:
    """
    Apply style-specific sculptural shaping (crown lift, side fade taper, fringe curve,
    parting, or crop) so all 32 hairstyles are visually distinct.
    """
    out = base_rgba.copy()
    params = style.get("styleParams", {})
    shape = params.get("shape", "classic")
    fade = params.get("fade", "mid")
    volume = float(params.get("volume", 0.5))
    fringe = float(params.get("fringe", 0.15))

    # 1. Crown vertical scaling around temple anchor y=300
    v_scale = 0.82 + volume * 0.36
    if shape == "buzz":
        v_scale = 0.65
    elif shape in ("pompadour", "high_top"):
        v_scale = 1.15 + (idx % 3) * 0.05

    if abs(v_scale - 1.0) > 0.02:
        M_v = np.float32([[1, 0, 0], [0, v_scale, 300.0 * (1.0 - v_scale)]])
        out = cv2.warpAffine(out, M_v, (SRC_SIZE, SRC_SIZE), flags=cv2.INTER_LANCZOS4, borderValue=(0, 0, 0, 0))

    # 2. Horizontal width sculpting (narrower for high fades, wider for flow/curtain/afro)
    h_scale = 0.94 if fade == "high" else 1.06 if shape in ("flow", "curtain", "curly_top", "mullet") else 1.0
    if abs(h_scale - 1.0) > 0.01:
        M_h = np.float32([[h_scale, 0, 256.0 * (1.0 - h_scale)], [0, 1, 0]])
        out = cv2.warpAffine(out, M_h, (SRC_SIZE, SRC_SIZE), flags=cv2.INTER_LANCZOS4, borderValue=(0, 0, 0, 0))

    alpha = out[:, :, 3].astype(np.float32)

    # 3. Fade side-taper alpha shaping
    y_grid = np.linspace(0, 1, SRC_SIZE)[:, None]
    x_grid = np.linspace(-1, 1, SRC_SIZE)[None, :]
    is_side = np.clip((np.abs(x_grid) - 0.36) / 0.22, 0.0, 1.0)
    if fade == "high":
        fade_cut = np.clip(1.0 - (y_grid - 0.38) / 0.12, 0.0, 1.0)
        alpha *= (1.0 - is_side * (1.0 - fade_cut))
    elif fade == "mid":
        fade_cut = np.clip(1.0 - (y_grid - 0.46) / 0.14, 0.0, 1.0)
        alpha *= (1.0 - is_side * (1.0 - fade_cut))

    # 4. Shape-specific forehead/fringe sculpting
    if shape == "curtain":
        # Soft center middle-part notch
        notch = np.exp(-(x_grid ** 2) / 0.008) * np.clip(1.0 - np.abs(y_grid - 0.40) / 0.10, 0.0, 1.0)
        alpha *= (1.0 - 0.75 * notch)
    elif shape == "side_part":
        part_notch = np.exp(-((x_grid + 0.22) ** 2) / 0.004) * np.clip(1.0 - np.abs(y_grid - 0.34) / 0.12, 0.0, 1.0)
        alpha *= (1.0 - 0.7 * part_notch)
    elif shape in ("pompadour", "slick_back", "quiff") and fringe < 0.12:
        # Clean swept-back forehead line above y=292 (0.57 * 512)
        below_line = np.clip((y_grid - 0.57) / 0.04, 0.0, 1.0)
        center_forehead = np.clip(1.0 - (np.abs(x_grid) / 0.35), 0.0, 1.0)
        alpha *= (1.0 - below_line * center_forehead)

    out[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return out


def main():
    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        catalog = json.load(f)

    source_paths = download_sources()
    base_options = mp_tasks.BaseOptions(model_asset_buffer=HAIR_MODEL_PATH.read_bytes())
    options = mp_vision.ImageSegmenterOptions(base_options=base_options, output_confidence_masks=True)

    extracted = {}
    with mp_vision.ImageSegmenter.create_from_options(options) as seg, \
         mp.solutions.face_mesh.FaceMesh(static_image_mode=True, max_num_faces=1) as fm:
        for key, path in source_paths.items():
            warped = extract_normalized_hair(path, seg, fm)
            if warped is not None and np.sum(warped[:, :, 3] > 50) > 1500:
                extracted[key] = warped
                print(f"Extracted valid front-facing base: {key}")

    print(f"Total valid unique photographic bases: {len(extracted)}")
    if not extracted:
        raise RuntimeError("No valid portrait bases extracted.")

    preferred_map = {
        "crop": ["l_crop", "u_fade", "u_drop"],
        "fade_top": ["u_fade", "l_crop", "u_drop"],
        "classic": ["u_ivy", "u_taper", "l_side"],
        "side_part": ["u_side", "u_ivy", "l_side"],
        "pompadour": ["u_pomp", "l_quiff", "u_slick"],
        "quiff": ["l_quiff", "u_pomp", "u_curtain"],
        "spiky": ["u_fade", "l_crop", "u_pomp"],
        "buzz": ["u_buzz", "u_fade", "l_crop"],
        "slick_back": ["u_slick", "u_pomp", "u_side"],
        "curly_top": ["u_curly", "l_quiff", "u_drop"],
        "mullet": ["u_curtain", "l_quiff", "u_curly"],
        "curtain": ["u_curtain", "l_quiff", "u_side"],
        "high_top": ["u_curly", "u_fade", "l_crop"],
        "flow": ["u_curtain", "l_quiff", "u_taper"],
    }

    fallback_keys = list(extracted.keys())
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)

    for idx, style in enumerate(catalog):
        shape = style.get("styleParams", {}).get("shape", "classic")
        candidates = preferred_map.get(shape, fallback_keys)
        chosen_key = next((k for k in candidates if k in extracted), fallback_keys[idx % len(fallback_keys)])
        # Rotate across valid candidates so adjacent styles in same category use different bases
        valid_cands = [k for k in candidates if k in extracted]
        if valid_cands:
            chosen_key = valid_cands[idx % len(valid_cands)]

        sculpted = sculpt_unique_style(extracted[chosen_key], style, idx)
        Image.fromarray(sculpted, mode="RGBA").save(ASSETS_DIR / f"{style['id']}.png")

    print(f"Saved {len(catalog)} unique, de-rotated, skull-normalized hairstyles -> {ASSETS_DIR}")


if __name__ == "__main__":
    main()
