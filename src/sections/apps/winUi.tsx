import type { ReactNode } from "react";

export function WinButton({
  accent = false,
  disabled = false,
  onClick,
  children,
}: {
  accent?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-8 shrink-0 cursor-pointer items-center rounded-[4px] border px-3.5 text-[12.5px] font-medium transition-[background-color,opacity] disabled:cursor-not-allowed disabled:opacity-45 ${
        accent
          ? "border-transparent bg-(--w-accent) text-(--w-accent-ink) hover:brightness-110"
          : "border-(--w-stroke) bg-(--w-button) hover:bg-(--w-hover)"
      }`}
    >
      {children}
    </button>
  );
}

export function WindowButtons() {
  return (
    <span aria-hidden="true" className="flex h-full text-(--w-text2)">
      {["M4 8h8", "M4.5 4.5h7v7h-7z", "m4.5 4.5 7 7m0-7-7 7"].map((d) => (
        <span key={d} className="flex h-full w-11 items-center justify-center">
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="size-3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
          >
            <path d={d} />
          </svg>
        </span>
      ))}
    </span>
  );
}
