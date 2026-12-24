// Font subsetting (JetBrains Mono -> base64 @font-face per card), simple-icons
// lookup with a line-icon fallback, and the avatar face grid via sharp.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import subsetFont from "subset-font";
import * as simpleIcons from "simple-icons";
import sharp from "sharp";
import { accentShades, rng, seedFrom } from "./core.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");

const FONT_FILES = {
  400: join(root, "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2"),
  700: join(root, "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2"),
};
const fontCache = {};
const srcFont = (w) => (fontCache[w] ??= readFileSync(FONT_FILES[w]));

// Build @font-face rules carrying only the glyphs a card needs.
export const fontFaces = async (chars, weights = [400, 700]) => {
  const text = Array.from(new Set((chars + " ").split(""))).join("");
  let css = "";
  for (const w of weights) {
    const subset = await subsetFont(srcFont(w), text, { targetFormat: "woff2" });
    const b64 = subset.toString("base64");
    css +=
      `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:${w};` +
      `src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
  }
  return css;
};

// Map config names to simple-icons export keys.
const ICON_KEYS = {
  Python: "siPython", TypeScript: "siTypescript", JavaScript: "siJavascript",
  PyTorch: "siPytorch", TensorFlow: "siTensorflow", "scikit-learn": "siScikitlearn",
  FastAPI: "siFastapi", "Next.js": "siNextdotjs", React: "siReact", LangChain: "siLangchain",
  Docker: "siDocker", MLflow: "siMlflow", Kafka: "siApachekafka", PostgreSQL: "siPostgresql",
  MongoDB: "siMongodb", Git: "siGit", Linux: "siLinux", GitHub: "siGithub",
  Keras: "siKeras", OpenCV: "siOpencv", Pandas: "siPandas", NumPy: "siNumpy",
  Plotly: "siPlotly", Ollama: "siOllama", "Hugging Face": "siHuggingface", OpenAI: "siOpenai",
  "Node.js": "siNodedotjs", "Tailwind CSS": "siTailwindcss", Expo: "siExpo", Vercel: "siVercel",
  Airflow: "siApacheairflow", Elasticsearch: "siElasticsearch", "Apache Spark": "siApachespark",
  Redis: "siRedis", MySQL: "siMysql", AWS: "siAmazonwebservices", Azure: "siMicrosoftazure",
  LinkedIn: "siLinkedin", Medium: "siMedium", Instagram: "siInstagram", Gmail: "siGmail",
  X: "siX", Twitter: "siX", Kaggle: "siKaggle", Dribbble: "siDribbble", Discord: "siDiscord",
};

const normalizeKey = (name) => {
  if (ICON_KEYS[name]) return ICON_KEYS[name];
  const base = name.replace(/[^a-z0-9]/gi, "").toLowerCase();
  return "si" + base.charAt(0).toUpperCase() + base.slice(1);
};

// Icons simple-icons no longer ships (e.g. LinkedIn, removed for trademark reasons).
const CUSTOM_ICONS = {
  LinkedIn:
    "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z",
  Linkedin:
    "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z",
};

// Returns { path, hex } from a custom override or simple-icons, or null for the fallback.
export const getIcon = (name) => {
  if (CUSTOM_ICONS[name]) return { path: CUSTOM_ICONS[name], hex: "#0A66C2" };
  const icon = simpleIcons[normalizeKey(name)];
  if (icon && icon.path) return { path: icon.path, hex: "#" + icon.hex };
  return null;
};

// A simple line icon drawn in a 24x24 box when a brand logo is missing.
export const fallbackIconPath = (name) => {
  const n = name.toLowerCase();
  if (n.includes("mail") || n === "email")
    return "M2 5h20v14H2z M2 6l10 7 10-7"; // envelope outline
  // generic: a terminal-style angle bracket in a rounded frame
  return "M4 4h16v16H4z M8 9l3 3-3 3 M13 15h4";
};

// Build the avatar as a grid of shade indices (0 = lightest .. 6 = darkest),
// -1 for background (empty square). Falls back to a generated symmetric face.
export const faceGrid = async (size, seedStr) => {
  const candidates = [
    join(root, "profile/data/avatar.png"),
    join(root, "profile/assets/avatar.png"),
    join(root, "profile/data/avatar.jpg"),
    join(root, "profile/assets/avatar.jpg"),
  ];
  const path = candidates.find((p) => existsSync(p));

  if (path) {
    const { data, info } = await sharp(path)
      .resize(size, size, { fit: "cover" })
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const ch = info.channels;
    const grid = [];
    for (let y = 0; y < size; y++) {
      const row = [];
      for (let x = 0; x < size; x++) {
        const lum = data[(y * size + x) * ch];
        if (lum > 224) row.push(-1);
        else row.push(Math.min(6, Math.floor(((224 - lum) / 225) * 7)));
      }
      grid.push(row);
    }
    return { grid, sample: false };
  }

  // Generated placeholder: symmetric, denser toward the centre.
  const rand = rng(seedFrom(seedStr || "face"));
  const grid = Array.from({ length: size }, () => Array(size).fill(-1));
  const cx = (size - 1) / 2, cy = (size - 1) / 2 + 1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x <= Math.floor(size / 2); x++) {
      const dx = (x - cx) / (size * 0.42);
      const dy = (y - cy) / (size * 0.46);
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 1 && rand() > 0.12) {
        const idx = Math.min(6, Math.max(0, Math.floor((1 - d) * 6 + (rand() - 0.5) * 2)));
        grid[y][x] = idx;
        grid[y][size - 1 - x] = idx;
      }
    }
  }
  return { grid, sample: true };
};

export const shadeArray = (accent) => accentShades(accent, 7);
