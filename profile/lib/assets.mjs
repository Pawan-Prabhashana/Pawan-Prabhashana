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

// Returns { path, hex } from simple-icons, or null to trigger the fallback icon.
export const getIcon = (name) => {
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
