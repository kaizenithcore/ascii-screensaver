import { AsciiFrame } from "@/engine/asciiFrame";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";
import { FULLSCREEN_VERTEX, linkProgram, type LinkedProgram } from "@/engine/webglHelpers";

const MAX_RIPPLES = 4;

/**
 * Art II: Fallen Angel // Amber Chiaroscuro (yq2z7x / 71cf5f35 homage)
 *
 * 3D Signed-Distance-Field classical painting reconstruction in warm candlelight amber & gold
 * over pure #000000 black: a bowed sculptural figure cradling brow with forearm,
 * framed by sweeping layered feathered wings arching into the dark void.
 */
const PORTRAIT_2_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uMouse;
uniform float uMousePresence;
uniform vec4 uRipples[${MAX_RIPPLES}];
uniform int uRippleCount;
uniform float uEffect;
out vec4 outColor;

mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float smax(float a, float b, float k) {
  return -smin(-a, -b, k);
}

float sdEllipsoid(vec3 p, vec3 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-5);
}

float sdCapsule(vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

// Sculpted single wing plane with layered feather ridges
float sdWing(vec3 p, float side, float t) {
  vec3 wp = p;
  wp.x *= side; // mirror cleanly
  wp -= vec3(0.24, 0.02, -0.22);
  wp.xy *= rot(-0.36 + sin(t * 0.7) * 0.03 * uEffect);
  wp.xz *= rot(0.28);

  // Curved wing arch
  wp.z += wp.x * wp.x * 0.28;
  wp.y -= wp.x * wp.x * 0.14;

  // Primary wing silhouette envelope
  float body = sdEllipsoid(wp - vec3(0.42, 0.16, 0.0), vec3(0.58, 0.28, 0.055));
  // Lower feather sweep cut
  float cut = sdEllipsoid(wp - vec3(0.48, -0.24, 0.02), vec3(0.52, 0.24, 0.16));
  float wing = smax(body, -cut, 0.04);

  // Overlapping feather tiers & individual plume flutes
  float radial = atan(wp.y + 0.15, wp.x + 0.1);
  float span = length(wp.xy - vec2(-0.1, -0.15));
  float feathers = abs(sin(radial * 22.0 + span * 4.0)) * 0.015;
  float tier = sin(span * 16.0) * 0.008;
  return wing - feathers - tier;
}

// matId: 1 = figure/skin, 2 = drapery, 3 = wings
vec2 mapScene(vec3 p, float t) {
  float breath = sin(t * 0.9) * 0.012;
  p.y -= breath;

  // Bowed torso & broad classical shoulders reclining slightly toward bottom-left
  vec3 bp = p - vec3(-0.08, -0.34, 0.02);
  bp.xy *= rot(0.18);
  bp.xz *= rot(-0.22);

  float chest = sdEllipsoid(bp, vec3(0.32, 0.26, 0.20));
  float leftShoulder = sdEllipsoid(bp - vec3(-0.26, 0.08, 0.02), vec3(0.14, 0.12, 0.13));
  float rightShoulder = sdEllipsoid(bp - vec3(0.26, 0.05, -0.02), vec3(0.14, 0.12, 0.13));
  float torso = smin(chest, leftShoulder, 0.08);
  torso = smin(torso, rightShoulder, 0.08);

  // Flowing lower cloth / drapery across waist
  float drape = sdEllipsoid(bp - vec3(0.08, -0.22, 0.04), vec3(0.54, 0.20, 0.24));
  drape += sin(bp.x * 11.0 + bp.y * 8.0) * 0.014;

  // Bowed noble head looking intently from behind raised arm
  vec3 hp = p - vec3(-0.14, 0.02, 0.08);
  hp.xz *= rot(-0.34);
  hp.yz *= rot(0.18);
  float head = sdEllipsoid(hp, vec3(0.145, 0.175, 0.165));
  float nose = sdCapsule(hp, vec3(0.0, 0.02, 0.14), vec3(0.0, -0.05, 0.185), 0.018);
  head = smin(head, nose, 0.016);
  // Crown curls
  float curls = sdEllipsoid(hp - vec3(-0.02, 0.10, -0.02), vec3(0.165, 0.125, 0.17));
  curls += sin(hp.x * 26.0) * cos(hp.y * 22.0) * sin(hp.z * 24.0) * 0.013;
  head = smin(head, curls, 0.03);

  // Dramatic raised arm & forearm resting near brow (Cabanel homage)
  float upperArm = sdCapsule(p, vec3(-0.36, -0.24, 0.05), vec3(-0.46, 0.02, 0.16), 0.068);
  float forearm  = sdCapsule(p, vec3(-0.46, 0.02, 0.16), vec3(-0.05, 0.12, 0.25), 0.054);
  float hand     = sdEllipsoid(p - vec3(0.01, 0.11, 0.24), vec3(0.065, 0.035, 0.045));
  float arm = smin(upperArm, forearm, 0.04);
  arm = smin(arm, hand, 0.03);

  // Opposite arm reaching toward right wing shadow
  float rArm = sdCapsule(p, vec3(0.16, -0.24, 0.02), vec3(0.46, -0.34, 0.08), 0.064);

  float figure = smin(torso, head, 0.07);
  figure = smin(figure, arm, 0.04);
  figure = smin(figure, rArm, 0.05);

  // Sweeping wings behind figure (right wing larger/sweeping across horizon like 71cf5f35)
  float wingR = sdWing(p, 1.0, t);
  float wingL = sdWing(p * vec3(1.15, 0.9, 1.0) - vec3(0.08, -0.05, 0.05), -1.0, t + 0.8);
  float wings = min(wingR, wingL);

  vec2 res = vec2(figure, 1.0);
  if (drape < res.x) res = vec2(drape, 2.0);
  if (wings < res.x) res = vec2(wings, 3.0);
  return res;
}

vec3 calcNormal(vec3 p, float t) {
  vec2 e = vec2(0.0024, 0.0);
  return normalize(vec3(
    mapScene(p + e.xyy, t).x - mapScene(p - e.xyy, t).x,
    mapScene(p + e.yxy, t).x - mapScene(p - e.yxy, t).x,
    mapScene(p + e.yyx, t).x - mapScene(p - e.yyx, t).x
  ));
}

float calcAO(vec3 p, vec3 n, float t) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 0; i < 4; i++) {
    float h = 0.025 + 0.06 * float(i);
    float d = mapScene(p + h * n, t).x;
    occ += (h - d) * sca;
    sca *= 0.65;
  }
  return clamp(1.0 - 2.2 * occ, 0.1, 1.0);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  float aspect = uResolution.x / uResolution.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  vec3 ro = vec3(0.04, 0.05, 2.48);
  vec3 rd = normalize(vec3(p, -1.65));

  float dist = 0.0;
  float matId = -1.0;
  for (int i = 0; i < 56; i++) {
    vec3 pos = ro + rd * dist;
    vec2 h = mapScene(pos, uTime);
    if (h.x < 0.0028) {
      matId = h.y;
      break;
    }
    if (dist > 4.6) break;
    dist += h.x * 0.88;
  }

  vec3 col = vec3(0.0);

  if (matId > 0.0) {
    vec3 pos = ro + rd * dist;
    vec3 n = calcNormal(pos, uTime);
    float ao = calcAO(pos, n, uTime);

    float flicker = 0.94 + 0.06 * sin(uTime * 3.7) * cos(uTime * 2.1);
    vec2 mShift = (uMouse - 0.5) * uMousePresence;
    vec3 keyDir = normalize(vec3(-0.52 + mShift.x * 0.55, 0.72 - mShift.y * 0.4, 0.58));

    float diff = max(0.0, dot(n, keyDir));
    float chiaroscuro = smoothstep(0.06, 0.9, diff);
    float spec = pow(max(0.0, dot(reflect(-keyDir, n), -rd)), 16.0);
    float fresnel = pow(1.0 - max(0.0, dot(n, -rd)), 2.6);

    // Subtle horizontal canvas-scan weave echoing 71cf5f35
    float weave = 0.86 + 0.14 * sin(gl_FragCoord.y * 1.5);
    float bottomFade = smoothstep(-0.62, -0.22, pos.y);

    vec3 umber = vec3(0.14, 0.07, 0.03);
    vec3 amber = vec3(0.84, 0.54, 0.24);
    vec3 ivory = vec3(1.0, 0.88, 0.64);

    if (matId < 1.5) {
      col = mix(umber, amber, chiaroscuro) * ao;
      col += ivory * (pow(chiaroscuro, 2.4) * 0.65 + spec * 0.35 + fresnel * 0.25);
    } else if (matId < 2.5) {
      col = mix(umber * 0.55, amber * 0.78, chiaroscuro) * ao;
      col += ivory * fresnel * 0.22;
    } else {
      // Feathered wings catching burnished gold edge light
      col = mix(umber * 0.45, vec3(0.68, 0.48, 0.26), chiaroscuro) * ao;
      col += ivory * (fresnel * 0.65 + spec * 0.42);
    }

    col *= flicker * weave * bottomFade;

    for (int i = 0; i < ${MAX_RIPPLES}; i++) {
      if (i >= uRippleCount) break;
      vec4 r = uRipples[i];
      vec2 rp = (r.xy - 0.5) * vec2(aspect, 1.0);
      float d = length(p - rp);
      float ring = exp(-pow((d - r.z * 0.55) / 0.045, 2.0)) * exp(-r.z * 1.25);
      col += vec3(1.0, 0.82, 0.48) * ring * 0.7;
    }
  }

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

