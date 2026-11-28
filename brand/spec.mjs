/*
 * wired-in brand assets as data. One spec, two renderers:
 *   - brand/penpot.mjs builds each board in the Penpot file "wired-in — Brand & promo"
 *   - brand/render.ts screenshots the same boards with Chromium into public/ and brand/exports/
 * Pure JS, no imports, so it can also be pasted into Penpot's plugin context as is.
 *
 * Node kinds: rect, ellipse (optional radial fade), path (fill or stroke), text (one line), svg.
 */

export const C = {
  paper: "#F7F7F2",
  ink: "#0A0A0A",
  inkText: "#F2F2EC",
  muted: "#55554F", // 6.98:1 on paper
  invMuted: "#A3A39C", // 7.8:1 on ink
  signal: "#00FF88",
  signalInk: "#00703F", // small accent text on paper, 5.77:1
  yapVolt: "#A6FF00",
  yapMuted: "#5A5A54", // 6.46:1 on yap paper
};

const YAP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="240 268 56 56"><rect x="240" y="268" width="56" height="56" rx="14" fill="#A6FF00"/><path d="M260 280.75C262.9 280.75 265.25 283.1 265.25 286V291.5C265.25 294.75 267.25 296.75 270.75 296.75H271V286C271 283.1 273.35 280.75 276.25 280.75C279.15 280.75 281.5 283.1 281.5 286V295.5C281.5 299.25 280.5 302 278 305L273 310.75C271.1 312.95 267.775 313.175 265.575 311.275C263.375 309.375 263.15 306.05 265.05 303.85L267 301.625C259.25 300.5 254.75 296.75 254.75 290.75V286C254.75 283.1 257.1 280.75 260 280.75Z" fill="black"/></svg>`;
// Penpot imports rounded <rect>s as circles, so keep the original path-based icon.
const CLEANUP_SVG = `<svg width="638" height="638" viewBox="0 0 638 638" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M217.5 0H68.875C30.8364 0 0 30.8364 0 68.875V217.5C0 255.539 30.8364 286.375 68.875 286.375H217.5C255.539 286.375 286.375 255.539 286.375 217.5V68.875C286.375 30.8364 255.539 0 217.5 0Z" fill="#156B40"/><path d="M569.125 0H420.5C382.461 0 351.625 30.8364 351.625 68.875V217.5C351.625 255.539 382.461 286.375 420.5 286.375H569.125C607.164 286.375 638 255.539 638 217.5V68.875C638 30.8364 607.164 0 569.125 0Z" fill="#1E8550"/><path d="M217.5 351.625H68.875C30.8364 351.625 0 382.461 0 420.5V569.125C0 607.164 30.8364 638 68.875 638H217.5C255.539 638 286.375 607.164 286.375 569.125V420.5C286.375 382.461 255.539 351.625 217.5 351.625Z" fill="#279A5D"/><path d="M569.125 351.625H420.5C382.461 351.625 351.625 382.461 351.625 420.5V569.125C351.625 607.164 382.461 638 420.5 638H569.125C607.164 638 638 607.164 638 569.125V420.5C638 382.461 607.164 351.625 569.125 351.625Z" fill="#3DB06F"/></svg>`;

/* ---------- Halftone: a frozen frame of src/components/HalftoneField.tsx ---------- */

const fract = (x) => x - Math.floor(x);
const hash = (x, y) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
function noise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x, y) {
  let v = 0;
  let a = 0.5;
  for (let i = 0; i < 4; i++) {
    v += a * noise(x, y);
    x *= 2.03;
    y *= 2.03;
    a *= 0.5;
  }
  return v;
}
export const smoothstep = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const r1 = (v) => Math.round(v * 10) / 10;

/**
 * Dot field as one SVG path (circles as arc pairs). Same maths as the shader: rings from `src`,
 * fbm warp, falloff and vignette, at time `t`. `mask(x, y)` scales dots to 0 where copy will sit.
 */
