import hashlib
import io
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from updater import Installation, MAC_HELPER, RELEASES, Updater, download_verified, release_details


def release(installation, content=b"new app"):
    version = "1.10.0"
    filename = installation.asset_name(version)
    return {
        "tag_name": "v" + version, "draft": False, "prerelease": False, "body": "## What’s new",
        "assets": [{
            "name": filename, "state": "uploaded",
            "browser_download_url": f"{RELEASES}/download/v{version}/{filename}",
            "digest": "sha256:" + hashlib.sha256(content).hexdigest(),
            "size": len(content),
        }],
    }


class TestUpdater(unittest.TestCase):
    def test_release_matches_install_type_and_cpu(self):
        installations = [
            (Installation("windows", "1.9.9"), "Folio_1.10.0_Windows_Setup.exe"),
            (Installation("macos", "1.9.9", arch="arm64"), "Folio_1.10.0_macOS_arm64.dmg"),
            (Installation("macos", "1.9.9", arch="x86_64"), "Folio_1.10.0_macOS_x86_64.dmg"),
            (Installation("appimage", "1.9.9"), "Folio_1.10.0_Linux_x86_64.AppImage"),
            (Installation("deb", "1.9.9"), "folio-reader_1.10.0_all.deb"),
        ]
        all_assets = [release(installation)["assets"][0] for installation, _ in installations]
        for installation, expected in installations:
            with self.subTest(installation=installation):
                result, asset = release_details({**release(installation), "assets": all_assets}, installation)
                self.assertTrue(result["available"])
                self.assertTrue(result["canInstall"])
                self.assertEqual(result["notes"], "## What’s new")
                self.assertEqual(asset[0], expected)

    def test_refuses_previews_downgrades_and_unverified_assets(self):
        installation = Installation("windows", "1.9.9")
        expected = release(installation)
        for field in ("draft", "prerelease"):
            with self.assertRaisesRegex(ValueError, "stable"):
                release_details({**expected, field: True}, installation)
        for installed in ("1.10.0", "1.11.0"):
            result, asset = release_details(expected, Installation("windows", installed))
            self.assertFalse(result["available"])
            self.assertIsNone(asset)
        actual = expected["assets"][0]
        for wrong in ({"digest": None}, {"state": "new"}, {"size": 0}, {"name": "wrong.exe"},
                      {"browser_download_url": "https://example.org/setup.exe"}):
            with self.subTest(wrong=wrong):
                result, asset = release_details({**expected, "assets": [{**actual, **wrong}]}, installation)
                self.assertTrue(result["available"])
                self.assertFalse(result["canInstall"])
                self.assertIsNone(asset)

    def test_manual_installation_can_check_without_downloading(self):
        updater = Updater(Installation("manual", reason="Use Git."))
        with patch("updater.github_get") as fetch:
            self.assertIsNone(updater.check_update(automatic=True))
            fetch.assert_not_called()
        result, asset = release_details(release(Installation("windows", "1.9.9")), updater.installation)
        self.assertFalse(result["knownVersion"])
        self.assertEqual(result["latest"], "1.10.0")
        self.assertIsNone(asset)

    def test_windows_and_mac_helpers_get_the_verified_package(self):
        for kind, helper in (("windows", "launch_windows"), ("macos", "stage_macos")):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as temporary:
                folder = Path(temporary)
                target = folder / "Folio"
                installation = Installation(kind, "1.9.9", target, "arm64")
                updater = Updater(installation)
                _, updater.asset = release_details(release(installation), installation)
                updater.offered_version = "1.10.0"
                with (patch("updater.study_directories", return_value=(folder, folder)),
                      patch("updater.github_get", side_effect=lambda *_: io.BytesIO(b"new app")),
                      patch("updater." + helper) as native):
                    self.assertEqual(updater.install_update("1.10.0"), {"relaunch": True})
                    arguments = native.call_args.args
                    self.assertEqual(arguments[0], target)
                    self.assertEqual(arguments[1].name, installation.asset_name("1.10.0"))
                    self.assertIsNone(updater.asset)

    @unittest.skipIf(sys.platform == "win32", "AppImage replacement is a Linux install path")
    def test_appimage_replacement_preserves_data_and_requires_verification(self):
        with tempfile.TemporaryDirectory() as temporary:
            folder = Path(temporary)
            image = folder / "Folio.AppImage"
            image.write_bytes(b"old app")
            settings = folder / "study.sqlite"
            settings.write_bytes(b"notes and settings")
            installation = Installation("appimage", "1.9.9", image)
            updater = Updater(installation)
            _, updater.asset = release_details(release(installation), installation)
            updater.offered_version = "1.10.0"
            with patch("updater.github_get", return_value=io.BytesIO(b"bad app")):
                with self.assertRaisesRegex(ValueError, "available update changed"):
                    updater.install_update("1.9.10")
                with self.assertRaisesRegex(ValueError, "failed verification"):
                    updater.install_update("1.10.0")
            self.assertEqual(image.read_bytes(), b"old app")
            with patch("updater.github_get", return_value=io.BytesIO(b"new app")):
                self.assertEqual(updater.install_update("1.10.0"), {"relaunch": False})
            self.assertEqual(image.read_bytes(), b"new app")
            self.assertEqual(settings.read_bytes(), b"notes and settings")
            self.assertTrue(image.stat().st_mode & 0o111)
            self.assertEqual(set(folder.iterdir()), {image, settings})

    def test_excess_download_size_is_rejected(self):
        installation = Installation("deb", "1.9.9")
        _, asset = release_details(release(installation), installation)
        with tempfile.TemporaryDirectory() as temporary, patch("updater.github_get", return_value=io.BytesIO(b"new app!")):
            with self.assertRaisesRegex(ValueError, "expected size"):
                download_verified(asset, Path(temporary))

    @unittest.skipIf(sys.platform == "win32", "The macOS helper runs under sh")
    def test_mac_helper_shell_syntax(self):
        subprocess.run(["/bin/sh", "-n"], input=MAC_HELPER, text=True, check=True)
