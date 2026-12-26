import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Roster } from "@/components/Roster";
import { Quoted, SectionLabel, TextLink } from "@/components/ui";
import { site } from "@/lib/site";

const EASE = [0.16, 1, 0.3, 1] as const;

const reveal = {
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-8%" },
};

function Keycap({ children, tone = "ink" }: { children: ReactNode; tone?: "ink" | "signal" }) {
  const finish =
    tone === "signal"
      ? "justify-between bg-signal text-black shadow-[0_4px_0_0_#009952,inset_0_1px_0_rgb(255_255_255/0.45)] group-hover:shadow-[0_2px_0_0_#009952,inset_0_1px_0_rgb(255_255_255/0.45)] group-active:shadow-[0_0_0_0_#009952]"
      : "justify-start bg-[#1a1a18] text-[#f7f7f2] ring-1 ring-white/10 shadow-[0_4px_0_0_#000000,inset_0_1px_0_rgb(255_255_255/0.14)] group-hover:shadow-[0_2px_0_0_#000000,inset_0_1px_0_rgb(255_255_255/0.14)] group-active:shadow-[0_0_0_0_#000000]";

  return (
    <span
      aria-hidden="true"
      className={`flex h-11 items-end rounded-[8px] px-2.5 pb-2 font-mono text-[10.5px] leading-none font-semibold uppercase tracking-[0.06em] transition-[transform,box-shadow] duration-100 group-hover:translate-y-[2px] group-active:translate-y-[4px] ${finish}`}
    >
      {children}
    </span>
  );
}

export function Bento() {
  return (
    <section
      id="open-source"
      aria-labelledby="bento-title"
      className="mx-auto max-w-[1280px] px-4 py-28 md:px-8 md:py-44"
    >
      <SectionLabel n="03" className="text-muted">
        How we work
      </SectionLabel>

      <m.h2
        id="bento-title"
        {...reveal}
        transition={{ duration: 0.9, ease: EASE }}
        className="mt-8 max-w-[14ch] text-[12vw] font-bold leading-[0.95] tracking-[-0.035em] sm:text-[10vw] md:text-[6.2vw] xl:text-[84px]"
      >
        Open code. Real players. <span className="text-muted">Things that work.</span>
      </m.h2>

      {/* Three quiet, unboxed truths on a single hairline */}
      <m.div
        {...reveal}
        transition={{ duration: 0.9, delay: 0.08, ease: EASE }}
        className="mt-16 grid gap-12 border-t border-line pt-10 md:mt-24 md:grid-cols-3 md:gap-12 md:pt-12"
      >
        <div className="flex flex-col items-start gap-3">
          <h3 className="text-[24px] font-bold leading-[1.08] tracking-[-0.02em] md:text-[28px]">
            Open source.
          </h3>
          <p className="max-w-[30ch] text-[16px] leading-[1.55] text-muted">
            Read it. Fork it. Build on it. Licensed under MIT.
          </p>
          <TextLink href={site.github} className="mt-2 text-[15px]">
            GitHub
          </TextLink>
        </div>

        <div className="flex flex-col items-start gap-3">
          <h3 className="text-[24px] font-bold leading-[1.08] tracking-[-0.02em] md:text-[28px]">
            Private by default.
          </h3>
          <p className="max-w-[32ch] text-[16px] leading-[1.55] text-muted">
            Software should do its job without watching you do it.
          </p>
          <TextLink href="/privacy" className="mt-2 text-[15px]">
            Privacy notes
          </TextLink>
        </div>

        <div className="flex flex-col items-start gap-3">
          <h3 className="text-[24px] font-bold leading-[1.08] tracking-[-0.02em] tabular-nums md:text-[28px]">
            10,000 players a month.
          </h3>
          <p className="max-w-[32ch] text-[16px] leading-[1.55] text-muted">
            On our original Counter-Strike servers. Started with a tap in 2017 — for the love of the
            game.
          </p>
        </div>
      </m.div>

      {/* Who we are, by name, then the way in. */}
      <m.div
        {...reveal}
        transition={{ duration: 0.9, delay: 0.08, ease: EASE }}
        className="mt-24 md:mt-36"
      >
        <h3 className="mb-8 flex text-muted">
          <Quoted>The people</Quoted>
        </h3>
        <Roster />
      </m.div>

      <m.div
        {...reveal}
        transition={{ duration: 0.9, delay: 0.08, ease: EASE }}
        className="mt-24 flex flex-col gap-10 md:mt-32 md:flex-row md:items-end md:justify-between"
      >
        <div>
          <Quoted className="text-muted">Build the scene</Quoted>
          <h3 className="mt-6 text-[16vw] font-bold leading-[0.92] tracking-[-0.035em] sm:text-[13vw] md:text-[7.5vw] xl:text-[104px]">
            motive?
          </h3>
        </div>
        <div className="flex flex-col items-start gap-8 md:w-[360px] lg:w-[456px]">
          <p className="max-w-[28ch] text-[18px] leading-[1.45] text-muted md:text-[20px]">
            If you make things, we should talk.
          </p>
          <Link to="/careers" className="group grid w-fit grid-cols-[2.9rem_2.9rem_6.8rem] gap-1.5">
            <Keycap>W</Keycap>
            <Keycap>I</Keycap>
            <Keycap tone="signal">
              <span>Enter</span>
              <svg
                viewBox="0 0 12 12"
                aria-hidden="true"
                className="size-[10.5px]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M10 2v4.5H2.5M5 4 2.5 6.5 5 9" />
              </svg>
            </Keycap>
            <span className="sr-only">Build with us</span>
          </Link>
        </div>
      </m.div>
    </section>
  );
}
