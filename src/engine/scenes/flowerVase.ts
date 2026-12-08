import { AsciiFrame } from "@/engine/asciiFrame";
import { BotanicalRasterizer, clamp01, type ShadeOut, type Vec3 } from "@/engine/botanical3d";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";

interface BouquetFlower {
  cx: number;
  cy: number;
  cz: number;
  tiltX: number;
  tiltZ: number;
  scale: number;
  petals: number;
  phase: number;
  baseColor: [number, number, number];
  edgeColor: [number, number, number];
  heartColor: [number, number, number];
}

/**
 * Flowers IV: Still Life Vase (homage to ref eeaaa9d4)
 *
 * Vibrant mixed floral bouquet arranged in a turned cobalt-blue ceramic/glass
 * vase on pure #000000 black: crimson, marigold-orange, and sky-blue blossoms,
 * dark emerald foliage spilling over the neck, and glossy cobalt specular highlights.
 */
export class FlowerVaseScene implements SceneInstance {
  private raster = new BotanicalRasterizer();
  private blooms: BouquetFlower[] = [
    {
      // Upper-left ruby/crimson bloom
      cx: -0.34,
      cy: 0.42,
      cz: 0.05,
      tiltX: 0.45,
      tiltZ: 0.38,
      scale: 0.25,
      petals: 7,
      phase: 0.4,
      baseColor: [130, 18, 36],
      edgeColor: [242, 68, 86],
      heartColor: [248, 196, 68],
    },
    {
      // Center-top coral-crimson bloom
      cx: -0.02,
      cy: 0.56,
      cz: -0.04,
      tiltX: 0.52,
      tiltZ: -0.05,
      scale: 0.24,
      petals: 6,
      phase: 1.5,
      baseColor: [148, 28, 34],
      edgeColor: [248, 102, 74],
      heartColor: [252, 212, 82],
    },
    {
      // Center-front warm marigold / saffron orange blossom
      cx: -0.06,
      cy: 0.26,
      cz: 0.16,
      tiltX: 0.68,
      tiltZ: 0.12,
      scale: 0.26,
      petals: 8,
      phase: 2.4,
      baseColor: [176, 68, 12],
      edgeColor: [252, 182, 48],
      heartColor: [92, 34, 14],
    },
    {
      // Upper-right periwinkle / sky-blue flower cluster
      cx: 0.34,
      cy: 0.44,
      cz: 0.02,
      tiltX: 0.46,
      tiltZ: -0.42,
      scale: 0.24,
      petals: 6,
      phase: 3.3,
      baseColor: [38, 82, 168],
      edgeColor: [122, 198, 252],
      heartColor: [245, 224, 128],
    },
    {
      // Lower-left deep rose accent
      cx: -0.26,
      cy: 0.12,
      cz: 0.11,
      tiltX: 0.56,
      tiltZ: 0.44,
      scale: 0.20,
      petals: 6,
      phase: 4.1,
      baseColor: [112, 20, 62],
      edgeColor: [224, 72, 134],
      heartColor: [246, 204, 86],
    },
    {
      // Lower-right warm amber-coral bloom
      cx: 0.24,
      cy: 0.14,
      cz: 0.12,
      tiltX: 0.52,
      tiltZ: -0.35,
      scale: 0.21,
      petals: 7,
      phase: 5.2,
      baseColor: [162, 54, 18],
      edgeColor: [246, 148, 62],
      heartColor: [252, 228, 124],
    },
  ];

