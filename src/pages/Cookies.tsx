import { Link } from "react-router";
import { ContentPage, ContentSection } from "@/components/ContentPage";
import { external, site } from "@/lib/site";

export default function Cookies() {
  return (
    <ContentPage
      label="Cookies & storage / Updated October 23, 2026"
      title="A lighter footprint."
      intro="This information applies to this website, rather than every wired-in application."
    >
      <ContentSection n="01" title="Cookies and local storage">
        <p>
          We save your light or dark theme choice in your browser’s local storage under
          “wired-in-theme”. This preference stays in your browser and can be removed through your
          browser’s site-data settings. The interface does not set cookies or include a login,
          checkout, embedded video, or embedded social feed.
        </p>
      </ContentSection>
      <ContentSection n="02" title="Analytics">
        <p>
          The site includes Vercel Web Analytics. Vercel documents its analytics as using aggregated
          statistics without third-party cookies. For details about the information involved, see
          our <Link to="/privacy">privacy notice</Link> and{" "}
          <a href="https://vercel.com/docs/analytics/privacy-policy" {...external}>
            Vercel’s documentation
          </a>
          .
        </p>
      </ContentSection>
      <ContentSection n="03" title="Links to other websites">
        <p>
          Following links to services such as Discord, GitHub, Steam, or Reddit opens their
          websites, where their own cookie and storage practices apply. You can control cookies and
          website storage through your browser settings.
        </p>
      </ContentSection>
      <ContentSection n="04" title="Get in touch">
        <p>
          Questions can be sent to <a href={`mailto:${site.email}`}>{site.email}</a>.
        </p>
      </ContentSection>
    </ContentPage>
  );
}
