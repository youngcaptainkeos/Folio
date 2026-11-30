"""Control the running Spotify desktop app through the local operating system."""
import asyncio
import base64
from datetime import datetime, timezone
from io import BytesIO
import json
import math
import os
import re
import subprocess
import sys
from urllib.parse import urlsplit


COMMANDS = {"status", "toggle", "previous", "next", "volume", "seek"}
MPRIS_NAME = "org.mpris.MediaPlayer2.spotify"
MPRIS_PLAYER = "org.mpris.MediaPlayer2.Player"
MPRIS_PATH = "/org/mpris/MediaPlayer2"


def controls(title="", artist="", playing=False, toggle=True, previous=True, next_track=True, artwork=None):
    return {"connected": True, "title": title or "", "artist": artist or "", "playing": playing,
            "canToggle": toggle, "canPrevious": previous, "canNext": next_track, "artwork": artwork}

def track_timing(position, duration):
    if isinstance(duration, (int, float)) and math.isfinite(duration) and duration > 0:
        return {"duration": duration, "position": min(duration, max(0, position))
                if isinstance(position, (int, float)) and math.isfinite(position) else None}
    return {}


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


def linux_spotify(action, level=None):
    try:
        from gi.repository import Gio, GLib
    except ImportError:
        # The portable Linux edition runs in a virtual environment. Use the
        # distro Python to reach the same GI bindings as the system launcher.
        args = [action] if level is None else [action, str(level)]
        env = os.environ.copy()
        if getattr(sys, "frozen", False):
            # Use the system Python and GI with the system dynamic libraries.
            original_path = env.pop("LD_LIBRARY_PATH_ORIG", None)
            env.pop("LD_LIBRARY_PATH", None)
            if original_path:
                env["LD_LIBRARY_PATH"] = original_path
        result = subprocess.run(["/usr/bin/python3", "-B", __file__, *args],
                                capture_output=True, text=True, encoding="utf-8", timeout=5, env=env)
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
    volume_message = ""
    if action == "volume":
        try:
            bus.call_sync(name, MPRIS_PATH, "org.freedesktop.DBus.Properties", "Set",
                          GLib.Variant("(ssv)", (MPRIS_PLAYER, "Volume", GLib.Variant("d", level / 100))),
                          None, Gio.DBusCallFlags.NO_AUTO_START, 1500, None)
        except GLib.Error:
            volume_message = "Spotify couldn’t change the volume."
    elif action not in {"status", "seek"}:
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
    state = controls(track.get("xesam:title"), ", ".join(track.get("xesam:artist", [])), playing,
                    enabled and props.get("CanPause" if playing else "CanPlay", False),
                    enabled and props.get("CanGoPrevious", False), enabled and props.get("CanGoNext", False),
                    spotify_art_url(track.get("mpris:artUrl")))
    if "Volume" in props:
        state["volume"] = min(100, max(0, round(props["Volume"] * 100)))
    duration = track.get("mpris:length") or 0
    position = props.get("Position")
    track_id = track.get("mpris:trackid")
    can_seek = enabled and bool(props.get("CanSeek") and track_id and duration > 0)
    if action == "seek":
        if can_seek:
            target = min(round(level * 1_000_000), duration)
            try:
                bus.call_sync(name, MPRIS_PATH, MPRIS_PLAYER, "SetPosition",
                              GLib.Variant("(ox)", (track_id, target)), None,
                              Gio.DBusCallFlags.NO_AUTO_START, 1500, None)
                position = target
            except GLib.Error:
                state["seekMessage"] = "Spotify couldn’t move to that time."
        else:
            state["seekMessage"] = "Seeking is unavailable for this track."
    if can_seek:
        state["canSeek"] = True
    if duration > 0 and position is None:
        try:
            position, = bus.call_sync(name, MPRIS_PATH, "org.freedesktop.DBus.Properties", "Get",
                                       GLib.Variant("(ss)", (MPRIS_PLAYER, "Position")), None,
                                       Gio.DBusCallFlags.NO_AUTO_START, 1500, None).unpack()
        except GLib.Error:
            pass
    state.update(track_timing(position / 1_000_000 if position is not None else None, duration / 1_000_000))
    if volume_message:
        state["volumeMessage"] = volume_message
    return state


