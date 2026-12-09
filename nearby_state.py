"""Merge the portable study state for one PDF without moving local paths or clocks."""
import base64
import binascii
from contextlib import closing
import json
import math
import re
import uuid


COLORS = {"lime", "violet", "aqua", "amber"}
NOTE_ID = re.compile(r"[A-Za-z0-9_-]{1,100}")
MAX_STUDY_BYTES = 16 * 1024 * 1024
DIAGRAM_PREFIX = "data:image/jpeg;base64,"
EMPTY_STATE = {"position": 1, "read": [], "bookmarks": {}, "notes": {}}


def validate_state(state, total):
    def page_number(value):
        if type(value) is not int or not 1 <= value <= total:
            raise ValueError("Study data refers to an invalid page.")
        return value

    def string(value, limit):
        if not isinstance(value, str) or len(value) > limit:
            raise ValueError("Study text is invalid or too long.")
        return value

    if not isinstance(state, dict):
        raise ValueError("Invalid study data.")
    read = state.get("read")
    bookmarks = state.get("bookmarks")
    notes = state.get("notes")
    if not isinstance(read, list) or len(read) > total or not isinstance(bookmarks, dict) or not isinstance(notes, dict):
        raise ValueError("Invalid study data.")
    clean_bookmarks = {}
    for key, value in bookmarks.items():
        if not isinstance(key, str) or not re.fullmatch(r"[1-9][0-9]{0,8}", key):
            raise ValueError("Invalid bookmark page.")
        page_number(int(key))
        if not isinstance(value, list) or len(value) != 2:
            raise ValueError("Invalid bookmark.")
        clean_bookmarks[key] = [string(value[0], 120) or f"Page {key}", string(value[1], 1000)]

    def valid_points(points):
        if (not isinstance(points, list) or not 1 <= len(points) <= 4000 or
                any(not isinstance(point, list) or len(point) != 2 or
                    any(type(value) not in (int, float) or not math.isfinite(value) or not 0 <= value <= 1
                        for value in point)
                    for point in points)):
            raise ValueError("Invalid drawing points.")
        return points

    def valid_cuts(cuts):
        if not isinstance(cuts, list) or len(cuts) > 4000:
            raise ValueError("Invalid drawing cuts.")
        cleaned = []
        for cut in cuts:
            if not isinstance(cut, dict):
                raise ValueError("Invalid drawing cuts.")
            size = cut.get("size")
            if type(size) is not int or not 1 <= size <= 64:
                raise ValueError("Invalid drawing size.")
            item = {"points": valid_points(cut.get("points")), "size": size}
            if "linear" in cut and cut["linear"] is not None:
                if type(cut["linear"]) is not bool:
                    raise ValueError("Invalid drawing path mode.")
                item["linear"] = cut["linear"]
            cleaned.append(item)
        return cleaned

    clean_notes = {}
    for key, note in notes.items():
        if not isinstance(key, str) or not NOTE_ID.fullmatch(key) or not isinstance(note, dict) or key != note.get("id"):
            raise ValueError("Invalid note ID.")
        rects = note.get("rects", [])
        if (not isinstance(rects, list) or len(rects) > 4000 or
                any(not isinstance(rect, list) or len(rect) != 4 or
                    any(type(value) not in (float, int) or not math.isfinite(value) or not -.01 <= value <= 1.01
                        for value in rect) for rect in rects)):
            raise ValueError("Invalid note highlight.")
        color = string(note.get("color", "lime"), 12)
        if color not in COLORS:
            raise ValueError("Invalid note colour.")
        clean_notes[key] = {"id": key, "page": page_number(note.get("page")),
                            "body": string(note.get("body", ""), 24000),
                            "quote": string(note.get("quote", ""), 24000), "rects": rects,
                            "color": color, "annotate": bool(note.get("annotate", True))}
        if "showInNotes" in note and note["showInNotes"] is not None:
            if type(note["showInNotes"]) is not bool:
                raise ValueError("Invalid highlight note visibility.")
            clean_notes[key]["showInNotes"] = note["showInNotes"]
        if "highlightCuts" in note and note["highlightCuts"] is not None:
            clean_notes[key]["highlightCuts"] = valid_cuts(note["highlightCuts"])
        inks = ("adaptive", "blue", "red", "gold", "lime", "violet", "aqua", "amber")
        ink = note.get("ink")
        if ink is not None:
            if ink not in inks:
                raise ValueError("Invalid drawing colour.")
            clean_notes[key]["ink"] = ink
        stroke = note.get("stroke")
        if stroke is not None:
            if not isinstance(stroke, dict) or stroke.get("tool") not in ("pen", "highlighter") or stroke.get("ink") not in inks:
                raise ValueError("Invalid drawing tool or colour.")
            clean_stroke = {"tool": stroke["tool"], "ink": stroke["ink"],
                            "points": valid_points(stroke.get("points"))}
            size = stroke.get("size")
            if size is not None:
                if type(size) is not int or not 1 <= size <= 64:
                    raise ValueError("Invalid drawing size.")
                clean_stroke["size"] = size
            if "linear" in stroke and stroke["linear"] is not None:
                if type(stroke["linear"]) is not bool:
                    raise ValueError("Invalid drawing path mode.")
                clean_stroke["linear"] = stroke["linear"]
            if "cuts" in stroke and stroke["cuts"] is not None:
                clean_stroke["cuts"] = valid_cuts(stroke["cuts"])
            clean_notes[key]["stroke"] = clean_stroke
        image = note.get("image")
        if image is not None:
            if not isinstance(image, str) or len(image) > 4 * 1024 * 1024 or not image.startswith(DIAGRAM_PREFIX):
                raise ValueError("Invalid or oversized diagram capture.")
            try:
                image_bytes = base64.b64decode(image[len(DIAGRAM_PREFIX):], validate=True)
            except binascii.Error as error:
                raise ValueError("Invalid diagram capture.") from error
            if not image_bytes.startswith(b"\xff\xd8\xff") or not image_bytes.endswith(b"\xff\xd9"):
                raise ValueError("Invalid diagram capture.")
            clean_notes[key]["image"] = image
    return {"position": page_number(state.get("position")), "read": sorted({page_number(page) for page in read}),
            "bookmarks": clean_bookmarks, "notes": clean_notes}