export function halftone({ w, h, cell = 14, src, t = 4.2, level = 0.3, mask }) {
  const m = Math.min(w, h);
  const sx = (src[0] - w / 2) / m;
  const sy = (src[1] - h / 2) / m;
  let d = "";
  for (let j = 0; j < Math.ceil(h / cell); j++) {
    for (let i = 0; i < Math.ceil(w / cell); i++) {
      const cx = (i + 0.5) * cell;
      const cy = (j + 0.5) * cell;
      const u = (cx - w / 2) / m;
      const v = (cy - h / 2) / m;
      const warp = fbm(u * 2.2 + t * 0.08, v * 2.2 - t * 0.06);
      const dist = Math.hypot(u - sx, v - sy);
      const rings = 0.5 + 0.5 * Math.sin(dist * 22 - t * (1.6 + level * 6) + warp * 4);
      const falloff = Math.exp(-dist * dist * (3.4 - level * 2.2));
      const field = rings * falloff * (0.55 + level * 0.9) + warp * 0.16;
      const vig = 1 - 0.55 * (1 - smoothstep(1.3, 0.2, Math.hypot(u, v)));
      const r = r1(Math.min(1, Math.max(0, field)) * 0.46 * cell * vig * (mask ? mask(cx, cy) : 1));
      if (r < 0.8) continue;
      d += `M${r1(cx - r)} ${r1(cy)}a${r} ${r} 0 1 0 ${r1(2 * r)} 0a${r} ${r} 0 1 0 ${r1(-2 * r)} 0`;
    }
  }
  return d;
}

/* ---------- Primitives ---------- */

const rect = (name, x, y, w, h, fill, extra = {}) => ({
  k: "rect",
  name,
  x,
  y,
  w,
  h,
  fill,
  ...extra,
});
const text = (name, x, y, value, size, o = {}) => ({
  k: "text",
  name,
  x,
  y,
  text: value,
  size,
  weight: o.weight ?? 700,
  family: o.mono ? "JetBrains Mono" : "Inter",
  color: o.color ?? C.ink,
  tracking: o.tracking ?? (o.mono ? 0.14 : -0.03),
  upper: !!o.mono,
});
const label = (name, x, y, value, color, size = 22) =>
  text(name, x, y, value, size, { mono: true, weight: 500, color });
/** Mono label on a solid pill: the card's main pop of colour. Ink on signal green is 15:1. */
function pill(name, x, y, value, { bg = C.signal, fg = C.ink, size = 20 } = {}) {
  const padX = size * 0.8;
  const padY = size * 0.45;
  const w = r1(value.length * size * 0.74 - size * 0.14 + 2 * padX);
  const h = r1(size * 1.2 + 2 * padY);
  return [
    rect(`${name} pill`, x, y, w, h, bg, { r: r1(h / 2) }),
    text(name, r1(x + padX), r1(y + padY), value, size, { mono: true, weight: 600, color: fg }),
  ];
}
const bloom = (cx, cy, r, color, opacity) => ({
  k: "ellipse",
  name: "Bloom",
  x: cx - r,
  y: cy - r,
  w: 2 * r,
  h: 2 * r,
  fill: color,
  fade: opacity,
});

/**
 * The Jack mark, from WiredMark in src/components/ui.tsx: a socket (`ink`) with a `signal` lead
 * plugged into it. Drawn in a 100×100 box and cropped to its visible area (2 19 90 62), `w` wide.
 * The gap around the lead is cut out of the socket, so the mark works on any background.
 */
export function mark(x, y, w, ink, signal, name = "Mark") {
  const s = w / 90;
  const px = (v) => r1(x + (v - 2) * s);
  const py = (v) => r1(y + (v - 19) * s);
  const n = (v) => r1(v * s);
  return [
    {
      // Socket: the r29 disc minus a rounded slot (r10) for the lead, so the gap is real.
      k: "path",
      name: `${name} / socket`,
      d: `M${px(34.78)} ${py(40)}A${n(29)} ${n(29)} 0 1 1 ${px(34.78)} ${py(60)}H${px(58)}A${n(10)} ${n(10)} 0 0 0 ${px(58)} ${py(40)}Z`,
      fill: ink,
    },
    {
      k: "path",
      name: `${name} / lead`,
      d: `M${px(10)} ${py(50)}H${px(58)}`,
      stroke: { color: signal, width: n(13), cap: "round" },
    },
  ];
}
const markHeight = (w) => (w / 90) * 62;
/** Mark centred on (cx, cy). */
const markAt = (cx, cy, w, ink, signal, name) =>
  mark(cx - w / 2, cy - markHeight(w) / 2, w, ink, signal, name);

