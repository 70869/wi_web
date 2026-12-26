/**
 * Prerender every route to static HTML after `vite build` + the SSR build.
 * Writes dist/<route>/index.html, dist/404.html and dist/sitemap.xml, then drops dist-ssr.
 */
import { access, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

type PageRoute = {
  path: string;
  title: string;
  source: string;
  image: { src: string };
  preload: () => Promise<void>;
};
type ManifestChunk = { file: string; imports?: string[]; css?: string[] };
type HeadTag = unknown;
type ServerEntry = {
  render: (url: string) => string;
  pages: PageRoute[];
  notFound: PageRoute;
  site: { url: string };
  headTags: (page: PageRoute, options?: { indexable?: boolean }) => HeadTag[];
  renderHeadTags: (tags: HeadTag[]) => string;
  structuredData: (page: PageRoute) => string;
};

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const ssr = join(root, "dist-ssr");

const template = await readFile(join(dist, "index.html"), "utf8");
const entry = (await import(pathToFileURL(join(ssr, "entry-server.js")).href)) as ServerEntry;

const manifest = JSON.parse(await readFile(join(dist, ".vite/manifest.json"), "utf8")) as Record<
  string,
  ManifestChunk
>;

/**
 * Both primary fonts paint above the fold: Acumin Variable Concept sets every headline (the LCP
 * element), and JetBrains Mono sets the nav/hero labels and AsciiField's glyph atlas. Preloading
 * both prevents late font discovery and avoids redrawing the AsciiField atlas after fonts finish
 * loading.
 */
const staticFiles = await readdir(join(dist, "static"));
const criticalFonts = staticFiles
  .filter(
    (f) =>
      /^acumin-variable-concept-.+\.otf$/.test(f) ||
      /^jetbrains-mono-latin-wght-normal-.+\.woff2$/.test(f),
  )
  .sort()
  .map((f) => {
    const type = f.endsWith(".otf") ? "font/otf" : "font/woff2";
    return `<link rel="preload" as="font" type="${type}" crossorigin href="/static/${f}">`;
  });
if (criticalFonts.length < 2)
  throw new Error(
    "prerender: Acumin Variable Concept otf or JetBrains Mono Latin woff2 not found in dist/static",
  );

/** The route's lazy chunk and everything it imports, minus what index.html already loads. */
function routePreloads(source: string) {
  const files = new Set<string>();
  const css = new Set<string>();
  const visit = (key: string) => {
    const chunk = manifest[key];
    if (!chunk || files.has(chunk.file)) return;
    files.add(chunk.file);
    for (const sheet of chunk.css ?? []) css.add(sheet);
    for (const dep of chunk.imports ?? []) visit(dep);
  };
  visit(source);
  if (!manifest[source]) throw new Error(`prerender: ${source} is not in the build manifest`);
  return [
    ...[...css]
      .filter((f) => !template.includes(`/${f}"`))
      .map((f) => `<link rel="stylesheet" crossorigin href="/${f}">`),
    ...[...files]
      .filter((f) => !template.includes(`/${f}"`))
      .map((f) => `<link rel="modulepreload" crossorigin href="/${f}">`),
  ];
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function documentFor(page: PageRoute, appHtml: string, indexable: boolean, route = page.path) {
  if (!template.includes("<!--head-tags-->"))
    throw new Error("prerender: missing <!--head-tags-->");
  if (!template.includes('<div id="root"><!--app-html--></div>'))
    throw new Error("prerender: missing <!--app-html--> root");
  const head = [
    entry.renderHeadTags(entry.headTags(page, { indexable })),
    `<script type="application/ld+json">${entry.structuredData(page)}</script>`,
    ...criticalFonts,
    ...routePreloads(page.source),
  ].join("\n    ");
  return (
    template
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(page.title)}</title>`)
      .replace("<!--head-tags-->", () => head)
      // data-route lets the client hydrate only markup made for the current URL (see main.tsx).
      .replace(
        '<div id="root"><!--app-html--></div>',
        () => `<div id="root" data-route="${escapeHtml(route)}">${appHtml}</div>`,
      )
  );
}

// Route chunks are lazy on the client; load them all so renderToString never hits a fallback.
await Promise.all([...entry.pages, entry.notFound].map((page) => page.preload()));

// A missing preview card only shows up once a link is shared, so catch it here.
for (const { path, image } of [...entry.pages, entry.notFound]) {
  await access(join(dist, image.src)).catch(() => {
    throw new Error(
      `prerender: ${path} names the preview card ${image.src}, which is not in public/`,
    );
  });
}

for (const page of entry.pages) {
  const html = documentFor(page, entry.render(page.path), true);
  // Both /careers/index.html and /careers.html, so /careers and /careers/ resolve on any static host.
  const outs =
    page.path === "/"
      ? [join(dist, "index.html")]
      : [join(dist, page.path.slice(1), "index.html"), join(dist, `${page.path.slice(1)}.html`)];
  for (const out of outs) {
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, html);
  }
  console.log(`prerendered ${page.path}`);
}

await writeFile(
  join(dist, "404.html"),
  documentFor({ ...entry.notFound, path: "/404" }, entry.render("/404"), false, "*"),
);
console.log("prerendered /404");

// Build date: every route is rebuilt and redeployed together.
const lastmod = new Date().toISOString().slice(0, 10);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entry.pages
  .map(
    (p) =>
      `  <url><loc>${entry.site.url}${p.path}</loc><lastmod>${lastmod}</lastmod><changefreq>${p.path === "/" ? "monthly" : "yearly"}</changefreq><priority>${p.path === "/" ? "1.0" : "0.4"}</priority></url>`,
  )
  .join("\n")}
</urlset>
`;
await writeFile(join(dist, "sitemap.xml"), sitemap);
console.log("wrote sitemap.xml");

await rm(ssr, { recursive: true, force: true });
await rm(join(dist, ".vite"), { recursive: true, force: true });
