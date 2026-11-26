"""Control the running Spotify desktop app through the local operating system."""
import asyncio
import base64
from io import BytesIO
import json
import re
import subprocess
import sys
from urllib.parse import urlsplit


COMMANDS = {"status", "toggle", "previous", "next"}
MPRIS_NAME = "org.mpris.MediaPlayer2.spotify"
MPRIS_PLAYER = "org.mpris.MediaPlayer2.Player"
MPRIS_PATH = "/org/mpris/MediaPlayer2"


def controls(title="", artist="", playing=False, toggle=True, previous=True, next_track=True, artwork=None):
    return {"connected": True, "title": title or "", "artist": artist or "", "playing": playing,
            "canToggle": toggle, "canPrevious": previous, "canNext": next_track, "artwork": artwork}


def spotify_art_url(value):
    try:
        uri = urlsplit(value or "")
    except ValueError:
        return None
    if uri.scheme != "https" or not re.fullmatch(r"/image/[a-zA-Z0-9]+", uri.path):
        return None
    if uri.netloc not in {"i.scdn.co", "open.spotify.com"}:
        return None
    return "https://i.scdn.co" + uri.path


def linux_spotify(action):
    try:
        from gi.repository import Gio, GLib
    except ImportError:
        # The portable Linux edition runs in a virtual environment. Use the
        # distro Python to reach the same GI bindings as the system launcher.
        result = subprocess.run(["/usr/bin/python3", "-B", __file__, action],
                                capture_output=True, text=True, encoding="utf-8", timeout=5)
        if result.returncode:
            raise RuntimeError("Spotify controls require PyGObject on Linux.")
        return json.loads(result.stdout)

    bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
    names, = bus.call_sync("org.freedesktop.DBus", "/org/freedesktop/DBus",
                           "org.freedesktop.DBus", "ListNames", None, None,
                           Gio.DBusCallFlags.NONE, 1500, None).unpack()
    name = next((item for item in names if item == MPRIS_NAME or item.startswith(MPRIS_NAME + ".")), None)
    if name is None:
        return {"connected": False}
    if action != "status":
        method = {"toggle": "PlayPause", "previous": "Previous", "next": "Next"}[action]
        bus.call_sync(name, MPRIS_PATH, MPRIS_PLAYER, method, None, None,
                      Gio.DBusCallFlags.NO_AUTO_START, 1500, None)
    reply = bus.call_sync(name, MPRIS_PATH, "org.freedesktop.DBus.Properties", "GetAll",
                          GLib.Variant("(s)", (MPRIS_PLAYER,)), None,
                          Gio.DBusCallFlags.NO_AUTO_START, 1500, None)
    props, = reply.unpack()
    track = props.get("Metadata", {})
    playing = props.get("PlaybackStatus") == "Playing"
    enabled = props.get("CanControl", False)
    return controls(track.get("xesam:title"), ", ".join(track.get("xesam:artist", [])), playing,
                    enabled and props.get("CanPause" if playing else "CanPlay", False),
                    enabled and props.get("CanGoPrevious", False), enabled and props.get("CanGoNext", False),
                    spotify_art_url(track.get("mpris:artUrl")))


MAC_SCRIPT = """
function run(argv) {
    const spotify = Application("com.spotify.client");
    if (!spotify.running()) return JSON.stringify({connected:false});
    switch (argv[0]) {
        case "toggle": spotify.playpause(); break;
        case "previous": spotify.previousTrack(); break;
        case "next": spotify.nextTrack(); break;
    }
    const state = spotify.playerState();
    let title = "", artist = "";
    try {
        title = spotify.currentTrack.name();
        artist = spotify.currentTrack.artist();
    } catch (error) {
        if (state === "playing") throw error;
    }
    let artwork = "";
    try { artwork = spotify.currentTrack.artworkUrl(); } catch (_) {}
    return JSON.stringify({connected:true, title, artist, artwork, playing:state === "playing",
                           canToggle:true, canPrevious:true, canNext:true});
}
"""


