#!/usr/bin/env python3
"""Vect3D Font Studio — font compiler (Phase 4).

Compiles a FontRecipe JSON (glyphs as GlyphPath ASTs in the 1000 UPEM box,
y-up, baseline 0) into font artifacts with fontTools:

- ot-svg-otf:   .otf with glyf outlines + SVG table + COLR v1 table
- colrv1-ttf:   .ttf with glyf outlines + COLR v1 (no SVG table)
- colrv1-woff2: the COLRv1 font, woff2-compressed (brotli)
- svg-sprites:  one sprite.svg with a <symbol> per glyph
- png-sprites:  one 256x256 PNG per glyph (Pillow)

Determinism is a hard requirement: fixed head timestamps (2026-01-01),
sorted glyph order, sorted JSON keys in the manifest, no timestamps anywhere. Compiling
the same recipe twice must produce byte-identical artifacts.

Usage:
    python3 compile.py --input recipe.json --outDir DIR --formats ot-svg-otf,colrv1-ttf
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import sys
import traceback
from pathlib import Path

from PIL import Image, ImageDraw
from fontTools.colorLib.builder import buildCOLR, buildCPAL
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import newTable
from fontTools.ttLib.tables import otTables as ot
from fontTools.ttLib.tables.S_V_G_ import SVGDocument

FORMATS = ("ot-svg-otf", "colrv1-ttf", "colrv1-woff2", "svg-sprites", "png-sprites")
FILL_HEX = "#111827"
FILL_RGB = (0x11, 0x18, 0x27)
PNG_SIZE = 256
# Fixed head timestamps for determinism: 2026-01-01 00:00:00 UTC in Mac-epoch
# seconds (1904-01-01). fontTools treats values below the Mac epoch offset as
# Unix timestamps and rewrites them on read, so 0 would warn on every open.
HEAD_TIMESTAMP = 2082844800 + 1767225600  # 3850070400
PALETTE: tuple[float, float, float, float] = (0x11 / 255, 0x18 / 255, 0x27 / 255, 1.0)


# ---------------------------------------------------------------------------
# Input validation
# ---------------------------------------------------------------------------

def _is_number(v: object) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _validate_command(cmd: object, where: str) -> None:
    if not isinstance(cmd, dict):
        raise ValueError(f"{where}: command must be an object, got {cmd!r}")
    t = cmd.get("type")
    if t == "M" or t == "L":
        for k in ("x", "y"):
            if not _is_number(cmd.get(k)):
                raise ValueError(f"{where}: {t} needs numeric {k}, got {cmd!r}")
    elif t == "C":
        for k in ("c1x", "c1y", "c2x", "c2y", "x", "y"):
            if not _is_number(cmd.get(k)):
                raise ValueError(f"{where}: C needs numeric {k}, got {cmd!r}")
    elif t == "Q":
        for k in ("cx", "cy", "x", "y"):
            if not _is_number(cmd.get(k)):
                raise ValueError(f"{where}: Q needs numeric {k}, got {cmd!r}")
    elif t == "Z":
        pass
    else:
        raise ValueError(f"{where}: unknown command type {t!r}")


def validate_recipe(data: object) -> tuple[str, dict[str, dict]]:
    """Validate the recipe JSON; return (name, glyphs) with glyphs sorted by name."""
    if not isinstance(data, dict):
        raise ValueError("recipe must be a JSON object")
    name = data.get("name")
    if not isinstance(name, str) or not name.strip():
        raise ValueError("recipe.name must be a non-empty string")
    glyphs = data.get("glyphs")
    if not isinstance(glyphs, dict) or not glyphs:
        raise ValueError("recipe.glyphs must be a non-empty object")
    for key, glyph in glyphs.items():
        where = f"glyph {key!r}"
        if not isinstance(key, str) or len(key) != 1:
            raise ValueError(f"{where}: glyph keys must be single characters")
        if not isinstance(glyph, dict):
            raise ValueError(f"{where}: glyph must be an object")
        if "glyph" in glyph and glyph["glyph"] != key:
            raise ValueError(f"{where}: glyph.glyph {glyph['glyph']!r} != key")
        if glyph.get("upem") != 1000:
            raise ValueError(f"{where}: upem must be 1000, got {glyph.get('upem')!r}")
        subpaths = glyph.get("subPaths")
        if not isinstance(subpaths, list) or not subpaths:
            raise ValueError(f"{where}: subPaths must be a non-empty list")
        for i, sp in enumerate(subpaths):
            if not isinstance(sp, dict) or not isinstance(sp.get("commands"), list):
                raise ValueError(f"{where}: subPaths[{i}] must have a commands list")
            commands = sp["commands"]
            if not commands:
                raise ValueError(f"{where}: subPaths[{i}] has no commands")
            if commands[0].get("type") != "M":
                raise ValueError(f"{where}: subPaths[{i}] must start with M")
            if commands[-1].get("type") != "Z":
                raise ValueError(f"{where}: subPaths[{i}] must end with Z")
            for j, cmd in enumerate(commands):
                _validate_command(cmd, f"{where} subPaths[{i}] commands[{j}]")
                if j > 0 and cmd.get("type") == "M":
                    raise ValueError(f"{where}: subPaths[{i}] has M after the first command")
                if j < len(commands) - 1 and cmd.get("type") == "Z":
                    raise ValueError(f"{where}: subPaths[{i}] has Z before the last command")
    return name, {k: glyphs[k] for k in sorted(glyphs)}


# ---------------------------------------------------------------------------
# Geometry helpers (flattening, winding, SVG path data)
# ---------------------------------------------------------------------------

def _fmt(n: float) -> str:
    """Compact number: integers without a decimal point, else up to 3 decimals."""
    if float(n) == int(n):
        return str(int(n))
    s = f"{n:.3f}".rstrip("0").rstrip(".")
    return s if s not in ("-0", "") else "0"


def _quad(p0, c, p1, n):
    out = []
    for i in range(1, n + 1):
        t = i / n
        mt = 1 - t
        out.append(
            (
                mt * mt * p0[0] + 2 * mt * t * c[0] + t * t * p1[0],
                mt * mt * p0[1] + 2 * mt * t * c[1] + t * t * p1[1],
            )
        )
    return out


def _cubic(p0, c1, c2, p1, n):
    out = []
    for i in range(1, n + 1):
        t = i / n
        mt = 1 - t
        out.append(
            (
                mt**3 * p0[0] + 3 * mt * mt * t * c1[0] + 3 * mt * t * t * c2[0] + t**3 * p1[0],
                mt**3 * p0[1] + 3 * mt * mt * t * c1[1] + 3 * mt * t * t * c2[1] + t**3 * p1[1],
            )
        )
    return out


def flatten_commands(commands: list[dict], segments: int = 16) -> list[tuple[float, float]]:
    """Flatten one contour (M ... Z) to a polyline (no repeated closing point)."""
    pts: list[tuple[float, float]] = []
    cur: tuple[float, float] | None = None
    for cmd in commands:
        t = cmd["type"]
        if t == "M":
            cur = (cmd["x"], cmd["y"])
            pts.append(cur)
        elif t == "L":
            cur = (cmd["x"], cmd["y"])
            pts.append(cur)
        elif t == "Q":
            assert cur is not None
            pts.extend(_quad(cur, (cmd["cx"], cmd["cy"]), (cmd["x"], cmd["y"]), segments))
            cur = (cmd["x"], cmd["y"])
        elif t == "C":
            assert cur is not None
            pts.extend(
                _cubic(
                    cur,
                    (cmd["c1x"], cmd["c1y"]),
                    (cmd["c2x"], cmd["c2y"]),
                    (cmd["x"], cmd["y"]),
                    segments,
                )
            )
            cur = (cmd["x"], cmd["y"])
        elif t == "Z":
            pass
    return pts


def signed_area(pts: list[tuple[float, float]]) -> float:
    """Shoelace area; > 0 is counter-clockwise in y-up coords."""
    total = 0.0
    for i, (x1, y1) in enumerate(pts):
        x2, y2 = pts[(i + 1) % len(pts)]
        total += x1 * y2 - x2 * y1
    return total / 2.0


def _point_in_polygon(pt: tuple[float, float], poly: list[tuple[float, float]]) -> bool:
    """Ray-casting point-in-polygon test."""
    x, y = pt
    inside = False
    for i, (x1, y1) in enumerate(poly):
        x2, y2 = poly[(i + 1) % len(poly)]
        if (y1 > y) != (y2 > y):
            xinters = (x2 - x1) * (y - y1) / (y2 - y1) + x1
            if x < xinters:
                inside = not inside
    return inside


def reverse_commands(commands: list[dict]) -> list[dict]:
    """Reverse a contour (M ... Z), swapping cubic controls so geometry is kept."""
    pts: list[tuple[float, float]] = [(commands[0]["x"], commands[0]["y"])]
    for cmd in commands[1:]:
        if cmd["type"] in ("L", "Q", "C"):
            pts.append((cmd["x"], cmd["y"]))
    segs = commands[1:-1]  # drop M and Z
    out: list[dict] = [{"type": "M", "x": pts[-1][0], "y": pts[-1][1]}]
    for i in range(len(segs) - 1, -1, -1):
        seg = segs[i]
        prev = pts[i]
        if seg["type"] == "L":
            out.append({"type": "L", "x": prev[0], "y": prev[1]})
        elif seg["type"] == "Q":
            out.append({"type": "Q", "cx": seg["cx"], "cy": seg["cy"], "x": prev[0], "y": prev[1]})
        elif seg["type"] == "C":
            out.append(
                {
                    "type": "C",
                    "c1x": seg["c2x"],
                    "c1y": seg["c2y"],
                    "c2x": seg["c1x"],
                    "c2y": seg["c1y"],
                    "x": prev[0],
                    "y": prev[1],
                }
            )
    out.append({"type": "Z"})
    return out


def normalize_winding(subpaths: list[dict]) -> list[list[dict]]:
    """Fix contour winding for the glyf nonzero rule.

    The TS fixtures (and clipper output) can give holes the same winding as
    their outer contour, which would fill the hole. Contours are classified
    by containment depth: even depth = outer (clockwise, area < 0 in y-up),
    odd depth = hole (counter-clockwise, area > 0).
    """
    contours = [sp["commands"] for sp in subpaths]
    flat = [flatten_commands(cmds) for cmds in contours]
    depths = []
    for i, poly in enumerate(flat):
        depth = 0
        for j, other in enumerate(flat):
            if i != j and _point_in_polygon(poly[0], other):
                depth += 1
        depths.append(depth)
    out = []
    for cmds, poly, depth in zip(contours, flat, depths):
        area = signed_area(poly)
        want_negative = depth % 2 == 0  # outer -> clockwise -> negative area
        if area == 0:
            out.append(cmds)
        elif (area < 0) != want_negative:
            out.append(reverse_commands(cmds))
        else:
            out.append(cmds)
    return out


def path_d(commands: list[dict], flip_y: bool = True) -> str:
    """SVG path data for one contour. flip_y maps y-up (font) to y-down (SVG)."""
    parts: list[str] = []
    for cmd in commands:
        t = cmd["type"]
        if t == "M":
            y = 1000 - cmd["y"] if flip_y else cmd["y"]
            parts.append(f"M{_fmt(cmd['x'])} {_fmt(y)}")
        elif t == "L":
            y = 1000 - cmd["y"] if flip_y else cmd["y"]
            parts.append(f"L{_fmt(cmd['x'])} {_fmt(y)}")
        elif t == "Q":
            cy = 1000 - cmd["cy"] if flip_y else cmd["cy"]
            y = 1000 - cmd["y"] if flip_y else cmd["y"]
            parts.append(f"Q{_fmt(cmd['cx'])} {_fmt(cy)} {_fmt(cmd['x'])} {_fmt(y)}")
        elif t == "C":
            c1y = 1000 - cmd["c1y"] if flip_y else cmd["c1y"]
            c2y = 1000 - cmd["c2y"] if flip_y else cmd["c2y"]
            y = 1000 - cmd["y"] if flip_y else cmd["y"]
            parts.append(
                f"C{_fmt(cmd['c1x'])} {_fmt(c1y)} {_fmt(cmd['c2x'])} {_fmt(c2y)} "
                f"{_fmt(cmd['x'])} {_fmt(y)}"
            )
        elif t == "Z":
            parts.append("Z")
    return " ".join(parts)


def glyph_svg_path(glyph: dict) -> str:
    """Full path data for a glyph: all contours joined, holes via evenodd fill."""
    normalized = normalize_winding(glyph["subPaths"])
    return " ".join(path_d(cmds) for cmds in normalized)


# ---------------------------------------------------------------------------
# Font building (fontTools)
# ---------------------------------------------------------------------------

def _sanitize(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.-]", "-", name)


def build_glyf_glyphs(glyphs: dict[str, dict]) -> dict:
    """GlyphPath ASTs -> {name: Glyph} via TTGlyphPen + cu2qu (cubics -> quadratics)."""
    out = {}
    notdef_pen = TTGlyphPen(None)
    out[".notdef"] = notdef_pen.glyph()
    for name, glyph in glyphs.items():
        pen = TTGlyphPen(None)
        qpen = Cu2QuPen(pen, 1.0)
        for cmds in normalize_winding(glyph["subPaths"]):
            for cmd in cmds:
                t = cmd["type"]
                if t == "M":
                    qpen.moveTo((cmd["x"], cmd["y"]))
                elif t == "L":
                    qpen.lineTo((cmd["x"], cmd["y"]))
                elif t == "Q":
                    qpen.qCurveTo((cmd["cx"], cmd["cy"]), (cmd["x"], cmd["y"]))
                elif t == "C":
                    qpen.curveTo(
                        (cmd["c1x"], cmd["c1y"]), (cmd["c2x"], cmd["c2y"]), (cmd["x"], cmd["y"])
                    )
                elif t == "Z":
                    qpen.closePath()
        out[name] = pen.glyph()
    return out


def svg_document(glyph: dict) -> str:
    d = glyph_svg_path(glyph)
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" '
        f'viewBox="0 0 1000 1000"><path d="{d}" fill="{FILL_HEX}" '
        'fill-rule="evenodd"/></svg>'
    )


def build_font(name: str, glyphs: dict[str, dict], include_svg: bool):
    """Build the TTF-flavored font (glyf + COLR v1, optionally + SVG table)."""
    glyph_order = [".notdef"] + sorted(glyphs)
    ps_name = f"{_sanitize(name)}-Regular"
    fb = FontBuilder(1000, isTTF=True)
    # FontBuilder stamps real timestamps at construction — fix them for determinism.
    fb.font["head"].created = HEAD_TIMESTAMP
    fb.font["head"].modified = HEAD_TIMESTAMP
    fb.setupGlyphOrder(glyph_order)
    fb.setupCharacterMap({ord(ch): ch for ch in sorted(glyphs)})
    fb.setupGlyf(build_glyf_glyphs(glyphs))
    fb.setupHorizontalMetrics({g: (1000, 0) for g in glyph_order})
    fb.setupHorizontalHeader()
    fb.setupNameTable(
        {
            "familyName": name,
            "styleName": "Regular",
            "uniqueFontIdentifier": f"{name}-Regular; 1.000",
            "fullName": f"{name} Regular",
            "version": "Version 1.000",
            "psName": ps_name,
        }
    )
    fb.setupOS2()
    fb.setupPost()
    fb.setupMaxp()
    font = fb.font
    glyph_map = font.getReverseGlyphMap()
    font["COLR"] = buildCOLR(
        {
            g: {"Format": ot.PaintFormat.PaintSolid, "PaletteIndex": 0, "Alpha": 1.0}
            for g in sorted(glyphs)
        },
        version=1,
        glyphMap=glyph_map,
    )
    font["CPAL"] = buildCPAL([[PALETTE]])
    if include_svg:
        svg = newTable("SVG ")
        svg.docList = [
            SVGDocument(svg_document(glyphs[g]), glyph_map[g], glyph_map[g])
            for g in sorted(glyphs)
        ]
        font["SVG "] = svg
    return font


# ---------------------------------------------------------------------------
# Sprites (SVG + PNG)
# ---------------------------------------------------------------------------

def build_sprite_svg(glyphs: dict[str, dict]) -> str:
    lines = ['<svg xmlns="http://www.w3.org/2000/svg">']
    for g in sorted(glyphs):
        d = glyph_svg_path(glyphs[g])
        lines.append(
            f'<symbol id="glyph-{g}" viewBox="0 0 1000 1000">'
            f'<path d="{d}" fill="{FILL_HEX}" fill-rule="evenodd"/></symbol>'
        )
    lines.append("</svg>")
    return "\n".join(lines) + "\n"


def render_png(glyph: dict) -> Image.Image:
    """Render one glyph to a 256x256 RGBA PNG (transparent bg, dark fill)."""
    img = Image.new("RGBA", (PNG_SIZE, PNG_SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    scale = PNG_SIZE / 1000
    normalized = normalize_winding(glyph["subPaths"])
    flat = [flatten_commands(cmds, segments=32) for cmds in normalized]
    depths = []
    for i, poly in enumerate(flat):
        depth = sum(
            1 for j, other in enumerate(flat) if i != j and _point_in_polygon(poly[0], other)
        )
        depths.append(depth)
    # Dark contours first, then holes drawn in transparent to cut them out.
    for i, poly in enumerate(flat):
        pts = [(round(x * scale), round(PNG_SIZE - y * scale)) for x, y in poly]
        if depths[i] % 2 == 0:
            draw.polygon(pts, fill=FILL_RGB + (255,))
    for i, poly in enumerate(flat):
        pts = [(round(x * scale), round(PNG_SIZE - y * scale)) for x, y in poly]
        if depths[i] % 2 == 1:
            draw.polygon(pts, fill=(0, 0, 0, 0))
    return img


# ---------------------------------------------------------------------------
# Compilation driver
# ---------------------------------------------------------------------------

def compile_recipe(name: str, glyphs: dict[str, dict], formats: list[str], out_dir: Path) -> list[dict]:
    """Build every requested artifact; return manifest artifact entries."""
    out_dir.mkdir(parents=True, exist_ok=True)
    artifacts: list[dict] = []
    safe = _sanitize(name)

    def record(fmt: str, path: Path, data: bytes) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        artifacts.append(
            {
                "format": fmt,
                "file": str(path.relative_to(out_dir)),
                "sizeBytes": len(data),
                "sha256": hashlib.sha256(data).hexdigest(),
            }
        )

    if "ot-svg-otf" in formats:
        from io import BytesIO

        buf = BytesIO()
        build_font(name, glyphs, include_svg=True).save(buf)
        record("ot-svg-otf", out_dir / f"{safe}.otf", buf.getvalue())
    if "colrv1-ttf" in formats:
        from io import BytesIO

        buf = BytesIO()
        build_font(name, glyphs, include_svg=False).save(buf)
        record("colrv1-ttf", out_dir / f"{safe}.ttf", buf.getvalue())
    if "colrv1-woff2" in formats:
        from io import BytesIO

        font = build_font(name, glyphs, include_svg=False)
        font.flavor = "woff2"
        buf = BytesIO()
        font.save(buf)
        record("colrv1-woff2", out_dir / f"{safe}.woff2", buf.getvalue())
    if "svg-sprites" in formats:
        record("svg-sprites", out_dir / "sprite.svg", build_sprite_svg(glyphs).encode("utf-8"))
    if "png-sprites" in formats:
        for g in sorted(glyphs):
            from io import BytesIO

            buf = BytesIO()
            render_png(glyphs[g]).save(buf, format="PNG")
            record("png-sprites", out_dir / "png" / f"{g}.png", buf.getvalue())
    artifacts.sort(key=lambda a: (a["format"], a["file"]))
    return artifacts


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Compile a Vect3D recipe into font artifacts.")
    parser.add_argument("--input", required=True, help="Path to recipe.json")
    parser.add_argument("--outDir", required=True, help="Output directory")
    parser.add_argument("--formats", required=True, help="Comma-separated ExportFormat list")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    formats = [f.strip() for f in args.formats.split(",") if f.strip()]
    unknown = [f for f in formats if f not in FORMATS]
    if not formats:
        print("compile.py: --formats must list at least one format", file=sys.stderr)
        return 2
    if unknown:
        print(f"compile.py: unknown format(s): {', '.join(unknown)}", file=sys.stderr)
        return 2
    recipe_path = Path(args.input)
    if not recipe_path.exists():
        print(f"compile.py: recipe not found: {recipe_path}", file=sys.stderr)
        return 2
    try:
        data = json.loads(recipe_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        print(f"compile.py: malformed JSON in {recipe_path}: {e}", file=sys.stderr)
        return 2
    try:
        name, glyphs = validate_recipe(data)
    except ValueError as e:
        print(f"compile.py: invalid recipe: {e}", file=sys.stderr)
        return 2
    out_dir = Path(args.outDir)
    try:
        artifacts = compile_recipe(name, glyphs, formats, out_dir)
    except Exception:
        traceback.print_exc(file=sys.stderr)
        return 1
    manifest = {"recipe": name, "formats": formats, "artifacts": artifacts}
    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, sort_keys=True, indent=2) + "\n", encoding="utf-8")
    for a in artifacts:
        print(f"wrote {a['file']} ({a['sizeBytes']} bytes)")
    print(f"wrote manifest.json ({manifest_path.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
