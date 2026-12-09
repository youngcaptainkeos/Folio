"""Run Folio in a standalone Chromium window backed by its local study database."""
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
from urllib.parse import urlsplit

from folio_launch import file_launch_path, is_launch_url, wait_for_backup
from folio_paths import open_creator_profile
from nearby import Nearby, METHODS as NEARBY_METHODS
from study import Study
from spotify import spotify
from updater import Updater, UPDATE_METHODS
from x11_window import find_window, handle_window

UI = Path(__file__).resolve().parent / "ui"
APP_ID = "io.folioreader.Folio"
WINDOW_TITLE = "Folio — Study reader"
ASSETS = {
    "": ("index.html", "text/html; charset=utf-8"),
    "app.js": ("app.js", "text/javascript; charset=utf-8"),
    "themes.js": ("themes.js", "text/javascript; charset=utf-8"),
    "style.css": ("style.css", "text/css; charset=utf-8"),
    "OpenDyslexic-Regular.woff": ("OpenDyslexic-Regular.woff", "font/woff"),
    "icon.svg": ("icon.svg", "image/svg+xml"),
    "upi-qr.png": ("upi-qr.png", "image/png"),
}
STUDY_METHODS = {"collection", "recent", "rename_collection", "reorder_decks", "metadata", "page", "find_text", "position", "bookmark", "reset_progress", "reading_status",
                 "write_clock", "reset_clock", "reset_deck_progress", "folder_additions", "resolve_folder_additions",
                 "progress", "collection_notes", "note", "delete_note", "setting", "demo_collection", "set_deck_included", "import_folio"}


def picker(*args):
    result = subprocess.run(["zenity", "--file-selection", *args],
                            capture_output=True, text=True, timeout=3600)
    if result.returncode == 0:
        return result.stdout.rstrip("\n")
    if result.returncode == 1:
        return None
    raise ValueError(result.stderr.strip() or "Folio couldn’t open the file dialog.")


