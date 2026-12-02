import { useMemo } from "react";
import { AsciiField } from "@/components/AsciiField";
import { buttonClass, DiscordIcon, Label, Quoted } from "@/components/ui";
import { useDiscordOnlineUsernames } from "@/lib/discord";
import { external, site } from "@/lib/site";

/** Inverse CTA with the shader's opposite variant. The mask keeps the wires clear of the copy. */
export function ContactCTA() {
  const usernames = useDiscordOnlineUsernames();
  const messages = useMemo(() => usernames.map((name) => `@${name}`), [usernames]);

  return (
    <section
      id="contact"
      aria-labelledby="contact-title"
      className={`relative flex min-h-[100svh] flex-col overflow-hidden bg-inv text-inv-ink`}
    >
      <AsciiField
        surface="inverse"
        cell={14}
        fade="cta"
        messages={messages}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      {usernames.length > 0 && (
        <p className="sr-only">Online Discord members: {usernames.join(", ")}</p>
      )}

      <div className="relative z-10 mx-auto flex w-full max-w-[1280px] items-center justify-between px-4 pt-20 md:px-8 md:pt-28">
        <Label className="text-inv-muted">05 / Say hello</Label>
        <Quoted className="text-inv-accent">Contact</Quoted>
      </div>

      <div className="relative z-10 mx-auto mt-auto w-full max-w-[1280px] px-4 pb-10 md:px-8 md:pb-16">
        <div className="flex flex-col gap-10 pt-6 md:max-w-[60%] md:pr-10">
          <h2
            id="contact-title"
            className="text-[16vw] font-bold leading-[0.88] tracking-[-0.06em] md:text-[8.4vw] xl:text-[112px]"
          >
            Something
            <br />
            in mind?
          </h2>
          <div className="flex flex-col gap-4">
            <a
              href={site.discord}
              {...external}
              className={buttonClass(
                "inverse",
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
    </section>
  );
}
