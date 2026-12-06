import * as m from "motion/react-m";
import { type ReactNode, type Ref, useRef } from "react";
import { CopyAddress } from "@/components/CopyAddress";
import { SceneBox } from "@/components/SceneBox";
import { ButtonLink, DiscordIcon, Label, SectionLabel, TextLink } from "@/components/ui";
import { discordSummary, useDiscordStatus } from "@/lib/discord";
import { useNearViewport } from "@/lib/media";
import { site } from "@/lib/site";

const reveal = {
  initial: { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-8%" },
};

function StatusDot({ tone }: { tone: "ok" | "warn" }) {
  return (
    <span
      aria-hidden="true"
      className={`size-2 shrink-0 rounded-full ${
        tone === "ok"
          ? "bg-accent shadow-[0_0_10px_var(--accent)]"
          : "bg-[#ff9f1a] shadow-[0_0_8px_#ff9f1a]"
      }`}
    />
  );
}

function ServerCard({
  name,
  icon,
  status,
  address,
  facts,
  delay = 0,
  ref,
  className = "",
}: {
  name: string;
  icon: string;
  status: { label: string; tone: "ok" | "warn" };
  address: ReactNode;
  facts: { term: string; value: string }[];
  delay?: number;
  ref?: Ref<HTMLElement>;
  className?: string;
}) {
  return (
    <m.article
      ref={ref}
      {...reveal}
      transition={{ duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] }}
      aria-label={`${name} server`}
      className={`flex flex-col gap-8 rounded-[22px] bg-surface p-6 md:p-8 ${className}`}
    >
      <div className="flex items-start justify-between gap-4">
        <img
          loading="lazy"
          decoding="async"
          src={icon}
          alt=""
          width={56}
          height={56}
          className="size-12 object-contain md:size-14"
        />
        <span className="inline-flex items-center gap-2 rounded-full bg-[#0a0a0a] px-3 py-1.5 text-[#f2f2ec]">
          <StatusDot tone={status.tone} />
          <Label>{status.label}</Label>
        </span>
      </div>
      <div className="flex flex-col gap-4">
        <h3 className="text-[34px] font-bold leading-[0.98] tracking-[-0.025em] md:text-[44px]">
          {name}
        </h3>
        {address}
      </div>
      <dl className="mt-auto grid grid-cols-2 gap-4">
        {facts.map((fact) => (
          <div key={fact.term} className="flex flex-col gap-2">
            <dt>
              <Label className="text-muted">{fact.term}</Label>
            </dt>
            <dd className="text-[15px]">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </m.article>
  );
}

function DiscordCard() {
  const cardRef = useRef<HTMLElement>(null);
  const near = useNearViewport(cardRef, "600px 0px");
  const status = useDiscordStatus(near);
  return (
    <m.article
      ref={cardRef}
      {...reveal}
      transition={{ duration: 0.9, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Community Discord"
      className="flex flex-col gap-6 rounded-[22px] bg-inv p-6 text-inv-ink dark:bg-accent dark:text-black md:col-span-2 md:flex-row md:items-center md:justify-between md:p-8"
    >
      <div className="flex items-center gap-4">
        {status?.icon ? (
          <img
            loading="lazy"
            decoding="async"
            src={status.icon}
            alt=""
            width={56}
            height={56}
            className="size-12 rounded-[14px] md:size-14"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-[14px] bg-inv-line md:size-14"
          >
            <DiscordIcon className="size-6" />
          </span>
        )}
        <div className="flex flex-col gap-2">
          <h3 className="text-[22px] font-bold leading-none tracking-[-0.02em] md:text-[26px]">
            Server status lives in Discord.
          </h3>
          <p
            className="flex items-center gap-2 text-[15px] text-inv-muted dark:text-black/70"
            aria-live="polite"
          >
            {status ? (
              <>
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full bg-accent shadow-[0_0_10px_var(--accent)] dark:bg-black dark:shadow-[0_0_8px_rgb(0_0_0/0.45)]"
                />
                {discordSummary(status)}
              </>
            ) : (
              "Versions, maintenance notes and access details."
            )}
          </p>
        </div>
      </div>
      <ButtonLink
        href="/#contact"
        variant="inverse"
        className="w-fit self-end dark:hover:bg-white dark:hover:text-black md:self-auto"
      >
        Get the invite <span aria-hidden="true">↓</span>
      </ButtonLink>
    </m.article>
  );
}

/**
 * The Minecraft card, with a creeper standing behind it (lib/creeperScene): the box sits at the
 * card's top edge, mostly hidden behind the card, so only its head and shoulders show. Its
 * height sets the creeper's scale (44 model pixels tall, with extra headroom and width for the
 * voxel explosion); its bottom sits 14 model pixels below the card's top.
 */
function MinecraftCard() {
  const cardRef = useRef<HTMLElement>(null);
  return (
    <div className="relative isolate">
      <SceneBox
        className="absolute right-[calc(12%-55px)] bottom-[calc(100%-84px)] z-0 h-[264px] w-[220px] md:right-[calc(12%-85px)] md:bottom-[calc(100%-98px)] md:h-[308px] md:w-[300px]"
        load={({ box, canvas, onReady }) => {
          const cover = cardRef.current;
          if (!cover) return Promise.reject(new Error("servers: card not mounted"));
          return import("@/lib/creeperScene").then(({ mountCreeperScene }) =>
            mountCreeperScene({ box, canvas, cover, onReady }),
          );
        }}
      />
      <ServerCard
        ref={cardRef}
        className="relative z-10 h-full"
        name="Minecraft"
        icon="/assets/images/mcicon.svg"
        status={{ label: "Community-hosted", tone: "ok" }}
        address={<CopyAddress value={site.minecraft} label="Minecraft server" />}
        facts={[
          { term: "Version", value: "Listed in Discord" },
          { term: "Access", value: "Details in Discord" },
        ]}
      />
    </div>
  );
}

export function ServerSpec() {
  return (
    <section
      id="servers"
      aria-labelledby="servers-title"
      className="mx-auto flex min-h-[110svh] max-w-[1280px] flex-col justify-center px-4 pt-28 pb-24 md:px-8 md:pt-36 md:pb-32"
    >
      <SectionLabel n="04" className="text-muted">
        Community servers
      </SectionLabel>
      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_1fr] md:items-end">
        <h2
          id="servers-title"
          className="text-[12vw] font-bold leading-[0.96] tracking-[-0.03em] md:text-[6vw] xl:text-[80px]"
        >
          A place to play.
        </h2>
        <p className="max-w-[40ch] text-[17px] leading-[1.5] text-muted md:justify-self-end">
          Minecraft and Counter-Strike 2. Still up for the people who were there first.{" "}
          <TextLink href={site.discord} className="text-[17px]">
            Community Discord
          </TextLink>
        </p>
      </div>

      <div className="mt-28 grid gap-3 md:mt-32 md:grid-cols-2">
        <MinecraftCard />
        <ServerCard
          className="relative z-10"
          name="Counter-Strike 2"
          icon="/assets/images/cs2.webp"
          status={{ label: "Maintenance", tone: "warn" }}
          address={<CopyAddress value={site.counterStrike} label="Counter-Strike 2 server" />}
          facts={[
            { term: "Lineage", value: "lovetaps, since 2017" },
            { term: "Updates", value: "Posted in Discord" },
          ]}
          delay={0.06}
        />
        <DiscordCard />
      </div>
    </section>
  );
}
