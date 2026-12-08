import { AsciiFrame } from "@/engine/asciiFrame";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";
import { FULLSCREEN_VERTEX, linkProgram, type LinkedProgram } from "@/engine/webglHelpers";

const MAX_RIPPLES = 4;

/**
 * Fantasy II: Abyssal Sorcerer (xewljv / Elden Ring / Dark Souls aesthetic)
 *
 * 3D SDF dark-fantasy moonlit sorcerer silhouette over pure #000000 black:
 * tall pointed horned cowl, deep void face cavity with pale astral mask glint,
 * billowing tattered cathedral vestments, gnarled staff topped by rotating
 * Darkmoon eclipse astrolabe rings, and copperplate/woodcut edge etching.
 */
const MAGE_FRAGMENT = `#version 300 es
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

float sdTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

// matId: 1 = vestments/robe, 2 = bone mask/pauldrons, 3 = staff, 4 = eclipse orb/rings, 5 = eye glint
vec2 mapScene(vec3 p, float t) {
  float breath = sin(t * 1.1) * 0.011;
  float wind = t * 1.85;
  p.y -= breath;

  // Flowing tattered lower robes & billowing cape drifting leftward
  vec3 rp = p - vec3(0.0, -0.34, 0.0);
  float capeWave = sin(rp.y * 5.0 - wind) * 0.055 * smoothstep(0.3, -0.6, rp.y);
  rp.x += capeWave;
  float coneR = mix(0.11, 0.36, smoothstep(0.32, -0.62, rp.y));
  float robes = length(rp.xz * vec2(1.0, 1.25)) - coneR;
  robes = max(robes, abs(rp.y + 0.14) - 0.56);
  // Vertical tattered folds
  float folds = sin(atan(rp.z, rp.x) * 9.0 + rp.y * 4.5) * 0.018;
  robes += folds;

  // Secondary billowing cloak wing on right
  vec3 cp = p - vec3(0.18, -0.22, -0.10);
  cp.x -= sin(cp.y * 4.2 - wind * 1.1) * 0.075 * smoothstep(0.3, -0.5, cp.y);
  float cloakWing = sdEllipsoid(cp, vec3(0.24, 0.44, 0.06));
  cloakWing += sin(cp.y * 13.0 + cp.x * 10.0) * 0.014;
  robes = smin(robes, cloakWing, 0.06);

  // Broad cathedral shoulder mantle & layered pauldrons
  float mantle = sdEllipsoid(p - vec3(0.0, 0.16, 0.0), vec3(0.26, 0.12, 0.17));
  mantle += sin(p.x * 18.0) * 0.008;
  robes = smin(robes, mantle, 0.05);

  // Tall pointed cowl + arched shadow hood
  vec3 hp = p - vec3(0.0, 0.36, 0.02);
  hp.yz *= rot(0.14);
  float hoodBody = sdEllipsoid(hp, vec3(0.135, 0.21, 0.16));
  float hoodTip = sdCapsule(hp, vec3(0.0, 0.12, -0.02), vec3(0.04, 0.31, -0.11), 0.042);
  float hood = smin(hoodBody, hoodTip, 0.045);
  // Carve hollow shadow face cavity inside cowl
  float cavity = sdEllipsoid(hp - vec3(0.0, -0.02, 0.13), vec3(0.09, 0.115, 0.09));
  hood = smax(hood, -cavity, 0.02);
  robes = smin(robes, hood, 0.03);

  // Twin austere bone/obsidian cowl horns / crown ribs
  vec3 shp = hp;
  shp.x = abs(shp.x);
  float horn = sdCapsule(shp, vec3(0.08, 0.08, 0.03), vec3(0.16, 0.27, -0.03), 0.016);
  float maskRidge = sdEllipsoid(hp - vec3(0.0, -0.04, 0.07), vec3(0.058, 0.075, 0.05));
  float boneParts = min(horn, maskRidge);

  // Faint twin astral eye pinpoints inside shadow cavity
  float eyes = length(shp - vec3(0.028, -0.005, 0.085)) - 0.012;

  // Extended left summoning arm & right staff-bearing arm
  float armL = sdCapsule(p, vec3(-0.20, 0.14, 0.02), vec3(-0.42, -0.04, 0.18), 0.048);
  float sleeveL = sdEllipsoid(p - vec3(-0.34, -0.10, 0.12), vec3(0.09, 0.16, 0.09));
  float armR = sdCapsule(p, vec3(0.20, 0.13, 0.02), vec3(0.38, 0.10, 0.14), 0.048);
  robes = smin(robes, armL, 0.035);
  robes = smin(robes, sleeveL, 0.045);
  robes = smin(robes, armR, 0.035);

  // Tall gnarled sorcerer's staff on the right side
  vec3 sp = p - vec3(0.41, 0.0, 0.14);
  sp.x += sin(sp.y * 5.5) * 0.018;
  float staff = sdCapsule(sp, vec3(0.0, -0.82, 0.0), vec3(0.0, 0.56, 0.0), 0.021);
  // Forked cradle at top of staff
  float forkL = sdCapsule(sp, vec3(0.0, 0.52, 0.0), vec3(-0.08, 0.65, 0.0), 0.015);
  float forkR = sdCapsule(sp, vec3(0.0, 0.52, 0.0), vec3(0.08, 0.65, 0.0), 0.015);
  staff = smin(staff, min(forkL, forkR), 0.02);

  // Rotating Darkmoon Eclipse Astrolabe above staff crown
  vec3 ap = p - vec3(0.41, 0.69, 0.14);
  vec3 r1 = ap;
  r1.xz *= rot(t * 0.8);
  r1.xy *= rot(0.55);
  float ring1 = sdTorus(r1, vec2(0.115, 0.011));

  vec3 r2 = ap;
  r2.yz *= rot(t * -1.1);
  r2.xz *= rot(0.9);
  float ring2 = sdTorus(r2, vec2(0.082, 0.009));

  float orb = length(ap) - 0.038;
  float astrolabe = min(orb, min(ring1, ring2));

  // Orbiting soul shard near left summoning hand
  vec3 lp = p - vec3(-0.46, 0.08 + sin(t * 1.9) * 0.03, 0.22);
  lp.xz *= rot(t * 1.3);
  float soulFlame = sdEllipsoid(lp, vec3(0.036, 0.068, 0.036));
  astrolabe = min(astrolabe, soulFlame);

  vec2 res = vec2(robes, 1.0);
  if (boneParts < res.x) res = vec2(boneParts, 2.0);
  if (staff < res.x) res = vec2(staff, 3.0);
  if (astrolabe < res.x) res = vec2(astrolabe, 4.0);
  if (eyes < res.x) res = vec2(eyes, 5.0);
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
    float h = 0.025 + 0.055 * float(i);
    float d = mapScene(p + h * n, t).x;
    occ += (h - d) * sca;
    sca *= 0.65;
  }
  return clamp(1.0 - 2.3 * occ, 0.08, 1.0);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  float aspect = uResolution.x / uResolution.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  vec3 ro = vec3(0.0, 0.0, 2.45);
  vec3 rd = normalize(vec3(p, -1.65));

  float dist = 0.0;
  float matId = -1.0;
  for (int i = 0; i < 56; i++) {
    vec3 pos = ro + rd * dist;
    vec2 h = mapScene(pos, uTime);
    if (h.x < 0.0026) {
      matId = h.y;
      break;
    }
    if (dist > 4.4) break;
    dist += h.x * 0.88;
  }

  vec3 col = vec3(0.0);

  // Subtle moonlight aura behind eclipse astrolabe & silhouette
  vec2 astroUV = vec2(0.27, 0.44);
  float astroGlow = exp(-length(p - astroUV) * 4.2) * 0.16;
  col += vec3(0.45, 0.36, 0.85) * astroGlow;

  if (matId > 0.0) {
    vec3 pos = ro + rd * dist;
    vec3 n = calcNormal(pos, uTime);
    float ao = calcAO(pos, n, uTime);

    vec2 mShift = (uMouse - 0.5) * uMousePresence;
    vec3 keyDir = normalize(vec3(0.55 + mShift.x * 0.5, 0.68 - mShift.y * 0.4, 0.52));
    float diff = max(0.0, dot(n, keyDir));
    float fresnel = pow(1.0 - max(0.0, dot(n, -rd)), 2.5);
    float spec = pow(max(0.0, dot(reflect(-keyDir, n), -rd)), 20.0);

    // Fine copperplate woodcut crosshatch in midtones (matching Ashen Knight engraving)
    float hatch = 0.82 + 0.18 * sin((gl_FragCoord.x + gl_FragCoord.y * 0.7) * 1.35);
    float bottomFade = smoothstep(-0.84, -0.45, pos.y);

    vec3 bone = vec3(0.86, 0.89, 0.96);
    vec3 slate = vec3(0.32, 0.35, 0.46);
    vec3 astral = vec3(0.66, 0.54, 0.98);

    if (matId < 1.5) {
      col = mix(vec3(0.03, 0.03, 0.05), slate, smoothstep(0.08, 0.85, diff)) * ao * hatch;
      col += bone * (fresnel * 0.85 + spec * 0.3);
      // Staff astrolabe violet rim spill
      float spellSpill = exp(-length(pos - vec3(0.41, 0.69, 0.14)) * 1.9);
      col += astral * spellSpill * 0.45;
    } else if (matId < 2.5) {
      col = mix(vec3(0.14, 0.15, 0.2), bone, smoothstep(0.05, 0.8, diff)) * ao;
      col += vec3(1.0) * fresnel * 0.65;
    } else if (matId < 3.5) {
      col = mix(vec3(0.08, 0.08, 0.12), bone * 0.8, diff) * ao + bone * fresnel * 0.55;
    } else if (matId < 4.5) {
      // Darkmoon astrolabe & soul shard
      col = astral * 0.75 + vec3(0.95, 0.92, 1.0) * (fresnel * 0.9 + spec * 1.2 + 0.35);
    } else {
      // Pale glowing eyes in shadow cowl
      col = vec3(0.82, 0.78, 1.0) * (0.85 + 0.15 * sin(uTime * 2.4));
    }

    col *= bottomFade;

    for (int i = 0; i < ${MAX_RIPPLES}; i++) {
      if (i >= uRippleCount) break;
      vec4 r = uRipples[i];
      vec2 rp = (r.xy - 0.5) * vec2(aspect, 1.0);
      float d = length(p - rp);
      float ring = exp(-pow((d - r.z * 0.52) / 0.045, 2.0)) * exp(-r.z * 1.25);
      col += vec3(0.75, 0.68, 1.0) * ring * 0.8;
    }
  }

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

interface Ember {
  x: number;
  y: number;
  speedY: number;
  phase: number;
  glyph: string;
}

const EMBER_GLYPHS = ["·", "∙", "∘", "✦", "˚"];

export class DarkMageScene implements SceneInstance {
  private glCanvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null;
  private program: LinkedProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private rippleData = new Float32Array(MAX_RIPPLES * 4);
  private embers: Ember[] = [];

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
      this.program = linkProgram(this.gl, FULLSCREEN_VERTEX, MAGE_FRAGMENT);
      this.vao = this.gl.createVertexArray();
    }

    for (let i = 0; i < 30; i++) {
      const h1 = Math.sin(i * 43.1 + 3.7) * 37291.5;
      const h2 = Math.sin(i * 71.9 + 8.3) * 24618.7;
      const r1 = h1 - Math.floor(h1);
      const r2 = h2 - Math.floor(h2);
      this.embers.push({
        x: 0.22 + r1 * 0.56,
        y: 0.15 + r2 * 0.78,
        speedY: 0.024 + r1 * 0.04,
        phase: r2 * Math.PI * 2,
        glyph: EMBER_GLYPHS[i % EMBER_GLYPHS.length],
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

    const emberCount = Math.min(this.embers.length, Math.round(this.embers.length * Math.min(1, fx * 0.85)));
    for (let i = 0; i < emberCount; i++) {
      const e = this.embers[i];
      const ey = ((e.y - (rm ? 0 : t * e.speedY)) % 1 + 1) % 1;
      const ex = (e.x + Math.sin(t * 1.2 + e.phase) * 0.022 + 1) % 1;
      const c = Math.floor(ex * cols);
      const r = Math.floor(ey * rows);
      if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
      const idx = r * cols + c;
      if (frame.glyphs[idx] === " ") {
        frame.glyphs[idx] = e.glyph;
        if (useScene) {
          const isViolet = i % 2 === 0;
          frame.r[idx] = isViolet ? 175 : 210;
          frame.g[idx] = isViolet ? 145 : 218;
          frame.b[idx] = isViolet ? 250 : 230;
        }
        frame.heat[idx] = 135;
      }
    }

    if (rows > 16 && cols > 48) {
      const lore = "ABYSSAL ARCHIVE // SCHOLAR OF THE ECLIPSE";
      const lc = Math.max(0, Math.floor((cols - lore.length) * 0.5));
      const lr = rows - 3;
      frame.stampText(
        lc,
        lr,
        lore,
        useScene ? [148, 155, 178] : [frame.r[lr * cols + lc] || 175, frame.g[lr * cols + lc] || 175, frame.b[lr * cols + lc] || 195],
        65,
        0.75
      );
    }

    if (rc.settings.charset === "kaomoji" || rc.settings.charset === "mixed") {
      const kao = SCENE_KAOMOJIS.abstract[Math.floor(t * 0.08) % SCENE_KAOMOJIS.abstract.length];
      frame.stampText(Math.max(2, Math.floor(cols * 0.1)), Math.max(2, Math.floor(rows * 0.16)), kao, useScene ? [185, 165, 240] : [215, 210, 235], 105, 0.72);
    }
  }

  dispose(): void {
    if (this.gl) {
      if (this.program) this.gl.deleteProgram(this.program.program);
      if (this.vao) this.gl.deleteVertexArray(this.vao);
    }
  }
}
