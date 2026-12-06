// Incremental Store1920 ERP stock poll.
//
// Pulls only the locations, products, and stock balances changed since the last
// successful run, and saves them into the local ERP database.
//
// Requirements: the ERP app must be running (npm run dev, or npm run start).
// Usage:  node scripts/poll-store1920-erp.mjs
// Optional env: ERP_LOCAL_URL (default http://localhost:3000)

const BASE = (process.env.ERP_LOCAL_URL || "http://localhost:3000").replace(/\/$/, "");

try {
  const res = await fetch(`${BASE}/api/sync/store1920-erp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ incremental: true }),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    console.error(`Sync returned non-JSON (${res.status}). Is the ERP running at ${BASE}?`);
    process.exit(1);
  }
  if (!res.ok) {
    console.error(`Sync failed (${res.status}):`, json.error || json);
    process.exit(1);
  }
  const s = json.summary;
  console.log(
    `[${new Date().toISOString()}] ${s.mode} sync ok: ${s.stockBalances} balances changed` +
      ` (${s.created} new, ${s.updated} updated), since ${s.updatedSince ?? "beginning"}`,
  );
} catch (error) {
  console.error("Sync error:", error.message);
  process.exit(1);
}
