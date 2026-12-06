import {
  type ComponentProps,
  type ReactNode,
  type SVGProps,
  useEffect,
  useRef,
  useState,
} from "react";
import { Link, useNavigate } from "react-router";
import { useSamePageJump } from "@/lib/scroll";
import { external, site } from "@/lib/site";
// @ts-expect-error -- plain JS spec shared with the Penpot plugin context
import { WIRED_MARK } from "../../brand/spec.mjs";

/** Tiny mono uppercase label, Teenage Engineering style. */
export function Label({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`font-mono text-[11px] uppercase leading-none tracking-[0.14em] ${className}`}>
      {children}
    </span>
  );
}

/** “Quoted” label, Virgil Abloh style. */
export function Quoted({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <Label className={className}>
      <span aria-hidden="true">“</span>
      {children}
      <span aria-hidden="true">”</span>
    </Label>
  );
}

/** Numbered section header: “01 / Selected work”. */
export function SectionLabel({
  n,
  children,
  aside,
  className = "",
}: {
  n: string;
  children: ReactNode;
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-center justify-between gap-4 ${className}`}>
      <Label>
        {n} <span aria-hidden="true">/</span> {children}
      </Label>
      {aside}
    </div>
  );
}

type Variant = "solid" | "paper" | "accent" | "inverse";

// Flat and solid, always. No translucency, no glass.
const VARIANTS: Record<Variant, string> = {
  solid: "bg-ink text-paper hover:bg-accent hover:text-black",
  paper: "bg-paper text-ink border border-ink hover:bg-ink hover:text-paper",
  accent: "bg-accent text-black hover:bg-ink hover:text-paper",
  inverse: "bg-inv-ink text-inv hover:bg-accent hover:text-black",
};

const BUTTON =
  "inline-flex h-11 shrink-0 select-none items-center justify-center gap-2 rounded-full px-5 text-[14px] font-medium tracking-[-0.01em] transition-[background-color,color,transform] duration-200 active:translate-y-px";

export function buttonClass(variant: Variant = "solid", className = "") {
  return `${BUTTON} ${VARIANTS[variant]} ${className}`;
}

type ButtonLinkProps = {
  href: string;
  variant?: Variant;
  className?: string;
  children: ReactNode;
} & Omit<ComponentProps<"a">, "href" | "className">;

/** Solid pill link. Internal paths use the router, everything else opens in a new tab. */
export function ButtonLink({
  href,
  variant = "solid",
  className = "",
  children,
  ...rest
}: ButtonLinkProps) {
  const cls = buttonClass(variant, className);
  const jump = useSamePageJump();
  if (href.startsWith("/")) {
    return (
      <Link to={href} className={cls} {...rest} onClick={jump(href)}>
        {children}
      </Link>
    );
  }
  const isMail = href.startsWith("mailto:");
  return (
    <a href={href} className={cls} {...(isMail ? {} : external)} {...rest}>
      {children}
    </a>
  );
}

/** Understated text link with an arrow. */
export function TextLink({
  href,
  children,
  className = "",
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  const cls = `group inline-flex items-center gap-1.5 font-medium underline decoration-current/30 decoration-1 underline-offset-4 transition-colors hover:decoration-current ${className}`;
  if (href.startsWith("/")) {
    return (
      <Link to={href} className={cls}>
        {children}
        <ArrowIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
      </Link>
    );
  }
  const isMail = href.startsWith("mailto:");
  return (
    <a href={href} className={cls} {...(isMail ? {} : external)}>
      {children}
      <ExternalIcon className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      {!isMail && <span className="sr-only">(opens in a new tab)</span>}
    </a>
  );
}

/** The mark's green dot, as fractions of its box. */
const WIRED_DOT = [
  WIRED_MARK.terminal.cx / WIRED_MARK.width,
  WIRED_MARK.terminal.cy / WIRED_MARK.height,
] as const;

/**
 * The wired-in mark, with a replayable wire and signal-green terminal. `intro` also draws it
 * on first paint (it ships in the prerendered HTML), in step with a CSS entrance around it;
 * `onIntroEnd` then gets where the green dot sits, as fractions of the mark's box, once it has
 * landed (at once if there is no animation).
 */
export function WiredMark({
  className = "",
  intro = false,
  onIntroEnd,
}: {
  className?: string;
  intro?: boolean;
  onIntroEnd?: (dot: readonly [number, number]) => void;
}) {
  const [replay, setReplay] = useState(intro ? 1 : 0);
  const svgRef = useRef<SVGSVGElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the intro plays once, on mount
  useEffect(() => {
    const dot = svgRef.current?.querySelector("circle");
    if (!intro || !onIntroEnd || !dot) return;
    let live = true;
    // A click mid-intro cancels it (rejecting `finished`); report all the same.
    const done = () => {
      if (live) onIntroEnd(WIRED_DOT);
    };
    Promise.all(dot.getAnimations().map((animation) => animation.finished)).then(done, done);
    return () => {
      live = false;
    };
  }, []);

  return (
    <button
      type="button"
      aria-label="Animate wired-in logo"
      className={`block cursor-pointer ${className}`}
      onClick={() => setReplay((count) => count + 1)}
    >
      <svg
        key={replay}
        ref={svgRef}
        viewBox={`0 0 ${WIRED_MARK.width} ${WIRED_MARK.height}`}
        fill="none"
        aria-hidden="true"
        className={`block h-auto w-full${replay ? " wired-mark-replay" : ""}`}
      >
        <path
          d={WIRED_MARK.wire}
          pathLength={1}
          stroke="currentColor"
          strokeWidth={WIRED_MARK.stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle {...WIRED_MARK.terminal} fill="var(--color-signal)" />
      </svg>
    </button>
  );
}

/**
 * Anything that says “wired-in” links to https://wiredin.dev. The href is the absolute
 * address (crawlers, copy-link, new tabs); a plain click is routed in-app so it never reloads.
 */
export function HomeLink({ children, className = "", ...rest }: Omit<ComponentProps<"a">, "href">) {
  const navigate = useNavigate();
  const jump = useSamePageJump()("/");
  return (
    <a
      href={`${site.url}/`}
      className={className}
      {...rest}
      onClick={(event) => {
        rest.onClick?.(event);
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        jump(event);
        if (event.defaultPrevented) return;
        event.preventDefault();
        navigate("/");
      }}
    >
      {children}
    </a>
  );
}

/** The “wired-in” wordmark. Pair it with WiredMark for the lockup. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={className}>wired-in</span>;
}

export function ArrowIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      {...props}
    >
      <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ExternalIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      {...props}
    >
      <path d="M8 16 16 8M9 8h7v7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function BlockIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="m16 3 12 7v13l-12 7-12-7V10Z" />
      <path d="m4 10 12 7 12-7M16 17v13M10 6.5l12 7M10 13.5l12-7" />
    </svg>
  );
}

export function CrosshairIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      aria-hidden="true"
      {...props}
    >
      <circle cx="16" cy="16" r="10" />
      <path d="M16 1v9m0 12v9M1 16h9m12 0h9" />
      <circle cx="16" cy="16" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Discord's mark (Simple Icons, CC0), in currentColor. */
export function DiscordIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.028C.533 9.046-.32 13.58.099 18.058a.08.08 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.1 14.1 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.011c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.099.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03ZM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418Z" />
    </svg>
  );
}

/** GitHub's mark (Simple Icons, CC0), in currentColor. */
export function GitHubIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

/** Steam's mark (Simple Icons, CC0), in currentColor. */
export function SteamIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z" />
    </svg>
  );
}
