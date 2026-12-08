import { AsciiFrame } from "@/engine/asciiFrame";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";

interface Petal {
  x: number;
  y: number;
  speedY: number;
  swayFreq: number;
  phase: number;
  glyph: string;
}

const PETAL_GLYPHS = ["✿", "❀", "·", "∘", "˚", "桜"];
const KANJI_WHISPERS = ["夜", "月", "風", "雨", "夢", "光"];

/**
 * Scene 2: Japanese Atmosphere
 * Misty mountains, luminous moon, Torii gate & pagoda silhouette over calm water,
 * warm paper lantern glow, drifting sakura petals, and serene kaomojis.
 */
export class JapaneseAtmosphereScene implements SceneInstance {
  private offscreen: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private petals: Petal[] = [];

  constructor() {
    this.offscreen = document.createElement("canvas");
    this.offscreen.width = 240;
    this.offscreen.height = 135;
    const ctx = this.offscreen.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D context unavailable for JapaneseAtmosphereScene");
    this.ctx = ctx;

    for (let i = 0; i < 42; i++) {
      const s = Math.sin(i * 91.7) * 43758.5;
      const r1 = s - Math.floor(s);
      const s2 = Math.sin(i * 37.3) * 19283.1;
      const r2 = s2 - Math.floor(s2);
      this.petals.push({
        x: r1,
        y: r2,
        speedY: 0.04 + r1 * 0.06,
        swayFreq: 1.2 + r2 * 2.0,
        phase: r1 * Math.PI * 2,
        glyph: PETAL_GLYPHS[i % PETAL_GLYPHS.length],
      });
    }
  }

