# wired-in website (`wi_web`)

Static marketing and collective site for wired-in (Vite 8 + React 19 + Bun 1.3.14 + TypeScript 7 + Tailwind CSS 4 + Biome 2 + SSR prerender).

## Workflow gates

- Max 3 active fronts. Every brief states: **tier / machine / proof / report**.
- Report format: `Done / evidence artifacts / numbers / leftovers / one decision or none`.
- Lane routing: cheap lane for docs, Opus for implementation, Astra for design/review/3D.
- Preference order: architecture > types/lints/tests > prose. If the same mistake happens twice, propose a deterministic check instead of adding more prose.
- Review artifacts (rendered preview, OG tags, screenshots), not diffs alone.

## Commands

```sh
bun install --frozen-lockfile
bun run lint        # Biome lint + format check (fast loop)
bun run typecheck   # TypeScript 7 --noEmit (fast loop)
bun run build       # Client + SSR + scripts/prerender.ts (route/meta/content gate)
bun run check       # lint + typecheck + build
bun run preview     # Serve dist/ on :4173
bun run brand       # Re-render OG cards/icons from brand/spec.mjs
```

## Proof

- Docs-only: `git status --short`, `git diff --stat`, `git diff --check`.
- Code/content: `bun run lint` + `bun run typecheck` while iterating, `bun run build` before handoff.
- Route/OG/UI changes: check rendered output in `bun run preview` (screenshot and/or `curl -s http://127.0.0.1:4173/<route>` verifying `og:*`, `twitter:*`, and canonical tags).

## Stop lines

- Never print or commit secrets (`DISCORD_BOT_TOKEN` stays server-side).
- Do not change `vercel.json`, `brand/render.ts`, or prerender architecture unless asked.
- Never claim `yap` preview/URL is live while `README.md` still notes placeholders.
- Keep `bun.lock` authoritative; no parallel ESLint/Prettier config.

## Deterministic-check follow-ups (not yet implemented)

- `.github/` currently has only issue templates; add a lightweight CI workflow running `bun run lint && bun run typecheck && bun run build` on PRs.
- Assert during `scripts/prerender.ts` that every `public/og/*.png` referenced by `src/routes.tsx` exists.
