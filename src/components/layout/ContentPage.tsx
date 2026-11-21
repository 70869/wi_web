import Link from "next/link";
import type { ReactNode } from "react";

export default function ContentPage({
  label,
  title,
  intro,
  children,
}: {
  label: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <main id="main-content" className="content-page page-width">
      <Link className="back-link" href="/">
        <span aria-hidden="true">←</span> Back to wired-in
      </Link>
      <p className="eyebrow">{label}</p>
      <h1>{title}</h1>
      <p className="page-intro">{intro}</p>
      <div className="page-content">{children}</div>
    </main>
  );
}
