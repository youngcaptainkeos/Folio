import os
import unittest
from unittest.mock import Mock, patch

from chromium import LocalReader, main, ozone_platform


class TestLauncher(unittest.TestCase):
    def test_wayland_session_wins_over_xwayland_display(self):
        environment = {"XDG_SESSION_TYPE": "wayland", "WAYLAND_DISPLAY": "wayland-0", "DISPLAY": ":0"}
        self.assertEqual(ozone_platform(environment), "wayland")
        self.assertEqual(ozone_platform({"XDG_SESSION_TYPE": "x11", "DISPLAY": ":0"}), "x11")
        self.assertEqual(ozone_platform({**environment, "FOLIO_OZONE_PLATFORM": "x11"}), "x11")

    @patch("chromium.os.execv", side_effect=SystemExit(0))
    @patch("chromium.find_browser", return_value=None)
    def test_gtk_requires_an_explicit_override_or_a_missing_browser(self, find_browser, execv):
        wayland = {"XDG_SESSION_TYPE": "wayland", "WAYLAND_DISPLAY": "wayland-0", "DISPLAY": ":0"}
        with patch.dict(os.environ, wayland, clear=True), patch("chromium.sys.argv", ["Folio"]):
            with self.assertRaises(SystemExit):
                main()
            find_browser.assert_called_once_with()
            execv.assert_called_once()
            self.assertTrue(execv.call_args.args[1][2].endswith("desktop.py"))
            find_browser.reset_mock()
            with patch.dict(os.environ, {"FOLIO_ENGINE": "webkit"}), self.assertRaises(SystemExit):
                main()
            find_browser.assert_not_called()

    @patch("chromium.os.execv")
    @patch("chromium.shutil.which", return_value=None)
    @patch("chromium.find_browser", return_value="/usr/bin/chromium")
    def test_wayland_uses_available_browser(self, find_browser, which, execv):
        with patch.dict(os.environ, {"XDG_SESSION_TYPE": "wayland"}, clear=True), patch("chromium.sys.argv", ["Folio"]):
            with self.assertRaisesRegex(ValueError, "Zenity"):
                main()
        find_browser.assert_called_once_with()
        which.assert_called_once_with("zenity")
        execv.assert_not_called()

    @patch("chromium.ThreadingHTTPServer.__init__", autospec=True)
    def test_portable_desktop_server_ignores_linux_browser_environment(self, init_server):
        def initialize(server, address, handler):
            server.server_port = 12345

        init_server.side_effect = initialize
        # The macOS and Windows Qt launcher supplies a Study without a Chromium executable.
        with patch.dict(os.environ, {"FOLIO_OZONE_PLATFORM": "invalid"}, clear=True):
            server = LocalReader(study=Mock())
        self.assertIsNone(server.platform)
        self.assertEqual(server.origin, "http://127.0.0.1:12345")
