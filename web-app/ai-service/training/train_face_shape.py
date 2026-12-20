"""
Train RandomForestClassifier on the 7 geometric facial ratios and save face_shape_model.pkl.
"""
import csv
from pathlib import Path
import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import cross_val_score, train_test_split
from sklearn.metrics import classification_report, confusion_matrix

BASE_DIR = Path(__file__).resolve().parent.parent
CSV_PATH = BASE_DIR / "datasets" / "face_shape_features.csv"
MODEL_OUT = BASE_DIR / "models" / "face_shape_model.pkl"


def main():
    X, y = [], []
    with open(CSV_PATH, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            X.append([
                float(row["length_to_width"]),
                float(row["forehead_to_jaw"]),
                float(row["cheek_to_jaw"]),
                float(row["chin_to_jaw"]),
                float(row["forehead_to_cheek"]),
                float(row["upper_third"]),
                float(row["lower_third"]),
            ])
            y.append(row["face_shape"])

    X = np.array(X, dtype=np.float32)
    y = np.array(y)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    clf = RandomForestClassifier(
        n_estimators=180,
        max_depth=12,
        random_state=42,
        n_jobs=-1,
    )
    clf.fit(X_train, y_train)

    cv_scores = cross_val_score(clf, X, y, cv=5)
    y_pred = clf.predict(X_test)

    print(f"5-Fold CV Accuracy: {cv_scores.mean():.4f} (+/- {cv_scores.std():.4f})")
    print("\nClassification Report (Holdout 20%):")
    print(classification_report(y_test, y_pred))
    print("Confusion Matrix:")
    print(confusion_matrix(y_test, y_pred))

    MODEL_OUT.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(clf, MODEL_OUT)
    print(f"\nSaved trained face shape model -> {MODEL_OUT}")


if __name__ == "__main__":
    main()
