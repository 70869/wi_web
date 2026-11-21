"use client";

import { useEffect, type ReactNode } from "react";
import { ThemeProvider as NextThemeProvider, useTheme } from "next-themes";

function ThemeColor() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    if (!resolvedTheme) return;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute(
        "content",
        resolvedTheme === "light" ? "#fafafa" : "#08090a",
      );
  }, [resolvedTheme]);
  return null;
}

export default function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemeProvider
      attribute="data-theme"
      defaultTheme="dark"
      enableSystem={false}
      storageKey="wired-in-theme"
      disableTransitionOnChange
    >
      <ThemeColor />
      {children}
    </NextThemeProvider>
  );
}
