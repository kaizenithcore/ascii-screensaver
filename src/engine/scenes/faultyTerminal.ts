import { AsciiFrame } from "@/engine/asciiFrame";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";
import { FULLSCREEN_VERTEX, linkProgram, type LinkedProgram } from "@/engine/webglHelpers";

const MAX_CLICKS = 4;

/**
 * Adapted from FaultyTerminal's fBm pattern + CRT distortion/click tear shader
 * combined with LetterGlitch-style horizontal walker streaks and kaomoji ghosts.
 */
const TERMINAL_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uMouse;
uniform float uMousePresence;
uniform vec4 uClicks[${MAX_CLICKS}];
uniform int uClickCount;
uniform float uEffect;
out vec4 outColor;

float hashCell(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p, float t) {
  return sin(p.x * 10.0) * sin(p.y * (3.0 + sin(t * 0.0909))) + 0.2;
}

mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float fbm(vec2 p, float t) {
  p *= 1.1;
  float f = 0.0;
  float amp = 0.5;
  f += amp * noise(p, t);
  p = rot(t * 0.02) * p * 2.0;
  amp *= 0.4545;
  f += amp * noise(p, t);
  p = rot(t * 0.02) * p * 2.0;
  amp *= 0.4545;
  f += amp * noise(p, t);
  return f;
}

