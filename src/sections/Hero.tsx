import { m, useTransform } from "motion/react";
import { useRef } from "react";
import { AsciiField } from "@/components/AsciiField";
import { type SectionOffset, useSectionProgress } from "@/components/ScrollFx";
import { ButtonLink, HomeLink, Label, WiredMark } from "@/components/ui";
import { DESKTOP_MOTION_MEDIA, useMediaQuery } from "@/lib/media";

const HERO_SCROLL: SectionOffset = ["start start", "end start"];

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const desktopMotion = useMediaQuery(DESKTOP_MOTION_MEDIA);
  const scrollYProgress = useSectionProgress(ref, HERO_SCROLL, desktopMotion);
  const markScale = useTransform(scrollYProgress, [0, 0.7], [1, 1.9]);
  const markOpacity = useTransform(scrollYProgress, [0, 0.55], [1, 0]);
  const wordY = useTransform(scrollYProgress, [0, 1], ["0%", "-14%"]);

  return (
    <section
      ref={ref}
      aria-labelledby="hero-title"
      className="relative flex h-[100svh] min-h-[640px] flex-col overflow-hidden bg-paper"
    >
      <AsciiField
        fade="hero"
        className="pointer-events-none absolute inset-0 h-full w-full"
        cell={16}
      />

      {/* Tiny labels, each on its own solid chip */}
      <div className="relative z-10 flex items-start justify-between gap-4 px-4 pt-[5.75rem] md:px-8 md:pt-28">
        <Label className="rounded-[4px] bg-paper px-1.5 py-1 text-muted">
          <HomeLink className="text-ink hover:text-accent-ink">NEW ERA</HomeLink>
        </Label>
        <Label className="rounded-[4px] bg-paper px-1.5 py-1 text-right text-muted">
          N° 2026 / Est. 2017
        </Label>
      </div>

      {/* The mark scales in on load and swells as you scroll away on desktop. */}
      <div className="pointer-events-none absolute inset-x-0 top-[34%] flex -translate-y-1/2 justify-center md:top-[41%]">
        <m.div style={{ scale: markScale, opacity: markOpacity }}>
          <div className="hero-mark-enter">
            <WiredMark className="h-auto w-[44vw] max-w-[300px] text-ink md:w-[22vw]" />
          </div>
        </m.div>
      </div>

      <div className="relative z-10 mt-auto flex flex-col gap-6 px-4 pb-5 md:flex-row md:items-end md:justify-between md:gap-10 md:px-8 md:pb-8">
        <m.div style={{ y: wordY }}>
          <h1
            id="hero-title"
            className="hero-title-enter pb-[0.16em] text-[16vw] font-bold leading-[0.88] tracking-[-0.055em] sm:text-[14vw] md:text-[8.6vw]"
          >
            <span className="sr-only">wired-in. for the scene</span>
            <span aria-hidden="true" className="block">
              <span className="block md:inline">for the </span>
              <span className="block md:inline">scene</span>
            </span>
          </h1>
        </m.div>

        <div className="hero-copy-enter flex shrink-0 flex-col gap-4 rounded-2xl bg-paper md:mb-[1.2vw] md:w-[320px]">
          <p className="text-[18px] font-semibold leading-[1.2] tracking-[-0.03em] md:text-[22px] md:leading-[1.15]">
            We make things work.
            <span className="block text-muted">
              A collective building applications and open-source tools for everyday problems.
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/#apps">See the work</ButtonLink>
            <ButtonLink href="/#contact" variant="paper">
              Say hello
            </ButtonLink>
          </div>
          <Label className="text-muted">From lovetaps. Since 2017.</Label>
        </div>
      </div>
    </section>
  );
}
