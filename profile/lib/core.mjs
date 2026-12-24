// Core helpers: colour math, SVG primitives, animation CSS, a 5x7 pixel font,
// deterministic RNG and language colours. No external dependencies.

export const escapeXml = (s = "") =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

// ---------- colour ----------
export const hexToRgb = (hex) => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export const rgbToHex = (r, g, b) =>
  "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

export const mix = (a, b, t) => {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
};

// N shades from a light tint to a dark shade of the accent, light -> dark.
export const accentShades = (accent, n) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1); // 0 = lightest, 1 = darkest
    out.push(t < 0.5 ? mix("#ffffff", accent, 0.25 + t * 1.5) : mix(accent, "#000000", (t - 0.5) * 0.9));
  }
  return out;
};

// ---------- deterministic RNG ----------
export const rng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const seedFrom = (str) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

// ---------- language colours ----------
export const LANG_COLORS = {
  TypeScript: "#3178C6", JavaScript: "#F1E05A", Python: "#3572A5", C: "#555555",
  "C++": "#F34B7D", "C#": "#178600", R: "#198CE7", Julia: "#A270BA", Go: "#00ADD8",
  Rust: "#DEA584", Java: "#B07219", Kotlin: "#A97BFF", Swift: "#F05138", HTML: "#E34C26",
  CSS: "#563D7C", Shell: "#89E051", Jupyter: "#DA5B0B", "Jupyter Notebook": "#DA5B0B",
  Dart: "#00B4AB", PHP: "#4F5D95", Ruby: "#701516", Vue: "#41B883", SCSS: "#C6538C",
};
export const langColor = (name, fallback) => LANG_COLORS[name] || fallback;

// ---------- SVG primitives ----------
export const rect = ({ x, y, w, h, fill, rx = 0, cls, style, opacity }) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ""}` +
  `${fill ? ` fill="${fill}"` : ""}${opacity != null ? ` opacity="${opacity}"` : ""}` +
  `${cls ? ` class="${cls}"` : ""}${style ? ` style="${style}"` : ""}/>`;

// An animated square. delay in seconds drives the ripple.
export const sq = ({ x, y, size, fill, rx = 2, delay = 0 }) =>
  `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${rx}" fill="${fill}" class="sq" style="--d:${delay.toFixed(2)}s"/>`;

export const text = ({ x, y, s, size = 16, fill, weight = 400, anchor = "start", cls, letter, style }) =>
  `<text x="${x}" y="${y}" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="${size}"` +
  ` font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"` +
  `${letter != null ? ` letter-spacing="${letter}"` : ""}${cls ? ` class="${cls}"` : ""}` +
  `${style ? ` style="${style}"` : ""}>${escapeXml(s)}</text>`;

// Standard animation + base styling. cycle is the loop length in seconds.
export const baseStyle = (cycle, fontFace = "") => `
  <style>
    ${fontFace}
    text { dominant-baseline: alphabetic; }
    .sq { opacity: 1; }
    .fade { opacity: 1; }
    .sweep { opacity: 0; }
    @media (prefers-reduced-motion: no-preference) {
      .sq {
        opacity: 0;
        transform-box: fill-box;
        transform-origin: center;
        animation: pop ${cycle}s ease-in-out infinite;
        animation-delay: var(--d, 0s);
      }
      .fade {
        opacity: 0;
        animation: fade ${cycle}s ease-in-out infinite;
        animation-delay: var(--d, 0s);
      }
      .sweep {
        transform-box: fill-box;
        transform-origin: left center;
        animation: sweep ${cycle}s ease-in-out infinite;
      }
    }
    @keyframes pop {
      0%   { opacity: 0; transform: scale(0.25); }
      6%   { opacity: 1; transform: scale(1); }
      80%  { opacity: 1; transform: scale(1); }
      90%  { opacity: 0; transform: scale(0.25); }
      100% { opacity: 0; transform: scale(0.25); }
    }
    @keyframes fade {
      0%   { opacity: 0; }
      8%   { opacity: 1; }
      82%  { opacity: 1; }
      92%  { opacity: 0; }
      100% { opacity: 0; }
    }
    @keyframes sweep {
      0%, 12% { opacity: 0; transform: translateX(-20%); }
      26%     { opacity: 0.9; }
      55%     { opacity: 0; transform: translateX(120%); }
      100%    { opacity: 0; transform: translateX(120%); }
    }
  </style>`;

export const svg = ({ w, h, body, cycle = 12, fontFace = "", title = "" }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img"${title ? ` aria-label="${escapeXml(title)}"` : ""}>` +
  baseStyle(cycle, fontFace) +
  body +
  `</svg>`;

// Card background panel with border.
export const panel = (w, h, theme, r = 16) =>
  rect({ x: 1, y: 1, w: w - 2, h: h - 2, rx: r, fill: theme.card }) +
  `<rect x="1.5" y="1.5" width="${w - 3}" height="${h - 3}" rx="${r - 1}" fill="none" stroke="${theme.border}" stroke-width="1.5"/>`;

// "Sample data" tag, top-right of a card.
export const sampleTag = (w, theme) => {
  const tw = 104, th = 22, x = w - tw - 16, y = 14;
  return (
    rect({ x, y, w: tw, h: th, rx: 6, fill: theme.sq[1] }) +
    text({ x: x + tw / 2, y: y + 15, s: "sample data", size: 11, fill: theme.secondary, anchor: "middle", weight: 600 })
  );
};

// ---------- 5x7 pixel font (header name) ----------
const F = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00010", "00100", "01000", "10000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
};

// Returns the lit cell coordinates (col,row) for a string, left to right.
export const pixelCells = (str) => {
  const cells = [];
  let colOffset = 0;
  for (const ch of str.toUpperCase()) {
    const g = F[ch] || F[" "];
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (g[r][c] === "1") cells.push({ col: colOffset + c, row: r });
      }
    }
    colOffset += 6; // 5 wide + 1 gap
  }
  return { cells, cols: colOffset - 1, rows: 7 };
};
