"use strict";

const $ = id => document.getElementById(id);
const icons = {
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  file: '<path d="M7 3h7l5 5v13H5V3h2Zm7 0v6h5M8 13h8m-8 4h6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
  moon: '<path d="M20.8 15A9 9 0 0 1 9 3.2 9 9 0 1 0 20.8 15Z"/>',
  index: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16m-3-12h.1m-.1 4h.1m-.1 4h.1"/>',
  new: '<path d="M13 4h7v7m0-7-9 9m7 1v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14m-7-7v14"/>',
  contrast: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor" stroke="none"/>',
  note: '<path d="M5 4h14a1 1 0 0 1 1 1v11l-4 4H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm11 16v-4h4M8 9h8m-8 4h6"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/>',
  music: '<path d="M10 18V5l10-2v12M10 7l10-2"/><ellipse cx="7" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="15" rx="3" ry="2"/>',
  coffee: '<path d="M4 8h13v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8Zm13 1h2a2.5 2.5 0 0 1 0 5h-2M3 21h17M8 3v2m5-2v2"/>',
  play: '<path d="m9 5 11 7-11 7Z"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M9 2h6m-3 7v4l3 2m3-9 2-2"/>',
  volume: '<path d="M3 9v6h4l5 4V5L7 9H3Zm12 0a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12"/>',
  volumeMuted: '<path d="M3 9v6h4l5 4V5L7 9H3Zm13 1 5 5m0-5-5 5"/>',
  previousTrack: '<path d="M5 5v14m13-14L8 12l10 7Z"/>',
  nextTrack: '<path d="M19 5v14M6 5l10 7-10 7Z"/>',
  swap: '<path d="M4 8h16m-4-4 4 4-4 4m4 4H4m4-4-4 4 4 4"/>',
  trash: '<path d="M5 7h14m-9-3h4l1 3m-8 0 1 13h8l1-13m-7 4v5m4-5v5"/>',
  export: '<path d="M12 3v12m-5-5 5 5 5-5M5 15v5h14v-5"/>',
  saveBackup: '<path d="M4 3h13l4 4v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm3 0v6h9V3M7 21v-8h10v8"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m10 3-1 3-3 1-3 3 2 2-1 3 2 3 3-1 2 3h3l1-3 3-1 3-3-2-2 1-3-2-3-3 1-2-3Z"/>',
  bookmark: '<path d="M6 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4-6 4Z"/>',
  hideUi: '<path d="M3 12s3-5 9-5c2 0 4 .6 5.5 1.5M21 12s-3 5-9 5c-2 0-4-.6-5.5-1.5M4 20 20 4"/><path d="M10 14a3 3 0 0 0 4-4"/>',
  camera: '<path d="M4 7h4l2-3h4l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.5"/>',
  fullscreen: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  exitFullscreen: '<path d="M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  inkPen: '<path d="m4 16-1 5 5-1L21 7l-4-4L4 16Zm10-9 4 4"/>',
  inkMarker: '<path d="m12 4 8 8-7 7-8-8Zm-7 7-2 6 4 4 6-2M13 6l5 5"/>',
  inkText: '<path d="M5 7V4h14v3M12 4v12m-3 0h6M4 21h16"/>',
  inkEraser: '<path d="m14 4 6 6-9 9H7l-4-4 9-11Zm-7 7 7 6m-3 2h10"/>',
  undo: '<path d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10"/>',
  rename: '<path d="m14 5 5 5M4 20l4-1 12-12-4-4L4 15Z"/>',
  maximize: '<rect x="5" y="5" width="14" height="14" rx="1.5"/>',
  collapse: '<path d="M4 4h16M7 15l5-5 5 5"/>',
  expand: '<path d="M4 4h16M7 10l5 5 5-5"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + "</svg>";
const html = value => String(value).replace(/[&<>"']/g, char =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
const nice = name => name.replace(/_+/g, " ").replace(/\s{2,}/g, " ").trim();
const displayTitle = item => item.originalTitle && item.originalTitle !== item.title ? item.title : nice(item.title);
const parentParts = path => path.split(/[/\\]/).slice(0, -1);
const between = (number, low, high) => Math.max(low, Math.min(number, high));
const colors = ["lime", "violet", "aqua", "amber"];
const themes = window.folioThemes;
const hotkeys = {
  openFile: {label:"Open a document", keys:["Ctrl+o","Meta+o"], run:() => void pick("file")},
  openFolder: {label:"Open a folder", keys:["Ctrl+Shift+o","Meta+Shift+o"], run:() => void pick("folder")},
  find: {label:"Find in slides", keys:["Ctrl+f","Meta+f"], reader:true, run:openFind},
  fullscreen: {label:"Toggle full screen", keys:["f"], run:() => void toggleFullscreen()},
  previous: {label:"Previous page", keys:["ArrowUp","ArrowLeft","Alt+ArrowUp"], reader:true, run:() => void navigate(-1)},
  next: {label:"Next page", keys:["ArrowDown","ArrowRight","Alt+ArrowDown"], reader:true, run:() => void navigate(1)},
  zoomIn: {label:"Zoom in", keys:["+","="], reader:true, run:() => changeZoom(zoom + .15)},
  zoomOut: {label:"Zoom out", keys:["-"], reader:true, run:() => changeZoom(zoom - .15)},
  fit: {label:"Fit to width", keys:["Alt+0"], reader:true, run:() => changeZoom(1)},
  deckIndex: {label:"Toggle deck index", keys:["Alt+i"], reader:true, run:toggleDeckIndex},
  hideUi: {label:"Toggle slide-only view", keys:["h"], reader:true, run:() => setControlsHidden(!controlsHidden)},
  studyPause: {label:"AFK: Pause or resume study time", keys:["k"], reader:true, once:true, run:toggleStudyPause},
  spotifyPrevious: {label:"Spotify: Previous track", keys:["Alt+Shift+j"], once:true, run:() => void refreshSpotify("previous")},
  spotifyToggle: {label:"Spotify: Play or pause", keys:["Alt+Shift+k"], once:true, run:() => void refreshSpotify("toggle")},
  spotifyNext: {label:"Spotify: Next track", keys:["Alt+Shift+l"], once:true, run:() => void refreshSpotify("next")},
  bookmark: {label:"Bookmark current page", keys:["b"], reader:true, once:true, run:openBookmark},
  notes: {label:"Toggle margin notes", keys:["m"], reader:true, once:true, run:() => { if (current?.doc?.total) showNotes($("notes").hidden); }}
};

let token = 0;
const waiting = new Map();
const webWindow = typeof window.folioWebCall === "function";
const phoneViewport = webWindow ? matchMedia("(max-width:700px)") : null;
const touchWeb = webWindow ? matchMedia("(pointer: coarse)") : null;
let mobileDeckOpen = false;
const localWindow = !webWindow && window.location?.hostname === "127.0.0.1" && window.location.protocol === "http:";
let nativeClipboard = false;

function call(method, ...args) {
  if (webWindow) return window.folioWebCall(method, ...args);
  if (localWindow) {
    const body = JSON.stringify({method, args});
    return fetch("rpc", {method:"POST", headers:{"Content-Type":"application/json"},
      body, keepalive:method === "progress" || method === "write_clock" ||
        ((method === "note" || method === "reorder_decks" ||
          (method === "setting" && args[0] === "librarySession")) && body.length < 60000)})
      .then(async response => {
        if (!response.ok) throw new Error("Folio’s local reader returned " + response.status + ".");
        const result = await response.json();
        if ("error" in result) throw new Error(result.error);
        return result.value;
      });
  }
  return new Promise((resolve, reject) => {
    const key = ++token;
    waiting.set(key, {resolve, reject});
    try {
      window.webkit.messageHandlers.folio.postMessage(JSON.stringify({method, args, token:key}));
    } catch (error) {
      waiting.delete(key);
      reject(error);
    }
  });
}

let settings = {theme:"dark", paper:null, sidebar:true, color:"lime", progressMode:"cumulative", pageLayout:"single", handsDrawing:true, highlightsInNotes:false, eraserMode:"normal", eraseTextHighlights:true};
let drawOpen = false, drawTool = "pen", drawInk = "lime", activeInk;
let showOriginalPdf = false;
let guidedTour = null;
let collection, recent = [], current = null;
const collectionTabs = [];
let collectionTabDrag = null;
let suppressCollectionTabClick = false;
let deckDrag = null, suppressDeckClick = false;
let deckOrderWrites = Promise.resolve();
let activeTab = null;
let focused = false, ready = false, zoom = 1, request = 0, generation = 0;
let diagramDrag = null;
let selectedNote = null, selection = null, drag = null, noteSide = "right";
let sessionStart = null, sessionFocus = 0, lastTick = performance.now();
let resettingClock = false;
let ignoreScrollUntil = 0, anchoredScrollTop = 0, scrollFrame = 0, toastTimer;
let writes = Promise.resolve();
let syncTimer;
const chunks = new Map();
const loaded = new Set();
const progressWrites = new Map();
const readingUpdates = (localWindow || webWindow) && typeof BroadcastChannel === "function"
  ? new BroadcastChannel("folio-reading") : null;
const readingThreshold = 8000;
const estimateRefreshMs = 60_000;
const liveEstimateRefreshMs = 1_000;
let visitMillis = 0, suppressAutoRead = false;

window.folioBridge = {
  resolve(key, value) {
    waiting.get(key)?.resolve(value);
    waiting.delete(key);
  },
  reject(key, value) {
    waiting.get(key)?.reject(new Error(value));
    waiting.delete(key);
  },
  focus(value) {
    clock();
    focused = value;
    if (!value) flushTime(true);
    lastTick = performance.now();
    if (value) scheduleReadingSync();
  },
  async flush() {
    clock();
    flushTime(true);
    saveLibrarySession();
    await writes;
    await call("closeReady");
  },
  pinchZoom: queuePinch
};

function tell(message) {
  $("toast").textContent = message;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, 5600);
}

function save(method, ...args) {
  const write = writes.then(() => call(method, ...args));
  writes = write.catch(error => tell("Couldn’t save changes. " + error.message));
  return write;
}

function preference(key, value) {
  settings[key] = value;
  save("setting", key, value);
}

function appearance() {
  const dark = settings.theme === "dark";
  const mode = dark ? "dark" : "light";
  const theme = settings.colorTheme ?? "vscode-2026";
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.dataset.palette = theme;
  for (const [token, color] of Object.entries(themes[theme][mode])) root.style.setProperty("--" + token, color);
  renderThemePicker(theme, mode);
  $("themeModeSelect").value = mode;
  $("theme").innerHTML = icon(dark ? "moon" : "sun") + "<span>" + (dark ? "Dark mode" : "Light mode") + "</span>";
  $("theme").title = dark ? "Switch to light mode" : "Switch to dark mode";
  $("theme").setAttribute("aria-pressed", dark);
  const darkPaper = settings.paper ?? dark;
  $("pages").classList.toggle("dark-paper", darkPaper);
  $("paper").setAttribute("aria-pressed", darkPaper);
  $("drawTools").querySelectorAll("button[data-ink]").forEach(button => {
    const name = drawColorNames[button.dataset.ink][dark ? 0 : 1];
    button.title = name;
    button.setAttribute("aria-label", name);
  });
}

function themeSwatches(palette) {
  return '<span class="theme-swatches" aria-hidden="true">' +
    [palette.bg, palette.surface, palette.accent].map(color =>
      '<i style="background-color:' + html(color) + '"></i>').join("") + '</span>';
}

function renderThemePicker(selected, mode) {
  const currentTheme = themes[selected];
  $("themeSummary").innerHTML = themeSwatches(currentTheme[mode]) +
    '<span id="currentThemeName" class="theme-option-label">' + html(currentTheme.label) + '</span>';
  $("themeOptions").innerHTML = Object.entries(themes).map(([id, theme]) =>
    '<button type="button" data-theme-choice="' + html(id) + '" aria-pressed="' + (id === selected) + '">' +
    themeSwatches(theme[mode]) + '<span class="theme-option-label">' + html(theme.label) + '</span></button>').join("");
}

let themeTransition, themeRequest = 0, requestedMode;

function waveClip(position, phase, toDark) {
  const edge = toDark ? "0%" : "100%";
  const points = Array.from({length:33}, (_, index) => {
    const y = index / 32;
    const ripple = 4 * Math.sin(y * Math.PI * 3 - phase) +
      1.2 * Math.sin(y * Math.PI * 7 - phase * 1.5);
    const x = position + ripple;
    return (toDark ? x : 100 - x).toFixed(2) + "% " + (y * 100) + "%";
  });
  return "polygon(" + [edge + " 0%", ...points, edge + " 100%"].join(",") + ")";
}

function switchThemeMode(mode) {
  if (mode !== "dark" && mode !== "light") return;
  if (mode === (requestedMode ?? settings.theme)) return;
  const request = ++themeRequest;
  requestedMode = mode;
  themeTransition?.skipTransition();
  const root = document.documentElement;
  const apply = () => {
    if (request !== themeRequest || mode === settings.theme) return;
    preference("theme", mode);
    appearance();
  };
  const finish = () => {
    if (request !== themeRequest) return;
    requestedMode = themeTransition = undefined;
    delete root.dataset.themeWave;
  };
  if (!document.startViewTransition || document.hidden ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ||
      mode === settings.theme) {
    apply();
    finish();
    return;
  }

  const toDark = mode === "dark";
  root.dataset.themeWave = "";
  root.style.setProperty("--theme-wave-start", waveClip(-7, 0, toDark));
  root.style.setProperty("--theme-wave-middle", waveClip(53, 1.1, toDark));
  root.style.setProperty("--theme-wave-end", waveClip(107, 2.2, toDark));
  try {
    themeTransition = document.startViewTransition(apply);
    themeTransition.ready.catch(() => {});
    themeTransition.finished.then(finish, finish);
  } catch {
    apply();
    finish();
  }
}

function showRecent() {
  $("recentSection").hidden = recent.length === 0;
  $("recentList").innerHTML = recent.map((entry, index) =>
    '<button type="button" class="recent-item" data-recent="' + index + '">' +
    icon(entry.kind === "folder" ? "folder" : "file") +
    '<span><strong>' + html(displayTitle(entry)) + '</strong><small>' +
    (entry.kind === "folder" ? "Study folder" : "Document") + "</small></span>" + icon("right") + "</button>").join("");
}

async function pick(kind) {
  try {
    const path = await call("choose", kind);
    if (path) await openCollection(path, webWindow && path.startsWith("group:") ? "folder" : kind === "folio" ? "file" : kind);
  } catch (error) {
    tell(error.message);
  }
}

function showHome() {
  setDrawing(false);
  if (webWindow) resetPhoneControls();
  finishDeckDrag(false);
  closeDeckMenu();
  setFocusTimerOpen(false, true);
  $("noteTabView").hidden = true;
  stopDiagramCapture();
  hideFinishCelebration();
  closeFind(false);
  clearSelection();
  if (controlsHidden) setControlsHidden(false);
  if (headerCollapsed) setHeaderCollapsed(false);
  rememberTab();
  $("reader").hidden = true;
  syncStudyPausedDialog();
  $("home").hidden = false;
  $("homeButton").hidden = !activeTab;
  $("homeButton").textContent = "Back to reader";
  for (const id of ["sidebarButton", "hideUiButton", "collapseHeader"]) $(id).hidden = true;
  drawCollectionTabs();
  renderGuidedTour();
  const activeCollection = collection;
  call("recent").then(items => { recent = items; if (activeCollection === collection) showRecent(); }).catch(() => {});
}

function showReader() {
  $("noteTabView").hidden = true;
  if ($("reader").hidden && activeTab?.view) {
    sessionStart = Date.now() - activeTab.view.elapsed;
    collection.clockCheckpoint = Date.now();
  }
  $("home").hidden = true;
  $("reader").hidden = false;
  syncStudyPausedDialog();
  $("homeButton").hidden = false;
  $("homeButton").textContent = "Home";
  for (const id of ["sidebarButton", "hideUiButton", "collapseHeader"]) $(id).hidden = false;
  updateDeckIndex();
  lastTick = performance.now();
  drawCollectionTabs();
  renderGuidedTour();
  scheduleReadingSync();
}

function drawCollectionTabs() {
  finishCollectionTabDrag(false);
  const nav = $("collectionTabs");
  const restoreFocus = nav.contains(document.activeElement);
  nav.innerHTML = collectionTabs.map(tab => {
    if (tab.notesCollection) {
      const label = "Notes · " + displayTitle(tab.notesCollection);
      const selected = activeTab === tab && !$("noteTabView").hidden;
      return '<div class="collection-tab' + (selected ? ' active' : '') + '">' +
        '<button class="collection-switch" type="button" aria-keyshortcuts="Alt+Shift+ArrowLeft Alt+Shift+ArrowRight"' +
        ' aria-pressed="' + selected + '" aria-controls="noteTabView" title="' + html(label) + '">' +
        icon("note") + '<span>' + html(label) + '</span></button>' +
        '<button class="collection-close" type="button" aria-label="' + html("Close " + label) +
        '" title="Close tab">' + icon("close") + '</button></div>';
    }
    const item = tab.collection;
    const title = displayTitle(item);
    const peers = collectionTabs.filter(other => other !== tab && other.collection && displayTitle(other.collection) === title);
    const parent = parentParts(item.path);
    let depth = 1;
    while (depth < parent.length && peers.some(other =>
      parentParts(other.collection.path).slice(-depth).join("/") === parent.slice(-depth).join("/"))) depth++;
    const context = parent.slice(-depth).join("/");
    const label = title + (peers.length && context ? " · " + nice(context) : "");
    const selected = activeTab === tab && !$("reader").hidden;
    return '<div class="collection-tab' + (selected ? ' active' : '') + '">' +
      '<button class="collection-switch" type="button" aria-keyshortcuts="Alt+Shift+ArrowLeft Alt+Shift+ArrowRight"' +
      ' aria-pressed="' + selected + '" aria-controls="reader" title="' + html(item.path) + '">' +
      icon(item.kind === "folder" ? "folder" : "file") + '<span>' + html(label) + '</span></button>' +
      '<button class="collection-rename" type="button" aria-label="' + html("Rename " + label) +
      '" title="Rename tab">' + icon("rename") + '</button>' +
      '<button class="collection-close" type="button" aria-label="' + html("Close " + label) +
      '" title="Close tab">' + icon("close") + '</button></div>';
  }).join("");
  const selected = nav.querySelector('[aria-pressed="true"]');
  selected?.scrollIntoView({block:"nearest", inline:"nearest"});
  if (restoreFocus) (selected || nav.querySelector("button") || $("addCollectionTab")).focus({preventScroll:true});
  saveLibrarySession();
}

function collectionTabIndex(element) {
  return Array.prototype.indexOf.call($("collectionTabs").children, element);
}

function moveCollectionTab(from, to) {
  const [tab] = collectionTabs.splice(from, 1);
  collectionTabs.splice(to, 0, tab);
  saveLibrarySession();
}

function previewCollectionTabDrag(autoScroll = true) {
  const drag = collectionTabDrag;
  const {nav, element, pointerX, grabX} = drag;
  const bounds = nav.getBoundingClientRect();
  if (autoScroll) {
    const edge = Math.min(30, nav.clientWidth / 3);
    if (pointerX < bounds.left + edge) nav.scrollLeft -= Math.min(16, (bounds.left + edge - pointerX) / 2);
    else if (pointerX > bounds.right - edge) nav.scrollLeft += Math.min(16, (pointerX - bounds.right + edge) / 2);
  }
  const center = tab => {
    const rect = tab.getBoundingClientRect();
    return rect.left + rect.width / 2;
  };
  while (element.previousElementSibling && pointerX < center(element.previousElementSibling)) {
    nav.insertBefore(element, element.previousElementSibling);
  }
  while (element.nextElementSibling && pointerX > center(element.nextElementSibling)) {
    nav.insertBefore(element, element.nextElementSibling.nextElementSibling);
  }
  const visualLeft = between(pointerX - grabX, bounds.left,
    Math.max(bounds.left, bounds.right - element.offsetWidth));
  const layoutLeft = bounds.left + element.offsetLeft - nav.scrollLeft;
  element.style.transform = "translateX(" + (visualLeft - layoutLeft) + "px)";
  if (autoScroll) drag.frame = requestAnimationFrame(() => previewCollectionTabDrag());
}

function finishCollectionTabDrag(commit) {
  const drag = collectionTabDrag;
  if (!drag) return;
  collectionTabDrag = null;
  if (!drag.started) return;
  const {nav, element, from, pointerId, frame, focusedButton} = drag;
  cancelAnimationFrame(frame);
  const to = collectionTabIndex(element);
  if (from !== to) {
    if (commit) moveCollectionTab(from, to);
    else nav.insertBefore(element, Array.from(nav.children).filter(tab => tab !== element)[from] || null);
  }
  element.style.removeProperty("transform");
  element.classList.remove("dragging");
  if (nav.hasPointerCapture(pointerId)) nav.releasePointerCapture(pointerId);
  focusedButton?.focus({preventScroll:true});
}

let renameTarget;
function openTabRename(tab) {
  renameTarget = tab.collection;
  const input = $("renameTabName");
  input.value = displayTitle(renameTarget);
  $("renameTabDialog").showModal();
  input.select();
}

async function renameTab(name) {
  const item = renameTarget;
  const button = $("renameTabSave");
  button.disabled = $("renameTabReset").disabled = true;
  try {
    const title = await call("rename_collection", item.path, name);
    for (const tab of collectionTabs) {
      if (tab.collection?.path === item.path) tab.collection.title = title;
    }
    for (const entry of recent) {
      if (entry.path === item.path) entry.title = title;
    }
    $("renameTabDialog").close();
    drawCollectionTabs();
    showRecent();
  } catch (error) {
    tell(error.message);
  } finally {
    button.disabled = $("renameTabReset").disabled = false;
  }
}

function rememberTab() {
  if (!activeTab || $("reader").hidden) return;
  clock();
  flushTime(true);
  const scroll = $("scroll");
  const sheet = current?.doc.sheets?.[current.number - 1];
  activeTab.view = {
    current, zoom, selectedNote, noteSide, elapsed:studyElapsed(), sessionFocus, visitMillis, suppressAutoRead,
    pageLayout:settings.pageLayout,
    bookmarks:!$("bookmarkList").hidden, notes:!$("notes").hidden, progress:!$("progressDetails").hidden,
    offset:sheet ? scroll.getBoundingClientRect().top - sheet.getBoundingClientRect().top : null,
    scrollLeft:scroll.scrollLeft, indexTop:$("deckList").scrollTop, bookmarksTop:$("bookmarkList").scrollTop
  };
}

function readingLocation() {
  if (!activeTab || $("reader").hidden || !current) return null;
  const {doc, number} = current;
  const sheet = doc.sheets[number - 1];
  if (!sheet?.isConnected) return null;
  const scroll = $("scroll");
  return {
    doc, number, zoom, suppressAutoRead, pageLayout:settings.pageLayout,
    offset:scroll.getBoundingClientRect().top - sheet.getBoundingClientRect().top,
    scrollLeft:scroll.scrollLeft
  };
}

function sameReadingLocation(a, b) {
  return b && a.doc === b.doc && a.number === b.number && a.zoom === b.zoom &&
    a.pageLayout === b.pageLayout && Math.abs(a.offset - b.offset) < 1 &&
    Math.abs(a.scrollLeft - b.scrollLeft) < 1;
}

function updateReadingBack() {
  const history = activeTab?.readingHistory;
  const here = history?.length ? readingLocation() : null;
  $("readingBack").disabled = $("reader").hidden || !history?.some(location => !sameReadingLocation(location, here));
}

function rememberReadingLocation(location) {
  if (!location) return;
  const history = activeTab.readingHistory;
  if (!sameReadingLocation(location, history.at(-1))) {
    history.push(location);
    if (history.length > 30) history.shift();
  }
  updateReadingBack();
}

function goBackInReading() {
  const history = activeTab?.readingHistory;
  if (!history?.length || $("reader").hidden) return;
  const here = readingLocation();
  while (history.length && sameReadingLocation(history.at(-1), here)) history.pop();
  const location = history.pop();
  if (!location) {
    updateReadingBack();
    return;
  }

  deckIntention += 1;
  closeFind(false);
  const {doc, number, zoom:previousZoom, offset, scrollLeft, pageLayout, suppressAutoRead:wasSuppressed} = location;
  changeZoom(previousZoom);
  activate(doc, number, !wasSuppressed);
  suppressAutoRead = wasSuppressed;
  const sameLayout = pageLayout === settings.pageLayout;
  placePage(doc, number, sameLayout ? offset : undefined);
  if (sameLayout) $("scroll").scrollLeft = scrollLeft;
  updateReadingBack();
  $("scroll").focus({preventScroll:true});
}

function clearTabView() {
  setDrawing(false);
  finishDeckDrag(false);
  closeDeckMenu();
  stopDiagramCapture();
  hideFinishCelebration();
  closeFind(false);
  clearSelection();
  generation += 1;
  deckIntention += 1;
  nearPages.disconnect();
  loaded.clear();
  chunks.clear();
  $("pages").replaceChildren();
  $("pages").style.removeProperty("--reading-tail");
  $("scroll").scrollTop = $("scroll").scrollLeft = 0;
  for (const doc of collection?.docs || []) {
    doc.section = null;
    doc.sheets = [];
  }
}

async function switchCollectionTab(tab) {
  if (tab.notesCollection) {
    setFocusTimerOpen(false, true);
    if (activeTab !== tab) {
      rememberTab();
      if (controlsHidden) setControlsHidden(false);
      if (headerCollapsed) setHeaderCollapsed(false);
      clearTabView();
      activeTab = tab;
      collection = current = null;
      ready = false;
    }
    $("home").hidden = $("reader").hidden = true;
    syncStudyPausedDialog();
    $("noteTabView").hidden = false;
    $("homeButton").hidden = false;
    $("homeButton").textContent = "Home";
    for (const id of ["sidebarButton", "hideUiButton", "collapseHeader"]) $(id).hidden = true;
    $("noteTabTitle").textContent = "Notes · " + displayTitle(tab.notesCollection);
    void renderNoteCompilation(tab);
    drawCollectionTabs();
    renderGuidedTour();
    return;
  }
  if (activeTab === tab) {
    showReader();
    return;
  }
  rememberTab();
  clearTabView();
  activeTab = tab;
  collection = tab.collection;
  const view = tab.view;
  const saved = collection.docs.includes(view?.current?.doc) ? view.current : null;
  const first = saved?.doc || collection.docs.find(doc => doc.id === collection.resume) || collection.docs[0];
  current = saved || {doc:first, number:1};
  ready = false;
  zoom = view?.zoom ?? 1;
  selectedNote = view?.selectedNote ?? null;
  noteSide = view?.noteSide ?? "right";
  collection.clockCheckpoint = Date.now();
  sessionStart = collection.clockCheckpoint - (view?.elapsed ?? collection.clock?.elapsed ?? 0);
  sessionFocus = view?.sessionFocus ?? collection.clock?.focused ?? 0;
  visitMillis = view?.visitMillis ?? 0;
  suppressAutoRead = view?.suppressAutoRead ?? false;
  $("notes").hidden = !view?.notes;
  $("notes").classList.toggle("left", noteSide === "left");
  $("notesButton").setAttribute("aria-expanded", Boolean(view?.notes));
  setProgressOpen(Boolean(view?.progress));
  holdReadingScroll(150);
  showReader();
  showSidebarView(view?.bookmarks ? "bookmarks" : "decks");
  buildSections();
  drawBookmarks();
  drawIndex();
  updateHeader();
  updateNotes();
  updateProgress();
  if (view) {
    $("deckList").scrollTop = view.indexTop;
    $("bookmarkList").scrollTop = view.bookmarksTop;
  }
  const batch = generation;
  const start = current;
  const done = ensureMetadata(first);
  void loadCollectionOrder(collection.docs.filter(doc => doc !== first), batch);
  await done;
  if (batch !== generation || current !== start) return;
  if (!first.total) revealSection(first);
  else if (saved && view.offset != null && view.pageLayout === settings.pageLayout) {
    placePage(first, current.number, view.offset);
    $("scroll").scrollLeft = view.scrollLeft;
  } else {
    const restartingAtSavedPage = !view && !tab.requestedPage && collection.resume === first.id && first.reached === 0;
    jumpTo(first, tab.requestedPage || saved?.number || first.position || 1,
      !restartingAtSavedPage && !tab.restoring);
  }
  tab.requestedPage = null;
  tab.restoring = false;
}

function closeCollectionTab(index) {
  const [tab] = collectionTabs.splice(index, 1);
  if (guidedTour?.tab === tab) guidedTour = null;
  if (tab !== activeTab) {
    drawCollectionTabs();
    return;
  }
  const next = collectionTabs[index] || collectionTabs[index - 1];
  if (next) {
    void switchCollectionTab(next);
    return;
  }
  rememberTab();
  clearTabView();
  activeTab = collection = current = null;
  ready = false;
  showHome();
}

function confirmFolderResume(title) {
  const dialog = $("resumeDialog");
  $("resumeMessage").textContent = "Continue your progress in “" + title + "” or reset this folder’s reading progress?";
  dialog.returnValue = "continue";
  return new Promise(resolve => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue), {once:true});
    dialog.showModal();
  });
}

function confirmFolderAdditions(open, files) {
  const dialog = $("folderAdditionsDialog");
  const placement = $("folderAdditionsPlacement");
  const before = $("folderAdditionsBefore");
  const add = $("addFolderAdditions");
  const skip = $("skipFolderAdditions");
  $("folderAdditionsTitle").textContent = files.length === 1 ? "New deck found" : "New decks found";
  $("folderAdditionsMessage").textContent = "Add to “" + displayTitle(open) + "”?";
  $("folderAdditionsFiles").replaceChildren(...files.map(name => {
    const item = document.createElement("li");
    item.textContent = name;
    return item;
  }));
  add.textContent = files.length === 1 ? "Add deck" : "Add " + files.length + " decks";
  placement.value = "end";
  placement.querySelector('[value="custom"]').disabled = !open.docs.length;
  before.replaceChildren(...open.docs.map((doc, index) =>
    new Option((index + 1) + ". " + nice(doc.title), doc.filename)));
  const updatePlacement = () => {
    $("folderAdditionsCustom").hidden = placement.value !== "custom";
    $("folderAdditionsSortHint").hidden = placement.value !== "filename";
  };
  placement.onchange = updatePlacement;
  updatePlacement();
  dialog.returnValue = "";
  add.onclick = () => dialog.close(placement.value);
  skip.onclick = () => dialog.close("skip");
  return new Promise(resolve => {
    dialog.addEventListener("close", () => resolve({placement:dialog.returnValue, before:before.value}), {once:true});
    dialog.showModal();
  });
}

async function resolveNewDecks(open, files) {
  const signature = JSON.stringify(files);
  if (!files.length || open.dismissedAdditions === signature) return open;
  const choice = await confirmFolderAdditions(open, files);
  if (!choice.placement) {
    open.dismissedAdditions = signature;
    return open;
  }
  await deckOrderWrites;
  await call("resolve_folder_additions", open.path, files, choice.placement, choice.before);
  if (choice.placement === "skip") return open;
  return call("collection", open.path, open.kind, open.scope);
}