/** Rounded tile with the mark: the favicon / app icon, also the centre of every card's dot field. */
function tile(
  cx,
  cy,
  size,
  { bg = C.ink, ink = C.inkText, signal = C.signal, radius = 0.22, markW = 0.62 } = {},
) {
  return [
    rect("Tile", cx - size / 2, cy - size / 2, size, size, bg, { r: r1(size * radius) }),
    ...markAt(cx, cy, size * markW, ink, signal),
  ];
}

/**
 * The mark on its own, no icon tile. The dots thin out around it (see `field`'s hole) and a soft
 * radial fade in the card's background colour sits under it, so there is no visible square.
 */
function bareMark(cx, cy, size, dark) {
  const r = size * 0.62;
  return [
    {
      k: "ellipse",
      name: "Mark clearing",
      x: cx - r,
      y: cy - r,
      w: 2 * r,
      h: 2 * r,
      fill: dark ? C.ink : C.paper,
      fade: 1,
      hold: 0.55,
    },
    ...markAt(cx, cy, size * 0.8, dark ? C.inkText : C.ink, C.signal),
  ];
}

/* ---------- Card templates (1200×630 unless noted) ---------- */

/** Dot field on the right, solid panel on the left for copy. Copy never touches the dots. */
function field({ w, h, dark, src, t, accent, panel = 640, dots, hole = 0 }) {
  const bg = dark ? C.ink : C.paper;
  return [
    rect("Background", 0, 0, w, h, bg),
    // Sized to fade out before the copy panel, so the panel never shows a cut edge.
    bloom(
      src[0],
      src[1],
      Math.min(Math.min(w, h) * 0.5, panel ? src[0] - panel : Infinity),
      accent,
      dark ? 0.34 : 0.6,
    ),
    {
      k: "path",
      name: "Halftone",
      d: halftone({
        w,
        h,
        src,
        t,
        // Dots fade out before the copy panel and, with `hole`, around the mark at `src`.
        mask: (x, y) =>
          (panel ? smoothstep(panel, panel + 140, x) : 1) *
          (hole ? smoothstep(hole, hole + 60, Math.hypot(x - src[0], y - src[1])) : 1),
      }),
      fill: dots ?? (dark ? accent : C.ink),
      opacity: dark ? 0.85 : 0.9,
    },
    ...(panel ? [rect("Copy panel", 0, 0, panel, h, bg)] : []),
  ];
}

/**
 * Promo-card background, "Print" (direction B in Penpot): flat ink, a green halftone that ramps
 * up from the copy panel to the right edge, no glow. The dots clear a circle around the mark.
 */
function printField({ src, t, dots = C.signal, ramp = [640, 1100], hole = 105 }) {
  const w = 1200;
  const h = 630;
  return [
    rect("Background", 0, 0, w, h, C.ink),
    {
      k: "path",
      name: "Halftone",
      d: halftone({
        w,
        h,
        src,
        t,
        mask: (x, y) =>
          smoothstep(ramp[0], ramp[1], x) *
          smoothstep(hole, hole + 50, Math.hypot(x - src[0], y - src[1])),
      }),
      fill: dots,
      opacity: 0.9,
    },
  ];
}

