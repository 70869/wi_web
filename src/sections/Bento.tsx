import { m } from "motion/react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { MemberWall } from "@/components/MemberWall";
import { Label, SectionLabel, TextLink } from "@/components/ui";
import { site } from "@/lib/site";

const reveal = {
  initial: { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-8%" },
};

function Card({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <m.div
      {...reveal}
      transition={{ duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] }}
      className={`relative flex flex-col overflow-hidden rounded-[22px] p-6 md:p-8 ${className}`}
    >
      {children}
    </m.div>
  );
}

function Keycap({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-11 items-end justify-start rounded-[8px] px-2 pb-1.5 font-mono text-[10.5px] leading-none font-semibold uppercase shadow-[0_4px_0_0_rgb(0_0_0/0.28),inset_0_1px_0_rgb(255_255_255/0.22)] transition-[transform,box-shadow] duration-100 group-hover:translate-y-[2px] group-hover:shadow-[0_2px_0_0_rgb(0_0_0/0.28),inset_0_1px_0_rgb(255_255_255/0.22)] group-active:translate-y-[4px] group-active:shadow-[0_0_0_0_rgb(0_0_0/0.28)] ${className}`}
    >
      {children}
    </span>
  );
}

export function Bento() {
  return (
    <section
      id="open-source"
      aria-labelledby="bento-title"
      className="mx-auto max-w-[1280px] px-4 py-24 md:px-8 md:py-36"
    >
      <SectionLabel n="03" className="text-muted">
        How we work
      </SectionLabel>
      <h2
        id="bento-title"
        className="mt-6 max-w-[16ch] text-[12vw] font-bold leading-[0.92] tracking-[-0.055em] md:text-[6vw] xl:text-[80px]"
      >
        Open code. Real players. Things that work.
      </h2>

      <div className="mt-14 grid gap-3 md:grid-cols-6">
        <Card className="min-h-[240px] bg-[#ebebe5] dark:bg-[#1b1b19] md:order-4 md:col-span-3">
          <span
            aria-hidden="true"
            className="absolute top-5 right-6 font-mono text-[64px] leading-none font-medium tracking-[-0.08em] text-ink/[0.08] md:right-7 md:text-[84px]"
          >
            {"{/}"}
          </span>
          <Label className="relative text-muted">Open source / MIT</Label>
          <div className="relative mt-auto flex flex-col items-start gap-4 pt-8">
            <h3 className="text-[30px] font-bold leading-[0.95] tracking-[-0.045em] md:text-[36px]">
              Open-source software.
            </h3>
            <p className="max-w-[42ch] text-[17px] leading-[1.5] text-muted">
              What we build is open. Read the code, contribute to a project, or build on it.
            </p>
            <TextLink href={site.github} className="text-[15px]">
              See our work on GitHub
            </TextLink>
          </div>
        </Card>

        <Card delay={0.08} className="bg-inv text-inv-ink md:order-2 md:col-span-2">
          <Label className="text-inv-muted">Players / month</Label>
          <span className="mt-8 text-[64px] font-bold leading-none tracking-[-0.06em] md:text-[76px]">
            10,000
          </span>
          <p className="mt-3 text-[15px] text-inv-muted">On our original Counter-Strike servers.</p>
        </Card>

        <Card delay={0.14} className="bg-accent text-black md:order-3 md:col-span-2">
          <Label className="text-black/70">Since 2017</Label>
          <h3 className="mt-8 text-[30px] font-bold leading-[0.95] tracking-[-0.045em]">
            It all started
            <br />
            with just a tap.
          </h3>
          <p className="mt-3 text-[15px] text-black/75">For the love of the game.</p>
        </Card>

        <Card
          delay={0.06}
          className="bg-surface pt-[232px] md:order-1 md:col-span-4 md:row-span-2 md:min-h-[440px] md:pt-8"
        >
          <MemberWall />
          <div className="relative flex flex-col items-start md:mt-auto">
            <Label className="text-muted">Build the scene</Label>
            <h3 className="mt-4 text-[28px] font-bold leading-[1] tracking-[-0.04em] md:text-[56px] md:leading-[0.95] md:tracking-[-0.045em]">
              motive?
            </h3>
            <p className="mt-2 max-w-[30ch] text-[15px] text-muted md:mt-4 md:text-[17px] md:leading-[1.5]">
              Developers, designers and anyone who wants to push the future with us.
            </p>
            <Link
              to="/careers"
              className="group mt-8 grid w-fit grid-cols-[2.75rem_2.75rem_6.25rem] gap-1.5"
            >
              <Keycap className="bg-[#2b2b29] text-[#f7f7f2]">W</Keycap>
              <Keycap className="bg-[#2b2b29] text-[#f7f7f2]">I</Keycap>
              <Keycap className="justify-between bg-signal text-black">
                <span>Enter</span>
                <svg
                  viewBox="0 0 12 12"
                  aria-hidden="true"
                  className="size-[10.5px]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M10 2v4.5H2.5M5 4 2.5 6.5 5 9" />
                </svg>
              </Keycap>
              <span className="sr-only">Build with us</span>
            </Link>
          </div>
        </Card>

        <Card
          delay={0.12}
          className="min-h-[240px] bg-[#ebebe5] dark:bg-[#1b1b19] md:order-5 md:col-span-3"
        >
          <div className="flex items-center justify-between">
            <Label className="text-muted">Privacy</Label>
            <span className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-accent shadow-[0_0_10px_var(--accent)]" />
              <Label className="text-muted">By design</Label>
            </span>
          </div>
          <div className="mt-auto flex flex-col items-start gap-4 pt-8">
            <h3 className="text-[30px] font-bold leading-[0.95] tracking-[-0.045em] md:text-[36px]">
              Private by default.
            </h3>
            <p className="max-w-[42ch] text-[17px] leading-[1.5] text-muted">
              Privacy is a default, not a setting you have to find. Software should do its job
              without watching you do it, and say plainly what it needs and why.
            </p>
            <TextLink href="/privacy" className="text-[15px]">
              Read our privacy notes
            </TextLink>
          </div>
        </Card>
      </div>
    </section>
  );
}