  private drawMountainLayer(
    ctx: CanvasRenderingContext2D,
    w: number,
    baseY: number,
    amp: number,
    freq: number,
    phase: number,
    color: string
  ): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, baseY + amp);
    for (let x = 0; x <= w; x += 3) {
      const nx = x / w;
      const ridge =
        Math.sin(nx * freq + phase) * 0.55 +
        Math.sin(nx * freq * 2.3 + phase * 1.7) * 0.3 +
        Math.cos(nx * freq * 4.1 + phase * 0.5) * 0.15;
      ctx.lineTo(x, baseY - Math.abs(ridge) * amp);
    }
    ctx.lineTo(w, baseY + amp);
    ctx.closePath();
    ctx.fill();
  }

  render(rc: SceneRenderContext, frame: AsciiFrame): void {
    const w = Math.max(160, Math.min(360, rc.cols * 2));
    const h = Math.max(90, Math.min(220, rc.rows * 2));
    if (this.offscreen.width !== w || this.offscreen.height !== h) {
      this.offscreen.width = w;
      this.offscreen.height = h;
    }

    const ctx = this.ctx;
    const t = rc.time;
    const fx = rc.settings.effectIntensity;
    const waterY = Math.floor(h * 0.72);

    // 1. Indigo twilight sky
    const sky = ctx.createLinearGradient(0, 0, 0, waterY);
    sky.addColorStop(0, "#070913");
    sky.addColorStop(0.55, "#11172b");
    sky.addColorStop(1, "#22253f");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // 2. Moon & atmospheric halo
    const moonX = w * 0.34;
    const moonY = h * 0.25;
    const moonR = Math.max(10, Math.min(w, h) * 0.11);
    const halo = ctx.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 3.4);
    halo.addColorStop(0, "rgba(255, 246, 234, 0.98)");
    halo.addColorStop(0.28, "rgba(247, 178, 196, 0.45)");
    halo.addColorStop(0.65, "rgba(100, 116, 170, 0.15)");
    halo.addColorStop(1, "rgba(10, 12, 24, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, waterY);

    ctx.fillStyle = "#fff5eb";
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();

    // 3. Misty layered mountains
    const drift = rc.pointer.inside ? (rc.pointer.x - 0.5) * rc.pointer.presence * 6 : Math.sin(t * 0.08) * 1.5;
    this.drawMountainLayer(ctx, w, waterY - h * 0.12, h * 0.24, 3.2, 0.8 + drift * 0.02, "#191e36");
    this.drawMountainLayer(ctx, w, waterY - h * 0.04, h * 0.17, 4.4, 2.3 + drift * 0.04, "#111526");

    // Soft mist ribbon
    const mist = ctx.createLinearGradient(0, waterY - h * 0.18, 0, waterY);
    mist.addColorStop(0, "rgba(203, 213, 225, 0)");
    mist.addColorStop(1, "rgba(203, 213, 225, 0.18)");
    ctx.fillStyle = mist;
    ctx.fillRect(0, waterY - h * 0.18, w, h * 0.18);

    // 4. Torii Gate standing in calm water (center-right)
    const tx = w * 0.62;
    const gateW = Math.max(26, w * 0.18);
    const gateH = Math.max(24, h * 0.29);
    const gateTopY = waterY - gateH + 4;

    ctx.fillStyle = "#d93b4f";
    // Kasagi (curved top beam)
    ctx.beginPath();
    ctx.moveTo(tx - gateW * 0.66, gateTopY - 3);
    ctx.quadraticCurveTo(tx, gateTopY + 3, tx + gateW * 0.66, gateTopY - 3);
    ctx.lineTo(tx + gateW * 0.62, gateTopY + 3);
    ctx.quadraticCurveTo(tx, gateTopY + 7, tx - gateW * 0.62, gateTopY + 3);
    ctx.closePath();
    ctx.fill();

    // Nuki (secondary horizontal beam)
    ctx.fillRect(tx - gateW * 0.48, gateTopY + gateH * 0.22, gateW * 0.96, 3);
    // Two pillars
    const pillarOffset = gateW * 0.34;
    ctx.fillRect(tx - pillarOffset - 2, gateTopY + 2, 4, gateH);
    ctx.fillRect(tx + pillarOffset - 2, gateTopY + 2, 4, gateH);
    // Center tablet
    ctx.fillStyle = "#f5b7b1";
    ctx.fillRect(tx - 2, gateTopY + 3, 4, gateH * 0.19);

    // Warm paper lantern glow on the left shore
    const lanX = w * 0.18;
    const lanY = waterY - h * 0.08;
    const lanternPulse = 0.85 + 0.15 * Math.sin(t * 2.1);
    const lanGlow = ctx.createRadialGradient(lanX, lanY, 1, lanX, lanY, h * 0.16);
    lanGlow.addColorStop(0, `rgba(255, 224, 150, ${0.95 * lanternPulse})`);
    lanGlow.addColorStop(0.4, `rgba(245, 130, 68, ${0.42 * lanternPulse})`);
    lanGlow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = lanGlow;
    ctx.fillRect(0, waterY - h * 0.25, w * 0.4, h * 0.28);

    // Shoreline silhouette
    ctx.fillStyle = "#080a12";
    ctx.fillRect(0, waterY - 3, w * 0.26, 5);

    // 5. Water reflections
    const reflectH = h - waterY;
    ctx.fillStyle = "#080c17";
    ctx.fillRect(0, waterY, w, reflectH);
    for (let y = 0; y < reflectH; y++) {
      const srcY = Math.max(0, waterY - 1 - Math.floor(y * 1.15));
      const ripple = Math.sin(y * 0.38 - t * 1.8) * (0.8 + y * 0.05);
      ctx.globalAlpha = Math.max(0.08, 0.52 - (y / reflectH) * 0.42);
      ctx.drawImage(this.offscreen, 0, srcY, w, 1, ripple, waterY + y, w, 1);
    }
    ctx.globalAlpha = 1;

    // Pointer moonlit ripple
    if (rc.pointer.inside && rc.pointer.presence > 0.02) {
      const px = rc.pointer.x * w;
      const py = rc.pointer.y * h;
      const glow = ctx.createRadialGradient(px, py, 1, px, py, h * 0.22);
      glow.addColorStop(0, `rgba(247, 178, 196, ${0.42 * rc.pointer.presence})`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    }

    for (const r of rc.ripples) {
      const rad = r.age * Math.max(w, h) * 0.42;
      const alpha = Math.max(0, 1 - r.age / 1.5);
      ctx.strokeStyle = `rgba(247, 178, 196, ${alpha * 0.75})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x * w, r.y * h, rad, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6. Real-time pixel-to-ASCII conversion
    rc.converter.convertSource(this.offscreen, w, h, frame, rc.settings, [7, 9, 18]);

    // 7. Drifting sakura petals & tranquil kaomojis
    const { cols, rows } = frame;
    const useSceneColor = rc.settings.palette === "scene";
    const petalCount = Math.min(
      this.petals.length,
      Math.round(this.petals.length * Math.min(1, 0.35 + fx * 0.65))
    );

    for (let i = 0; i < petalCount; i++) {
      const p = this.petals[i];
      const py = (p.y + t * p.speedY * (rc.settings.reducedMotion ? 0 : 1)) % 1;
      const px = (p.x + Math.sin(t * p.swayFreq + p.phase) * 0.04 + t * 0.015 + 10) % 1;
      const c = Math.floor(px * cols);
      const r = Math.floor(py * rows);
      if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
      const idx = r * cols + c;
      frame.glyphs[idx] = p.glyph;
      if (useSceneColor) {
        frame.r[idx] = 248;
        frame.g[idx] = 186;
        frame.b[idx] = 206;
      }
      frame.heat[idx] = Math.max(frame.heat[idx], 130);
    }

    // Occasional poetic kanji whisper in upper mist
    if (fx > 0.25) {
      const whisper = KANJI_WHISPERS[Math.floor(t * 0.15) % KANJI_WHISPERS.length];
      const wc = Math.floor(cols * 0.12);
      const wr = Math.floor(rows * 0.18);
      if (wc < cols && wr < rows) {
        frame.stampText(wc, wr, whisper, useSceneColor ? [203, 213, 225] : [frame.r[wr * cols + wc] || 200, frame.g[wr * cols + wc] || 210, frame.b[wr * cols + wc] || 225], 110, 0.7);
      }
    }

    // Serene kaomoji resting by the lantern
    const kao = SCENE_KAOMOJIS.japanese[Math.floor(t * 0.1) % SCENE_KAOMOJIS.japanese.length];
    const kc = Math.max(2, Math.floor(cols * 0.15));
    const kr = Math.min(rows - 3, Math.floor(rows * 0.7));
    if (rc.settings.charset === "kaomoji" || rc.settings.charset === "mixed" || fx > 0.35) {
      frame.stampText(kc, kr, kao, useSceneColor ? [252, 216, 175] : [255, 230, 195], 170, 0.9);
    }
  }

  dispose(): void {
    // No GPU resources allocated
  }
}
