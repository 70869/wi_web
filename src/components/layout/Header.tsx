"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { navigation } from "@/lib/site";
import ThemeToggle from "@/components/common/ThemeToggle";

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  const mobileNavigation = useRef<HTMLElement>(null);

  useEffect(() => {
    const desktop = window.matchMedia(
      "(min-width: 1101px) and (hover: hover) and (pointer: fine)",
    );
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setMenuOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    mobileNavigation.current?.querySelector("a")?.focus();
    const closeOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !header.current?.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [menuOpen]);

  return (
    <header
      ref={header}
      className="site-header"
      onBlur={(event) => {
        if (menuOpen && !event.currentTarget.contains(event.relatedTarget)) {
          setMenuOpen(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && menuOpen) {
          setMenuOpen(false);
          menuButton.current?.focus();
        }
      }}
    >
      <div className="page-width header-inner">
        <Link
          href="/"
          className="wordmark"
          aria-label="wired-in home"
          onClick={() => setMenuOpen(false)}
        >
          (wired<span>-</span>in)
        </Link>
        <nav aria-label="Main navigation" className="desktop-nav">
          {navigation.map((link) => (
            <Link key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>
        <Link href="/#contact" className="header-contact">
          Contact
        </Link>
        <ThemeToggle />
        <button
          ref={menuButton}
          className="menu-toggle"
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span>{menuOpen ? "Close" : "Menu"}</span>
        </button>
      </div>
      <nav
        ref={mobileNavigation}
        id="mobile-navigation"
        aria-label="Mobile navigation"
        className="mobile-nav"
        data-lenis-prevent
        hidden={!menuOpen}
      >
        {navigation.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            onClick={() => setMenuOpen(false)}
          >
            {link.label}
          </Link>
        ))}
        <Link href="/#contact" onClick={() => setMenuOpen(false)}>
          Contact
        </Link>
      </nav>
    </header>
  );
}
