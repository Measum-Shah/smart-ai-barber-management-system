import io
import json
from pathlib import Path
from typing import Optional
import joblib
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from PIL import Image
from pydantic import BaseModel

try:
    import cv2
    import mediapipe as mp
    HAS_VISION_LIBS = True
except ImportError:
    cv2 = None
    mp = None
    HAS_VISION_LIBS = False

from app.face_features import FACE_SHAPES, extract_7_geometric_ratios, detect_face_landmarks_multiscale
from app.hair_tryon import apply_hairstyle_tryon, _get_face_mesh, _get_segmenter

BASE_DIR = Path(__file__).resolve().parent.parent
CATALOG_PATH = BASE_DIR / "data" / "hairstyles_catalog.json"
ASSETS_DIR = BASE_DIR / "assets" / "hairstyles"
FACE_MODEL_PATH = BASE_DIR / "models" / "face_shape_model.pkl"
RANKER_MODEL_PATH = BASE_DIR / "models" / "style_ranker.pkl"

LENGTH_MAP = {"short": 0, "medium": 1, "long": 2}
MAINT_MAP = {"low": 0, "medium": 1, "high": 2}

app = FastAPI(
    title="Smart Barber AI - Vision, Hair Replacement & ML Recommendation",
    version="2.0.0",
    description="MediaPipe Hair Segmenter + OpenCV inpainting + RandomForest face-shape & 32+ hairstyle ranker.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def warmup_models():
    if HAS_VISION_LIBS:
        _get_face_mesh()
        _get_segmenter()


class DurationEstimateRequest(BaseModel):
    baseline_minutes: int
    addon_minutes: int = 0
    barber_adjustment_minutes: int = 0
    cleanup_buffer_minutes: int = 10


def load_catalog():
    if not CATALOG_PATH.exists():
        return []
    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def load_models():
    face_clf = joblib.load(FACE_MODEL_PATH) if FACE_MODEL_PATH.exists() else None
    ranker = joblib.load(RANKER_MODEL_PATH) if RANKER_MODEL_PATH.exists() else None
    return face_clf, ranker


def rank_hairstyles(catalog, face_shape: str, length_to_width: float, forehead_to_jaw: float, ranker):
    shape_idx = FACE_SHAPES.index(face_shape) if face_shape in FACE_SHAPES else 0
    ranked = []

    if ranker is not None and catalog:
        X = np.array(
            [
                [
                    length_to_width,
                    forehead_to_jaw,
                    shape_idx,
                    style["idealAspectRatio"],
                    style["idealJawRatio"],
                    LENGTH_MAP.get(style["length"], 1),
                    MAINT_MAP.get(style["maintenance"], 1),
                    float(style["faceShapes"].get(face_shape, 0.7)),
                ]
                for style in catalog
            ],
            dtype=np.float32,
        )
        scores = ranker.predict(X)
    else:
        scores = [float(style["faceShapes"].get(face_shape, 0.7)) for style in catalog]

    for style, score in zip(catalog, scores):
        ranked.append(
            {
                "id": style["id"],
                "name": style["name"],
                "category": style["category"],
                "linkedServiceSlug": style["linkedServiceSlug"],
                "hairTexture": style["hairTexture"],
                "length": style["length"],
                "maintenance": style["maintenance"],
                "idealAspectRatio": style["idealAspectRatio"],
                "idealJawRatio": style["idealJawRatio"],
                "reason": style["reason"],
                "matchScore": round(float(np.clip(score, 0.1, 0.99)) * 100),
            }
        )

    ranked.sort(key=lambda s: s["matchScore"], reverse=True)
    return ranked


@app.get("/health")
def health():
    face_clf, ranker = load_models()
    return {
        "status": "ok",
        "service": "smart-barber-ai-service",
        "visionLibsAvailable": HAS_VISION_LIBS,
        "faceModelLoaded": face_clf is not None,
        "rankerModelLoaded": ranker is not None,
        "catalogCount": len(load_catalog()),
    }


@app.get("/catalog/hairstyles")
def get_hairstyles_catalog():
    return {"hairstyles": load_catalog()}


@app.get("/assets/hairstyles/{style_id}.png")
def get_hairstyle_asset(style_id: str):
    path = ASSETS_DIR / f"{style_id}.png"
    if not path.exists():
        raise HTTPException(status_code=404, detail="Hairstyle asset not found")
    return FileResponse(path, media_type="image/png")


@app.post("/analyze-face")
async def analyze_face(
    file: UploadFile = File(...),
    faceRoi: Optional[str] = Form(None),
):
    if file.content_type not in ("image/jpeg", "image/png"):
        raise HTTPException(status_code=400, detail="Only JPEG and PNG images are supported.")

    raw = await file.read()
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image exceeds 5 MB limit.")

    try:
        img = Image.open(io.BytesIO(raw))
        img.verify()
        img = Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid or corrupted image file.")

    width, height = img.size
    if width < 240 or height < 240:
        raise HTTPException(status_code=400, detail="Image resolution must be at least 240x240 pixels.")

    catalog = load_catalog()
    face_clf, ranker = load_models()

    if not HAS_VISION_LIBS:
        ranked = rank_hairstyles(catalog, "oval", 1.34, 1.08, ranker)
        return {
            "framingStatus": "good",
            "framingMessage": "Basic validation passed (vision libraries unavailable).",
            "faceShape": "oval",
            "confidence": 0.70,
            "landmarks": None,
            "recommendations": ranked[:6],
            "allHairstyles": ranked,
        }

    rgb_np = np.array(img)
    gray = cv2.cvtColor(rgb_np, cv2.COLOR_RGB2GRAY)
    if float(np.mean(gray)) < 42:
        raise HTTPException(status_code=422, detail="Photo is too dark. Use brighter, even lighting.")

    roi_dict = None
    if faceRoi:
        try:
            roi_dict = json.loads(faceRoi)
        except Exception:
            roi_dict = None

    fm = _get_face_mesh()
    lm, face_count = detect_face_landmarks_multiscale(rgb_np, fm, roi_dict)

    if not lm or face_count == 0:
        raise HTTPException(
            status_code=422,
            detail="No face detected. Use Draw Face Border to mark your face manually or move closer.",
        )
    if face_count > 1 and not roi_dict:
        raise HTTPException(
            status_code=422,
            detail="Multiple faces detected. Use Draw Face Border around your face or capture one person.",
        )

    ys = [p.y for p in lm]
    face_h_ratio = max(ys) - min(ys)

    framing_status = "good"
    framing_message = "Face tracked cleanly."
    if face_h_ratio < 0.22 and not roi_dict:
        framing_status = "auto_tracked_far"
        framing_message = "Distant face auto-tracked and locked."

    features, anchors = extract_7_geometric_ratios(lm, width, height)

    if face_clf is not None:
        probs = face_clf.predict_proba(features.reshape(1, -1))[0]
        best_idx = int(np.argmax(probs))
        face_shape = str(face_clf.classes_[best_idx])
        confidence = round(float(probs[best_idx]), 3)
    else:
        face_shape = "oval"
        confidence = 0.78

    ranked = rank_hairstyles(
        catalog,
        face_shape=face_shape,
        length_to_width=float(features[0]),
        forehead_to_jaw=float(features[1]),
        ranker=ranker,
    )

    return {
        "framingStatus": framing_status,
        "framingMessage": framing_message,
        "faceShape": face_shape,
        "confidence": confidence,
        "landmarks": anchors,
        "recommendations": ranked[:6],
        "allHairstyles": ranked,
    }


@app.post("/check-framing")
async def check_framing(file: UploadFile = File(...)):
    """Lightweight live webcam framing & centering check."""
    if not HAS_VISION_LIBS:
        return {"centered": True, "status": "good", "message": "Ready to capture"}

    raw = await file.read()
    try:
        img = Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception:
        return {"centered": False, "status": "invalid", "message": "Center your face inside the oval"}

    rgb_np = np.array(img)
    fm = _get_face_mesh()
    results = fm.process(rgb_np)
    if not results.multi_face_landmarks:
        return {"centered": False, "status": "no_face", "message": "Center your face inside the oval"}
    if len(results.multi_face_landmarks) > 1:
        return {"centered": False, "status": "multiple", "message": "Only one face should be visible"}

    lm = results.multi_face_landmarks[0].landmark
    xs = [p.x for p in lm]
    ys = [p.y for p in lm]
    cx = (min(xs) + max(xs)) / 2.0
    cy = (min(ys) + max(ys)) / 2.0
    h_ratio = max(ys) - min(ys)

    if h_ratio < 0.22:
        return {"centered": False, "status": "move_closer", "message": "Move slightly closer"}
    if h_ratio > 0.82:
        return {"centered": False, "status": "move_back", "message": "Move slightly back"}
    if abs(cx - 0.5) > 0.18 or abs(cy - 0.5) > 0.20:
        return {"centered": False, "status": "off_center", "message": "Align face in the center"}

    return {"centered": True, "status": "good", "message": "Perfect — Ready to capture"}


@app.post("/try-on")
async def try_on(
    file: UploadFile = File(...),
    styleId: str = Form(...),
    hairColor: str = Form("natural"),
    scale: float = Form(1.0),
    offsetX: float = Form(0.0),
    offsetY: float = Form(0.0),
    tilt: float = Form(0.0),
    faceRoi: Optional[str] = Form(None),
):
    if not HAS_VISION_LIBS:
        raise HTTPException(status_code=503, detail="Vision libraries unavailable for try-on.")

    roi_dict = None
    if faceRoi:
        try:
            roi_dict = json.loads(faceRoi)
        except Exception:
            roi_dict = None

    raw = await file.read()
    try:
        result = apply_hairstyle_tryon(
            image_bytes=raw,
            style_id=styleId,
            hair_color=hairColor,
            scale_override=scale,
            offset_x_pct=offsetX,
            offset_y_pct=offsetY,
            tilt_override=tilt,
            face_roi=roi_dict,
        )
        return result
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Try-on failed: {str(e)}")


@app.post("/estimate-duration")
def estimate_duration(payload: DurationEstimateRequest):
    service_minutes = max(
        5,
        payload.baseline_minutes + payload.addon_minutes + payload.barber_adjustment_minutes,
    )
    total_allocated = service_minutes + payload.cleanup_buffer_minutes
    return {
        "serviceMinutes": service_minutes,
        "cleanupBufferMinutes": payload.cleanup_buffer_minutes,
        "allocatedMinutes": total_allocated,
        "source": "baseline",
    }
