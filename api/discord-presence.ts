type GuildSnapshot = {
  id: string;
  unavailable?: boolean;
  member_count: number;
  members: {
    avatar?: string | null;
    user?: { id: string; username: string; avatar?: string | null; bot?: boolean };
  }[];
  presences: { user: { id: string }; status: string }[];
};

/** Someone online in a server the bot is in: their handle and a small avatar image. */
export type OnlineMember = { name: string; avatar: string };

type GatewayMessage =
  | { op: 0; t: string; s: number; d: unknown }
  | { op: 10; d: { heartbeat_interval: number } }
  | { op: 1 | 7 | 9 | 11 };

const CACHE_SECONDS = 10 * 60;
const ERROR_BACKOFF_MS = 15_000;
const ACTIVE_STATUSES = new Set(["online", "idle", "dnd"]);
let cachedMembers: OnlineMember[] | null = null;
let inflight: Promise<OnlineMember[] | null> | undefined;
let refreshAt = 0;
let retryAt = 0;

/** Their server avatar if they set one, else their account avatar, else Discord's default. */
function avatarUrl(guildId: string, member: GuildSnapshot["members"][number], id: string) {
  const size = "?size=128";
  if (member.avatar) {
    return `https://cdn.discordapp.com/guilds/${guildId}/users/${id}/avatars/${member.avatar}.png${size}`;
  }
  if (member.user?.avatar) {
    return `https://cdn.discordapp.com/avatars/${id}/${member.user.avatar}.png${size}`;
  }
  return `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(id) >> 22n) % 6n)}.png`;
}

function onlineMembers(guild: GuildSnapshot): Map<string, OnlineMember> | null {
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

  const members = new Map(
    guild.members.flatMap((member) => (member.user ? [[member.user.id, member]] : [])),
  );
  const online = new Map<string, OnlineMember>();
  for (const { user, status } of guild.presences) {
    if (!ACTIVE_STATUSES.has(status)) continue;
    const member = members.get(user.id);
    if (!member?.user) return null;
    if (member.user.bot || !member.user.username) continue;
    online.set(user.id, {
      name: member.user.username,
      avatar: avatarUrl(guild.id, member, user.id),
    });
  }
  return online;
}

/**
 * Everyone online across every server the bot is in, each person once. The Gateway sends a
 * snapshot per server after READY; a server that doesn't arrive in time is left out.
 */
async function readPresence(token: string): Promise<OnlineMember[] | null> {
  return new Promise((resolve) => {
    const gateway = new WebSocket("wss://gateway.discord.gg/?v=10&encoding=json");
    const send = (op: number, d: unknown) => gateway.send(JSON.stringify({ op, d }));
    let sequence: number | null = null;
    let heartbeat: ReturnType<typeof setTimeout> | undefined;
    let finished = false;
    /** Servers still to send their snapshot, and who's online in those that have. */
    let waiting: Set<string> | null = null;
    let received = 0;
    const online = new Map<string, OnlineMember>();
    const merged = () =>
      received ? [...online.values()].sort((a, b) => a.name.localeCompare(b.name)) : null;
    const timeout = setTimeout(() => {
      console.warn("Discord Gateway snapshot timed out", waiting?.size ?? "before READY");
      finish(merged());
    }, 7000);
    const finish = (result: OnlineMember[] | null) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      clearTimeout(heartbeat);
      resolve(result);
      if (gateway.readyState < WebSocket.CLOSING) gateway.close();
    };

    gateway.addEventListener(
      "error",
      () => {
        if (!finished) console.warn("Discord Gateway connection failed");
      },
      { once: true },
    );
    gateway.addEventListener(
      "close",
      ({ code }) => {
        // 4004 is Discord's "authentication failed".
        if (!finished && code === 4004)
          console.error("DISCORD_BOT_TOKEN was rejected: reset or mistyped");
        else if (!finished)
          console.warn("Discord Gateway closed before sending guild presence", code);
        finish(null);
      },
      { once: true },
    );
    gateway.addEventListener("message", ({ data }) => {
      if (typeof data !== "string") return;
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
              const { guilds = [] } = message.d as { guilds?: { id: string }[] };
              waiting = new Set(guilds.map(({ id }) => id));
              if (!waiting.size) {
                console.warn("Discord bot is not in any server");
                finish(null);
              }
            }
            if (message.t === "GUILD_CREATE" && waiting) {
              const data = message.d as GuildSnapshot;
              if (!waiting.delete(data.id)) break;
              const people = onlineMembers(data);
              if (people === null) {
                console.warn("Discord sent an incomplete presence snapshot", data.id);
              } else {
                received++;
                for (const [id, person] of people) if (!online.has(id)) online.set(id, person);
              }
              if (!waiting.size) finish(merged());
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
  if (!token) {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const now = Date.now();
  const stale = cachedMembers === null || now >= refreshAt;
  if (stale && !inflight && now >= retryAt) {
    inflight = readPresence(token)
      .catch(() => {
        console.warn("Discord presence lookup failed before receiving data");
        return null;
      })
      .then((result) => {
        if (result !== null) {
          cachedMembers = result;
          refreshAt = Date.now() + CACHE_SECONDS * 1000;
          retryAt = 0;
        } else {
          retryAt = Date.now() + ERROR_BACKOFF_MS;
        }
        inflight = undefined;
        return result;
      });
  }

  const members = (inflight ? await inflight : null) ?? cachedMembers;
  if (members === null) {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const ttl = Math.max(15, Math.floor((refreshAt - Date.now()) / 1000));
  return Response.json(
    { members },
    {
      headers: {
        "Cache-Control": `public, max-age=${Math.min(60, ttl)}, s-maxage=${ttl}, stale-while-revalidate=300`,
      },
    },
  );
}

export function GET() {
  return discordPresenceResponse(process.env.DISCORD_BOT_TOKEN);
}
