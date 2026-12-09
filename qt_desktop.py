"""Native frameless window shell for the shared Folio reader."""
from concurrent.futures import Future
import os
from pathlib import Path
import re
import sys
import threading

from PySide6.QtCore import QEvent, QObject, QStandardPaths, Qt, QTimer, QUrl, Signal, Slot
from PySide6.QtGui import QIcon
from PySide6.QtWidgets import QApplication, QFileDialog, QMainWindow, QMessageBox, QWidget
from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile, QWebEngineSettings
from PySide6.QtWebEngineWidgets import QWebEngineView

from chromium import APP_ID, UI, WINDOW_TITLE, LocalReader, initial_selection
from folio_launch import is_launch_url, wait_for_backup
from study import Study


class FolioApplication(QApplication):
    def event(self, event):
        if event.type() == QEvent.Type.FileOpen and (handler := getattr(self, "open_source", None)):
            handler(event.file() or event.url().toString())
            return True
        return super().event(event)


class ReaderPage(QWebEnginePage):
    def __init__(self, profile, url, parent):
        super().__init__(profile, parent)
        self.reader_url = url

    def acceptNavigationRequest(self, url, _, main_frame):
        return main_frame and url == self.reader_url


class ReaderWindow(QMainWindow):
    def __init__(self, profile, url):
        flags = Qt.WindowType.Window
        if sys.platform != "darwin":
            flags |= Qt.WindowType.FramelessWindowHint
        super().__init__(None, flags)
        self.setAttribute(Qt.WidgetAttribute.WA_DeleteOnClose)
        self.setWindowTitle(WINDOW_TITLE)
        self.setMinimumSize(620, 440)
        self.resize(1360, 900)
        self.setContentsMargins(4, 4, 4, 4)
        self.setStyleSheet("QMainWindow { background-color: #121314; }")
        self.closing = self.close_ready = self.started = False
        self.view = QWebEngineView(self)
        page = ReaderPage(profile, QUrl(url), self.view)
        page.settings().setAttribute(QWebEngineSettings.WebAttribute.FullScreenSupportEnabled, True)
        page.fullScreenRequested.connect(self.fullscreen_requested)
        self.view.setPage(page)
        self.view.loadFinished.connect(self.on_load)
        self.setCentralWidget(self.view)
        # A Python application-wide event filter can crash Qt WebEngine on macOS.
        self.scoped_gestures = sys.platform == "linux" and getattr(sys, "frozen", False)
        if self.scoped_gestures:
            self.view.installEventFilter(self)
        elif sys.platform != "darwin":
            QApplication.instance().installEventFilter(self)
        self.view.setUrl(QUrl(url))

    def eventFilter(self, receiver, event):
        if (event.type() == QEvent.Type.NativeGesture and
                event.gestureType() == Qt.NativeGestureType.ZoomNativeGesture and
                isinstance(receiver, QWidget) and
                (receiver is self.view or self.view.isAncestorOf(receiver))):
            point = self.view.mapFromGlobal(event.globalPosition().toPoint())
            factor = 1 + event.value()
            self.view.page().runJavaScript(
                f"window.folioBridge?.pinchZoom({factor!r}, {point.x()}, {point.y()})")
            return True
        return super().eventFilter(receiver, event)

    def on_load(self, ok):
        if ok and self.scoped_gestures:
            if proxy := self.view.focusProxy():
                proxy.installEventFilter(self)
        if not ok and not self.closing:
            QMessageBox.critical(self, "Folio", "Folio couldn’t open the local reader.")
            self.finish_close()

    def fullscreen_requested(self, request):
        if request.toggleOn():
            self.was_maximized = self.isMaximized()
            self.showFullScreen()
        elif getattr(self, "was_maximized", False):
            self.showMaximized()
        else:
            self.showNormal()
        request.accept()

    def changeEvent(self, event):
        super().changeEvent(event)
        if event.type() == QEvent.Type.WindowStateChange:
            inset = 0 if self.isFullScreen() or self.isMaximized() else 4
            self.setContentsMargins(inset, inset, inset, inset)

    def mousePressEvent(self, event):
        if event.button() == Qt.MouseButton.LeftButton and not self.isMaximized() and not self.isFullScreen():
            x, y = event.position().x(), event.position().y()
            edges = Qt.Edge(0)
            if x < 4:
                edges |= Qt.Edge.LeftEdge
            elif x >= self.width() - 4:
                edges |= Qt.Edge.RightEdge
            if y < 4:
                edges |= Qt.Edge.TopEdge
            elif y >= self.height() - 4:
                edges |= Qt.Edge.BottomEdge
            if edges and self.windowHandle().startSystemResize(edges):
                event.accept()
                return
        super().mousePressEvent(event)

    def action(self, action):
        if action == "minimize":
            self.showMinimized()
        elif action == "maximize":
            if self.isMaximized():
                self.showNormal()
            elif not self.isFullScreen():
                self.showMaximized()
        elif action == "move":
            if not self.isMaximized() and not self.isFullScreen():
                self.windowHandle().startSystemMove()
        elif action == "close":
            self.finish_close()

    def closeEvent(self, event):
        if self.close_ready or not self.started:
            event.accept()
        else:
            event.ignore()
            if not self.closing:
                self.closing = True
                self.view.page().runJavaScript("window.folioBridge?.flush()")
                QTimer.singleShot(1500, self, self.finish_close)

    def finish_close(self):
        if not self.close_ready:
            self.close_ready = True
            QTimer.singleShot(25, self, self.close)


