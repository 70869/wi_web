import type { Metadata } from "next";
import ContentPage from "@/components/layout/ContentPage";
import { ExternalIcon } from "@/components/common/Icons";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Support",
  description:
    "Help with cleanup for Windows, wired-in projects, and community servers.",
};

export default function Support() {
  return (
    <ContentPage
      label="Support / wired-in"
      title="Let’s work it out."
      intro="Get help with cleanup, other wired-in projects, or our community servers."
    >
      <section>
        <h2>cleanup for Windows</h2>
        <p>
          Check the project’s issue tracker for known problems or report a
          reproducible bug. Include your Windows version, what you were trying
          to do, and what happened. Please leave passwords, tokens, and private
          file contents out of public reports.
        </p>
        <a
          className="button button-primary"
          href={site.cleanup.issues}
          target="_blank"
          rel="noopener noreferrer"
        >
          View or report an issue <ExternalIcon />
        </a>
        <p>
          <a
            className="text-link"
            href={site.cleanup.discord}
            target="_blank"
            rel="noopener noreferrer"
          >
            cleanup support on Discord <ExternalIcon />
          </a>
        </p>
      </section>
      <section>
        <h2>Community servers</h2>
        <p>
          Check the community Discord for supported Minecraft versions and how
          to join. The Counter-Strike 2 server is under maintenance. See{" "}
          <a
            href={site.serverDetails}
            target="_blank"
            rel="noopener noreferrer"
          >
            etebong.com/servers
          </a>{" "}
          for server details.
        </p>
        <a
          className="text-link"
          href={site.discord}
          target="_blank"
          rel="noopener noreferrer"
        >
          Community Discord <ExternalIcon />
        </a>
      </section>
      <section>
        <h2>Something else?</h2>
        <p>
          For other projects, collaboration, or general questions, email{" "}
          <a href={`mailto:${site.email}`}>{site.email}</a>.
        </p>
      </section>
    </ContentPage>
  );
}
