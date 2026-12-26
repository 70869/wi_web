import { type KeyboardEvent, useRef, useState } from "react";
import { useNearViewport } from "@/lib/media";
import { type Member, memberSources, members } from "@/lib/members";

/** A member's picture over their initial, which stands in until (or unless) a picture loads. */
function Portrait({ member, shown, load }: { member: Member; shown: boolean; load: boolean }) {
  const sources = memberSources(member);
  const [source, setSource] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const src = load ? sources[source] : undefined;
  return (
    <div
      className={`absolute inset-0 flex items-center justify-center bg-surface transition-opacity duration-300 motion-reduce:transition-none ${
        shown ? "opacity-100" : "opacity-0"
      }`}
    >
      <span className="text-[40cqw] font-bold leading-none tracking-[-0.04em] text-muted">
        {member.name[0]}
      </span>
      {src && (
        <img
          src={src}
          alt=""
          width={720}
          height={720}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setSource((n) => n + 1)}
          className={`absolute inset-0 size-full object-cover ${loaded ? "" : "opacity-0"}`}
        />
      )}
    </div>
  );
}

/**
 * Everyone in the collective by name, next to a portrait of whoever is picked. Pointing at,
 * focusing or tapping a name picks it.
 */
export function Roster() {
  const ref = useRef<HTMLDivElement>(null);
  const near = useNearViewport(ref, "600px 0px");
  const [active, setActive] = useState(0);

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    // From the focused name, not the picked one: hovering moves the pick but not the focus.
    const buttons = [...event.currentTarget.querySelectorAll("button")];
    const from = buttons.indexOf(event.target as HTMLButtonElement);
    buttons[(from + step + buttons.length) % buttons.length]?.focus();
  };

  return (
    <div
      ref={ref}
      className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,360px)] md:gap-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,456px)]"
    >
      <ul onKeyDown={onKeyDown} className="grid auto-rows-fr">
        {members.map((member, i) => (
          <li key={member.name}>
            <button
              type="button"
              aria-pressed={i === active}
              onPointerEnter={(event) => event.pointerType === "mouse" && setActive(i)}
              onFocus={() => setActive(i)}
              onClick={() => setActive(i)}
              className={`flex size-full min-h-12 cursor-pointer items-center text-left text-[36px] font-bold leading-none tracking-[-0.03em] transition-colors duration-300 md:text-[44px] lg:text-[56px] ${
                i === active ? "text-ink" : "text-muted"
              }`}
            >
              {member.name}
            </button>
          </li>
        ))}
      </ul>

      <div
        aria-hidden="true"
        className="@container relative order-first aspect-square w-full overflow-hidden md:order-none"
      >
        {members.map((member, i) => (
          <Portrait key={member.name} member={member} load={near} shown={i === active} />
        ))}
      </div>
    </div>
  );
}
