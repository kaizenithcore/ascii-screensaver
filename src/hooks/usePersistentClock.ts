"use client";

import { useEffect, useState } from "react";
import type { ClockWidgetConfig } from "@/types/screensaver";

const JP_DAYS = ["日", "月", "火", "水", "木", "金", "土"];
const EN_DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const EN_MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export interface ClockReadout {
  timeText: string;
  bigDigits: string;
  ampm: string;
  dateText: string;
  dayName: string;
}

function formatClock(now: Date, config: ClockWidgetConfig): ClockReadout {
  let hours = now.getHours();
  const mins = String(now.getMinutes()).padStart(2, "0");
  const secs = String(now.getSeconds()).padStart(2, "0");
  let ampm = "";

  if (config.format === "12h") {
    ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
  }
  const hh = String(hours).padStart(2, "0");
  const bigDigits = config.showSeconds ? `${hh}:${mins}:${secs}` : `${hh}:${mins}`;
  const timeText = ampm ? `${bigDigits} ${ampm}` : bigDigits;

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const dow = now.getDay();

  let dateText = "";
  let dayName = EN_DAYS[dow];
  if (config.dateFormat === "iso") {
    dateText = `${year}-${month}-${day}`;
  } else if (config.dateFormat === "jp") {
    dayName = `${JP_DAYS[dow]}曜日`;
    dateText = `${year}年${month}月${day}日`;
  } else {
    dateText = `${EN_DAYS[dow]} ${day} ${EN_MONTHS[now.getMonth()]} ${year}`;
  }

  return { timeText, bigDigits, ampm, dateText, dayName };
}

export function usePersistentClock(config: ClockWidgetConfig): ClockReadout {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    if (!config.enabled) return;
    const intervalMs = config.showSeconds ? 250 : 1000;
    const id = window.setInterval(() => {
      setNow(new Date());
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [config.enabled, config.showSeconds]);

  return formatClock(now, config);
}
