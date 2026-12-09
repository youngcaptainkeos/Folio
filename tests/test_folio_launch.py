from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from folio_launch import backup_selection, browser_backup, file_launch_path


class FolioLaunchTests(unittest.TestCase):
    def test_waits_for_the_named_and_complete_download(self):
        with TemporaryDirectory() as directory:
            token = "0123456789abcdef" * 2
            backup = browser_backup(f"folio-reader://open/{token}/8", directory)
            path = Path(directory) / f"Folio-{token}.folio"
            self.assertEqual(backup, (path, 8))
            self.assertIsNone(backup_selection(backup))
            path.write_bytes(b"partial")
            self.assertIsNone(backup_selection(backup))
            path.write_bytes(b"finished")
            self.assertEqual(backup_selection(backup), {"path": str(path), "kind": "file"})

    def test_launch_link_cannot_name_an_arbitrary_file(self):
        self.assertIsNone(browser_backup("folio-reader://open", "/tmp"))
        with self.assertRaises(ValueError):
            browser_backup("folio-reader://open/../private.folio/300", "/tmp")

    def test_linux_desktop_entries_can_pass_file_urls(self):
        self.assertEqual(file_launch_path("file:///tmp/Study%20deck.pdf"), str(Path("/tmp/Study deck.pdf")))
        with self.assertRaises(ValueError):
            file_launch_path("file://another-host/deck.pdf")
