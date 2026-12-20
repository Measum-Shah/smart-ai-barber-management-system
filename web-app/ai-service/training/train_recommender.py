"""
Train RandomForestRegressor hairstyle compatibility scorer across all 32+ styles.
"""
import json
from pathlib import Path
import joblib
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, r2_score

BASE_DIR = Path(__file__).resolve().parent.parent
CATALOG_PATH = BASE_DIR / "data" / "hairstyles_catalog.json"
MODEL_OUT = BASE_DIR / "models" / "style_ranker.pkl"

SHAPES = ["oval", "round", "square", "heart", "oblong", "diamond"]
LENGTH_MAP = {"short": 0, "medium": 1, "long": 2}
MAINT_MAP = {"low": 0, "medium": 1, "high": 2}


def main():
    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        catalog = json.load(f)

    rng = np.random.default_rng(42)
    X, y = [], []

    # Generate 10,000 training pairs across all 32 styles and 6 face shapes
    for _ in range(10000):
        shape_idx = int(rng.integers(0, len(SHAPES)))
        shape_name = SHAPES[shape_idx]
        style = catalog[int(rng.integers(0, len(catalog)))]

        base_affinity = float(style["faceShapes"].get(shape_name, 0.7))
        user_aspect = float(rng.normal(style["idealAspectRatio"], 0.14))
        user_jaw = float(rng.normal(style["idealJawRatio"], 0.08))

        aspect_diff = abs(user_aspect - style["idealAspectRatio"])
        jaw_diff = abs(user_jaw - style["idealJawRatio"])
        target_score = np.clip(base_affinity - 0.35 * aspect_diff - 0.25 * jaw_diff + rng.normal(0, 0.02), 0.1, 1.0)

        X.append([
            user_aspect,
            user_jaw,
            shape_idx,
            style["idealAspectRatio"],
            style["idealJawRatio"],
            LENGTH_MAP.get(style["length"], 1),
            MAINT_MAP.get(style["maintenance"], 1),
            base_affinity,
        ])
        y.append(float(target_score))

    X = np.array(X, dtype=np.float32)
    y = np.array(y, dtype=np.float32)

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    reg = RandomForestRegressor(n_estimators=180, max_depth=12, random_state=42, n_jobs=-1)
    reg.fit(X_train, y_train)

    preds = reg.predict(X_test)
    print(f"Style Ranker (10,000 samples) MAE: {mean_absolute_error(y_test, preds):.4f}, R2: {r2_score(y_test, preds):.4f}")

    MODEL_OUT.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(reg, MODEL_OUT)
    print(f"Saved trained hairstyle ranker -> {MODEL_OUT}")


if __name__ == "__main__":
    main()
