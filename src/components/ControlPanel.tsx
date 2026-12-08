"use client";

import { useRef, useState } from "react";
import { PALETTES } from "@/engine/charsets";
import { SCENES } from "@/engine/scenes/registry";
import { formatAsciiProgressBar } from "@/lib/asciiDigits";
import type {
  CharsetMode,
  ClockFormat,
  ClockStyle,
  DateFormat,
  DitherMode,
  EngineSettings,
  PaletteId,
  RenderStyle,
  SceneId,
  ScreensaverSettings,
  StopwatchStyle,
  TimerStyle,
  WidgetPosition,
  WidgetSize,
} from "@/types/screensaver";

interface ControlPanelProps {
  open: boolean;
  settings: ScreensaverSettings;
  accentHex: string;
  isFullscreen: boolean;
  customImageName: string | null;
  onClose: () => void;
  onSelectScene: (id: SceneId) => void;
  onNextScene: () => void;
  onPrevScene: () => void;
  onTogglePause: () => void;
  onToggleFullscreen: () => void;
  onUpdateSettings: (updater: (prev: ScreensaverSettings) => ScreensaverSettings) => void;
  onUpdateEngine: (patch: Partial<EngineSettings>) => void;
  onUploadImage: (file: File) => void;
  onClearCustomImage: () => void;
  onResetAll: () => void;
}

type TabId = "scenes" | "engine" | "widgets" | "system";

const CHARSETS: { id: CharsetMode; label: string }[] = [
  { id: "classic", label: "ASCII" },
  { id: "unicode", label: "UNICODE" },
  { id: "kana", label: "KANA" },
  { id: "kaomoji", label: "KAOMOJI" },
  { id: "mixed", label: "MIXED" },
];

const DITHERS: { id: DitherMode; label: string }[] = [
  { id: "bayer8", label: "BAYER 8×8" },
  { id: "bayer4", label: "BAYER 4×4" },
  { id: "floyd-steinberg", label: "FLOYD-S" },
  { id: "halftone", label: "HALFTONE" },
  { id: "none", label: "DIRECT" },
];

const RENDER_STYLES: { id: RenderStyle; label: string }[] = [
  { id: "glyph-tint", label: "GLYPH INK" },
  { id: "duotone", label: "DUOTONE" },
  { id: "cell-fill", label: "CELL FILL" },
];

const POSITIONS: WidgetPosition[] = [
  "top-left",
  "top-center",
  "top-right",
  "center",
  "bottom-left",
  "bottom-center",
  "bottom-right",
];

const SIZES: WidgetSize[] = ["sm", "md", "lg"];

