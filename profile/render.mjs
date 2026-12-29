// Renders every card twice (light + dark) into profile/cards/ and writes README.md.
// All visuals are built from squares. Animation is pure CSS keyframes inside each SVG.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  svg, panel, rect, sq, text, sampleTag, escapeXml,
  pixelCells, langColor, rng, seedFrom,
} from "./lib/core.mjs";
import { fontFaces, getIcon, fallbackIconPath, faceGrid, shadeArray } from "./lib/assets.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const cfg = JSON.parse(readFileSync(join(here, "config.json"), "utf8"));
const cardsDir = join(here, "cards");
mkdirSync(cardsDir, { recursive: true });

const FULL = 1280, HALF = 630;

// ---------- data ----------
const dataPath = join(here, "data", "github.json");
let data, isSample;
if (existsSync(dataPath)) {
  data = JSON.parse(readFileSync(dataPath, "utf8"));
  isSample = false;
} else {
  data = sampleData();
  isSample = true;
}
// Always derive streak from the calendar so live and sample data stay consistent.
if (data.calendar && data.calendar.length) data.streak = computeStreak(data.calendar);

function sampleData() {
  const rand = rng(seedFrom("sample-" + cfg.username));
  const weeks = 53;
  const calendar = [];
  const start = new Date();
  start.setDate(start.getDate() - (weeks * 7 - 1));
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const r = rand();
    const count = r > 0.82 ? Math.floor(rand() * 11) + 6 : r > 0.5 ? Math.floor(rand() * 5) + 1 : 0;
    calendar.push({ date: d.toISOString().slice(0, 10), count });
  }
  const langs = [
    { name: "TypeScript", size: 48 }, { name: "Python", size: 31 },
    { name: "JavaScript", size: 11 }, { name: "C", size: 6 }, { name: "Other", size: 4 },
  ];
  const totalSize = langs.reduce((a, b) => a + b.size, 0);
  return {
    login: cfg.username,
    totals: { commits: 1240, prs: 86, issues: 54, stars: 23, repos: 18, followers: 6,
      contributions: calendar.reduce((a, b) => a + b.count, 0) },
    languages: langs.map((l) => ({ ...l, pct: (l.size / totalSize) * 100, color: langColor(l.name, cfg.colors.accent) })),
    calendar,
    streak: computeStreak(calendar),
  };
}

function computeStreak(calendar) {
  let longest = { days: 0, start: null, end: null };
  let run = 0, runStart = null;
  for (const d of calendar) {
    if (d.count > 0) {
      if (run === 0) runStart = d.date;
      run++;
      if (run > longest.days) longest = { days: run, start: runStart, end: d.date };
    } else run = 0;
  }
  // current streak: trailing run, allowing today to be empty (day may be incomplete)
  let end = calendar.length - 1;
  if (end >= 0 && calendar[end].count === 0) end -= 1;
  let cur = 0, curStart = null, curEnd = null;
  for (let i = end; i >= 0; i--) {
    if (calendar[i].count > 0) { cur++; curStart = calendar[i].date; if (!curEnd) curEnd = calendar[i].date; }
    else break;
  }
  return { current: { days: cur, start: curStart, end: curEnd }, longest };
}

// level 0..4 for a day count, relative to the calendar's own max
const maxCount = Math.max(1, ...data.calendar.map((d) => d.count));
const levelOf = (c) => (c <= 0 ? 0 : Math.min(4, Math.ceil((c / maxCount) * 4)));
// Prefer GitHub's own contribution level when present (matches the real graph exactly).
const dayLevel = (d) => (d.level != null ? d.level : levelOf(d.count));

// ---------- theme ----------
function buildTheme(mode) {
  const c = cfg.colors[mode];
  const faces = shadeArray(cfg.colors.accent);
  return {
    mode,
    card: c.card,
    border: c.border,
    text: c.text,
    secondary: c.secondary,
    sq: c.squares, // 5 levels, light -> dark (dark theme already inverted in config)
    accent: cfg.colors.accent,
    face: mode === "dark" ? [...faces].reverse() : faces, // flip so a face always reads
  };
}
const themes = { light: buildTheme("light"), dark: buildTheme("dark") };

