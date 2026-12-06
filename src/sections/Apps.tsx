import * as m from "motion/react-m";
import {
  type KeyboardEvent,
  lazy,
  type PointerEvent,
  type ReactNode,
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";
import { useLocation } from "react-router";
import { ButtonLink, Label, TextLink } from "@/components/ui";
import { DESKTOP_MEDIA, useMediaQuery, useNearViewport } from "@/lib/media";
import { scrollToId, useLenis } from "@/lib/scroll";
import { site } from "@/lib/site";

const CleanupDemo = lazy(() =>
  import("./apps/CleanupDemo").then(({ CleanupDemo }) => ({
    default: CleanupDemo,
  })),
);
const YapDemo = lazy(() => import("./apps/YapDemo").then(({ YapDemo }) => ({ default: YapDemo })));

/*
 * One stage, one app at a time, on the page's own paper and grid: the copy speaks in the
 * site's voice, and each app's look lives in its working mini window. Switch with the tabs,
 * the arrows, the keyboard or a swipe.
 */

const apps = [
  { key: "cleanup", name: "cleanup", icon: "/assets/brand/cleanup.svg" },
  { key: "yap", name: "yap", icon: "/assets/brand/yap.svg" },
] as const;

const EASE = [0.16, 1, 0.3, 1] as const;

const headline =
  "text-[12vw] font-bold leading-[0.95] tracking-[-0.035em] sm:text-[9vw] md:text-[6.2vw] lg:text-[3.9vw] xl:text-[52px]";

export function Apps() {
  const [index, setIndex] = useState(0);
  const [visitedYap, setVisitedYap] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const desktop = useMediaQuery(DESKTOP_MEDIA);
  const nearStage = useNearViewport(sectionRef, "600px 0px");
  const showDemos = desktop && nearStage;
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const { hash } = useLocation();
  const lenis = useLenis();

  // /#cleanup and /#yap open the stage on that app.
  useEffect(() => {
    const target = apps.findIndex((app) => `#${app.key}` === hash);
    if (target === -1) return;
    setIndex(target);
    if (target === 1) setVisitedYap(true);
    requestAnimationFrame(() => scrollToId(lenis, "apps"));
  }, [hash, lenis]);

  const go = (next: number, focus = false) => {
    const wrapped = (next + apps.length) % apps.length;
    setIndex(wrapped);
    if (wrapped === 1) setVisitedYap(true);
    if (focus) tabRefs.current[wrapped]?.focus();
  };

  const onTabKey = (event: KeyboardEvent) => {
    const moves: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: apps.length - 1,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    go(moves[event.key], true);
  };

  // Touch swipes switch apps, except inside a demo window, which has its own gestures.
  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "mouse" || (event.target as Element).closest(".win")) return;
    swipe.current = { x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: PointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) go(index + (dx < 0 ? 1 : -1));
  };

  return (
    <section
      id="apps"
      ref={sectionRef}
      aria-labelledby="apps-title"
      className="relative flex flex-col overflow-x-clip bg-paper py-24 text-ink md:py-36"
    >
      <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 md:px-8">
        <h2 id="apps-title">
          <Label className="text-muted">
            02 <span aria-hidden="true">/</span> Apps
          </Label>
        </h2>
        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label="Apps"
            onKeyDown={onTabKey}
            className="flex gap-1 rounded-full border border-line p-1"
          >
            {apps.map((app, i) => (
              <button
                key={app.key}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                id={`app-tab-${app.key}`}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-controls={`app-panel-${app.key}`}
                tabIndex={i === index ? 0 : -1}
                onClick={() => go(i)}
                className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-3.5 text-[14px] font-medium transition-colors duration-300 ${
                  i === index ? "bg-ink text-paper" : "text-muted hover:text-ink"
                }`}
              >
                <img
                  loading="lazy"
                  decoding="async"
                  src={app.icon}
                  alt=""
                  width={18}
                  height={18}
                  className="size-[18px]"
                />
                {app.name}
              </button>
            ))}
          </div>
          <ArrowButton direction="previous" onClick={() => go(index - 1)} />
          <ArrowButton direction="next" onClick={() => go(index + 1)} />
        </div>
      </div>

      <div
        className="flex flex-1 touch-pan-y overflow-x-clip"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipe.current = null;
        }}
      >
        <m.div
          className="flex w-full"
          initial={false}
          animate={{ x: `${-index * 100}%` }}
          transition={{ duration: desktop ? 0.85 : 0.35, ease: EASE }}
        >
          {apps.map((app, i) => (
            <div
              key={app.key}
              id={`app-panel-${app.key}`}
              role="tabpanel"
              aria-labelledby={`app-tab-${app.key}`}
              inert={i !== index}
              className={`app-${app.key} flex w-full shrink-0`}
            >
              {app.key === "cleanup" ? (
                <CleanupSlide showDemo={showDemos} />
              ) : (
                <YapSlide showDemo={showDemos && visitedYap} active={index === 1} />
              )}
            </div>
          ))}
        </m.div>
      </div>
    </section>
  );
}

function Stage({ copy, demo }: { copy: ReactNode; demo: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-[1280px] grid-cols-[minmax(0,1fr)] items-center gap-12 px-4 pt-12 md:px-8 md:pt-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
      <div className="flex flex-col items-start gap-7">{copy}</div>
      <div className="hidden flex-col gap-3 md:flex">
        <div className="h-[clamp(520px,calc(100svh-280px),680px)]">
          <Suspense fallback={null}>{demo}</Suspense>
        </div>
        <Label className="text-muted">
          <span aria-hidden="true">“</span>Working demo, example data
          <span aria-hidden="true">”</span>
        </Label>
      </div>
    </div>
  );
}

function ArrowButton({
  direction,
  onClick,
}: {
  direction: "previous" | "next";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${direction === "next" ? "Next" : "Previous"} app`}
      className="hidden size-11 cursor-pointer items-center justify-center rounded-full border border-line transition-colors duration-200 hover:border-ink hover:bg-ink hover:text-paper sm:inline-flex"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        aria-hidden="true"
        className={`size-4 ${direction === "previous" ? "rotate-180" : ""}`}
      >
        <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

function AppHead({ icon, name, meta }: { icon: string; name: string; meta: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <img
        loading="lazy"
        decoding="async"
        src={icon}
        alt=""
        width={36}
        height={36}
        className="size-9"
      />
      <div className="flex flex-col gap-1.5">
        <span className="text-[18px] font-bold leading-none tracking-[-0.02em]">{name}</span>
        <Label className="text-muted">{meta}</Label>
      </div>
    </div>
  );
}

/** Three quiet facts on a hairline, like the rest of the page. */
function Points({ items }: { items: { title: string; body: string }[] }) {
  return (
    <ul className="grid w-full gap-5 border-t border-line pt-6 sm:grid-cols-3">
      {items.map((item) => (
        <li key={item.title} className="flex flex-col gap-1.5">
          <span className="text-[15px] font-semibold tracking-[-0.01em]">{item.title}</span>
          <span className="text-[14px] leading-[1.5] text-muted">{item.body}</span>
        </li>
      ))}
    </ul>
  );
}

/** The app's main link, and an optional quieter one beside it. */
function Actions({
  primary,
  secondary,
}: {
  primary: { href: string; label: string };
  secondary?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <ButtonLink href={primary.href}>
        {primary.label} <span aria-hidden="true">↗</span>
        <span className="sr-only">(opens in a new tab)</span>
      </ButtonLink>
      {secondary && (
        <TextLink href={secondary.href} className="text-[15px]">
          {secondary.label}
        </TextLink>
      )}
    </div>
  );
}

function CleanupSlide({ showDemo }: { showDemo: boolean }) {
  return (
    <Stage
      copy={
        <>
          <AppHead
            icon="/assets/brand/cleanup.svg"
            name="cleanup"
            meta={
              <>
                Windows 11 <span aria-hidden="true">/</span> Preview{" "}
                <span aria-hidden="true">/</span> MIT
              </>
            }
          />
          <h3 className={headline}>
            Less clutter.
            <br />
            <span className="text-muted">More room.</span>
          </h3>
          <p className="max-w-[36ch] text-[17px] leading-[1.55] text-muted">
            Remove apps and sort folders. See every change before it happens.
          </p>
          <Actions
            primary={{ href: site.cleanup.url, label: "Get cleanup" }}
            secondary={{ href: site.cleanup.repository, label: "Source on GitHub" }}
          />
          <Points
            items={[
              { title: "Review", body: "Each app leaves through its own uninstaller." },
              { title: "Preview", body: "See where every file goes first." },
              { title: "Undo", body: "Eligible file moves can be undone." },
            ]}
          />
        </>
      }
      demo={showDemo ? <CleanupDemo /> : null}
    />
  );
}

function YapSlide({ showDemo, active }: { showDemo: boolean; active: boolean }) {
  return (
    <Stage
      copy={
        <>
          <AppHead
            icon="/assets/brand/yap.svg"
            name="yap"
            meta={
              <>
                v{site.yap.version} <span aria-hidden="true">/</span> Windows 11
              </>
            }
          />
          <h3 className={headline}>
            Your microphone.
            <br />
            <span className="text-muted">Your chain.</span>
          </h3>
          <p className="max-w-[36ch] text-[17px] leading-[1.55] text-muted">
            A microphone processor for Windows 11. Chain effects and VST3 plugins, then send your
            voice to Discord, OBS or anything else.
          </p>
          <Actions primary={{ href: site.yap.url, label: "Visit yap" }} />
          <Points
            items={[
              { title: "Six built-ins", body: "High-pass, gate, EQ, compressor, gain, limiter." },
              { title: "VST3, sandboxed", body: "Plugins are tried in a sandbox first." },
              { title: "Any app", body: "Out through a virtual cable." },
            ]}
          />
        </>
      }
      demo={showDemo ? <YapDemo active={active} /> : null}
    />
  );
}
