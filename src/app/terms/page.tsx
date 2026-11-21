import type { Metadata } from "next";
import ContentPage from "@/components/layout/ContentPage";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Website terms",
  description:
    "Information about using the wired-in website and our software projects.",
};

export default function Terms() {
  return (
    <ContentPage
      label="Website terms / Updated October 23, 2026"
      title="A few things to know."
      intro="This website introduces wired-in, our work, and our history."
    >
      <section>
        <h2>What this website provides</h2>
        <p>
          wired-in is a tech collective making applications, software solutions,
          and free, open-source software. This website is informational. It does
          not sell subscriptions, provide file hosting, or offer a game-server
          management service.
        </p>
      </section>
      <section>
        <h2>Applications and open-source projects</h2>
        <p>
          Individual applications may have their own terms and privacy notices.
          Open-source software is governed by the license included in its
          repository. Publicly visible code should not be assumed to have a
          particular license; check the project before using or redistributing
          it.
        </p>
      </section>
      <section>
        <h2>Using the site</h2>
        <p>
          Please use this website responsibly. Do not attempt to disrupt it,
          access systems without permission, or use it to harm other people.
          Descriptions and links may change as our work develops.
        </p>
      </section>
      <section>
        <h2>History and external links</h2>
        <p>
          The lovetaps history and player figures describe our past community.
          They are not live server statistics or service guarantees. Links to
          third-party services are provided for context and contact.
        </p>
      </section>
      <section>
        <h2>Questions and permissions</h2>
        <p>
          For project inquiries, content permissions, or questions about these
          terms, email <a href={`mailto:${site.email}`}>{site.email}</a>.
        </p>
      </section>
    </ContentPage>
  );
}
