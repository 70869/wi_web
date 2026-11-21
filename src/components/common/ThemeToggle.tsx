"use client";

import { useTheme } from "next-themes";

export default function ThemeToggle() {
  const { setTheme } = useTheme();
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={() =>
        setTheme(
          (document.documentElement.dataset.theme ?? "dark") === "dark"
            ? "light"
            : "dark",
        )
      }
    >
      <span className="theme-disc" aria-hidden="true" />
      <span className="theme-choice theme-choice-light">
        <span className="sr-only">Switch to </span>
        <span className="theme-name">Light</span>
        <span className="sr-only"> theme</span>
      </span>
      <span className="theme-choice theme-choice-dark">
        <span className="sr-only">Switch to </span>
        <span className="theme-name">Dark</span>
        <span className="sr-only"> theme</span>
      </span>
    </button>
  );
}