float pattern(vec2 p, float t) {
  vec2 q = vec2(fbm(p + 1.0, t), fbm(rot(0.1 * t) * p + 1.0, t));
  vec2 r = vec2(fbm(rot(0.1) * q, t), fbm(q, t));
  return fbm(p + r, t);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  // Subtle CRT barrel curvature
  vec2 c = uv * 2.0 - 1.0;
  c *= 1.0 + 0.08 * dot(c, c);
  uv = c * 0.5 + 0.5;

  // Click tear interference
  float tear = 0.0;
  float split = 0.0;
  for (int i = 0; i < ${MAX_CLICKS}; i++) {
    if (i >= uClickCount) break;
    vec4 cl = uClicks[i];
    float life = clamp(cl.z / 0.85, 0.0, 1.0);
    float env = (1.0 - life) * (1.0 - life);
    float tick = floor(cl.z * 28.0);
    float row = floor(uv.y * 22.0);
    float torn = step(0.45, hashCell(vec2(row + tick * 7.0, cl.w)));
    float reach = exp(-abs(uv.y - cl.y) * 2.5);
    tear += (hashCell(vec2(row * 1.7 + tick, cl.w)) - 0.5) * 0.2 * torn * env * reach;
    split = max(split, env * reach);
  }

  vec2 p = vec2(uv.x + tear, uv.y) * vec2(uResolution.x / uResolution.y, 1.0) * 1.3;
  float t = uTime * 0.45;
  float intensity = pattern(p * 0.32, t) * 1.1 + 0.15;

  // Rolling scanline & glitch bar
  float yBar = uv.y - mod(uTime * 0.2, 1.0);
  float bar = 1.0 / (1.0 + 70.0 * yBar * yBar);
  intensity += bar * 0.25 * uEffect;

  // Mouse phosphor boost
  if (uMousePresence > 0.01) {
    float md = distance(uv, uMouse);
    intensity += exp(-md * 7.0) * 0.75 * uMousePresence;
  }

  intensity = clamp(intensity + split * 0.45, 0.0, 1.0);
  vec3 phosphor = vec3(0.655, 0.937, 0.620); // #A7EF9E
  vec3 emerald = vec3(0.20, 0.82, 0.58);
  vec3 col = mix(vec3(0.015, 0.035, 0.025), emerald, smoothstep(0.15, 0.65, intensity));
  col = mix(col, phosphor, smoothstep(0.55, 0.98, intensity));
  outColor = vec4(col, 1.0);
}`;

interface GlitchWalker {
  row: number;
  col: number;
  dir: 1 | -1;
  life: number;
  maxLife: number;
  text: string;
  isKao: boolean;
}

const GLITCH_TOKENS = ["ERR::0x4F", "SYNC_LOST", "MEM//DUMP", "デコード中", "信号異常", ">>>", "010110", "##!!"];

export class FaultyTerminalScene implements SceneInstance {
  private glCanvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null;
  private program: LinkedProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private clicksData = new Float32Array(MAX_CLICKS * 4);
  private walkers: GlitchWalker[] = [];
  private spawnTimer = 0;

  constructor() {
    this.glCanvas = document.createElement("canvas");
    this.glCanvas.width = 220;
    this.glCanvas.height = 124;
    this.gl = this.glCanvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
    });
    if (this.gl) {
      this.program = linkProgram(this.gl, FULLSCREEN_VERTEX, TERMINAL_FRAGMENT);
      this.vao = this.gl.createVertexArray();
    }
  }

  render(rc: SceneRenderContext, frame: AsciiFrame): void {
    const w = Math.max(150, Math.min(300, rc.cols * 2));
    const h = Math.max(84, Math.min(180, rc.rows * 2));
    if (this.glCanvas.width !== w || this.glCanvas.height !== h) {
      this.glCanvas.width = w;
      this.glCanvas.height = h;
    }

    let clickCount = 0;
    for (let i = rc.ripples.length - 1; i >= 0 && clickCount < MAX_CLICKS; i--) {
      const r = rc.ripples[i];
      this.clicksData.set([r.x, 1 - r.y, r.age, (i + 1) * 7.3], clickCount * 4);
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
      gl.uniform4fv(u.uClicks, this.clicksData);
      gl.uniform1i(u.uClickCount, clickCount);
      gl.uniform1f(u.uEffect, rc.settings.effectIntensity);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);

      rc.converter.convertSource(this.glCanvas, w, h, frame, rc.settings, [4, 10, 6]);
    }

    // LetterGlitch-style horizontal walker streaks + ghostly kaomojis
    const { cols, rows } = frame;
    const fx = rc.settings.effectIntensity;
    const useSceneColor = rc.settings.palette === "scene";

    if (!rc.settings.reducedMotion && fx > 0.15) {
      this.spawnTimer -= rc.dt * (0.6 + fx * 1.4);
      if (this.spawnTimer <= 0 && this.walkers.length < 18) {
        this.spawnTimer = 0.25 + Math.random() * 0.55;
        const isKao = Math.random() < 0.28;
        const text = isKao
          ? SCENE_KAOMOJIS.terminal[Math.floor(Math.random() * SCENE_KAOMOJIS.terminal.length)]
          : GLITCH_TOKENS[Math.floor(Math.random() * GLITCH_TOKENS.length)];
        this.walkers.push({
          row: Math.floor(Math.random() * rows),
          col: Math.floor(Math.random() * Math.max(1, cols - text.length)),
          dir: Math.random() < 0.5 ? 1 : -1,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.9,
          text,
          isKao,
        });
      }

      for (let i = this.walkers.length - 1; i >= 0; i--) {
        const wk = this.walkers[i];
        wk.life += rc.dt;
        if (!wk.isKao) {
          wk.col += wk.dir * rc.dt * 24;
        }
        if (wk.life >= wk.maxLife) {
          this.walkers.splice(i, 1);
          continue;
        }
        const env = Math.sin((wk.life / wk.maxLife) * Math.PI);
        const rgb: [number, number, number] = wk.isKao
          ? useSceneColor
            ? [255, 215, 130]
            : [255, 240, 200]
          : useSceneColor
            ? [167, 239, 158]
            : [215, 255, 230];
        frame.stampText(Math.round(wk.col), wk.row, wk.text, rgb, Math.round(210 * env), env);
      }
    }
  }

  dispose(): void {
    if (this.gl) {
      if (this.program) this.gl.deleteProgram(this.program.program);
      if (this.vao) this.gl.deleteVertexArray(this.vao);
    }
  }
}
