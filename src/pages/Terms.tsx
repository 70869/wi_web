import { ContentPage, ContentSection } from "@/components/ContentPage";
import { site } from "@/lib/site";

export default function Terms() {
  return (
    <ContentPage
      label="Website terms / Updated October 23, 2026"
      title="A few things to know."
      intro="This website introduces wired-in, our work, and our history."
    >
      <ContentSection n="01" title="What this website provides">
        <p>
          wired-in is a tech collective making applications, software solutions, and free,
          open-source software. This website is informational. It does not sell subscriptions,
          provide file hosting, or offer a game-server management service.
        </p>
      </ContentSection>
      <ContentSection n="02" title="Applications and open-source projects">
        <p>
          Individual applications may have their own terms and privacy notices. Open-source software
          is governed by the license included in its repository. Publicly visible code should not be
          assumed to have a particular license; check the project before using or redistributing it.
        </p>
      </ContentSection>
      <ContentSection n="03" title="Using the site">
        <p>
          Please use this website responsibly. Do not attempt to disrupt it, access systems without
          permission, or use it to harm other people. Descriptions and links may change as our work
          develops.
        </p>
      </ContentSection>
      <ContentSection n="04" title="History and external links">
        <p>
          The lovetaps history and player figures describe our past community. They are not live
          server statistics or service guarantees. Links to third-party services are provided for
          context and contact.
        </p>
      </ContentSection>
      <ContentSection n="05" title="Questions and permissions">
        <p>
          For project inquiries, content permissions, or questions about these terms, email{" "}
          <a href={`mailto:${site.email}`}>{site.email}</a>.
        </p>
      </ContentSection>
    </ContentPage>
  );
}
