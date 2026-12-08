import { AsciiFrame } from "@/engine/asciiFrame";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";

interface Ember {
  x: number;
  y: number;
  speedY: number;
  driftPhase: number;
  glyph: string;
}

const EMBER_GLYPHS = ["·", "∙", "∘", "✦", "˚"];

/**
 * Scene 9: Ashen Knight — Dark Fantasy Vigil (xewljv homage)
 * A lone Dark Souls / Elden Ring-inspired knight raising a greatsword
 * with a wind-animated tattered cloak, fine engraved rim lighting,
 * and drifting embers over pure abyssal black (#000000).
 */
export class DarkFantasyScene implements SceneInstance {
  private offscreen: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private embers: Ember[] = [];

  constructor() {
    this.offscreen = document.createElement("canvas");
    this.offscreen.width = 280;
    this.offscreen.height = 160;
    const ctx = this.offscreen.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D context unavailable for DarkFantasyScene");
    this.ctx = ctx;

    for (let i = 0; i < 36; i++) {
      const h1 = Math.sin(i * 53.7) * 43758.5;
      const h2 = Math.sin(i * 19.1) * 28471.3;
      const r1 = h1 - Math.floor(h1);
      const r2 = h2 - Math.floor(h2);
      this.embers.push({
        x: 0.25 + r1 * 0.5,
        y: 0.2 + r2 * 0.75,
        speedY: 0.03 + r1 * 0.05,
        driftPhase: r2 * Math.PI * 2,
        glyph: EMBER_GLYPHS[i % EMBER_GLYPHS.length],
      });
    }
  }

  render(rc: SceneRenderContext, frame: AsciiFrame): void {
    const w = Math.max(180, Math.min(380, rc.cols * 2));
    const h = Math.max(100, Math.min(240, rc.rows * 2));
    if (this.offscreen.width !== w || this.offscreen.height !== h) {
      this.offscreen.width = w;
      this.offscreen.height = h;
    }

    const ctx = this.ctx;
    const t = rc.time;
    const rm = rc.settings.reducedMotion;
    const fx = rc.settings.effectIntensity;

    // Pure abyssal black background
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.53;
    const s = Math.min(w, h) * 0.36; // Hero scale
    const breath = rm ? 0 : Math.sin(t * 1.15) * (s * 0.014);
    const wind = rm ? 0 : t * 2.1;

    // Subtle cold moonlight/ember rim behind knight
    const lightX = rc.pointer.inside ? (rc.pointer.x - 0.5) * rc.pointer.presence * s * 0.7 : -s * 0.15;
    const lightY = rc.pointer.inside ? (rc.pointer.y - 0.5) * rc.pointer.presence * s * 0.5 : -s * 0.35;
    const aura = ctx.createRadialGradient(cx + lightX * 0.4, cy + lightY * 0.4, s * 0.05, cx, cy, s * 1.45);
    aura.addColorStop(0, "rgba(180, 195, 220, 0.14)");
    aura.addColorStop(0.5, "rgba(110, 90, 80, 0.06)");
    aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cx, cy + breath);

    // 1. Flowing tattered cloak billowing to the right (animated cloth strips with bright silver rim folds)
    for (let strand = 0; strand < 6; strand++) {
      const f = strand / 5;
      const topY = -s * 0.36 + f * s * 0.12;
      const botY = s * (0.48 + f * 0.24);
      const reach = s * (0.42 + f * 0.44);
      const wave1 = Math.sin(wind + f * 2.2) * s * 0.09;
      const wave2 = Math.cos(wind * 1.3 + f * 3.1) * s * 0.08;

      const cloakGrad = ctx.createLinearGradient(0, topY, reach, botY);
      cloakGrad.addColorStop(0, "#cbd5e1");
      cloakGrad.addColorStop(0.45, "#7b8494");
      cloakGrad.addColorStop(1, "#222630");

      ctx.fillStyle = cloakGrad;
      ctx.beginPath();
      ctx.moveTo(s * 0.04, topY);
      ctx.bezierCurveTo(
        s * 0.26 + wave1,
        topY + s * 0.18,
        reach * 0.78 + wave2,
        botY - s * 0.18,
        reach + wave1 * 0.7,
        botY
      );
      ctx.lineTo(s * 0.08 + wave2 * 0.4, botY - s * 0.06);
      ctx.closePath();
      ctx.fill();

      // Engraved bright silver fold line along upper edge of each cape strand
      ctx.strokeStyle = "rgba(226, 232, 240, 0.72)";
      ctx.lineWidth = Math.max(1.5, s * 0.016);
      ctx.beginPath();
      ctx.moveTo(s * 0.04, topY);
      ctx.bezierCurveTo(
        s * 0.26 + wave1,
        topY + s * 0.18,
        reach * 0.78 + wave2,
        botY - s * 0.18,
        reach + wave1 * 0.7,
        botY
      );
      ctx.stroke();
    }

