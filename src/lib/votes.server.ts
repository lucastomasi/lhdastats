import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { donationById } from "./donations.server";
import type { Donation } from "./archive";

export const VOTE_COOKIE = "lhda_vid";
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 30;
const RANKING_LIMIT = 20;

export type VotePeriod = "todo" | "mes" | string;

export type RankingRow = {
  id: number;
  nombre: string;
  mensaje: string;
  monto_ars: number;
  monto_usd: number;
  privado: boolean;
  fecha_aprox: string | null;
  votes: number;
};

type VoteDb = DatabaseSync;

let db: VoteDb | null = null;
let secret = "";

export function votesDbPath() {
  return process.env.SQLITE_DB_PATH?.trim() || join(process.cwd(), ".data", "lhdastats.sqlite");
}

function secretPath() {
  return join(dirname(votesDbPath()), "vote-secret");
}

function loadSecret() {
  const path = secretPath();
  mkdirSync(dirname(path), { recursive: true });
  if (existsSync(path)) {
    const value = readFileSync(path, "utf8").trim();
    if (value) return value;
  }
  const value = randomBytes(32).toString("hex");
  writeFileSync(path, value, { mode: 0o600 });
  return value;
}

export function openVotesDb(path = votesDbPath()): VoteDb {
  mkdirSync(dirname(path), { recursive: true });
  const database = new DatabaseSync(path);
  database.exec(`
    CREATE TABLE IF NOT EXISTS votes (
      donation_id INTEGER NOT NULL,
      visitor_id TEXT NOT NULL,
      ip_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (donation_id, visitor_id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS votes_donation_ip ON votes (donation_id, ip_hash);
    CREATE INDEX IF NOT EXISTS votes_ip_time ON votes (ip_hash, created_at);
    CREATE INDEX IF NOT EXISTS votes_created ON votes (created_at);
  `);
  return database;
}

function database() {
  if (!db) {
    db = openVotesDb();
    secret = loadSecret();
  }
  return db;
}

export function resetVotesDbForTests() {
  db = null;
  secret = "";
}

export function hashIp(ip: string, key = secret || loadSecret()) {
  return createHash("sha256").update(`${key}:${ip}`).digest("hex");
}

export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  return "local";
}

export function readVisitorId(request: Request) {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)lhda_vid=([A-Za-z0-9_-]{16,80})/);
  return match?.[1] ?? null;
}

export function newVisitorId() {
  return randomBytes(18).toString("base64url");
}

export function visitorCookie(id: string) {
  return `${VOTE_COOKIE}=${id}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax`;
}

