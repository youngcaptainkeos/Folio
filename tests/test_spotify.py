import base64
from importlib.util import find_spec
from io import BytesIO
import subprocess
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

import spotify


class TestSpotify(unittest.TestCase):
    def test_linux_targets_spotify_and_reads_mpris_properties(self):
        bus = Mock()
        replies = [
            (["org.mpris.MediaPlayer2.vlc", "org.mpris.MediaPlayer2.spotify"],),
            (),
            ({"PlaybackStatus": "Playing", "CanControl": True, "CanPause": True,
              "CanGoNext": True, "Metadata": {"xesam:title": "Study", "xesam:artist": ["A", "B"],
                                               "mpris:artUrl": "https://open.spotify.com/image/abc123"}},),
        ]
        bus.call_sync.side_effect = [Mock(unpack=Mock(return_value=reply)) for reply in replies]
        gio = SimpleNamespace(bus_get_sync=Mock(return_value=bus), BusType=Mock(), DBusCallFlags=Mock())
        gi = SimpleNamespace(Gio=gio, GLib=Mock())
        with patch.dict(sys.modules, {"gi.repository": gi}):
            state = spotify.linux_spotify("next")
        self.assertEqual(bus.call_sync.call_args_list[1].args[:4],
                         (spotify.MPRIS_NAME, spotify.MPRIS_PATH, spotify.MPRIS_PLAYER, "Next"))
        self.assertEqual(state, spotify.controls("Study", "A, B", True, True, False, True,
                                                 "https://i.scdn.co/image/abc123"))

    def test_artwork_accepts_only_spotify_image_urls(self):
        self.assertEqual(spotify.spotify_art_url("https://i.scdn.co/image/abc123"), "https://i.scdn.co/image/abc123")
        for value in ("file:///tmp/track.png", "https://i.scdn.co.invalid/image/abc", "https://i.scdn.co/other/abc"):
            self.assertIsNone(spotify.spotify_art_url(value))

    def test_mac_automation_denied_and_track_metadata(self):
        with patch("spotify.subprocess.run") as run:
            run.return_value = subprocess.CompletedProcess([], 1, "", "Not authorized (-1743)")
            with self.assertRaisesRegex(RuntimeError, "Automation settings"):
                spotify.mac_spotify("status")
            run.return_value = subprocess.CompletedProcess(
                [], 0, '{"connected":true,"title":"Study","artwork":"https://i.scdn.co/image/abc"}', "")
            state = spotify.mac_spotify("previous")
            self.assertEqual(state["title"], "Study")
            self.assertEqual(state["artwork"], "https://i.scdn.co/image/abc")
            self.assertEqual(run.call_args.args[0][-1], "previous")

    def test_unknown_playback_command_is_rejected(self):
        with self.assertRaises(ValueError):
            spotify.spotify("unrelated-command")


class TestWindowsSpotify(unittest.IsolatedAsyncioTestCase):
    @unittest.skipUnless(find_spec("PIL"), "Pillow unavailable")
    async def test_creates_small_thumbnail_from_windows_media_stream(self):
        from PIL import Image

        sample = BytesIO()
        Image.new("RGB", (96, 96), "green").save(sample, format="PNG")
        data = sample.getvalue()
        stream = Mock(size=len(data))
        thumbnail = Mock(open_read_async=AsyncMock(return_value=stream))
        reader = Mock(load_async=AsyncMock(return_value=len(data)))
        reader.read_bytes.side_effect = lambda target: target.__setitem__(slice(None), data)
        module = SimpleNamespace(DataReader=Mock(return_value=reader))
        with patch.dict(sys.modules, {"winrt.windows.storage.streams": module}):
            result = await spotify.windows_artwork(thumbnail)
        header, encoded = result.split(",", 1)
        self.assertEqual(header, "data:image/jpeg;base64")
        with Image.open(BytesIO(base64.b64decode(encoded))) as image:
            self.assertEqual(image.size, (64, 64))
        stream.close.assert_called_once()

    async def test_selects_desktop_spotify_session_and_skips_next(self):
        other = Mock(source_app_user_model_id="chrome.exe")
        selected = Mock(source_app_user_model_id="SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify")
        selected.try_skip_next_async = AsyncMock(return_value=True)
        selected.try_get_media_properties_async = AsyncMock(
            return_value=SimpleNamespace(title="Study", artist="A"))
        buttons = SimpleNamespace(is_play_pause_toggle_enabled=True, is_previous_enabled=False,
                                  is_next_enabled=True)
        selected.get_playback_info.return_value = SimpleNamespace(playback_status="playing", controls=buttons)
        manager = Mock(get_sessions=Mock(return_value=[other, selected]))
        module = SimpleNamespace(
            GlobalSystemMediaTransportControlsSessionManager=Mock(request_async=AsyncMock(return_value=manager)),
            GlobalSystemMediaTransportControlsSessionPlaybackStatus=SimpleNamespace(PLAYING="playing"),
        )
        with patch.dict(sys.modules, {"winrt.windows.media.control": module}):
            state = await spotify.windows_spotify("next")
        selected.try_skip_next_async.assert_awaited_once()
        other.try_skip_next_async.assert_not_called()
        self.assertEqual(state, spotify.controls("Study", "A", True, True, False, True))
        self.assertTrue(spotify.is_spotify_session(r"C:\Users\User\AppData\Roaming\Spotify\Spotify.exe"))
        self.assertFalse(spotify.is_spotify_session("NotSpotify.exe"))
