import { AsciiFrame } from "@/engine/asciiFrame";
import { BotanicalRasterizer, clamp01, type ShadeOut, type Vec3 } from "@/engine/botanical3d";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";

interface PoppyBloom {
  cx: number;
  cy: number;
  cz: number;
  tiltX: number;
  tiltY: number;
  tiltZ: number;
  scale: number;
  phase: number;
}

/**
 * Flowers III: Crimson Poppies (homage to ref 8f439c07 + real Papaver rhoeas anatomy)
 *
 * Asymmetric botanical pair of scarlet poppies on pure #000000 black:
 * - Upper-left bloom angled 3/4 forward showing its dark velvet basal blotches,
 *   radiating stigmatic disc, and dense circular staminal ring of indigo-black anthers.
 * - Lower-right bloom tilted in graceful side profile.
 * - Four crinkled, tissue-paper pleated scarlet petals per flower.
 * - Arching olive-sage stems with deeply pinnately-lobed jagged poppy leaves.
 */
export class FlowerPoppiesScene implements SceneInstance {
  private raster = new BotanicalRasterizer();
  private blooms: PoppyBloom[] = [
    {
      // Upper-left primary bloom facing 3/4 viewer-left
      cx: -0.11,
      cy: 0.36,
      cz: 0.04,
      tiltX: 0.42,
      tiltY: 0.36,
      tiltZ: 0.24,
      scale: 0.31,
      phase: 0.3,
    },
    {
      // Lower-right secondary bloom tilted in side profile
      cx: 0.20,
      cy: 0.02,
      cz: -0.02,
      tiltX: 0.32,
      tiltY: -0.96,
      tiltZ: -0.45,
      scale: 0.26,
      phase: 1.9,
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
    r.camZ = 2.05;
    r.fov = 1.72;
    r.yaw = rc.pointer.inside ? (rc.pointer.x - 0.5) * rc.pointer.presence * 0.22 : 0;
    r.pitch = 0.06 + (rc.pointer.inside ? (rc.pointer.y - 0.5) * rc.pointer.presence * 0.14 : 0);

    const lx = -0.58;
    const ly = 0.68;
    const lz = 0.45;
    const lLen = Math.hypot(lx, ly, lz) || 1;
    const ldx = lx / lLen;
    const ldy = ly / lLen;
    const ldz = lz / lLen;

    const sway0 = rm ? 0 : Math.sin(t * 0.72 + this.blooms[0].phase) * 0.022 * fx;
    const sway1 = rm ? 0 : Math.sin(t * 0.78 + this.blooms[1].phase) * 0.02 * fx;

    // 1. Main arching olive-sage stem + branching fork to second poppy
    const b0x = this.blooms[0].cx + sway0;
    const b0y = this.blooms[0].cy;
    const b0z = this.blooms[0].cz;
    const b1x = this.blooms[1].cx + sway1;
    const b1y = this.blooms[1].cy;
    const b1z = this.blooms[1].cz;

    // Main stem from bottom (-0.04, -0.82) up to primary bloom
    r.drawStem(
      14,
      (s, out, outR) => {
        out.x = -0.04 + (b0x + 0.04) * Math.pow(s, 1.4) + Math.sin(s * Math.PI) * 0.055;
        out.y = -0.82 + (b0y - (-0.82)) * s;
        out.z = b0z * s;
        outR.r = 0.015 - s * 0.004;
      },
      (u, _v, nx, ny, nz, vx, vy, vz, out) => {
        const diff = Math.max(0, nx * ldx + ny * ldy + nz * ldz);
        const rim = Math.pow(1 - Math.max(0, nx * vx + ny * vy + nz * vz), 2.1);
        const fade = clamp01((u - 0.02) / 0.16);
        const shade = (0.32 + diff * 0.65 + rim * 0.35) * fade;
        out.r = Math.round(110 * shade);
        out.g = Math.round(146 * shade);
        out.b = Math.round(82 * shade);
      },
      6
    );

    // Branching stem from fork point (s ~ 0.35 -> y ~ -0.38) up to second poppy
    const forkX = 0.015;
    const forkY = -0.38;
    r.drawStem(
      10,
      (s, out, outR) => {
        out.x = forkX + (b1x - forkX) * Math.pow(s, 0.85);
        out.y = forkY + (b1y - forkY) * s;
        out.z = b1z * s;
        outR.r = 0.012 - s * 0.003;
      },
      (_u, _v, nx, ny, nz, vx, vy, vz, out) => {
        const diff = Math.max(0, nx * ldx + ny * ldy + nz * ldz);
        const rim = Math.pow(1 - Math.max(0, nx * vx + ny * vy + nz * vz), 2.1);
        const shade = 0.32 + diff * 0.65 + rim * 0.35;
        out.r = Math.round(108 * shade);
        out.g = Math.round(142 * shade);
        out.b = Math.round(80 * shade);
      },
      5
    );

    // 2. Deeply pinnately-lobed jagged poppy leaves hugging the lower stalk (cutout shader!)
    const leafConfigs = [
      { yBase: -0.48, dir: -1, len: 0.34, width: 0.11, tilt: 0.72 },
      { yBase: -0.66, dir: -1, len: 0.24, width: 0.08, tilt: 0.92 },
    ];

    for (let li = 0; li < leafConfigs.length; li++) {
      const lc = leafConfigs[li];
      const lSway = rm ? 0 : Math.sin(t * 0.8 + li * 1.4) * 0.02 * fx;

      const evalLeaf = (u: number, v: number, out: Vec3) => {
        const s = v * 2 - 1;
        const ax = -0.02 + u * lc.len * Math.sin(lc.tilt) * lc.dir + lSway * u;
        const ay = lc.yBase + u * lc.len * Math.cos(lc.tilt);
        const px = Math.cos(lc.tilt);
        const py = -Math.sin(lc.tilt) * lc.dir;
        out.x = ax + s * lc.width * px;
        out.y = ay + s * lc.width * py;
        out.z = 0.02 + s * s * 0.015;
      };

      const shadeLeaf = (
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
        const s = Math.abs(v * 2 - 1);
        // Pinnatifid jagged poppy leaf profile: narrow central midrib + sharp alternating teeth/lobes
        const envelope = Math.sin(Math.pow(u, 0.75) * Math.PI);
        const teeth = 0.32 + 0.68 * Math.pow(0.5 + 0.5 * Math.sin(u * 26.0 + (v > 0.5 ? 0 : 1.1)), 0.85);
        const maxWidth = envelope * teeth;
        if (s > maxWidth || u < 0.03) {
          out.visible = false;
          return;
        }
        const diff = Math.max(0, nx * ldx + ny * ldy + nz * ldz);
        const rim = Math.pow(1 - Math.max(0, nx * vx + ny * vy + nz * vz), 2.0);
        const midrib = s < 0.14 ? 1.15 : 1.0;
        const shade = (0.34 + diff * 0.62 + rim * 0.25) * midrib;
        out.r = Math.round(98 * shade);
        out.g = Math.round(138 * shade);
        out.b = Math.round(76 * shade);
      };

      r.drawSurface(14, 10, evalLeaf, shadeLeaf);
    }

    // 3. Render both crimson poppy blossoms
    for (let bi = 0; bi < this.blooms.length; bi++) {
      const b = this.blooms[bi];
      const sway = bi === 0 ? sway0 : sway1;
      const cx = b.cx + sway;
      const cy = b.cy;
      const cz = b.cz;

      const rotLocal = (x: number, y: number, z: number, out: Vec3) => {
        const cxr = Math.cos(b.tiltX);
        const sxr = Math.sin(b.tiltX);
        const cyr = Math.cos(b.tiltY + sway * 1.2);
        const syr = Math.sin(b.tiltY + sway * 1.2);
        const czr = Math.cos(b.tiltZ);
        const szr = Math.sin(b.tiltZ);

        // X then Y then Z
        const y1 = y * cxr - z * sxr;
        const z1 = y * sxr + z * cxr;
        const x2 = x * cyr + z1 * syr;
        const z2 = -x * syr + z1 * cyr;
        out.x = cx + (x2 * czr - y1 * szr);
        out.y = cy + (x2 * szr + y1 * czr);
        out.z = cz + z2;
      };

      // 4 broad overlapping crinkled scarlet petals (2 inner + 2 outer opposing pairs)
      for (let pk = 0; pk < 4; pk++) {
        const baseAngle = pk * (Math.PI * 0.5) + (bi === 0 ? 0.35 : 0.15);
        const isOuter = pk % 2 === 0;
        const cA = Math.cos(baseAngle);
        const sA = Math.sin(baseAngle);
        const pt: Vec3 = { x: 0, y: 0, z: 0 };

        const evalPoppyPetal = (u: number, v: number, out: Vec3) => {
          const s = v * 2 - 1;
          // Broad fan-shaped petal (~115 deg wide so adjacent petals overlap naturally)
          const ang = s * 1.04 * (0.35 + 0.65 * Math.pow(u, 0.45));
          const rad = b.scale * (0.08 + u * 0.96);

          // Tissue-paper crinkles & scalloped wavy edge characteristic of Papaver rhoeas
          const crinkle = Math.sin(s * 11.0 + pk * 2.1 + u * 2.5) * 0.022 * b.scale * u;
          const rimWave = Math.sin(s * 7.0 + pk) * 0.032 * b.scale * u * u;
          const bowlY = b.scale * (0.28 * Math.sin(u * Math.PI * 0.62) + (isOuter ? -0.025 : 0.02)) + crinkle + rimWave;

          const px = rad * Math.cos(ang);
          const pz = rad * Math.sin(ang);
          const rx = px * cA - pz * sA;
          const rz = px * sA + pz * cA;
          rotLocal(rx, bowlY, rz, pt);
          out.x = pt.x;
          out.y = pt.y;
          out.z = pt.z;
        };

        const shadePoppyPetal = (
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
          // Softly scalloped natural outer edge
          const edgeCut = 1.0 - 0.06 * Math.abs(Math.sin(s * 6.0 + pk));
          if (u > edgeCut) {
            out.visible = false;
            return;
          }

          const diff = Math.max(0, nx * ldx + ny * ldy + nz * ldz);
          const rim = Math.pow(1 - Math.max(0, nx * vx + ny * vy + nz * vz), 2.1);
          const trans = Math.pow(Math.max(0, -(vx * ldx + vy * ldy + vz * ldz)), 1.4) * 0.48;
          // Fine radial silk pleats
          const pleats = 0.88 + 0.12 * Math.sin(s * 24.0 + u * 3.0);

          // Authentic dark purple-black basal blotch near petal attachment (u < 0.27)
          const blotch = clamp01((u - 0.12) / 0.18);
          const light = (0.24 + diff * 0.72 + trans + rim * 0.25) * pleats;

          // Vivid scarlet-crimson poppy pigment + sunlit coral rim
          const red = (28 + 205 * blotch) * light + rim * 38;
          const grn = (10 + 46 * blotch) * light + rim * 24;
          const blu = (16 + 34 * blotch) * light + rim * 16;

          out.r = Math.round(red);
          out.g = Math.round(grn);
          out.b = Math.round(blu);
        };

        r.drawSurface(11, 10, evalPoppyPetal, shadePoppyPetal);
      }

      // Central stigmatic seed capsule + dense circular staminal ring
      const centerPt: Vec3 = { x: 0, y: 0, z: 0 };
      const tipPt: Vec3 = { x: 0, y: 0, z: 0 };
      rotLocal(0, b.scale * 0.11, 0, centerPt);
      r.drawDot3D(centerPt.x, centerPt.y, centerPt.z, b.scale * 0.14, 34, 42, 26);

      // Ring of 16 slender filaments + dark-purple/gold pollen anthers
      for (let si = 0; si < 16; si++) {
        const a = (si / 16) * Math.PI * 2;
        const rIn = b.scale * 0.12;
        const rOut = b.scale * 0.25;
        rotLocal(Math.cos(a) * rIn, b.scale * 0.08, Math.sin(a) * rIn, centerPt);
        rotLocal(Math.cos(a) * rOut, b.scale * 0.17, Math.sin(a) * rOut, tipPt);
        r.drawLine3D(centerPt.x, centerPt.y, centerPt.z, tipPt.x, tipPt.y, tipPt.z, 45, 25, 32, 1);
        const isGold = si % 3 === 0;
        r.drawDot3D(
          tipPt.x,
          tipPt.y,
          tipPt.z,
          b.scale * 0.025,
          isGold ? 235 : 42,
          isGold ? 185 : 32,
          isGold ? 62 : 52
        );
      }
    }

    r.commit();
    rc.converter.convertSource(r.canvas, w, h, frame, rc.settings, [0, 0, 0]);

    if (rc.settings.charset === "kaomoji" || rc.settings.charset === "mixed") {
      const kao = SCENE_KAOMOJIS.japanese[Math.floor(t * 0.07) % SCENE_KAOMOJIS.japanese.length];
      frame.stampText(
        2,
        2,
        kao,
        rc.settings.palette === "scene" ? [235, 110, 105] : [220, 210, 210],
        90,
        0.7
      );
    }
  }

  dispose(): void {}
}
