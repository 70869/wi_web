import { switchTheme, useTheme } from "@/lib/theme";

/**
 * Day / night button: one round icon, matched to the Contact pill beside it. The sun shows in
 * light theme and the moon in dark. Switching spins the old icon out and the new one in, while
 * the new theme circles out from the button. Driven by CSS from <html data-theme>, so
 * prerendered markup never flashes.
 */
export function ThemeSwitch({ className = "" }: { className?: string }) {
  const dark = useTheme() === "dark";

  return (
    <button
      type="button"
      aria-pressed={dark}
      aria-label="Dark theme"
      title={dark ? "Switch to light theme" : "Switch to dark theme"}
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        switchTheme(dark ? "light" : "dark", {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        });
      }}
      className={`group relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-[#0a0a0a] text-[#f7f7f2] transition-[background-color,transform] duration-300 active:scale-90 dark:bg-accent dark:text-black ${className}`}
    >
      {/* Its own view-transition layer, so the icon can spin while the new theme circles in */}
      <span
        aria-hidden="true"
        style={{ viewTransitionName: "theme-icon" }}
        className="relative grid size-5 place-items-center"
      >
        <SunIcon className="absolute size-5 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-45 dark:scale-50 dark:-rotate-90 dark:opacity-0" />
        <MoonIcon className="absolute size-[18px] scale-50 rotate-90 opacity-0 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:dark:-rotate-12 dark:scale-100 dark:rotate-0 dark:opacity-100" />
      </span>
    </button>
  );
}

function SunIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={className}>
      <circle cx="8" cy="8" r="3" fill="currentColor" />
      <path
        d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6 13 13M3 13l1.4-1.4M11.6 4.4 13 3"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={className}>
      <path d="M10.5 2.5a5.5 5.5 0 1 0 3 9.6A6 6 0 0 1 10.5 2.5Z" fill="currentColor" />
    </svg>
  );
}
