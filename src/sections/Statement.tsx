import { useInView, useMotionValue, useMotionValueEvent } from "motion/react";
import * as m from "motion/react-m";
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { PeekingAgent } from "@/components/PeekingAgent";
import { type SectionOffset, useSectionProgress } from "@/components/ScrollFx";
import { Label, Quoted, TextLink } from "@/components/ui";
import { VideoDialog } from "@/components/VideoDialog";
import { useMediaQuery } from "@/lib/media";
import { site } from "@/lib/site";

type Stop = {
  year: string;
  title: string;
  body: string;
  link?: { href: string; label: string };
  video?: { id: string; title: string; label: string };
};

const route: Stop[] = [
  {
    year: "2017",
    title: "lovetaps",
    body: "CS:GO players who changed how the community thinks about movement.",
    link: { href: site.steam, label: "lovetaps on Steam" },
  },
  {
    year: "2020",
    title: "Our servers",
    body: "We built the servers the scene was missing. A Reddit post about flashboosting spread the word, and they grew to 10,000 players a month.",
    link: { href: site.reddit, label: "The original post" },
  },
  {
    year: "2023",
    title: "wired-in",
    body: "The servers had closed by then. We announced wired-in as what came next.",
    video: {
      id: site.announcementVideoId,
      title: "The wired-in announcement",
      label: "Play the video",
    },
  },
  {
    year: "Today",
    title: "Apps, tools and servers",
    body: "Apps and open-source tools, and community servers for the people who brought us here.",
  },
];

const names = [
  "forthescene",
  "foryou",
  "forme",
  "forhim",
  "forher",
  "forthegang",
  "forthemob",
  "forthepeople",
  "forluhgeek",
  "fortheshot",
  "forthefuture",
];

/**
 * Headline lines and how far they drift across the available space as the section scrolls by.
 * A line wider than the available space pans between its start and end.
 */
const lines = [
  { text: "It started", from: 0.06, to: 0.62, className: "" },
  { text: "with movement.", from: 0.9, to: 0.08, className: "" },
  { text: "Still moving.", from: 0.12, to: 0.7, className: "text-muted" },
];

// useLayoutEffect warns during server rendering; the drift only matters in the browser.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const STORY_SCROLL: SectionOffset = ["start end", "end start"];

function useHeadlineDrift(
  sectionRef: RefObject<HTMLElement | null>,
  headlineRef: RefObject<HTMLElement | null>,
  enabled: boolean,
) {
  const progress = useSectionProgress(sectionRef, STORY_SCROLL, enabled);
  const x0 = useMotionValue(0);
  const x1 = useMotionValue(0);
  const x2 = useMotionValue(0);
  const xs = useRef([x0, x1, x2]).current;
  const lineRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const ranges = useRef<[number, number][]>([]);

  const apply = useCallback(
    (p: number) => {
      ranges.current.forEach(([a, b], i) => {
        xs[i]?.set(a + (b - a) * p);
      });
    },
    [xs],
  );
  useMotionValueEvent(progress, "change", apply);

  // Measured once, then again whenever the headline resizes or the font finishes loading.
  useIsoLayoutEffect(() => {
    const headline = headlineRef.current;
    if (!enabled || !headline) return;
    let disposed = false;
    const measure = () => {
      if (disposed) return;
      const styles = getComputedStyle(headline);
      const room =
        headline.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight);
      ranges.current = lines.map((line, i) => {
        const free = room - (lineRefs.current[i]?.offsetWidth ?? 0);
        if (free >= 0) return [line.from * free, line.to * free];
        return i % 2 ? [free, 0] : [0, free];
      });
      apply(progress.get());
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(headline);
    document.fonts?.ready.then(measure);
    return () => {
      disposed = true;
      ro.disconnect();
      ranges.current = [];
      for (const x of xs) x.set(0);
    };
  }, [apply, enabled, headlineRef, progress, xs]);

  return { xs, lineRefs };
}

