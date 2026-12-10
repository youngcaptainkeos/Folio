"use strict";

(() => {
  const requested = request => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  const fresh = () => ({settings: {}, collections: {}, docs: {}, scopes: {}});
  let database;

  function connect() {
    if (database) return database;
    const opening = indexedDB.open("folio-web", 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore("library");
      opening.result.createObjectStore("files");
    };
    const connection = requested(opening).then(db => {
      db.addEventListener("close", invalidate);
      db.addEventListener("versionchange", () => {
        invalidate();
        db.close();
      });
      return db;
    }, error => {
      invalidate();
      throw error;
    });
    function invalidate() {
      if (database === connection) database = undefined;
    }
    database = connection;
    return connection;
  }

  async function withTransaction(stores, mode, run) {
    for (let attempt = 0; ; attempt++) {
      const connection = connect();
      const db = await connection;
      let tx;
      try {
        tx = db.transaction(stores, mode);
      } catch (error) {
        if (error.name !== "InvalidStateError") throw error;
        if (database === connection) database = undefined;
        // Retry only before starting work, so writes are never replayed.
        if (attempt) throw error;
        continue;
      }
      return run(tx);
    }
  }

  const backupChannel = typeof BroadcastChannel === "function" ? new BroadcastChannel("folio-web-backup") : null;
  const announceBackup = () => window.dispatchEvent(new Event("folio-backup-change"));
  backupChannel?.addEventListener("message", announceBackup);

  const backupStatus = () => transaction(false, state => ({
    needed: Object.keys(state.backupChanges || {}).length > 0,
    hasLibrary: Object.keys(state.docs).length > 0
  }));

  function markForBackup(state, key) {
    (state.backupChanges ||= {})[key] = crypto.randomUUID();
  }

  function backupWrite(callback) {
    return transaction(true, callback, true);
  }

  function transaction(write, callback, notifyBackup = false) {
    return withTransaction(["library", "files"], write ? "readwrite" : "readonly", tx => new Promise((resolve, reject) => {
      const records = tx.objectStore("library");
      const stateRequest = records.get("state");
      let result;
      let failure;
      // WebKit can close the transaction between a request event and an awaited continuation.
      stateRequest.onsuccess = () => {
        try {
          const state = stateRequest.result || fresh();
          result = callback(state, tx.objectStore("files"));
          if (write) records.put(state, "state");
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
      tx.oncomplete = () => {
        if (notifyBackup) {
          announceBackup();
          backupChannel?.postMessage("changed");
        }
        resolve(result);
      };
      tx.onabort = () => reject(failure || tx.error || new Error("The browser cancelled the library operation."));
    }));
  }

  async function getFile(id) {
    const saved = await withTransaction("files", "readonly", tx => requested(tx.objectStore("files").get(id)));
    return saved instanceof ArrayBuffer ? new Blob([saved], {type: "application/pdf"}) : saved;
  }

  function chooseFiles({accept = "", multiple = false, folder = false} = {}) {
    return new Promise(resolve => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = accept;
      input.multiple = multiple;
      input.className = "web-file-picker";
      input.tabIndex = -1;
      if (folder) input.setAttribute("webkitdirectory", "");
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        resolve([...input.files]);
        setTimeout(() => input.remove(), 0);
      };
      input.addEventListener("input", finish, {once: true});
      input.addEventListener("change", finish, {once: true});
      input.addEventListener("cancel", finish, {once: true});
      document.body.append(input);
      input.click();
    });
  }

  function download(name, blob) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    const url = link.href;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  const cleanName = value => String(value).replace(/[\\/<>:"|?*\x00-\x1f]/g, "_").trim().slice(0, 130) || "Folio";
  const hash = async file => {
    const data = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  };
  const order = new Intl.Collator(undefined, {numeric: true, sensitivity: "base"});
  const blankDoc = () => ({notes: {}, marks: {}});
  const blankScope = () => ({docs: {}, intervals: [], epoch: 0});
  const blankReading = () => ({pages: {}, reached: 0, position: 1, rereading: false});
  const reading = (state, scope, id) => (state.scopes[scope] ||= blankScope()).docs[id] ||= blankReading();
  const documentState = (state, id) => state.docs[id] ||= blankDoc();

  function bookmarks(doc) {
    return {
      bookmarks: Object.fromEntries(Object.entries(doc.marks).map(([page, [title]]) => [page, title])),
      bookmarkDescriptions: Object.fromEntries(Object.entries(doc.marks)
        .filter(([, [, description]]) => description).map(([page, [, description]]) => [page, description]))
    };
  }

  function clock(state, scope) {
    const record = state.scopes[scope] || blankScope();
    const focused = Object.values(record.docs).reduce((sum, doc) =>
      sum + Object.values(doc.pages).reduce((total, [time]) => total + time, 0), 0);
    const elapsed = record.intervals.reduce((sum, [start, end]) => sum + end - start, 0);
    return {focused, elapsed: Math.max(focused, elapsed), epoch: record.epoch};
  }

  function recent(state) {
    return Object.values(state.collections).filter(item => item.touched && !item.demo && !item.deckTab)
      .sort((a, b) => b.touched - a.touched).slice(0, 10)
      .map(({path, kind, title, originalTitle}) => ({path, kind, title, originalTitle}));
  }

  function collection(state, path, scope = path) {
    const item = state.collections[path];
    if (!item) throw new Error("This collection is missing. Open the PDFs again or restore a backup.");
    const previouslyOpened = Boolean(item.touched);
    item.touched = Date.now();
    const docs = item.entries.filter(entry => !entry.removed && !entry.pending && !entry.skipped).map(entry => {
      const position = state.scopes[scope]?.docs[entry.id] || blankReading();
      return {...entry, ...bookmarks(state.docs[entry.id]), type: "PDF",
        reached: position.reached, rereading: position.rereading};
    });
    if (!docs.length) throw new Error("This collection has no included PDFs.");
    return {path, kind: item.kind, scope, title: item.title, originalTitle: item.originalTitle,
      docs, clock: clock(state, scope), previouslyOpened, resume: item.resume,
      pendingFiles: item.entries.filter(entry => entry.pending).map(entry => entry.filename), removedFiles: item.entries.filter(entry => entry.removed).map(entry => entry.filename)};
  }

  async function importFiles(files, kind, name, options = {}) {
    const selected = files.filter(file => /\.pdf$/i.test(file.name));
    if (!selected.length) throw new Error("Choose a PDF. In PowerPoint or LibreOffice, export slides to PDF before opening them in Folio Web.");
    const entries = [];
    const documents = new Map();
    for (const file of selected) {
      const data = await file.arrayBuffer();
      const id = await hash(data);
      if (documents.has(id)) continue;
      const filename = (file.webkitRelativePath || "").split("/").slice(1).join("/") || file.name;
      entries.push({id, filename, title: filename.replace(/\.pdf$/i, ""), path: "pdf:" + id});
      documents.set(id, data);
    }
    entries.sort((a, b) => order.compare(a.filename, b.filename));
    if (entries.length > 1) kind = "folder";
    const title = name || (kind === "folder" ? (selected[0].webkitRelativePath || "").split("/")[0] || "Study collection" : entries[0].title);
    const collectionKey = options.path || (options.demo ? "demo" : kind === "file" ? entries[0].path
      : "group:" + await hash(new Blob([JSON.stringify([title, entries.map(entry => entry.id)])])));
    await backupWrite((state, records) => {
      for (const entry of entries) {
        documentState(state, entry.id);
        records.put(documents.get(entry.id), entry.id);
        if (kind === "folder") state.collections[entry.path] ||= {
          path: entry.path, kind: "file", title: entry.title, originalTitle: entry.title, entries: [entry], deckTab: true
        };
      }
      const existing = state.collections[collectionKey];
      if (options.path && !existing) throw new Error("Open the original collection first.");
      if (options.path) {
        const known = new Set(existing.entries.map(entry => entry.id));
        for (const entry of entries) {
          if (known.has(entry.id)) continue;
          const used = new Set(existing.entries.map(entry => entry.filename));
          const original = entry.filename.replace(/\.pdf$/i, "");
          for (let copy = 2; used.has(entry.filename); copy++) entry.filename = original + " (" + copy + ").pdf";
          existing.entries.push({...entry, pending: true});
          markForBackup(state, "collection:" + collectionKey);
        }
      } else {
        if (!existing && !options.demo) markForBackup(state, "collection:" + collectionKey);
        state.collections[collectionKey] ||= {path: collectionKey, kind, title, originalTitle: title, entries, demo: options.demo};
      }
      if (kind === "file") state.collections[collectionKey].deckTab = false;
    });
    return collectionKey;
  }

  const pdfModule = () => import("./pdf.mjs");
  const pdfs = new Map();
  const dimensions = new Map();
  const renderCount = new Map();
  const MAX_OPEN = 4;

  async function usePdf(id, callback) {
    let pending = pdfs.get(id);
    if (!pending) {
      pending = (async () => {
        const file = await getFile(id);
        if (!file) throw new Error("The saved PDF is missing. Select the original file again.");
        return (await pdfModule()).openPdf(file, reason => prompt(reason === 2
          ? "Incorrect password. Enter the PDF password again." : "Enter the PDF password."));
      })();
    }
    pdfs.delete(id);
    pdfs.set(id, pending);
    renderCount.set(id, (renderCount.get(id) || 0) + 1);
    try {
      return await callback(await pending);
    } catch (error) {
      pending.catch(() => { if (pdfs.get(id) === pending) pdfs.delete(id); });
      throw error;
    } finally {
      renderCount.set(id, renderCount.get(id) - 1);
      for (const [key, file] of pdfs) {
        if (pdfs.size <= MAX_OPEN) break;
        if (renderCount.get(key)) continue;
        pdfs.delete(key);
        renderCount.delete(key);
        void file.then(document => document.destroy()).catch(() => {});
      }
    }
  }

  async function sizes(id) {
    if (!dimensions.has(id)) {
      dimensions.set(id, usePdf(id, async pdf => {
        const result = [];
        for (let number = 1; number <= pdf.numPages; number++) {
          const page = await pdf.getPage(number);
          const {width, height} = page.getViewport({scale: 1});
          result.push([width, height]);
        }
        return result;
      }).catch(error => {
        dimensions.delete(id);
        throw error;
      }));
    }
    return dimensions.get(id);
  }

  const linkedPageKey = () => "folio-linked-page:" + location.search;
  function rememberLinkedPage(path, scope, page) {
    const link = new URLSearchParams(location.search);
    if (link.get("deck") !== path || (link.get("scope") || path) !== scope) return;
    try {
      sessionStorage.setItem(linkedPageKey(), page);
    } catch {
      // The browser may have disabled session storage.
    }
  }

  function linkedPage(link) {
    try {
      const savedPage = Number(sessionStorage.getItem(linkedPageKey()));
      if (Number.isInteger(savedPage) && savedPage > 0) return savedPage;
    } catch {
      // The linked page still works without session storage.
    }
    return Number(link.get("page")) || 1;
  }

  const methods = {
    async boot() {
      const initial = new URLSearchParams(location.search);
      return transaction(false, state => ({
        settings: {sidebar: !matchMedia("(max-width:700px)").matches, ...state.settings}, recent: recent(state), focused: document.hasFocus(),
        nativeClipboard: Boolean(navigator.clipboard?.writeText),
        initial: state.collections[initial.get("deck")] ? {
          path: initial.get("deck"), kind: "file", scope: initial.get("scope") || undefined,
          page: linkedPage(initial)
        } : null
      }));
    },
    booted: () => document.hasFocus(),
    recent: () => transaction(false, recent),
    setting: (key, value) => transaction(true, state => { state.settings[key] = value; }),
    async choose(kind) {
      const files = await chooseFiles(kind === "folder"
        ? {multiple: true, folder: true} : {multiple: true, accept: ".pdf,application/pdf"});
      return files.length ? importFiles(files, kind) : null;
    },
    async demo_collection() {
      const names = ["01 - Plan a session.pdf", "02 - Read actively.pdf", "03 - Review and reset.pdf"];
      const files = await Promise.all(names.map(async (name, index) => {
        const response = await fetch("demo-0" + (index + 1) + ".pdf");
        if (!response.ok) throw new Error("The sample slides are unavailable.");
        return new File([await response.blob()], name, {type: "application/pdf"});
      }));
      const path = await importFiles(files, "folder", "Folio demo", {demo: true});
      return methods.collection(path, "folder");
    },
    collection: (path, kind, scope) => transaction(true, state => collection(state, path, scope || path)),
    rename_collection: (path, name) => backupWrite(state => {
      const item = state.collections[path];
      markForBackup(state, "collection:" + path);
      return item.title = String(name).trim().slice(0, 120) || item.originalTitle;
    }),
    reorder_decks: (path, names) => backupWrite(state => {
      markForBackup(state, "collection:" + path);
      const order = new Map(names.map((name, index) => [name, index]));
      state.collections[path].entries.sort((a, b) =>
        (order.get(a.filename) ?? Infinity) - (order.get(b.filename) ?? Infinity));
    }),
    folder_additions: path => transaction(false, state =>
      state.collections[path]?.entries.filter(entry => entry.pending).map(entry => entry.filename) || []),
    resolve_folder_additions: (path, names, placement, before) => backupWrite(state => {
      const item = state.collections[path];
      const selected = item.entries.filter(entry => entry.pending && names.includes(entry.filename));
      if (!selected.length) return;
      markForBackup(state, "collection:" + path);
      if (placement === "skip") {
        selected.forEach(entry => { delete entry.pending; entry.skipped = true; });
        return;
      }
      const rest = item.entries.filter(entry => !selected.includes(entry));
      const index = placement === "start" ? 0 : placement === "custom"
        ? rest.findIndex(entry => entry.filename === before) : rest.length;
      if (index < 0) throw new Error("The chosen deck is no longer in this collection.");
      for (const entry of selected) {
        delete entry.pending;
        reading(state, path, entry.id).rereading = true;
      }
      rest.splice(index, 0, ...selected);
      if (placement === "filename") rest.sort((a, b) => order.compare(a.filename, b.filename));
      item.entries = rest;
    }),
    set_deck_included: (path, filename, included) => backupWrite(state => {
      const entries = state.collections[path].entries;
      if (entries.filter(entry => !entry.removed && !entry.pending && !entry.skipped).length === 1 && !included) {
        throw new Error("Keep at least one deck in the collection.");
      }
      entries.find(entry => entry.filename === filename).removed = !included;
      markForBackup(state, "collection:" + path);
    }),
    async metadata(id, scope) {
      const geometry = await sizes(id);
      return transaction(false, state => {
        const doc = state.docs[id];
        const info = state.scopes[scope]?.docs[id] || blankReading();
        return {sizes: geometry, total: geometry.length, position: Math.min(geometry.length, info.position),
          pages: info.pages, notes: Object.values(doc.notes), ...bookmarks(doc)};
      });
    },
    page: (id, number, resolution = 1750) => usePdf(id, async pdf =>
      (await pdfModule()).renderPage(pdf, number, Math.min(resolution, 2300))),
    find_text: (id, query, limit = 1000) => usePdf(id, async pdf => {
      const {textForPage} = await pdfModule();
      const normalize = value => value.normalize("NFKC").toLocaleLowerCase().trim().replace(/\s+/g, " ");
      const needle = normalize(query);
      if (!needle) return {pages: [], limited: false};
      const pages = [];
      let remaining = limit;
      for (let number = 1; number <= pdf.numPages; number++) {
        const page = await pdf.getPage(number);
        const {text} = await textForPage(page, page.getViewport({scale: 1}));
        const count = normalize(text).split(needle).length - 1;
        if (count && remaining) pages.push([number, Math.min(remaining, count)]);
        if (count > remaining) return {pages, limited: true};
        remaining -= count;
      }
      return {pages, limited: false};
    }),
    position: (path, id, page, scope) => transaction(true, state => {
      scope ||= path;
      if (path === scope) state.collections[path].resume = id;
      const doc = reading(state, scope, id);
      doc.position = page;
      doc.reached = Math.max(page, doc.reached);
    }),
    progress: (id, page, time, done, scope, epoch) => transaction(true, state => {
      const doc = reading(state, scope, id);
      const previous = doc.pages[page] || [0, false];
      if (done != null && done !== previous[1]) markForBackup(state, "scope:" + scope);
      const active = epoch == null || epoch === state.scopes[scope].epoch;
      return doc.pages[page] = [previous[0] + (active ? Math.max(0, Math.min(30_000, time)) : 0), done ?? previous[1]];
    }, done != null),
    reading_status: (scope, docs) => transaction(false, state => ({
      ...Object.fromEntries(docs.map(([id]) => [id, state.scopes[scope]?.docs[id] || blankReading()])),
      clock: clock(state, scope)
    })),
    write_clock: (scope, start, end, epoch) => transaction(true, state => {
      const item = state.scopes[scope] ||= blankScope();
      if (epoch !== item.epoch || end <= start) return;
      const intervals = [...item.intervals, [start, end]].sort((a, b) => a[0] - b[0]);
      item.intervals = [];
      for (const next of intervals) {
        const last = item.intervals.at(-1);
        if (last && last[1] >= next[0]) last[1] = Math.max(last[1], next[1]);
        else item.intervals.push(next);
      }
    }),
    reset_clock: scope => backupWrite(state => {
      markForBackup(state, "scope:" + scope);
      const item = state.scopes[scope] ||= blankScope();
      for (const doc of Object.values(item.docs)) for (const page of Object.values(doc.pages)) page[0] = 0;
      item.intervals = [];
      item.epoch++;
      return clock(state, scope);
    }),
    reset_progress: (scope, only = false) => backupWrite(state => {
      markForBackup(state, "scope:" + scope);
      const item = state.scopes[scope] ||= blankScope();
      if (only) {
        for (const doc of Object.values(item.docs)) {
          doc.reached = 0;
          doc.rereading = false;
          for (const page of Object.values(doc.pages)) page[1] = false;
        }
      } else {
        state.scopes[scope] = {...blankScope(), epoch: item.epoch + 1};
        if (state.collections[scope]) delete state.collections[scope].resume;
        return clock(state, scope);
      }
    }),
    reset_deck_progress: (scope, id) => backupWrite(state => {
      markForBackup(state, "scope:" + scope);
      const doc = reading(state, scope, id);
      for (const page of Object.values(doc.pages)) page[1] = false;
      Object.assign(doc, {reached: 0, position: 1, rereading: true});
    }),
    collection_notes: ids => transaction(false, state => Object.fromEntries(ids.map(id =>
      [id, Object.values(state.docs[id]?.notes || {}).sort((a, b) => a.page - b.page)]))),
    note: (id, value) => backupWrite(state => {
      documentState(state, id).notes[value.id] = value;
      markForBackup(state, "doc:" + id);
    }),
    delete_note: (id, noteId) => backupWrite(state => {
      delete documentState(state, id).notes[noteId];
      markForBackup(state, "doc:" + id);
    }),
    bookmark: (id, page, title, description = "", partner) => backupWrite(state => {
      const marks = documentState(state, id).marks;
      markForBackup(state, "doc:" + id);
      if (title === null) {
        delete marks[page];
        return;
      }
      const value = [title.trim(), description.trim()];
      marks[page] = [value[0] || "Page " + page, value[1]];
      if (partner) {
        const addedPartner = !marks[partner];
        marks[partner] ||= [value[0] || "Page " + partner, value[1]];
        return {addedPartner, partner: [partner, ...marks[partner]]};
      }
    }),
    copy_text: text => navigator.clipboard.writeText(text),
    export: (title, text) => {
      download(cleanName(title) + ".md", new Blob([text], {type: "text/markdown"}));
      return true;
    },
    newWindow: ({path, page, scope}) => {
      const target = new URL(location.href);
      target.search = new URLSearchParams({deck: path, page, scope});
      window.open(target, "_blank", "noopener");
    },
    openCreatorProfile: () => { window.open("https://github.com/youngcaptainkeos", "_blank", "noopener"); return true; },
    startupError: console.error,
    closeReady: () => {},
    isMaximized: () => false,
    spotify: () => ({connected: false})
  };

  window.folioWebLibrary = {rememberLinkedPage, transaction, getFile, chooseFiles, download, cleanName, hash, importFiles, fresh, backupStatus, backupWrite};
  window.folioWebCall = (method, ...args) => Promise.resolve().then(() => {
    if (!Object.hasOwn(methods, method)) throw new Error("This action requires the desktop app.");
    return methods[method](...args);
  });
})();
