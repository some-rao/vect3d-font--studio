#!/usr/bin/env python3
"""Build a minimal test font for Vect3D geometry-engine upload tests.

Glyphs (unitsPerEm 1000, y-up font coords):
  A - triangle: (100,0) (500,800) (900,0)
  o - outer rect (100,100)-(900,900) + inner rect hole (300,300)-(700,700)
"""
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

UPM = 1000

def triangle():
    pen = TTGlyphPen(None)
    pen.moveTo((100, 0))
    pen.lineTo((500, 800))
    pen.lineTo((900, 0))
    pen.closePath()
    return pen.glyph()

def o_shape():
    pen = TTGlyphPen(None)
    pen.moveTo((100, 100))
    pen.lineTo((900, 100))
    pen.lineTo((900, 900))
    pen.lineTo((100, 900))
    pen.closePath()
    pen.moveTo((300, 300))
    pen.lineTo((300, 700))
    pen.lineTo((700, 700))
    pen.lineTo((700, 300))
    pen.closePath()
    return pen.glyph()

def main():
    fb = FontBuilder(UPM)
    fb.setupGlyphOrder([".notdef", "A", "o"])
    fb.setupCharacterMap({65: "A", 111: "o"})
    fb.setupGlyf({".notdef": triangle(), "A": triangle(), "o": o_shape()})
    fb.setupHorizontalMetrics({".notdef": (1000, 0), "A": (1000, 0), "o": (1000, 0)})
    fb.setupHorizontalHeader(ascent=800, descent=200)
    fb.setupNameTable({"familyName": "Vect3D Test", "styleName": "Regular"})
    fb.setupOS2()
    fb.setupPost()
    fb.setupMaxp()
    out = "packages/geometry-engine/tests/fixtures/minimal.ttf"
    fb.save(out)
    print("wrote", out)

if __name__ == "__main__":
    main()
