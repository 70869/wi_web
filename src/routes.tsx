import { type ComponentType, lazy } from "react";
import { site } from "@/lib/site";

export type OgImage = {
  /** Path under public/, made absolute on https://wiredin.dev in the head tags. */
  src: string;
  alt: string;
  width: number;
  height: number;
};

export type PageRoute = {
  path: string;
  title: string;
  description: string;
  image: OgImage;
  Component: ComponentType;
  /** The route module, as named in Vite's build manifest; the prerender modulepreloads its chunks. */
  source: string;
  /** Resolves once the route's chunk is loaded, so hydration and prerender never suspend. */
  preload: () => Promise<void>;
};

const prefix = "wired-in ";

/** Link-preview cards (1200×630): the mark and one tag, nothing the embed text already says. See brand/README.md. */
export const cards = {
  site: {
    src: "/og/wired-in.png",
    alt: "The wired-in mark in a field of green dots. Est. 2017.",
    width: 1200,
    height: 630,
  },
  community: {
    src: "/og/community.png",
    alt: "The wired-in mark in a field of green dots. Community.",
    width: 1200,
    height: 630,
  },
  careers: {
    src: "/og/careers.png",
    alt: "The wired-in mark in a field of green dots. Careers.",
    width: 1200,
    height: 630,
  },
  support: {
    src: "/og/support.png",
    alt: "The wired-in mark in a field of green dots. Support.",
    width: 1200,
    height: 630,
  },
  legal: {
    src: "/og/legal.png",
    alt: "The wired-in mark in a field of green dots. Legal.",
    width: 1200,
    height: 630,
  },
  cleanup: {
    src: "/og/cleanup.png",
    alt: "cleanup by wired-in: review app removals and organize folders on Windows 11. Open source, MIT.",
    width: 1200,
    height: 630,
  },
  yap: {
    src: "/og/yap.png",
    alt: "yap by wired-in: a native Windows 11 microphone processor. Chain effects and VST3 plugins.",
    width: 1200,
    height: 630,
  },
} satisfies Record<string, OgImage>;

/**
 * A route component split into its own chunk. Once `preload` has resolved, the component
 * renders synchronously (no Suspense fallback), which the prerender and hydration rely on.
 */
function lazyPage(source: string, load: () => Promise<{ default: ComponentType }>) {
  let loaded: ComponentType | undefined;
  const preload = () =>
    load().then((module) => {
      loaded = module.default;
    });
  const Lazy = lazy(load);
  // biome-ignore lint/correctness/noComponentHookFactories: runs once per route at module scope, never during render.
  function Page() {
    const Component = loaded ?? Lazy;
    return <Component />;
  }
  return { Component: Page, preload, source };
}

/** Every route, with the head tags the prerender step writes into its static HTML. */
export const pages: PageRoute[] = [
  {
    path: "/",
    title: "wired-in",
    description: site.description,
    image: cards.site,
    ...lazyPage("src/pages/Home.tsx", () => import("@/pages/Home")),
  },
  {
    path: "/community",
    title: `${prefix}community`,
    description: "the people behind it. from lovetaps to now.",
    image: cards.community,
    ...lazyPage("src/pages/Community.tsx", () => import("@/pages/Community")),
  },
  {
    path: "/careers",
    title: `${prefix}careers`,
    description: "if you make things, we should talk.",
    image: cards.careers,
    ...lazyPage("src/pages/Careers.tsx", () => import("@/pages/Careers")),
  },
  {
    path: "/support",
    title: `${prefix}support`,
    description: "help with cleanup, our projects and the servers.",
    image: cards.support,
    ...lazyPage("src/pages/Support.tsx", () => import("@/pages/Support")),
  },
  {
    path: "/privacy",
    title: `${prefix}privacy`,
    description: "no accounts. no cookies. what happens when you write to us.",
    image: cards.legal,
    ...lazyPage("src/pages/Privacy.tsx", () => import("@/pages/Privacy")),
  },
  {
    path: "/terms",
    title: `${prefix}terms`,
    description: "the rules for this site and the things we make.",
    image: cards.legal,
    ...lazyPage("src/pages/Terms.tsx", () => import("@/pages/Terms")),
  },
  {
    path: "/cookies",
    title: `${prefix}cookies`,
    description: "this site sets no cookies. your theme stays in your browser.",
    image: cards.legal,
    ...lazyPage("src/pages/Cookies.tsx", () => import("@/pages/Cookies")),
  },
  {
    path: "/dmca",
    title: `${prefix}copyright`,
    description: "copyright, permissions and how our licenses work.",
    image: cards.legal,
    ...lazyPage("src/pages/Dmca.tsx", () => import("@/pages/Dmca")),
  },
];

export const notFound: PageRoute = {
  path: "*",
  title: `${prefix}not found`,
  description: "nothing here.",
  image: cards.site,
  ...lazyPage("src/pages/NotFound.tsx", () => import("@/pages/NotFound")),
};

export function pageFor(pathname: string) {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return pages.find((p) => p.path === normalized) ?? notFound;
}
