import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { timingSafeEqual, createHash, randomBytes, scrypt } from "node:crypto";

const {
  DATA_DIR = "data",
  PORT = 3000,
  JOURNAL_PASSWORD: password,
} = process.env;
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
const assets = {
  "/auth.js": ["text/javascript", "auth.js"],
  "/": ["text/html", "index.html"],
  "/app.js": ["text/javascript", "app.js"],
  "/style.css": ["text/css", "style.css"],
};
const hash = (s) => createHash("sha256").update(s).digest();

const hosted = Boolean(password);
const cookieName = hosted ? "__Host-tradefolio" : "tradefolio";
const attempts = new Map();
function limited(key, max) {
  const now = Date.now();
  for (const [key, item] of attempts)
    if (item.until < now) attempts.delete(key);
  const item = attempts.get(key) || { count: 0, until: now + 60000 };
  attempts.set(key, item);
  return ++item.count > max;
}
const derive = (secret, salt) =>
  new Promise((resolve, reject) =>
    scrypt(
      secret,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
async function authenticate(req, res, send, path, token) {
  if (req.method !== "POST" || req.headers["x-journal"] !== "1")
    return send(403, "Request rejected");
  const setCookie = (value, seconds) =>
    res.setHeader(
      "Set-Cookie",
      cookieName +
        "=" +
        value +
        "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
        seconds +
        (hosted ? "; Secure" : ""),
    );
  if (path === "/api/logout") {
    db.prepare("DELETE FROM sessions WHERE token=?").run(token);
    setCookie("", 0);
    return send(200, true);
  }
  if (limited("ip:" + req.socket.remoteAddress, 40))
    return send(429, "Too many attempts. Wait a minute and try again.");
  let size = 0,
    chunks = [];
  for await (const chunk of req) {
    if ((size += chunk.length) > 8192) return send(413, "Form too large");
    chunks.push(chunk);
  }
  const data = JSON.parse(Buffer.concat(chunks));
  const email =
    typeof data?.email === "string" ? data.email.trim().toLowerCase() : "";
  const secret = data?.password;
  if (
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
    email.length > 254 ||
    typeof secret !== "string" ||
    secret.length < 12 ||
    secret.length > 256
  )
    return send(
      400,
      "Enter a valid email and a password of 12 to 256 characters.",
    );
  if (limited("email:" + email, 10))
    return send(429, "Too many attempts. Wait a minute and try again.");
  const signup = path === "/api/signup";
  if (
    signup &&
    hosted &&
    !timingSafeEqual(hash(String(data.code || "")), hash(password))
  )
    return send(403, "Check your signup code.");
  const account = db.prepare("SELECT * FROM accounts WHERE email=?").get(email);
  const salt = account?.salt || randomBytes(16).toString("hex");
  const digest = await derive(secret, salt);
  let owner = account?.id;
  if (signup) {
    const created = db
      .prepare(
        "INSERT OR IGNORE INTO accounts(email,salt,digest) VALUES(?,?,?)",
      )
      .run(email, salt, digest);
    if (!created.changes)
      return send(409, "Account unavailable. Try signing in.");
    owner = created.lastInsertRowid;
  } else if (!account || !timingSafeEqual(digest, account.digest))
    return send(401, "Incorrect email or password.");
  const value = randomBytes(32).toString("hex");
  db.prepare("DELETE FROM sessions WHERE token=? OR expires<=?").run(
    token,
    Date.now(),
  );
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
    hash(value).toString("hex"),
    owner,
    Date.now() + 86400000,
  );
  setCookie(value, 86400);
  return send(200, true);
}
const check = (b) => {
  if (!b) throw new RangeError();
};
function validate(t) {
  check(
    t &&
      typeof t.symbol === "string" &&
      t.symbol.trim() &&
      t.symbol.length <= 40,
  );
  check(["Long", "Short"].includes(t.side));
  check(
    /^\d{4}-\d\d-\d\d$/.test(t.date) &&
      new Date(t.date).toISOString().startsWith(t.date),
  );
  if (t.manualNet != null)
    check(Number.isFinite(t.manualNet) && Math.abs(t.manualNet) <= 1e12);
  for (const key of ["entry", "exit", "qty", "fees"]) {
    if (
      t.manualNet != null &&
      ["entry", "exit"].includes(key) &&
      t[key] == null
    )
      continue;
    check(Number.isFinite(t[key]) && t[key] >= 0 && t[key] <= 1e12);
  }
  check(t.qty > 0);
  check(t.followedSetup == null || typeof t.followedSetup === "boolean");
  check(
    t.rating == null ||
      (Number.isInteger(t.rating) && t.rating >= 1 && t.rating <= 5),
  );
  for (const key of ["mistakes", "moodBefore", "moodAfter"]) {
    if (t[key] != null)
      check(
        typeof t[key] === "string" &&
          t[key].length <= (key === "mistakes" ? 1000 : 40),
      );
  }
  for (const key of ["setup", "notes"])
    check(typeof t[key] === "string" && t[key].length <= 10000);
  check(
    Array.isArray(t.images) &&
      t.images.length <= 5 &&
      t.images.every(
        (s) =>
          typeof s === "string" &&
          s.length <= 7000000 &&
          /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(s),
      ),
  );
}
export const server = createServer(async (req, res) => {
  const send = (status, value) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(value));
  };
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (
    !password &&
    !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host || "")
  )
    return send(403, "Set JOURNAL_PASSWORD");
  try {
    const path = req.url,
      method = req.method;
    const raw =
      req.headers.cookie
        ?.split(/;\s*/)
        .find((v) => v.startsWith(cookieName + "="))
        ?.slice(cookieName.length + 1) || "";
    const token = hash(raw).toString("hex");
    if (["/api/login", "/api/signup", "/api/logout"].includes(path))
      return await authenticate(req, res, send, path, token);
    const owner = db
      .prepare("SELECT owner FROM sessions WHERE token=? AND expires>?")
      .get(token, Date.now())?.owner;
    if (path === "/" && method === "GET") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      const file = owner ? "index.html" : "auth.html";
      return res.end(
        readFileSync(new URL(file, import.meta.url), "utf8")
          .replace("{{invite}}", hosted ? "" : "hidden")
          .replace("{{account}}", String(owner)),
      );
    }
    if (method === "GET" && Object.hasOwn(assets, path)) {
      const [type, file] = assets[path];
      res.setHeader("Content-Type", type + "; charset=utf-8");
      return res.end(readFileSync(new URL(file, import.meta.url)));
    }
    if (
      !owner ||
      (req.headers["x-account"] && req.headers["x-account"] !== String(owner))
    )
      return send(401, "Sign in again");
    const match = path.match(/^\/api\/trades(?:\/(\d+))?$/);
    if (!match) return send(404, "Unknown route");
    const id = Number(match[1]);
    if (match[1] && !id) return send(404, "Invalid ID");
    if (method === "GET" && !id)
      return send(
        200,
        db
          .prepare(
            "SELECT id,body,json_array_length(images) AS count FROM trades WHERE owner=? ORDER BY id DESC",
          )
          .all(owner)
          .map(({ body, ...meta }) => ({ ...JSON.parse(body), ...meta })),
      );
    if (
      id &&
      !db.prepare("SELECT id FROM trades WHERE id=? AND owner=?").get(id, owner)
    )
      return send(404, "Trade missing");
    if (method === "GET")
      return send(
        200,
        JSON.parse(
          db
            .prepare("SELECT images FROM trades WHERE id=? AND owner=?")
            .get(id, owner).images,
        ),
      );
    if (req.headers["x-journal"] !== "1") return send(403, "Request rejected");
    if (method === "DELETE" && id) {
      db.prepare("DELETE FROM trades WHERE id=? AND owner=?").run(id, owner);
      return send(200, true);
    }
    if (method !== (id ? "PUT" : "POST"))
      return send(405, "Unsupported method");
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      if ((size += chunk.length) > 36000000)
        return send(413, "Upload too large");
      chunks.push(chunk);
    }
    const t = JSON.parse(Buffer.concat(chunks));
    validate(t);
    const { images, symbol, date, entry, exit, side, qty, fees, notes, setup } =
      t;
    const args = [
      JSON.stringify({
        symbol,
        date,
        manualNet: t.manualNet,
        followedSetup: t.followedSetup,
        rating: t.rating,
        mistakes: t.mistakes,
        moodBefore: t.moodBefore,
        moodAfter: t.moodAfter,
        entry,
        exit,
        side,
        qty,
        fees,
        notes,
        setup,
      }),
      JSON.stringify(images),
    ];
    if (id) {
      if (
        !db
          .prepare("UPDATE trades SET body=?, images=? WHERE id=? AND owner=?")
          .run(...args, id, owner).changes
      )
        return send(404, "Trade missing");
      return send(200, id);
    }
    send(
      201,
      db
        .prepare("INSERT INTO trades(body,images,owner) VALUES(?,?,?)")
        .run(...args, owner).lastInsertRowid,
    );
  } catch (e) {
    if (e instanceof RangeError || e instanceof SyntaxError)
      return send(400, "Check your trade fields and screenshots");
    console.error(e.message);
    send(500, "Database or server error");
  }
});
if (import.meta.main)
  server.listen(Number(PORT), password ? "0.0.0.0" : "127.0.0.1", () =>
    console.log("Tradefolio on port", server.address().port),
  );
