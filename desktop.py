#!/usr/bin/python3
"""GTK desktop shell and asynchronous bridge for the reader."""
from concurrent.futures import ThreadPoolExecutor
import json
import math
import os
from pathlib import Path
import sys
from urllib.parse import urlsplit

from chromium import APP_ID, ASSETS, UI, WINDOW_TITLE
from study import Study, SUPPORTED

# Use WebKit's software drawing path, including on hybrid NVIDIA laptops.
os.environ.setdefault("WEBKIT_DISABLE_DMABUF_RENDERER", "1")

import gi
from gi.repository import GLib

# Wayland groups the window by the ID of Folio's .desktop launcher.
GLib.set_prgname(APP_ID)

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gdk, Gio, Gtk, WebKit2


READER_URI = "folio://reader/"


def serve_asset(request, *_):
    uri = urlsplit(request.get_uri())
    asset = ASSETS.get(uri.path.removeprefix("/")) if uri.netloc == "reader" else None
    if asset:
        name, content_type = asset
        try:
            data = (UI / name).read_bytes()
            request.finish(Gio.MemoryInputStream.new_from_bytes(GLib.Bytes.new(data)), len(data), content_type)
            return
        except OSError:
            pass
    request.finish_error(GLib.Error.new_literal(Gio.io_error_quark(), "Folio asset unavailable",
                                                Gio.IOErrorEnum.NOT_FOUND))


class Reader(Gtk.Application):
    def __init__(self):
        super().__init__(application_id=APP_ID, flags=Gio.ApplicationFlags.HANDLES_OPEN)
        self.study = Study()
        self.pool = ThreadPoolExecutor(max_workers=4)

    def do_activate(self):
        existing = self.get_active_window()
        if existing:
            existing.present()
        else:
            self.open_window()

    def do_open(self, files, count, hint):
        for item in files:
            source = item.get_path()
            if source:
                self.open_window({"path": source, "kind": "folder" if Path(source).is_dir() else "file"})

    def open_window(self, initial=None):
        window = ReaderWindow(self, initial)
        window.show_all()
        window.present()


