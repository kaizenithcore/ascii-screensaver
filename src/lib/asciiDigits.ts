const BIG_GLYPHS: Record<string, string[]> = {
  "0": ["┌───┐", "│  ╱│", "│ ╱ │", "│╱  │", "└───┘"],
  "1": ["  ┐  ", " ╱│  ", "  │  ", "  │  ", " ─── "],
  "2": ["┌───┐", "    │", "┌───┘", "│    ", "└───┘"],
  "3": ["┌───┐", "    │", " ───┤", "    │", "└───┘"],
  "4": ["┐   ┐", "│   │", "└───┤", "    │", "    ╵"],
  "5": ["┌───┐", "│    ", "└───┐", "    │", "└───┘"],
  "6": ["┌───┐", "│    ", "├───┐", "│   │", "└───┘"],
  "7": ["┌───┐", "    │", "   ╱ ", "  │  ", "  ╵  "],
  "8": ["┌───┐", "│   │", "├───┤", "│   │", "└───┘"],
  "9": ["┌───┐", "│   │", "└───┤", "    │", "└───┘"],
  ":": ["   ", " ◈ ", "   ", " ◈ ", "   "],
  ".": ["   ", "   ", "   ", "   ", " ◉ "],
  " ": ["  ", "  ", "  ", "  ", "  "],
};

export function renderBigAsciiString(text: string): string[] {
  const lines = ["", "", "", "", ""];
  for (const ch of text) {
    const glyph = BIG_GLYPHS[ch] ?? BIG_GLYPHS[" "];
    for (let r = 0; r < 5; r++) {
      lines[r] += (lines[r] ? " " : "") + glyph[r];
    }
  }
  return lines;
}

export function formatAsciiProgressBar(progress01: number, width = 18): string {
  const clamped = Math.max(0, Math.min(1, progress01));
  const filled = Math.round(clamped * width);
  return `[${"█".repeat(filled)}${"░".repeat(Math.max(0, width - filled))}]`;
}

export function playTerminalChime(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // C5 -> E5 -> G5 soft retro chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Ignore audio context restriction
  }
}