const fmt = (n) => n.toLocaleString("en-US");
const niceDate = (iso) =>
  iso ? new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "";

// ============================================================
// CARDS
// ============================================================

async function cardHeader(theme) {
  const w = FULL, h = 420;
  let b = panel(w, h, theme);

  // ----- left: face grid -----
  const N = 40, cell = 8, gap = 1, step = cell + gap;
  const faceX = 46, faceY = (h - N * step + gap) / 2;
  const { grid, sample: faceSample } = await faceGrid(N, cfg.username);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const v = grid[y][x];
      const px = faceX + x * step, py = faceY + y * step;
      if (v < 0) {
        b += rect({ x: px, y: py, w: cell, h: cell, rx: 1.5, fill: theme.sq[0], opacity: 0.5 });
      } else {
        const delay = ((x + y) / (N * 2)) * 3.2;
        b += sq({ x: px, y: py, size: cell, fill: theme.face[v], rx: 1.5, delay });
      }
    }
  }

  // ----- right: name grid -----
  const { cells, cols, rows } = pixelCells(cfg.header.name);
  const u = 20; // square unit
  const gridW = cols * u, gridH = rows * u;
  const areaX = faceX + N * step + 70;
  const gx = areaX + 10;
  const gy = 70;
  const lit = new Set(cells.map((p) => p.row * 1000 + p.col));
  const rand = rng(seedFrom("hdr" + cfg.username));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = gx + c * u, py = gy + r * u;
      if (lit.has(r * 1000 + c)) {
        const delay = (c / cols) * 2.6 + 0.2; // light up left -> right
        b += sq({ x: px, y: py, size: u - 4, fill: theme.accent, rx: 3, delay });
      } else {
        const lvl = rand() > 0.72 ? 1 + Math.floor(rand() * 2) : 0;
        b += `<rect x="${px}" y="${py}" width="${u - 4}" height="${u - 4}" rx="3" fill="${theme.sq[lvl]}" opacity="0.5" class="fade" style="--d:${(rand() * 2).toFixed(2)}s"/>`;
      }
    }
  }
  // light sweep across the name
  const sweepId = "hsweep";
  b += `<defs><linearGradient id="${sweepId}" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0" stop-color="#ffffff" stop-opacity="0"/>` +
    `<stop offset="0.5" stop-color="#ffffff" stop-opacity="${theme.mode === "dark" ? 0.55 : 0.75}"/>` +
    `<stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>` +
    `<clipPath id="hclip"><rect x="${gx}" y="${gy}" width="${gridW}" height="${gridH}"/></clipPath></defs>`;
  b += `<g clip-path="url(#hclip)"><rect class="sweep" x="${gx - 120}" y="${gy}" width="120" height="${gridH}" fill="url(#${sweepId})"/></g>`;

  // role + location
  const roleY = gy + gridH + 54;
  b += text({ x: gx, y: roleY, s: cfg.header.role, size: 22, fill: theme.text, weight: 700 });
  b += text({ x: gx, y: roleY + 32, s: "> " + cfg.header.location, size: 17, fill: theme.secondary, weight: 400 });

  if (faceSample) b += text({ x: faceX, y: faceY + N * step + 16, s: "placeholder avatar", size: 11, fill: theme.secondary });

  const chars = cfg.header.role + cfg.header.location + "> placeholder avatar";
  const ff = await fontFaces(chars);
  return svg({ w, h, body: b, cycle: 13, fontFace: ff, title: `${cfg.header.name} — ${cfg.header.role}, ${cfg.header.location}` });
}

