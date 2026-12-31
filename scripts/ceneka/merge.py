#!/usr/bin/env python3
"""Merge a Ceneka scrape into data/donations.json.

Reads scripts/ceneka/.work/pages from scrape.py, prepends unseen ids,
keeps original rows unchanged, and recomputes count and totals.
"""
import collections
import json
import re
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
WORK = Path(__file__).resolve().parent / ".work" / "pages"


def load(path):
    return json.loads(Path(path).read_text())


def sums(items):
    return {
        key: float(sum((Decimal(str(row[key])) for row in items), Decimal(0)))
        for key in ("monto_ars", "monto_usd")
    }


def main():
    orig = load(DATA / "donations.json")
    pages = [json.loads(line) for line in (WORK / "scrape.jsonl").read_text().splitlines() if line]
    latest = load(WORK / "latest.json")
    refunds = {row["id"] for row in load(DATA / "refunds.json")["refunds"]}
    oldids = {row["id"] for row in orig["donations"]}
    scraped = latest[0]["fetched_at"]
    base = datetime.strptime(scraped, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    units = {
        "segundo": 1,
        "segundos": 1,
        "minuto": 60,
        "minutos": 60,
        "hora": 3600,
        "horas": 3600,
        "día": 86400,
        "dias": 86400,
        "días": 86400,
        "dia": 86400,
        "semana": 7 * 86400,
        "semanas": 7 * 86400,
        "mes": 30 * 86400,
        "meses": 30 * 86400,
        "año": 365 * 86400,
        "años": 365 * 86400,
    }
    new = []
    seen = set()
    unparsed = []
    ordered = [row for page in latest + pages for row in page["data"]]
    initial = {row["id"] for page in pages for row in page["data"]}
    latest_ids = [row["id"] for page in latest for row in page["data"]]
    idx = next(i for i, item in enumerate(latest_ids) if item in initial)
    tail = latest_ids[idx:]
    initial_order = list(dict.fromkeys(row["id"] for page in pages for row in page["data"]))
    assert tail == initial_order[: len(tail)], "latest page does not connect cleanly"

    cutoff = max(oldids)
    for row in ordered:
        item_id = int(row["id"])
        if item_id in seen or item_id in oldids:
            continue
        seen.add(item_id)
        label = row["fecha"]
        match = re.fullmatch(r"Hace\s+(\d+)\s+(\S+)", str(label).strip(), re.I)
        date = None
        if match and match.group(2).lower() in units:
            date = (base - timedelta(seconds=int(match.group(1)) * units[match.group(2).lower()])).strftime(
                "%Y-%m-%dT%H:%M:%SZ"
            )
        else:
            unparsed.append(item_id)
        private = bool(int(row["privado"]))
        message = (row["mensaje"] or "").strip()
        if private:
            message = "** Mensaje privado **"
        new.append(
            dict(
                id=item_id,
                nombre=(row["nombre"] or "").strip(),
                mensaje=message,
                monto_usd=float(row["monto"]),
                monto_ars=float(row["valor"]),
                privado=private,
                fecha_relativa=label,
                fecha_aprox=date,
            )
        )

    assert all(row["id"] > cutoff for row in new)
    rows = new + orig["donations"]
    out = dict(orig)
    out.update(
        scraped_at=scraped,
        count=len(rows),
        unparsed_dates=list(orig["unparsed_dates"]) + unparsed,
        donations=rows,
    )
    totals = sums(rows)
    out["total_ars"] = totals["monto_ars"]
    out["total_usd"] = totals["monto_usd"]
    (DATA / "donations.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))

    verified = load(DATA / "donations.json")
    ids = [row["id"] for row in verified["donations"]]
    assert len(ids) == len(set(ids)) == verified["count"]
    assert list(verified) == list(orig)
    assert verified["donations"][len(new) :] == orig["donations"]
    keys = list(orig["donations"][0])
    assert all(list(row) == keys for row in rows)
    active = [row for row in rows if row["id"] not in refunds]
    summary = dict(
        valid_json=True,
        duplicates=len(ids) - len(set(ids)),
        new=len(new),
        total_rows=len(rows),
        scraped_at=scraped,
        unparsed=unparsed,
        newest={key: new[0][key] for key in ("id", "fecha_relativa", "fecha_aprox")} if new else None,
        max_id=max(ids),
        oldest_new={key: new[-1][key] for key in ("id", "fecha_relativa", "fecha_aprox")} if new else None,
        new_totals=sums(new) if new else {"monto_ars": 0, "monto_usd": 0},
        gross=sums(rows),
        excluding_refunds=sums(active),
        excluding_refunds_count=len(active),
        new_private=sum(row["privado"] for row in new),
        date_inversions=sum(
            (a["fecha_aprox"] or "") < (b["fecha_aprox"] or "") for a, b in zip(rows, rows[1:])
        ),
        distinct_raw_donors=len({row["nombre"] for row in active}),
        original_distinct_raw_donors=len(
            {row["nombre"] for row in orig["donations"] if row["id"] not in refunds}
        ),
        page_sizes=dict(collections.Counter(len(page["data"]) for page in pages)),
    )
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
