import Link from "next/link";
import { site } from "@/lib/site";
import { ExternalIcon } from "@/components/common/Icons";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="page-width">
        <div className="footer-top">
          <div>
            <Link href="/" className="wordmark">
              (wired<span>-</span>in)
            </Link>
            <p>Independent software. Collective spirit.</p>
          </div>
          <nav className="footer-socials" aria-label="Footer navigation">
            <Link href="/community">Community</Link>
            <Link href="/careers">Build with us</Link>
            <a href={site.github} target="_blank" rel="noopener noreferrer">
              GitHub <ExternalIcon />
            </a>
            <a href={site.discord} target="_blank" rel="noopener noreferrer">
              Discord <ExternalIcon />
            </a>
          </nav>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} wired-in</span>
          <span className="footer-origin">From lovetaps. Since 2017.</span>
          <nav aria-label="Policies and support">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/cookies">Cookies</Link>
            <Link href="/dmca">Copyright</Link>
            <Link href="/support">Support</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