function siteCard() {
  const src = [900, 315];
  return {
    name: "OG / wired-in",
    w: 1200,
    h: 630,
    out: ["public/og/wired-in.png"],
    nodes: [
      ...printField({ src, t: 4.2 }),
      ...markAt(src[0], src[1], 160, C.inkText, C.signal),
      ...pill("URL", 64, 60, "wiredin.dev"),
      text("Wordmark", 58, 150, "wired-in", 120, { tracking: -0.06, color: C.inkText }),
      text("Line 1", 64, 330, "Applications and open-source", 40, {
        weight: 600,
        color: C.inkText,
      }),
      text("Line 2", 64, 380, "tools for everyday problems.", 40, {
        weight: 600,
        color: C.invMuted,
      }),
      label("Lineage", 64, 542, "Est. 2017 — From lovetaps", C.invMuted),
    ],
  };
}

function pageCard(slug, title, sub, t) {
  const src = [900, 315];
  const titleTop = 158;
  const subTop = titleTop + title.length * 96 + 22;
  return {
    name: `OG / ${slug}`,
    w: 1200,
    h: 630,
    out: [`public/og/${slug}.png`],
    nodes: [
      ...printField({ src, t }),
      ...markAt(src[0], src[1], 160, C.inkText, C.signal),
      ...markAt(92, 84, 56, C.inkText, C.signal, "Lockup mark"),
      text("Wordmark", 132, 58, "wired-in", 42, { tracking: -0.06, color: C.inkText }),
      ...title.map((line, i) =>
        text(`Title ${i + 1}`, 60, titleTop + i * 96, line, 96, {
          tracking: -0.055,
          color: C.inkText,
        }),
      ),
      ...sub.map((line, i) =>
        text(`Sub ${i + 1}`, 64, subTop + i * 42, line, 32, { weight: 600, color: C.invMuted }),
      ),
      ...pill("URL", 64, 526, slug === "legal" ? "wiredin.dev" : `wiredin.dev/${slug}`),
    ],
  };
}

function yapCard() {
  const src = [900, 315];
  return {
    name: "OG / yap",
    w: 1200,
    h: 630,
    out: ["public/og/yap.png"],
    nodes: [
      ...printField({ src, t: 5.1, dots: C.yapVolt }),
      {
        k: "svg",
        name: "yap icon",
        x: src[0] - 72,
        y: src[1] - 72,
        w: 144,
        h: 144,
        markup: YAP_SVG,
      },
      ...pill("Product", 64, 60, "wired-in / yap v1.0", { bg: C.yapVolt }),
      text("Name", 56, 118, "yap", 168, { tracking: -0.055, color: C.inkText }),
      text("Line 1", 64, 340, "Your microphone.", 48, { tracking: -0.04, color: C.inkText }),
      text("Line 2", 64, 396, "Your chain.", 48, { tracking: -0.04, color: C.invMuted }),
      label("Facts", 64, 542, "Windows 11 — Effects & VST3", C.invMuted),
    ],
  };
}

function cleanupCard() {
  const src = [900, 315];
  return {
    name: "OG / cleanup",
    w: 1200,
    h: 630,
    out: ["public/og/cleanup.png"],
    nodes: [
      ...printField({ src, t: 3.4 }),
      {
        k: "svg",
        name: "cleanup icon",
        x: src[0] - 72,
        y: src[1] - 72,
        w: 144,
        h: 144,
        markup: CLEANUP_SVG,
      },
      ...pill("Product", 64, 60, "wired-in / cleanup"),
      text("Name", 56, 128, "cleanup", 140, { tracking: -0.055, color: C.inkText }),
      text("Line 1", 64, 318, "See what will change before", 36, { weight: 600, color: C.inkText }),
      text("Line 2", 64, 362, "you remove an app", 36, { weight: 600, color: C.inkText }),
      text("Line 3", 64, 406, "or move files.", 36, { weight: 600, color: C.invMuted }),
      label("Facts", 64, 542, "Windows 11 — Open source — MIT", C.invMuted),
    ],
  };
}