class LocalReader(ThreadingHTTPServer):
    def __init__(self, browser=None, profile=None, study=None):
        self.study = study if study is not None else Study()
        self.nearby = Nearby(self.study)
        self.updater = Updater()
        self.browser = browser
        self.profile = profile
        self.secret = secrets.token_urlsafe(32)
        self.windows = {}
        self.native_windows = {}
        self.lock = threading.Lock()
        self.ready = threading.Event()
        super().__init__(("127.0.0.1", 0), Handler)
        self.host = f"127.0.0.1:{self.server_port}"
        self.origin = f"http://{self.host}"

    def register_window(self, initial):
        window = secrets.token_urlsafe(16)
        with self.lock:
            self.windows[window] = initial
        return window, f"{self.origin}/{self.secret}/{window}/"

    def open_window(self, initial):
        _, url = self.register_window(initial)
        # Where X11 or XWayland is available, the dock can match our explicit
        # window class to StartupWMClass in Folio's desktop entry.
        platform = ["--ozone-platform=x11"] if os.environ.get("DISPLAY") else []
        return subprocess.Popen([
            self.browser, f"--user-data-dir={self.profile}", f"--app={url}",
            f"--class={APP_ID}", *platform, "--window-size=1360,900",
            "--no-first-run", "--no-default-browser-check",
            "--disable-background-mode", "--disable-background-networking",
        ])

    def dispatch(self, window, method, args):
        if method == "openCreatorProfile":
            return open_creator_profile()
        if method == "spotify":
            return spotify(*args)
        if method in UPDATE_METHODS:
            return getattr(self.updater, method)(*args)
        if method in STUDY_METHODS:
            return getattr(self.study, method)(*args)
        if method in NEARBY_METHODS:
            return getattr(self.nearby, method)(*args)
        if method == "boot":
            return {"settings": self.study.settings(), "recent": self.study.recent(),
                    "initial": self.windows[window], "focused": False}
        if method == "booted":
            self.ready.set()
            return True
        if method == "enableWindowControls":
            native = find_window(f"{WINDOW_TITLE} [{window[:8]}]", APP_ID)
            if native:
                with self.lock:
                    self.native_windows[window] = native
            return bool(native)
        if method == "windowAction":
            with self.lock:
                native = self.native_windows.get(window)
            if not native:
                raise ValueError("Window controls are unavailable.")
            handle_window(native, args[0])
            return True
        if method == "startupError":
            print("Folio: " + str(args[0]), file=sys.stderr)
            return None
        if method == "choose":
            if args == ["folder"]:
                return picker("--title=Open study folder", "--directory")
            if args == ["folio"]:
                return picker("--title=Import Folio backup", "--file-filter=Folio backups | *.[fF][oO][lL][iI][oO]")
            return picker("--title=Open a document", "--file-filter=Study documents | *.[pP][dD][fF] *.[pP][pP][tT] *.[pP][pP][tT][xX] *.[fF][oO][lL][iI][oO]")
        if method == "newWindow":
            process = self.open_window(args[0])
            threading.Thread(target=process.wait, daemon=True).start()
            return True
        if method == "exportWeb":
            title = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "-", args[0]).strip(" .") or "Folio"
            target = picker("--title=Export for Folio Web", "--save", "--confirm-overwrite", f"--filename={title}.folio")
            if target:
                self.study.export_web(target, *args)
            return bool(target)
        if method == "export":
            title, content = args
            name = title.replace("/", "-") + " — Study notes.md"
            target = picker("--title=Export study notes", "--save", "--confirm-overwrite", f"--filename={name}")
            if target:
                Path(target).write_text(content, encoding="utf-8")
            return bool(target)
        raise ValueError("Unknown Folio action.")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # The URLs contain the private session token.
        pass

    def route(self):
        path = urlsplit(self.path).path.split("/")
        if (self.headers.get("Host") != self.server.host or len(path) != 4
                or not secrets.compare_digest(path[1].encode(), self.server.secret.encode())):
            return None
        with self.server.lock:
            return (path[2], path[3]) if path[2] in self.server.windows else None

    def send_content(self, data, media_type, code=HTTPStatus.OK):
        self.send_response(code)
        self.send_header("Content-Type", media_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        route = self.route()
        if not route or route[1] not in ASSETS:
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        name, media_type = ASSETS[route[1]]
        data = (UI / name).read_bytes()
        if name == "index.html":
            title = f"{WINDOW_TITLE} [{route[0][:8]}]"
            data = data.replace(f"<title>{WINDOW_TITLE}</title>".encode(), f"<title>{title}</title>".encode(), 1)
        self.send_content(data, media_type)

    def do_POST(self):
        route = self.route()
        if not route or route[1] != "rpc":
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        if (self.headers.get("Origin") != self.server.origin
                or self.headers.get_content_type() != "application/json"):
            self.send_error(HTTPStatus.FORBIDDEN)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 8 * 1024 * 1024:
                raise ValueError("Invalid request size.")
            data = json.loads(self.rfile.read(length))
            value = self.server.dispatch(route[0], data["method"], data["args"])
            response = {"value": value}
        except (OSError, ValueError, KeyError, TypeError, TimeoutError) as error:
            response = {"error": str(error)}
        except Exception as error:
            print(f"Folio backend: {type(error).__name__}: {error}", file=sys.stderr)
            response = {"error": "Folio couldn’t complete this action."}
        self.send_content(json.dumps(response, ensure_ascii=False).encode(), "application/json; charset=utf-8")


def find_browser():
    override = os.environ.get("FOLIO_BROWSER")
    if override:
        executable = shutil.which(override)
        if not executable:
            raise ValueError("The browser selected in FOLIO_BROWSER could not be found.")
        return executable
    for name in ("google-chrome", "google-chrome-stable", "brave-browser", "chromium", "chromium-browser"):
        executable = shutil.which(name)
        if executable:
            return executable
    return None


def downloads_folder():
    if command := shutil.which("xdg-user-dir"):
        result = subprocess.run([command, "DOWNLOAD"], capture_output=True, text=True, check=False)
        path = result.stdout.strip()
        if result.returncode == 0 and path and Path(path).is_absolute():
            return path
    return Path.home() / "Downloads"


def initial_selection(source):
    if source is None:
        return None
    if is_launch_url(source):
        return wait_for_backup(source, downloads_folder())
    path = Path(file_launch_path(source)).expanduser().resolve(strict=True)
    return {"path": str(path), "kind": "folder" if path.is_dir() else "file"}


def main():
    if os.environ.get("FOLIO_ENGINE") == "webkit":
        os.execv(sys.executable, [sys.executable, "-B", str(UI.parent / "desktop.py"), *sys.argv[1:]])
    executable = find_browser()
    if not executable:
        os.execv(sys.executable, [sys.executable, "-B", str(UI.parent / "desktop.py"), *sys.argv[1:]])
    if not shutil.which("zenity"):
        raise ValueError("Folio needs Zenity for the system file picker.")
    if sys.argv[1:] in (["-h"], ["--help"]):
        print("Usage: Folio [path to a PDF, PowerPoint, or study folder]")
        return 0
    with tempfile.TemporaryDirectory(prefix="folio-chromium-") as profile, LocalReader(executable, profile) as app:
        service = threading.Thread(target=app.serve_forever, daemon=True)
        service.start()
        try:
            processes = []
            for source in sys.argv[1:] or [None]:
                if processes and not app.ready.wait(15):
                    raise ValueError("The first Folio window did not open.")
                processes.append(app.open_window(initial_selection(source)))
            return next((status for status in (p.wait() for p in processes) if status), 0)
        finally:
            app.shutdown()
            service.join()


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError) as error:
        print("Folio: " + str(error), file=sys.stderr)
        if shutil.which("zenity"):
            subprocess.run(["zenity", "--error", "--title=Folio", "--text=" + str(error)], check=False)
        sys.exit(1)
