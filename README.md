# (wired-in)

The website for wired-in, an independent tech collective building applications,
practical software solutions, and free, open-source software.

Our roots are in lovetaps, a group of Counter-Strike movement players formed in
2017. The site covers our software projects, community servers, and the 2020
Reddit post about flashboosting. The collective’s account puts monthly players
on the original Counter-Strike servers at 10,000.

## Develop

Use Bun 1.3.14 and Node.js 22.13+ (22.x), or Node.js 24+.

```sh
bun install --frozen-lockfile
bun run dev
```

Open http://localhost:3000. The development server binds to all interfaces for
local device previews. No environment variables or Discord bot token are needed.

```sh
bun run lint       # ESLint, including React and accessibility rules
bun run typecheck  # Generate Next.js route types and check TypeScript
bun run build      # Production build
bun run check      # All three checks
bun run start      # Serve an existing production build
```

Bun is the package manager; `bun.lock` is the authoritative lockfile. To update
all direct dependencies to their latest stable releases, use `bun update --latest`
and run the checks above. Dependency changes should be reviewed for compatibility.

## Stack and structure

- Next.js App Router and React Server Components
- React, strict TypeScript, Tailwind CSS 4 and custom CSS
- TypeScript 7 for CLI checks, alongside Microsoft’s TypeScript 6 compatibility
  API for Next.js and ESLint. The check script calls the TypeScript 7 executable
  explicitly to avoid competing compiler binaries.
- Small client components for navigation, theme selection and address copying
- Vercel Web Analytics, active when enabled on the deployment
- Local logos and a product screenshot, SVG icons; no remote
  font or image dependencies

```text
src/app/                    Routes, shared root layout, styles, sitemap and robots
src/components/layout/      Shared header, footer and content-page layout
src/components/common/      Local SVG icons
src/lib/site.ts              Site identity, contact details, links and navigation
```

The homepage features cleanup, the current Minecraft and Counter-Strike 2
community servers, the lovetaps story, open-source work, and contact. Shared pages cover community,
support, collaboration, privacy, terms, cookies and copyright.

Email links open the visitor's email client; product and community links open
their respective websites. The server address has a copy button with a manual
fallback if clipboard access is unavailable. No live server availability is
claimed. The website has no contact-form backend, accounts, payments, file
uploads, or external server polling.

## Content and design

The design uses an open Swiss grid, system typography, generous spacing, and
existing project images without decorative frames or section dividers. Dark is
the default theme; a visible header control switches between dark and light.
The preference is saved locally as `wired-in-theme` and shared across pages
and browser tabs. Both themes support reduced motion. The origins card uses
`public/assets/images/bgoffice2.webp` as its background and
`public/assets/images/cs2.webp` beside the lovetaps caption.

Cleanup information comes from its [website](https://cleanup-wiredin.vercel.app/)
and [public repository](https://github.com/wiredincorp/cleanup). The featured
image shows the interactive web preview in dark mode with sample data.
The original app logo and its MIT license are stored in `public/assets/brand/`.

Cleanup is a Windows 11 x64 preview. Link to its website for downloads and current
release information instead of pinning executable download URLs here. The source
is MIT licensed. Undo applies to eligible file moves, not application uninstalls.
The GitHub organization is `wiredincorp`.

Update the public origin, shared links and Minecraft address in `src/lib/site.ts`.
`wiredin.gg` is the existing configured origin. The sitemap and metadata use that
same origin. Minecraft uses `mc.etebong.com`; CS2 uses
`cs.etebong.com:24044` and is marked under maintenance, as confirmed by the owner.
Server details are linked at https://etebong.com/servers. These labels are
editorial information, not automated availability readings. Version and access
questions go to the community Discord.

## Deployment

The site can be deployed to a Next.js-compatible host such as Vercel. No
production deployment is required for local development. Deployment settings and
live analytics delivery need verification on the actual host.

## Historical references

- [lovetaps on Steam](https://steamcommunity.com/groups/lovetaps)
- [The flashboosting Reddit post](https://www.reddit.com/r/GlobalOffensive/comments/fv9d3m/so_i_added_flashboosting_on_my_csgo_server/)

Original website layout and initial design: shie. The 2026 refocus features current software work alongside the collective’s roots.

## Dependency verification

A fresh frozen-lockfile install, lint, TypeScript 7 CLI check, and production
build were verified during the 2026 refocus. The browser checks covered desktop
and mobile layouts, navigation, all content routes, the 404 page, the sitemap,
robots and social preview image.

The production dependency audit is clean as of October 23, 2026. The full audit
still reports [GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm)
in `braces`, through Next.js's ESLint plugin's development dependency chain. The
advisory currently lists no patched version; no speculative dependency override
is applied.
