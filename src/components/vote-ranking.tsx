import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { VoteButton } from "@/components/vote-button";
import { formatArs, formatCount, formatUsd } from "@/lib/format";
import type { MonthOption } from "@/lib/archive";

type RankingRow = {
  id: number;
  nombre: string;
  mensaje: string;
  monto_ars: number;
  monto_usd: number;
  privado: boolean;
  fecha_aprox: string | null;
  votes: number;
};

const PLACE = [
  { rank: 2, tone: "silver", label: "Puesto 2 · Plata" },
  { rank: 1, tone: "gold", label: "Puesto 1 · Oro" },
  { rank: 3, tone: "bronze", label: "Puesto 3 · Bronce" },
] as const;

export function VoteRankingSection({ months }: { months: MonthOption[] }) {
  const [period, setPeriod] = useState("todo");
  const [rows, setRows] = useState<RankingRow[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    function load() {
      setError("");
      fetch(`/api/votes/ranking?period=${encodeURIComponent(period)}`, { credentials: "same-origin" })
        .then(async (response) => {
          if (!response.ok) throw new Error("ranking");
          return (await response.json()) as { rows: RankingRow[] };
        })
        .then((data) => {
          if (!cancelled) setRows(data.rows);
        })
        .catch(() => {
          if (!cancelled) setError("No se pudo leer el ranking de votos.");
        });
    }
    load();
    window.addEventListener("lhda-vote", load);
    return () => {
      cancelled = true;
      window.removeEventListener("lhda-vote", load);
    };
  }, [period]);

  const podium = PLACE.map((place) => ({ ...place, row: rows[place.rank - 1] })).filter((place) => place.row);
  const rest = rows.slice(3);

  return (
    <section className="vote-panel space-y-5 rounded-[1.4rem] px-4 py-6 md:px-7 md:py-8">
      <div id="mejor" className="scroll-mt-16 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="space-y-2">
          <p className="vote-kicker text-xs font-semibold uppercase">Podio</p>
          <h2 className="text-3xl tracking-tight md:text-4xl">Ranking</h2>
          <p className="max-w-2xl text-sm leading-6 text-[color:var(--vote-muted)]">
            Las donaciones más votadas, con donante, monto, mensaje y cantidad de votos. Cada clic suma un voto.
            Las de mensaje privado siguen mostrando ** Mensaje privado **.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodChip active={period === "mes"} onClick={() => setPeriod("mes")} label="Este mes" />
          <PeriodChip active={period === "todo"} onClick={() => setPeriod("todo")} label="Todo" />
          <select
            value={/^\d{4}-\d{2}$/.test(period) ? period : ""}
            onChange={(event) => setPeriod(event.target.value || "todo")}
            className="h-10 rounded-full border border-[rgba(228,194,122,0.35)] bg-transparent px-3 text-sm text-[color:var(--vote-ink)]"
          >
            <option value="">Mes</option>
            {months.map((month) => (
              <option key={month.key} value={month.key} className="text-black">
                {month.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? <p className="text-sm text-red-300">{error}</p> : null}

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[rgba(228,194,122,0.35)] px-6 py-12 text-center">
          <p className="font-heading text-2xl">Todavía no hay votos</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-[color:var(--vote-muted)]">
            Abrí el buscador y votá la donación que te parezca la mejor.
          </p>
        </div>
      ) : (
        <>
          <div className="vote-podium">
            {podium.map((place) => (
              <PodiumCard key={place.row.id} place={place} />
            ))}
          </div>
          {rest.length > 0 ? (
            <ol className="mt-2">
              {rest.map((row, index) => (
                <li key={row.id} className="vote-row">
                  <span className="vote-rank-badge">{index + 4}</span>
                  <DonationCopy row={row} />
                  <VoteMeter row={row} />
                </li>
              ))}
            </ol>
          ) : null}
        </>
      )}
    </section>
  );
}

function PodiumCard({
  place,
}: {
  place: { rank: number; tone: string; label: string; row: RankingRow };
}) {
  const { row } = place;
  return (
    <article className={`vote-podium-card ${place.tone}`}>
      <p className="vote-kicker flex items-center gap-2 text-[0.7rem] font-semibold uppercase">
        {place.rank === 1 ? <Crown /> : null}
        {place.label}
      </p>
      <p className="mt-3 font-heading text-2xl tracking-tight">
        {formatCount(row.votes)} {row.votes === 1 ? "voto" : "votos"}
      </p>
      <DonationCopy row={row} />
      <div className="mt-4">
        <VoteButton donationId={row.id} showCount={false} />
      </div>
    </article>
  );
}

function DonationCopy({ row }: { row: RankingRow }) {
  return (
    <div className="mt-2 space-y-1">
      <p className="text-sm">
        <Link to="/donante/$nombre" params={{ nombre: row.nombre }} className="font-semibold hover:text-[color:var(--vote-gold)]">
          {row.nombre}
        </Link>
        <span className="text-[color:var(--vote-muted)]">
          {" "}
          · {formatArs(row.monto_ars)} · {formatUsd(row.monto_usd)}
        </span>
      </p>
      <p className="text-sm leading-6 text-[color:var(--vote-ink)]">
        {row.privado ? "** Mensaje privado **" : row.mensaje || "Sin mensaje"}
      </p>
    </div>
  );
}

function VoteMeter({ row }: { row: RankingRow }) {
  return (
    <div className="flex flex-col items-start gap-2 md:items-end">
      <p className="vote-count text-sm">
        {formatCount(row.votes)} {row.votes === 1 ? "voto" : "votos"}
      </p>
      <VoteButton donationId={row.id} />
    </div>
  );
}

function PeriodChip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        active
          ? "h-10 rounded-full bg-[color:var(--vote-gold)] px-4 text-sm font-semibold text-[#2a1c08]"
          : "h-10 rounded-full border border-[rgba(228,194,122,0.4)] px-4 text-sm font-semibold text-[color:var(--vote-ink)]"
      }
    >
      {label}
    </button>
  );
}

function Crown() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M2 12.5h12l-.8-6.2-3.1 2.4L8 3.5 5.9 8.7 2.8 6.3 2 12.5Z"
        fill="#e4c27a"
        stroke="#f6e2b3"
        strokeWidth="0.6"
      />
    </svg>
  );
}
