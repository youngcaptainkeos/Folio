"""Local document rendering, study collections, and per-user storage."""
import base64
from contextlib import closing
from functools import lru_cache
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import unicodedata
import xml.etree.ElementTree as ET

from folio_bundle import import_bundle
from folio_paths import find_libreoffice, study_directories

SUPPORTED = {".pdf", ".ppt", ".pptx"}
STATE, CACHE = study_directories()
REMOVED_DECK = "removed"


def command(args, timeout=40, *, log=None):
    creation_flags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
    options = {"capture_output": True} if log is None else {
        "stdin": subprocess.DEVNULL, "stdout": log, "stderr": subprocess.STDOUT,
        "start_new_session": sys.platform != "win32",
    }
    try:
        return subprocess.run(args, check=True, timeout=timeout,
                              creationflags=creation_flags,
                              env={**os.environ, "LC_ALL": "C.UTF-8"}, **options).stdout
    except FileNotFoundError as error:
        raise ValueError(f"{args[0]} is required to open this file.") from error
    except subprocess.TimeoutExpired as error:
        raise ValueError("This operation took too long. Try reopening the deck.") from error
    except subprocess.CalledProcessError as error:
        interrupted = (error.returncode & 0xffffffff == 0xc000013a if sys.platform == "win32"
                       else error.returncode < 0)
        if log is not None and interrupted:
            raise ValueError("The document conversion was interrupted. Try reopening the deck.") from error
        diagnostics = error.stderr or b""
        if log is not None:
            log_size = log.seek(0, os.SEEK_END)
            log.seek(max(0, log_size - 8192))
            diagnostics = log.read(8192)
        message = diagnostics.decode(errors="replace").strip().splitlines()
        raise ValueError(message[-1] if message else "The document could not be opened.") from error


def natural_key(name):
    return [int(part) if index % 2 else part.casefold()
            for index, part in enumerate(re.split(r"([0-9]+)", name))]


def identifier(path):
    return hashlib.sha256(os.fsencode(path)).hexdigest()


def folder_files(path):
    if not path.is_dir():
        raise ValueError("Choose a folder containing PDF or PowerPoint decks.")
    return sorted((item for item in path.iterdir()
                   if not item.name.startswith((".", "~$")) and item.is_file()
                   and item.suffix.lower() in SUPPORTED),
                  key=lambda item: (natural_key(item.name), item.name))


@lru_cache(maxsize=12)
def render_page(pdf, signature, number, resolution):
    png = command(["pdftocairo", "-f", str(number), "-l", str(number), "-singlefile",
                   "-cropbox", "-scale-to", str(resolution), "-png", pdf, "-"])
    png_width, png_height = (int.from_bytes(png[offset:offset + 4], "big") for offset in (16, 20))
    return {"image": "data:image/png;base64," + base64.b64encode(png).decode(),
            "width": png_width, "height": png_height, "words": page_words(pdf, number)}


def page_words(pdf, number):
    try:
        xml = command(["pdftotext", "-f", str(number), "-l", str(number), "-cropbox",
                       "-bbox-layout", pdf, "-"]).decode("utf-8", errors="replace")
        xml = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]", "", xml)
        page = ET.fromstring(xml).find(".//{*}page")
        if page is None:
            return []
    except (ValueError, ET.ParseError):
        return []
    width, height = (float(page.get(axis)) for axis in ("width", "height"))
    words = []
    for line_index, line in enumerate(page.findall(".//{*}line")):
        for word in line.findall("{*}word"):
            if not word.text:
                continue
            x1, y1, x2, y2 = (float(word.get(axis)) for axis in ("xMin", "yMin", "xMax", "yMax"))
            words.append([word.text, x1 / width, y1 / height,
                          (x2 - x1) / width, (y2 - y1) / height, line_index])
    return words


def poppler_page_sizes(pdf):
    info = command(["pdfinfo", str(pdf)]).decode(errors="replace")
    result = re.search(r"^Pages:\s+(\d+)", info, re.M)
    if not result or int(result[1]) < 1:
        return []
    total = int(result[1])
    boxes = command(["pdfinfo", "-f", "1", "-l", str(total), "-box", str(pdf)]).decode(errors="replace")
    default = re.search(r"^Page size:\s+([\d.]+) x ([\d.]+)", info, re.M)
    sizes = [[float(default[1]), float(default[2])] if default else [960, 540]
             for _ in range(total)]
    for match in re.finditer(r"^Page\s+(\d+) CropBox:\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)", boxes, re.M):
        page, left, bottom, right, top = match.groups()
        sizes[int(page) - 1] = [max(1, float(right)-float(left)), max(1, float(top)-float(bottom))]
    for match in re.finditer(r"^Page\s+(\d+) rot:\s+(90|270)\b", boxes, re.M):
        sizes[int(match[1]) - 1].reverse()
    return sizes


