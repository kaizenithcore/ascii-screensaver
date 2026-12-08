import { AsciiFrame } from "@/engine/asciiFrame";
import { BotanicalRasterizer, clamp01, type ShadeOut, type Vec3 } from "@/engine/botanical3d";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";

interface TulipSpec {
  topX: number;
  topY: number;
  topZ: number;
  baseX: number;
  baseZ: number;
  tiltX: number;
  tiltZ: number;
  size: number;
  open: number;
  rotY: number;
  phase: number;
  baseColor: [number, number, number];
  tipColor: [number, number, number];
}

interface LeafSpec {
  baseX: number;
  baseZ: number;
  leanX: number;
  leanZ: number;
  height: number;
  width: number;
  twist: number;
  phase: number;
}

interface StarMote {
  x: number;
  y: number;
  phase: number;
  glyph: string;
}

const STAR_GLYPHS = ["·", "∘", "˚", "✦"];

/**
 * Flowers II: Tulip Bouquet (homage to ref f35e07b5 / lale.py + real Tulipa morphology)
 *
 * Gathered bouquet of 6 tulips on pure #000000 black, each constructed from
 * 3 outer + 3 inner alternating cupped tepals, cylindrical glaucous stems,
 * and wide clasping lanceolate tulip leaves swaying gently in a night breeze.
 */
export class FlowerTulipsScene implements SceneInstance {
  private raster = new BotanicalRasterizer();
  private tulips: TulipSpec[] = [
    {
      // Tall center-top deep crimson tulip
      topX: -0.02,
      topY: 0.56,
      topZ: 0.02,
      baseX: -0.01,
      baseZ: 0.0,
      tiltX: 0.14,
      tiltZ: 0.06,
      size: 0.25,
      open: 0.42,
      rotY: 0.4,
      phase: 0.2,
      baseColor: [135, 16, 28],
      tipColor: [232, 48, 56],
    },
    {
      // Upper-left plum-magenta tulip
      topX: -0.24,
      topY: 0.36,
      topZ: 0.08,
      baseX: -0.04,
      baseZ: 0.02,
      tiltX: 0.22,
      tiltZ: 0.26,
      size: 0.24,
      open: 0.55,
      rotY: 1.1,
      phase: 1.4,
      baseColor: [108, 22, 74],
      tipColor: [204, 68, 146],
    },
    {
      // Right-upper warm golden saffron tulip
      topX: 0.16,
      topY: 0.38,
      topZ: -0.05,
      baseX: 0.03,
      baseZ: -0.02,
      tiltX: 0.18,
      tiltZ: -0.22,
      size: 0.22,
      open: 0.35,
      rotY: 2.2,
      phase: 2.3,
      baseColor: [175, 88, 18],
      tipColor: [248, 192, 62],
    },
    {
      // Mid-left coral-apricot tulip
      topX: -0.34,
      topY: 0.12,
      topZ: -0.04,
      baseX: -0.05,
      baseZ: -0.01,
      tiltX: 0.20,
      tiltZ: 0.38,
      size: 0.22,
      open: 0.48,
      rotY: 0.8,
      phase: 3.1,
      baseColor: [165, 52, 24],
      tipColor: [244, 128, 72],
    },
    {
      // Center-front warm blush-terracotta tulip
      topX: 0.01,
      topY: 0.14,
      topZ: 0.14,
      baseX: 0.0,
      baseZ: 0.04,
      tiltX: 0.28,
      tiltZ: -0.04,
      size: 0.23,
      open: 0.62,
      rotY: 1.7,
      phase: 4.2,
      baseColor: [148, 42, 34],
      tipColor: [236, 118, 92],
    },
    {
      // Right-mid pale cream-blush tulip
      topX: 0.30,
      topY: 0.16,
      topZ: 0.06,
      baseX: 0.05,
      baseZ: 0.02,
      tiltX: 0.22,
      tiltZ: -0.36,
      size: 0.21,
      open: 0.30,
      rotY: 2.8,
      phase: 5.0,
      baseColor: [145, 118, 112],
      tipColor: [242, 224, 214],
    },
  ];

  private leaves: LeafSpec[] = [
    { baseX: -0.05, baseZ: 0.03, leanX: -0.28, leanZ: 0.08, height: 0.88, width: 0.095, twist: 0.4, phase: 0.5 },
    { baseX: -0.02, baseZ: 0.05, leanX: -0.16, leanZ: 0.16, height: 0.72, width: 0.085, twist: -0.3, phase: 1.6 },
    { baseX: 0.04, baseZ: 0.03, leanX: 0.26, leanZ: 0.06, height: 0.84, width: 0.095, twist: -0.45, phase: 2.8 },
    { baseX: 0.02, baseZ: -0.03, leanX: 0.14, leanZ: -0.14, height: 0.76, width: 0.082, twist: 0.35, phase: 3.9 },
    { baseX: 0.0, baseZ: 0.04, leanX: -0.04, leanZ: 0.18, height: 0.58, width: 0.078, twist: 0.2, phase: 5.1 },
  ];

