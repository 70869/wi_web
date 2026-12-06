import { useEffect, useRef, useState } from "react";
import { Label } from "@/components/ui";
import { useNearViewport } from "@/lib/media";
import { memberSources, members } from "@/lib/members";

const HOLD_MS = 4200;
type Photo = { name: string; src: string };

/** First source of each member that actually loads; members with none are left out. */
function resolvePhotos(): Promise<Photo[]> {
  const load = (src: string) =>
    new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.onload = () => (img.naturalWidth ? resolve(src) : reject());
      img.onerror = reject;
      img.src = src;
    });
  return Promise.all(
    members.map(async (member) => {
      for (const src of memberSources(member)) {
        try {
          return { name: member.name, src: await load(src) };
        } catch {
          // Try the next source.
        }
      }
      return null;
    }),
  ).then((list) => list.filter((photo): photo is Photo => photo !== null));
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/**
 * Singular unframed portrait plate for the collective.
 * Cross-fades cleanly through loaded members and steps forward on click.
 */
export function MemberWall({ className = "" }: { className?: string }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [index, setIndex] = useState(0);
  const ref = useRef<HTMLElement>(null);
  const near = useNearViewport(ref, "600px 0px");

  useEffect(() => {
    if (!near) return;
    let live = true;
    resolvePhotos().then((list) => {
      if (live) setPhotos(list);
    });
    return () => {
      live = false;
    };
  }, [near]);

  useEffect(() => {
    const el = ref.current;
    if (!el || photos.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    let visible = false;
    let hovered = false;
    const sync = () => {
      clearInterval(timer);
      timer = 0;
      if (visible && !hovered && !document.hidden) {
        timer = window.setInterval(() => setIndex((i) => (i + 1) % photos.length), HOLD_MS);
      }
    };
    const io = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      sync();
    });
    const onEnter = () => {
      hovered = true;
      sync();
    };
    const onLeave = () => {
      hovered = false;
      sync();
    };
    io.observe(el);
    el.addEventListener("pointerenter", onEnter);
    el.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      el.removeEventListener("pointerenter", onEnter);
      el.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", sync);
      clearInterval(timer);
    };
  }, [photos.length]);

  const active = photos[index];
  const step = () => {
    if (photos.length > 1) setIndex((i) => (i + 1) % photos.length);
  };

  return (
    <figure ref={ref} className={`flex flex-col gap-3 ${className}`}>
      <button
        type="button"
        onClick={step}
        disabled={photos.length < 2}
        aria-label={active ? `${active.name}, next collective member` : "Collective member"}
        className="relative aspect-square w-full cursor-pointer overflow-hidden bg-surface disabled:cursor-default"
      >
        {photos.map((photo, i) => {
          const isCurrent = i === index;
          return (
            <img
              key={photo.name}
              src={photo.src}
              alt={`${photo.name}, wired-in`}
              width={720}
              height={720}
              loading="lazy"
              decoding="async"
              aria-hidden={!isCurrent}
              className={`absolute inset-0 size-full object-cover transition-opacity duration-1000 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                isCurrent ? "opacity-100" : "opacity-0"
              }`}
            />
          );
        })}
      </button>

      <figcaption className="flex min-h-[14px] items-center justify-between gap-4 text-muted">
        <Label className="text-ink">{active?.name ?? "wired-in"}</Label>
        {photos.length > 0 && (
          <Label className="tabular-nums">
            {pad(index + 1)} <span aria-hidden="true">/</span> {pad(photos.length)}
          </Label>
        )}
      </figcaption>
    </figure>
  );
}
