"""Run Folio in a standalone Chromium window backed by its local study database."""
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
from urllib.parse import urlsplit
from urllib.request import url2pathname

from study import Study
from drop_import import import_drop
from spotify import spotify
from x11_window import find_window, handle_window

UI = Path(__file__).resolve().parent / "ui"
APP_ID = "io.folioreader.Folio"
WINDOW_TITLE = "Folio — Study reader"
ASSETS = {
    "": ("index.html", "text/html; charset=utf-8"),
    "app.js": ("app.js", "text/javascript; charset=utf-8"),
    "themes.js": ("themes.js", "text/javascript; charset=utf-8"),
    "style.css": ("style.css", "text/css; charset=utf-8"),
    "icon.svg": ("icon.svg", "image/svg+xml"),
}
STUDY_METHODS = {"collection", "recent", "rename_collection", "metadata", "page", "find_text", "position", "bookmark", "reset_progress", "reading_status",
                 "write_clock", "reset_clock",
                 "progress", "note", "delete_note", "setting"}


def picker(*args):
    result = subprocess.run(["zenity", "--file-selection", *args],
                            capture_output=True, text=True, timeout=3600)
    if result.returncode == 0:
        return result.stdout.rstrip("\n")
    if result.returncode == 1:
        return None
    raise ValueError(result.stderr.strip() or "Folio couldn’t open the file dialog.")


def ozone_platform(environment):
    override = environment.get("FOLIO_OZONE_PLATFORM")
    if override:
        if override not in {"x11", "wayland"}:
            raise ValueError("FOLIO_OZONE_PLATFORM must be x11 or wayland.")
        return override
    session = environment.get("XDG_SESSION_TYPE")
    if session == "wayland" or (not session and environment.get("WAYLAND_DISPLAY")):
        return "wayland"
    if environment.get("DISPLAY"):
        return "x11"
    return None


def use_webkit(environment):
    engine = environment.get("FOLIO_ENGINE")
    if engine == "webkit":
        return True
    if engine == "chromium" or environment.get("FOLIO_BROWSER") or environment.get("FOLIO_OZONE_PLATFORM"):
        return False
    return ozone_platform(environment) == "wayland"


class LocalReader(ThreadingHTTPServer):
    def __init__(self, browser=None, profile=None, study=None):
        self.study = study if study is not None else Study()
        self.browser = browser
        self.profile = profile
        self.platform = ozone_platform(os.environ) if browser else None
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
        # Wayland sessions commonly also advertise DISPLAY via XWayland.
        # Match the file manager's native protocol for desktop drops.
        platform = [f"--ozone-platform={self.platform}"] if self.platform else []
        return subprocess.Popen([
            self.browser, f"--user-data-dir={self.profile}", f"--app={url}",
            f"--class={APP_ID}", *platform, "--window-size=1360,900",
            "--no-first-run", "--no-default-browser-check",
            "--disable-background-mode", "--disable-background-networking",
        ])

    def dispatch(self, window, method, args):
        if method == "spotify":
            return spotify(*args)
        if method == "dropped_uri":
            return dropped_uri(*args)
        if method in STUDY_METHODS:
            return getattr(self.study, method)(*args)
        if method == "boot":
            return {"settings": self.study.settings(), "recent": self.study.recent(),
                    "initial": self.windows[window], "focused": False}
        if method == "booted":
            self.ready.set()
            return True
        if method == "enableWindowControls":
            if self.platform != "x11":
                return False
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
            return picker("--title=Open a document", "--file-filter=Study documents | *.[pP][dD][fF] *.[pP][pP][tT] *.[pP][pP][tT][xX]")
        if method == "newWindow":
            process = self.open_window(args[0])
            threading.Thread(target=process.wait, daemon=True).start()
            return True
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
        if not route or route[1] not in {"rpc", "drop"}:
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        dropping = route[1] == "drop"
        media_type = "application/octet-stream" if dropping else "application/json"
        if (self.headers.get("Origin") != self.server.origin
                or self.headers.get_content_type() != media_type):
            self.send_error(HTTPStatus.FORBIDDEN)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if dropping:
                self.connection.settimeout(45)
                value = import_drop(self.rfile, length)
            else:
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


def initial_selection(source):
    if source is None:
        return None
    path = Path(source).expanduser().resolve(strict=True)
    return {"path": str(path), "kind": "folder" if path.is_dir() else "file"}


def dropped_uri(uri):
    url = urlsplit(uri)
    if (url.scheme != "file" or url.netloc.lower() not in {"", "localhost"}
            or url.query or url.fragment or not url.path.startswith("/") or url.path.startswith("//")):
        raise ValueError("Drop a local study folder or document.")
    path = Path(url2pathname(url.path))
    if not path.is_absolute() or (os.name == "nt" and path.drive.startswith("\\")):
        raise ValueError("Drop a local study folder or document.")
    return initial_selection(path)


def main():
    if sys.argv[1:] in (["-h"], ["--help"]):
        print("Usage: Folio [path to a PDF, PowerPoint, or study folder]")
        return 0
    executable = None if use_webkit(os.environ) else find_browser()
    if not executable:
        os.execv(sys.executable, [sys.executable, "-B", str(UI.parent / "desktop.py"), *sys.argv[1:]])
    if not shutil.which("zenity"):
        raise ValueError("Folio needs Zenity for the system file picker.")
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