def poppler_page_texts(pdf):
    return command(["pdftotext", "-enc", "UTF-8", "-cropbox", pdf, "-"]).decode(
        "utf-8", errors="replace").split("\f")


def normalize_search(text):
    return " ".join(unicodedata.normalize("NFKC", text).lower().split())


@lru_cache(maxsize=16)
def search_pages(extract, pdf, signature):
    return tuple(normalize_search(page) for page in extract(pdf))


class Study:
    def __init__(self, portable=False):
        if portable:
            from portable_pdf import page_sizes, page_texts, render_page as portable_render
            self.page_sizes, self.render = page_sizes, portable_render
            self.extract_text = page_texts
        else:
            self.page_sizes, self.render = poppler_page_sizes, render_page
            self.extract_text = poppler_page_texts
        STATE.mkdir(parents=True, exist_ok=True)
        CACHE.mkdir(parents=True, exist_ok=True)
        self.database = STATE / "study.sqlite"
        self.documents = {}
        self.lock = threading.Lock()
        self.conversion_locks = [threading.Lock() for _ in range(32)]
        with closing(self.connect()) as db, db:
            db.executescript("""
                PRAGMA journal_mode = WAL;
                CREATE TABLE IF NOT EXISTS recent (
                    path TEXT PRIMARY KEY, kind TEXT, title TEXT, touched REAL
                );
                CREATE TABLE IF NOT EXISTS collection_titles (path TEXT PRIMARY KEY, title TEXT);
                CREATE TABLE IF NOT EXISTS deck_orders (path TEXT PRIMARY KEY, filenames TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS folder_inventory (path TEXT PRIMARY KEY, decisions TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS documents (id TEXT PRIMARY KEY, position INTEGER);
                CREATE TABLE IF NOT EXISTS pages (
                    id TEXT, page INTEGER, milliseconds INTEGER DEFAULT 0, done INTEGER DEFAULT 0,
                    PRIMARY KEY (id, page)
                );
                CREATE TABLE IF NOT EXISTS notes (
                    doc TEXT, id TEXT PRIMARY KEY, page INTEGER, data TEXT
                );
                CREATE INDEX IF NOT EXISTS notes_doc ON notes(doc);
                CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
                CREATE TABLE IF NOT EXISTS resume (path TEXT PRIMARY KEY, doc TEXT);
                CREATE TABLE IF NOT EXISTS reached (
                    path TEXT, doc TEXT, page INTEGER, last_page INTEGER, PRIMARY KEY (path, doc)
                );
                CREATE TABLE IF NOT EXISTS bookmarks (
                    doc TEXT, page INTEGER, title TEXT, description TEXT NOT NULL DEFAULT '', PRIMARY KEY (doc, page)
                );
                CREATE TABLE IF NOT EXISTS study_scopes (path TEXT PRIMARY KEY);
                CREATE TABLE IF NOT EXISTS study_clocks (
                    path TEXT PRIMARY KEY, elapsed INTEGER NOT NULL, epoch INTEGER NOT NULL DEFAULT 0
                );
                CREATE TABLE IF NOT EXISTS clock_intervals (
                    path TEXT, start INTEGER NOT NULL, end INTEGER NOT NULL, PRIMARY KEY (path, start)
                );
                CREATE TABLE IF NOT EXISTS scoped_pages (
                    path TEXT, doc TEXT, page INTEGER, milliseconds INTEGER DEFAULT 0, done INTEGER DEFAULT 0,
                    PRIMARY KEY (path, doc, page)
                );
                INSERT OR IGNORE INTO reached (path, doc, page, last_page)
                    SELECT resume.path, resume.doc, documents.position, documents.position
                    FROM resume JOIN documents ON resume.doc = documents.id;
            """)
            db.execute("BEGIN IMMEDIATE")
            if "description" not in {column[1] for column in db.execute("PRAGMA table_info(bookmarks)")}:
                db.execute("ALTER TABLE bookmarks ADD COLUMN description TEXT NOT NULL DEFAULT ''")
            if "rereading" not in {column[1] for column in db.execute("PRAGMA table_info(reached)")}:
                db.execute("ALTER TABLE reached ADD COLUMN rereading INTEGER NOT NULL DEFAULT 0")

    def connect(self):
        return sqlite3.connect(self.database, timeout=10)

    def settings(self):
        with closing(self.connect()) as db:
            return {key: json.loads(value) for key, value in db.execute("SELECT * FROM settings")}

    def setting(self, key, value):
        with closing(self.connect()) as db, db:
            db.execute("INSERT OR REPLACE INTO settings VALUES (?, ?)", (key, json.dumps(value)))

    def recent(self):
        with closing(self.connect()) as db:
            return [{"path": path, "kind": kind, "title": title, "originalTitle": original}
                    for path, kind, title, original in db.execute("""SELECT recent.path, kind,
                        COALESCE(collection_titles.title, recent.title), recent.title FROM recent
                        LEFT JOIN collection_titles ON recent.path = collection_titles.path
                        WHERE recent.path <> ? ORDER BY touched DESC LIMIT 10""",
                        (str((STATE / "Folio demo").resolve()),))]

    def demo_collection(self):
        folder = STATE / "Folio demo"
        folder.mkdir(exist_ok=True)
        assets = Path(__file__).resolve().parent / "ui"
        for name in ("01 - Plan a session.pdf", "02 - Read actively.pdf", "03 - Review and reset.pdf"):
            source = assets / ("demo-" + name[:2] + ".pdf")
            destination = folder / name
            if not destination.exists():
                contents = source.read_bytes()
                with tempfile.NamedTemporaryFile(dir=folder, delete=False) as temporary:
                    staged = Path(temporary.name)
                    temporary.write(contents)
                try:
                    staged.replace(destination)
                finally:
                    staged.unlink(missing_ok=True)
        return self.collection(folder, "folder")

    def rename_collection(self, path, name):
        name = name.strip()
        if len(name) > 120:
            raise ValueError("Use a name of up to 120 characters.")
        with closing(self.connect()) as db, db:
            original = db.execute("SELECT title FROM recent WHERE path = ?", (path,)).fetchone()
            if not original:
                raise ValueError("Open the folder or document before naming it.")
            if name:
                db.execute("INSERT OR REPLACE INTO collection_titles VALUES (?, ?)", (path, name))
            else:
                db.execute("DELETE FROM collection_titles WHERE path = ?", (path,))
        return name or original[0]

    def collection(self, source, kind, scope=None):
        path = Path(source).expanduser().resolve(strict=True)
        if kind == "folder":
            files = folder_files(path)
        else:
            files = [path] if path.is_file() and path.suffix.lower() in SUPPORTED else []
        if not files:
            raise ValueError("No PDF or PowerPoint decks found.")
        entries = []
        for item in files:
            target = item.resolve()
            doc_id = identifier(target)
            with self.lock:
                self.documents[doc_id] = target
            entries.append({"id": doc_id, "path": str(target), "filename": item.name,
                            "title": item.stem, "type": item.suffix[1:].upper()})
        title = path.name if kind == "folder" else path.stem
        scope = scope or str(path)
        with closing(self.connect()) as db, db:
            previous = db.execute("SELECT 1 FROM recent WHERE path = ?", (str(path),)).fetchone()
            db.execute("INSERT OR REPLACE INTO recent VALUES (?, ?, ?, ?)",
                       (str(path), kind, title, time.time()))
            custom = db.execute("SELECT title FROM collection_titles WHERE path = ?", (str(path),)).fetchone()
            pending = []
            removed = []
            if kind == "folder":
                inventory = db.execute("SELECT decisions FROM folder_inventory WHERE path = ?", (str(path),)).fetchone()
                if inventory is None:
                    db.execute("INSERT INTO folder_inventory VALUES (?, ?)",
                               (str(path), json.dumps({entry["filename"]: True for entry in entries})))
                else:
                    decisions = json.loads(inventory[0])
                    pending = [entry["filename"] for entry in entries if entry["filename"] not in decisions]
                    removed = [entry["filename"] for entry in entries
                               if decisions.get(entry["filename"]) == REMOVED_DECK]
                    entries = [entry for entry in entries if decisions.get(entry["filename"]) is True]
            saved_order = db.execute("SELECT filenames FROM deck_orders WHERE path = ?", (str(path),)).fetchone()
            if kind == "folder" and saved_order:
                ranks = {name: index for index, name in enumerate(json.loads(saved_order[0]))}
                entries.sort(key=lambda entry: ranks.get(entry["filename"], len(ranks)))
            if db.execute("INSERT OR IGNORE INTO study_scopes VALUES (?)", (scope,)).rowcount:
                db.executemany("""INSERT OR IGNORE INTO scoped_pages
                    SELECT ?, id, page, milliseconds, done FROM pages WHERE id = ?""",
                               [(scope, entry["id"]) for entry in entries])
            db.execute("""INSERT OR IGNORE INTO study_clocks (path, elapsed)
                VALUES (?, (SELECT COALESCE(SUM(milliseconds), 0) FROM scoped_pages WHERE path = ?))""", (scope, scope))
            clock = self.clock_snapshot(db, scope)
            resume = db.execute("SELECT doc FROM resume WHERE path = ?", (str(path),)).fetchone()
            reached = {doc: (page, rereading) for doc, page, rereading in db.execute(
                "SELECT doc, page, rereading FROM reached WHERE path = ?", (scope,))}
            for entry in entries:
                entry["reached"], rereading = reached.get(entry["id"], (0, 0))
                entry["rereading"] = bool(rereading)
                entry["bookmarks"] = dict(db.execute(
                    "SELECT page, title FROM bookmarks WHERE doc = ?", (entry["id"],)))
                entry["bookmarkDescriptions"] = dict(db.execute(
                    "SELECT page, description FROM bookmarks WHERE doc = ? AND description <> ''", (entry["id"],)))
        return {"path": str(path), "scope": scope, "kind": kind, "title": custom[0] if custom else title,
                "originalTitle": title, "docs": entries, "clock": clock,
                "pendingFiles": pending, "removedFiles": removed,
                "previouslyOpened": bool(previous),
                "resume": resume[0] if resume else None}

    def folder_additions(self, path):
        with closing(self.connect()) as db:
            inventory = db.execute("SELECT decisions FROM folder_inventory WHERE path = ?", (path,)).fetchone()
        if inventory is None:
            return []
        decisions = json.loads(inventory[0])
        return [item.name for item in folder_files(Path(path)) if item.name not in decisions]

    def set_deck_included(self, path, filename, included):
        available = {item.name for item in folder_files(Path(path))}
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT decisions FROM folder_inventory WHERE path = ?", (path,)).fetchone()
            decisions = json.loads(row[0]) if row else {}
            expected = REMOVED_DECK if included else True
            if filename not in available or decisions.get(filename) != expected:
                raise ValueError("This deck is no longer available for that action.")
            if not included and sum(decisions.get(name) is True for name in available) < 2:
                raise ValueError("Keep at least one deck in the collection.")
            decisions[filename] = True if included else REMOVED_DECK
            db.execute("UPDATE folder_inventory SET decisions = ? WHERE path = ?", (json.dumps(decisions), path))

    def resolve_folder_additions(self, path, filenames, placement, before=None):
        if placement not in ("skip", "start", "end", "filename", "custom"):
            raise ValueError("Choose where to put the new decks.")
        if not isinstance(filenames, list) or any(not isinstance(name, str) for name in filenames):
            raise ValueError("Invalid new deck selection.")
        available = {item.name: item for item in folder_files(Path(path))}
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            inventory = db.execute("SELECT decisions FROM folder_inventory WHERE path = ?", (path,)).fetchone()
            if inventory is None:
                raise ValueError("Open the folder before adding decks.")
            decisions = json.loads(inventory[0])
            added = [name for name in available if name in filenames and name not in decisions]
            if not added:
                return 0
            if placement != "skip":
                saved = db.execute("SELECT filenames FROM deck_orders WHERE path = ?", (path,)).fetchone()
                order = [name for name in json.loads(saved[0]) if decisions.get(name) is True] if saved else []
                order.extend(name for name in available if decisions.get(name) is True and name not in order)
                if placement == "filename":
                    order.extend(added)
                    order.sort(key=lambda name: (natural_key(name), name))
                else:
                    if placement == "custom" and before not in order:
                        raise ValueError("That deck is no longer in the reading order.")
                    index = 0 if placement == "start" else order.index(before) if placement == "custom" else len(order)
                    order[index:index] = added
                db.execute("INSERT OR REPLACE INTO deck_orders VALUES (?, ?)", (path, json.dumps(order)))
                # A new deck is unread even when placed before already-read decks in cumulative mode.
                db.executemany("""INSERT OR IGNORE INTO reached (path, doc, page, last_page, rereading)
                    VALUES (?, ?, 0, 1, 1)""",
                               [(path, identifier(available[name].resolve())) for name in added])
            decisions.update(dict.fromkeys(added, placement != "skip"))
            db.execute("UPDATE folder_inventory SET decisions = ? WHERE path = ?", (json.dumps(decisions), path))
        return len(added)

    def reorder_decks(self, path, filenames):
        if not isinstance(filenames, list) or any(not isinstance(name, str) for name in filenames):
            raise ValueError("Invalid deck order.")
        if len(set(filenames)) != len(filenames):
            raise ValueError("Invalid deck order.")
        with closing(self.connect()) as db, db:
            folder = db.execute("SELECT 1 FROM recent WHERE path = ? AND kind = 'folder'", (path,)).fetchone()
            if not folder:
                raise ValueError("Open the folder before reordering its decks.")
            db.execute("INSERT OR REPLACE INTO deck_orders VALUES (?, ?)", (path, json.dumps(filenames)))

    def pdf(self, doc_id):
        with self.lock:
            path = self.documents[doc_id]
        stat = path.stat()
        signature = f"{stat.st_size}-{stat.st_mtime_ns}"
        if path.suffix.lower() == ".pdf":
            return path, signature
        program = find_libreoffice()
        if not program:
            raise ValueError("Install LibreOffice Impress to open PowerPoint decks.")
        output = CACHE / f"{doc_id}-{signature}.pdf"
        with self.conversion_locks[int(doc_id[:8], 16) % len(self.conversion_locks)]:
            if not output.is_file():
                # A stopped Windows converter may briefly leave its profile files open.
                with tempfile.TemporaryDirectory(dir=CACHE, ignore_cleanup_errors=sys.platform == "win32") as work:
                    folder = Path(work)
                    # A converter child can inherit pipes and outlive the process we launched.
                    with tempfile.TemporaryFile() as log:
                        command([program, f"-env:UserInstallation={(folder / 'profile').as_uri()}",
                                 "--headless", "--convert-to", "pdf", "--outdir", work, str(path)],
                                timeout=120, log=log)
                    converted = folder / (path.stem + ".pdf")
                    if not converted.is_file():
                        raise ValueError("LibreOffice could not convert this presentation.")
                    converted.replace(output)
        return output, signature

    def import_folio(self, source):
        return import_bundle(self, source, STATE / "Imported Folio", identifier)

    def export_web(self, target, title, kind, scope, decks):
        """Write an atomic Folio Web transfer file in the browser's version 1 format."""
        if kind not in ("file", "folder") or not decks or len(decks) > 200:
            raise ValueError("Choose a collection with between 1 and 200 decks.")
        target = Path(target)
        state = {"settings": {}, "docs": {}, "scopes": {}, "collections": {}}
        entries = []
        descriptors = []
        used_names = set()
        with tempfile.TemporaryFile(dir=target.parent) as payload:
            for doc_id, source_name, name in decks:
                pdf, _ = self.pdf(doc_id)
                digest = hashlib.sha256()
                start = payload.tell()
                with Path(pdf).open("rb") as source:
                    for block in iter(lambda: source.read(1024 * 1024), b""):
                        digest.update(block)
                        payload.write(block)
                key = digest.hexdigest()
                if key in state["docs"]:
                    raise ValueError("Remove identical PDF copies from the selection before exporting.")
                descriptors.append({"id": key, "size": payload.tell() - start})
                stem = Path(source_name).stem
                filename = stem + ".pdf"
                suffix = 2
                while filename.casefold() in used_names:
                    filename = f"{stem} ({suffix}).pdf"
                    suffix += 1
                used_names.add(filename.casefold())
                entry = {"id": key, "path": "pdf:" + key, "filename": filename, "title": name}
                entries.append(entry)
                state["collections"][entry["path"]] = {
                    "path": entry["path"], "entries": [entry], "kind": "file",
                    "title": name, "originalTitle": name, "deckTab": kind == "folder",
                }
            with closing(self.connect()) as db:
                readings = {}
                for (doc, _, _), entry in zip(decks, entries):
                    key = entry["id"]
                    marks = db.execute("SELECT page, title, description FROM bookmarks WHERE doc = ?", (doc,))
                    notes = (json.loads(row[0]) for row in db.execute("SELECT data FROM notes WHERE doc = ?", (doc,)))
                    state["docs"][key] = {
                        "marks": {page: [title, description] for page, title, description in marks},
                        "notes": {note["id"]: note for note in notes},
                    }
                    reached = db.execute("SELECT page, last_page, rereading FROM reached WHERE path = ? AND doc = ?",
                                         (scope, doc)).fetchone() or (0, 1, 0)
                    pages = db.execute("SELECT page, milliseconds, done FROM scoped_pages WHERE path = ? AND doc = ?",
                                       (scope, doc))
                    readings[key] = {"pages": {page: [ms, bool(done)] for page, ms, done in pages},
                                     "reached": reached[0], "position": reached[1], "rereading": bool(reached[2])}
                session = self.clock_snapshot(db, scope)
                last = db.execute("SELECT doc FROM resume WHERE path = ?", (scope,)).fetchone()
            collection_id = entries[0]["path"] if kind == "file" else "group:" + hashlib.sha256(
                json.dumps([title, [entry["id"] for entry in entries]], ensure_ascii=False,
                           separators=(",", ":")).encode()).hexdigest()
            resume = next((entry["id"] for (doc, _, _), entry in zip(decks, entries)
                           if last and doc == last[0]), entries[0]["id"])
            state["collections"][collection_id] = {
                "path": collection_id, "kind": kind, "title": title, "originalTitle": title,
                "entries": entries, "touched": int(time.time() * 1000), "resume": resume,
            }
            state["scopes"][collection_id] = {
                "docs": readings, "epoch": 0,
                "intervals": [[0, session["elapsed"]]] if session["elapsed"] else [],
            }
            metadata = json.dumps({"format": "folio-web-library", "version": 1, "state": state,
                                   "files": descriptors}, ensure_ascii=False, separators=(",", ":")).encode()
            if len(metadata) > 32 * 1024 * 1024:
                raise ValueError("This collection contains too many annotations for one transfer.")
            with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as staged:
                path = Path(staged.name)
                try:
                    staged.write(len(metadata).to_bytes(4, "big"))
                    staged.write(metadata)
                    payload.seek(0)
                    shutil.copyfileobj(payload, staged)
                    staged.close()
                    path.replace(target)
                finally:
                    path.unlink(missing_ok=True)
        return True

    def metadata(self, doc_id, scope=None):
        pdf, _ = self.pdf(doc_id)
        sizes = self.page_sizes(str(pdf))
        total = len(sizes)
        if not total:
            raise ValueError("This document has no readable pages.")
        with closing(self.connect()) as db:
            if scope is None:
                position = db.execute("SELECT position FROM documents WHERE id = ?", (doc_id,)).fetchone()
            else:
                position = db.execute("SELECT last_page FROM reached WHERE path = ? AND doc = ?",
                                      (scope, doc_id)).fetchone()
            pages = self.reading_pages(db, doc_id, scope, total)
            notes = [json.loads(data) for (data,) in db.execute(
                "SELECT data FROM notes WHERE doc = ? AND page <= ? ORDER BY rowid", (doc_id, total))]
            bookmarks = list(db.execute("SELECT page, title, description FROM bookmarks WHERE doc = ?", (doc_id,)))
        return {"total": total, "sizes": sizes, "position": min(position[0], total) if position else 1,
                "pages": pages, "notes": notes, "bookmarks": {page: title for page, title, _ in bookmarks},
                "bookmarkDescriptions": {page: detail for page, _, detail in bookmarks if detail}}

    def page(self, doc_id, number, resolution=1700):
        pdf, signature = self.pdf(doc_id)
        return self.render(str(pdf), signature, int(number), max(1100, min(int(resolution), 3000)))

    def find_text(self, doc_id, query, limit=1000):
        needle = normalize_search(query[:500])
        if not needle:
            return {"pages": [], "limited": False}
        pdf, signature = self.pdf(doc_id)
        remaining = max(1, min(int(limit), 1000))
        matches = []
        for page, text in enumerate(search_pages(self.extract_text, str(pdf), signature), 1):
            count = text.count(needle)
            if not count:
                continue
            if remaining:
                matches.append([page, min(remaining, count)])
            if count > remaining:
                return {"pages": matches, "limited": True}
            remaining -= count
        return {"pages": matches, "limited": False}

    def position(self, path, doc, page, scope=None):
        scope = scope or path
        with closing(self.connect()) as db, db:
            if path == scope:
                db.execute("INSERT OR REPLACE INTO documents VALUES (?, ?)", (doc, page))
                db.execute("INSERT OR REPLACE INTO resume VALUES (?, ?)", (path, doc))
            db.execute("""INSERT INTO reached (path, doc, page, last_page) VALUES (?, ?, ?, ?)
                ON CONFLICT(path, doc) DO UPDATE SET page = MAX(reached.page, excluded.page),
                last_page = excluded.last_page""", (scope, doc, page, page))

    def progress(self, doc, page, milliseconds=0, done=None, scope=None, clock_epoch=None):
        milliseconds = max(0, min(30000, int(milliseconds)))
        with closing(self.connect()) as db, db:
            if scope is not None:
                if milliseconds and clock_epoch is not None:
                    db.execute("BEGIN IMMEDIATE")
                    row = db.execute("SELECT epoch FROM study_clocks WHERE path = ?", (scope,)).fetchone()
                    if row and row[0] != clock_epoch:
                        milliseconds = 0
                db.execute("""INSERT INTO scoped_pages VALUES (?, ?, ?, ?, COALESCE(?, 0))
                    ON CONFLICT(path, doc, page) DO UPDATE
                    SET milliseconds = scoped_pages.milliseconds + excluded.milliseconds,
                        done = COALESCE(?, scoped_pages.done)""",
                           (scope, doc, page, milliseconds, done, done))
                return list(db.execute(
                    "SELECT milliseconds, done FROM scoped_pages WHERE path = ? AND doc = ? AND page = ?",
                    (scope, doc, page)).fetchone())
            db.execute("""INSERT INTO pages VALUES (?, ?, ?, COALESCE(?, 0))
                ON CONFLICT(id, page) DO UPDATE SET milliseconds = pages.milliseconds + excluded.milliseconds,
                done = COALESCE(?, pages.done)""",
                       (doc, page, milliseconds, done, done))
            return list(db.execute("SELECT milliseconds, done FROM pages WHERE id = ? AND page = ?",
                                   (doc, page)).fetchone())

    def reading_pages(self, db, doc, scope, total):
        if scope is None:
            rows = db.execute("SELECT page, milliseconds, done FROM pages WHERE id = ? AND page <= ?",
                              (doc, total))
        else:
            rows = db.execute("""SELECT page, milliseconds, done FROM scoped_pages
                WHERE path = ? AND doc = ? AND page <= ?""", (scope, doc, total))
        return {page: [milliseconds, bool(done)] for page, milliseconds, done in rows}

    def reading_status(self, scope, documents):
        with closing(self.connect()) as db:
            db.execute("BEGIN")
            reached = {doc: (page, last, rereading) for doc, page, last, rereading in db.execute(
                "SELECT doc, page, last_page, rereading FROM reached WHERE path = ?", (scope,))}
            status = {}
            for doc, total in documents:
                page, last, rereading = reached.get(doc, (0, 1, 0))
                status[doc] = {"reached": page, "position": min(total, last), "rereading": bool(rereading),
                               "pages": self.reading_pages(db, doc, scope, total)}
            status["clock"] = self.clock_snapshot(db, scope)
            return status

    def clock_snapshot(self, db, scope):
        elapsed, epoch = db.execute(
            "SELECT elapsed, epoch FROM study_clocks WHERE path = ?", (scope,)).fetchone() or (0, 0)
        focused, = db.execute(
            "SELECT COALESCE(SUM(milliseconds), 0) FROM scoped_pages WHERE path = ?", (scope,)).fetchone()
        return {"elapsed": max(elapsed, focused), "focused": focused, "epoch": epoch}

    def write_clock(self, scope, start, end, epoch):
        start, end = int(start), int(end)
        if end <= start:
            return
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            clock = db.execute("SELECT epoch FROM study_clocks WHERE path = ?", (scope,)).fetchone()
            if not clock or clock[0] != epoch:
                return
            left, right, covered = db.execute("""SELECT MIN(start), MAX(end), COALESCE(SUM(end - start), 0)
                FROM clock_intervals WHERE path = ? AND start <= ? AND end >= ?""", (scope, end, start)).fetchone()
            if left is not None:
                db.execute("DELETE FROM clock_intervals WHERE path = ? AND start BETWEEN ? AND ?",
                           (scope, left, right))
                start, end = min(left, start), max(right, end)
            db.execute("INSERT INTO clock_intervals VALUES (?, ?, ?)", (scope, start, end))
            db.execute("UPDATE study_clocks SET elapsed = elapsed + ? WHERE path = ?",
                       (end - start - covered, scope))

    def clear_clock(self, db, scope):
        db.execute("DELETE FROM clock_intervals WHERE path = ?", (scope,))
        db.execute("""INSERT INTO study_clocks (path, elapsed, epoch) VALUES (?, 0, 1)
            ON CONFLICT(path) DO UPDATE SET elapsed = 0, epoch = study_clocks.epoch + 1""", (scope,))
        return self.clock_snapshot(db, scope)

    def reset_clock(self, scope):
        with closing(self.connect()) as db, db:
            db.execute("UPDATE scoped_pages SET milliseconds = 0 WHERE path = ?", (scope,))
            return self.clear_clock(db, scope)

    def reset_progress(self, scope, progress_only=False):
        with closing(self.connect()) as db, db:
            if progress_only:
                db.execute("UPDATE scoped_pages SET done = 0 WHERE path = ?", (scope,))
                db.execute("UPDATE reached SET page = 0, rereading = 0 WHERE path = ?", (scope,))
                return
            db.execute("DELETE FROM scoped_pages WHERE path = ?", (scope,))
            db.execute("DELETE FROM reached WHERE path = ?", (scope,))
            db.execute("DELETE FROM resume WHERE path = ?", (scope,))
            return self.clear_clock(db, scope)

    def reset_deck_progress(self, scope, doc):
        with closing(self.connect()) as db, db:
            db.execute("UPDATE scoped_pages SET done = 0 WHERE path = ? AND doc = ?", (scope, doc))
            db.execute("""INSERT INTO reached (path, doc, page, last_page, rereading) VALUES (?, ?, 0, 1, 1)
                ON CONFLICT(path, doc) DO UPDATE SET page = 0, last_page = 1, rereading = 1""", (scope, doc))

    def collection_notes(self, doc_ids):
        with closing(self.connect()) as db:
            return {
                doc_id: [json.loads(data) for (data,) in db.execute(
                    "SELECT data FROM notes WHERE doc = ? ORDER BY page, rowid", (doc_id,))]
                for doc_id in doc_ids
            }

    def note(self, doc, value):
        with closing(self.connect()) as db, db:
            db.execute("""INSERT INTO notes VALUES (?, ?, ?, ?) ON CONFLICT(id)
                DO UPDATE SET data = excluded.data WHERE notes.doc = excluded.doc""",
                       (doc, value["id"], value["page"], json.dumps(value, ensure_ascii=False)))

    def bookmark(self, doc, page, title, description="", also_page=None):
        if also_page is not None and (title is None or type(also_page) is not int or also_page < 1
                                     or also_page != (page + 1 if page % 2 else page - 1)):
            raise ValueError("Choose the other page in this spread.")
        with closing(self.connect()) as db, db:
            if title is None:
                db.execute("DELETE FROM bookmarks WHERE doc = ? AND page = ?", (doc, page))
            else:
                title = title.strip()
                description = description.strip()
                if len(title) > 120 or len(description) > 1000:
                    raise ValueError("Use up to 120 characters for the title and 1,000 for the description.")
                db.execute("INSERT OR REPLACE INTO bookmarks (doc, page, title, description) VALUES (?, ?, ?, ?)",
                           (doc, page, title or f"Page {page}", description))
                if also_page is not None:
                    inserted = db.execute("""INSERT OR IGNORE INTO bookmarks (doc, page, title, description)
                        VALUES (?, ?, ?, ?)""", (doc, also_page, title or f"Page {also_page}", description))
                    partner = db.execute("SELECT page, title, description FROM bookmarks WHERE doc = ? AND page = ?",
                                         (doc, also_page)).fetchone()
                    return {"addedPartner": bool(inserted.rowcount), "partner": partner}

    def delete_note(self, doc, note_id):
        with closing(self.connect()) as db, db:
            db.execute("DELETE FROM notes WHERE doc = ? AND id = ?", (doc, note_id))
