import type { Metadata } from "next";
import ContentPage from "@/components/layout/ContentPage";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Copyright inquiries",
  description:
    "Contact wired-in about content permissions or copyright concerns.",
};

export default function Copyright() {
  return (
    <ContentPage
      label="Copyright inquiries"
      title="Respect for what people make."
      intro="Have a concern about material on this website? Let us know."
    >
      <section>
        <h2>Contact us about content</h2>
        <p>
          Email{" "}
          <a href={`mailto:${site.email}?subject=Copyright%20inquiry`}>
            {site.email}
          </a>{" "}
          with a link to the material, a description of the original work, your
          relationship to that work, and a way to reach you. We can then review
          the concern and follow up.
        </p>
      </section>
      <section>
        <h2>Software licenses</h2>
        <p>
          For source code, check the license in the specific project’s
          repository. Each project’s license sets out its permissions and
          conditions.
        </p>
      </section>
    </ContentPage>
  );
}
