import base64
from contextlib import closing
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import sqlite3
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import study


class TestDocumentCommand(unittest.TestCase):
    def test_windows_document_tool_has_no_console(self):
        args = ["soffice.com", "--headless", "--convert-to", "pdf", "Study Deck.ppt"]
        with (patch.object(study.sys, "platform", "win32"),
              patch.object(study.subprocess, "CREATE_NO_WINDOW", 0x08000000, create=True),
              patch.object(study.subprocess, "run") as run,
              tempfile.TemporaryFile() as log):
            run.return_value.stdout = None
            study.command(args, timeout=120, log=log)
            self.assertEqual(run.call_args.args, (args,))
            self.assertEqual(run.call_args.kwargs["creationflags"], 0x08000000)
            self.assertEqual(run.call_args.kwargs["timeout"], 120)
            self.assertEqual(run.call_args.kwargs["stdin"], subprocess.DEVNULL)
            self.assertIs(run.call_args.kwargs["stdout"], log)
            self.assertEqual(run.call_args.kwargs["stderr"], subprocess.STDOUT)
            self.assertFalse(run.call_args.kwargs["start_new_session"])
            run.side_effect = subprocess.CalledProcessError(0xc000013a, args, stderr=b"")
            with self.assertRaisesRegex(ValueError, "conversion was interrupted"):
                study.command(args, timeout=120, log=log)

    def test_macos_and_linux_converter_are_detached(self):
        args = ["soffice", "--headless", "--convert-to", "pdf", "Study Deck.ppt"]
        for platform in ("darwin", "linux"):
            with (self.subTest(platform=platform), patch.object(study.sys, "platform", platform),
                  patch.object(study.subprocess, "run") as run, tempfile.TemporaryFile() as log):
                run.side_effect = subprocess.CalledProcessError(-15, args)
                with self.assertRaisesRegex(ValueError, "conversion was interrupted"):
                    study.command(args, timeout=120, log=log)
                self.assertTrue(run.call_args.kwargs["start_new_session"])
                self.assertEqual(run.call_args.kwargs["creationflags"], 0)
                log.write(b"LibreOffice could not read the slide deck\n")
                run.side_effect = subprocess.CalledProcessError(1, args)
                with self.assertRaisesRegex(ValueError, "LibreOffice could not read the slide deck"):
                    study.command(args, timeout=120, log=log)
                run.side_effect = subprocess.TimeoutExpired(args, 120)
                with self.assertRaisesRegex(ValueError, "operation took too long"):
                    study.command(args, timeout=120, log=log)


def sample_pdf(path):
    text = b"BT /F1 16 Tf 25 60 Td (Folio reads) Tj ET"
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Rotate 90 "
        b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(text)).encode() + b" >>\nstream\n" + text + b"\nendstream",
    ]
    pdf = bytearray(b"%PDF-1.4\n")
    offsets = []
    for index, item in enumerate(objects, 1):
        offsets.append(len(pdf))
        pdf += f"{index} 0 obj\n".encode() + item + b"\nendobj\n"
    start = len(pdf)
    pdf += f"xref\n0 {len(offsets) + 1}\n0000000000 65535 f \n".encode()
    for offset in offsets:
        pdf += f"{offset:010d} 00000 n \n".encode()
    pdf += f"trailer\n<< /Size {len(offsets) + 1} /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n".encode()
    path.write_bytes(pdf)


