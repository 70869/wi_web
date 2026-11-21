import Image from "next/image";
import { BlockIcon, CrosshairIcon, ExternalIcon } from "@/components/common/Icons";
import ServerAddress from "@/components/common/ServerAddress";
import { site } from "@/lib/site";
import ImmersiveHero from "@/components/sections/ImmersiveHero";

export default function Home() {
  return (
    <main id="main-content">
      <ImmersiveHero />

      <section
        id="work"
        className="work-section page-width"
        aria-labelledby="work-title"
      >
        <figure className="product-shell">
          <p className="eyebrow">01 / Selected work</p>
          <div className="product-heading">
            <div className="cleanup-title">
              <Image
                src="/assets/brand/cleanup.svg"
                alt=""
                width={42}
                height={42}
              />
              <h2 id="work-title">cleanup</h2>
            </div>
            <a
              className="button button-primary"
              href={site.cleanup.preview}
              target="_blank"
              rel="noopener noreferrer"
            >
              Try the web preview <ExternalIcon />
            </a>
          </div>
          <a
            className="product-preview"
            href={site.cleanup.preview}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Try cleanup’s interactive web preview with example data"
          >
            <Image
              src="/assets/images/cleanup-preview-dark.png"
              alt="cleanup’s app list and folder tools in the web preview, shown with sample data."
              width={1120}
              height={619}
              sizes="(max-width: 640px) calc(100vw - 80px), (max-width: 1100px) calc(100vw - 144px), 1080px"
            />
          </a>
          <figcaption className="product-caption">
            <p>
              Review app removals.
              <br />Organize your folders.
            </p>
            <div className="product-vents" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
          </figcaption>
        </figure>
        <div className="work-details">
          <p className="project-specs">Windows 11 / Open source / Preview</p>
          <div className="work-copy">
            <p>
              See what will change before you remove an app or move files.
              Check the results in History and undo eligible file moves from
              there.
            </p>
            <a
              className="text-link"
              href={site.cleanup.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Visit the cleanup website <ExternalIcon />
            </a>
          </div>
        </div>
      </section>

      <section
        id="story"
        className="story-section section-space page-width"
        aria-labelledby="story-title"
      >
        <div className="story-grid">
          <div className="story-origin">
            <a
              className="movement-card"
              href={site.reddit}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="It started with movement. Read the original flashboosting post on Reddit."
            >
              <Image
                className="movement-card-background"
                src="/assets/images/bgoffice2.webp"
                alt=""
                fill
                sizes="(max-width: 760px) 92vw, (max-width: 1100px) and (orientation: portrait) 92vw, 680px"
              />
              <div className="movement-card-top">
                <p className="eyebrow">02 / Our origins</p>
                <span className="movement-card-arrow" aria-hidden="true">
                  <ExternalIcon />
                </span>
              </div>
              <div className="movement-card-copy">
                <h2 id="story-title">
                  It started
                  <br />
                  with movement.
                </h2>
                <p className="movement-card-origin">
                  <Image
                    className="movement-card-mark"
                    src="/assets/images/cs2.webp"
                    alt=""
                    width={22}
                    height={24}
                    unoptimized
                  />
                  <span>lovetaps → wired-in · Since 2017</span>
                </p>
              </div>
            </a>
            <div className="story-context">
              <p>
                We started as lovetaps, a group of Counter-Strike players who
                hosted servers to bring back the movement mechanics we missed.
                In 2020, a Reddit post about adding flashboosting to our server
                helped more players find us.
              </p>
              <a
                className="text-link"
                href={site.steam}
                target="_blank"
                rel="noopener noreferrer"
              >
                lovetaps on Steam <ExternalIcon />
              </a>
            </div>
          </div>
          <div className="story-side">
            <section
              id="open-source"
              className="source-panel"
              aria-labelledby="source-title"
            >
              <span className="source-symbol" aria-hidden="true">
                {"{ / }"}
              </span>
              <div>
                <h2 id="source-title">
                  Open-source
                  <br />
                  software.
                </h2>
                <p>
                  cleanup is MIT-licensed. You can read the code, contribute to
                  the project, or build on it.
                </p>
              </div>
              <a
                className="text-link"
                href={site.cleanup.repository}
                target="_blank"
                rel="noopener noreferrer"
              >
                View the source on GitHub <ExternalIcon />
              </a>
            </section>
            <div className="collective-note">
              <p>
                Today, we build applications and open-source tools as wired-in.
                We still host game servers for the community that brought us
                together.
              </p>
              <div className="history-stat">
                <span>10,000</span>
                <p>
                  Monthly players on our original Counter-Strike servers.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="servers"
        className="server-section page-width"
        aria-labelledby="servers-title"
      >
        <div className="section-heading">
          <div>
            <p className="eyebrow">03 / Community</p>
            <h2 id="servers-title">A place to play.</h2>
          </div>
          <p className="section-intro">
            Find addresses and access details for our Minecraft and
            Counter-Strike 2 servers.
          </p>
        </div>
        <div className="server-list">
          <article className="server-panel" aria-label="Minecraft server">
            <div className="server-panel-top">
              <p className="eyebrow">World building</p>
              <span className="server-mark" aria-hidden="true">
                <BlockIcon />
              </span>
            </div>
            <h3>Minecraft</h3>
            <ServerAddress />
            <p className="server-note">
              Version and access details are in Discord.
            </p>
            <a
              className="text-link secondary-link"
              href={site.discord}
              target="_blank"
              rel="noopener noreferrer"
            >
              Community Discord <ExternalIcon />
            </a>
          </article>
          <article
            className="server-panel"
            aria-label="Counter-Strike 2 server"
          >
            <div className="server-panel-top">
              <span className="server-maintenance">Under maintenance</span>
              <span className="server-mark" aria-hidden="true">
                <CrosshairIcon />
              </span>
            </div>
            <h3>Counter-Strike 2</h3>
            <code className="cs-address">{site.counterStrike}</code>
            <p className="server-note">
              Check the server page for updates.
            </p>
            <a
              className="text-link secondary-link"
              href={site.serverDetails}
              target="_blank"
              rel="noopener noreferrer"
            >
              Server details <ExternalIcon />
            </a>
          </article>
        </div>
      </section>

      <section
        id="contact"
        className="contact-section page-width"
        aria-labelledby="contact-title"
      >
        <div className="contact-panel">
          <div>
            <p className="eyebrow signal-label">04 / Say hello</p>
            <h2 id="contact-title">Something in mind?</h2>
          </div>
          <div>
            <a className="contact-email" href={"mailto:" + site.email}>
              {site.email} <ExternalIcon />
            </a>
            <a
              className="text-link secondary-link"
              href={site.discord}
              target="_blank"
              rel="noopener noreferrer"
            >
              Or find us on Discord <ExternalIcon />
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
