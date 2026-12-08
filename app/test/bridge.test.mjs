// End-to-end check of the app build: the real index.html + manuel.js + native bridge,
// with the Capacitor plugins replaced by fakes (app/test/mocks.js).
// Run: npm test   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";
import { createRequire } from "node:module";

// Playwright is not a dependency of the app; use the copy installed on the test machine.
const { chromium } = createRequire(import.meta.url)("playwright");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const www = fs.mkdtempSync(path.join(os.tmpdir(), "voice-manual-www-"));

test("Manuel listens, answers and speaks through the native bridge", async () => {
  execFileSync("node", [path.join(root, "scripts/build-www.mjs")], { env: { ...process.env, MANUEL_WWW_DIR: www, MANUEL_PROXY_URL: "https://proxy.invalid/api/ask" }, stdio: "ignore" });
  const mocks = path.join(root, "app/test/mocks.js");
  await build({
    entryPoints: [path.join(root, "app/src/native-bridge.js")],
    outfile: path.join(www, "app/native-bridge.js"),
    bundle: true, format: "iife", logLevel: "error",
    plugins: [{ name: "mocks", setup(b) { b.onResolve({ filter: /^@capacitor(-community)?\// }, () => ({ path: mocks })); } }],
  });

  const server = http.createServer((req, res) => {
    const file = path.join(www, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
    if (!file.startsWith(www) || !fs.existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": file.endsWith(".js") ? "text/javascript" : file.endsWith(".html") ? "text/html" : "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    // No internet in the test: block the remote fonts / page scripts and the fake proxy.
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.Manuel && document.getElementById("manuel-fab"));

    // Settings: no personal-key box in the app.
    assert.equal(await page.evaluate(() => document.getElementById("manuel-keybox").hidden), true);
    assert.ok((await page.evaluate(() => window.__log)).includes("keepAwake"));

    await page.evaluate(() => window.__speech.push("what test equipment do I need"));
    await page.click("#manuel-fab");
    await page.waitForFunction(() => window.__log.some((l) => l.startsWith("speak:")), null, { timeout: 15000 });
    const log = await page.evaluate(() => window.__log);
    assert.ok(log.includes("requestPermissions"), "asks for the mic once");
    assert.ok(log.includes("start:en-US"), "starts native listening");
    const spoken = log.find((l) => l.startsWith("speak:"));
    assert.match(spoken, /server|found/i, "answers (from the manual, since the fake server is unreachable)");

    // After speaking, Manuel listens again without asking for the mic again.
    await page.waitForFunction(() => window.__log.filter((l) => l.startsWith("start:")).length >= 2, null, { timeout: 15000 });
    assert.equal((await page.evaluate(() => window.__log)).filter((l) => l === "requestPermissions").length, 1);

    // Turning the mic off stops the native recognizer.
    await page.click("#manuel-mic");
    await page.waitForFunction(() => window.__log.includes("stop"));
  } finally {
    await browser.close();
    server.close();
  }
});

test("A denied microphone shows the app's help text", async () => {
  const server = http.createServer((req, res) => {
    const file = path.join(www, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
    if (!file.startsWith(www) || !fs.existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": file.endsWith(".js") ? "text/javascript" : "text/html" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, r));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await page.addInitScript(() => { window.__denyMic = true; });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.Manuel);
    await page.click("#manuel-fab");
    await page.waitForFunction(() => /Android Settings/.test(document.getElementById("manuel-root").textContent), null, { timeout: 10000 });
  } finally {
    await browser.close();
    server.close();
  }
});
