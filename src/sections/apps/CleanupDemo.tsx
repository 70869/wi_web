import { AnimatePresence, m } from "motion/react";
import { type ReactNode, useMemo, useRef, useState } from "react";

/*
 * A working miniature of cleanup: pick apps, review them, "uninstall"; sort Downloads with a
 * preview first; undo file moves from History. Example data only, nothing leaves the page.
 */

type App = { id: string; name: string; publisher: string; size: number; tile: string };

const APPS: App[] = [
  {
    id: "trial",
    name: "Photo Editor Trial",
    publisher: "Trialware Inc.",
    size: 2140,
    tile: "#7c5cd6",
  },
  {
    id: "blender",
    name: "Blender 4.2",
    publisher: "Blender Foundation",
    size: 1229,
    tile: "#e2731b",
  },
  { id: "steam", name: "Steam", publisher: "Valve", size: 812, tile: "#1b2838" },
  { id: "gimp", name: "GIMP 2.10", publisher: "The GIMP Team", size: 498, tile: "#6d5f4c" },
  { id: "obs", name: "OBS Studio", publisher: "OBS Project", size: 412, tile: "#302e31" },
  { id: "vlc", name: "VLC media player", publisher: "VideoLAN", size: 176, tile: "#e8770e" },
  { id: "audacity", name: "Audacity", publisher: "Audacity Team", size: 92, tile: "#2a62b5" },
  {
    id: "toolbar",
    name: "Search Toolbar Helper",
    publisher: "Unknown publisher",
    size: 38,
    tile: "#8a8f94",
  },
  { id: "zip", name: "7-Zip 24.08", publisher: "Igor Pavlov", size: 6, tile: "#3b3f44" },
];

type Group = "Pictures" | "Documents" | "Installers" | "Archives";
const FILES: { name: string; group: Group }[] = [
  { name: "IMG_2041.jpg", group: "Pictures" },
  { name: "invoice-october.pdf", group: "Documents" },
  { name: "obs-studio-setup.exe", group: "Installers" },
  { name: "Screenshot 2026-11-02.png", group: "Pictures" },
  { name: "photos-backup.zip", group: "Archives" },
  { name: "resume-final-v3.docx", group: "Documents" },
  { name: "vlc-3.0.21-win64.exe", group: "Installers" },
  { name: "wallpaper.png", group: "Pictures" },
  { name: "project-assets.zip", group: "Archives" },
];
const GROUPS: Group[] = ["Pictures", "Documents", "Installers", "Archives"];

type View = "apps" | "organize" | "history";
type Entry = {
  id: number;
  kind: "uninstall" | "move";
  title: string;
  detail: string;
  undone: boolean;
};

