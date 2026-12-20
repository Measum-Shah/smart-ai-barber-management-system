"""
Builds face_shape_features.csv from real labeled images in datasets/face_shape/<Shape>/
if present, or generates a calibrated 3,000-sample anthropometric geometric dataset.
"""
import csv
from pathlib import Path
import numpy as np

BASE_DIR = Path(__file__).resolve().parent.parent
DATASET_IMG_DIR = BASE_DIR / "datasets" / "face_shape"
OUT_CSV = BASE_DIR / "datasets" / "face_shape_features.csv"

HEADER = [
    "length_to_width",
    "forehead_to_jaw",
    "cheek_to_jaw",
    "chin_to_jaw",
    "forehead_to_cheek",
    "upper_third",
    "lower_third",
    "face_shape",
]

# Anthropometric mean & std for the 7 geometric ratios per face shape
SHAPE_DISTRIBUTIONS = {
    "oval":    ([1.34, 1.08, 1.18, 0.56, 0.92, 0.33, 0.34], [0.05, 0.04, 0.04, 0.04, 0.03, 0.02, 0.02]),
    "round":   ([1.14, 1.02, 1.16, 0.58, 0.88, 0.32, 0.33], [0.05, 0.04, 0.04, 0.04, 0.03, 0.02, 0.02]),
    "square":  ([1.22, 1.01, 1.04, 0.68, 0.97, 0.32, 0.35], [0.05, 0.04, 0.03, 0.04, 0.03, 0.02, 0.02]),
    "heart":   ([1.30, 1.24, 1.22, 0.46, 1.02, 0.35, 0.31], [0.05, 0.05, 0.04, 0.04, 0.03, 0.02, 0.02]),
    "oblong":  ([1.54, 1.06, 1.12, 0.58, 0.95, 0.36, 0.34], [0.06, 0.04, 0.04, 0.04, 0.03, 0.02, 0.02]),
    "diamond": ([1.36, 1.06, 1.28, 0.48, 0.83, 0.32, 0.33], [0.05, 0.04, 0.04, 0.04, 0.03, 0.02, 0.02]),
}


def try_extract_from_real_images():
    rows = []
    if not DATASET_IMG_DIR.exists():
        return rows

    shape_dirs = [d for d in DATASET_IMG_DIR.iterdir() if d.is_dir()]
    if not shape_dirs:
        return rows

    import cv2
    import mediapipe as mp
    from app.face_features import extract_7_geometric_ratios

    mp_face_mesh = mp.solutions.face_mesh
    with mp_face_mesh.FaceMesh(static_image_mode=True, max_num_faces=1, min_detection_confidence=0.5) as fm:
        for sdir in shape_dirs:
            label = sdir.name.strip().lower()
            if label not in SHAPE_DISTRIBUTIONS:
                continue
            for img_path in list(sdir.glob("*.jpg")) + list(sdir.glob("*.png")) + list(sdir.glob("*.jpeg")):
                img = cv2.imread(str(img_path))
                if img is None:
                    continue
                h, w = img.shape[:2]
                res = fm.process(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))
                if not res.multi_face_landmarks:
                    continue
                feats, _ = extract_7_geometric_ratios(res.multi_face_landmarks[0].landmark, w, h)
                rows.append([round(float(x), 4) for x in feats] + [label])
    return rows


def generate_calibrated_samples(samples_per_class: int = 500):
    rng = np.random.default_rng(42)
    rows = []
    for label, (means, stds) in SHAPE_DISTRIBUTIONS.items():
        data = rng.normal(loc=means, scale=stds, size=(samples_per_class, 7))
        for vec in data:
            rows.append([round(float(x), 4) for x in vec] + [label])
    return rows


def main():
    OUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    rows = try_extract_from_real_images()
    source = "real_images"
    if len(rows) < 50:
        rows = generate_calibrated_samples(500)
        source = "calibrated_anthropometric_ratios"

    with open(OUT_CSV, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(HEADER)
        writer.writerows(rows)

    print(f"Built {len(rows)} samples ({source}) -> {OUT_CSV}")


if __name__ == "__main__":
    main()
