"use client";

import { useEffect, useState } from "react";
import { site } from "@/lib/site";

type CopyState = "idle" | "copied" | "failed";

export default function ServerAddress() {
  const [state, setState] = useState<CopyState>("idle");

  useEffect(() => {
    if (state !== "copied") return;
    const timeout = setTimeout(() => setState("idle"), 3000);
    return () => clearTimeout(timeout);
  }, [state]);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(site.minecraft);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="server-address-block">
      <div className="server-address-row">
        <code>{site.minecraft}</code>
        <button
          type="button"
          className="copy-button"
          onClick={copyAddress}
          data-copied={state === "copied"}
          aria-label="Copy Minecraft server address"
        >
          {state === "copied" ? "Copied" : "Copy address"}
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            {state === "copied" ? (
              <path d="m5 12 4 4L19 6" />
            ) : (
              <>
                <rect x="8" y="8" width="12" height="12" rx="2" />
                <path d="M15 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3" />
              </>
            )}
          </svg>
        </button>
      </div>
      <p
        className={state === "failed" ? "copy-status" : "sr-only"}
        role="status"
      >
        {state === "copied"
          ? "Address copied."
          : state === "failed"
            ? "Select and copy the address above."
            : ""}
      </p>
    </div>
  );
}
