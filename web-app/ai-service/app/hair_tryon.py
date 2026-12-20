"""
Snapchat-style Hair Removal (MediaPipe Hair Segmenter + Background-Isolated Inpainting),
3-Point Affine Skull-Aligned Hair Fitting, and LAB Hair Color / Lighting Transfer.
"""
import base64
import io
import math
from pathlib import Path
from typing import Dict, Any, Optional
import cv2
import numpy as np
from PIL import Image, ImageFilter
import mediapipe as mp
from mediapipe.tasks import python as mp_tasks
from mediapipe.tasks.python import vision as mp_vision
from app.face_features import detect_face_landmarks_multiscale

BASE_DIR = Path(__file__).resolve().parent.parent
HAIR_MODEL_PATH = BASE_DIR / "models" / "hair_segmenter.tflite"
ASSETS_DIR = BASE_DIR / "assets" / "hairstyles"

SRC_LT = np.array([128.0, 300.0], dtype=np.float32)
SRC_RT = np.array([384.0, 300.0], dtype=np.float32)
SRC_CROWN = np.array([256.0, 300.0 - 256.0 * 0.45], dtype=np.float32)

# Target LAB (L, a, b) OpenCV values [0..255] for hair dye colors
HAIR_COLOR_LAB = {
    "jet_black": (28.0, 128.0, 128.0),
    "dark_espresso": (46.0, 132.0, 138.0),
    "chestnut_brown": (78.0, 138.0, 152.0),
    "ash_blonde": (162.0, 125.0, 148.0),
    "platinum_silver": (190.0, 127.0, 124.0),
    "burgundy": (66.0, 162.0, 136.0),
    "copper_auburn": (96.0, 154.0, 166.0),
}

# Per-style vertical forehead adjustment in units of forehead_h (+ = higher, - = lower)
STYLE_Y_ADJUST = {
    "edgar-textured-crop": -0.22,
    "caesar-cut-fade": -0.18,
    "textured-french-crop": -0.18,
    "mid-drop-fade": -0.18,
    "high-top-fade": -0.16,
    "military-high-and-tight": -0.22,
    "buzz-cut-razor-lineup": -0.22,
    "temple-fade-waves": -0.16,
    "executive-contour": -0.12,
    "classic-side-part": -0.10,
    "razor-part-low-fade": -0.10,
    "side-swept-taper": -0.10,
    "long-layered-bro-flow": 0.18,
    "low-taper-fade": 0.18,
    "classic-scissor-gentleman": 0.16,
    "ivy-league-crew": 0.16,
    "wolf-cut-shag": 0.16,
    "curtain-bangs-flow": 0.14,
    "afro-taper-lineup": 0.12,
    "messy-textured-quiff": 0.12,
    "modern-pompadour": 0.12,
    "shaggy-crop-low-fade": 0.08,
}

_CACHED_SEGMENTER = None
_CACHED_FACE_MESH = None


def _get_segmenter():
    global _CACHED_SEGMENTER
    if _CACHED_SEGMENTER is None and HAIR_MODEL_PATH.exists():
        base_options = mp_tasks.BaseOptions(model_asset_buffer=HAIR_MODEL_PATH.read_bytes())
        options = mp_vision.ImageSegmenterOptions(
            base_options=base_options,
            output_category_mask=True,
        )
        _CACHED_SEGMENTER = mp_vision.ImageSegmenter.create_from_options(options)
    return _CACHED_SEGMENTER


def _get_face_mesh():
    global _CACHED_FACE_MESH
    if _CACHED_FACE_MESH is None:
        _CACHED_FACE_MESH = mp.solutions.face_mesh.FaceMesh(
            static_image_mode=True,
            max_num_faces=1,
            min_detection_confidence=0.5,
        )
    return _CACHED_FACE_MESH


def _build_face_protection_mask(landmarks, w: int, h: int) -> np.ndarray:
    face_oval_idx = [
        10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
        397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
        172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
    ]
    pts = np.array([[int(landmarks[i].x * w), int(landmarks[i].y * h)] for i in face_oval_idx], dtype=np.int32)
    mask = np.zeros((h, w), dtype=np.uint8)
    cv2.fillConvexPoly(mask, pts, 255)
    return mask


