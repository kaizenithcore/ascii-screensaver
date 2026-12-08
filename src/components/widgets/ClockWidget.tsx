"use client";

import { usePersistentClock } from "@/hooks/usePersistentClock";
import { renderBigAsciiString } from "@/lib/asciiDigits";
import type { ClockWidgetConfig, WidgetSize } from "@/types/screensaver";

interface ClockWidgetProps {
  config: ClockWidgetConfig;
  accentHex: string;
}

const SIZE_CLASSES: Record<WidgetSize, string> = {
  sm: "text-xs leading-tight",
  md: "text-sm leading-snug",
  lg: "text-base leading-normal",
};

const BIG_SIZE_CLASSES: Record<WidgetSize, string> = {
  sm: "text-[9px] leading-[1.08]",
  md: "text-[11px] leading-[1.08]",
  lg: "text-[14px] leading-[1.08]",
};

export function ClockWidget({ config, accentHex }: ClockWidgetProps) {
  const readout = usePersistentClock(config);
  if (!config.enabled) return null;

  const sizeClass = SIZE_CLASSES[config.size];

  if (config.style === "big") {
    const lines = renderBigAsciiString(readout.bigDigits);
    return (
      <div
        className="pointer-events-auto select-none font-mono"
        style={{ opacity: config.opacity }}
      >
        <pre
          className={`${BIG_SIZE_CLASSES[config.size]} tracking-wider whitespace-pre drop-shadow-[0_0_8px_rgba(0,0,0,0.95)]`}
          style={{ color: accentHex }}
        >
          {lines.join("\n")}
        </pre>
        {(config.showDate || readout.ampm) && (
          <div className="mt-1 flex items-center gap-3 text-xs tracking-[0.2em] text-[#e2e8f0]/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
            {readout.ampm && <span style={{ color: accentHex }}>[{readout.ampm}]</span>}
            {config.showDate && <span>{readout.dateText}</span>}
          </div>
        )}
      </div>
    );
  }

  if (config.style === "minimal") {
    return (
      <div
        className={`pointer-events-auto select-none font-mono ${sizeClass} drop-shadow-[0_1px_6px_rgba(0,0,0,0.98)]`}
        style={{ opacity: config.opacity }}
      >
        <div className="text-2xl tracking-[0.18em] font-semibold" style={{ color: accentHex }}>
          {readout.timeText}
        </div>
        {config.showDate && (
          <div className="mt-0.5 text-[11px] tracking-[0.22em] text-[#cbd5e1]/80">
            ◈ {readout.dateText}
          </div>
        )}
      </div>
    );
  }

  if (config.style === "zen") {
    return (
      <div
        className={`pointer-events-auto select-none border border-white/15 bg-[#05060a]/70 px-3.5 py-2.5 font-mono ${sizeClass}`}
        style={{ opacity: config.opacity }}
      >
        <div className="flex items-center justify-between gap-4 text-[11px] text-[#94a3b8]">
          <span>( ˘ω˘ )</span>
          <span style={{ color: accentHex }}>時刻 // ZEN</span>
        </div>
        <div className="mt-1 text-xl tracking-[0.2em] text-[#f8fafc]">{readout.timeText}</div>
        {config.showDate && (
          <div className="mt-1 text-[11px] tracking-[0.16em] text-[#cbd5e1]/75">
            └─ {readout.dateText}
          </div>
        )}
      </div>
    );
  }

  // Default: "box"
  return (
    <div
      className={`pointer-events-auto select-none border border-white/20 bg-[#05060a]/75 px-3.5 py-2 font-mono ${sizeClass}`}
      style={{ opacity: config.opacity }}
    >
      <div className="flex items-center justify-between gap-5 text-[10px] tracking-[0.2em] text-[#94a3b8]">
        <span>┌─ SYS.CLOCK</span>
        <span style={{ color: accentHex }}>● LIVE</span>
      </div>
      <div
        className="mt-1 text-xl font-medium tracking-[0.18em]"
        style={{ color: "#f8fafc" }}
      >
        {readout.timeText}
      </div>
      {config.showDate && (
        <div className="mt-1 flex items-center justify-between gap-3 text-[11px] tracking-[0.14em] text-[#cbd5e1]/80">
          <span>└─ {readout.dateText}</span>
          <span style={{ color: accentHex }}>[{readout.dayName}]</span>
        </div>
      )}
    </div>
  );
}