function updateOpenFolder(open, fresh) {
  open.removedFiles = fresh.removedFiles;
  const previous = new Map(open.docs.map(doc => [doc.filename, doc]));
  const order = fresh.docs.map(doc => {
    const existing = previous.get(doc.filename);
    previous.delete(doc.filename);
    return existing || doc;
  });
  // Keep files missing from disk in view until reopen, unless the user removed them from the collection.
  const excluded = new Set(fresh.removedFiles);
  const removed = [...previous.values()].filter(doc => excluded.has(doc.filename));
  order.push(...[...previous.values()].filter(doc => !excluded.has(doc.filename)));
  if (open === collection) updateRestoreDecks();
  if (order.length === open.docs.length && order.every((doc, index) => doc === open.docs[index])) return;
  const added = order.filter(doc => !open.docs.includes(doc));
  const successor = removed.includes(current?.doc) ? order[Math.min(open.docs.indexOf(current.doc), order.length - 1)] : null;
  open.docs = order;
  open.estimate = null;
  if (open !== collection) return;
  finishDeckDrag(false);
  closeDeckMenu();
  closeFind(false);
  activeTab.readingHistory = activeTab.readingHistory.filter(location => !removed.includes(location.doc));
  if (removed.length) deckIntention += 1;
  anchorLayout(() => {
    for (const doc of removed) {
      for (const sheet of doc.sheets) {
        nearPages.unobserve(sheet);
        loaded.delete(sheet);
      }
      chunks.delete(doc.section);
      doc.section?.remove();
    }
    buildSections();
  });
  delete $("deckList").dataset.generation;
  if (successor) void openDeck(successor, null, false, false);
  drawIndex();
  drawBookmarks();
  updateHeader();
  updateReadingBack();
  updateProgress();
  void loadCollectionOrder(added, generation);
}

let checkingFolderAdditions = false;
async function checkFolderAdditions() {
  const open = collection;
  if (checkingFolderAdditions || open?.kind !== "folder" || document.hidden ||
      $("reader").hidden || $("openFolder").disabled || deckDrag || document.querySelector("dialog[open]")) return;
  checkingFolderAdditions = true;
  try {
    let files;
    try {
      files = await call("folder_additions", open.path);
    } catch {
      return;
    }
    if (collection !== open || $("reader").hidden || $("openFolder").disabled ||
        deckDrag || document.querySelector("dialog[open]")) return;
    const fresh = await resolveNewDecks(open, files);
    if (fresh !== open) updateOpenFolder(open, fresh);
  } catch (error) {
    tell("Couldn’t add the new decks. " + error.message);
  } finally {
    checkingFolderAdditions = false;
  }
}

async function openCollection(path, kind, requestedPage = null, scope = null, imported = false) {
  const ticket = ++request;
  $("openFolder").disabled = $("openFile").disabled = $("openBackup").disabled = true;
  try {
    await deckOrderWrites;
    if (!webWindow && kind === "file" && /\.folio$/i.test(path)) {
      tell("Importing Folio backup…");
      const backup = await call("import_folio", path);
      ({path, kind} = backup);
      imported = true;
      if (ticket !== request) return;
      if (backup.librarySession) {
        await restoreLibrarySession(backup.librarySession);
        return;
      }
      tell(backup.count === 1 ? "Backup imported" : "Imported " + backup.count + " study collections. Find them on Home.");
    }
    let result = await call("collection", path, kind, scope);
    if (ticket !== request) return;
    const existing = collectionTabs.find(tab => tab.collection?.path === result.path && tab.collection.scope === result.scope);
    if (kind === "folder") {
      if (existing) result.dismissedAdditions = existing.collection.dismissedAdditions;
      result = await resolveNewDecks(result, result.pendingFiles);
      if (ticket !== request) return;
    }
    if (existing) {
      await switchCollectionTab(existing);
      if (collection === existing.collection) {
        collection.dismissedAdditions = result.dismissedAdditions;
        updateOpenFolder(collection, result);
      }
      return;
    }
    if (!result.docs.length) {
      if (!result.removedFiles.length) throw new Error("This folder has no decks in its reading order.");
      showRestoreDeckDialog(result, () => { void openCollection(path, kind, requestedPage, scope); });
      return;
    }
    if (kind === "folder" && result.previouslyOpened && !imported && await confirmFolderResume(result.title) === "reset") {
      clock();
      flushTime();
      await writes;
      result.clock = await call("reset_progress", result.scope);
      result.resume = null;
      result.docs.forEach(doc => { doc.reached = 0; doc.rereading = false; });
    }
    if (ticket !== request) return;
    if (!settings.tourWelcomeSeen) dismissTourWelcome();
    const tab = {collection:result, requestedPage, readingHistory:[]};
    collectionTabs.push(tab);
    await switchCollectionTab(tab);
  } catch (error) {
    if (ticket === request) tell("Couldn’t open this selection. " + error.message);
  } finally {
    if (ticket === request) $("openFolder").disabled = $("openFile").disabled = $("openBackup").disabled = false;
  }
}

async function loadCollectionOrder(docs, batch) {
  for (const doc of docs) {
    if (batch !== generation) break;
    await ensureMetadata(doc);
  }
}

function anchorLayout(change) {
  const scroll = $("scroll");
  const anchor = current?.doc.sheets?.[current.number - 1];
  const previous = anchor?.getBoundingClientRect().top;
  change();
  if (anchor?.isConnected && !scroll.closest("[hidden]")) {
    const shift = anchor.getBoundingClientRect().top - previous;
    if (Math.abs(shift) > 0.5) {
      scroll.scrollTop += shift;
      holdReadingScroll(80);
    }
  }
}

function buildSections() {
  collection.docs.forEach((doc, index) => {
    if (doc.section) {
      doc.section.querySelector(".deck-divider span").textContent = "Deck " + (index + 1);
      $("pages").append(doc.section);
      return;
    }
    const section = document.createElement("section");
    section.className = "deck-section";
    section.dataset.doc = doc.id;
    section.innerHTML = '<div class="deck-divider"><span>Deck ' + (index + 1) + '</span><strong>' +
      html(nice(doc.title)) + '</strong></div><div class="deck-sheets"></div>';
    doc.section = section;
    doc.sheets = [];
    chunks.set(section, doc);
    $("pages").append(section);
    if (doc.total) buildDeckSheets(doc);
    else drawPending(doc);
  });
}

function drawPending(doc) {
  const holder = doc.section.lastElementChild;
  holder.innerHTML = '<div class="sheet pending"><div class="sheet-face" data-ready="false" style="--ratio:16 / 9">' +
    '<div class="placeholder">' + (doc.error ? '<span>' + html(doc.error) +
      '</span><button class="button small retry-deck" type="button">Retry deck</button>' :
      (doc.type === "PDF" ? "Opening PDF…" : "Converting PowerPoint…")) + "</div></div></div>";
}

function ensureMetadata(doc) {
  if (doc.total || doc.error) return Promise.resolve();
  if (doc.loading) return doc.loading;
  doc.loading = call("metadata", doc.id, collection.scope).then(info => {
    Object.assign(doc, info);
    if (collection?.docs.includes(doc)) anchorLayout(() => buildDeckSheets(doc));
  }).catch(error => {
    doc.error = error.message;
    if (collection?.docs.includes(doc)) anchorLayout(() => drawPending(doc));
  }).finally(() => {
    doc.loading = null;
    if (!collection?.docs.includes(doc)) return;
    drawIndex();
    updateHeader();
    updateProgress();
  });
  return doc.loading;
}

function buildDeckSheets(doc) {
  const fragment = document.createDocumentFragment();
  let spread;
  doc.sheets = doc.sizes.map(([w, h], index) => {
    if (index % 2 === 0) {
      spread = document.createElement("div");
      spread.className = "page-spread";
      spread.dataset.spread = index + 1;
      fragment.append(spread);
    }
    const sheet = document.createElement("div");
    sheet.className = "sheet";
    sheet.dataset.page = index + 1;
    sheet.innerHTML = '<div class="sheet-face" data-ready="false"><div class="placeholder">Loading page…</div></div>' +
      '<div class="sheet-caption"><span>Page ' + (index + 1) + " / " + doc.total + '</span>' +
      '<span class="caption-actions"><span class="caption-status"></span>' +
      '<button class="caption-read-toggle" type="button" aria-label="Mark page ' + (index + 1) +
      ' read" aria-pressed="false" title="Mark page read">' + icon("check") + '</button></span></div>';
    sheet.firstElementChild.style.setProperty("--ratio", w + " / " + h);
    drawCaption(doc, sheet);
    drawPageBookmark(doc, sheet);
    spread.append(sheet);
    return sheet;
  });
  doc.section.lastElementChild.replaceChildren(fragment);
  doc.sheets.forEach(sheet => nearPages.observe(sheet));
}

function revealSection(doc) {
  const scroll = $("scroll");
  scrollToReadingTop(scroll.scrollTop + doc.section.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 12);
  holdReadingScroll(130);
}

async function openDeck(doc, page, recordJump = false, countProgress = true) {
  if (!doc) return;
  const batch = generation;
  const intention = ++deckIntention;
  const origin = recordJump ? readingLocation() : null;
  if (!doc.total) {
    revealSection(doc);
    activate(doc, 1, countProgress);
    findReveal = null;
    if (origin) findReturnSaved = false;
    rememberReadingLocation(origin);
    await ensureMetadata(doc);
  } else if (recordJump) {
    jumpToReference(doc, deckOpeningPage(doc, page, true));
    return;
  }
  if (batch === generation && intention === deckIntention && doc.total) {
    jumpTo(doc, deckOpeningPage(doc, page, recordJump), countProgress);
  }
}

function deckOpeningPage(doc, page, restartAtEnd) {
  if (page != null) return page;
  return restartAtEnd && doc.position >= doc.total ? 1 : doc.position || 1;
}
let deckIntention = 0;

function pageState(doc, page) {
  if (!doc.pages) doc.pages = {};
  return doc.pages[page] ||= [0, false];
}

function activate(doc, number, countProgress = true) {
  if (current?.doc === doc && current.number === number && ready) return;
  clock();
  flushTime();
  clearSelection();
  selectedNote = null;
  current = {doc, number};
  if (webWindow) window.folioWebLibrary.rememberLinkedPage(collection.path, collection.scope, number);
  visitMillis = 0;
  suppressAutoRead = !countProgress;
  ready = Boolean(doc.sheets[number - 1]?.rendered);
  lastTick = performance.now();
  if (doc.total && countProgress) {
    doc.position = number;
    doc.reached = Math.max(doc.reached || 0, number);
    save("position", collection.path, doc.id, number, collection.scope);
  }
  saveLibrarySession();
  updateHeader();
  drawIndex();
  updateNotes();
  updateProgress();
  celebrateFinalSlide();
}

function jumpTo(doc, number, countProgress = true) {
  if (!doc.total) return;
  number = between(Number(number) || 1, 1, doc.total);
  if (current?.doc !== doc || current.number !== number || !ready) activate(doc, number, countProgress);
  placePage(doc, number);
}

function jumpToReference(doc, number) {
  const origin = readingLocation();
  findReveal = null;
  jumpTo(doc, number);
  if (origin && !sameReadingLocation(origin, readingLocation())) {
    findReturnSaved = false;
    rememberReadingLocation(origin);
  }
}

function placePage(doc, number, offset = -14) {
  const sheet = doc.sheets[number - 1];
  const scroll = $("scroll");
  const bounds = scroll.getBoundingClientRect();
  const page = sheet.getBoundingClientRect();
  scrollToReadingTop(scroll.scrollTop + page.top - bounds.top + offset);
  holdReadingScroll(150);
  if (settings.pageLayout === "dual" && (page.left >= bounds.right || page.right <= bounds.left)) {
    scroll.scrollLeft += page.left - bounds.left - 12;
  }
  void loadPage(doc, sheet);
}

function scrollToReadingTop(top) {
  // Short decks near the end still need enough room to align with the reading area.
  const scroll = $("scroll");
  const pages = $("pages");
  const previousTail = parseFloat(pages.style.getPropertyValue("--reading-tail")) || 0;
  const naturalEnd = pages.offsetHeight - scroll.clientHeight - previousTail;
  const tail = Math.max(0, Math.ceil(top + 8 - naturalEnd));
  if (tail !== previousTail) pages.style.setProperty("--reading-tail", tail + "px");
  scroll.scrollTop = top;
}

function holdReadingScroll(duration) {
  ignoreScrollUntil = performance.now() + duration;
  if (webWindow) anchoredScrollTop = $("scroll").scrollTop;
}

function firstVisibleIndex(count, target, bottom) {
  let lo = 0, hi = count - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (bottom(mid) <= target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function followWebScroll(target) {
  const docs = collection.docs;
  const index = firstVisibleIndex(docs.length, target, i => docs[i].section.getBoundingClientRect().bottom);
  const doc = docs[index];
  if (!doc.sheets.length) {
    if (current?.doc !== doc) activate(doc, 1);
    return;
  }
  const spread = settings.pageLayout === "dual" ? 2 : 1;
  const row = firstVisibleIndex(Math.ceil(doc.sheets.length / spread), target, i => {
    const sheet = doc.sheets[i * spread];
    return (spread === 2 ? sheet.parentElement : sheet).getBoundingClientRect().bottom;
  });
  if (spread === 2) followSpread(doc, row * spread + 1);
  else followScroll(doc, row + 1);
}

function assessScroll() {
  scrollFrame = 0;
  updateReadingBack();
  if (!collection || $("reader").hidden || drag) return;
  const scroll = $("scroll");
  if (performance.now() < ignoreScrollUntil &&
      (!webWindow || Math.abs(scroll.scrollTop - anchoredScrollTop) < 1)) return;
  const bounds = scroll.getBoundingClientRect();
  const last = collection.docs[collection.docs.length - 1];
  if (scroll.scrollHeight > scroll.clientHeight && scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop <= 3 && last.total) {
    if (settings.pageLayout === "dual") followSpread(last, firstPageOfSpread(last.total));
    else followScroll(last, last.total);
    return;
  }
  const target = bounds.top + Math.min(104, bounds.height * .26);
  if (webWindow) return followWebScroll(target);
  let hit = document.elementFromPoint(bounds.left + bounds.width / 2, target);
  let section = hit?.closest(".deck-section");
  if (!section && settings.pageLayout === "dual") {
    for (const fraction of [.23, .77]) {
      hit = document.elementFromPoint(bounds.left + bounds.width * fraction, target);
      section = hit?.closest(".deck-section");
      if (section) break;
    }
  }
  if (!section) return;
  const doc = chunks.get(section);
  if (settings.pageLayout === "dual") {
    const spread = hit.closest("[data-spread]");
    if (spread) followSpread(doc, Number(spread.dataset.spread));
    else if (current?.doc !== doc) followSpread(doc, 1);
    return;
  }
  const candidate = hit.closest("[data-page]");
  if (candidate) followScroll(doc, Number(candidate.dataset.page));
  else if (current?.doc !== doc) followScroll(doc, 1);
}

function firstPageOfSpread(page) {
  return page % 2 ? page : page - 1;
}

function pairedPage(doc, page) {
  if (settings.pageLayout !== "dual") return null;
  const partner = page % 2 ? page + 1 : page - 1;
  return partner <= doc.total ? partner : null;
}

function followSpread(doc, first) {
  const before = current && firstPageOfSpread(current.number);
  if (current?.doc === doc && before === first) return;
  const prior = current?.doc;
  const next = prior === doc ? first === before + 2 :
    prior && first === 1 && before + 1 >= prior.total &&
      doc === collection.docs[collection.docs.indexOf(prior) + 1];
  if (next && ready && !suppressAutoRead) setDone(true);
  activate(doc, first);
}

function followScroll(doc, page) {
  if (current && ready && !suppressAutoRead) {
    const previous = current.doc;
    const advancesOne = previous === doc ? page === current.number + 1 :
      current.number === previous.total && page === 1 &&
      doc === collection.docs[collection.docs.indexOf(previous) + 1];
    if (advancesOne) setDone(true);
  }
  activate(doc, page);
}

$("scroll").addEventListener("scroll", () => {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(assessScroll);
  if (!drag && selection) clearSelection();
});

const nearPages = new IntersectionObserver(entries => {
  for (const entry of entries) {
    const sheet = entry.target;
    if (!sheet.isConnected) continue;
    sheet.near = entry.isIntersecting;
    if (entry.isIntersecting) {
      const doc = chunks.get(sheet.closest(".deck-section"));
      if (doc) void loadPage(doc, sheet);
    }
  }
  trimPages();
}, {root:$("scroll"), rootMargin:"460px 0px"});

function trimPages() {
  for (const sheet of loaded) {
    if (loaded.size <= 12) break;
    if (sheet.near || current?.doc.sheets[current.number - 1] === sheet || selection?.sheet === sheet || diagramDrag?.sheet === sheet) continue;
    loaded.delete(sheet);
    sheet.rendered = false;
    sheet.words = null;
    const face = sheet.firstElementChild;
    if (face.classList.contains("has-reading-text") && $("pages").classList.contains("reading-text-view")) {
      face.style.setProperty("--reading-placeholder-height", face.offsetHeight + "px");
    }
    face.classList.remove("has-reading-text");
    face.dataset.ready = "false";
    face.innerHTML = '<div class="placeholder">Loading page…</div>';
  }
}

async function loadPage(doc, sheet) {
  if (!sheet || sheet.rendered || sheet.loading || sheet.failed) return;
  sheet.loading = true;
  const number = Number(sheet.dataset.page);
  const face = sheet.firstElementChild;
  try {
    const data = await call("page", doc.id, number, 1750);
    if (!sheet.isConnected) return;
    const image = document.createElement("img");
    image.alt = nice(doc.title) + ", page " + number;
    image.src = data.image;
    await image.decode();
    if (!sheet.isConnected) return;
    const layer = document.createElement("div");
    layer.className = "words";
    layer.setAttribute("aria-label", "Select or click slide text to annotate");
    const fragment = document.createDocumentFragment();
    data.words.forEach(([word, x, y, w, h, line], index) => {
      const hit = document.createElement("span");
      hit.className = "word";
      hit.dataset.word = index;
      hit.title = word;
      hit.textContent = word;
      if (index) fragment.append(data.words[index - 1][5] === line ? " " : "\n");
      setRect(hit, [x,y,w,h]);
      fragment.append(hit);
    });
    layer.append(fragment);
    sheet.words = data.words;
    sheet.rendered = true;
    const showPage = () => {
      face.dataset.ready = "true";
      face.classList.toggle("has-reading-text", Boolean(data.words.length));
      face.replaceChildren(image, layer);
    };
    if ($("pages").classList.contains("reading-text-view")) anchorLayout(showPage);
    else showPage();
    drawMarks(doc, sheet);
    drawFindMarks(sheet);
    revealFindMatch(sheet);
    drawCaption(doc, sheet);
    loaded.add(sheet);
    if (current?.doc === doc && current.number === number) {
      ready = true;
      lastTick = performance.now();
      updateHeader();
      celebrateFinalSlide();
    }
    trimPages();
  } catch (error) {
    if (!sheet.isConnected) return;
    sheet.failed = true;
    face.innerHTML = '<div class="placeholder"><span>' + html(error.message) +
      '</span><button class="button small retry-page" type="button">Retry page</button></div>';
  } finally {
    sheet.loading = false;
  }
}

let finishTimer;

function hideFinishCelebration() {
  clearTimeout(finishTimer);
  $("finishCelebration").hidden = true;
  $("finishParticles").innerHTML = "";
  $("finishMessage").textContent = "";
}

function celebrateFinalSlide() {
  if (!ready || !activeTab || activeTab.finalSlideCelebrated || $("reader").hidden || !current) return;
  const {doc, number} = current;
  if (doc !== collection.docs.at(-1) || !doc.total || number !== doc.total) return;

  activeTab.finalSlideCelebrated = true;
  showFinishCelebration("Final slide reached. Nice work!");
}

function showFinishCelebration(message) {
  hideFinishCelebration();
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (!reducedMotion) {
    const colors = ["#ffd37b", "#f59189", "#83d8c1", "#9cbaff", "#c7a3ed"];
    $("finishParticles").innerHTML = Array.from({length:54}, (_, index) => {
      const side = index % 2 ? 1 : -1;
      const x = side === 1 ? 92 : 8;
      const distance = 7 + Math.random() * 43;
      const lift = 24 + Math.random() * 46;
      return '<i class="finish-confetti" style="--x:' + x + '%;--dx:' + (-side * distance) +
        'vw;--fly:' + (-lift) + 'vh;--spin:' + (side * (220 + Math.random() * 460)) +
        'deg;--color:' + colors[index % colors.length] + ';--delay:' + (Math.random() * .24) + 's"></i>';
    }).join("") + Array.from({length:8}, (_, index) => {
      const x = index < 4 ? 5 + index * 6 : 77 + (index - 4) * 6;
      return '<i class="finish-balloon" style="--x:' + x + '%;--delay:' + (index % 4 * .15) +
        's;--color:' + colors[index % colors.length] + '"></i>';
    }).join("");
  }
  $("finishCelebration").hidden = false;
  $("finishMessage").textContent = message;
  finishTimer = setTimeout(hideFinishCelebration, reducedMotion ? 2500 : 3900);
}

function resizePages() {
  const scroll = $("scroll");
  if (!scroll.clientWidth) return;
  const hasBookmarks = !controlsHidden && collection?.docs.some(doc => Object.keys(doc.bookmarks || {}).length);
  const compactWeb = phoneViewport?.matches;
  const rail = hasBookmarks ? (compactWeb ? between(Math.round(scroll.clientWidth * .26), 84, 112) :
    between(Math.round(scroll.clientWidth * .12), 126, 160)) : 0;
  const spreadRail = settings.pageLayout === "dual" ? rail : 0;
  const usableWidth = scroll.clientWidth - (compactWeb ? 10 : 42) - rail - spreadRail;
  const width = Math.max(compactWeb ? 160 : 250, Math.min(1370, usableWidth)) * zoom + spreadRail;
  anchorLayout(() => {
    const pages = $("pages");
    pages.style.setProperty("--page-width", width + "px");
    pages.style.setProperty("--reading-zoom", zoom);
    pages.style.setProperty("--bookmark-rail", rail + "px");
  });
}
function observeLayout(callback, ...targets) {
  let frame = 0;
  const observer = new ResizeObserver(() => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      callback();
    });
  });
  targets.forEach(target => observer.observe(target));
}
observeLayout(resizePages, $("scroll"));

async function navigate(delta) {
  if (!current) return;
  const {doc, number} = current;
  if (delta === 1 && ready) setDone(true);
  if (doc.total && number + delta >= 1 && number + delta <= doc.total) {
    jumpTo(doc, number + delta);
    return;
  }
  const next = collection.docs[collection.docs.indexOf(doc) + delta];
  if (next) {
    if (delta === -1) {
      await ensureMetadata(next);
      if (collection?.docs.includes(next)) await openDeck(next, next.total || 1);
    } else {
      await openDeck(next, 1);
    }
  } else if (delta > 0 && completion().left === 0) {
    setProgressOpen(true);
  }
}

function overallPageNumbers() {
  let total = 0, page = null, pending = false, unavailable = false;
  for (const doc of collection?.docs || []) {
    if (!doc.total) {
      if (doc.error) unavailable = true;
      else pending = true;
      continue;
    }
    if (doc === current?.doc && !pending) page = total + current.number;
    total += doc.total;
  }
  return {page, total, pending, unavailable};
}

async function jumpToOverallPage(number) {
  const open = collection;
  if (!open) return;
  const intention = ++deckIntention;
  let remaining = Math.max(1, number);
  let last;
  for (const doc of open.docs) {
    await ensureMetadata(doc);
    if (open !== collection || intention !== deckIntention) return;
    if (!doc.total) continue;
    if (remaining <= doc.total) {
      jumpToReference(doc, remaining);
      return;
    }
    remaining -= doc.total;
    last = doc;
  }
  if (last) jumpToReference(last, last.total);
}

let activePageSheet, editingPageNumber = false;
function updateHeader() {
  updateStudyPauseButton();
  const doc = current?.doc;
  const sheet = doc?.sheets?.[current.number - 1];
  if (sheet !== activePageSheet) {
    activePageSheet?.classList.toggle("active-page", false);
    sheet?.classList.toggle("active-page", true);
    activePageSheet = sheet;
  }
  const {page, total, pending, unavailable} = overallPageNumbers();
  $("pageInput").disabled = page === null;
  if (document.activeElement !== $("pageInput") || (webWindow && !editingPageNumber)) {
    $("pageInput").value = page ?? "";
  }
  $("pageTotal").textContent = pending ? "/ …" : total ? "/ " + total + (unavailable ? "+" : "") : "/ –";
  $("pageTotal").title = unavailable ? "Total for available decks" : "Total pages";
  const index = collection?.docs.indexOf(doc) ?? 0;
  $("previous").disabled = !current || (index === 0 && current.number <= 1);
  $("next").disabled = !current || (!doc.total && index >= (collection?.docs.length || 1) - 1);
  updateReadingBack();
  $("notesButton").disabled = !doc?.total;
  $("bookmarkPage").disabled = !doc?.total;
  const bookmarked = Boolean(doc?.bookmarks?.[current?.number]);
  $("bookmarkPage").setAttribute("aria-pressed", bookmarked);
  $("bookmarkPage").title = settings.pageLayout === "dual" && doc?.total
    ? (bookmarked ? "Edit bookmark for page " : "Bookmark page ") + current.number
    : bookmarked ? "Edit page bookmark" : "Bookmark this page";
  $("bookmarkPage").setAttribute("aria-label", $("bookmarkPage").title);
  $("newWindow").disabled = !doc;
  $("fit").textContent = zoom === 1 ? "Fit" : Math.round(zoom * 100) + "%";
}

function progressByDeck(docs) {
  const furthest = settings.progressMode === "cumulative"
    ? docs.findLastIndex(doc => doc.reached > 0) : -1;
  return docs.map((doc, index) => {
    if (!doc.total) return 0;
    const through = furthest < 0 ? 0 : doc.rereading || index === furthest ? Math.min(doc.reached, doc.total) :
      index < furthest ? doc.total : 0;
    return through + Object.entries(doc.pages || {}).filter(([page, [, read]]) =>
      read && Number(page) > through && Number(page) <= doc.total).length;
  });
}

function drawIndex() {
  if (!collection) return;
  const {docs} = collection;
  $("deckCount").textContent = docs.length + (docs.length === 1 ? " deck" : " decks");
  const list = $("deckList");
  const reorderable = collection.kind === "folder" && docs.length > 1;
  if (list.dataset.generation !== String(generation)) {
    list.dataset.generation = generation;
    list.classList.toggle("reorderable", reorderable);
    list.innerHTML = docs.map((doc, index) =>
      '<button type="button" class="deck" data-deck="' + index + '" title="' + html(nice(doc.title)) +
      (reorderable ? '" aria-keyshortcuts="Alt+Shift+ArrowUp Alt+Shift+ArrowDown' : '') +
      '"><span class="deck-index">' + String(index + 1).padStart(2,"0") +
      '</span><span><strong class="deck-name">' + html(nice(doc.title)) +
      '</strong><span class="deck-meta"><span>' + doc.type +
      '</span><span class="deck-pages"></span></span><span class="deck-rail"><i></i></span></span>' +
      (reorderable ? '<span class="deck-grip" aria-hidden="true" title="Drag to reorder"></span>' : '') + '</button>').join("");
  }
  const counts = progressByDeck(docs);
  for (const row of list.children) {
    const index = Number(row.dataset.deck);
    const doc = docs[index];
    const active = current?.doc === doc;
    if (active && !deckDrag?.started && !row.classList.contains("active")) row.scrollIntoView({block:"nearest"});
    row.classList.toggle("active", active);
    if (active) row.setAttribute("aria-current", "true");
    else row.removeAttribute("aria-current");
    const done = counts[index];
    row.querySelector(".deck-pages").textContent = doc.total ? done + " / " + doc.total : (doc.error ? "Unavailable" : "Loading");
    row.querySelector(".deck-rail i").style.width = doc.total ? (done / doc.total * 100) + "%" : "0%";
  }
}

function moveDeck(row, to) {
  const from = Number(row.dataset.deck);
  if (from === to) return;
  const {docs, path} = collection;
  const [doc] = docs.splice(from, 1);
  docs.splice(to, 0, doc);

  const list = $("deckList");
  const otherRows = Array.from(list.children).filter(item => item !== row);
  if (row.nextElementSibling !== (otherRows[to] || null)) list.insertBefore(row, otherRows[to] || null);
  Array.from(list.children).forEach((item, index) => {
    item.dataset.deck = index;
    item.querySelector(".deck-index").textContent = String(index + 1).padStart(2, "0");
  });
  anchorLayout(() => {
    $("pages").insertBefore(doc.section, docs[to + 1]?.section || null);
    docs.forEach((item, index) => { item.section.querySelector(".deck-divider span").textContent = "Deck " + (index + 1); });
  });
  const filenames = docs.map(item => item.filename);
  const ranks = new Map(filenames.map((name, index) => [name, index]));
  for (const tab of collectionTabs) {
    const other = tab.collection;
    if (other && other !== collection && other.path === path) {
      other.docs.sort((a, b) => (ranks.get(a.filename) ?? ranks.size) - (ranks.get(b.filename) ?? ranks.size));
    }
  }
  closeFind(false);
  drawIndex();
  drawBookmarks();
  updateHeader();
  updateProgress();
  deckOrderWrites = deckOrderWrites.then(() => call("reorder_decks", path, filenames))
    .catch(error => tell("Couldn’t save deck order. " + error.message));
}

function previewDeckDrag(autoScroll = true) {
  const {list, row, preview, pointerX, pointerY, grabX, grabY, reducedMotion} = deckDrag;
  preview.style.transform = "translate3d(" + (pointerX - grabX) + "px," + (pointerY - grabY) + "px,0)";
  const bounds = list.getBoundingClientRect();
  if (autoScroll) {
    const edge = Math.min(32, list.clientHeight / 3);
    if (pointerY < bounds.top + edge) list.scrollTop -= Math.min(18, (bounds.top + edge - pointerY) / 2);
    else if (pointerY > bounds.bottom - edge) list.scrollTop += Math.min(18, (pointerY - bounds.bottom + edge) / 2);
  }
  const y = pointerY - bounds.top + list.scrollTop;
  const middle = element => element.offsetTop + element.offsetHeight / 2;
  let before = row.nextElementSibling;
  for (let neighbor = row.previousElementSibling; neighbor && y < middle(neighbor);
       neighbor = neighbor.previousElementSibling) before = neighbor;
  if (before === row.nextElementSibling) {
    while (before && y > middle(before)) before = before.nextElementSibling;
  }
  if (before !== row.nextElementSibling) {
    const positions = reducedMotion ? [] : Array.from(list.children)
      .filter(item => item !== row).map(item => [item, item.getBoundingClientRect().top]);
    list.insertBefore(row, before);
    for (const [item, previousTop] of positions) {
      item.getAnimations().forEach(animation => animation.cancel());
      const shift = previousTop - item.getBoundingClientRect().top;
      if (shift) item.animate([{transform:"translateY(" + shift + "px)"}, {transform:"none"}],
        {duration:170, easing:"cubic-bezier(.2,.75,.25,1)"});
    }
  }
  if (autoScroll) deckDrag.frame = requestAnimationFrame(() => previewDeckDrag());
}

function finishDeckDrag(commit) {
  const drag = deckDrag;
  deckDrag = null;
  if (!drag?.started) return;
  const {list, row, preview, pointerId, frame, restoreFocus, reducedMotion} = drag;
  cancelAnimationFrame(frame);
  row.classList.remove("dragging");
  if (list.hasPointerCapture(pointerId)) list.releasePointerCapture(pointerId);
  if (commit) {
    moveDeck(row, Array.from(list.children).indexOf(row));
    row.scrollIntoView({block:"nearest"});
  } else {
    list.insertBefore(row, Array.from(list.children).filter(item => item !== row)[Number(row.dataset.deck)] || null);
  }
  if (commit && !reducedMotion) {
    const target = row.getBoundingClientRect();
    preview.animate([{transform:preview.style.transform, opacity:1},
      {transform:"translate3d(" + target.left + "px," + target.top + "px,0)", opacity:.25}],
      {duration:180, easing:"cubic-bezier(.2,.75,.25,1)"}).finished.then(() => preview.remove(), () => preview.remove());
  } else preview.remove();
  if (restoreFocus) row.focus({preventScroll:true});
}

