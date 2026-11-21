export const site = {
  name: "(wired-in)",
  url: "https://wiredin.gg",
  description:
    "wired-in builds applications and open-source tools, including cleanup for Windows. We started as the lovetaps Counter-Strike community in 2017.",
  email: "wiredin@etebong.com",
  github: "https://github.com/wiredincorp",
  discord: "https://discord.gg/y6kb6a9CcG",
  steam: "https://steamcommunity.com/groups/lovetaps",
  reddit:
    "https://www.reddit.com/r/GlobalOffensive/comments/fv9d3m/so_i_added_flashboosting_on_my_csgo_server/",
  cleanup: {
    url: "https://cleanup-wiredin.vercel.app/",
    preview: "https://cleanup-wiredin.vercel.app/#app-preview",
    repository: "https://github.com/wiredincorp/cleanup",
    issues: "https://github.com/wiredincorp/cleanup/issues",
    discord: "https://discord.gg/5kRtCcNWU6",
  },
  minecraft: "mc.etebong.com",
  counterStrike: "cs.etebong.com:24044",
  serverDetails: "https://etebong.com/servers",
} as const;

export const navigation = [
  { label: "Work", href: "/#work" },
  { label: "Our story", href: "/#story" },
  { label: "Servers", href: "/#servers" },
] as const;
