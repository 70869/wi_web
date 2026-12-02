import { useEffect, useState } from "react";
import { site } from "@/lib/site";

export type DiscordStatus = {
  name: string;
  online: number;
  members: number;
  icon: string | null;
};

/*
 * Live counts from Discord's public invite endpoint (no token; CORS allows any origin).
 * One request per page load, shared by every component that asks. Any failure resolves to
 * null, and callers fall back to plain "Join the Discord" copy.
 */
let pending: Promise<DiscordStatus | null> | null = null;

function load(): Promise<DiscordStatus | null> {
  pending ??= fetch(`https://discord.com/api/v10/invites/${site.discordInvite}?with_counts=true`)
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      if (!data?.guild || typeof data.approximate_member_count !== "number") return null;
      const { id, name, icon } = data.guild as { id: string; name: string; icon: string | null };
      return {
        name,
        online: data.approximate_presence_count ?? 0,
        members: data.approximate_member_count,
        icon: icon ? `https://cdn.discordapp.com/icons/${id}/${icon}.png?size=128` : null,
      };
    })
    .catch(() => null);
  return pending;
}

export function useDiscordStatus() {
  const [status, setStatus] = useState<DiscordStatus | null>(null);
  useEffect(() => {
    let live = true;
    load().then((next) => {
      if (live) setStatus(next);
    });
    return () => {
      live = false;
    };
  }, []);
  return status;
}

export function useDiscordOnlineUsernames() {
  const [usernames, setUsernames] = useState<string[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/discord-presence", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!controller.signal.aborted && Array.isArray(data?.usernames)) {
          setUsernames(
            data.usernames.filter(
              (name: unknown): name is string => typeof name === "string" && !!name,
            ),
          );
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return usernames;
}

const plural = (n: number, word: string) =>
  `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;

export function discordSummary(status: DiscordStatus) {
  return `${status.online.toLocaleString("en")} online / ${plural(status.members, "member")}`;
}
