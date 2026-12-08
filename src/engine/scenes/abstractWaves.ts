import { AsciiFrame } from "@/engine/asciiFrame";
import { SCENE_KAOMOJIS } from "@/engine/charsets";
import type { SceneInstance, SceneRenderContext } from "@/engine/scenes/types";
import { FULLSCREEN_VERTEX, linkProgram, type LinkedProgram } from "@/engine/webglHelpers";

const MAX_RIPPLES = 4;

/**
 * Abstract Geometry & Shape Waves shader:
 * Combines 3D signed-distance harmonic torus/ribbons with flowing shape-wave interference
 * and specular rim lighting, converted into real-time dithered ASCII.
 */
const ABSTRACT_FRAGMENT = `#version 300 es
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

float sdTorus(vec3 p, vec2 t) {
  vec2 q = vec2(length(p.xz) - t.x, p.y);
  return length(q) - t.y;
}

float mapScene(vec3 p, float t) {
  p.xz *= rot(t * 0.35);
  p.xy *= rot(t * 0.22);
  // Subtle harmonic twist
  p.xz *= rot(p.y * (1.2 + 0.5 * sin(t * 0.4)));
  float d1 = sdTorus(p, vec2(0.72, 0.22));
  float d2 = sdTorus(p.yzx, vec2(0.46, 0.12));
  float wave = sin(p.x * 5.0 + t * 1.4) * sin(p.y * 5.0 - t) * 0.045 * uEffect;
  return min(d1, d2) + wave;
}

vec3 calcNormal(vec3 p, float t) {
  vec2 e = vec2(0.002, 0.0);
  return normalize(vec3(
    mapScene(p + e.xyy, t) - mapScene(p - e.xyy, t),
    mapScene(p + e.yxy, t) - mapScene(p - e.yxy, t),
    mapScene(p + e.yyx, t) - mapScene(p - e.yyx, t)
  ));
}

void main() {
  vec2 uv = (gl_FragCoord.xy / uResolution) - 0.5;
  uv.x *= uResolution.x / uResolution.y;

  // Background harmonic shape waves
  float waveField = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float freq = 3.2 + fi * 1.8;
    float w = sin(uv.x * freq + uTime * (0.5 + fi * 0.18) + sin(uv.y * 2.5 - uTime * 0.3));
    float band = exp(-abs(uv.y * 2.4 - w * 0.32 - (fi - 1.5) * 0.24) * 14.0);
    waveField += band * (0.45 - fi * 0.06);
  }

  // Click wave ripples
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    if (i >= uRippleCount) break;
    vec4 r = uRipples[i];
    vec2 rp = (r.xy - 0.5) * vec2(uResolution.x / uResolution.y, 1.0);
    float dist = length(uv - rp);
    float ring = exp(-pow((dist - r.z * 0.65) / 0.05, 2.0)) * exp(-r.z * 1.2);
    waveField += ring * 0.8;
  }

  vec3 col = vec3(0.04, 0.05, 0.07);
  col += vec3(0.18, 0.68, 0.56) * waveField * 0.7;

  // Raymarch 3D twisted double-torus
  vec3 ro = vec3((uMouse - 0.5) * uMousePresence * -0.5, 2.25);
  vec3 rd = normalize(vec3(uv, -1.55));
  float dist = 0.0;
  bool hit = false;
  for (int i = 0; i < 36; i++) {
    vec3 p = ro + rd * dist;
    float d = mapScene(p, uTime);
    if (d < 0.004) {
      hit = true;
      break;
    }
    if (dist > 5.0) break;
    dist += d;
  }

  if (hit) {
    vec3 p = ro + rd * dist;
    vec3 n = calcNormal(p, uTime);
    vec3 light1 = normalize(vec3(0.7, 0.8, 0.6));
    vec3 light2 = normalize(vec3(-0.8, -0.3, 0.4));
    float diff1 = max(0.0, dot(n, light1));
    float diff2 = max(0.0, dot(n, light2));
    float spec = pow(max(0.0, dot(reflect(-light1, n), -rd)), 18.0);
    float fresnel = pow(1.0 - max(0.0, dot(n, -rd)), 2.5);

    vec3 mint = vec3(0.38, 0.86, 0.64);
    vec3 teal = vec3(0.18, 0.72, 0.78);
    vec3 ice = vec3(0.92, 0.96, 1.0);

    col = mint * diff1 * 0.85 + teal * diff2 * 0.5 + ice * (spec * 0.8 + fresnel * 0.45);
  }

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export class AbstractWavesScene implements SceneInstance {
  private glCanvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null;
  private program: LinkedProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private rippleData = new Float32Array(MAX_RIPPLES * 4);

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
      this.program = linkProgram(this.gl, FULLSCREEN_VERTEX, ABSTRACT_FRAGMENT);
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

      rc.converter.convertSource(this.glCanvas, w, h, frame, rc.settings, [10, 12, 16]);
    }

    if (rc.settings.charset === "kaomoji" || rc.settings.charset === "mixed" || rc.settings.effectIntensity > 0.45) {
      const kao = SCENE_KAOMOJIS.abstract[Math.floor(rc.time * 0.14) % SCENE_KAOMOJIS.abstract.length];
      const kc = Math.floor(rc.cols * 0.5 - kao.length * 0.5);
      const kr = Math.floor(rc.rows * 0.5 + Math.sin(rc.time * 0.6) * rc.rows * 0.08);
      frame.stampText(
        kc,
        kr,
        kao,
        rc.settings.palette === "scene" ? [226, 252, 240] : [245, 250, 255],
        195,
        0.92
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
