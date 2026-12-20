"""
Extract real photographic hair RGBA cutouts from studio portraits using MediaPipe
Hair Segmenter + Face Mesh, normalized to a 512x512 anchor frame.
"""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
import mediapipe as mp
from mediapipe.tasks import python as mp_tasks
from mediapipe.tasks.python import vision as mp_vision

BASE_DIR = Path(__file__).resolve().parent.parent
HAIR_MODEL_PATH = BASE_DIR / "models" / "hair_segmenter.tflite"
ASSETS_DIR = BASE_DIR / "assets" / "hairstyles"

# Map source studio portraits to matching style IDs
SOURCE_PORTRAITS = [
    (
        Path(r"E:\Babar AI\web-app\client\public\images\hairstyles\textured-french-crop.jpg"),
        [
            "textured-french-crop", "high-skin-fade", "mid-drop-fade", "caesar-cut-fade",
            "edgar-textured-crop", "shaggy-crop-low-fade", "tapered-curly-fringe",
            "buzz-cut-razor-lineup", "military-high-and-tight", "temple-fade-waves",
        ],
    ),
    (
        Path(r"E:\Babar AI\web-app\client\public\images\hairstyles\classic-side-part.jpg"),
        [
            "classic-side-part", "low-taper-fade", "ivy-league-crew", "executive-contour",
            "razor-part-low-fade", "side-swept-taper", "classic-scissor-gentleman",
            "modern-pompadour", "slick-back-undercut", "disconnected-pomp-fade",
            "spiky-textured-cut", "faux-hawk-taper",
        ],
    ),
    (
        Path(r"E:\Babar AI\web-app\client\public\images\hairstyles\messy-textured-quiff.jpg"),
        [
            "messy-textured-quiff", "wavy-brush-up", "textured-blowout-taper",
            "long-layered-bro-flow", "curtain-bangs-flow", "wolf-cut-shag",
            "burst-fade-mullet", "curly-top-high-fade", "afro-taper-lineup",
            "high-top-fade",
        ],
    ),
]


def extract_hair_cutout(img_path: Path, out_size: int = 512) -> Image.Image:
    pil_img = Image.open(img_path).convert("RGB")
    rgb = np.array(pil_img)
    h, w = rgb.shape[:2]

    base_options = mp_tasks.BaseOptions(model_asset_buffer=HAIR_MODEL_PATH.read_bytes())
    options = mp_vision.ImageSegmenterOptions(base_options=base_options, output_confidence_masks=True)
    mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)

    with mp_vision.ImageSegmenter.create_from_options(options) as seg:
        res = seg.segment(mp_image)
        # Index 1 confidence mask is hair probability [0..1]
        hair_prob = res.confidence_masks[1].numpy_view()

    with mp.solutions.face_mesh.FaceMesh(static_image_mode=True, max_num_faces=1) as fm:
        mesh = fm.process(rgb)
    lm = mesh.multi_face_landmarks[0].landmark

    lt = np.array([lm[127].x * w, lm[127].y * h])
    rt = np.array([lm[356].x * w, lm[356].y * h])
    ft = np.array([lm[10].x * w, lm[10].y * h])

    temple_dist = float(np.linalg.norm(rt - lt))
    # Tight hair-only threshold + halo decontamination on boundary pixels
    alpha = np.clip((hair_prob - 0.54) / 0.32, 0.0, 1.0)
    chin_y = int(lm[152].y * h)
    alpha[chin_y:, :] = 0.0
    alpha = cv2.erode(alpha.astype(np.float32), np.ones((3, 3), np.uint8), iterations=1)
    alpha = cv2.GaussianBlur(alpha, (5, 5), 0)

    # Darken semi-transparent edge pixels slightly to eliminate bright studio-background halo
    rgb_clean = rgb.astype(np.float32)
    edge_band = (alpha > 0.05) & (alpha < 0.85)
    rgb_clean[edge_band] *= 0.72
    rgba = np.dstack([np.clip(rgb_clean, 0, 255).astype(np.uint8), (alpha * 255).astype(np.uint8)])

    # Normalize so temple_dist == out_size / 1.92 and foreheadTop == (out_size/2, out_size*0.40)
    scale = (out_size / 1.92) / max(temple_dist, 1.0)
    new_w, new_h = int(w * scale), int(h * scale)
    rgba_resized = Image.fromarray(rgba, mode="RGBA").resize((new_w, new_h), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (out_size, out_size), (0, 0, 0, 0))
    paste_x = int(out_size / 2 - ft[0] * scale)
    paste_y = int(out_size * 0.40 - ft[1] * scale)
    canvas.paste(rgba_resized, (paste_x, paste_y), rgba_resized)
    return canvas


def main():
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    count = 0
    for src_path, style_ids in SOURCE_PORTRAITS:
        if not src_path.exists():
            continue
        cutout = extract_hair_cutout(src_path)
        for sid in style_ids:
            cutout.save(ASSETS_DIR / f"{sid}.png")
            count += 1
    print(f"Extracted and saved {count} real photographic hair cutouts -> {ASSETS_DIR}")


if __name__ == "__main__":
    main()
