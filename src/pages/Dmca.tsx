import { ContentPage, ContentSection } from "@/components/ContentPage";
import { site } from "@/lib/site";

export default function Dmca() {
  return (
    <ContentPage
      label="Copyright inquiries"
      title="Respect for what people make."
      intro="Have a concern about material on this website? Let us know."
    >
      <ContentSection n="01" title="Contact us about content">
        <p>
          Email <a href={`mailto:${site.email}?subject=Copyright%20inquiry`}>{site.email}</a> with a
          link to the material, a description of the original work, your relationship to that work,
          and a way to reach you. We can then review the concern and follow up.
        </p>
      </ContentSection>
      <ContentSection n="02" title="Software licenses">
        <p>
          For source code, check the license in the specific project’s repository. Each project’s
          license sets out its permissions and conditions.
        </p>
      </ContentSection>
    </ContentPage>
  );
}
