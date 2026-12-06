import { useRef, useState } from "react";
import { AsciiField } from "@/components/AsciiField";
import { buttonClass, HomeLink, Label, WiredMark } from "@/components/ui";

export default function NotFound() {
  const markSlot = useRef<HTMLDivElement>(null);
  const markBox = useRef<HTMLDivElement>(null);
  const [revealFrom, setRevealFrom] = useState<readonly [number, number] | null>(null);
  return (
    <main
      id="main-content"
      className="relative flex min-h-[100svh] flex-col overflow-hidden pt-[5.75rem] md:pt-28"
    >
      <AsciiField
        fade="hero"
        fadeAnchor={markSlot}
        clearOf={markBox}
        revealFrom={revealFrom}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      {/* Centred between the nav and the headline; the field's glow follows this slot. */}
      <div
        ref={markSlot}
        className="pointer-events-none relative flex min-h-0 flex-1 items-center justify-center"
      >
        {/* CSS, not motion: it starts on first paint, together with the mark's draw. */}
        <div ref={markBox} className="mark-enter-blur">
          <WiredMark
            intro
            onIntroEnd={setRevealFrom}
            className="pointer-events-auto w-[40vw] max-w-[240px] text-ink md:w-[18vw]"
          />
        </div>
      </div>
      <div className="relative z-10 flex flex-col gap-6 px-4 pb-8 md:flex-row md:items-end md:justify-between md:px-8 md:pb-10">
        <h1 className="text-[34vw] font-bold leading-[0.92] tracking-[-0.035em] md:text-[20vw]">
          <span className="sr-only">Page not found. Error </span>404
        </h1>
        <div className="flex flex-col gap-4 bg-paper md:mb-[2vw] md:w-[320px]">
          <Label className="text-muted">Not found</Label>
          <p className="text-[22px] font-semibold leading-[1.15] tracking-[-0.015em]">
            Nothing is wired in here.
            <span className="block text-muted">Head back.</span>
          </p>
          <HomeLink className={buttonClass("solid", "w-fit")}>Back to wired-in</HomeLink>
        </div>
      </div>
    </main>
  );
}