class TestStudy(unittest.TestCase):
    def test_web_export_preserves_pdf_and_study_data(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(study, "STATE", Path(directory)):
            root = Path(directory)
            source = root / "Deck.pdf"
            sample_pdf(source)
            reader = study.Study()
            collection = reader.collection(source, "file")
            doc = collection["docs"][0]
            scope = collection["scope"]
            reader.bookmark(doc["id"], 1, "Review", "For the exam")
            reader.note(doc["id"], {"id": "note", "page": 1, "body": "A note", "rects": []})
            pen_note = {
                "id": "pen1", "page": 1, "quote": "", "body": "", "rects": [], "color": "amber", "annotate": False,
                "stroke": {"tool": "pen", "ink": "lime", "size": 6, "points": [[0.1, 0.2], [0.8, 0.4]],
                           "linear": True, "cuts": [{"points": [[0.4, 0.3]], "size": 2, "linear": False}]}
            }
            highlight_note = {
                "id": "hl1", "page": 1, "quote": "Folio", "body": "", "rects": [[0.1, 0.1, 0.2, 0.05]],
                "color": "amber", "annotate": False, "ink": "aqua", "showInNotes": False,
                "highlightCuts": [{"points": [[0.15, 0.12]], "size": 3}]
            }
            reader.note(doc["id"], pen_note)
            reader.note(doc["id"], highlight_note)
            reader.position(collection["path"], doc["id"], 1, scope)
            reader.progress(doc["id"], 1, 1200, True, scope)
            destination = root / "Study.folio"
            reader.export_web(destination, "Deck", "file", scope, [(doc["id"], "Deck.pdf", "Deck")])
            data = destination.read_bytes()
            length = int.from_bytes(data[:4], "big")
            manifest = json.loads(data[4:4 + length])
            payload = data[4 + length:]
            content_id = hashlib.sha256(source.read_bytes()).hexdigest()
            self.assertEqual(payload, source.read_bytes())
            self.assertEqual(manifest["files"], [{"id": content_id, "size": len(payload)}])
            catalog = manifest["state"]
            self.assertEqual(catalog["docs"][content_id]["marks"]["1"], ["Review", "For the exam"])
            self.assertEqual(catalog["docs"][content_id]["notes"]["note"]["body"], "A note")
            self.assertEqual(catalog["docs"][content_id]["notes"]["pen1"], pen_note)
            self.assertEqual(catalog["docs"][content_id]["notes"]["hl1"], highlight_note)
            self.assertEqual(catalog["scopes"]["pdf:" + content_id]["docs"][content_id]["pages"]["1"], [1200, True])
            reader.page_sizes = lambda _pdf: [(100, 200)]
            imported = reader.import_folio(destination)
            collection = reader.collection(imported["path"], imported["kind"])
            new_doc = collection["docs"][0]
            self.assertNotEqual(new_doc["id"], doc["id"])
            self.assertEqual(Path(new_doc["path"]).read_bytes(), payload)
            restored = reader.metadata(new_doc["id"], collection["scope"])
            self.assertEqual(restored["position"], 1)
            self.assertEqual(restored["pages"], {1: [1200, True]})
            self.assertEqual(restored["bookmarks"], {1: "Review"})
            restored_notes = [{key: value for key, value in item.items() if key != "id"}
                              for item in restored["notes"]]
            self.assertIn({"page": 1, "body": "A note", "quote": "", "rects": [],
                           "color": "lime", "annotate": True}, restored_notes)
            self.assertIn({key: value for key, value in pen_note.items() if key != "id"}, restored_notes)
            self.assertIn({key: value for key, value in highlight_note.items() if key != "id"}, restored_notes)
            self.assertEqual(reader.import_folio(destination), imported)
            self.assertEqual(len(reader.metadata(new_doc["id"], collection["scope"])["notes"]), 3)

            invalid = root / "Invalid.folio"
            invalid.write_bytes(data[:-1] + bytes([data[-1] ^ 1]))
            with self.assertRaisesRegex(ValueError, "integrity check"):
                reader.import_folio(invalid)
            self.assertEqual(len(list((root / "Imported Folio").iterdir())), 1)

            first = "pdf:" + content_id
            second = "group:" + "a" * 64
            catalog["collections"][second] = {**catalog["collections"][first], "kind": "folder", "title": "Second"}
            manifest["desktopSession"] = {"active": 2, "tabs": [
                {"collection": first, "notes": False}, {"collection": first, "notes": True},
                {"collection": second, "notes": False},
            ]}
            metadata = json.dumps(manifest).encode()
            handoff = root / "Desktop.folio"
            handoff.write_bytes(len(metadata).to_bytes(4, "big") + metadata + payload)
            imported_session = reader.import_folio(handoff)
            tabs = imported_session["librarySession"]["tabs"]
            self.assertEqual(imported_session["librarySession"]["active"], 2)
            self.assertEqual([tab["notes"] for tab in tabs], [False, True, False])
            self.assertEqual(tabs[0]["path"], tabs[1]["path"])
            self.assertNotEqual(tabs[0]["path"], tabs[2]["path"])
            for tab in [tabs[0], tabs[2]]:
                collection = reader.collection(tab["path"], tab["kind"], tab["scope"])
                self.assertEqual(len(collection["docs"]), 1)
                metadata = reader.metadata(collection["docs"][0]["id"], collection["scope"])
                self.assertEqual(metadata["bookmarks"], {1: "Review"})

            del manifest["desktopSession"]
            manifest["openCollections"] = True
            metadata = json.dumps(manifest).encode()
            handoff.write_bytes(len(metadata).to_bytes(4, "big") + metadata + payload)
            course_session = reader.import_folio(handoff)["librarySession"]
            self.assertEqual(course_session["active"], 0)
            self.assertEqual([tab["kind"] for tab in course_session["tabs"]], ["file", "folder"])
            self.assertEqual([tab["notes"] for tab in course_session["tabs"]], [False, False])



    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.folder = self.root / "Study folder"
        self.folder.mkdir()
        self.pdf = self.folder / "10. Review.pdf"
        sample_pdf(self.pdf)
        sample_pdf(self.folder / "2. Intro.pdf")
        paths = patch.multiple(study, STATE=self.root / "state", CACHE=self.root / "cache")
        paths.start()
        self.addCleanup(paths.stop)

    def test_deck_order_survives_reopen_and_folder_changes(self):
        service = study.Study()
        original = service.collection(self.folder, "folder")
        intro, review = original["docs"]
        service.bookmark(intro["id"], 1, "Intro bookmark", "Intro detail")
        service.bookmark(review["id"], 1, "Review bookmark", "Review detail")
        intro_note = {"id": "intro-note", "page": 1, "body": "Intro note"}
        review_note = {"id": "review-note", "page": 1, "body": "Review note"}
        service.note(intro["id"], intro_note)
        service.note(review["id"], review_note)
        service.position(original["path"], review["id"], 1, original["scope"])
        service.reorder_decks(original["path"], [review["filename"], intro["filename"]])
        sample_pdf(self.folder / "1. New.pdf")
        reopened = study.Study()
        pending = reopened.collection(self.folder, "folder")
        self.assertEqual(pending["pendingFiles"], ["1. New.pdf"])
        self.assertEqual([doc["title"] for doc in pending["docs"]], ["10. Review", "2. Intro"])
        reopened.resolve_folder_additions(original["path"], pending["pendingFiles"], "end")
        result = reopened.collection(self.folder, "folder")
        self.assertEqual([doc["title"] for doc in result["docs"]], ["10. Review", "2. Intro", "1. New"])
        self.assertEqual(result["resume"], review["id"])
        self.assertEqual(result["docs"][0]["reached"], 1)
        self.assertEqual([doc["bookmarks"][1] for doc in result["docs"][:2]],
                         ["Review bookmark", "Intro bookmark"])
        self.assertEqual([doc["bookmarkDescriptions"][1] for doc in result["docs"][:2]],
                         ["Review detail", "Intro detail"])
        self.assertEqual(reopened.collection_notes([doc["id"] for doc in result["docs"][:2]]),
                         {review["id"]: [review_note], intro["id"]: [intro_note]})
        (self.folder / intro["filename"]).unlink()
        remaining = reopened.collection(self.folder, "folder")
        self.assertEqual([doc["title"] for doc in remaining["docs"]], ["10. Review", "1. New"])

    def test_new_folder_files_support_placement_and_persistent_skip(self):
        service = study.Study()
        path = service.collection(self.folder, "folder")["path"]
        for filename, placement, before, expected in [
            ("4. Start.pdf", "start", None, ["4. Start", "2. Intro", "10. Review"]),
            ("8. Custom.pdf", "custom", "2. Intro.pdf", ["4. Start", "8. Custom", "2. Intro", "10. Review"]),
            ("3. Sorted.pdf", "filename", None, ["2. Intro", "3. Sorted", "4. Start", "8. Custom", "10. Review"]),
            ("6. Skipped.pdf", "skip", None, ["2. Intro", "3. Sorted", "4. Start", "8. Custom", "10. Review"]),
        ]:
            with self.subTest(placement=placement):
                sample_pdf(self.folder / filename)
                self.assertEqual(service.folder_additions(path), [filename])
                self.assertEqual(service.resolve_folder_additions(path, [filename], placement, before), 1)
                self.assertEqual(service.resolve_folder_additions(path, [filename], placement, before), 0)
                service = study.Study()
                folder = service.collection(self.folder, "folder")
                self.assertEqual(folder["pendingFiles"], [])
                self.assertEqual([doc["title"] for doc in folder["docs"]], expected)
                if placement != "skip":
                    added = next(doc for doc in folder["docs"] if doc["filename"] == filename)
                    self.assertEqual(added["reached"], 0)
                    self.assertTrue(added["rereading"])

    def test_removed_deck_can_be_restored_with_study_data(self):
        service = study.Study()
        folder = service.collection(self.folder, "folder")
        intro, review = folder["docs"]
        path = folder["path"]
        service.reorder_decks(path, [review["filename"], intro["filename"]])
        note = {"id": "review-note", "page": 1, "body": "Remember this"}
        service.note(review["id"], note)
        service.bookmark(review["id"], 1, "Review")
        service.progress(review["id"], 1, 3000, True, path)
        service.set_deck_included(path, review["filename"], False)

        service = study.Study()
        reopened = service.collection(self.folder, "folder")
        self.assertEqual([doc["id"] for doc in reopened["docs"]], [intro["id"]])
        self.assertEqual(reopened["removedFiles"], [review["filename"]])
        self.assertEqual(service.folder_additions(path), [])
        self.assertTrue(self.pdf.is_file())
        with self.assertRaisesRegex(ValueError, "Keep at least one deck"):
            service.set_deck_included(path, intro["filename"], False)

        service.set_deck_included(path, review["filename"], True)
        restored = service.collection(self.folder, "folder")
        self.assertEqual([doc["id"] for doc in restored["docs"]], [review["id"], intro["id"]])
        self.assertEqual(restored["removedFiles"], [])
        self.assertEqual(restored["docs"][0]["bookmarks"], {1: "Review"})
        self.assertEqual(service.collection_notes([review["id"]])[review["id"]], [note])
        self.assertEqual(service.reading_status(path, [(review["id"], 1)])[review["id"]]["pages"],
                         {1: [3000, True]})

    def test_demo_decks_are_available_without_mixing_with_the_study_library(self):
        service = study.Study()
        personal = service.collection(self.folder, "folder")
        demo = service.demo_collection()
        self.assertEqual(len(demo["docs"]), 3)
        self.assertNotEqual(demo["scope"], personal["scope"])
        self.assertEqual([item["path"] for item in service.recent()], [personal["path"]])
        for doc in demo["docs"]:
            self.assertTrue(Path(doc["path"]).read_bytes().startswith(b"%PDF-"))
        self.assertEqual(study.Study().demo_collection()["docs"], demo["docs"])

    def test_alias_is_path_specific_and_keeps_progress(self):
        other = self.root / "Other" / self.folder.name
        other.mkdir(parents=True)
        sample_pdf(other / self.pdf.name)
        service = study.Study()
        original = service.collection(self.folder, "folder")
        self.assertEqual(original["docs"][0]["title"], "2. Intro")
        scope = original["scope"]
        doc = original["docs"][0]["id"]
        service.position(scope, doc, 1, scope)
        service.progress(doc, 1, 8500, True, scope)
        service.bookmark(doc, 1, "Revisit")
        service.rename_collection(scope, "DBMS Unit 4")
        reopened = study.Study()
        self.assertEqual(reopened.recent()[0]["title"], "DBMS Unit 4")
        renamed = reopened.collection(self.folder, "folder")
        self.assertEqual(renamed["title"], "DBMS Unit 4")
        self.assertEqual(renamed["resume"], doc)
        self.assertEqual(renamed["docs"][0]["bookmarks"][1], "Revisit")
        self.assertEqual(reopened.reading_status(scope, [(doc, 1)])[doc]["pages"][1], [8500, True])
        self.assertEqual(reopened.collection(other, "folder")["title"], "Study folder")
        reopened.reset_progress(scope)
        self.assertEqual(reopened.collection(self.folder, "folder")["title"], "DBMS Unit 4")
        self.assertEqual(reopened.rename_collection(scope, ""), "Study folder")
        self.assertEqual(reopened.collection(self.folder, "folder")["title"], "Study folder")
        self.assertTrue(self.pdf.is_file())

    def test_progress_only_reset_keeps_position_time_bookmark_and_other_collections(self):
        service = study.Study()
        folder = service.collection(self.folder, "folder")
        standalone = service.collection(self.pdf, "file")
        scope, other = folder["scope"], standalone["scope"]
        doc = standalone["docs"][0]["id"]
        service.position(scope, doc, 2)
        service.progress(doc, 2, 8500, True, scope)
        service.progress(doc, 1, 1100, True, other)
        service.bookmark(doc, 2, "Revisit")
        service.reset_progress(scope, True)

        status = service.reading_status(scope, [(doc, 2)])
        self.assertEqual(status[doc], {"reached": 0, "position": 2, "rereading": False, "pages": {2: [8500, False]}})
        self.assertEqual(status["clock"]["focused"], 8500)
        reopened = study.Study().collection(self.folder, "folder")
        self.assertEqual(reopened["resume"], doc)
        self.assertEqual(reopened["docs"][1]["bookmarks"][2], "Revisit")
        self.assertEqual(service.reading_status(other, [(doc, 2)])[doc]["pages"], {1: [1100, True]})

    def test_reset_one_deck_preserves_other_progress_and_annotations(self):
        service = study.Study()
        folder = service.collection(self.folder, "folder")
        scope = folder["scope"]
        intro, review = [doc["id"] for doc in folder["docs"]]
        standalone = service.collection(self.folder / "2. Intro.pdf", "file")["scope"]
        service.position(scope, intro, 2)
        service.position(scope, review, 3)
        service.progress(intro, 2, 8500, True, scope)
        service.progress(review, 3, 5000, True, scope)
        service.progress(intro, 2, 1000, True, standalone)
        service.bookmark(intro, 1, "Revisit")
        note = {"id": "intro-note", "page": 1, "body": "Key idea"}
        service.note(intro, note)

        service.reset_deck_progress(scope, intro)
        reopened = study.Study()
        status = reopened.reading_status(scope, [(intro, 2), (review, 3)])
        self.assertEqual(status[intro], {"reached": 0, "position": 1, "rereading": True, "pages": {2: [8500, False]}})
        self.assertEqual(status[review]["pages"], {3: [5000, True]})
        self.assertEqual(status[review]["position"], 3)
        self.assertEqual(status["clock"]["focused"], 13500)
        self.assertEqual(reopened.reading_status(standalone, [(intro, 2)])[intro]["pages"], {2: [1000, True]})
        result = reopened.collection(self.folder, "folder")
        self.assertEqual(result["resume"], review)
        self.assertTrue(result["docs"][0]["rereading"])
        self.assertEqual(result["docs"][0]["bookmarks"], {1: "Revisit"})
        self.assertEqual(reopened.collection_notes([intro])[intro], [note])
        reopened.position(scope, intro, 2)
        self.assertTrue(reopened.reading_status(scope, [(intro, 2)])[intro]["rereading"])

    def test_bookmark_spread_creates_independent_bookmarks_and_keeps_existing_partner(self):
        service = study.Study()
        doc = service.collection(self.pdf, "file")["docs"][0]["id"]
        saved = service.bookmark(doc, 2, "", "Compare both", 1)
        self.assertEqual(saved, {"addedPartner": True, "partner": (1, "Page 1", "Compare both")})
        updated = service.bookmark(doc, 2, "Second page", "", 1)
        self.assertEqual(updated, {"addedPartner": False, "partner": (1, "Page 1", "Compare both")})
        service.bookmark(doc, 2, None)
        entry = service.collection(self.pdf, "file")["docs"][0]
        self.assertEqual(entry["bookmarks"], {1: "Page 1"})
        self.assertEqual(entry["bookmarkDescriptions"], {1: "Compare both"})
        with self.assertRaisesRegex(ValueError, "other page"):
            service.bookmark(doc, 2, "Invalid spread", "", 3)

    def check_render(self, portable):
        service = study.Study(portable=portable)
        opened = service.collection(self.pdf, "file")
        doc = opened["docs"][0]["id"]
        meta = service.metadata(doc, opened["scope"])
        self.assertEqual(meta["total"], 1)
        self.assertEqual(list(meta["sizes"][0]), [100, 200])
        image = service.page(doc, 1, 1100)
        self.assertTrue(base64.b64decode(image["image"].split(",", 1)[1]).startswith(b"\x89PNG"))
        self.assertLess(image["width"], image["height"])
        self.assertIn("Folio", [word[0] for word in image["words"]])
        self.assertTrue(all(0 <= value <= 1 for word in image["words"] for value in word[1:5]))
        self.assertEqual(service.find_text(doc, " FOLIO   reads "), {"pages": [[1, 1]], "limited": False})

    def test_find_counts_occurrences_and_never_matches_across_pages(self):
        service = study.Study()
        doc = service.collection(self.pdf, "file")["docs"][0]["id"]
        service.extract_text = lambda _: ["A ﬂow\nchart. Flow chart.", "A FLOW CHART.", "flow", "chart"]
        self.assertEqual(service.find_text(doc, " FLOW chart "), {"pages": [[1, 2], [2, 1]], "limited": False})
        self.assertEqual(service.find_text(doc, "flow chart", 2), {"pages": [[1, 2]], "limited": True})
        self.assertEqual(service.find_text(doc, "  "), {"pages": [], "limited": False})

    def test_clock_reopens_merges_window_times_and_resets_only_timers(self):
        service = study.Study()
        opened = service.collection(self.folder, "folder")
        scope = opened["scope"]
        doc = opened["docs"][0]["id"]
        epoch = opened["clock"]["epoch"]
        service.progress(doc, 1, 4500, True, scope, epoch)
        service.bookmark(doc, 1, "Review")
        service.write_clock(scope, 17000, 19000, epoch)
        service.write_clock(scope, 1000, 9000, epoch)
        service.write_clock(scope, 5000, 12000, epoch)
        service.write_clock(scope, 5000, 12000, epoch)

        reopened = study.Study()
        snapshot = reopened.collection(self.folder, "folder")["clock"]
        self.assertEqual(snapshot, {"elapsed": 13000, "focused": 4500, "epoch": epoch})
        reset = reopened.reset_clock(scope)
        self.assertEqual(reset, {"elapsed": 0, "focused": 0, "epoch": epoch + 1})
        service.write_clock(scope, 19000, 20000, epoch)
        service.progress(doc, 1, 1000, None, scope, epoch)
        status = reopened.reading_status(scope, [(doc, 1)])
        self.assertEqual(status["clock"], reset)
        self.assertEqual(status[doc]["pages"][1], [0, True])
        self.assertEqual(reopened.collection(self.folder, "folder")["docs"][0]["bookmarks"][1], "Review")
        service.write_clock(scope, 22000, 24000, reset["epoch"])
        service.progress(doc, 1, 1000, None, scope, reset["epoch"])
        self.assertEqual(reopened.reading_status(scope, [(doc, 1)])["clock"],
                         {"elapsed": 2000, "focused": 1000, "epoch": epoch + 1})

    def test_bookmark_migration_optional_fields_and_removal(self):
        study.STATE.mkdir()
        doc = study.identifier(self.pdf.resolve())
        with closing(sqlite3.connect(study.STATE / "study.sqlite")) as db, db:
            db.execute("CREATE TABLE bookmarks (doc TEXT, page INTEGER, title TEXT, PRIMARY KEY (doc, page))")
            db.execute("INSERT INTO bookmarks VALUES (?, 1, 'Old bookmark')", (doc,))
        service = study.Study()
        entry = service.collection(self.pdf, "file")["docs"][0]
        self.assertEqual(entry["bookmarks"], {1: "Old bookmark"})
        self.assertEqual(entry["bookmarkDescriptions"], {})
        service.bookmark(doc, 1, "", "Formula to revisit")
        reopened = study.Study()
        entry = reopened.collection(self.pdf, "file")["docs"][0]
        self.assertEqual(entry["bookmarks"], {1: "Page 1"})
        self.assertEqual(entry["bookmarkDescriptions"], {1: "Formula to revisit"})
        reopened.bookmark(doc, 1, None)
        entry = service.collection(self.pdf, "file")["docs"][0]
        self.assertEqual(entry["bookmarks"], {})
        self.assertEqual(entry["bookmarkDescriptions"], {})

    @unittest.skipUnless(all(shutil.which(tool) for tool in ("pdfinfo", "pdftotext", "pdftocairo")),
                         "Poppler unavailable")
    def test_poppler_renders_text_and_rotation(self):
        self.check_render(portable=False)

    @unittest.skipUnless(importlib.util.find_spec("pypdfium2"), "PDFium unavailable")
    def test_portable_pdfium_renders_text_and_rotation(self):
        self.check_render(portable=True)