function showSidebarView(view) {
  finishDeckDrag(false);
  closeDeckMenu();
  const bookmarks = view === "bookmarks";
  $("deckList").hidden = bookmarks;
  $("bookmarkList").hidden = !bookmarks;
  $("deckCount").hidden = bookmarks;
  $("showDecks").setAttribute("aria-pressed", !bookmarks);
  $("showBookmarks").setAttribute("aria-pressed", bookmarks);
}

function drawBookmarks() {
  const rows = collection.docs.flatMap(doc => Object.entries(doc.bookmarks || {})
    .map(([page, title]) => {
      const description = doc.bookmarkDescriptions?.[page];
      return '<div class="bookmark-entry" data-bookmark-deck="' + html(doc.filename) +
        '"><button type="button" class="deck bookmark-row" data-bookmark-page="' + page +
        '" title="' + html(description ? title + " — " + description : title) + '">' +
        icon("bookmark") + '<span><strong class="deck-name">' + html(title) + '</strong><span class="bookmark-location">' +
        html(nice(doc.title)) + ' · Page ' + page + '</span>' +
        (description ? '<span class="bookmark-description">' + html(description) + '</span>' : '') +
        '</span></button><button type="button" class="icon delete-bookmark" aria-label="' +
        html("Delete bookmark " + title) + '" title="Delete bookmark" data-remove-page="' + page +
        '">' + icon("trash") + '</button></div>';
    }));
  $("bookmarkList").innerHTML = rows.join("") ||
    '<p class="bookmark-empty">Use the bookmark button above a page to save it here.</p>';
  resizePages();
}

let bookmarkTarget;
function openBookmark() {
  if (!current?.doc.total || $("bookmarkDialog").open) return;
  const {doc, number} = current;
  const title = doc.bookmarks?.[number];
  const partner = pairedPage(doc, number);
  const alsoPage = !title && partner && !doc.bookmarks?.[partner] ? partner : null;
  bookmarkTarget = {doc, number, alsoPage};
  $("bookmarkTitle").textContent = title ? "Edit bookmark for page " + number : "Bookmark page " + number;
  $("bookmarkPairOption").hidden = !alsoPage;
  $("bookmarkPair").checked = false;
  if (alsoPage) $("bookmarkPairLabel").textContent = "Also bookmark page " + alsoPage;
  $("bookmarkName").value = title || "";
  $("bookmarkName").placeholder = "Page " + number;
  $("bookmarkDescription").value = doc.bookmarkDescriptions?.[number] || "";
  $("bookmarkRemove").hidden = !title;
  $("bookmarkDialog").showModal();
  $("bookmarkName").focus();
}

async function persistBookmark(doc, number, title, description = "", alsoPage = null) {
  const result = await save("bookmark", doc.id, number, title, description, ...(alsoPage ? [alsoPage] : []));
  doc.bookmarks ||= {};
  doc.bookmarkDescriptions ||= {};
  if (title === null) {
    delete doc.bookmarks[number];
    delete doc.bookmarkDescriptions[number];
  } else {
    doc.bookmarks[number] = title || "Page " + number;
    doc.bookmarkDescriptions[number] = description;
    if (result?.partner) {
      const [page, existingTitle, existingDescription] = result.partner;
      doc.bookmarks[page] = existingTitle;
      doc.bookmarkDescriptions[page] = existingDescription;
    }
  }
  if (collection?.docs.includes(doc)) {
    anchorLayout(() => {
      drawPageBookmark(doc, doc.sheets?.[number - 1]);
      if (result?.partner) drawPageBookmark(doc, doc.sheets?.[result.partner[0] - 1]);
    });
    drawBookmarks();
    updateHeader();
  }
  tell(title === null ? "Bookmark removed" : result?.addedPartner ? "Both pages bookmarked" : "Bookmark saved");
}

async function saveBookmark(title, description = "") {
  const {doc, number, alsoPage} = bookmarkTarget;
  const dialog = $("bookmarkDialog");
  $("bookmarkSave").disabled = $("bookmarkRemove").disabled = true;
  try {
    await persistBookmark(doc, number, title, description, title !== null && $("bookmarkPair").checked ? alsoPage : null);
    dialog.close();
  } catch {
    // The shared save handler already reports the error.
  } finally {
    $("bookmarkSave").disabled = $("bookmarkRemove").disabled = false;
  }
}

function drawCaption(doc, sheet) {
  if (!sheet) return;
  const page = Number(sheet.dataset.page);
  const done = Boolean(doc.pages?.[page]?.[1]);
  sheet.querySelector(".caption-status").textContent = done ? "Read" : "";
  const toggle = sheet.querySelector(".caption-read-toggle");
  if (toggle) {
    toggle.setAttribute("aria-pressed", done);
    toggle.setAttribute("aria-label", done ? "Mark page " + page + " unread" : "Mark page " + page + " read");
    toggle.title = done ? "Mark page unread" : "Mark page read";
  }
}

function drawPageBookmark(doc, sheet) {
  if (!sheet) return;
  const {page} = sheet.dataset;
  const title = doc.bookmarks?.[page];
  const existing = sheet.querySelector(".page-bookmark");
  if (!title) {
    existing?.remove();
    return;
  }
  const description = doc.bookmarkDescriptions?.[page];
  const marker = existing || document.createElement("aside");
  marker.className = "page-bookmark";
  marker.setAttribute("aria-label", "Bookmark for page " + page);
  if (description) marker.tabIndex = 0;
  else marker.removeAttribute("tabindex");
  marker.innerHTML = '<div class="page-bookmark-label">' + icon("bookmark") + '<span>Bookmarked</span></div>' +
    (title === "Page " + page ? "" : '<strong>' + html(title) + '</strong>') +
    (description ? '<p>' + html(description) + '</p>' : '');
  if (!existing) sheet.append(marker);
}

function completion() {
  const docs = collection?.docs || [];
  const counts = progressByDeck(docs);
  const done = counts.reduce((sum, count) => sum + count, 0);
  const total = docs.reduce((sum, doc) => sum + (doc.total || 0), 0);
  return {total, done, counts, left: Math.max(0, total - done),
          pending: docs.some(doc => !doc.total && !doc.error),
          unavailable: docs.some(doc => doc.error)};
}

function readingPace() {
  let sample = 0, timed = 0;
  for (const doc of collection.docs) {
    for (const [ms, read] of Object.values(doc.pages || {})) {
      if (read && ms >= 1000) {
        sample++;
        timed += ms;
      }
    }
  }
  return {sample, timed};
}

function scheduleReadingSync() {
  if (!collection || $("reader").hidden) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { void syncReading(); }, 350);
}

async function syncReading() {
  const open = collection;
  if (!open || $("reader").hidden) return;
  const docs = open.docs.filter(doc => doc.total);
  if (!docs.length) return;
  flushTime(true);
  const settled = writes;
  try {
    await settled;
    const updates = await call("reading_status", open.scope, docs.map(doc => [doc.id, doc.total]));
    if (open !== collection) return;
    if (settled !== writes) {
      scheduleReadingSync();
      return;
    }
    for (const doc of docs) {
      const change = updates[doc.id];
      doc.reached = change.reached;
      doc.rereading = change.rereading;
      doc.pages = change.pages;
      if (current?.doc !== doc) doc.position = change.position;
    }
    const snapshot = updates.clock;
    const wasReset = snapshot && open.clock?.epoch !== snapshot.epoch;
    let unsavedFocus = 0;
    for (const [key, record] of progressWrites) {
      if (record.scope === open.scope && docs.includes(record.doc)) {
        if (wasReset) progressWrites.delete(key);
        else {
          pageState(record.doc, record.page)[0] += record.ms;
          unsavedFocus += record.ms;
        }
      }
    }
    if (snapshot) {
      open.clock = snapshot;
      if (wasReset) {
        open.clockCheckpoint = Date.now();
        open.estimate = null;
        visitMillis = 0;
      }
      sessionStart = open.clockCheckpoint - snapshot.elapsed;
      sessionFocus = snapshot.focused + unsavedFocus;
    }
    for (const doc of docs) doc.sheets.forEach(sheet => drawCaption(doc, sheet));
    drawIndex();
    updateHeader();
    updateProgress();
  } catch {
    // The next focus change or pop-out close will retry.
  }
}

function updateProgress() {
  if (!collection) return;
  const stats = collection.progressSnapshot = completion();
  const {total, done, counts, left, pending, unavailable} = stats;
  const percent = total ? (left === 0 && !pending && !unavailable ? 100 : Math.min(99, Math.floor(done / total * 100))) : 0;
  const deckNumber = current ? collection.docs.indexOf(current.doc) + 1 : 1;
  const deckLabel = "Deck " + deckNumber + " of " + collection.docs.length;
  const motivation = pending ? "Loading decks" : unavailable ? "Some decks couldn’t open" :
    percent === 100 ? "Study session complete" : percent >= 75 ? "On the home stretch" :
    percent >= 50 ? "Halfway there" : percent >= 25 ? "Finding your rhythm" :
    done ? "One page at a time" : "Ready when you are";
  $("progressPercent").textContent = pending ? "…" : percent + "%";
  $("motivation").textContent = deckLabel + " · " + motivation;
  $("remaining").textContent = pending ? done + " counted" : left + " left";
  $("progressPill").setAttribute("aria-label", percent + " percent complete. " + deckLabel + ". " + left + " pages left. Session clock.");
  $("totalRail").innerHTML = collection.docs.map((doc, index) => {
    const fill = doc.total ? counts[index] / doc.total * 100 : 0;
    return '<span class="segment' + (current?.doc === doc ? ' current' : '') +
      '" style="flex-grow:' + (doc.total || 3) + '"><i style="width:' + fill + '%"></i></span>';
  }).join("");
  updateClocks();
}

function formatTime(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return hours ? hours + "h " + minutes + "m" :
    minutes ? minutes + "m " + (seconds % 60) + "s" : seconds + "s";
}

function setStudyText(id, value) {
  const element = $(id);
  if (element.textContent !== value) element.textContent = value;
}

function studyElapsed() {
  if (sessionStart === null) return 0;
  const end = activeTab?.studyPaused ? collection.clockCheckpoint : Date.now();
  return end - sessionStart;
}

function updateStudyPauseButton() {
  syncStudyPausedDialog();
  const paused = Boolean(activeTab?.studyPaused);
  const button = $("pauseStudy");
  const progressButton = $("pauseStudyProgress");
  button.disabled = progressButton.disabled = !collection;
  const label = paused ? "Resume session clock" : "Pause session clock";
  setStudyText("pauseStudyProgress", label);
  const title = paused ? "Resume the session clock when you’re back." :
    "Pause the session clock when you step away. Time away won’t count.";
  if (button.title === title && $("pauseStudyIcon").firstElementChild) return;
  button.title = title;
  progressButton.title = title;
  button.setAttribute("aria-label", "AFK · " + label);
  button.classList.toggle("study-paused", paused);
  buttonIcon("pauseStudyIcon", paused ? "play" : "pause");
}

function syncStudyPausedDialog() {
  const dialog = $("studyPausedDialog");
  const show = Boolean(collection && activeTab?.studyPaused && !$("reader").hidden);
  if (show && !dialog.open) {
    setFocusTimerOpen(false, true);
    closeSpotifyStatus();
    closeSpotifyPlayback();
    dialog.showModal();
  } else if (!show && dialog.open) {
    dialog.close();
  }
}

$("studyPausedDialog").addEventListener("cancel", event => event.preventDefault());
function toggleStudyPause() {
  if (!collection || resettingClock) return;
  if (activeTab.studyPaused) {
    const elapsed = studyElapsed();
    collection.clockCheckpoint = Date.now();
    sessionStart = collection.clockCheckpoint - elapsed;
    activeTab.studyPaused = false;
  } else {
    clock();
    flushTime(true);
    activeTab.studyPaused = true;
  }
  lastTick = performance.now();
  updateStudyPauseButton();
  updateClocks(true);
}
$("pauseStudy").onclick = $("pauseStudyProgress").onclick = $("unpauseSession").onclick = toggleStudyPause;

function updateClocks(forceEstimate = false) {
  if (!collection || document.hidden || $("reader").hidden) return;
  const detailsOpen = !$("progressDetails").hidden && !controlsHidden;
  const elapsed = studyElapsed();
  if (detailsOpen) {
    setStudyText("pageClock", formatTime(current?.doc.pages?.[current.number]?.[0] || 0) +
      (focused && ready && !activeTab?.studyPaused ? "" : " · paused"));
    setStudyText("focusClock", formatTime(sessionFocus));
    setStudyText("elapsedClock", formatTime(elapsed));
  }
  const {left, pending, unavailable} = collection.progressSnapshot || completion();
  let estimate, hint;
  if (pending) {
    estimate = "Counting pages…";
    hint = "Folio is loading the page counts.";
  } else if (unavailable) {
    estimate = "A deck is unavailable";
    hint = "Retry the unavailable deck to estimate the entire folder.";
  } else if (left === 0) {
    estimate = "Complete";
    hint = "You’ve reached the end of your study plan.";
  } else {
    const interval = detailsOpen ? liveEstimateRefreshMs : estimateRefreshMs;
    ({estimate, hint} = getCompletionEstimate(left, elapsed, interval, forceEstimate));
  }
  if (detailsOpen) {
    setStudyText("estimate", estimate);
    setStudyText("estimateHint", activeTab?.studyPaused ? "Session clock paused. Break time is excluded." : hint);
  }
}

function getCompletionEstimate(left, elapsed, interval, force) {
  const now = performance.now();
  const cached = collection.estimate;
  if (!force && cached && now - cached.updatedAt < interval) return cached;
  const {sample, timed} = readingPace();
  const ratio = elapsed ? Math.min(1, sessionFocus / elapsed) : 0;
  let estimate = "Reading pace needed";
  let hint = "Time counts while a rendered page is in focus. Spend time on two pages for an estimate.";
  if (sample >= 2 && ratio > 0 && sessionFocus >= 1000) {
    const active = timed / sample * left;
    estimate = "≈ " + formatTime(active / ratio);
    hint = "About " + formatTime(active) + " of focused reading at your pace. The estimate includes time away.";
  }
  return (collection.estimate = {estimate, hint, updatedAt:now});
}

function makeTimeKey(scope, doc, page, epoch) {
  return JSON.stringify([scope, doc.id, page, epoch]);
}

function clock() {
  const now = performance.now();
  const delta = Math.min(1500, Math.max(0, Math.round(now - lastTick)));
  lastTick = now;
  if (resettingClock || activeTab?.studyPaused || !focused || document.hidden || $("reader").hidden || !ready || !current?.doc.total ||
      document.querySelector?.("dialog[open]")) return;
  const {doc, number} = current;
  const {scope} = collection;
  const epoch = collection.clock?.epoch;
  const key = makeTimeKey(scope, doc, number, epoch);
  const record = progressWrites.get(key) || {scope, doc, page:number, epoch, ms:0};
  record.ms += delta;
  progressWrites.set(key, record);
  pageState(doc, number)[0] += delta;
  sessionFocus += delta;
  visitMillis += delta;
  if (visitMillis >= readingThreshold && !suppressAutoRead && !pageState(doc, number)[1]) {
    setDone(true);
  }
}

function flushStudyClock(force, send = save) {
  if (resettingClock || activeTab?.studyPaused || !collection?.clock || $("reader").hidden) return;
  const now = Date.now();
  const start = collection.clockCheckpoint;
  if (now <= start || (!force && now - start < 15000)) return;
  collection.clockCheckpoint = now;
  send("write_clock", collection.scope, start, now, collection.clock.epoch).catch(() => {});
}

function flushTime(forceClock = false) {
  flushStudyClock(forceClock);
  for (const [key, record] of progressWrites) {
    if (!record.ms) continue;
    progressWrites.delete(key);
    save("progress", record.doc.id, record.page, record.ms, null, record.scope, record.epoch).catch(() => {
      const pending = progressWrites.get(key);
      if (pending) pending.ms += record.ms;
      else progressWrites.set(key, record);
    });
  }
}

async function resetStudyClock() {
  const open = collection;
  if (!open || resettingClock) return;
  const confirm = $("confirmResetClock");
  flushTime(true);
  confirm.disabled = resettingClock = true;
  try {
    const snapshot = await save("reset_clock", open.scope);
    open.clock = snapshot;
    open.estimate = null;
    for (const doc of open.docs) {
      for (const page of Object.values(doc.pages || {})) page[0] = 0;
    }
    if (collection === open) {
      sessionStart = open.clockCheckpoint = Date.now();
      sessionFocus = visitMillis = 0;
      lastTick = performance.now();
    }
    readingUpdates?.postMessage(open.scope);
    $("resetClockDialog").close();
    updateClocks(true);
  } catch {
    // The shared save handler already reports the error.
  } finally {
    confirm.disabled = resettingClock = false;
  }
}

let progressResetTarget;
function openProgressReset(deck = null) {
  if (!collection || resettingClock) return;
  progressResetTarget = {open:collection, deck};
  const title = collection.title || (collection.kind === "folder" ? "this folder" : "this document");
  $("resetProgressMessage").textContent = deck
    ? "Clear the reading progress for “" + nice(deck.title) + "” and start again at page 1?"
    : "Clear the pages marked read and cumulative progress for “" + title + "”?";
  $("resetProgressDetails").textContent = deck
    ? "Your study time, bookmarks, and notes are kept."
    : "Your reading position, study time, bookmarks, and notes are kept.";
  $("confirmResetProgress").textContent = deck ? "Reset deck progress" : "Reset progress";
  $("resetProgressDialog").showModal();
}

async function resetReadingProgress() {
  const {open, deck} = progressResetTarget;
  const confirm = $("confirmResetProgress");
  const cancel = $("cancelResetProgress");
  if (!open || confirm.disabled) return;
  confirm.disabled = cancel.disabled = true;
  try {
    if (deck) {
      await deck.loading;
      await save("reset_deck_progress", open.scope, deck.id);
    } else {
      await save("reset_progress", open.scope, true);
    }
    for (const tab of collectionTabs) {
      const item = tab.collection;
      if (item?.scope !== open.scope) continue;
      item.estimate = null;
      for (const doc of item.docs) {
        if (deck && deck.id !== doc.id) continue;
        doc.reached = 0;
        doc.rereading = Boolean(deck);
        for (const page of Object.values(doc.pages || {})) page[1] = false;
        if (deck) doc.position = 1;
        if (item === collection) doc.sheets.forEach(sheet => drawCaption(doc, sheet));
      }
      if (deck && tab.view?.current.doc.id === deck.id) {
        tab.view.current = {...tab.view.current, number:1};
        tab.view.offset = null;
        tab.view.visitMillis = 0;
        tab.view.suppressAutoRead = true;
      }
    }
    if (collection?.scope === open.scope) {
      if (current && (!deck || current.doc.id === deck.id)) {
        if (deck && current.doc.total) jumpTo(current.doc, 1, false);
        visitMillis = 0;
        suppressAutoRead = true;
      }
      drawIndex();
      updateHeader();
      updateProgress();
    }
    readingUpdates?.postMessage(open.scope);
    $("resetProgressDialog").close();
    tell(deck ? "Deck progress reset" : "Reading progress reset");
  } catch {
    // The shared save handler already reports the error.
  } finally {
    confirm.disabled = cancel.disabled = false;
  }
}

function setDone(done, manual = false, doc = current?.doc, number = current?.number) {
  if (!doc || !number) return;
  const state = pageState(doc, number);
  if (state[1] === done) return;
  if (!done && manual && current?.doc === doc && current.number === number) suppressAutoRead = true;
  state[1] = done;
  flushTime();
  save("progress", doc.id, number, 0, done, collection.scope).catch(() => {
    if (pageState(doc, number)[1] === done) pageState(doc, number)[1] = !done;
    drawCaption(doc, doc.sheets[number - 1]);
    drawIndex();
    updateHeader();
    updateProgress();
  });
  drawCaption(doc, doc.sheets[number - 1]);
  drawIndex();
  updateHeader();
  updateProgress();
}

function setProgressOpen(open) {
  $("progressDetails").hidden = !open;
  $("progressPill").setAttribute("aria-expanded", open);
  $("progressDock").classList.toggle("expanded", open);
  if (open) updateClocks(true);
}

let controlsHidden = false;
let controlsHintTimer;
let headerCollapsed = false;

function setHeaderCollapsed(collapsed) {
  setFocusTimerOpen(false, true);
  closeSpotifyStatus();
  closeSpotifyPlayback();
  headerCollapsed = collapsed;
  anchorLayout(() => {
    document.body.classList.toggle("collapsed-header", collapsed);
    $("expandHeader").hidden = !collapsed;
    $("spotifyToolbarSlot").hidden = !collapsed;
    $(collapsed ? "spotifyToolbarSlot" : "spotifyHeaderSlot").append($("spotifyWidget"));
    $("compactSidebarButton").hidden = !collapsed;
  });
  if (!$("reader").hidden) $(collapsed ? "expandHeader" : "collapseHeader").focus({preventScroll:true});
}

function setControlsHidden(hidden) {
  if (hidden) {
    setDrawing(false);
    setFocusTimerOpen(false, true);
    closeFind(false);
    closeSpotifyStatus();
    closeSpotifyPlayback();
  }
  controlsHidden = hidden;
  updateFocusMusic();
  syncSpotifyVisibility();
  clearSelection();
  anchorLayout(() => {
    document.body.classList.toggle("hide-controls", hidden);
    resizePages();
  });
  const hint = $("controlsHint");
  const exitButton = $("focusExit");
  exitButton.hidden = !hidden;
  exitButton.title = touchWeb?.matches ? "Exit slide-only view" : "Exit slide-only view (Esc)";
  clearTimeout(controlsHintTimer);
  hint.hidden = !hidden || touchWeb?.matches;
  if (!hint.hidden) controlsHintTimer = setTimeout(() => { hint.hidden = true; }, 3000);
  if (hidden) {
    $("scroll").focus({preventScroll:true});
  } else if (!$("reader").hidden) {
    $(headerCollapsed ? "expandHeader" : "hideUiButton").focus({preventScroll:true});
  }
}

function updateFullscreenButton() {
  const full = Boolean(document.fullscreenElement);
  const button = $("fullscreenButton");
  buttonIcon("fullscreenButton", full ? "exitFullscreen" : "fullscreen");
  button.setAttribute("aria-pressed", full);
  button.setAttribute("aria-label", full ? "Exit full screen" : "Full screen");
  button.title = full ? "Exit full screen (F)" : "Full screen (F)";
}

async function toggleFullscreen() {
  if (webWindow && (touchWeb.matches || !document.fullscreenEnabled)) {
    setControlsHidden(!controlsHidden);
    return;
  }
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    tell("This window couldn’t switch to full screen.");
  }
}

function setRect(element, [x,y,w,h]) {
  element.style.left = (x * 100) + "%";
  element.style.top = (y * 100) + "%";
  element.style.width = (w * 100) + "%";
  element.style.height = (h * 100) + "%";
}

const findLimit = 1000;
let findTimer, findRequest = 0, findQuery = "", findResults = [], findIndex = -1;
let finding = false, findPartial = false, findLimited = false;
let findReveal, findReturnSaved = false;

function openFind() {
  if (!collection || $("reader").hidden) return;
  if (controlsHidden) setControlsHidden(false);
  anchorLayout(() => { $("findBar").hidden = false; });
  $("findButton").setAttribute("aria-expanded", true);
  $("findInput").focus();
  $("findInput").select();
}

function closeFind(restoreFocus = true) {
  if ($("findBar").hidden) return;
  anchorLayout(() => { $("findBar").hidden = true; });
  $("findButton").setAttribute("aria-expanded", false);
  $("findInput").value = "";
  resetFind();
  if (restoreFocus) $("scroll").focus({preventScroll:true});
}

function resetFind(query = "") {
  clearTimeout(findTimer);
  findTimer = undefined;
  findRequest += 1;
  findQuery = query;
  findResults = [];
  findIndex = -1;
  findReveal = null;
  findReturnSaved = false;
  finding = Boolean(query);
  findPartial = findLimited = false;
  refreshFind();
}

function normalizeFind(text) {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

function refreshFind() {
  const count = findResults.length;
  const note = findLimited ? " · limit reached" : findPartial ? " · some decks skipped" : "";
  $("findStatus").textContent = count ? (findIndex + 1) + " / " + count + (finding ? "…" : note) :
    finding ? "Searching…" : findQuery ? "No matches" + note : "";
  $("findPrevious").disabled = $("findNext").disabled = !count;
  loaded.forEach(drawFindMarks);
}

async function findInCollection(request) {
  const docs = collection?.docs || [];
  for (const doc of docs) {
    const remaining = findLimit - findResults.length;
    try {
      const result = await call("find_text", doc.id, findQuery, Math.max(1, remaining));
      if (request !== findRequest) return;
      for (const [page, count] of result.pages) {
        for (let occurrence = 0; occurrence < count && findResults.length < findLimit; occurrence++) {
          findResults.push({doc, page, occurrence});
        }
      }
      if (findIndex < 0 && findResults.length) selectFind(0);
      if (result.limited || !remaining && result.pages.length) {
        findLimited = true;
        break;
      }
    } catch {
      if (request !== findRequest) return;
      findPartial = true;
    }
    refreshFind();
  }
  finding = false;
  refreshFind();
}

function selectFind(index) {
  if (!findResults.length) return;
  findIndex = (index + findResults.length) % findResults.length;
  const match = findReveal = findResults[findIndex];
  const intention = ++deckIntention;
  refreshFind();
  void ensureMetadata(match.doc).then(() => {
    if (intention !== deckIntention || findReveal !== match || !match.doc.total || $("reader").hidden) return;
    if (!findReturnSaved) {
      const origin = readingLocation();
      rememberReadingLocation(origin);
      findReturnSaved = Boolean(origin);
    }
    jumpTo(match.doc, match.page);
    revealFindMatch(match.doc.sheets[match.page - 1]);
    updateReadingBack();
  });
}

function revealFindMatch(sheet) {
  if (!findReveal || !sheet?.rendered || findReveal.doc !== current?.doc ||
      findReveal.page !== current.number || findReveal.doc.sheets[findReveal.page - 1] !== sheet) return;
  findReveal = null;
  const target = sheet.querySelector(".find-current");
  if (!target) return;
  const scroll = $("scroll");
  const bounds = scroll.getBoundingClientRect();
  const hit = target.getBoundingClientRect();
  if (hit.top < bounds.top || hit.bottom > bounds.bottom) {
    scroll.scrollTop += hit.top - bounds.top - bounds.height * .4;
  }
  if (hit.left < bounds.left || hit.right > bounds.right) {
    scroll.scrollLeft += hit.left - bounds.left - bounds.width * .4;
  }
  holdReadingScroll(150);
}

function drawFindMarks(sheet) {
  if (!sheet.words) return;
  const words = sheet.querySelectorAll(".word");
  words.forEach(word => word.classList.remove("find-match", "find-current"));
  if (!findQuery) return;
  const active = findResults[findIndex];
  const currentMatch = active?.doc.sheets[active.page - 1] === sheet ? active.occurrence : -1;
  let text = "";
  const ranges = sheet.words.map(([word]) => {
    if (text) text += " ";
    const start = text.length;
    text += normalizeFind(word);
    return [start, text.length];
  });
  let from = 0, word = 0, occurrence = 0, match;
  while ((match = text.indexOf(findQuery, from)) >= 0) {
    from = match + findQuery.length;
    while (word < ranges.length && ranges[word][1] <= match) word++;
    for (let index = word; index < ranges.length && ranges[index][0] < from; index++) {
      words[index]?.classList.add("find-match");
      if (occurrence === currentMatch) words[index]?.classList.add("find-current");
    }
    occurrence++;
  }
}

$("findButton").onclick = openFind;
$("findPrevious").onclick = () => selectFind(findIndex - 1);
$("findNext").onclick = () => selectFind(findIndex + 1);
$("findClose").onclick = () => closeFind();
$("findInput").addEventListener("input", event => {
  if (event.isComposing) return;
  const query = normalizeFind(event.target.value);
  if (query === findQuery) return;
  resetFind(query);
  if (query) {
    const request = findRequest;
    findTimer = setTimeout(() => {
      findTimer = undefined;
      if (request === findRequest) void findInCollection(request);
    }, 240);
  }
});
$("findBar").onsubmit = event => event.preventDefault();
$("findInput").addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.isComposing) return;
  event.preventDefault();
  if (findTimer !== undefined) {
    clearTimeout(findTimer);
    findTimer = undefined;
    void findInCollection(findRequest);
  } else {
    selectFind(findIndex + (event.shiftKey ? -1 : 1));
  }
});

const svgNamespace = "http://www.w3.org/2000/svg";
const drawInks = ["adaptive", "blue", "red", "gold", "lime", "violet", "aqua", "amber"];
const drawSizes = {pen:4, highlighter:16, eraser:28};
const drawColorNames = {lime:["Lime","Indigo"], violet:["Violet","Leaf green"],
  aqua:["Aqua","Brick red"], amber:["Amber","Cobalt"]};

function inkSize(stroke) {
  return Number.isInteger(stroke.size) ? between(stroke.size, 1, 64) : drawSizes[stroke.tool] || drawSizes.pen;
}

function noteInMargin(note) {
  const inMargin = note.showInNotes ?? settings.highlightsInNotes;
  return !note.stroke && (note.annotate || note.body || note.image || inMargin);
}

function drawingOnPage() {
  const notes = current?.doc.notes || [];
  for (let index = notes.length - 1; index >= 0; index--) {
    const note = notes[index];
    if (note.page === current.number &&
        (note.stroke || note.ink && note.rects.length && !note.annotate && !note.body)) return note;
  }
  return null;
}

function setDrawSettings(open) {
  $("drawSettings").hidden = !open;
  $("drawSettingsToggle").setAttribute("aria-expanded", open);
  if (open) $("handsDrawing").focus({preventScroll:true});
}

function setDrawing(active) {
  if (active) {
    if (!current) return;
    stopDiagramCapture();
    clearSelection();
  } else {
    finishInk(false);
    setDrawSettings(false);
    endBrushDrag();
  }
  drawOpen = active;
  placeDrawTools();
  const toggle = $("drawToggle");
  const label = active ? "Close Draw" : "Draw";
  buttonIcon("drawToggle", active ? "close" : "inkPen");
  toggle.setAttribute("aria-expanded", active);
  toggle.setAttribute("aria-label", label);
  toggle.title = active ? label : "Draw on slides";
  if (webWindow) toggle.dataset.phoneLabel = label;
  $("drawTools").hidden = !active;
  syncDrawingControls();
}

function placeDrawTools() {
  const tools = $("drawTools");
  const toggle = $("drawToggle");
  const inline = !phoneViewport?.matches;
  if (inline && tools.previousElementSibling !== toggle) toggle.after(tools);
  if (!inline && tools.nextElementSibling !== $("findBar")) $("findBar").before(tools);
  tools.classList.toggle("inline-draw-tools", inline);
  $("closeDraw").hidden = inline;
  toggle.closest(".toolbar").classList.toggle("drawing-inline", inline && drawOpen);
}

function syncDrawingControls() {
  $("pages").classList.toggle("drawing", drawOpen);
  $("pages").classList.toggle("drawing-hands", drawOpen && settings.handsDrawing);
  $("handsDrawing").checked = $("settingsHandsDrawing").checked = settings.handsDrawing;
  $("eraserMode").value = $("settingsEraserMode").value = settings.eraserMode;
  $("eraseTextHighlights").checked = $("settingsEraseTextHighlights").checked = settings.eraseTextHighlights;
  $("highlightsInNotes").checked = $("drawHighlightsInNotes").checked = settings.highlightsInNotes;
  const size = $("drawSize");
  size.disabled = drawTool === "text";
  size.min = 1;
  size.value = settings.drawSizes?.[drawTool] ?? drawSizes[drawTool] ?? drawSizes.pen;
  const exact = $("drawSizeValue");
  const toolChanged = exact.dataset.tool !== drawTool;
  exact.dataset.tool = drawTool;
  exact.disabled = size.disabled;
  exact.min = size.min;
  reflectBrushSize(toolChanged);
  $("undoDrawing").disabled = !drawingOnPage();
  $("drawTools").querySelectorAll("[data-draw-tool],button[data-ink]").forEach(button => {
    button.setAttribute("aria-pressed", button.dataset.drawTool === drawTool || button.dataset.ink === drawInk);
  });
}

