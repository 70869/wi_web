import { useEffect, useState } from "react";

type CopyState = "idle" | "copied" | "failed";

export function CopyAddress({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState<CopyState>("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timeout = setTimeout(() => setState("idle"), 2600);
    return () => clearTimeout(timeout);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <code className="font-mono text-[15px] font-medium tracking-[-0.01em] select-all">
        {value}
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy ${label} address`}
        className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 font-mono text-[10.5px] uppercase tracking-[0.14em] transition-colors duration-200 active:translate-y-px ${
          state === "copied"
            ? "bg-accent text-black"
            : "bg-ink text-paper hover:bg-accent hover:text-black"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          className="size-3"
        >
          {state === "copied" ? (
            <path d="m5 12 4 4L19 6" strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <>
              <rect x="8" y="8" width="12" height="12" rx="2" />
              <path d="M15 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3" />
            </>
          )}
        </svg>
        {state === "copied" ? "Copied" : "Copy"}
      </button>
      <span role="status" className={state === "failed" ? "text-[13px] text-muted" : "sr-only"}>
        {state === "copied"
          ? "Address copied."
          : state === "failed"
            ? "Select the address to copy it."
            : ""}
      </span>
    </div>
  );
}