    // 2. Wide grounded Soulsborne stance (armored legs & greaves)
    const drawLimb = (x1: number, y1: number, x2: number, y2: number, wTop: number, wBot: number) => {
      const grad = ctx.createLinearGradient(x1 - wTop, y1, x2 + wBot, y2);
      grad.addColorStop(0, "#d8dde6");
      grad.addColorStop(0.45, "#747b88");
      grad.addColorStop(1, "#1e2128");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x1 - wTop, y1);
      ctx.lineTo(x1 + wTop, y1);
      ctx.lineTo(x2 + wBot, y2);
      ctx.lineTo(x2 - wBot, y2);
      ctx.closePath();
      ctx.fill();
    };

    // Left leg (back-left)
    drawLimb(-s * 0.08, s * 0.08, -s * 0.28, s * 0.68, s * 0.08, s * 0.055);
    // Right leg (forward-right)
    drawLimb(s * 0.09, s * 0.08, s * 0.24, s * 0.68, s * 0.085, s * 0.055);

    // Armored tassets / waist faulds
    const armorGrad = ctx.createLinearGradient(-s * 0.22, -s * 0.42, s * 0.22, s * 0.25);
    armorGrad.addColorStop(0, "#f1f5f9");
    armorGrad.addColorStop(0.4, "#8b92a1");
    armorGrad.addColorStop(0.85, "#333742");
    armorGrad.addColorStop(1, "#101216");
    ctx.fillStyle = armorGrad;

    // Cuirass torso
    ctx.beginPath();
    ctx.moveTo(-s * 0.19, -s * 0.36);
    ctx.lineTo(s * 0.20, -s * 0.36);
    ctx.lineTo(s * 0.13, s * 0.12);
    ctx.lineTo(-s * 0.14, s * 0.12);
    ctx.closePath();
    ctx.fill();

    // Tattered surcoat sash draped diagonally
    ctx.fillStyle = "#4c515c";
    ctx.beginPath();
    ctx.moveTo(-s * 0.16, -s * 0.35);
    ctx.quadraticCurveTo(s * 0.08, -s * 0.08, s * 0.18, s * 0.34);
    ctx.lineTo(-s * 0.04, s * 0.28);
    ctx.closePath();
    ctx.fill();

    // Pauldrons (layered shoulders)
    ctx.fillStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.ellipse(-s * 0.19, -s * 0.35, s * 0.11, s * 0.07, -0.3, 0, Math.PI * 2);
    ctx.ellipse(s * 0.19, -s * 0.33, s * 0.11, s * 0.07, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Left gauntlet at side
    drawLimb(s * 0.20, -s * 0.28, s * 0.26, s * 0.06, s * 0.055, s * 0.04);

    // 3. Visored Fluted Helm & Crown/Plume
    ctx.fillStyle = "#e2e8f0";
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.52, s * 0.095, s * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Helm shadow & narrow dark visor slit
    ctx.fillStyle = "#0b0c10";
    ctx.fillRect(-s * 0.06, -s * 0.54, s * 0.12, s * 0.025);
    // Faint ember glint in visor
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(-s * 0.02, -s * 0.535, s * 0.03, s * 0.015);

    // Helm crest / torn plume
    const plumeWave = Math.sin(wind * 1.1) * s * 0.05;
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = Math.max(2, s * 0.03);
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.63);
    ctx.quadraticCurveTo(s * 0.12, -s * 0.72 + plumeWave, s * 0.24, -s * 0.62 + plumeWave);
    ctx.stroke();

    // 4. Raised Arm & Runed Greatsword held high (classic xewljv silhouette!)
    const armTilt = rm ? 0 : Math.sin(t * 1.15) * 0.03;
    ctx.save();
    ctx.translate(-s * 0.18, -s * 0.35);
    ctx.rotate(armTilt);

    // Raised sword arm
    drawLimb(0, 0, -s * 0.05, -s * 0.35, s * 0.055, s * 0.042);

    // Greatsword angled upward & right across the dark void
    ctx.translate(-s * 0.05, -s * 0.35);
    ctx.rotate(-0.34);

    // Hilt & pommel
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(-s * 0.14, -s * 0.02, s * 0.16, s * 0.035);
    // Crossguard
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(0, -s * 0.12, s * 0.04, s * 0.24);

    // Long tapering greatsword blade with crisp silver sheen & bright edge
    const bladeLen = s * 1.05;
    const sheenPos = rm ? 0.5 : (t * 0.28) % 1;
    const bladeGrad = ctx.createLinearGradient(0, -s * 0.055, bladeLen, s * 0.055);
    bladeGrad.addColorStop(0, "#e2e8f0");
    bladeGrad.addColorStop(Math.max(0.05, sheenPos - 0.14), "#cbd5e1");
    bladeGrad.addColorStop(sheenPos, "#ffffff");
    bladeGrad.addColorStop(Math.min(0.95, sheenPos + 0.14), "#cbd5e1");
    bladeGrad.addColorStop(1, "#ffffff");

    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(s * 0.04, -s * 0.062);
    ctx.lineTo(bladeLen * 0.85, -s * 0.04);
    ctx.lineTo(bladeLen, 0);
    ctx.lineTo(bladeLen * 0.85, s * 0.04);
    ctx.lineTo(s * 0.04, s * 0.062);
    ctx.closePath();
    ctx.fill();

    // Bright edge outline so the blade reads crisply across ASCII cell grids
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1.5, s * 0.015);
    ctx.stroke();

    // Engraved dark fuller along center of blade
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = Math.max(1, s * 0.012);
    ctx.beginPath();
    ctx.moveTo(s * 0.08, 0);
    ctx.lineTo(bladeLen * 0.72, 0);
    ctx.stroke();

    ctx.restore();

    // 5. Fine engraving cross-hatch pass over knight silhouette for etched ASCII texture
    ctx.strokeStyle = "rgba(0, 0, 0, 0.34)";
    ctx.lineWidth = 1;
    for (let y = -s * 0.75; y < s * 0.75; y += 4) {
      ctx.beginPath();
      ctx.moveTo(-s * 0.55, y);
      ctx.lineTo(s * 0.75, y + s * 0.12);
      ctx.stroke();
    }

    ctx.restore();

    // Click moonlight/ember ring shockwave
    for (const r of rc.ripples) {
      const rad = r.age * Math.max(w, h) * 0.48;
      const alpha = Math.max(0, 1 - r.age / 1.4);
      ctx.strokeStyle = `rgba(226, 232, 240, ${alpha * 0.7})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x * w, r.y * h, rad, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6. Real-time Pixel-to-ASCII conversion over pure #000000 black
    rc.converter.convertSource(this.offscreen, w, h, frame, rc.settings, [0, 0, 0]);

    // 7. Rising dark-fantasy ash embers & optional minimal lore caption
    const { cols, rows } = frame;
    const useSceneColor = rc.settings.palette === "scene";
    const emberCount = Math.min(this.embers.length, Math.round(this.embers.length * Math.min(1, fx * 0.85)));

    for (let i = 0; i < emberCount; i++) {
      const e = this.embers[i];
      const ey = ((e.y - (rm ? 0 : t * e.speedY)) % 1 + 1) % 1;
      const ex = (e.x + Math.sin(t * 1.4 + e.driftPhase) * 0.025 + 1) % 1;
      const c = Math.floor(ex * cols);
      const r = Math.floor(ey * rows);
      if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
      const idx = r * cols + c;
      if (frame.glyphs[idx] === " ") {
        frame.glyphs[idx] = e.glyph;
        if (useSceneColor) {
          const isWarm = i % 3 === 0;
          frame.r[idx] = isWarm ? 245 : 190;
          frame.g[idx] = isWarm ? 158 : 198;
          frame.b[idx] = isWarm ? 66 : 210;
        }
        frame.heat[idx] = 150;
      }
    }

    // Ultra-minimal bottom telemetry inscription (homage to Image 1 & 6)
    if (rows > 16 && cols > 48) {
      const lore = "ASHEN VIGIL // FOLLOWER OF THE ECLIPSE";
      const lc = Math.max(0, Math.floor((cols - lore.length) * 0.5));
      const lr = rows - 3;
      frame.stampText(
        lc,
        lr,
        lore,
        useSceneColor ? [148, 155, 168] : [frame.r[lr * cols + lc] || 180, frame.g[lr * cols + lc] || 180, frame.b[lr * cols + lc] || 180],
        60,
        0.75
      );
    }

    if (rc.settings.charset === "kaomoji" || rc.settings.charset === "mixed") {
      const kao = SCENE_KAOMOJIS.abstract[Math.floor(t * 0.09) % SCENE_KAOMOJIS.abstract.length];
      frame.stampText(Math.max(2, Math.floor(cols * 0.1)), Math.max(2, Math.floor(rows * 0.16)), kao, useSceneColor ? [203, 213, 225] : [220, 225, 235], 110, 0.72);
    }
  }

  dispose(): void {
    // No GPU resources allocated
  }
}
