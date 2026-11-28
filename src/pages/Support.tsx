import { ContentPage, ContentSection } from "@/components/ContentPage";
import { ButtonLink, TextLink } from "@/components/ui";
import { site } from "@/lib/site";

export default function Support() {
  return (
    <ContentPage
      label="Support / wired-in"
      title="Let’s work it out."
      intro="Get help with cleanup, other wired-in projects, or our community servers."
    >
      <ContentSection n="01" title="cleanup for Windows">
        <p>
          Check the project’s issue tracker for known problems or report a reproducible bug. Include
          your Windows version, what you were trying to do, and what happened. Please leave
          passwords, tokens, and private file contents out of public reports.
        </p>
        <ButtonLink href={site.cleanup.issues}>View or report an issue ↗</ButtonLink>
        <TextLink href={site.cleanup.discord}>cleanup support on Discord</TextLink>
      </ContentSection>
      <ContentSection n="02" title="Community servers">
        <p>
          Check the community Discord for supported Minecraft versions and how to join. The
          Counter-Strike 2 server is under maintenance; updates are posted in the Discord first.
        </p>
        <TextLink href={site.discord}>Community Discord</TextLink>
      </ContentSection>
      <ContentSection n="03" title="Something else?">
        <p>
          For other projects, collaboration, or general questions, email{" "}
          <a href={`mailto:${site.email}`}>{site.email}</a>.
        </p>
      </ContentSection>
    </ContentPage>
  );
}
