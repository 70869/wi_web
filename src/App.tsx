import { LazyMotion, MotionConfig } from "motion/react";
import { Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router";
import { Footer } from "@/components/Footer";
import { Nav } from "@/components/Nav";
import { ScrollProgress } from "@/components/ScrollFx";
import { ScrollManager } from "@/components/ScrollManager";
import { headTags } from "@/lib/meta";
import { SmoothScroll } from "@/lib/scroll";
import { watchSystemTheme } from "@/lib/theme";
import { notFound, pageFor, pages } from "@/routes";

/** Keeps the head tags the prerender wrote (title, description, canonical, OG, Twitter) in step on client navigation. */
function HeadSync() {
  const { pathname } = useLocation();
  useEffect(() => {
    const page = pageFor(pathname);
    const indexable = page !== notFound;
    document.title = page.title;
    const head = document.head;
    const managed = new Set<Element>();
    for (const tag of headTags(page, { indexable })) {
      const selector =
        tag.tag === "link" ? 'link[rel="canonical"]' : `meta[${tag.key}="${tag.id}"]`;
      let el = head.querySelector(selector);
      if (!el) {
        el = document.createElement(tag.tag);
        if (tag.tag === "link") el.setAttribute("rel", tag.rel);
        else el.setAttribute(tag.key, tag.id);
        head.append(el);
      }
      if (tag.tag === "link") el.setAttribute("href", tag.href);
      else el.setAttribute("content", tag.content);
      managed.add(el);
    }
    // Drop whichever of canonical / robots=noindex this route does not use.
    for (const el of head.querySelectorAll('link[rel="canonical"], meta[name="robots"]'))
      if (!managed.has(el)) el.remove();
  }, [pathname]);
  return null;
}

const loadMotionFeatures = () => import("@/lib/motionFeatures").then((mod) => mod.default);

export function App() {
  useEffect(() => watchSystemTheme(), []);

  return (
    // `m.*` components instead of the full `motion.*` bundle, with the animation features
    // fetched after hydration rather than shipped up front.
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion="user">
        <SmoothScroll>
          <ScrollManager />
          <HeadSync />
          <a
            href="#main-content"
            className="fixed top-3 left-3 z-[60] -translate-y-24 rounded-full bg-ink px-4 py-2 text-[14px] font-medium text-paper focus:translate-y-0"
          >
            Skip to content
          </a>
          <ScrollProgress />
          <Nav />
          {/* Route chunks load lazily; the first one is preloaded before hydration (main.tsx). */}
          <Suspense fallback={<main id="main-content" className="min-h-[100svh]" />}>
            <Routes>
              {pages.map(({ path, Component }) => (
                <Route key={path} path={path} element={<Component />} />
              ))}
              <Route path="*" element={<notFound.Component />} />
            </Routes>
          </Suspense>
          <Footer />
        </SmoothScroll>
      </MotionConfig>
    </LazyMotion>
  );
}