function artMonth(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const shifted = new Date(date.getTime() - 3 * 60 * 60 * 1000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

function currentArtMonth(now = Date.now()) {
  const shifted = new Date(now - 3 * 60 * 60 * 1000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function parseVotePeriod(raw: string | null): VotePeriod {
  const value = (raw ?? "todo").trim().toLowerCase();
  if (value === "mes" || value === "todo") return value;
  if (/^\d{4}-\d{2}$/.test(value)) return value;
  return "todo";
}

function publicDonation(row: Donation): Omit<RankingRow, "votes"> {
  return {
    id: row.id,
    nombre: row.nombre,
    mensaje: row.privado ? "** Mensaje privado **" : row.mensaje,
    monto_ars: row.monto_ars,
    monto_usd: row.monto_usd,
    privado: row.privado,
    fecha_aprox: row.fecha_aprox,
  };
}

export function voteCounts(ids: number[]) {
  if (ids.length === 0) return {} as Record<string, number>;
  const placeholders = ids.map(() => "?").join(",");
  const rows = database()
    .prepare(`SELECT donation_id AS id, COUNT(*) AS votes FROM votes WHERE donation_id IN (${placeholders}) GROUP BY donation_id`)
    .all(...ids) as { id: number; votes: number }[];
  const counts: Record<string, number> = {};
  for (const id of ids) counts[String(id)] = 0;
  for (const row of rows) counts[String(row.id)] = Number(row.votes);
  return counts;
}

export function votedIds(visitorId: string | null, ipHash: string, ids: number[]) {
  if (!visitorId || ids.length === 0) return [] as number[];
  const placeholders = ids.map(() => "?").join(",");
  const rows = database()
    .prepare(
      `SELECT DISTINCT donation_id AS id FROM votes
       WHERE donation_id IN (${placeholders}) AND (visitor_id = ? OR ip_hash = ?)`,
    )
    .all(...ids, visitorId, ipHash) as { id: number }[];
  return rows.map((row) => Number(row.id));
}

export function ranking(period: VotePeriod, limit = RANKING_LIMIT): RankingRow[] {
  const rows = database()
    .prepare(`SELECT donation_id AS id, COUNT(*) AS votes FROM votes GROUP BY donation_id ORDER BY votes DESC, donation_id DESC`)
    .all() as { id: number; votes: number }[];
  const month = period === "mes" ? currentArtMonth() : period === "todo" ? "" : period;
  const ranked: RankingRow[] = [];
  for (const row of rows) {
    const donation = donationById(Number(row.id));
    if (!donation) continue;
    if (month && artMonth(donation.fecha_aprox) !== month) continue;
    ranked.push({ ...publicDonation(donation), votes: Number(row.votes) });
    if (ranked.length >= limit) break;
  }
  return ranked;
}

export type VoteResult =
  | { ok: true; donationId: number; votes: number; visitorId: string; setCookie: boolean }
  | { ok: false; status: number; error: string; visitorId: string; setCookie: boolean };

export function castVote(request: Request, donationId: number): VoteResult {
  const existing = readVisitorId(request);
  const visitorId = existing ?? newVisitorId();
  const setCookie = !existing;
  if (!Number.isInteger(donationId) || donationId <= 0) {
    return { ok: false, status: 400, error: "Donación inválida.", visitorId, setCookie };
  }
  if (!donationById(donationId)) {
    return { ok: false, status: 404, error: "Esa donación no está en el archivo.", visitorId, setCookie };
  }

  const ipHash = hashIp(clientIp(request));
  const now = Date.now();
  const since = new Date(now - RATE_WINDOW_MS).toISOString();
  const recent = database()
    .prepare(`SELECT COUNT(*) AS n FROM votes WHERE ip_hash = ? AND created_at >= ?`)
    .get(ipHash, since) as { n: number };
  if (Number(recent.n) >= RATE_MAX) {
    return { ok: false, status: 429, error: "Demasiados votos. Probá de nuevo en un rato.", visitorId, setCookie };
  }

  const already = database()
    .prepare(`SELECT 1 AS ok FROM votes WHERE donation_id = ? AND (visitor_id = ? OR ip_hash = ?)`)
    .get(donationId, visitorId, ipHash) as { ok: number } | undefined;
  if (already) {
    return { ok: false, status: 409, error: "Ya votaste esta donación.", visitorId, setCookie };
  }

  try {
    database()
      .prepare(`INSERT INTO votes (donation_id, visitor_id, ip_hash, created_at) VALUES (?, ?, ?, ?)`)
      .run(donationId, visitorId, ipHash, new Date(now).toISOString());
  } catch {
    return { ok: false, status: 409, error: "Ya votaste esta donación.", visitorId, setCookie };
  }

  const votes = voteCounts([donationId])[String(donationId)] ?? 1;
  return { ok: true, donationId, votes, visitorId, setCookie };
}

export function voteState(request: Request, ids: number[]) {
  const existing = readVisitorId(request);
  const visitorId = existing ?? newVisitorId();
  const ipHash = hashIp(clientIp(request));
  return {
    visitorId,
    setCookie: !existing,
    counts: voteCounts(ids),
    voted: votedIds(visitorId, ipHash, ids),
  };
}