  private motes: StarMote[] = [];

  constructor() {
    for (let i = 0; i < 38; i++) {
      const h1 = Math.abs(Math.sin(i * 49.3 + 1.7) * 43758.5) % 1;
      const h2 = Math.abs(Math.sin(i * 81.1 + 6.3) * 29183.1) % 1;
      this.motes.push({
        x: h1,
        y: h2 * 0.92,
        phase: h1 * Math.PI * 2,
        glyph: STAR_GLYPHS[i % STAR_GLYPHS.length],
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
    r.camY = -0.04;
    r.camZ = 2.15;
    r.fov = 1.72;
    r.yaw = (rm ? 0 : Math.sin(t * 0.25) * 0.05) + (rc.pointer.inside ? (rc.pointer.x - 0.5) * rc.pointer.presence * 0.25 : 0);
    r.pitch = 0.08 + (rc.pointer.inside ? (rc.pointer.y - 0.5) * rc.pointer.presence * 0.14 : 0);

    const lx = -0.62;
    const ly = 0.66;
    const lz = 0.42;
    const lLen = Math.hypot(lx, ly, lz) || 1;
    const ldx = lx / lLen;
    const ldy = ly / lLen;
    const ldz = lz / lLen;

    // 1. Stems & Tulip Cups
    for (let ti = 0; ti < this.tulips.length; ti++) {
      const tp = this.tulips[ti];
      const swayX = rm ? 0 : Math.sin(t * 0.85 + tp.phase) * 0.024 * fx;
      const swayZ = rm ? 0 : Math.cos(t * 0.65 + tp.phase) * 0.015 * fx;
      const headX = tp.topX + swayX;
      const headY = tp.topY;
      const headZ = tp.topZ + swayZ;
      const botY = -0.92;

      // Smooth arching cylindrical stem
      r.drawStem(
        10,
        (s, out, outR) => {
          const k = s * s;
          out.x = tp.baseX + (headX - tp.baseX) * (0.3 * s + 0.7 * k);
          out.y = botY + (headY - botY) * s;
          out.z = tp.baseZ + (headZ - tp.baseZ) * (0.3 * s + 0.7 * k);
          outR.r = 0.019 - s * 0.004;
        },
        (u, _v, nx, ny, nz, vx, vy, vz, out) => {
          const diff = Math.max(0, nx * ldx + ny * ldy + nz * ldz);
          const rim = Math.pow(1 - Math.max(0, nx * vx + ny * vy + nz * vz), 2.2);
          const bottomFade = clamp01((u - 0.02) / 0.22);
          const shade = (0.28 + diff * 0.68 + rim * 0.25) * bottomFade;
          out.r = Math.round(52 * shade);
          out.g = Math.round(145 * shade);
          out.b = Math.round(78 * shade);
        },
        6
      );

      // 6 alternating tepals: 3 inner (even k), 3 outer (odd k) — exact trimerous tulip structure
      const H_CUP = 1.05;
      const o = tp.open + (rm ? 0 : Math.sin(t * 0.55 + tp.phase) * 0.08);
      const cTiltX = Math.cos(tp.tiltX);
      const sTiltX = Math.sin(tp.tiltX);
      const cTiltZ = Math.cos(tp.tiltZ + swayX * 1.4);
      const sTiltZ = Math.sin(tp.tiltZ + swayX * 1.4);

      for (let k = 0; k < 6; k++) {
        const inner = k % 2 === 0;
        const phi = tp.rotY + (k / 6) * Math.PI * 2;

        const evalTepal = (u: number, v: number, out: Vec3) => {
          const s = v * 2 - 1; // -1..1 across tepal width
          const hCup = H_CUP * tp.size * (u - 0.10 * o * u * u * u);
          const half = (inner ? 0.95 : 1.05) * Math.sin(Math.PI * Math.pow(clamp01(u * 0.92 + 0.08), 0.75));
          const psi = phi + s * half;

          // Goblet radial profile: swells nicely near lower-mid, curves back slightly near rim
          const cupRadius = tp.size * (0.14 + 0.44 * Math.sin(Math.pow(u, 0.65) * Math.PI * 0.78) + o * 0.16 * u * u);
          let rho = cupRadius + (inner ? 0.0 : 0.012 * tp.size);
          rho -= 0.024 * tp.size * s * s * u;

          const lx0 = rho * Math.cos(psi);
          const ly0 = hCup;
          const lz0 = rho * Math.sin(psi);

          // Apply tulip head tilt
          const y1 = ly0 * cTiltX - lz0 * sTiltX;
          const z1 = ly0 * sTiltX + lz0 * cTiltX;
          const x2 = lx0 * cTiltZ - y1 * sTiltZ;
          const y2 = lx0 * sTiltZ + y1 * cTiltZ;

          out.x = headX + x2;
          out.y = headY + y2;
          out.z = headZ + z1;
        };

        const shadeTepal = (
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
          const diff = Math.max(0, nx * ldx + ny * ldy + nz * ldz);
          const rim = Math.pow(1 - Math.max(0, nx * vx + ny * vy + nz * vz), 2.1);
          const trans = Math.pow(Math.max(0, -(vx * ldx + vy * ldy + vz * ldz)), 1.5) * 0.36;
          const vein = 0.94 + 0.06 * Math.sin(s * 18.0);
          const light = (0.22 + diff * 0.74 + trans + rim * 0.28) * (0.45 + 0.55 * u) * vein;

          const grad = clamp01(u * 1.15);
          const br = tp.baseColor[0] + (tp.tipColor[0] - tp.baseColor[0]) * grad;
          const bg = tp.baseColor[1] + (tp.tipColor[1] - tp.baseColor[1]) * grad;
          const bb = tp.baseColor[2] + (tp.tipColor[2] - tp.baseColor[2]) * grad;

          out.r = Math.round(br * light + rim * 28);
          out.g = Math.round(bg * light + rim * 22);
          out.b = Math.round(bb * light + rim * 22);
        };

        r.drawSurface(9, 8, evalTepal, shadeTepal);
      }
    }

    // 2. Broad clasping glaucous-green lanceolate tulip leaves
    for (let li = 0; li < this.leaves.length; li++) {
      const lf = this.leaves[li];
      const sway = rm ? 0 : Math.sin(t * 0.7 + lf.phase) * 0.02 * fx;

      const evalLeaf = (u: number, v: number, out: Vec3) => {
        const s = v * 2 - 1;
        // Lanceolate strap shape: clasps stem at bottom, widens in middle, tapers to crisp point
        const wEnv = Math.sin(Math.pow(u, 0.78) * Math.PI);
        const cx = lf.baseX + (lf.leanX + sway) * Math.pow(u, 1.35);
        const cy = -0.92 + lf.height * (u - 0.16 * u * u);
        const cz = lf.baseZ + lf.leanZ * Math.pow(u, 1.35);

        const ang = lf.twist + s * 0.45 * wEnv;
        const trough = s * s * 0.032 * wEnv; // characteristic cupped V-fold of tulip leaf
        out.x = cx + s * lf.width * wEnv * Math.cos(ang);
        out.y = cy - trough * 0.4;
        out.z = cz + s * lf.width * wEnv * Math.sin(ang) + trough;
      };

      const shadeLeaf = (
        u: number,
        _v: number,
        nx: number,
        ny: number,
        nz: number,
        vx: number,
        vy: number,
        vz: number,
        out: ShadeOut
      ) => {
        const diff = Math.max(0, nx * ldx + ny * ldy + nz * ldz);
        const rim = Math.pow(1 - Math.max(0, nx * vx + ny * vy + nz * vz), 2.2);
        const bottomFade = clamp01((u - 0.02) / 0.25);
        const light = (0.24 + diff * 0.72 + rim * 0.3) * bottomFade;
        // Waxy glaucous blue-green tulip foliage
        out.r = Math.round((46 + rim * 35) * light);
        out.g = Math.round((152 + rim * 42) * light);
        out.b = Math.round((96 + rim * 38) * light);
      };

      r.drawSurface(10, 6, evalLeaf, shadeLeaf);
    }

    r.commit();
    rc.converter.convertSource(r.canvas, w, h, frame, rc.settings, [0, 0, 0]);

    // Subtle twinkling background motes (homage to ref f35e07b5)
    const { cols, rows } = frame;
    const useScene = rc.settings.palette === "scene";
    const moteCount = Math.min(this.motes.length, Math.round(this.motes.length * Math.min(1, fx * 0.8)));
    for (let i = 0; i < moteCount; i++) {
      const m = this.motes[i];
      const twinkle = 0.5 + 0.5 * Math.sin(t * 1.4 + m.phase);
      if (twinkle < 0.35) continue;
      const c = Math.floor(m.x * cols);
      const row = Math.floor(m.y * rows);
      if (c < 0 || c >= cols || row < 0 || row >= rows) continue;
      const idx = row * cols + c;
      if (frame.glyphs[idx] === " ") {
        frame.glyphs[idx] = twinkle > 0.85 ? m.glyph : "·";
        if (useScene) {
          const v = Math.round(125 + 95 * twinkle);
          frame.r[idx] = v;
          frame.g[idx] = v;
          frame.b[idx] = Math.round(v * 0.95);
        }
        frame.heat[idx] = Math.round(twinkle * 110);
      }
    }

    if (rc.settings.charset === "kaomoji" || rc.settings.charset === "mixed") {
      const kao = SCENE_KAOMOJIS.landscape[Math.floor(t * 0.08) % SCENE_KAOMOJIS.landscape.length];
      frame.stampText(2, 2, kao, useScene ? [150, 215, 165] : [200, 225, 210], 90, 0.7);
    }
  }

  dispose(): void {}
}
