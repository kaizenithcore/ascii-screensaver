"use client";

import { useEffect, useRef } from "react";
import { AsciiDisplayRenderer } from "@/engine/asciiAtlasRenderer";
import { AsciiFrame } from "@/engine/asciiFrame";
import { PixelToAsciiConverter } from "@/engine/pixelToAscii";
import { SCENE_MAP, SCENES } from "@/engine/scenes/registry";
import type { SceneInstance, SceneRipple } from "@/engine/scenes/types";
import type { SceneId, ScreensaverSettings } from "@/types/screensaver";

interface AsciiStageProps {
  settings: ScreensaverSettings;
  customImage: HTMLImageElement | null;
  onDropImage: (file: File) => void;
}

const TRANSITION_SECONDS = 0.55;

export function AsciiStage({ settings, customImage, onDropImage }: AsciiStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settingsRef = useRef(settings);
  const customImageRef = useRef(customImage);
  const onDropImageRef = useRef(onDropImage);
  const wakeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const display = new AsciiDisplayRenderer(canvas);
    const converter = new PixelToAsciiConverter();
    const currFrame = new AsciiFrame();
    const prevFrame = new AsciiFrame();
    const mixFrame = new AsciiFrame();

    const prefersReduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    let currentSceneId: SceneId = settingsRef.current.activeScene;
    let sceneInstance: SceneInstance = (SCENE_MAP[currentSceneId] ?? SCENES[0]).create();
    let transitionProgress = 1; // 1 = settled, < 1 = crossfading from prevFrame

    const pointer = { x: 0.5, y: 0.5, inside: false, presence: 0 };
    const ripples: SceneRipple[] = [];

    let cssWidth = Math.max(64, container.clientWidth);
    let cssHeight = Math.max(64, container.clientHeight);
    let simTime = 0;
    let lastNow = 0;
    let lastDrawNow = 0;
    let raf = 0;
    let forceRender = true;

    const blendFrames = (a: AsciiFrame, b: AsciiFrame, t: number, out: AsciiFrame) => {
      const cols = b.cols;
      const rows = b.rows;
      out.resize(cols, rows);
      out.bg = [
        Math.round(a.bg[0] + (b.bg[0] - a.bg[0]) * t),
        Math.round(a.bg[1] + (b.bg[1] - a.bg[1]) * t),
        Math.round(a.bg[2] + (b.bg[2] - a.bg[2]) * t),
      ];
      const count = cols * rows;
      const canBlendCells = a.cols === cols && a.rows === rows;
      for (let i = 0; i < count; i++) {
        if (!canBlendCells) {
          out.glyphs[i] = b.glyphs[i];
          out.r[i] = Math.round(b.r[i] * t);
          out.g[i] = Math.round(b.g[i] * t);
          out.b[i] = Math.round(b.b[i] * t);
          out.cellAlpha[i] = Math.round(b.cellAlpha[i] * t);
          out.heat[i] = Math.round(b.heat[i] * t);
          continue;
        }
        // Spatial deterministic dissolve threshold for crisp ASCII crossfade
        const x = i % cols;
        const y = Math.floor(i / cols);
        const h = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        out.glyphs[i] = t > h ? b.glyphs[i] : a.glyphs[i];
        out.r[i] = Math.round(a.r[i] + (b.r[i] - a.r[i]) * t);
        out.g[i] = Math.round(a.g[i] + (b.g[i] - a.g[i]) * t);
        out.b[i] = Math.round(a.b[i] + (b.b[i] - a.b[i]) * t);
        out.cellAlpha[i] = Math.round(a.cellAlpha[i] + (b.cellAlpha[i] - a.cellAlpha[i]) * t);
        out.heat[i] = Math.round(a.heat[i] + (b.heat[i] - a.heat[i]) * t);
      }
    };

    const renderStep = (now: number) => {
      raf = 0;
      if (document.hidden) return;

      const s = settingsRef.current;
      const effectiveReduced = s.engine.reducedMotion || prefersReduced;
      const isPaused = s.paused;

      // Throttle frame rate for sustained low CPU/GPU usage
      const minInterval = 1000 / Math.max(10, s.engine.targetFps);
      if (!forceRender && lastDrawNow > 0 && now - lastDrawNow < minInterval * 0.92) {
        raf = window.requestAnimationFrame(renderStep);
        return;
      }

      const dt = lastNow ? Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000)) : 1 / 30;
      lastNow = now;
      lastDrawNow = now;
      forceRender = false;

      // Handle scene switching with smooth dissolve
      if (s.activeScene !== currentSceneId) {
        prevFrame.resize(currFrame.cols, currFrame.rows);
        prevFrame.glyphs = [...currFrame.glyphs];
        prevFrame.r.set(currFrame.r);
        prevFrame.g.set(currFrame.g);
        prevFrame.b.set(currFrame.b);
        prevFrame.cellAlpha.set(currFrame.cellAlpha);
        prevFrame.heat.set(currFrame.heat);
        prevFrame.bg = [...currFrame.bg];

        sceneInstance.dispose();
        currentSceneId = s.activeScene;
        sceneInstance = (SCENE_MAP[currentSceneId] ?? SCENES[0]).create();
        transitionProgress = 0;
      }

      if (!isPaused && !effectiveReduced) {
        simTime += dt * s.engine.speed;
      }

      if (transitionProgress < 1) {
        transitionProgress = Math.min(1, transitionProgress + dt / TRANSITION_SECONDS);
      }

      // Smooth pointer presence & ripples
      const targetPresence = pointer.inside ? 1 : 0;
      pointer.presence += (targetPresence - pointer.presence) * (1 - Math.exp(-dt / 0.22));
      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].age += dt;
        if (ripples[i].age > 1.7) ripples.splice(i, 1);
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { cols, rows } = display.syncMetrics(
        cssWidth,
        cssHeight,
        dpr,
        s.engine.fontSize,
        s.engine.density
      );
      currFrame.resize(cols, rows);

      sceneInstance.render(
        {
          cols,
          rows,
          time: simTime,
          dt,
          pointer,
          ripples,
          settings: {
            ...s.engine,
            reducedMotion: effectiveReduced,
          },
          converter,
          customImage: customImageRef.current,
        },
        currFrame
      );

      let frameToDraw = currFrame;
      if (transitionProgress < 1 && prevFrame.cols > 0) {
        const eased = transitionProgress * transitionProgress * (3 - 2 * transitionProgress);
        blendFrames(prevFrame, currFrame, eased, mixFrame);
        frameToDraw = mixFrame;
      }

      display.render(frameToDraw, {
        fontSize: s.engine.fontSize,
        density: s.engine.density,
        scanlines: s.engine.crtScanlines,
        glow: s.engine.glow,
        vignette: s.engine.vignette,
        opacity: 1,
        time: simTime,
      });

      const keepLooping =
        (!isPaused && !effectiveReduced && s.engine.speed > 0) ||
        transitionProgress < 1 ||
        ripples.length > 0 ||
        pointer.presence > 0.01;

      if (keepLooping) {
        raf = window.requestAnimationFrame(renderStep);
      } else {
        lastNow = 0;
      }
    };

    const wake = (immediate = false) => {
      if (immediate) forceRender = true;
      if (!raf && !document.hidden) {
        raf = window.requestAnimationFrame(renderStep);
      }
    };
    wakeRef.current = () => wake(true);

    const onResize = () => {
      cssWidth = Math.max(64, container.clientWidth);
      cssHeight = Math.max(64, container.clientHeight);
      wake(true);
    };

    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const x = (e.clientX - rect.left) / Math.max(1, rect.width);
      const y = (e.clientY - rect.top) / Math.max(1, rect.height);
      pointer.x = Math.min(1, Math.max(0, x));
      pointer.y = Math.min(1, Math.max(0, y));
      pointer.inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
      wake(false);
    };

    const onPointerDown = (e: PointerEvent) => {
      // Only spawn scene ripples when clicking background stage itself (not HUD/widgets)
      if (e.target !== canvas) return;
      const rect = container.getBoundingClientRect();
      const x = (e.clientX - rect.left) / Math.max(1, rect.width);
      const y = (e.clientY - rect.top) / Math.max(1, rect.height);
      ripples.push({ x, y, age: 0 });
      if (ripples.length > 6) ripples.shift();
      wake(true);
    };

    const onPointerLeave = () => {
      pointer.inside = false;
    };

    const onVisibility = () => {
      if (!document.hidden) {
        lastNow = 0;
        wake(true);
      }
    };

    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };

    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0];
      if (file && file.type.startsWith("image/")) {
        onDropImageRef.current(file);
        wake(true);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);

    wake(true);

    return () => {
      window.cancelAnimationFrame(raf);
      wakeRef.current = null;
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
      sceneInstance.dispose();
      display.dispose();
    };
  }, []);

  // Sync refs and wake engine whenever settings, image, or handler change
  useEffect(() => {
    settingsRef.current = settings;
    customImageRef.current = customImage;
    onDropImageRef.current = onDropImage;
    wakeRef.current?.();
  }, [settings, customImage, onDropImage]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 h-dvh w-screen overflow-hidden bg-[#05060a]"
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-crosshair"
        aria-label="Generative ASCII Screensaver Canvas"
      />
    </div>
  );
}
