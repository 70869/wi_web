import { m } from "motion/react";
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
import { Label } from "@/components/ui";
import { DESKTOP_MEDIA, useMediaQuery } from "@/lib/media";
import { scrollToId, useLenis } from "@/lib/scroll";
import { external, site } from "@/lib/site";

const CleanupDemo = lazy(() =>
  import("./apps/CleanupDemo").then(({ CleanupDemo }) => ({
    default: CleanupDemo,
  })),
);
const YapDemo = lazy(() => import("./apps/YapDemo").then(({ YapDemo }) => ({ default: YapDemo })));

/*
 * One full-screen stage, one app at a time. Each slide wears its own app's site (cleanup's
 * slate and mint, yap's off-white and volt) around a working mini version of the app.
 * Switch with the tabs, the arrows, the keyboard or a swipe; the stage's colour follows.
 */

const apps = [
  { key: "cleanup", name: "cleanup", icon: "/assets/brand/cleanup.svg" },
  { key: "yap", name: "yap", icon: "/assets/brand/yap.svg" },
] as const;

const EASE = [0.16, 1, 0.3, 1] as const;

const appButton =
  "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-(--a-btn) px-5 text-[14px] font-medium text-(--a-btn-ink) transition-colors duration-200 hover:bg-(--a-btn-hover) hover:text-(--a-btn-hover-ink) active:translate-y-px";
const appLink =
  "inline-flex h-11 items-center gap-1.5 px-2 text-[14px] font-medium underline decoration-current/30 underline-offset-4 transition-colors hover:decoration-current";
const headline =
  "text-[14vw] leading-[0.92] tracking-[-0.055em] md:text-[8vw] lg:text-[3.3vw] 2xl:text-[66px]";

export function Apps() {
  const [index, setIndex] = useState(0);
  const showDemos = useMediaQuery(DESKTOP_MEDIA);
  const active = apps[index];
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const { hash } = useLocation();
  const lenis = useLenis();

  // /#cleanup and /#yap open the stage on that app.
  useEffect(() => {
    const target = apps.findIndex((app) => `#${app.key}` === hash);
    if (target === -1) return;
    setIndex(target);
    requestAnimationFrame(() => scrollToId(lenis, "apps"));
  }, [hash, lenis]);

  const go = (next: number, focus = false) => {
    const wrapped = (next + apps.length) % apps.length;
    setIndex(wrapped);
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
      aria-labelledby="apps-title"
      className={`app-${active.key} app-surface relative flex flex-col overflow-x-clip md:min-h-[100svh]`}
    >
      <div className="mx-auto flex w-full max-w-[1680px] flex-wrap items-center justify-between gap-4 px-5 pt-24 md:px-10 md:pt-28">
        <h2 id="apps-title">
          <Label className="text-(--a-muted)">
            02 <span aria-hidden="true">/</span> Apps
          </Label>
        </h2>
        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label="Apps"
            onKeyDown={onTabKey}
            className="flex gap-1 rounded-full bg-(--a-ink)/[0.07] p-1"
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
                className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-3.5 text-[14px] font-medium transition-colors duration-500 ${
                  i === index
                    ? "bg-(--a-ink) text-(--a-bg)"
                    : "text-(--a-muted) hover:text-(--a-ink)"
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
        className="flex flex-1 touch-pan-y overflow-hidden"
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
          transition={{ duration: showDemos ? 0.85 : 0.35, ease: EASE }}
        >
          {apps.map((app, i) => (
            <div
              key={app.key}
              id={`app-panel-${app.key}`}
              role="tabpanel"
              aria-labelledby={`app-tab-${app.key}`}
              inert={i !== index}
              className={`app-${app.key} app-surface flex w-full shrink-0`}
            >
              {app.key === "cleanup" ? (
                <CleanupSlide showDemo={showDemos} />
              ) : (
                <YapSlide showDemo={showDemos} />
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
    <div className="mx-auto grid w-full max-w-[1680px] grid-cols-[minmax(0,1fr)] items-center gap-10 px-5 py-10 md:px-10 md:py-12 lg:grid-cols-[minmax(0,0.68fr)_minmax(0,1.32fr)] lg:gap-14">
      <div className="flex flex-col gap-6" style={{ fontFamily: "var(--a-font)" }}>
        {copy}
      </div>
      <div className="hidden flex-col gap-3 md:flex">
        <div className="h-[clamp(540px,calc(100svh-260px),720px)]">
          <Suspense fallback={null}>{demo}</Suspense>
        </div>
        <Label className="text-(--a-muted)">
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
      className="hidden size-11 cursor-pointer items-center justify-center rounded-full bg-(--a-ink)/[0.07] transition-colors duration-200 hover:bg-(--a-ink) hover:text-(--a-bg) sm:inline-flex"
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
        width={44}
        height={44}
        className="size-11"
      />
      <div className="flex flex-col gap-1.5">
        <span className="text-[20px] font-bold leading-none tracking-[-0.04em]">{name}</span>
        <Label className="text-(--a-muted)">{meta}</Label>
      </div>
    </div>
  );
}

function Points({ items }: { items: { title: string; body: string; tone?: string }[] }) {
  return (
    <ul className="grid gap-4 border-t border-(--a-line) pt-5 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
      {items.map((item) => (
        <li key={item.title} className="flex flex-col gap-1">
          <span className={`text-[15px] font-semibold ${item.tone ?? ""}`}>{item.title}</span>
          <span className="text-[14px] leading-[1.45] text-(--a-muted)">{item.body}</span>
        </li>
      ))}
    </ul>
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
          <h3 className={`${headline} font-semibold`}>
            Less clutter.
            <br />
            <span className="text-(--a-display)">More room.</span>
          </h3>
          <p className="max-w-[38ch] text-[17px] leading-[1.5] text-(--a-muted) md:text-[18px]">
            Remove apps and sort folders. See every change before it happens.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <a href={site.cleanup.url} {...external} className={appButton}>
              Get cleanup <span aria-hidden="true">↗</span>
              <span className="sr-only">(opens in a new tab)</span>
            </a>
            <a href={site.cleanup.repository} {...external} className={appLink}>
              Source on GitHub
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </div>
          <Points
            items={[
              {
                title: "Review",
                body: "Each app leaves through its own uninstaller.",
                tone: "text-(--a-tone-1)",
              },
              {
                title: "Preview",
                body: "See where every file goes first.",
                tone: "text-(--a-tone-2)",
              },
              {
                title: "Undo",
                body: "Eligible file moves can be undone.",
                tone: "text-(--a-tone-3)",
              },
            ]}
          />
        </>
      }
      demo={showDemo ? <CleanupDemo /> : null}
    />
  );
}

function YapSlide({ showDemo }: { showDemo: boolean }) {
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
          <h3 className={`${headline} font-bold`}>
            Your microphone.
            <br />
            Your chain.
          </h3>
          <p className="max-w-[40ch] text-[17px] leading-[1.5] text-(--a-muted)">
            A native Windows 11 microphone processor. Build a chain of effects or VST3 plugins, then
            send your processed voice to Discord, OBS or any app through a virtual cable.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <a href={site.yap.url} {...external} className={appButton}>
              Visit yap <span aria-hidden="true">↗</span>
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </div>
          <Points
            items={[
              { title: "Six built-ins", body: "High-pass, gate, EQ, compressor, gain, limiter." },
              { title: "VST3, sandboxed", body: "Plugins are tried in a sandbox first." },
              { title: "Any app", body: "Out through a virtual cable." },
            ]}
          />
        </>
      }
      demo={showDemo ? <YapDemo /> : null}
    />
  );
}