MAC_SCRIPT = """
function run(argv) {
    const spotify = Application("com.spotify.client");
    if (!spotify.running()) return JSON.stringify({connected:false});
    let volumeMessage = "", seekMessage = "", volume = null;
    switch (argv[0]) {
        case "toggle": spotify.playpause(); break;
        case "previous": spotify.previousTrack(); break;
        case "next": spotify.nextTrack(); break;
        case "seek":
            try {
                const duration = spotify.currentTrack.duration() / 1000;
                spotify.playerPosition = Math.min(Number(argv[1]), duration);
            } catch (_) { seekMessage = "Spotify couldn’t move to that time."; }
            break;
        case "volume":
            try { spotify.soundVolume = Number(argv[1]); }
            catch (_) { volumeMessage = "Spotify couldn’t change the volume."; }
            break;
    }
    try { volume = spotify.soundVolume(); } catch (_) {}
    const state = spotify.playerState();
    let title = "", artist = "", position = null, duration = null;
    try {
        title = spotify.currentTrack.name();
        artist = spotify.currentTrack.artist();
    } catch (error) {
        if (state === "playing") throw error;
    }
    let artwork = "";
    try { artwork = spotify.currentTrack.artworkUrl(); } catch (_) {}
    try { position = spotify.playerPosition(); duration = spotify.currentTrack.duration() / 1000; } catch (_) {}
    return JSON.stringify({connected:true, title, artist, artwork, volume, volumeMessage, seekMessage, position, duration,
                           canSeek:Number.isFinite(position) && duration > 0, playing:state === "playing",
                           canToggle:true, canPrevious:true, canNext:true});
}
"""


def mac_spotify(action, level=None):
    args = [action] if level is None else [action, str(level)]
    result = subprocess.run(["/usr/bin/osascript", "-l", "JavaScript", "-e", MAC_SCRIPT, *args],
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
                    image.thumbnail((320, 320))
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


def windows_volume(level):
    from comtypes import CoInitialize, CoUninitialize
    from pycaw.pycaw import AudioUtilities

    CoInitialize()
    try:
        volumes = []
        for session in AudioUtilities.GetAllSessions():
            try:
                process = session.Process
                if process and process.name().casefold() == "spotify.exe":
                    volumes.append(session.SimpleAudioVolume)
            except (OSError, RuntimeError):
                continue
        if not volumes:
            return None
        if level is not None:
            for volume in volumes:
                volume.SetMasterVolume(level / 100, None)
        return round(volumes[0].GetMasterVolume() * 100)
    finally:
        CoUninitialize()


async def windows_spotify(action, level=None):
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
    if action not in {"status", "volume", "seek"}:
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
    state = controls(media.title if media else "", media.artist if media else "", playing,
                     can_toggle, buttons.is_previous_enabled, buttons.is_next_enabled, artwork)
    try:
        timeline = session.get_timeline_properties()
        start = timeline.start_time.total_seconds()
        position = timeline.position.total_seconds() - start
        duration = timeline.end_time.total_seconds() - start
        if playing:
            updated = timeline.last_updated_time
            age = (datetime.now(timezone.utc) - updated.replace(tzinfo=updated.tzinfo or timezone.utc)).total_seconds()
            if 0 < age < duration - position:
                position += age
        state.update(track_timing(position, duration))
        if duration > 0 and buttons.is_playback_position_enabled:
            state["canSeek"] = True
            if action == "seek":
                target = min(level, duration)
                if await session.try_change_playback_position_async(round((start + target) * 10_000_000)):
                    state["position"] = target
                else:
                    state["seekMessage"] = "Spotify couldn’t move to that time."
    except (AttributeError, OSError, RuntimeError, TypeError, ValueError):
        if action == "seek" and state.get("canSeek"):
            state["seekMessage"] = "Spotify couldn’t move to that time."
    if action == "seek" and not state.get("canSeek"):
        state["seekMessage"] = "Seeking is unavailable for this track."
    try:
        state["volume"] = await asyncio.to_thread(windows_volume, level)
    except Exception:
        state["volume"] = None
    if action == "volume" and state["volume"] is None:
        state["volumeMessage"] = "Spotify volume isn’t available for this audio session."
    return state


def spotify(action="status", level=None):
    if action not in COMMANDS:
        raise ValueError("Unknown Spotify action.")
    if action == "volume" and (type(level) is not int or not 0 <= level <= 100):
        raise ValueError("Spotify volume must be an integer from 0 to 100.")
    if action == "seek" and (type(level) not in (int, float) or not 0 <= level <= 86400):
        raise ValueError("Spotify seek time must be a number of seconds from 0 to 86400.")
    if action not in {"volume", "seek"}:
        level = None
    try:
        if sys.platform.startswith("linux"):
            return linux_spotify(action, level)
        if sys.platform == "darwin":
            return mac_spotify(action, level)
        if sys.platform == "win32":
            return asyncio.run(asyncio.wait_for(windows_spotify(action, level), timeout=5))
        return {"connected": False, "message": "Spotify controls are unavailable on this system."}
    except RuntimeError as error:
        return {"connected": False, "message": str(error)}
    except Exception:
        return {"connected": False, "message": "Couldn’t reach Spotify. Open the Spotify desktop app and try again."}


if __name__ == "__main__":
    # Used only by the portable Linux edition to reach the system GI bindings.
    from gi.repository import Gio
    action = sys.argv[1]
    value = (float if action == "seek" else int)(sys.argv[2]) if len(sys.argv) > 2 else None
    print(json.dumps(spotify(action, value)))