class DesktopWindows(QObject):
    requested = Signal(object)

    def __init__(self, app):
        super().__init__(app)
        self.profile = QWebEngineProfile(self)
        self.windows = {}
        self.requested.connect(self.perform, Qt.ConnectionType.QueuedConnection)

    @Slot(object)
    def perform(self, request):
        function, args, reply = request
        try:
            reply.set_result(function(*args))
        except Exception as error:
            reply.set_exception(error)

    def invoke(self, function, *args):
        reply = Future()
        self.requested.emit((function, args, reply))
        return reply.result(timeout=3600)

    def open(self, key, url):
        window = ReaderWindow(self.profile, url)
        self.windows[key] = window
        window.destroyed.connect(lambda: self.windows.pop(key, None))
        window.show()

    def choose(self, key, kind):
        parent = self.windows[key]
        if kind == "folder":
            return QFileDialog.getExistingDirectory(parent, "Open study folder") or None
        title, filters = ("Import Folio backup", "Folio backups (*.folio)") if kind == "folio" else (
            "Open a document", "Study documents (*.pdf *.ppt *.pptx *.folio)")
        path, _ = QFileDialog.getOpenFileName(parent, title, "", filters)
        return path or None

    def export_path(self, key, title, web=False):
        name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "-", title).strip(" .") or "Folio"
        dialog, suffix, filters = ("Export for Folio Web", ".folio", "Folio transfer (*.folio)") if web else (
            "Export study notes", " — Study notes.md", "Markdown (*.md)")
        path, _ = QFileDialog.getSaveFileName(self.windows[key], dialog, name + suffix, filters)
        return path or None

    def mark_started(self, key):
        self.windows[key].started = True
        if marker := os.environ.get("FOLIO_STARTUP_MARKER"):
            try:
                Path(marker).touch()
            except OSError:
                pass

    def window_action(self, key, action):
        self.windows[key].action(action)

    def close_for_update(self):
        def close_windows():
            for window in list(self.windows.values()):
                window.close()

        QTimer.singleShot(100, close_windows)

    def copy_text(self, text):
        QApplication.clipboard().setText(text)


class QtReader(LocalReader):
    def __init__(self, desktop):
        super().__init__(study=Study(portable=True))
        self.desktop = desktop

    def dispatch(self, window, method, args):
        desktop = self.desktop
        if method == "boot":
            return {**super().dispatch(window, method, args), "nativeClipboard": True}
        if method == "copy_text":
            desktop.invoke(desktop.copy_text, *args)
            return True
        if method == "booted":
            desktop.invoke(desktop.mark_started, window)
            return super().dispatch(window, method, args)
        if method == "enableWindowControls":
            return sys.platform != "darwin"
        if method in {"windowAction", "closeReady"}:
            desktop.invoke(desktop.window_action, window, "close" if method == "closeReady" else args[0])
            return True
        if method == "closeForUpdate":
            desktop.invoke(desktop.close_for_update)
            return True
        if method == "choose":
            return desktop.invoke(desktop.choose, window, args[0])
        if method == "exportWeb":
            target = desktop.invoke(desktop.export_path, window, args[0], True)
            if target:
                self.study.export_web(target, *args)
            return bool(target)
        if method == "export":
            title, content = args
            target = desktop.invoke(desktop.export_path, window, title)
            if target:
                Path(target).write_text(content, encoding="utf-8")
            return bool(target)
        if method == "newWindow":
            desktop.invoke(desktop.open, *self.register_window(args[0]))
            return True
        return super().dispatch(window, method, args)


def main():
    if sys.argv[1:] in (["-h"], ["--help"]):
        print("Usage: Folio [path to a PDF, PowerPoint, or study folder]")
        return 0
    if sys.platform == "win32":
        from ctypes import windll
        windll.shell32.SetCurrentProcessExplicitAppUserModelID(APP_ID)
    app = FolioApplication([sys.argv[0]])
    app.setApplicationName("Folio")
    app.setDesktopFileName(APP_ID)
    packaged_icon = UI / "folio.png"
    app.setWindowIcon(QIcon(str(packaged_icon if packaged_icon.is_file() else UI / "icon.svg")))
    desktop = DesktopWindows(app)
    try:
        with QtReader(desktop) as server:
            service = threading.Thread(target=server.serve_forever, daemon=True)
            service.start()
            try:
                def open_source(source):
                    if not is_launch_url(source):
                        desktop.open(*server.register_window(initial_selection(source)))
                        return
                    # Keep Qt responsive while the browser saves the backup.
                    downloads = QStandardPaths.writableLocation(QStandardPaths.StandardLocation.DownloadLocation)
                    def open_backup():
                        try:
                            selection = wait_for_backup(source, downloads or Path.home() / "Downloads")
                        except ValueError as error:
                            selection = {"message": str(error)}
                        desktop.invoke(desktop.open, *server.register_window(selection))
                    threading.Thread(target=open_backup, daemon=True).start()

                app.open_source = open_source
                for source in sys.argv[1:] or [None]:
                    open_source(source)
                return app.exec()
            finally:
                server.shutdown()
                service.join()
    except (OSError, ValueError) as error:
        QMessageBox.critical(None, "Folio", str(error))
        return 1


if __name__ == "__main__":
    sys.exit(main())