function inkHeight(face) {
  const [width, height] = face.style.getPropertyValue("--ratio").split("/").map(Number);
  return width > 0 && height > 0 ? 1000 * height / width : 1000;
}

function inkLayer(sheet) {
  const face = sheet.firstElementChild;
  let layer = face.querySelector(".draw-layer");
  if (!layer) {
    layer = document.createElementNS(svgNamespace, "svg");
    layer.setAttribute("class", "draw-layer");
    layer.setAttribute("aria-hidden", "true");
    layer.setAttribute("preserveAspectRatio", "none");
    layer.setAttribute("shape-rendering", "geometricPrecision");
    const content = document.createElementNS(svgNamespace, "g");
    content.setAttribute("class", "draw-content");
    layer.append(content);
    face.append(layer);
  }
  const height = inkHeight(face);
  layer.setAttribute("viewBox", "0 0 1000 " + height);
  return {layer, height, content:layer.querySelector(".draw-content") || layer};
}

const inkPosition = ([x,y], height) => (x * 1000).toFixed(4) + " " + (y * height).toFixed(4);

function inkPath(points, height, linear) {
  const position = point => inkPosition(point, height);
  let path = "M" + position(points[0]);
  inkSegments(points, (start, control, end) => {
    path += control ? "Q" + position(control) + " " + position(end) : "L" + position(end);
  }, linear);
  return path;
}

function createInkMask(layer, target, bounds) {
  const mask = document.createElementNS(svgNamespace, "mask");
  mask.id = "ink-mask-" + annotationId();
  mask.setAttribute("maskUnits", "userSpaceOnUse");
  mask.setAttribute("mask-type", "luminance");
  const visible = document.createElementNS(svgNamespace, "rect");
  for (const [name, value] of Object.entries(bounds)) {
    mask.setAttribute(name, value);
    visible.setAttribute(name, value);
  }
  visible.setAttribute("fill", "white");
  mask.append(visible);
  layer.append(mask);
  target.setAttribute("mask", "url(#" + mask.id + ")");
  return mask;
}

function addEraserPath(mask, cut, height) {
  const path = document.createElementNS(svgNamespace, "path");
  path.setAttribute("d", inkPath(cut.points, height, cut.linear));
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "black");
  path.setAttribute("stroke-width", cut.size);
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  mask.append(path);
  return path;
}

function maskErasedInk(layer, group, stroke, height) {
  const xs = stroke.points.map(point => point[0] * 1000);
  const ys = stroke.points.map(point => point[1] * height);
  const padding = inkSize(stroke) / 2 + 2;
  const bounds = {
    x: Math.min(...xs) - padding, y: Math.min(...ys) - padding,
    width: Math.max(...xs) - Math.min(...xs) + 2 * padding,
    height: Math.max(...ys) - Math.min(...ys) + 2 * padding
  };
  const mask = createInkMask(layer, group, bounds);
  for (const cut of stroke.cuts) addEraserPath(mask, cut, height);
}

function previewEraserMask(gesture) {
  const {layer, content, height} = inkLayer(gesture.sheet);
  const mask = createInkMask(layer, content, {x:0, y:0, width:1000, height});
  gesture.mask = mask;
  gesture.eraserPath = addEraserPath(mask, gesture.stroke, height);
  gesture.height = height;
}

function paintInk(sheet, stroke, group) {
  const {layer, height, content} = inkLayer(sheet);
  if (!group) {
    group = document.createElementNS(svgNamespace, "g");
    group.setAttribute("class", "draw-ink");
    group.dataset.ink = drawInks.includes(stroke.ink) ? stroke.ink : "adaptive";
    const layers = {
      pen:["pen-stroke"],
      highlighter:["highlighter-outline", "highlighter-stroke"]
    }[stroke.tool];
    for (const name of layers) {
      const path = document.createElementNS(svgNamespace, "path");
      path.setAttribute("class", name);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      group.append(path);
    }
  }
  // Reattach the preview if an annotation refresh rebuilt the overlay mid-stroke.
  if (group.parentNode !== content) content.append(group);
  group.style.setProperty("--stroke-size", inkSize(stroke));
  const path = inkPath(stroke.points, height, stroke.linear);
  for (const part of group.children) part.setAttribute("d", path);
  if (stroke.cuts?.length) maskErasedInk(layer, group, stroke, height);
  return group;
}

function inkPoint(bounds, event) {
  return [between((event.clientX - bounds.left) / bounds.width, 0, 1),
          between((event.clientY - bounds.top) / bounds.height, 0, 1)];
}

function inkSamples(event) {
  const samples = event.getCoalescedEvents?.();
  return samples?.length ? samples : [event];
}

function appendInk(event, gesture, isFinal = false) {
  const {stroke, bounds, height} = gesture;
  if (gesture.mask && !gesture.mask.isConnected) previewEraserMask(gesture);
  if (gesture.preview && !gesture.preview.isConnected) {
    inkLayer(gesture.sheet).content.append(gesture.preview);
  }
  const paths = gesture.eraserPath ? [gesture.eraserPath] : gesture.preview.children;
  const chunkPen = stroke.linear && stroke.tool === "pen";
  const points = stroke.points;
  const previousLength = points.length;
  const samples = inkSamples(event);
  if (stroke.linear) {
    for (const sample of samples) {
      if (points.length >= 4000) break;
      const point = inkPoint(bounds, sample).map(value => Math.round(value * 10000) / 10000);
      const [x,y] = points[points.length - 1];
      if (x === point[0] && y === point[1]) continue;
      // Keep the live SVG edit small even when a stroke has thousands of samples.
      if (chunkPen && points.length % 64 === 0) {
        const path = gesture.preview.lastElementChild;
        path.setAttribute("d", gesture.pathData);
        gesture.preview.append(path.cloneNode(false));
        gesture.pathData = "M" + inkPosition([x, y], height);
      }
      points.push(point);
      gesture.pathData += "L" + inkPosition(point, height);
    }
  } else {
    const baseThreshold = gesture.pointerType === "pen" ? .25 / (window.devicePixelRatio || 1) : 2.5;
    for (let index = 0; index < samples.length; index++) {
      if (points.length >= 4000) break;
      const point = inkPoint(bounds, samples[index]);
      const [x,y] = points[points.length - 1];
      const threshold = isFinal && index === samples.length - 1 ? .5 : baseThreshold;
      if (Math.hypot((point[0] - x) * bounds.width, (point[1] - y) * bounds.height) < threshold) continue;
      if (points.length >= 2) {
        const mid = [(x + point[0]) / 2, (y + point[1]) / 2];
        gesture.settledPath += "Q" + inkPosition([x, y], height) + " " + inkPosition(mid, height);
      }
      points.push(point);
      gesture.pathData = gesture.settledPath + "L" + inkPosition(point, height);
    }
  }
  if (points.length !== previousLength) {
    if (chunkPen) gesture.preview.lastElementChild.setAttribute("d", gesture.pathData);
    else for (const path of paths) path.setAttribute("d", gesture.pathData);
  }
}

function eraserObjects(doc, sheet) {
  const elements = new Map();
  for (const element of sheet.querySelectorAll(".draw-ink[data-stroke-id], [data-mark]")) {
    const id = element.dataset.strokeId || element.dataset.mark;
    if (!elements.has(id)) elements.set(id, []);
    elements.get(id).push(element);
  }
  return doc.notes.filter(note => elements.has(note.id) &&
    (note.stroke || settings.eraseTextHighlights && overlapsHighlight(note, sheet))).map(note => {
    const marks = elements.get(note.id);
    return {note, marks, paths:note.stroke ? marks[0].querySelectorAll("path") : null};
  });
}

function hitEraserObjects(event, gesture) {
  const {bounds, height, objects, objectHits} = gesture;
  for (const sample of inkSamples(event)) {
    const x = (sample.clientX - bounds.left) / bounds.width;
    const y = (sample.clientY - bounds.top) / bounds.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) continue;
    const point = new DOMPoint(x * 1000, y * height);
    for (const {note, marks, paths} of objects) {
      if (objectHits.has(note)) continue;
      const hit = paths ? Array.from(paths).some(path => path.isPointInStroke(point)) :
        note.rects.some(([left, top, width, lineHeight]) =>
          x >= left && x <= left + width && y >= top && y <= top + lineHeight);
      if (!hit) continue;
      objectHits.add(note);
      if (note.stroke || !hasLinkedNote(note)) {
        for (const mark of marks) mark.style.visibility = "hidden";
      }
    }
  }
}

function updateInk(event, isFinal = false) {
  const {sheet, text} = activeInk;
  if (text) {
    const index = closestWord(text.layer, sheet.words, event.clientX, event.clientY);
    if (index !== null) {
      text.end = index;
      selection = selectWords(text);
    }
    return;
  }
  if (activeInk.objectHits) {
    hitEraserObjects(event, activeInk);
    return;
  }
  appendInk(event, activeInk, isFinal);
}

function inkSegments(points, visit, linear) {
  if (linear && points.length > 1) {
    for (let index = 1; index < points.length; index++) visit(points[index - 1], null, points[index]);
    return;
  }
  let start = points[0];
  for (let index = 1; index < points.length - 1; index++) {
    const control = points[index];
    const [x,y] = points[index + 1];
    const end = [(control[0] + x) / 2, (control[1] + y) / 2];
    visit(start, control, end);
    start = end;
  }
  visit(start, null, points[points.length - 1]);
}

function sampleInk(points, aspect, step, visit, linear) {
  const distance = ([x,y], [otherX,otherY]) => Math.hypot(x - otherX, (y - otherY) * aspect);
  visit(points[0]);
  inkSegments(points, (start, control, end) => {
    const length = control ? distance(start, control) + distance(control, end) : distance(start, end);
    const steps = Math.ceil(length / step);
    for (let part = 1; part <= steps; part++) {
      const t = part / steps;
      const u = 1 - t;
      visit(start.map((value, i) => control
        ? u * u * value + 2 * t * u * control[i] + t * t * end[i]
        : u * value + t * end[i]));
    }
  }, linear);
}

function makeInkEraser(points, aspect, radius, linear) {
  const cellSize = radius + .033;
  const cells = new Map();
  const key = (x,y) => x + "," + y;
  sampleInk(points, aspect, radius / 2, ([x,y]) => {
    const id = key(Math.floor(x / cellSize), Math.floor(y * aspect / cellSize));
    if (!cells.has(id)) cells.set(id, []);
    cells.get(id).push([x, y * aspect]);
  }, linear);
  return ([x,y], padding = 0) => {
    y *= aspect;
    const ix = Math.floor(x / cellSize), iy = Math.floor(y / cellSize);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (cells.get(key(ix + dx, iy + dy))?.some(([px,py]) => Math.hypot(px - x, py - y) <= radius + padding)) return true;
    }
    return false;
  };
}

function eraseInkPlan(doc, sheet, {points, size, linear}) {
  const bounds = sheet.firstElementChild.getBoundingClientRect();
  const aspect = bounds.height / bounds.width;
  const radius = size / 2000;
  const isErased = makeInkEraser(points, aspect, radius, linear);
  const cut = {points, size, ...(linear ? {linear} : {})};
  const next = [];
  const linked = new Map();
  const deleted = [];
  const updatedNotes = [];
  for (const note of doc.notes) {
    const erasableHighlight = settings.eraseTextHighlights && overlapsHighlight(note, sheet);
    if (note.page !== Number(sheet.dataset.page) || (!note.stroke && !erasableHighlight)) {
      next.push(note);
      continue;
    }
    if (!note.stroke) {
      let hit = false;
      sampleInk(points, aspect, radius / 2, ([x,y]) => {
        if (note.rects.some(([l,t,w,h]) => Math.hypot(
          Math.max(l - x, x - l - w, 0), Math.max(t - y, y - t - h, 0) * aspect) <= radius)) hit = true;
      }, linear);
      if (hit && settings.eraserMode !== "object") {
        const updated = {...note, highlightCuts:[...(note.highlightCuts || []), cut]};
        next.push(updated);
        updatedNotes.push(updated);
      } else if (hit && hasLinkedNote(note)) {
        linked.set(note, []);
        next.push(note);
      } else if (hit) deleted.push(note.id);
      else next.push(note);
      continue;
    }
    const {stroke} = note;
    const padding = (inkSize(stroke) + (stroke.tool === "highlighter" ? 1.5 : 0)) / 2000;
    let hit = false;
    sampleInk(stroke.points, aspect, radius / 2, point => {
      if (!hit && isErased(point, padding)) hit = true;
    }, stroke.linear);
    if (!hit) next.push(note);
    else if (settings.eraserMode === "object") deleted.push(note.id);
    else {
      const masked = {...note, stroke:{...stroke, cuts:[...(stroke.cuts || []), cut]}};
      next.push(masked);
      updatedNotes.push(masked);
    }
  }
  return {next, linked, deleted, updatedNotes};
}

function eraseInk(doc, sheet, stroke, objectHits) {
  const plan = objectHits ? {next:[], linked:new Map(), deleted:[], updatedNotes:[]} : eraseInkPlan(doc, sheet, stroke);
  const {next, linked, deleted, updatedNotes} = plan;
  if (objectHits) {
    for (const note of doc.notes) {
      if (!objectHits.has(note)) next.push(note);
      else if (!note.stroke && hasLinkedNote(note)) {
        next.push(note);
        linked.set(note, []);
      } else deleted.push(note.id);
    }
  }
  for (const id of deleted) save("delete_note", doc.id, id);
  for (const note of updatedNotes) {
    note.id ||= annotationId();
    saveNote(doc, note);
  }
  doc.notes = next;
  drawMarks(doc, sheet);
  updateNotes();
  confirmHighlightRemoval(doc, sheet, linked);
}

function finishInk(keep) {
  if (!activeInk) return;
  const {sheet, doc, stroke, text, preview, pointer, mask, objectHits, height} = activeInk;
  activeInk = null;
  if ($("pages").hasPointerCapture(pointer)) $("pages").releasePointerCapture(pointer);
  const keepPreview = webWindow && keep && sheet.isConnected && preview?.isConnected;
  if (!keepPreview) preview?.remove();
  if (mask) {
    mask.parentElement?.querySelector(".draw-content").removeAttribute("mask");
    mask.remove();
  }
  if (keep && sheet.isConnected) {
    if (text && selection) {
      addNote(false, false, {...selection, ink:stroke.ink});
    } else if (stroke.tool === "eraser") {
      eraseInk(doc, sheet, stroke, objectHits);
    } else if (!text) {
      const note = {id:annotationId(), page:Number(sheet.dataset.page), stroke,
        quote:"", body:"", rects:[], color:"amber", annotate:false};
      doc.notes.push(note);
      saveNote(doc, note);
      if (keepPreview) {
        if (stroke.tool === "pen" && preview.childElementCount > 1) {
          const path = preview.firstElementChild;
          path.setAttribute("d", inkPath(stroke.points, height, stroke.linear));
          preview.replaceChildren(path);
        }
        preview.dataset.strokeId = note.id;
      } else drawMarks(doc, sheet);
    }
  } else if (stroke.tool === "eraser") drawMarks(doc, sheet);
  clearSelection();
  syncDrawingControls();
}

$("pages").addEventListener("pointerdown", event => {
  if (!drawOpen) return;
  if (activeInk && event.pointerType === "touch" && activeInk.pointerType === "touch") {
    finishInk(false);
    return;
  }
  if (!event.isPrimary || event.button !== 0 ||
      (event.pointerType !== "pen" && !settings.handsDrawing)) return;
  if (webWindow && activeInk?.pointerType === "touch" && event.pointerType === "pen") finishInk(false);
  if (activeInk) return;
  const face = event.target.closest('.sheet-face[data-ready="true"]');
  if (!face) return;
  if ($("pages").classList.contains("reading-text-view") && drawTool !== "text") {
    tell("Switch to Original PDF to draw freehand.");
    return;
  }
  const sheet = face.parentElement;
  const doc = chunks.get(sheet.closest(".deck-section"));
  if (!doc) return;
  const word = drawTool === "text" ? event.target.closest(".word") : null;
  if (drawTool === "text" && !word) {
    if (!sheet.words.length) tell("This slide has no selectable text. Try Highlighter.");
    return;
  }
  event.preventDefault();
  event.stopImmediatePropagation();
  clearSelection();
  activate(doc, Number(sheet.dataset.page));
  const bounds = face.getBoundingClientRect();
  const first = inkPoint(bounds, event);
  const stroke = {tool:drawTool, ink:drawInk, size:Number($("drawSize").value), points:[first]};
  const index = word ? Number(word.dataset.word) : null;
  const text = word ? {sheet, doc, layer:word.parentElement, start:index, end:index} : null;
  activeInk = {doc, sheet, stroke, text, pointer:event.pointerId, pointerType:event.pointerType};
  if (text) selection = selectWords(text);
  else if (stroke.tool !== "eraser" || settings.eraserMode === "normal") {
    const linearInk = webWindow && event.pointerType === "pen";
    if (linearInk) {
      stroke.linear = true;
      stroke.points[0] = first.map(value => Math.round(value * 10000) / 10000);
    }
    activeInk.bounds = bounds;
    activeInk.height = inkHeight(face);
    const startPosition = inkPosition(stroke.points[0], activeInk.height);
    activeInk.settledPath = "M" + startPosition;
    activeInk.pathData = linearInk ? activeInk.settledPath : activeInk.settledPath + "L" + startPosition;
    if (stroke.tool === "eraser") previewEraserMask(activeInk);
    else activeInk.preview = paintInk(sheet, stroke);
  } else {
    activeInk.bounds = bounds;
    activeInk.height = inkHeight(face);
    activeInk.objects = eraserObjects(doc, sheet);
    activeInk.objectHits = new Set();
    hitEraserObjects(event, activeInk);
  }
  try {
    $("pages").setPointerCapture(event.pointerId);
  } catch {}
}, true);
$("pages").addEventListener("pointermove", event => {
  if (activeInk?.pointer !== event.pointerId) return;
  if (activeInk.stroke.linear && activeInk.preview && event.buttons === 0 && event.pressure === 0) return;
  updateInk(event);
});
$("pages").addEventListener("pointerup", event => {
  if (activeInk?.pointer !== event.pointerId) return;
  // A Pencil lift can report a hover position away from its last contact.
  if (!(activeInk.stroke.linear && activeInk.preview)) updateInk(event, true);
  finishInk(true);
});
for (const type of ["pointercancel", "lostpointercapture"]) $("pages").addEventListener(type, event => {
  if (activeInk?.pointer === event.pointerId) finishInk(false);
});

function closeDrawingTools() {
  setDrawing(false);
  (phoneViewport?.matches ? $("webReaderMore") : $("drawToggle")).focus({preventScroll:true});
}

$("drawToggle").onclick = () => drawOpen ? closeDrawingTools() : setDrawing(true);
$("closeDraw").onclick = closeDrawingTools;
$("drawSettingsToggle").onclick = () => setDrawSettings($("drawSettings").hidden);
$("closeDrawSettings").onclick = () => {
  setDrawSettings(false);
  $("drawSettingsToggle").focus({preventScroll:true});
};
function reflectBrushSize(forceValue = false) {
  const slider = $("drawSize"), exact = $("drawSizeValue"), box = $("brushSlider");
  const fraction = (Number(slider.value) - Number(slider.min)) / (Number(slider.max) - Number(slider.min));
  box.style.setProperty("--brush-position", fraction);
  box.style.setProperty("--brush-dot", between(4 + Number(slider.value) * 0.25, 5, 20).toFixed(1) + "px");
  $("brushPopNumber").textContent = slider.value + " px";
  slider.setAttribute("aria-valuetext", slider.value + " of " + slider.max);
  if (forceValue || document.activeElement !== exact) exact.value = slider.value;
}

function saveExactBrushSize() {
  const slider = $("drawSize"), exact = $("drawSizeValue");
  const requested = exact.valueAsNumber;
  if (Number.isFinite(requested) && !slider.disabled) {
    const size = between(Math.round(requested), Number(slider.min), Number(slider.max));
    if (size !== Number(slider.value)) {
      slider.value = size;
      preference("drawSizes", {...settings.drawSizes, [drawTool]:size});
    }
  }
  reflectBrushSize(true);
}

let brushPointer = null, brushReturnTimer = 0, brushTuneTimer = 0, brushExpandFrame = 0;
function setBrushFrame(slider, rect) {
  slider.style.setProperty("--brush-left", rect.left + "px");
  slider.style.setProperty("--brush-top", rect.top + "px");
  slider.style.setProperty("--brush-width", rect.width + "px");
  slider.style.setProperty("--brush-height", rect.height + "px");
}

function clearBrushFloat() {
  cancelAnimationFrame(brushExpandFrame);
  brushExpandFrame = 0;
  clearTimeout(brushReturnTimer);
  brushReturnTimer = 0;
  const slider = $("brushSlider");
  slider.classList.remove("is-floating", "is-animating", "is-popped");
  for (const prop of ["--brush-left", "--brush-top", "--brush-width", "--brush-height"]) {
    slider.style.removeProperty(prop);
  }
}

function endBrushDrag(event) {
  if (brushPointer === null) return;
  if (event?.pointerId != null && brushPointer !== event.pointerId) return;
  brushPointer = null;
  cancelAnimationFrame(brushExpandFrame);
  brushExpandFrame = 0;
  clearTimeout(brushTuneTimer);
  brushTuneTimer = 0;
  const slider = $("brushSlider");
  slider.classList.remove("is-dragging", "is-popped", "is-tuning");
  if (!slider.classList.contains("is-floating")) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    clearBrushFloat();
    return;
  }
  slider.classList.add("is-animating");
  setBrushFrame(slider, $("brushSliderSlot").getBoundingClientRect());
  clearTimeout(brushReturnTimer);
  brushReturnTimer = setTimeout(clearBrushFloat, 290);
}

$("drawSize").addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0 || event.target.disabled) return;
  brushPointer = event.pointerId;
  cancelAnimationFrame(brushExpandFrame);
  brushExpandFrame = 0;
  clearTimeout(brushReturnTimer);
  brushReturnTimer = 0;
  const slider = $("brushSlider");
  const slotRect = $("brushSliderSlot").getBoundingClientRect();
  slider.classList.add("is-dragging");
  if (slotRect.width <= 0 || slotRect.height <= 0) return;
  const width = Math.min(280, Math.max(196, Math.round(innerWidth * 0.26)), Math.max(120, innerWidth - 24));
  const height = 54;
  const left = between(Math.round(slotRect.left + slotRect.width / 2 - width / 2), 12, Math.max(12, innerWidth - width - 12));
  const top = between(Math.round(slotRect.top - 2), 8, Math.max(8, innerHeight - height - 60));
  const expand = () => {
    brushExpandFrame = 0;
    if (brushPointer === null) return;
    slider.classList.add("is-animating");
    setBrushFrame(slider, {left, top, width, height});
    slider.classList.add("is-popped");
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    slider.classList.add("is-floating");
    expand();
    return;
  }
  if (!slider.classList.contains("is-floating")) {
    slider.classList.remove("is-animating");
    setBrushFrame(slider, slotRect);
    slider.classList.add("is-floating");
    void slider.offsetWidth;
  }
  slider.classList.add("is-animating");
  void slider.offsetWidth;
  brushExpandFrame = requestAnimationFrame(expand);
});
document.addEventListener("pointerup", endBrushDrag, true);
document.addEventListener("pointercancel", endBrushDrag, true);
window.addEventListener("blur", endBrushDrag);
$("drawSize").oninput = event => {
  settings.drawSizes = {...settings.drawSizes, [drawTool]:Number(event.target.value)};
  reflectBrushSize(true);
  if (brushPointer !== null) {
    const slider = $("brushSlider");
    slider.classList.add("is-tuning");
    clearTimeout(brushTuneTimer);
    brushTuneTimer = setTimeout(() => slider.classList.remove("is-tuning"), 220);
  }
};
$("drawSize").onchange = () => preference("drawSizes", settings.drawSizes);
$("drawSizeValue").onblur = saveExactBrushSize;
$("drawSizeValue").onkeydown = event => {
  if (event.key !== "Escape" && event.key !== "Enter") return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key === "Escape") reflectBrushSize(true);
  event.target.blur();
};
$("eraseTextHighlights").onchange = $("settingsEraseTextHighlights").onchange = event => {
  preference("eraseTextHighlights", event.target.checked);
  syncDrawingControls();
};
$("eraserMode").onchange = $("settingsEraserMode").onchange = event => {
  preference("eraserMode", event.target.value);
  syncDrawingControls();
};
$("handsDrawing").onchange = $("settingsHandsDrawing").onchange = event => {
  preference("handsDrawing", event.target.checked);
  syncDrawingControls();
};
$("highlightsInNotes").onchange = $("drawHighlightsInNotes").onchange = event => {
  preference("highlightsInNotes", event.target.checked);
  syncDrawingControls();
  for (const doc of collection?.docs || []) for (const sheet of doc.sheets || []) drawMarks(doc, sheet);
  updateNotes();
};
$("drawTools").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.drawTool) drawTool = button.dataset.drawTool;
  if (button.dataset.ink) drawInk = button.dataset.ink;
  syncDrawingControls();
});
$("undoDrawing").onclick = () => {
  const note = drawingOnPage();
  if (!note) return;
  const {doc, number} = current;
  doc.notes = doc.notes.filter(item => item !== note);
  save("delete_note", doc.id, note.id);
  drawMarks(doc, doc.sheets[number - 1]);
  updateNotes();
  syncDrawingControls();
};

