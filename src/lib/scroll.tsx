import type Lenis from "lenis";
import { createContext, type MouseEvent, type ReactNode, use, useEffect, useState } from "react";
import { useLocation } from "react-router";
import { useMediaQuery } from "@/lib/media";

const LenisContext = createContext<Lenis | null>(null);

export function SmoothScroll({ children }: { children: ReactNode }) {
  const [lenis, setLenis] = useState<Lenis | null>(null);
  const smoothWheel = useMediaQuery(
    "(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)",
  );

  useEffect(() => {
    if (!smoothWheel) return;
    let active = true;
    let instance: Lenis | null = null;
    Promise.all([import("lenis"), import("lenis/dist/lenis.css")])
      .then(([{ default: LenisCtor }]) => {
        if (!active) return;
        instance = new LenisCtor({
          autoRaf: true,
          // Snappier than Lenis' 0.1: the page catches up to the wheel sooner, so it feels
          // attached to your hand instead of floating after it.
          lerp: 0.14,
          wheelMultiplier: 1,
          smoothWheel: true,
        });
        setLenis(instance);
      })
      .catch(() => {});
    return () => {
      active = false;
      instance?.destroy();
      setLenis(null);
    };
  }, [smoothWheel]);

  return <LenisContext value={lenis}>{children}</LenisContext>;
}

export function useLenis() {
  return use(LenisContext);
}

/**
 * Exponential ease-out: moves the instant you click, then settles softly. An ease-in start
 * made jumps (logo → hero, nav → section) feel like they lagged behind the click.
 */
const easeOutExpo = (t: number) => (t >= 1 ? 1 : (1 - 2 ** (-10 * t)) / (1 - 2 ** -10));

/** Glide options for a jump to `y`: 0.5s for short hops, up to 0.9s for the whole page. */
export function glide(y: number) {
  const distance = Math.abs(y - window.scrollY);
  return { duration: Math.min(0.9, 0.5 + distance / 12000), easing: easeOutExpo };
}

/** Scroll to an element by id through Lenis, then move focus there for keyboard users. */
export function scrollToId(lenis: Lenis | null, id: string, immediate = false) {
  const target = document.getElementById(id);
  if (!target) return false;
  const focus = () => {
    if (!target.hasAttribute("tabindex")) {
      target.setAttribute("tabindex", "-1");
      target.addEventListener("blur", () => target.removeAttribute("tabindex"), { once: true });
    }
    target.focus({ preventScroll: true });
  };
  if (lenis) {
    const y = target.getBoundingClientRect().top + window.scrollY;
    lenis.scrollTo(y, {
      ...glide(y),
      immediate,
      onComplete: focus,
    });
  } else {
    window.scrollTo(0, target.getBoundingClientRect().top + window.scrollY);
    focus();
  }
  return true;
}

export function scrollToTop(lenis: Lenis | null) {
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
  else window.scrollTo(0, 0);
}

/**
 * Click handler for links to a spot on the current page: the glide starts on the click itself
 * and the address updates quietly, instead of waiting for a router render first.
 * Other links, and modified clicks, fall through to the router as usual.
 */
export function useSamePageJump() {
  const lenis = useLenis();
  const { pathname } = useLocation();
  return (href: string) => (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const [rawPath, id = ""] = href.split("#");
    const path = rawPath || "/";
    if (path !== pathname || (id && !document.getElementById(id))) return;
    event.preventDefault();
    if (id) scrollToId(lenis, id);
    else if (lenis) lenis.scrollTo(0, glide(0));
    else window.scrollTo(0, 0);
    window.history.replaceState(window.history.state, "", id ? `${path}#${id}` : path);
  };
}

/**
 * A refresh starts at the top instead of wherever the browser last left off, so the page
 * opens on the hero and every scroll effect plays from its start. Links to a #section keep
 * their target. Call once at boot.
 */
export function startReloadsAtTop() {
  // Browsers decide whether to restore before any script runs, so opt out while the page
  // unloads. A page kept in the back/forward cache comes back untouched either way.
  addEventListener("pagehide", () => {
    history.scrollRestoration = "manual";
  });
  if (history.scrollRestoration !== "manual") return;
  if (!location.hash) window.scrollTo(0, 0);
  // Hand restoration back once the visitor takes over, so back/forward between pages on the
  // site still return to their spot.
  const inputs = ["pointerdown", "wheel", "touchstart", "keydown"] as const;
  const restore = () => {
    history.scrollRestoration = "auto";
    for (const type of inputs) removeEventListener(type, restore);
  };
  for (const type of inputs) addEventListener(type, restore, { passive: true });
}
