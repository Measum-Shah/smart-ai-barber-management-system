import math
from typing import Dict, Any, Optional, Tuple
import cv2
import numpy as np
import mediapipe as mp

FACE_SHAPES = ["oval", "round", "square", "heart", "oblong", "diamond"]


class _MappedLandmark:
    def __init__(self, x: float, y: float, z: float = 0.0):
        self.x = x
        self.y = y
        self.z = z


def detect_face_landmarks_multiscale(
    rgb_np: np.ndarray,
    face_mesh,
    face_roi: Optional[Dict[str, float]] = None,
):
    """
    Locate face landmarks robustly even when the user is far away, using:
    1) Manual face_roi crop if supplied,
    2) Full-frame FaceMesh,
    3) MediaPipe full-range FaceDetection (5m) + OpenCV Haar Cascade crop-and-zoom.
    Returns (landmarks_list, face_count) in normalized [0..1] full-image coordinates.
    """
    h, w = rgb_np.shape[:2]

    def run_on_crop(x1: int, y1: int, x2: int, y2: int):
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(w, x2), min(h, y2)
        if x2 - x1 < 30 or y2 - y1 < 30:
            return None
        crop = rgb_np[y1:y2, x1:x2]
        cw, ch = x2 - x1, y2 - y1
        # Upscale small/far crops so FaceMesh gets crisp resolution
        if min(cw, ch) < 320:
            scale = 320.0 / min(cw, ch)
            crop_in = cv2.resize(crop, (int(cw * scale), int(ch * scale)), interpolation=cv2.INTER_CUBIC)
        else:
            crop_in = crop
        res = face_mesh.process(crop_in)
        if not res.multi_face_landmarks:
            return None
        mapped = [
            _MappedLandmark(
                x=(x1 + p.x * cw) / w,
                y=(y1 + p.y * ch) / h,
                z=p.z,
            )
            for p in res.multi_face_landmarks[0].landmark
        ]
        return mapped

    # 1. Explicit manual face ROI from user crop border
    if face_roi and face_roi.get("width", 0) > 0.02 and face_roi.get("height", 0) > 0.02:
        rx = float(face_roi["x"])
        ry = float(face_roi["y"])
        rw = float(face_roi["width"])
        rh = float(face_roi["height"])
        pad_x = rw * 0.25
        pad_y = rh * 0.25
        mapped = run_on_crop(
            int((rx - pad_x) * w),
            int((ry - pad_y) * h),
            int((rx + rw + pad_x) * w),
            int((ry + rh + pad_y) * h),
        )
        if mapped:
            return mapped, 1

    # 2. Standard full-frame FaceMesh
    full_res = face_mesh.process(rgb_np)
    if full_res.multi_face_landmarks:
        return full_res.multi_face_landmarks[0].landmark, len(full_res.multi_face_landmarks)

    # 3. Far-away fallback: MediaPipe Full-Range FaceDetection (model_selection=1)
    with mp.solutions.face_detection.FaceDetection(model_selection=1, min_detection_confidence=0.3) as fd:
        det_res = fd.process(rgb_np)
        if det_res.detections:
            bb = det_res.detections[0].location_data.relative_bounding_box
            pad_x, pad_y = bb.width * 0.35, bb.height * 0.45
            mapped = run_on_crop(
                int((bb.xmin - pad_x) * w),
                int((bb.ymin - pad_y) * h),
                int((bb.xmin + bb.width + pad_x) * w),
                int((bb.ymin + bb.height + pad_y) * h),
            )
            if mapped:
                return mapped, len(det_res.detections)

    # 4. OpenCV Haar Cascade fallback for small/distant faces
    gray = cv2.cvtColor(rgb_np, cv2.COLOR_RGB2GRAY)
    cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    faces = cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=4, minSize=(28, 28))
    if len(faces) > 0:
        fx, fy, fw, fh = max(faces, key=lambda r: r[2] * r[3])
        pad_x, pad_y = int(fw * 0.35), int(fh * 0.45)
        mapped = run_on_crop(fx - pad_x, fy - pad_y, fx + fw + pad_x, fy + fh + pad_y)
        if mapped:
            return mapped, len(faces)

    return None, 0


def extract_7_geometric_ratios(landmarks, img_w: int, img_h: int) -> Tuple[np.ndarray, Dict[str, Any]]:
    """
    Compute 7 scale-invariant geometric facial ratios from MediaPipe 468 Face Mesh landmarks,
    plus normalized anchor points for hair compositing.
    """
    def pt(idx: int) -> Tuple[float, float]:
        p = landmarks[idx]
        return p.x * img_w, p.y * img_h

    def dist(a: Tuple[float, float], b: Tuple[float, float]) -> float:
        return math.hypot(b[0] - a[0], b[1] - a[1])

    forehead_top = pt(10)
    chin_bottom = pt(152)
    left_cheek = pt(234)
    right_cheek = pt(454)
    left_temple = pt(54)
    right_temple = pt(284)
    left_jaw = pt(172)
    right_jaw = pt(397)
    left_chin = pt(149)
    right_chin = pt(378)
    brow_mid = pt(9)
    nose_base = pt(2)

    face_length = max(dist(forehead_top, chin_bottom), 1.0)
    cheek_width = max(dist(left_cheek, right_cheek), 1.0)
    forehead_width = max(dist(left_temple, right_temple), 1.0)
    jaw_width = max(dist(left_jaw, right_jaw), 1.0)
    chin_width = max(dist(left_chin, right_chin), 1.0)

    # 7 scale-invariant ratios
    r1_length_to_width = face_length / cheek_width
    r2_forehead_to_jaw = forehead_width / jaw_width
    r3_cheek_to_jaw = cheek_width / jaw_width
    r4_chin_to_jaw = chin_width / jaw_width
    r5_forehead_to_cheek = forehead_width / cheek_width
    r6_upper_third = dist(forehead_top, brow_mid) / face_length
    r7_lower_third = dist(nose_base, chin_bottom) / face_length

    features = np.array(
        [
            r1_length_to_width,
            r2_forehead_to_jaw,
            r3_cheek_to_jaw,
            r4_chin_to_jaw,
            r5_forehead_to_cheek,
            r6_upper_third,
            r7_lower_third,
        ],
        dtype=np.float32,
    )

    dx = right_temple[0] - left_temple[0]
    dy = right_temple[1] - left_temple[1]
    tilt_deg = round(math.degrees(math.atan2(dy, max(abs(dx), 1e-3) * (1 if dx >= 0 else -1))), 2)

    anchors = {
        "foreheadTop": {"x": round(landmarks[10].x, 4), "y": round(landmarks[10].y, 4)},
        "leftTemple": {"x": round(landmarks[127].x, 4), "y": round(landmarks[127].y, 4)},
        "rightTemple": {"x": round(landmarks[356].x, 4), "y": round(landmarks[356].y, 4)},
        "leftCheek": {"x": round(landmarks[234].x, 4), "y": round(landmarks[234].y, 4)},
        "rightCheek": {"x": round(landmarks[454].x, 4), "y": round(landmarks[454].y, 4)},
        "chinBottom": {"x": round(landmarks[152].x, 4), "y": round(landmarks[152].y, 4)},
        "tiltDegrees": tilt_deg,
        "ratios": {
            "lengthToWidth": round(float(r1_length_to_width), 3),
            "foreheadToJaw": round(float(r2_forehead_to_jaw), 3),
            "cheekToJaw": round(float(r3_cheek_to_jaw), 3),
            "chinToJaw": round(float(r4_chin_to_jaw), 3),
        },
    }

    return features, anchors
