import { AsciiFrame } from "@/engine/asciiFrame";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";

/**
 * Scene 7: Custom Image / Live Sampler
 * Ships with a locally generated high-contrast cyber-monolith artwork out of the box,
 * and seamlessly accepts any user-dropped or uploaded PNG/JPG/WebP image,
 * adding subtle living lighting & cursor ripples before converting to ASCII in real time.
 */
export class CustomImageScene implements SceneInstance {
  private offscreen: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private workCanvas: HTMLCanvasElement;
  private workCtx: CanvasRenderingContext2D;

  constructor() {
    this.offscreen = document.createElement("canvas");
    this.offscreen.width = 320;
    this.offscreen.height = 180;
    const ctx = this.offscreen.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D context unavailable for CustomImageScene");
    this.ctx = ctx;

    this.workCanvas = document.createElement("canvas");
    this.workCanvas.width = 320;
    this.workCanvas.height = 180;
    const wCtx = this.workCanvas.getContext("2d", { alpha: false });
    if (!wCtx) throw new Error("2D work context unavailable");
    this.workCtx = wCtx;
  }

  private renderDefaultArtwork(w: number, h: number, t: number): void {
    const ctx = this.offscreen.getContext("2d", { alpha: false })!;
    const horizonY = Math.floor(h * 0.68);

    // Twilight sky
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, "#05060f");
    sky.addColorStop(0.55, "#141129");
    sky.addColorStop(1, "#2d1e48");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Luminous ring portal behind monolith
    const cx = w * 0.5;
    const cy = h * 0.42;
    const portalR = Math.min(w, h) * 0.28;
    const ringGlow = ctx.createRadialGradient(cx, cy, portalR * 0.55, cx, cy, portalR * 1.45);
    ringGlow.addColorStop(0, "rgba(255, 224, 240, 0.92)");
    ringGlow.addColorStop(0.42, "rgba(180, 151, 207, 0.52)");
    ringGlow.addColorStop(0.75, "rgba(56, 246, 255, 0.2)");
    ringGlow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = ringGlow;
    ctx.fillRect(0, 0, w, horizonY);

    ctx.strokeStyle = "#f4c4ec";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, portalR, 0, Math.PI * 2);
    ctx.stroke();

    // Floating obsidian monolith
    const monoW = Math.max(18, w * 0.085);
    const monoH = h * 0.42;
    const hoverY = Math.sin(t * 0.9) * 3;
    ctx.fillStyle = "#080912";
    ctx.fillRect(cx - monoW * 0.5, horizonY - monoH - 12 + hoverY, monoW, monoH);

    // Glowing rune slit on monolith
    ctx.fillStyle = "#38f6ff";
    ctx.fillRect(cx - 1.5, horizonY - monoH * 0.72 + hoverY, 3, monoH * 0.36);

    // Reflective water plane
    const water = ctx.createLinearGradient(0, horizonY, 0, h);
    water.addColorStop(0, "#19132c");
    water.addColorStop(1, "#05060c");
    ctx.fillStyle = water;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    for (let y = 0; y < h - horizonY; y++) {
      const srcY = Math.max(0, horizonY - 1 - Math.floor(y * 1.2));
      const wave = Math.sin(y * 0.4 - t * 2.4) * (1.2 + y * 0.07);
      ctx.globalAlpha = Math.max(0.08, 0.48 - (y / (h - horizonY)) * 0.4);
      ctx.drawImage(this.offscreen, 0, srcY, w, 1, wave, horizonY + y, w, 1);
    }
    ctx.globalAlpha = 1;
  }

  render(rc: SceneRenderContext, frame: AsciiFrame): void {
    const w = Math.max(160, Math.min(360, rc.cols * 2));
    const h = Math.max(90, Math.min(220, rc.rows * 2));
    if (this.offscreen.width !== w || this.offscreen.height !== h) {
      this.offscreen.width = w;
      this.offscreen.height = h;
      this.workCanvas.width = w;
      this.workCanvas.height = h;
    }

    const t = rc.time;
    const fx = rc.settings.effectIntensity;

    if (rc.customImage && rc.customImage.complete && rc.customImage.naturalWidth > 0) {
      // Draw user-provided image cleanly into workCanvas with gentle breathing zoom & scanlight
      const ctx = this.workCtx;
      ctx.fillStyle = "#05060a";
      ctx.fillRect(0, 0, w, h);

      const zoom = 1 + (rc.settings.reducedMotion ? 0 : Math.sin(t * 0.35) * 0.02);
      const srcW = rc.customImage.naturalWidth;
      const srcH = rc.customImage.naturalHeight;
      const srcAspect = srcW / srcH;
      const dstAspect = w / h;

      let dw = w * zoom;
      let dh = h * zoom;
      if (srcAspect > dstAspect) {
        dw = dh * srcAspect;
      } else {
        dh = dw / srcAspect;
      }
      const dx = (w - dw) * 0.5 + (rc.pointer.inside ? (rc.pointer.x - 0.5) * -8 : 0);
      const dy = (h - dh) * 0.5 + (rc.pointer.inside ? (rc.pointer.y - 0.5) * -6 : 0);
      ctx.drawImage(rc.customImage, dx, dy, dw, dh);

      // Subtle living illumination sweep & cursor ripple
      if (fx > 0.05 && !rc.settings.reducedMotion) {
        const sweepY = ((t * 0.12) % 1.2 - 0.1) * h;
        const beam = ctx.createLinearGradient(0, sweepY - 14, 0, sweepY + 14);
        beam.addColorStop(0, "rgba(255,255,255,0)");
        beam.addColorStop(0.5, `rgba(180,240,255,${0.14 * fx})`);
        beam.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = beam;
        ctx.fillRect(0, sweepY - 14, w, 28);
      }

      if (rc.pointer.inside && rc.pointer.presence > 0.02) {
        const glow = ctx.createRadialGradient(
          rc.pointer.x * w,
          rc.pointer.y * h,
          2,
          rc.pointer.x * w,
          rc.pointer.y * h,
          h * 0.25
        );
        glow.addColorStop(0, `rgba(255,255,255,${0.32 * rc.pointer.presence})`);
        glow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
      }

      rc.converter.convertSource(this.workCanvas, w, h, frame, rc.settings, [6, 7, 12], false);
    } else {
      this.renderDefaultArtwork(w, h, t);
      rc.converter.convertSource(this.offscreen, w, h, frame, rc.settings, [6, 7, 13], false);
    }

    // Subtle companion kaomoji
    if (rc.settings.charset === "kaomoji" || rc.settings.charset === "mixed") {
      const kao = SCENE_KAOMOJIS.custom[Math.floor(t * 0.12) % SCENE_KAOMOJIS.custom.length];
      frame.stampText(Math.max(2, Math.floor(rc.cols * 0.06)), Math.max(2, Math.floor(rc.rows * 0.86)), kao, [226, 240, 255], 160, 0.85);
    }
  }

  dispose(): void {
    // Nothing persistent to free
  }
}
