#!/usr/bin/env python3
"""Fetch new Ceneka donations for Los Herederos de Alberdi.

Public GET, newest first, 50 rows per page. Stops after overlapping the
current archive. Rechecks page 0 at the end. Writes work files under
scripts/ceneka/.work/.
"""
import json
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data" / "donations.json"
WORK = Path(__file__).resolve().parent / ".work"
PAGES = WORK / "pages"
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
LIMIT = 50
API = "https://ceneka.net/mp/apis/listarDonaciones.php?u=LosHerederosDeAlberdi&p={page}&limit={limit}"


def fetch(page, limit=LIMIT):
    url = API.format(page=page, limit=limit)
    for attempt in range(4):
        result = subprocess.run(
            ["curl", "-sS", "--compressed", "--max-time", "60", "-A", UA, "-w", "\n%{http_code}", url],
            capture_output=True,
        )
        body, _, code = result.stdout.rpartition(b"\n")
        status = int(code or 0)
        if status in (401, 403):
            raise RuntimeError(f"HTTP {status} on page {page}: {body[:300]!r}")
        try:
            if status != 200:
                raise ValueError(f"HTTP {status}")
            data = json.loads(body)
            if not isinstance(data, list):
                raise ValueError(f"Unexpected response: {body[:300]!r}")
            return {
                "page": page,
                "fetched_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "data": data,
            }
        except Exception as exc:
            print("retry", page, attempt, repr(exc), flush=True)
            if attempt == 3:
                raise
            time.sleep(5 * (attempt + 1))


def main():
    orig = json.loads(DATA.read_text())["donations"]
    existing = {row["id"] for row in orig}
    cutoff = max(existing)
    seen = set()
    overlap = 0
    page = 0
    PAGES.mkdir(parents=True, exist_ok=True)
    scrape_path = PAGES / "scrape.jsonl"
    with scrape_path.open("w") as out:
        while True:
            payload = fetch(page)
            data = payload["data"]
            out.write(json.dumps(payload, ensure_ascii=False) + "\n")
            out.flush()
            if not data:
                if page == 0:
                    raise RuntimeError("Empty first page")
                raise RuntimeError(f"Empty page {page} before reaching previous snapshot")
            ids = [int(row["id"]) for row in data]
            dup = len(set(ids) & seen)
            seen.update(ids)
            overlap += sum(item in existing for item in ids)
            if page < 3 or page % 20 == 0 or overlap:
                print(
                    page,
                    len(data),
                    "unique",
                    len(seen),
                    "first",
                    ids[0],
                    "last",
                    ids[-1],
                    data[-1].get("fecha"),
                    "dup",
                    dup,
                    "overlap",
                    overlap,
                    flush=True,
                )
            if ids[0] in seen and page > 0 and len(set(ids)) == dup and dup > 0:
                raise RuntimeError(f"Pagination repeated page {page}")
            if overlap >= 10 and cutoff in seen:
                print("done", page, "unique", len(seen), "overlap", overlap, flush=True)
                break
            if page > 3000:
                raise RuntimeError("Too many pages")
            page += 1
            time.sleep(0.4)

    latest = fetch(0)
    (PAGES / "latest.json").write_text(json.dumps([latest], ensure_ascii=False))
    print("rechecked page 0", latest["fetched_at"], "rows", len(latest["data"]), flush=True)


if __name__ == "__main__":
    main()
