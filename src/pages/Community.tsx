import { ContentPage, ContentSection } from "@/components/ContentPage";
import { ButtonLink, TextLink } from "@/components/ui";
import { site } from "@/lib/site";

export default function Community() {
  return (
    <ContentPage
      label="Community / Since 2017"
      title="It started with people."
      intro="Counter-Strike brought us together. Making things gave us a reason to keep going."
    >
      <ContentSection n="01" title="The lovetaps days.">
        <p>
          lovetaps began in 2017 as a collective of CS:GO players who changed the way the community
          thinks about movement. In 2020 we opened servers to build the experience the community was
          missing, and a Reddit post about flashboosting helped more players find us. They grew to
          10,000 players a month. By the time we announced wired-in in 2023, the servers had closed.
        </p>
        <div className="flex flex-col items-start gap-3">
          <TextLink href={site.steam}>The original Steam group</TextLink>
          <TextLink href={site.reddit}>The flashboosting post</TextLink>
          <TextLink href={site.announcement}>The wired-in announcement</TextLink>
        </div>
      </ContentSection>
      <ContentSection n="02" title="What we build today.">
        <p>
          wired-in now builds applications and open-source tools: cleanup, a Windows utility for
          reviewing app removals and organizing folders, and yap, a microphone processor for Windows
          11.
        </p>
        <div className="flex flex-col items-start gap-3">
          <TextLink href={site.cleanup.url}>Meet cleanup</TextLink>
          <TextLink href={site.yap.url}>Meet yap</TextLink>
        </div>
      </ContentSection>
      <ContentSection n="03" title="Stay connected.">
        <p>Talk about projects, ask about the servers, or say hello.</p>
        <ButtonLink href={site.discord}>Join the community Discord ↗</ButtonLink>
      </ContentSection>
    </ContentPage>
  );
}
