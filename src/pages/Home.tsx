import { LazyMotion, MotionConfig } from "motion/react";
import { Apps } from "@/sections/Apps";
import { Bento } from "@/sections/Bento";
import { ContactCTA } from "@/sections/ContactCTA";
import { Hero } from "@/sections/Hero";
import { ServerSpec } from "@/sections/ServerSpec";
import { Statement } from "@/sections/Statement";

const loadMotionFeatures = () => import("@/lib/motionFeatures").then((mod) => mod.default);

export default function Home() {
  return (
    // `m.*` components instead of the full `motion.*` bundle, with animation features
    // fetched after hydration rather than shipped up front. Scoped to Home so content
    // routes ship zero Motion JavaScript.
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion="user">
        <main id="main-content">
          <Hero />
          <Statement />
          <Apps />
          <Bento />
          <ServerSpec />
          <ContactCTA />
        </main>
      </MotionConfig>
    </LazyMotion>
  );
}