async function cardAbout(theme) {
  const rows = cfg.about;
  const w = FULL, rowH = 58, top = 64, h = top + rows.length * rowH + 28;
  let b = panel(w, h, theme);
  b += text({ x: 34, y: 44, s: "~ git log --graph --oneline", size: 18, fill: theme.secondary, weight: 700 });

  const gx = 52; // branch line x
  const r = 7;
  rows.forEach((row, i) => {
    const cy = top + i * rowH + 20;
    const delay = i * 0.5;
    // branch line segment
    if (i < rows.length - 1) {
      b += `<line x1="${gx}" y1="${cy}" x2="${gx}" y2="${cy + rowH}" stroke="${theme.sq[2]}" stroke-width="3" class="fade" style="--d:${delay.toFixed(2)}s"/>`;
    }
    // commit node (a square)
    b += sq({ x: gx - r, y: cy - r, size: r * 2, fill: theme.accent, rx: 3, delay });
    // short hash from the message text
    const hash = (seedFrom(row.message) >>> 0).toString(16).padStart(7, "0").slice(0, 7);
    const isHead = i === 0;
    let tx = gx + 28;
    b += text({ x: tx, y: cy + 5, s: hash, size: 15, fill: theme.sq[3], weight: 700, cls: "fade", style: `--d:${(delay + 0.1).toFixed(2)}s` });
    if (isHead) {
      const badge = "(HEAD -> main)";
      b += text({ x: tx + 86, y: cy + 5, s: badge, size: 14, fill: theme.accent, weight: 700, cls: "fade", style: `--d:${(delay + 0.15).toFixed(2)}s` });
      tx += 86 + badge.length * 8.4 + 14;
    } else {
      tx += 96;
    }
    b += text({ x: tx, y: cy + 5, s: row.message, size: 15, fill: theme.text, weight: 400, cls: "fade", style: `--d:${(delay + 0.2).toFixed(2)}s` });
    b += text({ x: w - 34, y: cy + 5, s: row.date, size: 13, fill: theme.secondary, anchor: "end", cls: "fade", style: `--d:${(delay + 0.2).toFixed(2)}s` });
  });

  const chars = "~git log --graph --oneline(HEAD -> main)0123456789abcdef " +
    rows.map((r) => r.message + r.date).join("");
  const ff = await fontFaces(chars);
  return svg({ w, h, body: b, cycle: 13, fontFace: ff, title: "About, as a git log" });
}

async function cardStack(theme) {
  const tools = cfg.stack.slice(0, 16);
  const perRow = 8, w = FULL;
  const marginX = 40, gap = 16;
  const tileW = (w - marginX * 2 - gap * (perRow - 1)) / perRow;
  const tileH = 128, top = 70;
  const nRows = Math.ceil(tools.length / perRow);
  const h = top + nRows * (tileH + gap) + 12;
  let b = panel(w, h, theme);
  b += text({ x: 34, y: 46, s: "// stack", size: 18, fill: theme.secondary, weight: 700 });

  tools.forEach((name, i) => {
    const r = Math.floor(i / perRow), c = i % perRow;
    const x = marginX + c * (tileW + gap);
    const y = top + r * (tileH + gap);
    const delay = (c + r * 2) * 0.12;
    b += `<g class="fade" style="--d:${delay.toFixed(2)}s">`;
    b += rect({ x, y, w: tileW, h: tileH, rx: 12, fill: theme.sq[0] });
    b += `<rect x="${x + 0.75}" y="${y + 0.75}" width="${tileW - 1.5}" height="${tileH - 1.5}" rx="11.25" fill="none" stroke="${theme.border}" stroke-width="1.5"/>`;
    const icon = getIcon(name);
    const ic = 34, ix = x + (tileW - ic) / 2, iy = y + 30;
    const fill = theme.mode === "dark" ? "#E8EEF6" : "#1A2230";
    if (icon) {
      b += `<g transform="translate(${ix},${iy}) scale(${ic / 24})"><path d="${icon.path}" fill="${fill}"/></g>`;
    } else {
      b += `<g transform="translate(${ix},${iy}) scale(${ic / 24})"><path d="${fallbackIconPath(name)}" fill="none" stroke="${fill}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></g>`;
    }
    b += text({ x: x + tileW / 2, y: y + tileH - 20, s: name, size: 13, fill: theme.text, anchor: "middle", weight: 600 });
    b += `</g>`;
  });

  const ff = await fontFaces("// stack" + tools.join(""));
  return svg({ w, h, body: b, cycle: 12, fontFace: ff, title: "Tech stack" });
}

