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

const suffix = " | wired-in";

/** Link-preview cards (1200×630), designed in Penpot (see brand/README.md). */
export const cards = {
  site: {
    src: "/og/wired-in.png",
    alt: "wired-in: applications and open-source tools. From lovetaps, since 2017. wiredin.dev",
    width: 1200,
    height: 630,
  },
  community: {
    src: "/og/community.png",
    alt: "wired-in Community: from lovetaps and movement servers to cleanup, yap and open source.",
    width: 1200,
    height: 630,
  },
  careers: {
    src: "/og/careers.png",
    alt: "wired-in Build with us: collaboration, applications and open-source software.",
    width: 1200,
    height: 630,
  },
  support: {
    src: "/og/support.png",
    alt: "wired-in Support: help with cleanup for Windows, wired-in projects and community servers.",
    width: 1200,
    height: 630,
  },
  legal: {
    src: "/og/legal.png",
    alt: "wired-in Legal: privacy, website terms, cookies and copyright.",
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
    title: "wired-in | Applications, solutions & open source",
    description: site.description,
    image: cards.site,
    ...lazyPage("src/pages/Home.tsx", () => import("@/pages/Home")),
  },
  {
    path: "/community",
    title: `Community${suffix}`,
    description:
      "The people behind wired-in. From lovetaps and movement servers to cleanup, yap and open-source software.",
    image: cards.community,
    ...lazyPage("src/pages/Community.tsx", () => import("@/pages/Community")),
  },
  {
    path: "/careers",
    title: `Build with us${suffix}`,
    description:
      "Build with wired-in. We welcome developers, designers, and anyone interested in collaborating on applications and open-source software.",
    image: cards.careers,
    ...lazyPage("src/pages/Careers.tsx", () => import("@/pages/Careers")),
  },
  {
    path: "/support",
    title: `Support${suffix}`,
    description:
      "Get help with cleanup for Windows, other wired-in projects, and our Minecraft and Counter-Strike 2 community servers. Report bugs or ask questions.",
    image: cards.support,
    ...lazyPage("src/pages/Support.tsx", () => import("@/pages/Support")),
  },
  {
    path: "/privacy",
    title: `Privacy${suffix}`,
    description:
      "How the wired-in website handles visitor information: no accounts, no cookies set by the site, aggregate analytics, and what happens when you contact us.",
    image: cards.legal,
    ...lazyPage("src/pages/Privacy.tsx", () => import("@/pages/Privacy")),
  },
  {
    path: "/terms",
    title: `Website terms${suffix}`,
    description:
      "Terms for using the wired-in website, plus how our applications and open-source projects are offered, with history notes and external links.",
    image: cards.legal,
    ...lazyPage("src/pages/Terms.tsx", () => import("@/pages/Terms")),
  },
  {
    path: "/cookies",
    title: `Cookies & storage${suffix}`,
    description:
      "Cookies and browser storage on the wired-in website: the site sets no cookies, and your theme choice stays in your own browser.",
    image: cards.legal,
    ...lazyPage("src/pages/Cookies.tsx", () => import("@/pages/Cookies")),
  },
  {
    path: "/dmca",
    title: `Copyright inquiries${suffix}`,
    description:
      "Contact wired-in about content permissions or copyright concerns on this website, and find out how licenses work for our open-source software.",
    image: cards.legal,
    ...lazyPage("src/pages/Dmca.tsx", () => import("@/pages/Dmca")),
  },
];

export const notFound: PageRoute = {
  path: "*",
  title: `Page not found${suffix}`,
  description: "This page doesn’t exist. Head back to wired-in to find our projects and community.",
  image: cards.site,
  ...lazyPage("src/pages/NotFound.tsx", () => import("@/pages/NotFound")),
};

export function pageFor(pathname: string) {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return pages.find((p) => p.path === normalized) ?? notFound;
}
