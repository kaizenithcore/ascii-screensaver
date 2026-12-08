import { AsciiFrame } from "@/engine/asciiFrame";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";

interface Building {
  x: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
  layer: 0 | 1 | 2; // 0 far, 1 mid, 2 near
  windowsSeed: number;
  neonColor: string;
  hasSpire: boolean;
  hasSign: boolean;
  signText: string;
}

interface RainDrop {
  x: number;
  y: number;
  speed: number;
  len: number;
  layer: number;
}

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

const NEON_COLORS = ["#38f6ff", "#ff3d9a", "#a855f7", "#22d3ee", "#f472b6"];
const KANA_SIGNS = ["電脳", "東京", "深夜", "夢幻", "信号", "光速"];

/**
 * Scene 1 (Flagship): Cyberpunk Rain City
 * Generates a multi-layer parallax skyline with neon lighting, volumetric beams,
 * and wet street reflections in an offscreen pixel buffer, converts it in real time
 * to ASCII, then overlays kinetic rain streaks and subtle rooftop kaomojis.
 */
export class CyberpunkCityScene implements SceneInstance {
  private offscreen: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private buildings: Building[] = [];
  private rain: RainDrop[] = [];

  constructor() {
    this.offscreen = document.createElement("canvas");
    this.offscreen.width = 240;
    this.offscreen.height = 135;
    const ctx = this.offscreen.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D context unavailable for CyberpunkCityScene");
    this.ctx = ctx;

    // Generate deterministic multi-layer skyline
    for (let layer = 0 as 0 | 1 | 2; layer <= 2; layer = (layer + 1) as 0 | 1 | 2) {
      const count = layer === 0 ? 18 : layer === 1 ? 14 : 9;
      for (let i = 0; i < count; i++) {
        const seed = layer * 100 + i * 7.31;
        const w = (layer === 0 ? 0.05 : layer === 1 ? 0.065 : 0.08) + hash(seed + 1) * 0.045;
        const x = (i / count) + (hash(seed + 2) - 0.5) * 0.04;
        const h = (layer === 0 ? 0.42 : layer === 1 ? 0.34 : 0.28) + hash(seed + 3) * (layer === 0 ? 0.34 : 0.36);
        this.buildings.push({
          x,
          w,
          h,
          layer,
          windowsSeed: seed * 13.7,
          neonColor: NEON_COLORS[Math.floor(hash(seed + 4) * NEON_COLORS.length)],
          hasSpire: hash(seed + 5) > 0.65,
          hasSign: layer >= 1 && hash(seed + 6) > 0.52,
          signText: KANA_SIGNS[Math.floor(hash(seed + 7) * KANA_SIGNS.length)],
        });
      }
    }

    for (let i = 0; i < 140; i++) {
      this.rain.push({
        x: hash(i * 3.1),
        y: hash(i * 7.7),
        speed: 0.45 + hash(i * 11.3) * 0.75,
        len: 1 + Math.floor(hash(i * 5.9) * 2),
        layer: hash(i * 2.3),
      });
    }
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
    const horizonY = Math.floor(h * 0.78);

    // 1. Atmospheric cyberpunk twilight sky
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, "#05060f");
    sky.addColorStop(0.55, "#110d24");
    sky.addColorStop(0.85, "#1f1238");
    sky.addColorStop(1, "#2a1642");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Distant orbital moon / neon halo
    const moonX = w * 0.76 + Math.sin(t * 0.08) * w * 0.015;
    const moonY = h * 0.22;
    const moonGlow = ctx.createRadialGradient(moonX, moonY, 1, moonX, moonY, h * 0.22);
    moonGlow.addColorStop(0, "rgba(235, 245, 255, 0.92)");
    moonGlow.addColorStop(0.22, "rgba(102, 232, 255, 0.48)");
    moonGlow.addColorStop(0.55, "rgba(168, 85, 247, 0.16)");
    moonGlow.addColorStop(1, "rgba(10, 8, 22, 0)");
    ctx.fillStyle = moonGlow;
    ctx.fillRect(0, 0, w, horizonY);

