import { AsciiFrame } from "@/engine/asciiFrame";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";
import { FULLSCREEN_VERTEX, linkProgram, type LinkedProgram } from "@/engine/webglHelpers";

const MAX_TRAIL = 12;
const MAX_RIPPLES = 4;

/**
 * Adapted directly from the Dither WebGL2 fBm wave shader:
 * Generates real-time undulating fBm wave clouds with cursor erase/reveal trail
 * and click ripples, then composites parallax mountain ridges and a segmented sun
 * before converting the entire scene to ASCII.
 */
const DITHER_WAVE_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uResolution;
uniform float uTime;
uniform float uWaveSpeed;
uniform float uWaveFrequency;
uniform float uWaveAmplitude;
uniform float uScale;
uniform float uRadius;
uniform float uStrength;
uniform vec3 uTrail[${MAX_TRAIL}];
uniform int uTrailCount;
uniform vec4 uRipples[${MAX_RIPPLES}];
uniform int uRippleCount;
out vec4 outColor;

vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
vec2 fade(vec2 t) { return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }

float cnoise(vec2 P) {
  vec4 Pi = floor(P.xyxy) + vec4(0.0, 0.0, 1.0, 1.0);
  vec4 Pf = fract(P.xyxy) - vec4(0.0, 0.0, 1.0, 1.0);
  Pi = mod289(Pi);
  vec4 ix = Pi.xzxz;
  vec4 iy = Pi.yyww;
  vec4 fx = Pf.xzxz;
  vec4 fy = Pf.yyww;
  vec4 i = permute(permute(ix) + iy);
  vec4 gx = fract(i * (1.0 / 41.0)) * 2.0 - 1.0;
  vec4 gy = abs(gx) - 0.5;
  vec4 tx = floor(gx + 0.5);
  gx = gx - tx;
  vec2 g00 = vec2(gx.x, gy.x);
  vec2 g10 = vec2(gx.y, gy.y);
  vec2 g01 = vec2(gx.z, gy.z);
  vec2 g11 = vec2(gx.w, gy.w);
  vec4 norm = taylorInvSqrt(vec4(dot(g00, g00), dot(g01, g01), dot(g10, g10), dot(g11, g11)));
  g00 *= norm.x; g01 *= norm.y; g10 *= norm.z; g11 *= norm.w;
  float n00 = dot(g00, vec2(fx.x, fy.x));
  float n10 = dot(g10, vec2(fx.y, fy.y));
  float n01 = dot(g01, vec2(fx.z, fy.z));
  float n11 = dot(g11, vec2(fx.w, fy.w));
  vec2 fadeXY = fade(Pf.xy);
  vec2 nx = mix(vec2(n00, n01), vec2(n10, n11), fadeXY.x);
  return 2.3 * mix(nx.x, nx.y, fadeXY.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 1.0;
  for (int i = 0; i < 4; i++) {
    value += amp * abs(cnoise(p));
    p *= uWaveFrequency;
    amp *= uWaveAmplitude;
  }
  return value;
}

float pattern(vec2 p) {
  vec2 p2 = p - vec2(uTime * uWaveSpeed, uTime * uWaveSpeed * 0.4);
  return fbm(p + fbm(p2));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution - 0.5;
  uv.x *= uResolution.x / uResolution.y;

  float touch = 0.0;
  for (int i = 0; i < ${MAX_TRAIL}; i++) {
    if (i >= uTrailCount) break;
    vec3 point = uTrail[i];
    float reach = uRadius * mix(0.55, 1.0, point.z);
    touch = max(touch, point.z * (1.0 - smoothstep(0.0, reach, length(uv - point.xy))));
  }

  vec2 warp = vec2(0.0);
  float ring = 0.0;
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    if (i >= uRippleCount) break;
    vec4 ripple = uRipples[i];
    vec2 delta = uv - ripple.xy;
    float dist = length(delta);
    float life = clamp(ripple.z / 1.5, 0.0, 1.0);
    float wave = exp(-pow((dist - ripple.z * 0.85) / 0.07, 2.0)) * (1.0 - life) * (1.0 - life);
    warp += (dist > 0.0001 ? delta / dist : vec2(0.0)) * wave * 0.04;
    ring += wave;
  }

  float f = pattern((uv + warp) / uScale);
  f -= 0.45 * touch * uStrength;
  f += ring * 0.55;
  f = clamp(f * 0.72, 0.0, 1.0);

  vec3 colA = vec3(0.07, 0.05, 0.11); // #120f17 deep twilight
  vec3 colB = vec3(0.45, 0.34, 0.62); // muted lavender
  vec3 colC = vec3(0.92, 0.75, 0.80); // warm highlight
  vec3 col = mix(colA, colB, smoothstep(0.05, 0.6, f));
  col = mix(col, colC, smoothstep(0.55, 0.98, f));
  outColor = vec4(col, 1.0);
}`;

export class DigitalLandscapeScene implements SceneInstance {
  private glCanvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null;
  private program: LinkedProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;

  private compositeCanvas: HTMLCanvasElement;
  private compositeCtx: CanvasRenderingContext2D;

  private trail: { x: number; y: number; weight: number }[] = [];
  private trailData = new Float32Array(MAX_TRAIL * 3);
  private rippleData = new Float32Array(MAX_RIPPLES * 4);

  constructor() {
    this.glCanvas = document.createElement("canvas");
    this.glCanvas.width = 240;
    this.glCanvas.height = 135;
    this.gl = this.glCanvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
    });
    if (this.gl) {
      this.program = linkProgram(this.gl, FULLSCREEN_VERTEX, DITHER_WAVE_FRAGMENT);
      this.vao = this.gl.createVertexArray();
    }

    this.compositeCanvas = document.createElement("canvas");
    this.compositeCanvas.width = 240;
    this.compositeCanvas.height = 135;
    const cCtx = this.compositeCanvas.getContext("2d", { alpha: false });
    if (!cCtx) throw new Error("2D context unavailable for DigitalLandscapeScene");
    this.compositeCtx = cCtx;
  }

  render(rc: SceneRenderContext, frame: AsciiFrame): void {
    const w = Math.max(160, Math.min(320, rc.cols * 2));
    const h = Math.max(90, Math.min(200, rc.rows * 2));
    if (this.glCanvas.width !== w || this.glCanvas.height !== h) {
      this.glCanvas.width = w;
      this.glCanvas.height = h;
      this.compositeCanvas.width = w;
      this.compositeCanvas.height = h;
    }

    const t = rc.time;
    const aspect = w / h;

    // Update cursor trail in shader UV space
    for (let i = 0; i < this.trail.length; i++) {
      this.trail[i].weight *= Math.exp(-rc.dt / 0.45);
    }
    if (rc.pointer.inside && rc.pointer.presence > 0.05) {
      const ux = (rc.pointer.x - 0.5) * aspect;
      const uy = -(rc.pointer.y - 0.5);
      const head = this.trail[0];
      if (!head || Math.hypot(head.x - ux, head.y - uy) > 0.015) {
        this.trail.unshift({ x: ux, y: uy, weight: rc.pointer.presence });
      } else {
        head.x = ux;
        head.y = uy;
        head.weight = rc.pointer.presence;
      }
    }
    while (
      this.trail.length > MAX_TRAIL ||
      (this.trail.length > 0 && this.trail[this.trail.length - 1].weight < 0.01)
    ) {
      this.trail.pop();
    }

    let trailCount = 0;
    for (let i = 0; i < this.trail.length && trailCount < MAX_TRAIL; i++) {
      const p = this.trail[i];
      this.trailData.set([p.x, p.y, p.weight], trailCount * 3);
      trailCount++;
    }

    let rippleCount = 0;
    for (let i = rc.ripples.length - 1; i >= 0 && rippleCount < MAX_RIPPLES; i--) {
      const r = rc.ripples[i];
      this.rippleData.set([(r.x - 0.5) * aspect, -(r.y - 0.5), r.age, 1], rippleCount * 4);
      rippleCount++;
    }

    // 1. Render WebGL2 Dither fBm Wave Sky
    if (this.gl && this.program && this.vao) {
      const gl = this.gl;
      gl.viewport(0, 0, w, h);
      gl.useProgram(this.program.program);
      gl.bindVertexArray(this.vao);
      const u = this.program.uniforms;
      gl.uniform2f(u.uResolution, w, h);
      gl.uniform1f(u.uTime, t);
      gl.uniform1f(u.uWaveSpeed, 0.07);
      gl.uniform1f(u.uWaveFrequency, 2.8);
      gl.uniform1f(u.uWaveAmplitude, 0.34);
      gl.uniform1f(u.uScale, 0.95);
      gl.uniform1f(u.uRadius, 0.28);
      gl.uniform1f(u.uStrength, 1.0);
      gl.uniform3fv(u.uTrail, this.trailData);
      gl.uniform1i(u.uTrailCount, trailCount);
      gl.uniform4fv(u.uRipples, this.rippleData);
      gl.uniform1i(u.uRippleCount, rippleCount);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    }

    // 2. Composite WebGL2 fBm sky + segmented synth sun + 3 parallax mountain ridges + horizon sea
    const ctx = this.compositeCtx;
    if (this.gl) {
      ctx.drawImage(this.glCanvas, 0, 0, w, h);
    } else {
      ctx.fillStyle = "#120f17";
      ctx.fillRect(0, 0, w, h);
    }

    const horizonY = Math.floor(h * 0.66);
    const sunX = w * 0.5;
    const sunY = horizonY - h * 0.08;
    const sunR = Math.max(12, Math.min(w, h) * 0.19);

    // Segmented synth sun
    ctx.save();
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.clip();
    const sunGrad = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    sunGrad.addColorStop(0, "#fff2d6");
    sunGrad.addColorStop(0.5, "#f4845f");
    sunGrad.addColorStop(1, "#c04878");
    ctx.fillStyle = sunGrad;
    ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);
    // Horizontal scan cutouts in lower half of sun
    ctx.fillStyle = "#1a1328";
    for (let sy = sunY; sy < sunY + sunR; sy += 5) {
      const thickness = Math.max(1, Math.floor(((sy - sunY) / sunR) * 3.2));
      ctx.fillRect(sunX - sunR, sy, sunR * 2, thickness);
    }
    ctx.restore();

    // Parallax mountain silhouettes scrolling slowly sideways
    const layers = [
      { y: horizonY - h * 0.06, amp: h * 0.22, speed: 0.14, freq: 4.2, col: "#251d3a" },
      { y: horizonY - h * 0.01, amp: h * 0.16, speed: 0.25, freq: 6.4, col: "#171226" },
      { y: horizonY + h * 0.02, amp: h * 0.1, speed: 0.42, freq: 9.0, col: "#0c0914" },
    ];
    const pointerOffset = rc.pointer.inside ? (rc.pointer.x - 0.5) * 0.5 : 0;

    for (let l = 0; l < layers.length; l++) {
      const layer = layers[l];
      ctx.fillStyle = layer.col;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 4);
      for (let x = 0; x <= w; x += 2) {
        const nx = x / w + t * layer.speed * 0.08 + pointerOffset * (l + 1) * 0.25;
        const m =
          Math.abs(Math.sin(nx * layer.freq) * 0.6 + Math.cos(nx * layer.freq * 2.1) * 0.4);
        ctx.lineTo(x, layer.y - m * layer.amp);
      }
      ctx.lineTo(w, horizonY + 4);
      ctx.closePath();
      ctx.fill();
    }

    // Horizon grid / digital water
    const seaGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    seaGrad.addColorStop(0, "#1d1430");
    seaGrad.addColorStop(1, "#09070f");
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    ctx.strokeStyle = "rgba(180, 151, 207, 0.5)";
    ctx.lineWidth = 1;
    // Perspective horizontal lines
    for (let i = 1; i <= 8; i++) {
      const p = ((i / 8 + (t * 0.25) % (1 / 8)) ** 1.9);
      const y = horizonY + p * (h - horizonY);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // Perspective vanishing rays
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + i * (w * 0.03), horizonY);
      ctx.lineTo(w * 0.5 + i * (w * 0.14), h);
      ctx.stroke();
    }

    // 3. Convert to real-time ASCII
    rc.converter.convertSource(this.compositeCanvas, w, h, frame, rc.settings, [14, 11, 20]);

    // 4. Subtle drifting kaomoji traveler on the horizon
    if (rc.settings.charset === "kaomoji" || rc.settings.charset === "mixed" || rc.settings.effectIntensity > 0.4) {
      const kao = SCENE_KAOMOJIS.landscape[Math.floor(t * 0.11) % SCENE_KAOMOJIS.landscape.length];
      const kc = Math.floor(((t * 0.04) % 0.7 + 0.15) * rc.cols);
      const kr = Math.min(rc.rows - 2, Math.floor(rc.rows * 0.65));
      frame.stampText(
        kc,
        kr,
        kao,
        rc.settings.palette === "scene" ? [244, 196, 236] : [230, 230, 240],
        150,
        0.85
      );
    }
  }

  dispose(): void {
    if (this.gl) {
      if (this.program) this.gl.deleteProgram(this.program.program);
      if (this.vao) this.gl.deleteVertexArray(this.vao);
    }
  }
}
