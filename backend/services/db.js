import "dotenv/config";
import pg from "pg";
export const db = new pg.Pool({
  options: "-c timezone=Asia/Kolkata",
  connectionString: process.env.DATABASE_URL,
});
export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
export async function tx(fn) {
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    const result = await fn(c);
    await c.query("COMMIT");
    return result;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
export async function lock(c, id) {
  const e = (await c.query("SELECT * FROM events WHERE id=$1 FOR UPDATE", [id]))
    .rows[0];
  if (!e) fail(404, "Event not found");
  return e;
}
export function upcoming(e) {
  if (e.status !== "active" || new Date(e.starts_at) <= new Date())
    fail(409, "Event is not available");
}
