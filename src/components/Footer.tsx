import { Link } from "react-router";
import { external, navigation, site } from "@/lib/site";
import { DiscordIcon, GitHubIcon, HomeLink, Label, SteamIcon, WiredMark, Wordmark } from "./ui";

const columns = [
  { title: "Site", links: navigation.map((n) => ({ label: n.label, href: n.href })) },
  {
    title: "Collective",
    links: [
      { label: "Community", href: "/community" },
      { label: "Build with us", href: "/careers" },
      { label: "Support", href: "/support" },
    ],
  },
  {
    title: "Elsewhere",
    links: [
      { label: "GitHub", href: site.github, Icon: GitHubIcon },
      { label: "Discord", href: site.discord, Icon: DiscordIcon },
      { label: "Steam", href: site.steam, Icon: SteamIcon },
    ],
  },
];

const policies = [
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
  { label: "Cookies", href: "/cookies" },
  { label: "Copyright", href: "/dmca" },
];

// Always black, in both themes.
export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#0a0a0a] text-[#f7f7f2]">
      <div className="mx-auto max-w-[1280px] px-4 pt-20 pb-8 md:px-8">
        <div className="grid gap-14 md:grid-cols-[1.2fr_2fr]">
          <div className="flex flex-col gap-5">
            <WiredMark className="h-12 w-auto self-start text-[#f7f7f2]" />
            <HomeLink className="w-fit text-[28px] font-bold tracking-[-0.05em]">
              <Wordmark />
            </HomeLink>
            <p className="max-w-[28ch] text-[15px] text-[#a3a39c]">
              Independent software. Collective spirit.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            {columns.map((col) => (
              <div key={col.title} className="flex flex-col gap-4">
                <Label className="text-[#a3a39c]">{col.title}</Label>
                <ul className="flex flex-col gap-2.5">
                  {col.links.map((link) => (
                    <li key={link.href}>
                      {link.href.startsWith("/") ? (
                        <Link
                          to={link.href}
                          className="text-[15px] transition-colors hover:text-signal"
                        >
                          {link.label}
                        </Link>
                      ) : (
                        <a
                          href={link.href}
                          {...external}
                          className="inline-flex items-center gap-2.5 text-[15px] transition-colors hover:text-signal"
                        >
                          {"Icon" in link && link.Icon && <link.Icon className="size-4 shrink-0" />}
                          {link.label}
                          <span className="sr-only">(opens in a new tab)</span>
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-20 flex flex-col gap-4 border-t border-white/12 pt-6 font-mono text-[11px] uppercase tracking-[0.14em] text-[#a3a39c] md:flex-row md:items-center md:justify-between">
          <span>
            © {new Date().getFullYear()}{" "}
            <HomeLink className="hover:text-[#f7f7f2]">wired-in</HomeLink>. From lovetaps. Since
            2017.
          </span>
          <nav aria-label="Policies">
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              {policies.map((p) => (
                <li key={p.href}>
                  <Link to={p.href} className="transition-colors hover:text-[#f7f7f2]">
                    {p.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  );
}
