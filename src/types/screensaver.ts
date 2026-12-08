export type SceneId =
  | "portrait-reconstruction-1"
  | "portrait-reconstruction-2"
  | "dark-fantasy"
  | "dark-mage"
  | "ascii-flower"
  | "flower-tulips"
  | "flower-poppies"
  | "flower-vase"
  | "cosmic-nebula"
  | "cyberpunk-city"
  | "japanese-temple"
  | "digital-landscape"
  | "abstract-waves"
  | "faulty-terminal"
  | "custom-image";

export type SceneCategory =
  | "art"
  | "fantasy"
  | "flowers"
  | "space"
  | "places"
  | "graphics";

export type CharsetMode = "classic" | "unicode" | "kana" | "kaomoji" | "mixed";

export type DitherMode = "bayer8" | "bayer4" | "floyd-steinberg" | "halftone" | "none";

export type RenderStyle = "glyph-tint" | "duotone" | "cell-fill";

export type PaletteId =
  | "scene"
  | "phosphor"
  | "amber"
  | "cyber"
  | "sakura"
  | "vapor"
  | "mono";

export type WidgetPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "center"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export type WidgetSize = "sm" | "md" | "lg";

export type ClockStyle = "box" | "big" | "minimal" | "zen";
export type TimerStyle = "box" | "minimal" | "bar";
export type StopwatchStyle = "box" | "minimal" | "bar";

export type ClockFormat = "24h" | "12h";
export type DateFormat = "iso" | "short" | "jp";

export interface BaseWidgetConfig {
  enabled: boolean;
  position: WidgetPosition;
  size: WidgetSize;
  opacity: number;
}

export interface ClockWidgetConfig extends BaseWidgetConfig {
  style: ClockStyle;
  format: ClockFormat;
  dateFormat: DateFormat;
  showSeconds: boolean;
  showDate: boolean;
}

export interface TimerWidgetConfig extends BaseWidgetConfig {
  style: TimerStyle;
  soundEnabled: boolean;
}

export interface StopwatchWidgetConfig extends BaseWidgetConfig {
  style: StopwatchStyle;
  showMs: boolean;
}

export interface EngineSettings {
  density: number; // 0.35 (coarse) .. 1.6 (ultra-dense)
  fontSize: number; // 8 .. 24 px base
  brightness: number; // -0.4 .. 0.4
  contrast: number; // 0.5 .. 2.2
  saturation: number; // 0 .. 2.0
  speed: number; // 0 .. 2.5
  effectIntensity: number; // 0 .. 1.5
  ditherMode: DitherMode;
  charset: CharsetMode;
  palette: PaletteId;
  renderStyle: RenderStyle;
  targetFps: 15 | 24 | 30 | 60;
  reducedMotion: boolean;
  crtScanlines: number; // 0 .. 1
  glow: number; // 0 .. 1
  vignette: number; // 0 .. 1
  edgeDetection: boolean;
}

export interface ScreensaverSettings {
  activeScene: SceneId;
  paused: boolean;
  autoCycle: boolean;
  autoCycleSeconds: number;
  immersiveMode: boolean;
  showHint: boolean;
  engine: EngineSettings;
  widgets: {
    clock: ClockWidgetConfig;
    timer: TimerWidgetConfig;
    stopwatch: StopwatchWidgetConfig;
  };
}

export interface TimerRuntimeState {
  durationMs: number;
  remainingMs: number;
  running: boolean;
  endAt: number | null;
  completed: boolean;
}

export interface StopwatchLap {
  index: number;
  lapMs: number;
  totalMs: number;
}

export interface StopwatchRuntimeState {
  elapsedMs: number;
  running: boolean;
  startedAt: number | null;
  laps: StopwatchLap[];
}
