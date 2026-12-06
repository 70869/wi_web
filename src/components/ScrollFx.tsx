import { scroll, useMotionValue, type useScroll } from "motion/react";
import { type RefObject, useEffect } from "react";

export type SectionOffset = NonNullable<Parameters<typeof useScroll>[0]>["offset"];

/**
 * Track only enabled sections. Motion's callback path preserves its section offsets on browsers
 * with native ViewTimeline support.
 */
export function useSectionProgress(
  ref: RefObject<HTMLElement | null>,
  offset: SectionOffset,
  enabled: boolean,
) {
  const progress = useMotionValue(0);
  useEffect(() => {
    const target = ref.current;
    if (!enabled || !target) return;
    const stop = scroll((value) => progress.set(value), { target, offset });
    return () => {
      stop();
      progress.set(0);
    };
  }, [ref, offset, enabled, progress]);
  return progress;
}
