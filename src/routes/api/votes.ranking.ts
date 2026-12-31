import { createFileRoute } from "@tanstack/react-router";
import { parseVotePeriod, ranking } from "@/lib/votes.server";

export const Route = createFileRoute("/api/votes/ranking")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const period = parseVotePeriod(new URL(request.url).searchParams.get("period"));
        return Response.json(
          { period, rows: ranking(period) },
          { headers: { "cache-control": "no-store" } },
        );
      },
    },
  },
});
