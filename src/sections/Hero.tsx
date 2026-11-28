import { m, useTransform } from "motion/react";
import { useRef } from "react";
import { AsciiField } from "@/components/AsciiField";
import { useSectionProgress } from "@/components/ScrollFx";
import { ButtonLink, HomeLink, Label, WiredMark } from "@/components/ui";

const EASE = [0.16, 1, 0.3, 1] as const;

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const scrollYProgress = useSectionProgress(ref, ["start start", "end start"]);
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

      {/* The mark: blurs and scales in on load, then swells and fades as you scroll away */}
      <div className="pointer-events-none absolute inset-x-0 top-[34%] flex -translate-y-1/2 justify-center md:top-[41%]">
        <m.div style={{ scale: markScale, opacity: markOpacity }}>
          <m.div
            initial={{ opacity: 0, scale: 0.6, filter: "blur(16px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            transition={{ duration: 1.4, ease: EASE }}
          >
            <WiredMark className="h-auto w-[44vw] max-w-[300px] text-ink md:w-[22vw]" />
          </m.div>
        </m.div>
      </div>

      <div className="relative z-10 mt-auto flex flex-col gap-6 px-4 pb-5 md:flex-row md:items-end md:justify-between md:gap-10 md:px-8 md:pb-8">
        <m.div style={{ y: wordY }}>
          <m.h1
            id="hero-title"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1.2, delay: 0.15, ease: EASE }}
            className="pb-[0.16em] text-[16vw] font-bold leading-[0.88] sm:text-[14vw] tracking-[-0.055em] md:text-[8.6vw]"
          >
            <span className="sr-only">wired-in. for the scene</span>
            <span aria-hidden="true" className="block">
              <span className="block md:inline">for the </span>
              <span className="block md:inline">scene</span>
            </span>
          </m.h1>
        </m.div>

        <m.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.35, ease: EASE }}
          className="flex shrink-0 flex-col gap-4 rounded-2xl bg-paper md:mb-[1.2vw] md:w-[320px]"
        >
          <p className="text-[18px] font-semibold leading-[1.2] md:text-[22px] md:leading-[1.15] tracking-[-0.03em]">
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
        </m.div>
      </div>
    </section>
  );
}
