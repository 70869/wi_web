import type { Metadata } from "next";
import Link from "next/link";
import ContentPage from "@/components/layout/ContentPage";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Cookies & storage",
  description:
    "Cookie and browser storage information for the wired-in website.",
};

export default function Cookies() {
  return (
    <ContentPage
      label="Cookies & storage / Updated October 23, 2026"
      title="A lighter footprint."
      intro="This information applies to this website, rather than every wired-in application."
    >
      <section>
        <h2>Cookies and local storage</h2>
        <p>
          We save your light or dark theme choice in your browser’s local
          storage under “wired-in-theme”. This preference stays in your browser
          and can be removed through your browser’s site-data settings. The
          interface does not set cookies or include a login, checkout, embedded
          video, or embedded social feed.
        </p>
      </section>
      <section>
        <h2>Analytics</h2>
        <p>
          The site includes Vercel Web Analytics. Vercel documents its analytics
          as using aggregated statistics without third-party cookies. For
          details about the information involved, see our{" "}
          <Link href="/privacy">privacy notice</Link> and{" "}
          <a
            href="https://vercel.com/docs/analytics/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
          >
            Vercel’s documentation
          </a>
          .
        </p>
      </section>
      <section>
        <h2>Links to other websites</h2>
        <p>
          Following links to services such as Discord, GitHub, Steam, or Reddit
          opens their websites, where their own cookie and storage practices
          apply. You can control cookies and website storage through your
          browser settings.
        </p>
      </section>
      <section>
        <h2>Get in touch</h2>
        <p>
          Questions can be sent to{" "}
          <a href={`mailto:${site.email}`}>{site.email}</a>.
        </p>
      </section>
    </ContentPage>
  );
}
