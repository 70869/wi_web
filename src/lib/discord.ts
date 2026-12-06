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
 * One request per page load, shared by every component that asks. Transient failures clear
 * the cached promise so a later visit can recover.
 */
let statusPending: Promise<DiscordStatus | null> | null = null;

function loadStatus(): Promise<DiscordStatus | null> {
  statusPending ??= fetch(
    `https://discord.com/api/v10/invites/${site.discordInvite}?with_counts=true`,
    { signal: AbortSignal.timeout(5000) },
  )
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
    .catch(() => null)
    .then((result) => {
      if (!result) statusPending = null;
      return result;
    });
  return statusPending;
}

export function useDiscordStatus(enabled = true) {
  const [status, setStatus] = useState<DiscordStatus | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    loadStatus().then((next) => {
      if (live) setStatus(next);
    });
    return () => {
      live = false;
    };
  }, [enabled]);
  return status;
}

/** Someone online in the community server, from /api/discord-presence. */
export type OnlineMember = { name: string; avatar: string };

const isMember = (value: unknown): value is OnlineMember =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as OnlineMember).name === "string" &&
  !!(value as OnlineMember).name &&
  typeof (value as OnlineMember).avatar === "string" &&
  (value as OnlineMember).avatar.startsWith("https://cdn.discordapp.com/");

let presencePending: Promise<OnlineMember[] | null> | null = null;

function loadOnlineMembers(): Promise<OnlineMember[] | null> {
  presencePending ??= fetch("/api/discord-presence", { signal: AbortSignal.timeout(8000) })
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => (Array.isArray(data?.members) ? data.members.filter(isMember) : null))
    .catch(() => null)
    .then((result) => {
      if (!result) presencePending = null;
      return result;
    });
  return presencePending;
}

export function useDiscordOnlineMembers(enabled = true) {
  const [members, setMembers] = useState<OnlineMember[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    loadOnlineMembers().then((next) => {
      if (live && next) setMembers(next);
    });
    return () => {
      live = false;
    };
  }, [enabled]);
  return members;
}

const plural = (n: number, word: string) =>
  `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;

export function discordSummary(status: DiscordStatus) {
  return `${status.online.toLocaleString("en")} online / ${plural(status.members, "member")}`;
}
