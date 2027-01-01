import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { S3Client } from "@aws-sdk/client-s3";
import { createServer } from "node:http";

test("Vercel route, PostgreSQL and private screenshot references", async (t) => {
  const database = new PGlite();
  await database.exec(
    readFileSync(new URL("schema.sql", import.meta.url), "utf8"),
  );
  t.after(() => database.close());
  Object.assign(process.env, {
    VERCEL: "1",
    DATABASE_URL: "postgres://local.invalid",
    R2_ACCOUNT_ID: "test",
    R2_BUCKET: "test",
    R2_ACCESS_KEY_ID: "test",
    R2_SECRET_ACCESS_KEY: "test",
    JOURNAL_PASSWORD: "sample",
  });
  t.mock.method(pg.Pool.prototype, "query", (sql, args) =>
    database.query(sql, args),
  );
  const deleted = [];
  t.mock.method(S3Client.prototype, "send", async (command) => {
    if (command.constructor.name === "DeleteObjectCommand")
      deleted.push(command.input.Key);
    return { ContentType: "image/png", ContentLength: 123 };
  });
  const { default: handler } = await import("./api/index.js");
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const base =
    "http://127.0.0.1:" + server.address().port + "/api/index?route=";
  let cookie = "";
  async function request(route, method = "GET", body, status = 200) {
    const r = await fetch(base + route, {
      method,
      headers: {
        cookie,
        "x-journal": "1",
        "x-image-size": "123",
        "x-image-type": "image/png",
      },
      body: JSON.stringify(body),
    });
    assert.equal(r.status, status, route);
    if (r.headers.has("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    return r.headers.get("content-type").includes("json") ? r.json() : r.text();
  }
  assert.match(await request(""), /Welcome back/);
  await request("api/signup", "POST", {
    email: "one@example.com",
    password: "example-test-1",
    code: "sample",
  });
  assert.match(await request(""), /data-storage="r2"/);
  const { key, url } = await request("api/upload", "POST");
  assert.ok(
    new URL(url).searchParams
      .get("X-Amz-SignedHeaders")
      .includes("content-length"),
  );
  const trade = {
    date: "2026-10-12",
    symbol: "TEST",
    side: "Long",
    manualNet: 100,
    qty: 1,
    fees: 0,
    notes: "",
    setup: "",
    images: [key],
  };
  await request(
    "api/trades",
    "POST",
    { ...trade, images: [key.replace("/1/", "/2/")] },
    400,
  );
  const id = await request("api/trades", "POST", trade, 201);
  const path = "api/trades/" + id;
  assert.equal((await request("api/trades"))[0].count, 1);
  assert.equal((await request(path))[0].key, key);
  await request(path, "PUT", { ...trade, images: [] });
  assert.deepEqual(deleted, [key]);
  await request(path, "DELETE");
  await request("api/logout", "POST");
  await request("api/login", "POST", {
    email: "one@example.com",
    password: "example-test-1",
  });
  assert.deepEqual(await request("api/trades"), []);
});
