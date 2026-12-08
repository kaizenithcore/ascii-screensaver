/**
 * Reusable pre-allocated ASCII grid frame buffer.
 * Zero allocations during steady-state rendering loops.
 */
export class AsciiFrame {
  cols = 0;
  rows = 0;
  glyphs: string[] = [];
  /** Foreground RGB 0..255 */
  r = new Uint8Array(0);
  g = new Uint8Array(0);
  b = new Uint8Array(0);
  /** Cell background tint alpha 0..255 */
  cellAlpha = new Uint8Array(0);
  /** Phosphor/effect heat 0..255 */
  heat = new Uint8Array(0);
  /** Background RGB for whole frame */
  bg: [number, number, number] = [5, 6, 10];

  resize(cols: number, rows: number): void {
    const safeCols = Math.max(1, cols);
    const safeRows = Math.max(1, rows);
    if (safeCols === this.cols && safeRows === this.rows) return;
    this.cols = safeCols;
    this.rows = safeRows;
    const count = safeCols * safeRows;
    this.glyphs = new Array<string>(count).fill(" ");
    this.r = new Uint8Array(count);
    this.g = new Uint8Array(count);
    this.b = new Uint8Array(count);
    this.cellAlpha = new Uint8Array(count);
    this.heat = new Uint8Array(count);
  }

  /**
   * Stamp a multi-character string (such as a kaomoji or kana phrase) directly into the ASCII grid.
   */
  stampText(
    col: number,
    row: number,
    text: string,
    rgb: [number, number, number],
    heatVal = 160,
    opacity = 1
  ): void {
    if (row < 0 || row >= this.rows) return;
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
      const c = col + i;
      if (c < 0 || c >= this.cols) continue;
      const idx = row * this.cols + c;
      this.glyphs[idx] = chars[i];
      if (opacity >= 0.99) {
        this.r[idx] = rgb[0];
        this.g[idx] = rgb[1];
        this.b[idx] = rgb[2];
      } else {
        this.r[idx] = Math.round(this.r[idx] * (1 - opacity) + rgb[0] * opacity);
        this.g[idx] = Math.round(this.g[idx] * (1 - opacity) + rgb[1] * opacity);
        this.b[idx] = Math.round(this.b[idx] * (1 - opacity) + rgb[2] * opacity);
      }
      this.heat[idx] = Math.max(this.heat[idx], heatVal);
    }
  }
}
