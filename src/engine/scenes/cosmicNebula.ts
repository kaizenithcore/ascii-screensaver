import { AsciiFrame } from "@/engine/asciiFrame";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";
import { FULLSCREEN_VERTEX, linkProgram, type LinkedProgram } from "@/engine/webglHelpers";

const MAX_CLICKS = 6;

/**
 * Adapted from PixelBlast WebGL2 fBm + perspective tilted plane shader,
 * merged with a ray-shaded 3D ringed planet & twinkling starfield.
 */
const COSMIC_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uMouse;
uniform float uMousePresence;
uniform vec3 uClicks[${MAX_CLICKS}];
uniform int uClickCount;
uniform float uEffect;
out vec4 outColor;

float hash11(float n) { return fract(sin(n) * 43758.5453123); }

float vnoise(vec3 p) {
  vec3 ip = floor(p);
  vec3 fp = fract(p);
  float n000 = hash11(dot(ip, vec3(1.0, 57.0, 113.0)));
  float n100 = hash11(dot(ip + vec3(1.0, 0.0, 0.0), vec3(1.0, 57.0, 113.0)));
  float n010 = hash11(dot(ip + vec3(0.0, 1.0, 0.0), vec3(1.0, 57.0, 113.0)));
  float n110 = hash11(dot(ip + vec3(1.0, 1.0, 0.0), vec3(1.0, 57.0, 113.0)));
  float n001 = hash11(dot(ip + vec3(0.0, 0.0, 1.0), vec3(1.0, 57.0, 113.0)));
  float n101 = hash11(dot(ip + vec3(1.0, 0.0, 1.0), vec3(1.0, 57.0, 113.0)));
  float n011 = hash11(dot(ip + vec3(0.0, 1.0, 1.0), vec3(1.0, 57.0, 113.0)));
  float n111 = hash11(dot(ip + vec3(1.0, 1.0, 1.0), vec3(1.0, 57.0, 113.0)));
  vec3 w = fp * fp * fp * (fp * (fp * 6.0 - 15.0) + 10.0);
  float x00 = mix(n000, n100, w.x);
  float x10 = mix(n010, n110, w.x);
  float x01 = mix(n001, n101, w.x);
  float x11 = mix(n011, n111, w.x);
  return mix(mix(x00, x10, w.y), mix(x01, x11, w.y), w.z);
}

float fbm(vec3 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * vnoise(p);
    p *= 2.02;
    amp *= 0.5;
  }
  return sum;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  float aspect = uResolution.x / uResolution.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  // Subtle parallax from cursor
  vec2 shift = (uMouse - 0.5) * 0.08 * uMousePresence;
  vec2 np = p + shift;

  // PixelBlast-style swirling fBm nebula
  float n1 = fbm(vec3(np * 2.2 + vec2(uTime * 0.03, -uTime * 0.02), uTime * 0.04));
  float n2 = fbm(vec3(np * 4.1 - vec2(n1 * 0.8), uTime * 0.06 + 5.0));
  float nebula = smoothstep(0.28, 0.88, n1 * 0.65 + n2 * 0.55);

  // Interactive click ripples
  float rippleBoost = 0.0;
  for (int i = 0; i < ${MAX_CLICKS}; i++) {
    if (i >= uClickCount) break;
    vec3 cl = uClicks[i];
    vec2 cp = (cl.xy - 0.5) * vec2(aspect, 1.0);
    float d = length(p - cp);
    float ring = exp(-pow((d - cl.z * 0.45) / 0.06, 2.0)) * exp(-cl.z * 1.1);
    rippleBoost += ring * 0.85;
  }

  vec3 col = vec3(0.02, 0.025, 0.055);
  vec3 nebViolet = vec3(0.45, 0.28, 0.78);
  vec3 nebCyan = vec3(0.22, 0.76, 0.92);
  vec3 nebGold = vec3(0.96, 0.72, 0.36);

  col += nebViolet * nebula * 0.72;
  col += nebCyan * smoothstep(0.45, 0.95, n2) * 0.48;
  col += vec3(0.70, 0.85, 1.0) * rippleBoost;

  // Ray-shaded 3D ringed planet centered slightly right
  vec2 planetCenter = vec2(0.14, 0.02) + shift * 0.45;
  float planetR = 0.21;
  vec2 dp = p - planetCenter;
  float dist = length(dp);

  // Tilted ring plane intersection
  vec2 rp = dp;
  float rot = -0.35;
  rp = vec2(rp.x * cos(rot) - rp.y * sin(rot), rp.x * sin(rot) + rp.y * cos(rot));
  rp.y *= 3.4; // perspective tilt
  float ringDist = length(rp);
  bool inRing = ringDist > planetR * 1.25 && ringDist < planetR * 2.25;
  float ringBand = inRing ? (0.55 + 0.45 * sin(ringDist * 75.0)) * smoothstep(planetR * 1.25, planetR * 1.4, ringDist) * (1.0 - smoothstep(planetR * 2.05, planetR * 2.25, ringDist)) : 0.0;

  // Back half of ring (behind planet)
  if (inRing && rp.y > 0.0 && dist > planetR) {
    col = mix(col, mix(nebViolet, nebGold, 0.55), ringBand * 0.85);
  }

  // Planet sphere lighting
  if (dist < planetR) {
    float z = sqrt(max(0.0, planetR * planetR - dot(dp, dp)));
    vec3 normal = normalize(vec3(dp, z));
    vec3 lightDir = normalize(vec3(-0.68, 0.48, 0.55));
    float diff = max(0.0, dot(normal, lightDir));
    float rim = pow(1.0 - max(0.0, normal.z), 2.6);
    float bands = 0.75 + 0.25 * sin(normal.y * 16.0 + n1 * 4.0);
    vec3 surface = mix(vec3(0.12, 0.14, 0.30), vec3(0.75, 0.62, 0.98), diff * bands);
    surface += vec3(0.45, 0.85, 1.0) * rim * 0.65;
    col = surface;
  }

  // Front half of ring (in front of planet)
  if (inRing && rp.y <= 0.0) {
    col = mix(col, mix(nebCyan, vec3(1.0, 0.92, 0.8), 0.5), ringBand * 0.9);
  }

  // Cursor cosmic wake
  if (uMousePresence > 0.02) {
    vec2 mp = (uMouse - 0.5) * vec2(aspect, 1.0);
    float md = length(p - mp);
    col += vec3(0.55, 0.85, 1.0) * exp(-md * 9.0) * uMousePresence * 0.45;
  }

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

