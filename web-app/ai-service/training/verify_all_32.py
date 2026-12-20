import hashlib
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.hair_tryon import apply_hairstyle_tryon
from app.main import load_catalog, load_models, rank_hairstyles

BASE_DIR = Path(__file__).resolve().parent.parent
SAMPLE_IMG = Path(
    r"C:\Users\premier\.gemini\antigravity\brain\3a637e18-3c35-41db-a99e-f491b56dcc5a\sample_before_1796160165758.jpg"
)


def main():
    cat = load_catalog()
    _, ranker = load_models()
    raw = SAMPLE_IMG.read_bytes()

    colors = [
        "natural",
        "jet_black",
        "dark_espresso",
        "chestnut_brown",
        "ash_blonde",
        "platinum_silver",
        "burgundy",
        "copper_auburn",
    ]

    asset_hashes = set()
    out_hashes = set()
    passed = 0

    for i, s in enumerate(cat):
        p = BASE_DIR / "assets" / "hairstyles" / f"{s['id']}.png"
        assert p.exists(), f"Missing {p}"
        asset_hashes.add(hashlib.sha256(p.read_bytes()).hexdigest())

        res = apply_hairstyle_tryon(raw, s["id"], hair_color=colors[i % len(colors)])
        assert res["hairRemoved"] is True
        assert len(res["compositeDataUrl"]) > 20000
        out_hashes.add(hashlib.sha256(res["compositeDataUrl"].encode()).hexdigest())
        passed += 1

    print(
        f"32_STYLES_VERIFIED: {passed}/{len(cat)}, "
        f"UNIQUE_ASSETS: {len(asset_hashes)}, UNIQUE_TRYONS: {len(out_hashes)}"
    )

    for shape, asp, jaw in [
        ("oval", 1.34, 1.08),
        ("round", 1.14, 1.02),
        ("square", 1.22, 1.01),
        ("heart", 1.30, 1.24),
        ("oblong", 1.54, 1.06),
        ("diamond", 1.36, 1.06),
    ]:
        r = rank_hairstyles(cat, shape, asp, jaw, ranker)
        top3 = [f"{x['name']} ({x['matchScore']}%)" for x in r[:3]]
        print(f"RANK_{shape.upper()}: {top3}")


if __name__ == "__main__":
    main()
