import { parse } from "opentype.js";
import type { GlyphPath } from "@vect3d/shared";
import { fromOpenTypePath } from "./normalize";

/** Uploaded fonts are rejected above 5MB (PLAN.md §6.7). */
export const MAX_FONT_BYTES = 5 * 1024 * 1024;

const MAGIC_TTF = [0x00, 0x01, 0x00, 0x00];
const MAGIC_OTTO = [0x4f, 0x54, 0x54, 0x4f]; // "OTTO" (CFF)
const MAGIC_TTCF = [0x74, 0x74, 0x63, 0x66]; // "ttcf" (collection)

function toBytes(data: ArrayBuffer | Uint8Array): Uint8Array {
  return data instanceof Uint8Array ? data : new Uint8Array(data);
}

function toArrayBuffer(data: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (data instanceof ArrayBuffer) return data;
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}

/** First 4 bytes as a lowercase hex string, for error messages. */
export function fontMagic(data: ArrayBuffer | Uint8Array): string {
  const bytes = toBytes(data);
  return Array.from(bytes.slice(0, 4))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Throws on bad magic bytes or oversize files. */
export function validateFontBytes(data: ArrayBuffer | Uint8Array): void {
  const bytes = toBytes(data);
  if (bytes.byteLength > MAX_FONT_BYTES) {
    throw new Error(`Font exceeds the 5MB limit (${bytes.byteLength} bytes)`);
  }
  if (bytes.byteLength < 4) {
    throw new Error("Font file too small to identify");
  }
  const magic = [bytes[0], bytes[1], bytes[2], bytes[3]];
  const ok = [MAGIC_TTF, MAGIC_OTTO, MAGIC_TTCF].some((m) => m.every((b, i) => b === magic[i]));
  if (!ok) {
    throw new Error(
      `Unrecognized font magic bytes: ${fontMagic(data)} (expected 00010000, OTTO, or ttcf)`,
    );
  }
}

export const DEFAULT_UPLOAD_CHARS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"];

/**
 * Parse an uploaded font file into normalized GlyphPaths (1000 UPEM, y-up).
 * Chars missing from the font are skipped. Throws on invalid/oversize input.
 */
export function parseUploadedFont(
  data: ArrayBuffer | Uint8Array,
  chars: string[] = DEFAULT_UPLOAD_CHARS,
): GlyphPath[] {
  validateFontBytes(data);
  const font = parse(toArrayBuffer(data));
  const out: GlyphPath[] = [];
  for (const ch of chars) {
    if (font.charToGlyphIndex(ch) === 0) continue; // .notdef — char not in font
    const path = font.getPath(ch, 0, 0, font.unitsPerEm);
    if (path.commands.length === 0) continue;
    out.push(fromOpenTypePath(path.commands, ch));
  }
  return out;
}