function maskHighlight(mark, rect, cuts, height) {
  const [x, y, width, boxHeight] = rect.map((value, index) => value * (index % 2 ? height : 1000));
  if (width <= 0 || boxHeight <= 0) return;
  const box = `x="${x}" y="${y}" width="${width}" height="${boxHeight}"`;
  const paper = `<rect ${box} fill="white"/>`;
  const gaps = cuts.map(({points, size, linear}) =>
    `<path d="${inkPath(points, height, linear)}" stroke-width="${size}"/>`).join("");
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${boxHeight}" preserveAspectRatio="none"><mask id="cut" maskUnits="userSpaceOnUse" ${box}>${paper}<g fill="none" stroke="black" stroke-linecap="round" stroke-linejoin="round">${gaps}</g></mask><g mask="url(#cut)">${paper}</g></svg>`;
  mark.style.maskImage = 'url("data:image/svg+xml,' + encodeURIComponent(source) + '")';
  mark.style.maskSize = "100% 100%";
}

function drawMarks(doc, sheet, annotations = doc.notes) {
  if (!sheet?.rendered) return;
  const face = sheet.firstElementChild;
  face.querySelectorAll(".mark,.draw-layer").forEach(mark => mark.remove());
  const notes = annotations.filter(note => note.page === Number(sheet.dataset.page));
  if (settings.dyslexiaMode || face.querySelector(".word[data-color]")) {
    const words = face.querySelectorAll(".word");
    const textMarks = notes.filter(note => !note.image && note.rects.length);
    sheet.words.forEach(([, x, y, w, h], index) => {
      const mark = textMarks.find(note => note.rects.some(([left, top, width, height]) =>
        x + w / 2 >= left && x + w / 2 <= left + width && y + h / 2 >= top && y + h / 2 <= top + height));
      if (mark) words[index].dataset.color = mark.color;
      else words[index].removeAttribute("data-color");
    });
  }
  for (const note of notes) {
    if (note.stroke) {
      const group = paintInk(sheet, note.stroke);
      group.dataset.strokeId = note.id;
      continue;
    }
    note.rects.forEach(([x,y,w,h], index) => {
      const mark = document.createElement("button");
      mark.type = "button";
      mark.className = "mark" + (selectedNote === note.id ? " selected" : "");
      mark.dataset.mark = note.id;
      mark.dataset.color = note.color;
      if (note.ink) {
        mark.dataset.ink = note.ink;
        mark.classList.add("draw-ink");
      }
      mark.classList.toggle("diagram-mark", Boolean(note.image));
      const inMargin = noteInMargin(note);
      mark.setAttribute("aria-label", (inMargin ? "Open annotation for " : "Highlight: ") + (note.image ? "captured diagram" : note.quote));
      if (index > 0 || !inMargin) mark.tabIndex = -1;
      mark.classList.toggle("plain-highlight", !inMargin);
      setRect(mark, [x,y,w,h]);
      if (note.highlightCuts?.length) maskHighlight(mark, [x,y,w,h], note.highlightCuts, inkHeight(face));
      face.append(mark);
    });
  }
}

function clearSelection() {
  selection?.sheet.querySelectorAll(".chosen").forEach(word => word.classList.remove("chosen"));
  drag?.sheet.querySelectorAll(".chosen").forEach(word => word.classList.remove("chosen"));
  drag?.layer.classList.remove("selecting");
  $("selectionToolbar").hidden = true;
  drag = selection = null;
}

function closestWord(layer, words, clientX, clientY) {
  const direct = document.elementFromPoint(clientX, clientY)?.closest(".word");
  if (direct?.parentElement === layer) return Number(direct.dataset.word);
  if (layer.closest(".reading-text-view")) {
    let nearest = null, distance = Infinity;
    for (const word of layer.children) {
      const rect = word.getBoundingClientRect();
      const dx = Math.max(rect.left - clientX, clientX - rect.right, 0);
      const dy = Math.max(rect.top - clientY, clientY - rect.bottom, 0);
      const score = dx * dx + 3 * dy * dy;
      if (score < distance) {
        distance = score;
        nearest = Number(word.dataset.word);
      }
    }
    return nearest;
  }
  const bounds = layer.getBoundingClientRect();
  const x = (clientX - bounds.left) / bounds.width;
  const y = (clientY - bounds.top) / bounds.height;
  let nearest = null, distance = Infinity;
  words.forEach(([,wx,wy,w,h], index) => {
    const dx = Math.max(wx-x, x-(wx+w), 0) * bounds.width;
    const dy = Math.max(wy-y, y-(wy+h), 0) * bounds.height;
    const score = dx * dx + 3 * dy * dy;
    if (score < distance) {
      distance = score;
      nearest = index;
    }
  });
  return nearest;
}

function selectWords(state) {
  const first = Math.min(state.start, state.end);
  const last = Math.max(state.start, state.end);
  [...state.layer.children].forEach((word, index) => {
    word.classList.toggle("chosen", index >= first && index <= last);
  });
  const lines = new Map();
  const words = state.sheet.words.slice(first, last + 1);
  for (const [,x,y,w,h,line] of words) {
    const old = lines.get(line);
    lines.set(line, old ? [Math.min(old[0], x), Math.min(old[1], y), Math.max(old[2], x+w), Math.max(old[3], y+h)]
      : [x,y,x+w,y+h]);
  }
  return {sheet:state.sheet, doc:state.doc, quote:words.map(([word]) => word).join(" "),
          rects:[...lines.values()].map(([x,y,r,b]) => [x,y,r-x,b-y])};
}

function overlapsHighlight(note, sheet) {
  return note.page === Number(sheet.dataset.page) && !note.image && !note.stroke && note.rects.length;
}

function rectangleOverlap([x,y,w,h], [left,top,width,height]) {
  const a = Math.max(x, left), b = Math.max(y, top);
  const right = Math.min(x + w, left + width), bottom = Math.min(y + h, top + height);
  return right - a > .00001 && bottom - b > .00001 ? [a,b,right,bottom] : null;
}

function subtractHighlight(rect, cut) {
  const overlap = rectangleOverlap(rect, cut);
  if (!overlap) return [rect];
  const [x,y,w,h] = rect, [left,top,right,bottom] = overlap;
  return [[x,y,w,top-y], [x,bottom,w,y+h-bottom],
    [x,top,left-x,bottom-top], [right,top,x+w-right,bottom-top]]
    .filter(([, , width, height]) => width > .00001 && height > .00001);
}

function hasLinkedNote(note) {
  return Boolean(note.annotate || note.body);
}

function confirmLinkedHighlight(message, label, action) {
  const dialog = $("confirmLinkedHighlight");
  if (dialog.open) return;
  $("linkedHighlightMessage").textContent = message;
  $("acceptLinkedHighlight").textContent = label;
  dialog.returnValue = "";
  dialog.addEventListener("close", () => {
    if (dialog.returnValue === "remove") action();
  }, {once:true});
  dialog.showModal();
}

function confirmHighlightRemoval(doc, sheet, linked) {
  if (!linked.size) return;
  const question = linked.size === 1 ? "Remove the highlight color from this text? Its note will stay in the margin."
    : "Remove the highlight color from this text? The attached notes will stay in the margin.";
  confirmLinkedHighlight(question, "Remove highlight", () => {
    doc.notes = doc.notes.map(note => linked.has(note) ? saveRemainingHighlight(doc, note, linked.get(note)) : note);
    drawMarks(doc, sheet);
    updateNotes();
  });
}

function saveRemainingHighlight(doc, note, rects) {
  if (rects.length || note.annotate || note.body) {
    const updated = {...note, rects};
    if (!rects.length) delete updated.highlightCuts;
    saveNote(doc, updated);
    return updated;
  }
  save("delete_note", doc.id, note.id);
  return null;
}

function unhighlightSelection() {
  if (!selection) return;
  const {doc, sheet, rects} = selection;
  const linked = new Map();
  doc.notes = doc.notes.map(note => {
    if (!overlapsHighlight(note, sheet) || !note.rects.some(rect => rects.some(cut => rectangleOverlap(rect, cut)))) {
      return note;
    }
    const remaining = rects.reduce((pieces, cut) => pieces.flatMap(rect => subtractHighlight(rect, cut)), note.rects);
    if (hasLinkedNote(note)) {
      linked.set(note, remaining);
      return note;
    }
    return saveRemainingHighlight(doc, note, remaining);
  }).filter(Boolean);
  clearSelection();
  drawMarks(doc, sheet);
  updateNotes();
  confirmHighlightRemoval(doc, sheet, linked);
}

function wordUnderPointer(event) {
  const direct = event.target.closest(".word");
  if (direct || !event.target.closest(".mark")) return direct;
  return document.elementsFromPoint(event.clientX, event.clientY).find(element => element.matches(".word"));
}

function wordSelection(word) {
  const sheet = word.closest(".sheet");
  const doc = chunks.get(sheet.closest(".deck-section"));
  const index = Number(word.dataset.word);
  activate(doc, Number(sheet.dataset.page));
  return {sheet, doc, start:index, end:index, layer:word.parentElement};
}

document.addEventListener("pointerdown", event => {
  if (event.button === 2 && event.target.closest?.("#pages .sheet")) return;
  if (selection && !$("selectionToolbar").contains(event.target)) clearSelection();
}, true);

$("pages").addEventListener("pointerdown", event => {
  const word = wordUnderPointer(event);
  if (drawOpen || !word || event.button !== 0 || event.isPrimary === false) return;
  drag = {...wordSelection(word), pointer:event.pointerId, x:event.clientX, y:event.clientY, started:false};
});

function updateWordDrag(event) {
  if (!drag || event.pointerId !== drag.pointer) return;
  const starting = !drag.started;
  if (starting) {
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return;
    drag.started = true;
    if (event.type === "pointermove") drag.layer.setPointerCapture(event.pointerId);
    drag.layer.classList.add("selecting");
  }
  const index = closestWord(drag.layer, drag.sheet.words, event.clientX, event.clientY);
  if (index !== null && (starting || index !== drag.end)) {
    drag.end = index;
    selectWords(drag);
  }
}

function showWordSelection(state, event) {
  selection = selectWords(state);
  positionSelectionToolbar(event);
}

function positionSelectionToolbar(event) {
  const tools = $("selectionToolbar");
  $("unhighlight").hidden = !selection?.doc.notes.some(note => overlapsHighlight(note, selection.sheet)
    && note.rects.some(rect => selection.rects.some(cut => rectangleOverlap(rect, cut))));
  const stage = tools.parentElement.getBoundingClientRect();
  tools.hidden = false;
  tools.style.left = between(event.clientX - stage.left - 30, 5, stage.width - tools.offsetWidth - 5) + "px";
  tools.style.top = between(event.clientY - stage.top - 45, 47, stage.height - tools.offsetHeight - 5) + "px";
}

$("pages").addEventListener("contextmenu", event => {
  const word = wordUnderPointer(event);
  const sheet = event.target.closest(".sheet");
  if (!word && (!selection || selection.sheet !== sheet)) return;
  event.preventDefault();
  if (selection?.sheet === sheet && (!word || word.classList.contains("chosen"))) {
    positionSelectionToolbar(event);
  } else {
    clearSelection();
    showWordSelection(wordSelection(word), event);
  }
  $("copySelection").focus({preventScroll:true});
});

async function copySelectedText() {
  const text = selection?.quote;
  if (!text) return;
  let copied = false;
  const copy = event => {
    if (!event.clipboardData) return;
    event.clipboardData.setData("text/plain", text);
    event.preventDefault();
    copied = true;
  };
  try {
    if (nativeClipboard) {
      await call("copy_text", text);
    } else {
      document.addEventListener("copy", copy, {once:true});
      try {
        document.execCommand?.("copy");
      } catch {
        // Some browser engines only support the async clipboard API.
      } finally {
        document.removeEventListener("copy", copy);
      }
      if (!copied) await navigator.clipboard.writeText(text);
    }
    tell("Text copied");
  } catch {
    tell("Couldn’t copy the selected text.");
  }
}

document.addEventListener("pointermove", updateWordDrag);
document.addEventListener("pointerup", event => {
  if (!drag || event.pointerId !== drag.pointer) return;
  updateWordDrag(event);
  const finished = drag;
  drag = null;
  finished.layer.classList.remove("selecting");
  if (finished.started) showWordSelection(finished, event);
});
function cancelWordDrag(event) {
  if (drag?.pointer === event.pointerId) clearSelection();
}
document.addEventListener("pointercancel", cancelWordDrag);
if (webWindow) $("pages").addEventListener("lostpointercapture", cancelWordDrag);
$("pages").addEventListener("dblclick", event => {
  const word = event.target.closest(".word");
  if (drawOpen || !word || event.button !== 0) return;
  clearSelection();
  showWordSelection(wordSelection(word), event);
});

function showNotes(show) {
  if (!show) stopDiagramCapture();
  anchorLayout(() => {
    $("notes").hidden = !show;
    $("notes").classList.toggle("left", noteSide === "left");
  });
  $("notesButton").setAttribute("aria-expanded", show);
  if (show) updateNotes();
}

const noteWrites = new WeakMap();

function saveNote(doc, note) {
  const write = save("note", doc.id, {...note});
  noteWrites.set(note, write);
  return write;
}

async function finishNoteEditing(card, doc, note) {
  card.querySelector("textarea").blur();
  const button = card.querySelector(".save-note");
  if (button.disabled) return;
  button.disabled = true;
  button.textContent = "Saving…";
  const write = noteWrites.get(note) || saveNote(doc, note);
  try {
    await write;
    if (noteWrites.get(note) === write) button.textContent = "Saved";
  } catch {
    if (noteWrites.get(note) !== write) return;
    noteWrites.delete(note);
    button.textContent = "Save";
    button.disabled = false;
  }
}

function annotationId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16).padStart(8,"0")).join("");
}

function addNote(annotate, pageOnly = false, anchor = selection) {
  if (!current?.doc.total || (!anchor && !pageOnly)) return;
  const doc = pageOnly ? current.doc : anchor.doc;
  const page = pageOnly ? current.number : Number(anchor.sheet.dataset.page);
  const note = {id:annotationId(),
    page, quote:pageOnly ? "" : anchor.quote, rects:pageOnly ? [] : anchor.rects,
    color:settings.color, body:"", annotate};
  if (anchor?.image && !pageOnly) note.image = anchor.image;
  if (anchor?.ink && !pageOnly) note.ink = anchor.ink;
  if (!annotate && !pageOnly && anchor.quote && !anchor.image) {
    note.showInNotes = settings.highlightsInNotes;
  }
  doc.notes.push(note);
  saveNote(doc, note);
  clearSelection();
  selectedNote = note.id;
  if (annotate) {
    showNotes(true);
  } else {
    updateNotes();
    tell("Highlight saved");
  }
  drawMarks(doc, doc.sheets[page - 1]);
  if (annotate) $("noteList").querySelector('[data-note="' + note.id + '"] textarea')?.focus();
}

function stopDiagramCapture() {
  $("captureDiagram").setAttribute("aria-pressed", "false");
  $("pages").classList.remove("capturing-diagram");
  diagramDrag?.box.remove();
  diagramDrag = null;
}

$("captureDiagram").onclick = () => {
  setDrawing(false);
  if ($("pages").classList.contains("capturing-diagram")) {
    stopDiagramCapture();
    return;
  }
  if (settings.dyslexiaMode && !showOriginalPdf) {
    showOriginalPdf = true;
    applyDyslexiaMode();
  }
  clearSelection();
  $("captureDiagram").setAttribute("aria-pressed", "true");
  $("pages").classList.add("capturing-diagram");
  tell("Drag around a diagram on one page. Press Esc to cancel.");
};

function diagramRect(state, event) {
  const {bounds, startX, startY} = state;
  const x = between(event.clientX - bounds.left, 0, bounds.width);
  const y = between(event.clientY - bounds.top, 0, bounds.height);
  return [Math.min(x, startX), Math.min(y, startY), Math.abs(x - startX), Math.abs(y - startY)];
}

$("pages").addEventListener("pointerdown", event => {
  const pages = $("pages");
  if (!pages.classList.contains("capturing-diagram") || event.button !== 0 || !event.isPrimary) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const face = event.target.closest(".sheet-face");
  const image = face?.querySelector(":scope > img");
  if (!image?.naturalWidth) return;
  const bounds = image.getBoundingClientRect();
  const box = document.createElement("div");
  box.className = "diagram-selection";
  box.setAttribute("aria-hidden", "true");
  face.append(box);
  diagramDrag = {sheet:face.parentElement, image, bounds, box, pointer:event.pointerId,
    startX:event.clientX - bounds.left, startY:event.clientY - bounds.top};
  pages.setPointerCapture(event.pointerId);
}, true);

$("pages").addEventListener("pointermove", event => {
  if (diagramDrag?.pointer !== event.pointerId) return;
  const {bounds, box} = diagramDrag;
  const [x,y,w,h] = diagramRect(diagramDrag, event);
  setRect(box, [x/bounds.width,y/bounds.height,w/bounds.width,h/bounds.height]);
});

$("pages").addEventListener("pointerup", event => {
  if (diagramDrag?.pointer !== event.pointerId) return;
  const {bounds, image, sheet, box} = diagramDrag;
  const [x,y,w,h] = diagramRect(diagramDrag, event);
  box.remove();
  diagramDrag = null;
  if (w < 8 || h < 8) {
    tell("Drag a rectangle around the diagram.");
    return;
  }
  const rect = [x/bounds.width,y/bounds.height,w/bounds.width,h/bounds.height];
  const [sx,sy,sw,sh] = rect.map((value, index) => value * (index % 2 ? image.naturalHeight : image.naturalWidth));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw));
  canvas.height = Math.max(1, Math.round(sh));
  let capture;
  try {
    canvas.getContext("2d").drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    capture = canvas.toDataURL("image/jpeg", 0.92);
  } catch {
    tell("Couldn’t capture the diagram. Try again.");
    return;
  }
  const doc = chunks.get(sheet.closest(".deck-section"));
  stopDiagramCapture();
  activate(doc, Number(sheet.dataset.page));
  addNote(true, false, {doc, sheet, quote:"", rects:[rect], image:capture});
});

$("pages").addEventListener("lostpointercapture", event => {
  if (diagramDrag?.pointer === event.pointerId) stopDiagramCapture();
});

function validDiagramImage(image) {
  return typeof image === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image);
}

function updateNotes() {
  if (drawOpen) syncDrawingControls();
  if ($("notes").hidden || !current) return;
  const {doc, number} = current;
  const notes = doc.notes?.filter(note => note.page === number && noteInMargin(note)) || [];
  $("notesPage").textContent = "Page " + number + (doc.total ? " of " + doc.total : "");
  $("addPageNote").disabled = $("captureDiagram").disabled = !doc.total;
  $("noteList").innerHTML = notes.length ? notes.map(note => {
    const editable = note.annotate || note.body;
    const swatches = colors.map(color => '<button class="swatch" data-color="' + color +
      '" type="button" aria-label="' + color + '" title="' + color + '" aria-pressed="' +
      (note.color === color) + '"></button>').join("");
    return '<article class="note-card' + (note.id === selectedNote ? ' selected' : '') + '" data-note="' +
      html(note.id) + '" data-color="' + html(note.color) + '"><button class="quote" type="button">' +
      html(note.image ? "Diagram capture" : note.quote || "Page note") + "</button>" +
      diagramThumbnail(note.image) +
      (editable ? '<textarea aria-label="Annotation" placeholder="Write a note…">' +
        html(note.body) + '</textarea>' : '<button type="button" class="button small add-body">Add note</button>') +
      '<div class="note-controls"><span>' + swatches + '</span>' +
      (editable ? '<button class="button small save-note" type="button" disabled>Save</button>' : '') +
      '<button class="icon delete-note" type="button" title="Delete annotation" aria-label="Delete annotation">' +
      icon("trash") + "</button></div></article>";
  }).join("") : '<p class="empty-notes">Click or drag across slide text to link a note. Use Capture diagram to save part of a page.</p>';
}

$("noteList").addEventListener("input", event => {
  if (event.target.tagName !== "TEXTAREA" || !current) return;
  const card = event.target.closest("[data-note]");
  const note = current.doc.notes.find(item => item.id === card.dataset.note);
  if (!note) return;
  note.body = event.target.value;
  saveNote(current.doc, note);
  const button = card.querySelector(".save-note");
  button.textContent = "Save";
  button.disabled = false;
});

$("noteList").addEventListener("keydown", event => {
  if (event.target.tagName !== "TEXTAREA" || event.key !== "Enter" || event.shiftKey ||
      event.isComposing || event.keyCode === 229 || !current) return;
  const card = event.target.closest("[data-note]");
  const note = current.doc.notes.find(item => item.id === card.dataset.note);
  if (!note) return;
  event.preventDefault();
  finishNoteEditing(card, current.doc, note);
});

$("noteList").addEventListener("click", event => {
  const card = event.target.closest("[data-note]");
  const button = event.target.closest("button");
  if (!card || !button || !current) return;
  const {doc, number} = current;
  const note = doc.notes.find(item => item.id === card.dataset.note);
  if (!note) return;
  if (button.matches("[data-expand-diagram]")) {
    showDiagram(note.image);
    return;
  }
  if (button.classList.contains("save-note")) {
    finishNoteEditing(card, doc, note);
    return;
  }
  if (button.classList.contains("delete-note")) {
    const remove = () => {
      doc.notes = doc.notes.filter(item => item.id !== note.id);
      selectedNote = null;
      save("delete_note", doc.id, note.id);
      drawMarks(doc, doc.sheets[number - 1]);
      updateNotes();
    };
    if (hasLinkedNote(note) && note.rects.length && !note.image) {
      confirmLinkedHighlight("Delete this highlight and its attached note?", "Delete highlight and note", remove);
    } else remove();
    return;
  } else if (button.classList.contains("swatch")) {
    note.color = button.dataset.color;
    delete note.ink;
    preference("color", note.color);
    saveNote(doc, note);
  } else if (button.classList.contains("add-body")) {
    note.annotate = true;
    selectedNote = note.id;
    saveNote(doc, note);
    updateNotes();
    $("noteList").querySelector('[data-note="' + note.id + '"] textarea')?.focus();
    return;
  } else {
    selectedNote = note.id;
    const sheet = doc.sheets[number - 1];
    const scroll = $("scroll");
    const visual = sheet.firstElementChild.getBoundingClientRect();
    const markerY = note.rects[0]?.[1] || 0;
    scroll.scrollTop += visual.top + markerY * visual.height - scroll.getBoundingClientRect().top - 80;
    holdReadingScroll(160);
  }
  drawMarks(doc, doc.sheets[number - 1]);
  updateNotes();
});

$("pages").addEventListener("click", event => {
  const section = event.target.closest(".deck-section");
  if (!section) return;
  const doc = chunks.get(section);
  const sheet = event.target.closest(".sheet");
  const mark = event.target.closest(".mark");
  if (mark) {
    activate(doc, Number(sheet.dataset.page));
    const note = doc.notes.find(item => item.id === mark.dataset.mark);
    if (note && noteInMargin(note)) {
      selectedNote = note.id;
      showNotes(true);
      drawMarks(doc, sheet);
      $("noteList").querySelector(".selected")?.scrollIntoView({block:"nearest"});
    }
  } else if (event.target.closest(".retry-deck")) {
    doc.error = null;
    drawPending(doc);
    void openDeck(doc);
  } else if (event.target.closest(".caption-read-toggle")) {
    const pageNumber = Number(sheet?.dataset.page);
    if (doc && pageNumber) setDone(!pageState(doc, pageNumber)[1], true, doc, pageNumber);
  } else if (event.target.closest(".retry-page")) {
    sheet.failed = false;
    void loadPage(doc, sheet);
  } else if (settings.pageLayout === "dual" && sheet?.dataset.page && event.button === 0) {
    activate(doc, Number(sheet.dataset.page));
  }
});

function noteLocation({doc, note}) {
  return nice(doc.title) + " · Page " + note.page;
}

function diagramThumbnail(image) {
  return validDiagramImage(image)
    ? '<button class="diagram-thumbnail" type="button" data-expand-diagram aria-label="Zoom captured diagram">' +
      '<img loading="lazy" alt="Captured diagram" src="' + image + '"></button>' : "";
}

function noteDetailBody(note) {
  return (note.quote ? '<blockquote>' + html(note.quote) + '</blockquote>' : "") + diagramThumbnail(note.image) +
    (note.body ? '<p class="all-notes-body">' + html(note.body) + '</p>' : "");
}

$("openNotesTab").onclick = () => {
  if (!collection) return;
  let tab = collectionTabs.find(item => item.notesCollection === collection);
  if (!tab) {
    tab = {notesCollection:collection, sourceTab:activeTab};
    collectionTabs.push(tab);
  }
  void switchCollectionTab(tab);
};

let compilationRequest = 0;
let compilationPages;
async function renderNoteCompilation(tab) {
  const sourceCollection = tab.notesCollection;
  const content = $("noteTabContent");
  const request = ++compilationRequest;
  compilationPages?.disconnect();
  content.innerHTML = '<p role="status">Loading notes…</p>';
  content.scrollTop = 0;
  try {
    await writes;
    const notes = await call("collection_notes", sourceCollection.docs.map(doc => doc.id));
    if (request !== compilationRequest || $("noteTabView").hidden) return;
    const pages = [];
    const sections = sourceCollection.docs.map(doc => {
      const grouped = new Map();
      for (const note of (notes[doc.id] || []).filter(noteInMargin)) {
        if (!grouped.has(note.page)) grouped.set(note.page, []);
        grouped.get(note.page).push(note);
      }
      if (!grouped.size) return "";
      const rows = [...grouped].map(([number, entries]) => {
        const index = pages.push({doc, number, entries}) - 1;
        const cards = entries.map((note, noteIndex) =>
          '<article class="note-card" data-compilation-note="' + noteIndex + '">' +
          '<strong>' + noteKind(note) + '</strong>' +
          (noteDetailBody(note) || '<p>No text in this note.</p>') + '</article>').join("");
        return '<div class="note-split" data-compilation-page="' + index + '">' +
          '<section class="note-source" aria-label="Source slide"><div class="compilation-source-view">' +
          '<header><h4>Slide ' + html(number) + '</h4>' +
          '<button class="button small" type="button" data-open-source>Open slide</button></header>' +
          '<div class="compilation-slide"></div></div></section>' +
          '<section class="note-detail" aria-label="Notes for page ' + html(number) + '">' + cards + '</section></div>';
      }).join("");
      return '<section class="compilation-deck"><h3>' + html(nice(doc.title)) + '</h3>' + rows + '</section>';
    }).join("");
    content.innerHTML = sections || '<p role="status">No notes, highlights, or diagrams in this collection yet.</p>';
    compilationPages = new IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        const row = entry.target.closest("[data-compilation-page]");
        const {doc, number} = pages[Number(row.dataset.compilationPage)];
        void loadCompilationSlide(entry.target, doc, number);
      }
    }, {root:content, rootMargin:"250px"});
    content.querySelectorAll(".compilation-slide").forEach(slide => compilationPages.observe(slide));
    content.onclick = event => {
      const row = event.target.closest("[data-compilation-page]");
      if (!row || activeTab !== tab) return;
      const page = pages[Number(row.dataset.compilationPage)];
      if (event.target.closest("[data-open-source]")) {
        void openCompilationSource(tab.sourceTab, page);
      } else if (event.target.closest("[data-expand-diagram]")) {
        const card = event.target.closest("[data-compilation-note]");
        if (card) showDiagram(page.entries[Number(card.dataset.compilationNote)].image);
      }
    };
  } catch (error) {
    if (request === compilationRequest) content.textContent = "Couldn’t load notes. " + error.message;
  }
}

async function openCompilationSource(sourceTab, {doc, number}) {
  if (!collectionTabs.includes(sourceTab)) collectionTabs.push(sourceTab);
  await switchCollectionTab(sourceTab);
  if (activeTab === sourceTab && !$("reader").hidden) await openDeck(doc, number, true);
}

async function loadCompilationSlide(slot, doc, number) {
  slot.textContent = "Loading page…";
  try {
    const page = await call("page", doc.id, number, 1750);
    if (!slot.isConnected) return;
    const image = document.createElement("img");
    image.alt = noteLocation({doc, note:{page:number}});
    image.src = page.image;
    if (settings.dyslexiaMode && page.words.length) {
      const reading = document.createElement("div");
      reading.className = "compilation-reading-text";
      reading.textContent = page.words.map(([word,,,,,line], index) =>
        (index ? (page.words[index - 1][5] === line ? " " : "\n") : "") + word).join("");
      const original = document.createElement("details");
      const title = document.createElement("summary");
      title.textContent = "Original page";
      original.append(title, image);
      slot.replaceChildren(reading, original);
    } else slot.replaceChildren(image);
  } catch (error) {
    slot.textContent = "Couldn’t load the source page. " + error.message;
  }
}

function noteKind(note) {
  return note.image ? "Diagram capture" : note.annotate || note.body ? "Note" : "Highlight";
}

let diagramZoom = 1;
function sizeDiagram() {
  const canvas = $("diagramCanvas");
  const image = $("diagramImage");
  if (!image.naturalWidth) return;
  const fit = Math.min(canvas.clientWidth / image.naturalWidth, canvas.clientHeight / image.naturalHeight, 1);
  image.style.width = Math.floor(image.naturalWidth * fit * diagramZoom) + "px";
  $("diagramZoomOut").disabled = diagramZoom <= 0.5;
  $("diagramZoomIn").disabled = diagramZoom >= 8;
}

function showDiagram(image) {
  if (!validDiagramImage(image)) return;
  diagramZoom = 1;
  $("diagramImage").src = image;
  $("diagramViewer").showModal();
  $("diagramCanvas").scrollTo(0, 0);
  sizeDiagram();
}

$("diagramImage").onload = sizeDiagram;
observeLayout(sizeDiagram, $("diagramCanvas"));
$("diagramZoomIn").onclick = () => { diagramZoom = Math.min(8, diagramZoom * 1.5); sizeDiagram(); };
$("diagramZoomOut").onclick = () => { diagramZoom = Math.max(0.5, diagramZoom / 1.5); sizeDiagram(); };
$("diagramFit").onclick = () => { diagramZoom = 1; sizeDiagram(); };
$("diagramFullscreen").onclick = async () => {
  const frame = $("diagramViewerFrame");
  if (document.fullscreenElement === frame) {
    await document.exitFullscreen();
  } else if ($("diagramViewer").classList.contains("diagram-full-window")) {
    $("diagramViewer").classList.remove("diagram-full-window");
  } else {
    try {
      await frame.requestFullscreen();
    } catch {
      $("diagramViewer").classList.add("diagram-full-window");
    }
  }
  $("diagramFullscreen").textContent = document.fullscreenElement === frame ||
    $("diagramViewer").classList.contains("diagram-full-window") ? "Exit fullscreen" : "Fullscreen";
};
document.addEventListener("fullscreenchange", () => {
  if (!$("diagramViewer").classList.contains("diagram-full-window")) {
    $("diagramFullscreen").textContent = document.fullscreenElement === $("diagramViewerFrame") ? "Exit fullscreen" : "Fullscreen";
  }
});
$("closeDiagramViewer").onclick = () => $("diagramViewer").close();
$("diagramViewer").addEventListener("close", () => {
  if (document.fullscreenElement === $("diagramViewerFrame")) void document.exitFullscreen();
  $("diagramViewer").classList.remove("diagram-full-window");
  $("diagramFullscreen").textContent = "Fullscreen";
});

let allNotesRequest = 0;
let allNotesRows = [];

async function openAllNotes() {
  if (!collection) return;
  const {docs, title} = collection;
  const dialog = $("allNotesDialog");
  const content = $("allNotesContent");
  const request = ++allNotesRequest;
  $("allNotesCollection").textContent = nice(title);
  content.innerHTML = '<p role="status">Loading notes…</p>';
  content.setAttribute("aria-busy", "true");
  dialog.showModal();
  content.scrollTop = 0;
  try {
    await writes;
    const notes = await call("collection_notes", docs.map(doc => doc.id));
    if (!dialog.open || request !== allNotesRequest) return;
    allNotesRows = [];
    const sections = docs.map(doc => {
      const cards = (notes[doc.id] || []).filter(noteInMargin).map(note => {
        const title = noteKind(note);
        const index = allNotesRows.push({doc, note}) - 1;
        return '<article class="note-card" data-note-row="' + index + '"><header><strong>' + title +
          '</strong><button type="button" class="button small" data-source-page>Page ' + html(note.page) + '</button></header>' +
          noteDetailBody(note) + '</article>';
      }).join("");
      return cards ? '<section><h3>' + html(nice(doc.title)) + '</h3><div class="all-notes-grid">' +
        cards + '</div></section>' : "";
    }).join("");
    content.innerHTML = sections || '<p role="status">No notes, highlights, or diagrams in this collection yet.</p>';
  } catch (error) {
    if (dialog.open && request === allNotesRequest) {
      content.innerHTML = '<p role="alert">Couldn’t load notes. ' + html(error.message) + '</p>';
    }
  } finally {
    if (request === allNotesRequest) content.setAttribute("aria-busy", "false");
  }
}

$("allNotes").onclick = $("allNotesFromMargin").onclick = openAllNotes;
$("allNotesContent").addEventListener("click", event => {
  const card = event.target.closest("[data-note-row]");
  const button = event.target.closest("button");
  if (!card || !button) return;
  const target = allNotesRows[Number(card.dataset.noteRow)];
  if (!target) return;
  if (button.matches("[data-expand-diagram]")) showDiagram(target.note.image);
  else if (button.matches("[data-source-page]")) {
    $("allNotesDialog").close();
    void openDeck(target.doc, target.note.page, true);
  }
});

async function exportNotes() {
  if (!collection) return;
  const blocks = ["# " + nice(collection.title)];
  for (const doc of collection.docs) {
    const notes = doc.notes?.filter(noteInMargin);
    if (!notes?.length) continue;
    blocks.push("## " + nice(doc.title));
    for (const note of notes.sort((a,b) => a.page-b.page)) {
      const quote = note.quote ? "\n\n> " + note.quote.replace(/\n/g,"\n> ") : "";
      const diagram = validDiagramImage(note.image) ? "\n\n![Captured diagram](" + note.image + ")" : "";
      blocks.push("### Page " + note.page + quote + diagram + (note.body ? "\n\n" + note.body : ""));
    }
  }
  if (blocks.length === 1) {
    tell("There are no notes or highlights to export yet.");
    return;
  }
  try {
    if (await call("export", nice(collection.title), blocks.join("\n\n") + "\n")) tell("Study notes exported");
  } catch (error) {
    tell("Couldn’t export notes. " + error.message);
  }
}

function buttonIcon(id, name) { $(id).innerHTML = icon(name); }
buttonIcon("focusTimerIcon", "timer");
buttonIcon("studyPausedIcon", "pause");
Object.entries({pen:"inkPen", highlighter:"inkMarker", text:"inkText", eraser:"inkEraser"})
  .forEach(([tool, name]) => { $("drawTools").querySelector('[data-draw-tool="' + tool + '"]').innerHTML = icon(name); });
buttonIcon("undoDrawing", "undo");
buttonIcon("drawSettingsToggle", "settings");
buttonIcon("closeDraw", "close");

let focusTimer = null;
let focusTimerTick;
let focusTimerAnimation;
let focusTimerAudio;
const minuteMs = 60_000;
const maxFocusTimerMs = 1440 * minuteMs;
const pomodoroRounds = 4;

function focusTimerLabel(milliseconds) {
  const minutes = Math.ceil(milliseconds / minuteMs);
  const hours = Math.floor(minutes / 60);
  return hours ? hours + "h " + minutes % 60 + "m" : minutes + "m";
}

function focusTimerRemaining() {
  if (!focusTimer) return 0;
  return focusTimer.deadline === null ? focusTimer.remaining : Math.max(0, focusTimer.deadline - Date.now());
}

async function playFocusTimerChime(timer, deadline) {
  const audio = focusTimerAudio;
  if (!audio) return;
  try {
    const spotify = await call("spotify", "status");
    if (!spotify.connected || !spotify.playing || spotify.volume === 0 ||
        focusTimer !== timer || timer.deadline !== deadline) return;
    await audio.resume();
    if (audio.state !== "running" || focusTimer !== timer || timer.deadline !== deadline) return;
    const tone = audio.createOscillator();
    const envelope = audio.createGain();
    const start = audio.currentTime;
    tone.type = "sine";
    tone.frequency.value = 880;
    envelope.gain.setValueAtTime(.001, start);
    envelope.gain.exponentialRampToValueAtTime(.12, start + .012);
    envelope.gain.exponentialRampToValueAtTime(.001, start + .45);
    tone.connect(envelope);
    envelope.connect(audio.destination);
    tone.onended = () => { tone.disconnect(); envelope.disconnect(); };
    tone.start(start);
    tone.stop(start + .46);
  } catch {
    // The visual notification is still available if audio is unavailable.
  }
}

function advanceFocusTimer(timer, now) {
  const cycleMinutes = pomodoroRounds * timer.minutes + (pomodoroRounds - 1) * timer.breakMinutes + timer.longBreakMinutes;
  while (timer.deadline <= now) {
    if (timer.phase === "focus" && timer.round === 1) {
      const cycleDuration = cycleMinutes * minuteMs;
      timer.deadline += Math.floor((now - timer.deadline) / cycleDuration) * cycleDuration;
    }
    if (timer.phase === "focus") {
      timer.phase = timer.round === pomodoroRounds ? "long-break" : "break";
      timer.duration = (timer.phase === "long-break" ? timer.longBreakMinutes : timer.breakMinutes) * minuteMs;
    } else {
      timer.phase = "focus";
      timer.round = timer.round % pomodoroRounds + 1;
      timer.duration = timer.minutes * minuteMs;
    }
    timer.deadline += timer.duration;
  }
}

