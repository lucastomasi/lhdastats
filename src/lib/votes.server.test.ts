import assert from "node:assert/strict";
import test from "node:test";

const base = process.env.VOTES_TEST_URL ?? "http://127.0.0.1:8080";

async function vote(donationId: number, cookie: string, ip: string) {
  const response = await fetch(`${base}/api/votes`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: `lhda_vid=${cookie}`,
      "x-forwarded-for": ip,
    },
    body: JSON.stringify({ donationId }),
  });
  const body = (await response.json()) as { votes?: number; error?: string };
  return { status: response.status, body };
}

test("vote API allows one vote per donation per visitor and hashed IP", async (t) => {
  const health = await fetch(`${base}/api/votes/ranking?period=todo`).catch(() => null);
  if (!health?.ok) {
    t.skip("vote API is not running");
    return;
  }

  const stamp = Date.now().toString(36);
  const first = await vote(2037913, `visitor_${stamp}_aaaa`, "198.51.100.10");
  assert.equal(first.status, 200);
  assert.ok((first.body.votes ?? 0) >= 1);

  const again = await vote(2037913, `visitor_${stamp}_aaaa`, "198.51.100.10");
  assert.equal(again.status, 409);

  const sameIp = await vote(2037913, `visitor_${stamp}_bbbb`, "198.51.100.10");
  assert.equal(sameIp.status, 409);

  const other = await vote(2037913, `visitor_${stamp}_cccc`, "198.51.100.11");
  assert.equal(other.status, 200);

  const missing = await vote(1, `visitor_${stamp}_dddd`, "198.51.100.12");
  assert.equal(missing.status, 404);

  const ranking = await fetch(`${base}/api/votes/ranking?period=todo`);
  assert.equal(ranking.status, 200);
  const data = (await ranking.json()) as { rows: { id: number; votes: number; privado: boolean; mensaje: string }[] };
  const row = data.rows.find((item) => item.id === 2037913);
  assert.ok(row);
  assert.ok((row?.votes ?? 0) >= 2);

  const privateVote = await vote(2035525, `visitor_${stamp}_eeee`, "198.51.100.13");
  assert.equal(privateVote.status, 200);
  const after = await fetch(`${base}/api/votes/ranking?period=todo`);
  const ranked = (await after.json()) as { rows: { id: number; privado: boolean; mensaje: string }[] };
  const privateRow = ranked.rows.find((item) => item.id === 2035525);
  assert.equal(privateRow?.privado, true);
  assert.equal(privateRow?.mensaje, "** Mensaje privado **");
});
