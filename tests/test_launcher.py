import os
import unittest
from unittest.mock import Mock, patch

from chromium import LocalReader, ozone_platform, use_webkit


class TestLauncher(unittest.TestCase):
    def test_wayland_session_wins_over_xwayland_display(self):
        environment = {"XDG_SESSION_TYPE": "wayland", "WAYLAND_DISPLAY": "wayland-0", "DISPLAY": ":0"}
        self.assertEqual(ozone_platform(environment), "wayland")
        self.assertEqual(ozone_platform({"XDG_SESSION_TYPE": "x11", "DISPLAY": ":0"}), "x11")
        self.assertEqual(ozone_platform({**environment, "FOLIO_OZONE_PLATFORM": "x11"}), "x11")

    def test_wayland_prefers_native_shell_with_explicit_engine_overrides(self):
        wayland = {"XDG_SESSION_TYPE": "wayland", "WAYLAND_DISPLAY": "wayland-0", "DISPLAY": ":0"}
        self.assertTrue(use_webkit(wayland))
        self.assertFalse(use_webkit({**wayland, "FOLIO_ENGINE": "chromium"}))
        self.assertFalse(use_webkit({**wayland, "FOLIO_BROWSER": "brave-browser"}))
        self.assertFalse(use_webkit({**wayland, "FOLIO_OZONE_PLATFORM": "x11"}))
        self.assertFalse(use_webkit({"XDG_SESSION_TYPE": "x11", "DISPLAY": ":0"}))
        self.assertTrue(use_webkit({"FOLIO_ENGINE": "webkit", "FOLIO_BROWSER": "brave-browser"}))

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
