"use client";

import Image from "next/image";
import Lenis from "lenis";
import { useEffect, useRef } from "react";
import { ArrowIcon } from "@/components/common/Icons";

function between(start: number, end: number, value: number) {
  const progress = Math.min(1, Math.max(0, (value - start) / (end - start)));
  return progress * progress * (3 - 2 * progress);
}

export default function ImmersiveHero() {
  const heroRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hero = heroRef.current;
    const stage = stageRef.current;
    const overlay = overlayRef.current;
    const work = document.getElementById("work");
    if (!hero || !stage || !overlay || !work) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: Lenis | null = null;
    let frame = 0;
    let focusFrame = 0;
    let start = 0;
    let distance = 1;
    let stageHeight = 1;
    let pinEnabled = false;
    let lastProgress = -1;
    let lastHeaderState = "";

    // Geometry is measured on resize; scrolling only updates visual properties.
    function render() {
      if (!hero || !overlay || !work) return;
      const progress = pinEnabled
        ? Math.min(1, Math.max(0, (window.scrollY - start) / distance))
        : 0;
      const headerState = (
        pinEnabled
          ? progress > 0.68
          : window.scrollY - start > stageHeight * 0.72
      )
        ? "revealed"
        : "intro";

      if (headerState !== lastHeaderState) {
        hero.dataset.heroState = headerState;
        lastHeaderState = headerState;
      }
      if (Math.abs(progress - lastProgress) < 0.0001) return;
      lastProgress = progress;

      const mask = between(0.08, 1, progress);
      const copy = between(0.04, 0.58, progress);
      const reveal = between(0.2, 0.95, progress);
      hero.style.setProperty(
        "--hero-mask-start",
        (100 - mask * 210).toFixed(3) + "%",
      );
      hero.style.setProperty(
        "--hero-mask-middle",
        (115 - mask * 175).toFixed(3) + "%",
      );
      hero.style.setProperty(
        "--hero-mask-end",
        (130 - mask * 140).toFixed(3) + "%",
      );
      hero.style.setProperty(
        "--hero-image-scale",
        (1.08 - progress * 0.08).toFixed(4),
      );
      hero.style.setProperty(
        "--hero-image-shift",
        (-28 * progress).toFixed(2) + "px",
      );
      hero.style.setProperty("--hero-copy-opacity", (1 - copy).toFixed(4));
      hero.style.setProperty(
        "--hero-copy-shift",
        (-75 * copy).toFixed(2) + "px",
      );
      hero.style.setProperty("--hero-copy-blur", (6 * copy).toFixed(2) + "px");
      hero.style.setProperty("--hero-fallback-opacity", (1 - mask).toFixed(4));
      work.style.setProperty(
        "--work-lift",
        pinEnabled ? (72 * (1 - reveal)).toFixed(2) + "px" : "0px",
      );
      overlay.inert = pinEnabled && progress > 0.6;
    }

    function measure() {
      if (!hero || !stage) return;
      start = hero.getBoundingClientRect().top + window.scrollY;
      stageHeight = stage.getBoundingClientRect().height;
      const availableHeight =
        window.visualViewport?.height ?? window.innerHeight;
      pinEnabled = !motion.matches && stageHeight <= availableHeight + 1;
      hero.style.setProperty(
        "--hero-stage-height",
        stageHeight.toFixed(3) + "px",
      );
      hero.dataset.enhanced = String(pinEnabled);
      distance = Math.max(1, stageHeight * 0.9);
      lastProgress = -1;
      render();
    }

    function scheduleRender() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        render();
      });
    }

    function configureMotion() {
      if (!hero) return;
      lenis?.destroy();
      lenis = null;
      if (!motion.matches) {
        lenis = new Lenis({
          autoRaf: true,
          lerp: 0.085,
          smoothWheel: true,
          syncTouch: false,
          stopInertiaOnNavigate: true,
        });
        lenis.on("scroll", render);
      }
      measure();
    }

    function anchorOffset(target: HTMLElement) {
      // Lenis already includes CSS scroll-padding; only undo the reveal transform.
      const revealLift =
        target === work
          ? parseFloat(target.style.getPropertyValue("--work-lift")) || 0
          : 0;
      return -revealLift;
    }

    // Capture same-page links before the router so one scroll system owns them.
    function navigateAnchor(event: MouseEvent) {
      if (
        !lenis ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (
        !(anchor instanceof HTMLAnchorElement) ||
        anchor.download ||
        (anchor.target && anchor.target !== "_self")
      )
        return;
      const url = new URL(anchor.href);
      if (
        url.origin !== location.origin ||
        url.pathname !== location.pathname ||
        url.search !== location.search ||
        !url.hash
      )
        return;
      let id: string;
      try {
        id = decodeURIComponent(url.hash.slice(1));
      } catch {
        return;
      }
      const target = document.getElementById(id);
      if (!target) return;
      event.preventDefault();
      if (location.hash !== url.hash)
        history.pushState(history.state, "", url.hash);
      lenis.scrollTo(target, {
        offset: anchorOffset(target),
        onComplete: () => {
          const hadTabIndex = target.hasAttribute("tabindex");
          if (!hadTabIndex) target.setAttribute("tabindex", "-1");
          target.focus({ preventScroll: true });
          if (!hadTabIndex)
            target.addEventListener(
              "blur",
              () => target.removeAttribute("tabindex"),
              { once: true },
            );
        },
      });
    }

    // Keyboard focus must reveal controls that would otherwise be behind the scene.
    function revealFocusedWork(event: FocusEvent) {
      if (!work) return;
      if (
        pinEnabled &&
        lastProgress < 0.9 &&
        event.target instanceof HTMLElement &&
        event.target.matches(":focus-visible")
      ) {
        const section = work;
        const focused = event.target;
        cancelAnimationFrame(focusFrame);
        focusFrame = requestAnimationFrame(() => {
          focusFrame = 0;
          if (document.activeElement !== focused) return;
          lenis?.scrollTo(section, {
            immediate: true,
            offset: anchorOffset(section),
          });
        });
      }
    }

    configureMotion();
    const observer = new ResizeObserver(measure);
    observer.observe(hero);
    observer.observe(stage);
    window.addEventListener("scroll", scheduleRender, { passive: true });
    window.addEventListener("resize", measure);
    window.addEventListener("pageshow", measure);
    window.visualViewport?.addEventListener("resize", measure);
    document.addEventListener("click", navigateAnchor, true);
    work.addEventListener("focusin", revealFocusedWork);
    motion.addEventListener("change", configureMotion);

    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(focusFrame);
      lenis?.destroy();
      observer.disconnect();
      window.removeEventListener("scroll", scheduleRender);
      window.removeEventListener("resize", measure);
      window.removeEventListener("pageshow", measure);
      window.visualViewport?.removeEventListener("resize", measure);
      document.removeEventListener("click", navigateAnchor, true);
      work.removeEventListener("focusin", revealFocusedWork);
      motion.removeEventListener("change", configureMotion);
      work.style.removeProperty("--work-lift");
    };
  }, []);

  return (
    <section
      ref={heroRef}
      className="immersive-hero"
      aria-labelledby="hero-title"
      data-hero-state="intro"
    >
      <div ref={stageRef} className="hero-stage">
        <div className="hero-visual" aria-hidden="true">
          <Image
            className="hero-image"
            src="/assets/images/bgofficecs2.webp"
            alt=""
            fill
            sizes="100vw"
            preload
          />
        </div>
        <div ref={overlayRef} className="hero-overlay page-width">
          <div className="hero-content">
            <p className="eyebrow signal-label">
              Independent software collective
            </p>
            <h1 id="hero-title">
              We make
              <br />
              things work<span className="accent-stop">.</span>
            </h1>
            <p className="hero-description">
              We build applications and open-source tools for everyday
              problems.
            </p>
          </div>
          <div className="hero-bottom">
            <a className="text-link hero-link" href="#work">
              Explore our work
              <span className="hero-scroll-cue" aria-hidden="true">
                <ArrowIcon
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </span>
            </a>
            <p className="origin-tag">
              <span>From lovetaps.</span>
              <span>Since 2017.</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