function githubCard() {
  const src = [960, 320];
  return {
    name: "Social / GitHub preview",
    w: 1280,
    h: 640,
    out: ["brand/exports/github-social-preview.png"],
    nodes: [
      ...field({
        w: 1280,
        h: 640,
        dark: true,
        src,
        t: 4.6,
        accent: C.signal,
        panel: 640,
        hole: 105,
      }),
      ...bareMark(src[0], src[1], 210, true),
      ...pill("URL", 72, 66, "github.com/wiredincorp"),
      text("Wordmark", 66, 172, "wired-in", 112, { tracking: -0.06, color: C.inkText }),
      text("Line 1", 72, 340, "Applications and open-source", 40, {
        weight: 600,
        color: C.inkText,
      }),
      text("Line 2", 72, 390, "tools for everyday problems.", 40, {
        weight: 600,
        color: C.invMuted,
      }),
      label("Lineage", 72, 538, "wiredin.dev — Since 2017", C.invMuted),
    ],
  };
}

function discordBanner() {
  const w = 960;
  const h = 540;
  const src = [w / 2, h / 2];
  return {
    name: "Social / Discord server banner",
    w,
    h,
    out: ["brand/exports/discord-banner.png"],
    nodes: [
      ...field({ w, h, dark: true, src, t: 4.2, accent: C.signal, panel: 0, hole: 98 }),
      ...bareMark(src[0], src[1], 196, true),
    ],
  };
}

function discordSplash() {
  const w = 1920;
  const h = 1080;
  const src = [w / 2, h / 2];
  return {
    name: "Social / Discord invite splash",
    w,
    h,
    out: ["brand/exports/discord-invite-splash.png"],
    nodes: [
      ...field({ w, h, dark: true, src, t: 5.6, accent: C.signal, panel: 0, hole: 150 }),
      ...bareMark(src[0], src[1], 300, true),
      rect("Wordmark backing", 64, h - 176, 400, 112, C.ink, { r: 56 }),
      text("Wordmark", 104, h - 160, "wired-in", 64, { tracking: -0.06, color: C.inkText }),
      rect("URL backing", w - 400, h - 152, 336, 64, C.ink, { r: 32 }),
      label("URL", w - 368, h - 136, "wiredin.dev", C.invMuted, 26),
    ],
  };
}

/* ---------- Icons ---------- */

function icon(name, size, out, o = {}) {
  const c = size / 2;
  const full = o.fullBleed;
  return {
    name: `Icon / ${name}`,
    w: size,
    h: size,
    out,
    transparent: !full,
    nodes: full
      ? [
          rect("Background", 0, 0, size, size, o.bg ?? C.ink),
          ...markAt(c, c, size * (o.markW ?? 0.56), o.ink ?? C.inkText, o.signal ?? C.signal),
        ]
      : tile(c, c, size, o),
  };
}

/** 16px fills more of the tile so the socket and lead survive the downscale. */
function icon16() {
  return {
    name: "Icon / favicon 16",
    w: 16,
    h: 16,
    out: ["public/icons/favicon-16.png"],
    transparent: true,
    nodes: tile(8, 8, 16, { markW: 0.82 }),
  };
}

/* ---------- Brand sheet ---------- */

