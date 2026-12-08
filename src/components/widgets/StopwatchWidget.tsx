"use client";

import type { StopwatchControls } from "@/hooks/usePersistentStopwatch";
import type { StopwatchWidgetConfig, WidgetSize } from "@/types/screensaver";

interface StopwatchWidgetProps {
  config: StopwatchWidgetConfig;
  controls: StopwatchControls;
  accentHex: string;
}

const SIZE_CLASSES: Record<WidgetSize, string> = {
  sm: "text-xs",
  md: "text-sm",
  lg: "text-base",
};

function formatElapsed(ms: number, showMs: boolean): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const milli = Math.floor(ms % 1000);
  const base = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return showMs ? `${base}.${String(milli).padStart(3, "0")}` : base;
}

export function StopwatchWidget({ config, controls, accentHex }: StopwatchWidgetProps) {
  if (!config.enabled) return null;

  const { state, displayElapsedMs } = controls;
  const formatted = formatElapsed(displayElapsedMs, config.showMs);
  const pulseIdx = Math.floor(displayElapsedMs / 160) % 4;
  const spinner = ["◐", "◓", "◑", "◒"][pulseIdx];
  const isMinimal = config.style === "minimal";

  return (
    <div
      className={`pointer-events-auto select-none font-mono ${SIZE_CLASSES[config.size]} ${
        isMinimal
          ? "drop-shadow-[0_1px_6px_rgba(0,0,0,0.98)]"
          : "border border-white/20 bg-[#05060a]/78 px-3.5 py-2.5"
      }`}
      style={{ opacity: config.opacity }}
    >
      <div className="flex items-center justify-between gap-4 text-[10px] tracking-[0.2em] text-[#94a3b8]">
        <span>┌─ STOPWATCH</span>
        <span style={{ color: accentHex }}>
          {state.running ? `${spinner} REC` : "IDLE"}
        </span>
      </div>

      <div className="mt-1 text-lg font-medium tracking-[0.14em] text-[#f8fafc]">
        {formatted}
      </div>

      {config.style === "bar" && (
        <div className="mt-1 text-[10px] tracking-widest text-[#94a3b8]">
          {Array.from({ length: 16 }, (_, idx) => {
            const active = Math.floor((displayElapsedMs / 62.5) % 16) === idx;
            return active && state.running ? "◈" : "─";
          }).join("")}
        </div>
      )}

      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-[#cbd5e1]">
        {state.running ? (
          <button
            type="button"
            onClick={controls.pause}
            className="cursor-pointer border border-white/20 px-1.5 py-0.5 hover:border-white/50 hover:text-white"
          >
            [ PAUSE ]
          </button>
        ) : (
          <button
            type="button"
            onClick={controls.start}
            className="cursor-pointer border border-white/20 px-1.5 py-0.5 hover:border-white/50"
            style={{ color: accentHex }}
          >
            [ START ]
          </button>
        )}
        <button
          type="button"
          onClick={controls.lap}
          disabled={!state.running && displayElapsedMs === 0}
          className="cursor-pointer border border-white/15 px-1.5 py-0.5 hover:border-white/40 hover:text-white disabled:opacity-35"
        >
          [ +LAP ]
        </button>
        <button
          type="button"
          onClick={controls.reset}
          className="cursor-pointer border border-white/15 px-1.5 py-0.5 hover:border-white/40 hover:text-white"
        >
          [ RESET ]
        </button>
      </div>

      {state.laps.length > 0 && (
        <div className="mt-2 max-h-24 overflow-y-auto border-t border-white/10 pt-1.5 text-[10px] text-[#94a3b8] ascii-scroll">
          {state.laps.slice(0, 5).map((l) => (
            <div key={l.index} className="flex justify-between gap-4">
              <span>#{String(l.index).padStart(2, "0")}</span>
              <span>+{formatElapsed(l.lapMs, config.showMs)}</span>
              <span className="text-[#e2e8f0]">{formatElapsed(l.totalMs, config.showMs)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
