import { m, scroll, useMotionValue, useScroll, useSpring } from "motion/react";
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

/** 2px accent hairline at the very top of the page, tracking scroll progress. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 220, damping: 40, restDelta: 0.001 });
  return (
    <m.div
      aria-hidden="true"
      style={{ scaleX, transformOrigin: "0% 50%" }}
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2px] bg-accent"
    />
  );
}
