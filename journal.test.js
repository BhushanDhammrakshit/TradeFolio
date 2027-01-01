import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
test("private journal CRUD and screenshot persistence", async () => {
  const dir = mkdtempSync(join(tmpdir(), "journal-"));
  let child, url;
  async function start() {
    child = spawn(process.execPath, ["server.js"], {
      env: {
        ...process.env,
        DATABASE_URL: "",
        VERCEL: "",
        DATA_DIR: dir,
        PORT: "0",
        JOURNAL_PASSWORD: "test",
      },
    });
    url =
      "http://127.0.0.1:" +
      String((await once(child.stdout, "data"))[0])
        .trim()
        .split(" ")
        .pop() +
      "/api/trades";
  }
  let cookie;
  async function auth(action, email = "test@example.com", status = 200) {
    const r = await fetch(url.replace("trades", action), {
      method: "POST",
      headers: { "x-journal": "1", cookie: cookie || "" },
      body: JSON.stringify({
        email,
        password: "example-test-pass",
        code: "test",
      }),
    });
    assert.equal(r.status, status);
    if (r.ok) cookie = r.headers.get("set-cookie").split(";")[0];
  }
  async function call(method, path = "", body, status = 200) {
    const r = await fetch(url + path, {
      method,
      headers: {
        cookie,
        "x-journal": "1",
      },
      body: JSON.stringify(body),
    });
    assert.equal(r.status, status);
    return r.json();
  }
  try {
    await start();
    assert.equal((await fetch(url)).status, 401);
    await auth("signup");
    await auth("signup", undefined, 409);
    const t = {
      symbol: "ABC",
      side: "Short",
      qty: 2,
      entry: 300,
      exit: 250,
      fees: 1,
      notes: "test",
      date: "2026-12-01",
      setup: "",
      images: ["data:image/png;base64,iVBORw0KGgo="],
    };
    await call("POST", "", { ...t, qty: 0 }, 400);
    await call("POST", "", { ...t, images: ["bad"] }, 400);
    const path = "/" + (await call("POST", "", t, 201));
    child.kill();
    await once(child, "exit");
    await start();
    assert.deepEqual(await call("GET", path), t.images);
    assert.equal((await call("GET"))[0].count, 1);
    await auth("logout");
    await call("GET", "", undefined, 401);
    await auth("signup", "other@example.com");
    assert.deepEqual(await call("GET"), []);
    for (const m of ["GET", "PUT", "DELETE"])
      await call(m, path, undefined, 404);
    await auth("login");

    await call("PUT", path, { ...t, images: [], exit: 200 });
    assert.deepEqual(await call("GET", path), []);
    assert.equal((await call("GET"))[0].exit, 200);
    await call("DELETE", path);
    assert.deepEqual(await call("GET"), []);
  } finally {
    child.kill();
    await once(child, "exit");
    unlinkSync(join(dir, "journal.sqlite"));
    rmdirSync(dir);
  }
});