function AsciiSlider({
  label,
  value,
  min,
  max,
  step,
  format = (v: number) => v.toFixed(2),
  accentHex,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  accentHex: string;
  onChange: (val: number) => void;
}) {
  const norm = (value - min) / (max - min);
  const bar = formatAsciiProgressBar(norm, 14);
  return (
    <label className="block space-y-1 text-[11px]">
      <div className="flex items-center justify-between text-[#cbd5e1]">
        <span>{label}</span>
        <span style={{ color: accentHex }}>
          {bar} {format(value)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none bg-white/15 accent-current"
        style={{ color: accentHex }}
      />
    </label>
  );
}

function AsciiToggle({
  label,
  checked,
  accentHex,
  onToggle,
}: {
  label: string;
  checked: boolean;
  accentHex: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full cursor-pointer items-center justify-between border border-white/15 px-2.5 py-1.5 text-left text-[11px] text-[#cbd5e1] hover:border-white/40"
    >
      <span>{label}</span>
      <span style={{ color: checked ? accentHex : "#64748b" }}>
        {checked ? "[ ON ]" : "[ OFF ]"}
      </span>
    </button>
  );
}

export function ControlPanel({
  open,
  settings,
  accentHex,
  isFullscreen,
  customImageName,
  onClose,
  onSelectScene,
  onNextScene,
  onPrevScene,
  onTogglePause,
  onToggleFullscreen,
  onUpdateSettings,
  onUpdateEngine,
  onUploadImage,
  onClearCustomImage,
  onResetAll,
}: ControlPanelProps) {
  const [tab, setTab] = useState<TabId>("scenes");
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const { engine, widgets } = settings;

  return (
    <div
      className="pointer-events-auto fixed top-4 right-4 z-30 flex max-h-[88dvh] w-[min(430px,calc(100vw-2rem))] flex-col border border-white/25 bg-[#05060b]/90 font-mono text-xs text-[#e2e8f0] backdrop-blur-sm"
      role="dialog"
      aria-label="Panel de configuración ASCII"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/15 px-3.5 py-2">
        <div className="flex items-center gap-2 tracking-[0.16em]">
          <span style={{ color: accentHex }}>(◕‿◕)</span>
          <span>ASCII.SYS // CONFIG</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer border border-white/20 px-2 py-0.5 text-[11px] hover:border-white/50"
        >
          [ ESC ]
        </button>
      </div>

      {/* Transport quick bar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-white/15 px-3.5 py-2 text-[11px]">
        <button
          type="button"
          onClick={onPrevScene}
          className="cursor-pointer border border-white/15 px-2 py-0.5 hover:border-white/45"
        >
          [ ← PREV ]
        </button>
        <button
          type="button"
          onClick={onNextScene}
          className="cursor-pointer border border-white/15 px-2 py-0.5 hover:border-white/45"
          style={{ color: accentHex }}
        >
          [ NEXT → ]
        </button>
        <button
          type="button"
          onClick={onTogglePause}
          className="cursor-pointer border border-white/15 px-2 py-0.5 hover:border-white/45"
        >
          {settings.paused ? "[ ▶ RESUME ]" : "[ ❚❚ PAUSE ]"}
        </button>
        <button
          type="button"
          onClick={onToggleFullscreen}
          className="cursor-pointer border border-white/15 px-2 py-0.5 hover:border-white/45"
        >
          {isFullscreen ? "[ ↙ EXIT ]" : "[ ⛶ FULL ]"}
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 border-b border-white/15 text-[11px]">
        {(
          [
            ["scenes", "SCENES"],
            ["engine", "ENGINE"],
            ["widgets", "WIDGETS"],
            ["system", "SYSTEM"],
          ] as [TabId, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`cursor-pointer border-r border-white/10 py-2 text-center tracking-wider last:border-r-0 ${
              tab === id ? "bg-white/10 font-semibold" : "text-[#94a3b8] hover:text-white"
            }`}
            style={tab === id ? { color: accentHex } : undefined}
          >
            [{label}]
          </button>
        ))}
      </div>

      {/* Scrollable Tab Body */}
      <div className="flex-1 space-y-3.5 overflow-y-auto p-3.5 ascii-scroll">
        {tab === "scenes" && (
          <div className="space-y-2.5">
            {(["art", "fantasy", "flowers", "space", "places", "graphics"] as const).map((cat) => {
              const catScenes = SCENES.filter((sc) => sc.category === cat);
              if (catScenes.length === 0) return null;
              const CAT_LABELS: Record<string, string> = {
                art: "── ART",
                fantasy: "── FANTASY",
                flowers: "── FLOWERS",
                space: "── SPACE",
                places: "── PLACES",
                graphics: "── GRAPHICS",
              };
              return (
                <div key={cat} className="space-y-1.5">
                  <div className="pt-1 text-[10px] tracking-[0.2em] text-[#64748b]">
                    {CAT_LABELS[cat]}
                  </div>
                  {catScenes.map((sc) => {
                    const active = settings.activeScene === sc.id;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => onSelectScene(sc.id)}
                        className={`block w-full cursor-pointer border p-2.5 text-left transition-colors ${
                          active
                            ? "border-white/55 bg-white/10"
                            : "border-white/15 bg-black/30 hover:border-white/35"
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold tracking-wider" style={{ color: sc.accentHex }}>
                            {active ? "▶ " : "○ "}
                            {sc.name}
                          </span>
                          <span className="text-[10px] text-[#94a3b8]">{sc.tag}</span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#cbd5e1]/80">
                          {sc.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              );
            })}

            {/* Custom Image loader */}
            <div className="border border-dashed border-white/25 bg-black/35 p-2.5 text-[11px]">
              <div className="flex items-center justify-between text-[#cbd5e1]">
                <span>CUSTOM IMAGE SOURCE</span>
                <span style={{ color: accentHex }}>
                  {customImageName ? customImageName.slice(0, 18) : "PROCEDURAL"}
                </span>
              </div>
              <p className="mt-1 text-[10px] text-[#94a3b8]">
                Arrastra una imagen a la pantalla o selecciónala para convertirla en ASCII en tiempo real.
              </p>
              <div className="mt-2 flex gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadImage(f);
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="cursor-pointer border border-white/25 px-2.5 py-1 hover:border-white/55"
                  style={{ color: accentHex }}
                >
                  [ + LOAD IMAGE ]
                </button>
                {customImageName && (
                  <button
                    type="button"
                    onClick={onClearCustomImage}
                    className="cursor-pointer border border-white/15 px-2.5 py-1 text-[#94a3b8] hover:text-white"
                  >
                    [ CLEAR ]
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "engine" && (
          <div className="space-y-3.5">
            {/* Character Set */}
            <div>
              <div className="mb-1.5 text-[10px] tracking-[0.2em] text-[#94a3b8]">
                ├─ CHARACTER SET
              </div>
              <div className="grid grid-cols-5 gap-1">
                {CHARSETS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onUpdateEngine({ charset: c.id })}
                    className={`cursor-pointer border py-1 text-[10px] ${
                      engine.charset === c.id
                        ? "border-white/55 bg-white/12 font-semibold"
                        : "border-white/15 text-[#94a3b8] hover:text-white"
                    }`}
                    style={engine.charset === c.id ? { color: accentHex } : undefined}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Palette */}
            <div>
              <div className="mb-1.5 text-[10px] tracking-[0.2em] text-[#94a3b8]">
                ├─ COLOR PALETTE
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(PALETTES) as PaletteId[]).map((pid) => {
                  const p = PALETTES[pid];
                  const active = engine.palette === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => onUpdateEngine({ palette: pid })}
                      className={`flex cursor-pointer items-center justify-between border px-2 py-1 text-[10px] ${
                        active
                          ? "border-white/55 bg-white/12 text-white"
                          : "border-white/15 text-[#94a3b8] hover:text-white"
                      }`}
                    >
                      <span>{p.label}</span>
                      <span
                        className="inline-block h-2.5 w-2.5"
                        style={{ backgroundColor: p.accentHex }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dithering & Render Style */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <div className="mb-1 text-[10px] tracking-[0.16em] text-[#94a3b8]">
                  ├─ DITHERING
                </div>
                <div className="space-y-1">
                  {DITHERS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onUpdateEngine({ ditherMode: d.id })}
                      className={`block w-full cursor-pointer border px-2 py-1 text-left text-[10px] ${
                        engine.ditherMode === d.id
                          ? "border-white/55 bg-white/10"
                          : "border-white/15 text-[#94a3b8]"
                      }`}
                      style={engine.ditherMode === d.id ? { color: accentHex } : undefined}
                    >
                      {engine.ditherMode === d.id ? "► " : "  "}
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1 text-[10px] tracking-[0.16em] text-[#94a3b8]">
                  ├─ RENDER MODE
                </div>
                <div className="space-y-1">
                  {RENDER_STYLES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onUpdateEngine({ renderStyle: r.id })}
                      className={`block w-full cursor-pointer border px-2 py-1 text-left text-[10px] ${
                        engine.renderStyle === r.id
                          ? "border-white/55 bg-white/10"
                          : "border-white/15 text-[#94a3b8]"
                      }`}
                      style={engine.renderStyle === r.id ? { color: accentHex } : undefined}
                    >
                      {engine.renderStyle === r.id ? "► " : "  "}
                      {r.label}
                    </button>
                  ))}
                  <div className="pt-1">
                    <AsciiToggle
                      label="EDGES"
                      checked={engine.edgeDetection}
                      accentHex={accentHex}
                      onToggle={() => onUpdateEngine({ edgeDetection: !engine.edgeDetection })}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Sliders */}
            <div className="space-y-2.5 border-t border-white/15 pt-3">
              <AsciiSlider
                label="CHAR DENSITY"
                value={engine.density}
                min={0.45}
                max={1.6}
                step={0.05}
                accentHex={accentHex}
                onChange={(v) => onUpdateEngine({ density: v })}
              />
              <AsciiSlider
                label="FONT SIZE"
                value={engine.fontSize}
                min={8}
                max={24}
                step={1}
                format={(v) => `${v}px`}
                accentHex={accentHex}
                onChange={(v) => onUpdateEngine({ fontSize: v })}
              />
              <AsciiSlider
                label="BRIGHTNESS"
                value={engine.brightness}
                min={-0.35}
                max={0.35}
                step={0.02}
                accentHex={accentHex}
                onChange={(v) => onUpdateEngine({ brightness: v })}
              />
              <AsciiSlider
                label="CONTRAST"
                value={engine.contrast}
                min={0.5}
                max={2.2}
                step={0.05}
                accentHex={accentHex}
                onChange={(v) => onUpdateEngine({ contrast: v })}
              />
              <AsciiSlider
                label="SATURATION"
                value={engine.saturation}
                min={0}
                max={2.0}
                step={0.05}
                accentHex={accentHex}
                onChange={(v) => onUpdateEngine({ saturation: v })}
              />
              <AsciiSlider
                label="ANIM SPEED"
                value={engine.speed}
                min={0}
                max={2.5}
                step={0.05}
                format={(v) => `${v.toFixed(2)}x`}
                accentHex={accentHex}
                onChange={(v) => onUpdateEngine({ speed: v })}
              />
              <AsciiSlider
                label="FX INTENSITY"
                value={engine.effectIntensity}
                min={0}
                max={1.5}
                step={0.05}
                accentHex={accentHex}
                onChange={(v) => onUpdateEngine({ effectIntensity: v })}
              />
              <AsciiSlider
                label="CRT SCANLINES"
                value={engine.crtScanlines}
                min={0}
                max={1}
                step={0.05}
                accentHex={accentHex}
                onChange={(v) => onUpdateEngine({ crtScanlines: v })}
              />
              <AsciiSlider
                label="PHOSPHOR GLOW"
                value={engine.glow}
                min={0}
                max={1}
                step={0.05}
                accentHex={accentHex}
                onChange={(v) => onUpdateEngine({ glow: v })}
              />
            </div>
          </div>
        )}

        {tab === "widgets" && (
          <div className="space-y-4">
            {/* CLOCK CONFIG */}
            <div className="space-y-2 border border-white/15 p-2.5">
              <AsciiToggle
                label="◈ CLOCK WIDGET"
                checked={widgets.clock.enabled}
                accentHex={accentHex}
                onToggle={() =>
                  onUpdateSettings((s) => ({
                    ...s,
                    widgets: {
                      ...s.widgets,
                      clock: { ...s.widgets.clock, enabled: !s.widgets.clock.enabled },
                    },
                  }))
                }
              />
              {widgets.clock.enabled && (
                <div className="space-y-2 pt-1 text-[10px]">
                  <div className="grid grid-cols-4 gap-1">
                    {(["box", "big", "minimal", "zen"] as ClockStyle[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((s) => ({
                            ...s,
                            widgets: { ...s.widgets, clock: { ...s.widgets.clock, style: st } },
                          }))
                        }
                        className={`cursor-pointer border py-1 uppercase ${
                          widgets.clock.style === st ? "border-white/55 bg-white/10" : "border-white/15 text-[#94a3b8]"
                        }`}
                        style={widgets.clock.style === st ? { color: accentHex } : undefined}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings((s) => ({
                          ...s,
                          widgets: {
                            ...s.widgets,
                            clock: {
                              ...s.widgets.clock,
                              format: s.widgets.clock.format === "24h" ? "12h" : ("24h" as ClockFormat),
                            },
                          },
                        }))
                      }
                      className="cursor-pointer border border-white/15 py-1 hover:border-white/40"
                    >
                      FMT: {widgets.clock.format}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings((s) => ({
                          ...s,
                          widgets: {
                            ...s.widgets,
                            clock: { ...s.widgets.clock, showSeconds: !s.widgets.clock.showSeconds },
                          },
                        }))
                      }
                      className="cursor-pointer border border-white/15 py-1 hover:border-white/40"
                    >
                      SEC: {widgets.clock.showSeconds ? "ON" : "OFF"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings((s) => {
                          const order: DateFormat[] = ["short", "iso", "jp"];
                          const next = order[(order.indexOf(s.widgets.clock.dateFormat) + 1) % order.length];
                          return {
                            ...s,
                            widgets: { ...s.widgets, clock: { ...s.widgets.clock, dateFormat: next } },
                          };
                        })
                      }
                      className="cursor-pointer border border-white/15 py-1 uppercase hover:border-white/40"
                    >
                      DATE: {widgets.clock.dateFormat}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={widgets.clock.position}
                      onChange={(e) =>
                        onUpdateSettings((s) => ({
                          ...s,
                          widgets: {
                            ...s.widgets,
                            clock: { ...s.widgets.clock, position: e.target.value as WidgetPosition },
                          },
                        }))
                      }
                      className="border border-white/20 bg-black/80 px-2 py-1 text-[10px] text-white outline-none"
                    >
                      {POSITIONS.map((p) => (
                        <option key={p} value={p}>
                          POS: {p}
                        </option>
                      ))}
                    </select>
                    <select
                      value={widgets.clock.size}
                      onChange={(e) =>
                        onUpdateSettings((s) => ({
                          ...s,
                          widgets: {
                            ...s.widgets,
                            clock: { ...s.widgets.clock, size: e.target.value as WidgetSize },
                          },
                        }))
                      }
                      className="border border-white/20 bg-black/80 px-2 py-1 text-[10px] text-white outline-none"
                    >
                      {SIZES.map((sz) => (
                        <option key={sz} value={sz}>
                          SIZE: {sz.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                  <AsciiSlider
                    label="VISIBILITY"
                    value={widgets.clock.opacity}
                    min={0.2}
                    max={1}
                    step={0.05}
                    accentHex={accentHex}
                    onChange={(v) =>
                      onUpdateSettings((s) => ({
                        ...s,
                        widgets: { ...s.widgets, clock: { ...s.widgets.clock, opacity: v } },
                      }))
                    }
                  />
                </div>
              )}
            </div>

            {/* TIMER CONFIG */}
            <div className="space-y-2 border border-white/15 p-2.5">
              <AsciiToggle
                label="◈ TIMER WIDGET"
                checked={widgets.timer.enabled}
                accentHex={accentHex}
                onToggle={() =>
                  onUpdateSettings((s) => ({
                    ...s,
                    widgets: {
                      ...s.widgets,
                      timer: { ...s.widgets.timer, enabled: !s.widgets.timer.enabled },
                    },
                  }))
                }
              />
              {widgets.timer.enabled && (
                <div className="space-y-2 pt-1 text-[10px]">
                  <div className="grid grid-cols-3 gap-1">
                    {(["box", "bar", "minimal"] as TimerStyle[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((s) => ({
                            ...s,
                            widgets: { ...s.widgets, timer: { ...s.widgets.timer, style: st } },
                          }))
                        }
                        className={`cursor-pointer border py-1 uppercase ${
                          widgets.timer.style === st ? "border-white/55 bg-white/10" : "border-white/15 text-[#94a3b8]"
                        }`}
                        style={widgets.timer.style === st ? { color: accentHex } : undefined}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={widgets.timer.position}
                      onChange={(e) =>
                        onUpdateSettings((s) => ({
                          ...s,
                          widgets: {
                            ...s.widgets,
                            timer: { ...s.widgets.timer, position: e.target.value as WidgetPosition },
                          },
                        }))
                      }
                      className="border border-white/20 bg-black/80 px-2 py-1 text-[10px] text-white outline-none"
                    >
                      {POSITIONS.map((p) => (
                        <option key={p} value={p}>
                          POS: {p}
                        </option>
                      ))}
                    </select>
                    <select
                      value={widgets.timer.size}
                      onChange={(e) =>
                        onUpdateSettings((s) => ({
                          ...s,
                          widgets: {
                            ...s.widgets,
                            timer: { ...s.widgets.timer, size: e.target.value as WidgetSize },
                          },
                        }))
                      }
                      className="border border-white/20 bg-black/80 px-2 py-1 text-[10px] text-white outline-none"
                    >
                      {SIZES.map((sz) => (
                        <option key={sz} value={sz}>
                          SIZE: {sz.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                  <AsciiToggle
                    label="CHIME ON COMPLETE"
                    checked={widgets.timer.soundEnabled}
                    accentHex={accentHex}
                    onToggle={() =>
                      onUpdateSettings((s) => ({
                        ...s,
                        widgets: {
                          ...s.widgets,
                          timer: { ...s.widgets.timer, soundEnabled: !s.widgets.timer.soundEnabled },
                        },
                      }))
                    }
                  />
                  <AsciiSlider
                    label="VISIBILITY"
                    value={widgets.timer.opacity}
                    min={0.2}
                    max={1}
                    step={0.05}
                    accentHex={accentHex}
                    onChange={(v) =>
                      onUpdateSettings((s) => ({
                        ...s,
                        widgets: { ...s.widgets, timer: { ...s.widgets.timer, opacity: v } },
                      }))
                    }
                  />
                </div>
              )}
            </div>

            {/* STOPWATCH CONFIG */}
            <div className="space-y-2 border border-white/15 p-2.5">
              <AsciiToggle
                label="◈ STOPWATCH WIDGET"
                checked={widgets.stopwatch.enabled}
                accentHex={accentHex}
                onToggle={() =>
                  onUpdateSettings((s) => ({
                    ...s,
                    widgets: {
                      ...s.widgets,
                      stopwatch: { ...s.widgets.stopwatch, enabled: !s.widgets.stopwatch.enabled },
                    },
                  }))
                }
              />
              {widgets.stopwatch.enabled && (
                <div className="space-y-2 pt-1 text-[10px]">
                  <div className="grid grid-cols-3 gap-1">
                    {(["box", "bar", "minimal"] as StopwatchStyle[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((s) => ({
                            ...s,
                            widgets: {
                              ...s.widgets,
                              stopwatch: { ...s.widgets.stopwatch, style: st },
                            },
                          }))
                        }
                        className={`cursor-pointer border py-1 uppercase ${
                          widgets.stopwatch.style === st
                            ? "border-white/55 bg-white/10"
                            : "border-white/15 text-[#94a3b8]"
                        }`}
                        style={widgets.stopwatch.style === st ? { color: accentHex } : undefined}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={widgets.stopwatch.position}
                      onChange={(e) =>
                        onUpdateSettings((s) => ({
                          ...s,
                          widgets: {
                            ...s.widgets,
                            stopwatch: {
                              ...s.widgets.stopwatch,
                              position: e.target.value as WidgetPosition,
                            },
                          },
                        }))
                      }
                      className="border border-white/20 bg-black/80 px-2 py-1 text-[10px] text-white outline-none"
                    >
                      {POSITIONS.map((p) => (
                        <option key={p} value={p}>
                          POS: {p}
                        </option>
                      ))}
                    </select>
                    <select
                      value={widgets.stopwatch.size}
                      onChange={(e) =>
                        onUpdateSettings((s) => ({
                          ...s,
                          widgets: {
                            ...s.widgets,
                            stopwatch: {
                              ...s.widgets.stopwatch,
                              size: e.target.value as WidgetSize,
                            },
                          },
                        }))
                      }
                      className="border border-white/20 bg-black/80 px-2 py-1 text-[10px] text-white outline-none"
                    >
                      {SIZES.map((sz) => (
                        <option key={sz} value={sz}>
                          SIZE: {sz.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                  <AsciiToggle
                    label="MILLISECONDS"
                    checked={widgets.stopwatch.showMs}
                    accentHex={accentHex}
                    onToggle={() =>
                      onUpdateSettings((s) => ({
                        ...s,
                        widgets: {
                          ...s.widgets,
                          stopwatch: { ...s.widgets.stopwatch, showMs: !s.widgets.stopwatch.showMs },
                        },
                      }))
                    }
                  />
                  <AsciiSlider
                    label="VISIBILITY"
                    value={widgets.stopwatch.opacity}
                    min={0.2}
                    max={1}
                    step={0.05}
                    accentHex={accentHex}
                    onChange={(v) =>
                      onUpdateSettings((s) => ({
                        ...s,
                        widgets: {
                          ...s.widgets,
                          stopwatch: { ...s.widgets.stopwatch, opacity: v },
                        },
                      }))
                    }
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "system" && (
          <div className="space-y-3">
            <div>
              <div className="mb-1.5 text-[10px] tracking-[0.2em] text-[#94a3b8]">
                ├─ PERFORMANCE TARGET FPS
              </div>
              <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                {([15, 24, 30, 60] as const).map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    onClick={() => onUpdateEngine({ targetFps: fps })}
                    className={`cursor-pointer border py-1 ${
                      engine.targetFps === fps
                        ? "border-white/55 bg-white/10 font-semibold"
                        : "border-white/15 text-[#94a3b8]"
                    }`}
                    style={engine.targetFps === fps ? { color: accentHex } : undefined}
                  >
                    {fps} FPS
                  </button>
                ))}
              </div>
            </div>

            <AsciiToggle
              label="REDUCE / FREEZE MOTION"
              checked={engine.reducedMotion}
              accentHex={accentHex}
              onToggle={() => onUpdateEngine({ reducedMotion: !engine.reducedMotion })}
            />

            <AsciiToggle
              label="AUTO-CYCLE SCENES"
              checked={settings.autoCycle}
              accentHex={accentHex}
              onToggle={() =>
                onUpdateSettings((s) => ({ ...s, autoCycle: !s.autoCycle }))
              }
            />

            {settings.autoCycle && (
              <div className="grid grid-cols-4 gap-1.5 text-[10px]">
                {[30, 60, 180, 300].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() =>
                      onUpdateSettings((s) => ({ ...s, autoCycleSeconds: sec }))
                    }
                    className={`cursor-pointer border py-1 ${
                      settings.autoCycleSeconds === sec
                        ? "border-white/55 bg-white/10"
                        : "border-white/15 text-[#94a3b8]"
                    }`}
                    style={
                      settings.autoCycleSeconds === sec ? { color: accentHex } : undefined
                    }
                  >
                    {sec < 60 ? `${sec}s` : `${sec / 60}m`}
                  </button>
                ))}
              </div>
            )}

            <AsciiToggle
              label="IMMERSIVE MODE (HIDE HUD)"
              checked={settings.immersiveMode}
              accentHex={accentHex}
              onToggle={() => {
                onUpdateSettings((s) => ({ ...s, immersiveMode: !s.immersiveMode }));
                onClose();
              }}
            />

            <div className="border border-white/15 bg-black/40 p-2.5 text-[10px] leading-relaxed text-[#94a3b8]">
              <div className="mb-1 text-[#e2e8f0]">KEYBOARD SHORTCUTS</div>
              <div>[H] / [TAB] ── Toggle config panel</div>
              <div>[←] / [→] ──── Previous / Next scene</div>
              <div>[SPACE] ────── Pause / Resume motion</div>
              <div>[F] ────────── Fullscreen mode</div>
              <div>[I] ────────── Immersive ambient mode</div>
              <div>[1..9] ─────── Jump directly to scene</div>
            </div>

            <button
              type="button"
              onClick={onResetAll}
              className="w-full cursor-pointer border border-red-400/40 py-1.5 text-[11px] text-red-300 hover:bg-red-500/10"
            >
              [ ↺ RESTORE DEFAULT PRESETS ]
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
