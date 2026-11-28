import { useCallback, useSyncExternalStore } from "react";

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
