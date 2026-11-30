"""Phase 4 tests for workers/font-compiler/compile.py.

Fixture glyphs mirror the TS test fixtures in
packages/grid-font-engine/src/dna.test.ts (same coordinates):
- A: triangle (100,0) (500,900) (900,0)
- O: rect (100,100)-(900,900) + rect hole (300,300)-(700,700)
- H: three rects — stems (100,0)-(220,700), (580,0)-(700,700), crossbar (100,300)-(700,400)
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest
from fontTools.ttLib import TTFont
from PIL import Image

COMPILE_PY = Path(__file__).resolve().parent.parent / "compile.py"


def rect(x0, y0, x1, y1):
    return {
        "commands": [
            {"type": "M", "x": x0, "y": y0},
            {"type": "L", "x": x1, "y": y0},
            {"type": "L", "x": x1, "y": y1},
            {"type": "L", "x": x0, "y": y1},
            {"type": "Z"},
        ]
    }


RECIPE = {
    "name": "TestFont",
    "glyphs": {
        "A": {
            "glyph": "A",
            "upem": 1000,
            "subPaths": [
                {
                    "commands": [
                        {"type": "M", "x": 100, "y": 0},
                        {"type": "L", "x": 500, "y": 900},
                        {"type": "L", "x": 900, "y": 0},
                        {"type": "Z"},
                    ]
                }
            ],
        },
        "O": {
            "glyph": "O",
            "upem": 1000,
            "subPaths": [rect(100, 100, 900, 900), rect(300, 300, 700, 700)],
        },
        "H": {
            "glyph": "H",
            "upem": 1000,
            "subPaths": [
                rect(100, 0, 220, 700),
                rect(580, 0, 700, 700),
                rect(100, 300, 700, 400),
            ],
        },
    },
}


def run_compile(recipe_path: Path, out_dir: Path, formats: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        [
            sys.executable,
            str(COMPILE_PY),
            "--input",
            str(recipe_path),
            "--outDir",
            str(out_dir),
            "--formats",
            formats,
        ],
        capture_output=True,
        text=True,
        timeout=120,
    )


@pytest.fixture
def recipe_path(tmp_path: Path) -> Path:
    p = tmp_path / "recipe.json"
    p.write_text(json.dumps(RECIPE), encoding="utf-8")
    return p


@pytest.fixture
def all_formats(recipe_path: Path, tmp_path: Path) -> Path:
    out = tmp_path / "out"
    proc = run_compile(recipe_path, out, "ot-svg-otf,colrv1-ttf,colrv1-woff2,svg-sprites,png-sprites")
    assert proc.returncode == 0, proc.stderr
    return out


def test_ot_svg_otf_has_svg_and_colr(all_formats: Path):
    font = TTFont(all_formats / "TestFont.otf")
    assert "SVG " in font
    assert len(font["SVG "].docList) == 3
    assert "COLR" in font
    assert font["COLR"].version == 1
    assert "CPAL" in font
    assert "glyf" in font
    assert font.getGlyphOrder() == [".notdef", "A", "H", "O"]
    assert font.getBestCmap() == {65: "A", 72: "H", 79: "O"}


def test_colrv1_ttf_has_colr_no_svg(all_formats: Path):
    font = TTFont(all_formats / "TestFont.ttf")
    assert "COLR" in font
    assert font["COLR"].version == 1
    assert "CPAL" in font
    assert "SVG " not in font
    assert "glyf" in font


def test_woff2_opens_and_has_colr(all_formats: Path):
    font = TTFont(all_formats / "TestFont.woff2")
    assert font.flavor == "woff2"
    assert "COLR" in font
    assert font["COLR"].version == 1
    assert font.getGlyphOrder() == [".notdef", "A", "H", "O"]


def test_o_hole_winding_is_opposite(all_formats: Path):
    """The O's outer contour and hole must wind opposite (glyf nonzero rule)."""
    font = TTFont(all_formats / "TestFont.otf")
    glyph = font["glyf"]["O"]
    assert glyph.numberOfContours == 2
    coords = glyph.coordinates
    areas = []
    start = 0
    for end in glyph.endPtsOfContours:
        pts = [(coords[i][0], coords[i][1]) for i in range(start, end + 1)]
        area = sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1])) / 2
        areas.append(area)
        start = end + 1
    assert areas[0] < 0  # outer: clockwise
    assert areas[1] > 0  # hole: counter-clockwise


