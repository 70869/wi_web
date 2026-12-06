import { useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useRef, useState } from "react";
import { AsciiField } from "@/components/AsciiField";
import { type SectionOffset, useSectionProgress } from "@/components/ScrollFx";
import { ButtonLink, HomeLink, Label, WiredMark } from "@/components/ui";
import { DESKTOP_MOTION_MEDIA, useMediaQuery } from "@/lib/media";

const HERO_SCROLL: SectionOffset = ["start start", "end start"];

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const markSlot = useRef<HTMLDivElement>(null);
  const markBox = useRef<HTMLDivElement>(null);
  /** The field holds back until the mark has drawn, then runs out from its green dot. */
  const [revealFrom, setRevealFrom] = useState<readonly [number, number] | null>(null);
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
        fadeAnchor={markSlot}
        revealBox={markBox}
        revealFrom={revealFrom}
        className="pointer-events-none absolute inset-0 h-full w-full"
        cell={16}
      />

      {/* Tiny labels, each on its own solid chip */}
      <div className="relative z-10 flex items-start justify-between gap-4 px-4 pt-[5.75rem] md:px-8 md:pt-28">
        <Label className="rounded-[4px] bg-paper px-1.5 py-1 text-muted">
          <HomeLink className="text-ink hover:text-accent-ink">FOR THE SCENE</HomeLink>
        </Label>
        <Label className="rounded-[4px] bg-paper px-1.5 py-1 text-right text-muted">
          N° 2026 / Est. 2017
        </Label>
      </div>

      {/* Centred in the space between the labels and the headline. The mark scales in on load
          and swells as you scroll away on desktop; the field's glow follows this slot. */}
      <div
        ref={markSlot}
        className="pointer-events-none relative flex min-h-0 flex-1 items-center justify-center"
      >
        <m.div style={{ scale: markScale, opacity: markOpacity }}>
          <div ref={markBox} className="hero-mark-enter">
            <WiredMark
              intro
              onIntroEnd={setRevealFrom}
              className="pointer-events-auto w-[44vw] max-w-[300px] text-ink md:w-[22vw]"
            />
          </div>
        </m.div>
      </div>

      <div className="relative z-10 flex flex-col gap-6 px-4 pb-5 md:flex-row md:items-end md:justify-between md:gap-10 md:px-8 md:pb-8">
        <m.div style={{ y: wordY }}>
          <h1
            id="hero-title"
            className="hero-title-enter pb-[0.16em] text-[16vw] font-bold leading-[0.94] tracking-[-0.03em] sm:text-[14vw] md:text-[8.6vw]"
          >
            <span className="sr-only">wired-in. new era</span>
            <span aria-hidden="true" className="block">
              <span className="block md:inline">NEW </span>
              <span className="block md:inline">ERA</span>
            </span>
          </h1>
        </m.div>

        {/* Sized with the viewport like the headline; its right edge meets the label column and its
            last line sits on the headline's baseline. */}
        <div className="hero-copy-enter flex shrink-0 flex-col gap-4 rounded-2xl bg-paper md:mb-[2.1vw] md:w-fit md:gap-[clamp(16px,1.3vw,26px)]">
          <p className="text-[18px] font-semibold leading-[1.2] tracking-[-0.015em] md:text-[clamp(20px,1.6vw,32px)] md:leading-[1.15]">
            We make things work.
            <span className="block text-muted">Apps, tools and servers.</span>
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
