import { createFileRoute } from "@tanstack/react-router";
import { castVote, visitorCookie, voteState } from "@/lib/votes.server";

function json(body: unknown, status: number, cookie?: string) {
  const headers = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  if (cookie) headers.append("set-cookie", cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

function parseIds(url: URL) {
  return (url.searchParams.get("ids") ?? "")
    .split(",")
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value > 0)
    .slice(0, 50);
}

export const Route = createFileRoute("/api/votes")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const state = voteState(request, parseIds(new URL(request.url)));
        return json(
          { counts: state.counts, voted: state.voted },
          200,
          state.setCookie ? visitorCookie(state.visitorId) : undefined,
        );
      },
      POST: async ({ request }) => {
        let donationId = 0;
        try {
          const body = (await request.json()) as { donationId?: unknown };
          donationId = Number(body?.donationId);
        } catch {
          donationId = 0;
        }
        const result = castVote(request, donationId);
        const cookie = result.setCookie ? visitorCookie(result.visitorId) : undefined;
        if (!result.ok) return json({ error: result.error }, result.status, cookie);
        return json({ donationId: result.donationId, votes: result.votes }, 200, cookie);
      },
    },
  },
});
