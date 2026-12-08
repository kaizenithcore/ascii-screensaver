"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AsciiStage } from "@/components/AsciiStage";
import { ControlPanel } from "@/components/ControlPanel";
import { WidgetLayer } from "@/components/widgets/WidgetLayer";
import { PALETTES } from "@/engine/charsets";
import { SCENE_MAP, SCENES } from "@/engine/scenes/registry";
import { usePersistentStopwatch } from "@/hooks/usePersistentStopwatch";
import { usePersistentTimer } from "@/hooks/usePersistentTimer";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "@/lib/storage";
import type { EngineSettings, SceneId, ScreensaverSettings } from "@/types/screensaver";

const emptySubscribe = () => () => {};

export function ScreensaverApp() {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!mounted) {
    return <main className="h-dvh w-screen overflow-hidden bg-[#05060a]" />;
  }

  return <ScreensaverWorkspace />;
}

function ScreensaverWorkspace() {
  const [settings, setSettings] = useState<ScreensaverSettings>(() => loadSettings());
  const [panelOpen, setPanelOpen] = useState(false);
  const [hintVisible, setHintVisible] = useState(() => settings.showHint);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [customImage, setCustomImage] = useState<HTMLImageElement | null>(null);
  const [customImageName, setCustomImageName] = useState<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const timerControls = usePersistentTimer(settings.widgets.timer.soundEnabled);
  const stopwatchControls = usePersistentStopwatch();

  // Save settings on change
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Auto-fade initial hint after 8.5 seconds of ambient idle
  useEffect(() => {
    if (!hintVisible) return;
    const id = window.setTimeout(() => {
      setHintVisible(false);
    }, 8500);
    return () => window.clearTimeout(id);
  }, [hintVisible]);

  // Track fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Auto-cycle scenes
  useEffect(() => {
    if (!settings.autoCycle || settings.paused) return;
    const ms = Math.max(10, settings.autoCycleSeconds) * 1000;
    const id = window.setInterval(() => {
      setSettings((prev) => {
        const idx = SCENES.findIndex((s) => s.id === prev.activeScene);
        const next = SCENES[(idx + 1) % SCENES.length];
        return { ...prev, activeScene: next.id };
      });
    }, ms);
    return () => window.clearInterval(id);
  }, [settings.autoCycle, settings.autoCycleSeconds, settings.paused]);

  const selectScene = useCallback((id: SceneId) => {
    setSettings((prev) => ({ ...prev, activeScene: id }));
  }, []);

  const nextScene = useCallback(() => {
    setSettings((prev) => {
      const idx = SCENES.findIndex((s) => s.id === prev.activeScene);
      return { ...prev, activeScene: SCENES[(idx + 1) % SCENES.length].id };
    });
  }, []);

  const prevScene = useCallback(() => {
    setSettings((prev) => {
      const idx = SCENES.findIndex((s) => s.id === prev.activeScene);
      return {
        ...prev,
        activeScene: SCENES[(idx - 1 + SCENES.length) % SCENES.length].id,
      };
    });
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const handleLoadImageFile = useCallback((file: File) => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    const img = new Image();
    img.onload = () => {
      setCustomImage(img);
      setCustomImageName(file.name);
      setSettings((prev) => ({ ...prev, activeScene: "custom-image" }));
    };
    img.src = url;
  }, []);

  const clearCustomImage = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setCustomImage(null);
    setCustomImageName(null);
  }, []);

  const updateEngine = useCallback((patch: Partial<EngineSettings>) => {
    setSettings((prev) => ({
      ...prev,
      engine: { ...prev.engine, ...patch },
    }));
  }, []);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA")
      ) {
        return;
      }

      if (e.key === "h" || e.key === "H" || e.key === "Tab") {
        e.preventDefault();
        setPanelOpen((o) => !o);
        setHintVisible(false);
      } else if (e.key === "Escape") {
        setPanelOpen(false);
      } else if (e.key === "ArrowRight" || e.key === "]") {
        nextScene();
      } else if (e.key === "ArrowLeft" || e.key === "[") {
        prevScene();
      } else if (e.key === " ") {
        e.preventDefault();
        setSettings((prev) => ({ ...prev, paused: !prev.paused }));
      } else if (e.key === "f" || e.key === "F") {
        toggleFullscreen();
      } else if (e.key === "i" || e.key === "I") {
        setSettings((prev) => ({ ...prev, immersiveMode: !prev.immersiveMode }));
        setPanelOpen(false);
        setHintVisible(false);
      } else if (e.key >= "1" && e.key <= "9") {
        const idx = Number(e.key) - 1;
        if (SCENES[idx]) selectScene(SCENES[idx].id);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [nextScene, prevScene, selectScene, toggleFullscreen]);

  const activeMeta = SCENE_MAP[settings.activeScene] ?? SCENES[0];
  const accentHex =
    settings.engine.palette === "scene"
      ? activeMeta.accentHex
      : PALETTES[settings.engine.palette].accentHex;

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#05060a] font-mono">
      {/* Real-time ASCII Canvas */}
      <AsciiStage
        settings={settings}
        customImage={customImage}
        onDropImage={handleLoadImageFile}
      />

      {/* Integrated ASCII Widgets */}
      <WidgetLayer
        settings={settings}
        accentHex={accentHex}
        timerControls={timerControls}
        stopwatchControls={stopwatchControls}
      />

      {/* Discrete corner trigger (hidden in immersive mode) */}
      {!settings.immersiveMode && !panelOpen && (
        <div className="pointer-events-auto fixed top-4 right-4 z-20 flex items-center gap-2 text-[11px] opacity-40 transition-opacity hover:opacity-100">
          <button
            type="button"
            onClick={prevScene}
            title="Escena anterior (←)"
            className="cursor-pointer border border-white/20 bg-[#05060a]/80 px-2 py-1 text-[#cbd5e1] hover:border-white/50"
          >
            ←
          </button>
          <button
            type="button"
            onClick={nextScene}
            title="Siguiente escena (→)"
            className="cursor-pointer border border-white/20 bg-[#05060a]/80 px-2 py-1 text-[#cbd5e1] hover:border-white/50"
          >
            →
          </button>
          <button
            type="button"
            onClick={() => {
              setPanelOpen(true);
              setHintVisible(false);
            }}
            className="cursor-pointer border border-white/25 bg-[#05060a]/80 px-2.5 py-1 tracking-wider hover:border-white/60"
            style={{ color: accentHex }}
          >
            [ ≡ {activeMeta.name} ]
          </button>
        </div>
      )}

      {/* Subtle auto-fading initial interaction hint */}
      {!settings.immersiveMode && hintVisible && !panelOpen && (
        <div className="pointer-events-auto fixed bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 border border-white/20 bg-[#05060a]/80 px-3.5 py-1.5 text-[11px] tracking-wider text-[#cbd5e1]">
          <span style={{ color: accentHex }}>(◕‿◕)</span>
          <span>[H] CONFIG · [←/→] SCENE · [SPACE] PAUSE · [F] FULLSCREEN</span>
          <button
            type="button"
            onClick={() => {
              setHintVisible(false);
              setSettings((s) => ({ ...s, showHint: false }));
            }}
            className="cursor-pointer text-[#94a3b8] hover:text-white"
            aria-label="Ocultar ayuda"
          >
            [×]
          </button>
        </div>
      )}

      {/* Floating ASCII Config Panel */}
      <ControlPanel
        open={panelOpen}
        settings={settings}
        accentHex={accentHex}
        isFullscreen={isFullscreen}
        customImageName={customImageName}
        onClose={() => setPanelOpen(false)}
        onSelectScene={selectScene}
        onNextScene={nextScene}
        onPrevScene={prevScene}
        onTogglePause={() => setSettings((s) => ({ ...s, paused: !s.paused }))}
        onToggleFullscreen={toggleFullscreen}
        onUpdateSettings={setSettings}
        onUpdateEngine={updateEngine}
        onUploadImage={handleLoadImageFile}
        onClearCustomImage={clearCustomImage}
        onResetAll={() => {
          setSettings(DEFAULT_SETTINGS);
          clearCustomImage();
        }}
      />
    </main>
  );
}
