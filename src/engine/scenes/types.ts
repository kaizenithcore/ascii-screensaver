import type { AsciiFrame } from "@/engine/asciiFrame";
import type { PixelToAsciiConverter } from "@/engine/pixelToAscii";
import type { EngineSettings, SceneCategory, SceneId } from "@/types/screensaver";

export interface SceneRipple {
  /** Normalized 0..1 coordinates */
  x: number;
  y: number;
  age: number;
}

export interface ScenePointer {
  /** Normalized 0..1 coordinates */
  x: number;
  y: number;
  inside: boolean;
  /** Smoothed presence 0..1 */
  presence: number;
}

export interface SceneRenderContext {
  cols: number;
  rows: number;
  time: number;
  dt: number;
  pointer: ScenePointer;
  ripples: SceneRipple[];
  settings: EngineSettings;
  converter: PixelToAsciiConverter;
  customImage: HTMLImageElement | null;
}

export interface SceneInstance {
  render(ctx: SceneRenderContext, frame: AsciiFrame): void;
  dispose(): void;
}

export interface SceneMeta {
  id: SceneId;
  name: string;
  tag: string;
  description: string;
  accentHex: string;
  category: SceneCategory;
  create: () => SceneInstance;
}
