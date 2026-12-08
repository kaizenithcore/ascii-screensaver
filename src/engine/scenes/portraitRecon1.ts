import { AsciiFrame } from "@/engine/asciiFrame";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";
import { FULLSCREEN_VERTEX, linkProgram, type LinkedProgram } from "@/engine/webglHelpers";

const MAX_RIPPLES = 4;

/**
 * Art I: Vermeer // Pearl Cipher (gw1xyl / 7d925733 / 0987545c homage)
 *
 * 3D Signed-Distance-Field sculptural reconstruction of "Girl with a Pearl Earring"
 * anchored asymmetrically on the right over pure obsidian darkness (#020406).
 * Real 3D facial anatomy (orbital hollows, eyelids, nasal bridge, parted lips,
 * cheekbones, chin), twisted silk turban & billowing headscarf tail, folded collar,
 * and luminous pearl earring with Dutch Golden Age chiaroscuro & cursor spotlight.
 */
const PORTRAIT_1_FRAGMENT = `#version 300 es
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

// Returns vec2(signedDistance, materialId)
// matId: 1 = skin, 2 = turban/scarf, 3 = coat, 4 = collar, 5 = pearl, 6 = eyes/lip shadow
vec2 mapScene(vec3 p, float t) {
  // Subtle living breath
  p.y -= sin(t * 0.85) * 0.012;

  // Torso & shoulders (angled 3/4 left)
  vec3 tp = p - vec3(0.03, -0.62, 0.05);
  tp.xz *= rot(0.32);

  // Coat / draped mantle
  float shoulders = sdEllipsoid(tp - vec3(0.0, 0.02, 0.02), vec3(0.42, 0.38, 0.24));
  float chestFold = sin(tp.x * 13.0 + tp.y * 6.0) * 0.011;
  float coat = shoulders + chestFold;

  // Crisp folded white collar around throat
  float collar = sdEllipsoid(tp - vec3(-0.04, 0.24, 0.04), vec3(0.18, 0.08, 0.14));
  collar = max(collar, -sdEllipsoid(tp - vec3(-0.04, 0.28, 0.05), vec3(0.13, 0.09, 0.11)));

  // Neck turning slightly toward viewer
  vec3 np = p - vec3(0.01, -0.25, 0.02);
  np.xz *= rot(0.45);
  float neck = sdCapsule(np, vec3(0.0, -0.18, 0.0), vec3(0.02, 0.12, -0.01), 0.095);

  // Head turned 3/4 left over shoulder
  float sway = sin(t * 0.45) * 0.035;
  vec3 hp = p - vec3(-0.02, 0.08, -0.02);
  hp.xz *= rot(0.58 + sway);
  hp.xy *= rot(-0.07 + sin(t * 0.6) * 0.015);

  // Cranium + tapered jaw/chin
  float cranium = sdEllipsoid(hp - vec3(0.0, 0.05, -0.01), vec3(0.195, 0.235, 0.22));
  float jaw = sdEllipsoid(hp - vec3(0.0, -0.11, 0.055), vec3(0.135, 0.14, 0.165));
  float chin = length(hp - vec3(0.0, -0.215, 0.135)) - 0.052;
  float face = smin(cranium, jaw, 0.075);
  face = smin(face, chin, 0.055);

  // Subtle cheekbones & brow arch
  vec3 shp = hp;
  shp.x = abs(shp.x);
  float cheek = sdEllipsoid(shp - vec3(0.095, -0.035, 0.135), vec3(0.055, 0.045, 0.045));
  float brow = sdCapsule(shp, vec3(0.02, 0.072, 0.185), vec3(0.105, 0.068, 0.145), 0.022);
  face = smin(face, cheek, 0.04);
  face = smin(face, brow, 0.025);

  // Orbital eye sockets carved softly under brow
  float socket = sdEllipsoid(shp - vec3(0.066, 0.034, 0.185), vec3(0.044, 0.03, 0.045));
  face = smax(face, -socket, 0.024);

  // Eyeballs resting in sockets
  float eyeball = length(shp - vec3(0.066, 0.033, 0.162)) - 0.028;

  // Sculpted nose bridge & tip
  float noseBridge = sdCapsule(hp, vec3(0.0, 0.055, 0.19), vec3(0.0, -0.038, 0.238), 0.021);
  float noseTip = length(hp - vec3(0.0, -0.046, 0.238)) - 0.024;
  float noseWing = length(shp - vec3(0.021, -0.053, 0.214)) - 0.014;
  float nose = smin(noseBridge, noseTip, 0.022);
  nose = smin(nose, noseWing, 0.014);
  face = smin(face, nose, 0.02);

  // Softly parted upper & lower lips
  float upperLip = sdCapsule(shp, vec3(0.0, -0.105, 0.205), vec3(0.036, -0.112, 0.185), 0.014);
  float lowerLip = sdCapsule(shp, vec3(0.0, -0.132, 0.202), vec3(0.03, -0.134, 0.184), 0.015);
  float mouthCleft = sdCapsule(shp, vec3(0.0, -0.118, 0.215), vec3(0.034, -0.122, 0.195), 0.008);
  face = smin(face, upperLip, 0.012);
  face = smin(face, lowerLip, 0.014);
  face = smax(face, -mouthCleft, 0.009);

  // Blend face cleanly with neck
  float skin = smin(face, neck, 0.065);

  // Draped turban crown with diagonal folds
  vec3 turbanP = hp - vec3(0.0, 0.13, -0.06);
  float turbanBase = sdEllipsoid(turbanP, vec3(0.245, 0.235, 0.265));
  float turbanBack = sdEllipsoid(hp - vec3(0.02, 0.03, -0.18), vec3(0.22, 0.21, 0.20));
  float turban = smin(turbanBase, turbanBack, 0.08);
  // Carve forehead reveal under turban brim
  float foreheadCut = sdEllipsoid(hp - vec3(0.0, 0.04, 0.12), vec3(0.185, 0.175, 0.165));
  turban = smax(turban, -foreheadCut, 0.03);
  // Silk wrap folds
  float folds = sin(hp.x * 14.0 + hp.y * 12.0 + hp.z * 7.0) * 0.009;
  turban += folds;

  // Forehead silk band
  float band = sdEllipsoid(hp - vec3(0.0, 0.11, 0.01), vec3(0.215, 0.11, 0.225));
  band = max(band, -sdEllipsoid(hp - vec3(0.0, 0.02, 0.04), vec3(0.23, 0.16, 0.25)));
  turban = smin(turban, band, 0.025);

  // Flowing headscarf tail trailing down right back/shoulder
  vec3 tailP = hp - vec3(0.13, -0.18, -0.17);
  float breeze = sin(tailP.y * 5.2 - t * 1.15) * 0.028 * uEffect;
  tailP.x -= breeze;
  tailP.z += breeze * 0.6;
  float tail = sdEllipsoid(tailP, vec3(0.11, 0.29, 0.08));
  tail += sin(tailP.y * 18.0 + tailP.x * 12.0) * 0.008;
  turban = smin(turban, tail, 0.05);

  // Luminous Pearl Earring suspended below left ear shadow
  vec3 pearlPos = vec3(0.105, -0.165, 0.035);
  float pearl = length(hp - pearlPos) - 0.034;

  // Pick closest material
  vec2 res = vec2(skin, 1.0);
  if (eyeball < res.x) res = vec2(eyeball, 6.0);
  if (turban < res.x) res = vec2(turban, 2.0);
  if (coat < res.x) res = vec2(coat, 3.0);
  if (collar < res.x) res = vec2(collar, 4.0);
  if (pearl < res.x) res = vec2(pearl, 5.0);
  return res;
}

vec3 calcNormal(vec3 p, float t) {
  vec2 e = vec2(0.0022, 0.0);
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
    float h = 0.02 + 0.055 * float(i);
    float d = mapScene(p + h * n, t).x;
    occ += (h - d) * sca;
    sca *= 0.65;
  }
  return clamp(1.0 - 2.4 * occ, 0.12, 1.0);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  float aspect = uResolution.x / uResolution.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  // Anchor portrait on the right third (matching gw1xyl / 7d925733 / 0987545c)
  vec3 ro = vec3(-0.36, -0.04, 1.56);
  vec3 rd = normalize(vec3(p + vec2(-0.08, -0.02), -1.65));

  float dist = 0.0;
  float matId = -1.0;
  for (int i = 0; i < 56; i++) {
    vec3 pos = ro + rd * dist;
    vec2 h = mapScene(pos, uTime);
    if (h.x < 0.0025) {
      matId = h.y;
      break;
    }
    if (dist > 4.2) break;
    dist += h.x * 0.88;
  }

  vec3 col = vec3(0.008, 0.012, 0.02);

  if (matId > 0.0) {
    vec3 pos = ro + rd * dist;
    vec3 n = calcNormal(pos, uTime);
    float ao = calcAO(pos, n, uTime);

    // Classic upper-left Dutch key light + cursor-steered gallery fill
    vec2 mShift = (uMouse - 0.5) * uMousePresence;
    vec3 keyDir = normalize(vec3(-0.74 + mShift.x * 0.45, 0.56 - mShift.y * 0.35, 0.62));
    vec3 rimDir = normalize(vec3(0.65, 0.32, -0.58));

    float diff = max(0.0, dot(n, keyDir));
    // Chiaroscuro contrast curve
    float chiaroscuro = smoothstep(0.04, 0.88, diff);
    float spec = pow(max(0.0, dot(reflect(-keyDir, n), -rd)), 22.0);
    float fresnel = pow(1.0 - max(0.0, dot(n, -rd)), 3.0);
    float rim = max(0.0, dot(n, rimDir)) * fresnel;

    // Fade lower coat gracefully into obsidian void
    float bottomFade = smoothstep(-0.82, -0.34, pos.y);

    // Phosphor emerald-pearl / slate-silver Vermeer reconstruction palette
    vec3 shadowTone = vec3(0.03, 0.07, 0.09);
    vec3 midTone    = vec3(0.24, 0.66, 0.62);
    vec3 highTone   = vec3(0.76, 0.96, 0.92);

    if (matId < 1.5) {
      // Skin
      col = mix(shadowTone, midTone * 1.15, chiaroscuro) * ao;
      col += highTone * pow(chiaroscuro, 2.2) * 0.55;
      col += vec3(0.45, 0.88, 0.85) * rim * 0.42;
      col += highTone * spec * 0.25;
    } else if (matId < 2.5) {
      // Draped turban & scarf tail
      vec3 scarfDeep = vec3(0.04, 0.14, 0.22);
      vec3 scarfBright = vec3(0.42, 0.85, 0.96);
      col = mix(scarfDeep, scarfBright, chiaroscuro) * ao;
      col += vec3(0.7, 0.95, 1.0) * (spec * 0.32 + rim * 0.65);
    } else if (matId < 3.5) {
      // Coat / shoulder
      vec3 coatTone = vec3(0.16, 0.42, 0.40);
      col = mix(shadowTone * 0.7, coatTone, chiaroscuro * 0.85) * ao;
      col += vec3(0.42, 0.78, 0.76) * rim * 0.3;
    } else if (matId < 4.5) {
      // Crisp white collar
      col = mix(vec3(0.18, 0.28, 0.32), vec3(0.92, 0.98, 0.98), chiaroscuro) * ao;
    } else if (matId < 5.5) {
      // Luminous Pearl Earring
      float pearlPulse = 0.85 + 0.15 * sin(uTime * 1.8);
      col = vec3(0.22, 0.38, 0.42) + vec3(0.95, 1.0, 0.98) * (chiaroscuro * 0.75 + spec * 1.6 + fresnel * 0.8) * pearlPulse;
    } else {
      // Eyes with subtle catchlight glint
      float eyeGlint = pow(max(0.0, dot(reflect(-keyDir, n), -rd)), 48.0);
      col = vec3(0.02, 0.04, 0.05) + vec3(0.88, 1.0, 0.98) * eyeGlint * 1.4;
    }

    col *= bottomFade;

    // Interactive click light ripples sweeping across sculpture
    for (int i = 0; i < ${MAX_RIPPLES}; i++) {
      if (i >= uRippleCount) break;
      vec4 r = uRipples[i];
      vec2 rp = (r.xy - 0.5) * vec2(aspect, 1.0);
      float d = length(p - rp);
      float ring = exp(-pow((d - r.z * 0.52) / 0.045, 2.0)) * exp(-r.z * 1.25);
      col += vec3(0.55, 0.96, 0.92) * ring * 0.75;
    }
  }

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

interface DustMote {
  x: number;
  y: number;
  vy: number;
  phase: number;
  glyph: string;
}

const DUST_GLYPHS = ["·", "∘", "˚", "✦"];

export class PortraitRecon1Scene implements SceneInstance {
  private glCanvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null;
  private program: LinkedProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private rippleData = new Float32Array(MAX_RIPPLES * 4);
  private motes: DustMote[] = [];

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
      this.program = linkProgram(this.gl, FULLSCREEN_VERTEX, PORTRAIT_1_FRAGMENT);
      this.vao = this.gl.createVertexArray();
    }

    for (let i = 0; i < 20; i++) {
      const h1 = Math.sin(i * 47.3 + 1.1) * 43758.5;
      const h2 = Math.sin(i * 83.7 + 7.3) * 29183.2;
      const r1 = h1 - Math.floor(h1);
      const r2 = h2 - Math.floor(h2);
      this.motes.push({
        x: 0.45 + r1 * 0.48,
        y: 0.1 + r2 * 0.85,
        vy: 0.012 + r1 * 0.022,
        phase: r2 * Math.PI * 2,
        glyph: DUST_GLYPHS[i % DUST_GLYPHS.length],
      });
    }
  }

  render(rc: SceneRenderContext, frame: AsciiFrame): void {
    // Monospace cells are ~1:1.9 (width:height), so 2x horizontal and 4x vertical
    // preserves true 1:1 visual aspect ratio in WebGL2 raymarching.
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

      rc.converter.convertSource(this.glCanvas, w, h, frame, rc.settings, [2, 4, 6]);
    }

    const { cols, rows } = frame;
    const t = rc.time;
    const rm = rc.settings.reducedMotion;
    const fx = rc.settings.effectIntensity;
    const useScene = rc.settings.palette === "scene";

    // Subtle rising motes in studio air
    const moteCount = Math.min(this.motes.length, Math.round(this.motes.length * Math.min(1, fx * 0.75)));
    for (let i = 0; i < moteCount; i++) {
      const e = this.motes[i];
      const ey = ((e.y - (rm ? 0 : t * e.vy)) % 1 + 1) % 1;
      const ex = (e.x + Math.sin(t * 0.9 + e.phase) * 0.015 + 1) % 1;
      const c = Math.floor(ex * cols);
      const r = Math.floor(ey * rows);
      if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
      const idx = r * cols + c;
      if (frame.glyphs[idx] === " ") {
        frame.glyphs[idx] = e.glyph;
        if (useScene) {
          frame.r[idx] = 120;
          frame.g[idx] = 225;
          frame.b[idx] = 205;
        }
        frame.heat[idx] = 90;
      }
    }

    // Living shimmer along bright portrait contour
    if (!rm && fx > 0.2) {
      const shimmerCount = Math.round(10 * fx);
      for (let i = 0; i < shimmerCount; i++) {
        const s = Math.sin(Math.floor(t * 4) * 19.3 + i * 71.7) * 43758.5;
        const frac = s - Math.floor(s);
        const c = Math.floor(cols * (0.54 + frac * 0.36));
        const r = Math.floor(rows * (0.15 + ((frac * 7.3) % 1) * 0.7));
        if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
        const idx = r * cols + c;
        if (frame.glyphs[idx] !== " ") {
          frame.heat[idx] = Math.min(255, frame.heat[idx] + 85);
        }
      }
    }

    if (rc.settings.charset === "kaomoji" || rc.settings.charset === "mixed") {
      const kao = SCENE_KAOMOJIS.custom[Math.floor(t * 0.07) % SCENE_KAOMOJIS.custom.length];
      frame.stampText(Math.max(2, Math.floor(cols * 0.05)), Math.max(2, Math.floor(rows * 0.14)), kao, useScene ? [130, 220, 200] : [200, 215, 220], 85, 0.7);
    }
  }

  dispose(): void {
    if (this.gl) {
      if (this.program) this.gl.deleteProgram(this.program.program);
      if (this.vao) this.gl.deleteVertexArray(this.vao);
    }
  }
}
