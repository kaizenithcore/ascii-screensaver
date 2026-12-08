import {
  BAYER_4,
  BAYER_8,
  CHARSET_RAMPS,
  EDGE_GLYPHS,
  PALETTES,
} from "@/engine/charsets";
import type { AsciiFrame } from "@/engine/asciiFrame";
import type { EngineSettings } from "@/types/screensaver";

const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

function samplePaletteStop(
  stops: [[number, number, number], [number, number, number], [number, number, number], [number, number, number]],
  t: number
): [number, number, number] {
  const clamped = clamp(t, 0, 1);
  const scaled = clamped * 3;
  const idx = Math.min(2, Math.floor(scaled));
  const frac = scaled - idx;
  const a = stops[idx];
  const b = stops[idx + 1];
  return [
    Math.round(a[0] + (b[0] - a[0]) * frac),
    Math.round(a[1] + (b[1] - a[1]) * frac),
    Math.round(a[2] + (b[2] - a[2]) * frac),
  ];
}

/**
 * Reusable pixel-to-ASCII sampler & processor.
 * Downsamples any Canvas or Image source onto a tiny (cols x rows) 2D buffer,
 * applies brightness/contrast/saturation, optional Sobel edge glyphs,
 * ordered or Floyd-Steinberg dithering, and writes characters + colors to AsciiFrame.
 */
export class PixelToAsciiConverter {
  private sampleCanvas: HTMLCanvasElement;
  private sampleCtx: CanvasRenderingContext2D;
  private lumaBuf = new Float32Array(0);
  private rBuf = new Uint8Array(0);
  private gBuf = new Uint8Array(0);
  private bBuf = new Uint8Array(0);
  private errBuf = new Float32Array(0);