async function cardStats(theme) {
  const w = HALF, h = 300;
  let b = panel(w, h, theme);
  b += text({ x: 28, y: 42, s: "stats", size: 18, fill: theme.secondary, weight: 700 });
  if (isSample) b += sampleTag(w, theme);

  const items = [
    ["commits", data.totals.commits], ["PRs", data.totals.prs],
    ["issues", data.totals.issues], ["stars", data.totals.stars], ["repos", data.totals.repos],
  ];
  const n = items.length, marginX = 34, gap = 18;
  const colW = (w - marginX * 2 - gap * (n - 1)) / n;
  const baseY = h - 54;
  const maxBlocks = 9, blockH = 15, blockGap = 3;
  const maxLog = Math.log10(Math.max(10, ...items.map((i) => i[1])) + 1);

  items.forEach(([label, val], i) => {
    const x = marginX + i * (colW + gap);
    const blocks = Math.max(1, Math.round((Math.log10(val + 1) / maxLog) * maxBlocks));
    for (let k = 0; k < blocks; k++) {
      const y = baseY - (k + 1) * (blockH + blockGap);
      const lvl = 1 + Math.min(3, Math.floor((k / maxBlocks) * 3) + 1);
      b += sq({ x: x + colW / 2 - 15, y, size: 30, fill: theme.sq[Math.min(4, lvl)], rx: 4, delay: 0.3 + i * 0.18 + k * 0.08 });
    }
    const topY = baseY - blocks * (blockH + blockGap) - 12;
    b += text({ x: x + colW / 2, y: topY, s: fmt(val), size: 17, fill: theme.text, anchor: "middle", weight: 700, cls: "fade", style: `--d:${(0.3 + i * 0.18 + blocks * 0.08).toFixed(2)}s` });
    b += text({ x: x + colW / 2, y: baseY + 24, s: label, size: 12, fill: theme.secondary, anchor: "middle", weight: 600 });
  });

  const ff = await fontFaces("stats sample data commitsPRsissuesrepo 0123456789," + items.map((i) => i[0]).join(""));
  return svg({ w, h, body: b, cycle: 12, fontFace: ff, title: "GitHub stats" });
}

async function cardLanguages(theme) {
  const w = HALF, h = 300;
  let b = panel(w, h, theme);
  b += text({ x: 28, y: 42, s: "languages", size: 18, fill: theme.secondary, weight: 700 });
  if (isSample) b += sampleTag(w, theme);

  // 10x10 grid, each cell = 1%
  const gx = 30, gy = 64, cell = 18, gap = 2.6;
  const langs = data.languages.slice(0, 6);
  // assign each of 100 cells to a language by its rounded pct
  const alloc = [];
  let acc = 0;
  langs.forEach((l, i) => {
    const cnt = Math.round(l.pct);
    for (let k = 0; k < cnt && acc < 100; k++) { alloc.push(i); acc++; }
  });
  while (alloc.length < 100) alloc.push(langs.length - 1);
  for (let idx = 0; idx < 100; idx++) {
    const r = Math.floor(idx / 10), c = idx % 10;
    const li = alloc[idx];
    const color = langs[li] ? langs[li].color : theme.sq[1];
    b += sq({ x: gx + c * (cell + gap), y: gy + r * (cell + gap), size: cell, fill: color, rx: 3, delay: 0.2 + idx * 0.012 });
  }

  // legend
  const lx = gx + 10 * (cell + gap) + 26;
  langs.slice(0, 5).forEach((l, i) => {
    const y = gy + 6 + i * 34;
    b += rect({ x: lx, y: y - 11, w: 14, h: 14, rx: 3, fill: l.color });
    b += text({ x: lx + 24, y: y + 1, s: `${l.name}`, size: 13, fill: theme.text, weight: 600 });
    b += text({ x: w - 28, y: y + 1, s: `${l.pct.toFixed(1)}%`, size: 13, fill: theme.secondary, anchor: "end" });
  });

  const ff = await fontFaces("languages sample data 0123456789.%" + langs.map((l) => l.name).join(""));
  return svg({ w, h, body: b, cycle: 12, fontFace: ff, title: "Top languages" });
}

