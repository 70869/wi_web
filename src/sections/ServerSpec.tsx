import { m } from "motion/react";
import type { ReactNode } from "react";
import { CopyAddress } from "@/components/CopyAddress";
import { ButtonLink, DiscordIcon, Label, SectionLabel, TextLink } from "@/components/ui";
import { discordSummary, useDiscordStatus } from "@/lib/discord";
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
}: {
  name: string;
  icon: string;
  status: { label: string; tone: "ok" | "warn" };
  address: ReactNode;
  facts: { term: string; value: string }[];
  delay?: number;
}) {
  return (
    <m.article
      {...reveal}
      transition={{ duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] }}
      aria-label={`${name} server`}
      className="flex flex-col gap-8 rounded-[22px] bg-surface p-6 md:p-8"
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
        <h3 className="text-[34px] font-bold leading-[0.95] tracking-[-0.045em] md:text-[44px]">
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
  const status = useDiscordStatus();
  return (
    <m.article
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
          <h3 className="text-[22px] font-bold leading-none tracking-[-0.04em] md:text-[26px]">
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
        href={site.discord}
        variant="inverse"
        className="w-fit self-end dark:hover:bg-white dark:hover:text-black md:self-auto"
      >
        Join the Discord <span aria-hidden="true">↗</span>
      </ButtonLink>
    </m.article>
  );
}

export function ServerSpec() {
  return (
    <section
      id="servers"
      aria-labelledby="servers-title"
      className="mx-auto flex min-h-[100svh] max-w-[1280px] flex-col justify-center px-4 pt-28 pb-16 md:px-8 md:pt-32"
    >
      <SectionLabel n="04" className="text-muted">
        Community servers
      </SectionLabel>
      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_1fr] md:items-end">
        <h2
          id="servers-title"
          className="text-[12vw] font-bold leading-[0.92] tracking-[-0.055em] md:text-[6vw] xl:text-[80px]"
        >
          A place to play.
        </h2>
        <p className="max-w-[40ch] text-[17px] leading-[1.5] text-muted md:justify-self-end">
          Our Minecraft and Counter-Strike 2 servers, run for the community that started as
          lovetaps.{" "}
          <TextLink href={site.discord} className="text-[17px]">
            Community Discord
          </TextLink>
        </p>
      </div>

      <div className="mt-14 grid gap-3 md:grid-cols-2">
        <ServerCard
          name="Minecraft"
          icon="/assets/images/mcicon.svg"
          status={{ label: "Community-hosted", tone: "ok" }}
          address={<CopyAddress value={site.minecraft} label="Minecraft server" />}
          facts={[
            { term: "Version", value: "Listed in Discord" },
            { term: "Access", value: "Details in Discord" },
          ]}
        />
        <ServerCard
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
