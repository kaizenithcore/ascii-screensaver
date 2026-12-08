import { SCENE_MAP } from "@/engine/scenes/registry";
import type {
  ScreensaverSettings,
  StopwatchRuntimeState,
  TimerRuntimeState,
} from "@/types/screensaver";

const SETTINGS_KEY = "ascii_atmosphere_settings_v2";
const TIMER_KEY = "ascii_atmosphere_timer_v1";
const STOPWATCH_KEY = "ascii_atmosphere_stopwatch_v1";

export const DEFAULT_SETTINGS: ScreensaverSettings = {
  activeScene: "portrait-reconstruction-1",
  paused: false,
  autoCycle: false,
  autoCycleSeconds: 90,
  immersiveMode: false,
  showHint: true,
  engine: {
    density: 1.05,
    fontSize: 11,
    brightness: 0.02,
    contrast: 1.18,
    saturation: 1.1,
    speed: 1.0,
    effectIntensity: 1.0,
    ditherMode: "bayer8",
    charset: "classic",
    palette: "scene",
    renderStyle: "glyph-tint",
    targetFps: 30,
    reducedMotion: false,
    crtScanlines: 0.25,
    glow: 0.45,
    vignette: 0.35,
    edgeDetection: false,
  },
  widgets: {
    clock: {
      enabled: true,
      position: "bottom-left",
      size: "md",
      opacity: 0.92,
      style: "box",
      format: "24h",
      dateFormat: "short",
      showSeconds: true,
      showDate: true,
    },
    timer: {
      enabled: false,
      position: "bottom-right",
      size: "md",
      opacity: 0.92,
      style: "box",
      soundEnabled: true,
    },
    stopwatch: {
      enabled: false,
      position: "top-left",
      size: "md",
      opacity: 0.92,
      style: "box",
      showMs: true,
    },
  },
};

export const DEFAULT_TIMER_STATE: TimerRuntimeState = {
  durationMs: 25 * 60 * 1000,
  remainingMs: 25 * 60 * 1000,
  running: false,
  endAt: null,
  completed: false,
};

export const DEFAULT_STOPWATCH_STATE: StopwatchRuntimeState = {
  elapsedMs: 0,
  running: false,
  startedAt: null,
  laps: [],
};

function mergeSettings(raw: Partial<ScreensaverSettings>): ScreensaverSettings {
  const safeScene =
    raw.activeScene && raw.activeScene in SCENE_MAP
      ? raw.activeScene
      : DEFAULT_SETTINGS.activeScene;
  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    activeScene: safeScene,
    engine: {
      ...DEFAULT_SETTINGS.engine,
      ...(raw.engine ?? {}),
    },
    widgets: {
      clock: {
        ...DEFAULT_SETTINGS.widgets.clock,
        ...(raw.widgets?.clock ?? {}),
      },
      timer: {
        ...DEFAULT_SETTINGS.widgets.timer,
        ...(raw.widgets?.timer ?? {}),
      },
      stopwatch: {
        ...DEFAULT_SETTINGS.widgets.stopwatch,
        ...(raw.widgets?.stopwatch ?? {}),
      },
    },
  };
}

export function loadSettings(): ScreensaverSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return mergeSettings(JSON.parse(raw) as Partial<ScreensaverSettings>);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: ScreensaverSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadTimerState(): TimerRuntimeState {
  if (typeof window === "undefined") return DEFAULT_TIMER_STATE;
  try {
    const raw = window.localStorage.getItem(TIMER_KEY);
    if (!raw) return DEFAULT_TIMER_STATE;
    const parsed = JSON.parse(raw) as Partial<TimerRuntimeState>;
    const merged: TimerRuntimeState = { ...DEFAULT_TIMER_STATE, ...parsed };
    if (merged.running && merged.endAt !== null) {
      const rem = merged.endAt - Date.now();
      if (rem <= 0) {
        return { ...merged, remainingMs: 0, running: false, endAt: null, completed: true };
      }
      return { ...merged, remainingMs: rem };
    }
    return merged;
  } catch {
    return DEFAULT_TIMER_STATE;
  }
}

export function saveTimerState(state: TimerRuntimeState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TIMER_KEY, JSON.stringify(state));
  } catch {
    // Ignore
  }
}

export function loadStopwatchState(): StopwatchRuntimeState {
  if (typeof window === "undefined") return DEFAULT_STOPWATCH_STATE;
  try {
    const raw = window.localStorage.getItem(STOPWATCH_KEY);
    if (!raw) return DEFAULT_STOPWATCH_STATE;
    const parsed = JSON.parse(raw) as Partial<StopwatchRuntimeState>;
    return {
      ...DEFAULT_STOPWATCH_STATE,
      ...parsed,
      laps: Array.isArray(parsed.laps) ? parsed.laps : [],
    };
  } catch {
    return DEFAULT_STOPWATCH_STATE;
  }
}

export function saveStopwatchState(state: StopwatchRuntimeState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STOPWATCH_KEY, JSON.stringify(state));
  } catch {
    // Ignore
  }
}