async function cardStreak(theme) {
  const w = FULL, h = 320;
  let b = panel(w, h, theme);
  b += text({ x: 34, y: 44, s: "contributions", size: 18, fill: theme.secondary, weight: 700 });
  if (isSample) b += sampleTag(w, theme);

  // full-year calendar, each day coloured by its real contribution level (like GitHub)
  const weeks = Math.ceil(data.calendar.length / 7);
  const cell = 13, gap = 3, gx = 58, gy = 94;
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // month labels across the top
  let lastMonth = -1;
  for (let wk = 0; wk < weeks; wk++) {
    const d = data.calendar[wk * 7];
    if (!d) continue;
    const m = new Date(d.date + "T00:00:00Z").getUTCMonth();
    if (m !== lastMonth) {
      lastMonth = m;
      b += text({ x: gx + wk * (cell + gap), y: gy - 10, s: MONTHS[m], size: 11, fill: theme.secondary, weight: 600 });
    }
  }
  // weekday labels
  [["Mon", 1], ["Wed", 3], ["Fri", 5]].forEach(([lab, row]) =>
    b += text({ x: 30, y: gy + row * (cell + gap) + cell - 2, s: lab, size: 10, fill: theme.secondary, anchor: "end" }));

  // the grid
  data.calendar.forEach((d, i) => {
    const wk = Math.floor(i / 7), wd = i % 7;
    const x = gx + wk * (cell + gap), y = gy + wd * (cell + gap);
    b += sq({ x, y, size: cell, fill: theme.sq[dayLevel(d)], rx: 2.5, delay: 0.3 + (wk / weeks) * 3.2 });
  });

  // side stats
  const sx = gx + weeks * (cell + gap) + 40;
  const stat = (y, big, label, sub) => {
    b += text({ x: sx, y, s: big, size: 30, fill: theme.accent, weight: 700 });
    b += text({ x: sx, y: y + 22, s: label, size: 13, fill: theme.text, weight: 600 });
    if (sub) b += text({ x: sx, y: y + 42, s: sub, size: 12, fill: theme.secondary });
  };
  stat(gy + 24, fmt(data.totals.contributions), "contributions this year", "");
  stat(gy + 96, `${data.streak.current.days} days`, "current streak",
    data.streak.current.start ? `since ${niceDate(data.streak.current.start)}` : "");
  stat(gy + 168, `${data.streak.longest.days} days`, "longest streak",
    data.streak.longest.start ? `${niceDate(data.streak.longest.start)} - ${niceDate(data.streak.longest.end)}` : "");

  const ff = await fontFaces("contributions sample data current longest streak days since this year MonWedFri 0123456789,.- JanFebMarAprMayJunJulAugSepOctNovDec");
  return svg({ w, h, body: b, cycle: 13, fontFace: ff, title: "Contribution graph" });
}

async function cardProjectsHeading(theme) {
  const w = FULL, h = 68;
  let b = panel(w, h, theme);
  b += text({ x: 34, y: 43, s: "$ ls ~/projects", size: 20, fill: theme.text, weight: 700 });
  b += sq({ x: w - 60, y: 24, size: 18, fill: theme.accent, rx: 3, delay: 0.3 });
  const ff = await fontFaces("$ ls ~/projects");
  return svg({ w, h, body: b, cycle: 11, fontFace: ff, title: "Projects" });
}