const fmt = (mb: number) => (mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${mb} MB`);

export function CleanupDemo() {
  const [view, setView] = useState<View>("apps");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [removing, setRemoving] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [organize, setOrganize] = useState<"list" | "preview" | "done">("list");
  const [history, setHistory] = useState<Entry[]>([]);
  const nextId = useRef(1);

  const installed = APPS.filter((app) => !removed.has(app.id));
  const visible = installed.filter((app) =>
    `${app.name} ${app.publisher}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const picked = installed.filter((app) => selected.has(app.id));
  const pickedSize = picked.reduce((sum, app) => sum + app.size, 0);
  const total = installed.reduce((sum, app) => sum + app.size, 0);
  const grouped = useMemo(
    () => GROUPS.map((group) => ({ group, files: FILES.filter((f) => f.group === group) })),
    [],
  );

  const log = (entry: Omit<Entry, "id" | "undone">) =>
    setHistory((list) => [{ ...entry, id: nextId.current++, undone: false }, ...list]);

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const uninstall = () => {
    const queue = picked.map((app) => app.id);
    const freed = pickedSize;
    setReviewing(false);
    queue.forEach((id, i) => {
      setTimeout(() => setRemoving(id), i * 420);
      setTimeout(
        () => {
          setRemoved((current) => new Set(current).add(id));
          setSelected((current) => {
            const next = new Set(current);
            next.delete(id);
            return next;
          });
          if (i === queue.length - 1) setRemoving(null);
        },
        i * 420 + 380,
      );
    });
    log({
      kind: "uninstall",
      title: queue.length === 1 ? `Removed ${picked[0].name}` : `Removed ${queue.length} apps`,
      detail: `${fmt(freed)} freed, each through its own uninstaller`,
    });
  };

  const applyMoves = () => {
    setOrganize("done");
    log({
      kind: "move",
      title: `Sorted ${FILES.length} files in Downloads`,
      detail: "Into 4 folders",
    });
  };

  const undo = (id: number) => {
    setHistory((list) => list.map((e) => (e.id === id ? { ...e, undone: true } : e)));
    setOrganize("list");
  };

  const reset = () => {
    setView("apps");
    setQuery("");
    setSelected(new Set());
    setRemoved(new Set());
    setRemoving(null);
    setReviewing(false);
    setOrganize("list");
    setHistory([]);
  };

  return (
    <div className="win relative flex h-full min-h-[520px] flex-col overflow-hidden rounded-[10px] text-(--w-text) shadow-[0_40px_90px_-40px_rgb(0_0_0/0.55)] ring-1 ring-(--w-stroke) [font-family:var(--win-font)]">
      {/* Title bar */}
      <div className="flex h-10 shrink-0 items-center justify-between pl-3 text-[12px]">
        <span className="flex items-center gap-2">
          <img
            loading="lazy"
            decoding="async"
            src="/assets/brand/cleanup.svg"
            alt=""
            width={16}
            height={16}
            className="size-4"
          />
          cleanup
        </span>
        <WindowButtons />
      </div>

      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
        {/* Sidebar */}
        <nav
          aria-label="cleanup demo"
          className="flex shrink-0 gap-1 px-2 pb-2 sm:w-[168px] sm:flex-col sm:pb-3"
        >
          <SideItem icon="apps" active={view === "apps"} onClick={() => setView("apps")}>
            Applications
          </SideItem>
          <SideItem icon="folder" active={view === "organize"} onClick={() => setView("organize")}>
            Organize
          </SideItem>
          <SideItem icon="history" active={view === "history"} onClick={() => setView("history")}>
            History
            {history.length > 0 && (
              <span className="ml-auto rounded-full bg-(--w-accent) px-1.5 text-[10px] leading-[16px] text-(--w-accent-ink)">
                {history.length}
              </span>
            )}
          </SideItem>
          <button
            type="button"
            onClick={reset}
            className="mt-auto hidden h-8 cursor-pointer items-center rounded-[5px] px-3 text-left text-[12px] text-(--w-text2) hover:bg-(--w-hover) sm:flex"
          >
            Reset demo
          </button>
        </nav>

        {/* Content */}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col rounded-tl-[8px] border-t border-l border-(--w-stroke) bg-(--w-layer) px-4 pt-4 sm:px-6 sm:pt-5">
          {view === "apps" && (
            <>
              <Heading title="Applications" sub={`${installed.length} apps · ${fmt(total)}`} />
              <label className="mt-3 flex h-8 shrink-0 items-center gap-2 rounded-[4px] border border-(--w-stroke) border-b-(--w-text2)/40 bg-(--w-field) px-2.5 text-[13px]">
                <span className="sr-only">Search apps</span>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search apps"
                  className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-(--w-text2)"
                />
                <Glyph name="search" />
              </label>
              <ul className="mt-3 min-h-0 flex-1 overflow-y-auto rounded-[6px] border border-(--w-stroke) bg-(--w-card) [scrollbar-width:thin]">
                <AnimatePresence initial={false}>
                  {visible.map((app) => (
                    <m.li
                      key={app.id}
                      initial={false}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden border-b border-(--w-stroke) last:border-b-0"
                    >
                      {/* biome-ignore lint/a11y/noLabelWithoutControl: the input is inside Checkbox */}
                      <label
                        className={`flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors hover:bg-(--w-hover) ${selected.has(app.id) ? "bg-(--w-selected)" : ""} ${removing === app.id ? "opacity-40" : ""}`}
                      >
                        <Checkbox
                          checked={selected.has(app.id)}
                          onChange={() => toggle(app.id)}
                          label={app.name}
                        />
                        <span
                          aria-hidden="true"
                          className="flex size-7 shrink-0 items-center justify-center rounded-[6px] text-[12px] font-semibold text-white"
                          style={{ background: app.tile }}
                        >
                          {app.name[0]}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-[13px] font-semibold">{app.name}</span>
                          <span className="truncate text-[11.5px] text-(--w-text2)">
                            {removing === app.id ? "Uninstalling…" : app.publisher}
                          </span>
                        </span>
                        <span className="text-[12px] tabular-nums text-(--w-text2)">
                          {fmt(app.size)}
                        </span>
                      </label>
                    </m.li>
                  ))}
                </AnimatePresence>
                {visible.length === 0 && (
                  <li className="px-3 py-6 text-center text-[13px] text-(--w-text2)">
                    {installed.length ? "No apps match." : "Nothing left to remove."}
                  </li>
                )}
              </ul>
              <div className="flex h-14 shrink-0 items-center justify-between gap-3 text-[12.5px]">
                <span className="text-(--w-text2)">
                  {picked.length
                    ? `${picked.length} selected · ${fmt(pickedSize)}`
                    : "Select apps to remove"}
                </span>
                <WinButton
                  accent
                  disabled={!picked.length || removing !== null}
                  onClick={() => setReviewing(true)}
                >
                  Review
                </WinButton>
              </div>
            </>
          )}

          {view === "organize" && (
            <>
              <Heading
                title="Organize"
                sub={
                  organize === "done"
                    ? "Downloads is sorted."
                    : organize === "preview"
                      ? "Preview: where each file will go."
                      : `Downloads · ${FILES.length} loose files`
                }
              />
              <div className="mt-3 min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
                {organize === "list" && (
                  <ul className="rounded-[6px] border border-(--w-stroke) bg-(--w-card)">
                    {FILES.map((file) => (
                      <li
                        key={file.name}
                        className="flex items-center gap-2.5 border-b border-(--w-stroke) px-3 py-2 text-[13px] last:border-b-0"
                      >
                        <Glyph name="file" />
                        <span className="truncate">{file.name}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {organize !== "list" && (
                  <div className="grid grid-cols-2 gap-2">
                    {grouped.map(({ group, files }, gi) => (
                      <m.div
                        key={group}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, delay: gi * 0.06 }}
                        className="rounded-[6px] border border-(--w-stroke) bg-(--w-card) p-3"
                      >
                        <div className="flex items-center gap-2 text-[13px] font-semibold">
                          <Glyph name="folder" />
                          {group}
                          <span className="ml-auto text-[11.5px] font-normal text-(--w-text2)">
                            {organize === "done" ? `${files.length} moved` : `+${files.length}`}
                          </span>
                        </div>
                        <ul className="mt-2 flex flex-col gap-1">
                          {files.map((file) => (
                            <li key={file.name} className="truncate text-[11.5px] text-(--w-text2)">
                              {file.name}
                            </li>
                          ))}
                        </ul>
                      </m.div>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex h-14 shrink-0 items-center justify-end gap-2">
                {organize === "list" && (
                  <WinButton accent onClick={() => setOrganize("preview")}>
                    Preview
                  </WinButton>
                )}
                {organize === "preview" && (
                  <>
                    <WinButton onClick={() => setOrganize("list")}>Back</WinButton>
                    <WinButton accent onClick={applyMoves}>
                      Move {FILES.length} files
                    </WinButton>
                  </>
                )}
                {organize === "done" && (
                  <WinButton onClick={() => setView("history")}>Open History</WinButton>
                )}
              </div>
            </>
          )}

          {view === "history" && (
            <>
              <Heading
                title="History"
                sub={
                  history.length
                    ? `${history.length} change${history.length === 1 ? "" : "s"}`
                    : "No changes yet."
                }
              />
              <ul className="mt-3 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto [scrollbar-width:thin]">
                {history.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center gap-3 rounded-[6px] border border-(--w-stroke) bg-(--w-card) px-3 py-2.5"
                  >
                    <Glyph name={entry.kind === "move" ? "folder" : "apps"} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span
                        className={`truncate text-[13px] font-semibold ${entry.undone ? "line-through opacity-60" : ""}`}
                      >
                        {entry.title}
                      </span>
                      <span className="truncate text-[11.5px] text-(--w-text2)">
                        {entry.undone ? "Undone. Files are back in Downloads." : entry.detail}
                      </span>
                    </span>
                    {entry.kind === "move" && !entry.undone && (
                      <WinButton onClick={() => undo(entry.id)}>Undo</WinButton>
                    )}
                  </li>
                ))}
                {!history.length && (
                  <li className="rounded-[6px] border border-dashed border-(--w-stroke) px-3 py-6 text-center text-[13px] text-(--w-text2)">
                    Remove an app or sort a folder, then check back here.
                  </li>
                )}
              </ul>
              <div className="h-4 shrink-0" />
            </>
          )}

          {/* Review dialog */}
          <AnimatePresence>
            {reviewing && (
              <m.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="absolute inset-0 z-10 flex items-center justify-center bg-black/35 p-4"
              >
                <m.div
                  role="dialog"
                  aria-label="Review apps to remove"
                  initial={{ scale: 0.96, y: 8 }}
                  animate={{ scale: 1, y: 0 }}
                  exit={{ scale: 0.98, y: 4 }}
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full max-w-[360px] rounded-[8px] border border-(--w-stroke) bg-(--w-dialog) p-5 shadow-2xl"
                >
                  <h4 className="text-[18px] font-semibold">You’re in control.</h4>
                  <p className="mt-1 text-[12.5px] text-(--w-text2)">
                    Each app leaves through its own uninstaller.
                  </p>
                  <ul className="mt-3 flex max-h-[150px] flex-col gap-1 overflow-y-auto text-[13px]">
                    {picked.map((app) => (
                      <li key={app.id} className="flex justify-between gap-3">
                        <span className="truncate">{app.name}</span>
                        <span className="tabular-nums text-(--w-text2)">{fmt(app.size)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 flex justify-end gap-2">
                    <WinButton onClick={() => setReviewing(false)}>Cancel</WinButton>
                    <WinButton accent onClick={uninstall}>
                      Uninstall {picked.length}
                    </WinButton>
                  </div>
                </m.div>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function Heading({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="shrink-0">
      <h4 className="text-[24px] font-semibold leading-tight tracking-[-0.01em] [font-family:var(--win-font-display)] sm:text-[28px]">
        {title}
      </h4>
      <p className="text-[12.5px] text-(--w-text2)">{sub}</p>
    </div>
  );
}

function SideItem({
  icon,
  active,
  onClick,
  children,
}: {
  icon: GlyphName;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`relative flex h-9 flex-1 cursor-pointer items-center gap-2.5 rounded-[5px] px-3 text-[13px] transition-colors sm:flex-none ${active ? "bg-(--w-hover)" : "hover:bg-(--w-hover)"}`}
    >
      {active && (
        <span className="absolute top-1/2 left-0 h-4 w-[3px] -translate-y-1/2 rounded-full bg-(--w-accent)" />
      )}
      <Glyph name={icon} />
      <span className="hidden min-[420px]:inline">{children}</span>
    </button>
  );
}

function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <span className="relative flex size-[18px] shrink-0">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        aria-label={`Select ${label}`}
        className="peer absolute inset-0 cursor-pointer opacity-0"
      />
      <span
        aria-hidden="true"
        className={`flex size-full items-center justify-center rounded-[4px] border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-(--w-accent) ${checked ? "border-(--w-accent) bg-(--w-accent) text-(--w-accent-ink)" : "border-(--w-text2)/60 bg-(--w-field)"}`}
      >
        {checked && (
          <svg
            aria-hidden="true"
            viewBox="0 0 12 12"
            className="size-2.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="m2.5 6.2 2.3 2.3 4.7-4.9" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
    </span>
  );
}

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

type GlyphName = "apps" | "folder" | "history" | "file" | "search";
const GLYPHS: Record<GlyphName, string> = {
  apps: "M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z",
  folder: "M2 4.5h4l1.5 1.5H14v6.5H2z",
  history: "M8 3a5 5 0 1 1-4.6 3M3 3v3h3M8 5.5V8l2 1.5",
  file: "M4 2h5l3 3v9H4zM9 2v3h3",
  search: "M7 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm3 7 3 3",
};

function Glyph({ name }: { name: GlyphName }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.1"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={GLYPHS[name]} />
    </svg>
  );
}
