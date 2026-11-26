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
            ({"PlaybackStatus": "Playing", "CanControl": True, "CanPause": True, "Position": 15_000_000,
              "CanGoNext": True, "Metadata": {"xesam:title": "Study", "xesam:artist": ["A", "B"],
                                               "mpris:artUrl": "https://open.spotify.com/image/abc123",
                                               "mpris:length": 180_000_000}},),
        ]
        bus.call_sync.side_effect = [Mock(unpack=Mock(return_value=reply)) for reply in replies]
        gio = SimpleNamespace(bus_get_sync=Mock(return_value=bus), BusType=Mock(), DBusCallFlags=Mock())
        gi = SimpleNamespace(Gio=gio, GLib=Mock())
        with patch.dict(sys.modules, {"gi.repository": gi}):
            state = spotify.linux_spotify("next")
        self.assertEqual(bus.call_sync.call_args_list[1].args[:4],
                         (spotify.MPRIS_NAME, spotify.MPRIS_PATH, spotify.MPRIS_PLAYER, "Next"))
        self.assertEqual(state, {**spotify.controls("Study", "A, B", True, True, False, True,
                                                   "https://i.scdn.co/image/abc123"),
                                 "position": 15, "duration": 180})

    def test_artwork_accepts_only_spotify_image_urls(self):
        self.assertEqual(spotify.spotify_art_url("https://i.scdn.co/image/abc123"), "https://i.scdn.co/image/abc123")
        for value in ("file:///tmp/track.png", "https://i.scdn.co.invalid/image/abc", "https://i.scdn.co/other/abc"):
            self.assertIsNone(spotify.spotify_art_url(value))

    def test_linux_sets_only_spotify_volume(self):
        bus = Mock()
        replies = [([spotify.MPRIS_NAME],), (), ({"Volume": .32, "PlaybackStatus": "Playing"},)]
        bus.call_sync.side_effect = [Mock(unpack=Mock(return_value=reply)) for reply in replies]
        gio = SimpleNamespace(bus_get_sync=Mock(return_value=bus), BusType=Mock(), DBusCallFlags=Mock())
        glib = SimpleNamespace(Variant=lambda kind, value: (kind, value))
        with patch.dict(sys.modules, {"gi.repository": SimpleNamespace(Gio=gio, GLib=glib)}):
            state = spotify.linux_spotify("volume", 32)
        args = bus.call_sync.call_args_list[1].args
        self.assertEqual(args[:4], (spotify.MPRIS_NAME, spotify.MPRIS_PATH,
                                     "org.freedesktop.DBus.Properties", "Set"))
        self.assertEqual(args[4], ("(ssv)", (spotify.MPRIS_PLAYER, "Volume", ("d", .32))))
        self.assertEqual(state["volume"], 32)

    def test_linux_seeks_to_an_absolute_position_on_current_track(self):
        bus = Mock()
        track = "/com/spotify/track/example"
        props = {"CanControl": True, "CanSeek": True, "Position": 15_000_000,
                 "Metadata": {"mpris:trackid": track, "mpris:length": 180_000_000}}
        bus.call_sync.side_effect = [Mock(unpack=Mock(return_value=reply))
                                     for reply in [([spotify.MPRIS_NAME],), (props,), ()]]
        gio = SimpleNamespace(bus_get_sync=Mock(return_value=bus), BusType=Mock(), DBusCallFlags=Mock())
        glib = SimpleNamespace(Variant=lambda kind, value: (kind, value))
        with patch.dict(sys.modules, {"gi.repository": SimpleNamespace(Gio=gio, GLib=glib)}):
            state = spotify.linux_spotify("seek", 62.5)
        self.assertEqual(bus.call_sync.call_args.args[3:5], ("SetPosition", ("(ox)", (track, 62_500_000))))
        self.assertEqual(state["position"], 62.5)
        self.assertTrue(state["canSeek"])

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
        with self.assertRaises(ValueError):
            spotify.spotify("volume", 101)

    def test_windows_volume_only_changes_spotify_sessions(self):
        spotify_session = Mock(Process=Mock(name=Mock(return_value="Spotify.exe")))
        other_session = Mock(Process=Mock(name=Mock(return_value="chrome.exe")))
        spotify_session.Process.name = Mock(return_value="Spotify.exe")
        other_session.Process.name = Mock(return_value="chrome.exe")
        spotify_session.SimpleAudioVolume.GetMasterVolume.return_value = .23
        comtypes = SimpleNamespace(CoInitialize=Mock(), CoUninitialize=Mock())
        utilities = Mock(GetAllSessions=Mock(return_value=[spotify_session, other_session]))
        with patch.dict(sys.modules, {"comtypes": comtypes, "pycaw.pycaw": SimpleNamespace(AudioUtilities=utilities)}):
            self.assertEqual(spotify.windows_volume(23), 23)
        spotify_session.SimpleAudioVolume.SetMasterVolume.assert_called_once_with(.23, None)
        other_session.SimpleAudioVolume.SetMasterVolume.assert_not_called()
        comtypes.CoUninitialize.assert_called_once()


class TestWindowsSpotify(unittest.IsolatedAsyncioTestCase):
    @unittest.skipUnless(find_spec("PIL"), "Pillow unavailable")
    async def test_creates_small_thumbnail_from_windows_media_stream(self):
        from PIL import Image

        sample = BytesIO()
        Image.new("RGB", (400, 400), "green").save(sample, format="PNG")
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
            self.assertEqual(image.size, (320, 320))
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
        with patch.dict(sys.modules, {"winrt.windows.media.control": module}), \
                patch("spotify.asyncio.to_thread", new_callable=AsyncMock, return_value=23) as volume:
            state = await spotify.windows_spotify("next")
        volume.assert_awaited_once_with(spotify.windows_volume, None)
        selected.try_skip_next_async.assert_awaited_once()
        other.try_skip_next_async.assert_not_called()
        self.assertEqual(state, {**spotify.controls("Study", "A", True, True, False, True), "volume": 23})
        self.assertTrue(spotify.is_spotify_session(r"C:\Users\User\AppData\Roaming\Spotify\Spotify.exe"))
        self.assertFalse(spotify.is_spotify_session("NotSpotify.exe"))
