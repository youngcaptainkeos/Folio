#!/usr/bin/python3
"""GTK desktop shell and asynchronous bridge for the reader."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import sys

# Use WebKit's software drawing path, including on hybrid NVIDIA laptops.
os.environ.setdefault("WEBKIT_DISABLE_DMABUF_RENDERER", "1")

import gi
gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gdk, Gio, GLib, Gtk, WebKit2

from folio_launch import is_launch_url, wait_for_backup
from folio_paths import open_creator_profile
from nearby import Nearby, METHODS as NEARBY_METHODS
from study import Study, SUPPORTED
from spotify import spotify
from updater import Updater, UPDATE_METHODS

HERE = Path(__file__).resolve().parent
UI = (HERE / "ui/index.html").as_uri()
APP_ID = "io.folioreader.Folio"


class Reader(Gtk.Application):
    def __init__(self):
        super().__init__(application_id=APP_ID, flags=Gio.ApplicationFlags.HANDLES_OPEN)
        self.study = Study()
        self.nearby = Nearby(self.study)
        self.updater = Updater()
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
            elif is_launch_url(item.get_uri()):
                downloads = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOWNLOAD)
                pending = self.pool.submit(wait_for_backup, item.get_uri(), downloads or Path.home() / "Downloads")
                self.hold()
                pending.add_done_callback(lambda result: GLib.idle_add(self.open_browser_backup, result))

    def open_browser_backup(self, pending):
        try:
            self.open_window(pending.result())
        except ValueError as error:
            self.open_window({"message": str(error)})
        finally:
            self.release()
        return False

    def open_window(self, initial=None):
        window = ReaderWindow(self, initial)
        window.show_all()
        window.present()


class ReaderWindow(Gtk.ApplicationWindow):
    def __init__(self, app, initial):
        super().__init__(application=app, title="Folio — Study reader")
        self.app = app
        self.initial = initial
        self.closing = False
        self.ready = False
        self.startup_timeout = 0
        self.startup_phase = ""
        self.set_default_size(1360, 900)
        self.set_size_request(740, 530)
        self.set_icon_from_file(str(HERE / "ui/icon.svg"))
        self.manager = WebKit2.UserContentManager()
        self.manager.register_script_message_handler("folio")
        self.manager.connect("script-message-received::folio", self.on_message)
        context = WebKit2.WebContext.new_ephemeral()
        self.view = WebKit2.WebView(web_context=context, user_content_manager=self.manager)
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
        self.startup.add(self.spinner)
        self.startup.add(self.status)
        self.startup.add(self.retry)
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
        self.view.load_uri(UI)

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
        if uri == UI and kind == WebKit2.PolicyDecisionType.NAVIGATION_ACTION:
            return False
        decision.ignore()
        return True

    def call_js(self, name, *args):
        code = f"window.folioBridge.{name}({','.join(json.dumps(arg) for arg in args)})"
        self.view.evaluate_javascript(code, -1, None, None, None, None)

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
            supported.set_name("Folio backups" if kind == "folio" else "PDF, PowerPoint, and Folio backups")
            for suffix in ({".folio"} if kind == "folio" else SUPPORTED | {".folio"}):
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
                             "focused": self.is_active(), "nativeClipboard": True})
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
        elif method == "choose":
            self.call_js("resolve", token, self.choose(*args))
        elif method == "newWindow":
            self.app.open_window(*args)
            self.call_js("resolve", token, True)
        elif method == "exportWeb":
            dialog = Gtk.FileChooserNative.new("Export for Folio Web", self, Gtk.FileChooserAction.SAVE,
                                               "Export", "Cancel")
            dialog.set_current_name(args[0].replace("/", "-") + ".folio")
            dialog.set_do_overwrite_confirmation(True)
            target = dialog.get_filename() if dialog.run() == Gtk.ResponseType.ACCEPT else None
            dialog.destroy()
            if target:
                worker = self.app.pool.submit(self.app.study.export_web, target, *args)
                worker.add_done_callback(lambda result: GLib.idle_add(self.respond, token, result))
            else:
                self.call_js("resolve", token, False)
        elif method == "export":
            try:
                self.call_js("resolve", token, self.export(*args))
            except OSError as error:
                self.call_js("reject", token, str(error))
        elif method == "closeReady":
            self.finish_close()
        elif method == "copy_text":
            clipboard = Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD)
            clipboard.set_text(args[0], -1)
            clipboard.store()
            self.call_js("resolve", token, True)
        elif method == "openCreatorProfile":
            worker = self.app.pool.submit(open_creator_profile)
            worker.add_done_callback(lambda result: GLib.idle_add(self.respond, token, result))
        elif method == "spotify":
            worker = self.app.pool.submit(spotify, *args)
            worker.add_done_callback(lambda result: GLib.idle_add(self.respond, token, result))
        elif method in NEARBY_METHODS:
            worker = self.app.pool.submit(getattr(self.app.nearby, method), *args)
            worker.add_done_callback(lambda result: GLib.idle_add(self.respond, token, result))
        elif method in UPDATE_METHODS:
            worker = self.app.pool.submit(getattr(self.app.updater, method), *args)
            worker.add_done_callback(lambda result: GLib.idle_add(self.respond, token, result))
        elif method in {"collection", "recent", "metadata", "page", "find_text", "position", "progress", "bookmark",
                        "reading_status", "reset_progress", "rename_collection", "reorder_decks", "write_clock", "reset_clock",
                        "reset_deck_progress", "folder_additions", "resolve_folder_additions", "demo_collection", "set_deck_included", "import_folio",
                        "collection_notes", "note", "delete_note", "setting"}:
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