function updateFocusTimer() {
  clearTimeout(focusTimerTick);
  let remaining = focusTimerRemaining();
  if (focusTimer?.deadline != null) {
    if (remaining === 0) {
      advanceFocusTimer(focusTimer, Date.now());
      remaining = focusTimerRemaining();
      if (focusTimer.phase === "focus") tell("Break over. Focus round " + focusTimer.round + " started.");
      else showFinishCelebration("Time’s up! " + (focusTimer.phase === "long-break" ? "Your long break" : "Your break") + " has started.");
      void playFocusTimerChime(focusTimer, focusTimer.deadline);
    }
    focusTimerTick = setTimeout(updateFocusTimer, remaining % minuteMs || minuteMs);
  }
  const paused = Boolean(focusTimer && focusTimer.deadline === null);
  const label = focusTimerLabel(remaining);
  const phase = focusTimer?.phase === "long-break" ? "Long break" : focusTimer?.phase === "break" ? "Break" : "Focus";
  $("focusTimerIcon").hidden = Boolean(focusTimer);
  $("focusTimerRemaining").hidden = !focusTimer;
  $("focusTimerWidget").dataset.state = !focusTimer ? "idle" : paused ? "paused" : "running";
  setStudyText("focusTimerButtonLabel", phase);
  setStudyText("focusTimerRemaining", label);
  const status = phase + (paused ? " paused · " : " · ") + label + " remaining";
  if (!$("focusTimerPanel").inert) {
    const minutes = $("focusTimerMinutes").valueAsNumber;
    const duration = focusTimer?.duration ?? minutes * minuteMs;
    const validDuration = Boolean(focusTimer) || (Number.isInteger(minutes) && duration >= minuteMs && duration <= maxFocusTimerMs);
    const dial = $("focusTimerDial");
    dial.dataset.phase = focusTimer?.phase ?? "focus";
    dial.style.setProperty("--timer-progress", (validDuration ? (focusTimer ? remaining / duration : 1) * 100 : 0) + "%");
    setStudyText("focusTimerPhase", phase + (paused ? " paused" : ""));
    setStudyText("focusTimerDialTime", validDuration ? focusTimerLabel(focusTimer ? remaining : duration) : "—");
    $("focusTimerForm").hidden = Boolean(focusTimer);
    $("focusTimerControls").hidden = !focusTimer;
    $("focusTimerLess").disabled = remaining <= minuteMs;
    $("focusTimerMore").disabled = remaining >= maxFocusTimerMs;
    if (focusTimer) {
      const longBreakNext = focusTimer.round === pomodoroRounds;
      const next = focusTimer.phase === "focus" ?
        focusTimerLabel((longBreakNext ? focusTimer.longBreakMinutes : focusTimer.breakMinutes) * minuteMs) +
          (longBreakNext ? " long break next" : " break next") :
        focusTimerLabel(focusTimer.minutes * minuteMs) + " focus next";
      setStudyText("focusTimerNext", "Round " + focusTimer.round + " of " + pomodoroRounds + " · " + next);
    }
    setStudyText("focusTimerPause", paused ? "Resume" : "Pause");
  }
  const button = $("focusTimerButton");
  button.title = focusTimer ? "Focus timer · " + status : "Focus timer";
  button.setAttribute("aria-label", button.title);
  positionFocusTimerPanel();
}

function startFocusTimer(minutes, breakMinutes, longBreakMinutes) {
  if (![minutes, breakMinutes, longBreakMinutes].every(value => Number.isInteger(value) && value >= 1 && value * minuteMs <= maxFocusTimerMs)) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) {
      focusTimerAudio ??= new AudioContext();
      void focusTimerAudio.resume().catch(() => {});
    }
  } catch {
    // A window can run the timer silently.
  }
  const duration = minutes * minuteMs;
  focusTimer = {minutes, breakMinutes, longBreakMinutes, round:1, phase:"focus", deadline:Date.now() + duration, duration, remaining:0};
  setFocusTimerOpen(false);
  updateFocusTimer();
}

function adjustFocusTimer(deltaMinutes) {
  if (!focusTimer) return;
  const remaining = focusTimerRemaining();
  if (remaining > 0 && (deltaMinutes > 0 || remaining > minuteMs)) {
    const adjusted = between(remaining + deltaMinutes * minuteMs, minuteMs, maxFocusTimerMs);
    const change = adjusted - remaining;
    if (focusTimer.deadline === null) focusTimer.remaining = adjusted;
    else focusTimer.deadline += change;
    focusTimer.duration += change;
  }
  updateFocusTimer();
}

function positionFocusTimerPanel() {
  const panel = $("focusTimerPanel");
  if (panel.hidden || panel.inert) return;
  const anchor = $("focusTimerButton").getBoundingClientRect();
  const center = (anchor.left + anchor.right) / 2;
  const left = between(center - panel.offsetWidth / 2, 10, Math.max(10, window.innerWidth - panel.offsetWidth - 10));
  panel.style.setProperty("--timer-left", left + "px");
  panel.style.setProperty("--timer-top", (anchor.bottom + 7) + "px");
  panel.style.setProperty("--timer-origin", (center - left) + "px");
}

function setFocusTimerOpen(open, immediate = false) {
  const button = $("focusTimerButton");
  const panel = $("focusTimerPanel");
  if ((button.getAttribute("aria-expanded") === "true") === open && !immediate) return;
  if (!open && panel.contains(document.activeElement)) button.focus({preventScroll:true});
  button.setAttribute("aria-expanded", open);
  panel.inert = !open;
  const previous = focusTimerAnimation ? window.getComputedStyle(panel) : null;
  const interrupted = previous ? {opacity:Number(previous.opacity), transform:previous.transform, clipPath:previous.clipPath} : null;
  focusTimerAnimation?.cancel();
  focusTimerAnimation = null;
  delete panel.dataset.entering;
  const animate = !immediate && panel.animate && window.matchMedia?.("(prefers-reduced-motion: no-preference)")?.matches;
  panel.hidden = !open && !animate;
  positionFocusTimerPanel();
  if (!animate) return;
  const expanded = {opacity:1, transform:"translateY(0)", clipPath:"inset(0px round 14px)"};
  const tucked = tuckedDropdownFrame(panel, button.getBoundingClientRect());
  const frames = [interrupted ?? (open ? tucked : expanded), open ? expanded : tucked];
  if (open && !interrupted) {
    panel.dataset.entering = "true";
    frames.splice(1, 0, {offset:.25, opacity:1});
  }
  const animation = focusTimerAnimation = panel.animate(frames,
    {duration:open ? 380 : 200, easing:open ? "cubic-bezier(.2,.75,.22,1)" : "cubic-bezier(.4,0,.7,1)"});
  animation.finished.then(() => {
    if (focusTimerAnimation !== animation) return;
    focusTimerAnimation = null;
    delete panel.dataset.entering;
    panel.hidden = !open;
  }, () => {});
}

$("focusTimerButton").onclick = () => {
  setFocusTimerOpen($("focusTimerPanel").inert);
  updateFocusTimer();
};
function updateFocusTimerPresets() {
  for (const preset of $("focusTimerForm").querySelectorAll("[data-focus-minutes]")) {
    preset.setAttribute("aria-pressed", Number(preset.dataset.focusMinutes) === $("focusTimerMinutes").valueAsNumber);
  }
  updateFocusTimer();
}
$("focusTimerMinutes").oninput = updateFocusTimerPresets;
$("focusTimerForm").onclick = event => {
  const preset = event.target.closest("[data-focus-minutes]");
  if (!preset) return;
  $("focusTimerMinutes").value = preset.dataset.focusMinutes;
  updateFocusTimerPresets();
};
$("focusTimerForm").onsubmit = event => {
  event.preventDefault();
  startFocusTimer($("focusTimerMinutes").valueAsNumber, $("focusTimerBreakMinutes").valueAsNumber,
    $("focusTimerLongBreakMinutes").valueAsNumber);
};
$("focusTimerPause").onclick = () => {
  if (!focusTimer) return;
  const remaining = focusTimerRemaining();
  if (remaining === 0) {
    updateFocusTimer();
    return;
  }
  if (focusTimer.deadline === null) focusTimer.deadline = Date.now() + remaining;
  else {
    focusTimer.remaining = remaining;
    focusTimer.deadline = null;
  }
  updateFocusTimer();
};
$("focusTimerLess").onclick = () => adjustFocusTimer(-5);
$("focusTimerMore").onclick = () => adjustFocusTimer(5);
$("focusTimerEnd").onclick = () => {
  setFocusTimerOpen(false);
  focusTimer = null;
  updateFocusTimer();
  tell("Focus session ended.");
};
document.addEventListener("click", event => {
  if (!$("focusTimerWidget").contains(event.target)) setFocusTimerOpen(false);
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && focusTimer) updateFocusTimer();
});
window.addEventListener("focus", () => { if (focusTimer) updateFocusTimer(); });
window.addEventListener("resize", positionFocusTimerPanel);
if (typeof ResizeObserver === "function") {
  observeLayout(positionFocusTimerPanel, document.querySelector(".toolbar"),
    document.querySelector(".tools-right"), $("focusTimerButton"));
}

Object.entries({sidebarButton:"index", newWindow:"new", previous:"left", next:"right",
  zoomOut:"minus", zoomIn:"plus", paper:"contrast", notesButton:"note", moveNotes:"swap",
  nearbyButton:webWindow ? "saveBackup" : "phone", settingsButton:"settings", bookmarkPage:"bookmark", findButton:"search", findPrevious:"left", findNext:"right", findClose:"close", hideUiButton:"hideUi",
  fullscreenButton:"fullscreen", addCollectionTab:"plus", focusExit:"close",
  collapseHeader:"collapse", expandHeader:"expand", compactSidebarButton:"index", windowMinimize:"minus",
  windowMaximize:"maximize", windowClose:"close", spotifyArtworkIcon:"music", spotifyLargeArtworkIcon:"music", spotifyIdle:"music",
  spotifyPanelPrevious:"previousTrack", spotifyPanelNext:"nextTrack", spotifyPanelToggle:"play",
  spotifyPrevious:"previousTrack", spotifyNext:"nextTrack",
  spotifyToggle:"play", focusMusicPrevious:"previousTrack", focusMusicNext:"nextTrack",
  focusMusicToggle:"play"}).forEach(([id,name]) => buttonIcon(id,name));

let spotifyTimer, spotifyRequest, spotifyArtworkSource;
let spotifyReady = false;
let spotifyConnected = false;
let spotifyTimeline, spotifyTimelineTimer;
let spotifyPanelMotion;
let spotifySeekPreview = null;
let spotifySeekWrites = Promise.resolve(), spotifySeekRevision = 0;
let spotifyLastVolume = 50;
let spotifyVolumeTimer, spotifyVolumePending, spotifyVolumeInFlight = false;
let spotifyVolumeRevision = 0, spotifyConfirmedVolume = null, spotifyVolumeSettlesAt = 0;

function showSpotifyPlayback(state, updateVolume) {
  const playing = Boolean(state.playing);
  spotifyConnected = Boolean(state.connected);
  updateFocusMusic();
  const toggleLabel = playing ? "Pause" : "Play";
  for (const id of ["spotifyToggle", "spotifyPanelToggle", "focusMusicToggle"]) {
    const button = $(id);
    button.disabled = !state.canToggle;
    if (button.title !== toggleLabel) {
      buttonIcon(id, playing ? "pause" : "play");
      button.title = toggleLabel;
      button.setAttribute("aria-label", toggleLabel);
    }
  }
  $("focusMusicPrevious").disabled = !state.canPrevious;
  $("focusMusicNext").disabled = !state.canNext;
  $("spotifyPanelPrevious").disabled = !state.canPrevious;
  $("spotifyPanelNext").disabled = !state.canNext;
  const player = $("spotifyPlayer");
  const idle = $("spotifyIdle");
  const moveFocus = spotifyConnected ? $("spotifyWidget").contains(document.activeElement) && player.hidden :
    player.contains(document.activeElement) && !player.hidden;
  player.hidden = !spotifyConnected;
  idle.hidden = spotifyConnected;
  setStudyText("spotifyIdleMessage", state.message || "Spotify is closed or has no active playback session.");
  if (spotifyConnected) closeSpotifyStatus();
  else closeSpotifyPlayback();
  if (moveFocus) (spotifyConnected ? $("spotifyDetails") : idle).focus({preventScroll:true});

  const title = state.title || "Spotify";
  const artist = state.artist || "";
  setStudyText("spotifyTrack", title);
  setStudyText("spotifyArtist", artist);
  setStudyText("spotifyPanelTitle", title);
  setStudyText("spotifyPanelArtist", artist);
  $("spotifyDetails").title = [title, artist, "Playback settings"].filter(Boolean).join(" · ");

  const source = state.artwork || "";
  if (source !== spotifyArtworkSource) {
    spotifyArtworkSource = source;
    for (const id of ["spotifyArtwork", "spotifyLargeArtwork"]) {
      const artwork = $(id);
      artwork.hidden = true;
      if (source) artwork.src = source;
      else artwork.removeAttribute("src");
    }
  }
  spotifyTimeline = {position:state.position, duration:state.duration, canSeek:state.canSeek,
    playing, sampled:performance.now()};
  setStudyText("spotifySeekMessage", state.seekMessage || "");
  $("spotifyPlaybackPanel").dataset.playing = String(playing);
  updateSpotifyTimeline();

  $("spotifyPrevious").disabled = !state.canPrevious;
  $("spotifyNext").disabled = !state.canNext;
  if (updateVolume) {
    spotifyConfirmedVolume = Number.isFinite(state.volume) ? state.volume : null;
    renderSpotifyVolume(spotifyConfirmedVolume);
    setStudyText("spotifyVolumeMessage", state.volumeMessage ||
      (spotifyConfirmedVolume === null && state.connected ? "Volume is unavailable for this playback session." : ""));
  }
}

function spotifyTime(seconds) {
  if (!Number.isFinite(seconds)) return "—";
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

function updateSpotifyTimeline() {
  if ($("spotifyPlaybackPanel").hidden || !spotifyTimeline || document.hidden) return;
  const {position, duration, playing, sampled, canSeek} = spotifyTimeline;
  const known = Number.isFinite(position) && Number.isFinite(duration) && duration > 0;
  const elapsed = known ? (spotifySeekPreview === null ?
    between(position + (playing ? (performance.now() - sampled) / 1000 : 0), 0, duration) :
    spotifySeekPreview * duration) : null;
  const seek = $("spotifySeek");
  const percent = known ? elapsed / duration : 0;
  $("spotifyEcgFill").setAttribute("width", (percent * 300).toFixed(2));
  $("spotifyPlayhead").hidden = !known;
  $("spotifySongProgress").style.setProperty("--spotify-position", (percent * 100).toFixed(2) + "%");
  seek.disabled = !known || !canSeek;
  if (spotifySeekPreview === null) seek.value = Math.round(percent * 1000);
  if (known) seek.setAttribute("aria-valuetext", spotifyTime(elapsed) + " of " + spotifyTime(duration));
  else seek.removeAttribute("aria-valuetext");
  setStudyText("spotifyElapsed", spotifyTime(elapsed));
  setStudyText("spotifyDuration", spotifyTime(duration));
}

function setSpotifySeekPreview(value) {
  spotifySeekPreview = value;
  $("spotifyPlaybackPanel").dataset.scrubbing = String(value !== null);
  updateSpotifyTimeline();
}

function seekSpotify(fraction) {
  if ($("spotifySeek").disabled || !spotifyTimeline?.canSeek) return;
  const position = fraction * spotifyTimeline.duration;
  const revision = ++spotifySeekRevision;
  spotifyTimeline = {...spotifyTimeline, position, sampled:performance.now()};
  setSpotifySeekPreview(null);
  spotifySeekWrites = spotifySeekWrites.then(() => {
    if (revision === spotifySeekRevision) return refreshSpotify("seek", position);
  });
}

async function refreshSpotify(action = "status", level) {
  if (!spotifyReady || document.hidden) return;
  clearTimeout(spotifyTimer);
  const request = spotifyRequest = {};
  const volumeRevision = spotifyVolumeRevision;
  const canReadVolume = !spotifyVolumePending && performance.now() >= spotifyVolumeSettlesAt;
  let state;
  try {
    state = await call("spotify", action, ...(level === undefined ? [] : [level]));
  } catch {
    state = {message:"Couldn’t connect to Spotify."};
  }
  if (spotifyRequest !== request) return;
  showSpotifyPlayback(state, canReadVolume && volumeRevision === spotifyVolumeRevision);
  if (action === "toggle" && !state.connected) tell($("spotifyIdleMessage").textContent);
  spotifyTimer = setTimeout(() => { void refreshSpotify(); }, state.connected ? 4000 : 15000);
}

function syncSpotifyVisibility() {
  spotifyRequest = null;
  clearTimeout(spotifyTimer);
  if (spotifyReady && !document.hidden) void refreshSpotify();
}

function updateFocusMusic() {
  $("focusMusic").hidden = !controlsHidden || !spotifyConnected;
}

function closeSpotifyStatus(restoreFocus = false) {
  if ($("spotifyIdlePanel").hidden) return;
  $("spotifyIdlePanel").hidden = true;
  $("spotifyIdle").setAttribute("aria-expanded", false);
  if (restoreFocus) $("spotifyIdle").focus({preventScroll:true});
}

function closeSpotifyPlayback(restoreFocus = false) {
  const panel = $("spotifyPlaybackPanel");
  if (panel.hidden || panel.dataset.closing) return;
  const focusedInside = panel.contains(document.activeElement);
  clearInterval(spotifyTimelineTimer);
  setSpotifySeekPreview(null);
  $("spotifyDetails").setAttribute("aria-expanded", false);
  if (restoreFocus || focusedInside) ($("spotifyPlayer").hidden ? $("spotifyIdle") : $("spotifyDetails")).focus({preventScroll:true});
  animateSpotifyPanel(false);
}

function tuckedDropdownFrame(panel, anchor) {
  const left = Math.max(0, anchor.left - panel.offsetLeft);
  const right = Math.max(0, panel.offsetLeft + panel.offsetWidth - anchor.right);
  const height = anchor.bottom - anchor.top;
  const bottom = Math.max(0, panel.offsetHeight - height);
  return {opacity:0, transform:"translateY(" + (-height - 7) + "px)",
    clipPath:"inset(0px " + right + "px " + bottom + "px " + left + "px round 10px)"};
}

function animateSpotifyPanel(open) {
  const panel = $("spotifyPlaybackPanel");
  const motion = Boolean(panel.animate && window.matchMedia?.("(prefers-reduced-motion: no-preference)")?.matches);
  const previous = motion && spotifyPanelMotion ? window.getComputedStyle(panel) : null;
  const resting = {opacity:1, transform:"translateY(0)", clipPath:"inset(0px 0px 0px 0px round 17px)"};
  const tucked = tuckedDropdownFrame(panel, $("spotifyWidget").getBoundingClientRect());
  const start = previous
    ? {opacity:Number(previous.opacity), transform:previous.transform, clipPath:previous.clipPath}
    : open ? tucked : resting;
  spotifyPanelMotion?.cancel();
  spotifyPanelMotion = undefined;
  panel.inert = !open;
  delete panel.dataset.entering;
  delete panel.dataset.closing;
  if (!motion) {
    panel.hidden = !open;
    return;
  }
  panel.dataset[open ? "entering" : "closing"] = "true";
  const frames = [start, open ? resting : tucked];
  if (open && !previous) frames.splice(1, 0, {offset:.26, opacity:1});
  const animation = spotifyPanelMotion = panel.animate(frames,
    {duration:open ? 430 : 220, easing:open ? "cubic-bezier(.2,.75,.22,1)" : "cubic-bezier(.4,0,.7,1)"});
  animation.finished.then(() => {
    if (spotifyPanelMotion !== animation) return;
    spotifyPanelMotion = undefined;
    panel.hidden = !open;
    delete panel.dataset.entering;
    delete panel.dataset.closing;
  }, () => {});
}

function positionSpotifyPlayback() {
  const panel = $("spotifyPlaybackPanel");
  const anchor = $("spotifyWidget").getBoundingClientRect?.();
  if (panel.hidden || !anchor) return;
  const left = between((anchor.left + anchor.right - panel.offsetWidth) / 2,
    10, Math.max(10, window.innerWidth - panel.offsetWidth - 10));
  panel.style.setProperty("--spotify-panel-left", left + "px");
  panel.style.setProperty("--spotify-panel-top", anchor.bottom + 7 + "px");
  panel.style.setProperty("--spotify-panel-origin", ((anchor.left + anchor.right) / 2 - left) + "px");
}

function renderSpotifyVolume(level) {
  const slider = $("spotifyVolume");
  const mute = $("spotifyMute");
  slider.disabled = mute.disabled = level === null;
  if (level !== null) slider.value = level;
  setStudyText("spotifyVolumeLabel", level === null ? "—" : level + "%");
  const label = level === 0 ? "Unmute" : "Mute";
  if (mute.title !== label || !mute.innerHTML) {
    buttonIcon("spotifyMute", level === 0 ? "volumeMuted" : "volume");
    mute.title = label;
    mute.setAttribute("aria-label", label);
  }
  if (level) spotifyLastVolume = level;
}

function changeSpotifyVolume(level, immediate = true) {
  if (!spotifyVolumePending && level === spotifyConfirmedVolume) return;
  if (level !== spotifyVolumePending?.level) {
    spotifyVolumePending = {level};
    spotifyVolumeRevision++;
  }
  renderSpotifyVolume(level);
  setStudyText("spotifyVolumeMessage", "");
  clearTimeout(spotifyVolumeTimer);
  if (immediate) void flushSpotifyVolume();
  else spotifyVolumeTimer = setTimeout(() => { void flushSpotifyVolume(); }, 100);
}

async function flushSpotifyVolume() {
  if (spotifyVolumeInFlight) return;
  spotifyVolumeInFlight = true;
  while (spotifyVolumePending) {
    const command = spotifyVolumePending;
    let error = "";
    try {
      const state = await call("spotify", "volume", command.level);
      error = state.volumeMessage || (!state.connected ? state.message || "Spotify couldn’t change the volume." : "");
    } catch {
      error = "Spotify couldn’t change the volume.";
    }
    if (!error) {
      spotifyConfirmedVolume = command.level;
      spotifyVolumeSettlesAt = performance.now() + 1500;
    }
    if (spotifyVolumePending === command) {
      spotifyVolumePending = null;
      if (error) {
        renderSpotifyVolume(spotifyConfirmedVolume);
        setStudyText("spotifyVolumeMessage", error);
      }
    }
  }
  spotifyVolumeInFlight = false;
}

$("spotifyDetails").onclick = () => {
  const panel = $("spotifyPlaybackPanel");
  if (!panel.hidden && !panel.dataset.closing) {
    closeSpotifyPlayback();
    return;
  }
  panel.hidden = false;
  $("spotifyDetails").setAttribute("aria-expanded", true);
  positionSpotifyPlayback();
  animateSpotifyPanel(true);
  updateSpotifyTimeline();
  spotifyTimelineTimer = setInterval(updateSpotifyTimeline, 150);
  void refreshSpotify();
};
window.addEventListener?.("resize", positionSpotifyPlayback);
$("spotifySeek").oninput = event => setSpotifySeekPreview(Number(event.target.value) / 1000);
$("spotifySeek").onchange = event => seekSpotify(Number(event.target.value) / 1000);
$("spotifySeek").onpointercancel = () => setSpotifySeekPreview(null);
$("spotifySeek").onblur = () => setSpotifySeekPreview(null);
$("spotifySeek").onkeydown = event => {
  const direction = {"ArrowLeft":-1, "ArrowDown":-1, "ArrowRight":1, "ArrowUp":1}[event.key];
  if (!direction || !spotifyTimeline?.duration) return;
  event.preventDefault();
  const fraction = Number(event.target.value) / 1000 + direction * 5 / spotifyTimeline.duration;
  seekSpotify(between(fraction, 0, 1));
  event.stopPropagation();
};
$("spotifyVolume").oninput = event => changeSpotifyVolume(Number(event.target.value), false);
$("spotifyVolume").onchange = event => changeSpotifyVolume(Number(event.target.value));
$("spotifyMute").onclick = () => changeSpotifyVolume(Number($("spotifyVolume").value) ? 0 : spotifyLastVolume);

$("spotifyIdle").onclick = () => {
  if (!$("spotifyIdlePanel").hidden) {
    closeSpotifyStatus();
    return;
  }
  $("spotifyIdlePanel").hidden = false;
  $("spotifyIdle").setAttribute("aria-expanded", true);
  void refreshSpotify();
};
document.addEventListener("click", event => {
  if (!$("spotifyWidget").contains(event.target)) {
    closeSpotifyStatus();
    closeSpotifyPlayback();
  }
});
for (const id of ["spotifyArtwork", "spotifyLargeArtwork"]) {
  $(id).onload = () => { $(id).hidden = !spotifyArtworkSource; };
  $(id).onerror = () => { $(id).hidden = true; };
}
for (const [id, action] of [["spotifyToggle", "toggle"], ["spotifyPrevious", "previous"],
  ["spotifyNext", "next"], ["focusMusicToggle", "toggle"], ["focusMusicPrevious", "previous"], ["focusMusicNext", "next"],
  ["spotifyPanelToggle", "toggle"], ["spotifyPanelPrevious", "previous"], ["spotifyPanelNext", "next"]]) {
  $(id).onclick = () => { void refreshSpotify(action); };
}

async function setupWindowControls() {
  if (!localWindow) return;
  try {
    $("windowControls").hidden = !await call("enableWindowControls");
  } catch {
    $("windowControls").hidden = true;
  } finally {
    document.title = "Folio — Study reader";
  }
}

async function windowAction(action) {
  try {
    if (action === "close") {
      clock();
      flushTime(true);
      await writes;
    }
    await call("windowAction", action);
  } catch (error) {
    tell(error.message);
  }
}

for (const [id, action] of [["windowMinimize", "minimize"], ["windowMaximize", "maximize"], ["windowClose", "close"]]) {
  $(id).onclick = () => { void windowAction(action); };
}
$("appHeader").addEventListener("pointerdown", event => {
  if (!$("windowControls").hidden && event.button === 0 && !event.target.closest("button,#spotifyWidget,.collection-tab")) {
    void windowAction("move");
  }
});
$("collapseHeader").onclick = () => setHeaderCollapsed(true);
$("expandHeader").onclick = () => setHeaderCollapsed(false);
$("focusExit").onclick = () => setControlsHidden(false);
$("openFolder").insertAdjacentHTML("afterbegin",icon("folder"));
$("openFile").insertAdjacentHTML("afterbegin",icon("file"));
updateStudyPauseButton();
buttonIcon("addPageNote", "plus");
buttonIcon("captureDiagram", "camera");
$("exportNotes").insertAdjacentHTML("afterbegin",icon("export"));

$("openFolder").onclick = () => pick("folder");
$("openFile").onclick = () => pick("file");
$("openBackup").onclick = () => pick("folio");
$("addCollectionTab").onclick = () => {
  if ($("home").hidden) showHome();
  $("openFolder").focus({preventScroll:true});
};
const collectionTabStrip = $("collectionTabs");
collectionTabStrip.onpointerdown = event => {
  suppressCollectionTabClick = false;
  if (!event.isPrimary || event.button !== 0 || collectionTabs.length < 2) return;
  const element = event.target.closest(".collection-tab");
  if (!element || event.target.closest(".collection-close,.collection-rename")) return;
  collectionTabDrag = {nav:collectionTabStrip, element, from:collectionTabIndex(element),
    pointerId:event.pointerId, startX:event.clientX, grabX:event.clientX - element.getBoundingClientRect().left};
};
document.addEventListener("pointermove", event => {
  const drag = collectionTabDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  drag.pointerX = event.clientX;
  if (drag.started || Math.abs(drag.pointerX - drag.startX) < 5) return;
  drag.nav.setPointerCapture(event.pointerId);
  drag.started = true;
  drag.focusedButton = drag.element.contains(document.activeElement) ? document.activeElement : null;
  suppressCollectionTabClick = true;
  drag.element.classList.add("dragging");
  previewCollectionTabDrag();
});
document.addEventListener("pointerup", event => {
  const drag = collectionTabDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  if (drag.started) {
    drag.pointerX = event.clientX;
    previewCollectionTabDrag(false);
  }
  finishCollectionTabDrag(true);
});
document.addEventListener("pointercancel", event => {
  if (event.pointerId === collectionTabDrag?.pointerId) finishCollectionTabDrag(false);
});
collectionTabStrip.addEventListener("lostpointercapture", event => {
  if (event.target === collectionTabStrip && event.pointerId === collectionTabDrag?.pointerId) {
    finishCollectionTabDrag(false);
  }
});
window.addEventListener("blur", () => finishCollectionTabDrag(false));
collectionTabStrip.onkeydown = event => {
  if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || collectionTabDrag) return;
  const button = event.target.closest(".collection-switch");
  const direction = {"ArrowLeft":-1, "ArrowRight":1}[event.key];
  if (!button || !direction) return;
  event.preventDefault();
  event.stopPropagation();
  const element = button.parentElement;
  const from = collectionTabIndex(element);
  const neighbor = collectionTabStrip.children[from + direction];
  if (!neighbor) return;
  collectionTabStrip.insertBefore(element, direction < 0 ? neighbor : neighbor.nextElementSibling);
  moveCollectionTab(from, from + direction);
  button.focus({preventScroll:true});
  button.scrollIntoView({block:"nearest", inline:"nearest"});
};
collectionTabStrip.onclick = event => {
  if (collectionTabDrag?.started || (suppressCollectionTabClick && event.detail)) return;
  const button = event.target.closest("button");
  if (!button) return;
  const index = collectionTabIndex(button.parentElement);
  if (index < 0) return;
  if (button.matches(".collection-close")) closeCollectionTab(index);
  else if (button.matches(".collection-rename")) openTabRename(collectionTabs[index]);
  else if (button.matches(".collection-switch")) void switchCollectionTab(collectionTabs[index]);
};
$("renameTabForm").onsubmit = event => {
  event.preventDefault();
  void renameTab($("renameTabName").value.trim());
};
$("renameTabReset").onclick = () => { void renameTab(""); };
$("renameTabCancel").onclick = () => $("renameTabDialog").close();
$("homeButton").onclick = () => {
  if (!$("home").hidden && activeTab) void switchCollectionTab(activeTab);
  else showHome();
};
$("recentList").onclick = event => {
  const button = event.target.closest("[data-recent]");
  if (button) {
    const item = recent[button.dataset.recent];
    if (item) void openCollection(item.path,item.kind);
  }
};
$("theme").onclick = () => {
  switchThemeMode((requestedMode ?? settings.theme) === "dark" ? "light" : "dark");
};
$("settingsButton").onclick = () => {
  $("themePicker").open = false;
  $("pageLayout").value = settings.pageLayout;
  $("cumulativeProgress").checked = settings.progressMode === "cumulative";
  $("readProgress").checked = settings.progressMode === "read";
  $("dyslexiaMode").checked = Boolean(settings.dyslexiaMode);
  syncDrawingControls();
  $("settingsDialog").showModal();
};
$("dyslexiaMode").onchange = event => {
  preference("dyslexiaMode", event.target.checked);
  showOriginalPdf = false;
  applyDyslexiaMode();
  for (const doc of collection?.docs || []) {
    for (const sheet of doc.sheets) drawMarks(doc, sheet);
  }
  if (activeTab?.notesCollection) void renderNoteCompilation(activeTab);
};
$("pdfTextView").onclick = () => {
  showOriginalPdf = !showOriginalPdf;
  applyDyslexiaMode();
};
function applyDyslexiaMode() {
  clearSelection();
  stopDiagramCapture();
  const enabled = Boolean(settings.dyslexiaMode);
  const reading = enabled && !showOriginalPdf;
  anchorLayout(() => {
    document.documentElement.classList.toggle("dyslexia-mode", enabled);
    $("pages").classList.toggle("reading-text-view", reading);
    $("pdfTextView").hidden = !enabled;
    $("pdfTextView").textContent = reading ? "Original PDF" : "Reading text";
  });
}
$("pageLayout").onchange = event => {
  preference("pageLayout", event.target.value === "dual" ? "dual" : "single");
  applyPageLayout();
  updateHeader();
};
function applyPageLayout() {
  anchorLayout(() => {
    $("pages").classList.toggle("dual-pages", settings.pageLayout === "dual");
    resizePages();
  });
}
$("themeOptions").onclick = event => {
  const choice = event.target.closest("[data-theme-choice]");
  if (!choice || !Object.hasOwn(themes, choice.dataset.themeChoice)) return;
  preference("colorTheme", choice.dataset.themeChoice);
  appearance();
  $("themePicker").open = false;
  $("themeSummary").focus();
};
$("themeModeSelect").onchange = event => {
  switchThemeMode(event.target.value);
};
$("settingsDone").onclick = () => $("settingsDialog").close();
$("creatorProfile").onclick = async event => {
  event.preventDefault();
  $("creatorProfileStatus").textContent = "";
  try {
    if (await call("openCreatorProfile")) return;
  } catch (error) {
    console.warn(error);
  }
  $("creatorProfileStatus").textContent = "Couldn’t open GitHub in your browser.";
};
buttonIcon("coffeeIcon", "coffee");
for (const [open, dialog, done] of [
  ["openCoffee", "coffeeDialog", "coffeeDone"],
  ["openTerms", "termsDialog", "termsDone"],
  ["openPrivacy", "privacyDialog", "privacyDone"]
]) {
  $(open).onclick = () => $(dialog).showModal();
  $(done).onclick = () => $(dialog).close();
}
$("openHotkeys").onclick = () => {
  editingHotkey = null;
  drawHotkeys();
  $("hotkeysStatus").textContent = "";
  $("hotkeysDialog").showModal();
};
$("closeHotkeys").onclick = () => $("hotkeysDialog").close();
$("resetHotkeys").onclick = () => {
  editingHotkey = null;
  preference("hotkeys", {});
  drawHotkeys();
  $("hotkeysStatus").textContent = "Default shortcuts restored.";
};
$("hideUiButton").onclick = () => setControlsHidden(true);
$("fullscreenButton").onclick = () => { void toggleFullscreen(); };
document.addEventListener("fullscreenchange", updateFullscreenButton);
for (const id of ["cumulativeProgress", "readProgress"]) {
  $(id).onchange = event => {
    if (!event.target.checked) return;
    preference("progressMode", event.target.value);
    drawIndex();
    updateProgress();
  };
}
$("paper").onclick = () => {
  const next = !$("pages").classList.contains("dark-paper");
  preference("paper", next === (settings.theme === "dark") ? null : next);
  appearance();
};
function updateDeckIndex() {
  const guideNeedsDecks = guidedTour && guidedTour.tab === activeTab && [1, 3].includes(guidedTour.step);
  const compact = phoneViewport?.matches;
  const visible = (compact ? mobileDeckOpen : settings.sidebar) || guideNeedsDecks;
  if (webWindow) {
    $("webDeckBackdrop").hidden = !compact || !visible;
    $("webDeckClose").hidden = !compact;
    $("webDeckButton").setAttribute("aria-expanded", Boolean(compact && visible));
  }
  if (!visible) {
    finishDeckDrag(false);
    closeDeckMenu();
  }
  $("sidebar").hidden = !visible;
  $("sidebarButton").setAttribute("aria-expanded", visible);
  $("compactSidebarButton").setAttribute("aria-expanded", visible);
  updateRestoreDecks();
}
function toggleDeckIndex() {
  if (phoneViewport?.matches) {
    mobileDeckOpen = !mobileDeckOpen;
    updateDeckIndex();
    if (mobileDeckOpen) $("webDeckClose").focus({preventScroll:true});
    return;
  }
  preference("sidebar", !settings.sidebar);
  updateDeckIndex();
}
$("sidebarButton").onclick = $("compactSidebarButton").onclick = toggleDeckIndex;
$("showDecks").onclick = () => showSidebarView("decks");
$("showBookmarks").onclick = () => showSidebarView("bookmarks");
const deckList = $("deckList");
let deckMenuTarget;
let changingDeckMembership = false;
function updateRestoreDecks() {
  $("restoreDecks").hidden = !collection?.removedFiles?.length;
}
async function changeDeckMembership(open, filename, included) {
  if (changingDeckMembership) return false;
  changingDeckMembership = true;
  try {
    await deckOrderWrites;
    await call("set_deck_included", open.path, filename, included);
    const tabs = collectionTabs.filter(tab => tab.collection?.path === open.path);
    for (const tab of tabs) {
      const item = tab.collection;
      const fresh = await call("collection", item.path, item.kind, item.scope);
      updateOpenFolder(item, fresh);
    }
    tell(included ? "Deck restored." : "Deck removed from this collection.");
    return true;
  } catch (error) {
    tell(error.message);
    return false;
  } finally {
    changingDeckMembership = false;
  }
}
function showRestoreDeckDialog(open, onRestored) {
  const list = $("removedDeckList");
  const dialog = $("restoreDeckDialog");
  list.replaceChildren(...open.removedFiles.map(filename => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button";
    button.textContent = filename;
    button.onclick = async () => {
      list.querySelectorAll("button").forEach(item => { item.disabled = true; });
      if (await changeDeckMembership(open, filename, true)) {
        if (dialog.open) dialog.close();
        onRestored(filename);
      } else list.querySelectorAll("button").forEach(item => { item.disabled = false; });
    };
    return button;
  }));
  dialog.showModal();
}
$("restoreDecks").onclick = () => {
  const open = collection;
  showRestoreDeckDialog(open, filename => {
    if (collection === open) deckList.children[open.docs.findIndex(doc => doc.filename === filename)]?.focus();
  });
};
function closeDeckMenu(restoreFocus = false) {
  const target = deckMenuTarget;
  deckMenuTarget = null;
  $("deckMenu").hidden = true;
  if (restoreFocus) target?.row.focus({preventScroll:true});
}
function showDeckMenu(row, event) {
  const doc = collection?.docs[Number(row?.dataset.deck)];
  if (!doc || deckDrag?.started) return;
  event.preventDefault();
  const menu = $("deckMenu");
  const bounds = row.getBoundingClientRect();
  const atPointer = event.clientX || event.clientY;
  deckMenuTarget = {doc, row};
  const remove = $("removeDeck");
  remove.hidden = collection.kind !== "folder";
  remove.disabled = collection.docs.length < 2;
  remove.title = remove.disabled ? "Keep at least one deck in the collection" : "";
  menu.hidden = false;
  menu.style.left = between(atPointer ? event.clientX : bounds.left, 4, window.innerWidth - menu.offsetWidth - 4) + "px";
  menu.style.top = between(atPointer ? event.clientY : bounds.bottom, 4, window.innerHeight - menu.offsetHeight - 4) + "px";
  $("resetDeckProgress").focus({preventScroll:true});
}
deckList.addEventListener("contextmenu", event => showDeckMenu(event.target.closest("[data-deck]"), event));
$("removeDeck").onclick = async () => {
  const target = deckMenuTarget;
  const open = collection;
  const index = Number(target?.row.dataset.deck);
  closeDeckMenu(true);
  if (target && await changeDeckMembership(open, target.doc.filename, false) && collection === open) {
    deckList.children[Math.min(index, open.docs.length - 1)]?.focus({preventScroll:true});
  }
};
document.addEventListener("pointerdown", event => {
  if (deckMenuTarget && !$("deckMenu").contains(event.target)) closeDeckMenu();
}, true);
deckList.addEventListener("scroll", () => closeDeckMenu());
window.addEventListener("resize", () => closeDeckMenu());
window.addEventListener("blur", () => closeDeckMenu());
$("deckMenu").addEventListener("focusout", event => {
  if (!$("deckMenu").contains(event.relatedTarget)) closeDeckMenu();
});
$("resetDeckProgress").onclick = () => {
  const target = deckMenuTarget;
  closeDeckMenu(true);
  if (target && collection?.docs.includes(target.doc)) openProgressReset(target.doc);
};
deckList.onpointerdown = event => {
  suppressDeckClick = false;
  if (!event.isPrimary || event.button !== 0 || !deckList.classList.contains("reorderable")) return;
  const row = event.target.closest("[data-deck]");
  if (!row || (event.pointerType === "touch" && !event.target.closest(".deck-grip"))) return;
  deckDrag = {list:deckList, row, pointerId:event.pointerId, startX:event.clientX, startY:event.clientY};
};
document.addEventListener("pointermove", event => {
  const drag = deckDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  drag.pointerX = event.clientX;
  drag.pointerY = event.clientY;
  if (drag.started || Math.hypot(drag.pointerX - drag.startX, drag.pointerY - drag.startY) < 5) return;
  deckList.setPointerCapture(event.pointerId);
  drag.started = true;
  drag.restoreFocus = document.activeElement === drag.row;
  drag.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const bounds = drag.row.getBoundingClientRect();
  drag.grabX = drag.startX - bounds.left;
  drag.grabY = drag.startY - bounds.top;
  const preview = drag.preview = drag.row.cloneNode(true);
  preview.classList.add("deck-drag-preview");
  preview.setAttribute("aria-hidden", "true");
  preview.inert = true;
  preview.style.width = bounds.width + "px";
  document.body.append(preview);
  suppressDeckClick = true;
  drag.row.classList.add("dragging");
  previewDeckDrag();
});
document.addEventListener("pointerup", event => {
  if (event.pointerId !== deckDrag?.pointerId) return;
  if (deckDrag.started) {
    deckDrag.pointerX = event.clientX;
    deckDrag.pointerY = event.clientY;
    previewDeckDrag(false);
  }
  finishDeckDrag(true);
});
document.addEventListener("pointercancel", event => {
  if (event.pointerId === deckDrag?.pointerId) finishDeckDrag(false);
});
deckList.addEventListener("lostpointercapture", event => {
  if (event.target === deckList && event.pointerId === deckDrag?.pointerId) finishDeckDrag(false);
});
window.addEventListener("blur", () => finishDeckDrag(false));
deckList.onkeydown = event => {
  if ((event.shiftKey && event.key === "F10") || event.key === "ContextMenu") {
    showDeckMenu(event.target.closest("[data-deck]"), event);
    return;
  }
  if (!deckList.classList.contains("reorderable") || deckDrag ||
      !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) return;
  const direction = {ArrowUp:-1, ArrowDown:1}[event.key];
  const row = event.target.closest("[data-deck]");
  if (!direction || !row) return;
  event.preventDefault();
  event.stopPropagation();
  const to = Number(row.dataset.deck) + direction;
  if (to < 0 || to >= collection.docs.length) return;
  moveDeck(row, to);
  row.focus({preventScroll:true});
  row.scrollIntoView({block:"nearest"});
};
deckList.onclick = event => {
  if (deckDrag?.started || (suppressDeckClick && event.detail)) return;
  const button = event.target.closest("[data-deck]");
  if (button) {
    closePhoneDecks();
    void openDeck(collection.docs[button.dataset.deck], undefined, true);
  }
};
$("bookmarkList").onclick = event => {
  const entry = event.target.closest("[data-bookmark-deck]");
  const doc = collection?.docs.find(item => item.filename === entry?.dataset.bookmarkDeck);
  if (!doc) return;
  const remove = event.target.closest("[data-remove-page]");
  if (remove) {
    remove.disabled = true;
    void persistBookmark(doc, Number(remove.dataset.removePage), null).catch(() => { remove.disabled = false; });
    return;
  }
  const button = event.target.closest("[data-bookmark-page]");
  if (button) {
    closePhoneDecks();
    void openDeck(doc, Number(button.dataset.bookmarkPage), true);
  }
};
$("newWindow").onclick = () => {
  if (current) call("newWindow", {path:current.doc.path, kind:"file", page:current.number,
    scope:collection.scope}).catch(error => tell(error.message));
};
const nearbyDialog = $("nearbyDialog");
let nearbySession = null;
let nearbyRequest = 0;
let nearbyPreparing = false;
let nearbyReceived = null;

