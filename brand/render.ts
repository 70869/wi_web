/**
 * Render brand/spec.mjs boards to PNG with headless Chromium, using the site's own fonts.
 * The spec is the same one brand/penpot.mjs builds in Penpot, so these files match the
 * Penpot boards. Run: `bun run brand` (needs `chromium` on PATH, and ImageMagick for favicon.ico).
 *
 *   bun brand/render.ts            all boards
 *   bun brand/render.ts og/yap     boards whose output path contains "og/yap"
 */
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
// @ts-expect-error -- plain JS spec shared with the Penpot plugin context
import { designs, faviconSvg } from "./spec.mjs";

type Stroke = { color: string; width: number; cap?: string; dash?: boolean };
type Node =
  | {
      k: "rect";
      x: number;
      y: number;
      w: number;
      h: number;
      fill: string;
      r?: number;
      opacity?: number;
      stroke?: Stroke;
    }
  | {
      k: "ellipse";
      x: number;
      y: number;
      w: number;
      h: number;
      fill: string;
      fade: number;
      hold?: number;
    }
  | { k: "path"; d: string; fill?: string; opacity?: number; stroke?: Stroke }
  | {
      k: "text";
      x: number;
      y: number;
      text: string;
      size: number;
      weight: number;
      family: string;
      color: string;
      tracking: number;
      upper: boolean;
    }
  | { k: "svg"; x: number; y: number; w: number; h: number; markup: string };
type Design = {
  name: string;
  w: number;
  h: number;
  out: string[];
  transparent?: boolean;
  nodes: Node[];
};

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const font = (pkg: string, file: string) =>
  pathToFileURL(join(root, "node_modules/@fontsource-variable", pkg, "files", file)).href;

const FONTS = `
@font-face { font-family: "Inter"; font-weight: 100 900; src: url(${font("inter", "inter-latin-wght-normal.woff2")}) format("woff2"); }
@font-face { font-family: "Inter"; font-weight: 100 900; src: url(${font("inter", "inter-latin-ext-wght-normal.woff2")}) format("woff2"); unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF; }
@font-face { font-family: "JetBrains Mono"; font-weight: 100 800; src: url(${font("jetbrains-mono", "jetbrains-mono-latin-wght-normal.woff2")}) format("woff2"); }
`;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function strokeAttrs(s: Stroke) {
  return `fill="none" stroke="${s.color}" stroke-width="${s.width}" stroke-linecap="${s.cap ?? "butt"}"`;
}

function html(d: Design) {
  const parts = d.nodes.map((n) => {
    switch (n.k) {
      case "rect": {
        const border = n.stroke
          ? `outline:${n.stroke.width}px ${n.stroke.dash ? "dashed" : "solid"} ${n.stroke.color};outline-offset:-${n.stroke.width}px;`
          : "";
        return `<div style="position:absolute;left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px;background:${n.fill};border-radius:${n.r ?? 0}px;opacity:${n.opacity ?? 1};${border}"></div>`;
      }
      case "ellipse":
        return `<div style="position:absolute;left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px;border-radius:50%;background:radial-gradient(closest-side, color-mix(in srgb, ${n.fill} ${n.fade * 100}%, transparent) ${(n.hold ?? 0) * 100}%, transparent)"></div>`;
      case "path": {
        const paint = n.stroke ? strokeAttrs(n.stroke) : `fill="${n.fill}"`;
        return `<svg style="position:absolute;inset:0;opacity:${n.opacity ?? 1}" width="${d.w}" height="${d.h}"><path d="${n.d}" ${paint}/></svg>`;
      }
      case "text":
        return `<div style="position:absolute;left:${n.x}px;top:${n.y}px;white-space:pre;font-family:'${n.family}';font-size:${n.size}px;font-weight:${n.weight};line-height:1.2;letter-spacing:${n.tracking}em;color:${n.color};${n.upper ? "text-transform:uppercase;" : ""}">${esc(n.text)}</div>`;
      default:
        return `<img style="position:absolute;left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px" src="data:image/svg+xml;base64,${Buffer.from(n.markup).toString("base64")}">`;
    }
  });
  return `<!doctype html><meta charset="utf-8"><style>${FONTS}
html,body{margin:0;width:${d.w}px;height:${d.h}px;overflow:hidden;background:transparent}
body{position:relative;-webkit-font-smoothing:antialiased;font-feature-settings:"ss01" 0}
</style><body>${parts.join("\n")}</body>`;
}

const filter = process.argv[2];
const all = designs() as Design[];
const selected = filter ? all.filter((d) => d.out.some((o) => o.includes(filter))) : all;
const work = await mkdtemp(join(tmpdir(), "wired-in-brand-"));

for (const d of selected) {
  const page = join(work, "page.html");
  await writeFile(page, html(d));
  for (const out of d.out) {
    const target = join(root, out);
    await mkdir(dirname(target), { recursive: true });
    const result = spawnSync(
      "chromium",
      [
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        "--default-background-color=00000000",
        "--virtual-time-budget=3000",
        `--window-size=${d.w},${d.h}`,
        `--screenshot=${target}`,
        pathToFileURL(page).href,
      ],
      { stdio: "pipe" },
    );
    if (result.status !== 0) throw new Error(`chromium failed for ${d.name}: ${result.stderr}`);
    if (!d.transparent) {
      // Opaque cards: a 128-colour palette is visually lossless here (PSNR ≈ 50 dB) and ~4× smaller,
      // which keeps every card well under the ~300 KB some link unfurlers (WhatsApp) accept.
      const q = spawnSync("magick", [
        target,
        "-strip",
        "-dither",
        "None",
        "-colors",
        "128",
        "-define",
        "png:compression-level=9",
        `PNG8:${target}`,
      ]);
      if (q.status !== 0) throw new Error(`magick failed for ${d.name}: ${q.stderr}`);
    }
    console.log(`${d.name} -> ${out}`);
  }
}

if (!filter || "public/favicon.svg".includes(filter)) {
  await writeFile(join(root, "public/favicon.svg"), faviconSvg());
  console.log("public/favicon.svg");
}

// favicon.ico (16 + 32) for browsers and crawlers that ask for /favicon.ico.
if (!filter || "public/favicon.ico".includes(filter)) {
  const ico = spawnSync("magick", [
    join(root, "public/icons/favicon-16.png"),
    join(root, "public/icons/favicon-32.png"),
    join(root, "public/favicon.ico"),
  ]);
  if (ico.status !== 0) throw new Error(`magick failed: ${ico.stderr}`);
  console.log("favicon-16 + favicon-32 -> public/favicon.ico");
}

await rm(work, { recursive: true, force: true });
