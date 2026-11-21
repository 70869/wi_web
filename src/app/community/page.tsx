import type { Metadata } from "next";
import ContentPage from "@/components/layout/ContentPage";
import { ExternalIcon } from "@/components/common/Icons";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Community",
  description:
    "The people behind wired-in. From lovetaps and movement servers to cleanup and open-source software.",
};

export default function Community() {
  return (
    <ContentPage
      label="Community / Since 2017"
      title="It started with people."
      intro="Counter-Strike brought us together. Making things gave us a reason to keep going."
    >
      <section>
        <h2>The lovetaps days.</h2>
        <p>
          lovetaps began in 2017 as a group of Counter-Strike players. We hosted
          servers to bring back the movement mechanics we missed. A 2020
          Reddit post about flashboosting helped more players find us. Our
          servers reached 10,000 monthly players in those days.
        </p>
        <a
          className="text-link"
          href={site.steam}
          target="_blank"
          rel="noopener noreferrer"
        >
          The original Steam group <ExternalIcon />
        </a>
        <a
          className="text-link"
          href={site.reddit}
          target="_blank"
          rel="noopener noreferrer"
        >
          The flashboosting post <ExternalIcon />
        </a>
      </section>
      <section>
        <h2>What we build today</h2>
        <p>
          wired-in now builds applications and open-source tools. One of our
          projects is cleanup, a Windows utility for reviewing app removals
          and organizing folders.
        </p>
        <a
          className="text-link"
          href={site.cleanup.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          Meet cleanup <ExternalIcon />
        </a>
      </section>
      <section>
        <h2>Stay connected.</h2>
        <p>Talk about projects, ask about the servers, or say hello.</p>
        <a
          className="button button-primary"
          href={site.discord}
          target="_blank"
          rel="noopener noreferrer"
        >
          Join the community Discord <ExternalIcon />
        </a>
      </section>
    </ContentPage>
  );
}
