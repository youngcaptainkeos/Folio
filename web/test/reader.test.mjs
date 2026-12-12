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

async function startReaderServer() {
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
  return {server, url: `http://127.0.0.1:${server.address().port}/Folio/`};
}

const engine = process.env.FOLIO_BROWSER === "webkit" ? webkit : chromium;

test("reopens a closed library connection and saves without reloading", {timeout: 30000}, async () => {
  const {server, url} = await startReaderServer();
  let browser;
  try {
    browser = await engine.launch({executablePath: process.env.FOLIO_CHROME || undefined});
    const page = await browser.newPage();
    await page.addInitScript(() => {
      const open = indexedDB.open.bind(indexedDB);
      indexedDB.open = (...args) => {
        const request = open(...args);
        if (args[0] === "folio-web") request.addEventListener("success", () => { window.testLibrary = request.result; });
        return request;
      };
    });
    await page.goto(url);
    const result = await page.evaluate(async () => {
      const library = window.folioWebLibrary;
      const path = await library.importFiles([new File(["PDF bytes"], "Recovery.pdf")], "file");
      await library.backupWrite(state => { state.settings.reconnectTest = []; });
      window.testLibrary.close();
      await library.backupWrite(state => state.settings.reconnectTest.push("saved once"));
      window.testLibrary.close();
      const pdf = await library.getFile(path.slice(4));
      window.testLibrary.close();
      const {filename, blob} = await window.folioWebTransfer.prepareBackup(path);
      const length = new DataView(await blob.slice(0, 4).arrayBuffer()).getUint32(0);
      return {
        saved: await library.transaction(false, state => state.settings.reconnectTest),
        file: await pdf.text(), filename, backupFile: await blob.slice(4 + length).text()
      };
    });
    assert.deepEqual(result, {saved:["saved once"], file:"PDF bytes", filename:"Recovery.folio", backupFile:"PDF bytes"});
  } finally {
    if (browser) await browser.close();
    server.close();
  }
});

test("tracks a web scroll beneath an overlay and resumes at the saved page", {timeout: 60000}, async () => {
  const {server, url} = await startReaderServer();
  let browser;
  try {
    browser = await engine.launch({executablePath: process.env.FOLIO_CHROME || undefined});
    const context = await browser.newContext({viewport:{width:820, height:620}, hasTouch:true});
    const page = await context.newPage();
    await page.goto(url);
    const picker = page.waitForEvent("filechooser");
    await page.locator("#openFile").click();
    await (await picker).setFiles(join(samples, "demo-01.pdf"));
    const sheet = page.locator('.sheet[data-page="2"]');
    await sheet.waitFor({state:"attached"});
    await page.locator('#pageInput').focus();
    await page.evaluate(() => {
      const scroll = document.getElementById("scroll");
      const area = scroll.getBoundingClientRect();
      const overlay = document.createElement("div");
      Object.assign(overlay.style, {position:"fixed", zIndex:"10000", width:"32px", height:"32px",
        left:(area.left + area.width / 2 - 16) + "px",
        top:(area.top + Math.min(104, area.height * .26) - 16) + "px"});
      overlay.id = "scrollHitCover";
      document.body.append(overlay);
      // Align page 1, then scroll during the programmatic-scroll guard.
      window.jumpTo(current.doc, 1);
      const second = document.querySelector('.sheet[data-page="2"]').getBoundingClientRect();
      scroll.style.paddingBottom = "250px";
      scroll.scrollTop += second.top - area.top - 10;
    });
    await page.waitForFunction(() => document.getElementById("pageInput").value === "2", null, {timeout:8000});
    assert.equal(await sheet.evaluate(element => element.classList.contains("active-page")), true);
    assert.equal(await page.locator("#progressPercent").innerText(), "100%");
    const deck = await sheet.evaluate(element => element.closest(".deck-section").dataset.doc);
    await page.evaluate(() => window.folioBridge.flush());
    await page.close();

    const reopened = await context.newPage();
    await reopened.goto(url);
    await reopened.locator("#recentList button").first().click();
    await reopened.waitForFunction(() => document.getElementById("pageInput").value === "2", null, {timeout:8000});
    assert.equal(await reopened.locator('.sheet.active-page').getAttribute("data-page"), "2");
    await reopened.goto(url + "?deck=pdf%3A" + deck + "&page=1");
    await reopened.waitForFunction(() => document.getElementById("pageInput").value === "1");
    await reopened.locator("#next").click();
    await reopened.waitForFunction(() => document.getElementById("pageInput").value === "2");
    await reopened.reload();
    await reopened.waitForFunction(() => document.getElementById("pageInput").value === "2", null, {timeout:8000});
  } finally {
    if (browser) await browser.close();
    server.close();
  }
});

