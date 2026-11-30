import { ContentPage, ContentSection } from "@/components/ContentPage";
import { ButtonLink, TextLink } from "@/components/ui";
import { site } from "@/lib/site";

export default function Careers() {
  return (
    <ContentPage
      label="Build with us"
      title="Make something with us."
      intro="Developers, designers, anyone who makes things."
    >
      <ContentSection n="01" title="Start with a conversation.">
        <p>Tell us what you make. Send something you’ve worked on.</p>
        <ButtonLink href={`mailto:${site.email}?subject=Building%20with%20wired-in`}>
          Get in touch ↗
        </ButtonLink>
      </ContentSection>
      <ContentSection n="02" title="Contribute to open source.">
        <p>
          You can also get involved through our open-source work, including cleanup for Windows.
          Each project’s README and license explain how to use it and where contributions fit.
        </p>
        <TextLink href={site.cleanup.repository}>cleanup on GitHub</TextLink>
      </ContentSection>
    </ContentPage>
  );
}