    // Sweeping searchlight beams
    if (fx > 0.1) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (let b = 0; b < 2; b++) {
        const baseX = w * (b === 0 ? 0.28 : 0.68);
        const angle = -Math.PI * 0.5 + Math.sin(t * (0.28 + b * 0.13) + b * 2.1) * 0.48;
        const beamLen = h * 0.95;
        const tipX = baseX + Math.cos(angle) * beamLen;
        const tipY = horizonY + Math.sin(angle) * beamLen;
        const grad = ctx.createLinearGradient(baseX, horizonY, tipX, tipY);
        grad.addColorStop(0, b === 0 ? `rgba(56, 246, 255, ${0.22 * fx})` : `rgba(255, 61, 154, ${0.2 * fx})`);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(baseX - 3, horizonY);
        ctx.lineTo(tipX - 24, tipY);
        ctx.lineTo(tipX + 24, tipY);
        ctx.lineTo(baseX + 3, horizonY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Parallax Skyline Layers
    const pointerParallax = rc.pointer.inside ? (rc.pointer.x - 0.5) * rc.pointer.presence : Math.sin(t * 0.12) * 0.25;
    for (let layer = 0; layer <= 2; layer++) {
      const layerShift = pointerParallax * (layer + 1) * -6;
      const bodyColor = layer === 0 ? "#13132b" : layer === 1 ? "#0b0d1e" : "#060711";
      const fogAlpha = layer === 0 ? 0.28 : layer === 1 ? 0.14 : 0;

      for (const b of this.buildings) {
        if (b.layer !== layer) continue;
        const bx = Math.round(b.x * w + layerShift);
        const bw = Math.max(8, Math.round(b.w * w));
        const bh = Math.round(b.h * horizonY);
        const by = horizonY - bh;

        // Building silhouette
        ctx.fillStyle = bodyColor;
        ctx.fillRect(bx, by, bw, bh);

        // Spire + blinking beacon
        if (b.hasSpire) {
          const sx = bx + Math.floor(bw * 0.5);
          ctx.fillRect(sx, by - Math.round(h * 0.08), 2, Math.round(h * 0.08));
          const blink = Math.sin(t * 3.0 + b.windowsSeed) > 0.2;
          if (blink) {
            ctx.fillStyle = "#ff3d9a";
            ctx.fillRect(sx - 1, by - Math.round(h * 0.09), 3, 3);
          }
        }

        // Neon roof edge accent
        if (layer >= 1) {
          ctx.fillStyle = b.neonColor;
          ctx.globalAlpha = 0.65 - fogAlpha;
          ctx.fillRect(bx, by, bw, 1.5);
          ctx.globalAlpha = 1;
        }

        // Lit window grid
        const winStepX = layer === 0 ? 4 : 5;
        const winStepY = layer === 0 ? 5 : 6;
        for (let wy = by + 5; wy < horizonY - 4; wy += winStepY) {
          for (let wx = bx + 3; wx < bx + bw - 3; wx += winStepX) {
            const cellSeed = b.windowsSeed + wx * 0.37 + wy * 0.91;
            const flicker = Math.sin(t * 0.8 + cellSeed * 12) * 0.5 + 0.5;
            const threshold = layer === 0 ? 0.62 : 0.52;
            if (hash(cellSeed) > threshold && flicker > 0.22) {
              ctx.fillStyle =
                hash(cellSeed + 9) > 0.72
                  ? b.neonColor
                  : layer === 0
                    ? "#7dd3fc"
                    : "#e2e8f0";
              ctx.globalAlpha = (layer === 0 ? 0.35 : 0.7) * (0.65 + 0.35 * flicker);
              ctx.fillRect(wx, wy, 2, 2);
            }
          }
        }
        ctx.globalAlpha = 1;

        // Vertical holographic neon sign block
        if (b.hasSign && bw >= 12) {
          const pulse = 0.75 + 0.25 * Math.sin(t * 2.4 + b.windowsSeed);
          const signX = bx + Math.floor(bw * 0.22);
          const signY = by + Math.floor(bh * 0.22);
          const signH = Math.min(Math.floor(bh * 0.4), 26);
          ctx.fillStyle = b.neonColor;
          ctx.globalAlpha = 0.85 * pulse;
          ctx.fillRect(signX, signY, Math.max(3, Math.floor(bw * 0.32)), signH);
          ctx.globalAlpha = 1;
        }
      }

      // Layer mist separator
      if (fogAlpha > 0) {
        ctx.fillStyle = `rgba(42, 22, 68, ${fogAlpha})`;
        ctx.fillRect(0, horizonY - h * 0.24, w, h * 0.24);
      }
    }

    // 3. Street neon horizon line & wet reflections
    const streetGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    streetGrad.addColorStop(0, "#120c24");
    streetGrad.addColorStop(1, "#04050a");
    ctx.fillStyle = streetGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Copy & ripple-reflect lower skyline onto wet street
    const reflectH = h - horizonY;
    for (let y = 0; y < reflectH; y++) {
      const srcY = Math.max(0, horizonY - 1 - Math.floor(y * 1.4));
      const wave = Math.sin(y * 0.45 - t * 3.5) * (1.2 + y * 0.08);
      ctx.globalAlpha = Math.max(0.06, 0.42 - (y / reflectH) * 0.36);
      ctx.drawImage(this.offscreen, 0, srcY, w, 1, wave, horizonY + y, w, 1);
    }
    ctx.globalAlpha = 1;

    // 4. Interactive pointer spotlight & click EMP ripples
    if (rc.pointer.inside && rc.pointer.presence > 0.02) {
      const px = rc.pointer.x * w;
      const py = rc.pointer.y * h;
      const glow = ctx.createRadialGradient(px, py, 2, px, py, h * 0.28);
      glow.addColorStop(0, `rgba(110, 248, 255, ${0.55 * rc.pointer.presence})`);
      glow.addColorStop(0.5, `rgba(255, 61, 154, ${0.22 * rc.pointer.presence})`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    }

    for (const r of rc.ripples) {
      const rx = r.x * w;
      const ry = r.y * h;
      const rad = r.age * Math.max(w, h) * 0.55;
      const alpha = Math.max(0, 1 - r.age / 1.4);
      ctx.strokeStyle = `rgba(56, 246, 255, ${alpha * 0.85})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5. Convert offscreen pixels to real-time ASCII frame
    rc.converter.convertSource(this.offscreen, w, h, frame, rc.settings, [5, 6, 14]);

    // 6. Post-ASCII atmospheric rain & embedded kaomojis
    const { cols, rows } = frame;
    const rainDensity = Math.min(
      this.rain.length,
      Math.round(this.rain.length * Math.min(1, fx * 0.85))
    );
    const horizonRow = Math.floor(rows * 0.78);
    const useSceneColor = rc.settings.palette === "scene";

    for (let i = 0; i < rainDensity; i++) {
      const drop = this.rain[i];
      const ryNorm = (drop.y + t * drop.speed * (rc.settings.reducedMotion ? 0 : 1)) % 1;
      const rxNorm = (drop.x + ryNorm * -0.07 + 1) % 1;
      const c = Math.floor(rxNorm * cols);
      const r = Math.floor(ryNorm * rows);
      if (c < 0 || c >= cols || r < 0 || r >= rows) continue;

      const idx = r * cols + c;
      if (r >= horizonRow && drop.layer > 0.65) {
        // Street splash ripple
        frame.glyphs[idx] = Math.sin(t * 8 + i) > 0 ? "∘" : "~";
        if (useSceneColor) {
          frame.r[idx] = 130;
          frame.g[idx] = 240;
          frame.b[idx] = 255;
        }
        frame.heat[idx] = 140;
      } else {
        frame.glyphs[idx] = drop.layer > 0.5 ? "/" : "¦";
        if (useSceneColor) {
          const bright = drop.layer > 0.5 ? 210 : 145;
          frame.r[idx] = Math.round(bright * 0.65);
          frame.g[idx] = Math.round(bright * 0.92);
          frame.b[idx] = bright;
        }
        frame.heat[idx] = Math.max(frame.heat[idx], 75);
      }
    }

    // Embedded cyberpunk rooftop/street kaomoji watchers
    const kaomojis = SCENE_KAOMOJIS.cyberpunk;
    const kaoIndex = Math.floor(t * 0.12) % kaomojis.length;
    const watcher = kaomojis[kaoIndex];
    const ledgeCol = Math.max(2, Math.floor(cols * 0.14));
    const ledgeRow = Math.max(3, Math.floor(rows * 0.52));
    const watcherRgb: [number, number, number] = useSceneColor ? [102, 245, 255] : [frame.r[ledgeRow * cols + ledgeCol] || 220, frame.g[ledgeRow * cols + ledgeCol] || 240, frame.b[ledgeRow * cols + ledgeCol] || 255];
    if (rc.settings.charset === "kaomoji" || rc.settings.charset === "mixed" || fx > 0.35) {
      frame.stampText(ledgeCol, ledgeRow, watcher, watcherRgb, 190, 0.92);
    }
  }

  dispose(): void {
    // Nothing persistent to release beyond GC
  }
}