async function cardProject(theme, p, seedIndex) {
  const w = HALF, h = 200;
  let b = panel(w, h, theme);
  // small square motif top-right
  const rand = rng(seedFrom(p.name));
  for (let i = 0; i < 9; i++) {
    const r = Math.floor(i / 3), c = i % 3;
    const lvl = rand() > 0.5 ? 1 + Math.floor(rand() * 3) : 0;
    b += sq({ x: w - 92 + c * 22, y: 26 + r * 22, size: 16, fill: lvl === 0 ? theme.sq[0] : theme.sq[Math.min(4, lvl)], rx: 3, delay: 0.2 + i * 0.08 });
  }
  b += text({ x: 28, y: 50, s: p.name, size: 21, fill: theme.text, weight: 700 });
  // description (wrap to 2 lines)
  const words = p.description.split(" ");
  const lines = [""];
  for (const wd of words) {
    if ((lines[lines.length - 1] + " " + wd).trim().length > 46) lines.push(wd);
    else lines[lines.length - 1] = (lines[lines.length - 1] + " " + wd).trim();
  }
  lines.slice(0, 2).forEach((ln, i) => {
    b += text({ x: 28, y: 84 + i * 22, s: ln, size: 14, fill: theme.secondary, weight: 400 });
  });
  // language dot + name
  const lc = langColor(p.language, theme.accent);
  b += `<circle cx="36" cy="${h - 34}" r="7" fill="${lc}"/>`;
  b += text({ x: 50, y: h - 29, s: p.language, size: 14, fill: theme.text, weight: 600 });
  // tags
  let tx = 150;
  (p.tags || []).forEach((t) => {
    const tw = t.length * 7.6 + 20;
    b += rect({ x: tx, y: h - 46, w: tw, h: 24, rx: 12, fill: theme.sq[1] });
    b += text({ x: tx + tw / 2, y: h - 29, s: t, size: 12, fill: theme.mode === "dark" ? theme.text : theme.secondary, anchor: "middle", weight: 600 });
    tx += tw + 10;
  });

  const chars = p.name + p.description + p.language + (p.tags || []).join("");
  const ff = await fontFaces(chars);
  return svg({ w, h, body: b, cycle: 12, fontFace: ff, title: `${p.name}: ${p.description}` });
}

async function cardLink(theme, link) {
  const w = 360, h = 118;
  let b = panel(w, h, theme, 18);
  const icon = getIcon(link.type === "email" ? "Email" : link.label);
  const fill = theme.mode === "dark" ? "#E8EEF6" : "#1A2230";
  const ic = 38, ix = 34, iy = (h - ic) / 2;
  if (icon) {
    b += `<g transform="translate(${ix},${iy}) scale(${ic / 24})"><path d="${icon.path}" fill="${fill}"/></g>`;
  } else {
    b += `<g transform="translate(${ix},${iy}) scale(${ic / 24})"><path d="${fallbackIconPath(link.type)}" fill="none" stroke="${fill}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></g>`;
  }
  b += text({ x: 90, y: h / 2 + 7, s: link.label, size: 23, fill: theme.text, weight: 700 });
  b += sq({ x: w - 42, y: h / 2 - 10, size: 20, fill: theme.accent, rx: 4, delay: 0.3 });
  const ff = await fontFaces(link.label);
  return svg({ w, h, body: b, cycle: 11, fontFace: ff, title: link.label });
}

