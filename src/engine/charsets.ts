import type { CharsetMode, PaletteId } from "@/types/screensaver";

/**
 * Character ramps ordered strictly from lightest ink coverage to heaviest ink coverage.
 */
export const CHARSET_RAMPS: Record<CharsetMode, string[]> = {
  classic: [
    " ",
    ".",
    "'",
    ",",
    ":",
    ";",
    "-",
    "~",
    "+",
    "=",
    "i",
    "l",
    "x",
    "s",
    "S",
    "X",
    "#",
    "%",
    "W",
    "@",
  ],
  unicode: [" ", "·", "∙", "∘", "░", "▒", "▓", "◈", "◇", "◉", "█"],
  kana: [
    " ",
    "・",
    "ゝ",
    "ヽ",
    "こ",
    "し",
    "つ",
    "ノ",
    "リ",
    "ミ",
    "カ",
    "サ",
    "タ",
    "ナ",
    "ハ",
    "マ",
    "ヤ",
    "ラ",
    "ワ",
    "ヲ",
    "ン",
  ],
  kaomoji: [" ", "·", "∘", "°", "✧", "✦", "♡", "☆", "◈", "◉", "█"],
  mixed: [
    " ",
    ".",
    "·",
    ":",
    "∘",
    "░",
    "ア",
    "イ",
    "ウ",
    "カ",
    "キ",
    "ク",
    "▒",
    "サ",
    "シ",
    "ス",
    "✦",
    "◈",
    "▓",
  ],
};

/** Directional edge characters used when edgeDetection is enabled */
export const EDGE_GLYPHS = {
  horizontal: "─",
  vertical: "│",
  diagSlash: "/",
  diagBack: "\\",
} as const;

/** Environmental kaomojis embedded inside scenes and atmospheric layers */
export const SCENE_KAOMOJIS = {
  cyberpunk: ["(⌐■_■)", "(¬_¬)", "(・_・;)", "(╬ಠ益ಠ)", "(▀̿Ĺ̯▀̿ ̿)", "[◉_◉]"],
  japanese: ["( ˘▽˘)っ♨", "(´｡• ᵕ •｡`)", "( ˘ω˘ )", "( ´ ▽ ` )ﾉ", "(✿◠‿◠)", "ʕ •ᴥ•ʔ"],
  landscape: ["( ˘ω˘ )", "(´･_･`)", "( ´∀`)", "(つ✧ω✧)つ", "ヽ(・∀・)ﾉ"],
  cosmic: ["(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧", "(☆▽☆)", "(✧ω✧)", "( ﾟヮﾟ)", "★~(◠‿◕✿)"],
  abstract: ["(◈_◈)", "(◎_◎)", "(つ°ヮ°)つ", "(╯✧▽✧)╯", "(•_•)"],
  terminal: ["(⊙_☉)", "(×_×)", "(╯°□°)╯", "(°ロ°)!", "[>_<]", "(ノ_<。)"],
  custom: ["(◕‿◕)", "( ˘ ³˘)♥", "(ﾉ´ヮ`)ﾉ*:･ﾟ✧", "(✿╹◡╹)"],
} as const;

/** Collect all unique glyphs across all charsets and kaomojis so the atlas stays universal */
export function buildAllAtlasGlyphs(): string[] {
  const set = new Set<string>();
  set.add(" ");
  for (const ramp of Object.values(CHARSET_RAMPS)) {
    for (const ch of ramp) set.add(ch);
  }
  for (const ch of Object.values(EDGE_GLYPHS)) set.add(ch);
  for (const group of Object.values(SCENE_KAOMOJIS)) {
    for (const kao of group) {
      for (const ch of Array.from(kao)) set.add(ch);
    }
  }
  // Extra atmospheric & rain/star/glitch glyphs
  const extras =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+-=[]{}|;:'\",.<>?/\\~`░▒▓█▀▄▌▐│─┌┐└┘├┤┬┴┼═║╔╗╚╝╠╣╦╩╬✦✧★☆✩✪✫✬✭✮✯☀☁☂☃☄☉☽☾♨♪♫♬✿❀❁✾✽✾アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンあいうえおかきくけこさしすせそ月火水木金土日東京夢光雨星夜空海山風";
  for (const ch of Array.from(extras)) set.add(ch);
  return Array.from(set);
}

