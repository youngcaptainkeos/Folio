import {cp, mkdir, readFile, readdir, writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import path from "node:path";

const analyticsToken = process.env.FOLIO_WEB_ANALYTICS_TOKEN?.trim();
if (analyticsToken && !/^[a-f0-9]{32}$/i.test(analyticsToken)) {
  throw new Error("FOLIO_WEB_ANALYTICS_TOKEN must be the 32-character token from the Cloudflare Web Analytics snippet.");
}
const root = path.dirname(fileURLToPath(import.meta.url));
const output = path.resolve(root, process.argv[2] || "../dist/web");
const pdf = path.join(root, "node_modules/pdfjs-dist");
const shared = path.join(root, "../ui");
await mkdir(path.join(output, "pdfjs"), {recursive: true});
const local = ["pdf.mjs", "library.js", "transfer.js", "shell.js", "web.css", "manifest.webmanifest"];
const common = ["app.js", "style.css", "themes.js", "icon.svg", "upi-qr.png", "OpenDyslexic-Regular.woff",
  "OpenDyslexic-LICENSE.txt", "demo-01.pdf", "demo-02.pdf", "demo-03.pdf"];
await Promise.all([
  ...local.map(file => cp(path.join(root, file), path.join(output, file))),
  ...common.map(file => cp(path.join(shared, file), path.join(output, file))),
  ...["cmaps", "iccs", "standard_fonts", "wasm", "LICENSE"].map(file =>
    cp(path.join(pdf, file), path.join(output, "pdfjs", file), {recursive: true})),
  ...["pdf", "pdf.worker"].map(name =>
    cp(path.join(pdf, "legacy/build", name + ".min.mjs"), path.join(output, "pdfjs", name + ".mjs")))
]);

let html = await readFile(path.join(shared, "index.html"), "utf8");
function replace(before, after) {
  if (!html.includes(before)) throw new Error("Shared Folio markup changed: " + before);
  html = html.replace(before, after);
}
replace("img-src 'self' file: data: https://i.scdn.co/image/;",
  "img-src 'self' data: blob:; worker-src 'self'; media-src 'self' blob:; manifest-src 'self';");
replace("script-src 'self' file:;", "script-src 'self' 'wasm-unsafe-eval';");
replace('<script src="app.js" defer></script>', `<link rel="stylesheet" href="web.css">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="icon-192.png">
<script src="library.js" defer></script>
<script src="transfer.js" defer></script>
<script src="shell.js" defer></script>
<script src="app.js" defer></script>`);
replace('<div class="brand"><img src="icon.svg" alt=""><span>folio<span>.</span></span></div>',
  '<button id="webHome" class="brand" type="button" aria-label="Folio Home"><img src="icon.svg" alt=""><span>folio<span>.</span></span></button>');
replace('<div class="top-actions">', `<div class="top-actions">
    <a id="webDesktop" hidden class="button small" href="https://github.com/youngcaptainkeos/Folio/releases" aria-label="Open in desktop" title="Open in desktop" aria-haspopup="dialog" aria-controls="webDesktopDialog"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/></svg><span>Open in desktop</span></a>
    <button id="webUpdate" class="button small" type="button" hidden>Update Folio</button>`);
replace(">Open a document</button>", ">Open PDFs</button>");
replace('<aside id="sidebar" class="sidebar" aria-label="Deck index">', `<button id="webDeckBackdrop" type="button" aria-label="Close Decks" tabindex="-1" hidden></button>
    <aside id="sidebar" class="sidebar" aria-label="Deck index">
      <button id="webDeckClose" class="button small" type="button" hidden>Close Decks</button>`);
replace('<button class="icon" id="previous"', `<button id="webDeckButton" class="button small" type="button" aria-controls="sidebar" aria-expanded="false" hidden>Decks</button>
          <button class="icon" id="previous"`);
replace('<div class="tool-group tools-right">', `<div id="webReaderTools" class="tool-group tools-right">`);
replace('<button id="newWindow" class="icon" type="button" aria-label="Open deck in a new window" title="Open deck in a new window"></button>',
  '<button id="newWindow" class="icon" type="button" aria-label="Open deck in a new window" title="Open deck in a new window"></button><button id="webReaderMore" class="button small" type="button" aria-controls="webReaderTools" aria-expanded="false" hidden>More</button>');
replace('<button class="icon" id="notesButton"', `<button id="webMobileRewind" class="button small" type="button" hidden>Rewind</button>
          <button id="webMobileReadingView" class="button small" type="button" hidden>Reading view</button>
          <button id="webMobileNewTab" class="button small" type="button" hidden>Open deck in new tab</button>
          <button class="icon" id="notesButton"`);

replace('<div id="bookmarkList" class="deck-list" hidden></div>',
  '<div id="bookmarkList" class="deck-list" hidden></div><button id="webAddDecks" class="button small" type="button">Add PDFs to collection</button>');
replace('<button id="checkUpdates" class="button small" type="button" aria-haspopup="dialog" aria-controls="updateDialog">Check for updates</button>',
  '<button id="checkUpdates" class="button small" type="button" aria-haspopup="dialog" aria-controls="updateDialog">Check for updates</button><a id="webDownloads" class="button small" href="https://github.com/youngcaptainkeos/Folio/releases" target="_blank" rel="noopener noreferrer">Download for other platforms</a>');
replace("Folio is a desktop study reader created", "Folio is a study reader created");
replace('<p>Folio opens and processes your study files locally.', `<p>Folio Web stores selected PDF copies, notes, progress, and settings in this browser. The hosting service serves the app files. Folio processes your PDFs and notes on your device and does not upload them or require an account. Clearing site data may remove the saved library.</p>
  <p>Folio opens and processes your study files locally.`);
replace("Local study data stays on your device until you remove it. The default data directories", "In a browser, export a Folio backup before clearing site data. On desktop, the default data directories");
const controls = await readFile(path.join(root, "controls.html"), "utf8");
let analytics = "";
if (analyticsToken) {
  const beaconUrl = "https://static.cloudflareinsights.com/beacon.min.js";
  replace("script-src 'self' 'wasm-unsafe-eval';", `script-src 'self' 'wasm-unsafe-eval' ${beaconUrl};`);
  replace("connect-src 'self';", "connect-src 'self' https://cloudflareinsights.com/cdn-cgi/rum;");
  replace("The hosting service serves the app files.", '<a href="https://www.cloudflare.com/privacypolicy/">Cloudflare Web Analytics</a> measures visits, page views, and performance on the published website.');
  analytics = `<script type="module" src="${beaconUrl}" data-cf-beacon='${JSON.stringify({token: analyticsToken})}'></script>\n`;
}
replace("</body>", controls + analytics + "</body>");
await writeFile(path.join(output, "index.html"), html);
for (const size of [192, 512]) await cp(path.join(root, `icon-${size}.png`), path.join(output, `icon-${size}.png`));
await writeFile(path.join(output, ".nojekyll"), "");

const assets = ["index.html", "icon-192.png", "icon-512.png", ...local, ...common,
  "pdfjs/pdf.mjs", "pdfjs/pdf.worker.mjs", "pdfjs/LICENSE"];
for (const directory of ["cmaps", "iccs", "standard_fonts", "wasm"]) {
  for (const name of (await readdir(path.join(output, "pdfjs", directory))).sort()) {
    assets.push(`pdfjs/${directory}/${name}`);
  }
}
const hash = createHash("sha256");
for (const file of assets) hash.update(await readFile(path.join(output, file)));
const serviceWorker = await readFile(path.join(root, "sw.js"), "utf8");
hash.update(serviceWorker);
await writeFile(path.join(output, "sw.js"), serviceWorker
  .replace("__CACHE_VERSION__", hash.digest("hex").slice(0, 18))
  .replace("__STATIC_FILES__", JSON.stringify(assets)));
console.log("Built Folio Web at " + output);