let nearbyProgressTimeout;

function showNearbyProgress(label, percent = null, complete = false) {
  clearTimeout(nearbyProgressTimeout);
  const pill = $("nearbyTransferPill");
  pill.hidden = !label;
  $("nearbyPanelBar").hidden = !label || complete;
  if (!label) return;
  $("nearbyTransferLabel").textContent = label;
  pill.setAttribute("aria-label", label + ". Open Nearby");
  for (const id of ["nearbyTransferBar", "nearbyPanelBar"]) {
    if (percent === null) $(id).removeAttribute("value");
    else $(id).value = percent;
  }
  if (complete) nearbyProgressTimeout = setTimeout(() => showNearbyProgress(null), 2500);
}

function updateNearbyTransfer(progress) {
  if (!progress?.total) {
    showNearbyProgress("Waiting for phone");
    return;
  }
  const percent = Math.min(100, Math.floor(progress.bytes * 100 / progress.total));
  const direction = progress.direction === "receive" ? "Receiving" : "Sending";
  showNearbyProgress(percent === 100 ? "Finishing transfer…" : direction + " " + percent + "%", percent);
}

let nearbyHelpInfo;

function renderNearbyHelp() {
  if (!nearbyHelpInfo) return;
  const activePort = nearbySession && !nearbySession.done ? nearbySession.port : null;
  const port = activePort ?? (settings.nearbyPort ?? nearbyHelpInfo.port);
  $("nearbyHelpPort").textContent = "Current TCP port " + port + " · Default " + nearbyHelpInfo.defaultPort;
  const template = $("nearbyHelp-" + nearbyHelpInfo.platform);
  const area = $("nearbyPlatformHelp");
  area.replaceChildren();
  if (!template) return;
  const content = template.content.cloneNode(true);
  for (const command of content.querySelectorAll("[data-nearby-command]")) {
    command.textContent = command.textContent.replaceAll("PORT", String(port));
  }
  area.append(content);
}

$("nearbyHelp").addEventListener("toggle", async () => {
  if (!$("nearbyHelp").open) return;
  try {
    nearbyHelpInfo = await call("nearby_connection_help");
    renderNearbyHelp();
  } catch (error) {
    $("nearbyHelpPort").textContent = error.message;
  }
});

function nearbySelection() {
  return [...$("nearbyDeckList").querySelectorAll('input:checked')].map(box => box.value);
}

function nearbyButtons(enabled) {
  const available = enabled && nearbySelection().length > 0;
  $("nearbySync").disabled = !available;
  $("nearbyReceive").disabled = !enabled;
  $("nearbyDeckPicker").disabled = !enabled;
  $("nearbyPort").disabled = !enabled;
  const boxes = [...$("nearbyDeckList").querySelectorAll("input")];
  $("nearbySelectAll").textContent = boxes.every(box => box.checked) ? "Clear selection" : "Select all";
}

function drawNearbyDecks() {
  const docs = !$("reader").hidden && current?.doc?.total ? collection.docs : [];
  const boxes = docs.map(doc => {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = doc.id;
    box.checked = doc === current?.doc;
    label.append(box, displayTitle(doc));
    return label;
  });
  $("nearbyDeckList").replaceChildren(...boxes);
  $("nearbyDeckPicker").hidden = boxes.length < 2;
  $("nearbySync").hidden = !boxes.length;
}

function clearNearbyCode() {
  $("nearbyQr").hidden = $("nearbyCodeField").hidden = $("nearbyAddress").hidden = true;
  $("nearbyQr").removeAttribute("src");
  $("nearbyCode").value = "";
}

function stopNearby() {
  nearbyRequest += 1;
  nearbyPreparing = false;
  $("nearbyCancelTransfer").hidden = true;
  showNearbyProgress(null);
  if (!nearbySession) return;
  const {id, timer} = nearbySession;
  nearbySession = null;
  clearInterval(timer);
  void call("nearby_stop", id).catch(() => {});
}

async function applyNearbyStudy(open, doc) {
  const info = await call("metadata", doc.id, open.scope);
  if (collection !== open || !open.docs.includes(doc)) return;
  doc.notes = info.notes;
  doc.position = info.position;
  doc.bookmarks = info.bookmarks;
  doc.bookmarkDescriptions = info.bookmarkDescriptions;
  doc.sheets.forEach(sheet => {
    drawPageBookmark(doc, sheet);
    drawMarks(doc, sheet);
  });
  drawBookmarks();
  updateNotes();
  await syncReading();
}

async function startNearby(receiving = false) {
  const open = collection;
  const selected = nearbySelection();
  if (!receiving && (!open || !selected.length)) return;
  const port = $("nearbyPort");
  if (!port.checkValidity()) {
    $("nearbyConnection").open = true;
    port.reportValidity();
    return;
  }
  const request = ++nearbyRequest;
  nearbyPreparing = true;
  showNearbyProgress("Preparing Nearby…");
  $("nearbyCancelTransfer").hidden = false;
  nearbyButtons(false);
  clearNearbyCode();
  $("nearbyOpenReceived").hidden = true;
  nearbyReceived = null;
  $("nearbyStatus").textContent = receiving ? "Choose where to save the PDF."
    : selected.length === 1 ? "Preparing the deck…" : "Preparing the selected decks…";
  try {
    const destination = receiving ? await call("choose", "folder") : null;
    if (request !== nearbyRequest) return;
    if (receiving && !destination) {
      nearbyPreparing = false;
      showNearbyProgress(null);
      $("nearbyCancelTransfer").hidden = true;
      $("nearbyStatus").textContent = "Choose Receive from phone when you’re ready.";
      nearbyButtons(true);
      return;
    }
    const selectedPort = port.value === "" ? null : port.valueAsNumber;
    if (selectedPort !== (settings.nearbyPort ?? null)) {
      await save("setting", "nearbyPort", selectedPort);
      settings.nearbyPort = selectedPort;
    }
    await writes;
    if (request !== nearbyRequest) return;
    const session = receiving ? await call("nearby_receive", destination)
      : await call("nearby_start", selected, open.scope, "sync", open.title);
    if (request !== nearbyRequest) {
      void call("nearby_stop", session.id).catch(() => {});
      return;
    }
    nearbySession = session;
    nearbyPreparing = false;
    if ($("nearbyHelp").open) renderNearbyHelp();
    updateNearbyTransfer(null);
    const expiry = " The code expires in " + session.seconds / 60 + " minutes.";
    $("nearbyStatus").textContent = (session.qr
      ? "In Folio on Android, open Nearby and tap Scan QR."
      : "Copy the pairing code and paste it into Nearby on Android.") + expiry;
    $("nearbyCode").value = session.code;
    $("nearbyCodeField").hidden = false;
    if (session.addresses?.length && session.port) {
      $("nearbyAddress").textContent = "Desktop addresses " +
        session.addresses.map(address => address + ":" + session.port).join(" · ");
      $("nearbyAddress").hidden = false;
    }
    if (session.qr) {
      $("nearbyQr").src = session.qr;
      $("nearbyQr").hidden = false;
    }
    session.timer = setInterval(async () => {
      if (session.polling) return;
      session.polling = true;
      try {
        const {closed, result, progress} = await call("nearby_status", session.id);
        if (nearbySession !== session || session.done) return;
        if (!closed && !result) {
          updateNearbyTransfer(progress);
          return;
        }
        session.done = true;
        if (result?.received || result?.synced || result?.complete) showNearbyProgress("Transfer complete", 100, true);
        else showNearbyProgress(null);
        $("nearbyCancelTransfer").hidden = true;
        clearInterval(session.timer);
        clearNearbyCode();
        if (result?.received) {
          nearbyReceived = result;
          $("nearbyOpenReceived").hidden = false;
          const active = collection?.docs.find(doc => doc.path === result.received);
          if (active) await applyNearbyStudy(collection, active);
          if (request !== nearbyRequest) return;
          $("nearbyStatus").textContent = result.conflicts
            ? "Received " + result.name + ". Desktop edits were kept where changes conflicted."
            : "Received " + result.name + " with notes and bookmarks.";
        } else if (result?.decks) {
          for (const deck of result.decks) {
            const doc = open.docs.find(item => item.id === deck.doc);
            if (doc) await applyNearbyStudy(open, doc);
          }
          if (request !== nearbyRequest) return;
          const count = result.decks.length;
          const conflicts = result.decks.some(deck => deck.conflicts);
          $("nearbyStatus").textContent = !result.complete
            ? "Pairing expired. " + count + " of " + selected.length + " decks completed."
            : count + (conflicts ? " decks synced. Desktop changes were kept where edits conflicted." : " decks synced.");
        } else if (result?.synced) {
          const doc = open.docs.find(item => item.id === selected[0]);
          if (doc) await applyNearbyStudy(open, doc);
          if (request !== nearbyRequest) return;
          $("nearbyStatus").textContent = result.conflicts
            ? "Synced. Desktop changes were kept where both devices changed the same item."
            : "PDF and study progress synced.";
        } else $("nearbyStatus").textContent = "Pairing expired. Start a new transfer.";
        if (!nearbyDialog.open && result) tell($("nearbyStatus").textContent);
        drawNearbyDecks();
        nearbyButtons(true);
      } catch (error) {
        if (nearbySession !== session) return;
        stopNearby();
        clearNearbyCode();
        $("nearbyStatus").textContent = error.message;
        nearbyButtons(true);
      } finally {
        session.polling = false;
      }
    }, 450);
  } catch (error) {
    if (request !== nearbyRequest) return;
    nearbyPreparing = false;
    showNearbyProgress(null);
    $("nearbyCancelTransfer").hidden = true;
    $("nearbyStatus").textContent = error.message;
    nearbyButtons(true);
  }
}

$("nearbyButton").onclick = () => {
  if (nearbyPreparing || (nearbySession && !nearbySession.done)) {
    nearbyDialog.showModal();
    return;
  }
  if (nearbyReceived) {
    drawNearbyDecks();
    nearbyButtons(true);
    nearbyDialog.showModal();
    return;
  }
  $("nearbyOpenReceived").hidden = true;
  drawNearbyDecks();
  clearNearbyCode();
  nearbyButtons(true);
  $("nearbyPort").value = settings.nearbyPort ?? "";
  $("nearbyPhoneAddress").value = settings.nearbyPhoneAddress ?? "";
  $("nearbyFirewallStatus").textContent = "";
  $("nearbyFirewallSetup").hidden = true;
  void call("nearby_firewall_available").then(available => {
    $("nearbyFirewallSetup").hidden = !available;
  }).catch(() => {});
  $("nearbyConnection").open = false;
  $("nearbyHelp").open = false;
  $("nearbyStatus").textContent = "Open Folio on Android. Keep both devices on the same Wi-Fi or hotspot.";
  nearbyDialog.showModal();
};
$("nearbyTransferPill").onclick = $("nearbyButton").onclick;
$("nearbySelectAll").onclick = () => {
  const boxes = [...$("nearbyDeckList").querySelectorAll("input")];
  const select = boxes.some(box => !box.checked);
  for (const box of boxes) box.checked = select;
  nearbyButtons(true);
};
$("nearbyDeckList").onchange = () => nearbyButtons(true);
$("nearbyClose").onclick = () => nearbyDialog.close();
$("nearbyCancelTransfer").onclick = () => {
  stopNearby();
  clearNearbyCode();
  drawNearbyDecks();
  nearbyButtons(true);
  $("nearbyStatus").textContent = "Transfer cancelled.";
};
$("nearbyCode").addEventListener("focus", event => event.target.select());
$("copyNearbyCode").onclick = async () => {
  const field = $("nearbyCode");
  field.focus();
  field.select();
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(field.value);
    else if (!document.execCommand("copy")) return;
    tell("Pairing code copied.");
  } catch {
    if (document.execCommand("copy")) tell("Pairing code copied.");
  }
};
$("nearbyAllowPhone").onclick = async () => {
  const phone = $("nearbyPhoneAddress");
  const port = $("nearbyPort");
  const status = $("nearbyFirewallStatus");
  if (!phone.value.trim()) {
    status.textContent = "Enter your phone’s Wi-Fi IP address.";
    phone.focus();
    return;
  }
  if (!port.checkValidity()) {
    port.reportValidity();
    return;
  }
  const button = $("nearbyAllowPhone");
  button.disabled = true;
  status.textContent = "Approve the firewall change in the Linux administrator prompt.";
  try {
    const activePort = nearbySession && !nearbySession.done ? nearbySession.port : null;
    const allowed = await call("nearby_allow_phone", phone.value.trim(),
      activePort ?? (port.value === "" ? null : port.valueAsNumber));
    settings.nearbyPort = allowed.port;
    settings.nearbyPhoneAddress = allowed.phone;
    port.value = allowed.port;
    if ($("nearbyHelp").open) renderNearbyHelp();
    status.textContent = nearbySession && !nearbySession.done
      ? "Phone allowed. Try this pairing code again."
      : "Phone allowed. Folio will reuse port " + allowed.port + ".";
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
};
$("nearbySync").onclick = () => { void startNearby(); };
$("nearbyReceive").onclick = () => { void startNearby(true); };
$("nearbyOpenReceived").onclick = () => {
  if (!nearbyReceived) return;
  const {received, position} = nearbyReceived;
  nearbyReceived = null;
  nearbyDialog.close();
  void openCollection(received, "file", position);
};
$("resumeContinue").onclick = () => $("resumeDialog").close("continue");
$("resumeReset").onclick = () => $("resumeDialog").close("reset");
$("bookmarkPage").onclick = openBookmark;
$("bookmarkCancel").onclick = () => $("bookmarkDialog").close();
$("bookmarkRemove").onclick = () => { void saveBookmark(null); };
$("bookmarkForm").onsubmit = event => {
  event.preventDefault();
  void saveBookmark($("bookmarkName").value.trim(), $("bookmarkDescription").value.trim());
};
$("previous").onclick = () => navigate(-1);
$("next").onclick = () => navigate(1);
$("readingBack").onclick = goBackInReading;
$("pageInput").addEventListener("focus", event => {
  editingPageNumber = false;
  event.target.select();
});
$("pageInput").addEventListener("input", () => { editingPageNumber = true; });
$("pageInput").addEventListener("change", async event => {
  const input = event.target;
  if (/^[0-9]+$/.test(input.value)) await jumpToOverallPage(Number(input.value));
  if (document.activeElement !== input) input.value = overallPageNumbers().page ?? "";
});
$("pageInput").addEventListener("keydown", event => {
  if (event.key === "Enter") event.target.blur();
});
function changeZoom(value, point) {
  const next = Math.abs(value - 1) < 1e-9 ? 1 : between(value, .55, 2);
  if (next === zoom) return;
  const sheet = point && document.elementFromPoint(point.x, point.y)?.closest(".sheet-face");
  const before = sheet?.getBoundingClientRect();
  zoom = next;
  resizePages();
  if (before?.width && before.height) {
    const after = sheet.getBoundingClientRect();
    const scroll = $("scroll");
    scroll.scrollLeft += after.left + (point.x - before.left) * after.width / before.width - point.x;
    scroll.scrollTop += after.top + (point.y - before.top) * after.height / before.height - point.y;
    holdReadingScroll(100);
  }
  updateHeader();
}

let pinchFrame = 0, pinchScale = 1, pinchPoint, pinchGeneration;
function queuePinch(factor, x, y) {
  if ($("reader").hidden || !current || document.querySelector?.("dialog[open]") || !Number.isFinite(factor) || factor <= 0) return;
  const bounds = $("scroll").getBoundingClientRect();
  if (Number.isFinite(x) && Number.isFinite(y)) {
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return;
    pinchPoint = {x,y};
  } else {
    pinchPoint = null;
  }
  if (!pinchFrame || pinchGeneration !== generation) pinchScale = 1;
  pinchGeneration = generation;
  pinchScale *= factor;
  if (pinchFrame) return;
  pinchFrame = requestAnimationFrame(() => {
    pinchFrame = 0;
    if (pinchGeneration === generation && !$("reader").hidden) changeZoom(zoom * pinchScale, pinchPoint);
  });
}

const zoomGestureTarget = webWindow ? document : $("scroll");
const canUseReaderZoom = () => current && !$("reader").hidden && !document.querySelector("dialog[open]");

function zoomGestureFocus(event) {
  const bounds = $("scroll").getBoundingClientRect();
  const {clientX: x, clientY: y} = event;
  return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom
    ? {x, y} : {x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2};
}

zoomGestureTarget.addEventListener("wheel", event => {
  if (!event.ctrlKey || !event.deltaY || !canUseReaderZoom()) return;
  event.preventDefault();
  const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 160 : 1);
  const {x, y} = zoomGestureFocus(event);
  queuePinch(Math.exp(between(-delta * .008, -.35, .35)), x, y);
}, {passive:false});

let gestureScale = 1;
let lastReaderTouchPinch = -Infinity;
zoomGestureTarget.addEventListener("gesturestart", event => {
  if (!canUseReaderZoom()) return;
  event.preventDefault();
  gestureScale = 1;
}, {passive:false});
zoomGestureTarget.addEventListener("gesturechange", event => {
  if (!canUseReaderZoom() || !Number.isFinite(event.scale) || event.scale <= 0) return;
  event.preventDefault();
  if (webWindow && performance.now() - lastReaderTouchPinch < 350) return;
  const {x, y} = zoomGestureFocus(event);
  queuePinch(event.scale / gestureScale, x, y);
  gestureScale = event.scale;
}, {passive:false});
$("zoomIn").onclick = () => changeZoom(zoom + .15);
$("zoomOut").onclick = () => changeZoom(zoom - .15);
$("fit").onclick = () => changeZoom(1);
$("notesButton").onclick = () => showNotes($("notes").hidden);
$("closeNotes").onclick = () => showNotes(false);
$("moveNotes").onclick = () => {
  noteSide = noteSide === "left" ? "right" : "left";
  showNotes(true);
};
$("addPageNote").onclick = () => addNote(true, true);
$("highlight").onclick = () => addNote(false);
$("unhighlight").onclick = unhighlightSelection;
$("annotate").onclick = () => addNote(true);
$("cancelSelection").onclick = clearSelection;
$("copySelection").onclick = () => { void copySelectedText(); };
$("exportNotes").onclick = exportNotes;
$("exportWeb").hidden = webWindow;
$("exportWeb").onclick = async () => {
  const source = collection;
  if (!source) return;
  const button = $("exportWeb");
  button.disabled = true;
  try {
    clock();
    flushTime(true);
    await writes;
    const decks = source.docs.map(doc => [doc.id, doc.filename, doc.title]);
    if (await call("exportWeb", source.title, source.kind, source.scope, decks)) tell("Collection exported for Folio Web");
  } catch (error) {
    tell(error.message);
  } finally {
    button.disabled = false;
  }
};
$("progressPill").onclick = () => setProgressOpen($("progressDetails").hidden);
document.addEventListener("click", event => {
  if (!$("progressDetails").hidden && !$("progressDock").contains(event.target)) {
    setProgressOpen(false);
  }
}, true);
$("resetClock").onclick = () => $("resetClockDialog").showModal();
$("cancelResetClock").onclick = () => $("resetClockDialog").close();
$("confirmResetClock").onclick = () => { void resetStudyClock(); };
$("resetSidebarProgress").onclick = $("resetProgress").onclick = () => openProgressReset();
$("cancelResetProgress").onclick = () => $("resetProgressDialog").close();
$("confirmResetProgress").onclick = () => { void resetReadingProgress(); };
$("resetProgressDialog").addEventListener("cancel", event => {
  if ($("confirmResetProgress").disabled) event.preventDefault();
});

