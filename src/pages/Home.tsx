import { Apps } from "@/sections/Apps";
import { Bento } from "@/sections/Bento";
import { ContactCTA } from "@/sections/ContactCTA";
import { Hero } from "@/sections/Hero";
import { ServerSpec } from "@/sections/ServerSpec";
import { Statement } from "@/sections/Statement";

export default function Home() {
  return (
    <main id="main-content">
      <Hero />
      <Statement />
      <Apps />
      <Bento />
      <ServerSpec />
      <ContactCTA />
    </main>
  );
}
