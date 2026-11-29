import { useEffect, useRef, useState } from "react";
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

/**
 * The collective, behind a whole card: each member's photo fills it, frosted (blurred, softly
 * lit and washed with the card colour so the copy stays readable), and shows sharp on top
 * (mobile) or on the right (md up), fading out before it reaches the copy. The card leaves
 * room for the photo above the copy on mobile. Members cross-fade one into the next.
 * Every photo stays mounted and only opacity changes, so each fade is smooth from the start.
 */
export function MemberWall() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [index, setIndex] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    resolvePhotos().then((list) => {
      if (live) setPhotos(list);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || photos.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    const io = new IntersectionObserver(([entry]) => {
      clearInterval(timer);
      if (entry.isIntersecting)
        timer = window.setInterval(() => setIndex((i) => (i + 1) % photos.length), HOLD_MS);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      clearInterval(timer);
    };
  }, [photos.length]);

  const fade = "transition-opacity duration-[1400ms] ease-[cubic-bezier(0.4,0,0.2,1)]";

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] ${fade} ${photos.length ? "opacity-100" : "opacity-0"}`}
    >
      {/* Frosted photos, full card */}
      {photos.map((photo, i) => (
        <img
          loading="lazy"
          decoding="async"
          key={photo.name}
          src={photo.src}
          alt=""
          width={720}
          height={720}
          className={`absolute inset-0 size-full scale-110 object-cover blur-2xl saturate-[1.35] ${fade} ${i === index ? "opacity-100" : "opacity-0"}`}
        />
      ))}
      {/* Frost: the card colour washed over the blur, a little lighter toward the top right */}
      <div className="absolute inset-0 bg-surface/60" />
      <div className="absolute inset-0 bg-[radial-gradient(70%_90%_at_100%_0%,rgb(255_255_255/0.14),transparent_70%)]" />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-surface/40 to-surface/75 md:bg-gradient-to-r md:from-surface/75 md:via-surface/30 md:via-35% md:to-transparent md:to-75%" />

      {/*
       * The member, sharp: above the copy on mobile (fading down), on the right from md up
       * (fading left, over most of its width). The masks follow smoothstep / smootherstep curves, so the edge has no visible line.
       */}
      <div className="absolute inset-x-0 top-0 h-[280px] [mask-image:linear-gradient(to_bottom,#000_30%,rgb(0_0_0/0.957)_38.75%,rgb(0_0_0/0.844)_47.5%,rgb(0_0_0/0.684)_56.25%,rgb(0_0_0/0.5)_65%,rgb(0_0_0/0.316)_73.75%,rgb(0_0_0/0.156)_82.5%,rgb(0_0_0/0.043)_91.25%,transparent_100%)] md:inset-x-auto md:inset-y-0 md:right-0 md:h-auto md:w-[62%] md:[mask-image:linear-gradient(to_left,#000_18%,rgb(0_0_0/0.991)_26.2%,rgb(0_0_0/0.942)_34.4%,rgb(0_0_0/0.837)_42.6%,rgb(0_0_0/0.683)_50.8%,rgb(0_0_0/0.5)_59%,rgb(0_0_0/0.317)_67.2%,rgb(0_0_0/0.163)_75.4%,rgb(0_0_0/0.058)_83.6%,rgb(0_0_0/0.009)_91.8%,transparent_100%)]">
        {photos.map((photo, i) => (
          <img
            loading="lazy"
            decoding="async"
            key={photo.name}
            src={photo.src}
            alt=""
            width={720}
            height={720}
            className={`absolute inset-0 size-full object-cover ${fade} ${i === index ? "opacity-100" : "opacity-0"}`}
          />
        ))}
      </div>
    </div>
  );
}
