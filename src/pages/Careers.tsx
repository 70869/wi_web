import { ContentPage, ContentSection } from "@/components/ContentPage";
import { ButtonLink, TextLink } from "@/components/ui";
import { site } from "@/lib/site";

export default function Careers() {
  return (
    <ContentPage
      label="Build with us"
      title="Curious minds welcome."
      intro="We welcome developers, designers, and anyone interested in collaborating on software."
    >
      <ContentSection n="01" title="Start with a conversation.">
        <p>
          Interested in collaborating with wired-in? Tell us what you enjoy making, share something
          you’ve worked on, and let us know what you have in mind.
        </p>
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