  constructor() {
    this.sampleCanvas = document.createElement("canvas");
    const ctx = this.sampleCanvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      throw new Error("2D context unavailable for ASCII sampler");
    }
    this.sampleCtx = ctx;
  }

  private ensureBuffers(count: number): void {
    if (this.lumaBuf.length >= count) return;
    this.lumaBuf = new Float32Array(count);
    this.rBuf = new Uint8Array(count);
    this.gBuf = new Uint8Array(count);
    this.bBuf = new Uint8Array(count);
    this.errBuf = new Float32Array(count);
  }

  convertSource(
    source: CanvasImageSource,
    sourceWidth: number,
    sourceHeight: number,
    frame: AsciiFrame,
    settings: EngineSettings,
    sceneBg?: [number, number, number],
    coverFit = false
  ): void {
    const { cols, rows } = frame;
    if (cols <= 0 || rows <= 0 || sourceWidth <= 0 || sourceHeight <= 0) return;

    if (this.sampleCanvas.width !== cols || this.sampleCanvas.height !== rows) {
      this.sampleCanvas.width = cols;
      this.sampleCanvas.height = rows;
    }

    const ctx = this.sampleCtx;
    ctx.clearRect(0, 0, cols, rows);

    if (coverFit) {
      // Preserve aspect ratio with cover crop for uploaded/custom images
      const srcAspect = sourceWidth / sourceHeight;
      const dstAspect = cols / (rows * 0.52); // compensate monospace cell aspect (~1:1.9)
      let sx = 0;
      let sy = 0;
      let sw = sourceWidth;
      let sh = sourceHeight;
      if (srcAspect > dstAspect) {
        sw = sourceHeight * dstAspect;
        sx = (sourceWidth - sw) * 0.5;
      } else {
        sh = sourceWidth / dstAspect;
        sy = (sourceHeight - sh) * 0.5;
      }
      ctx.drawImage(source, sx, sy, sw, sh, 0, 0, cols, rows);
    } else {
      ctx.drawImage(source, 0, 0, cols, rows);
    }

    const img = ctx.getImageData(0, 0, cols, rows).data;
    const count = cols * rows;
    this.ensureBuffers(count);

    const ramp = CHARSET_RAMPS[settings.charset] ?? CHARSET_RAMPS.classic;
    const rampMax = ramp.length - 1;
    const paletteSpec = PALETTES[settings.palette];
    const useSceneColor = settings.palette === "scene";
    frame.bg = useSceneColor && sceneBg ? sceneBg : paletteSpec.bg;

    const brightness = settings.brightness;
    const contrast = settings.contrast;
    const sat = settings.saturation;
    const ditherMode = settings.ditherMode;
    const isFloyd = ditherMode === "floyd-steinberg";

    // Pass 1: Color grade (brightness, contrast, saturation) + luminance extraction
    for (let i = 0; i < count; i++) {
      const p = i * 4;
      const alpha = img[p + 3] / 255;
      let r = (img[p] / 255) * alpha;
      let g = (img[p + 1] / 255) * alpha;
      let b = (img[p + 2] / 255) * alpha;

      // Contrast & brightness
      r = clamp((r - 0.5) * contrast + 0.5 + brightness, 0, 1);
      g = clamp((g - 0.5) * contrast + 0.5 + brightness, 0, 1);
      b = clamp((b - 0.5) * contrast + 0.5 + brightness, 0, 1);

      const luma = clamp(0.2126 * r + 0.7152 * g + 0.0722 * b, 0, 1);

      // Saturation adjustment
      if (sat !== 1) {
        r = clamp(luma + (r - luma) * sat, 0, 1);
        g = clamp(luma + (g - luma) * sat, 0, 1);
        b = clamp(luma + (b - luma) * sat, 0, 1);
      }

      this.lumaBuf[i] = luma;
      if (isFloyd) this.errBuf[i] = luma;

      if (useSceneColor) {
        this.rBuf[i] = Math.round(r * 255);
        this.gBuf[i] = Math.round(g * 255);
        this.bBuf[i] = Math.round(b * 255);
      } else {
        const mapped = samplePaletteStop(paletteSpec.stops, luma);
        this.rBuf[i] = mapped[0];
        this.gBuf[i] = mapped[1];
        this.bBuf[i] = mapped[2];
      }
    }

    const useEdge = settings.edgeDetection;
    const useCellFill = settings.renderStyle === "cell-fill";
    const isDuotone = settings.renderStyle === "duotone";
    const duotoneShadow = paletteSpec.stops[1];
    const duotoneBright = paletteSpec.stops[3];

    // Pass 2: Dithering + Edge glyph selection + AsciiFrame fill
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const luma = isFloyd ? clamp(this.errBuf[i], 0, 1) : this.lumaBuf[i];

        // Dither threshold modulation
        let dithered = luma;
        if (ditherMode === "bayer8") {
          const threshold = BAYER_8[(y & 7) * 8 + (x & 7)] - 0.5;
          dithered = clamp(luma + threshold / Math.max(4, rampMax), 0, 1);
        } else if (ditherMode === "bayer4") {
          const threshold = BAYER_4[(y & 3) * 4 + (x & 3)] - 0.5;
          dithered = clamp(luma + threshold / Math.max(3, rampMax * 0.8), 0, 1);
        } else if (ditherMode === "halftone") {
          const hx = ((x % 4) - 1.5) / 2;
          const hy = ((y % 4) - 1.5) / 2;
          const dot = Math.sqrt(hx * hx + hy * hy) * 0.7 - 0.5;
          dithered = clamp(luma + dot * 0.16, 0, 1);
        } else if (isFloyd) {
          const qIdx = Math.round(luma * rampMax);
          const qVal = qIdx / rampMax;
          const err = luma - qVal;
          if (x + 1 < cols) this.errBuf[i + 1] += err * (7 / 16);
          if (y + 1 < rows) {
            if (x > 0) this.errBuf[i + cols - 1] += err * (3 / 16);
            this.errBuf[i + cols] += err * (5 / 16);
            if (x + 1 < cols) this.errBuf[i + cols + 1] += err * (1 / 16);
          }
          dithered = qVal;
        }

        let glyph = ramp[Math.min(rampMax, Math.max(0, Math.round(dithered * rampMax)))];

        // Optional Sobel edge orientation pass for crisp structures
        if (useEdge && x > 0 && x < cols - 1 && y > 0 && y < rows - 1) {
          const tl = this.lumaBuf[(y - 1) * cols + (x - 1)];
          const tc = this.lumaBuf[(y - 1) * cols + x];
          const tr = this.lumaBuf[(y - 1) * cols + (x + 1)];
          const ml = this.lumaBuf[y * cols + (x - 1)];
          const mr = this.lumaBuf[y * cols + (x + 1)];
          const bl = this.lumaBuf[(y + 1) * cols + (x - 1)];
          const bc = this.lumaBuf[(y + 1) * cols + x];
          const br = this.lumaBuf[(y + 1) * cols + (x + 1)];
          const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
          const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
          const mag = gx * gx + gy * gy;
          if (mag > 0.34 && luma > 0.14) {
            const angle = Math.abs(Math.atan2(gy, gx));
            if (angle < 0.35 || angle > Math.PI - 0.35) glyph = EDGE_GLYPHS.vertical;
            else if (Math.abs(angle - Math.PI * 0.5) < 0.35) glyph = EDGE_GLYPHS.horizontal;
            else if ((gx > 0 && gy > 0) || (gx < 0 && gy < 0)) glyph = EDGE_GLYPHS.diagBack;
            else glyph = EDGE_GLYPHS.diagSlash;
          }
        }

        frame.glyphs[i] = glyph;

        if (isDuotone) {
          const mix = dithered;
          frame.r[i] = Math.round(duotoneShadow[0] + (duotoneBright[0] - duotoneShadow[0]) * mix);
          frame.g[i] = Math.round(duotoneShadow[1] + (duotoneBright[1] - duotoneShadow[1]) * mix);
          frame.b[i] = Math.round(duotoneShadow[2] + (duotoneBright[2] - duotoneShadow[2]) * mix);
        } else {
          frame.r[i] = this.rBuf[i];
          frame.g[i] = this.gBuf[i];
          frame.b[i] = this.bBuf[i];
        }

        frame.cellAlpha[i] = useCellFill ? Math.round(clamp(luma * 0.42, 0, 0.45) * 255) : 0;
        frame.heat[i] = luma > 0.82 ? Math.round((luma - 0.82) * 5.0 * 140) : 0;
      }
    }
  }
}