def _segment_hair_mask(rgb_np: np.ndarray) -> np.ndarray:
    h, w = rgb_np.shape[:2]
    segmenter = _get_segmenter()
    if segmenter is None:
        return np.zeros((h, w), dtype=np.uint8)

    mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_np)
    result = segmenter.segment(mp_image)
    cat_mask = result.category_mask.numpy_view()
    return ((cat_mask == 1).astype(np.uint8)) * 255


def _apply_hair_color_and_lighting(
    hair_rgba: np.ndarray,
    target_rgb: np.ndarray,
    hair_mask: np.ndarray,
    hair_color: str = "natural",
) -> np.ndarray:
    alpha = hair_rgba[:, :, 3]
    visible = alpha > 40
    if not np.any(visible):
        return hair_rgba

    hair_bgr = cv2.cvtColor(hair_rgba[:, :, :3], cv2.COLOR_RGB2BGR)
    hair_lab = cv2.cvtColor(hair_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)

    cur_pixels = hair_lab[visible]
    cur_mean = np.mean(cur_pixels, axis=0)
    cur_std = np.maximum(np.std(cur_pixels, axis=0), 8.0)

    if hair_color in HAIR_COLOR_LAB:
        target_l, target_a, target_b = HAIR_COLOR_LAB[hair_color]
        matched_lab = hair_lab.copy()
        # Preserve natural strand luminance variation centered at target L, with vivid target chroma
        matched_lab[:, :, 0] = (hair_lab[:, :, 0] - cur_mean[0]) * 0.55 + target_l
        matched_lab[:, :, 1] = (hair_lab[:, :, 1] - cur_mean[1]) * 0.15 + target_a
        matched_lab[:, :, 2] = (hair_lab[:, :, 2] - cur_mean[2]) * 0.15 + target_b
    else:
        if np.any(hair_mask > 0):
            src_bgr = cv2.cvtColor(target_rgb, cv2.COLOR_RGB2BGR)
            src_lab = cv2.cvtColor(src_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
            ref_pixels = src_lab[hair_mask > 0]
        else:
            ref_pixels = np.array([[42.0, 128.0, 130.0]], dtype=np.float32)

        ref_mean = np.mean(ref_pixels, axis=0)
        ref_mean[0] = max(ref_mean[0], 52.0)  # Keep strands visible even on dark webcam shots
        ref_std = np.maximum(np.std(ref_pixels, axis=0), 10.0)
        matched_lab = hair_lab.copy()
        for ch in range(3):
            transferred = ((hair_lab[:, :, ch] - cur_mean[ch]) * (ref_std[ch] / cur_std[ch])) + ref_mean[ch]
            matched_lab[:, :, ch] = 0.65 * transferred + 0.35 * hair_lab[:, :, ch]

    matched_lab = np.clip(matched_lab, 0, 255).astype(np.uint8)
    matched_rgb = cv2.cvtColor(cv2.cvtColor(matched_lab, cv2.COLOR_LAB2BGR), cv2.COLOR_BGR2RGB)
    return np.dstack([matched_rgb, alpha])


def apply_hairstyle_tryon(
    image_bytes: bytes,
    style_id: str,
    hair_color: str = "natural",
    scale_override: float = 1.0,
    offset_x_pct: float = 0.0,
    offset_y_pct: float = 0.0,
    tilt_override: float = 0.0,
    face_roi: Optional[Dict[str, float]] = None,
) -> Dict[str, Any]:
    pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    rgb_np = np.array(pil_img)
    h, w = rgb_np.shape[:2]

    asset_path = ASSETS_DIR / f"{style_id}.png"
    if not asset_path.exists():
        raise FileNotFoundError(f"Hairstyle asset not found: {style_id}")

    fm = _get_face_mesh()
    lm, _ = detect_face_landmarks_multiscale(rgb_np, fm, face_roi)
    if not lm:
        raise ValueError("No face detected in portrait for try-on compositing.")

    # Step 1 & 2: Ear-safe, background-isolated hair removal
    hair_mask = _segment_hair_mask(rgb_np)
    face_mask = _build_face_protection_mask(lm, w, h)

    # Protect ears completely with smooth elliptical ear masks (no horizontal rectangle seam)
    ear_protect = face_mask.copy()
    temple_y = int(max(lm[127].y, lm[356].y) * h)
    cheek_lx = int(lm[234].x * w)
    cheek_rx = int(lm[454].x * w)
    t_w = max(cheek_rx - cheek_lx, 40)
    chin_y = int(lm[152].y * h)
    ear_cy = int((temple_y + chin_y) * 0.48)
    ear_rx = max(14, int(t_w * 0.22))
    ear_ry = max(22, int((chin_y - temple_y) * 0.42))
    cv2.ellipse(ear_protect, (max(0, cheek_lx - int(t_w * 0.14)), ear_cy), (ear_rx, ear_ry), 0, 0, 360, 255, -1)
    cv2.ellipse(ear_protect, (min(w, cheek_rx + int(t_w * 0.14)), ear_cy), (ear_rx, ear_ry), 0, 0, 360, 255, -1)
    ear_top_y = max(0, temple_y - int(t_w * 0.08))

    dilated_hair = cv2.dilate(hair_mask, np.ones((3, 3), np.uint8), iterations=1)
    erase_mask = cv2.bitwise_and(dilated_hair, cv2.bitwise_not(ear_protect))

    bgr_np = cv2.cvtColor(rgb_np, cv2.COLOR_RGB2BGR)
    if np.any(erase_mask > 0):
        # Upper forehead zone ONLY above ear_top_y
        forehead_zone = cv2.dilate(face_mask, np.ones((21, 21), np.uint8), iterations=1)
        forehead_zone[ear_top_y:, :] = ear_protect[ear_top_y:, :]
        inner_erase = cv2.bitwise_and(erase_mask, forehead_zone)
        outer_erase = cv2.bitwise_and(erase_mask, cv2.bitwise_not(forehead_zone))

        # Sample user's center forehead skin color
        ft_y = int(lm[10].y * h)
        brow_y = int(lm[9].y * h)
        fx = int(lm[10].x * w)
        fy1, fy2 = max(0, min(ft_y, brow_y)), min(h, max(ft_y, brow_y))
        patch = bgr_np[fy1:fy2, max(0, fx - 12):min(w, fx + 12)]
        skin_color = (
            np.median(patch.reshape(-1, 3), axis=0).astype(np.uint8)
            if patch.size > 0
            else np.array([150, 175, 205], dtype=np.uint8)
        )

        # Sample outer background color
        outer_ring = cv2.bitwise_and(
            cv2.dilate(erase_mask, np.ones((25, 25), np.uint8), iterations=1),
            cv2.bitwise_not(cv2.bitwise_or(erase_mask, forehead_zone)),
        )
        bg_color = (
            np.median(bgr_np[outer_ring > 0], axis=0).astype(np.uint8)
            if np.any(outer_ring > 0)
            else np.array([180, 180, 180], dtype=np.uint8)
        )

        # Crisp, zero-blur background fill outside ear_protect, and skin fill on upper forehead
        bg_source = bgr_np.copy()
        bg_source[forehead_zone > 0] = bg_color
        bg_source[ear_protect > 0] = bg_color
        outer_inpaint = cv2.inpaint(bg_source, outer_erase, inpaintRadius=5, flags=cv2.INPAINT_TELEA)
        outer_inpaint = (0.75 * bg_color.astype(np.float32) + 0.25 * outer_inpaint.astype(np.float32)).astype(np.uint8)

        skin_source = bgr_np.copy()
        skin_source[cv2.bitwise_not(face_mask) > 0] = skin_color
        inner_inpaint = cv2.inpaint(skin_source, inner_erase, inpaintRadius=3, flags=cv2.INPAINT_NS)

        clean_bgr = bgr_np.copy()
        outer_mask_f = (outer_erase > 0)[..., None].astype(np.float32)
        inner_mask_f = (inner_erase > 0)[..., None].astype(np.float32)
        clean_bgr = (outer_inpaint * outer_mask_f + clean_bgr * (1.0 - outer_mask_f)).astype(np.uint8)
        clean_bgr = (inner_inpaint * inner_mask_f + clean_bgr * (1.0 - inner_mask_f)).astype(np.uint8)
    else:
        clean_bgr = bgr_np

    # Step 3: Forehead-hairline-anchored 3-point skull-aligned affine warp
    hair_rgba = np.array(Image.open(asset_path).convert("RGBA"))
    hair_rgba = _apply_hair_color_and_lighting(hair_rgba, rgb_np, hair_mask, hair_color)

    # Measure actual horizontal center, width, and center-front hairline Y in this 512x512 asset
    alpha_mask = hair_rgba[:, :, 3] > 40
    upper_ys, upper_xs = np.where(alpha_mask[:300, :])
    if len(upper_xs) > 0:
        src_cx = float((upper_xs.min() + upper_xs.max()) / 2.0)
        src_half_w = float(max((upper_xs.max() - upper_xs.min()) * 0.42, 95.0))
    else:
        src_cx = 256.0
        src_half_w = 128.0

    cx_i = int(np.clip(round(src_cx), 20, 491))
    center_alpha = hair_rgba[:, cx_i - 20 : cx_i + 20, 3]
    ys = np.where(center_alpha > 40)[0]
    src_hairline_y = float(np.clip(ys.max(), 75, 225)) if len(ys) > 0 else 150.0

    src_lt = np.array([src_cx - src_half_w, src_hairline_y], dtype=np.float32)
    src_rt = np.array([src_cx + src_half_w, src_hairline_y], dtype=np.float32)
    src_crown = np.array([src_cx, src_hairline_y - src_half_w * 0.90], dtype=np.float32)

    dst_lt_lm = np.array([lm[127].x * w, lm[127].y * h], dtype=np.float32)
    dst_rt_lm = np.array([lm[356].x * w, lm[356].y * h], dtype=np.float32)
    t_vec = dst_rt_lm - dst_lt_lm
    t_dist = float(np.linalg.norm(t_vec))
    u_x = t_vec / max(t_dist, 1.0)
    u_y = np.array([u_x[1], -u_x[0]], dtype=np.float32)
    if u_y[1] > 0:
        u_y = -u_y

    forehead_top = np.array([lm[10].x * w, lm[10].y * h], dtype=np.float32)
    brow_mid = np.array([lm[9].x * w, lm[9].y * h], dtype=np.float32)
    forehead_h = float(np.linalg.norm(brow_mid - forehead_top))

    # Seat the front hairline at the natural human hairline with per-style calibration
    y_adj = STYLE_Y_ADJUST.get(style_id, 0.06)
    center = forehead_top + u_y * (forehead_h * y_adj)
    dst_lt = center - u_x * (t_dist * 0.50)
    dst_rt = center + u_x * (t_dist * 0.50)
    dst_crown = center + u_y * (t_dist * 0.45)

    dx = (offset_x_pct / 100.0) * w
    dy = (offset_y_pct / 100.0) * h

    def transform_pt(p: np.ndarray) -> np.ndarray:
        v = (p - center) * scale_override
        if abs(tilt_override) > 0.1:
            rad = math.radians(tilt_override)
            c, s = math.cos(rad), math.sin(rad)
            v = np.array([v[0] * c - v[1] * s, v[0] * s + v[1] * c], dtype=np.float32)
        return center + v + np.array([dx, dy], dtype=np.float32)

    dst_pts = np.float32([transform_pt(dst_lt), transform_pt(dst_rt), transform_pt(dst_crown)])
    src_pts = np.float32([src_lt, src_rt, src_crown])

    M = cv2.getAffineTransform(src_pts, dst_pts)
    warped_hair = cv2.warpAffine(
        hair_rgba,
        M,
        (w, h),
        flags=cv2.INTER_LANCZOS4,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=(0, 0, 0, 0),
    )

    # Soft hairline shadow
    warped_pil = Image.fromarray(warped_hair, mode="RGBA")
    shadow_alpha = warped_pil.split()[3].point(lambda a: int(a * 0.22)).filter(ImageFilter.GaussianBlur(6))
    shadow_img = Image.new("RGBA", (w, h), (10, 8, 8, 255))
    shadow_img.putalpha(shadow_alpha)

    composite_pil = Image.fromarray(cv2.cvtColor(clean_bgr, cv2.COLOR_BGR2RGB)).convert("RGBA")
    shadow_shifted = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    shadow_shifted.paste(shadow_img, (0, 3), shadow_img)
    composite_pil = Image.alpha_composite(composite_pil, shadow_shifted)
    final_pil = Image.alpha_composite(composite_pil, warped_pil).convert("RGB")

    buf = io.BytesIO()
    final_pil.save(buf, format="JPEG", quality=92)
    b64_img = base64.b64encode(buf.getvalue()).decode("ascii")

    return {
        "styleId": style_id,
        "hairColor": hair_color,
        "hairRemoved": bool(np.any(erase_mask > 0)),
        "compositeDataUrl": f"data:image/jpeg;base64,{b64_img}",
    }