async function cardFooter(theme) {
  const w = FULL, h = 140;
  let b = panel(w, h, theme);
  b += text({ x: w / 2, y: 52, s: "$ git push origin main", size: 20, fill: theme.text, anchor: "middle", weight: 700 });
  // filling bar of squares
  const n = 32, cell = 20, gap = 6, totalW = n * cell + (n - 1) * gap;
  const bx = (w - totalW) / 2, by = 72;
  for (let i = 0; i < n; i++) {
    b += sq({ x: bx + i * (cell + gap), y: by, size: cell, fill: theme.accent, rx: 3, delay: 0.2 + (i / n) * 4.2 });
  }
  b += text({ x: w / 2, y: by + cell + 30, s: "Everything up-to-date", size: 14, fill: theme.secondary, anchor: "middle", cls: "fade", style: "--d:5s" });
  const ff = await fontFaces("$ git push origin main Everything up-to-date");
  return svg({ w, h, body: b, cycle: 13, fontFace: ff, title: "git push origin main — Everything up-to-date" });
}

// ============================================================
// RENDER ALL
// ============================================================
function write(name, mode, content) {
  writeFileSync(join(cardsDir, `${name}-${mode}.svg`), content);
}

const singles = {
  header: cardHeader, about: cardAbout, stack: cardStack,
  stats: cardStats, languages: cardLanguages, streak: cardStreak,
  "projects-heading": cardProjectsHeading, footer: cardFooter,
};

for (const [name, fn] of Object.entries(singles)) {
  for (const mode of ["light", "dark"]) write(name, mode, await fn(themes[mode]));
}
for (let i = 0; i < cfg.projects.length; i++) {
  for (const mode of ["light", "dark"]) write(`project-${i + 1}`, mode, await cardProject(themes[mode], cfg.projects[i], i));
}
for (let i = 0; i < cfg.links.length; i++) {
  for (const mode of ["light", "dark"]) write(`link-${i + 1}`, mode, await cardLink(themes[mode], cfg.links[i]));
}

// ============================================================
// README
// ============================================================
const RAW = `https://raw.githubusercontent.com/${cfg.username}/${cfg.username}/main/profile/cards`;

function pic(name, alt, width) {
  return (
    `<picture>` +
    `<source media="(prefers-color-scheme: dark)" srcset="${RAW}/${name}-dark.svg">` +
    `<source media="(prefers-color-scheme: light)" srcset="${RAW}/${name}-light.svg">` +
    `<img alt="${escapeXml(alt)}" src="${RAW}/${name}-light.svg" width="${width}">` +
    `</picture>`
  );
}
const linkPic = (href, name, alt, width) => `<a href="${escapeXml(href)}">${pic(name, alt, width)}</a>`;

let md = `<div align="center">\n\n`;
md += pic("header", `${cfg.header.name} — ${cfg.header.role}`, "100%") + `\n\n`;
md += cfg.links.map((l, i) => linkPic(l.url, `link-${i + 1}`, l.label, "23%")).join(" ") + `\n\n`;
md += pic("about", "About me as a git log", "100%") + `\n\n`;
md += pic("stack", "Tech stack", "100%") + `\n\n`;
md += pic("stats", "GitHub stats", "49%") + " " + pic("languages", "Top languages", "49%") + `\n\n`;
md += pic("streak", "Contribution streak", "100%") + `\n\n`;
md += pic("projects-heading", "Projects", "100%") + `\n\n`;
for (let i = 0; i < cfg.projects.length; i += 2) {
  const a = cfg.projects[i], bPrj = cfg.projects[i + 1];
  let row = linkPic(a.url, `project-${i + 1}`, a.name, "49%");
  if (bPrj) row += " " + linkPic(bPrj.url, `project-${i + 2}`, bPrj.name, "49%");
  md += row + `\n\n`;
}
md += pic("footer", "git push origin main", "100%") + `\n\n`;
md += `</div>\n\n<!-- Cards generated from profile/ by profile/render.mjs. Edit profile/config.json and run the workflow. -->\n`;

writeFileSync(join(root, "README.md"), md);

const count = Object.keys(singles).length * 2 + cfg.projects.length * 2 + cfg.links.length * 2;
console.log(`Rendered ${count} SVG cards to profile/cards/ (${isSample ? "SAMPLE data" : "live data"}).`);
console.log("Wrote README.md");
