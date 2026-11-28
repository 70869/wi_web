import { Link } from "react-router";
import { ContentPage, ContentSection } from "@/components/ContentPage";
import { external, site } from "@/lib/site";

export default function Privacy() {
  return (
    <ContentPage
      label="Privacy / Updated October 23, 2026"
      title="Your privacy."
      intro="This page describes this website. Individual applications may have their own privacy notices."
    >
      <ContentSection n="01" title="Browsing the website">
        <p>
          This site does not provide account registration, checkout, or file uploads. Our hosting
          provider may process request information, such as IP addresses and technical logs, to
          deliver and protect the website.
        </p>
      </ContentSection>
      <ContentSection n="02" title="Website analytics">
        <p>
          We include Vercel Web Analytics to understand aggregate website usage when enabled on our
          deployment. This can include pages visited, referring sites, approximate location, and
          browser or device information. Vercel describes this service as using aggregated
          statistics without third-party cookies.
        </p>
        <p>
          Read{" "}
          <a href="https://vercel.com/docs/analytics/privacy-policy" {...external}>
            Vercel’s analytics privacy documentation
          </a>{" "}
          for details.
        </p>
      </ContentSection>
      <ContentSection n="03" title="Theme preference">
        <p>
          Your light or dark theme choice is stored locally in your browser. It is not sent to us.
          See our <Link to="/cookies">storage information</Link> for details.
        </p>
      </ContentSection>
      <ContentSection n="04" title="When you contact us">
        <p>
          Email and Discord links open those services. If you contact us, the information you choose
          to share is used to respond to your message. This website does not submit or store a
          contact form.
        </p>
      </ContentSection>
      <ContentSection n="05" title="External services">
        <p>
          Links to GitHub, Discord, Steam, and Reddit take you to other websites. Their privacy
          policies apply when you visit them. They are not embedded in this website.
        </p>
      </ContentSection>
      <ContentSection n="06" title="Questions">
        <p>
          For questions about your information or a request relating to a message you sent us,
          contact <a href={`mailto:${site.email}`}>{site.email}</a>. See also our{" "}
          <Link to="/cookies">cookie information</Link>.
        </p>
      </ContentSection>
    </ContentPage>
  );
}
