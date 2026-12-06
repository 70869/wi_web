import { useEffect, useRef } from "react";

/** 2px accent hairline at the very top of the page, tracking scroll progress without Motion overhead. */
export function ScrollProgress() {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let current = 0;
    let target = 0;
    let raf = 0;
    let last = 0;

    const readTarget = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      return max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    };

    const paint = (value: number) => {
      bar.style.transform = `scaleX(${value})`;
    };

    const tick = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
      last = now;
      current += (target - current) * (1 - Math.exp(-16 * dt));
      if (Math.abs(target - current) < 0.0005) {
        current = target;
        paint(current);
        raf = 0;
        last = 0;
        return;
      }
      paint(current);
      raf = requestAnimationFrame(tick);
    };

    const onScroll = () => {
      target = readTarget();
      if (reduced) {
        current = target;
        paint(current);
      } else if (!raf) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    };

    current = target = readTarget();
    paint(current);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div
      ref={barRef}
      aria-hidden="true"
      style={{ transform: "scaleX(0)", transformOrigin: "0% 50%" }}
      className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2px] bg-accent will-change-transform"
    />
  );
}
