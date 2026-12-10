"""Import version 1 Folio study backups into the desktop library."""
from contextlib import closing
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile
import time
import uuid

from nearby_state import validate_state

_ID = re.compile(r"[a-f0-9]{64}")
_MAX_INTEGER = 2**53 - 1


def _mapping(value):
    if not isinstance(value, dict):
        raise ValueError("The Folio backup has invalid study data.")
    return value


def _integer(value, lower=0, upper=_MAX_INTEGER):
    if type(value) is not int or not lower <= value <= upper:
        raise ValueError("The Folio backup contains an invalid number.")
    return value


def _filename(title, used):
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "-", title).strip(" .")[:100].rstrip(" .")
    if name.lower().endswith(".pdf"):
        name = name[:-4].rstrip(" .")
    name = name or "Deck"
    if re.fullmatch(r"CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³]", name.split(".")[0], re.I):
        name = "_" + name
    candidate = f"{name}.pdf"
    number = 2
    while candidate.casefold() in used:
        candidate = f"{name} ({number}).pdf"
        number += 1
    used.add(candidate.casefold())
    return candidate


def _extract(file, staging):
    length = int.from_bytes(file.read(4), "big")
    if not 0 < length <= 32 * 1024 * 1024:
        raise ValueError("This is not a supported .folio backup.")
    metadata = file.read(length)
    manifest = _mapping(json.loads(metadata))
    if manifest.get("format") != "folio-web-library" or type(manifest.get("version")) is not int or manifest["version"] != 1:
        raise ValueError("This is not a supported .folio backup.")
    state = _mapping(manifest.get("state"))
    files = manifest.get("files")
    docs = _mapping(state.get("docs"))
    if not isinstance(files, list) or not files or len(files) != len(docs):
        raise ValueError("The Folio backup has missing PDFs.")
    seen = set()
    for entry in files:
        entry = _mapping(entry)
        key = entry.get("id")
        if not isinstance(key, str) or not _ID.fullmatch(key) or key in seen or key not in docs:
            raise ValueError("The Folio backup contains an invalid PDF entry.")
        remaining = _integer(entry.get("size"), 1)
        digest = hashlib.sha256()
        with (staging / key).open("wb") as destination:
            while remaining:
                block = file.read(min(remaining, 1024 * 1024))
                if not block:
                    raise ValueError("The Folio backup is incomplete.")
                destination.write(block)
                digest.update(block)
                remaining -= len(block)
        if digest.hexdigest() != key:
            raise ValueError("A PDF in the Folio backup failed its integrity check.")
        seen.add(key)
    if file.read(1):
        raise ValueError("The Folio backup contains unexpected data.")
    return (state, hashlib.sha256(metadata).hexdigest(), manifest.get("desktopSession"),
            manifest.get("openCollections") is True)


def _reading(raw, total):
    raw = _mapping(raw)
    pages = {}
    for key, value in _mapping(raw.get("pages", {})).items():
        if not re.fullmatch(r"[1-9][0-9]{0,8}", key) or not isinstance(value, list) or len(value) != 2:
            raise ValueError("The Folio backup contains invalid reading progress.")
        page = _integer(int(key), 1, total)
        if type(value[1]) is not bool:
            raise ValueError("The Folio backup contains invalid reading progress.")
        pages[page] = (_integer(value[0], upper=10**14), value[1])
    return (_integer(raw.get("reached", 0), upper=total),
            _integer(raw.get("position", 1), 1, total), bool(raw.get("rereading", False)), pages)


def _clock(scope):
    intervals = scope.get("intervals", [])
    if not isinstance(intervals, list):
        raise ValueError("The Folio backup contains invalid study time.")
    spans = []
    for pair in intervals:
        if not isinstance(pair, list) or len(pair) != 2:
            raise ValueError("The Folio backup contains invalid study time.")
        start = _integer(pair[0])
        spans.append((start, _integer(pair[1], start)))
    end = total = 0
    for left, right in sorted(spans):
        total += max(0, right - max(end, left))
        end = max(end, right)
    return _integer(total, upper=10**14)


def _prepare(study, state, staging, files, destination):
    collections = _mapping(state.get("collections"))
    scopes = _mapping(state.get("scopes"))
    documents = _mapping(state.get("docs"))
    totals = {}
    clean = {}
    groups = {}
    for index, (key, item) in enumerate(collections.items(), 1):
        item = _mapping(item)
        if item.get("deckTab"):
            continue
        entries = item.get("entries")
        title = item.get("title")
        kind = item.get("kind")
        if not isinstance(title, str) or not isinstance(entries, list) or not entries or kind not in ("folder", "file"):
            raise ValueError("The Folio backup contains an invalid collection.")
        name = f"collection-{index}"
        folder = staging / name
        folder.mkdir()
        scope = _mapping(scopes.get(key, {}))
        readings = _mapping(scope.get("docs", {}))
        decks = []
        active = []
        decisions = {}
        used = set()
        for entry in entries:
            entry = _mapping(entry)
            doc = entry.get("id")
            filename = entry.get("filename")
            if not isinstance(doc, str) or doc not in documents or not isinstance(filename, str):
                raise ValueError("The Folio backup refers to an invalid deck.")
            name_on_disk = _filename(filename, used)
            if entry.get("removed"):
                decisions[name_on_disk] = "removed"
            elif entry.get("skipped"):
                decisions[name_on_disk] = False
            elif not entry.get("pending"):
                decisions[name_on_disk] = True
                active.append(doc)
            pdf = folder / name_on_disk
            source = files / doc
            try:
                pdf.hardlink_to(source)
            except OSError:
                shutil.copyfile(source, pdf)
            if doc not in totals:
                totals[doc] = len(study.page_sizes(pdf))
                if not totals[doc]:
                    raise ValueError("A PDF in the Folio backup has no pages.")
                raw = _mapping(documents[doc])
                clean[doc] = validate_state({"position": 1, "read": [],
                                             "bookmarks": raw.get("marks"), "notes": raw.get("notes")}, totals[doc])
            decks.append((doc, destination / name / name_on_disk, clean[doc],
                          _reading(readings.get(doc, {}), totals[doc])))
        if active:
            if kind == "file" and len(decks) != 1:
                raise ValueError("The Folio backup contains an invalid document.")
            path = destination / name if kind == "folder" else decks[0][1]
            groups[key] = (path, kind, title.strip()[:120] or "Imported study collection",
                           decks, decisions, active, item.get("resume"), _clock(scope))
    if not groups:
        raise ValueError("The Folio backup has no study collections to open.")
    return groups