test("reads local decks, saves study state, and transfers an offline collection", {timeout: 180000}, async () => {
  const {server, url} = await startReaderServer();
  let browser;
  try {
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
      await page.locator(".sheet-face[data-ready=true] img").first().waitFor({timeout: 30000});
    } catch (error) {
      console.log("Page errors:", errors, "Folio status:", messages);
      console.log("Reader:", (await page.locator("body").innerText()).slice(-1800));
      throw error;
    }
    await page.evaluate(async () => {
      const probe = document.createElement("div");
      probe.id = "paperColorProbe";
      probe.className = "dark-paper";
      Object.assign(probe.style, {position:"fixed", top:"0", left:"0", width:"90px", zIndex:"10000"});
      probe.innerHTML = '<div class="sheet-face" style="height:30px"><img alt=""></div>';
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="30">' +
        '<rect width="30" height="30" fill="white"/><rect x="30" width="30" height="30" fill="black"/>' +
        '<rect x="60" width="30" height="30" fill="red"/></svg>';
      const image = probe.querySelector("img");
      image.src = "data:image/svg+xml," + encodeURIComponent(svg);
      document.body.append(probe);
      await image.decode();
    });
    const swatches = async () => {
      const screenshot = await page.locator("#paperColorProbe").screenshot({scale:"css"});
      return page.evaluate(async base64 => {
        const source = new Image();
        source.src = "data:image/png;base64," + base64;
        await source.decode();
        const canvas = document.createElement("canvas");
        canvas.width = source.width;
        canvas.height = source.height;
        const context = canvas.getContext("2d", {willReadFrequently:true});
        context.drawImage(source, 0, 0);
        return [15, 45, 75].map(x => Array.from(context.getImageData(x, 15, 1, 1).data).slice(0, 3));
      }, screenshot.toString("base64"));
    };
    const [paper, text, red] = await swatches();
    assert.ok(paper.every(channel => channel < 35), "dark slides have dark paper");
    assert.ok(text.every(channel => channel > 220), "original black text becomes light");
    assert.ok(red[0] - red[1] > 100 && red[0] - red[2] > 100, "original reds stay red");
    await page.locator("#paperColorProbe").evaluate(probe => probe.classList.remove("dark-paper"));
    assert.deepEqual(await swatches(), [[255, 255, 255], [0, 0, 0], [255, 0, 0]]);
    await page.locator("#paperColorProbe").evaluate(probe => probe.remove());
    assert.equal(await page.locator("#deckList [data-deck]").count(), 2);
    const id = () => page.locator(".sheet[data-page]").first().getAttribute("data-page");
    assert.equal(await id(), "1");
    await page.locator("#bookmarkPage").click();
    await page.locator("#bookmarkName").fill("Review this slide");
    await page.locator("#bookmarkSave").click();
    await page.locator("#bookmarkDialog").waitFor({state: "hidden"});
    assert.equal(await page.locator("#markRead").count(), 0);
    const firstReadToggle = page.locator('.sheet[data-page="1"] .caption-read-toggle').first();
    await firstReadToggle.click();
    assert.equal(await firstReadToggle.getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator('.sheet[data-page="1"] .caption-status').first().textContent(), "Read");
    await page.locator("#notesButton").click();
    await page.locator("#addPageNote").click();
    const note = page.locator("#noteList textarea");
    const saveNote = page.locator("#noteList .save-note");
    const noteText = "A note stored only in this browser";
    assert.equal(await saveNote.isDisabled(), true);
    await note.fill(noteText);
    assert.equal(await saveNote.isEnabled(), true);
    await page.waitForFunction(async text => {
      const [item] = await window.folioWebCall("recent");
      const group = await window.folioWebCall("collection", item.path, item.kind);
      const {notes} = await window.folioWebCall("metadata", group.docs[0].id, group.scope);
      return notes.some(note => note.body === text);
    }, noteText);
    await note.press("End");
    await note.press("Shift+Enter");
    assert.equal(await note.inputValue(), noteText + "\n");
    await note.press("Enter");
    assert.equal(await note.evaluate(field => field === document.activeElement), false);
    await saveNote.filter({hasText: /^Saved$/}).waitFor();
    assert.equal(await saveNote.isDisabled(), true);
    assert.equal(await note.inputValue(), noteText + "\n");
    await note.fill(noteText);
    await saveNote.click();
    await saveNote.filter({hasText: /^Saved$/}).waitFor();
    assert.equal(await note.evaluate(field => field === document.activeElement), false);
    const notesPanel = page.locator("#notes");
    const notesOnLeft = () => notesPanel.evaluate(panel => panel.classList.contains("left"));
    assert.equal(await notesOnLeft(), false);
    const words = page.locator(".sheet-face[data-ready=true]").first().locator(".word");
    const rightmostWord = await words.evaluateAll(elements => {
      const rightEdges = elements.map(element => element.getBoundingClientRect().right);
      return rightEdges.indexOf(Math.max(...rightEdges));
    });
    await words.nth(rightmostWord).dblclick();
    await page.locator("#annotate").click();
    assert.equal(await notesOnLeft(), false);
    await page.locator("#moveNotes").click();
    assert.equal(await notesOnLeft(), true);
    await page.locator("#addPageNote").click();
    assert.equal(await notesOnLeft(), true);
    await page.locator("#closeNotes").click();
    await page.locator("#notesButton").click();
    assert.equal(await notesOnLeft(), true);
    await page.locator("#closeNotes").click();
    assert.equal(await notesPanel.isVisible(), false);
    await page.keyboard.press("m");
    assert.equal(await notesPanel.isVisible(), true);
    await page.keyboard.press("m");
    assert.equal(await notesPanel.isVisible(), false);
    await page.locator("#drawToggle").click();
    const face = page.locator(".sheet-face[data-ready=true]").first();
    const drawGesture = async (x, y, end = x, beforeRelease) => {
      const bounds = await face.boundingBox();
      const center = bounds.y + bounds.height * y;
      await page.mouse.move(bounds.x + bounds.width * x, center);
      await page.mouse.down();
      await page.mouse.move(bounds.x + bounds.width * end, center, {steps:10});
      if (beforeRelease) await beforeRelease();
      await page.mouse.up();
    };
    const penStrokes = face.locator(".pen-stroke");
    const inkSlide = await face.evaluate(element => {
      const doc = element.closest(".deck-section").dataset.doc;
      const page = element.closest(".sheet").dataset.page;
      return `.deck-section[data-doc="${CSS.escape(doc)}"] .sheet[data-page="${page}"]`;
    });
    assert.equal(await page.locator("#drawTools").evaluate(tools => Boolean(tools.closest(".toolbar"))), true);
    assert.equal(await page.locator("#drawToggle").getAttribute("aria-label"), "Close Draw");
    assert.equal(await page.locator("#closeDraw").isVisible(), false);
    await page.locator("#drawSettingsToggle").click();
    await page.locator("#handsDrawing").uncheck();
    await page.locator("#closeDrawSettings").click();
    await drawGesture(.25, .4, .75);
    assert.equal(await penStrokes.count(), 0);
    await page.locator("#drawSettingsToggle").click();
    await page.locator("#handsDrawing").check();
    await page.locator("#closeDrawSettings").click();
    const lime = page.locator("#drawTools [data-ink=lime]");
    const darkInk = await lime.evaluate(swatch => getComputedStyle(swatch).backgroundColor);
    await page.locator("#theme").click();
    await page.waitForFunction(() => document.documentElement.dataset.theme === "light");
    assert.notEqual(await lime.evaluate(swatch => getComputedStyle(swatch).backgroundColor), darkInk);
    await page.locator("#theme").click();
    await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");
    await lime.click();
    await page.locator("#drawSize").press("ArrowRight");
    const exactSize = page.getByRole("spinbutton", {name:"Exact brush size"});
    assert.equal(await exactSize.inputValue(), "5");
    const sizeTrack = await page.locator("#drawSize").boundingBox();
    await page.mouse.move(sizeTrack.x + sizeTrack.width / 3, sizeTrack.y + sizeTrack.height / 2);
    await page.mouse.down();
    assert.equal(await page.locator("#brushSlider.is-dragging").count(), 1);
    await page.waitForFunction(minWidth => document.getElementById("brushSlider").getBoundingClientRect().width >= minWidth,
      sizeTrack.width + 60);
    const expandedTrack = await page.locator("#brushSlider").boundingBox();
    assert.ok(expandedTrack.width > sizeTrack.width + 40, "slider enlarges when held");
    assert.ok(expandedTrack.height > sizeTrack.height, "slider pops out taller when held");
    assert.equal(await page.locator("#brushPopHud").isVisible(), true);
    await page.mouse.move(sizeTrack.x + sizeTrack.width / 2, sizeTrack.y + sizeTrack.height / 2, {steps:6});
    await page.mouse.up();
    assert.equal(await page.locator("#brushSlider.is-dragging").count(), 0);
    await page.waitForFunction(() => !document.getElementById("brushSlider").classList.contains("is-floating"));
    const restoredTrack = await page.locator("#brushSlider").boundingBox();
    assert.ok(Math.abs(restoredTrack.width - sizeTrack.width) <= 2, "slider returns to inline width");
    assert.ok(Math.abs(restoredTrack.height - sizeTrack.height) <= 2, "slider returns to inline height");
    assert.equal(await exactSize.inputValue(), await page.locator("#drawSize").inputValue());
    await exactSize.fill("90");
    await exactSize.press("Enter");
    assert.equal(await page.locator("#drawSize").inputValue(), "64");
    await exactSize.fill("11");
    await exactSize.press("Enter");
    assert.equal(await page.locator("#drawSize").inputValue(), "11");
    let livePath;
    await drawGesture(.25, .4, .75, async () => {
      livePath = await penStrokes.first().getAttribute("d");
      assert.match(livePath, /Q/);
    });
    assert.equal(await penStrokes.count(), 1);
    assert.equal(await penStrokes.first().getAttribute("d"), livePath);
    assert.equal(await penStrokes.first().evaluate(stroke => stroke.parentElement.children.length), 1);
    assert.equal(await face.locator("svg.draw-layer").getAttribute("shape-rendering"), "geometricPrecision");
    assert.equal(await penStrokes.first().evaluate(stroke => parseFloat(getComputedStyle(stroke).strokeWidth)), 11);
    const originalPath = await penStrokes.first().getAttribute("d");
    await page.getByRole("button", {name:"Eraser", exact:true}).click();
    await exactSize.fill("2");
    await exactSize.press("Enter");
    const cuts = face.locator("mask path");
    const originalInk = await penStrokes.first().elementHandle();
    await drawGesture(.5, .4, .5, async () => {
      assert.equal(await cuts.count(), 1, "the eraser previews one mask before release");
      assert.equal(await originalInk.evaluate(path => path.isConnected), true, "preview keeps the original SVG on screen");
      assert.match(await face.locator(".draw-content").getAttribute("mask"), /^url/);
      assert.equal(await penStrokes.count(), 1);
      assert.equal(await penStrokes.first().getAttribute("d"), originalPath);
    });
    assert.equal(await cuts.count(), 1);
    assert.equal(await cuts.first().getAttribute("stroke-width"), "2");
    assert.equal(await penStrokes.first().getAttribute("d"), originalPath);

    // A small eraser touching the side of the pen must cut ink without hitting its centerline.
    const edge = await face.evaluate(element => .4 + 4 / Number(
      element.querySelector("svg.draw-layer").getAttribute("viewBox").split(" ")[3]));
    await drawGesture(.6, edge);
    assert.equal(await cuts.count(), 2);
    assert.equal(await penStrokes.count(), 1);
    assert.equal(await penStrokes.first().getAttribute("d"), originalPath);

    await page.getByRole("button", {name:"Pen", exact:true}).click();
    await drawGesture(.25, .46, .5);
    assert.equal(await penStrokes.count(), 2);
    const stylus = await face.evaluate(target => {
      const box = target.getBoundingClientRect();
      const send = (type, fx, fy, {coalesced, buttons = 1, pointerType = "pen"} = {}) => {
        const event = new PointerEvent(type, {
          pointerId: pointerType === "pen" ? 42 : 43, pointerType, isPrimary: true,
          button: 0, buttons, bubbles: true, cancelable: true,
          clientX: box.left + box.width * fx, clientY: box.top + box.height * fy
        });
        if (coalesced) Object.defineProperty(event, "getCoalescedEvents", {
          value: () => coalesced.map(x => ({clientX: box.left + box.width * x, clientY: event.clientY}))
        });
        target.dispatchEvent(event);
      };
      send("pointerdown", .9, .49, {pointerType:"touch"});
      const touchPreview = target.querySelectorAll(".pen-stroke")[2];
      send("pointerdown", .25, .49);
      const previousInk = target.querySelector(".pen-stroke");
      const preview = target.querySelectorAll(".pen-stroke")[2];
      send("pointermove", .27, .49, {coalesced:[.29, .35]});
      const coalescedPath = preview.getAttribute("d");
      send("pointermove", .4, .49);
      const livePath = preview.getAttribute("d");
      send("pointermove", .9, .49, {buttons:0});
      const afterHover = preview.getAttribute("d");
      for (let index = 1; index <= 125; index++) {
        send("pointermove", .4 + index / 1000, .49);
      }
      send("pointermove", .51, .49); // A deliberate turn during contact must survive.
      const liveChunks = Array.from(preview.parentNode.children, path => path.getAttribute("d"));
      send("pointerup", .1, .49, {buttons:0});
      return {coalescedPath, livePath, afterHover, liveChunks, savedPath: preview.getAttribute("d"),
        discardedTouch: touchPreview?.isConnected === false, keptPreview: preview.isConnected,
        keptPreviousInk: previousInk.isConnected};
    });
    assert.deepEqual([...stylus.coalescedPath.matchAll(/[ML]([\d.]+)/g)].map(match => Number(match[1])), [250, 290, 350]);
    assert.match(stylus.livePath, /L400\.0000 /);
    assert.doesNotMatch(stylus.livePath, /Q/);
    assert.equal(stylus.afterHover, stylus.livePath, "hover movement does not extend the stroke");
    assert.equal(stylus.liveChunks.length, 3);
    assert.ok(stylus.liveChunks.every(chunk => chunk.split("L").length <= 65));
    assert.match(stylus.savedPath, /L525\.0000 [\d.]+L510\.0000 [\d.]+$/);
    assert.doesNotMatch(stylus.savedPath, /L100\.0000 /);
    assert.equal(stylus.discardedTouch, true, "pen contact supersedes the temporary touch stroke");
    assert.equal(stylus.keptPreview, true, "the visible pen stroke becomes the saved stroke");
    assert.equal(stylus.keptPreviousInk, true, "saving a stroke keeps previous ink on screen");
    assert.equal(await penStrokes.count(), 3);
    await page.getByRole("button", {name:"Eraser", exact:true}).click();
    await page.locator("#drawSettingsToggle").click();
    await page.locator("#eraserMode").selectOption("object");
    await page.locator("#closeDrawSettings").click();
    await drawGesture(.3, .46);
    await drawGesture(.3, .49);
    assert.equal(await penStrokes.count(), 1);
    assert.equal(await penStrokes.first().getAttribute("d"), originalPath);

    await page.getByRole("button", {name:"Highlighter", exact:true}).click();
    await drawGesture(.3, .52, .6);
    assert.equal(await face.locator(".highlighter-stroke").count(), 1);
    await page.getByRole("button", {name:"Highlight text", exact:true}).click();
    await page.locator("#settingsButton").click();
    assert.equal(await page.locator("#settingsEraserMode").inputValue(), "object");
    await page.locator("#highlightsInNotes").check();
    await page.locator("#settingsDone").click();
    await page.locator("#drawSettingsToggle").click();
    assert.equal(await page.locator("#drawHighlightsInNotes").isChecked(), true);
    await page.locator("#drawHighlightsInNotes").uncheck();
    await page.locator("#closeDrawSettings").click();
    await page.locator("#settingsButton").click();
    assert.equal(await page.locator("#highlightsInNotes").isChecked(), false);
    await page.locator("#highlightsInNotes").check();
    await page.locator("#settingsDone").click();
    await face.locator(".word").first().click();
    const textHighlight = face.locator(".mark[data-ink]");
    assert.equal(await textHighlight.count(), 1);
    await page.locator("#settingsButton").click();
    await page.locator("#highlightsInNotes").uncheck();
    await page.locator("#settingsDone").click();
    await face.locator(".word").nth(2).click();
    assert.equal(await textHighlight.count(), 2);
    await page.locator("#drawToggle").click();
    await face.locator(".word").nth(1).click({button:"right"});
    await page.locator("#highlight").click();
    await page.locator("#notesButton").click();
    assert.equal(await page.locator("#noteList .add-body").count(), 1);
    await page.locator("#settingsButton").click();
    await page.locator("#highlightsInNotes").check();
    await page.locator("#settingsDone").click();
    assert.equal(await page.locator("#noteList .add-body").count(), 1);
    await page.locator("#drawToggle").click();
    await page.getByRole("button", {name:"Eraser", exact:true}).click();
    const eraseText = (index = 0) => face.locator(".word").nth(index).click();
    await page.locator("#drawSettingsToggle").click();
    assert.equal(await page.locator("#eraseTextHighlights").isChecked(), true);
    await page.locator("#eraseTextHighlights").uncheck();
    await page.locator("#closeDrawSettings").click();
    await page.locator("#settingsButton").click();
    assert.equal(await page.locator("#settingsEraseTextHighlights").isChecked(), false);
    await page.locator("#settingsDone").click();
    await eraseText();
    assert.equal(await textHighlight.count(), 2);
    await page.locator("#settingsButton").click();
    await page.locator("#settingsEraseTextHighlights").check();
    await page.locator("#settingsEraserMode").selectOption("normal");
    await page.locator("#settingsDone").click();
    await page.locator("#drawSettingsToggle").click();
    assert.equal(await page.locator("#eraseTextHighlights").isChecked(), true);
    assert.equal(await page.locator("#eraserMode").inputValue(), "normal");
    await page.locator("#closeDrawSettings").click();
    await eraseText();
    assert.equal(await textHighlight.count(), 2);
    assert.match(await textHighlight.first().evaluate(mark => getComputedStyle(mark).maskImage), /data:image\/svg/);
    await page.locator("#drawSettingsToggle").click();
    await page.locator("#eraserMode").selectOption("object");
    await page.locator("#closeDrawSettings").click();
    await eraseText(2);
    assert.equal(await textHighlight.count(), 1);
    assert.match(await textHighlight.first().evaluate(mark => getComputedStyle(mark).maskImage), /data:image\/svg/);
    await page.locator("#drawToggle").click();
    await page.locator("#closeNotes").click();
    const highlightWords = face.locator(".word");
    const wordCenter = async index => {
      const box = await highlightWords.nth(index).boundingBox();
      return {x:box.x + box.width / 2, y:box.y + box.height / 2};
    };
    const selectWords = async (first, last) => {
      const word = highlightWords.nth(first);
      await word.scrollIntoViewIfNeeded();
      await word.evaluate((element, end) => {
        const state = window.wordSelection(element);
        state.end = end;
        const bounds = element.getBoundingClientRect();
        window.showWordSelection(state, {
          clientX:bounds.left + bounds.width / 2, clientY:bounds.top + bounds.height / 2
        });
      }, last);
    };
    await selectWords(0, 1);
    await page.locator("#highlight").click();
    const markId = await face.locator(".mark.selected").first().getAttribute("data-mark");
    await selectWords(1, 2);
    const over = await wordCenter(1);
    await page.mouse.click(over.x, over.y, {button:"right"});
    await page.locator("#unhighlight").click();
    const partial = await face.locator('.mark[data-mark="' + markId + '"]').boundingBox();
    assert.ok(partial && partial.x + partial.width < over.x, "part of a highlight outside the selection survives");

    await highlightWords.nth(3).click({button:"right"});
    await page.locator("#annotate").click();
    const attached = page.locator("#noteList .note-card.selected");
    const attachedId = await attached.getAttribute("data-note");
    await attached.locator("textarea").fill("Keep this note");
    const attachmentMark = face.locator('.mark[data-mark="' + attachedId + '"]');
    await page.locator("#drawToggle").click();
    await highlightWords.nth(3).click();
    const confirm = page.locator("#confirmLinkedHighlight");
    await confirm.getByRole("button", {name:"Cancel", exact:true}).click();
    assert.equal(await attachmentMark.count(), 1);
    await highlightWords.nth(3).click();
    await confirm.getByRole("button", {name:"Remove highlight", exact:true}).click();
    await attachmentMark.waitFor({state:"hidden"});
    assert.equal(await attached.locator("textarea").inputValue(), "Keep this note");
    await page.locator("#drawToggle").click();
    await page.locator("#closeNotes").click();
    const word = await page.locator(".sheet-face[data-ready=true] .word").first().textContent();
    await page.locator("#findButton").click();
    await page.locator("#findInput").fill(word);
    await page.waitForFunction(() => /\d+ \/ \d+/.test(document.getElementById("findStatus").textContent));
    await page.locator("#findClose").click();
    const zoomValue = () => Number(document.getElementById("pages").style.getPropertyValue("--reading-zoom"));
    const initialZoom = await page.evaluate(zoomValue);
    const savedPen = penStrokes.first();
    const pathBeforeZoom = await savedPen.getAttribute("d");
    const scaleBeforeZoom = await savedPen.evaluate(path => path.getScreenCTM().a);
    const consumed = await page.locator("#appHeader").evaluate(header => !header.dispatchEvent(
      new WheelEvent("wheel", {ctrlKey: true, deltaY: -30, bubbles: true, cancelable: true})));
    assert.ok(consumed);
    await page.waitForFunction(({initialZoom}) =>
      Number(document.getElementById("pages").style.getPropertyValue("--reading-zoom")) > initialZoom, {initialZoom});
    assert.equal(await savedPen.getAttribute("d"), pathBeforeZoom);
    assert.ok(await savedPen.evaluate(path => path.getScreenCTM().a) > scaleBeforeZoom,
      "zoom scales the vector path with its slide");
    await page.keyboard.press("Control+-");
    await page.keyboard.press("Control+0");
    assert.equal(await page.evaluate(zoomValue), 1);
    await page.locator("#hideUiButton").click();
    assert.equal(await page.locator("#controlsHint").isVisible(), true);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#focusExit").isVisible(), false);
    const needsBackup = page.locator(".web-backup-label");
    await needsBackup.waitFor();
    const triggersWarning = () => !window.dispatchEvent(new Event("beforeunload", {cancelable: true}));
    assert.equal(await page.evaluate(triggersWarning), true);
    await page.locator("#nearbyButton").click();
    const importButtonStyle = await page.locator("#webRestore").evaluate(button => {
      const style = getComputedStyle(button);
      return {bg: style.backgroundColor, border: style.borderTopWidth};
    });
    assert.notEqual(importButtonStyle.bg, "rgba(0, 0, 0, 0)");
    assert.notEqual(importButtonStyle.border, "0px");
    const download = page.waitForEvent("download");
    await page.locator("#webBackupCollection").click();
    const archive = await (await download).path();
    const handoff = await browser.newContext();
    try {
      const incoming = await handoff.newPage();
      const saved = await readFile(archive);
      const size = saved.readUInt32BE(0);
      const manifest = JSON.parse(saved.subarray(4, size + 4).toString("utf8"));
      const collection = Object.values(manifest.state.collections).find(item => !item.deckTab);
      const otherPath = "group:" + "a".repeat(64);
      manifest.state.collections[otherPath] = {...collection, path: otherPath,
        title: "Unit 2", originalTitle: "Unit 2", entries: collection.entries.slice(-1),
        resume: collection.entries.at(-1).id};
      manifest.openCollections = true;
      const metadata = Buffer.from(JSON.stringify(manifest));
      const header = Buffer.alloc(4);
      header.writeUInt32BE(metadata.length);
      const payload = Buffer.concat([header, metadata, saved.subarray(size + 4)]).toString("base64");
      const extensionId = "a".repeat(32);
      const token = "0".repeat(32);
      await incoming.addInitScript(({payload, extensionId, token}) => {
        const bytes = atob(payload);
        const chunkSize = 512 * 1024;
        window.chrome ??= {};
        window.chrome.runtime = {
          sendMessage(id, message, callback) {
            if (id !== extensionId || message.token !== token || message.type !== "pesumate:folio") {
              return callback({ok: false});
            }
            if (message.action === "info") return callback({ok: true, size: bytes.length, chunkSize});
            if (message.action === "read") {
              const {offset} = message;
              return callback({ok: true, offset, data: btoa(bytes.slice(offset, offset + chunkSize))});
            }
            window.handoffResult = message.action;
            callback({ok: true});
          },
        };
      }, {payload, extensionId, token});
      await incoming.goto(url + "#pesumate=" + extensionId + "&transfer=" + token);
      await incoming.locator(".sheet-face[data-ready=true] img").first().waitFor();
      await incoming.waitForFunction(() => window.handoffResult === "done");
      const tabs = incoming.locator("#collectionTabs .collection-switch");
      await incoming.waitForFunction(() =>
        document.querySelectorAll("#collectionTabs .collection-switch").length === 2 &&
        document.querySelectorAll("#deckList [data-deck]").length === 2 &&
        document.querySelector("#collectionTabs .collection-tab.active") ===
          document.querySelector("#collectionTabs .collection-tab"));
      assert.equal(await incoming.locator("#deckList [data-deck]").count(), 2);
      await tabs.last().click();
      await incoming.waitForFunction(() => document.querySelectorAll("#deckList [data-deck]").length === 1);
      assert.equal(incoming.url(), url);
    } finally {
      await handoff.close();
    }
    await needsBackup.waitFor({state: "hidden"});
    assert.equal(await page.evaluate(triggersWarning), false);
    await page.evaluate(async () => {
      await window.folioBridge.flush();
      sessionStorage.setItem("folio-restore-after-update", "1");
    });
    await page.reload();
    await page.locator("#reader").waitFor();
    const restoredPage = page.locator(inkSlide);
    await restoredPage.scrollIntoViewIfNeeded();
    await page.waitForFunction(slide => {
      const face = document.querySelector(slide + " .sheet-face[data-ready=true]");
      return face?.querySelectorAll(".pen-stroke").length === 1 &&
        face.querySelectorAll("mask path").length === 2 &&
        face.querySelectorAll(".highlighter-stroke").length === 1;
    }, inkSlide);
    await page.locator("#settingsButton").click();
    const downloadsLink = page.locator("#webDownloads");
    assert.equal(await downloadsLink.isVisible(), true);
    assert.equal(await downloadsLink.textContent(), "Download for other platforms");
    assert.equal(await downloadsLink.getAttribute("href"), "https://github.com/youngcaptainkeos/Folio/releases");
    await page.locator("#settingsDone").click();
    await page.locator("#notesButton").click();
    await page.locator("#openNotesTab").click();
    await page.locator("#addCollectionTab").click();
    const anotherDeck = page.waitForEvent("filechooser");
    await page.locator("#openFile").click();
    await (await anotherDeck).setFiles(join(samples, "demo-03.pdf"));
    await page.locator(".sheet-face[data-ready=true] img").first().waitFor();

    await page.locator("#webDesktop").click();
    const desktopLink = page.locator("#webLaunchDesktop");
    await desktopLink.waitFor();
    assert.equal(await desktopLink.getAttribute("href"), "folio-reader://open");
    await desktopLink.evaluate(link => link.addEventListener("click", event => event.preventDefault()));
    let receivedDownload = false;
    const trackDownload = () => { receivedDownload = true; };
    page.on("download", trackDownload);
    await desktopLink.click();
    await page.locator("#webDesktopHelp").waitFor();
    assert.equal(await page.locator("#webDesktopTitle").innerText(), "Folio didn’t open?");
    assert.equal(receivedDownload, false, "launching Folio should not download a backup");
    assert.equal(await page.locator("#webUpdateDesktop").getAttribute("href"),
      "https://github.com/youngcaptainkeos/Folio/releases");
    const desktopFile = page.waitForEvent("download");
    await page.getByRole("button", {name:"Download .folio", exact:true}).click();
    const desktopDownload = await desktopFile;
    page.off("download", trackDownload);
    const launch = new URL(await page.locator("#webOpenDownloaded").getAttribute("href"));
    assert.equal(launch.protocol, "folio-reader:");
    assert.equal(launch.hostname, "open");
    const [, token, size] = launch.pathname.split("/");
    assert.match(token, /^[0-9a-f]{32}$/);
    assert.equal(desktopDownload.suggestedFilename(), "Folio-" + token + ".folio");
    const desktopBytes = await readFile(await desktopDownload.path());
    assert.equal(desktopBytes.length, Number(size));
    const metadataSize = desktopBytes.readUInt32BE(0);
    const handoffManifest = JSON.parse(desktopBytes.subarray(4, 4 + metadataSize));
    assert.equal(handoffManifest.files.length, 3);
    assert.deepEqual(Object.values(handoffManifest.state.collections).map(item => item.entries.length), [2, 1]);
    const [firstCollection, secondCollection] = Object.keys(handoffManifest.state.collections);
    assert.deepEqual(handoffManifest.desktopSession, {active:2, tabs:[
      {collection:firstCollection, notes:false}, {collection:firstCollection, notes:true},
      {collection:secondCollection, notes:false}
    ]});
    await page.locator("#webCloseDesktop").click();
    const ipad = await browser.newPage({
      viewport: {width: 1180, height: 820},
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15"
    });
    await ipad.addInitScript(() => Object.defineProperty(navigator, "maxTouchPoints", {value: 5}));
    await ipad.goto(url);
    assert.equal(await ipad.locator("#webDesktop").isVisible(), false, "desktop-mode iPad");
    await ipad.close();

    const second = await browser.newContext({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true});
    const mobile = await second.newPage();
    mobile.on("pageerror", error => errors.push(error.message));
    await mobile.goto(url);
    assert.equal(await mobile.locator("#webDesktop").isVisible(), false);
    assert.equal(await mobile.locator("#startDemo").innerText(), "Demo");
    const restore = mobile.waitForEvent("filechooser");
    await mobile.locator("#openBackup").click();
    await (await restore).setFiles({name: "study.folio", mimeType: "application/octet-stream", buffer: await readFile(archive)});
    await mobile.locator(".sheet-face[data-ready=true] img").first().waitFor();
    assert.equal(await mobile.locator("#sidebar").isVisible(), false);
    await mobile.locator("#webDeckButton").click();
    assert.equal(await mobile.locator("#sidebar").isVisible(), true);
    await mobile.locator("#webDeckClose").click();
    assert.equal(await mobile.locator("#sidebar").isVisible(), false);
    assert.equal(await mobile.locator("#webReaderTools").isVisible(), false);
    await mobile.locator("#webReaderMore").click();
    assert.equal(await mobile.locator("#webReaderTools").isVisible(), true);
    assert.equal(await mobile.locator("#bookmarkPage").isVisible(), true);
    await mobile.locator("#drawToggle").click();
    assert.equal(await mobile.locator("#webReaderTools").isVisible(), false);
    assert.equal(await mobile.locator("#drawTools").isVisible(), true);
    assert.equal(await mobile.getByRole("spinbutton", {name:"Exact brush size"}).isVisible(), true);
    await mobile.locator("#drawSettingsToggle").click();
    assert.equal(await mobile.locator("#handsDrawing").isVisible(), true);
    await mobile.locator("#closeDrawSettings").click();
    await mobile.locator("#closeDraw").click();
    await mobile.locator("#webReaderMore").click();
    await mobile.locator("#webMobileReadingView").click();
    assert.equal(await mobile.locator("#controlsHint").isVisible(), false);
    assert.equal(await mobile.locator("#focusExit").getAttribute("title"), "Exit slide-only view");
    await mobile.locator("#focusExit").click();
    assert.equal(await mobile.locator("#focusExit").isVisible(), false);
    await mobile.setViewportSize({width:320, height:740});
    const fits = await mobile.locator("#reader .toolbar").evaluate(toolbar => {
      const width = document.documentElement.clientWidth;
      return ["#webDeckButton", "#webReaderMore", "#pageInput"].every(selector => {
        const {left, right} = toolbar.querySelector(selector).getBoundingClientRect();
        return left >= 0 && right <= width && right > left;
      });
    });
    assert.ok(fits, "reader controls fit a 320 px phone");
    await mobile.setViewportSize({width:820, height:1050});
    assert.equal(await mobile.locator("#webDesktop").isVisible(), false);
    await mobile.locator("#webDeckButton").waitFor({state:"hidden"});
    assert.equal(await mobile.locator("#webReaderTools").isVisible(), true);
    await mobile.locator("#fullscreenButton").click();
    assert.equal(await mobile.evaluate(() => Boolean(document.fullscreenElement)), false);
    assert.equal(await mobile.locator("#controlsHint").isVisible(), false);
    await mobile.locator("#focusExit").click();
    await mobile.setViewportSize({width:390, height:844});
    await mobile.locator("#webDeckButton").waitFor({state:"visible"});
    const restored = await mobile.evaluate(async () => {
      const [item] = await window.folioWebCall("recent");
      const group = await window.folioWebCall("collection", item.path, item.kind);
      return window.folioWebCall("metadata", group.docs[0].id, group.scope);
    });
    assert.ok(Object.values(restored.bookmarks).includes("Review this slide"));
    assert.ok(restored.notes.some(note => note.body === "A note stored only in this browser"));
    assert.ok(restored.notes.some(note => note.stroke?.tool === "pen" && note.stroke.cuts?.length === 2));
    assert.ok(restored.notes.some(note => note.stroke?.tool === "highlighter"));
    assert.ok(restored.notes.some(note => note.showInNotes && note.highlightCuts?.length === 1));
    assert.equal(await mobile.locator(".pen-stroke").count(), 1);
    assert.equal(await mobile.locator(".draw-layer mask path").count(), 2);
    assert.ok(Object.values(restored.pages).some(([, done]) => done));
    const bookmark = mobile.locator(".page-bookmark").first();
    await bookmark.waitFor();
    const leftOfPage = await bookmark.evaluate(card => {
      const page = card.parentElement.firstElementChild.getBoundingClientRect();
      const margin = card.getBoundingClientRect();
      return margin.left >= 0 && margin.right <= page.left;
    });
    assert.ok(leftOfPage, "the bookmark stays visible in the left margin on mobile");
    const mobileZoom = await mobile.evaluate(zoomValue);
    const prevented = await mobile.locator("#scroll").evaluate(scroller => {
      const rect = scroller.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      function send(type, span) {
        const event = new Event(type, {bubbles: true, cancelable: true});
        Object.defineProperty(event, "touches", {value: [{clientX: x - span, clientY: y},
          {clientX: x + span, clientY: y}]});
        return !scroller.dispatchEvent(event);
      }
      send("touchstart", 30);
      const move = send("touchmove", 45);
      scroller.dispatchEvent(new Event("touchend", {bubbles: true}));
      return move;
    });
    assert.ok(prevented);
    await mobile.waitForFunction(({mobileZoom}) =>
      Number(document.getElementById("pages").style.getPropertyValue("--reading-zoom")) > mobileZoom, {mobileZoom});
    await mobile.evaluate(async () => {
      await window.folioBridge.flush();
      sessionStorage.setItem("folio-restore-after-update", "1");
    });
    await mobile.reload();
    await mobile.locator("#reader").waitFor();
    await mobile.locator(".sheet-face[data-ready=true] img").first().waitFor();
    assert.equal(await mobile.locator("#sessionRestore").isVisible(), false);
    assert.equal(await mobile.evaluate(() => sessionStorage.getItem("folio-restore-after-update")), null);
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
