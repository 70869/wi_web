import { useMemo, useRef } from "react";
import { AsciiField } from "@/components/AsciiField";
import { SceneBox } from "@/components/SceneBox";
import { buttonClass, DiscordIcon, Label, Quoted } from "@/components/ui";
import { useDiscordOnlineMembers } from "@/lib/discord";
import { useNearViewport } from "@/lib/media";
import { external, site } from "@/lib/site";

export function ContactCTA() {
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  /** Online names land in the field's open space, clear of the copy. */
  const avoid = useMemo(() => [labelsRef, headingRef, actionsRef], []);
  const near = useNearViewport(sectionRef, "600px 0px");
  const members = useDiscordOnlineMembers(near);
  const messages = useMemo(() => members.map(({ name }) => `@${name}`), [members]);
  const avatars = useMemo(() => members.map(({ avatar }) => avatar), [members]);

  return (
    <section
      id="contact"
      ref={sectionRef}
      aria-labelledby="contact-title"
      className="relative flex min-h-[520px] flex-col overflow-x-clip bg-paper text-ink md:min-h-[clamp(660px,72svh,760px)]"
    >
      <AsciiField
        cell={14}
        fade="cta"
        messages={messages}
        avatars={avatars}
        avoid={avoid}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      {members.length > 0 && (
        <p className="sr-only">
          Online Discord members: {members.map(({ name }) => name).join(", ")}
        </p>
      )}

      <div
        ref={labelsRef}
        className="relative z-10 mx-auto flex w-full max-w-[1280px] items-center justify-between px-4 pt-16 md:px-8 md:pt-24"
      >
        <Label className="text-muted">05 / Say hello</Label>
        <Quoted className="text-accent-ink">Contact</Quoted>
      </div>

      <div className="relative z-10 mx-auto mt-auto w-full max-w-[1280px] px-4 pb-20 md:pr-8 md:pb-24 md:pl-[calc(2rem+max(0px,300px-max(0px,(100vw-1280px)/2)))]">
        <div className="flex flex-col gap-10 pt-10 md:max-w-[720px] md:pt-12 md:pr-10">
          <h2
            id="contact-title"
            ref={headingRef}
            className="text-[16vw] font-bold leading-[0.94] tracking-[-0.035em] md:text-[8.4vw] xl:text-[112px]"
          >
            Something
            <br />
            in mind?
          </h2>
          <div ref={actionsRef} className="flex flex-col gap-4">
            <a
              href={site.discord}
              {...external}
              className={buttonClass(
                "solid",
                "h-14 w-fit max-w-full px-6 text-[16px] md:h-16 md:px-8 md:text-[20px]",
              )}
            >
              <DiscordIcon className="size-5 shrink-0 md:size-6" />
              <span className="truncate">Find us on Discord</span>
              <span className="sr-only">(opens in a new tab)</span>
            </a>
            <a
              href={`mailto:${site.email}`}
              title={site.email}
              className={buttonClass("accent", "w-fit")}
            >
              Or email us <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </div>

      <SceneBox
        className="absolute inset-x-0 top-0 bottom-0 z-[5]"
        load={({ box, canvas, onReady }) => {
          const section = sectionRef.current;
          const heading = headingRef.current;
          if (!section || !heading) return Promise.reject(new Error("contact: not mounted"));
          return import("@/lib/ctaScene").then(({ mountCtaScene }) =>
            mountCtaScene({ box, canvas, section, heading, onReady }),
          );
        }}
      />
    </section>
  );
}
