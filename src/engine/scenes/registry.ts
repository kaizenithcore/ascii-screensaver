import { AbstractWavesScene } from "@/engine/scenes/abstractWaves";
import { AsciiFlowerScene } from "@/engine/scenes/asciiFlower";
import { CosmicNebulaScene } from "@/engine/scenes/cosmicNebula";
import { CustomImageScene } from "@/engine/scenes/customImage";
import { CyberpunkCityScene } from "@/engine/scenes/cyberpunkCity";
import { DarkFantasyScene } from "@/engine/scenes/darkFantasy";
import { DarkMageScene } from "@/engine/scenes/darkMage";
import { DigitalLandscapeScene } from "@/engine/scenes/digitalLandscape";
import { FaultyTerminalScene } from "@/engine/scenes/faultyTerminal";
import { FlowerPoppiesScene } from "@/engine/scenes/flowerPoppies";
import { FlowerTulipsScene } from "@/engine/scenes/flowerTulips";
import { FlowerVaseScene } from "@/engine/scenes/flowerVase";
import { JapaneseAtmosphereScene } from "@/engine/scenes/japaneseAtmosphere";
import { PortraitRecon1Scene } from "@/engine/scenes/portraitRecon1";
import { PortraitRecon2Scene } from "@/engine/scenes/portraitRecon2";
import type { SceneMeta } from "@/engine/scenes/types";
import type { SceneId } from "@/types/screensaver";

export const SCENES: SceneMeta[] = [
  // ── ART ──────────────────────────────────────────────────────────────────
  {
    id: "portrait-reconstruction-1",
    name: "PEARL CIPHER",
    tag: "01 // ART · VERMEER",
    description: "Reconstrucción 3D de La Joven de la Perla en claroscuro esmeralda-plata sobre vacío negro.",
    accentHex: "#5eead4",
    category: "art",
    create: () => new PortraitRecon1Scene(),
  },
  {
    id: "portrait-reconstruction-2",
    name: "FALLEN ANGEL",
    tag: "02 // ART · CHIAROSCURO",
    description: "Estudio clásico en ámbar cálido: figura escultórica alada emergiendo de la oscuridad absoluta.",
    accentHex: "#f59e0b",
    category: "art",
    create: () => new PortraitRecon2Scene(),
  },

  // ── FANTASY ──────────────────────────────────────────────────────────────
  {
    id: "dark-fantasy",
    name: "ASHEN KNIGHT",
    tag: "03 // DARK FANTASY",
    description: "Caballero solitario con espadón alzado, capa al viento, grabado sombreado y brasas sobre negro puro.",
    accentHex: "#e2e8f0",
    category: "fantasy",
    create: () => new DarkFantasyScene(),
  },
  {
    id: "dark-mage",
    name: "ABYSSAL SORCERER",
    tag: "04 // DARK FANTASY",
    description: "Hechicero encapuchado con báculo lunar, astrolabio de eclipse rotatorio y grabado nocturno.",
    accentHex: "#a78bfa",
    category: "fantasy",
    create: () => new DarkMageScene(),
  },

  // ── FLOWERS ──────────────────────────────────────────────────────────────
  {
    id: "ascii-flower",
    name: "VELVET ROSE",
    tag: "05 // BOTANICAL · ROSE",
    description: "Rosa de jardín en espiral áurea con pétalos translúcidos rosa-magenta y corazón dorado sobre negro puro.",
    accentHex: "#f472b6",
    category: "flowers",
    create: () => new AsciiFlowerScene(),
  },
  {
    id: "flower-tulips",
    name: "TULIP BOUQUET",
    tag: "06 // BOTANICAL · TULIPS",
    description: "Ramo 3D paramétrico de tulipanes multicolores con seis tépalos alternados y hojas lanceoladas.",
    accentHex: "#fb7185",
    category: "flowers",
    create: () => new FlowerTulipsScene(),
  },
  {
    id: "flower-poppies",
    name: "CRIMSON POPPIES",
    tag: "07 // BOTANICAL · PAPAVER",
    description: "Amapolas escarlata asimétricas con pétalos plisados, corona de estambres oscuros y hojas dentadas.",
    accentHex: "#ef4444",
    category: "flowers",
    create: () => new FlowerPoppiesScene(),
  },
  {
    id: "flower-vase",
    name: "STILL LIFE VASE",
    tag: "08 // BOTANICAL · VASE",
    description: "Bodegón floral vibrante en jarrón azul cobalto brillante sobre vacío negro.",
    accentHex: "#60a5fa",
    category: "flowers",
    create: () => new FlowerVaseScene(),
  },

  // ── SPACE ─────────────────────────────────────────────────────────────────
  {
    id: "cosmic-nebula",
    name: "COSMIC NEBULA",
    tag: "09 // ORBIT & RINGS",
    description: "Nebulosa procedural WebGL2, planeta anillado iluminado en 3D, estrellas fugaces y paralaje.",
    accentHex: "#fbbf24",
    category: "space",
    create: () => new CosmicNebulaScene(),
  },

  // ── PLACES ────────────────────────────────────────────────────────────────
  {
    id: "cyberpunk-city",
    name: "CYBERPUNK CITY",
    tag: "10 // NEON RAIN",
    description: "Skyline en perspectiva con neones, haces de luz, reflejos húmedos y lluvia cinética.",
    accentHex: "#38f6ff",
    category: "places",
    create: () => new CyberpunkCityScene(),
  },
  {
    id: "japanese-temple",
    name: "JAPANESE ATMOSPHERE",
    tag: "11 // TORII & MIST",
    description: "Montañas entre niebla, arco Torii sobre agua serena, farol cálido y pétalos de sakura.",
    accentHex: "#f7b2c4",
    category: "places",
    create: () => new JapaneseAtmosphereScene(),
  },
  {
    id: "digital-landscape",
    name: "DIGITAL HORIZON",
    tag: "12 // DITHER fBm",
    description: "Cielo fBm con dithering Bayer, sol segmentado, cordilleras parallax y estela interactiva.",
    accentHex: "#b497cf",
    category: "places",
    create: () => new DigitalLandscapeScene(),
  },

  // ── GRAPHICS ─────────────────────────────────────────────────────────────
  {
    id: "abstract-waves",
    name: "ABSTRACT GEOMETRY",
    tag: "13 // SHAPE WAVES",
    description: "Toroide armónico 3D con iluminación especular, ondas de interferencia y distorsión táctil.",
    accentHex: "#61dca3",
    category: "graphics",
    create: () => new AbstractWavesScene(),
  },
  {
    id: "faulty-terminal",
    name: "FAULTY TERMINAL",
    tag: "14 // CRT GLITCH",
    description: "Terminal CRT de fósforo con curvatura, barrido de interferencias, walkers y kaomojis fantasma.",
    accentHex: "#a7ef9e",
    category: "graphics",
    create: () => new FaultyTerminalScene(),
  },

  // ── CUSTOM ────────────────────────────────────────────────────────────────
  {
    id: "custom-image",
    name: "IMAGE SAMPLER",
    tag: "15 // LIVE PIXEL→ASCII",
    description: "Conversor imagen→ASCII en tiempo real. Arrastra o sube cualquier PNG/JPG propio.",
    accentHex: "#94a3b8",
    category: "graphics",
    create: () => new CustomImageScene(),
  },
];

export const SCENE_MAP: Record<SceneId, SceneMeta> = Object.fromEntries(
  SCENES.map((s) => [s.id, s])
) as Record<SceneId, SceneMeta>;