def _save(db, groups, identifier):
    for index, (path, kind, title, decks, decisions, active, resume, elapsed) in enumerate(groups):
        scope = str(path)
        names = [pdf.name for _, pdf, _, _ in decks]
        db.execute("INSERT OR IGNORE INTO recent VALUES (?, ?, ?, ?)", (scope, kind, title, time.time() - index))
        db.execute("INSERT OR IGNORE INTO collection_titles VALUES (?, ?)", (scope, title))
        if kind == "folder":
            db.execute("INSERT OR IGNORE INTO folder_inventory VALUES (?, ?)",
                       (scope, json.dumps(decisions)))
            db.execute("INSERT OR IGNORE INTO deck_orders VALUES (?, ?)", (scope, json.dumps(names)))
        db.execute("INSERT OR IGNORE INTO study_scopes VALUES (?)", (scope,))
        db.execute("INSERT OR IGNORE INTO study_clocks (path, elapsed) VALUES (?, ?)", (scope, elapsed))
        preferred_key = resume if resume in active else active[0]
        preferred = next(pdf for key, pdf, *_ in decks if key == preferred_key)
        db.execute("INSERT OR IGNORE INTO resume VALUES (?, ?)", (scope, identifier(preferred)))
        for _, pdf, data, (reached, position, rereading, pages) in decks:
            doc = identifier(pdf)
            db.execute("INSERT OR IGNORE INTO documents VALUES (?, ?)", (doc, position))
            db.execute("INSERT OR IGNORE INTO reached (path, doc, page, last_page, rereading) VALUES (?, ?, ?, ?, ?)",
                       (scope, doc, reached, position, rereading))
            db.executemany("INSERT OR IGNORE INTO scoped_pages VALUES (?, ?, ?, ?, ?)",
                           ((scope, doc, page, millis, read) for page, (millis, read) in pages.items()))
            db.executemany("INSERT OR IGNORE INTO bookmarks (doc, page, title, description) VALUES (?, ?, ?, ?)",
                           ((doc, int(page), *bookmark) for page, bookmark in data["bookmarks"].items()))
            for key, note in data["notes"].items():
                exists = db.execute("SELECT doc FROM notes WHERE id = ?", (key,)).fetchone()
                if exists and exists[0] != doc:
                    key = uuid.uuid5(uuid.NAMESPACE_URL, f"folio:{doc}:{key}").hex
                db.execute("INSERT OR IGNORE INTO notes (doc, id, page, data) VALUES (?, ?, ?, ?)",
                           (doc, key, note["page"], json.dumps({**note, "id": key}, ensure_ascii=False)))


def _desktop_session(raw, groups):
    if not isinstance(raw, dict):
        return None
    tabs, active = raw.get("tabs"), raw.get("active")
    if not isinstance(tabs, list) or not 0 < len(tabs) <= 2 * len(groups):
        return None
    if type(active) is not int or not 0 <= active < len(tabs):
        return None
    restored = []
    for tab in tabs:
        if not isinstance(tab, dict):
            return None
        collection, notes = tab.get("collection"), tab.get("notes")
        if not isinstance(collection, str) or collection not in groups or type(notes) is not bool:
            return None
        path, kind, *_ = groups[collection]
        restored.append({"path": str(path), "scope": str(path), "kind": kind, "notes": notes})
    return {"tabs": restored, "active": active}


def import_bundle(study, source, root, identifier):
    root.mkdir(parents=True, exist_ok=True)
    root = root.resolve()
    try:
        with tempfile.TemporaryDirectory(prefix=".import-", dir=root) as work:
            staging = Path(work) / "collections"
            files = Path(work) / "pdfs"
            staging.mkdir()
            files.mkdir()
            with Path(source).open("rb") as archive:
                state, digest, desktop_session, open_collections = _extract(archive, files)
            destination = root / digest
            prepared = _prepare(study, state, staging, files, destination)
            groups = list(prepared.values())
            installed = False
            try:
                with closing(study.connect()) as db, db:
                    db.execute("BEGIN IMMEDIATE")
                    registered = db.execute("SELECT 1 FROM study_scopes WHERE path = ?", (str(groups[0][0]),)).fetchone()
                    if not destination.exists():
                        staging.rename(destination)
                        installed = True
                    if not registered:
                        _save(db, groups, identifier)
            except Exception:
                if installed:
                    shutil.rmtree(destination)
                raise
    except (json.JSONDecodeError, UnicodeError, TypeError, OverflowError) as error:
        raise ValueError("The Folio backup contains invalid metadata.") from error
    result = {"path": str(groups[0][0]), "kind": groups[0][1], "count": len(groups)}
    if desktop_session is None and open_collections and len(prepared) > 1:
        desktop_session = {"active": 0, "tabs": [{"collection": key, "notes": False} for key in prepared]}
    if session := _desktop_session(desktop_session, prepared):
        result["librarySession"] = session
    return result
