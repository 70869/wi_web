import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { useSamePageJump } from "@/lib/scroll";
import { navigation } from "@/lib/site";
import { ThemeSwitch } from "./ThemeSwitch";
import { HomeLink, Wordmark } from "./ui";

const sectionIds = navigation.map((item) => item.href.split("#")[1]);

// useLayoutEffect warns during server rendering; the pill only matters in the browser.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** The section crossing a line 40% down the viewport, if it has a nav link. */
function useActiveSection(enabled: boolean) {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setActive(null);
      return;
    }
    let frame = 0;
    const measure = () => {
      frame = 0;
      const line = window.innerHeight * 0.4;
      let next: string | null = null;
      for (const id of sectionIds) {
        const rect = document.getElementById(id)?.getBoundingClientRect();
        if (rect && rect.top <= line && rect.bottom > line) {
          next = id;
          break;
        }
      }
      setActive((current) => (current === next ? current : next));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [enabled]);

  return active;
}

export function Nav() {
  const { pathname } = useLocation();
  const [hidden, setHidden] = useState(false);
  const active = useActiveSection(pathname === "/");
  const jump = useSamePageJump();
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [pill, setPill] = useState<{ x: number; width: number } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuOpenRef = useRef(false);
  menuOpenRef.current = menuOpen;
  const menuId = useId();
  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // The phone menu closes on navigation, Escape, a tap outside, or growing past the breakpoint.
  // biome-ignore lint/correctness/useExhaustiveDependencies: close whenever the route changes
  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const wide = matchMedia("(min-width: 768px)");
    const onWide = () => wide.matches && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    wide.addEventListener("change", onWide);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
      wide.removeEventListener("change", onWide);
    };
  }, [menuOpen]);

  // Hide after 240px when scrolling down, return as soon as the visitor scrolls up.
  useEffect(() => {
    let previous = window.scrollY;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const next = y > previous && y > 240 && !menuOpenRef.current;
      previous = y;
      setHidden((current) => (current === next ? current : next));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  // Measure the active <li> so the accent pill can slide behind it.
  useIsoLayoutEffect(() => {
    const index = active ? sectionIds.indexOf(active) : -1;
    const li = itemRefs.current[index];
    setPill(li ? { x: li.offsetLeft, width: li.offsetWidth } : null);
  }, [active]);

  return (
    <header
      ref={headerRef}
      onFocusCapture={() => setHidden(false)}
      className={`fixed inset-x-0 top-3 z-50 px-3 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] md:top-4 ${
        hidden ? "-translate-y-[150%]" : "translate-y-0"
      }`}
    >
      <nav
        aria-label="Main"
        className="relative mx-auto flex h-14 max-w-[1120px] items-center justify-between gap-3 rounded-full border border-line bg-paper/75 pr-[7px] pl-5 backdrop-blur-xl backdrop-saturate-150"
      >
        <HomeLink
          className="flex items-center text-[23px] font-bold tracking-[-0.02em]"
          aria-label="wired-in, home"
        >
          <Wordmark />
        </HomeLink>

        {/* Centred on the bar itself, not between the logo and the buttons. */}
        <ul className="absolute top-1/2 left-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-1 md:flex">
          <li
            aria-hidden="true"
            style={{
              transform: `translate3d(${pill?.x ?? 0}px, 0, 0)`,
              width: pill ? `${pill.width}px` : 0,
              opacity: pill ? 1 : 0,
            }}
            className="pointer-events-none absolute top-0 left-0 h-full rounded-full bg-accent transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          />
          {navigation.map((item, i) => {
            const isActive = active === sectionIds[i];
            return (
              <li
                key={item.href}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                className="relative"
              >
                <Link
                  to={item.href}
                  onClick={jump(item.href)}
                  aria-current={isActive ? "location" : undefined}
                  className={`block rounded-full px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.14em] transition-colors duration-300 ${
                    isActive ? "text-black" : "text-ink/70 hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-2">
          <ThemeSwitch />
          <Link
            to="/#contact"
            onClick={jump("/#contact")}
            className="hidden h-10 shrink-0 sm:inline-flex items-center gap-2 rounded-full bg-[#0a0a0a] px-5 text-[14px] font-semibold tracking-[-0.01em] text-[#f7f7f2] transition-[background-color,color,transform] duration-200 hover:bg-accent hover:text-black active:translate-y-px dark:bg-accent dark:text-black dark:hover:bg-[#f2f2ec]"
          >
            Contact
          </Link>
          <button
            ref={menuButtonRef}
            type="button"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((open) => !open)}
            className="relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-[#0a0a0a] text-[#f7f7f2] transition-[background-color,transform] duration-200 active:scale-95 md:hidden dark:bg-accent dark:text-black"
          >
            {/* Two bars that fold into an X */}
            <span
              aria-hidden="true"
              className={`absolute h-[1.5px] w-4 rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${menuOpen ? "rotate-45" : "-translate-y-[3.5px]"}`}
            />
            <span
              aria-hidden="true"
              className={`absolute h-[1.5px] w-4 rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${menuOpen ? "-rotate-45" : "translate-y-[3.5px]"}`}
            />
          </button>
        </div>
      </nav>

      {/* Phone menu: drops out of the bar */}
      {menuOpen && (
        <div
          id={menuId}
          className="nav-menu-enter mx-auto mt-2 max-w-[1120px] origin-top overflow-hidden rounded-[28px] border border-line bg-paper/90 p-2 backdrop-blur-xl backdrop-saturate-150 md:hidden"
        >
          <nav aria-label="Sections">
            <ul className="flex flex-col">
              {navigation.map((item, i) => {
                const isActive = active === sectionIds[i];
                return (
                  <li key={item.href}>
                    <Link
                      to={item.href}
                      onClick={(event) => {
                        jump(item.href)(event);
                        setMenuOpen(false);
                      }}
                      aria-current={isActive ? "location" : undefined}
                      className={`flex items-center justify-between rounded-[20px] px-4 py-3.5 text-[22px] font-semibold tracking-[-0.015em] transition-colors ${
                        isActive ? "bg-accent text-black" : "text-ink active:bg-ink/5"
                      }`}
                    >
                      {item.label}
                      <span className="font-mono text-[11px] font-normal tracking-[0.14em] opacity-60">
                        0{i + 1}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Link
              to="/#contact"
              onClick={(event) => {
                jump("/#contact")(event);
                setMenuOpen(false);
              }}
              className="mt-2 flex h-12 items-center justify-center rounded-full bg-[#0a0a0a] text-[15px] font-semibold text-[#f7f7f2] dark:bg-accent dark:text-black"
            >
              Contact
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