/** Story and movement timeline on the active theme surface. */
export function Statement() {
  const ref = useRef<HTMLElement>(null);
  const headlineRef = useRef<HTMLHeadingElement>(null);
  const marqueeRef = useRef<HTMLDivElement>(null);
  const motionOk = useMediaQuery("(prefers-reduced-motion: no-preference)");
  const { xs, lineRefs } = useHeadlineDrift(ref, headlineRef, motionOk);
  const marqueeInView = useInView(marqueeRef);

  return (
    <section
      id="story"
      ref={ref}
      aria-labelledby="story-title"
      className="relative overflow-hidden bg-paper py-24 text-ink md:py-36"
    >
      <div className="mx-auto flex max-w-[1280px] items-center justify-between px-4 md:px-8">
        <Label className="text-muted">01 / Our story</Label>
        <Quoted className="text-accent-ink">Est. 2017</Quoted>
      </div>

      <div className="relative mt-14 md:mt-20">
        <h2
          id="story-title"
          ref={headlineRef}
          className="relative z-[1] px-4 text-[calc((100vw-2rem)/7.6)] font-bold leading-[0.94] tracking-[-0.035em] md:px-8 md:text-[11.5vw] md:select-none"
        >
          {lines.map((line, i) => (
            <m.span
              key={line.text}
              ref={(el: HTMLSpanElement | null) => {
                lineRefs.current[i] = el;
              }}
              style={{ x: xs[i] }}
              className={`block w-max whitespace-nowrap ${line.className}`}
            >
              {line.text}
            </m.span>
          ))}
        </h2>
        <PeekingAgent
          gazeRef={headlineRef}
          className="absolute -top-[9vw] right-0 -bottom-[3vw] z-0 hidden w-[44vw] [mask-image:linear-gradient(to_bottom,black_70%,transparent)] md:block"
        />
      </div>

      {/* Phones: the headline fills the width, so he gets his own strip under it. Framed
          lower than on desktop, so his helmet never meets the top of the strip. */}
      <PeekingAgent
        gazeRef={headlineRef}
        media="(max-width: 767px)"
        camY={1.5}
        className="relative -mt-[8vw] h-[92vw] w-full [mask-image:linear-gradient(to_bottom,black_72%,transparent)] md:hidden"
      />

      <div className="mx-auto mt-6 grid max-w-[1280px] gap-12 px-4 md:mt-28 md:grid-cols-[1fr_1.4fr] md:px-8">
        <p className="max-w-[34ch] text-[20px] leading-[1.4] tracking-[-0.01em] md:text-[24px]">
          We started as lovetaps. Now we’re gamers, devs, artists, designers and editors, building
          as wired-in.
        </p>
        <ol className="flex flex-col">
          {route.map((r, i) => (
            <li
              key={r.title}
              className="grid grid-cols-[2.5rem_1fr] gap-x-4 gap-y-2 border-t border-line py-6 last:border-b md:grid-cols-[3rem_8rem_1fr]"
            >
              <Label className="pt-1.5 text-muted">{String(i + 1).padStart(2, "0")}</Label>
              <span className="text-[22px] font-bold tracking-[-0.02em] md:text-[26px]">
                {r.year}
              </span>
              <div className="col-start-2 flex flex-col items-start gap-2 md:col-start-3">
                <h3 className="text-[17px] font-semibold">{r.title}</h3>
                <p className="max-w-[46ch] text-[16px] leading-[1.5] text-muted">{r.body}</p>
                {r.link && (
                  <TextLink href={r.link.href} className="mt-1 text-[14px]">
                    {r.link.label}
                  </TextLink>
                )}
                {r.video && (
                  <VideoDialog
                    videoId={r.video.id}
                    title={r.video.title}
                    label={r.video.label}
                    className="mt-1 text-[14px]"
                  />
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* Marquee of what we do it for */}
      <div ref={marqueeRef} className="mt-24 flex overflow-hidden py-5 md:mt-32" aria-hidden="true">
        <div
          className="marquee-track flex shrink-0 gap-10 pr-10 whitespace-nowrap"
          style={{ animationPlayState: marqueeInView ? "running" : "paused" }}
        >
          {[...names, ...names].map((name, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: the list is duplicated on purpose for the loop
              key={i}
              className="text-[28px] font-semibold tracking-[-0.015em] md:text-[40px]"
            >
              {name}
            </span>
          ))}
        </div>
      </div>
      <p className="sr-only">{names.join(", ")}.</p>
    </section>
  );
}