interface EmberMote {
  x: number;
  y: number;
  vy: number;
  phase: number;
  glyph: string;
}

const AMBER_GLYPHS = ["·", "∘", "+", "✦", "˚"];

export class PortraitRecon2Scene implements SceneInstance {
  private glCanvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null;
  private program: LinkedProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private rippleData = new Float32Array(MAX_RIPPLES * 4);
  private motes: EmberMote[] = [];

  constructor() {
    this.glCanvas = document.createElement("canvas");
    this.glCanvas.width = 280;
    this.glCanvas.height = 160;
    this.gl = this.glCanvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
    });
    if (this.gl) {
      this.program = linkProgram(this.gl, FULLSCREEN_VERTEX, PORTRAIT_2_FRAGMENT);
      this.vao = this.gl.createVertexArray();
    }

    for (let i = 0; i < 24; i++) {
      const h1 = Math.sin(i * 61.3 + 2.7) * 53421.5;
      const h2 = Math.sin(i * 37.9 + 5.1) * 38174.3;
      const r1 = h1 - Math.floor(h1);
      const r2 = h2 - Math.floor(h2);
      this.motes.push({
        x: 0.15 + r1 * 0.7,
        y: 0.1 + r2 * 0.8,
        vy: 0.015 + r1 * 0.025,
        phase: r2 * Math.PI * 2,
        glyph: AMBER_GLYPHS[i % AMBER_GLYPHS.length],
      });
    }
  }

  render(rc: SceneRenderContext, frame: AsciiFrame): void {
    const w = Math.max(180, Math.min(480, rc.cols * 2));
    const h = Math.max(140, Math.min(380, rc.rows * 4));
    if (this.glCanvas.width !== w || this.glCanvas.height !== h) {
      this.glCanvas.width = w;
      this.glCanvas.height = h;
    }

    let rippleCount = 0;
    for (let i = rc.ripples.length - 1; i >= 0 && rippleCount < MAX_RIPPLES; i--) {
      const r = rc.ripples[i];
      this.rippleData.set([r.x, 1 - r.y, r.age, 1], rippleCount * 4);
      rippleCount++;
    }

    if (this.gl && this.program && this.vao) {
      const gl = this.gl;
      gl.viewport(0, 0, w, h);
      gl.useProgram(this.program.program);
      gl.bindVertexArray(this.vao);
      const u = this.program.uniforms;
      gl.uniform2f(u.uResolution, w, h);
      gl.uniform1f(u.uTime, rc.time);
      gl.uniform2f(u.uMouse, rc.pointer.x, 1 - rc.pointer.y);
      gl.uniform1f(u.uMousePresence, rc.pointer.inside ? rc.pointer.presence : 0);
      gl.uniform4fv(u.uRipples, this.rippleData);
      gl.uniform1i(u.uRippleCount, rippleCount);
      gl.uniform1f(u.uEffect, rc.settings.effectIntensity);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);

      rc.converter.convertSource(this.glCanvas, w, h, frame, rc.settings, [0, 0, 0]);
    }

    const { cols, rows } = frame;
    const t = rc.time;
    const rm = rc.settings.reducedMotion;
    const fx = rc.settings.effectIntensity;
    const useScene = rc.settings.palette === "scene";

    const moteCount = Math.min(this.motes.length, Math.round(this.motes.length * Math.min(1, fx * 0.8)));
    for (let i = 0; i < moteCount; i++) {
      const e = this.motes[i];
      const ey = ((e.y - (rm ? 0 : t * e.vy)) % 1 + 1) % 1;
      const ex = (e.x + Math.sin(t * 0.8 + e.phase) * 0.016 + 1) % 1;
      const c = Math.floor(ex * cols);
      const r = Math.floor(ey * rows);
      if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
      const idx = r * cols + c;
      if (frame.glyphs[idx] === " ") {
        frame.glyphs[idx] = e.glyph;
        if (useScene) {
          frame.r[idx] = 240;
          frame.g[idx] = 175;
          frame.b[idx] = 85;
        }
        frame.heat[idx] = 110;
      }
    }

    if (rc.settings.charset === "kaomoji" || rc.settings.charset === "mixed") {
      const kao = SCENE_KAOMOJIS.abstract[Math.floor(t * 0.08) % SCENE_KAOMOJIS.abstract.length];
      frame.stampText(2, 2, kao, useScene ? [245, 190, 110] : [220, 200, 170], 95, 0.7);
    }
  }

  dispose(): void {
    if (this.gl) {
      if (this.program) this.gl.deleteProgram(this.program.program);
      if (this.vao) this.gl.deleteVertexArray(this.vao);
    }
  }
}