function brandSheet() {
  const w = 1600;
  const h = 1500;
  const nodes = [rect("Background", 0, 0, w, h, C.paper)];
  const section = (n, title, y) =>
    nodes.push(
      label(`${n} label`, 64, y, `${n} — ${title}`, C.muted, 18),
      rect(`${n} rule`, 64, y + 36, w - 128, 1, C.ink, { opacity: 0.14 }),
    );

  nodes.push(
    text("Title", 60, 56, "wired-in", 72, { tracking: -0.06 }),
    label("Subtitle", 64, 156, "Brand sheet — wiredin.dev — 2026", C.muted, 18),
  );

  // 01 Lockups
  section("01", "Lockups", 230);
  const box = (name, x, y, bw, bh, bg) =>
    nodes.push(
      rect(name, x, y, bw, bh, bg, {
        r: 20,
        stroke: bg === C.paper ? { color: "#D9D9D2", width: 1 } : undefined,
      }),
    );
  box("Lockup / wordmark paper", 64, 290, 340, 200, C.paper);
  nodes.push(text("Wordmark", 104, 358, "wired-in", 56, { tracking: -0.06 }));
  box("Lockup / wordmark ink", 428, 290, 340, 200, C.ink);
  nodes.push(
    ...markAt(428 + 64, 390, 60, C.inkText, C.signal, "Lockup mark"),
    text("Wordmark", 428 + 108, 362, "wired-in", 48, { tracking: -0.06, color: C.inkText }),
  );
  box("Lockup / horizontal", 792, 290, 400, 200, C.paper);
  nodes.push(
    ...markAt(792 + 40 + 36, 390, 72, C.ink, C.signal, "Lockup mark"),
    text("Wordmark", 792 + 136, 362, "wired-in", 48, { tracking: -0.06 }),
  );
  box("Lockup / mark", 1216, 290, 320, 200, C.paper);
  nodes.push(...markAt(1216 + 160, 390, 150, C.ink, C.signal, "Mark on paper"));

  // 02 Clear space
  section("02", "Clear space", 540);
  nodes.push(
    rect("Clear space", 78, 640, 252, 200, C.paper, {
      stroke: { color: C.ink, width: 1, dash: true },
    }),
    ...markAt(204, 740, 168, C.ink, C.signal, "Mark"),
    text("Rule", 384, 612, "Keep a quarter of the mark's width clear", 28, { weight: 600 }),
    text("Rule 2", 384, 650, "on every side.", 28, { weight: 600, color: C.muted }),
    label("Minimum", 384, 712, "Min size — 16 px icon / 96 px wordmark", C.muted, 16),
    label("Favicon", 384, 744, "16px icon enlarges the mark", C.muted, 16),
  );

  // 03 Palette
  section("03", "Palette", 920);
  const swatches = [
    ["Paper", C.paper, "#f7f7f2", "Background", C.ink],
    ["Ink", C.ink, "#0a0a0a", "Text — 19.1:1", C.inkText],
    ["Muted", C.muted, "#55554f", "Secondary — 6.98:1", C.inkText],
    ["Signal", C.signal, "#00ff88", "On ink only", C.ink],
    ["Signal ink", C.signalInk, "#00703f", "Small text — 5.77:1", C.inkText],
    ["yap volt", C.yapVolt, "#a6ff00", "yap only", C.ink],
  ];
  swatches.forEach(([name, fill, hex, role, fg], i) => {
    const x = 64 + i * 250;
    nodes.push(
      rect(`Swatch / ${name}`, x, 980, 226, 180, fill, {
        r: 16,
        stroke: fill === C.paper ? { color: "#D9D9D2", width: 1 } : undefined,
      }),
      text(`${name} name`, x + 20, 1000, name, 24, { weight: 700, color: fg }),
      label(`${name} hex`, x + 20, 1100, hex, fg, 16),
      label(`${name} role`, x + 20, 1176, role, C.muted, 13),
    );
  });

  // 04 Type
  section("04", "Type", 1230);
  nodes.push(
    text("Inter specimen", 60, 1290, "Inter Bold Aa", 64, { tracking: -0.06 }),
    label("Inter note", 64, 1380, "Inter Variable — wordmark & headings, −0.06em", C.muted, 16),
    text("Mono specimen", 760, 1300, "N° 2026 — EST. 2017", 40, {
      mono: true,
      weight: 500,
      tracking: 0.14,
    }),
    label("Mono note", 760, 1380, "JetBrains Mono Variable — labels, +0.14em, caps", C.muted, 16),
  );
  return { name: "Brand / Sheet", w, h, out: ["brand/exports/brand-sheet.png"], nodes };
}