def merge_state(desktop, mobile, baseline=None):
    """Keep changes from either side. If both changed the same field, keep desktop's value."""
    baseline = EMPTY_STATE if baseline is None else baseline
    conflicts = 0

    def choose(old, local, remote):
        nonlocal conflicts
        if remote == old or remote == local:
            return local
        if local == old:
            return remote
        conflicts += 1
        return local

    def merge_map(old, local, remote):
        result = {}
        for key in old.keys() | local.keys() | remote.keys():
            value = choose(old.get(key), local.get(key), remote.get(key))
            if value is not None:
                result[key] = value
        return result

    read_old, read_local, read_remote = (set(state["read"]) for state in (baseline, desktop, mobile))
    read = sorted(page for page in read_old | read_local | read_remote
                  if choose(page in read_old, page in read_local, page in read_remote))
    merged = {"position": choose(baseline["position"], desktop["position"], mobile["position"]),
              "read": read}
    for field in ("bookmarks", "notes"):
        merged[field] = merge_map(baseline[field], desktop[field], mobile[field])
    return merged, conflicts


def rename_notes(state, names):
    if state is None or not names:
        return state
    return {**state, "notes": {
        names.get(key, key): {**note, "id": names.get(key, key)}
        for key, note in state["notes"].items()
    }}


def exchange_state(study, doc, scope, total, mobile, baseline=None):
    incoming = validate_state(mobile, total)
    previous = validate_state(baseline, total) if baseline is not None else None
    with closing(study.connect()) as db, db:
        db.execute("BEGIN IMMEDIATE")
        position = db.execute("SELECT last_page FROM reached WHERE path = ? AND doc = ?", (scope, doc)).fetchone()
        desktop = {"position": min(total, max(1, position[0])) if position else 1,
                   "read": [page for page, (_, done) in study.reading_pages(db, doc, scope, total).items() if done and page >= 1],
                   "bookmarks": {str(page): [title, description] for page, title, description in db.execute(
                       "SELECT page, title, description FROM bookmarks WHERE doc = ? AND page BETWEEN 1 AND ?",
                       (doc, total))}, "notes": {}}
        for key, data in db.execute("SELECT id, data FROM notes WHERE doc = ? AND page BETWEEN 1 AND ?", (doc, total)):
            desktop["notes"][key] = json.loads(data)
        desktop = validate_state(desktop, total)

        # A PDF saved under another path needs its own IDs for notes that already exist on this desktop.
        incoming_keys = incoming["notes"].keys() | (previous or EMPTY_STATE)["notes"].keys()
        aliases = {key: uuid.uuid5(uuid.NAMESPACE_URL, f"folio:{doc}:{key}").hex
                   for key in incoming_keys - desktop["notes"].keys()
                   if db.execute("SELECT 1 FROM notes WHERE id = ?", (key,)).fetchone()}
        incoming = rename_notes(incoming, aliases)
        previous = rename_notes(previous, aliases)
        merged, conflicts = merge_state(desktop, incoming, previous)
        mobile_state = rename_notes(merged, {value: key for key, value in aliases.items()})
        if len(json.dumps(mobile_state, ensure_ascii=False).encode("utf-8")) > MAX_STUDY_BYTES - 1024:
            raise ValueError("This deck has too much study data to transfer.")
        for key in merged["notes"].keys() - desktop["notes"].keys():
            if db.execute("SELECT 1 FROM notes WHERE id = ?", (key,)).fetchone():
                raise ValueError("One of the incoming notes conflicts with another deck.")
        if merged["position"] != desktop["position"]:
            db.execute("""
                INSERT INTO reached (path, doc, page, last_page) VALUES (?, ?, ?, ?)
                ON CONFLICT(path, doc) DO UPDATE
                SET page = MAX(reached.page, excluded.page), last_page = excluded.last_page
            """, (scope, doc, merged["position"], merged["position"]))
        old_read, read = set(desktop["read"]), set(merged["read"])
        db.executemany("""
            INSERT INTO scoped_pages(path, doc, page, milliseconds, done) VALUES (?, ?, ?, 0, ?)
            ON CONFLICT(path, doc, page) DO UPDATE SET done = excluded.done
        """, [(scope, doc, page, page in read) for page in old_read ^ read])
        old, new = desktop["bookmarks"], merged["bookmarks"]
        db.executemany("DELETE FROM bookmarks WHERE doc = ? AND page = ?", [(doc, int(key)) for key in old.keys() - new.keys()])
        db.executemany("INSERT OR REPLACE INTO bookmarks(doc, page, title, description) VALUES (?, ?, ?, ?)",
                       [(doc, int(key), *value) for key, value in new.items() if value != old.get(key)])
        old, new = desktop["notes"], merged["notes"]
        db.executemany("DELETE FROM notes WHERE doc = ? AND id = ?", [(doc, key) for key in old.keys() - new.keys()])
        db.executemany("""
            INSERT INTO notes(doc, id, page, data) VALUES (?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET page = excluded.page, data = excluded.data
        """, [(doc, key, note["page"], json.dumps(note, ensure_ascii=False))
              for key, note in new.items() if note != old.get(key)])
    return mobile_state, conflicts
