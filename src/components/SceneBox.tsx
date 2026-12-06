import { useEffect, useRef, useState } from "react";
import { useMediaQuery } from "@/lib/media";

export type SceneMount = (ctx: {
  box: HTMLDivElement;
  canvas: HTMLCanvasElement;
  onReady: () => void;
}) => Promise<{ dispose: () => void }>;

/**
 * A decorative WebGL box that costs nothing up front. `load` (which should dynamically import
 * its scene, and with it three.js) only runs once the box is within a screen of the viewport
 * *and* the visitor has scrolled at all, so the first view never pays for it. The canvas fades
 * in when the scene calls `onReady`.
 */
export function SceneBox({
  load,
  media,
  className = "",
  style,
}: {
  load: SceneMount;
  /** Only mounts where this matches, so each placement owns a breakpoint. */
  media?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loadRef = useRef(load);
  loadRef.current = load;
  const mediaMatches = useMediaQuery(media ?? "all");
  const enabled = !media || mediaMatches;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas || !enabled) {
      setReady(false);
      return;
    }

    let alive = true;
    let started = false;
    let dispose: (() => void) | undefined;
    let near = false;
    let scrolled = window.scrollY > 0;
    const start = () => {
      if (!alive || started || !near || !scrolled) return;
      started = true;
      io.disconnect();
      removeEventListener("scroll", onScroll);
      loadRef
        .current({ box, canvas, onReady: () => alive && setReady(true) })
        .then((scene) => {
          if (alive) dispose = scene.dispose;
          else scene.dispose();
        })
        .catch(() => {
          // Decorative; no WebGL or a failed chunk just means no scene.
        });
    };
    const onScroll = () => {
      scrolled = true;
      start();
    };
    const io = new IntersectionObserver(
      (entries) => {
        near = entries.some((e) => e.isIntersecting);
        start();
      },
      { rootMargin: "100% 0px" },
    );
    io.observe(box);
    if (!scrolled) addEventListener("scroll", onScroll, { passive: true, once: true });

    return () => {
      alive = false;
      io.disconnect();
      removeEventListener("scroll", onScroll);
      dispose?.();
    };
  }, [enabled]);

  return (
    <div
      ref={boxRef}
      aria-hidden="true"
      className={`pointer-events-none ${className}`}
      style={style}
    >
      <canvas
        ref={canvasRef}
        className={`block h-full w-full transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}
