/**
 * People in the collective, in the order the roster lists them (components/Roster.tsx). Their
 * picture is their live Discord avatar when `discord` (a user ID) is set, otherwise `photo`
 * (about 720×720 .webp in public/assets/members/). Members with neither show their initial.
 *
 * Discord avatars come through /api/avatar, which needs DISCORD_BOT_TOKEN (see api/avatar.ts).
 */
export type Member = { name: string; discord?: string; photo?: string };

export const members: Member[] = [
  { name: "Bong", discord: "1004937727172673578", photo: "/assets/members/bong.webp" },
  { name: "syns", discord: "298731742104387595" },
  { name: "xxalem", photo: "/assets/members/xxalem.webp" },
  { name: "Yez", discord: "507503193006276608" },
  { name: "shie" },
  { name: "Lyde", discord: "359199438759002112" },
];

/** Where a member's picture loads from, in order of preference. */
export function memberSources(member: Member): string[] {
  return [
    ...(member.discord ? [`/api/avatar?id=${member.discord}`] : []),
    ...(member.photo ? [member.photo] : []),
  ];
}
