/*
 * Builds brand/spec.mjs boards in Penpot. Paste spec.mjs (minus `export`) and then this file into
 * the Penpot MCP plugin (execute_code); call `await buildAll()`.
 * Each board gets a PNG export preset, so it can also be exported from Penpot's UI.
 */

const PAGES = [
  ["Promo cards", (d) => d.name.startsWith("OG /")],
  ["Social", (d) => d.name.startsWith("Social /")],
  ["Icons", (d) => d.name.startsWith("Icon /")],
  ["Brand sheet", (d) => d.name.startsWith("Brand /")],
];

function fontFor(family) {
  // findByName is fuzzy ("Inter" can return "Inter Tight"), so match the exact name.
  const font = penpot.fonts.all.find((f) => f.name === family);
  if (!font) throw new Error(`Penpot is missing the font ${family}`);
  return font;
}

function paint(shape, n) {
  if (n.fill) shape.fills = [{ fillColor: n.fill, fillOpacity: 1 }];
  else shape.fills = [];
  shape.strokes = n.stroke
    ? [
        {
          strokeColor: n.stroke.color,
          strokeOpacity: 1,
          strokeWidth: n.stroke.width,
          strokeStyle: n.stroke.dash ? "dashed" : "solid",
          strokeAlignment: n.k === "path" ? "center" : "inner",
          strokeCapStart: n.stroke.cap === "round" ? "round" : undefined,
          strokeCapEnd: n.stroke.cap === "round" ? "round" : undefined,
        },
      ]
    : [];
  if (n.opacity != null) shape.opacity = n.opacity;
}

function nodeShape(n) {
  switch (n.k) {
    case "rect": {
      const s = penpot.createRectangle();
      s.resize(n.w, n.h);
      paint(s, n);
      if (n.r) s.borderRadius = n.r;
      return s;
    }
    case "ellipse": {
      const s = penpot.createEllipse();
      s.resize(n.w, n.h);
      s.fills = [
        {
          fillColorGradient: {
            type: "radial",
            startX: 0.5,
            startY: 0.5,
            endX: 0.5,
            endY: 1,
            width: 1,
            stops: [
              { color: n.fill, opacity: n.fade, offset: 0 },
              ...(n.hold ? [{ color: n.fill, opacity: n.fade, offset: n.hold }] : []),
              { color: n.fill, opacity: 0, offset: 1 },
            ],
          },
        },
      ];
      return s;
    }
    case "path": {
      const s = penpot.createPath();
      s.content = n.d;
      paint(s, n);
      return s;
    }
    case "text": {
      const s = penpot.createText(n.text);
      const font = fontFor(n.family);
      const variant =
        font.variants.find(
          (v) => String(v.fontWeight) === String(n.weight) && v.fontStyle === "normal",
        ) ?? font.variants[0];
      font.applyToText(s, variant);
      s.fontSize = String(n.size);
      s.lineHeight = "1.2";
      s.letterSpacing = String(Math.round(n.size * n.tracking * 100) / 100);
      if (n.upper) s.textTransform = "uppercase";
      s.fills = [{ fillColor: n.color, fillOpacity: 1 }];
      s.growType = "auto-width";
      return s;
    }
    case "svg":
      // Sized in buildBoard, once it is placed on the board.
      return penpot.createShapeFromSvg(n.markup);
  }
}

async function buildBoard(d, x, y) {
  const board = penpot.createBoard();
  board.name = d.name;
  board.resize(d.w, d.h);
  board.x = x;
  board.y = y;
  board.fills = [];
  board.clipContent = true;
  board.exports = [{ type: "png", scale: 1, suffix: "" }];
  board.setPluginData("out", JSON.stringify(d.out));
  for (const n of d.nodes) {
    const s = nodeShape(n);
    s.name = n.name;
    board.appendChild(s);
    if (n.k === "path") {
      // Path data is in board coordinates; Penpot placed it at the page origin, so shift it over.
      s.x += x;
      s.y += y;
    } else {
      s.x = x + n.x;
      s.y = y + n.y;
    }
    if (n.k === "svg") {
      s.resize(n.w, n.h);
      await penpot.waitForLayoutUpdate();
      s.x = x + n.x;
      s.y = y + n.y;
    }
  }
  return board;
}

export async function buildAll() {
  const all = designs();
  const result = [];
  for (const [pageName, test] of PAGES) {
    let page = penpotUtils.getPageByName(pageName);
    if (!page) {
      page = penpot.createPage();
      page.name = pageName;
    }
    await penpot.openPage(page);
    let x = 0;
    for (const d of all.filter(test)) {
      const board = await buildBoard(d, x, 0);
      result.push({ page: pageName, id: board.id, name: d.name });
      x += d.w + 120;
    }
  }
  return result;
}