/** Do / don't: copy on a solid panel beside the dots, never on the dots; flat solid buttons only. */
function brandDos() {
  const w = 1600;
  const h = 560;
  const nodes = [rect("Background", 0, 0, w, h, C.paper)];
  nodes.push(
    label("05 label", 64, 48, "05 — Do / Don't", C.muted, 18),
    rect("05 rule", 64, 84, w - 128, 1, C.ink, { opacity: 0.14 }),
  );
  const panel = (i, ok, caption) => {
    const x = 64 + i * 376;
    nodes.push(
      rect(`Example ${i + 1}`, x, 120, 344, 300, C.paper, {
        r: 20,
        stroke: { color: "#D9D9D2", width: 1 },
      }),
      label(`Verdict ${i + 1}`, x, 444, ok ? "Do" : "Don't", ok ? C.signalInk : C.ink, 18),
      text(`Caption ${i + 1}`, x, 476, caption, 20, { weight: 600, color: C.muted }),
    );
    return x;
  };
  const dots = (x, y, bw, bh, srcX) => ({
    k: "path",
    name: "Halftone",
    d: halftone({ w: bw, h: bh, cell: 10, src: [srcX, bh / 2], t: 4.2 }).replace(
      /M(-?[\d.]+) (-?[\d.]+)/g,
      (_, a, b) => `M${r1(+a + x)} ${r1(+b + y)}`,
    ),
    fill: C.ink,
    opacity: 0.9,
  });
  let x = panel(0, true, "Copy on a solid panel");
  nodes.push(
    dots(x + 1, 121, 342, 298, 300),
    rect("Panel", x + 24, 300, 200, 96, C.paper, { r: 12 }),
    text("Copy", x + 40, 318, "Applications", 26),
    text("Copy 2", x + 40, 352, "& open source", 26, { color: C.muted }),
  );
  x = panel(1, false, "Copy straight on the dots");
  nodes.push(
    dots(x + 1, 121, 342, 298, 170),
    text("Copy", x + 40, 318, "Applications", 26),
    text("Copy 2", x + 40, 352, "& open source", 26, { color: C.muted }),
  );
  x = panel(2, true, "Flat, solid pill buttons");
  nodes.push(
    rect("Button", x + 72, 238, 200, 56, C.ink, { r: 28 }),
    text("Button label", x + 112, 252, "Visit cleanup", 18, { weight: 500, color: C.paper }),
  );
  x = panel(3, false, "Glassy, translucent buttons");
  nodes.push(
    dots(x + 1, 121, 342, 298, 170),
    rect("Glass button", x + 72, 238, 200, 56, "#FFFFFF", {
      r: 28,
      opacity: 0.35,
      stroke: { color: "#FFFFFF", width: 1 },
    }),
    text("Button label", x + 112, 252, "Visit cleanup", 18, { weight: 500, color: C.ink }),
  );
  return { name: "Brand / Do & don't", w, h, out: ["brand/exports/brand-dos-donts.png"], nodes };
}

export function designs() {
  return [
    siteCard(),
    pageCard(
      "community",
      ["Community"],
      ["From lovetaps and movement", "servers to cleanup, yap", "and open source."],
      3.6,
    ),
    pageCard(
      "careers",
      ["Build", "with us"],
      ["Collaboration, applications", "and open-source software."],
      4.8,
    ),
    pageCard(
      "support",
      ["Support"],
      ["Help with cleanup for Windows,", "wired-in projects and", "community servers."],
      5.4,
    ),
    pageCard("legal", ["Legal"], ["Privacy, website terms,", "cookies and copyright."], 2.9),
    yapCard(),
    cleanupCard(),
    githubCard(),
    discordBanner(),
    discordSplash(),
    icon("favicon 32", 32, ["public/icons/favicon-32.png"]),
    icon16(),
    icon("apple-touch 180", 180, ["public/apple-touch-icon.png"], { fullBleed: true, markW: 0.56 }),
    icon("any 192", 192, ["public/icons/icon-192.png"]),
    icon("any 512", 512, ["public/icons/icon-512.png"]),
    icon("maskable 192", 192, ["public/icons/icon-maskable-192.png"], { fullBleed: true }),
    icon("maskable 512", 512, ["public/icons/icon-maskable-512.png"], { fullBleed: true }),
    icon("light 512", 512, ["brand/exports/icon-light-512.png"], {
      bg: C.paper,
      ink: C.ink,
      signal: C.signal,
    }),
    brandSheet(),
    brandDos(),
  ];
}
