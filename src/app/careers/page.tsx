import type { Metadata } from "next";
import ContentPage from "@/components/layout/ContentPage";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Build with us",
  description:
    "Connect with wired-in about collaboration, applications, and open-source software.",
};

export default function Careers() {
  return (
    <ContentPage
      label="Build with us"
      title="Curious minds welcome."
      intro="We welcome developers, designers, and anyone interested in collaborating on software."
    >
      <section>
        <h2>Start with a conversation.</h2>
        <p>
          Interested in collaborating with wired-in? Tell us what you enjoy
          making, share something you’ve worked on, and let us know what you
          have in mind.
        </p>
        <a
          className="button button-primary"
          href={`mailto:${site.email}?subject=Building%20with%20wired-in`}
        >
          Get in touch <span aria-hidden="true">↗</span>
        </a>
      </section>
      <section>
        <h2>Contribute to open source</h2>
        <p>
          You can also get involved through our open-source work, including
          cleanup for Windows. Each project’s README and license explain how to
          use it and where contributions fit.
        </p>
      </section>
    </ContentPage>
  );
}
