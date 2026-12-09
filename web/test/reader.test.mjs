import assert from "node:assert/strict";
import {once} from "node:events";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {extname, join, resolve, sep} from "node:path";
import {test} from "node:test";
import {chromium, webkit} from "playwright";

const directory = fileURLToPath(new URL("../../dist/web/", import.meta.url));
const samples = fileURLToPath(new URL("../../ui/", import.meta.url));
const types = {".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript",
  ".pdf": "application/pdf", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json"};

test("reads local decks, saves study state, and transfers an offline collection", {timeout: 120000}, async () => {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost");
      if (!url.pathname.startsWith("/Folio/")) throw new Error("Outside app");
      const file = resolve(directory, url.pathname.slice(7) || "index.html");
      if (!file.startsWith(resolve(directory) + sep)) throw new Error("Outside directory");
      const data = await readFile(file);
      response.writeHead(200, {"Content-Type": types[extname(file)] || "application/octet-stream"});
      response.end(data);
    } catch {
      response.writeHead(404).end();
    }
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}/Folio/`;
  let browser;
  try {
    const engine = process.env.FOLIO_BROWSER === "webkit" ? webkit : chromium;
    browser = await engine.launch({executablePath: process.env.FOLIO_CHROME || undefined});
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error" || message.type() === "warning") console.log("Browser:", message.text());
    });
    await page.goto(url);
    const messages = [];
    await page.exposeFunction("recordFolioStatus", text => { messages.push(text); });
    await page.evaluate(() => {
      const toast = document.getElementById("toast");
      new MutationObserver(() => window.recordFolioStatus(toast.textContent))
        .observe(toast, {childList: true});
    });
    const picker = page.waitForEvent("filechooser");
    await page.locator("#openFile").click();
    await (await picker).setFiles(["demo-01.pdf", "demo-02.pdf"].map(name => join(samples, name)));
    try {
      await page.locator(".sheet-face[data-ready=true] img").first().waitFor({timeout: 15000});
    } catch (error) {
      console.log("Page errors:", errors, "Folio status:", messages);
      console.log("Reader:", (await page.locator("body").innerText()).slice(-1800));
      throw error;
    }
    assert.equal(await page.locator("#deckList [data-deck]").count(), 2);
    const id = () => page.locator(".sheet[data-page]").first().getAttribute("data-page");
    assert.equal(await id(), "1");
    await page.locator("#bookmarkPage").click();
    await page.locator("#bookmarkName").fill("Review this slide");
    await page.locator("#bookmarkSave").click();
    await page.locator("#bookmarkDialog").waitFor({state: "hidden"});
    await page.locator("#markRead").click();
    await page.locator("#notesButton").click();
    await page.locator("#addPageNote").click();
    await page.locator("#noteList textarea").fill("A note stored only in this browser");
    await page.locator("#closeNotes").click();
    const word = await page.locator(".sheet-face[data-ready=true] .word").first().textContent();
    await page.locator("#findButton").click();
    await page.locator("#findInput").fill(word);
    await page.waitForFunction(() => /\d+ \/ \d+/.test(document.getElementById("findStatus").textContent));
    await page.locator("#findClose").click();
    await page.locator("#nearbyButton").click();
    const download = page.waitForEvent("download");
    await page.locator("#webBackupCollection").click();
    const archive = await (await download).path();
    const second = await browser.newContext({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true});
    const mobile = await second.newPage();
    mobile.on("pageerror", error => errors.push(error.message));
    await mobile.goto(url);
    await mobile.locator("#nearbyButton").click();
    const restore = mobile.waitForEvent("filechooser");
    await mobile.locator("#webRestore").click();
    await (await restore).setFiles({name: "study.folio", mimeType: "application/octet-stream", buffer: await readFile(archive)});
    await mobile.waitForFunction(() => document.getElementById("webTransferStatus").textContent === "Imported 2 PDFs.");
    await mobile.locator("#webCloseTransfer").click();
    await mobile.locator("#recentList button").first().click();
    await mobile.locator("#resumeDialog").waitFor();
    await mobile.locator("#resumeDialog").evaluate(dialog => dialog.close("continue"));
    await mobile.locator(".sheet-face[data-ready=true] img").first().waitFor();
    const restored = await mobile.evaluate(async () => {
      const [item] = await window.folioWebCall("recent");
      const group = await window.folioWebCall("collection", item.path, item.kind);
      return window.folioWebCall("metadata", group.docs[0].id, group.scope);
    });
    assert.ok(Object.values(restored.bookmarks).includes("Review this slide"));
    assert.ok(restored.notes.some(note => note.body === "A note stored only in this browser"));
    assert.ok(Object.values(restored.pages).some(([, done]) => done));
    await mobile.evaluate(() => navigator.serviceWorker.ready);
    await mobile.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    // Stop the real origin instead of relying on an engine-specific offline emulator.
    // A fresh navigation matches relaunching from the Home Screen and keeps service workers enabled.
    await new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    });
    await mobile.goto(url + "?offline-launch=1");
    await mobile.locator("#recentList button").first().waitFor();
    await mobile.evaluate(async () => {
      const [item] = await window.folioWebCall("recent");
      const group = await window.folioWebCall("collection", item.path, item.kind);
      const first = await window.folioWebCall("metadata", group.docs[0].id, group.scope);
      if (!first.total) throw new Error("The saved PDF could not be opened offline.");
    });
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    server.close();
  }
});
