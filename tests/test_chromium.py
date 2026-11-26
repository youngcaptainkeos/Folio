import os
from unittest import TestCase
from unittest.mock import patch

from chromium import LocalReader, ozone_platform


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
