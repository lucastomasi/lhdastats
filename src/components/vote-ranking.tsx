import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { VoteButton } from "@/components/vote-button";
import { formatArs, formatCount, formatUsd, formatWhen } from "@/lib/format";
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

  return (
    <section className="space-y-4">
      <div id="mejor" className="scroll-mt-16 space-y-2">
        <p className="text-xs font-semibold tracking-widest text-primary uppercase">Votos</p>
        <h2 className="text-3xl tracking-tight">La mejor donación</h2>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          Un voto por donación y por visitante, sin cuenta. El ranking muestra las más votadas, con donante, monto,
          mensaje y cantidad de votos. Las de mensaje privado siguen mostrando ** Mensaje privado **.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <PeriodChip active={period === "todo"} onClick={() => setPeriod("todo")} label="Todo" />
        <PeriodChip active={period === "mes"} onClick={() => setPeriod("mes")} label="Este mes" />
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Mes
          <select
            value={/^\d{4}-\d{2}$/.test(period) ? period : ""}
            onChange={(event) => setPeriod(event.target.value || "todo")}
            className="h-11 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
          >
            <option value="">Elegí un mes</option>
            {months.map((month) => (
              <option key={month.key} value={month.key}>
                {month.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <p className="font-heading text-2xl">Todavía no hay votos</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Abrí el buscador y votá la donación que te parezca la mejor.
          </p>
        </div>
      ) : (
        <ol className="divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
          {rows.map((row, index) => (
            <li key={row.id} className="grid gap-3 px-4 py-4 md:grid-cols-[3rem_1fr_auto] md:items-start">
              <p className="font-heading text-2xl tabular-nums text-primary">{index + 1}</p>
              <div className="space-y-2">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <Link to="/donante/$nombre" params={{ nombre: row.nombre }} className="font-medium hover:text-primary">
                    {row.nombre}
                  </Link>
                  <span className="text-sm tabular-nums">{formatArs(row.monto_ars)}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{formatUsd(row.monto_usd)}</span>
                  <span className="text-xs text-muted-foreground">{formatWhen(row.fecha_aprox)}</span>
                </div>
                <p className="text-sm leading-6 whitespace-pre-wrap">
                  {row.privado ? "** Mensaje privado **" : row.mensaje || "Sin mensaje"}
                </p>
              </div>
              <div className="flex flex-col items-start gap-2 md:items-end">
                <p className="text-sm font-medium tabular-nums">
                  {formatCount(row.votes)} {row.votes === 1 ? "voto" : "votos"}
                </p>
                <VoteButton donationId={row.id} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function PeriodChip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        active
          ? "h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"
          : "h-11 rounded-lg bg-card px-4 text-sm font-semibold ring-1 ring-border hover:bg-muted"
      }
    >
      {label}
    </button>
  );
}
