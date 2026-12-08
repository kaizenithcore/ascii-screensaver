import { AsciiFrame } from "@/engine/asciiFrame";
import { BotanicalRasterizer, clamp01, type ShadeOut, type Vec3 } from "@/engine/botanical3d";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";

interface PetalSpec {
  angle: number;
  tilt: number;
  width: number;
  length: number;
  baseRadius: number;
  cup: number;
  curl: number;
  ruffleFreq: number;
  ruffleAmp: number;
  phase: number;
  toneBias: number;
}

interface Mote {
  x: number;
  y: number;
  vy: number;
  phase: number;
  glyph: string;
}

const MOTE_GLYPHS = ["·", "∘", "˚", "✦"];

/**
 * Flowers I: Velvet Rose // Garden Peony (homage to ref 8d2d6a03)
 *
 * Close-up macro botanical study of an organic pink-magenta rose/peony
 * built from a Fibonacci phyllotaxis spiral of 26 ruffled, cupped petals
 * surrounding a warm golden stamen heart over pure #000000 black.
 */
export class AsciiFlowerScene implements SceneInstance {
  private raster = new BotanicalRasterizer();
  private petals: PetalSpec[] = [];
  private motes: Mote[] = [];

  constructor() {
    const goldenAngle = 2.3999632;
    const count = 26;
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1); // 0 = inner heart, 1 = outer guard petals
      const h1 = Math.abs(Math.sin(i * 41.7 + 1.3) * 43758.5) % 1;
      const h2 = Math.abs(Math.sin(i * 73.1 + 4.9) * 29183.7) % 1;
      this.petals.push({
        angle: i * goldenAngle + (h1 - 0.5) * 0.14,
        tilt: 0.24 + Math.pow(f, 0.85) * 0.92 + (h2 - 0.5) * 0.08,
        width: 0.15 + f * 0.26 + (h1 - 0.5) * 0.03,
        length: 0.20 + f * 0.34 + (h2 - 0.5) * 0.03,
        baseRadius: 0.03 + f * 0.13,
        cup: 0.10 + f * 0.09,
        curl: 0.06 + f * 0.16,
        ruffleFreq: 3.0 + (i % 4),
        ruffleAmp: 0.012 + f * 0.026,
        phase: h1 * Math.PI * 2,
        toneBias: f,
      });
    }

    for (let i = 0; i < 20; i++) {
      const h1 = Math.abs(Math.sin(i * 53.9 + 2.3) * 46218.5) % 1;
      const h2 = Math.abs(Math.sin(i * 29.7 + 7.1) * 31847.3) % 1;
      this.motes.push({
        x: 0.18 + h1 * 0.64,
        y: 0.12 + h2 * 0.78,
        vy: 0.01 + h1 * 0.018,
        phase: h2 * Math.PI * 2,
        glyph: MOTE_GLYPHS[i % MOTE_GLYPHS.length],
      });
    }
  }

  render(rc: SceneRenderContext, frame: AsciiFrame): void {
    const w = Math.max(180, Math.min(340, rc.cols * 2));
    const h = Math.max(130, Math.min(270, rc.rows * 4));
    const t = rc.time;
    const rm = rc.settings.reducedMotion;
    const fx = rc.settings.effectIntensity;

    const r = this.raster;
    r.beginFrame(w, h, 0, 0, 0);
    r.camX = 0;
    r.camY = 0.02;
    r.camZ = 1.95;
    r.fov = 1.75;
    r.yaw = (rm ? 0 : Math.sin(t * 0.35) * 0.08) + (rc.pointer.inside ? (rc.pointer.x - 0.5) * rc.pointer.presence * 0.32 : 0);
    r.pitch = 0.56 + (rm ? 0 : Math.cos(t * 0.28) * 0.04) + (rc.pointer.inside ? (rc.pointer.y - 0.5) * rc.pointer.presence * 0.22 : 0);

    const bloomPulse = rm ? 0 : Math.sin(t * 0.68) * 0.065 * fx;
    const lx = -0.58 + (rc.pointer.inside ? (rc.pointer.x - 0.5) * rc.pointer.presence * 0.45 : 0);
    const ly = 0.68 - (rc.pointer.inside ? (rc.pointer.y - 0.5) * rc.pointer.presence * 0.35 : 0);
    const lz = 0.45;
    const lLen = Math.hypot(lx, ly, lz) || 1;
    const ldx = lx / lLen;
    const ldy = ly / lLen;
    const ldz = lz / lLen;

    // 1. Warm golden stamen cluster deep in the rose center (subtle warm heart glimpse)
    for (let i = 0; i < 14; i++) {
      const a = i * 2.39996 + t * (rm ? 0 : 0.05);
      const rad = 0.015 + Math.sqrt(i / 14) * 0.052;
      const sx = Math.cos(a) * rad;
      const sz = Math.sin(a) * rad;
      const sy = 0.02 + Math.cos(rad * 14) * 0.02;
      r.drawDot3D(sx, sy, sz, 0.012, 248, 198, 72);
    }

    // 2. Render each overlapping spiral rose petal
    for (let pIdx = 0; pIdx < this.petals.length; pIdx++) {
      const p = this.petals[pIdx];
      const tilt = p.tilt + bloomPulse * (0.4 + 0.6 * p.toneBias);
      const ca = Math.cos(p.angle);
      const sa = Math.sin(p.angle);
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);

      const evalPetal = (u: number, v: number, out: Vec3) => {
        const s = v * 2 - 1; // -1..1 across petal width
        // Broad rounded rose-petal heart outline: wide near upper middle, tapered at base
        const wEnv = Math.sin(Math.pow(u, 0.72) * Math.PI * 0.88) * 0.92 + 0.08 * u;
        const localX = s * p.width * wEnv;

        // Subtle cleft/dip at top margin + organic edge ruffle
        const tipNotch = Math.pow(u, 3.0) * Math.exp(-s * s * 6.0) * 0.025;
        const ruffle = Math.sin(s * Math.PI * p.ruffleFreq + p.phase) * p.ruffleAmp * u * u;
        const localY = u * p.length - tipNotch;

        // Deeply cupped interior + reflexed outer petal lip (like real garden rose)
        const cupZ = (1 - s * s) * Math.sin(u * Math.PI) * p.cup;
        const lipCurl = Math.pow(u, 2.3) * p.curl;
        const localZ = cupZ - lipCurl + ruffle;

        // Tilt outward from central axis
        const ty = localY * ct - localZ * st;
        const tz = localY * st + localZ * ct + p.baseRadius;

        // Rotate around flower axis
        out.x = localX * ca - tz * sa;
        out.y = ty - p.toneBias * 0.04;
        out.z = localX * sa + tz * ca;
      };

      const shadePetal = (
        u: number,
        v: number,
        nx: number,
        ny: number,
        nz: number,
        vx: number,
        vy: number,
        vz: number,
        out: ShadeOut
      ) => {
        const s = v * 2 - 1;
        // Trim rounded top corners smoothly
        const cornerR = s * s * 0.75 + Math.pow(Math.max(0, u - 0.86) / 0.14, 2) * 0.45;
        if (cornerR > 1.05) {
          out.visible = false;
          return;
        }

        const diff = Math.max(0, nx * ldx + ny * ldy + nz * ldz);
        const ndotv = Math.max(0, nx * vx + ny * vy + nz * vz);
        const rim = Math.pow(1 - ndotv, 2.1);
        const trans = Math.pow(Math.max(0, -(vx * ldx + vy * ldy + vz * ldz)), 1.6) * 0.42;

        // Fine velvety petal veins & deep interior occlusion
        const veins = 0.92 + 0.08 * Math.sin(s * 24.0 + u * 5.0);
        const coreOcclusion = 0.25 + 0.75 * clamp01(u * 0.85 + p.toneBias * 0.35);
        const edgeGlow = Math.pow(u, 2.2) * (0.45 + 0.55 * rim);

        const light = (0.14 + diff * 0.74 + trans) * coreOcclusion * veins;

        // Deep plum-rose heart -> vibrant rose magenta -> soft blush-ivory rim
        let rr = 48 + light * 195 + edgeGlow * 62;
        let gg = 10 + light * 72 + edgeGlow * 98;
        const bb = 28 + light * 116 + edgeGlow * 92;

        // Subtle warm golden bounce near inner base of inner petals
        if (p.toneBias < 0.35 && u < 0.38) {
          const gold = (1 - u / 0.38) * (1 - p.toneBias / 0.35) * 0.45;
          rr += gold * 140;
          gg += gold * 105;
        }

        out.r = Math.round(rr);
        out.g = Math.round(gg);
        out.b = Math.round(bb);
      };

      r.drawSurface(10, 10, evalPetal, shadePetal);
    }

    r.commit();
    rc.converter.convertSource(r.canvas, w, h, frame, rc.settings, [0, 0, 0]);

    // Drifting ambient motes
    const { cols, rows } = frame;
    const useScene = rc.settings.palette === "scene";
    const moteCount = Math.min(this.motes.length, Math.round(this.motes.length * Math.min(1, fx * 0.75)));
    for (let i = 0; i < moteCount; i++) {
      const m = this.motes[i];
      const my = ((m.y - (rm ? 0 : t * m.vy)) % 1 + 1) % 1;
      const mx = (m.x + Math.sin(t * 0.7 + m.phase) * 0.015 + 1) % 1;
      const c = Math.floor(mx * cols);
      const row = Math.floor(my * rows);
      if (c < 0 || c >= cols || row < 0 || row >= rows) continue;
      const idx = row * cols + c;
      if (frame.glyphs[idx] === " ") {
        frame.glyphs[idx] = m.glyph;
        if (useScene) {
          frame.r[idx] = 244;
          frame.g[idx] = 165;
          frame.b[idx] = 205;
        }
        frame.heat[idx] = 115;
      }
    }

    if (rc.settings.charset === "kaomoji" || rc.settings.charset === "mixed") {
      const kao = SCENE_KAOMOJIS.japanese[Math.floor(t * 0.07) % SCENE_KAOMOJIS.japanese.length];
      frame.stampText(2, 2, kao, useScene ? [244, 175, 210] : [220, 210, 230], 95, 0.7);
    }
  }

  dispose(): void {}
}
