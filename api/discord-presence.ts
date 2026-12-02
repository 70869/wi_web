import { site } from "../src/lib/site.js";

type GuildSnapshot = {
  id: string;
  unavailable?: boolean;
  member_count: number;
  members: { user?: { id: string; username: string; bot?: boolean } }[];
  presences: { user: { id: string }; status: string }[];
};

type GatewayMessage =
  | { op: 0; t: string; s: number; d: unknown }
  | { op: 10; d: { heartbeat_interval: number } }
  | { op: 1 | 7 | 9 | 11 };

const CACHE_SECONDS = 10 * 60;
const ACTIVE_STATUSES = new Set(["online", "idle", "dnd"]);
let snapshot: Promise<string[] | null> | undefined;
let refreshAt = 0;

function onlineUsernames(guild: GuildSnapshot): string[] | null {
  // Discord limits the initial snapshot to voice members in guilds over 75,000.
  if (
    guild.unavailable ||
    !Number.isInteger(guild.member_count) ||
    guild.member_count > 75_000 ||
    !Array.isArray(guild.members) ||
    !Array.isArray(guild.presences)
  ) {
    return null;
  }

  const members = new Map(guild.members.flatMap(({ user }) => (user ? [[user.id, user]] : [])));
  const online = new Map<string, string>();
  for (const { user, status } of guild.presences) {
    if (!ACTIVE_STATUSES.has(status)) continue;
    const member = members.get(user.id);
    if (!member) return null;
    if (!member.bot && member.username) online.set(user.id, member.username);
  }
  return [...online.values()].sort();
}

async function readPresence(token: string): Promise<string[] | null> {
  const invite = await fetch(`https://discord.com/api/v10/invites/${site.discordInvite}`, {
    signal: AbortSignal.timeout(3000),
  });
  if (!invite.ok) {
    console.warn("Discord invite lookup failed", invite.status, invite.headers.get("content-type"));
    return null;
  }
  const { guild } = (await invite.json()) as { guild?: { id: string } };
  if (!guild?.id) return null;

  return new Promise((resolve) => {
    const gateway = new WebSocket("wss://gateway.discord.gg/?v=10&encoding=json");
    const send = (op: number, d: unknown) => gateway.send(JSON.stringify({ op, d }));
    let sequence: number | null = null;
    let heartbeat: ReturnType<typeof setTimeout> | undefined;
    let finished = false;
    const timeout = setTimeout(() => {
      console.warn("Discord Gateway snapshot timed out");
      finish(null);
    }, 7000);
    const finish = (usernames: string[] | null) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      clearTimeout(heartbeat);
      resolve(usernames);
      if (gateway.readyState < WebSocket.CLOSING) gateway.close();
    };

    gateway.addEventListener("error", () => {
      if (!finished) console.warn("Discord Gateway connection failed");
    }, { once: true });
    gateway.addEventListener("close", ({ code }) => {
      if (!finished) console.warn("Discord Gateway closed before sending guild presence", code);
      finish(null);
    }, { once: true });
    gateway.addEventListener("message", ({ data }) => {
      try {
        const message = JSON.parse(data) as GatewayMessage;
        switch (message.op) {
          case 10: {
            const { heartbeat_interval: interval } = message.d;
            const beat = () => {
              if (gateway.readyState !== WebSocket.OPEN) return;
              send(1, sequence);
              heartbeat = setTimeout(beat, interval);
            };
            heartbeat = setTimeout(beat, interval * Math.random());
            const intents = (1 << 0) | (1 << 8); // GUILDS and GUILD_PRESENCES.
            send(2, {
              token,
              intents,
              properties: { os: process.platform, browser: "wired-in", device: "wired-in" },
              presence: { status: "invisible", since: null, afk: false, activities: [] },
            });
            break;
          }
          case 0: {
            sequence = message.s;
            if (message.t === "READY") {
              const { guilds } = message.d as { guilds?: { id: string }[] };
              if (guilds && !guilds.some(({ id }) => id === guild.id)) {
                console.warn("Discord bot is not in the community server");
                finish(null);
              }
            }
            if (message.t === "GUILD_CREATE") {
              const data = message.d as GuildSnapshot;
              if (data.id !== guild.id) break;
              const usernames = onlineUsernames(data);
              if (usernames === null) console.warn("Discord sent an incomplete presence snapshot");
              finish(usernames);
            }
            break;
          }
          case 1:
            send(1, sequence);
            break;
          case 7:
          case 9:
            finish(null);
            break;
        }
      } catch {
        finish(null);
      }
    });
  });
}

export async function discordPresenceResponse(token: string | undefined): Promise<Response> {
  if (!token) return new Response(null, { status: 503 });

  // One Gateway session per refresh per instance, shared across concurrent requests.
  if (!snapshot || Date.now() >= refreshAt) {
    refreshAt = Date.now() + CACHE_SECONDS * 1000;
    snapshot = readPresence(token).catch(() => {
      console.warn("Discord presence lookup failed before receiving data");
      return null;
    });
  }
  const usernames = await snapshot;
  if (usernames === null) return new Response(null, { status: 503 });

  const ttl = Math.max(0, Math.floor((refreshAt - Date.now()) / 1000));
  return Response.json(
    { usernames },
    { headers: { "Cache-Control": `public, max-age=${Math.min(60, ttl)}, s-maxage=${ttl}` } },
  );
}

export function GET() {
  return discordPresenceResponse(process.env.DISCORD_BOT_TOKEN);
}
