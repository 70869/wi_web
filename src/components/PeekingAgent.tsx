import type { RefObject } from "react";
import { SceneBox } from "@/components/SceneBox";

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
  return (
    <SceneBox
      media={media}
      className={className}
      load={({ box, canvas, onReady }) =>
        import("@/lib/peekScene").then(({ mountPeekScene }) =>
          mountPeekScene({
            box,
            canvas,
            cursorHost: box.parentElement ?? box,
            gaze: () => gazeRef.current,
            camY,
            onReady,
          }),
        )
      }
    />
  );
}
