import { members } from "../src/lib/members.js";

/*
 * GET /api/avatar?id=<discord user id> → 302 to that member's current Discord avatar.
 * Discord only serves user profiles to a bot, so this needs DISCORD_BOT_TOKEN: the token of
 * any Discord application's bot (no server invite or intents required). Only IDs listed in
 * src/lib/members.ts are looked up, so the token can't be used to query arbitrary accounts.
 * Responses are cached at the edge for a day.
 */

const allowed = new Set(members.flatMap((member) => (member.discord ? [member.discord] : [])));

export async function avatarResponse(url: URL, token: string | undefined): Promise<Response> {
  const id = url.searchParams.get("id") ?? "";
  if (!allowed.has(id)) return new Response("Unknown member", { status: 404 });
  if (!token) {
    return new Response("DISCORD_BOT_TOKEN is not set", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  let user: Response;
  try {
    user = await fetch(`https://discord.com/api/v10/users/${id}`, {
      headers: { Authorization: `Bot ${token}` },
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    console.warn("Discord avatar lookup timed out or failed");
    return new Response("Discord lookup failed", {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (!user.ok) {
    if (user.status === 401) console.error("DISCORD_BOT_TOKEN was rejected: reset or mistyped");
    else
      console.warn("Discord avatar lookup failed", user.status, user.headers.get("content-type"));
    return new Response("Discord lookup failed", {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }
  const { avatar } = (await user.json()) as { avatar: string | null };
  const location = avatar
    ? `https://cdn.discordapp.com/avatars/${id}/${avatar}.webp?size=512`
    : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(id) >> 22n) % 6n)}.png`;

  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}

export function GET(request: Request) {
  return avatarResponse(new URL(request.url), process.env.DISCORD_BOT_TOKEN);
}