def mac_spotify(action):
    result = subprocess.run(["/usr/bin/osascript", "-l", "JavaScript", "-e", MAC_SCRIPT, action],
                            capture_output=True, text=True, encoding="utf-8", timeout=12)
    if result.returncode:
        if "-1743" in result.stderr:
            raise RuntimeError("Allow Folio or its launcher to control Spotify in macOS Automation settings.")
        if any(code in result.stderr for code in ("-600", "-10814")) or "can't find application" in result.stderr.lower():
            return {"connected": False}
        raise RuntimeError("Folio couldn’t reach the Spotify desktop app.")
    state = json.loads(result.stdout)
    if state.get("connected"):
        state["artwork"] = spotify_art_url(state.get("artwork"))
    return state


def is_spotify_session(app_id):
    name = re.split(r"[/\\]", app_id.casefold())[-1]
    return bool(re.fullmatch(r"spotify(?:\.exe)?|spotifyab\.spotifymusic_[a-z0-9]+(?:![a-z0-9]+)?", name))


async def windows_artwork(thumbnail):
    if not thumbnail:
        return None
    try:
        from PIL import Image
        from winrt.windows.storage.streams import DataReader

        stream = await thumbnail.open_read_async()
        try:
            if not 0 < stream.size <= 2 * 1024 * 1024:
                return None
            reader = DataReader(stream)
            try:
                data = bytearray(await reader.load_async(stream.size))
                reader.read_bytes(data)
                with Image.open(BytesIO(data)) as image:
                    if max(image.size) > 4096:
                        return None
                    image.thumbnail((64, 64))
                    output = BytesIO()
                    image.convert("RGB").save(output, format="JPEG", quality=82)
                return "data:image/jpeg;base64," + base64.b64encode(output.getvalue()).decode("ascii")
            finally:
                reader.detach_stream()
                reader.close()
        finally:
            stream.close()
    except Exception:
        return None


async def windows_spotify(action):
    from winrt.windows.media.control import (
        GlobalSystemMediaTransportControlsSessionManager as SessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as PlaybackStatus,
    )

    manager = await SessionManager.request_async()
    session = next((item for item in manager.get_sessions() if is_spotify_session(item.source_app_user_model_id)), None)
    if session is None:
        return {"connected": False}
    playback = session.get_playback_info()
    buttons = playback.controls
    playing = playback.playback_status == PlaybackStatus.PLAYING
    can_toggle = buttons.is_play_pause_toggle_enabled
    if action != "status":
        toggle = session.try_toggle_play_pause_async if can_toggle else (
            session.try_pause_async if playing else session.try_play_async)
        methods = {"toggle": toggle,
                   "previous": session.try_skip_previous_async, "next": session.try_skip_next_async}
        if not await methods[action]():
            raise RuntimeError("Spotify couldn’t complete that playback action.")
        playback = session.get_playback_info()
        buttons = playback.controls
        playing = playback.playback_status == PlaybackStatus.PLAYING
    media = await session.try_get_media_properties_async()
    can_toggle = buttons.is_play_pause_toggle_enabled or (
        buttons.is_pause_enabled if playing else buttons.is_play_enabled)
    artwork = await windows_artwork(getattr(media, "thumbnail", None))
    return controls(media.title if media else "", media.artist if media else "", playing,
                    can_toggle, buttons.is_previous_enabled, buttons.is_next_enabled, artwork)


def spotify(action="status"):
    if action not in COMMANDS:
        raise ValueError("Unknown Spotify action.")
    try:
        if sys.platform.startswith("linux"):
            return linux_spotify(action)
        if sys.platform == "darwin":
            return mac_spotify(action)
        if sys.platform == "win32":
            return asyncio.run(asyncio.wait_for(windows_spotify(action), timeout=5))
        return {"connected": False, "message": "Spotify controls are unavailable on this system."}
    except RuntimeError as error:
        return {"connected": False, "message": str(error)}
    except Exception:
        return {"connected": False, "message": "Couldn’t reach Spotify. Open the Spotify desktop app and try again."}


if __name__ == "__main__":
    # Used only by the portable Linux edition to reach the system GI bindings.
    from gi.repository import Gio
    print(json.dumps(spotify(sys.argv[1])))
