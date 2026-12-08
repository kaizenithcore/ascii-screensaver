/**
 * Reusable Z-buffered 3D parametric botanical surface rasterizer.
 * Renders thin double-sided petals, serrated/lobed leaves, cylindrical stems,
 * stamens, and turned vases directly to an aspect-corrected pixel buffer
 * with smooth per-pixel normals, subsurface translucency, rim light, and
 * alpha-cutout support for jagged botanical edges.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ShadeOut {
  r: number;
  g: number;
  b: number;
  /** Return false to discard pixel (for jagged leaf / scalloped petal cutouts) */
  visible: boolean;
}

export type SurfaceEval = (u: number, v: number, out: Vec3) => void;

export type SurfaceShader = (
  u: number,
  v: number,
  nx: number,
  ny: number,
  nz: number,
  vx: number,
  vy: number,
  vz: number,
  out: ShadeOut
) => void;

interface GridVertex {
  sx: number;
  sy: number;
  invZ: number;
  wx: number;
  wy: number;
  wz: number;
  nx: number;
  ny: number;
  nz: number;
  u: number;
  v: number;
}

export class BotanicalRasterizer {
  public canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private imgData: ImageData | null = null;
  private zBuf = new Float32Array(0);
  private width = 0;
  private height = 0;

  // Camera state
  public camX = 0;
  public camY = 0;
  public camZ = 2.6;
  public fov = 1.65;
  public pitch = 0;
  public yaw = 0;

  // Reusable scratch pools (zero allocations in hot path)
  private gridPool: GridVertex[] = [];
  private tmpA: Vec3 = { x: 0, y: 0, z: 0 };
  private tmpB: Vec3 = { x: 0, y: 0, z: 0 };
  private tmpC: Vec3 = { x: 0, y: 0, z: 0 };
  private tmpShade: ShadeOut = { r: 0, g: 0, b: 0, visible: true };
  private tubeRingA: Vec3[] = [];
  private tubeRingB: Vec3[] = [];
  private tubeNormA: Vec3[] = [];
  private tubeNormB: Vec3[] = [];

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = 240;
    this.canvas.height = 160;
    const ctx = this.canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D context unavailable for BotanicalRasterizer");
    this.ctx = ctx;

