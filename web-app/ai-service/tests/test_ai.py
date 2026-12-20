from io import BytesIO
from PIL import Image
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_rejects_unsupported_mime():
    res = client.post(
        "/analyze-face",
        files={"file": ("doc.txt", b"hello", "text/plain")},
    )
    assert res.status_code == 400


def test_rejects_too_small_image():
    buf = BytesIO()
    Image.new("RGB", (100, 100), color="white").save(buf, format="JPEG")
    buf.seek(0)
    res = client.post(
        "/analyze-face",
        files={"file": ("tiny.jpg", buf.read(), "image/jpeg")},
    )
    assert res.status_code == 400


def test_estimate_duration_baseline():
    res = client.post(
        "/estimate-duration",
        json={
            "baseline_minutes": 45,
            "addon_minutes": 10,
            "barber_adjustment_minutes": 0,
            "cleanup_buffer_minutes": 10,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["serviceMinutes"] == 55
    assert data["allocatedMinutes"] == 65
    assert data["source"] == "baseline"
