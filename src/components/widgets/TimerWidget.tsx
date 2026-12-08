"use client";

import { useState } from "react";
import type { TimerControls } from "@/hooks/usePersistentTimer";
import { formatAsciiProgressBar } from "@/lib/asciiDigits";
import type { TimerWidgetConfig, WidgetSize } from "@/types/screensaver";

interface TimerWidgetProps {
  config: TimerWidgetConfig;
  controls: TimerControls;
  accentHex: string;
}

const SIZE_CLASSES: Record<WidgetSize, string> = {
  sm: "text-xs",
  md: "text-sm",
  lg: "text-base",
};

function formatHms(ms: number): { hh: string; mm: string; ss: string } {
  const totalSec = Math.ceil(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return {
    hh: String(h).padStart(2, "0"),
    mm: String(m).padStart(2, "0"),
    ss: String(s).padStart(2, "0"),
  };
}

export function TimerWidget({ config, controls, accentHex }: TimerWidgetProps) {
  const [editing, setEditing] = useState(false);
  const initTotalSec = Math.round(controls.state.durationMs / 1000);
  const [hInput, setHInput] = useState(Math.floor(initTotalSec / 3600));
  const [mInput, setMInput] = useState(Math.floor((initTotalSec % 3600) / 60));
  const [sInput, setSInput] = useState(initTotalSec % 60);

  if (!config.enabled) return null;

  const { state, displayRemainingMs, progress } = controls;
  const { hh, mm, ss } = formatHms(displayRemainingMs);
  const pct = Math.round(progress * 100);
  const bar = formatAsciiProgressBar(progress, config.size === "sm" ? 12 : 16);

  const openEdit = () => {
    const sec = Math.round(state.durationMs / 1000);
    setHInput(Math.floor(sec / 3600));
    setMInput(Math.floor((sec % 3600) / 60));
    setSInput(sec % 60);
    setEditing(true);
  };

  const applyEdit = () => {
    controls.setDuration(hInput, mInput, sInput);
    setEditing(false);
  };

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
        <span>┌─ TIMER</span>
        <span style={{ color: state.completed ? "#fbbf24" : accentHex }}>
          {state.completed ? "DONE!" : state.running ? "RUN" : "IDLE"}
        </span>
      </div>

      {state.completed ? (
        <div className="mt-1.5 space-y-1.5">
          <div className="animate-pulse text-sm tracking-wider text-[#fbbf24]">
            (ﾉ´ヮ´)ﾉ*:･ﾟ✧ 00:00:00
          </div>
          <div className="flex gap-2 text-[11px]">
            <button
              type="button"
              onClick={controls.dismissAlert}
              className="cursor-pointer border border-white/25 px-2 py-0.5 text-[#f8fafc] hover:bg-white/10"
            >
              [ OK ]
            </button>
            <button
              type="button"
              onClick={() => {
                controls.reset();
                controls.start();
              }}
              className="cursor-pointer border border-white/25 px-2 py-0.5 text-[#cbd5e1] hover:bg-white/10"
            >
              [ AGAIN ]
            </button>
          </div>
        </div>
      ) : editing ? (
        <div className="mt-1.5 space-y-2 text-xs">
          <div className="flex items-center gap-1.5 text-[#f8fafc]">
            <input
              type="number"
              min={0}
              max={99}
              value={hInput}
              onChange={(e) => setHInput(Number(e.target.value) || 0)}
              aria-label="Horas"
              className="w-11 border border-white/25 bg-black/60 px-1 py-0.5 text-center text-xs text-white outline-none"
            />
            <span>:</span>
            <input
              type="number"
              min={0}
              max={59}
              value={mInput}
              onChange={(e) => setMInput(Number(e.target.value) || 0)}
              aria-label="Minutos"
              className="w-11 border border-white/25 bg-black/60 px-1 py-0.5 text-center text-xs text-white outline-none"
            />
            <span>:</span>
            <input
              type="number"
              min={0}
              max={59}
              value={sInput}
              onChange={(e) => setSInput(Number(e.target.value) || 0)}
              aria-label="Segundos"
              className="w-11 border border-white/25 bg-black/60 px-1 py-0.5 text-center text-xs text-white outline-none"
            />
          </div>
          <div className="flex gap-1.5 text-[10px]">
            {[5, 15, 25, 45].map((min) => (
              <button
                key={min}
                type="button"
                onClick={() => {
                  setHInput(0);
                  setMInput(min);
                  setSInput(0);
                }}
                className="cursor-pointer border border-white/15 px-1.5 py-0.5 text-[#cbd5e1] hover:border-white/40"
              >
                {min}m
              </button>
            ))}
          </div>
          <div className="flex gap-2 text-[11px]">
            <button
              type="button"
              onClick={applyEdit}
              className="cursor-pointer border border-white/30 px-2 py-0.5 text-[#f8fafc] hover:bg-white/10"
              style={{ color: accentHex }}
            >
              [ APPLY ]
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="cursor-pointer border border-white/15 px-2 py-0.5 text-[#94a3b8] hover:bg-white/10"
            >
              [ CANCEL ]
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-1 text-xl font-medium tracking-[0.16em] text-[#f8fafc]">
            {hh}:{mm}:{ss}
          </div>
          {config.style !== "minimal" && (
            <div className="mt-1 text-[11px] tracking-tight" style={{ color: accentHex }}>
              {bar} {String(pct).padStart(3, " ")}%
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
              onClick={controls.reset}
              className="cursor-pointer border border-white/15 px-1.5 py-0.5 hover:border-white/40 hover:text-white"
            >
              [ RESET ]
            </button>
            <button
              type="button"
              onClick={openEdit}
              className="cursor-pointer border border-white/15 px-1.5 py-0.5 hover:border-white/40 hover:text-white"
            >
              [ SET ]
            </button>
          </div>
        </>
      )}
    </div>
  );
}
