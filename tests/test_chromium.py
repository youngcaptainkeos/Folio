import os
from unittest import TestCase
from unittest.mock import patch

from chromium import LocalReader, main, ozone_platform


class TestChromiumLauncher(TestCase):
    def test_wayland_session_uses_native_gestures_even_with_xwayland(self):
        with patch.dict(os.environ, {"WAYLAND_DISPLAY": "wayland-0", "DISPLAY": ":0"}, clear=True):
            platform = ozone_platform()
        reader = object.__new__(LocalReader)
        reader.browser = "chromium"
        reader.profile = "test-profile"
        reader.platform = platform
        with patch.object(reader, "register_window", return_value=("window", "http://localhost/")), \
                patch("chromium.subprocess.Popen") as launch:
            reader.open_window(None)
        self.assertIn("--ozone-platform=wayland", launch.call_args.args[0])

    def test_x11_session_and_explicit_override(self):
        with patch.dict(os.environ, {"DISPLAY": ":0"}, clear=True):
            self.assertEqual(ozone_platform(), "x11")
        with patch.dict(os.environ, {"WAYLAND_DISPLAY": "wayland-0", "FOLIO_OZONE_PLATFORM": "x11"}, clear=True):
            self.assertEqual(ozone_platform(), "x11")

    def test_wayland_defaults_to_chromium(self):
        with (
            patch.dict(os.environ, {"WAYLAND_DISPLAY": "wayland-0", "DISPLAY": ":0"}, clear=True),
            patch("chromium.sys.argv", ["Folio"]),
            patch("chromium.find_browser", return_value="/usr/bin/chromium"),
            patch("chromium.shutil.which", return_value="/usr/bin/zenity"),
            patch("chromium.os.execv") as replace,
            patch("chromium.LocalReader") as reader,
        ):
            reader.return_value.__enter__.return_value.open_window.return_value.wait.return_value = 0
            self.assertEqual(main(), 0)
        reader.assert_called_once()
        self.assertEqual(reader.call_args.args[0], "/usr/bin/chromium")
        replace.assert_not_called()

    def test_explicit_webkit_mode_skips_chromium(self):
        with (
            patch.dict(os.environ, {"FOLIO_ENGINE": "webkit"}, clear=True),
            patch("chromium.sys.argv", ["Folio"]),
            patch("chromium.find_browser") as browser,
            patch("chromium.os.execv", side_effect=SystemExit) as replace,
        ):
            with self.assertRaises(SystemExit):
                main()
        self.assertTrue(replace.call_args.args[1][2].endswith("desktop.py"))
        browser.assert_not_called()
