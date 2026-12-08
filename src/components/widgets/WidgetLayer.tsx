"use client";

import { ClockWidget } from "@/components/widgets/ClockWidget";
import { StopwatchWidget } from "@/components/widgets/StopwatchWidget";
import { TimerWidget } from "@/components/widgets/TimerWidget";
import type { StopwatchControls } from "@/hooks/usePersistentStopwatch";
import type { TimerControls } from "@/hooks/usePersistentTimer";
import type { ScreensaverSettings, WidgetPosition } from "@/types/screensaver";

interface WidgetLayerProps {
  settings: ScreensaverSettings;
  accentHex: string;
  timerControls: TimerControls;
  stopwatchControls: StopwatchControls;
}

const POSITION_CLASSES: Record<WidgetPosition, string> = {
  "top-left": "top-5 left-5 items-start",
  "top-center": "top-5 left-1/2 -translate-x-1/2 items-center",
  "top-right": "top-14 right-5 items-end",
  center: "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 items-center",
  "bottom-left": "bottom-5 left-5 items-start",
  "bottom-center": "bottom-5 left-1/2 -translate-x-1/2 items-center",
  "bottom-right": "bottom-5 right-5 items-end",
};

const ALL_POSITIONS: WidgetPosition[] = [
  "top-left",
  "top-center",
  "top-right",
  "center",
  "bottom-left",
  "bottom-center",
  "bottom-right",
];

export function WidgetLayer({
  settings,
  accentHex,
  timerControls,
  stopwatchControls,
}: WidgetLayerProps) {
  const { clock, timer, stopwatch } = settings.widgets;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {ALL_POSITIONS.map((pos) => {
        const hasClock = clock.enabled && clock.position === pos;
        const hasTimer = timer.enabled && timer.position === pos;
        const hasStopwatch = stopwatch.enabled && stopwatch.position === pos;
        if (!hasClock && !hasTimer && !hasStopwatch) return null;

        return (
          <div
            key={pos}
            className={`fixed flex flex-col gap-3 ${POSITION_CLASSES[pos]}`}
          >
            {hasClock && <ClockWidget config={clock} accentHex={accentHex} />}
            {hasTimer && (
              <TimerWidget
                config={timer}
                controls={timerControls}
                accentHex={accentHex}
              />
            )}
            {hasStopwatch && (
              <StopwatchWidget
                config={stopwatch}
                controls={stopwatchControls}
                accentHex={accentHex}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