interface Star {
  x: number;
  y: number;
  depth: number;
  phase: number;
  glyph: string;
}

const STAR_GLYPHS = ["·", "∙", "*", "✦", "✧", "⋆"];

export class CosmicNebulaScene implements SceneInstance {
  private glCanvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null;
  private program: LinkedProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private clicksData = new Float32Array(MAX_CLICKS * 3);
  private stars: Star[] = [];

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
      this.program = linkProgram(this.gl, FULLSCREEN_VERTEX, COSMIC_FRAGMENT);
      this.vao = this.gl.createVertexArray();
    }

    for (let i = 0; i < 95; i++) {
      const h1 = Math.sin(i * 43.17) * 43758.54;
      const h2 = Math.sin(i * 97.31) * 29183.11;
      const r1 = h1 - Math.floor(h1);
      const r2 = h2 - Math.floor(h2);
      this.stars.push({
        x: r1,
        y: r2,
        depth: 0.2 + (i % 5) * 0.2,
        phase: r1 * 12.0,
        glyph: STAR_GLYPHS[i % STAR_GLYPHS.length],
      });
    }
  }

  render(rc: SceneRenderContext, frame: AsciiFrame): void {
    const w = Math.max(160, Math.min(320, rc.cols * 2));
    const h = Math.max(90, Math.min(200, rc.rows * 2));
    if (this.glCanvas.width !== w || this.glCanvas.height !== h) {
      this.glCanvas.width = w;
      this.glCanvas.height = h;
    }

    let clickCount = 0;
    for (let i = rc.ripples.length - 1; i >= 0 && clickCount < MAX_CLICKS; i--) {
      const r = rc.ripples[i];
      this.clicksData.set([r.x, 1 - r.y, r.age], clickCount * 3);
      clickCount++;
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
      gl.uniform3fv(u.uClicks, this.clicksData);
      gl.uniform1i(u.uClickCount, clickCount);
      gl.uniform1f(u.uEffect, rc.settings.effectIntensity);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);

      rc.converter.convertSource(this.glCanvas, w, h, frame, rc.settings, [5, 6, 13]);
    }

    // Parallax twinkling starfield + shooting stars + cosmic kaomoji
    const { cols, rows } = frame;
    const t = rc.time;
    const fx = rc.settings.effectIntensity;
    const useSceneColor = rc.settings.palette === "scene";

    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      const sx = (st.x + t * 0.006 * st.depth) % 1;
      const c = Math.floor(sx * cols);
      const r = Math.floor(st.y * rows);
      if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
      const idx = r * cols + c;
      if (frame.glyphs[idx] === " " || frame.glyphs[idx] === "." || frame.glyphs[idx] === "·") {
        const twinkle = 0.5 + 0.5 * Math.sin(t * (2.0 + st.depth * 3) + st.phase);
        if (twinkle > 0.3) {
          frame.glyphs[idx] = twinkle > 0.85 ? st.glyph : "·";
          if (useSceneColor) {
            const b = Math.round(160 + 95 * twinkle);
            frame.r[idx] = b;
            frame.g[idx] = Math.round(b * 0.96);
            frame.b[idx] = 255;
          }
          frame.heat[idx] = Math.round(twinkle * 160);
        }
      }
    }

    // Periodic shooting star streak
    if (fx > 0.3 && !rc.settings.reducedMotion) {
      const cycle = t * 0.25;
      const frac = cycle - Math.floor(cycle);
      if (frac < 0.22) {
        const p = frac / 0.22;
        const sc = Math.floor((0.15 + p * 0.65) * cols);
        const sr = Math.floor((0.12 + p * 0.28) * rows);
        frame.stampText(
          sc,
          sr,
          "──✦",
          useSceneColor ? [255, 240, 185] : [255, 255, 255],
          220,
          1
        );
      }
    }

    // Orbiting space kaomoji
    if (rc.settings.charset === "kaomoji" || rc.settings.charset === "mixed" || fx > 0.35) {
      const kao = SCENE_KAOMOJIS.cosmic[Math.floor(t * 0.12) % SCENE_KAOMOJIS.cosmic.length];
      const kc = Math.floor((0.14 + Math.sin(t * 0.3) * 0.04) * cols);
      const kr = Math.floor((0.24 + Math.cos(t * 0.4) * 0.05) * rows);
      frame.stampText(kc, kr, kao, useSceneColor ? [224, 242, 254] : [240, 245, 255], 190, 0.9);
    }
  }

  dispose(): void {
    if (this.gl) {
      if (this.program) this.gl.deleteProgram(this.program.program);
      if (this.vao) this.gl.deleteVertexArray(this.vao);
    }
  }
}