  render(rc: SceneRenderContext, frame: AsciiFrame): void {
    const w = Math.max(180, Math.min(340, rc.cols * 2));
    const h = Math.max(130, Math.min(270, rc.rows * 4));
    const t = rc.time;
    const rm = rc.settings.reducedMotion;
    const fx = rc.settings.effectIntensity;

    const r = this.raster;
    r.beginFrame(w, h, 0, 0, 0);
    r.camX = 0;
    r.camY = -0.02;
    r.camZ = 2.25;
    r.fov = 1.7;
    r.yaw = (rm ? 0 : Math.sin(t * 0.22) * 0.05) + (rc.pointer.inside ? (rc.pointer.x - 0.5) * rc.pointer.presence * 0.24 : 0);
    r.pitch = 0.12 + (rc.pointer.inside ? (rc.pointer.y - 0.5) * rc.pointer.presence * 0.14 : 0);

    const lx = -0.64;
    const ly = 0.62;
    const lz = 0.45;
    const lLen = Math.hypot(lx, ly, lz) || 1;
    const ldx = lx / lLen;
    const ldy = ly / lLen;
    const ldz = lz / lLen;

    // 1. Turned 3D Cobalt-Blue Vase (y from -0.88 up to -0.06)
    const evalVase = (u: number, v: number, out: Vec3) => {
      const ang = v * Math.PI * 2;
      const y = -0.88 + u * 0.82;
      // Lathe radius profile: flat foot -> full rounded belly -> tapered neck -> flared rim
      const belly = Math.sin(Math.pow(u, 0.72) * Math.PI * 0.88) * 0.24;
      const neckPinch = Math.exp(-Math.pow((u - 0.84) / 0.14, 2)) * -0.055;
      const rimFlare = Math.pow(Math.max(0, u - 0.86) / 0.14, 1.5) * 0.065;
      const radius = Math.max(0.085, 0.115 + belly + neckPinch + rimFlare);
      out.x = radius * Math.cos(ang);
      out.y = y;
      out.z = radius * Math.sin(ang);
    };

    const shadeVase = (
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
      const hx = ldx + vx;
      const hy = ldy + vy;
      const hz = ldz + vz;
      const hLen = Math.hypot(hx, hy, hz) || 1;
      const spec = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hLen), 24.0);
      const rim = Math.pow(1 - Math.max(0, nx * vx + ny * vy + nz * vz), 2.4);
      const rimEdge = u > 0.94 ? 0.35 : 0;

