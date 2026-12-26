# wired-in

The website for wired-in, an independent software collective building
applications and free, open-source software, including cleanup and yap for
Windows. Our roots are in lovetaps, a group of Counter-Strike movement players
formed in 2017.

Live at https://wiredin.dev.

## Develop

Use Bun 1.4+ (older versions cannot read `bun.lock`).

```sh
bun install --frozen-lockfile
bun run dev        # http://localhost:5173, bound to 0.0.0.0 for device previews
```

```sh
bun run lint       # Biome (lint + format check)
bun run format     # Biome, writing fixes
bun run typecheck  # TypeScript 7
bun run build      # Client build, SSR build, then prerender every route
bun run preview    # Serve dist/ on :4173
bun run check      # lint + typecheck + build
bun run brand      # Re-render OG cards, icons and social images from brand/spec.mjs
```

## Stack

- Vite + React 19 + Bun, TypeScript, Tailwind CSS 4
- `react-router` for routes; `scripts/prerender.ts` renders each route to static
  HTML at build (`dist/<route>/index.html` and `dist/<route>.html`), plus
  `404.html` and `sitemap.xml`. The client hydrates only markup rendered for the
  current URL (`data-route` on `#root`).
- `motion` for scroll storytelling, Lenis for smooth scrolling
- A character-grid field (`src/components/AsciiField.tsx`) behind the hero and contact copy
- three.js for the decorative scenes: the story agent, the creeper and the contact stage
  (`src/lib/*Scene.ts`), each loaded by `SceneBox` only once the visitor scrolls near it
- Archivo Variable (a free, self-hosted stand-in for Acumin Variable Concept) and JetBrains Mono
  Variable from Fontsource; the brand renderer (`brand/render.ts`) still sets its images in Inter
- Vercel Web Analytics (production only, see `/privacy`)

```text
index.html                 Icons, manifest, no-flash theme script, <!--head-tags--> slot
scripts/prerender.ts       Static HTML for every route (head tags, JSON-LD, route preloads), sitemap
src/lib/meta.ts            Per-route canonical, Open Graph, Twitter tags and JSON-LD
brand/                     Promo cards, icons and brand sheet, one spec for Penpot and PNG (see brand/README.md)
vercel.json                Static build with Bun, clean URLs, cache headers
src/routes.tsx             Routes with their titles and descriptions
src/lib/site.ts            Site identity, links, server addresses
src/lib/theme.ts           Theme store + View Transitions circular reveal
src/lib/scroll.tsx         Lenis provider, anchor scrolling
src/sections/              Home page sections
src/pages/                 Content pages and 404
src/components/            Nav, footer, shader, theme switch, shared UI
```

## Link previews

Each route in `src/routes.tsx` names a 1200×630 card from `public/og/`. The prerender writes
`og:*`, `twitter:card=summary_large_image`, the canonical link and JSON-LD into that route's
static HTML, with absolute URLs on https://wiredin.dev. `HeadSync` (`src/App.tsx`) applies the
same tags on client navigation. The 404 page gets `noindex` and no canonical link.

To check a card, build, run `bun run preview`, then open
`http://127.0.0.1:4173/og/<card>.png`, or view the tags with `curl -s http://127.0.0.1:4173/careers | grep -E 'og:|twitter:'`.
After deploying, paste a URL into Discord, or use opengraph.xyz or the X Card Validator.

## Deploy

Vercel builds with `vercel.json`: `framework: null`, `bun install --frozen-lockfile`,
`bun run build`, output `dist/`. The prerender step runs on Bun. If the Vercel project still has
the old Next.js preset in its dashboard settings, `vercel.json` overrides it. Hashed build output
lives in `/static/` and is cached as immutable.

`DISCORD_BOT_TOKEN` is read only by the two server functions: `api/avatar.ts` (the roster's
pictures) and `api/discord-presence.ts` (the contact animation's online usernames). Store it in
Vercel as a **Sensitive** variable for Production, never with a `VITE_` prefix and never in the
repo; a changed value only takes effect on the next deployment. If `/api/avatar` answers 503 the
variable is missing; 502 with "DISCORD_BOT_TOKEN was rejected" in the logs means it was reset.

For the usernames, add
that bot to the community Discord and enable **Presence Intent** on its Bot page
in the Discord Developer Portal. The website caches the online usernames of
human members for up to 10 minutes.

## Themes

Light and dark, defaulting to the system setting. The choice is saved in
`localStorage` as `wired-in-theme`; an inline script in `index.html` applies it
before first paint and updates `<meta name="theme-color">`. Switching uses a
circular reveal from the toggle (View Transitions API), instant where
unsupported or with reduced motion.

## Content notes

- yap's site URL in `src/lib/site.ts` is a placeholder.
- yap's screenshot is expected at `public/assets/images/yap-preview.png`
  (1164×752). Until it exists, the yap block shows its icon on a `#F7F7F2` panel.
- Server labels are editorial, not live availability readings. CS2 is marked
  under maintenance.

## Historical references

- [lovetaps on Steam](https://steamcommunity.com/groups/lovetaps)
- [The flashboosting Reddit post](https://www.reddit.com/r/GlobalOffensive/comments/fv9d3m/so_i_added_flashboosting_on_my_csgo_server/)

Original website layout and initial design: shie.
