import { m } from "motion/react";
import { AsciiField } from "@/components/AsciiField";
import { buttonClass, HomeLink, Label, WiredMark } from "@/components/ui";

export default function NotFound() {
  return (
    <main id="main-content" className="relative flex min-h-[100svh] flex-col overflow-hidden">
      <AsciiField fade="hero" className="pointer-events-none absolute inset-0 h-full w-full" />
      <div className="pointer-events-none absolute inset-x-0 top-[34%] flex -translate-y-1/2 justify-center md:top-[41%]">
        <m.div
          initial={{ opacity: 0, scale: 0.6, filter: "blur(16px)" }}
          animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
        >
          <WiredMark className="h-auto w-[40vw] max-w-[240px] text-ink md:w-[18vw]" />
        </m.div>
      </div>
      <div className="relative z-10 mt-auto flex flex-col gap-6 px-4 pb-8 md:flex-row md:items-end md:justify-between md:px-8 md:pb-10">
        <h1 className="text-[34vw] font-bold leading-[0.85] tracking-[-0.06em] md:text-[20vw]">
          <span className="sr-only">Page not found. Error </span>404
        </h1>
        <div className="flex flex-col gap-4 bg-paper md:mb-[2vw] md:w-[320px]">
          <Label className="text-muted">Not found</Label>
          <p className="text-[22px] font-semibold leading-[1.15] tracking-[-0.03em]">
            Nothing is wired in here.
            <span className="block text-muted">Head back to find our projects and community.</span>
          </p>
          <HomeLink className={buttonClass("solid", "w-fit")}>Back to wired-in</HomeLink>
        </div>
      </div>
    </main>
  );
}
