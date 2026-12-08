"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { playTerminalChime } from "@/lib/asciiDigits";
import { loadTimerState, saveTimerState } from "@/lib/storage";
import type { TimerRuntimeState } from "@/types/screensaver";

export interface TimerControls {
  state: TimerRuntimeState;
  displayRemainingMs: number;
  progress: number;
  setDuration: (hours: number, minutes: number, seconds: number) => void;
  start: () => void;
  pause: () => void;
  reset: () => void;
  dismissAlert: () => void;
}

export function usePersistentTimer(soundEnabled: boolean): TimerControls {
  const [state, setState] = useState<TimerRuntimeState>(() => loadTimerState());
  const [liveRemainingMs, setLiveRemainingMs] = useState<number>(() => state.remainingMs);
  const soundRef = useRef(soundEnabled);

  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    saveTimerState(state);
  }, [state]);

  useEffect(() => {
    if (!state.running || state.endAt === null) {
      return;
    }

    const tick = () => {
      const rem = Math.max(0, (state.endAt ?? Date.now()) - Date.now());
      setLiveRemainingMs(rem);
      if (rem <= 0) {
        setState((prev) => {
          if (!prev.running) return prev;
          if (soundRef.current) playTerminalChime();
          return {
            ...prev,
            running: false,
            remainingMs: 0,
            endAt: null,
            completed: true,
          };
        });
      }
    };

    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [state.running, state.endAt]);

  const setDuration = useCallback((hours: number, minutes: number, seconds: number) => {
    const h = Math.max(0, Math.min(99, Math.floor(hours)));
    const m = Math.max(0, Math.min(59, Math.floor(minutes)));
    const s = Math.max(0, Math.min(59, Math.floor(seconds)));
    const ms = Math.max(1000, (h * 3600 + m * 60 + s) * 1000);
    setState({
      durationMs: ms,
      remainingMs: ms,
      running: false,
      endAt: null,
      completed: false,
    });
    setLiveRemainingMs(ms);
  }, []);

  const start = useCallback(() => {
    setState((prev) => {
      const baseMs = prev.remainingMs > 0 ? prev.remainingMs : prev.durationMs;
      setLiveRemainingMs(baseMs);
      return {
        ...prev,
        remainingMs: baseMs,
        running: true,
        endAt: Date.now() + baseMs,
        completed: false,
      };
    });
  }, []);

  const pause = useCallback(() => {
    setState((prev) => {
      if (!prev.running || prev.endAt === null) return prev;
      const rem = Math.max(0, prev.endAt - Date.now());
      setLiveRemainingMs(rem);
      return {
        ...prev,
        running: false,
        remainingMs: rem,
        endAt: null,
      };
    });
  }, []);

  const reset = useCallback(() => {
    setState((prev) => {
      setLiveRemainingMs(prev.durationMs);
      return {
        ...prev,
        running: false,
        remainingMs: prev.durationMs,
        endAt: null,
        completed: false,
      };
    });
  }, []);

  const dismissAlert = useCallback(() => {
    setState((prev) => {
      setLiveRemainingMs(prev.durationMs);
      return {
        ...prev,
        completed: false,
        remainingMs: prev.durationMs,
      };
    });
  }, []);

  const displayRemainingMs = state.running ? liveRemainingMs : state.remainingMs;
  const progress = state.durationMs > 0 ? 1 - displayRemainingMs / state.durationMs : 0;

  return {
    state,
    displayRemainingMs,
    progress,
    setDuration,
    start,
    pause,
    reset,
    dismissAlert,
  };
}
