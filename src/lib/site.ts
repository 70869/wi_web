export const site = {
  name: "wired-in",
  url: "https://wiredin.dev",
  description:
    "wired-in builds apps and open-source tools, like cleanup and yap for Windows. It all started with a tap: lovetaps, a Counter-Strike community, in 2017.",
  email: "contact@wiredin.dev",
  github: "https://github.com/wiredincorp",
  discord: "https://discord.gg/y6kb6a9CcG",
  discordInvite: "y6kb6a9CcG",
  steam: "https://steamcommunity.com/groups/lovetaps",
  reddit:
    "https://www.reddit.com/r/GlobalOffensive/comments/fv9d3m/so_i_added_flashboosting_on_my_csgo_server/",
  announcement: "https://youtu.be/i3GCChviyrA",
  cleanup: {
    url: "https://cleanup-wiredin.vercel.app/",
    preview: "https://cleanup-wiredin.vercel.app/#app-preview",
    repository: "https://github.com/wiredincorp/cleanup",
    issues: "https://github.com/wiredincorp/cleanup/issues",
    discord: "https://discord.gg/5kRtCcNWU6",
  },
  yap: {
    // Placeholder: swap for yap's real address once its site is live.
    url: "https://yap-wiredin.vercel.app/",
    version: "1.0",
  },
  minecraft: "mc.wiredin.dev",
  counterStrike: "cs.wiredin.dev:24044",
} as const;

export const navigation = [
  { label: "Story", href: "/#story" },
  { label: "Apps", href: "/#apps" },
  { label: "Servers", href: "/#servers" },
] as const;

export const external = { target: "_blank", rel: "noopener noreferrer" } as const;
