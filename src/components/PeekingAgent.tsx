import { type RefObject, useEffect, useRef, useState } from "react";

/**
 * A CS agent who peeks out from the right edge to read the headline, follows the pointer, and
 * reacts to a punch wherever it's clicked (head, chest, gut, groin). three.js and the model load once the
 * box comes near the viewport, so they never touch the initial bundle.
 */
export function PeekingAgent({
  gazeRef,
  media = "(min-width: 768px)",
  camY,
  className = "",
}: {
  /** The element he reads when the pointer is idle. */
  gazeRef: RefObject<HTMLElement | null>;
  /** Only mounts (and loads three.js) where this matches, so each placement owns a breakpoint. */
  media?: string;
  /** Camera height override: higher frames him lower in the box. */
  camY?: number;
  className?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    const cursorHost = box?.parentElement;
    if (!box || !canvas || !cursorHost) return;
    if (!matchMedia(media).matches) return;

    let cancelled = false;
    let dispose: (() => void) | undefined;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        import("@/lib/peekScene")
          .then(({ mountPeekScene }) => {
            if (cancelled) return;
            dispose = mountPeekScene({
              box,
              canvas,
              cursorHost,
              gaze: () => gazeRef.current,
              camY,
              onReady: () => setReady(true),
            }).dispose;
          })
          .catch(() => {
            // Decorative; no WebGL or a failed chunk just means no agent.
          });
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(box);

    return () => {
      cancelled = true;
      io.disconnect();
      dispose?.();
    };
  }, [gazeRef, media, camY]);

  return (
    <div ref={boxRef} aria-hidden="true" className={`pointer-events-none ${className}`}>
      <canvas
        ref={canvasRef}
        className={`block h-full w-full transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}
