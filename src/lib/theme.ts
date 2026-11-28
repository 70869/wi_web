import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

export const THEME_KEY = "wired-in-theme";
const THEME_COLOR: Record<Theme, string> = { light: "#f7f7f2", dark: "#0a0a0a" };

const listeners = new Set<() => void>();

export function getTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function storedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  for (const meta of document.querySelectorAll('meta[name="theme-color"]'))
    meta.setAttribute("content", THEME_COLOR[theme]);
  for (const listener of listeners) listener();
}

/** Follow the system setting until the visitor makes a choice of their own. */
export function watchSystemTheme() {
  const query = matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => {
    if (!storedTheme()) applyTheme(query.matches ? "dark" : "light");
  };
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * Switch theme with a circular reveal growing from `origin` (View Transitions API).
 * Falls back to an instant switch where unsupported or with reduced motion.
 */
export function switchTheme(next: Theme, origin?: { x: number; y: number }) {
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // Storage blocked: the switch still works for this visit.
  }

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || reduced || !origin) {
    applyTheme(next);
    return;
  }

  const { x, y } = origin;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  // CSS transitions pause while the view transition runs: it animates the knob and the reveal.
  const root = document.documentElement;
  root.classList.add("theme-switching");
  const transition = document.startViewTransition(() => applyTheme(next));
  transition.finished.finally(() => root.classList.remove("theme-switching"));
  transition.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        {
          duration: 760,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {});
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribeTheme, getTheme, () => "light");
}
