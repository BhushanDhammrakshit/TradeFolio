import { mkdirSync } from "node:fs";
import { join } from "node:path";
export function postgres(client) {
  return async (sql, ...args) => {
    let i = 0;
    const query = sql
      .replace(/\b(accounts|trades|sessions)\b/g, "tradefolio.$1")
      .replace("json_array_length(images)", "json_array_length(images::json)")
      .replaceAll("?", () => "$" + ++i);
    return (await client.query(query, args)).rows;
  };
}
export async function connect(DATA_DIR, cloud) {
  if (cloud) {
    const { Pool } = await import("pg");
    return postgres(
      new Pool({
        connectionString: process.env.DATABASE_URL,
        max: 3,
        connectionTimeoutMillis: 10000,
        idleTimeoutMillis: 10000,
      }),
    );
  }
  const { DatabaseSync } = await import("node:sqlite");
  mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(join(DATA_DIR, "journal.sqlite"));
  db.exec(
    "CREATE TABLE IF NOT EXISTS trades(id INTEGER PRIMARY KEY AUTOINCREMENT, body TEXT NOT NULL, images TEXT NOT NULL)",
  );

  if (
    !db
      .prepare("PRAGMA table_info(trades)")
      .all()
      .some((c) => c.name === "owner")
  )
    db.exec("ALTER TABLE trades ADD COLUMN owner INTEGER");
  db.exec(`
CREATE TABLE IF NOT EXISTS accounts(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, digest BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, owner INTEGER NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS trade_owner ON trades(owner,id);
`);

  return async (sql, ...args) => db.prepare(sql).all(...args);
}
