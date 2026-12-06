import { type RefObject, useCallback, useEffect, useState, useSyncExternalStore } from "react";

// Match Tailwind's md breakpoint.
export const DESKTOP_MEDIA = "(min-width: 48rem)";
export const DESKTOP_MOTION_MEDIA = `${DESKTOP_MEDIA} and (prefers-reduced-motion: no-preference)`;

const serverSnapshot = () => false;

export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    [query],
  );
  const getSnapshot = useCallback(() => matchMedia(query).matches, [query]);
  return useSyncExternalStore(subscribe, getSnapshot, serverSnapshot);
}

/** Latches true once `ref` comes within `rootMargin` of the viewport, so below-the-fold work stays idle up front. */
export function useNearViewport(ref: RefObject<Element | null>, rootMargin = "600px 0px") {
  const [near, setNear] = useState(false);

  useEffect(() => {
    if (near) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        setNear(true);
        io.disconnect();
      },
      { rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near, ref, rootMargin]);

  return near;
}
