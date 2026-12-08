import type { AsciiFrame } from "@/engine/asciiFrame";
import { buildAllAtlasGlyphs } from "@/engine/charsets";
import { createNearestTexture, FULLSCREEN_VERTEX, linkProgram, type LinkedProgram } from "@/engine/webglHelpers";

const FONT_STACK =
  '"JetBrains Mono", "Cascadia Mono", "Fira Code", "SF Mono", Consolas, "MS Gothic", ui-monospace, monospace';

const ATLAS_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D uAtlas;
uniform sampler2D uGlyphTex;
uniform sampler2D uColorTex;
uniform ivec2 uCell;
uniform ivec2 uGrid;
uniform int uAtlasColumns;
uniform vec2 uResolution;
uniform vec2 uOrigin;
uniform vec3 uBackground;
uniform float uScanlines;
uniform float uGlow;
uniform float uVignette;
uniform float uOpacity;
uniform float uTime;

out vec4 outColor;

void main() {
  vec2 frag = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y);
  vec2 local = frag - uOrigin;
  ivec2 q = ivec2(floor(local));
  ivec2 cell = q / uCell;

  vec3 col = uBackground;

  if (all(greaterThanEqual(q, ivec2(0))) && all(lessThan(cell, uGrid))) {
    vec4 gData = texelFetch(uGlyphTex, cell, 0);
    vec4 cData = texelFetch(uColorTex, cell, 0);

    int glyphLo = int(gData.r * 255.0 + 0.5);
    int glyphHi = int(gData.g * 255.0 + 0.5);
    int glyphIdx = glyphLo + glyphHi * 256;
    float heat = gData.b;

    ivec2 inCell = q - cell * uCell;
    ivec2 texel = ivec2(glyphIdx % uAtlasColumns, glyphIdx / uAtlasColumns) * uCell + inCell;
    float cov = texelFetch(uAtlas, texel, 0).a;

    // Optional cell fill tint
    if (cData.a > 0.005) {
      col = mix(col, cData.rgb * 0.45, cData.a);
    }

    // Subtle phosphor halo around bright cells
    if (uGlow > 0.01 && heat > 0.02) {
      vec2 uvCell = (vec2(inCell) + 0.5) / vec2(uCell) - 0.5;
      float halo = exp(-dot(uvCell, uvCell) * 5.2) * heat * uGlow * 0.32;
      col += cData.rgb * halo;
    }

    // Main glyph ink
    vec3 ink = mix(cData.rgb, min(cData.rgb * 1.35 + 0.18, vec3(1.0)), heat * uGlow * 0.65);
    col = mix(col, ink, cov);
  }

  // Subtle CRT scanlines
  if (uScanlines > 0.01) {
    float scan = 0.5 + 0.5 * sin(frag.y * 1.85 + uTime * 2.0);
    col *= 1.0 - uScanlines * 0.18 * scan;
  }

  // Subtle vignette
  if (uVignette > 0.01) {
    vec2 uv = gl_FragCoord.xy / uResolution;
    vec2 d = uv * (1.0 - uv);
    float vig = clamp(pow(d.x * d.y * 16.0, 0.28 * uVignette), 0.0, 1.0);
    col *= mix(1.0, vig, uVignette * 0.85);
  }

  outColor = vec4(col * uOpacity, uOpacity);
}`;

export interface RenderOutputOptions {
  fontSize: number;
  density: number;
  scanlines: number;
  glow: number;
  vignette: number;
  opacity: number;
  time: number;
}

/**
 * Renders an AsciiFrame onto a target display <canvas>.
 * Uses an ultra-fast WebGL2 glyph-atlas shader (1 draw call per frame),
 * with an automatic Canvas 2D fallback if WebGL2 is unavailable.
 */
export class AsciiDisplayRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private program: LinkedProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private atlasTex: WebGLTexture | null = null;
  private glyphTex: WebGLTexture | null = null;
  private colorTex: WebGLTexture | null = null;

  private glyphMap = new Map<string, number>();
  private atlasCanvas: HTMLCanvasElement;
  private atlasCtx: CanvasRenderingContext2D;
  private atlasCols = 1;
  private maxTexSize = 4096;

  private glyphBuf = new Uint8Array(0);
  private colorBuf = new Uint8Array(0);
  private texCols = 0;
  private texRows = 0;

  public cellW = 10;
  public cellH = 18;
  public cellCssW = 10;
  public cellCssH = 18;
  public gridCols = 80;
  public gridRows = 45;
  private originX = 0;
  private originY = 0;
  private builtKey = "";

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.atlasCanvas = document.createElement("canvas");
    const aCtx = this.atlasCanvas.getContext("2d");
    if (!aCtx) throw new Error("2D context unavailable for glyph atlas");
    this.atlasCtx = aCtx;

    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });

    if (gl) {
      const prog = linkProgram(gl, FULLSCREEN_VERTEX, ATLAS_FRAGMENT);
      if (prog) {
        this.gl = gl;
        this.program = prog;
        this.vao = gl.createVertexArray();
        this.atlasTex = createNearestTexture(gl);
        this.glyphTex = createNearestTexture(gl);
        this.colorTex = createNearestTexture(gl);
        this.maxTexSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
      }
    }

    if (!this.gl) {
      this.ctx2d = canvas.getContext("2d", { alpha: false });
    }
  }

  /**
   * Computes grid dimensions and rebuilds the glyph atlas only when fontSize/density/DPR changes.
   */
  syncMetrics(
    cssWidth: number,
    cssHeight: number,
    dpr: number,
    fontSize: number,
    density: number
  ): { cols: number; rows: number } {
    const safeW = Math.max(64, cssWidth);
    const safeH = Math.max(64, cssHeight);
    const ratio = Math.min(dpr, 2);
    const pxW = Math.max(1, Math.round(safeW * ratio));
    const pxH = Math.max(1, Math.round(safeH * ratio));

    if (this.canvas.width !== pxW || this.canvas.height !== pxH) {
      this.canvas.width = pxW;
      this.canvas.height = pxH;
    }

    const effectiveFont = Math.max(6, Math.min(32, fontSize / Math.max(0.4, density)));
    const key = `${pxW}:${pxH}:${ratio.toFixed(2)}:${effectiveFont.toFixed(2)}`;
    if (key === this.builtKey) {
      return { cols: this.gridCols, rows: this.gridRows };
    }
    this.builtKey = key;

    const fontPx = Math.max(6, effectiveFont * ratio);
    const fontStr = `${fontPx}px ${FONT_STACK}`;
    this.atlasCtx.font = fontStr;
    const metrics = this.atlasCtx.measureText("M");
    const cellW = Math.max(4, Math.ceil(metrics.width * 1.06));
    const cellH = Math.max(6, Math.ceil(fontPx * 1.24));

    this.cellW = cellW;
    this.cellH = cellH;
    this.cellCssW = cellW / ratio;
    this.cellCssH = cellH / ratio;
    this.gridCols = Math.max(16, Math.floor(pxW / cellW));
    this.gridRows = Math.max(10, Math.floor(pxH / cellH));
    this.originX = Math.floor((pxW - this.gridCols * cellW) * 0.5);
    this.originY = Math.floor((pxH - this.gridRows * cellH) * 0.5);

    if (this.gl && this.atlasTex) {
      this.rebuildAtlas(fontStr, cellW, cellH, metrics);
    }

    return { cols: this.gridCols, rows: this.gridRows };
  }

  private rebuildAtlas(
    fontStr: string,
    cellW: number,
    cellH: number,
    metrics: TextMetrics
  ): void {
    const gl = this.gl;
    if (!gl || !this.atlasTex) return;

    const glyphs = buildAllAtlasGlyphs();
    this.glyphMap.clear();
    glyphs.forEach((ch, idx) => this.glyphMap.set(ch, idx));

    const columns = Math.max(1, Math.min(glyphs.length, Math.floor(this.maxTexSize / cellW)));
    const rows = Math.ceil(glyphs.length / columns);
    this.atlasCols = columns;
    this.atlasCanvas.width = columns * cellW;
    this.atlasCanvas.height = rows * cellH;

    const ctx = this.atlasCtx;
    ctx.clearRect(0, 0, this.atlasCanvas.width, this.atlasCanvas.height);
    ctx.font = fontStr;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#ffffff";

    const ascent = metrics.actualBoundingBoxAscent || cellH * 0.72;
    const descent = metrics.actualBoundingBoxDescent || cellH * 0.18;
    const baseline = cellH * 0.5 + (ascent - descent) * 0.5;

    for (let i = 0; i < glyphs.length; i++) {
      const ch = glyphs[i];
      if (ch === " ") continue;
      const col = i % columns;
      const row = Math.floor(i / columns);
      const cx = col * cellW + cellW * 0.5;
      const cy = row * cellH + baseline;
      // Clip wide CJK/emoji glyphs cleanly inside cell bounds
      ctx.save();
      ctx.beginPath();
      ctx.rect(col * cellW, row * cellH, cellW, cellH);
      ctx.clip();
      ctx.fillText(ch, cx, cy, cellW * 0.96);
      ctx.restore();
    }

    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.atlasCanvas);
  }

  render(frame: AsciiFrame, opts: RenderOutputOptions): void {
    if (this.gl && this.program && this.vao && this.atlasTex && this.glyphTex && this.colorTex) {
      this.renderWebGL(frame, opts);
    } else if (this.ctx2d) {
      this.render2D(frame, opts);
    }
  }

  private renderWebGL(frame: AsciiFrame, opts: RenderOutputOptions): void {
    const gl = this.gl!;
    const { cols, rows } = frame;
    const count = cols * rows;

    if (this.glyphBuf.length !== count * 4) {
      this.glyphBuf = new Uint8Array(count * 4);
      this.colorBuf = new Uint8Array(count * 4);
    }

    for (let i = 0; i < count; i++) {
      const idx = this.glyphMap.get(frame.glyphs[i]) ?? 0;
      const o = i * 4;
      this.glyphBuf[o] = idx & 255;
      this.glyphBuf[o + 1] = (idx >> 8) & 255;
      this.glyphBuf[o + 2] = frame.heat[i];
      this.glyphBuf[o + 3] = 255;

      this.colorBuf[o] = frame.r[i];
      this.colorBuf[o + 1] = frame.g[i];
      this.colorBuf[o + 2] = frame.b[i];
      this.colorBuf[o + 3] = frame.cellAlpha[i];
    }

    const sizeChanged = cols !== this.texCols || rows !== this.texRows;
    if (sizeChanged) {
      this.texCols = cols;
      this.texRows = rows;
    }

    gl.bindTexture(gl.TEXTURE_2D, this.glyphTex);
    if (sizeChanged) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.glyphBuf);
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, this.glyphBuf);
    }

    gl.bindTexture(gl.TEXTURE_2D, this.colorTex);
    if (sizeChanged) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.colorBuf);
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, this.colorBuf);
    }

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.BLEND);
    gl.useProgram(this.program!.program);
    gl.bindVertexArray(this.vao);

    const u = this.program!.uniforms;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.uniform1i(u.uAtlas, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.glyphTex);
    gl.uniform1i(u.uGlyphTex, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.colorTex);
    gl.uniform1i(u.uColorTex, 2);

    gl.uniform2i(u.uCell, this.cellW, this.cellH);
    gl.uniform2i(u.uGrid, cols, rows);
    gl.uniform1i(u.uAtlasColumns, this.atlasCols);
    gl.uniform2f(u.uResolution, this.canvas.width, this.canvas.height);
    gl.uniform2f(u.uOrigin, this.originX, this.originY);
    gl.uniform3f(u.uBackground, frame.bg[0] / 255, frame.bg[1] / 255, frame.bg[2] / 255);
    gl.uniform1f(u.uScanlines, opts.scanlines);
    gl.uniform1f(u.uGlow, opts.glow);
    gl.uniform1f(u.uVignette, opts.vignette);
    gl.uniform1f(u.uOpacity, opts.opacity);
    gl.uniform1f(u.uTime, opts.time);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  private render2D(frame: AsciiFrame, opts: RenderOutputOptions): void {
    const ctx = this.ctx2d!;
    const { cols, rows } = frame;
    ctx.fillStyle = `rgb(${frame.bg[0]}, ${frame.bg[1]}, ${frame.bg[2]})`;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.globalAlpha = opts.opacity;

    const fontPx = Math.max(6, Math.round(this.cellH * 0.8));
    ctx.font = `${fontPx}px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let y = 0; y < rows; y++) {
      const py = this.originY + y * this.cellH + this.cellH * 0.5;
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const ch = frame.glyphs[i];
        if (ch === " " && frame.cellAlpha[i] === 0) continue;
        const px = this.originX + x * this.cellW + this.cellW * 0.5;
        if (frame.cellAlpha[i] > 2) {
          ctx.fillStyle = `rgba(${frame.r[i]}, ${frame.g[i]}, ${frame.b[i]}, ${(frame.cellAlpha[i] / 255) * 0.45})`;
          ctx.fillRect(this.originX + x * this.cellW, this.originY + y * this.cellH, this.cellW, this.cellH);
        }
        if (ch !== " ") {
          ctx.fillStyle = `rgb(${frame.r[i]}, ${frame.g[i]}, ${frame.b[i]})`;
          ctx.fillText(ch, px, py);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  dispose(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.program) gl.deleteProgram(this.program.program);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.atlasTex) gl.deleteTexture(this.atlasTex);
    if (this.glyphTex) gl.deleteTexture(this.glyphTex);
    if (this.colorTex) gl.deleteTexture(this.colorTex);
    this.gl = null;
  }
}
