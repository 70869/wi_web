import { m, useScroll, useSpring, useTransform } from "motion/react";
import type { RefObject } from "react";

type Offset = NonNullable<Parameters<typeof useScroll>[0]>["offset"];

/**
 * Scroll progress for a section. Passed through a function transform on purpose: motion's
 * native ViewTimeline acceleration maps "start start" offsets wrongly (the hero mark sat at
 * ~82% opacity at the top of the page), and the JS path is exact.
 */
export function useSectionProgress(ref: RefObject<HTMLElement | null>, offset: Offset) {
  const { scrollYProgress } = useScroll({ target: ref, offset });
  return useTransform(scrollYProgress, (v) => v);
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
