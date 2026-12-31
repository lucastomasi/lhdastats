import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui";
import { formatCount } from "@/lib/format";

type VoteState = {
  counts: Record<string, number>;
  voted: number[];
};

const listeners = new Set<() => void>();
const queued = new Set<number>();
let cache: VoteState = { counts: {}, voted: [] };
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function emit() {
  for (const listener of listeners) listener();
}

async function flushVotes() {
  const ids = [...queued];
  queued.clear();
  if (ids.length === 0) return cache;
  const response = await fetch(`/api/votes?ids=${ids.join(",")}`, { credentials: "same-origin" });
  if (!response.ok) return cache;
  const data = (await response.json()) as VoteState;
  cache = {
    counts: { ...cache.counts, ...data.counts },
    voted: [...new Set([...cache.voted, ...data.voted])],
  };
  emit();
  return cache;
}

function loadVotes(id: number) {
  queued.add(id);
  if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flushVotes();
    }, 20);
  }
}

export function VoteButton({ donationId }: { donationId: number }) {
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const voted = cache.voted.includes(donationId);
  const count = cache.counts[String(donationId)] ?? 0;

  useEffect(() => {
    const listener = () => setTick((value) => value + 1);
    listeners.add(listener);
    loadVotes(donationId);
    return () => {
      listeners.delete(listener);
    };
  }, [donationId]);

  async function vote() {
    if (voted || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/votes", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ donationId }),
      });
      const data = (await response.json()) as { votes?: number; error?: string };
      if (!response.ok) {
        setError(data.error ?? "No se pudo votar.");
        if (response.status === 409) {
          cache = { counts: { ...cache.counts, [String(donationId)]: data.votes ?? count }, voted: [...cache.voted, donationId] };
          emit();
          window.dispatchEvent(new Event("lhda-vote"));
        }
        return;
      }
      cache = {
        counts: { ...cache.counts, [String(donationId)]: data.votes ?? count + 1 },
        voted: [...cache.voted, donationId],
      };
      emit();
      window.dispatchEvent(new Event("lhda-vote"));
    } catch {
      setError("No se pudo votar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => void vote()}
        disabled={voted || busy}
        className={buttonClass(voted ? "outline" : "primary", "h-9 px-3 text-xs")}
      >
        {voted ? "Votada" : "Votar"} · {formatCount(count)}
      </button>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
