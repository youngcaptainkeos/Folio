"use strict";

(() => {
  const library = window.folioWebLibrary;
  const type = "application/octet-stream";
  const format = "folio-web-library";
  const maxManifest = 32 * 1024 * 1024;
  const idPattern = /^[a-f0-9]{64}$/;
  const pathPattern = /^(?:demo|(?:pdf|group):[a-f0-9]{64})$/;
  const object = value => value && typeof value === "object" && !Array.isArray(value);

  const drawInks = ["adaptive", "blue", "red", "gold", "lime", "violet", "aqua", "amber"];
  function validPoints(points) {
    return Array.isArray(points) && points.length > 0 && points.length <= 4000
      && points.every(point => Array.isArray(point) && point.length === 2
        && point.every(value => Number.isFinite(value) && value >= 0 && value <= 1));
  }

  const validSize = size => Number.isInteger(size) && size >= 1 && size <= 64;
  const validCuts = cuts => cuts == null || Array.isArray(cuts)
    && cuts.every(cut => object(cut) && validSize(cut.size) && validPoints(cut.points)
      && (cut.linear == null || typeof cut.linear === "boolean"));
  function validStroke(stroke) {
    return object(stroke) && ["pen", "highlighter"].includes(stroke.tool) && drawInks.includes(stroke.ink)
      && (stroke.size == null || validSize(stroke.size)) && validPoints(stroke.points)
      && (stroke.linear == null || typeof stroke.linear === "boolean") && validCuts(stroke.cuts);
  }

  function snapshot(state, path) {
    if (!path) return {settings: state.settings, docs: state.docs, collections: state.collections, scopes: state.scopes};
    const selected = state.collections[path];
    if (!selected) throw new Error("Open a collection before exporting it.");
    const ids = selected.entries.map(entry => entry.id);
    const paths = new Set([path, ...ids.map(id => "pdf:" + id)]);
    return {
      settings: {},
      docs: Object.fromEntries(ids.map(id => [id, state.docs[id]])),
      collections: Object.fromEntries(Object.entries(state.collections).filter(([id]) => paths.has(id))),
      scopes: Object.fromEntries(Object.entries(state.scopes).filter(([id]) => paths.has(id)))
    };
  }

  async function prepareBackup(path, selected) {
    const {state, changes} = await library.transaction(false, source => ({
      state: snapshot(source, path),
      changes: source.backupChanges || {}
    }));
    if (selected) {
      const original = state.collections[path];
      const entries = original.entries.filter(entry => selected.has(entry.id) && !entry.removed);
      if (!entries.length) throw new Error("Choose at least one deck.");
      if (entries.length !== original.entries.length) {
        const ids = new Set(entries.map(entry => entry.id));
        const title = original.title + " — Selected decks";
        const target = "group:" + await library.hash(new Blob([JSON.stringify([title, [...ids]])]));
        const oldScope = state.scopes[path];
        state.scopes = oldScope ? {
          [target]: {...oldScope, intervals: [], docs: Object.fromEntries(Object.entries(oldScope.docs)
            .filter(([id]) => ids.has(id)))}
        } : {};
        state.collections = {[target]: {...original, path: target, entries, title, resume: entries[0].id}};
        for (const id of Object.keys(state.docs)) if (!ids.has(id)) delete state.docs[id];
        path = target;
      }
    }
    const blob = await buildBackup(state);
    const filename = library.cleanName(path ? state.collections[path].title : "Folio library") + ".folio";
    return {filename, blob, state, changes};
  }

  async function prepareDesktopBackup({tabs, active}) {
    const entries = await Promise.all(tabs.map(async tab => {
      const {path, scope} = tab;
      const collection = scope === path ? path : "group:" + await library.hash(new Blob([JSON.stringify([path, scope])]));
      return {...tab, collection};
    }));
    const state = await library.transaction(false, source => {
      const collections = {}, docs = {}, scopes = {};
      for (const {path, scope, collection} of entries) {
        if (Object.hasOwn(collections, collection)) continue;
        const item = source.collections[path];
        if (!item) throw new Error("An open collection is missing from browser storage.");
        collections[collection] = {...item, path:collection, deckTab:false};
        if (source.scopes[scope]) scopes[collection] = source.scopes[scope];
        for (const {id} of item.entries) docs[id] = source.docs[id];
      }
      return {collections, docs, scopes, settings:{}};
    });
    const desktopSession = {active, tabs:entries.map(({collection, notes}) => ({collection, notes}))};
    return buildBackup(state, {desktopSession});
  }

  async function buildBackup(state, options = {}) {
    const descriptors = [];
    const files = [];
    for (const id of Object.keys(state.docs)) {
      const pdf = await library.getFile(id);
      if (!pdf) throw new Error("A PDF is missing from browser storage. Open it again before exporting.");
      descriptors.push({id, size: pdf.size});
      files.push(pdf);
    }
    if (!files.length) throw new Error("Add a PDF before exporting.");
    const metadata = new Blob([JSON.stringify({format, version: 1, state, files: descriptors, ...options})]);
    if (metadata.size > maxManifest) throw new Error("This library contains too many annotations for one backup. Export one collection at a time.");
    const header = new DataView(new ArrayBuffer(4));
    header.setUint32(0, metadata.size);
    return new Blob([header.buffer, metadata, ...files], {type});
  }

  async function backup(path, selected) {
    const {filename, blob, state, changes} = await prepareBackup(path, selected);
    library.download(filename, blob);
    await library.backupWrite(local => {
      for (const [key, revision] of Object.entries(changes)) {
        const colon = key.indexOf(":");
        const kind = key.slice(0, colon);
        const id = key.slice(colon + 1);
        // A partial export gets a new collection ID. It only covers the selected documents.
        const records = {doc: state.docs, collection: state.collections, scope: state.scopes}[kind];
        if (records && Object.hasOwn(records, id) && local.backupChanges?.[key] === revision) {
          delete local.backupChanges[key];
        }
      }
    });
  }

  function checkState(state) {
    if (![state, state.collections, state.docs, state.scopes, state.settings].every(object)) {
      throw new Error("The Folio library data is missing.");
    }
    for (const [id, entry] of Object.entries(state.docs)) {
      if (!idPattern.test(id) || !object(entry) || !object(entry.marks) || !object(entry.notes)
        || Object.values(entry.marks).some(mark => !Array.isArray(mark) || mark.length !== 2 ||
          mark.some(value => typeof value !== "string"))
        || Object.entries(entry.notes).some(([key, note]) => !object(note) || note.id !== key ||
          !/^[a-zA-Z0-9_-]{1,100}$/.test(key) || !Number.isInteger(note.page) || note.page < 1
          || (note.quote != null && typeof note.quote !== "string")
          || (note.body != null && typeof note.body !== "string")
          || (note.ink != null && !drawInks.includes(note.ink))
          || (note.stroke != null && !validStroke(note.stroke))
          || (note.showInNotes != null && typeof note.showInNotes !== "boolean")
          || !validCuts(note.highlightCuts)
          || !Array.isArray(note.rects) || note.rects.some(rect =>
            !Array.isArray(rect) || rect.length !== 4 || !rect.every(Number.isFinite)))) {
        throw new Error("The backup contains invalid study data.");
      }
    }
    for (const [path, item] of Object.entries(state.collections)) {
      if (!pathPattern.test(path) || item?.path !== path || !["file", "folder"].includes(item.kind)
        || typeof item.title !== "string" || typeof item.originalTitle !== "string"
        || !Array.isArray(item.entries) || !item.entries.length || item.entries.some(entry =>
          !object(entry) || !Object.hasOwn(state.docs, entry.id) || entry.path !== "pdf:" + entry.id
          || typeof entry.title !== "string" || typeof entry.filename !== "string")) {
        throw new Error("The backup contains an invalid collection.");
      }
    }
    for (const [path, scope] of Object.entries(state.scopes)) {
      if (!pathPattern.test(path) || !object(scope?.docs) || !Array.isArray(scope.intervals)
        || !Number.isInteger(scope.epoch) || scope.epoch < 0
        || scope.intervals.some(interval => !Array.isArray(interval) || interval.length !== 2 ||
          !interval.every(Number.isFinite) || interval[1] < interval[0])
        || Object.entries(scope.docs).some(([id, doc]) => !Object.hasOwn(state.docs, id) ||
          !object(doc?.pages) || !Number.isInteger(doc.position) || !Number.isInteger(doc.reached)
          || Object.values(doc.pages).some(page => !Array.isArray(page) || page.length !== 2 ||
            !Number.isFinite(page[0]) || typeof page[1] !== "boolean"))) {
        throw new Error("The backup contains invalid reading progress.");
      }
    }
  }

  async function restore(file, { importSettings = true } = {}) {
    if (file.size < 5) throw new Error("Choose a Folio backup file.");
    const size = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0);
    if (!size || size > maxManifest || file.size < size + 4) throw new Error("This is not a supported Folio backup.");
    let manifest;
    try { manifest = JSON.parse(await file.slice(4, size + 4).text()); }
    catch { throw new Error("The backup header is damaged."); }
    if (manifest?.format !== format || manifest.version !== 1 || !Array.isArray(manifest.files)) {
      throw new Error("This is not a supported Folio backup.");
    }
    const {state} = manifest;
    checkState(state);
    const files = new Map();
    let offset = size + 4;
    for (const {id, size} of manifest.files) {
      if (!Object.hasOwn(state.docs, id) || files.has(id) || !Number.isSafeInteger(size)
        || size <= 0 || offset + size > file.size) throw new Error("The backup contains invalid PDF data.");
      const pdf = await file.slice(offset, offset + size).arrayBuffer();
      if (await library.hash(pdf) !== id) throw new Error("A PDF in the backup failed its integrity check.");
      files.set(id, pdf);
      offset += size;
    }
    if (offset !== file.size || files.size !== Object.keys(state.docs).length) {
      throw new Error("The backup is incomplete.");
    }
    await library.backupWrite((local, store) => {
      for (const [id, pdf] of files) {
        store.put(pdf, id);
        const existing = local.docs[id];
        local.docs[id] = existing ? {marks: {...state.docs[id].marks, ...existing.marks},
          notes: {...state.docs[id].notes, ...existing.notes}} : state.docs[id];
      }
      local.collections = {...state.collections, ...local.collections};
      local.scopes = {...state.scopes, ...local.scopes};
      if (importSettings) local.settings = {...state.settings, ...local.settings};
    });
    const collections = Object.values(state.collections).filter(item => !item.deckTab &&
      item.entries.some(entry => !entry.removed && !entry.pending && !entry.skipped));
    return {count: files.size, primary: collections[0],
      openCollections: manifest.openCollections === true ? collections : null};
  }

  window.folioWebTransfer = {backup, prepareBackup, prepareDesktopBackup, restore};
})();