      // Deep ultramarine/cobalt vase with crisp glossy specular stripe & warm rim bounce
      const base = 0.18 + diff * 0.76;
      out.r = Math.round(18 * base + spec * 185 + rim * 42 + rimEdge * 80);
      out.g = Math.round(62 * base + spec * 210 + rim * 78 + rimEdge * 105);
      out.b = Math.round(215 * base + spec * 245 + rim * 125 + rimEdge * 145);
    };

    r.drawSurface(14, 18, evalVase, shadeVase);

    // 2. Emerald-teal foliage leaves arching over the vase rim
    const foliageAngles = [-2.5, -1.9, -1.2, -0.5, 0.3, 0.9, 1.6, 2.3];
    for (let fi = 0; fi < foliageAngles.length; fi++) {
      const a = foliageAngles[fi];
      const sway = rm ? 0 : Math.sin(t * 0.75 + fi * 1.1) * 0.025 * fx;
      const ca = Math.cos(a + sway);
      const sa = Math.sin(a + sway);

      const evalLeaf = (u: number, v: number, out: Vec3) => {
        const s = v * 2 - 1;
        const wEnv = Math.sin(u * Math.PI) * 0.095;
        const rad = 0.06 + u * 0.44;
        const ly = -0.08 + u * 0.32 - u * u * 0.18;
        const lx0 = rad;
        const lz0 = s * wEnv;
        out.x = lx0 * ca - lz0 * sa;
        out.y = ly - s * s * 0.018;
        out.z = lx0 * sa + lz0 * ca;
      };

      const shadeLeaf = (
        _u: number,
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
        const rim = Math.pow(1 - Math.max(0, nx * vx + ny * vy + nz * vz), 2.0);
        const shade = 0.28 + diff * 0.68 + rim * 0.3;
        out.r = Math.round(32 * shade);
        out.g = Math.round(145 * shade);
        out.b = Math.round(88 * shade);
      };

      r.drawSurface(8, 5, evalLeaf, shadeLeaf);
    }

    // 3. Stems & Mixed Colorful Blossoms
    for (let bi = 0; bi < this.blooms.length; bi++) {
      const b = this.blooms[bi];
      const swayX = rm ? 0 : Math.sin(t * 0.8 + b.phase) * 0.022 * fx;
      const hx = b.cx + swayX;
      const hy = b.cy;
      const hz = b.cz;

      // Stem down into the vase neck
      r.drawStem(
        8,
        (s, out, outR) => {
          out.x = hx * (0.25 + 0.75 * s);
          out.y = -0.14 + (hy + 0.14) * s;
          out.z = hz * (0.25 + 0.75 * s);
          outR.r = 0.013;
        },
        (_u, _v, nx, ny, nz, _vx, _vy, _vz, out) => {
          const diff = Math.max(0, nx * ldx + ny * ldy + nz * ldz);
          const shade = 0.3 + diff * 0.65;
          out.r = Math.round(42 * shade);
          out.g = Math.round(135 * shade);
          out.b = Math.round(74 * shade);
        },
        5
      );

      const cX = Math.cos(b.tiltX);
      const sX = Math.sin(b.tiltX);
      const cZ = Math.cos(b.tiltZ + swayX);
      const sZ = Math.sin(b.tiltZ + swayX);

      // Blossom heart
      r.drawDot3D(hx, hy + 0.02, hz + 0.02, b.scale * 0.16, b.heartColor[0], b.heartColor[1], b.heartColor[2]);

      // Petals around blossom center
      for (let pk = 0; pk < b.petals; pk++) {
        const a = (pk / b.petals) * Math.PI * 2 + b.phase;
        const cA = Math.cos(a);
        const sA = Math.sin(a);

        const evalPetal = (u: number, v: number, out: Vec3) => {
          const s = v * 2 - 1;
          const wEnv = Math.sin(Math.pow(u, 0.7) * Math.PI * 0.88);
          const ang = s * (Math.PI / b.petals) * 1.15 * wEnv;
          const rad = b.scale * (0.12 + u * 0.88);
          const cupY = b.scale * (0.22 * Math.sin(u * Math.PI * 0.65) - 0.05 * u * u);

          const px = rad * Math.cos(ang);
          const pz = rad * Math.sin(ang);
          const rx = px * cA - pz * sA;
          const rz = px * sA + pz * cA;

          const y1 = cupY * cX - rz * sX;
          const z1 = cupY * sX + rz * cX;
          out.x = hx + (rx * cZ - y1 * sZ);
          out.y = hy + (rx * sZ + y1 * cZ);
          out.z = hz + z1;
        };

        const shadePetal = (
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
          const rim = Math.pow(1 - Math.max(0, nx * vx + ny * vy + nz * vz), 2.0);
          const light = (0.25 + diff * 0.72 + rim * 0.25) * (0.45 + 0.55 * u);
          const k = clamp01(u * 1.1);
          const cr = b.baseColor[0] + (b.edgeColor[0] - b.baseColor[0]) * k;
          const cg = b.baseColor[1] + (b.edgeColor[1] - b.baseColor[1]) * k;
          const cb = b.baseColor[2] + (b.edgeColor[2] - b.baseColor[2]) * k;
          out.r = Math.round(cr * light);
          out.g = Math.round(cg * light);
          out.b = Math.round(cb * light);
        };

        r.drawSurface(7, 6, evalPetal, shadePetal);
      }
    }

    r.commit();
    rc.converter.convertSource(r.canvas, w, h, frame, rc.settings, [0, 0, 0]);

    if (rc.settings.charset === "kaomoji" || rc.settings.charset === "mixed") {
      const kao = SCENE_KAOMOJIS.custom[Math.floor(t * 0.07) % SCENE_KAOMOJIS.custom.length];
      frame.stampText(
        2,
        2,
        kao,
        rc.settings.palette === "scene" ? [125, 195, 250] : [205, 220, 240],
        90,
        0.7
      );
    }
  }

  dispose(): void {}
}
