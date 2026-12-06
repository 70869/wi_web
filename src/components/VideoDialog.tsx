import { useEffect, useRef, useState } from "react";
import { useLenis } from "@/lib/scroll";
import { external } from "@/lib/site";

/**
 * A button that plays a YouTube video in a quiet popup over the blurred page. The player only
 * loads (and only talks to YouTube) once the popup opens, and goes away when it closes.
 * Esc, the close button or a click outside the video closes it.
 */
export function VideoDialog({
  videoId,
  title,
  label,
  className = "",
}: {
  videoId: string;
  title: string;
  label: string;
  className?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const lenis = useLenis();

  // The page behind holds still while the video is up.
  useEffect(() => {
    if (!open || !lenis) return;
    lenis.stop();
    return () => lenis.start();
  }, [open, lenis]);

  const close = () => dialogRef.current?.close();

  return (
    <>
      <button
        type="button"
        onClick={() => {
          dialogRef.current?.showModal();
          closeRef.current?.focus();
          setOpen(true);
        }}
        className={`group inline-flex cursor-pointer items-center gap-2 font-medium underline decoration-current/30 decoration-1 underline-offset-4 transition-colors hover:decoration-current ${className}`}
      >
        <span
          aria-hidden="true"
          className="flex size-6 items-center justify-center rounded-full bg-ink text-paper transition-transform duration-200 group-hover:scale-110"
        >
          <svg
            viewBox="0 0 16 16"
            className="ml-px size-2.5"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M4 2.5v11l9-5.5z" />
          </svg>
        </span>
        {label}
      </button>

      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Esc closes a modal dialog natively */}
      <dialog
        ref={dialogRef}
        aria-label={title}
        onClose={() => setOpen(false)}
        // A click on the backdrop lands on the dialog itself; one on the video doesn't.
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className="video-dialog m-auto w-[min(92vw,1040px)] max-w-none overflow-visible bg-transparent p-0 backdrop:bg-black/45 backdrop:backdrop-blur-xl"
      >
        <div className="relative aspect-video w-full overflow-hidden rounded-[18px] bg-black shadow-[0_40px_120px_-30px_rgb(0_0_0/0.7)]">
          {open && (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1`}
              title={title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="absolute inset-0 size-full"
            />
          )}
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <a
            href={`https://youtu.be/${videoId}`}
            {...external}
            className="rounded-full bg-black/55 px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-white/85 backdrop-blur transition-colors hover:text-white"
          >
            YouTube <span aria-hidden="true">↗</span>
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          <button
            type="button"
            ref={closeRef}
            onClick={close}
            className="cursor-pointer rounded-full bg-black/55 px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-white/85 backdrop-blur transition-colors hover:text-white"
          >
            Close <span aria-hidden="true">×</span>
          </button>
        </div>
      </dialog>
    </>
  );
}
