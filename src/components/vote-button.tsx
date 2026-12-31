import { useEffect, useRef, useState } from "react";
import { formatCount } from "@/lib/format";

type VoteState = {
  counts: Record<string, number>;
};

const listeners = new Set<() => void>();
const queued = new Set<number>();
let cache: VoteState = { counts: {} };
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
  cache = { counts: { ...cache.counts, ...data.counts } };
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

function burstConfetti(origin: DOMRect) {
  const layer = document.createElement("div");
  layer.className = "vote-confetti";
  const colors = ["#e4c27a", "#f6efe2", "#c8963e", "#fff6dc", "#d7d2c8"];
  for (let i = 0; i < 18; i += 1) {
    const bit = document.createElement("i");
    bit.style.left = `${origin.left + origin.width / 2 + (Math.random() * 80 - 40)}px`;
    bit.style.top = `${origin.top}px`;
    bit.style.background = colors[i % colors.length] ?? "#e4c27a";
    bit.style.animationDelay = `${Math.random() * 120}ms`;
    layer.appendChild(bit);
  }
  document.body.appendChild(layer);
  window.setTimeout(() => layer.remove(), 1100);
}

function AnimatedCount({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const previous = useRef(value);

  useEffect(() => {
    const from = previous.current;
    previous.current = value;
    if (from === value) {
      setShown(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 420);
      setShown(Math.round(from + (value - from) * t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <span className={shown !== value ? "vote-count is-pop" : "vote-count"}>{formatCount(shown)}</span>;
}

export function VoteButton({ donationId, showCount = true }: { donationId: number; showCount?: boolean }) {
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [shine, setShine] = useState(false);
  const [error, setError] = useState("");
  const buttonRef = useRef<HTMLButtonElement>(null);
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
    if (busy) return;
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
        return;
      }
      cache = {
        counts: { ...cache.counts, [String(donationId)]: data.votes ?? count + 1 },
      };
      emit();
      setShine(true);
      window.setTimeout(() => setShine(false), 720);
      if (buttonRef.current) burstConfetti(buttonRef.current.getBoundingClientRect());
      window.dispatchEvent(new Event("lhda-vote"));
    } catch {
      setError("No se pudo votar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex items-center gap-2">
        <button
          ref={buttonRef}
          type="button"
          onClick={() => void vote()}
          disabled={busy}
          className={shine ? "vote-gold-btn is-shining" : "vote-gold-btn"}
        >
          <span className="vote-shine" />
          Votar
        </button>
        {showCount ? (
          <span className="text-sm">
            <AnimatedCount value={count} /> {count === 1 ? "voto" : "votos"}
          </span>
        ) : null}
      </div>
      {error ? <p className="text-xs text-red-300">{error}</p> : null}
    </div>
  );
}
