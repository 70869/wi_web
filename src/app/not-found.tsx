import Link from "next/link";
import ContentPage from "@/components/layout/ContentPage";

export default function NotFound() {
  return (
    <ContentPage
      label="404"
      title="Page not found"
      intro="Head back to the wired-in homepage to find our projects and community links."
    >
      <section>
        <Link className="button button-primary" href="/">
          Back to wired-in <span aria-hidden="true">↗</span>
        </Link>
      </section>
    </ContentPage>
  );
}