    for (let i = 0; i < 16; i++) {
      this.tubeRingA.push({ x: 0, y: 0, z: 0 });
      this.tubeRingB.push({ x: 0, y: 0, z: 0 });
      this.tubeNormA.push({ x: 0, y: 0, z: 0 });
      this.tubeNormB.push({ x: 0, y: 0, z: 0 });
    }
  }

  beginFrame(w: number, h: number, bgR = 0, bgG = 0, bgB = 0): void {
    if (this.width !== w || this.height !== h || !this.imgData) {
      this.width = w;
      this.height = h;
      this.canvas.width = w;
      this.canvas.height = h;
      this.imgData = this.ctx.createImageData(w, h);
      this.zBuf = new Float32Array(w * h);
    }
    this.zBuf.fill(0); // stores 1/z (larger = closer)
    const data = this.imgData.data;
    const len = w * h * 4;
    if (bgR === 0 && bgG === 0 && bgB === 0) {
      for (let i = 0; i < len; i += 4) {
        data[i] = 0;
        data[i + 1] = 0;
        data[i + 2] = 0;
        data[i + 3] = 255;
      }
    } else {
      for (let i = 0; i < len; i += 4) {
        data[i] = bgR;
        data[i + 1] = bgG;
        data[i + 2] = bgB;
        data[i + 3] = 255;
      }
    }
  }

  commit(): void {
    if (this.imgData) {
      this.ctx.putImageData(this.imgData, 0, 0);
    }
  }

  private ensureGrid(count: number): void {
    while (this.gridPool.length < count) {
      this.gridPool.push({
        sx: 0,
        sy: 0,
        invZ: 0,
        wx: 0,
        wy: 0,
        wz: 0,
        nx: 0,
        ny: 1,
        nz: 0,
        u: 0,
        v: 0,
      });
    }
  }

  private projectPoint(wx: number, wy: number, wz: number, out: GridVertex): void {
    out.wx = wx;
    out.wy = wy;
    out.wz = wz;

    // Camera yaw & pitch
    let x = wx - this.camX;
    let y = wy - this.camY;
    let z = wz - this.camZ;

    if (this.yaw !== 0) {
      const cy = Math.cos(this.yaw);
      const sy = Math.sin(this.yaw);
      const nx = x * cy - z * sy;
      const nz = x * sy + z * cy;
      x = nx;
      z = nz;
    }
    if (this.pitch !== 0) {
      const cp = Math.cos(this.pitch);
      const sp = Math.sin(this.pitch);
      const ny = y * cp - z * sp;
      const nz = y * sp + z * cp;
      y = ny;
      z = nz;
    }

    // Camera looks toward -Z; points in front have z < -0.15
    const depth = -z;
    if (depth <= 0.12) {
      out.invZ = -1;
      return;
    }
    const invZ = 1 / depth;
    const scale = this.height * 0.5 * this.fov * invZ;
    out.invZ = invZ;
    out.sx = this.width * 0.5 + x * scale;
    out.sy = this.height * 0.5 - y * scale;
  }

  /**
   * Rasterizes a smooth parametric 3D surface grid (u in [0..1], v in [0..1]).
   */
  drawSurface(uSteps: number, vSteps: number, evalFn: SurfaceEval, shadeFn: SurfaceShader): void {
    const cols = uSteps + 1;
    const rows = vSteps + 1;
    const total = cols * rows;
    this.ensureGrid(total);

    const eps = 0.015;
    for (let iu = 0; iu <= uSteps; iu++) {
      const u = iu / uSteps;
      for (let iv = 0; iv <= vSteps; iv++) {
        const v = iv / vSteps;
        const idx = iu * rows + iv;
        const gv = this.gridPool[idx];
        gv.u = u;
        gv.v = v;

        evalFn(u, v, this.tmpA);
        // Finite-difference surface tangent vectors for smooth normals
        const u1 = Math.min(1, u + eps);
        const u0 = Math.max(0, u - eps);
        const v1 = Math.min(1, v + eps);
        const v0 = Math.max(0, v - eps);

        evalFn(u1, v, this.tmpB);
        evalFn(u0, v, this.tmpC);
        const dux = this.tmpB.x - this.tmpC.x;
        const duy = this.tmpB.y - this.tmpC.y;
        const duz = this.tmpB.z - this.tmpC.z;

        evalFn(u, v1, this.tmpB);
        evalFn(u, v0, this.tmpC);
        const dvx = this.tmpB.x - this.tmpC.x;
        const dvy = this.tmpB.y - this.tmpC.y;
        const dvz = this.tmpB.z - this.tmpC.z;

        let nx = duy * dvz - duz * dvy;
        let ny = duz * dvx - dux * dvz;
        let nz = dux * dvy - duy * dvx;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;

        gv.nx = nx;
        gv.ny = ny;
        gv.nz = nz;
        this.projectPoint(this.tmpA.x, this.tmpA.y, this.tmpA.z, gv);
      }
    }

    for (let iu = 0; iu < uSteps; iu++) {
      for (let iv = 0; iv < vSteps; iv++) {
        const a = this.gridPool[iu * rows + iv];
        const b = this.gridPool[(iu + 1) * rows + iv];
        const c = this.gridPool[(iu + 1) * rows + (iv + 1)];
        const d = this.gridPool[iu * rows + (iv + 1)];
        this.rasterTriangle(a, b, c, shadeFn);
        this.rasterTriangle(a, c, d, shadeFn);
      }
    }
  }

  /**
   * Draws a smooth 3D cylindrical stem/branch along control samples.
   */
  drawStem(
    samples: number,
    evalCenter: (t: number, out: Vec3, outRadius: { r: number }) => void,
    shadeFn: SurfaceShader,
    radialSegs = 6
  ): void {
    const segs = Math.min(12, Math.max(4, radialSegs));
    const total = (samples + 1) * (segs + 1);
    this.ensureGrid(total);

    const radObj = { r: 0.02 };
    const pCurr: Vec3 = { x: 0, y: 0, z: 0 };
    const pNext: Vec3 = { x: 0, y: 0, z: 0 };

    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      evalCenter(t, pCurr, radObj);
      const r = radObj.r;

      const tNext = Math.min(1, t + 0.02);
      const tPrev = Math.max(0, t - 0.02);
      evalCenter(tNext, pNext, { r: 0 });
      evalCenter(tPrev, this.tmpC, { r: 0 });
      let tx = pNext.x - this.tmpC.x;
      let ty = pNext.y - this.tmpC.y;
      let tz = pNext.z - this.tmpC.z;
      const tLen = Math.hypot(tx, ty, tz) || 1;
      tx /= tLen;
      ty /= tLen;
      tz /= tLen;

      // Build stable orthonormal frame around stem tangent
      let upX = 0;
      const upY = 0;
      let upZ = 1;
      if (Math.abs(tz) > 0.9) {
        upX = 1;
        upZ = 0;
      }
      // binormal = normalize(cross(tangent, up))
      let bx = ty * upZ - tz * upY;
      let by = tz * upX - tx * upZ;
      let bz = tx * upY - ty * upX;
      const bLen = Math.hypot(bx, by, bz) || 1;
      bx /= bLen;
      by /= bLen;
      bz /= bLen;
      // normal2 = cross(binormal, tangent)
      const n2x = by * tz - bz * ty;
      const n2y = bz * tx - bx * tz;
      const n2z = bx * ty - by * tx;

      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const nx = bx * ca + n2x * sa;
        const ny = by * ca + n2y * sa;
        const nz = bz * ca + n2z * sa;

        const gv = this.gridPool[i * (segs + 1) + j];
        gv.u = t;
        gv.v = j / segs;
        gv.nx = nx;
        gv.ny = ny;
        gv.nz = nz;
        this.projectPoint(pCurr.x + nx * r, pCurr.y + ny * r, pCurr.z + nz * r, gv);
      }
    }

    for (let i = 0; i < samples; i++) {
      for (let j = 0; j < segs; j++) {
        const a = this.gridPool[i * (segs + 1) + j];
        const b = this.gridPool[(i + 1) * (segs + 1) + j];
        const c = this.gridPool[(i + 1) * (segs + 1) + (j + 1)];
        const d = this.gridPool[i * (segs + 1) + (j + 1)];
        this.rasterTriangle(a, b, c, shadeFn);
        this.rasterTriangle(a, c, d, shadeFn);
      }
    }
  }

  /**
   * Draws a 3D line/filament (e.g., poppy stamen filaments, delicate petal stems) with Z-testing.
   */
  drawLine3D(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    r: number,
    g: number,
    b: number,
    thickness = 1
  ): void {
    const g0 = this.gridPool[0] ?? (this.ensureGrid(2), this.gridPool[0]);
    const g1 = this.gridPool[1];
    this.projectPoint(x0, y0, z0, g0);
    this.projectPoint(x1, y1, z1, g1);
    if (g0.invZ <= 0 || g1.invZ <= 0 || !this.imgData) return;

    const steps = Math.max(2, Math.ceil(Math.hypot(g1.sx - g0.sx, g1.sy - g0.sy) * 1.4));
    const data = this.imgData.data;
    const w = this.width;
    const h = this.height;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sx = g0.sx + (g1.sx - g0.sx) * t;
      const sy = g0.sy + (g1.sy - g0.sy) * t;
      const invZ = g0.invZ + (g1.invZ - g0.invZ) * t;
      const px = Math.round(sx);
      const py = Math.round(sy);
      for (let dy = -thickness + 1; dy < thickness; dy++) {
        const yy = py + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -thickness + 1; dx < thickness; dx++) {
          const xx = px + dx;
          if (xx < 0 || xx >= w) continue;
          const idx = yy * w + xx;
          if (invZ > this.zBuf[idx]) {
            this.zBuf[idx] = invZ;
            const o = idx * 4;
            data[o] = r;
            data[o + 1] = g;
            data[o + 2] = b;
          }
        }
      }
    }
  }

  /**
   * Draws a 3D sphere/anther dot with Z-testing and soft spherical shading.
   */
  drawDot3D(
    wx: number,
    wy: number,
    wz: number,
    worldRadius: number,
    r: number,
    g: number,
    b: number
  ): void {
    this.ensureGrid(1);
    const gv = this.gridPool[0];
    this.projectPoint(wx, wy, wz, gv);
    if (gv.invZ <= 0 || !this.imgData) return;

    const pxRad = Math.max(1.2, worldRadius * this.height * 0.5 * this.fov * gv.invZ);
    const minX = Math.max(0, Math.floor(gv.sx - pxRad));
    const maxX = Math.min(this.width - 1, Math.ceil(gv.sx + pxRad));
    const minY = Math.max(0, Math.floor(gv.sy - pxRad));
    const maxY = Math.min(this.height - 1, Math.ceil(gv.sy + pxRad));
    const data = this.imgData.data;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = (x - gv.sx) / pxRad;
        const dy = (y - gv.sy) / pxRad;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1) continue;
        const dz = Math.sqrt(1 - d2);
        const invZ = gv.invZ + dz * 0.002;
        const idx = y * this.width + x;
        if (invZ > this.zBuf[idx]) {
          this.zBuf[idx] = invZ;
          const shade = 0.45 + 0.55 * Math.max(0, -dx * 0.5 - dy * 0.6 + dz * 0.65);
          const o = idx * 4;
          data[o] = Math.min(255, Math.round(r * shade));
          data[o + 1] = Math.min(255, Math.round(g * shade));
          data[o + 2] = Math.min(255, Math.round(b * shade));
        }
      }
    }
  }

  private rasterTriangle(a: GridVertex, b: GridVertex, c: GridVertex, shadeFn: SurfaceShader): void {
    if (a.invZ <= 0 || b.invZ <= 0 || c.invZ <= 0 || !this.imgData) return;

    const minX = Math.max(0, Math.floor(Math.min(a.sx, b.sx, c.sx)));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(a.sx, b.sx, c.sx)));
    const minY = Math.max(0, Math.floor(Math.min(a.sy, b.sy, c.sy)));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(a.sy, b.sy, c.sy)));
    if (minX > maxX || minY > maxY) return;

    const area = (b.sx - a.sx) * (c.sy - a.sy) - (c.sx - a.sx) * (b.sy - a.sy);
    if (Math.abs(area) < 0.08) return;
    const invArea = 1 / area;

    const data = this.imgData.data;
    const w = this.width;
    const shade = this.tmpShade;

    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const w0 = ((b.sx - px) * (c.sy - py) - (c.sx - px) * (b.sy - py)) * invArea;
        if (w0 < -0.002) continue;
        const w1 = ((c.sx - px) * (a.sy - py) - (a.sx - px) * (c.sy - py)) * invArea;
        if (w1 < -0.002) continue;
        const w2 = 1 - w0 - w1;
        if (w2 < -0.002) continue;

        const invZ = w0 * a.invZ + w1 * b.invZ + w2 * c.invZ;
        const idx = y * w + x;
        if (invZ <= this.zBuf[idx]) continue;

        const u = w0 * a.u + w1 * b.u + w2 * c.u;
        const v = w0 * a.v + w1 * b.v + w2 * c.v;
        let nx = w0 * a.nx + w1 * b.nx + w2 * c.nx;
        let ny = w0 * a.ny + w1 * b.ny + w2 * c.ny;
        let nz = w0 * a.nz + w1 * b.nz + w2 * c.nz;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;

        const wx = w0 * a.wx + w1 * b.wx + w2 * c.wx;
        const wy = w0 * a.wy + w1 * b.wy + w2 * c.wy;
        const wz = w0 * a.wz + w1 * b.wz + w2 * c.wz;
        let vx = this.camX - wx;
        let vy = this.camY - wy;
        let vz = this.camZ - wz;
        const vLen = Math.hypot(vx, vy, vz) || 1;
        vx /= vLen;
        vy /= vLen;
        vz /= vLen;

        // Flip normal cleanly so thin petals are double-sided
        if (nx * vx + ny * vy + nz * vz < 0) {
          nx = -nx;
          ny = -ny;
          nz = -nz;
        }

        shade.visible = true;
        shadeFn(u, v, nx, ny, nz, vx, vy, vz, shade);
        if (!shade.visible) continue;

        this.zBuf[idx] = invZ;
        const o = idx * 4;
        data[o] = shade.r < 0 ? 0 : shade.r > 255 ? 255 : shade.r;
        data[o + 1] = shade.g < 0 ? 0 : shade.g > 255 ? 255 : shade.g;
        data[o + 2] = shade.b < 0 ? 0 : shade.b > 255 ? 255 : shade.b;
      }
    }
  }
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
