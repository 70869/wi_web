import type { ReactNode } from "react";
import { AsciiField } from "./AsciiField";
import { ArrowIcon, HomeLink, Label, Wordmark } from "./ui";

export function ContentPage({
  label,
  title,
  intro,
  children,
}: {
  label: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <main id="main-content" className="relative">
      {/* A strip of the dot field up top, faded out well before any copy starts. */}
      <AsciiField
        fade="band"
        className="pointer-events-none absolute inset-x-0 top-0 h-[34svh] w-full"
        cell={12}
      />
      <div className="relative mx-auto max-w-[1200px] px-4 pt-[calc(34svh-2rem)] pb-28 md:px-8">
        <HomeLink className="group inline-flex items-center gap-2 bg-paper py-1 pr-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted transition-colors hover:text-ink">
          <ArrowIcon className="size-3.5 rotate-180 transition-transform group-hover:-translate-x-0.5" />
          Back to <Wordmark />
        </HomeLink>
        <header className="content-header-enter mt-10 border-b border-line pb-12">
          <Label className="text-muted">{label}</Label>
          <h1 className="mt-5 max-w-[14ch] text-[clamp(3rem,9vw,7.5rem)] font-bold leading-[0.96] tracking-[-0.03em] text-balance">
            {title}
          </h1>
          <p className="mt-6 max-w-[44ch] text-[19px] leading-[1.45] text-muted md:text-[21px]">
            {intro}
          </p>
        </header>
        <div className="flex flex-col">{children}</div>
      </div>
    </main>
  );
}

/** A numbered row on a content page: number + heading on the left, body on the right. */
export function ContentSection({
  n,
  title,
  children,
}: {
  n: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-4 border-b border-line py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-10 md:py-14">
      <div className="flex items-baseline gap-4">
        <Label className="text-muted">{n}</Label>
        <h2 className="text-[24px] font-semibold leading-tight tracking-[-0.015em] md:text-[28px]">
          {title}
        </h2>
      </div>
      <div className="flex max-w-[60ch] flex-col items-start gap-5 text-[17px] leading-[1.6] text-ink/85 [&_p_a]:underline [&_p_a]:decoration-current/30 [&_p_a]:underline-offset-4 [&_p_a:hover]:decoration-current">
        {children}
      </div>
    </section>
  );
}