def test_svg_sprite_has_every_glyph(all_formats: Path):
    sprite = (all_formats / "sprite.svg").read_text(encoding="utf-8")
    for g in ("A", "O", "H"):
        assert f'<symbol id="glyph-{g}" viewBox="0 0 1000 1000">' in sprite
    assert sprite.count('fill-rule="evenodd"') == 3


def test_png_sprites_are_valid_256px(all_formats: Path):
    for g in ("A", "O", "H"):
        with Image.open(all_formats / "png" / f"{g}.png") as im:
            assert im.size == (256, 256)
            assert im.mode == "RGBA"
    # The O's hole must be transparent in the middle, dark on the ring.
    with Image.open(all_formats / "png" / "O.png") as im:
        assert im.getpixel((128, 128))[3] == 0
        assert im.getpixel((128, 40)) == (17, 24, 39, 255)


def test_manifest_matches_artifacts(all_formats: Path):
    import hashlib

    manifest = json.loads((all_formats / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["recipe"] == "TestFont"
    assert manifest["formats"] == [
        "ot-svg-otf",
        "colrv1-ttf",
        "colrv1-woff2",
        "svg-sprites",
        "png-sprites",
    ]
    assert len(manifest["artifacts"]) == 7  # 3 fonts + sprite + 3 pngs
    for a in manifest["artifacts"]:
        data = (all_formats / a["file"]).read_bytes()
        assert len(data) == a["sizeBytes"]
        assert hashlib.sha256(data).hexdigest() == a["sha256"]


def test_deterministic_twice_byte_identical(recipe_path: Path, tmp_path: Path):
    out1, out2 = tmp_path / "out1", tmp_path / "out2"
    for out in (out1, out2):
        proc = run_compile(recipe_path, out, "ot-svg-otf,colrv1-ttf,colrv1-woff2,svg-sprites,png-sprites")
        assert proc.returncode == 0, proc.stderr
    files1 = sorted(p.relative_to(out1) for p in out1.rglob("*") if p.is_file())
    files2 = sorted(p.relative_to(out2) for p in out2.rglob("*") if p.is_file())
    assert files1 == files2
    for rel in files1:
        assert (out1 / rel).read_bytes() == (out2 / rel).read_bytes(), rel


def test_missing_input_file(tmp_path: Path):
    proc = run_compile(tmp_path / "nope.json", tmp_path / "out", "colrv1-ttf")
    assert proc.returncode != 0
    assert "not found" in proc.stderr


def test_malformed_json(tmp_path: Path):
    bad = tmp_path / "bad.json"
    bad.write_text("{not json", encoding="utf-8")
    proc = run_compile(bad, tmp_path / "out", "colrv1-ttf")
    assert proc.returncode != 0
    assert "malformed" in proc.stderr


def test_unknown_format(recipe_path: Path, tmp_path: Path):
    proc = run_compile(recipe_path, tmp_path / "out", "colrv1-ttf,not-a-format")
    assert proc.returncode != 0
    assert "unknown format" in proc.stderr


def test_invalid_recipe_upem(recipe_path: Path, tmp_path: Path):
    bad = json.loads(recipe_path.read_text(encoding="utf-8"))
    bad["glyphs"]["A"]["upem"] = 2048
    p = tmp_path / "bad-upem.json"
    p.write_text(json.dumps(bad), encoding="utf-8")
    proc = run_compile(p, tmp_path / "out", "colrv1-ttf")
    assert proc.returncode != 0
    assert "upem" in proc.stderr
