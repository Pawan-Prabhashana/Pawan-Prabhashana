// Builds a self-contained preview.html: every card inlined as a data-URI image,
// laid out exactly like the README, in both light and dark at GitHub width.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const cardsDir = join(here, "cards");
const cfg = JSON.parse(readFileSync(join(here, "config.json"), "utf8"));

const uri = (name, mode) =>
  "data:image/svg+xml;base64," +
  readFileSync(join(cardsDir, `${name}-${mode}.svg`)).toString("base64");

const img = (name, mode, width, alt, href) => {
  if (href)
    return `<a href="${href}" target="_blank" rel="noopener" style="width:${width};line-height:0">` +
      `<img src="${uri(name, mode)}" style="width:100%;height:auto;display:block" alt="${alt}"></a>`;
  return `<img src="${uri(name, mode)}" style="width:${width};height:auto;display:block" alt="${alt}">`;
};

function column(mode) {
  const row = (inner) => `<div class="row">${inner}</div>`;
  let h = "";
  h += row(img("header", mode, "100%", "header"));
  h += row(cfg.links.map((l, i) => img(`link-${i + 1}`, mode, "23%", l.label, l.url)).join(""));
  h += row(img("about", mode, "100%", "about"));
  h += row(img("stack", mode, "100%", "stack"));
  h += row(img("stats", mode, "49%", "stats") + img("languages", mode, "49%", "languages"));
  h += row(img("streak", mode, "100%", "streak"));
  h += row(img("projects-heading", mode, "100%", "projects"));
  for (let i = 0; i < cfg.projects.length; i += 2) {
    let r = img(`project-${i + 1}`, mode, "49%", cfg.projects[i].name, cfg.projects[i].url);
    if (cfg.projects[i + 1]) r += img(`project-${i + 2}`, mode, "49%", cfg.projects[i + 1].name, cfg.projects[i + 1].url);
    h += row(r);
  }
  h += row(img("footer", mode, "100%", "footer"));
  return h;
}

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${cfg.username} profile preview</title>
<style>
  :root { font-family: ui-monospace, 'JetBrains Mono', Menlo, monospace; }
  body { margin: 0; background: #e9edf2; }
  .wrap { display: flex; flex-wrap: wrap; gap: 28px; padding: 28px; justify-content: center; align-items: flex-start; }
  .pane { width: 1280px; max-width: 100%; border-radius: 16px; padding: 20px; box-sizing: border-box; }
  .pane.light { background: #ffffff; border: 1px solid #d0d7de; }
  .pane.dark  { background: #0d1117; border: 1px solid #30363d; }
  .label { font-size: 13px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; margin: 0 0 14px 2px; }
  .light .label { color: #57606a; }
  .dark  .label { color: #8b949e; }
  .md { display: flex; flex-direction: column; align-items: center; }
  .row { width: 100%; display: flex; flex-wrap: wrap; gap: 1.6%; justify-content: center; margin-bottom: 18px; }
  .row a { line-height: 0; }
  @media (max-width: 1360px) { .pane { width: 100%; } }
</style></head>
<body>
  <div class="wrap">
    <div class="pane light"><p class="label">Light</p><div class="md">${column("light")}</div></div>
    <div class="pane dark"><p class="label">Dark</p><div class="md">${column("dark")}</div></div>
  </div>
</body></html>`;

writeFileSync(join(root, "preview.html"), html);
console.log("Wrote preview.html");
