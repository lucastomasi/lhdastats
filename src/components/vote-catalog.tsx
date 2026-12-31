import { Link, useNavigate } from "@tanstack/react-router";
import { VoteButton } from "@/components/vote-button";
import { VOTE_PAGE_SIZE, filtersToListSearch, type Donation, type Filters, type ListSearch, type PageResult } from "@/lib/archive";
import { formatArs, formatCount, formatUsd } from "@/lib/format";

export function VoteCatalog({
  filters,
  result,
  search,
}: {
  filters: Filters;
  result: PageResult;
  search: ListSearch;
}) {
  const navigate = useNavigate();
  const from = result.total === 0 ? 0 : (result.page - 1) * VOTE_PAGE_SIZE + 1;
  const to = Math.min(result.page * VOTE_PAGE_SIZE, result.total);

  function go(page: number) {
    const next = Math.min(Math.max(1, page), result.pages);
    void navigate({
      to: "/",
      search: { ...filtersToListSearch(filters), ...keepScope(search), vpage: next > 1 ? next : undefined },
      hash: "votar",
      resetScroll: false,
    });
  }

  return (
    <section className="vote-panel space-y-5 rounded-[1.4rem] px-4 py-6 md:px-7 md:py-8">
      <div id="votar" className="scroll-mt-16 space-y-2">
        <p className="vote-kicker text-xs font-semibold uppercase">Votación</p>
        <h2 className="text-3xl tracking-tight md:text-4xl">Elegí la mejor donación</h2>
        <p className="max-w-2xl text-sm leading-6 text-[color:var(--vote-muted)]">
          Están todas las donaciones del archivo, con los mismos filtros del buscador. Cada clic suma un voto.
        </p>
      </div>

      <p className="text-sm text-[color:var(--vote-muted)]">
        Mostrando {formatCount(from)}-{formatCount(to)} de {formatCount(result.total)}
      </p>

      {result.rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[rgba(228,194,122,0.35)] px-6 py-12 text-center">
          <p className="font-heading text-2xl">Ninguna donación coincide</p>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {result.rows.map((row) => (
            <VoteCard key={row.id} row={row} />
          ))}
        </ul>
      )}

      <InboxPager page={result.page} pages={result.pages} onPage={go} />
    </section>
  );
}

function VoteCard({ row }: { row: Donation }) {
  return (
    <li className="vote-podium-card">
      <div className="flex items-start justify-between gap-3">
        <Link to="/donante/$nombre" params={{ nombre: row.nombre }} className="font-semibold hover:text-[color:var(--vote-gold)]">
          {row.nombre}
        </Link>
        <p className="text-sm tabular-nums text-[color:var(--vote-muted)]">
          {formatArs(row.monto_ars)} · {formatUsd(row.monto_usd)}
        </p>
      </div>
      <p className="mt-3 text-sm leading-6">{row.privado ? "** Mensaje privado **" : row.mensaje || "Sin mensaje"}</p>
      <div className="mt-4">
        <VoteButton donationId={row.id} />
      </div>
    </li>
  );
}

function InboxPager({ page, pages, onPage }: { page: number; pages: number; onPage: (page: number) => void }) {
  const items = pageWindow(page, pages);
  return (
    <nav className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between" aria-label="Páginas de votación">
      <div className="flex flex-wrap gap-2">
        <PagerButton label="Primera" disabled={page <= 1} onClick={() => onPage(1)} />
        <PagerButton label="Anterior" disabled={page <= 1} onClick={() => onPage(page - 1)} />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1">
        {items.map((item, index) =>
          item === "…" ? (
            <span key={`e-${index}`} className="px-1 text-[color:var(--vote-muted)]">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              aria-current={item === page ? "page" : undefined}
              onClick={() => onPage(item)}
              className={
                item === page
                  ? "h-9 min-w-9 rounded-full bg-[color:var(--vote-gold)] px-2 text-sm font-semibold text-[#2a1c08]"
                  : "h-9 min-w-9 rounded-full border border-[rgba(228,194,122,0.35)] px-2 text-sm text-[color:var(--vote-ink)]"
              }
            >
              {item}
            </button>
          ),
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <PagerButton label="Siguiente" disabled={page >= pages} onClick={() => onPage(page + 1)} />
        <PagerButton label="Última" disabled={page >= pages} onClick={() => onPage(pages)} />
      </div>
    </nav>
  );
}

function PagerButton({ label, disabled, onClick }: { label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="h-9 rounded-full border border-[rgba(228,194,122,0.35)] px-3 text-sm text-[color:var(--vote-ink)] disabled:opacity-40"
    >
      {label}
    </button>
  );
}

function pageWindow(page: number, pages: number): Array<number | "…"> {
  if (pages <= 7) return Array.from({ length: pages }, (_, index) => index + 1);
  const items: Array<number | "…"> = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(pages - 1, page + 1);
  if (start > 2) items.push("…");
  for (let current = start; current <= end; current += 1) items.push(current);
  if (end < pages - 1) items.push("…");
  items.push(pages);
  return items;
}

function keepScope(search: ListSearch): ListSearch {
  const next: ListSearch = {};
  if (search.cut) next.cut = search.cut;
  if (search.tips) next.tips = search.tips;
  if (search.upto) next.upto = search.upto;
  if (search.over) next.over = search.over;
  if (search.reps) next.reps = search.reps;
  if (search.cwhen) next.cwhen = search.cwhen;
  if (search.cfrom) next.cfrom = search.cfrom;
  if (search.cto) next.cto = search.cto;
  if (search.ccur) next.ccur = search.ccur;
  if (search.cdev) next.cdev = search.cdev;
  if (search.sw) next.sw = search.sw;
  if (search.sfrom) next.sfrom = search.sfrom;
  if (search.sto) next.sto = search.sto;
  if (search.scur) next.scur = search.scur;
  if (search.page && search.page > 1) next.page = search.page;
  return next;
}