export interface PaletteSpec {
  id: PaletteId;
  label: string;
  bg: [number, number, number];
  /** 4-stop gradient from shadow -> mid -> bright -> highlight */
  stops: [[number, number, number], [number, number, number], [number, number, number], [number, number, number]];
  accentHex: string;
}

export const PALETTES: Record<PaletteId, PaletteSpec> = {
  scene: {
    id: "scene",
    label: "SCENE NATIVE",
    bg: [5, 6, 10],
    stops: [
      [14, 18, 28],
      [78, 118, 165],
      [165, 224, 232],
      [245, 250, 255],
    ],
    accentHex: "#61dca3",
  },
  phosphor: {
    id: "phosphor",
    label: "PHOSPHOR CRT",
    bg: [3, 9, 5],
    stops: [
      [10, 42, 22],
      [34, 138, 78],
      [97, 220, 163],
      [205, 255, 224],
    ],
    accentHex: "#a7ef9e",
  },
  amber: {
    id: "amber",
    label: "AMBER TERMINAL",
    bg: [12, 7, 2],
    stops: [
      [48, 22, 6],
      [166, 84, 18],
      [245, 158, 44],
      [255, 232, 179],
    ],
    accentHex: "#f59e0b",
  },
  cyber: {
    id: "cyber",
    label: "NEON CYBER",
    bg: [7, 6, 16],
    stops: [
      [28, 18, 62],
      [142, 52, 184],
      [56, 238, 255],
      [255, 112, 206],
    ],
    accentHex: "#38f6ff",
  },
  sakura: {
    id: "sakura",
    label: "SAKURA NIGHT",
    bg: [10, 10, 18],
    stops: [
      [34, 30, 56],
      [130, 74, 112],
      [238, 148, 178],
      [255, 228, 238],
    ],
    accentHex: "#f7b2c4",
  },
  vapor: {
    id: "vapor",
    label: "VAPOR WAVE",
    bg: [14, 10, 24],
    stops: [
      [46, 28, 86],
      [146, 102, 198],
      [180, 151, 207],
      [244, 196, 236],
    ],
    accentHex: "#b497cf",
  },
  mono: {
    id: "mono",
    label: "MONOCHROME INK",
    bg: [8, 8, 10],
    stops: [
      [38, 38, 42],
      [115, 115, 124],
      [196, 196, 204],
      [248, 248, 252],
    ],
    accentHex: "#e4e4e7",
  },
};

export const BAYER_8 = [
  0 / 64, 48 / 64, 12 / 64, 60 / 64, 3 / 64, 51 / 64, 15 / 64, 63 / 64,
  32 / 64, 16 / 64, 44 / 64, 28 / 64, 35 / 64, 19 / 64, 47 / 64, 31 / 64,
  8 / 64, 56 / 64, 4 / 64, 52 / 64, 11 / 64, 59 / 64, 7 / 64, 55 / 64,
  40 / 64, 24 / 64, 36 / 64, 20 / 64, 43 / 64, 27 / 64, 39 / 64, 23 / 64,
  2 / 64, 50 / 64, 14 / 64, 62 / 64, 1 / 64, 49 / 64, 13 / 64, 61 / 64,
  34 / 64, 18 / 64, 46 / 64, 30 / 64, 33 / 64, 17 / 64, 45 / 64, 29 / 64,
  10 / 64, 58 / 64, 6 / 64, 54 / 64, 9 / 64, 57 / 64, 5 / 64, 53 / 64,
  42 / 64, 26 / 64, 38 / 64, 22 / 64, 41 / 64, 25 / 64, 37 / 64, 21 / 64,
];

export const BAYER_4 = [
  0 / 16, 8 / 16, 2 / 16, 10 / 16,
  12 / 16, 4 / 16, 14 / 16, 6 / 16,
  3 / 16, 11 / 16, 1 / 16, 9 / 16,
  15 / 16, 7 / 16, 13 / 16, 5 / 16,
];