class ReaderWindow(Gtk.ApplicationWindow):
    def __init__(self, app, initial):
        super().__init__(application=app, title=WINDOW_TITLE, decorated=False)
        self.app = app
        self.initial = initial
        self.closing = False
        self.ready = False
        self.startup_timeout = 0
        self.startup_phase = ""
        self.set_default_size(1360, 900)
        self.set_size_request(740, 530)
        self.set_icon_from_file(str(UI / "icon.svg"))
        self.manager = WebKit2.UserContentManager()
        self.manager.register_script_message_handler("folio")
        self.manager.connect("script-message-received::folio", self.on_message)
        context = WebKit2.WebContext.new_ephemeral()
        context.get_security_manager().register_uri_scheme_as_secure("folio")
        context.register_uri_scheme("folio", serve_asset)
        self.view = WebKit2.WebView(web_context=context, user_content_manager=self.manager)
        self.pinch_scale = 1.0
        self.window_press = None
        self.view.add_events(Gdk.EventMask.TOUCHPAD_GESTURE_MASK | Gdk.EventMask.BUTTON_PRESS_MASK)
        self.view.connect("event", self.on_touchpad_event)
        self.view.connect("button-press-event", self.on_window_press)
        settings = self.view.get_settings()
        settings.set_enable_html5_local_storage(False)
        settings.set_enable_write_console_messages_to_stdout(bool(os.environ.get("FOLIO_DEBUG")))
        settings.set_enable_webgl(False)
        settings.set_hardware_acceleration_policy(WebKit2.HardwareAccelerationPolicy.NEVER)
        self.view.connect("decide-policy", self.on_policy)
        self.view.connect("load-changed", self.on_load_changed)
        self.view.connect("load-failed", self.on_load_failed)
        self.view.connect("web-process-terminated", self.on_web_process_terminated)
        self.view.connect("context-menu", lambda *_: True)
        overlay = Gtk.Overlay()
        overlay.add(self.view)
        self.startup = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=12)
        self.startup.set_halign(Gtk.Align.CENTER)
        self.startup.set_valign(Gtk.Align.CENTER)
        self.startup.get_style_context().add_class("background")
        self.spinner = Gtk.Spinner()
        self.status = Gtk.Label()
        self.status.set_line_wrap(True)
        self.status.set_max_width_chars(58)
        self.status.set_justify(Gtk.Justification.CENTER)
        self.retry = Gtk.Button(label="Retry")
        self.retry.set_halign(Gtk.Align.CENTER)
        self.retry.set_no_show_all(True)
        self.retry.connect("clicked", lambda _: self.load_reader())
        close_startup = Gtk.Button(label="Close")
        close_startup.connect("clicked", lambda _: self.close())
        actions = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=8, halign=Gtk.Align.CENTER)
        actions.add(close_startup)
        actions.add(self.retry)
        self.startup.add(self.spinner)
        self.startup.add(self.status)
        self.startup.add(actions)
        overlay.add_overlay(self.startup)
        self.add(overlay)
        self.connect("notify::is-active", self.on_focus)
        self.connect("window-state-event", self.on_window_state)
        self.connect("delete-event", self.on_close)
        self.connect("destroy", lambda _: self.cancel_startup_timeout())
        self.load_reader()

    def load_reader(self):
        self.cancel_startup_timeout()
        self.ready = False
        self.startup_phase = "The reader page did not load."
        self.status.set_text("Opening Folio…")
        self.retry.hide()
        self.spinner.show()
        self.spinner.start()
        self.startup.show()
        self.startup_timeout = GLib.timeout_add_seconds(12, self.on_startup_timeout)
        self.view.load_uri(READER_URI)

    def cancel_startup_timeout(self):
        if self.startup_timeout:
            GLib.source_remove(self.startup_timeout)
            self.startup_timeout = 0

    def on_startup_timeout(self):
        self.startup_timeout = 0
        self.show_startup_error(self.startup_phase)
        return False

    def show_startup_error(self, detail):
        self.cancel_startup_timeout()
        self.ready = False
        self.spinner.stop()
        self.spinner.hide()
        self.status.set_text("Folio couldn’t open the reader.\n" + detail)
        self.retry.show()
        self.startup.show()
        print("Folio: " + detail, file=sys.stderr, flush=True)

    def on_load_changed(self, view, event):
        if event == WebKit2.LoadEvent.FINISHED and not self.ready:
            self.startup_phase = "The reader page loaded, but its controls did not start."

    def on_load_failed(self, view, event, uri, error):
        if not error.matches(WebKit2.network_error_quark(), WebKit2.NetworkError.CANCELLED):
            self.show_startup_error(error.message)
        return True

    def on_web_process_terminated(self, view, reason):
        self.show_startup_error("The WebKit process stopped (" + reason.value_nick + ").")

    def on_policy(self, view, decision, kind):
        if kind not in (WebKit2.PolicyDecisionType.NAVIGATION_ACTION,
                        WebKit2.PolicyDecisionType.NEW_WINDOW_ACTION):
            return False
        uri = decision.get_navigation_action().get_request().get_uri()
        if uri == READER_URI and kind == WebKit2.PolicyDecisionType.NAVIGATION_ACTION:
            return False
        decision.ignore()
        return True

    def call_js(self, name, *args):
        code = f"window.folioBridge.{name}({','.join(json.dumps(arg) for arg in args)})"
        self.view.evaluate_javascript(code, -1, None, None, None, None)

    def on_touchpad_event(self, view, event):
        if event.type != Gdk.EventType.TOUCHPAD_PINCH:
            return False
        pinch = event.touchpad_pinch
        if pinch.n_fingers != 2:
            return False
        if pinch.phase == Gdk.TouchpadGesturePhase.UPDATE:
            scale = pinch.scale
            if self.ready and math.isfinite(scale) and scale > 0:
                self.call_js("pinchZoom", scale / self.pinch_scale, pinch.x, pinch.y)
                self.pinch_scale = scale
        else:
            self.pinch_scale = 1.0
        return True

    def is_fullscreen(self):
        window = self.get_window()
        return window and bool(window.get_state() & Gdk.WindowState.FULLSCREEN)

    def on_window_press(self, view, event):
        self.window_press = None
        if event.button != Gdk.BUTTON_PRIMARY or self.is_fullscreen() or self.is_maximized():
            return False
        self.window_press = (event.device, event.button, int(event.x_root), int(event.y_root), event.time)
        width, height = view.get_allocated_width(), view.get_allocated_height()
        column = "WEST" if event.x < 4 else "EAST" if event.x >= width - 4 else ""
        row = "NORTH" if event.y < 4 else "SOUTH" if event.y >= height - 4 else ""
        if row or column:
            self.get_window().begin_resize_drag_for_device(
                getattr(Gdk.WindowEdge, row + "_" + column if row and column else row or column),
                *self.window_press)
            self.window_press = None
            return True
        return False

    def window_action(self, action):
        if action == "minimize":
            self.iconify()
        elif action == "maximize" and not self.is_fullscreen():
            if self.is_maximized():
                self.unmaximize()
            else:
                self.maximize()
        elif action == "move" and self.window_press:
            self.get_window().begin_move_drag_for_device(*self.window_press)
            self.window_press = None
        elif action == "close":
            self.close()

    def on_focus(self, *_):
        if self.ready:
            self.call_js("focus", self.is_active())

    def on_window_state(self, widget, event):
        if self.ready and event.new_window_state & Gdk.WindowState.ICONIFIED:
            self.call_js("focus", False)
        return False

    def on_close(self, *_):
        if not self.ready or self.closing:
            return False
        self.closing = True
        self.call_js("flush")
        GLib.timeout_add(2000, self.finish_close)
        return True

    def finish_close(self):
        if self.closing:
            self.closing = False
            self.destroy()
        return False

    def choose(self, kind):
        folder = kind == "folder"
        dialog = Gtk.FileChooserNative.new("Open study folder" if folder else "Open a document", self,
                                           Gtk.FileChooserAction.SELECT_FOLDER if folder else Gtk.FileChooserAction.OPEN,
                                           "Open", "Cancel")
        if not folder:
            supported = Gtk.FileFilter()
            supported.set_name("PDF and PowerPoint")
            for suffix in SUPPORTED:
                supported.add_pattern("*" + suffix)
                supported.add_pattern("*" + suffix.upper())
            dialog.add_filter(supported)
        result = dialog.get_filename() if dialog.run() == Gtk.ResponseType.ACCEPT else None
        dialog.destroy()
        return result

    def export(self, title, content):
        dialog = Gtk.FileChooserNative.new("Export study notes", self, Gtk.FileChooserAction.SAVE,
                                           "Export", "Cancel")
        dialog.set_current_name(title.replace("/", "-") + " — Study notes.md")
        dialog.set_do_overwrite_confirmation(True)
        try:
            if dialog.run() == Gtk.ResponseType.ACCEPT:
                Path(dialog.get_filename()).write_text(content, encoding="utf-8")
                return True
            return False
        finally:
            dialog.destroy()

    def on_message(self, manager, message):
        data = json.loads(message.get_js_value().to_string())
        method, args, token = data["method"], data["args"], data["token"]
        if method == "boot":
            try:
                self.call_js("resolve", token, {"settings": self.app.study.settings(),
                             "recent": self.app.study.recent(), "initial": self.initial,
                             "focused": self.is_active()})
            except (OSError, ValueError) as error:
                self.call_js("reject", token, str(error))
        elif method == "booted":
            self.cancel_startup_timeout()
            self.ready = True
            self.spinner.stop()
            self.startup.hide()
            self.call_js("resolve", token, self.is_active())
        elif method == "startupError":
            self.show_startup_error(args[0])
            self.call_js("resolve", token, None)
        elif method == "enableWindowControls":
            self.call_js("resolve", token, True)
        elif method == "windowAction":
            self.call_js("resolve", token, True)
            self.window_action(*args)
        elif method == "choose":
            self.call_js("resolve", token, self.choose(*args))
        elif method == "newWindow":
            self.app.open_window(*args)
            self.call_js("resolve", token, True)
        elif method == "export":
            try:
                self.call_js("resolve", token, self.export(*args))
            except OSError as error:
                self.call_js("reject", token, str(error))
        elif method == "closeReady":
            self.finish_close()
        elif method in {"collection", "recent", "metadata", "page", "position", "progress", "bookmark",
                        "reading_status", "reset_progress", "rename_collection", "write_clock", "reset_clock",
                        "note", "delete_note", "setting"}:
            worker = self.app.pool.submit(getattr(self.app.study, method), *args)
            worker.add_done_callback(lambda result: GLib.idle_add(self.respond, token, result))

    def respond(self, token, future):
        if self.get_visible():
            try:
                self.call_js("resolve", token, future.result())
            except Exception as error:
                self.call_js("reject", token, str(error))
        return False


if __name__ == "__main__":
    sys.exit(Reader().run(sys.argv))
