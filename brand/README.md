# wired-in brand assets

Every promo card, social image and icon is defined once in [`spec.mjs`](spec.mjs) as plain data:
rectangles, text runs, the wired-in mark (a rounded W with a green terminal) and a halftone dot field. The halftone is a frozen frame of
the site's shader (`src/components/HalftoneField.tsx`), ported to JS.

Two renderers read that spec:

- [`penpot.mjs`](penpot.mjs) builds the boards in the Penpot file **wired-in — Brand & promo**
  (pages: Promo cards, Social, Icons, Brand sheet). Each board has a PNG export preset. Paste
  `spec.mjs` and `penpot.mjs` (without the `export` keywords) into the Penpot MCP plugin and run
  `await buildAll()`.
- [`render.ts`](render.ts) screenshots the same boards with headless Chromium and the site's own
  font files, then palette-compresses the opaque ones. Run `bun run brand` to regenerate everything,
  or `bun run brand og/yap` for one board. It needs `chromium` and ImageMagick (`magick`).

Change a card in `spec.mjs` and both outputs stay identical.

Penpot's export currently swaps the text to its default font (Source Sans Pro), even though the
boards are set to Inter and JetBrains Mono and look right on the canvas. Until that's fixed, the
PNGs in `public/` and `brand/exports/` come from `render.ts`, which uses the same spec and the
site's own font files.

## Outputs

| File                                                          | Size       | Use                                                                              |
| ------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------- |
| `public/og/wired-in.png`                                      | 1200×630   | `/` and the 404: `og:image` and `twitter:image`                                  |
| `public/og/community.png`, `careers.png`, `support.png`       | 1200×630   | Those routes                                                                     |
| `public/og/legal.png`                                         | 1200×630   | `/privacy`, `/terms`, `/cookies`, `/dmca`                                        |
| `public/og/yap.png`, `cleanup.png`                            | 1200×630   | Product cards. Referenced from the home page JSON-LD. Use them in release posts. |
| `public/favicon.svg`, `public/favicon.ico`                    | 64 / 16+32 | Browser tabs                                                                     |
| `public/icons/favicon-16.png`, `favicon-32.png`               | 16, 32     | Also packed into `favicon.ico`. The 16px tile uses a larger mark.                |
| `public/apple-touch-icon.png`                                 | 180        | iOS home screen. Full bleed, because iOS rounds it.                              |
| `public/icons/icon-192.png`, `icon-512.png`                   | 192, 512   | Web manifest, `purpose: any`                                                     |
| `public/icons/icon-maskable-192.png`, `icon-maskable-512.png` | 192, 512   | Web manifest, `purpose: maskable`. The mark sits inside the 80% safe zone.       |
| `brand/exports/github-social-preview.png`                     | 1280×640   | Upload under GitHub repo → Settings → Social preview                             |
| `brand/exports/discord-banner.png`                            | 960×540    | Discord server banner (Server Settings → Overview)                               |
| `brand/exports/discord-invite-splash.png`                     | 1920×1080  | Discord invite background (needs boost level 1)                                  |
| `brand/exports/icon-light-512.png`                            | 512        | Light icon for light backgrounds (press, slides)                                 |
| `brand/exports/brand-sheet.png`, `brand-dos-donts.png`        | 1600 wide  | Lockups, clear space, palette, type, do and don't                                |

## Rules the designs follow

- Copy always sits on a solid panel, never on the dots. Buttons are flat and solid.
- Text contrast: ink on paper is 19.1:1, muted `#4d5853` on paper is 6.89:1, `#9aa5a0` on ink
  is 7.79:1, and yap muted `#5a5a54` is 6.46:1. Signal green `#00ff88` is used only on ink, or as
  a non-text glow.
