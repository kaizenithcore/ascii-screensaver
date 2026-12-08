"use client";

import { useCallback, useEffect, useState } from "react";
import { loadStopwatchState, saveStopwatchState } from "@/lib/storage";
import type { StopwatchRuntimeState } from "@/types/screensaver";

export interface StopwatchControls {
  state: StopwatchRuntimeState;
  displayElapsedMs: number;
  start: () => void;
  pause: () => void;
  reset: () => void;
  lap: () => void;
}

export function usePersistentStopwatch(): StopwatchControls {
  const [state, setState] = useState<StopwatchRuntimeState>(() => loadStopwatchState());
  const [liveElapsedMs, setLiveElapsedMs] = useState<number>(() =>
    state.running && state.startedAt !== null
      ? state.elapsedMs + Math.max(0, Date.now() - state.startedAt)
      : state.elapsedMs
  );

  useEffect(() => {
    saveStopwatchState(state);
  }, [state]);

  useEffect(() => {
    if (!state.running || state.startedAt === null) {
      return;
    }

    let raf = 0;
    const tick = () => {
      setLiveElapsedMs(state.elapsedMs + Math.max(0, Date.now() - (state.startedAt ?? Date.now())));
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [state.running, state.startedAt, state.elapsedMs]);

  const start = useCallback(() => {
    setState((prev) => {
      if (prev.running) return prev;
      return {
        ...prev,
        running: true,
        startedAt: Date.now(),
      };
    });
  }, []);

  const pause = useCallback(() => {
    setState((prev) => {
      if (!prev.running || prev.startedAt === null) return prev;
      const total = prev.elapsedMs + Math.max(0, Date.now() - prev.startedAt);
      setLiveElapsedMs(total);
      return {
        ...prev,
        elapsedMs: total,
        running: false,
        startedAt: null,
      };
    });
  }, []);

  const reset = useCallback(() => {
    setState({
      elapsedMs: 0,
      running: false,
      startedAt: null,
      laps: [],
    });
    setLiveElapsedMs(0);
  }, []);

  const lap = useCallback(() => {
    setState((prev) => {
      const totalMs =
        prev.running && prev.startedAt !== null
          ? prev.elapsedMs + Math.max(0, Date.now() - prev.startedAt)
          : prev.elapsedMs;
      const prevTotal = prev.laps.length > 0 ? prev.laps[0].totalMs : 0;
      const nextLap = {
        index: prev.laps.length + 1,
        lapMs: Math.max(0, totalMs - prevTotal),
        totalMs,
      };
      return {
        ...prev,
        laps: [nextLap, ...prev.laps].slice(0, 12),
      };
    });
  }, []);

  const displayElapsedMs = state.running ? liveElapsedMs : state.elapsedMs;

  return {
    state,
    displayElapsedMs,
    start,
    pause,
    reset,
    lap,
  };
}