let editingHotkey;
function effectiveKeys(action) {
  const custom = settings.hotkeys?.[action];
  if (custom) return [custom];
  // Keep an existing custom K or M binding when upgrading from an older version.
  if (action === "studyPause" && Object.values(settings.hotkeys || {}).includes("k")) return [];
  if (action === "notes" && Object.values(settings.hotkeys || {}).includes("m")) return [];
  return hotkeys[action].keys;
}

function keyCombination(event) {
  let key = event.key;
  if (!key || ["Alt","AltGraph","Control","Meta","Shift","Dead","Unidentified"].includes(key)) return null;
  if (key === " ") key = "Space";
  if (event.altKey && /^Key[A-Z]$/.test(event.code)) key = event.code.slice(3);
  if (event.altKey && /^Digit[0-9]$/.test(event.code)) key = event.code.slice(5);
  if (key.length === 1) key = key.toLowerCase();
  const modifiers = [];
  if (event.ctrlKey) modifiers.push("Ctrl");
  if (event.metaKey) modifiers.push("Meta");
  if (event.altKey) modifiers.push("Alt");
  if (event.shiftKey && key !== "+") modifiers.push("Shift");
  return [...modifiers, key].join("+");
}

function hotkeyLabel(key) {
  return key.replace("Meta+", "⌘ ").replace("ArrowUp", "↑").replace("ArrowDown", "↓")
    .replace("ArrowLeft", "←").replace("ArrowRight", "→").replace(/\b[a-z]$/, letter => letter.toUpperCase());
}

function drawHotkeys() {
  $("hotkeysList").innerHTML = Object.entries(hotkeys).filter(([action]) => !webWindow || !action.startsWith("spotify")).map(([action, binding]) =>
    '<div class="settings-row"><span>' + binding.label + '</span><button class="button small hotkey" type="button" ' +
    'data-hotkey="' + action + '" aria-pressed="' + (editingHotkey === action) + '">' +
    (editingHotkey === action ? "Press keys…" : effectiveKeys(action).map(hotkeyLabel).map(html).join(" / ") || "Unassigned") +
    "</button></div>").join("");
}

function focusHotkey(action) {
  $("hotkeysList").querySelector('[data-hotkey="' + action + '"]')?.focus();
}

$("hotkeysList").onclick = event => {
  const button = event.target.closest("[data-hotkey]");
  if (!button) return;
  editingHotkey = button.dataset.hotkey;
  drawHotkeys();
  focusHotkey(editingHotkey);
  $("hotkeysStatus").textContent = "Press a shortcut or Esc to cancel.";
};
$("hotkeysList").onkeydown = event => {
  if (!editingHotkey || event.target.dataset.hotkey !== editingHotkey) return;
  if (event.key === "Tab") {
    editingHotkey = null;
    event.target.textContent = effectiveKeys(event.target.dataset.hotkey).map(hotkeyLabel).join(" / ") || "Unassigned";
    event.target.setAttribute("aria-pressed", false);
    $("hotkeysStatus").textContent = "Shortcut editing cancelled.";
    return;
  }
  event.preventDefault();
  const action = editingHotkey;
  if (event.key !== "Escape") {
    const key = keyCombination(event);
    if (!key || event.repeat) return;
    const conflict = Object.keys(hotkeys).find(other => other !== action && effectiveKeys(other).includes(key));
    if (conflict) {
      $("hotkeysStatus").textContent = hotkeyLabel(key) + " is already assigned to " + hotkeys[conflict].label + ".";
      return;
    }
    preference("hotkeys", {...settings.hotkeys, [action]:key});
  }
  editingHotkey = null;
  drawHotkeys();
  focusHotkey(action);
  $("hotkeysStatus").textContent = event.key === "Escape" ? "Shortcut editing cancelled." : "Shortcut saved.";
};

document.addEventListener("keydown", event => {
  if (event.key === "Escape" && drawOpen && !document.querySelector("dialog[open]")) {
    event.preventDefault();
    if (!$("drawSettings").hidden) $("closeDrawSettings").click();
    else closeDrawingTools();
    return;
  }
  if (event.key === "Escape" && deckMenuTarget) {
    event.preventDefault();
    closeDeckMenu(true);
    return;
  }
  if (event.key === "Escape" && phoneViewport?.matches && !$("reader").hidden &&
      !document.querySelector("dialog[open]") && !deckDrag?.started) {
    if (mobileDeckOpen) {
      event.preventDefault();
      closePhoneDecks(true);
      return;
    }
    if ($("webReaderMore").getAttribute("aria-expanded") === "true") {
      event.preventDefault();
      setPhoneReaderTools(false, true);
      return;
    }
  }
  if (event.key === "Escape" && deckDrag?.started) {
    event.preventDefault();
    finishDeckDrag(false);
    return;
  }
  if (event.key === "Escape" && collectionTabDrag?.started) {
    event.preventDefault();
    finishCollectionTabDrag(false);
    return;
  }
  const dialog = document.querySelector?.("dialog[open]");
  if (dialog) {
    if (dialog === $("studyPausedDialog") && effectiveKeys("studyPause").includes(keyCombination(event))) {
      event.preventDefault();
      if (!event.repeat) toggleStudyPause();
    }
    return;
  }
  if (event.key === "Escape" && !$("focusTimerPanel").inert) {
    event.preventDefault();
    setFocusTimerOpen(false);
    $("focusTimerButton").focus({preventScroll:true});
    return;
  }
  if (event.key === "Escape" && $("pages").classList.contains("capturing-diagram")) {
    event.preventDefault();
    stopDiagramCapture();
    return;
  }
  if (!$("spotifyPlaybackPanel").hidden && $("spotifyDetails").getAttribute?.("aria-expanded") === "true" && event.key === "Escape") {
    event.preventDefault();
    closeSpotifyPlayback(true);
    return;
  }
  if (!$("spotifyIdlePanel").hidden && $("spotifyIdle").getAttribute?.("aria-expanded") === "true" && event.key === "Escape") {
    event.preventDefault();
    closeSpotifyStatus(true);
    return;
  }
  const editing = event.target.matches?.("input,textarea,select,[contenteditable]");
  const key = keyCombination(event);
  if (!$("reader").hidden && (!editing || event.ctrlKey || event.metaKey) && effectiveKeys("find").includes(key)) {
    event.preventDefault();
    openFind();
    return;
  }
  if (!$("findBar").hidden && event.key === "Escape") {
    event.preventDefault();
    closeFind();
    return;
  }
  if (editing) return;
  if (webWindow && canUseReaderZoom() && (event.ctrlKey || event.metaKey) && !event.altKey &&
      ["+", "=", "-", "0"].includes(event.key)) {
    event.preventDefault();
    changeZoom(event.key === "0" ? 1 : zoom + (event.key === "-" ? -.15 : .15));
    return;
  }
  if (selection && (key === "Ctrl+c" || key === "Meta+c")) {
    event.preventDefault();
    void copySelectedText();
    return;
  }
  if (controlsHidden && event.key === "Escape") {
    event.preventDefault();
    setControlsHidden(false);
    return;
  }
  const action = Object.keys(hotkeys).find(name => (!webWindow || !name.startsWith("spotify")) &&
    (!hotkeys[name].reader || !$("reader").hidden) &&
    effectiveKeys(name).includes(key));
  if (action) {
    event.preventDefault();
    if (!event.repeat || !hotkeys[action].once) hotkeys[action].run();
  } else if (event.key === "Escape") {
    if (selection) clearSelection();
    else if (!$("progressDetails").hidden) setProgressOpen(false);
    else if (!$("notes").hidden) showNotes(false);
  }
});
function checkpointWebScroll() {
  if (scrollFrame) {
    cancelAnimationFrame(scrollFrame);
    assessScroll();
  }
}

document.addEventListener("visibilitychange", () => {
  syncSpotifyVisibility();
  lastTick = performance.now();
  if (document.hidden) {
    if (webWindow) checkpointWebScroll();
    flushTime(true);
    saveLibrarySession();
  }
});
if (localWindow || webWindow) {
  window.addEventListener("focus", () => window.folioBridge.focus(true));
  window.addEventListener("blur", () => window.folioBridge.focus(false));
  window.addEventListener("pagehide", () => {
    if (webWindow) checkpointWebScroll();
    clock();
    flushStudyClock(true, call);
    for (const [key, record] of progressWrites) {
      progressWrites.delete(key);
      call("progress", record.doc.id, record.page, record.ms, null, record.scope, record.epoch).catch(() => {});
    }
    if (collection) readingUpdates?.postMessage(collection.scope);
  });
}
if (readingUpdates) {
  readingUpdates.onmessage = event => {
    if (event.data === collection?.scope) scheduleReadingSync();
  };
}
setInterval(() => { clock(); updateClocks(); }, 500);
setInterval(flushTime, 2000);
setInterval(() => { void checkFolderAdditions(); }, 6000);
window.addEventListener("focus", () => { void checkFolderAdditions(); });

let previousLibrarySession = null;
let librarySessionEnabled = false;
let librarySessionWritten = null;
let lastLibraryTab = null;

function saveLibrarySession() {
  if (!librarySessionEnabled) return;
  const tabs = collectionTabs.filter(tab => !tab.demo && !tab.sourceTab?.demo);
  if (!tabs.length && librarySessionWritten === null) return;
  if (tabs.includes(activeTab)) lastLibraryTab = activeTab;
  const entries = tabs.map(tab => {
    const source = tab.sourceTab || tab;
    const {path, kind, scope} = source.collection;
    const location = source === activeTab ? current : source.view?.current;
    return {path, kind, scope, notes:Boolean(tab.notesCollection),
      filename:location?.doc.filename, page:location?.number ?? source.requestedPage};
  });
  const session = {tabs:entries, active:Math.max(0, tabs.indexOf(lastLibraryTab))};
  const serialized = JSON.stringify(session);
  if (serialized === librarySessionWritten) return;
  librarySessionWritten = serialized;
  save("setting", "librarySession", session).catch(() => {
    if (librarySessionWritten === serialized) librarySessionWritten = null;
  });
}

async function restoreLibrarySession(session = previousLibrarySession) {
  if (!session?.tabs.length) return;
  const promptControls = [$("restoreSession"), $("dismissSessionRestore")];
  const controls = [...promptControls, $("openFile"), $("openFolder"), $("openBackup"), $("startDemo"), $("startTour")];
  const ticket = ++request;
  controls.forEach(control => { control.disabled = true; });
  try {
    await writes;
    const key = ({path, scope}) => JSON.stringify([path, scope]);
    const sources = new Map();
    // Reader entries carry the saved page even when their Notes tab precedes them.
    for (const entry of [...session.tabs.filter(tab => !tab.notes), ...session.tabs.filter(tab => tab.notes)]) {
      const id = key(entry);
      if (sources.has(id)) continue;
      const loaded = collectionTabs.find(tab => tab.collection && key(tab.collection) === id) ||
        collectionTabs.find(tab => tab.sourceTab && key(tab.sourceTab.collection) === id)?.sourceTab;
      if (loaded) {
        sources.set(id, loaded);
        continue;
      }
      sources.set(id, null);
      try {
        const result = await call("collection", entry.path, entry.kind, entry.scope);
        if (ticket !== request) return;
        if (!result.docs.length) continue;
        const doc = result.docs.find(item => item.filename === entry.filename);
        const view = doc && Number.isInteger(entry.page) && entry.page > 0
          ? {current:{doc, number:entry.page}, suppressAutoRead:true} : null;
        sources.set(id, {collection:result, view, restoring:true, readingHistory:[]});
      } catch {
        // Files moved or removed since the previous session remain available through Open.
      }
      if (ticket !== request) return;
    }
    if (ticket !== request) return;

    const restored = session.tabs.map(entry => {
      const source = sources.get(key(entry));
      if (!source || !entry.notes) return source;
      return collectionTabs.find(tab => tab.sourceTab === source) ||
        {notesCollection:source.collection, sourceTab:source};
    });
    const available = restored.filter(Boolean);
    if (!available.length) {
      tell("The files or folders from your last session are unavailable.");
      return;
    }
    const other = collectionTabs.filter(tab => !available.includes(tab));
    collectionTabs.splice(0, collectionTabs.length, ...new Set([...available, ...other]));
    if (session === previousLibrarySession) {
      previousLibrarySession = null;
      $("sessionRestore").hidden = true;
    }
    dismissTourWelcome();
    await switchCollectionTab(restored[session.active] || available[0]);
    if (available.length !== restored.length) tell("Some tabs couldn’t reopen. Check that their files are still available.");
  } catch (error) {
    tell("Couldn’t restore the last session. " + error.message);
  } finally {
    const enabled = ticket === request ? controls : promptControls;
    enabled.forEach(control => { control.disabled = false; });
  }
}
$("restoreSession").onclick = () => { void restoreLibrarySession(); };
$("dismissSessionRestore").onclick = () => {
  $("sessionRestore").hidden = true;
  $("openFolder").focus({preventScroll:true});
};

const tourSteps = [
  {
    title:"Meet the two headers",
    description:"The top bar has tabs, Home, Settings, and theme. The reader bar has page navigation and Rewind me, AFK and Focus, bookmarks, search, zoom, page colours, and margin notes.",
    targets:["#appHeader", "#reader .toolbar"],
  },
  {
    title:"Reorder and remove decks",
    description:"Drag a deck in the left sidebar, or select it and press Alt+Shift+↑ or ↓. Right-click a deck (Shift+F10 on the keyboard) and choose Remove from collection. Use Restore a deck to bring it back. The files stay on disk.",
    targets:["#deckList", "#restoreDecks", "#deckMenu"],
  },
  {
    title:"See how progress works",
    description:"Click the ✓ at the bottom right of a slide to mark it as read. Each deck has its own count in the sidebar. Open the bottom progress bar for the whole collection, study time, and the estimated finish time. In Settings, Cumulative counts through your furthest page and Pages read counts pages marked read.",
    targets:["#progressDock", ".sheet.active-page .caption-read-toggle", "#deckList"],
  },
  {
    title:"Highlight and save a note",
    description:"Drag across a sentence in the demo and choose Add note or Highlight. Open Margin notes to revisit this page’s notes, or All notes in the sidebar to see notes across the collection.",
    targets:[".sheet.active-page .sheet-face", "#notesButton", "#allNotes", "#selectionToolbar", "#notes"],
  },
  {
    title:"Make it comfortable to read",
    description:"Try the theme control or change the page colours with the half-filled circle in the reader bar. In Settings → Accessibility, Dyslexia-friendly mode changes Folio’s font and adds a spaced reading view for extractable text.",
    targets:["#theme", "#paper", "#settingsButton"],
  },
];

function dismissTourWelcome() {
  $("tourWelcome").hidden = true;
  if (!settings.tourWelcomeSeen) preference("tourWelcomeSeen", true);
}

function spotlightRect(element) {
  const bounds = element.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return null;
  const viewport = element.closest("#scroll")?.getBoundingClientRect();
  const rect = {
    left: Math.max(0, bounds.left - 4, viewport?.left ?? 0),
    top: Math.max(0, bounds.top - 4, viewport?.top ?? 0),
    right: Math.min(innerWidth, bounds.right + 4, viewport?.right ?? innerWidth),
    bottom: Math.min(innerHeight, bounds.bottom + 4, viewport?.bottom ?? innerHeight),
  };
  return rect.left < rect.right && rect.top < rect.bottom ? rect : null;
}

function spotlightHoles(rectangles) {
  const holes = [];
  for (const rect of rectangles) {
    let hole = {...rect};
    for (let index = 0; index < holes.length;) {
      const other = holes[index];
      if (hole.left >= other.right || hole.right <= other.left || hole.top >= other.bottom || hole.bottom <= other.top) {
        index += 1;
        continue;
      }
      hole = {left:Math.min(hole.left, other.left), top:Math.min(hole.top, other.top),
        right:Math.max(hole.right, other.right), bottom:Math.max(hole.bottom, other.bottom)};
      holes.splice(index, 1);
      index = 0;
    }
    holes.push(hole);
  }
  return holes;
}

function positionTourCard(panel, targets) {
  const anchors = targets.length ? targets : [{left:0, right:innerWidth, top:0, bottom:0}];
  const {offsetWidth:width, offsetHeight:height} = panel;
  const candidates = anchors.flatMap(anchor => {
    const middleX = (anchor.left + anchor.right - width) / 2;
    const middleY = (anchor.top + anchor.bottom - height) / 2;
    return [[middleX, anchor.bottom + 12], [anchor.right + 12, middleY],
      [middleX, anchor.top - height - 12], [anchor.left - width - 12, middleY]];
  }).map(([x, y]) => {
    const left = between(x, 12, Math.max(12, innerWidth - width - 12));
    const top = between(y, 12, Math.max(12, innerHeight - height - 12));
    const overlap = targets.reduce((area, target) => area +
      Math.max(0, Math.min(left + width, target.right) - Math.max(left, target.left)) *
      Math.max(0, Math.min(top + height, target.bottom) - Math.max(top, target.top)), 0);
    return {left, top, overlap};
  });
  const {left, top} = candidates.sort((a, b) => a.overlap - b.overlap)[0];
  panel.style.left = left + "px";
  panel.style.top = top + "px";
}

let tourLayoutFrame = 0;
function scheduleTourLayout() {
  if ($("guidedTour").hidden || tourLayoutFrame) return;
  tourLayoutFrame = requestAnimationFrame(() => {
    tourLayoutFrame = 0;
    const panel = $("guidedTour");
    if (panel.hidden) return;
    const targets = tourSteps[guidedTour.step].targets.flatMap(selector => {
      const element = document.querySelector(selector);
      const rect = element && spotlightRect(element);
      return rect ? [rect] : [];
    });
    const outer = "M0 0H" + innerWidth + "V" + innerHeight + "H0Z";
    const holes = spotlightHoles(targets).map(({left,top,right,bottom}) =>
      "M" + left + " " + top + "H" + right + "V" + bottom + "H" + left + "Z").join("");
    $("tourBackdrop").style.clipPath = 'path(evenodd,"' + outer + holes + '")';
    positionTourCard(panel, targets);
  });
}
const tourLayoutObserver = new MutationObserver(scheduleTourLayout);
const tourLayoutResize = new ResizeObserver(scheduleTourLayout);
window.addEventListener("resize", scheduleTourLayout);
document.addEventListener("scroll", scheduleTourLayout, true);
document.addEventListener("animationend", scheduleTourLayout);
document.addEventListener("transitionend", scheduleTourLayout);

function renderGuidedTour() {
  const visible = guidedTour && guidedTour.tab === activeTab && !$("reader").hidden;
  $("tourBackdrop").hidden = $("guidedTour").hidden = !visible;
  tourLayoutObserver.disconnect();
  tourLayoutResize.disconnect();
  if (!visible) return;
  const {step} = guidedTour;
  const {title, description} = tourSteps[step];
  $("tourTitle").textContent = title;
  $("tourDescription").textContent = description;
  $("tourStepCount").textContent = (step + 1) + " of " + tourSteps.length;
  $("nextTourStep").textContent = step === tourSteps.length - 1 ? "Finish" : "Next";
  tourLayoutObserver.observe(document.body, {subtree:true, attributes:true, attributeFilter:["hidden","class"]});
  for (const element of [$("appHeader"), $("reader"), $("scroll"), $("guidedTour")]) tourLayoutResize.observe(element);
  scheduleTourLayout();
}

async function startGuidedTour() {
  const ticket = ++request;
  const buttons = ["startTour", "startDemo", "openFolder", "openFile", "openBackup"].map($);
  buttons.forEach(button => { button.disabled = true; });
  try {
    const result = await call("demo_collection");
    if (ticket !== request) return;
    dismissTourWelcome();
    let tab = collectionTabs.find(item => item.collection?.path === result.path);
    if (!tab) {
      tab = {collection:result, requestedPage:1, readingHistory:[], demo:true};
      collectionTabs.push(tab);
    }
    guidedTour = {tab, step:0};
    await switchCollectionTab(tab);
    if (guidedTour?.tab === tab && tab === activeTab && !$("reader").hidden) $("nextTourStep").focus();
  } catch (error) {
    tell("Couldn’t open the demo. " + error.message);
  } finally {
    buttons.slice(0, 2).forEach(button => { button.disabled = false; });
    if (ticket === request) buttons.slice(2).forEach(button => { button.disabled = false; });
  }
}

function exitGuidedTour() {
  const index = collectionTabs.indexOf(guidedTour.tab);
  guidedTour = null;
  if (index !== -1) closeCollectionTab(index);
  showHome();
  $("startDemo").focus();
}

$("startDemo").onclick = $("startTour").onclick = () => { void startGuidedTour(); };
$("skipTour").onclick = () => { dismissTourWelcome(); $("startDemo").focus(); };
$("quitTour").onclick = exitGuidedTour;
$("nextTourStep").onclick = () => {
  if (guidedTour.step === tourSteps.length - 1) {
    exitGuidedTour();
    return;
  }
  guidedTour.step += 1;
  if (controlsHidden) setControlsHidden(false);
  if (headerCollapsed) setHeaderCollapsed(false);
  updateDeckIndex();
  if (guidedTour.step === 1 || guidedTour.step === 3) showSidebarView("decks");
  renderGuidedTour();
};

let updateCheckRunning = false;
let updateInstalling = false;
let pendingUpdate = null;
let offeredUpdateVersion = null;

function showUpdate(result) {
  const dialog = $("updateDialog");
  offeredUpdateVersion = result.canInstall ? result.latest : null;
  $("updateTitle").textContent = "Folio " + result.latest + " is available";
  $("updateSummary").textContent = result.canInstall
    ? "You’re on " + result.current + ". Update to keep your settings, notes, and reading progress."
    : result.reason;
  $("updateNotes").textContent = result.notes || "See GitHub Releases for details.";
  $("updateChanges").hidden = false;
  $("installUpdate").hidden = !result.canInstall;
  $("viewReleases").hidden = false;
  $("laterUpdate").textContent = "Later";
  if (!dialog.open) dialog.showModal();
}

function offerPendingUpdate() {
  if (!pendingUpdate || document.hidden || guidedTour || document.querySelector("dialog[open]")) return;
  const release = pendingUpdate;
  pendingUpdate = null;
  showUpdate(release);
}

async function checkForUpdates(automatic = false) {
  if (updateCheckRunning || updateInstalling) return;
  updateCheckRunning = true;
  $("checkUpdates").disabled = true;
  const dialog = $("updateDialog");
  if (!automatic) {
    pendingUpdate = null;
    $("updateTitle").textContent = "Folio updates";
    $("updateSummary").textContent = "Checking GitHub Releases…";
    $("updateChanges").hidden = $("installUpdate").hidden = $("viewReleases").hidden = true;
    $("laterUpdate").textContent = "Close";
    dialog.showModal();
  }
  try {
    const result = await call("check_update", automatic);
    if (automatic) {
      if (result?.available) {
        pendingUpdate = result;
        offerPendingUpdate();
      }
    } else if (dialog.open) {
      if (result.available) showUpdate(result);
      else {
        $("updateSummary").textContent = result.knownVersion
          ? "You’re up to date with Folio " + result.current + "."
          : "The latest release is Folio " + result.latest + ". " + result.reason;
        $("viewReleases").hidden = result.knownVersion;
      }
    }
  } catch (error) {
    if (!automatic && dialog.open) $("updateSummary").textContent = error.message;
  } finally {
    updateCheckRunning = false;
    $("checkUpdates").disabled = false;
  }
}

$("checkUpdates").onclick = () => { void checkForUpdates(); };
$("laterUpdate").onclick = () => $("updateDialog").close();
$("updateDialog").addEventListener("cancel", event => { if (updateInstalling) event.preventDefault(); });
$("viewReleases").onclick = async () => {
  try {
    if (!await call("open_releases")) throw new Error("Couldn’t open GitHub Releases.");
  } catch (error) {
    $("updateSummary").textContent = error.message;
  }
};
$("installUpdate").onclick = async () => {
  if (updateInstalling) return;
  updateInstalling = true;
  const controls = ["installUpdate", "laterUpdate", "viewReleases"].map($);
  controls.forEach(button => { button.disabled = true; });
  $("updateSummary").textContent = "Downloading and verifying the installer. Keep Folio open.";
  try {
    const result = await call("install_update", offeredUpdateVersion);
    $("installUpdate").hidden = true;
    clock();
    flushTime(true);
    saveLibrarySession();
    await save("setting", "restoreAfterUpdate", true);
    if (result.relaunch) {
      $("updateSummary").textContent = "Installer verified. Folio will close, update, and reopen.";
      await call("closeForUpdate");
    } else {
      $("updateTitle").textContent = "Folio update installed";
      $("updateSummary").textContent = "Close and reopen Folio to start the new version.";
      $("laterUpdate").textContent = "Done";
    }
  } catch (error) {
    $("updateSummary").textContent = error.message;
  } finally {
    updateInstalling = false;
    controls.forEach(button => { button.disabled = false; });
  }
};
setInterval(offerPendingUpdate, 3000);

async function boot() {
  try {
    const data = await call("boot");
    nativeClipboard = Boolean(data.nativeClipboard);
    settings = {...settings,...data.settings};
    if (!Object.hasOwn(themes, settings.colorTheme)) {
      preference("colorTheme", settings.theme === "light" ? "paper-ink" : "vscode-2026");
    }
    focused = data.focused;
    recent = data.recent;
    librarySessionEnabled = !data.initial?.scope;
    if (librarySessionEnabled && Array.isArray(settings.librarySession?.tabs) && settings.librarySession.tabs.length) {
      previousLibrarySession = settings.librarySession;
    }
    appearance();
    applyPageLayout();
    applyDyslexiaMode();
    showRecent();
    const active = await call("booted");
    focused = localWindow ? document.hasFocus() : active;
    void setupWindowControls();
    spotifyReady = !webWindow;
    syncSpotifyVisibility();
    if (data.initial?.path) await openCollection(data.initial.path, data.initial.kind, data.initial.page, data.initial.scope);
    if (data.initial?.message) tell(data.initial.message);
    else $("tourWelcome").hidden = Boolean(settings.tourWelcomeSeen || recent.length);
    const restoreAfterUpdate = !data.initial && (webWindow
      ? sessionStorage.getItem("folio-restore-after-update") === "1"
      : settings.restoreAfterUpdate === true);
    if (restoreAfterUpdate) {
      if (webWindow) sessionStorage.removeItem("folio-restore-after-update");
      else preference("restoreAfterUpdate", false);
      await restoreLibrarySession();
    }
    $("sessionRestore").hidden = !previousLibrarySession;
    if (!webWindow && !data.initial?.scope) setTimeout(() => { void checkForUpdates(true); }, 1200);
  } catch (error) {
    tell("Folio couldn’t start. " + error.message);
    call("startupError", error.message).catch(() => {});
  }
}
function closePhoneDecks(restoreFocus = false) {
  if (!phoneViewport?.matches || !mobileDeckOpen) return;
  mobileDeckOpen = false;
  updateDeckIndex();
  if (restoreFocus) $("webDeckButton").focus({preventScroll:true});
}

function setPhoneReaderTools(open, restoreFocus = false) {
  const button = $("webReaderMore");
  button.setAttribute("aria-expanded", open);
  $("webReaderTools").classList.toggle("web-reader-tools-open", open);
  if (!open) setFocusTimerOpen(false, true);
  if (restoreFocus) button.focus({preventScroll:true});
}

function resetPhoneControls() {
  closePhoneDecks();
  if ($("webReaderMore").getAttribute("aria-expanded") === "true") setPhoneReaderTools(false);
}

function setupPhoneControls() {
  const deckButton = $("webDeckButton");
  const more = $("webReaderMore");
  function changeLayout() {
    const compact = phoneViewport.matches;
    placeDrawTools();
    mobileDeckOpen = false;
    setPhoneReaderTools(false);
    for (const id of ["webDeckButton", "webReaderMore", "webMobileRewind", "webMobileNewTab", "webMobileReadingView"]) {
      $(id).hidden = !compact;
    }
    if (compact && headerCollapsed) setHeaderCollapsed(false);
    updateDeckIndex();
  }
  phoneViewport.addEventListener("change", changeLayout);
  changeLayout();
  deckButton.onclick = () => {
    setPhoneReaderTools(false);
    toggleDeckIndex();
  };
  $("webDeckClose").onclick = $("webDeckBackdrop").onclick = () => closePhoneDecks(true);
  more.onclick = () => {
    closePhoneDecks();
    $("webMobileRewind").disabled = $("readingBack").disabled;
    setPhoneReaderTools(more.getAttribute("aria-expanded") !== "true");
  };
  const actions = {
    webMobileRewind: "readingBack", webMobileNewTab: "newWindow", webMobileReadingView: "hideUiButton"
  };
  for (const [id, target] of Object.entries(actions)) $(id).onclick = () => $(target).click();
  const labels = {drawToggle:"Draw", bookmarkPage:"Bookmark", findButton:"Find", zoomOut:"Zoom out",
    zoomIn:"Zoom in", paper:"Page color", notesButton:"Notes"};
  for (const [id, label] of Object.entries(labels)) $(id).dataset.phoneLabel = label;
  $("webReaderTools").addEventListener("click", event => {
    if (phoneViewport.matches && event.target.closest("button") && !event.target.closest("#focusTimerWidget")) {
      setPhoneReaderTools(false);
    }
  });
  $("scroll").addEventListener("pointerdown", () => {
    if (more.getAttribute("aria-expanded") === "true") setPhoneReaderTools(false);
  });
}

let receiveWebHandoff;
if (webWindow) {
  setupPhoneControls();
  receiveWebHandoff = window.folioWebShell({
    tell, openCollection, showHome, getCollection: () => collection,
    openImportedCollections: async collections => {
      if (collections.length === 1) {
        const [{path, kind}] = collections;
        await openCollection(path, kind, null, null, true);
      } else if (collections.length > 1) {
        const tabs = collections.map(({path, kind}) => ({path, kind, scope:path}));
        await restoreLibrarySession({active:0, tabs});
      }
    },
    getDesktopSession: () => {
      const tabs = collectionTabs;
      const active = tabs.includes(activeTab) ? activeTab : lastLibraryTab;
      return {active:Math.max(0, tabs.indexOf(active)), tabs:tabs.map(tab => {
        const {path, scope} = (tab.sourceTab || tab).collection;
        return {path, scope, notes:Boolean(tab.notesCollection)};
      })};
    },
    flush: async () => { clock(); flushTime(true); saveLibrarySession(); await writes; },
    refresh: async () => { recent = await call("recent"); showRecent(); }
  });
}
{
  const scroll = $("scroll");
  let distance = 0, previousCenter;
  const updatePinch = event => {
    if (activeInk?.pointerType === "pen") {
      if (event.cancelable) event.preventDefault();
      distance = 0;
      return;
    }
    if (event.touches.length !== 2 || diagramDrag || !canUseReaderZoom()) {
      distance = 0;
      return;
    }
    const [a, b] = event.touches;
    const next = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (event.cancelable) event.preventDefault();
    lastReaderTouchPinch = performance.now();
    if (activeInk?.pointerType === "touch") finishInk(false);
    const center = {x:(a.clientX + b.clientX) / 2, y:(a.clientY + b.clientY) / 2};
    if (distance > 0 && next > 0) {
      if (drawOpen && settings.handsDrawing) {
        scroll.scrollLeft += previousCenter.x - center.x;
        scroll.scrollTop += previousCenter.y - center.y;
      }
      queuePinch(next / distance, center.x, center.y);
    }
    previousCenter = center;
    distance = next;
  };
  scroll.addEventListener("touchstart", updatePinch, {passive:false});
  scroll.addEventListener("touchmove", updatePinch, {passive:false});
  for (const type of ["touchend", "touchcancel"]) scroll.addEventListener(type, () => { distance = 0; });

}
void boot().then(() => receiveWebHandoff?.());
