import type { PageRoute } from "@/routes";
import { cards } from "@/routes";
import { site } from "./site";

/**
 * Head tags for one route. The prerender step serializes these into each page's static HTML
 * (what Discord, Slack, X and iMessage read); HeadSync applies the same list on client navigation.
 */
export type HeadTag =
  | { tag: "meta"; key: "name" | "property"; id: string; content: string }
  | { tag: "link"; rel: "canonical"; href: string };

const absolute = (path: string) => `${site.url}${path}`;

export function urlFor(page: PageRoute) {
  return absolute(page.path === "/" ? "/" : page.path);
}

export function headTags(page: PageRoute, { indexable = true } = {}): HeadTag[] {
  const url = urlFor(page);
  const image = absolute(page.image.src);
  const meta = (key: "name" | "property", id: string, content: string): HeadTag => ({
    tag: "meta",
    key,
    id,
    content,
  });
  return [
    meta("name", "description", page.description),
    ...(indexable
      ? [{ tag: "link", rel: "canonical", href: url } as const]
      : [meta("name", "robots", "noindex")]),
    meta("property", "og:type", "website"),
    meta("property", "og:site_name", site.name),
    meta("property", "og:locale", "en_US"),
    meta("property", "og:title", page.title),
    meta("property", "og:description", page.description),
    meta("property", "og:url", url),
    meta("property", "og:image", image),
    meta("property", "og:image:secure_url", image),
    meta("property", "og:image:type", "image/png"),
    meta("property", "og:image:width", String(page.image.width)),
    meta("property", "og:image:height", String(page.image.height)),
    meta("property", "og:image:alt", page.image.alt),
    meta("name", "twitter:card", "summary_large_image"),
    meta("name", "twitter:title", page.title),
    meta("name", "twitter:description", page.description),
    meta("name", "twitter:image", image),
    meta("name", "twitter:image:alt", page.image.alt),
  ];
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function renderHeadTags(tags: HeadTag[]) {
  return tags
    .map((t) =>
      t.tag === "link"
        ? `<link rel="${t.rel}" href="${escapeHtml(t.href)}" />`
        : `<meta ${t.key}="${t.id}" content="${escapeHtml(t.content)}" />`,
    )
    .join("\n    ");
}

/** Only facts stated elsewhere in this codebase. yap's URL is a placeholder, so it is left out. */
export function structuredData(page: PageRoute) {
  const org = {
    "@type": "Organization",
    "@id": `${site.url}/#organization`,
    name: "wired-in",
    alternateName: "(wired-in)",
    url: `${site.url}/`,
    logo: absolute("/icons/icon-512.png"),
    email: site.email,
    foundingDate: "2017",
    description: site.description,
    sameAs: [site.github, site.steam],
  };
  const website = {
    "@type": "WebSite",
    "@id": `${site.url}/#website`,
    name: site.name,
    url: `${site.url}/`,
    inLanguage: "en",
    publisher: { "@id": org["@id"] },
  };
  const graph: object[] = [org, website];
  if (page.path === "/") {
    graph.push(
      {
        "@type": "SoftwareApplication",
        name: "cleanup",
        description:
          "A Windows utility for reviewing app removals and organizing folders. See what will change before you remove an app or move files.",
        operatingSystem: "Windows 11",
        applicationCategory: "UtilitiesApplication",
        url: site.cleanup.url,
        image: absolute(cards.cleanup.src),
        license: "https://opensource.org/license/mit",
        isAccessibleForFree: true,
        publisher: { "@id": org["@id"] },
      },
      {
        "@type": "SoftwareApplication",
        name: "yap",
        description:
          "A native Windows 11 microphone processor. Build a chain of effects or VST3 plugins, then send your processed voice to Discord, OBS or any app through a virtual cable.",
        operatingSystem: "Windows 11",
        applicationCategory: "MultimediaApplication",
        softwareVersion: site.yap.version,
        image: absolute(cards.yap.src),
        publisher: { "@id": org["@id"] },
      },
    );
  }
  // `<` is escaped so the JSON can never close its <script> early.
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(
    /</g,
    "\\u003c",
  );
}
