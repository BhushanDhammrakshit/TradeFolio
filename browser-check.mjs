import { chromium } from "playwright";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "trade-ui-"));
delete process.env.JOURNAL_PASSWORD;
delete process.env.DATABASE_URL;
delete process.env.VERCEL;
const { server } = await import("./server.js");
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  server.listen(0, "127.0.0.1");
  const p = await browser.newPage();
  p.setDefaultTimeout(4000);
  p.on("pageerror", console.error);
  await p.goto("http://127.0.0.1:" + server.address().port);
  await p.click("#signup");
  await p.fill("[name=email]", "test@example.com");
  await p.fill("[name=password]", "example-test-pass");
  await p.fill("[name=confirm]", "example-test-pass");
  await p.click("#submitAuth");
  await p.waitForSelector(".chart");
  await p.click("#add");
  assert.ok(
    await p
      .locator('input[type="number"]')
      .evaluateAll(
        (fields) =>
          fields.length > 0 &&
          fields.every(
            (field) => getComputedStyle(field).appearance === "textfield",
          ),
      ),
  );
  for (const [k, v] of Object.entries({
    symbol: "TEST",
    setup: "Breakout",
    entry: "100",
    exit: "130",
    qty: "3",
    fees: "5",
  }))
    await p.fill("[name=" + k + "]", v);
  await p.check("[name=followedSetup]");
  await p.click('#stars [value="4"]');
  await p.click("#mistakes >> text=Early Exit");
  await p.selectOption("[name=moodBefore]", "Focused");
  await p.selectOption("[name=moodAfter]", "Calm");
  await p.setInputFiles("#files", {
    name: "test.png",
    mimeType: "image/png",
    buffer: await p.screenshot(),
  });
  await p.waitForSelector("#photos img");
  await p.evaluate(() => {
    const file = document.querySelector("#photos img").src;
    const bytes = Uint8Array.from(atob(file.split(",")[1]), (c) =>
      c.charCodeAt(0),
    );
    const png = new File([bytes], "paste.png", { type: "image/png" });
    Object.defineProperty(navigator, "clipboard", {
      value: { read: async () => [new ClipboardItem({ "image/png": png })] },
    });
    const data = new DataTransfer();
    data.items.add(png);
    document.querySelector("textarea").dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        clipboardData: data,
      }),
    );
  });
  await p.waitForSelector("#photos img[data-view='1']");
  await p.click("#pasteImage");
  await p.waitForSelector("#photos img[data-view='2']");
  await p.click("#save");
  await p.waitForSelector("#editor", { state: "hidden" });
  await p.reload();
  await p.click(".daily-bar");
  assert.match(await p.innerText("#daily"), /TEST/);
  await p.keyboard.press("Escape");
  await p.click("#add");
  await p.fill("#symbol", "te");
  await p.press("#symbol", "ArrowDown");
  await p.press("#symbol", "Enter");
  assert.equal(await p.inputValue("#symbol"), "TEST");
  await p.click("#setup");
  await p.press("#setup", "Escape");
  assert.equal(await p.isVisible("#setups"), false);
  await p.click("#setup");
  await p.click('#setups [role="option"]');
  assert.equal(await p.inputValue("#setup"), "Breakout");
  await p.click("#close");
  await p.click("nav >> text=Trade History");
  await p.click("text=TEST");
  await p.waitForSelector("#editor");
  assert.ok(await p.isChecked("[name=followedSetup]"));
  assert.equal(await p.inputValue("[name=rating]"), "4");
  assert.equal(await p.inputValue("[name=mistakes]"), "Early Exit");
  assert.equal(await p.inputValue("[name=moodBefore]"), "Focused");
  assert.equal(await p.inputValue("[name=moodAfter]"), "Calm");
  await p.click("#photos img[data-view='2']");
  assert.ok(await p.locator("#viewer img").evaluate((i) => i.naturalWidth > 0));
  await p.click("#viewer button");
  await p.click("#close");
  await p.click("text=Reports");
  assert.match(await p.innerText(".stat b"), /85/);
  await p.setViewportSize({ width: 375, height: 812 });
  await p.click("nav >> text=Dashboard");
  console.log(
    "Mobile width",
    await p.evaluate(() => document.documentElement.scrollWidth),
  );
  await p.click("nav >> text=Trade History");
  await p.click("text=TEST");
  p.on("dialog", (d) => d.accept());
  await p.click("#remove");
  await p.waitForSelector(".empty");
  await p.click("#add");
  await p.fill("[name=symbol]", "DIRECT");
  await p.fill("[name=manualNet]", "123.45");
  await p.fill("[name=fees]", "10");
  await p.click("#save");
  await p.waitForSelector("text=DIRECT");
  await p.reload();
  assert.match(await p.innerText(".stat b"), /123[.]45/);
  await p.click("nav >> text=Trade History");
  await p.click("text=DIRECT");
  assert.equal(await p.inputValue("[name=entry]"), "");
  await p.fill("[name=manualNet]", "75");
  await p.click("#loss");
  await p.click("#save");
  await p.waitForSelector("#editor", { state: "hidden" });
  await p.click("nav >> text=Reports");
  assert.match(await p.innerText(".stat b"), /75/);
  assert.equal(
    await p
      .locator(".stat b")
      .first()
      .evaluate((e) => e.className),
    "down",
  );
  await p.click("nav >> text=P&L Calendar");
  await p.click(".day.down b");
  assert.match(await p.innerText("#daily .stat b"), /75/);
  assert.equal(await p.locator("#daily tr[data-id]").count(), 1);
  await p.click("#daily tr[data-id]");
  await p.click("#close");
  await p.keyboard.press("Escape");
  await p.click(".day:not(.down):not(.up)");
  await p.waitForSelector("#daily .empty");
  await p.click("#daily button");
  await p.click("nav >> text=Trade History");
  await p.click("text=DIRECT");
  assert.equal(await p.inputValue("#amount"), "75");
  assert.equal(await p.getAttribute("#loss", "aria-pressed"), "true");
  await p.click("#close");
  await p.click("nav >> text=Dashboard");
  assert.equal(await p.locator(".calendar,#list").count(), 0);
  await p.click("#add");
  await p.fill("[name=symbol]", "DOLLAR");
  await p.fill("#amount", "15");
  await p.click('[data-unit="USD"]');
  assert.equal(await p.innerText("#preview"), "+$15");
  for (const width of [320, 375, 414, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 820 });
    assert.ok(
      await p
        .locator(".amountRow")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
  }
  await p.click("#save");
  await p.waitForSelector("#editor", { state: "hidden" });
  await p.reload();
  await p.waitForSelector(".chart");
  assert.equal(await p.innerText(".stat b"), "+$15");
  await p.selectOption("#currency", "INR");
  assert.match(await p.innerText(".stat b"), /₹75/);
  await p.selectOption("#currency", "USD");
  await p.click("nav >> text=Trade History");
  assert.equal(await p.isVisible("#currency"), false);
  assert.equal(await p.locator("#list tr[data-id]").count(), 2);
  assert.match(await p.innerText("#list"), /\u20b975/);
  assert.match(await p.innerText("#list"), /\$15/);
  await p.click("text=DIRECT");
  await p.waitForSelector("#editor");
  assert.match(await p.innerText("#preview"), /\u20b975/);
  await p.click("#close");
  await p.click("text=DOLLAR");
  await p.waitForSelector("#editor");
  assert.equal(
    await p.getAttribute('[data-unit="USD"]', "aria-pressed"),
    "true",
  );
  await p.click("#close");
  await p.click("#logout");
  await p.waitForSelector("#access");
  await p.fill("[name=email]", "test@example.com");
  await p.fill("[name=password]", "example-test-pass");
  await p.click("#submitAuth");
  await p.waitForSelector(".chart");
  console.log("Browser checks passed");
} finally {
  await browser.close();
  server.close();
}
