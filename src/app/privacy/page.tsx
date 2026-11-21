import type { Metadata } from "next";
import Link from "next/link";
import ContentPage from "@/components/layout/ContentPage";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "How the wired-in website handles visitor information and contact messages.",
};

export default function Privacy() {
  return (
    <ContentPage
      label="Privacy / Updated October 23, 2026"
      title="Your privacy."
      intro="This page describes this website. Individual applications may have their own privacy notices."
    >
      <section>
        <h2>Browsing the website</h2>
        <p>
          This site does not provide account registration, checkout, or file
          uploads. Our hosting provider may process request information, such as
          IP addresses and technical logs, to deliver and protect the website.
        </p>
      </section>
      <section>
        <h2>Website analytics</h2>
        <p>
          We include Vercel Web Analytics to understand aggregate website usage
          when enabled on our deployment. This can include pages visited,
          referring sites, approximate location, and browser or device
          information. Vercel describes this service as using aggregated
          statistics without third-party cookies.
        </p>
        <p>
          Read{" "}
          <a
            href="https://vercel.com/docs/analytics/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
          >
            Vercel’s analytics privacy documentation
          </a>{" "}
          for details.
        </p>
      </section>
      <section>
        <h2>Theme preference</h2>
        <p>
          Your light or dark theme choice is stored locally in your browser. It
          is not sent to us. See our{" "}
          <Link href="/cookies">storage information</Link> for details.
        </p>
      </section>
      <section>
        <h2>When you contact us</h2>
        <p>
          Email and Discord links open those services. If you contact us, the
          information you choose to share is used to respond to your message.
          This website does not submit or store a contact form.
        </p>
      </section>
      <section>
        <h2>External services</h2>
        <p>
          Links to GitHub, Discord, Steam, and Reddit take you to other
          websites. Their privacy policies apply when you visit them. They are
          not embedded in this website.
        </p>
      </section>
      <section>
        <h2>Questions</h2>
        <p>
          For questions about your information or a request relating to a
          message you sent us, contact{" "}
          <a href={`mailto:${site.email}`}>{site.email}</a>. See also our{" "}
          <Link href="/cookies">cookie information</Link>.
        </p>
      </section>
    </ContentPage>
  );
}
